/**
 * Deterministic Fixed-Seed Hand-Drawn SVG Diagram Engine
 *
 * Powers BOTH the React `<AnimatedDiagramOverlay />` component AND the
 * Playwright/HTML video compiler (`directPdfHtmlBuilder.ts`) with ZERO frame-to-frame
 * flicker. Uses a seeded Mulberry32 PRNG so Rough.js-style hand-drawn wobble is
 * 100% reproducible on every single video frame.
 *
 * Supports all exam figure & graph drawing primitives in normalized (0..1) coords:
 * - `axes` / `grid` (optional coordinate frame)
 * - `line` (straight vector/graph line, solid or dashed)
 * - `curve` (smooth Catmull-Rom / quadratic spline through normalized `points`, e.g. inverted waves)
 * - `arrow` (force vector, ray, or dimension arrow with hand-drawn arrowhead)
 * - `dot` (plotted coordinate point e.g. `(3.5, 4.0)`)
 * - `circle` (sphere, node highlight, or MCQ circle)
 * - `checkmark` (tutor red tick ✓ inside exam tables)
 * - `underline` (hand-drawn emphasis stroke)
 * - `label` (handwritten label with math subscripts like `F_D` and white readability halo)
 */

export type DiagramPrimitiveKind =
  | "axes"
  | "line"
  | "curve"
  | "arrow"
  | "dot"
  | "circle"
  | "checkmark"
  | "underline"
  | "label";

export type DiagramInkTone = "green" | "red" | "blue" | "orange";

export interface AnimatedDiagramElement {
  id?: string;
  kind: DiagramPrimitiveKind;
  /** Normalized 0.0..1.0 start X relative to the figure/crop box */
  x1: number;
  /** Normalized 0.0..1.0 start Y relative to the figure/crop box */
  y1: number;
  /** Optional normalized 0.0..1.0 end X (for arrow, line, underline, circle radius) */
  x2?: number;
  /** Optional normalized 0.0..1.0 end Y */
  y2?: number;
  /** Normalized 0.0..1.0 polyline/spline points for `curve` or multi-segment `line` */
  points?: Array<[number, number]>;
  /** Optional handwritten label (supports subscripts like `F_D`, `R_T`, `10^-4`) */
  text?: string;
  /** Explicit label offset in viewBox units if needed */
  labelDx?: number;
  labelDy?: number;
  /** Dashed stroke (e.g., inverted stationary wave at t = 0.24 s) */
  dashed?: boolean;
  /** Tutor ink palette: green `#1E8449` for figures/graphs, red `#C0392B` for marks/ticks, blue `#1D4ED8` for working */
  tone?: DiagramInkTone;
  /** Custom hex override if desired */
  color?: string;
  /** Stroke thickness in 1000x1000 viewBox units (default ~4.4) */
  strokeWidth?: number;
  /** Optional explicit sequence priority (lower draws first) */
  order?: number;
}

export const TUTOR_DIAGRAM_COLORS: Record<DiagramInkTone, string> = {
  green: "#1E8449",
  red: "#C0392B",
  blue: "#1D4ED8",
  orange: "#D97706",
};

/** Default tutor drawing order: axes/grid -> curves/lines -> arrows -> circles/dots/ticks -> labels */
const KIND_PRIORITY: Record<DiagramPrimitiveKind, number> = {
  axes: 1,
  curve: 2,
  line: 2,
  arrow: 3,
  circle: 4,
  dot: 5,
  checkmark: 5,
  underline: 6,
  label: 7,
};

/** Fast, deterministic Mulberry32 PRNG — guarantees zero flicker across video frames */
export function createSeededRng(seed: number): () => number {
  let t = (Math.floor(seed) >>> 0) || 0x9e3779b9;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable string-to-seed hash */
export function hashSeed(input: string, baseSeed = 1337): number {
  let h = baseSeed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h || 1337;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0.01, Math.min(0.99, v));
}

/**
 * Generates a single organic, fixed-seed hand-drawn path between (x1, y1) and (x2, y2).
 * Uses subtle multi-segment quadratic bow + micro-jitter that looks like real ink on paper.
 */
