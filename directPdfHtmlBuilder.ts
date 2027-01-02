/**
 * Split-Screen Question-Crop + Solution Whiteboard HTML5 Video Compiler
 *
 * Implements 4 strict layout & accuracy guarantees:
 * 1. Split-Screen Layout: Top 46% renders ONLY the cropped active question region with safe padding
 *    (zero full-page scrolling, zero overlap with [Turn over] or copyright footers).
 *    Bottom 52% is a dedicated, solid-background Solution Whiteboard.
 * 2. Top-Left Normalized Highlight Coordinates (0.0..1.0): All highlight bounding boxes use a single
 *    top-left origin (y = 0 at top) normalized relative to the CROPPED question image, multiplied by
 *    actual rendered image width/height right before drawing, and strictly clamped inside the crop.
 * 3. Vertical Flex Flow for Math Steps: Never uses hardcoded (x, y) coordinates for solution steps.
 *    Steps stack via `display: flex; flex-direction: column; gap: 12px; align-items: flex-start;`.
 * 4. Debug Verification Mode (`DEBUG_BOXES=true`): Draws a thin red border around the question crop
 *    and yellow highlight verification boxes with normalized coordinate readouts.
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
  /** Normalized left edge (0.0 to 1.0) relative to the cropped question image (top-left origin) */
  x: number;
  /** Normalized top edge (0.0 to 1.0) relative to the cropped question image (top-left origin) */
  y: number;
  /** Normalized width (0.0 to 1.0) relative to the cropped question image */
  width: number;
  /** Normalized height (0.0 to 1.0) relative to the cropped question image */
  height: number;
  tone?: "yellow" | "green" | "pink" | "blue";
  label?: string;
}

export interface DirectPdfHandwritingZone {
  /** Deprecated legacy anchor kept for backward compatibility; rendered inside vertical flex flow */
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
      type: "angle_arc";
      cx: number;
      cy: number;
      r: number;
      start_deg: number;
      end_deg: number;
      tone?: "blue" | "red" | "green" | "pencil";
      label?: string;
    }
  | {
      type: "compass_arc";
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
  /** Legacy field preserved for backward schema compatibility (no full-page scrolling occurs) */
  focus_y_pct: number;
  sheet?: "pdf" | "overflow";
  /** Indices into BuildDirectPdfPaperHtmlOptions.steps revealed on this beat */
  step_indices?: number[];
  /** Normalized 0.0..1.0 highlight boxes relative to the cropped question image */
  highlights?: DirectPdfNormalizedHighlight[];
  /** Optional explicit step lines for this beat (rendered in vertical flex stack) */
  step_lines?: string[];
  /** Legacy fields retained for backward compatibility with older saved plans */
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
  /** Full PDF page data URL (fallback if croppedQuestionImageDataUrl is unavailable) */
  pageImageDataUrl: string;
  /** Pre-cropped image containing ONLY the active target question (preferred) */
  croppedQuestionImageDataUrl?: string;
  /** Strict 1-sentence summary restating what the cropped question actually asks */
  questionSummary?: string;
  /** Ordered step-by-step math working lines (rendered via vertical flex flow) */
  steps?: string[];
  /** Optional per-step mark-scheme tag ([M1], [A1], [1 pt], [L3]) & semantic ink tone */
  stepMeta?: DirectPdfStepMeta[];
  /** Optional 2-4 step strategy plan ticked off live during solving */
  strategyPlan?: string[];
  /** Optional 1-sentence examiner watch-out trap (ET Physics style) */
  examinerTrap?: string;
  /** Optional MCQ A/B/C/D distractor elimination panel */
  mcqElimination?: DirectPdfMcqElimination | null;
  /** Verified final answer highlighted at the end of the solution whiteboard */
  finalAnswer?: string;
  /** Exam board & sub-paper archetype metadata */
  examBoard?: ExamBoardId;
  examBoardBadge?: string;
  paperArchetype?: PaperArchetypeId;
  writingStyle?: WritingStyleId;
  inkPalette?: InkPaletteId;
  showMarkBadges?: boolean;
  /** Top-left origin [ymin, xmin, ymax, xmax] in 0..1000 relative to full page */
  questionBox?: [number, number, number, number];
  penStyle: "stylus" | "hand_pen" | "none";
  paperStyle?: "lined_paper" | "whiteboard" | "chalkboard" | null;
  cameraMode: "zoomed_question" | "full_page";
  aspectRatio: "16:9" | "9:16" | "1:1" | "4:5";
  isRtl: boolean;
  /** Draws thin red border around question crop + yellow border around highlight boxes */
  debugBoxes?: boolean;
  beats: DirectPdfBeat[];
}

export interface DirectPdfOverflowPlan {
  beatSheetIndex: number[];
  overflowSheetCount: number;
}

/**
 * Converts a bottom-left origin PDF rectangle coordinate to top-left origin (`y = 0` at top).
 * Formula: y_top = page_height - (y_bottom + box_height)
 */
export function convertBottomLeftToTopLeft(
  yBottom: number,
  boxHeight: number,
  pageHeight: number
): number {
  return Math.max(0, pageHeight - (yBottom + boxHeight));
}

/**
 * Clamps a [ymin, xmin, ymax, xmax] question crop box (0..1000, top-left origin)
 * so copyright footers / [Turn over] lines in the bottom ~8.5% of exam pages are excluded.
 */
export function clampQuestionCropBox(
  box?: [number, number, number, number] | null
): [number, number, number, number] | undefined {
  if (!Array.isArray(box) || box.length !== 4) return undefined;
  const nums = box.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return undefined;

  // Auto-promote 0.0..1.0 normalized coords to 0..1000 if all <= 1.05
  const scale = Math.max(...nums) <= 1.05 ? 1000 : 1;
  let ymin = Math.max(0, Math.min(960, Math.round(nums[0] * scale)));
  let xmin = Math.max(0, Math.min(960, Math.round(nums[1] * scale)));
  let ymax = Math.max(ymin + 40, Math.min(1000, Math.round(nums[2] * scale)));
  let xmax = Math.max(xmin + 60, Math.min(1000, Math.round(nums[3] * scale)));

  // Exclude exam paper copyright footer & "[Turn over]" region (y > 915) unless question starts near bottom
  if (ymin < 820 && ymax > 915) {
    ymax = 915;
  }
  if (ymax - ymin < 40 || xmax - xmin < 60) return undefined;
  return [ymin, xmin, ymax, xmax];
}

/**
 * Normalizes and strictly clamps a highlight box into 0.0..1.0 coordinates (top-left origin)
 * relative to the cropped question image so it can never escape the question crop or touch a footer.
 */
