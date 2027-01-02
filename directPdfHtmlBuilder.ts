/**
 * Genuine Direct-On-PDF Handwriting & Card-Free GoodNotes Video Compiler
 *
 * Supports TWO clean, zero-overlap rendering modes locked 1:1 to spoken audio:
 * 1. Direct On-Paper Handwriting (`on_paper`, default when full PDF page + PyMuPDF blank spaces exist):
 *    - Displays the real high-DPI exam paper page with smooth camera pan/zoom onto the question.
 *    - Writes authentic pen-on-paper handwriting DIRECTLY onto PyMuPDF-detected dotted answer lines
 *      and open white working areas (strictly clamped away from printed text & copyright footers).
 *    - Draws live hand-drawn SVG diagram cues (arrows, labels, circles) & replays user-drawn pen strokes.
 *    - Slides in a clean lined rough-work continuation pad beside the paper ONLY if steps exceed space.
 * 2. Card-Free GoodNotes Split Paper (`split_whiteboard`, fallback when no blank space exists e.g. dense MCQ):
 *    - Top 45% shows the cleanly padded question crop (never clipping diagrams or touching footers).
 *    - Bottom 55% is a clean, card-free lined/dotted paper sheet with genuine handwriting ink,
 *      proper physics/math formatting (stacked fractions, nuclides ⁶⁶₂₉Cu, subscripts R_T), and
 *      a single hand-drawn sketchy emerald loop around the final answer.
 *
 * Locked 1:1 to spoken audio via window.__BEAT_DURATIONS_MS__ and window.__seekToMs(ms).
 */
import {
  getExamBoardConfig,
  getInkPaletteConfig,
  getPaperArchetypeConfig,
  type ExamBoardId,
  type InkPaletteId,
  type PaperArchetypeId,
  type WritingStyleId,
} from "./src/data/examBoards";
import { resolvePaperHandwritingTypography } from "./serverHandwritingFonts";
import {
  compileAnimatedDiagramElements,
  tokenizeDiagramLabel,
  type AnimatedDiagramElement,
  type DiagramPrimitiveKind,
} from "./src/lib/animatedDiagramPrimitives";

export interface DirectPdfNormalizedHighlight {
  /** Normalized left edge (0.0 to 1.0) relative to the active question image (top-left origin) */
  x: number;
  /** Normalized top edge (0.0 to 1.0) relative to the active question image (top-left origin) */
  y: number;
  /** Normalized width (0.0 to 1.0) */
  width: number;
  /** Normalized height (0.0 to 1.0) */
  height: number;
  tone?: "yellow" | "green" | "pink" | "blue";
  label?: string;
}

export interface DirectPdfDottedLine {
  /** Normalized 0.0..1.0 top-left relative to FULL PDF page */
  x: number;
  y: number;
  width: number;
  is_final_answer_line?: boolean;
}

export interface DirectPdfWritableZone {
  kind: "dotted_block" | "open_space";
  /** Normalized 0.0..1.0 top-left relative to FULL PDF page */
  x: number;
  y: number;
  width: number;
  height: number;
  dotted_lines?: DirectPdfDottedLine[];
}

export interface DirectPdfDiagramCue {
  kind: DiagramPrimitiveKind;
  /** Normalized 0.0..1.0 relative to the question image */
  x1: number;
  y1: number;
  x2?: number;
  y2?: number;
  /** Normalized 0.0..1.0 spline points for smooth curves / inverted waves */
  points?: Array<[number, number]>;
  text?: string;
  dashed?: boolean;
  tone?: "blue" | "red" | "green" | "orange";
  order?: number;
}

export interface DirectPdfCustomStroke {
  id: string;
  tool: "pen" | "highlighter" | "arrow" | "circle";
  color: string;
  size: number;
  /** Normalized 0.0..1.0 coordinates relative to the full PDF page image */
  points: Array<[number, number]>;
}

export interface DirectPdfHandwritingZone {
  x: number;
  y: number;
  width?: number;
  text: string;
  size?: "xs" | "sm" | "md" | "lg";
  tone?: "blue" | "red" | "green" | "pencil";
  align?: "left" | "center" | "right";
  underline?: boolean;
  box?: boolean;
}

export type DirectPdfAnnotation =
  | {
      type: "highlighter";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      thickness?: number;
      tone?: "yellow" | "green" | "pink" | "blue";
    }
  | {
      type: "circle";
      cx: number;
      cy: number;
      r: number;
      tone?: "blue" | "red" | "green" | "pencil";
      label?: string;
    }
  | {
      type: "line" | "dashed_line" | "arrow";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      tone?: "blue" | "red" | "green" | "pencil";
      label?: string;
    }
  | {
      type: "angle_arc" | "compass_arc";
      cx: number;
      cy: number;
      r: number;
      start_deg: number;
      end_deg: number;
      tone?: "blue" | "red" | "green" | "pencil";
      label?: string;
    }
  | {
      type: "highlight_box";
      x: number;
      y: number;
      w: number;
      h: number;
      tone?: "blue" | "red" | "green" | "pencil" | "yellow";
    }
  | {
      type: "dot";
      x: number;
      y: number;
      style?: "cross" | "circle";
      tone?: "blue" | "red" | "green" | "pencil";
      label?: string;
    }
  | {
      type: "curve";
      points: Array<[number, number]>;
      tone?: "blue" | "red" | "green" | "pencil";
    }
  | {
      type: "checkmark";
      x: number;
      y: number;
      tone?: "blue" | "red" | "green" | "pencil";
    };

export interface DirectPdfGridPlot {
  origin_pct: [number, number];
  top_right_pct: [number, number];
  x_min: number;
  x_max: number;
  y_min: number;
  y_max: number;
  points: Array<[number, number]>;
  connect?: "smooth" | "straight" | "none";
  tone?: "blue" | "red" | "green" | "pencil";
  guides?: Array<{
    from: [number, number];
    to: [number, number];
    label?: string;
    tone?: "blue" | "red" | "green" | "pencil";
  }>;
}

export interface DirectPdfBeat {
  id: string;
  kind: "intro" | "read_line" | "diagram" | "working" | "plot" | "answer" | "examiner_note";
  spoken_narration: string;
  focus_y_pct: number;
  sheet?: "pdf" | "overflow";
  step_indices?: number[];
  highlights?: DirectPdfNormalizedHighlight[];
  diagram_cues?: DirectPdfDiagramCue[];
  step_lines?: string[];
  handwriting_zones?: DirectPdfHandwritingZone[];
  annotations?: DirectPdfAnnotation[];
  grid_plot?: DirectPdfGridPlot;
}

export interface DirectPdfStepMeta {
  mark_tag?: string;
  tone?: "core" | "formula" | "trap" | "answer";
}

export interface DirectPdfMcqOption {
  letter: string;
  status: "correct" | "eliminated";
  reason?: string;
}

export interface DirectPdfMcqElimination {
  options: DirectPdfMcqOption[];
  correct_option?: string;
}

export interface BuildDirectPdfPaperHtmlOptions {
  paperTitle: string;
  questionNumber: string;
  questionTitle: string;
  pageNumber: number;
  pageImageDataUrl: string;
  croppedQuestionImageDataUrl?: string;
  questionSummary?: string;
  steps?: string[];
  stepMeta?: DirectPdfStepMeta[];
  strategyPlan?: string[];
  examinerTrap?: string;
  mcqElimination?: DirectPdfMcqElimination | null;
  finalAnswer?: string;
  examBoard?: ExamBoardId;
  examBoardBadge?: string;
  paperArchetype?: PaperArchetypeId;
  writingStyle?: WritingStyleId;
  inkPalette?: InkPaletteId;
  showMarkBadges?: boolean;
  /** Top-left origin [ymin, xmin, ymax, xmax] in 0..1000 relative to full page */
  questionBox?: [number, number, number, number];
  /** PyMuPDF detected writable blank zones & dotted answer lines on the actual PDF page */
  writableZones?: DirectPdfWritableZone[];
  dottedLines?: DirectPdfDottedLine[];
  answerLine?: DirectPdfDottedLine | null;
  /** User-drawn freehand strokes from the Interactive Handwriting Pad */
  customStrokes?: DirectPdfCustomStroke[];
  /** Writing surface mode: 'on_paper' writes directly onto PDF blank space; 'split_whiteboard' uses card-free split paper */
  layoutMode?: "on_paper" | "split_whiteboard";
  penStyle: "stylus" | "hand_pen" | "none";
  paperStyle?: "lined_paper" | "whiteboard" | "chalkboard" | null;
  cameraMode: "zoomed_question" | "full_page";
  aspectRatio: "16:9" | "9:16" | "1:1" | "4:5";
  isRtl: boolean;
  debugBoxes?: boolean;
  beats: DirectPdfBeat[];
}

export interface DirectPdfOverflowPlan {
  beatSheetIndex: number[];
  overflowSheetCount: number;
}

export function convertBottomLeftToTopLeft(
  yBottom: number,
  boxHeight: number,
  pageHeight: number
): number {
  return Math.max(0, pageHeight - (yBottom + boxHeight));
}

export function clampQuestionCropBox(
  box?: [number, number, number, number] | null
): [number, number, number, number] | undefined {
  if (!Array.isArray(box) || box.length !== 4) return undefined;
  const nums = box.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return undefined;

  const scale = Math.max(...nums) <= 1.05 ? 1000 : 1;
  // Give generous top headroom (-28/1000) so diagrams/circuit tops/axes above text are never sliced
  let ymin = Math.max(12, Math.min(940, Math.round(nums[0] * scale) - 18));
  let xmin = Math.max(10, Math.min(950, Math.round(nums[1] * scale) - 8));
  let ymax = Math.max(ymin + 55, Math.min(1000, Math.round(nums[2] * scale)));
  let xmax = Math.max(xmin + 80, Math.min(1000, Math.round(nums[3] * scale) + 8));

  // Exclude exam paper copyright footer & "[Turn over]" region (y > 912)
  if (ymin < 820 && ymax > 912) {
    ymax = 912;
  }
  if (ymax - ymin < 55) {
    ymax = Math.min(912, ymin + 180);
  }
  if (xmax - xmin < 140) {
    xmin = Math.max(10, xmin - 60);
    xmax = Math.min(990, xmax + 60);
  }
  return [ymin, xmin, ymax, xmax];
}

export function normalizeHighlightBox(
  raw: {
    x?: unknown;
    y?: unknown;
    width?: unknown;
    height?: unknown;
    w?: unknown;
    h?: unknown;
    tone?: unknown;
    label?: unknown;
    bottom_left_origin?: unknown;
  } | null | undefined
): DirectPdfNormalizedHighlight | null {
  if (!raw || typeof raw !== "object") return null;

  let x = Number(raw.x);
  let y = Number(raw.y);
  let width = Number(raw.width ?? raw.w);
  let height = Number(raw.height ?? raw.h);

  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height)
  ) {
    return null;
  }

  const maxCoord = Math.max(Math.abs(x), Math.abs(y), Math.abs(width), Math.abs(height));
  if (maxCoord > 100.5) {
    x /= 1000;
    y /= 1000;
    width /= 1000;
    height /= 1000;
  } else if (maxCoord > 1.05) {
    x /= 100;
    y /= 100;
    width /= 100;
    height /= 100;
  }

  if (raw.bottom_left_origin === true) {
    y = convertBottomLeftToTopLeft(y, height, 1.0);
  }

  x = Math.max(0.02, Math.min(0.92, x));
  y = Math.max(0.02, Math.min(0.88, y));
  width = Math.max(0.05, Math.min(0.96 - x, width));
  // Clamp to thin single-line highlighter ribbon (never a giant rectangle swallowing diagrams/blank space!)
  height = Math.max(0.018, Math.min(0.044, height));

  if (y + height > 0.90) {
    y = Math.max(0.02, 0.90 - height);
  }

  const toneRaw = typeof raw.tone === "string" ? raw.tone : "yellow";
  const tone: DirectPdfNormalizedHighlight["tone"] =
    toneRaw === "green" || toneRaw === "pink" || toneRaw === "blue" ? toneRaw : "yellow";

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(width.toFixed(4)),
    height: Number(height.toFixed(4)),
    tone,
    label: typeof raw.label === "string" ? raw.label.trim().slice(0, 48) : undefined,
  };
}

export function computeDirectPdfOverflowPlan(
  beats: DirectPdfBeat[],
  _questionBox?: [number, number, number, number]
): DirectPdfOverflowPlan {
  return {
    beatSheetIndex: beats.map(() => 0),
    overflowSheetCount: 0,
  };
}

