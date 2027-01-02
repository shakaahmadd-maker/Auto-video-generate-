import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Sparkles, X } from "lucide-react";
import {
  compileAnimatedDiagramElements,
  tokenizeDiagramLabel,
  type AnimatedDiagramElement,
  type CompiledDiagramRenderItem,
} from "../../lib/animatedDiagramPrimitives";

export interface AnimatedDiagramOverlayProps {
  /** Normalized 0..1 diagram elements (arrows, curves, lines, dots, circles, checkmarks, labels) */
  elements: AnimatedDiagramElement[];
  /** Direct progress value 0..1 (takes priority if provided) */
  progress?: number;
  /** Optional frame-based timing (Remotion / Playwright compatible) */
  currentFrame?: number;
  totalFrames?: number;
  /** Optional cropped PDF figure/diagram background image URL */
  backgroundImageUrl?: string;
  /** Optional custom SVG/React background scene rendered directly beneath the animated overlay */
  backgroundScene?: React.ReactNode;
  /** Fixed PRNG seed so hand-drawn Rough-style strokes NEVER flicker between frames */
  seed?: number;
  /** Hand-drawn wobble intensity (0 = pure geometric, 1 = natural tutor pen) */
  roughness?: number;
  /** Internal SVG coordinate system width/height */
  viewBoxWidth?: number;
  viewBoxHeight?: number;
  /** Show live angled stylus nib tracking the active stroke */
  showStylusPen?: boolean;
  className?: string;
}

function renderLabelSpans(text: string): React.ReactNode {
  const tokens = tokenizeDiagramLabel(text);
  return tokens.map((tok, i) => {
    if (tok.script === "sub") {
      return (
        <tspan key={i} fontSize="0.72em" dy="0.28em">
          {tok.text}
          <tspan dy="-0.28em">{"\u200B"}</tspan>
        </tspan>
      );
    }
    if (tok.script === "sup") {
      return (
        <tspan key={i} fontSize="0.72em" dy="-0.38em">
          {tok.text}
          <tspan dy="0.38em">{"\u200B"}</tspan>
        </tspan>
      );
    }
    return <React.Fragment key={i}>{tok.text}</React.Fragment>;
  });
}

/**
 * Reusable, zero-flicker, frame-accurate Animated Physics & Math Diagram Overlay.
 * Renders directly over any cropped PDF exam diagram at exact normalized (0..1) coordinates,
 * animating elements sequentially via `stroke-dashoffset` in sync with voiceover progress.
 */
