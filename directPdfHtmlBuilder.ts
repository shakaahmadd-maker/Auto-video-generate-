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
  getWritingStyleConfig,
  type ExamBoardId,
  type InkPaletteId,
  type PaperArchetypeId,
  type WritingStyleId,
} from "./src/data/examBoards";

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
  kind: "arrow" | "circle" | "label" | "underline";
  /** Normalized 0.0..1.0 relative to the question image */
  x1: number;
  y1: number;
  x2?: number;
  y2?: number;
  text?: string;
  tone?: "blue" | "red" | "green" | "orange";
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
  kind: "intro" | "diagram" | "working" | "plot" | "answer";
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

  x = Math.max(0.01, Math.min(0.95, x));
  y = Math.max(0.01, Math.min(0.92, y));
  width = Math.max(0.04, Math.min(0.99 - x, width));
  height = Math.max(0.025, Math.min(0.96 - y, height));

  if (y + height > 0.96) {
    height = Math.max(0.025, 0.96 - y);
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

  const hasPdfWritableSpace =
    cleanWritableZones.reduce((acc, z) => acc + z.height, 0) >= 0.075 ||
    cleanDottedLines.length >= 2;

  // Decide Genuine Direct-On-Paper vs Card-Free Split Paper:
  // Use Genuine Direct-On-Paper whenever we have the full PDF page AND either PyMuPDF found blank space
  // OR user didn't explicitly force split_whiteboard (we still create a clean fallback blank margin pad if tight).
  const useOnPaperMode =
    hasFullPage &&
    opts.layoutMode !== "split_whiteboard" &&
    (hasPdfWritableSpace || opts.layoutMode === "on_paper");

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
        .filter(({ b, i }) => b.kind !== "intro" || i > 0)
        .map(({ i }) => i);
      const targets = workingBeatIndices.length > 0 ? workingBeatIndices : [opts.beats.length - 1];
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
      const lastBeatIdx = Math.max(0, opts.beats.length - 1);
      beatStepIdMap[lastBeatIdx] = beatStepIdMap[lastBeatIdx] || [];
      beatStepIdMap[lastBeatIdx].push(finalIdx);
    }
  } else if (compiledSteps.length > 0) {
    compiledSteps[compiledSteps.length - 1].isFinal = true;
  }

  // Build normalized beat data (highlights + diagram cues + step indices)
  const normalizedBeats = opts.beats.map((beat, bIdx) => {
    const highlights: DirectPdfNormalizedHighlight[] = [];
    if (Array.isArray(beat.highlights)) {
      for (const h of beat.highlights) {
        const norm = normalizeHighlightBox(h);
        if (norm) highlights.push(norm);
      }
    }
    const diagramCues: DirectPdfDiagramCue[] = Array.isArray(beat.diagram_cues)
      ? beat.diagram_cues.slice(0, 8)
      : [];
    return {
      id: beat.id || `beat_${bIdx + 1}`,
      kind: beat.kind || "working",
      stepIds: beatStepIdMap[bIdx] || [],
      highlights,
      diagramCues,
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

  // Resolve Writing Style, Semantic Ink Palette, and Exam Board Badge
  const writingCfg = getWritingStyleConfig(opts.writingStyle || "goodnotes_hand");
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
  // Always prioritize bundled offline handwriting fonts (`Kalam`, `Caveat`, `Patrick Hand`) when not clean_print!
  const handFontFamily = opts.isRtl
    ? "'Noto Naskh Arabic', 'Amiri', Georgia, serif"
    : writingCfg.id === "clean_print"
      ? writingCfg.fontFamily
      : `'Kalam', 'Caveat', 'Patrick Hand', ${writingCfg.fontFamily}`;

  const googleFontsLink = writingCfg.googleFontsCssUrl
    ? `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link href="${writingCfg.googleFontsCssUrl}" rel="stylesheet" />`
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
  const topPanelFlexBasis = isPortrait ? "42%" : "44%";
  const deskBg = inkCfg.isDark ? "#0D111A" : "#E8E3D9";

  return `<!DOCTYPE html>
<html lang="${opts.isRtl ? "ar" : "en"}" dir="${dirAttr}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(opts.questionNumber)} — ${escapeHtml(opts.paperTitle)}</title>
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
      font-weight: ${writingCfg.fontWeight};
      line-height: 1.24;
      letter-spacing: ${writingCfg.letterSpacing};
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
      clip-path: inset(0 100% 0 0);
      will-change: clip-path;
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

    #question-panel {
      flex: 0 0 ${topPanelFlexBasis};
      min-height: 0;
      background: #FFFFFF;
      border: 1px solid ${inkCfg.cropCardBorder};
      border-radius: 10px;
      padding: 10px 16px;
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
      max-height: calc(${topPanelFlexBasis === "42%" ? "42vh" : "44vh"} - 24px);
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
      gap: 11px;
      align-items: flex-start;
      width: 100%;
      padding: 2px 4px 24px 4px;
      will-change: transform;
    }

    /* Card-free handwritten working line */
    .hand-row {
      width: 100%;
      display: flex;
      align-items: baseline;
      gap: 12px;
      padding: 2px 4px;
      opacity: 0;
      transform: translateY(4px);
    }
    .hand-margin-num {
      flex: 0 0 auto;
      font-family: ${handFontFamily};
      font-size: ${isPortrait ? "18px" : "22px"};
      font-weight: 700;
      color: ${inkCfg.mutedInk};
      opacity: 0.72;
      min-width: 24px;
    }
    .hand-text-wrap {
      flex: 1 1 auto;
      position: relative;
      display: inline-block;
    }
    .hand-text {
      display: inline-block;
      font-family: ${handFontFamily};
      font-size: ${isPortrait ? `${Math.round(24 * writingCfg.mathScale)}px` : `${Math.round(29 * writingCfg.mathScale)}px`};
      font-weight: ${writingCfg.fontWeight};
      line-height: 1.32;
      letter-spacing: ${writingCfg.letterSpacing};
      color: ${inkCfg.coreInk};
      clip-path: inset(0 100% 0 0);
      will-change: clip-path;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .hand-row.tone-formula .hand-text {
      color: ${inkCfg.formulaInk};
      text-decoration: underline;
      text-decoration-color: rgba(37, 99, 235, 0.35);
      text-underline-offset: 5px;
    }
    .hand-row.tone-trap .hand-text {
      color: ${inkCfg.trapInk};
    }
    .hand-row.is-final {
      margin-top: 4px;
      padding: 6px 14px;
      width: auto;
      max-width: 96%;
      position: relative;
    }
    .hand-row.is-final .hand-text {
      color: ${inkCfg.answerInk};
      font-weight: 700;
      font-size: ${isPortrait ? "26px" : "31px"};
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
      white-space: nowrap;
    }

    /* Compact handwritten examiner warning note */
    .hand-trap-note {
      margin-top: 6px;
      font-family: ${handFontFamily};
      font-size: ${isPortrait ? "19px" : "22px"};
      color: ${inkCfg.trapInk};
      font-style: italic;
      opacity: 0;
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .hand-trap-star {
      font-weight: 700;
      font-style: normal;
      text-decoration: underline;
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
  </div>`
  }

  <div id="writing-pen">${penSvg}</div>

  <script>
    (function () {
      const DATA = ${safeJsonForInlineScript(payload)};
      const HL_COLORS = {
        yellow: "rgba(250, 204, 21, 0.36)",
        green: "rgba(74, 222, 128, 0.32)",
        pink: "rgba(244, 114, 182, 0.30)",
        blue: "rgba(96, 165, 250, 0.32)",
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
        // Clean multiplication asterisk between digits/variables
        s = s.replace(/(\\d|\\))\\s*\\*\\s*(\\d|\\()/g, "$1 × $2");
        return s;
      }

      // Organic hand-drawn sketchy SVG ellipse loop around final answers
      function createSketchyLoopSvg(color) {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("class", "pdf-final-loop");
        svg.setAttribute("viewBox", "0 0 240 60");
        svg.setAttribute("preserveAspectRatio", "none");
        const path = document.createElementNS(ns, "path");
        path.setAttribute(
          "d",
          "M 14 14 C 60 3, 185 4, 226 14 C 238 22, 236 44, 222 50 C 175 58, 52 57, 14 48 C 3 40, 4 19, 18 11"
        );
        path.setAttribute("fill", "rgba(16, 185, 129, 0.08)");
        path.setAttribute("stroke", color || "#059669");
        path.setAttribute("stroke-width", "2.6");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-dasharray", "640");
        path.setAttribute("stroke-dashoffset", "640");
        svg.appendChild(path);
        return { svg, path, len: 640 };
      }

      // Add a hand-drawn SVG diagram cue (arrow, circle, underline, label)
      function appendDiagramCue(svgEl, cue, baseBox) {
        const ns = "http://www.w3.org/2000/svg";
        const color = CUE_COLORS[cue.tone || "red"] || "#DC2626";
        const bx = baseBox ? baseBox.x : 0;
        const by = baseBox ? baseBox.y : 0;
        const bw = baseBox ? baseBox.w : 1;
        const bh = baseBox ? baseBox.h : 1;

        const mapX = (nx) => (bx + Math.max(0.01, Math.min(0.99, Number(nx) || 0.5)) * bw) * 1000;
        const mapY = (ny) => (by + Math.max(0.01, Math.min(0.99, Number(ny) || 0.5)) * bh) * 1000;

        const g = document.createElementNS(ns, "g");
        g.style.opacity = "0";
        const x1 = mapX(cue.x1);
        const y1 = mapY(cue.y1);
        const x2 = mapX(cue.x2 !== undefined ? cue.x2 : cue.x1 + 0.12);
        const y2 = mapY(cue.y2 !== undefined ? cue.y2 : cue.y1);

        let strokePath = null;
        let pathLen = 300;
        if (cue.kind === "circle") {
          const r = Math.max(18, Math.min(85, Math.hypot(x2 - x1, y2 - y1) || 34));
          strokePath = document.createElementNS(ns, "ellipse");
          strokePath.setAttribute("cx", String(x1));
          strokePath.setAttribute("cy", String(y1));
          strokePath.setAttribute("rx", String(r));
          strokePath.setAttribute("ry", String(r * 0.78));
          strokePath.setAttribute("fill", "none");
          strokePath.setAttribute("stroke", color);
          strokePath.setAttribute("stroke-width", "4");
          strokePath.setAttribute("stroke-linecap", "round");
          pathLen = Math.round(2 * Math.PI * r);
          strokePath.setAttribute("stroke-dasharray", String(pathLen));
          strokePath.setAttribute("stroke-dashoffset", String(pathLen));
          g.appendChild(strokePath);
        } else if (cue.kind === "arrow" || cue.kind === "underline") {
          strokePath = document.createElementNS(ns, "path");
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2 - (cue.kind === "arrow" ? 12 : 0);
          let d = "M " + x1.toFixed(1) + " " + y1.toFixed(1) + " Q " + mx.toFixed(1) + " " + my.toFixed(1) + " " + x2.toFixed(1) + " " + y2.toFixed(1);
          if (cue.kind === "arrow") {
            const ang = Math.atan2(y2 - my, x2 - mx);
            const hl = 15;
            const ax1 = x2 - hl * Math.cos(ang - 0.52);
            const ay1 = y2 - hl * Math.sin(ang - 0.52);
            const ax2 = x2 - hl * Math.cos(ang + 0.52);
            const ay2 = y2 - hl * Math.sin(ang + 0.52);
            d += " M " + ax1.toFixed(1) + " " + ay1.toFixed(1) + " L " + x2.toFixed(1) + " " + y2.toFixed(1) + " L " + ax2.toFixed(1) + " " + ay2.toFixed(1);
          }
          strokePath.setAttribute("d", d);
          strokePath.setAttribute("fill", "none");
          strokePath.setAttribute("stroke", color);
          strokePath.setAttribute("stroke-width", "4");
          strokePath.setAttribute("stroke-linecap", "round");
          strokePath.setAttribute("stroke-linejoin", "round");
          pathLen = Math.max(80, Math.round(Math.hypot(x2 - x1, y2 - y1) * 1.45) + 40);
          strokePath.setAttribute("stroke-dasharray", String(pathLen));
          strokePath.setAttribute("stroke-dashoffset", String(pathLen));
          g.appendChild(strokePath);
        }

        if (cue.text) {
          const txt = document.createElementNS(ns, "text");
          txt.setAttribute("x", String(cue.kind === "label" ? x1 : x2 + 6));
          txt.setAttribute("y", String(cue.kind === "label" ? y1 : y2 - 6));
          txt.setAttribute("fill", color);
          txt.setAttribute("font-size", "22");
          txt.setAttribute("font-weight", "700");
          txt.setAttribute("font-family", "${handFontFamily.replace(/"/g, "'")}");
          txt.textContent = cue.text;
          g.appendChild(txt);
        }

        svgEl.appendChild(g);
        return { g, strokePath, pathLen };
      }

      // ================================================================
      // ON-PAPER RENDERER (WRITES DIRECTLY ON THE REAL PDF BLANK SPACE)
      // ================================================================
      let onPaperRefs = null;
      let splitRefs = null;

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

        // Determine writable slots directly on the real PDF page from PyMuPDF zones
        const stepEls = [];
        const dotted = Array.isArray(DATA.dottedLines) ? DATA.dottedLines.filter((d) => d.y <= 0.905) : [];
        const zones = Array.isArray(DATA.writableZones) ? DATA.writableZones : [];

        // Build vertical writing anchors inside PyMuPDF's exact safe blank zones
        const stepSlots = [];
        const overflowStepIndices = [];

        // Prefer dotted answer lines if enough dotted lines exist; otherwise use largest open blank zones
        const totalSteps = DATA.steps.length;
        const usableDotted = dotted.filter((d) => !d.is_final_answer_line);

        if (usableDotted.length >= Math.max(2, totalSteps - 1)) {
          // Snap each handwritten step directly onto the exam paper's real dotted lines!
          for (let i = 0; i < totalSteps; i++) {
            const st = DATA.steps[i];
            if (st.isFinal && DATA.answerLine) {
              stepSlots.push({
                x: DATA.answerLine.x,
                y: DATA.answerLine.y - 0.022,
                width: DATA.answerLine.width,
                fontSize: Math.max(17, Math.round(sheetW * 0.021)),
                isOverflow: false,
              });
            } else if (i < dotted.length) {
              const dl = dotted[i];
              stepSlots.push({
                x: dl.x + 0.008,
                y: dl.y - 0.021,
                width: Math.max(0.35, dl.width - 0.02),
                fontSize: Math.max(17, Math.round(sheetW * 0.0205)),
                isOverflow: false,
              });
            } else {
              overflowStepIndices.push(i);
              stepSlots.push({ isOverflow: true });
            }
          }
        } else if (zones.length > 0) {
          // Flow handwritten steps smoothly inside PyMuPDF's open white working boxes (strict running cursor_y!)
          let zIdx = 0;
          let cursorY = zones[0].y + 0.008;
          const lineStepNorm = Math.max(0.028, Math.min(0.044, (zones.reduce((a, z) => a + z.height, 0) - 0.02) / Math.max(1, totalSteps)));
          const fontPx = Math.max(17, Math.min(27, Math.round(sheetH * lineStepNorm * 0.62)));

          for (let i = 0; i < totalSteps; i++) {
            const st = DATA.steps[i];
            if (st.isFinal && DATA.answerLine) {
              stepSlots.push({
                x: DATA.answerLine.x + 0.01,
                y: DATA.answerLine.y - 0.022,
                width: Math.max(0.30, DATA.answerLine.width - 0.02),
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
              const extraLines = st.text.length > 68 ? 1.55 : 1.0;
              cursorY += lineStepNorm * extraLines;
            } else {
              overflowStepIndices.push(i);
              stepSlots.push({ isOverflow: true });
            }
          }
        } else {
          // No PyMuPDF blank zone detected -> place overflow steps cleanly on rough-work sheet beside PDF
          for (let i = 0; i < totalSteps; i++) {
            overflowStepIndices.push(i);
            stepSlots.push({ isOverflow: true });
          }
        }

        // Render DOM elements for every handwritten step directly on the paper (or rough-work pad)
        DATA.steps.forEach((st, idx) => {
          const slot = stepSlots[idx] || { isOverflow: true };
          const slant = (((idx * 7) % 5) - 2) * 0.16; // subtle organic handwriting micro-tilt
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
            lineEl.appendChild(txtEl);

            if (DATA.showMarkBadges && st.markTag) {
              const mk = document.createElement("span");
              mk.className = "pdf-ink-mark";
              mk.textContent = st.markTag;
              lineEl.appendChild(mk);
            }

            let loopObj = null;
            if (st.isFinal) {
              loopObj = createSketchyLoopSvg(DATA.ink.answer);
              lineEl.appendChild(loopObj.svg);
            }

            inkLayer.appendChild(lineEl);
            stepEls.push({
              row: lineEl,
              txt: txtEl,
              loop: loopObj,
              isOverflow: false,
              focusYNorm: Math.max(0.06, Math.min(0.88, slot.y)),
            });
          } else {
            // Overflow line inside the slide-in rough-work pad
            const row = document.createElement("div");
            row.className = "hand-row" + (st.isFinal ? " is-final" : "");
            const txt = document.createElement("span");
            txt.className = "hand-text";
            txt.style.fontSize = "21px";
            txt.style.color = inkColor;
            txt.innerHTML = formatMathHtml(st.text);
            row.appendChild(txt);
            if (DATA.showMarkBadges && st.markTag) {
              const mk = document.createElement("span");
              mk.className = "hand-mark-tag";
              mk.style.fontSize = "15px";
              mk.textContent = st.markTag;
              row.appendChild(mk);
            }
            let loopObj = null;
            if (st.isFinal) {
              loopObj = createSketchyLoopSvg(DATA.ink.answer);
              row.appendChild(loopObj.svg);
            }
            roughLinesEl.appendChild(row);
            stepEls.push({
              row,
              txt,
              loop: loopObj,
              isOverflow: true,
              focusYNorm: cb.y + cb.h * 0.5,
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
              // Map crop-relative highlight (0..1) into full-page coordinates
              const px = cb.x + h.x * cb.w;
              const py = cb.y + h.y * cb.h;
              const pw = h.width * cb.w;
              const ph = h.height * cb.h;
              boxEl.style.left = (px * 100).toFixed(2) + "%";
              boxEl.style.top = (py * 100).toFixed(2) + "%";
              boxEl.style.width = (pw * 100).toFixed(2) + "%";
              boxEl.style.height = (ph * 100).toFixed(2) + "%";
              hlLayer.appendChild(boxEl);
              items.push({ kind: "highlight", el: boxEl, weight: 0.85 });
              beatFocusY = py;
            });
          }

          if (Array.isArray(beat.diagramCues)) {
            beat.diagramCues.forEach((cue) => {
              const cueObj = appendDiagramCue(cueSvg, cue, cb);
              items.push({ kind: "cue", cueObj, weight: 0.9 });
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
          const scheduled = items.map((it) => {
            const t0 = (accW / totalW) * 0.88;
            accW += it.weight;
            const t1 = (accW / totalW) * 0.88;
            return Object.assign({}, it, { t0, t1 });
          });

          return { startMs, endMs, durMs, items: scheduled, focusY: beatFocusY };
        });

        totalDurationMs = Math.max(1500, cursorMs);
        window.__TOTAL_DURATION_MS__ = totalDurationMs;

        onPaperRefs = {
          worldEl,
          wrapEl,
          sheetW,
          sheetH,
          vw,
          vh,
          cb,
          roughPad,
          hasOverflow: overflowStepIndices.length > 0,
          customStrokeEls,
        };
      }

      // ================================================================
      // CARD-FREE GOODNOTES SPLIT RENDERER (FALLBACK FOR DENSE MCQs)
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

        // Card-free handwritten lines directly on notebook paper
        DATA.steps.forEach((st, idx) => {
          const row = document.createElement("div");
          const toneCls = st.isFinal ? " is-final" : st.tone && st.tone !== "core" ? " tone-" + st.tone : "";
          row.className = "hand-row" + toneCls;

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
          wrap.appendChild(txt);

          let loopObj = null;
          if (st.isFinal) {
            loopObj = createSketchyLoopSvg(DATA.ink.answer);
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
          stepRowEls.push({ row, txt, loop: loopObj });
        });

        if (DATA.examinerTrap) {
          trapNoteEl = document.createElement("div");
          trapNoteEl.className = "hand-trap-note";
          trapNoteEl.innerHTML =
            '<span class="hand-trap-star">Note:</span> <span>' +
            formatMathHtml(DATA.examinerTrap) +
            "</span>";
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
              hlEntries.push({ el: boxEl, norm: h });
              items.push({ kind: "highlight", el: boxEl, weight: 0.9 });
            });
          }

          if (Array.isArray(beat.diagramCues)) {
            beat.diagramCues.forEach((cue) => {
              const cueObj = appendDiagramCue(cueSvg, cue, null);
              items.push({ kind: "cue", cueObj, weight: 0.9 });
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
          const scheduled = items.map((it) => {
            const t0 = (accW / totalW) * 0.88;
            accW += it.weight;
            const t1 = (accW / totalW) * 0.88;
            return Object.assign({}, it, { t0, t1 });
          });

          return { startMs, endMs, durMs, items: scheduled };
        });

        totalDurationMs = Math.max(1500, cursorMs);
        window.__TOTAL_DURATION_MS__ = totalDurationMs;

        splitRefs = { cropStage, qImg, hlEntries, stepsScrollBox, stepsStack, mcqCardEls, trapNoteEl };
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
              if (itemP <= 0) {
                it.cueObj.g.style.opacity = "0";
              } else {
                it.cueObj.g.style.opacity = "1";
                if (it.cueObj.strokePath) {
                  it.cueObj.strokePath.setAttribute(
                    "stroke-dashoffset",
                    String((it.cueObj.pathLen * (1 - itemP)).toFixed(1))
                  );
                }
              }
            } else if (it.kind === "step") {
              const ref = it.ref;
              if (itemP <= 0) {
                ref.row.style.opacity = "0";
                ref.txt.style.clipPath = DATA.isRtl ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)";
                if (ref.loop) ref.loop.path.setAttribute("stroke-dashoffset", String(ref.loop.len));
              } else {
                ref.row.style.opacity = String(Math.min(1, itemP * 6).toFixed(3));
                const writeP = Math.min(1, itemP / 0.88);
                const pct = ((1 - writeP) * 100).toFixed(2) + "%";
                ref.txt.style.clipPath = DATA.isRtl
                  ? "inset(0 0 0 " + pct + ")"
                  : "inset(0 " + pct + " 0 0)";

                if (ref.loop) {
                  const loopP = Math.max(0, Math.min(1, (itemP - 0.72) / 0.28));
                  ref.loop.path.setAttribute(
                    "stroke-dashoffset",
                    String((ref.loop.len * (1 - loopP)).toFixed(1))
                  );
                }

                if (ref.isOverflow) {
                  anyOverflowVisible = true;
                }
                lastRevealedRow = ref.row;

                if (DATA.penEnabled && writeP > 0.02 && writeP < 0.99) {
                  activePen = { el: ref.txt, progress: writeP };
                }
              }
            }
          }
        }

        // Update ON-PAPER camera glide + custom user handwriting stroke replay
        if (onPaperRefs) {
          const { worldEl, wrapEl, sheetW, sheetH, vw, vh, cb, roughPad, hasOverflow, customStrokeEls } = onPaperRefs;
          const xCenter = (vw - sheetW) / 2;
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
            roughPad.style.opacity = anyOverflowVisible ? "1" : "0";
            roughPad.style.transform = anyOverflowVisible ? "translateX(0)" : "translateX(36px)";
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

        // Update SPLIT-WHITEBOARD smooth internal scroll, MCQ elimination & trap note
        if (splitRefs) {
          syncSplitHighlights();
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
            const tp = Math.max(0, Math.min(1, (globalP - 0.82) / 0.12));
            splitRefs.trapNoteEl.style.opacity = tp.toFixed(3);
            if (tp > 0.2) lastRevealedRow = splitRefs.trapNoteEl;
          }
          const boxH = splitRefs.stepsScrollBox.clientHeight || 340;
          let scrollY = 0;
          if (lastRevealedRow) {
            const bot = lastRevealedRow.offsetTop + lastRevealedRow.offsetHeight + 24;
            if (bot > boxH) scrollY = bot - boxH;
          }
          splitRefs.stepsStack.style.transform = "translate3d(0, " + (-scrollY).toFixed(1) + "px, 0)";
        }

        // Position realistic moving stylus pen tip directly at the live ink writing edge
        if (activePen && penEl) {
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
        buildScene();
        renderAtMs(0);
        if (!rafId) rafId = requestAnimationFrame(playRealtime);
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