export function normalizeHighlightBox(raw: {
  x?: unknown;
  y?: unknown;
  width?: unknown;
  height?: unknown;
  w?: unknown;
  h?: unknown;
  tone?: unknown;
  label?: unknown;
}): DirectPdfNormalizedHighlight | null {
  let x = Number(raw.x);
  let y = Number(raw.y);
  let width = Number(raw.width ?? raw.w);
  let height = Number(raw.height ?? raw.h);

  if (![x, y, width, height].every(Number.isFinite)) return null;

  // Auto-normalize if model accidentally emitted 0..100% or 0..1000 units instead of 0.0..1.0
  const maxVal = Math.max(Math.abs(x), Math.abs(y), Math.abs(width), Math.abs(height));
  if (maxVal > 100.5) {
    x /= 1000;
    y /= 1000;
    width /= 1000;
    height /= 1000;
  } else if (maxVal > 1.05) {
    x /= 100;
    y /= 100;
    width /= 100;
    height /= 100;
  }

  // Clamp strictly inside the cropped question region (top-left origin, 0.0..1.0)
  x = Math.max(0.01, Math.min(0.95, x));
  y = Math.max(0.01, Math.min(0.92, y));
  width = Math.max(0.04, Math.min(0.99 - x, width));
  height = Math.max(0.03, Math.min(0.95 - y, Math.min(0.36, height)));

  if (width < 0.02 || height < 0.02) return null;

  const tone: DirectPdfNormalizedHighlight["tone"] =
    raw.tone === "green" || raw.tone === "pink" || raw.tone === "blue" ? raw.tone : "yellow";
  const label =
    typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 48) : undefined;

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(width.toFixed(4)),
    height: Number(height.toFixed(4)),
    tone,
    label,
  };
}

/**
 * In Split-Screen mode, all steps flow cleanly inside the dedicated bottom Solution Whiteboard
 * (with automatic internal scroll for long proofs), so zero overflow sheets are needed.
 */
export function computeDirectPdfOverflowPlan(
  beats: DirectPdfBeat[],
  _questionBox?: [number, number, number, number]
): DirectPdfOverflowPlan {
  return {
    beatSheetIndex: beats.map(() => 0),
    overflowSheetCount: 0,
  };
}

function escapeHtml(str: string): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeImageDataUrl(raw?: string): string {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    if (trimmed.length <= 2_400_000) {
      return trimmed;
    }
  }
  return "";
}