export function buildRoughSegmentPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rng: () => number,
  roughness = 1.0
): { d: string; length: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { d: `M ${x1.toFixed(1)} ${y1.toFixed(1)}`, length: 1 };

  const ux = -dy / dist;
  const uy = dx / dist;
  const amp = Math.min(5.2, Math.max(0.9, dist * 0.014)) * roughness;
  const jitter = (scale: number) => (rng() - 0.5) * 2 * amp * scale;

  const mx1 = x1 + dx * 0.34 + ux * jitter(0.85);
  const my1 = y1 + dy * 0.34 + uy * jitter(0.85);
  const mx2 = x1 + dx * 0.68 + ux * jitter(0.85);
  const my2 = y1 + dy * 0.68 + uy * jitter(0.85);
  const ex = x2 + jitter(0.25);
  const ey = y2 + jitter(0.25);

  const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${mx1.toFixed(1)} ${my1.toFixed(1)}, ${mx2.toFixed(1)} ${my2.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  return { d, length: Math.max(12, Math.round(dist * 1.08)) };
}

/**
 * Generates a smooth hand-drawn spline passing accurately through a list of (x, y) points
 * (ideal for inverted stationary waves, decay curves, and stress-strain curves).
 */
export function buildRoughCurvePath(
  pts: Array<[number, number]>,
  rng: () => number,
  roughness = 0.8
): { d: string; length: number } {
  if (pts.length === 0) return { d: "", length: 0 };
  if (pts.length === 1) return { d: `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`, length: 1 };

  const j = () => (rng() - 0.5) * 2.2 * roughness;
  let d = `M ${(pts[0][0] + j() * 0.3).toFixed(1)} ${(pts[0][1] + j() * 0.3).toFixed(1)}`;
  let totalLen = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    // Catmull-Rom to cubic Bezier control points (keeps exact pass-through at nodes/data points!)
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6 + j() * 0.45;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6 + j() * 0.45;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6 + j() * 0.45;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6 + j() * 0.45;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    totalLen += Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  }
  return { d, length: Math.max(24, Math.round(totalLen * 1.18)) };
}

/**
 * Generates an organic double-pass hand-drawn ellipse/circle (looks like real tutor pen).
 */
export function buildRoughEllipsePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rng: () => number,
  roughness = 1.0
): { d: string; length: number } {
  const steps = 16;
  const pts: Array<[number, number]> = [];
  const startAngle = -Math.PI * 0.35 + (rng() - 0.5) * 0.25;
  for (let i = 0; i <= steps + 1; i++) {
    const a = startAngle + (i / steps) * Math.PI * 2;
    const wob = 1 + (rng() - 0.5) * 0.055 * roughness;
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob]);
  }
  return buildRoughCurvePath(pts, rng, roughness * 0.5);
}

export interface CompiledDiagramRenderItem {
  key: string;
  kind: DiagramPrimitiveKind;
  color: string;
  strokeWidth: number;
  dashed: boolean;
  /** Primary animated stroke path (drawn via stroke-dashoffset) */
  pathD: string;
  pathLength: number;
  /** Optional secondary arrowhead / tick pass */
  headPathD?: string;
  headLength?: number;
  /** Optional filled circle dot (e.g. plotted coordinate `(3.5, 4.0)`) */
  dot?: { cx: number; cy: number; r: number };
  /** Optional label placement in viewBox coords */
  label?: { x: number; y: number; text: string; anchor: "start" | "middle" | "end" };
  /** Sequential normalized reveal window [startT, endT] inside 0..1 */
  startT: number;
  endT: number;
}

export interface DiagramViewBoxConfig {
  width?: number;
  height?: number;
  seed?: number;
  roughness?: number;
}

/**
 * Compiles high-level normalized `AnimatedDiagramElement[]` into flicker-free
 * SVG path geometry + sequential voiceover-ready `[startT, endT]` reveal windows.
 */