export const AnimatedDiagramOverlay: React.FC<AnimatedDiagramOverlayProps> = ({
  elements,
  progress,
  currentFrame,
  totalFrames = 90,
  backgroundImageUrl,
  backgroundScene,
  seed = 2024,
  roughness = 0.9,
  viewBoxWidth = 1000,
  viewBoxHeight = 620,
  showStylusPen = true,
  className = "",
}) => {
  const clampedProgress = useMemo(() => {
    if (typeof progress === "number" && Number.isFinite(progress)) {
      return Math.max(0, Math.min(1, progress));
    }
    if (typeof currentFrame === "number" && totalFrames > 0) {
      return Math.max(0, Math.min(1, currentFrame / totalFrames));
    }
    return 1;
  }, [progress, currentFrame, totalFrames]);

  const compiled = useMemo(
    () =>
      compileAnimatedDiagramElements(elements, {
        width: viewBoxWidth,
        height: viewBoxHeight,
        seed,
        roughness,
      }),
    [elements, viewBoxWidth, viewBoxHeight, seed, roughness]
  );

  // Track active stroke for subtle stylus nib indicator
  const activePenPos = useMemo(() => {
    if (!showStylusPen || clampedProgress <= 0.01 || clampedProgress >= 0.99) return null;
    for (const item of compiled) {
      if (clampedProgress >= item.startT && clampedProgress < item.endT) {
        if (item.dot) return { x: item.dot.cx, y: item.dot.cy, color: item.color };
        if (item.label) return { x: item.label.x, y: item.label.y, color: item.color };
      }
    }
    return null;
  }, [compiled, clampedProgress, showStylusPen]);

  return (
    <div
      className={`relative overflow-hidden select-none bg-white ${className}`}
      style={{ aspectRatio: `${viewBoxWidth} / ${viewBoxHeight}` }}
    >
      {backgroundImageUrl && (
        <img
          src={backgroundImageUrl}
          alt="Exam diagram"
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />
      )}
      {backgroundScene && (
        <div className="absolute inset-0 w-full h-full pointer-events-none">{backgroundScene}</div>
      )}

      <svg
        viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
        className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
      >
        {compiled.map((item: CompiledDiagramRenderItem) => {
          const span = Math.max(0.001, item.endT - item.startT);
          const localP = Math.max(0, Math.min(1, (clampedProgress - item.startT) / span));
          if (localP <= 0) return null;

          // Reveal shaft/curve across 0..0.72, arrowhead across 0.65..0.92, label across 0.72..1.0
          const strokeP = item.headPathD ? Math.min(1, localP / 0.74) : Math.min(1, localP / 0.84);
          const headP = item.headPathD ? Math.max(0, Math.min(1, (localP - 0.64) / 0.28)) : 0;
          const labelP = Math.max(0, Math.min(1, (localP - 0.68) / 0.3));
          const dotScale = item.dot ? Math.min(1, localP / 0.45) : 0;

          // For dashed hand-drawn curves (like inverted wave t = 0.24 s), animate via clip/mask or dasharray reveal
          const dashOffset = item.pathLength * (1 - strokeP);

          return (
            <g key={item.key}>
              {item.pathD && !item.dashed && (
                <path
                  d={item.pathD}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={item.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={item.pathLength}
                  strokeDashoffset={dashOffset}
                />
              )}

              {item.pathD && item.dashed && (
                <>
                  <defs>
                    <mask id={`dash-mask-${item.key}`}>
                      <path
                        d={item.pathD}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth={item.strokeWidth + 8}
                        strokeLinecap="round"
                        strokeDasharray={item.pathLength}
                        strokeDashoffset={dashOffset}
                      />
                    </mask>
                  </defs>
                  <path
                    d={item.pathD}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={item.strokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="13 10"
                    mask={`url(#dash-mask-${item.key})`}
                  />
                </>
              )}

              {item.headPathD && headP > 0 && (
                <path
                  d={item.headPathD}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={item.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={item.headLength || 80}
                  strokeDashoffset={(item.headLength || 80) * (1 - headP)}
                />
              )}

              {item.dot && dotScale > 0 && (
                <circle
                  cx={item.dot.cx}
                  cy={item.dot.cy}
                  r={item.dot.r * dotScale}
                  fill={item.color}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
              )}

              {item.label && labelP > 0 && (
                <g opacity={labelP}>
                  <text
                    x={item.label.x}
                    y={item.label.y}
                    textAnchor={item.label.anchor}
                    fill="#FFFFFF"
                    stroke="#FFFFFF"
                    strokeWidth="7"
                    strokeLinejoin="round"
                    fontSize="26"
                    fontWeight="700"
                    fontFamily="'Kalam', 'Caveat', 'Patrick Hand', cursive, sans-serif"
                  >
                    {renderLabelSpans(item.label.text)}
                  </text>
                  <text
                    x={item.label.x}
                    y={item.label.y}
                    textAnchor={item.label.anchor}
                    fill={item.color}
                    fontSize="26"
                    fontWeight="700"
                    fontFamily="'Kalam', 'Caveat', 'Patrick Hand', cursive, sans-serif"
                  >
                    {renderLabelSpans(item.label.text)}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {activePenPos && (
          <g transform={`translate(${activePenPos.x.toFixed(1)}, ${activePenPos.y.toFixed(1)})`}>
            <circle cx="0" cy="0" r="5" fill={activePenPos.color} opacity="0.25" />
            <path d="M0 0 L15 6 L6 15 Z" fill="#1E293B" />
            <path
              d="M9 9 L58 58 L67 49 L18 0 Z"
              fill="#FFFFFF"
              stroke="#475569"
              strokeWidth="1.5"
            />
            <path d="M16 16 L24 8 L30 14 L22 22 Z" fill={activePenPos.color} />
          </g>
        )}
      </svg>
    </div>
  );
};

// ============================================================================
// WORKING EXAMPLES (MATCHING CAMBRIDGE 9702/21 MAY/JUNE 2024 WORKED SOLUTIONS)
// ============================================================================

type ShowcasePresetId = "sphere_forces" | "stress_strain" | "inverted_wave" | "table_ticks";

export const SPHERE_FORCES_ELEMENTS: AnimatedDiagramElement[] = [
  {
    id: "drag_arrow",
    kind: "arrow",
    x1: 0.44,
    y1: 0.41,
    x2: 0.44,
    y2: 0.14,
    text: "Drag force (F_D)",
    tone: "green",
    order: 1,
  },
  {
    id: "weight_arrow",
    kind: "arrow",
    x1: 0.44,
    y1: 0.59,
    x2: 0.44,
    y2: 0.86,
    text: "Weight (W)",
    tone: "green",
    order: 2,
  },
  {
    id: "equal_note",
    kind: "label",
    x1: 0.58,
    y1: 0.78,
    text: "Equal lengths [B1] [B1]",
    tone: "red",
    order: 3,
  },
];

const STRESS_STRAIN_ELEMENTS: AnimatedDiagramElement[] = [
  {
    id: "ss_line",
    kind: "line",
    x1: 0.24,
    y1: 0.82,
    x2: 0.632,
    y2: 0.30,
    tone: "green",
    order: 1,
  },
  {
    id: "ss_dot",
    kind: "dot",
    x1: 0.632,
    y1: 0.30,
    text: "(3.5, 4.0)",
    labelDx: -14,
    labelDy: -16,
    tone: "green",
    order: 2,
  },
  {
    id: "ss_mark",
    kind: "label",
    x1: 0.66,
    y1: 0.34,
    text: "[B1] [B1]",
    tone: "red",
    order: 3,
  },
];

const INVERTED_WAVE_ELEMENTS: AnimatedDiagramElement[] = [
  {
    id: "wave_inverted",
    kind: "curve",
    dashed: true,
    tone: "green",
    x1: 0.18,
    y1: 0.50,
    points: [
      [0.18, 0.50],
      [0.285, 0.74],
      [0.39, 0.50],
      [0.495, 0.26],
      [0.60, 0.50],
      [0.705, 0.74],
      [0.81, 0.50],
    ],
    text: "t = 0.24 s",
    labelDx: -200,
    labelDy: 130,
    order: 1,
  },
  {
    id: "wave_mark",
    kind: "label",
    x1: 0.66,
    y1: 0.86,
    text: "Inverted, same nodes [B1] [B1]",
    tone: "red",
    order: 2,
  },
];

const TABLE_TICKS_ELEMENTS: AnimatedDiagramElement[] = [
  {
    id: "tick_stress",
    kind: "checkmark",
    x1: 0.57,
    y1: 0.55,
    tone: "red",
    order: 1,
  },
  {
    id: "tick_strain",
    kind: "checkmark",
    x1: 0.57,
    y1: 0.73,
    tone: "red",
    order: 2,
  },
  {
    id: "tick_mark",
    kind: "label",
    x1: 0.77,
    y1: 0.64,
    text: "[B1] [B1]",
    tone: "red",
    order: 3,
  },
];

function renderPrintedPdfBackground(preset: ShowcasePresetId): React.ReactNode {
  if (preset === "sphere_forces") {
    return (
      <svg viewBox="0 0 1000 620" className="w-full h-full">
        <text x="54" y="54" fill="#0F172A" fontSize="22" fontWeight="700" fontFamily="Georgia, serif">
          (b) Fig. 1.1 — Draw and label the two forces acting on the falling sphere at terminal velocity.
        </text>
        <circle cx="440" cy="310" r="56" fill="#FFFFFF" stroke="#1E293B" strokeWidth="3.5" />
        <text x="518" y="317" fill="#334155" fontSize="22" fontFamily="Georgia, serif">
          sphere (terminal velocity)
        </text>
        <text x="412" y="592" fill="#475569" fontSize="19" fontWeight="700" fontFamily="Georgia, serif">
          Fig. 1.1
        </text>
      </svg>
    );
  }
  if (preset === "stress_strain") {
    return (
      <svg viewBox="0 0 1000 620" className="w-full h-full">
        <text x="54" y="48" fill="#0F172A" fontSize="21" fontWeight="700" fontFamily="Georgia, serif">
          (b)(ii) Fig. 4.1 — Plot the stress–strain graph for the wire up to (3.5, 4.0).
        </text>
        {/* Grid lines */}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const x = 240 + i * 112;
          const y = 508 - i * 81;
          return (
            <g key={i}>
              <line x1={x} y1={103} x2={x} y2={508} stroke="#CBD5E1" strokeWidth="1.5" />
              <line x1={240} y1={y} x2={800} y2={y} stroke="#CBD5E1" strokeWidth="1.5" />
              <text x={x} y={536} textAnchor="middle" fill="#334155" fontSize="19" fontFamily="Georgia, serif">
                {i}
              </text>
              {i > 0 && (
                <text x={218} y={y + 6} textAnchor="end" fill="#334155" fontSize="19" fontFamily="Georgia, serif">
                  {i}
                </text>
              )}
            </g>
          );
        })}
        <line x1="240" y1="508" x2="824" y2="508" stroke="#0F172A" strokeWidth="2.8" />
        <line x1="240" y1="508" x2="240" y2="86" stroke="#0F172A" strokeWidth="2.8" />
        <text x="240" y="74" textAnchor="middle" fill="#0F172A" fontSize="20" fontWeight="700" fontFamily="Georgia, serif">
          stress / 10⁷ Pa
        </text>
        <text x="838" y="514" fill="#0F172A" fontSize="20" fontWeight="700" fontFamily="Georgia, serif">
          strain / 10⁻⁴
        </text>
      </svg>
    );
  }
  if (preset === "inverted_wave") {
    return (
      <svg viewBox="0 0 1000 620" className="w-full h-full">
        <text x="54" y="52" fill="#0F172A" fontSize="21" fontWeight="700" fontFamily="Georgia, serif">
          (c) Fig. 5.3 — Sketch the stationary wave at t = 0.24 s (T = 0.16 s).
        </text>
        <line x1="180" y1="310" x2="810" y2="310" stroke="#64748B" strokeWidth="2" strokeDasharray="8 6" />
        <path
          d="M 180 310 Q 285 70 390 310 Q 495 550 600 310 Q 705 70 810 310"
          fill="none"
          stroke="#0F172A"
          strokeWidth="3.5"
        />
        <text x="150" y="317" fill="#0F172A" fontSize="23" fontWeight="700" fontFamily="Georgia, serif">P</text>
        <text x="826" y="317" fill="#0F172A" fontSize="23" fontWeight="700" fontFamily="Georgia, serif">Q</text>
        <text x="260" y="168" fill="#0F172A" fontSize="20" fontFamily="Georgia, serif">t = 0</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 1000 620" className="w-full h-full">
      <text x="54" y="64" fill="#0F172A" fontSize="21" fontWeight="700" fontFamily="Georgia, serif">
        (c) Table 4.1 — Place one tick (✓) in each row for a wire of larger diameter.
      </text>
      <rect x="64" y="150" width="872" height="350" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.4" />
      <line x1="64" y1="265" x2="936" y2="265" stroke="#0F172A" strokeWidth="2.2" />
      <line x1="64" y1="385" x2="936" y2="385" stroke="#0F172A" strokeWidth="1.6" />
      <line x1="215" y1="150" x2="215" y2="500" stroke="#0F172A" strokeWidth="1.8" />
      <line x1="455" y1="150" x2="455" y2="500" stroke="#0F172A" strokeWidth="1.8" />
      <line x1="695" y1="150" x2="695" y2="500" stroke="#0F172A" strokeWidth="1.8" />
      <text x="335" y="216" textAnchor="middle" fill="#0F172A" fontSize="19" fontWeight="700" fontFamily="Georgia, serif">
        greater in second wire
      </text>
      <text x="575" y="216" textAnchor="middle" fill="#0F172A" fontSize="19" fontWeight="700" fontFamily="Georgia, serif">
        less in second wire
      </text>
      <text x="815" y="216" textAnchor="middle" fill="#0F172A" fontSize="19" fontWeight="700" fontFamily="Georgia, serif">
        same in both wires
      </text>
      <text x="102" y="335" fill="#0F172A" fontSize="22" fontWeight="700" fontFamily="Georgia, serif">stress</text>
      <text x="102" y="452" fill="#0F172A" fontSize="22" fontWeight="700" fontFamily="Georgia, serif">strain</text>
    </svg>
  );
}

const SHOWCASE_PRESETS: Array<{
  id: ShowcasePresetId;
  label: string;
  caption: string;
  elements: AnimatedDiagramElement[];
}> = [
  {
    id: "sphere_forces",
    label: "Fig 1.1: Sphere Forces",
    caption: "Draws equal-length upward Drag force (F_D) and downward Weight (W) arrows directly on the sphere.",
    elements: SPHERE_FORCES_ELEMENTS,
  },
  {
    id: "stress_strain",
    label: "Fig 4.1: Stress–Strain",
    caption: "Plots straight line from origin to exact point (3.5, 4.0) directly on the PDF grid.",
    elements: STRESS_STRAIN_ELEMENTS,
  },
  {
    id: "inverted_wave",
    label: "Fig 5.3: Inverted Wave",
    caption: "Sketches dashed green inverted stationary wave (t = 0.24 s) locked to exact node positions.",
    elements: INVERTED_WAVE_ELEMENTS,
  },
  {
    id: "table_ticks",
    label: "Table 4.1: Ticks",
    caption: "Marks crisp red tutor checkmarks (✓) directly inside the exam paper's table cells.",
    elements: TABLE_TICKS_ELEMENTS,
  },
];

export interface SphereForcesDiagramExampleProps {
  onClose?: () => void;
}

/**
 * Interactive working example of `<AnimatedDiagramOverlay />` showcasing
 * upward Drag force (F_D) & downward Weight (W) arrows on a sphere plus
 * stress–strain graphs, inverted wave sketches, and table checkmarks.
 */
export const SphereForcesDiagramExample: React.FC<SphereForcesDiagramExampleProps> = ({
  onClose,
}) => {
  const [presetId, setPresetId] = useState<ShowcasePresetId>("sphere_forces");
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(true);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  const activePreset =
    SHOWCASE_PRESETS.find((p) => p.id === presetId) || SHOWCASE_PRESETS[0];

  useEffect(() => {
    if (!playing) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastTimeRef.current = null;
      return;
    }
    const tick = (now: number) => {
      if (lastTimeRef.current === null) lastTimeRef.current = now;
      const dt = (now - lastTimeRef.current) / 1000;
      lastTimeRef.current = now;
      setProgress((prev) => {
        const next = prev + dt / 3.2;
        if (next >= 1) {
          setPlaying(false);
          return 1;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [playing]);

  const handleSelectPreset = (id: ShowcasePresetId) => {
    setPresetId(id);
    setProgress(0);
    setPlaying(true);
  };

  return (
    <div className="bg-slate-950/85 backdrop-blur-sm fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold tracking-tight">
                Live Animated Diagram Engine — Tutor Ink Preview
              </h3>
              <p className="text-[11px] text-slate-300">
                Fixed-seed hand-drawn SVG strokes synced to narration (Green = Figures · Red = Marks/Ticks · Blue = Working)
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Close diagram preview"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Preset Tabs */}
        <div className="px-5 pt-3 pb-2 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2">
          {SHOWCASE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPreset(p.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                presetId === p.id
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-emerald-400"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Stage */}
        <div className="p-5 bg-stone-100 flex-1 overflow-auto flex flex-col items-center justify-center">
          <div className="w-full max-w-3xl rounded-xl border border-stone-300 shadow-lg overflow-hidden bg-white">
            <AnimatedDiagramOverlay
              elements={activePreset.elements}
              progress={progress}
              backgroundScene={renderPrintedPdfBackground(presetId)}
              seed={2024}
              roughness={0.85}
              showStylusPen={true}
            />
          </div>
          <p className="mt-3 text-xs text-slate-600 text-center max-w-2xl">
            {activePreset.caption}
          </p>
        </div>

        {/* Playback Controls */}
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (progress >= 0.99) setProgress(0);
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? "Pause" : progress >= 0.99 ? "Replay" : "Play"}
          </button>
          <button
            type="button"
            onClick={() => {
              setProgress(0);
              setPlaying(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(progress * 100)}
            onChange={(e) => {
              setPlaying(false);
              setProgress(Number(e.target.value) / 100);
            }}
            className="flex-1 accent-emerald-700"
            aria-label="Scrub diagram animation progress"
          />
          <span className="text-xs font-mono font-semibold text-slate-600 w-10 text-right">
            {Math.round(progress * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
};