function safeJsonForScriptTag(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function estimateBeatDurationMs(beat: DirectPdfBeat): number {
  const words = (beat.spoken_narration || "").trim().split(/\s+/).filter(Boolean).length;
  const baseMs = Math.round((words / 2.3) * 1000) + 650;
  return Math.max(2400, Math.min(18000, baseMs));
}

/**
 * Converts any legacy beat `annotations` into normalized 0.0..1.0 highlight boxes relative
 * to the cropped question image (strictly clamped inside the crop).
 */
function extractNormalizedHighlightsForBeat(
  beat: DirectPdfBeat,
  clampedQuestionBox?: [number, number, number, number],
  hasPreCroppedImage?: boolean
): DirectPdfNormalizedHighlight[] {
  const out: DirectPdfNormalizedHighlight[] = [];

  if (Array.isArray(beat.highlights)) {
    for (const h of beat.highlights) {
      const norm = normalizeHighlightBox(h);
      if (norm) out.push(norm);
    }
  }

  if (out.length > 0 || !Array.isArray(beat.annotations)) {
    return out;
  }

  // Remap legacy 0..100 full-page annotations into cropped-question 0.0..1.0 space
  const qTop = clampedQuestionBox ? clampedQuestionBox[0] / 1000 : 0;
  const qLeft = clampedQuestionBox ? clampedQuestionBox[1] / 1000 : 0;
  const qHeight = clampedQuestionBox ? Math.max(0.1, (clampedQuestionBox[2] - clampedQuestionBox[0]) / 1000) : 1;
  const qWidth = clampedQuestionBox ? Math.max(0.1, (clampedQuestionBox[3] - clampedQuestionBox[1]) / 1000) : 1;

  const mapPagePctToCrop = (pxPct: number, pyPct: number): { x: number; y: number } => {
    const nx = pxPct > 1.05 ? pxPct / 100 : pxPct;
    const ny = pyPct > 1.05 ? pyPct / 100 : pyPct;
    if (hasPreCroppedImage || !clampedQuestionBox) {
      return { x: nx, y: ny };
    }
    return {
      x: (nx - qLeft) / qWidth,
      y: (ny - qTop) / qHeight,
    };
  };

  for (const ann of beat.annotations) {
    if (ann.type === "highlighter") {
      const p1 = mapPagePctToCrop(Math.min(ann.x1, ann.x2), Math.min(ann.y1, ann.y2));
      const p2 = mapPagePctToCrop(Math.max(ann.x1, ann.x2), Math.max(ann.y1, ann.y2));
      const norm = normalizeHighlightBox({
        x: p1.x,
        y: Math.max(0.01, p1.y - 0.03),
        width: Math.max(0.08, p2.x - p1.x),
        height: Math.max(0.06, p2.y - p1.y + 0.06),
        tone: ann.tone || "yellow",
      });
      if (norm) out.push(norm);
    } else if (ann.type === "highlight_box") {
      const tl = mapPagePctToCrop(ann.x, ann.y);
      const br = mapPagePctToCrop(ann.x + ann.w, ann.y + ann.h);
      const norm = normalizeHighlightBox({
        x: tl.x,
        y: tl.y,
        width: Math.max(0.06, br.x - tl.x),
        height: Math.max(0.05, br.y - tl.y),
        tone: ann.tone === "green" ? "green" : ann.tone === "blue" ? "blue" : "yellow",
      });
      if (norm) out.push(norm);
    } else if (ann.type === "circle") {
      const c = mapPagePctToCrop(ann.cx, ann.cy);
      const rNorm = (ann.r > 1.05 ? ann.r / 100 : ann.r) / (hasPreCroppedImage ? 1 : qWidth);
      const norm = normalizeHighlightBox({
        x: c.x - rNorm,
        y: c.y - rNorm,
        width: Math.max(0.06, rNorm * 2),
        height: Math.max(0.06, rNorm * 2),
        tone: ann.tone === "green" ? "green" : "yellow",
        label: ann.label,
      });
      if (norm) out.push(norm);
    }
  }

  return out;
}

export function buildDirectPdfPaperHtml(opts: BuildDirectPdfPaperHtmlOptions): string {
  const safeCroppedImg = sanitizeImageDataUrl(opts.croppedQuestionImageDataUrl);
  const safePageImg = sanitizeImageDataUrl(opts.pageImageDataUrl);
  const clampedCropBox = clampQuestionCropBox(opts.questionBox);
  const hasPreCropped = Boolean(safeCroppedImg);

  // Compile sequential vertical-flow steps from structured opts.steps OR beat step_lines / handwriting_zones
  const compiledSteps: Array<{
    text: string;
    tone: "core" | "formula" | "trap" | "answer";
    markTag: string;
    isAnswer: boolean;
    beatIndex: number;
  }> = [];

  const globalSteps = Array.isArray(opts.steps)
    ? opts.steps.map((s) => String(s || "").trim()).filter(Boolean)
    : [];
  const globalStepMeta = Array.isArray(opts.stepMeta) ? opts.stepMeta : [];
  const showMarkBadges = opts.showMarkBadges !== false;

  const pickMeta = (sIdx: number, fallbackIsAnswer: boolean) => {
    const m = globalStepMeta[sIdx];
    const tone: "core" | "formula" | "trap" | "answer" =
      m?.tone === "formula" || m?.tone === "trap" || m?.tone === "answer" || m?.tone === "core"
        ? m.tone
        : fallbackIsAnswer
          ? "answer"
          : "core";
    const markTag =
      showMarkBadges && typeof m?.mark_tag === "string" ? m.mark_tag.trim().slice(0, 14) : "";
    return { tone, markTag };
  };

  const usedStepIndices = new Set<number>();

  const normalizedBeats = opts.beats.map((beat, bIdx) => {
    const highlights = extractNormalizedHighlightsForBeat(beat, clampedCropBox, hasPreCropped);
    const beatStepIds: number[] = [];

    if (Array.isArray(beat.step_indices) && beat.step_indices.length > 0 && globalSteps.length > 0) {
      for (const sIdx of beat.step_indices) {
        if (Number.isInteger(sIdx) && sIdx >= 0 && sIdx < globalSteps.length && !usedStepIndices.has(sIdx)) {
          usedStepIndices.add(sIdx);
          const id = compiledSteps.length;
          const meta = pickMeta(sIdx, beat.kind === "answer");
          compiledSteps.push({
            text: globalSteps[sIdx],
            tone: meta.tone,
            markTag: meta.markTag,
            isAnswer: beat.kind === "answer" || meta.tone === "answer",
            beatIndex: bIdx,
          });
          beatStepIds.push(id);
        }
      }
    } else if (Array.isArray(beat.step_lines) && beat.step_lines.length > 0) {
      for (const line of beat.step_lines) {
        const clean = String(line || "").trim();
        if (!clean) continue;
        const id = compiledSteps.length;
        compiledSteps.push({
          text: clean,
          tone: beat.kind === "answer" ? "answer" : "core",
          markTag: "",
          isAnswer: beat.kind === "answer",
          beatIndex: bIdx,
        });
        beatStepIds.push(id);
      }
    } else if (Array.isArray(beat.handwriting_zones) && beat.handwriting_zones.length > 0) {
      for (const z of beat.handwriting_zones) {
        const clean = String(z?.text || "").trim();
        if (!clean) continue;
        const id = compiledSteps.length;
        compiledSteps.push({
          text: clean,
          tone: z.tone === "red" ? "trap" : z.tone === "green" || beat.kind === "answer" ? "answer" : "core",
          markTag: "",
          isAnswer: Boolean(z.box) || beat.kind === "answer",
          beatIndex: bIdx,
        });
        beatStepIds.push(id);
      }
    }

    return {
      id: beat.id || `beat_${bIdx + 1}`,
      kind: beat.kind,
      spoken_narration: beat.spoken_narration,
      highlights,
      stepIds: beatStepIds,
    };
  });

  // If globalSteps existed but weren't referenced by step_indices, distribute them across non-intro beats
  if (globalSteps.length > 0 && usedStepIndices.size < globalSteps.length) {
    const remaining = globalSteps
      .map((text, idx) => ({ text, idx }))
      .filter((item) => !usedStepIndices.has(item.idx));
    const workingBeats = normalizedBeats
      .map((b, idx) => ({ b, idx }))
      .filter((entry) => entry.b.kind !== "intro");
    const targetBeats = workingBeats.length > 0 ? workingBeats : normalizedBeats.map((b, idx) => ({ b, idx }));

    remaining.forEach((item, rIdx) => {
      const target = targetBeats[Math.min(targetBeats.length - 1, Math.floor((rIdx / Math.max(1, remaining.length)) * targetBeats.length))];
      const id = compiledSteps.length;
      const meta = pickMeta(item.idx, target.b.kind === "answer");
      compiledSteps.push({
        text: item.text,
        tone: meta.tone,
        markTag: meta.markTag,
        isAnswer: false,
        beatIndex: target.idx,
      });
      target.b.stepIds.push(id);
    });
  }

  // Ensure verified finalAnswer is always appended clearly on the final beat
  const cleanFinalAnswer = (opts.finalAnswer || "").trim();
  if (cleanFinalAnswer) {
    const alreadyHasExact = compiledSteps.some(
      (s) => s.isAnswer && s.text.toLowerCase().includes(cleanFinalAnswer.toLowerCase())
    );
    if (!alreadyHasExact && normalizedBeats.length > 0) {
      const lastIdx = normalizedBeats.length - 1;
      const id = compiledSteps.length;
      compiledSteps.push({
        text: cleanFinalAnswer,
        tone: "answer",
        markTag: showMarkBadges ? "[A1]" : "",
        isAnswer: true,
        beatIndex: lastIdx,
      });
      normalizedBeats[lastIdx].stepIds.push(id);
    }
  }

  // Clean optional Strategy Plan, Examiner Trap, and MCQ A/B/C/D Elimination data
  const cleanStrategyPlan = Array.isArray(opts.strategyPlan)
    ? opts.strategyPlan.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 4)
    : [];
  const cleanExaminerTrap = (opts.examinerTrap || "").trim().slice(0, 180);
  const cleanMcqOptions: DirectPdfMcqOption[] =
    opts.mcqElimination && Array.isArray(opts.mcqElimination.options)
      ? opts.mcqElimination.options
          .map((o) => ({
            letter: String(o?.letter || "").trim().toUpperCase().slice(0, 2),
            status: (o?.status === "correct" ? "correct" : "eliminated") as "correct" | "eliminated",
            reason: String(o?.reason || "").trim().slice(0, 72),
          }))
          .filter((o) => /^[A-E]$/.test(o.letter))
          .slice(0, 5)
      : [];

  // Resolve Writing Style, Semantic Ink Palette, and Exam Board Header Badge
  const writingCfg = getWritingStyleConfig(opts.writingStyle);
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
    : "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif";
  const handFontFamily = opts.isRtl
    ? "'Noto Naskh Arabic', 'Amiri', Georgia, serif"
    : writingCfg.fontFamily;
  const googleFontsLink = writingCfg.googleFontsCssUrl
    ? `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link href="${writingCfg.googleFontsCssUrl}" rel="stylesheet" />`
    : "";

  const penPrimaryColor = inkCfg.stepAccentCycle[0] || "#2563EB";
  const penSvg =
    opts.penStyle === "none"
      ? ""
      : `<svg width="68" height="68" viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;filter:drop-shadow(2px 4px 4px rgba(15,23,42,0.28));">
          <path d="M4 4 L15 8 L8 15 Z" fill="#0F172A"/>
          <circle cx="4" cy="4" r="1.9" fill="${penPrimaryColor}"/>
          <path d="M10 10 L70 70 L79 61 L19 1 Z" fill="#F8FAFC" stroke="#334155" stroke-width="1.6" stroke-linejoin="round"/>
          <path d="M19 19 L27 11 L32 16 L24 24 Z" fill="${penPrimaryColor}"/>
          <path d="M62 62 L70 70 L79 61 L71 53 Z" fill="#FF6B00"/>
        </svg>`;

  const payload = {
    beats: normalizedBeats,
    steps: compiledSteps,
    strategyPlan: cleanStrategyPlan,
    examinerTrap: cleanExaminerTrap,
    mcqOptions: cleanMcqOptions,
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
  };

  const isPortrait = opts.aspectRatio === "9:16" || opts.aspectRatio === "4:5";
  const topPanelFlexBasis = isPortrait ? "42%" : "45%";
  const stepSurfaceBg = inkCfg.isDark ? "rgba(30, 41, 59, 0.72)" : "rgba(255, 255, 255, 0.92)";
  const stepSurfaceBorder = inkCfg.isDark ? "rgba(148, 163, 184, 0.22)" : "#E2E8F0";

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
      background: ${inkCfg.frameBg};
      font-family: ${uiFontFamily};
      -webkit-font-smoothing: antialiased;
      user-select: none;
    }

    /* SPLIT-SCREEN FRAME: Top 42-46% = Cropped Question | Bottom 54-58% = Dedicated Solution Whiteboard */
    #split-viewport {
      width: 100vw;
      height: 100vh;
      padding: ${isPortrait ? "14px 14px" : "14px 22px"};
      display: flex;
      flex-direction: column;
      gap: 11px;
      overflow: hidden;
    }

    /* TOP PANEL: Cropped Active Question Region ONLY */
    #question-panel {
      flex: 0 0 ${topPanelFlexBasis};
      min-height: 41%;
      max-height: 47%;
      background: ${inkCfg.cropCardBg};
      border: 1.5px solid ${inkCfg.cropCardBorder};
      border-radius: 14px;
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
      padding: 9px 16px 11px 16px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      overflow: hidden;
      position: relative;
    }

    .question-bar {
      flex: 0 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 13px;
      font-weight: 700;
      color: #0F172A;
    }

    .q-left-group {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .q-badge {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 3px 10px;
      border-radius: 7px;
      background: #0F172A;
      color: #FFFFFF;
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.02em;
      flex-shrink: 0;
    }
    .q-badge .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #FF6B00;
    }

    .board-pill {
      display: inline-flex;
      align-items: center;
      padding: 3px 9px;
      border-radius: 6px;
      background: ${inkCfg.badgeBg};
      border: 1px solid ${inkCfg.badgeBorder};
      color: ${inkCfg.badgeText};
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .q-meta {
      font-size: 12px;
      font-weight: 600;
      color: #64748B;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    #crop-container {
      flex: 1 1 0;
      min-height: 0;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: hidden;
      padding: 3px;
    }

    /* Wraps the cropped image tightly so highlight coordinates map 1:1 to rendered pixels */
    #crop-stage {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      max-width: 100%;
      max-height: 100%;
      line-height: 0;
    }

    #question-crop-img {
      display: block;
      max-width: 100%;
      max-height: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
      pointer-events: none;
    }

    /* Normalized 0.0..1.0 highlight boxes strictly inside rendered crop image bounds */
    #highlight-layer {
      position: absolute;
      left: 0;
      top: 0;
      width: 0;
      height: 0;
      pointer-events: none;
      overflow: hidden;
      z-index: 10;
    }

    .hl-box {
      position: absolute;
      border-radius: 4px;
      pointer-events: none;
      opacity: 0;
      transform-origin: ${opts.isRtl ? "right center" : "left center"};
      transform: scaleX(0);
      mix-blend-mode: multiply;
    }

    /* DEBUG_BOXES=true visual verification styling */
    body.debug-boxes #crop-stage {
      outline: 2px solid #EF4444;
      outline-offset: 0px;
    }
    .debug-crop-tag {
      display: none;
      position: absolute;
      top: 2px;
      ${opts.isRtl ? "right: 4px;" : "left: 4px;"}
      z-index: 30;
      background: #EF4444;
      color: #FFFFFF;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      font-weight: 700;
      line-height: 1.2;
      padding: 2px 5px;
      border-radius: 3px;
      letter-spacing: 0.03em;
      pointer-events: none;
    }
    body.debug-boxes .debug-crop-tag {
      display: block;
    }
    body.debug-boxes .hl-box {
      border: 2px solid #EAB308 !important;
      mix-blend-mode: normal !important;
    }
    .hl-debug-label {
      display: none;
      position: absolute;
      top: -15px;
      left: 0;
      background: #EAB308;
      color: #0F172A;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 9px;
      font-weight: 700;
      line-height: 1.2;
      padding: 1px 4px;
      border-radius: 2px;
      white-space: nowrap;
    }
    body.debug-boxes .hl-debug-label {
      display: block;
    }

    /* BOTTOM PANEL: Dedicated Solid-Background Solution Whiteboard (53-58% of frame) */
    #solution-panel {
      flex: 1 1 0;
      min-height: 51%;
      background-color: ${inkCfg.boardBg};
      background-image: ${inkCfg.boardPatternCss};
      background-size: ${inkCfg.id === "classic_exam" ? "100% 36px" : "22px 22px"};
      border: 1.5px solid ${inkCfg.boardBorder};
      border-radius: 14px;
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      position: relative;
    }

    .solution-header {
      flex: 0 0 auto;
      background: ${inkCfg.headerBg};
      border-bottom: 1px solid ${inkCfg.headerBorder};
      padding: 9px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
    }

    .solution-title {
      font-family: ${writingCfg.headingFontFamily};
      font-size: 14.5px;
      font-weight: 800;
      color: ${inkCfg.headerTitle};
      letter-spacing: 0.01em;
      white-space: nowrap;
    }

    .solution-summary {
      font-size: 12.5px;
      font-weight: 500;
      color: ${inkCfg.mutedInk};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Pinned Live-Ticked Strategy Plan Strip */
    #strategy-plan-bar {
      flex: 0 0 auto;
      display: none;
      flex-wrap: wrap;
      align-items: center;
      gap: 7px;
      padding: 7px 20px;
      background: ${inkCfg.planBg};
      border-bottom: 1px solid ${inkCfg.planBorder};
    }
    #strategy-plan-bar.has-plan {
      display: flex;
    }
    .plan-label {
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: ${inkCfg.mutedInk};
      margin-right: 4px;
    }
    .plan-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 9px;
      border-radius: 6px;
      border: 1px solid ${inkCfg.planBorder};
      background: ${stepSurfaceBg};
      color: ${inkCfg.coreInk};
      font-family: ${handFontFamily};
      font-size: 12.5px;
      font-weight: 600;
      transition: background 180ms ease, color 180ms ease, border-color 180ms ease;
    }
    .plan-chip .chk {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 15px;
      height: 15px;
      border-radius: 4px;
      border: 1.5px solid ${inkCfg.mutedInk};
      font-size: 10px;
      font-weight: 800;
      line-height: 1;
    }
    .plan-chip.is-done {
      background: ${inkCfg.planDoneBg};
      border-color: ${inkCfg.answerBorder};
      color: ${inkCfg.planDoneText};
    }
    .plan-chip.is-done .chk {
      background: ${inkCfg.answerBorder};
      border-color: ${inkCfg.answerBorder};
      color: #FFFFFF;
    }

    #steps-scroll-box {
      flex: 1 1 0;
      min-height: 0;
      position: relative;
      overflow: hidden;
      padding: ${isPortrait ? "12px 14px" : "14px 22px"};
    }

    /* STRICT VERTICAL FLEX FLOW — ZERO HARDCODED (x, y) COORDINATES */
    #steps-stack {
      display: flex;
      flex-direction: column;
      gap: 11px;
      align-items: ${opts.isRtl ? "flex-end" : "flex-start"};
      width: 100%;
      will-change: transform;
      transform: translate3d(0, 0, 0);
    }

    /* MCQ A / B / C / D Live Elimination Strip */
    #mcq-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(${isPortrait ? "140px" : "200px"}, 1fr));
      gap: 8px;
      width: 100%;
      margin-bottom: 2px;
    }
    .mcq-card {
      position: relative;
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 8px 11px;
      border-radius: 10px;
      background: ${stepSurfaceBg};
      border: 1.5px solid ${stepSurfaceBorder};
      transition: border-color 180ms ease, background 180ms ease, opacity 180ms ease;
      overflow: hidden;
    }
    .mcq-letter {
      flex: 0 0 auto;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      font-weight: 800;
      background: ${inkCfg.badgeBg};
      color: ${inkCfg.badgeText};
      border: 1.5px solid ${inkCfg.badgeBorder};
    }
    .mcq-reason {
      flex: 1 1 auto;
      font-family: ${handFontFamily};
      font-size: 13.5px;
      font-weight: 600;
      color: ${inkCfg.mutedInk};
      line-height: 1.25;
      opacity: 0;
    }
    .mcq-card.is-eliminated {
      opacity: 0.58;
      border-color: ${inkCfg.trapBorder};
      background: ${inkCfg.trapBg};
    }
    .mcq-card.is-eliminated .mcq-letter {
      background: #DC2626;
      border-color: #DC2626;
      color: #FFFFFF;
      text-decoration: line-through;
    }
    .mcq-card.is-eliminated .mcq-reason {
      opacity: 1;
      color: ${inkCfg.trapInk};
      text-decoration: line-through;
    }
    .mcq-card.is-correct {
      opacity: 1;
      border: 2px solid ${inkCfg.answerBorder};
      background: ${inkCfg.answerBg};
      box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.16);
    }
    .mcq-card.is-correct .mcq-letter {
      background: #059669;
      border-color: #059669;
      color: #FFFFFF;
    }
    .mcq-card.is-correct .mcq-reason {
      opacity: 1;
      color: ${inkCfg.answerInk};
      font-weight: 700;
    }

    .step-row {
      display: flex;
      flex-direction: ${opts.isRtl ? "row-reverse" : "row"};
      align-items: flex-start;
      gap: 11px;
      width: 100%;
      padding: 9px 14px;
      border-radius: 10px;
      background: ${stepSurfaceBg};
      border: 1px solid ${stepSurfaceBorder};
      opacity: 0;
      transform: translateY(8px);
      will-change: opacity, transform;
    }

    .step-row.tone-formula {
      background: ${inkCfg.formulaBg};
      border-color: ${inkCfg.badgeBorder};
    }

    .step-row.tone-trap {
      background: ${inkCfg.trapBg};
      border-color: ${inkCfg.trapBorder};
    }

    .step-row.is-answer {
      background: ${inkCfg.answerBg};
      border: 2px solid ${inkCfg.answerBorder};
      padding: 11px 16px;
    }

    .step-badge {
      flex: 0 0 auto;
      min-width: 28px;
      height: 28px;
      padding: 0 8px;
      border-radius: 7px;
      background: ${inkCfg.stepAccentCycle[0]};
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-top: 2px;
    }

    .step-row.is-answer .step-badge {
      background: ${inkCfg.answerBorder};
      color: #FFFFFF;
    }

    .step-text {
      flex: 1 1 auto;
      font-family: ${handFontFamily};
      font-size: ${isPortrait ? `clamp(17px, 3.2vw, ${Math.round(24 * writingCfg.mathScale)}px)` : `clamp(18px, 1.95vw, ${Math.round(25 * writingCfg.mathScale)}px)`};
      font-weight: ${writingCfg.fontWeight};
      letter-spacing: ${writingCfg.letterSpacing};
      line-height: ${writingCfg.lineHeight};
      color: ${inkCfg.coreInk};
      text-align: ${opts.isRtl ? "right" : "left"};
      white-space: pre-wrap;
      word-break: break-word;
      clip-path: inset(0 100% 0 0);
    }

    .step-row.tone-formula .step-text {
      color: ${inkCfg.formulaInk};
      font-weight: 700;
    }

    .step-row.tone-trap .step-text {
      color: ${inkCfg.trapInk};
      ${writingCfg.italicTrap ? "font-style: italic;" : ""}
    }

    .step-row.is-answer .step-text {
      font-weight: 800;
      color: ${inkCfg.answerInk};
    }

    .mark-tag {
      flex: 0 0 auto;
      align-self: center;
      padding: 2px 7px;
      border-radius: 6px;
      background: ${inkCfg.markTagBg};
      border: 1px solid ${inkCfg.markTagBorder};
      color: ${inkCfg.markTagText};
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px;
      font-weight: 800;
      letter-spacing: 0.02em;
      white-space: nowrap;
    }

    /* Examiner Watch-Out Trap Callout */
    #examiner-trap-card {
      width: 100%;
      display: flex;
      flex-direction: ${opts.isRtl ? "row-reverse" : "row"};
      align-items: center;
      gap: 10px;
      padding: 9px 14px;
      border-radius: 10px;
      background: ${inkCfg.trapBg};
      border: 1.5px dashed ${inkCfg.trapBorder};
      color: ${inkCfg.trapInk};
      opacity: 0;
      transform: translateY(8px);
    }
    .trap-pill {
      flex: 0 0 auto;
      padding: 2px 8px;
      border-radius: 5px;
      background: #DC2626;
      color: #FFFFFF;
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .trap-text {
      font-family: ${handFontFamily};
      font-size: ${isPortrait ? "15px" : "16.5px"};
      font-weight: 600;
      line-height: 1.3;
    }

    #writing-pen {
      position: absolute;
      left: 0;
      top: 0;
      width: 68px;
      height: 68px;
      pointer-events: none;
      z-index: 35;
      opacity: 0;
      will-change: transform, opacity;
      transform-origin: 4px 4px;
    }
  </style>