function escapeHtml(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeJsonForInlineScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function estimateBeatDurationMs(beat: DirectPdfBeat): number {
  const words = (beat.spoken_narration || "").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(2400, Math.min(14000, Math.round((words / 2.55) * 1000) + 650));
}

export function buildDirectPdfPaperHtml(opts: BuildDirectPdfPaperHtmlOptions): string {
  const clampedCropBox = clampQuestionCropBox(opts.questionBox);
  const hasPreCropped = Boolean(opts.croppedQuestionImageDataUrl);
  const hasFullPage = Boolean(opts.pageImageDataUrl);

  // Clean PyMuPDF writable zones (normalized 0..1 relative to full page)
  const cleanWritableZones: DirectPdfWritableZone[] = Array.isArray(opts.writableZones)
    ? opts.writableZones
        .filter((z) => z && Number.isFinite(z.y) && Number.isFinite(z.height) && z.height >= 0.04)
        .slice(0, 8)
    : [];
  const cleanDottedLines: DirectPdfDottedLine[] = Array.isArray(opts.dottedLines)
    ? opts.dottedLines
        .filter((d) => d && Number.isFinite(d.y) && d.y >= 0.04 && d.y <= 0.905)
        .slice(0, 24)
    : [];
  const cleanAnswerLine: DirectPdfDottedLine | null =
    opts.answerLine && Number.isFinite(opts.answerLine.y) ? opts.answerLine : null;

  // Decide Genuine Direct-On-Paper vs Card-Free Left/Right Split Paper:
  // Always honor on_paper when full PDF page exists (even on Dokploy v5.4.1 without /writable-zones,
  // because our instant client-side canvas pixel scanner detects exact dotted lines & blank spaces!).
  const useOnPaperMode =
    hasFullPage && opts.layoutMode !== "split_whiteboard";

  const activeQuestionImageSrc = useOnPaperMode
    ? opts.pageImageDataUrl
    : opts.croppedQuestionImageDataUrl || opts.pageImageDataUrl;

  const cleanStepMetaList: DirectPdfStepMeta[] = Array.isArray(opts.stepMeta) ? opts.stepMeta : [];

  // Compile sequential steps — ensuring ONLY ONE final answer flag (never 3 repeated Ans pills!)
  const compiledSteps: Array<{
    text: string;
    isFinal: boolean;
    markTag: string;
    tone: "core" | "formula" | "trap" | "answer";
  }> = [];
  const beatStepIdMap: number[][] = [];

  if (Array.isArray(opts.steps) && opts.steps.length > 0) {
    for (let idx = 0; idx < opts.steps.length; idx++) {
      const rawStep = opts.steps[idx];
      const txt = String(rawStep || "").trim();
      if (!txt) continue;
      const meta = cleanStepMetaList[idx];
      const tone: "core" | "formula" | "trap" | "answer" =
        meta?.tone === "formula" ||
        meta?.tone === "trap" ||
        meta?.tone === "answer" ||
        meta?.tone === "core"
          ? meta.tone
          : "core";
      compiledSteps.push({
        text: txt,
        isFinal: false,
        markTag: typeof meta?.mark_tag === "string" ? meta.mark_tag.trim().slice(0, 14) : "",
        tone,
      });
    }

    const assignedSet = new Set<number>();
    opts.beats.forEach((beat, bIdx) => {
      const ids: number[] = [];
      if (Array.isArray(beat.step_indices)) {
        for (const rawIdx of beat.step_indices) {
          const i = Math.floor(Number(rawIdx));
          if (i >= 0 && i < compiledSteps.length && !assignedSet.has(i)) {
            ids.push(i);
            assignedSet.add(i);
          }
        }
      }
      beatStepIdMap[bIdx] = ids;
    });

    const unassigned = compiledSteps.map((_, i) => i).filter((i) => !assignedSet.has(i));
    if (unassigned.length > 0 && opts.beats.length > 0) {
      const workingBeatIndices = opts.beats
        .map((b, i) => ({ b, i }))
        .filter(({ b, i }) => b.kind !== "intro" && b.kind !== "read_line" && b.kind !== "examiner_note" && i >= 0)
        .map(({ i }) => i);
      let fallbackBeatIdx = Math.max(0, opts.beats.length - 1);
      for (let bi = opts.beats.length - 1; bi >= 0; bi--) {
        if (opts.beats[bi].kind !== "examiner_note") {
          fallbackBeatIdx = bi;
          break;
        }
      }
      const targets = workingBeatIndices.length > 0 ? workingBeatIndices : [fallbackBeatIdx];
      unassigned.forEach((stepIdx, pos) => {
        const targetBeat = targets[Math.min(targets.length - 1, Math.floor((pos * targets.length) / unassigned.length))];
        beatStepIdMap[targetBeat] = beatStepIdMap[targetBeat] || [];
        beatStepIdMap[targetBeat].push(stepIdx);
      });
    }
  } else {
    opts.beats.forEach((beat, bIdx) => {
      const ids: number[] = [];
      if (Array.isArray(beat.step_lines) && beat.step_lines.length > 0) {
        for (const line of beat.step_lines) {
          const txt = String(line || "").trim();
          if (txt) {
            ids.push(compiledSteps.length);
            compiledSteps.push({ text: txt, isFinal: false, markTag: "", tone: "core" });
          }
        }
      } else if (Array.isArray(beat.handwriting_zones) && beat.handwriting_zones.length > 0) {
        for (const z of beat.handwriting_zones) {
          const txt = String(z?.text || "").trim();
          if (txt) {
            ids.push(compiledSteps.length);
            compiledSteps.push({ text: txt, isFinal: false, markTag: "", tone: "core" });
          }
        }
      }
      beatStepIdMap[bIdx] = ids;
    });
  }

  // Append ONE clean final answer line at the end if not already identical to last step
  const cleanFinalAnswer = (opts.finalAnswer || "").trim();
  if (cleanFinalAnswer) {
    const lastStep = compiledSteps[compiledSteps.length - 1];
    const alreadyExact =
      lastStep &&
      lastStep.text.toLowerCase().replace(/\s+/g, "") ===
        cleanFinalAnswer.toLowerCase().replace(/\s+/g, "");
    if (alreadyExact) {
      lastStep.isFinal = true;
      lastStep.tone = "answer";
    } else {
      const finalIdx = compiledSteps.length;
      compiledSteps.push({
        text: cleanFinalAnswer,
        isFinal: true,
        markTag: opts.showMarkBadges === false ? "" : "[A1]",
        tone: "answer",
      });
      // Attach final answer to the last answer/working beat — NEVER to a closing examiner_note beat!
      let targetAnswerBeatIdx = -1;
      for (let bi = opts.beats.length - 1; bi >= 0; bi--) {
        if (opts.beats[bi].kind === "answer") {
          targetAnswerBeatIdx = bi;
          break;
        }
      }
      if (targetAnswerBeatIdx < 0) {
        for (let bi = opts.beats.length - 1; bi >= 0; bi--) {
          if (opts.beats[bi].kind !== "examiner_note") {
            targetAnswerBeatIdx = bi;
            break;
          }
        }
      }
      if (targetAnswerBeatIdx < 0) targetAnswerBeatIdx = Math.max(0, opts.beats.length - 1);
      beatStepIdMap[targetAnswerBeatIdx] = beatStepIdMap[targetAnswerBeatIdx] || [];
      beatStepIdMap[targetAnswerBeatIdx].push(finalIdx);
    }
  } else if (compiledSteps.length > 0) {
    compiledSteps[compiledSteps.length - 1].isFinal = true;
  }

  // Build normalized beat data (highlights + pre-compiled fixed-seed hand-drawn diagram cues + step indices)
  const cropBoxForCues = clampedCropBox
    ? {
        y: clampedCropBox[0] / 1000,
        x: clampedCropBox[1] / 1000,
        h: Math.max(0.15, (clampedCropBox[2] - clampedCropBox[0]) / 1000),
        w: Math.max(0.25, (clampedCropBox[3] - clampedCropBox[1]) / 1000),
      }
    : { x: 0.05, y: 0.06, w: 0.90, h: 0.82 };

  const normalizedBeats = opts.beats.map((beat, bIdx) => {
    const highlights: DirectPdfNormalizedHighlight[] = [];
    if (Array.isArray(beat.highlights)) {
      for (const h of beat.highlights) {
        const norm = normalizeHighlightBox(h);
        if (norm) highlights.push(norm);
      }
    }
    const rawCues: DirectPdfDiagramCue[] = Array.isArray(beat.diagram_cues)
      ? beat.diagram_cues.slice(0, 12)
      : [];

    // Map cues into target SVG space (full-page for on_paper; crop-relative for split_whiteboard)
    const mappedElements: AnimatedDiagramElement[] = rawCues.map((c, cIdx) => {
      const mx = (v: number) =>
        useOnPaperMode ? cropBoxForCues.x + Math.max(0.01, Math.min(0.99, v)) * cropBoxForCues.w : v;
      const my = (v: number) =>
        useOnPaperMode ? cropBoxForCues.y + Math.max(0.01, Math.min(0.99, v)) * cropBoxForCues.h : v;
      return {
        id: `b${bIdx}_c${cIdx}`,
        kind: c.kind || "arrow",
        x1: mx(Number(c.x1) || 0.5),
        y1: my(Number(c.y1) || 0.5),
        x2: c.x2 !== undefined ? mx(Number(c.x2)) : undefined,
        y2: c.y2 !== undefined ? my(Number(c.y2)) : undefined,
        points: Array.isArray(c.points)
          ? c.points
              .filter((p) => Array.isArray(p) && p.length >= 2)
              .map(([px, py]) => [mx(Number(px)), my(Number(py))] as [number, number])
          : undefined,
        text: c.text,
        dashed: Boolean(c.dashed),
        tone: c.tone || (c.kind === "checkmark" ? "red" : "green"),
        order: c.order,
      };
    });

    const compiledCues = compileAnimatedDiagramElements(mappedElements, {
      width: 1000,
      height: 1000,
      seed: 2024 + bIdx * 37,
      roughness: 0.85,
    }).map((item) => ({
      ...item,
      labelTokens: item.label ? tokenizeDiagramLabel(item.label.text) : undefined,
    }));

    return {
      id: beat.id || `beat_${bIdx + 1}`,
      kind: beat.kind || "working",
      stepIds: beatStepIdMap[bIdx] || [],
      highlights,
      compiledCues,
    };
  });

  const cleanStrategyPlan = Array.isArray(opts.strategyPlan)
    ? opts.strategyPlan.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 4)
    : [];
  const cleanExaminerTrap = (opts.examinerTrap || "").trim();
  const cleanMcqOptions =
    opts.mcqElimination && Array.isArray(opts.mcqElimination.options)
      ? opts.mcqElimination.options
          .map((o) => ({
            letter: String(o.letter || "").trim().toUpperCase().slice(0, 2),
            status: o.status === "correct" ? "correct" : "eliminated",
            reason: String(o.reason || "").trim().slice(0, 72),
          }))
          .filter((o) => Boolean(o.letter))
          .slice(0, 5)
      : [];

  const cleanCustomStrokes: DirectPdfCustomStroke[] = Array.isArray(opts.customStrokes)
    ? opts.customStrokes
        .filter((s) => s && Array.isArray(s.points) && s.points.length >= 2)
        .slice(0, 120)
    : [];

  // Resolve Writing Style (all 4 offline bundled handwriting families), Semantic Ink Palette & Exam Board Badge
  const typo = resolvePaperHandwritingTypography(opts.writingStyle || "student", opts.isRtl);
  const fallbackPaletteId: InkPaletteId =
    opts.paperStyle === "chalkboard"
      ? "dark_chalkboard"
      : opts.paperStyle === "lined_paper"
        ? "classic_exam"
        : "et_physics";
  const inkCfg = getInkPaletteConfig(opts.inkPalette || fallbackPaletteId);
  const boardCfg = getExamBoardConfig(opts.examBoard);
  const archetypeCfg = getPaperArchetypeConfig(opts.paperArchetype);
  const examBadgeText =
    (opts.examBoardBadge || "").trim() ||
    [
      boardCfg.id !== "auto" ? boardCfg.shortBadge : "",
      archetypeCfg.id !== "auto" ? archetypeCfg.shortLabel : "",
    ]
      .filter(Boolean)
      .join(" · ");

  const fallbackDurationsMs = opts.beats.map(estimateBeatDurationMs);
  const dirAttr = opts.isRtl ? "rtl" : "ltr";
  const uiFontFamily = opts.isRtl
    ? "'Noto Naskh Arabic', 'Amiri', system-ui, sans-serif"
    : "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif";
  const handFontFamily = typo.fontFamily;
  const googleFontsLink = typo.googleFontsLinkHtml;
  const embeddedFontCss = typo.offlineFontFaceCss
    ? `<style id="offline-handwriting-fonts">${typo.offlineFontFaceCss}</style>`
    : "";

  const penPrimaryColor = inkCfg.coreInk || "#1E3A8A";
  // Realistic angled GoodNotes Apple-Pencil / Fountain Stylus SVG
  const penSvg =
    opts.penStyle === "none"
      ? ""
      : `<svg width="86" height="86" viewBox="0 0 110 110" fill="none" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;filter:drop-shadow(4px 8px 7px rgba(15,23,42,0.34));">
          <path d="M2 2 L17 8 L8 17 Z" fill="#1E293B"/>
          <circle cx="2.5" cy="2.5" r="2.2" fill="${penPrimaryColor}"/>
          <path d="M12 12 L84 84 L95 73 L23 1 Z" fill="#FFFFFF" stroke="#475569" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M22 22 L33 11 L40 18 L29 29 Z" fill="${penPrimaryColor}" opacity="0.92"/>
          <path d="M14 14 L86 86" stroke="#CBD5E1" stroke-width="1.2" opacity="0.7"/>
          <path d="M74 74 L84 84 L95 73 L85 63 Z" fill="#FF6B00"/>
        </svg>`;

  const payload = {
    mode: useOnPaperMode ? "on_paper" : "split_whiteboard",
    beats: normalizedBeats,
    steps: compiledSteps,
    strategyPlan: cleanStrategyPlan,
    examinerTrap: cleanExaminerTrap,
    mcqOptions: cleanMcqOptions,
    writableZones: cleanWritableZones,
    dottedLines: cleanDottedLines,
    answerLine: cleanAnswerLine,
    customStrokes: cleanCustomStrokes,
    stepAccentCycle: inkCfg.stepAccentCycle,
    fallbackDurationsMs,
    isRtl: opts.isRtl,
    hasPreCropped,
    cropBoxNorm1000: clampedCropBox ?? null,
    aspectRatio: opts.aspectRatio,
    questionNumber: opts.questionNumber,
    questionTitle: opts.questionTitle,
    questionSummary: (opts.questionSummary || "").trim(),
    pageNumber: opts.pageNumber,
    debugBoxes: Boolean(opts.debugBoxes),
    penEnabled: opts.penStyle !== "none",
    showMarkBadges: opts.showMarkBadges !== false,
    writingSizeMult: typo.sizeMultiplier,
    ink: {
      core: inkCfg.coreInk,
      formula: inkCfg.formulaInk,
      trap: inkCfg.trapInk,
      answer: inkCfg.answerInk,
      muted: inkCfg.mutedInk,
      markText: inkCfg.markTagText,
      isDark: inkCfg.isDark,
    },
  };

  const isPortrait = opts.aspectRatio === "9:16" || opts.aspectRatio === "4:5";
  const topPanelFlexBasis = isPortrait ? "42%" : "48%";
  const deskBg = inkCfg.isDark ? "#0D111A" : "#E8E3D9";
  const veilBg = inkCfg.isDark ? "#0D111A" : "#FAF8F4";

  return `<!DOCTYPE html>
<html lang="${opts.isRtl ? "ar" : "en"}" dir="${dirAttr}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(opts.questionNumber)} — ${escapeHtml(opts.paperTitle)}</title>
  ${embeddedFontCss}
  ${googleFontsLink}
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: ${useOnPaperMode ? deskBg : inkCfg.frameBg};
      font-family: ${uiFontFamily};
      -webkit-font-smoothing: antialiased;
      user-select: none;
    }

    /* ================================================================
       MODE 1: GENUINE DIRECT-ON-PDF PAPER CAMERA + LIVE HANDWRITING
       ================================================================ */
    #on-paper-stage {
      position: relative;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: radial-gradient(circle at 50% 35%, ${inkCfg.isDark ? "#171E2E" : "#F2EEE6"}, ${deskBg});
      display: flex;
      align-items: flex-start;
      justify-content: center;
    }

    #paper-hud-top {
      position: absolute;
      top: 12px;
      left: 18px;
      right: 18px;
      z-index: 40;
      display: flex;
      align-items: center;
      justify-content: space-between;
      pointer-events: none;
    }
    .hud-tag {
      background: rgba(15, 23, 42, 0.84);
      color: #F8FAFC;
      padding: 5px 12px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.02em;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      box-shadow: 0 4px 12px rgba(15,23,42,0.18);
    }
    .hud-sub {
      background: rgba(255, 255, 255, 0.90);
      color: #334155;
      padding: 4px 11px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      border: 1px solid rgba(148, 163, 184, 0.35);
      max-width: 48%;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    #camera-world {
      position: absolute;
      inset: 0;
      transform-origin: 0 0;
      will-change: transform;
    }

    #paper-sheet-wrap {
      position: relative;
      display: inline-block;
      background: #FFFFFF;
      box-shadow: 0 18px 48px rgba(15, 23, 42, 0.24), 0 2px 8px rgba(15, 23, 42, 0.12);
      border-radius: 4px;
    }

    #paper-full-img {
      display: block;
      width: 100%;
      height: auto;
      user-select: none;
      pointer-events: none;
    }

    #paper-hl-layer, #paper-cue-svg, #paper-ink-layer, #paper-custom-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    #paper-hl-layer { z-index: 6; }
    #paper-cue-svg { z-index: 10; overflow: visible; }
    #paper-ink-layer { z-index: 14; }
    #paper-custom-svg { z-index: 18; overflow: visible; }

    /* Real handwritten lines written directly onto PDF blank space / dotted lines */
    .pdf-ink-line {
      position: absolute;
      font-family: ${handFontFamily};
      font-weight: ${typo.fontWeight};
      line-height: 1.38;
      letter-spacing: ${typo.letterSpacing};
      color: ${inkCfg.coreInk};
      white-space: pre-wrap;
      word-break: break-word;
      transform-origin: left center;
      opacity: 0;
      pointer-events: none;
    }
    .pdf-ink-text {
      display: inline-block;
      max-width: 100%;
    }
    .hw-tok {
      display: inline-block;
      opacity: 0;
      clip-path: inset(0 100% 0 0);
      will-change: opacity, clip-path;
      vertical-align: baseline;
    }
    .hw-sp {
      white-space: pre-wrap;
    }
    .pdf-ink-mark {
      position: absolute;
      right: -4px;
      top: 0;
      transform: translateX(100%);
      font-family: ${handFontFamily};
      font-size: 0.72em;
      font-weight: 700;
      color: #DC2626;
      opacity: 0.88;
      padding-left: 8px;
      white-space: nowrap;
    }
    .pdf-final-loop {
      position: absolute;
      inset: -6px -12px;
      width: calc(100% + 24px);
      height: calc(100% + 12px);
      pointer-events: none;
      overflow: visible;
    }

    /* Slide-in lined rough-work pad when steps overflow PDF blank space */
    #overflow-rough-pad {
      position: absolute;
      right: 18px;
      bottom: 18px;
      width: min(44vw, 560px);
      max-height: 62vh;
      background-color: #FFFDF7;
      background-image: repeating-linear-gradient(
        to bottom,
        transparent 0px,
        transparent 33px,
        rgba(59, 130, 246, 0.14) 33px,
        rgba(59, 130, 246, 0.14) 34px
      );
      border: 1px solid #D6D3C4;
      border-radius: 6px;
      box-shadow: 0 14px 36px rgba(15, 23, 42, 0.22);
      padding: 16px 20px 18px 28px;
      z-index: 32;
      opacity: 0;
      transform: translateX(36px);
      overflow: hidden;
      display: none;
    }
    #overflow-rough-pad::before {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      left: 18px;
      width: 1.5px;
      background: rgba(239, 68, 68, 0.32);
    }
    .rough-pad-hdr {
      font-family: ${handFontFamily};
      font-size: 16px;
      font-weight: 700;
      color: #B91C1C;
      margin-bottom: 8px;
      text-decoration: underline;
      text-decoration-style: wavy;
      text-underline-offset: 4px;
    }
    #rough-pad-lines {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    /* ================================================================
       MODE 2: CARD-FREE GOODNOTES SPLIT PAPER (FALLBACK FOR DENSE MCQs)
       ================================================================ */
    #split-viewport {
      width: 100vw;
      height: 100vh;
      padding: ${isPortrait ? "12px 14px" : "12px 20px"};
      display: flex;
      flex-direction: column;
      gap: 10px;
      overflow: hidden;
    }

    #top-header {
      flex: 0 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 4px 10px;
    }
    .q-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .q-num-tag {
      background: #0F172A;
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: 6px;
    }
    .exam-board-tag {
      font-size: 11px;
      font-weight: 700;
      color: ${inkCfg.badgeText};
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .q-meta-right {
      font-size: 12px;
      font-weight: 600;
      color: ${inkCfg.mutedInk};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 48%;
    }

    #split-body {
      flex: 1 1 0;
      min-height: 0;
      display: flex;
      flex-direction: ${isPortrait ? "column" : "row"};
      gap: 12px;
      overflow: hidden;
    }

    #question-panel {
      flex: 0 0 ${topPanelFlexBasis};
      min-height: 0;
      min-width: 0;
      background: #FFFFFF;
      border: 1px solid ${inkCfg.cropCardBorder};
      border-radius: 10px;
      padding: ${isPortrait ? "8px 12px" : "12px 14px"};
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: hidden;
      box-shadow: 0 3px 14px rgba(15, 23, 42, 0.06);
    }

    #crop-stage {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      max-width: 100%;
      max-height: 100%;
      overflow: hidden;
    }
    #crop-stage.debug-active {
      outline: 2px solid #EF4444;
    }

    #question-img {
      display: block;
      max-width: 100%;
      max-height: ${isPortrait ? "calc(42vh - 20px)" : "calc(100vh - 96px)"};
      width: auto;
      height: auto;
      object-fit: contain;
    }

    #highlight-layer, #split-cue-svg {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    #highlight-layer { z-index: 5; }
    #split-cue-svg { z-index: 8; width: 100%; height: 100%; overflow: visible; }

    /* CARD-FREE GOODNOTES NOTEBOOK WHITEBOARD (Zero boxed UI cards!) */
    #whiteboard-panel {
      flex: 1 1 0;
      min-height: 0;
      background-color: ${inkCfg.isDark ? inkCfg.boardBg : "#FFFEFA"};
      background-image: ${
        opts.paperStyle === "lined_paper" || !opts.paperStyle
          ? inkCfg.isDark
            ? "repeating-linear-gradient(to bottom, transparent 0px, transparent 41px, rgba(148,163,184,0.12) 41px, rgba(148,163,184,0.12) 42px)"
            : "repeating-linear-gradient(to bottom, transparent 0px, transparent 41px, rgba(59,130,246,0.13) 41px, rgba(59,130,246,0.13) 42px)"
          : inkCfg.boardPatternCss
      };
      background-size: ${opts.paperStyle === "lined_paper" || !opts.paperStyle ? "100% 42px" : "24px 24px"};
      border: 1px solid ${inkCfg.boardBorder};
      border-radius: 10px;
      padding: 14px 26px 14px 52px;
      display: flex;
      flex-direction: column;
      position: relative;
      overflow: hidden;
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
    }
    /* Classic notebook red margin line */
    #whiteboard-panel::before {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      left: 36px;
      width: 1.5px;
      background: ${inkCfg.isDark ? "rgba(248, 113, 113, 0.25)" : "rgba(239, 68, 68, 0.28)"};
    }

    #steps-scroll-box {
      position: relative;
      flex: 1 1 0;
      min-height: 0;
      overflow: hidden;
    }

    #steps-stack {
      display: flex;
      flex-direction: column;
      gap: ${isPortrait ? "14px" : "18px"};
      align-items: flex-start;
      width: 100%;
      padding: 6px 8px 34px 4px;
      will-change: transform;
    }

    /* Card-free handwritten working line with clean gutter & generous notebook breathing room */
    .hand-row {
      width: 100%;
      display: flex;
      align-items: flex-start;
      gap: 14px;
      padding: 3px 4px;
      opacity: 0;
      transform: translateY(4px);
    }
    .hand-row.is-new-part {
      margin-top: 20px;
      padding-top: 14px;
      border-top: 1px dashed ${inkCfg.isDark ? "rgba(148, 163, 184, 0.25)" : "rgba(148, 163, 184, 0.42)"};
    }
    .hand-margin-num {
      flex: 0 0 34px;
      width: 34px;
      text-align: right;
      padding-top: 3px;
      font-family: ${handFontFamily};
      font-size: ${isPortrait ? "19px" : "22px"};
      font-weight: 700;
      color: ${inkCfg.mutedInk};
      opacity: 0.72;
    }
    .hand-text-wrap {
      flex: 1 1 auto;
      min-width: 0;
      position: relative;
      display: block;
    }
    .hand-text {
      display: inline;
      font-family: ${handFontFamily};
      font-size: ${isPortrait ? `${Math.round(24 * typo.sizeMultiplier)}px` : `${Math.round(26 * typo.sizeMultiplier)}px`};
      font-weight: ${Math.max(400, typo.fontWeight)};
      line-height: ${typo.lineHeight};
      letter-spacing: ${typo.letterSpacing};
      color: ${inkCfg.coreInk};
      white-space: pre-wrap;
      word-break: break-word;
    }
    .hand-row.tone-formula .hand-text {
      color: ${inkCfg.formulaInk};
      text-decoration: underline;
      text-decoration-color: rgba(37, 99, 235, 0.35);
      text-underline-offset: 6px;
    }
    .hand-row.tone-trap .hand-text {
      color: ${inkCfg.trapInk};
    }
    .hand-row.is-final {
      margin-top: 20px;
      margin-bottom: 18px;
      padding: 8px 16px 12px 16px;
      width: auto;
      max-width: 96%;
      position: relative;
    }
    .hand-row.is-final.is-long-final {
      padding: 6px 4px 14px 4px;
      width: 100%;
    }
    .hand-row.is-final .hand-text {
      color: ${inkCfg.answerInk};
      font-weight: 700;
      font-size: ${isPortrait ? `${Math.round(25 * typo.sizeMultiplier)}px` : `${Math.round(28 * typo.sizeMultiplier)}px`};
    }
    .hand-intro-hdr {
      font-family: ${handFontFamily};
      font-size: ${isPortrait ? `${Math.round(20 * typo.sizeMultiplier)}px` : `${Math.round(22 * typo.sizeMultiplier)}px`};
      font-weight: 700;
      color: ${inkCfg.formulaInk};
      opacity: 0;
      margin-bottom: 6px;
      border-bottom: 1.5px dashed rgba(37, 99, 235, 0.35);
      padding-bottom: 4px;
      display: inline-block;
    }
    .pdf-final-underline {
      position: absolute;
      left: 0;
      right: 0;
      bottom: -5px;
      width: 100%;
      height: 11px;
      pointer-events: none;
      overflow: visible;
    }
    .hand-mark-tag {
      flex: 0 0 auto;
      margin-left: auto;
      font-family: ${handFontFamily};
      font-size: 18px;
      font-weight: 700;
      color: #DC2626;
      opacity: 0.85;
      padding-left: 12px;
      padding-top: 4px;
      white-space: nowrap;
    }

    /* Handwritten spoken Examiner Note (beat-synced, never pops up silently) */
    .hand-trap-note {
      margin-top: 18px;
      width: 100%;
      padding: 10px 14px;
      border-left: 3.5px solid ${inkCfg.trapInk};
      border-radius: 0 8px 8px 0;
      background: ${inkCfg.isDark ? "rgba(251, 191, 36, 0.10)" : "rgba(254, 243, 199, 0.52)"};
      font-family: ${handFontFamily};
      font-size: ${isPortrait ? `${Math.round(19 * typo.sizeMultiplier)}px` : `${Math.round(21 * typo.sizeMultiplier)}px`};
      line-height: 1.58;
      color: ${inkCfg.trapInk};
      opacity: 0;
      display: flex;
      align-items: baseline;
      gap: 8px;
      transition: box-shadow 0.25s ease;
    }
    .hand-trap-note.speaking-now {
      box-shadow: 0 0 0 2px rgba(217, 119, 6, 0.28);
    }
    .hand-trap-star {
      font-weight: 700;
      font-style: normal;
      text-decoration: underline;
      flex-shrink: 0;
    }
    #on-paper-note-banner {
      position: absolute;
      left: 22px;
      right: 22px;
      bottom: 18px;
      z-index: 38;
      padding: 11px 18px;
      border-left: 4px solid ${inkCfg.trapInk};
      border-radius: 8px;
      background: rgba(255, 251, 235, 0.96);
      box-shadow: 0 10px 28px rgba(15, 23, 42, 0.18);
      font-family: ${handFontFamily};
      font-size: ${isPortrait ? `${Math.round(19 * typo.sizeMultiplier)}px` : `${Math.round(22 * typo.sizeMultiplier)}px`};
      line-height: 1.5;
      color: ${inkCfg.trapInk};
      opacity: 0;
      transform: translateY(14px);
      pointer-events: none;
      display: flex;
      align-items: baseline;
      gap: 10px;
    }
    /* Smooth 450ms warm-paper crossfade veil between stitched question clips */
    #paper-crossfade-veil {
      position: fixed;
      inset: 0;
      background: ${veilBg};
      z-index: 120;
      pointer-events: none;
      opacity: 0;
      will-change: opacity;
    }

    /* MCQ handwritten elimination row (unboxed, organic strikethrough + hand circle) */
    .mcq-hand-row {
      width: 100%;
      display: flex;
      flex-wrap: wrap;
      gap: 18px;
      margin-bottom: 6px;
      font-family: ${handFontFamily};
      font-size: 22px;
    }
    .mcq-hand-item {
      position: relative;
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      padding: 2px 8px;
      color: ${inkCfg.coreInk};
      transition: opacity 0.25s ease;
    }
    .mcq-hand-item.is-eliminated {
      opacity: 0.48;
      text-decoration: line-through;
      text-decoration-color: #DC2626;
      text-decoration-thickness: 2.5px;
    }
    .mcq-hand-item.is-correct {
      color: ${inkCfg.answerInk};
      font-weight: 700;
      border: 2.5px solid #059669;
      border-radius: 999px;
      padding: 2px 14px;
    }

    /* Proper Physics & Math Typesetting: Stacked Fractions, Nuclides, Subscripts, Superscripts */
    .m-frac {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      vertical-align: middle;
      margin: 0 3px;
      line-height: 1.02;
      font-size: 0.84em;
    }
    .m-frac .m-num {
      border-bottom: 2px solid currentColor;
      padding: 0 4px 1px;
    }
    .m-frac .m-den {
      padding: 1px 4px 0;
    }
    .m-nuclide {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-end;
      vertical-align: middle;
      line-height: 0.92;
      font-size: 0.62em;
      font-weight: 700;
      margin-right: 1px;
    }
    sub, sup {
      font-size: 0.66em;
      line-height: 0;
      position: relative;
      vertical-align: baseline;
    }
    sup { top: -0.48em; }
    sub { bottom: -0.22em; }

    /* Highlight strokes */
    .hl-box {
      position: absolute;
      border-radius: 4px;
      transform-origin: left center;
      transform: scaleX(0);
      opacity: 0;
      mix-blend-mode: multiply;
    }
    .hl-box.debug-hl {
      border: 2px solid #EAB308 !important;
      mix-blend-mode: normal;
    }

    /* Floating Stylus Pen */
    #writing-pen {
      position: fixed;
      top: 0;
      left: 0;
      z-index: 90;
      pointer-events: none;
      opacity: 0;
      transform-origin: 2px 2px;
      will-change: transform, opacity;
    }
  </style>
</head>
<body>
  ${
    useOnPaperMode
      ? `
  <div id="on-paper-stage">
    <div id="paper-hud-top">
      <div class="hud-tag">
        <span>${escapeHtml(opts.questionNumber)}</span>
        ${examBadgeText ? `<span style="opacity:0.75;font-weight:600;font-size:11px;">· ${escapeHtml(examBadgeText)}</span>` : ""}
      </div>
      <div class="hud-sub">${escapeHtml(opts.questionTitle)} · Page ${opts.pageNumber}</div>
    </div>

    <div id="camera-world">
      <div id="paper-sheet-wrap">
        <img id="paper-full-img" src="${activeQuestionImageSrc}" alt="${escapeHtml(opts.questionNumber)}" />
        <div id="paper-hl-layer"></div>
        <svg id="paper-cue-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none"></svg>
        <div id="paper-ink-layer"></div>
        <svg id="paper-custom-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none"></svg>
      </div>
    </div>

    <div id="overflow-rough-pad">
      <div class="rough-pad-hdr">Working Continuation (${escapeHtml(opts.questionNumber)})</div>
      <div id="rough-pad-lines"></div>
    </div>
    ${
      cleanExaminerTrap
        ? `<div id="on-paper-note-banner"><span class="hand-trap-star">Note:</span><span id="on-paper-note-text"></span></div>`
        : ""
    }
  </div>`
      : `
  <div id="split-viewport">
    <div id="top-header">
      <div class="q-title-wrap">
        <span class="q-num-tag">${escapeHtml(opts.questionNumber)}</span>
        ${examBadgeText ? `<span class="exam-board-tag">${escapeHtml(examBadgeText)}</span>` : ""}
      </div>
      <div class="q-meta-right">${escapeHtml(opts.questionTitle)} · Page ${opts.pageNumber}</div>
    </div>

    <div id="split-body">
      <div id="question-panel">
        <div id="crop-stage" class="${opts.debugBoxes ? "debug-active" : ""}">
          <img id="question-img" src="${activeQuestionImageSrc}" alt="${escapeHtml(opts.questionNumber)}" />
          <div id="highlight-layer"></div>
          <svg id="split-cue-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none"></svg>
        </div>
      </div>

      <div id="whiteboard-panel">
        <div id="steps-scroll-box">
          <div id="steps-stack"></div>
        </div>
      </div>
    </div>
  </div>`
  }

  <div id="writing-pen">${penSvg}</div>
  <div id="paper-crossfade-veil"></div>

  <script>
    (function () {
      const DATA = ${safeJsonForInlineScript(payload)};
      const HL_COLORS = {
        yellow: "rgba(250, 204, 21, 0.30)",
        green: "rgba(74, 222, 128, 0.26)",
        pink: "rgba(244, 114, 182, 0.24)",
        blue: "rgba(96, 165, 250, 0.26)",
      };
      const CUE_COLORS = {
        blue: "#2563EB",
        red: "#DC2626",
        green: "#059669",
        orange: "#EA580C",
      };

      const penEl = document.getElementById("writing-pen");
      let beatPlans = [];
      let totalDurationMs = 1500;
      let built = false;
      let rafId = null;
      let startPerf = 0;

      // Proper Physics & Math Formatter: 66_29Cu -> stacked nuclide, R_T -> subscript, 3/5 -> stacked fraction
      function escapeStr(s) {
        return String(s || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
      }

      function formatMathHtml(raw) {
        let s = escapeStr(raw);
        // Clean arrows & operators
        s = s.replace(/=&gt;/g, "⇒").replace(/-&gt;/g, "→").replace(/&lt;=/g, "≤").replace(/&gt;=/g, "≥").replace(/!=/g, "≠");
        // Greek & physics symbols when standalone words
        s = s.replace(/\\b(?:Delta|DELTA)\\b/g, "Δ")
             .replace(/\\blambda\\b/gi, "λ")
             .replace(/\\btheta\\b/gi, "θ")
             .replace(/\\bomega\\b/g, "ω")
             .replace(/\\bOmega\\b/g, "Ω")
             .replace(/\\bpi\\b/g, "π");
        // Stacked nuclear notation: 66_29Cu or A_Z X
        s = s.replace(/\\b(\\d{1,3}|A)_(\\d{1,3}|Z)\\s*([A-Z][a-z]?)\\b/g, function (_, top, bot, sym) {
          return '<span class="m-nuclide"><span>' + top + '</span><span>' + bot + '</span></span>' + sym;
        });
        // Stacked fractions: (expr)/(expr) or simple number/symbol fractions like 3/5, V/R
        s = s.replace(/\\(([^()]{1,22})\\)\\s*\\/\\s*\\(([^()]{1,22})\\)/g, function (_, n, d) {
          return '<span class="m-frac"><span class="m-num">' + n + '</span><span class="m-den">' + d + '</span></span>';
        });
        s = s.replace(/(^|[\\s=(+-])(\\d{1,4}|[A-Za-z](?:_[A-Za-z0-9]{1,3})?)\\/(\\d{1,4}|[A-Za-z](?:_[A-Za-z0-9]{1,3})?)(?=[\\s),.;=+]|$)/g, function (_, pre, n, d) {
          return pre + '<span class="m-frac"><span class="m-num">' + n + '</span><span class="m-den">' + d + '</span></span>';
        });
        // Superscripts: x^2, 10^-3, m s^-1, β^-
        s = s.replace(/([A-Za-z0-9)β])\\^\\{([^}]+)\\}/g, "$1<sup>$2</sup>");
        s = s.replace(/([A-Za-z0-9)β])\\^(-?\\d+|[+-]|[a-zA-Z])/g, "$1<sup>$2</sup>");
        // Subscripts: R_T, V_1, E_k, I_max
        s = s.replace(/([A-Za-z])_\\{([^}]+)\\}/g, "$1<sub>$2</sub>");
        s = s.replace(/([A-Za-z])_([A-Za-z0-9]{1,4})\\b/g, "$1<sub>$2</sub>");
        // Common un-underscored physics subscripts when standalone tokens (FD -> F_D, RT -> R_T, Ek -> E_k)
        s = s.replace(/\\bF(D|T|net|max)\\b/g, "F<sub>$1</sub>");
        s = s.replace(/\\bR(T|tot|eff)\\b/g, "R<sub>$1</sub>");
        s = s.replace(/\\bE(k|p|K|P)\\b/g, "E<sub>$1</sub>");
        // Clean multiplication asterisk between digits/variables
        s = s.replace(/(\\d|\\))\\s*\\*\\s*(\\d|\\()/g, "$1 × $2");
        return s;
      }

      // Organic hand-drawn emerald emphasis: sketchy ellipse loop for short answers, crisp double-underline for long multi-part answers!
      function createFinalEmphasisSvg(color, textLen) {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        const path = document.createElementNS(ns, "path");
        const strokeCol = color || "#059669";
        if ((textLen || 0) > 26) {
          svg.setAttribute("class", "pdf-final-underline");
          svg.setAttribute("viewBox", "0 0 300 12");
          svg.setAttribute("preserveAspectRatio", "none");
          path.setAttribute("d", "M 2 3 Q 150 1 298 3.5 M 6 9 Q 150 7.5 294 9.5");
          path.setAttribute("fill", "none");
          path.setAttribute("stroke", strokeCol);
          path.setAttribute("stroke-width", "2.4");
          path.setAttribute("stroke-linecap", "round");
          path.setAttribute("stroke-dasharray", "620");
          path.setAttribute("stroke-dashoffset", "620");
          svg.appendChild(path);
          return { svg, path, len: 620, isLong: true };
        }
        svg.setAttribute("class", "pdf-final-loop");
        svg.setAttribute("viewBox", "0 0 240 60");
        svg.setAttribute("preserveAspectRatio", "none");
        path.setAttribute(
          "d",
          "M 14 14 C 60 3, 185 4, 226 14 C 238 22, 236 44, 222 50 C 175 58, 52 57, 14 48 C 3 40, 4 19, 18 11"
        );
        path.setAttribute("fill", "rgba(16, 185, 129, 0.08)");
        path.setAttribute("stroke", strokeCol);
        path.setAttribute("stroke-width", "2.6");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-dasharray", "640");
        path.setAttribute("stroke-dashoffset", "640");
        svg.appendChild(path);
        return { svg, path, len: 640, isLong: false };
      }

      // Render a pre-compiled fixed-seed Rough-style SVG diagram element (zero frame flicker!)
      // Supports axes, lines, smooth/dashed curves, arrows, plotted dots, circles, table checkmarks & math-subscript labels.
      function appendCompiledDiagramCue(svgEl, item) {
        const ns = "http://www.w3.org/2000/svg";
        const g = document.createElementNS(ns, "g");
        g.style.opacity = "0";

        let mainPath = null;
        let headPath = null;
        let dotEl = null;
        let labelGroup = null;

        if (item.pathD) {
          if (item.dashed) {
            const defs = document.createElementNS(ns, "defs");
            const mask = document.createElementNS(ns, "mask");
            const maskId = "dm-" + item.key;
            mask.setAttribute("id", maskId);
            const maskPath = document.createElementNS(ns, "path");
            maskPath.setAttribute("d", item.pathD);
            maskPath.setAttribute("fill", "none");
            maskPath.setAttribute("stroke", "#FFFFFF");
            maskPath.setAttribute("stroke-width", String((item.strokeWidth || 4.6) + 8));
            maskPath.setAttribute("stroke-linecap", "round");
            maskPath.setAttribute("stroke-dasharray", String(item.pathLength || 300));
            maskPath.setAttribute("stroke-dashoffset", String(item.pathLength || 300));
            mask.appendChild(maskPath);
            defs.appendChild(mask);
            g.appendChild(defs);

            const visPath = document.createElementNS(ns, "path");
            visPath.setAttribute("d", item.pathD);
            visPath.setAttribute("fill", "none");
            visPath.setAttribute("stroke", item.color || "#1E8449");
            visPath.setAttribute("stroke-width", String(item.strokeWidth || 4.6));
            visPath.setAttribute("stroke-linecap", "round");
            visPath.setAttribute("stroke-linejoin", "round");
            visPath.setAttribute("stroke-dasharray", "13 10");
            visPath.setAttribute("mask", "url(#" + maskId + ")");
            g.appendChild(visPath);
            mainPath = maskPath;
          } else {
            mainPath = document.createElementNS(ns, "path");
            mainPath.setAttribute("d", item.pathD);
            mainPath.setAttribute("fill", "none");
            mainPath.setAttribute("stroke", item.color || "#1E8449");
            mainPath.setAttribute("stroke-width", String(item.strokeWidth || 4.6));
            mainPath.setAttribute("stroke-linecap", "round");
            mainPath.setAttribute("stroke-linejoin", "round");
            mainPath.setAttribute("stroke-dasharray", String(item.pathLength || 300));
            mainPath.setAttribute("stroke-dashoffset", String(item.pathLength || 300));
            g.appendChild(mainPath);
          }
        }

        if (item.headPathD) {
          headPath = document.createElementNS(ns, "path");
          headPath.setAttribute("d", item.headPathD);
          headPath.setAttribute("fill", "none");
          headPath.setAttribute("stroke", item.color || "#1E8449");
          headPath.setAttribute("stroke-width", String(item.strokeWidth || 4.6));
          headPath.setAttribute("stroke-linecap", "round");
          headPath.setAttribute("stroke-linejoin", "round");
          headPath.setAttribute("stroke-dasharray", String(item.headLength || 80));
          headPath.setAttribute("stroke-dashoffset", String(item.headLength || 80));
          g.appendChild(headPath);
        }

        if (item.dot) {
          dotEl = document.createElementNS(ns, "circle");
          dotEl.setAttribute("cx", String(item.dot.cx));
          dotEl.setAttribute("cy", String(item.dot.cy));
          dotEl.setAttribute("r", "0");
          dotEl.setAttribute("fill", item.color || "#1E8449");
          dotEl.setAttribute("stroke", "#FFFFFF");
          dotEl.setAttribute("stroke-width", "2.5");
          g.appendChild(dotEl);
        }

        if (item.label) {
          labelGroup = document.createElementNS(ns, "g");
          labelGroup.style.opacity = "0";
          const tokens = Array.isArray(item.labelTokens) ? item.labelTokens : [{ text: item.label.text }];
          const buildTextEl = (isHalo) => {
            const el = document.createElementNS(ns, "text");
            el.setAttribute("x", String(item.label.x));
            el.setAttribute("y", String(item.label.y));
            el.setAttribute("text-anchor", item.label.anchor || "start");
            el.setAttribute("font-size", "24");
            el.setAttribute("font-weight", "700");
            el.setAttribute("font-family", "${handFontFamily.replace(/"/g, "'")}");
            if (isHalo) {
              el.setAttribute("fill", "#FFFFFF");
              el.setAttribute("stroke", "#FFFFFF");
              el.setAttribute("stroke-width", "7");
              el.setAttribute("stroke-linejoin", "round");
            } else {
              el.setAttribute("fill", item.color || "#1E8449");
            }
            tokens.forEach((tk) => {
              const span = document.createElementNS(ns, "tspan");
              if (tk.script === "sub") {
                span.setAttribute("font-size", "0.72em");
                span.setAttribute("dy", "0.28em");
                span.textContent = tk.text;
                el.appendChild(span);
                const reset = document.createElementNS(ns, "tspan");
                reset.setAttribute("dy", "-0.28em");
                reset.textContent = "\\u200B";
                el.appendChild(reset);
              } else if (tk.script === "sup") {
                span.setAttribute("font-size", "0.72em");
                span.setAttribute("dy", "-0.38em");
                span.textContent = tk.text;
                el.appendChild(span);
                const reset = document.createElementNS(ns, "tspan");
                reset.setAttribute("dy", "0.38em");
                reset.textContent = "\\u200B";
                el.appendChild(reset);
              } else {
                span.textContent = tk.text;
                el.appendChild(span);
              }
            });
            return el;
          };
          labelGroup.appendChild(buildTextEl(true));
          labelGroup.appendChild(buildTextEl(false));
          g.appendChild(labelGroup);
        }

        svgEl.appendChild(g);
        return {
          g,
          svgEl,
          mainPath,
          pathLen: item.pathLength || 300,
          headPath,
          headLen: item.headLength || 80,
          dotEl,
          dotR: item.dot ? item.dot.r : 0,
          labelGroup,
        };
      }

      // Instant client-side pixel scanner: detects real dotted answer lines & open white working zones
      // directly from the rendered PDF page image (works even on Dokploy v5.4.1 without PyMuPDF /writable-zones!).
      function scanPdfImageWritableZones(imgEl, cb) {
        const result = { zones: [], dottedLines: [], answerLine: null };
        try {
          if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return result;
          const W = 480;
          const H = Math.max(240, Math.round(W * (imgEl.naturalHeight / imgEl.naturalWidth)));
          const canvas = document.createElement("canvas");
          canvas.width = W;
          canvas.height = H;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return result;
          ctx.drawImage(imgEl, 0, 0, W, H);
          const data = ctx.getImageData(0, 0, W, H).data;

          const xMin = Math.max(8, Math.floor(Math.max(0.06, cb.x) * W));
          const xMax = Math.min(W - 8, Math.ceil(Math.min(0.94, cb.x + cb.w) * W));
          const scanW = Math.max(40, xMax - xMin);
          const yStart = Math.max(8, Math.floor(cb.y * H));
          const yEnd = Math.min(Math.floor(0.895 * H), Math.ceil((cb.y + cb.h) * H));

          const rowDark = new Float32Array(H);
          const rowSpan = new Float32Array(H);
          const rowLeft = new Float32Array(H);
          const rowTrans = new Int32Array(H);

          for (let y = yStart; y < yEnd; y++) {
            let dark = 0;
            let firstX = -1;
            let lastX = -1;
            let prevDark = false;
            let trans = 0;
            const rowOff = y * W * 4;
            for (let x = xMin; x < xMax; x++) {
              const i = rowOff + x * 4;
              const lum = (data[i] + data[i + 1] + data[i + 2]) * 0.3333;
              const isDark = lum < 210;
              if (isDark) {
                dark++;
                if (firstX < 0) firstX = x;
                lastX = x;
              }
              if (isDark && !prevDark) trans++;
              prevDark = isDark;
            }
            rowDark[y] = dark / scanW;
            rowSpan[y] = firstX >= 0 ? (lastX - firstX) / W : 0;
            rowLeft[y] = firstX >= 0 ? firstX / W : 0.1;
            rowTrans[y] = trans;
          }

          // 1. Detect dotted/solid exam answer lines (thin 1-3px ink band with >= 10px pure white directly above)
          let y = yStart + 10;
          while (y < yEnd - 4) {
            if (rowDark[y] > 0.008 && rowSpan[y] >= 0.22) {
              let bandEnd = y;
              let maxSpan = rowSpan[y];
              let bestLeft = rowLeft[y];
              let maxTrans = rowTrans[y];
              while (bandEnd + 1 < yEnd && rowDark[bandEnd + 1] > 0.006) {
                bandEnd++;
                if (rowSpan[bandEnd] > maxSpan) {
                  maxSpan = rowSpan[bandEnd];
                  bestLeft = rowLeft[bandEnd];
                }
                if (rowTrans[bandEnd] > maxTrans) maxTrans = rowTrans[bandEnd];
              }
              const bandH = bandEnd - y + 1;
              if (bandH <= 4 && (maxTrans >= 10 || maxSpan >= 0.28)) {
                let clearAbove = 0;
                for (let k = y - 1; k >= Math.max(yStart, y - 18); k--) {
                  if (rowDark[k] <= 0.005) clearAbove++;
                  else break;
                }
                if (clearAbove >= 9) {
                  result.dottedLines.push({
                    x: Math.max(0.08, Math.min(0.65, bestLeft)),
                    y: Number(((y + bandEnd) * 0.5 / H).toFixed(4)),
                    width: Math.max(0.24, Math.min(0.84, maxSpan)),
                    is_final_answer_line: false,
                  });
                }
              }
              y = bandEnd + 2;
            } else {
              y++;
            }
          }

          if (result.dottedLines.length > 0) {
            const lastDl = result.dottedLines[result.dottedLines.length - 1];
            if (lastDl.width <= 0.58 || result.dottedLines.length === 1) {
              lastDl.is_final_answer_line = true;
              result.answerLine = lastDl;
            }
          }

          // 2. Detect open white blank working spaces (contiguous pure white bands >= 22px tall)
          let runStart = -1;
          for (let ry = yStart; ry <= yEnd; ry++) {
            const isBlank = ry < yEnd && rowDark[ry] <= 0.0045;
            if (isBlank) {
              if (runStart < 0) runStart = ry;
            } else if (runStart >= 0) {
              const runH = ry - runStart;
              if (runH >= 22) {
                const padTop = Math.min(6, Math.floor(runH * 0.14));
                const padBot = Math.min(6, Math.floor(runH * 0.14));
                const zy = (runStart + padTop) / H;
                const zh = (runH - padTop - padBot) / H;
                if (zh >= 0.025 && zy + zh <= 0.898) {
                  result.zones.push({
                    kind: "open_space",
                    x: Math.max(0.085, cb.x + 0.02),
                    y: Number(zy.toFixed(4)),
                    width: Math.min(0.82, Math.max(0.55, cb.w - 0.06)),
                    height: Number(zh.toFixed(4)),
                  });
                }
              }
              runStart = -1;
            }
          }
        } catch {
          // Ignore canvas errors gracefully
        }
        return result;
      }

      // Extract part key like "(a)", "(b)", "(b)(i)", "(c)" from start of a step for multi-part block alignment
      function extractStepPartKey(txt) {
        const m = String(txt || "").trim().match(/^(\\([a-z]\\)(?:\\s*\\([ivx]+\\))?)/i);
        return m ? m[1].replace(/\\s+/g, "").toLowerCase() : "";
      }

      // ================================================================
      // EXACT INK-ROW HIGHLIGHT SNAPPER (snaps yellow bars onto real printed text!)
      // ================================================================
      const _inkBufCache = new WeakMap();
      function getImageInkBuffer(imgEl) {
        if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return null;
        if (_inkBufCache.has(imgEl)) return _inkBufCache.get(imgEl);
        try {
          const W = Math.min(640, imgEl.naturalWidth);
          const H = Math.max(180, Math.round(W * (imgEl.naturalHeight / imgEl.naturalWidth)));
          const c = document.createElement("canvas");
          c.width = W;
          c.height = H;
          const ctx = c.getContext("2d", { willReadFrequently: true });
          if (!ctx) return null;
          ctx.drawImage(imgEl, 0, 0, W, H);
          const buf = { W, H, data: ctx.getImageData(0, 0, W, H).data };
          _inkBufCache.set(imgEl, buf);
          return buf;
        } catch {
          _inkBufCache.set(imgEl, null);
          return null;
        }
      }

      function snapHighlightBoxToInkLine(imgEl, box) {
        const buf = getImageInkBuffer(imgEl);
        if (!buf) return box;
        const { W, H, data } = buf;
        const x0 = Math.max(2, Math.floor(box.x * W));
        const x1 = Math.min(W - 2, Math.ceil((box.x + box.width) * W));
        const spanW = Math.max(12, x1 - x0);
        const centerY = (box.y + box.height * 0.5) * H;
        const searchHalf = Math.max(14, Math.round(H * 0.048));
        const yMin = Math.max(2, Math.floor(centerY - searchHalf));
        const yMax = Math.min(H - 3, Math.ceil(centerY + searchHalf));

        const rowDark = new Float32Array(H);
        const rowLeft = new Int32Array(H);
        const rowRight = new Int32Array(H);
        const rowSpanFrac = new Float32Array(H);

        for (let y = yMin; y <= yMax; y++) {
          let dark = 0;
          let lx = -1;
          let rx = -1;
          const off = y * W * 4;
          for (let x = x0; x < x1; x++) {
            const p = off + x * 4;
            const lum = (data[p] + data[p + 1] + data[p + 2]) * 0.3333;
            if (lum < 208) {
              dark++;
              if (lx < 0) lx = x;
              rx = x;
            }
          }
          rowDark[y] = dark / spanW;
          rowLeft[y] = lx;
          rowRight[y] = rx;
          rowSpanFrac[y] = lx >= 0 ? (rx - lx + 1) / spanW : 0;
        }

        // Collect contiguous horizontal ink bands inside the search window
        const bands = [];
        let ry = yMin;
        while (ry <= yMax) {
          if (rowDark[ry] >= 0.008) {
            const top = ry;
            let bot = ry;
            let minL = rowLeft[ry] >= 0 ? rowLeft[ry] : x0;
            let maxR = rowRight[ry] >= 0 ? rowRight[ry] : x1;
            let peakDark = rowDark[ry];
            let maxSpan = rowSpanFrac[ry];
            while (bot + 1 <= yMax && (rowDark[bot + 1] >= 0.007 || (bot + 2 <= yMax && rowDark[bot + 2] >= 0.012 && bot - top < Math.max(12, H * 0.032)))) {
              bot++;
              if (rowLeft[bot] >= 0 && rowLeft[bot] < minL) minL = rowLeft[bot];
              if (rowRight[bot] >= 0 && rowRight[bot] > maxR) maxR = rowRight[bot];
              if (rowDark[bot] > peakDark) peakDark = rowDark[bot];
              if (rowSpanFrac[bot] > maxSpan) maxSpan = rowSpanFrac[bot];
            }
            const bh = bot - top + 1;
            // Filter out 1-2px solid table borders/rules (very high solid density & razor-thin height)
            const isTableRule = bh <= 2 && peakDark > 0.55 && maxSpan > 0.72;
            if (!isTableRule && bh >= 3 && bh <= Math.max(24, Math.round(H * 0.055))) {
              const mid = (top + bot) * 0.5;
              bands.push({
                top,
                bot,
                minL,
                maxR,
                dist: Math.abs(mid - centerY),
                density: peakDark,
              });
            }
            ry = bot + 1;
          } else {
            ry++;
          }
        }

        if (bands.length === 0) return box;
        bands.sort((a, b) => a.dist - b.dist);
        const best = bands[0];
        const padY = Math.max(2, Math.round(H * 0.0035));
        const padX = Math.max(3, Math.round(W * 0.006));
        const snappedY = Math.max(0.01, (best.top - padY) / H);
        const snappedH = Math.max(0.015, Math.min(0.044, (best.bot - best.top + 1 + padY * 2) / H));
        const tightL = Math.max(box.x, (best.minL - padX) / W);
        const tightR = Math.min(box.x + box.width, (best.maxR + padX) / W);
        const useTightX = tightR - tightL >= Math.max(0.04, box.width * 0.35);

        return {
          x: useTightX ? Number(tightL.toFixed(4)) : box.x,
          y: Number(snappedY.toFixed(4)),
          width: useTightX ? Number(Math.max(0.04, tightR - tightL).toFixed(4)) : box.width,
          height: Number(snappedH.toFixed(4)),
        };
      }

      // ================================================================
      // TRUE LINE-BY-LINE SEQUENTIAL HANDWRITING REVEAL (NO CURTAIN WIPE!)
      // ================================================================
      function prepareSequentialLineReveal(containerEl) {
        const tokens = [];
        const origNodes = Array.from(containerEl.childNodes);
        const frag = document.createDocumentFragment();

        function wrapWordText(str) {
          const parts = str.split(/(\\s+)/);
          for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            if (!part) continue;
            if (/^\\s+$/.test(part)) {
              const sp = document.createElement("span");
              sp.className = "hw-sp";
              sp.textContent = part;
              frag.appendChild(sp);
            } else {
              const tk = document.createElement("span");
              tk.className = "hw-tok";
              tk.textContent = part;
              frag.appendChild(tk);
              tokens.push({ el: tk, weight: Math.max(1.2, part.length) });
            }
          }
        }

        for (let i = 0; i < origNodes.length; i++) {
          const nd = origNodes[i];
          if (nd.nodeType === 3) {
            wrapWordText(nd.textContent || "");
          } else if (nd.nodeType === 1) {
            // Keep math fractions, nuclides, sub/sup atomic so they never tear mid-glyph!
            const tk = document.createElement("span");
            tk.className = "hw-tok";
            tk.appendChild(nd);
            frag.appendChild(tk);
            const txtLen = (tk.textContent || "").length;
            tokens.push({ el: tk, weight: Math.max(2.0, txtLen * 1.15) });
          }
        }

        containerEl.innerHTML = "";
        containerEl.appendChild(frag);
        const totalWeight = tokens.reduce((a, t) => a + t.weight, 0) || 1;
        let acc = 0;
        for (let i = 0; i < tokens.length; i++) {
          tokens[i].w0 = acc / totalWeight;
          acc += tokens[i].weight;
          tokens[i].w1 = acc / totalWeight;
        }
        return { containerEl, tokens };
      }

      function applySequentialLineProgress(revealObj, writeP, isRtl) {
        if (!revealObj || !revealObj.tokens || revealObj.tokens.length === 0) return null;
        const p = Math.max(0, Math.min(1, writeP));
        const toks = revealObj.tokens;
        let activeTok = null;
        for (let i = 0; i < toks.length; i++) {
          const tk = toks[i];
          if (p <= tk.w0) {
            tk.el.style.opacity = "0";
            tk.el.style.clipPath = isRtl ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)";
          } else if (p >= tk.w1) {
            tk.el.style.opacity = "1";
            tk.el.style.clipPath = "inset(0 0 0 0)";
          } else {
            const lp = (p - tk.w0) / Math.max(0.0001, tk.w1 - tk.w0);
            const pct = ((1 - lp) * 100).toFixed(1) + "%";
            tk.el.style.opacity = "1";
            tk.el.style.clipPath = isRtl
              ? "inset(0 0 0 " + pct + ")"
              : "inset(0 " + pct + " 0 0)";
            activeTok = { el: tk.el, progress: lp };
          }
        }
        return activeTok;
      }

      // ================================================================
      // ON-PAPER RENDERER (WRITES DIRECTLY ON THE REAL PDF BLANK SPACE)
      // ================================================================
      let onPaperRefs = null;
      let splitRefs = null;
      const crossfadeVeilEl = document.getElementById("paper-crossfade-veil");

      function buildOnPaperScene() {
        const worldEl = document.getElementById("camera-world");
        const wrapEl = document.getElementById("paper-sheet-wrap");
        const imgEl = document.getElementById("paper-full-img");
        const hlLayer = document.getElementById("paper-hl-layer");
        const cueSvg = document.getElementById("paper-cue-svg");
        const inkLayer = document.getElementById("paper-ink-layer");
        const customSvg = document.getElementById("paper-custom-svg");
        const roughPad = document.getElementById("overflow-rough-pad");
        const roughLinesEl = document.getElementById("rough-pad-lines");

        // Size paper sheet cleanly to 94% of viewport width (A4 proportion preserved naturally by img)
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 720;
        const sheetW = Math.round(vw * (DATA.aspectRatio === "9:16" ? 0.96 : 0.88));
        wrapEl.style.width = sheetW + "px";
        const natW = imgEl.naturalWidth || 1240;
        const natH = imgEl.naturalHeight || 1754;
        const sheetH = Math.round(sheetW * (natH / natW));
        wrapEl.style.height = sheetH + "px";

        // Question region in normalized 0..1 page coordinates
        const cb = Array.isArray(DATA.cropBoxNorm1000) && DATA.cropBoxNorm1000.length === 4
          ? {
              y: DATA.cropBoxNorm1000[0] / 1000,
              x: DATA.cropBoxNorm1000[1] / 1000,
              h: Math.max(0.15, (DATA.cropBoxNorm1000[2] - DATA.cropBoxNorm1000[0]) / 1000),
              w: Math.max(0.25, (DATA.cropBoxNorm1000[3] - DATA.cropBoxNorm1000[1]) / 1000),
            }
          : { x: 0.05, y: 0.06, w: 0.90, h: 0.82 };

        // Determine writable slots directly on the real PDF page:
        // Prefer PyMuPDF vector zones when available; otherwise run instant client-side canvas pixel scan
        // so Direct-On-PDF works even on Dokploy v5.4.1 without /writable-zones!
        const stepEls = [];
        let dotted = Array.isArray(DATA.dottedLines) ? DATA.dottedLines.filter((d) => d.y <= 0.905) : [];
        let zones = Array.isArray(DATA.writableZones) ? DATA.writableZones : [];
        let resolvedAnswerLine = DATA.answerLine || null;

        if (dotted.length < 2 && zones.length === 0) {
          const scanned = scanPdfImageWritableZones(imgEl, cb);
          if (scanned.dottedLines.length > 0) dotted = scanned.dottedLines;
          if (scanned.zones.length > 0) zones = scanned.zones;
          if (!resolvedAnswerLine && scanned.answerLine) resolvedAnswerLine = scanned.answerLine;
        }

        // Build vertical writing anchors inside safe blank zones / dotted lines
        const stepSlots = [];
        const overflowStepIndices = [];
        const totalSteps = DATA.steps.length;
        const usableDotted = dotted.filter((d) => !d.is_final_answer_line);

        // Group dotted lines into distinct part blocks whenever vertical gap > 5.5% of page (e.g. skipped over a diagram/prompt)
        const dottedBlocks = [];
        for (let di = 0; di < dotted.length; di++) {
          const dl = dotted[di];
          if (dottedBlocks.length === 0 || dl.y - dottedBlocks[dottedBlocks.length - 1][dottedBlocks[dottedBlocks.length - 1].length - 1].y > 0.055) {
            dottedBlocks.push([dl]);
          } else {
            dottedBlocks[dottedBlocks.length - 1].push(dl);
          }
        }

        if (usableDotted.length >= Math.max(2, Math.min(totalSteps - 1, 3)) && dotted.length >= 2) {
          // Multi-part aware dotted-line assignment: jump cleanly to next blank block when step switches (a) -> (b) -> (c)!
          let blockIdx = 0;
          let lineInBlock = 0;
          let lastPart = "";
          const baseFont = Math.max(18, Math.min(26, Math.round(sheetW * 0.0215)));

          for (let i = 0; i < totalSteps; i++) {
            const st = DATA.steps[i];
            const partKey = extractStepPartKey(st.text);
            if (partKey && lastPart && partKey !== lastPart && blockIdx + 1 < dottedBlocks.length) {
              blockIdx++;
              lineInBlock = 0;
            }
            if (partKey) lastPart = partKey;

            if (st.isFinal && resolvedAnswerLine && st.text.length <= 36) {
              stepSlots.push({
                x: resolvedAnswerLine.x + 0.008,
                y: Math.max(0.04, resolvedAnswerLine.y - 0.024),
                width: Math.max(0.32, resolvedAnswerLine.width - 0.015),
                fontSize: Math.min(27, baseFont + 2),
                isOverflow: false,
              });
              continue;
            }

            while (blockIdx < dottedBlocks.length && lineInBlock >= dottedBlocks[blockIdx].length) {
              blockIdx++;
              lineInBlock = 0;
            }

            if (blockIdx < dottedBlocks.length) {
              const dl = dottedBlocks[blockIdx][lineInBlock];
              lineInBlock++;
              stepSlots.push({
                x: dl.x + 0.008,
                y: Math.max(0.04, dl.y - 0.023),
                width: Math.max(0.38, dl.width - 0.016),
                fontSize: baseFont,
                isOverflow: false,
              });
            } else {
              overflowStepIndices.push(i);
              stepSlots.push({ isOverflow: true });
            }
          }
        } else if (zones.length > 0) {
          // Flow handwritten steps smoothly inside open white working boxes (multi-part aware!)
          let zIdx = 0;
          let cursorY = zones[0].y + 0.008;
          let lastPart = "";
          const totalZoneH = zones.reduce((a, z) => a + z.height, 0);
          const lineStepNorm = Math.max(0.027, Math.min(0.044, (totalZoneH - 0.018) / Math.max(1, totalSteps)));
          const fontPx = Math.max(18, Math.min(27, Math.round(sheetH * lineStepNorm * 0.64)));

          for (let i = 0; i < totalSteps; i++) {
            const st = DATA.steps[i];
            const partKey = extractStepPartKey(st.text);
            if (partKey && lastPart && partKey !== lastPart && zIdx + 1 < zones.length) {
              zIdx++;
              cursorY = zones[zIdx].y + 0.008;
            }
            if (partKey) lastPart = partKey;

            if (st.isFinal && resolvedAnswerLine && st.text.length <= 36) {
              stepSlots.push({
                x: resolvedAnswerLine.x + 0.01,
                y: Math.max(0.04, resolvedAnswerLine.y - 0.024),
                width: Math.max(0.30, resolvedAnswerLine.width - 0.02),
                fontSize: Math.min(27, fontPx + 2),
                isOverflow: false,
              });
              continue;
            }
            while (zIdx < zones.length && cursorY + lineStepNorm * 0.72 > zones[zIdx].y + zones[zIdx].height) {
              zIdx++;
              if (zIdx < zones.length) {
                cursorY = zones[zIdx].y + 0.008;
              }
            }
            if (zIdx < zones.length) {
              const z = zones[zIdx];
              stepSlots.push({
                x: z.x + 0.01,
                y: cursorY,
                width: Math.max(0.38, z.width - 0.02),
                fontSize: fontPx,
                isOverflow: false,
              });
              const extraLines = st.text.length > 64 ? 1.55 : 1.0;
              cursorY += lineStepNorm * extraLines;
            } else {
              overflowStepIndices.push(i);
              stepSlots.push({ isOverflow: true });
            }
          }
        } else {
          // Dense page (no blank white working zones) -> clean side-by-side lined pad beside the exam paper
          for (let i = 0; i < totalSteps; i++) {
            overflowStepIndices.push(i);
            stepSlots.push({ isOverflow: true });
          }
        }

        // If ALL steps went to overflow (dense MCQ page with zero blank space) on landscape 16:9,
        // dock paper cleanly on the left 47% and expand rough-work pad cleanly on the right 49% so zero overlap occurs!
        const fullSideBySideOverflow =
          DATA.aspectRatio !== "9:16" &&
          DATA.aspectRatio !== "4:5" &&
          overflowStepIndices.length >= Math.max(2, totalSteps - 1);
        let effSheetW = sheetW;
        let effSheetH = sheetH;
        if (fullSideBySideOverflow) {
          effSheetW = Math.round(vw * 0.465);
          effSheetH = Math.round(effSheetW * (natH / natW));
          wrapEl.style.width = effSheetW + "px";
          wrapEl.style.height = effSheetH + "px";
          if (roughPad) {
            roughPad.style.width = "48.5vw";
            roughPad.style.top = "56px";
            roughPad.style.bottom = "16px";
            roughPad.style.maxHeight = "calc(100vh - 72px)";
          }
        }

        // Render DOM elements for every handwritten step directly on the paper (or rough-work pad)
        DATA.steps.forEach((st, idx) => {
          const slot = stepSlots[idx] || { isOverflow: true };
          const slant = (((idx * 7) % 5) - 2) * 0.14; // subtle organic handwriting micro-tilt
          const inkColor =
            st.isFinal || st.tone === "answer"
              ? DATA.ink.answer
              : st.tone === "formula"
                ? DATA.ink.formula
                : st.tone === "trap"
                  ? DATA.ink.trap
                  : DATA.ink.core;

          if (!slot.isOverflow) {
            const lineEl = document.createElement("div");
            lineEl.className = "pdf-ink-line";
            lineEl.style.left = (slot.x * 100).toFixed(2) + "%";
            lineEl.style.top = (slot.y * 100).toFixed(2) + "%";
            lineEl.style.width = (slot.width * 100).toFixed(2) + "%";
            lineEl.style.fontSize = (slot.fontSize || 22) + "px";
            lineEl.style.color = inkColor;
            lineEl.style.transform = "rotate(" + slant.toFixed(2) + "deg)";

            const txtEl = document.createElement("span");
            txtEl.className = "pdf-ink-text";
            txtEl.innerHTML = formatMathHtml(st.text);
            const seqReveal = prepareSequentialLineReveal(txtEl);
            lineEl.appendChild(txtEl);

            if (DATA.showMarkBadges && st.markTag) {
              const mk = document.createElement("span");
              mk.className = "pdf-ink-mark";
              mk.textContent = st.markTag;
              lineEl.appendChild(mk);
            }

            let loopObj = null;
            if (st.isFinal) {
              loopObj = createFinalEmphasisSvg(DATA.ink.answer, st.text.length);
              lineEl.appendChild(loopObj.svg);
            }

            inkLayer.appendChild(lineEl);
            stepEls.push({
              row: lineEl,
              txt: txtEl,
              seqReveal,
              loop: loopObj,
              isOverflow: false,
              focusYNorm: Math.max(0.06, Math.min(0.88, slot.y)),
            });
          } else {
            // Overflow line inside the slide-in rough-work pad
            const row = document.createElement("div");
            let loopObj = null;
            if (st.isFinal) {
              loopObj = createFinalEmphasisSvg(DATA.ink.answer, st.text.length);
            }
            const prevPart = idx > 0 ? extractStepPartKey(DATA.steps[idx - 1].text) : "";
            const curPart = extractStepPartKey(st.text);
            const isNewPart = Boolean(curPart && prevPart && curPart !== prevPart);
            row.className =
              "hand-row" +
              (isNewPart ? " is-new-part" : "") +
              (st.isFinal ? " is-final" + (loopObj && loopObj.isLong ? " is-long-final" : "") : "");
            const wrap = document.createElement("span");
            wrap.className = "hand-text-wrap";
            const txt = document.createElement("span");
            txt.className = "hand-text";
            txt.style.fontSize = Math.round(22 * (DATA.writingSizeMult || 1)) + "px";
            txt.style.color = inkColor;
            txt.innerHTML = formatMathHtml(st.text);
            const seqReveal = prepareSequentialLineReveal(txt);
            wrap.appendChild(txt);
            if (loopObj) {
              wrap.appendChild(loopObj.svg);
            }
            row.appendChild(wrap);
            if (DATA.showMarkBadges && st.markTag) {
              const mk = document.createElement("span");
              mk.className = "hand-mark-tag";
              mk.style.fontSize = "16px";
              mk.textContent = st.markTag;
              row.appendChild(mk);
            }
            roughLinesEl.appendChild(row);
            stepEls.push({
              row,
              txt,
              seqReveal,
              loop: loopObj,
              isOverflow: true,
              focusYNorm: cb.y + cb.h * 0.45,
            });
          }
        });

        // Build user-drawn custom strokes from Interactive Handwriting Pad (replay stroke-by-stroke!)
        const customStrokeEls = [];
        if (Array.isArray(DATA.customStrokes) && DATA.customStrokes.length > 0) {
          const ns = "http://www.w3.org/2000/svg";
          DATA.customStrokes.forEach((sk) => {
            const pts = sk.points;
            if (!pts || pts.length < 2) return;
            let d = "M " + (pts[0][0] * 1000).toFixed(1) + " " + (pts[0][1] * 1000).toFixed(1);
            let totalLen = 0;
            for (let p = 1; p < pts.length; p++) {
              const px0 = pts[p - 1][0] * 1000;
              const py0 = pts[p - 1][1] * 1000;
              const px1 = pts[p][0] * 1000;
              const py1 = pts[p][1] * 1000;
              const mx = (px0 + px1) / 2;
              const my = (py0 + py1) / 2;
              d += " Q " + px0.toFixed(1) + " " + py0.toFixed(1) + " " + mx.toFixed(1) + " " + my.toFixed(1);
              totalLen += Math.hypot(px1 - px0, py1 - py0);
            }
            const last = pts[pts.length - 1];
            d += " L " + (last[0] * 1000).toFixed(1) + " " + (last[1] * 1000).toFixed(1);
            const path = document.createElementNS(ns, "path");
            path.setAttribute("d", d);
            path.setAttribute("fill", "none");
            path.setAttribute("stroke", sk.color || "#1E3A8A");
            path.setAttribute("stroke-width", String(sk.tool === "highlighter" ? Math.max(18, (sk.size || 6) * 3.5) : Math.max(2.5, (sk.size || 3) * 1.1)));
            path.setAttribute("stroke-linecap", "round");
            path.setAttribute("stroke-linejoin", "round");
            if (sk.tool === "highlighter") {
              path.setAttribute("opacity", "0.34");
            }
            const dashLen = Math.max(20, Math.round(totalLen * 1.12));
            path.setAttribute("stroke-dasharray", String(dashLen));
            path.setAttribute("stroke-dashoffset", String(dashLen));
            customSvg.appendChild(path);
            customStrokeEls.push({ path, len: dashLen, lastPt: last });
          });
        }

        // Build per-beat timeline
        const rawDurs =
          Array.isArray(window.__BEAT_DURATIONS_MS__) && window.__BEAT_DURATIONS_MS__.length === DATA.beats.length
            ? window.__BEAT_DURATIONS_MS__
            : DATA.fallbackDurationsMs;

        let cursorMs = 0;
        beatPlans = DATA.beats.map((beat, idx) => {
          const durMs = Math.max(1600, Number(rawDurs[idx]) || 3600);
          const startMs = cursorMs;
          const endMs = cursorMs + durMs;
          cursorMs = endMs;

          const items = [];
          let beatFocusY = cb.y + cb.h * 0.35;

          if (Array.isArray(beat.highlights)) {
            beat.highlights.forEach((h) => {
              const boxEl = document.createElement("div");
              boxEl.className = "hl-box" + (DATA.debugBoxes ? " debug-hl" : "");
              boxEl.style.background = HL_COLORS[h.tone || "yellow"] || HL_COLORS.yellow;
              // Map crop-relative highlight (0..1) into full-page coordinates & snap tightly to real printed ink rows!
              const rawBox = {
                x: cb.x + h.x * cb.w,
                y: cb.y + h.y * cb.h,
                width: h.width * cb.w,
                height: h.height * cb.h,
              };
              const snapped = snapHighlightBoxToInkLine(imgEl, rawBox);
              boxEl.style.left = (snapped.x * 100).toFixed(2) + "%";
              boxEl.style.top = (snapped.y * 100).toFixed(2) + "%";
              boxEl.style.width = (snapped.width * 100).toFixed(2) + "%";
              boxEl.style.height = (snapped.height * 100).toFixed(2) + "%";
              hlLayer.appendChild(boxEl);
              items.push({ kind: "highlight", el: boxEl, weight: 0.85 });
              beatFocusY = snapped.y;
            });
          }

          if (Array.isArray(beat.compiledCues)) {
            beat.compiledCues.forEach((cue) => {
              const cueObj = appendCompiledDiagramCue(cueSvg, cue);
              items.push({ kind: "cue", cueObj, weight: 1.15 });
              if (cue.dot) beatFocusY = cue.dot.cy / 1000;
              else if (cue.label) beatFocusY = cue.label.y / 1000;
            });
          }

          if (Array.isArray(beat.stepIds)) {
            beat.stepIds.forEach((sIdx) => {
              const ref = stepEls[sIdx];
              if (!ref) return;
              const charLen = (DATA.steps[sIdx]?.text || "").length || 16;
              items.push({
                kind: "step",
                stepIdx: sIdx,
                ref,
                weight: Math.max(1.0, Math.min(3.5, charLen / 20)),
              });
              beatFocusY = ref.focusYNorm;
            });
          }

          const totalW = items.reduce((a, it) => a + it.weight, 0) || 1;
          let accW = 0;
          // Steady speech-matched window: 8% -> 88% of this beat's actual TTS duration
          const scheduled = items.map((it) => {
            const t0 = 0.08 + (accW / totalW) * 0.80;
            accW += it.weight;
            const t1 = 0.08 + (accW / totalW) * 0.80;
            return Object.assign({}, it, { t0, t1 });
          });

          return { kind: beat.kind || "working", startMs, endMs, durMs, items: scheduled, focusY: beatFocusY };
        });

        totalDurationMs = Math.max(1500, cursorMs);
        window.__TOTAL_DURATION_MS__ = totalDurationMs;

        const onPaperNoteBanner = document.getElementById("on-paper-note-banner");
        const onPaperNoteText = document.getElementById("on-paper-note-text");
        let onPaperNoteSeq = null;
        if (onPaperNoteText && DATA.examinerTrap) {
          onPaperNoteText.innerHTML = formatMathHtml(DATA.examinerTrap);
          onPaperNoteSeq = prepareSequentialLineReveal(onPaperNoteText);
        }

        onPaperRefs = {
          worldEl,
          wrapEl,
          sheetW: effSheetW,
          sheetH: effSheetH,
          vw,
          vh,
          cb,
          roughPad,
          hasOverflow: overflowStepIndices.length > 0,
          fullSideBySideOverflow,
          customStrokeEls,
          onPaperNoteBanner,
          onPaperNoteSeq,
        };
      }

      // ================================================================
      // CARD-FREE GOODNOTES SPLIT RENDERER (LEFT/RIGHT ON 16:9, TOP/BOT ON 9:16)
      // ================================================================
      function buildSplitScene() {
        const cropStage = document.getElementById("crop-stage");
        const qImg = document.getElementById("question-img");
        const hlLayer = document.getElementById("highlight-layer");
        const cueSvg = document.getElementById("split-cue-svg");
        const stepsScrollBox = document.getElementById("steps-scroll-box");
        const stepsStack = document.getElementById("steps-stack");

        const hlEntries = [];
        const stepRowEls = [];
        const mcqCardEls = [];
        let trapNoteEl = null;

        // Instant handwritten topic header so the notebook is NEVER blank during the opening intro narration
        const introHdrEl = document.createElement("div");
        introHdrEl.className = "hand-intro-hdr";
        introHdrEl.textContent =
          (DATA.questionNumber ? DATA.questionNumber + " — " : "") +
          (DATA.questionTitle || "Worked Solution");
        stepsStack.appendChild(introHdrEl);

        // Optional handwritten MCQ elimination row
        if (Array.isArray(DATA.mcqOptions) && DATA.mcqOptions.length >= 2) {
          const mcqRow = document.createElement("div");
          mcqRow.className = "mcq-hand-row";
          DATA.mcqOptions.forEach((opt) => {
            const item = document.createElement("span");
            item.className = "mcq-hand-item";
            item.innerHTML =
              "<strong>" +
              escapeStr(opt.letter) +
              ")</strong> " +
              formatMathHtml(opt.reason || "");
            mcqRow.appendChild(item);
            mcqCardEls.push({ el: item, opt });
          });
          stepsStack.appendChild(mcqRow);
        }

        // Card-free handwritten lines directly on notebook paper (with sub-part breaks & sequential line reveal)
        let lastPartKey = "";
        DATA.steps.forEach((st, idx) => {
          const row = document.createElement("div");
          let loopObj = null;
          if (st.isFinal) {
            loopObj = createFinalEmphasisSvg(DATA.ink.answer, st.text.length);
          }
          const curPartKey = extractStepPartKey(st.text);
          const isNewPart = Boolean(curPartKey && lastPartKey && curPartKey !== lastPartKey && !st.isFinal);
          if (curPartKey) lastPartKey = curPartKey;

          const toneCls = st.isFinal
            ? " is-final" + (loopObj && loopObj.isLong ? " is-long-final" : "")
            : st.tone && st.tone !== "core"
              ? " tone-" + st.tone
              : "";
          row.className = "hand-row" + (isNewPart ? " is-new-part" : "") + toneCls;

          if (!st.isFinal) {
            const num = document.createElement("span");
            num.className = "hand-margin-num";
            num.textContent = (idx + 1) + ".";
            row.appendChild(num);
          }

          const wrap = document.createElement("span");
          wrap.className = "hand-text-wrap";
          const txt = document.createElement("span");
          txt.className = "hand-text";
          txt.innerHTML = formatMathHtml(st.text);
          const seqReveal = prepareSequentialLineReveal(txt);
          wrap.appendChild(txt);

          if (loopObj) {
            wrap.appendChild(loopObj.svg);
          }
          row.appendChild(wrap);

          if (DATA.showMarkBadges && st.markTag) {
            const mt = document.createElement("span");
            mt.className = "hand-mark-tag";
            mt.textContent = st.markTag;
            row.appendChild(mt);
          }

          stepsStack.appendChild(row);
          stepRowEls.push({ row, txt, seqReveal, loop: loopObj });
        });

        let trapNoteSeq = null;
        if (DATA.examinerTrap) {
          trapNoteEl = document.createElement("div");
          trapNoteEl.className = "hand-trap-note";
          const starSpan = document.createElement("span");
          starSpan.className = "hand-trap-star";
          starSpan.textContent = "Note:";
          const noteBody = document.createElement("span");
          noteBody.innerHTML = formatMathHtml(DATA.examinerTrap);
          trapNoteSeq = prepareSequentialLineReveal(noteBody);
          trapNoteEl.appendChild(starSpan);
          trapNoteEl.appendChild(noteBody);
          stepsStack.appendChild(trapNoteEl);
        }

        const rawDurs =
          Array.isArray(window.__BEAT_DURATIONS_MS__) && window.__BEAT_DURATIONS_MS__.length === DATA.beats.length
            ? window.__BEAT_DURATIONS_MS__
            : DATA.fallbackDurationsMs;

        let cursorMs = 0;
        beatPlans = DATA.beats.map((beat, idx) => {
          const durMs = Math.max(1600, Number(rawDurs[idx]) || 3600);
          const startMs = cursorMs;
          const endMs = cursorMs + durMs;
          cursorMs = endMs;

          const items = [];
          if (Array.isArray(beat.highlights)) {
            beat.highlights.forEach((h) => {
              const boxEl = document.createElement("div");
              boxEl.className = "hl-box" + (DATA.debugBoxes ? " debug-hl" : "");
              boxEl.style.background = HL_COLORS[h.tone || "yellow"] || HL_COLORS.yellow;
              hlLayer.appendChild(boxEl);
              // Snap highlight box tightly onto the real printed text line inside the cropped question image!
              const snappedNorm = snapHighlightBoxToInkLine(qImg, h);
              hlEntries.push({ el: boxEl, norm: snappedNorm });
              items.push({ kind: "highlight", el: boxEl, weight: 0.9 });
            });
          }

          if (Array.isArray(beat.compiledCues)) {
            beat.compiledCues.forEach((cue) => {
              const cueObj = appendCompiledDiagramCue(cueSvg, cue);
              items.push({ kind: "cue", cueObj, weight: 1.15 });
            });
          }

          if (Array.isArray(beat.stepIds)) {
            beat.stepIds.forEach((sIdx) => {
              const ref = stepRowEls[sIdx];
              if (!ref) return;
              const charLen = (DATA.steps[sIdx]?.text || "").length || 16;
              items.push({
                kind: "step",
                stepIdx: sIdx,
                ref,
                weight: Math.max(1.0, Math.min(3.5, charLen / 20)),
              });
            });
          }

          const totalW = items.reduce((a, it) => a + it.weight, 0) || 1;
          let accW = 0;
          // Speech-matched steady pacing: 8% -> 88% of this beat's real TTS audio duration
          const scheduled = items.map((it) => {
            const t0 = 0.08 + (accW / totalW) * 0.80;
            accW += it.weight;
            const t1 = 0.08 + (accW / totalW) * 0.80;
            return Object.assign({}, it, { t0, t1 });
          });

          return { kind: beat.kind || "working", startMs, endMs, durMs, items: scheduled };
        });

        totalDurationMs = Math.max(1500, cursorMs);
        window.__TOTAL_DURATION_MS__ = totalDurationMs;

        splitRefs = { cropStage, qImg, hlEntries, stepsScrollBox, stepsStack, mcqCardEls, trapNoteEl, trapNoteSeq, introHdrEl };
      }

      function syncSplitHighlights() {
        if (!splitRefs) return;
        const w = splitRefs.qImg.clientWidth || splitRefs.cropStage.clientWidth || 1;
        const h = splitRefs.qImg.clientHeight || splitRefs.cropStage.clientHeight || 1;
        for (let i = 0; i < splitRefs.hlEntries.length; i++) {
          const entry = splitRefs.hlEntries[i];
          const n = entry.norm;
          entry.el.style.left = (n.x * w).toFixed(1) + "px";
          entry.el.style.top = (n.y * h).toFixed(1) + "px";
          entry.el.style.width = (n.width * w).toFixed(1) + "px";
          entry.el.style.height = (n.height * h).toFixed(1) + "px";
        }
      }

      function buildScene() {
        if (built) return;
        built = true;
        if (DATA.mode === "on_paper") {
          buildOnPaperScene();
        } else {
          buildSplitScene();
          syncSplitHighlights();
        }
      }

      function renderAtMs(ms) {
        if (!built) buildScene();

        const t = Math.max(0, Math.min(totalDurationMs, Number(ms) || 0));
        const globalP = totalDurationMs > 0 ? t / totalDurationMs : 0;
        let activePen = null;
        let anyOverflowVisible = false;
        let lastRevealedRow = null;
        let targetFocusY = onPaperRefs ? onPaperRefs.cb.y + onPaperRefs.cb.h * 0.35 : 0.3;

        for (let b = 0; b < beatPlans.length; b++) {
          const plan = beatPlans[b];
          const localP =
            t < plan.startMs
              ? 0
              : t >= plan.endMs
                ? 1
                : (t - plan.startMs) / Math.max(1, plan.durMs);

          if (localP > 0 && plan.focusY !== undefined) {
            targetFocusY = plan.focusY;
          }

          for (let i = 0; i < plan.items.length; i++) {
            const it = plan.items[i];
            const itemP =
              localP <= it.t0
                ? 0
                : localP >= it.t1
                  ? 1
                  : (localP - it.t0) / Math.max(0.0001, it.t1 - it.t0);

            if (it.kind === "highlight") {
              if (itemP <= 0) {
                it.el.style.opacity = DATA.debugBoxes ? "0.25" : "0";
                it.el.style.transform = DATA.debugBoxes ? "scaleX(1)" : "scaleX(0)";
              } else {
                it.el.style.opacity = "1";
                it.el.style.transform = "scaleX(" + itemP.toFixed(4) + ")";
              }
            } else if (it.kind === "cue") {
              const c = it.cueObj;
              if (itemP <= 0) {
                c.g.style.opacity = "0";
              } else {
                c.g.style.opacity = "1";
                const strokeP = c.headPath ? Math.min(1, itemP / 0.74) : Math.min(1, itemP / 0.84);
                const headP = c.headPath ? Math.max(0, Math.min(1, (itemP - 0.64) / 0.28)) : 0;
                const labelP = Math.max(0, Math.min(1, (itemP - 0.68) / 0.30));
                if (c.mainPath) {
                  c.mainPath.setAttribute("stroke-dashoffset", String((c.pathLen * (1 - strokeP)).toFixed(1)));
                  if (DATA.penEnabled && strokeP > 0.02 && strokeP < 0.99 && typeof c.mainPath.getTotalLength === "function") {
                    try {
                      const totalL = c.mainPath.getTotalLength();
                      const pt = c.mainPath.getPointAtLength(totalL * strokeP);
                      const svgRect = c.svgEl.getBoundingClientRect();
                      if (svgRect.width > 10 && svgRect.height > 10) {
                        activePen = {
                          screenX: svgRect.left + (pt.x / 1000) * svgRect.width,
                          screenY: svgRect.top + (pt.y / 1000) * svgRect.height,
                          progress: strokeP,
                        };
                      }
                    } catch {
                      // ignore SVG path length errors
                    }
                  }
                }
                if (c.headPath) {
                  c.headPath.setAttribute("stroke-dashoffset", String((c.headLen * (1 - headP)).toFixed(1)));
                }
                if (c.dotEl && c.dotR > 0) {
                  const dotScale = Math.min(1, itemP / 0.45);
                  c.dotEl.setAttribute("r", (c.dotR * dotScale).toFixed(2));
                }
                if (c.labelGroup) {
                  c.labelGroup.style.opacity = labelP.toFixed(3);
                }
              }
            } else if (it.kind === "step") {
              const ref = it.ref;
              if (itemP <= 0) {
                ref.row.style.opacity = "0";
                if (ref.seqReveal) {
                  applySequentialLineProgress(ref.seqReveal, 0, DATA.isRtl);
                } else {
                  ref.txt.style.clipPath = DATA.isRtl ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)";
                }
                if (ref.loop) ref.loop.path.setAttribute("stroke-dashoffset", String(ref.loop.len));
              } else {
                ref.row.style.opacity = String(Math.min(1, itemP * 8).toFixed(3));
                const writeP = Math.min(1, itemP / 0.94);
                let activeTok = null;
                if (ref.seqReveal) {
                  activeTok = applySequentialLineProgress(ref.seqReveal, writeP, DATA.isRtl);
                } else {
                  const pct = ((1 - writeP) * 100).toFixed(2) + "%";
                  ref.txt.style.clipPath = DATA.isRtl
                    ? "inset(0 0 0 " + pct + ")"
                    : "inset(0 " + pct + " 0 0)";
                }

                if (ref.loop) {
                  const loopP = Math.max(0, Math.min(1, (itemP - 0.74) / 0.26));
                  ref.loop.path.setAttribute(
                    "stroke-dashoffset",
                    String((ref.loop.len * (1 - loopP)).toFixed(1))
                  );
                }

                if (ref.isOverflow) {
                  anyOverflowVisible = true;
                }
                lastRevealedRow = ref.row;

                if (DATA.penEnabled && writeP > 0.01 && writeP < 0.99) {
                  if (activeTok && activeTok.el) {
                    activePen = { el: activeTok.el, progress: activeTok.progress };
                  } else {
                    activePen = { el: ref.txt, progress: writeP };
                  }
                }
              }
            }
          }
        }

        // Compute spoken Examiner Note progress directly from its dedicated "examiner_note" beat!
        const noteBeatPlan = beatPlans.find((bp) => bp.kind === "examiner_note") || null;
        let noteProgress = 0;
        let noteSpeakingNow = false;
        if (noteBeatPlan) {
          if (t >= noteBeatPlan.startMs) {
            noteProgress = Math.max(0, Math.min(1, (t - noteBeatPlan.startMs) / Math.max(400, noteBeatPlan.durMs * 0.82)));
            noteSpeakingNow = t >= noteBeatPlan.startMs && t <= noteBeatPlan.endMs;
          }
        } else if (DATA.examinerTrap) {
          // Graceful backward-compatible fallback for older saved plans without an examiner_note beat
          noteProgress = Math.max(0, Math.min(1, (globalP - 0.84) / 0.12));
        }

        // Update ON-PAPER camera glide, spoken Examiner Note ribbon & custom user handwriting stroke replay
        if (onPaperRefs) {
          const {
            worldEl,
            sheetW,
            sheetH,
            vw,
            vh,
            cb,
            roughPad,
            hasOverflow,
            fullSideBySideOverflow,
            customStrokeEls,
            onPaperNoteBanner,
            onPaperNoteSeq,
          } = onPaperRefs;
          const xCenter = fullSideBySideOverflow ? 16 : (vw - sheetW) / 2;
          const qTopPx = cb.y * sheetH;
          const qBotPx = (cb.y + cb.h) * sheetH;
          const focusPx = targetFocusY * sheetH;

          // Keep question header/diagram visible while smoothly gliding down as pen writes lower lines
          let camY = -(qTopPx - 58);
          if (focusPx + camY > vh - 125) {
            camY = -(focusPx - (vh - 155));
          }
          const minCamY = Math.min(0, -(sheetH - vh + 24));
          const maxCamY = 48;
          camY = Math.max(minCamY, Math.min(maxCamY, camY));
          if (qBotPx - qTopPx <= vh - 86) {
            // Entire question + blank working space fits cleanly in one frame!
            camY = Math.max(minCamY, Math.min(maxCamY, -(qTopPx - 54)));
          }
          worldEl.style.transform = "translate3d(" + xCenter.toFixed(1) + "px, " + camY.toFixed(1) + "px, 0)";

          if (hasOverflow && roughPad) {
            roughPad.style.display = "block";
            const showPad = fullSideBySideOverflow || anyOverflowVisible;
            roughPad.style.opacity = showPad ? "1" : "0";
            roughPad.style.transform = showPad ? "translateX(0)" : "translateX(36px)";
          }

          if (onPaperNoteBanner) {
            const fadeP = Math.min(1, noteProgress * 4);
            onPaperNoteBanner.style.opacity = fadeP.toFixed(3);
            onPaperNoteBanner.style.transform = "translateY(" + ((1 - fadeP) * 14).toFixed(1) + "px)";
            if (onPaperNoteSeq) {
              applySequentialLineProgress(onPaperNoteSeq, noteProgress, DATA.isRtl);
            }
          }

          // Animate user-drawn strokes from Interactive Handwriting Pad across global timeline (12%..88%)
          if (customStrokeEls.length > 0) {
            const count = customStrokeEls.length;
            customStrokeEls.forEach((sk, idx) => {
              const s0 = 0.12 + (idx / count) * 0.72;
              const s1 = Math.min(0.94, s0 + (0.72 / count));
              const sp = globalP <= s0 ? 0 : globalP >= s1 ? 1 : (globalP - s0) / Math.max(0.001, s1 - s0);
              sk.path.setAttribute("stroke-dashoffset", String((sk.len * (1 - sp)).toFixed(1)));
            });
          }
        }

        // Update SPLIT-WHITEBOARD smooth internal scroll, instant intro header, MCQ elimination & spoken Examiner Note
        if (splitRefs) {
          syncSplitHighlights();
          if (splitRefs.introHdrEl) {
            const hp = Math.max(0, Math.min(1, t / 450));
            splitRefs.introHdrEl.style.opacity = hp.toFixed(3);
          }
          if (splitRefs.mcqCardEls.length > 0) {
            const elims = splitRefs.mcqCardEls.filter((m) => m.opt.status !== "correct");
            splitRefs.mcqCardEls.forEach((m) => {
              if (m.opt.status === "correct") {
                m.el.classList.toggle("is-correct", globalP >= 0.78);
              } else {
                const eIdx = elims.indexOf(m);
                const th = 0.25 + (eIdx / Math.max(1, elims.length)) * 0.45;
                m.el.classList.toggle("is-eliminated", globalP >= th);
              }
            });
          }
          if (splitRefs.trapNoteEl) {
            const fadeP = Math.min(1, noteProgress * 4);
            splitRefs.trapNoteEl.style.opacity = fadeP.toFixed(3);
            splitRefs.trapNoteEl.classList.toggle("speaking-now", noteSpeakingNow);
            if (splitRefs.trapNoteSeq) {
              const activeNoteTok = applySequentialLineProgress(splitRefs.trapNoteSeq, noteProgress, DATA.isRtl);
              if (DATA.penEnabled && noteSpeakingNow && activeNoteTok && activeNoteTok.el && !activePen) {
                activePen = { el: activeNoteTok.el, progress: activeNoteTok.progress };
              }
            }
            if (fadeP > 0.1) lastRevealedRow = splitRefs.trapNoteEl;
          }
          const boxH = splitRefs.stepsScrollBox.clientHeight || 340;
          let scrollY = 0;
          if (lastRevealedRow) {
            const bot = lastRevealedRow.offsetTop + lastRevealedRow.offsetHeight + 36;
            if (bot > boxH) scrollY = bot - boxH;
          }
          splitRefs.stepsStack.style.transform = "translate3d(0, " + (-scrollY).toFixed(1) + "px, 0)";
        }

        // Smooth 450ms warm-paper crossfade veil at clip entry & exit (seamless transition between stitched questions!)
        if (crossfadeVeilEl) {
          const FADE_MS = 450;
          let veilOpacity = 0;
          if (t < FADE_MS) {
            const pIn = Math.max(0, Math.min(1, t / FADE_MS));
            const eased = 1 - Math.pow(1 - pIn, 3);
            veilOpacity = 0.94 * (1 - eased);
          } else if (totalDurationMs > 1800 && t > totalDurationMs - FADE_MS) {
            const pOut = Math.max(0, Math.min(1, (t - (totalDurationMs - FADE_MS)) / FADE_MS));
            veilOpacity = 0.94 * (pOut * pOut);
          }
          crossfadeVeilEl.style.opacity = veilOpacity > 0.004 ? veilOpacity.toFixed(3) : "0";
        }

        // Position realistic moving stylus pen tip directly at the live ink writing/drawing edge
        if (activePen && penEl) {
          if (typeof activePen.screenX === "number" && typeof activePen.screenY === "number") {
            const wobbleRot = Math.cos(activePen.progress * 26) * 2.2;
            penEl.style.opacity = "1";
            penEl.style.transform =
              "translate3d(" + activePen.screenX.toFixed(1) + "px, " + activePen.screenY.toFixed(1) + "px, 0) rotate(" + wobbleRot.toFixed(1) + "deg)";
          } else if (activePen.el) {
            const rect = activePen.el.getBoundingClientRect();
            if (rect.width > 2 && rect.height > 2) {
              const x = DATA.isRtl
                ? rect.left + rect.width * (1 - activePen.progress)
                : rect.left + rect.width * activePen.progress;
              const wobbleY = Math.sin(activePen.progress * 38) * 3.2;
              const wobbleRot = Math.cos(activePen.progress * 26) * 2.5;
              const y = rect.top + rect.height * 0.62 + wobbleY;
              penEl.style.opacity = "1";
              penEl.style.transform =
                "translate3d(" + x.toFixed(1) + "px, " + y.toFixed(1) + "px, 0) rotate(" + wobbleRot.toFixed(1) + "deg)";
            } else {
              penEl.style.opacity = "0";
            }
          } else {
            penEl.style.opacity = "0";
          }
        } else if (penEl) {
          penEl.style.opacity = "0";
        }
      }

      window.__seekToMs = function (ms) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        renderAtMs(ms);
      };

      function playRealtime(now) {
        if (!startPerf) startPerf = now;
        const elapsed = now - startPerf;
        renderAtMs(elapsed);
        if (elapsed < totalDurationMs) {
          rafId = requestAnimationFrame(playRealtime);
        }
      }

      function startNow() {
        const launch = () => {
          buildScene();
          renderAtMs(0);
          if (!rafId) rafId = requestAnimationFrame(playRealtime);
        };
        if (document.fonts && document.fonts.ready) {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            launch();
          };
          document.fonts.ready.then(finish, finish);
          setTimeout(finish, 260);
        } else {
          launch();
        }
      }

      const activeImg =
        document.getElementById("paper-full-img") || document.getElementById("question-img");
      if (activeImg && !activeImg.complete) {
        let started = false;
        const trigger = () => {
          if (started) return;
          started = true;
          startNow();
        };
        activeImg.addEventListener("load", trigger, { once: true });
        activeImg.addEventListener("error", trigger, { once: true });
        setTimeout(trigger, 600);
      } else {
        startNow();
      }
      window.addEventListener("resize", () => {
        if (splitRefs) syncSplitHighlights();
      });
    })();
  </script>
</body>
</html>`;
}