export function compileAnimatedDiagramElements(
  elements: AnimatedDiagramElement[],
  cfg: DiagramViewBoxConfig = {}
): CompiledDiagramRenderItem[] {
  const W = cfg.width ?? 1000;
  const H = cfg.height ?? 1000;
  const baseSeed = cfg.seed ?? 2024;
  const roughness = cfg.roughness ?? 1.0;

  // Sort deterministically by explicit order -> natural tutor priority -> original index
  const indexed = elements.map((el, idx) => ({
    el,
    idx,
    prio: el.order !== undefined ? el.order : KIND_PRIORITY[el.kind] ?? 5,
  }));
  indexed.sort((a, b) => (a.prio !== b.prio ? a.prio - b.prio : a.idx - b.idx));

  const rawItems: Array<Omit<CompiledDiagramRenderItem, "startT" | "endT"> & { weight: number }> = [];

  for (const { el, idx } of indexed) {
    const key = el.id || `${el.kind}_${idx}`;
    const rng = createSeededRng(hashSeed(`${key}_${el.x1}_${el.y1}`, baseSeed + idx * 31));
    const defaultTone: DiagramInkTone =
      el.kind === "checkmark" ? "red" : el.kind === "underline" ? "blue" : "green";
    const color = el.color || TUTOR_DIAGRAM_COLORS[el.tone || defaultTone] || TUTOR_DIAGRAM_COLORS.green;
    const strokeWidth = el.strokeWidth ?? (el.kind === "checkmark" ? 6.5 : 4.6);

    const x1 = clamp01(el.x1) * W;
    const y1 = clamp01(el.y1) * H;
    const x2 = clamp01(el.x2 !== undefined ? el.x2 : el.x1 + 0.14) * W;
    const y2 = clamp01(el.y2 !== undefined ? el.y2 : el.y1) * H;

    if (el.kind === "axes") {
      // L-shaped coordinate axes with arrowheads at top & right
      const yAxis = buildRoughSegmentPath(x1, y2, x1, y1, rng, roughness * 0.7);
      const xAxis = buildRoughSegmentPath(x1, y2, x2, y2, rng, roughness * 0.7);
      const head = `M ${(x1 - 10).toFixed(1)} ${(y1 + 14).toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} L ${(x1 + 10).toFixed(1)} ${(y1 + 14).toFixed(1)} M ${(x2 - 14).toFixed(1)} ${(y2 - 10).toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${(x2 - 14).toFixed(1)} ${(y2 + 10).toFixed(1)}`;
      rawItems.push({
        key,
        kind: el.kind,
        color,
        strokeWidth: strokeWidth * 0.85,
        dashed: false,
        pathD: `${yAxis.d} ${xAxis.d}`,
        pathLength: yAxis.length + xAxis.length,
        headPathD: head,
        headLength: 90,
        weight: 1.3,
      });
      continue;
    }

    if (el.kind === "curve") {
      const scaledPts: Array<[number, number]> =
        Array.isArray(el.points) && el.points.length >= 2
          ? el.points.map(([px, py]) => [clamp01(px) * W, clamp01(py) * H])
          : [
              [x1, y1],
              [(x1 + x2) / 2, Math.min(y1, y2) - 45],
              [x2, y2],
            ];
      const built = buildRoughCurvePath(scaledPts, rng, roughness * 0.65);
      const lastPt = scaledPts[scaledPts.length - 1];
      rawItems.push({
        key,
        kind: el.kind,
        color,
        strokeWidth,
        dashed: Boolean(el.dashed),
        pathD: built.d,
        pathLength: built.length,
        label: el.text
          ? {
              x: lastPt[0] + (el.labelDx ?? 12),
              y: lastPt[1] + (el.labelDy ?? 6),
              text: el.text,
              anchor: "start",
            }
          : undefined,
        weight: 1.8,
      });
      continue;
    }

    if (el.kind === "line" || el.kind === "underline") {
      const built = buildRoughSegmentPath(x1, y1, x2, y2, rng, roughness);
      rawItems.push({
        key,
        kind: el.kind,
        color,
        strokeWidth,
        dashed: Boolean(el.dashed),
        pathD: built.d,
        pathLength: built.length,
        label: el.text
          ? {
              x: (x1 + x2) / 2 + (el.labelDx ?? 0),
              y: Math.min(y1, y2) - 14 + (el.labelDy ?? 0),
              text: el.text,
              anchor: "middle",
            }
          : undefined,
        weight: 1.2,
      });
      continue;
    }

    if (el.kind === "arrow") {
      const shaft = buildRoughSegmentPath(x1, y1, x2, y2, rng, roughness * 0.85);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const hl = Math.max(15, Math.min(26, shaft.length * 0.14));
      const a1x = x2 - hl * Math.cos(ang - 0.48);
      const a1y = y2 - hl * Math.sin(ang - 0.48);
      const a2x = x2 - hl * Math.cos(ang + 0.48);
      const a2y = y2 - hl * Math.sin(ang + 0.48);
      const headPathD = `M ${a1x.toFixed(1)} ${a1y.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${a2x.toFixed(1)} ${a2y.toFixed(1)}`;
      // Place label cleanly near arrowhead tip without colliding with shaft
      const isVertical = Math.abs(y2 - y1) > Math.abs(x2 - x1) * 1.4;
      const defaultDx = isVertical ? 16 : x2 >= x1 ? 14 : -14;
      const defaultDy = isVertical ? (y2 < y1 ? 8 : 6) : -12;
      const anchor: "start" | "middle" | "end" =
        isVertical ? "start" : x2 >= x1 ? "start" : "end";
      rawItems.push({
        key,
        kind: el.kind,
        color,
        strokeWidth,
        dashed: Boolean(el.dashed),
        pathD: shaft.d,
        pathLength: shaft.length,
        headPathD,
        headLength: Math.round(hl * 2.4),
        label: el.text
          ? {
              x: x2 + (el.labelDx ?? defaultDx),
              y: y2 + (el.labelDy ?? defaultDy),
              text: el.text,
              anchor,
            }
          : undefined,
        weight: 1.45,
      });
      continue;
    }

    if (el.kind === "circle") {
      const r =
        el.x2 !== undefined || el.y2 !== undefined
          ? Math.max(18, Math.min(220, Math.hypot(x2 - x1, y2 - y1)))
          : 44;
      const built = buildRoughEllipsePath(x1, y1, r, r * 0.96, rng, roughness);
      rawItems.push({
        key,
        kind: el.kind,
        color,
        strokeWidth,
        dashed: Boolean(el.dashed),
        pathD: built.d,
        pathLength: built.length,
        label: el.text
          ? {
              x: x1 + r + 14 + (el.labelDx ?? 0),
              y: y1 + 6 + (el.labelDy ?? 0),
              text: el.text,
              anchor: "start",
            }
          : undefined,
        weight: 1.35,
      });
      continue;
    }

    if (el.kind === "dot") {
      rawItems.push({
        key,
        kind: el.kind,
        color,
        strokeWidth,
        dashed: false,
        pathD: "",
        pathLength: 0,
        dot: { cx: x1, cy: y1, r: Math.max(6.5, strokeWidth * 1.65) },
        label: el.text
          ? {
              x: x1 + (el.labelDx ?? -12),
              y: y1 + (el.labelDy ?? -16),
              text: el.text,
              anchor: "end",
            }
          : undefined,
        weight: 0.75,
      });
      continue;
    }

    if (el.kind === "checkmark") {
      // Crisp tutor checkmark ✓ centered around (x1, y1)
      const s = 18;
      const p0x = x1 - s * 0.85;
      const p0y = y1 + s * 0.05;
      const p1x = x1 - s * 0.22;
      const p1y = y1 + s * 0.78;
      const p2x = x1 + s * 1.05;
      const p2y = y1 - s * 0.82;
      const seg1 = buildRoughSegmentPath(p0x, p0y, p1x, p1y, rng, roughness * 0.5);
      const seg2 = buildRoughSegmentPath(p1x, p1y, p2x, p2y, rng, roughness * 0.5);
      rawItems.push({
        key,
        kind: el.kind,
        color,
        strokeWidth,
        dashed: false,
        pathD: `${seg1.d} ${seg2.d}`,
        pathLength: seg1.length + seg2.length,
        weight: 0.8,
      });
      continue;
    }

    // Pure `label`
    if (el.text) {
      rawItems.push({
        key,
        kind: "label",
        color,
        strokeWidth: 0,
        dashed: false,
        pathD: "",
        pathLength: 0,
        label: {
          x: x1 + (el.labelDx ?? 0),
          y: y1 + (el.labelDy ?? 0),
          text: el.text,
          anchor: "start",
        },
        weight: 0.65,
      });
    }
  }

  // Assign sequential voiceover-friendly [startT, endT] windows across 0.02..0.96
  const totalWeight = rawItems.reduce((acc, it) => acc + it.weight, 0) || 1;
  let cursor = 0.02;
  const span = 0.94;
  return rawItems.map(({ weight, ...item }) => {
    const startT = cursor;
    const endT = Math.min(0.98, cursor + (weight / totalWeight) * span);
    cursor = endT;
    return { ...item, startT, endT };
  });
}