</head>
<body>
  <div id="split-viewport">
    <!-- TOP 45%: Cropped Active Question Region ONLY -->
    <section id="question-panel">
      <div class="question-bar">
        <div class="q-left-group">
          <span class="q-badge">
            <span class="dot"></span>
            <span>${escapeHtml(opts.questionNumber)}</span>
          </span>
          ${examBadgeText ? `<span class="board-pill">${escapeHtml(examBadgeText)}</span>` : ""}
        </div>
        <span class="q-meta">${escapeHtml(opts.questionTitle)} · Page ${opts.pageNumber}</span>
      </div>
      <div id="crop-container">
        <div id="crop-stage">
          <span class="debug-crop-tag">QUESTION CROP</span>
          <img id="question-crop-img" alt="Cropped question ${escapeHtml(opts.questionNumber)}" />
          <div id="highlight-layer"></div>
        </div>
      </div>
    </section>

    <!-- BOTTOM 55%: Clean Solid-Background Solution Whiteboard with Vertical Flex Flow -->
    <section id="solution-panel">
      <div class="solution-header">
        <span class="solution-title">Step-by-Step Solution</span>
        <span class="solution-summary">${escapeHtml(opts.questionSummary || opts.questionTitle)}</span>
      </div>
      <div id="strategy-plan-bar"></div>
      <div id="steps-scroll-box">
        <div id="steps-stack"></div>
        <div id="writing-pen">${penSvg}</div>
      </div>
    </section>
  </div>

  <script>
    (function () {
      const DATA = ${safeJsonForScriptTag(payload)};
      const PRE_CROPPED_SRC = ${safeJsonForScriptTag(safeCroppedImg)};
      const FULL_PAGE_SRC = ${safeJsonForScriptTag(safePageImg)};

      // Allow runtime DEBUG_BOXES toggle via server flag, URL ?DEBUG_BOXES=true, or window.__DEBUG_BOXES__
      let debugBoxes = Boolean(DATA.debugBoxes || window.__DEBUG_BOXES__);
      try {
        const qs = new URLSearchParams(window.location.search);
        if (qs.get("DEBUG_BOXES") === "true" || qs.get("debug_boxes") === "true") {
          debugBoxes = true;
        }
      } catch (_) {}
      if (debugBoxes) {
        document.body.classList.add("debug-boxes");
      }

      const HL_COLORS = {
        yellow: "rgba(253, 224, 71, 0.48)",
        green: "rgba(134, 239, 172, 0.44)",
        pink: "rgba(249, 168, 212, 0.44)",
        blue: "rgba(147, 197, 253, 0.42)",
      };

      const cropImg = document.getElementById("question-crop-img");
      const cropStage = document.getElementById("crop-stage");
      const hlLayer = document.getElementById("highlight-layer");
      const planBar = document.getElementById("strategy-plan-bar");
      const stepsScrollBox = document.getElementById("steps-scroll-box");
      const stepsStack = document.getElementById("steps-stack");
      const penEl = document.getElementById("writing-pen");

      const stepRowEls = [];
      const planChipEls = [];
      const mcqCardEls = [];
      let trapCardEl = null;
      const hlEntries = [];
      let beatPlans = [];
      let totalDurationMs = 1500;
      let built = false;

      function clamp01(v) {
        return Math.max(0, Math.min(1, Number(v) || 0));
      }

      /**
       * Crops ONLY the target question region from a full-page raster using top-left origin (y=0 at top)
       * if a pre-cropped image was not already supplied by the backend.
       */
      function loadCroppedQuestionImage(onReady) {
        if (PRE_CROPPED_SRC) {
          cropImg.onload = function () {
            syncHighlightPositions();
            onReady();
          };
          cropImg.onerror = function () {
            onReady();
          };
          cropImg.src = PRE_CROPPED_SRC;
          return;
        }

        if (!FULL_PAGE_SRC) {
          onReady();
          return;
        }

        const box = DATA.cropBoxNorm1000;
        if (!Array.isArray(box) || box.length !== 4) {
          // Even without an explicit box, crop off bottom 9% copyright footer margin cleanly
          const full = new Image();
          full.onload = function () {
            try {
              const nw = full.naturalWidth || 1000;
              const nh = full.naturalHeight || 1414;
              const cropH = Math.max(60, Math.round(nh * 0.90));
              const c = document.createElement("canvas");
              c.width = nw;
              c.height = cropH;
              const ctx = c.getContext("2d");
              if (ctx) {
                ctx.fillStyle = "#FFFFFF";
                ctx.fillRect(0, 0, nw, cropH);
                ctx.drawImage(full, 0, 0, nw, cropH, 0, 0, nw, cropH);
                cropImg.onload = function () {
                  syncHighlightPositions();
                  onReady();
                };
                cropImg.src = c.toDataURL("image/jpeg", 0.9);
                return;
              }
            } catch (_) {}
            cropImg.onload = function () {
              syncHighlightPositions();
              onReady();
            };
            cropImg.src = FULL_PAGE_SRC;
          };
          full.onerror = function () { onReady(); };
          full.src = FULL_PAGE_SRC;
          return;
        }

        const full = new Image();
        full.onload = function () {
          try {
            const nw = full.naturalWidth || 1000;
            const nh = full.naturalHeight || 1414;
            // Top-left origin: y=0 at top, normalized 0..1000
            const pad = 16;
            const ymin = Math.max(0, box[0] - pad);
            const xmin = Math.max(0, box[1] - pad);
            const ymax = Math.min(915, box[2] + pad);
            const xmax = Math.min(1000, box[3] + pad);

            const sx = Math.round((xmin / 1000) * nw);
            const sy = Math.round((ymin / 1000) * nh);
            const sw = Math.max(40, Math.round(((xmax - xmin) / 1000) * nw));
            const sh = Math.max(40, Math.round(((ymax - ymin) / 1000) * nh));

            const c = document.createElement("canvas");
            c.width = sw;
            c.height = sh;
            const ctx = c.getContext("2d");
            if (ctx) {
              ctx.fillStyle = "#FFFFFF";
              ctx.fillRect(0, 0, sw, sh);
              ctx.drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
              cropImg.onload = function () {
                syncHighlightPositions();
                onReady();
              };
              cropImg.src = c.toDataURL("image/jpeg", 0.92);
              return;
            }
          } catch (_) {}
          cropImg.onload = function () {
            syncHighlightPositions();
            onReady();
          };
          cropImg.src = FULL_PAGE_SRC;
        };
        full.onerror = function () { onReady(); };
        full.src = FULL_PAGE_SRC;
      }

      /**
       * Multiplies normalized 0.0..1.0 highlight boxes by the ACTUAL rendered width & height
       * of #question-crop-img right before drawing, clamping strictly inside [0..imgW, 0..imgH].
       */
      function syncHighlightPositions() {
        const imgW = cropImg.clientWidth || 0;
        const imgH = cropImg.clientHeight || 0;
        if (imgW < 4 || imgH < 4) return;

        hlLayer.style.left = cropImg.offsetLeft + "px";
        hlLayer.style.top = cropImg.offsetTop + "px";
        hlLayer.style.width = imgW + "px";
        hlLayer.style.height = imgH + "px";

        for (let i = 0; i < hlEntries.length; i++) {
          const entry = hlEntries[i];
          const nx = Math.max(0.01, Math.min(0.95, entry.norm.x));
          const ny = Math.max(0.01, Math.min(0.92, entry.norm.y));
          const nw = Math.max(0.04, Math.min(0.99 - nx, entry.norm.width));
          const nh = Math.max(0.03, Math.min(0.96 - ny, entry.norm.height));

          const px = Math.round(nx * imgW);
          const py = Math.round(ny * imgH);
          const pw = Math.max(8, Math.min(imgW - px, Math.round(nw * imgW)));
          const ph = Math.max(8, Math.min(imgH - py, Math.round(nh * imgH)));

          entry.el.style.left = px + "px";
          entry.el.style.top = py + "px";
          entry.el.style.width = pw + "px";
          entry.el.style.height = ph + "px";
        }
      }

      function buildScene() {
        if (built) return;
        built = true;

        const rawDurs =
          Array.isArray(window.__BEAT_DURATIONS_MS__) &&
          window.__BEAT_DURATIONS_MS__.length === DATA.beats.length
            ? window.__BEAT_DURATIONS_MS__
            : DATA.fallbackDurationsMs;

        // 0a. Build Strategy Plan live-ticked checklist strip if present
        if (planBar && Array.isArray(DATA.strategyPlan) && DATA.strategyPlan.length > 0) {
          planBar.classList.add("has-plan");
          const lbl = document.createElement("span");
          lbl.className = "plan-label";
          lbl.textContent = "Plan:";
          planBar.appendChild(lbl);
          DATA.strategyPlan.forEach((pText, idx) => {
            const chip = document.createElement("span");
            chip.className = "plan-chip";
            const chk = document.createElement("span");
            chk.className = "chk";
            chk.textContent = String(idx + 1);
            const sp = document.createElement("span");
            sp.textContent = pText;
            chip.appendChild(chk);
            chip.appendChild(sp);
            planBar.appendChild(chip);
            planChipEls.push({ chip, chk, index: idx });
          });
        }

        // 0b. Build MCQ A/B/C/D Elimination grid at top of #steps-stack if present
        if (Array.isArray(DATA.mcqOptions) && DATA.mcqOptions.length >= 2) {
          const grid = document.createElement("div");
          grid.id = "mcq-grid";
          DATA.mcqOptions.forEach((opt) => {
            const card = document.createElement("div");
            card.className = "mcq-card";
            const letterEl = document.createElement("span");
            letterEl.className = "mcq-letter";
            letterEl.textContent = opt.letter;
            const reasonEl = document.createElement("span");
            reasonEl.className = "mcq-reason";
            reasonEl.textContent = opt.reason || (opt.status === "correct" ? "Correct choice" : "Eliminated");
            card.appendChild(letterEl);
            card.appendChild(reasonEl);
            grid.appendChild(card);
            mcqCardEls.push({ card, opt });
          });
          stepsStack.appendChild(grid);
        }

        // 1. Build all step rows inside #steps-stack (vertical flex flow, zero hardcoded coordinates)
        let workingCounter = 0;
        const accentCycle = Array.isArray(DATA.stepAccentCycle) && DATA.stepAccentCycle.length > 0
          ? DATA.stepAccentCycle
          : ["#1E3A8A"];

        DATA.steps.forEach((step, idx) => {
          const row = document.createElement("div");
          const toneCls =
            step.tone === "formula"
              ? " tone-formula"
              : step.tone === "trap"
                ? " tone-trap"
                : "";
          row.className = "step-row" + toneCls + (step.isAnswer ? " is-answer" : "");

          const badge = document.createElement("span");
          badge.className = "step-badge";
          if (step.isAnswer) {
            badge.textContent = "Ans";
          } else {
            workingCounter += 1;
            badge.textContent = String(workingCounter);
            badge.style.background = accentCycle[(workingCounter - 1) % accentCycle.length];
          }

          const txt = document.createElement("div");
          txt.className = "step-text";
          txt.textContent = step.text;

          row.appendChild(badge);
          row.appendChild(txt);

          if (step.markTag) {
            const mt = document.createElement("span");
            mt.className = "mark-tag";
            mt.textContent = step.markTag;
            row.appendChild(mt);
          }

          stepsStack.appendChild(row);
          stepRowEls[idx] = { row, txt };
        });

        // 1b. Build Examiner Watch-Out Trap strip at bottom of #steps-stack if present
        if (DATA.examinerTrap) {
          const trap = document.createElement("div");
          trap.id = "examiner-trap-card";
          const pill = document.createElement("span");
          pill.className = "trap-pill";
          pill.textContent = "Watch Out";
          const txt = document.createElement("span");
          txt.className = "trap-text";
          txt.textContent = DATA.examinerTrap;
          trap.appendChild(pill);
          trap.appendChild(txt);
          stepsStack.appendChild(trap);
          trapCardEl = trap;
        }

        // 2. Build normalized highlight boxes + beat schedules
        let cursorMs = 0;
        beatPlans = DATA.beats.map((beat, bIdx) => {
          const durMs = Math.max(
            1100,
            Number(rawDurs[bIdx]) || DATA.fallbackDurationsMs[bIdx] || 3400
          );
          const startMs = cursorMs;
          const endMs = cursorMs + durMs;
          cursorMs = endMs;

          const items = [];

          if (Array.isArray(beat.highlights)) {
            beat.highlights.forEach((h) => {
              const boxEl = document.createElement("div");
              boxEl.className = "hl-box";
              boxEl.style.background = HL_COLORS[h.tone || "yellow"] || HL_COLORS.yellow;

              const lbl = document.createElement("span");
              lbl.className = "hl-debug-label";
              lbl.textContent =
                "HL (" +
                h.x.toFixed(2) +
                "," +
                h.y.toFixed(2) +
                " " +
                h.width.toFixed(2) +
                "x" +
                h.height.toFixed(2) +
                ")";
              boxEl.appendChild(lbl);

              hlLayer.appendChild(boxEl);
              hlEntries.push({ el: boxEl, norm: h });
              items.push({
                kind: "highlight",
                el: boxEl,
                weight: 0.9,
              });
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
                rowEl: ref.row,
                txtEl: ref.txt,
                weight: Math.max(1.0, Math.min(3.5, charLen / 22)),
              });
            });
          }

          const totalW = items.reduce((acc, it) => acc + it.weight, 0) || 1;
          let accW = 0;
          const scheduled = items.map((it) => {
            const t0 = (accW / totalW) * 0.88;
            accW += it.weight;
            const t1 = (accW / totalW) * 0.88;
            return Object.assign({}, it, { t0, t1 });
          });

          return {
            startMs,
            endMs,
            durMs,
            items: scheduled,
          };
        });

        totalDurationMs = Math.max(1500, cursorMs);
        window.__TOTAL_DURATION_MS__ = totalDurationMs;
        syncHighlightPositions();
      }

      function renderAtMs(ms) {
        if (!built) buildScene();
        syncHighlightPositions();

        const t = Math.max(0, Math.min(totalDurationMs, Number(ms) || 0));
        const globalProgress = totalDurationMs > 0 ? t / totalDurationMs : 0;
        let activePen = null;
        let lastRevealedRow = null;

        // Tick off Strategy Plan chips smoothly as the solution progresses
        if (planChipEls.length > 0) {
          planChipEls.forEach((p, idx) => {
            const threshold = 0.2 + ((idx + 1) / (planChipEls.length + 0.5)) * 0.72;
            const done = globalProgress >= threshold;
            p.chip.classList.toggle("is-done", done);
            p.chk.textContent = done ? "✓" : String(idx + 1);
          });
        }

        // Progressively cross out eliminated MCQ options, then circle winning option near finale
        if (mcqCardEls.length > 0) {
          const eliminatedList = mcqCardEls.filter((m) => m.opt.status !== "correct");
          mcqCardEls.forEach((m) => {
            if (m.opt.status === "correct") {
              const showWin = globalProgress >= 0.78;
              m.card.classList.toggle("is-correct", showWin);
              m.card.classList.remove("is-eliminated");
            } else {
              const elimIdx = eliminatedList.indexOf(m);
              const threshold = 0.26 + (elimIdx / Math.max(1, eliminatedList.length)) * 0.44;
              m.card.classList.toggle("is-eliminated", globalProgress >= threshold);
              m.card.classList.remove("is-correct");
            }
          });
        }

        for (let b = 0; b < beatPlans.length; b++) {
          const plan = beatPlans[b];
          const localP =
            t < plan.startMs
              ? 0
              : t >= plan.endMs
                ? 1
                : (t - plan.startMs) / Math.max(1, plan.durMs);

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
                it.el.style.opacity = debugBoxes ? "0.28" : "0";
                it.el.style.transform = debugBoxes ? "scaleX(1)" : "scaleX(0)";
              } else {
                it.el.style.opacity = "1";
                it.el.style.transform = "scaleX(" + itemP.toFixed(4) + ")";
              }
            } else if (it.kind === "step") {
              if (itemP <= 0) {
                it.rowEl.style.opacity = "0";
                it.rowEl.style.transform = "translateY(8px)";
                it.txtEl.style.clipPath = DATA.isRtl ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)";
              } else {
                const fadeIn = Math.min(1, itemP * 4);
                it.rowEl.style.opacity = fadeIn.toFixed(3);
                it.rowEl.style.transform = "translateY(" + ((1 - fadeIn) * 8).toFixed(1) + "px)";
                const pct = ((1 - itemP) * 100).toFixed(2) + "%";
                it.txtEl.style.clipPath = DATA.isRtl
                  ? "inset(0 0 0 " + pct + ")"
                  : "inset(0 " + pct + " 0 0)";
                lastRevealedRow = it.rowEl;

                if (DATA.penEnabled && itemP > 0.02 && itemP < 0.995) {
                  activePen = { rowEl: it.rowEl, txtEl: it.txtEl, progress: itemP };
                }
              }
            }
          }
        }

        // Reveal Examiner Watch-Out Trap near the end of the solution
        if (trapCardEl) {
          const trapP = Math.max(0, Math.min(1, (globalProgress - 0.80) / 0.12));
          trapCardEl.style.opacity = trapP.toFixed(3);
          trapCardEl.style.transform = "translateY(" + ((1 - trapP) * 8).toFixed(1) + "px)";
          if (trapP > 0.2) {
            lastRevealedRow = trapCardEl;
          }
        }

        // Smooth internal auto-scroll inside bottom Solution Whiteboard ONLY if steps exceed its height
        const boxH = stepsScrollBox.clientHeight || 360;
        let scrollY = 0;
        if (lastRevealedRow) {
          const bottomEdge = lastRevealedRow.offsetTop + lastRevealedRow.offsetHeight + 24;
          if (bottomEdge > boxH) {
            scrollY = bottomEdge - boxH;
          }
        }
        stepsStack.style.transform = "translate3d(0, " + (-scrollY).toFixed(1) + "px, 0)";

        if (activePen && penEl) {
          const leftBase = activePen.rowEl.offsetLeft + activePen.txtEl.offsetLeft;
          const topBase = activePen.rowEl.offsetTop + activePen.txtEl.offsetTop - scrollY;
          const w = activePen.txtEl.clientWidth || 260;
          const x = DATA.isRtl
            ? leftBase + w * (1 - activePen.progress)
            : leftBase + w * activePen.progress;
          const wobble = Math.sin(activePen.progress * 32) * 2.5;
          const y = topBase + 16 + wobble;
          penEl.style.opacity = "1";
          penEl.style.transform = "translate3d(" + x.toFixed(1) + "px, " + y.toFixed(1) + "px, 0)";
        } else if (penEl) {
          penEl.style.opacity = "0";
        }
      }

      window.__seekToMs = function (ms) {
        window.__MANUAL_SEEK__ = true;
        renderAtMs(ms);
      };
      window.__renderAtMs = window.__seekToMs;

      window.addEventListener("resize", function () {
        syncHighlightPositions();
      });

      // Deterministic boot sequence for Playwright record_video_dir + live browser preview
      buildScene();
      renderAtMs(0);

      let startedLoop = false;
      function startPlayback() {
        if (startedLoop) return;
        startedLoop = true;
        syncHighlightPositions();
        renderAtMs(0);
        window.__READY__ = true;

        let startWall = performance.now();
        function tick(now) {
          if (window.__MANUAL_SEEK__) return;
          const elapsed = now - startWall;
          if (elapsed <= totalDurationMs) {
            renderAtMs(elapsed);
            requestAnimationFrame(tick);
          } else {
            renderAtMs(totalDurationMs);
            // In interactive preview (non-webdriver), loop gently after a calm hold
            if (!navigator.webdriver) {
              setTimeout(function () {
                if (window.__MANUAL_SEEK__) return;
                startWall = performance.now();
                requestAnimationFrame(tick);
              }, 1600);
            }
          }
        }
        requestAnimationFrame(tick);
      }

      loadCroppedQuestionImage(startPlayback);
      // Safety fallback in case a data URL image event is delayed in headless Chromium
      setTimeout(startPlayback, 600);
    })();
  </script>
</body>
</html>`;
}