/** Splits label strings like "Drag force (F_D)" or "10^-4" into structured spans for crisp SVG <tspan> subscripts/superscripts */
export interface LabelToken {
  text: string;
  script?: "sub" | "sup";
}

export function tokenizeDiagramLabel(raw: string): LabelToken[] {
  const tokens: LabelToken[] = [];
  const regex = /([A-Za-z0-9)])\^\{([^}]+)\}|([A-Za-z0-9)])\^(-?\d+|[+-])|([A-Za-z])_\{([^}]+)\}|([A-Za-z])_([A-Za-z0-9]{1,4})/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(raw)) !== null) {
    if (m.index > lastIdx) {
      tokens.push({ text: raw.slice(lastIdx, m.index) });
    }
    if (m[1] && m[2]) {
      tokens.push({ text: m[1] });
      tokens.push({ text: m[2], script: "sup" });
    } else if (m[3] && m[4]) {
      tokens.push({ text: m[3] });
      tokens.push({ text: m[4], script: "sup" });
    } else if (m[5] && m[6]) {
      tokens.push({ text: m[5] });
      tokens.push({ text: m[6], script: "sub" });
    } else if (m[7] && m[8]) {
      tokens.push({ text: m[7] });
      tokens.push({ text: m[8], script: "sub" });
    }
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < raw.length) {
    tokens.push({ text: raw.slice(lastIdx) });
  }
  return tokens.length > 0 ? tokens : [{ text: raw }];
}
