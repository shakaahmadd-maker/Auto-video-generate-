/**
 * Viral Taped-Paper & Color-Pencil Planner Teaching HTML5/SVG Engine
 *
 * Implements the 4-phase cognitive teaching choreography:
 *   1. UNDERSTAND  — Full torn-edge masking-taped question card, color-coded wavy underlines &
 *                    target circles, 1-line visual hook, then smooth shrink-and-dock to top-left.
 *   2. PLAN        — Pencil draws a crisp 2-4 step Strategy Checklist ("Game Plan"), then docks it
 *                    neatly top-right beside the question card.
 *   3. SOLVE       — Universal multi-subject SVG vector graphic (coordinate graphs with shaded
 *                    regions I1/I2, geometry, physics force/circuit diagrams, biology/chem flowcharts,
 *                    timelines, or comparison bars) drawn stroke-by-stroke with a color-changing
 *                    wooden pencil locked to path.getPointAtLength(), checking off plan steps live
 *                    in emerald ink, culminating in a green boxed answer + confetti burst.
 *   4. TAKEAWAY    — Intermediate scratch lines fade gracefully while keeping the graphic + green
 *                    answer box pinned, revealing a 2-bullet general exam takeaway.
 *
 * Deterministic Playwright & Browser Preview Contract:
 *   - window.__BEAT_DURATIONS_MS__   : injected by Dokploy Edge TTS for exact lip-sync
 *   - window.__PAPER_SEEK_MS__(ms)   : deterministic millisecond scrubber (Playwright & live preview)
 *   - window.__TOTAL_DURATION_MS__   : total timeline length
 *   - window.__PHASE_TIMESTAMPS_MS__ : { understand, plan, solve, takeaway } for interactive phase jump
 *   - window.__SFX_EVENTS_MS__       : [{ t_ms, kind: "whoosh" | "tick" | "chime" }] for FFmpeg audio mix
 */
import {
  getInkPaletteConfig,
  type InkPaletteId,
  type WritingStyleId,
} from "./src/data/examBoards";
import { resolvePaperHandwritingTypography } from "./serverHandwritingFonts";

export type ViralPencilTone = "black" | "blue" | "orange" | "purple" | "green";

export type ViralBeatPhase = "understand" | "plan" | "solve" | "takeaway";

export type ViralGraphicKind =
  | "coordinate_graph"
  | "geometric_figure"
  | "force_or_circuit_diagram"
  | "process_flowchart"
  | "timeline_sequence"
  | "comparison_bar"
  | "none";

export interface ViralQuestionHighlight {
  substring: string;
  style: "underline" | "circle";
  tone: ViralPencilTone;
}

export interface ViralGraphicCurve {
  id: string;
  points: Array<[number, number]>; // normalized 0..100 inside graph plot area (x left->right, y bottom->top)
  tone: ViralPencilTone;
  smooth?: boolean;
  dashed?: boolean;
  label?: string;
}

export interface ViralGraphicShadedRegion {
  id: string;
  polygon: Array<[number, number]>; // normalized 0..100 inside plot area (x left->right, y bottom->top)
  tone: ViralPencilTone;
  label?: string;
  label_pos?: [number, number];
}

export interface ViralGraphicPoint {
  id: string;
  x: number; // 0..100
  y: number; // 0..100
  label?: string;
  tone: ViralPencilTone;
  project_x?: boolean;
  project_y?: boolean;
  x_tick_label?: string;
  y_tick_label?: string;
}

export interface ViralGraphicBrace {
  id: string;
  side: "left" | "bottom" | "right" | "top";
  from: number; // 0..100 along that axis
  to: number;   // 0..100 along that axis
  label: string;
  tone: ViralPencilTone;
}

export interface ViralDiagramNode {
  id: string;
  x: number; // 0..100 SVG canvas
  y: number; // 0..100 SVG canvas
  w?: number;
  h?: number;
  shape?: "box" | "circle" | "pill" | "diamond" | "point";
  label: string;
  sublabel?: string;
  tone: ViralPencilTone;
}

export interface ViralDiagramEdge {
  id: string;
  from_x: number;
  from_y: number;
  to_x: number;
  to_y: number;
  label?: string;
  tone: ViralPencilTone;
  dashed?: boolean;
  arrow?: boolean;
  curve_offset?: number;
}

export interface ViralSubjectGraphic {
  kind: ViralGraphicKind;
  title?: string;
  x_label?: string;
  y_label?: string;
  curves?: ViralGraphicCurve[];
  shaded_regions?: ViralGraphicShadedRegion[];
  points?: ViralGraphicPoint[];
  braces?: ViralGraphicBrace[];
  nodes?: ViralDiagramNode[];
  edges?: ViralDiagramEdge[];
  highlight_rect?: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    tone: ViralPencilTone;
  };
}

export interface ViralWorkingLine {
  text: string;
  tone?: ViralPencilTone;
  circle_prefix?: boolean;
  is_answer_box?: boolean;
  keep_on_takeaway?: boolean;
}

export interface ViralPlannerBeat {
  id: string;
  phase: ViralBeatPhase;
  spoken_narration: string;
  pencil_tone: ViralPencilTone;
  hook_text?: string;
  question_highlights?: ViralQuestionHighlight[];
  reveal_plan_steps?: number[]; // 0-based indices into plan_steps to reveal in this beat
  check_plan_step?: number;     // 0-based index into plan_steps to tick off ✓ in emerald ink
  reveal_graphic_ids?: string[]; // IDs of curves/shaded_regions/points/braces/nodes/edges, or "axes" / "highlight_rect" / "all"
  working_lines?: ViralWorkingLine[];
  clear_scratch_before?: boolean;
  takeaway_bullets?: string[];
  celebrate?: boolean;
}

export interface BuildViralPaperHtmlOptions {
  paperTitle: string;
  questionHeader: string;
  questionText: string;
  croppedQuestionImageDataUrl?: string;
  subject: string;
  aspectRatio: "16:9" | "9:16" | "1:1" | "4:5";
  isRtl: boolean;
  writingStyle?: WritingStyleId;
  inkPalette?: InkPaletteId;
  examBoardBadge?: string;
  showMarkBadges?: boolean;
  planSteps: string[];
  subjectGraphic?: ViralSubjectGraphic | null;
  beats: ViralPlannerBeat[];
}

function escapeHtml(str: string): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Formats crisp mathematical notation cleanly (superscripts, subscripts, roots, integrals, Greek letters)
 * without requiring external CDN network access inside Dokploy Playwright containers.
 */
function formatMathHtml(raw: string): string {
  let s = escapeHtml(raw);
  // Common LaTeX tokens -> crisp Unicode math glyphs
  s = s
    .replace(/\\int\b/g, "∫")
    .replace(/\\sum\b/g, "∑")
    .replace(/\\infty\b/g, "∞")
    .replace(/\\alpha\b/g, "α")
    .replace(/\\beta\b/g, "β")
    .replace(/\\gamma\b/g, "γ")
    .replace(/\\theta\b/g, "θ")
    .replace(/\\lambda\b/g, "λ")
    .replace(/\\pi\b/g, "π")
    .replace(/\\Delta\b/g, "Δ")
    .replace(/\\delta\b/g, "δ")
    .replace(/\\mu\b/g, "μ")
    .replace(/\\sigma\b/g, "σ")
    .replace(/\\omega\b/g, "ω")
    .replace(/\\times\b/g, "×")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\pm\b/g, "±")
    .replace(/\\le\b|\\leq\b/g, "≤")
    .replace(/\\ge\b|\\geq\b/g, "≥")
    .replace(/\\neq\b|\\ne\b/g, "≠")
    .replace(/\\approx\b/g, "≈")
    .replace(/\\rightarrow\b|\\to\b/g, "→")
    .replace(/\\leftrightarrow\b/g, "↔")
    .replace(/\\Rightarrow\b/g, "⇒")
    .replace(/\\degree\b/g, "°")
    .replace(/\$/g, "");

  // \frac{a}{b} -> inline stacked fraction
  s = s.replace(
    /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
    '<span class="mfrac"><span class="mnum">$1</span><span class="mden">$2</span></span>'
  );
  // \sqrt{...} -> crisp radical with overbar
  s = s.replace(
    /\\sqrt\{([^{}]+)\}/g,
    '<span class="msqrt">√<span class="mrad">$1</span></span>'
  );
  // √(...) -> overbar look
  s = s.replace(
    /√\(([^()]+)\)/g,
    '<span class="msqrt">√<span class="mrad">$1</span></span>'
  );
  // ^{...} and ^2 ^x
  s = s.replace(/\^\{([^{}]+)\}/g, "<sup>$1</sup>");
  s = s.replace(/\^([0-9a-zA-Zα-ω+-])/g, "<sup>$1</sup>");
  // _{...} and _1 _2 _x
  s = s.replace(/_\{([^{}]+)\}/g, "<sub>$1</sub>");
  s = s.replace(/_([0-9a-zA-Z])/g, "<sub>$1</sub>");

  return s;
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function sanitizeImageDataUrl(raw?: string): string {
  if (!raw || typeof raw !== "string") return "";
  const t = raw.trim();
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(t) && t.length <= 1_800_000) {
    return t;
  }
  return "";
}

function estimateBeatMs(beat: ViralPlannerBeat): number {
  const words = (beat.spoken_narration || "").trim().split(/\s+/).filter(Boolean).length;
  const base = Math.round((words / 2.35) * 1000) + 750;
  return Math.max(2600, Math.min(18000, base));
}

export function buildViralPaperHtml(opts: BuildViralPaperHtmlOptions): string {
  const isVertical = opts.aspectRatio === "9:16" || opts.aspectRatio === "4:5";
  const isSquare = opts.aspectRatio === "1:1";
  const croppedImg = sanitizeImageDataUrl(opts.croppedQuestionImageDataUrl);
  const cleanPlanSteps = (opts.planSteps || [])
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .slice(0, 4);

  const compiledBeats = (opts.beats || []).map((b, idx) => ({
    id: b.id || `beat_${idx + 1}`,
    phase: b.phase || (idx === 0 ? "understand" : idx === 1 ? "plan" : "solve"),
    spoken_narration: String(b.spoken_narration || "").trim(),
    pencil_tone: b.pencil_tone || "blue",
    hook_text: b.hook_text ? formatMathHtml(b.hook_text) : "",
    question_highlights: Array.isArray(b.question_highlights) ? b.question_highlights : [],
    reveal_plan_steps: Array.isArray(b.reveal_plan_steps) ? b.reveal_plan_steps : [],
    check_plan_step:
      typeof b.check_plan_step === "number" && b.check_plan_step >= 0
        ? Math.floor(b.check_plan_step)
        : null,
    reveal_graphic_ids: Array.isArray(b.reveal_graphic_ids) ? b.reveal_graphic_ids : [],
    working_lines: Array.isArray(b.working_lines)
      ? b.working_lines.map((wl) => ({
          html: formatMathHtml(wl.text || ""),
          raw: wl.text || "",
          tone: wl.tone || b.pencil_tone || "black",
          circle_prefix: Boolean(wl.circle_prefix),
          is_answer_box: Boolean(wl.is_answer_box),
          keep_on_takeaway: Boolean(wl.keep_on_takeaway || wl.is_answer_box),
        }))
      : [],
    clear_scratch_before: Boolean(b.clear_scratch_before),
    takeaway_bullets: Array.isArray(b.takeaway_bullets)
      ? b.takeaway_bullets.map((tb) => formatMathHtml(tb))
      : [],
    celebrate: Boolean(b.celebrate),
    defaultDurationMs: estimateBeatMs(b),
  }));

  const typo = resolvePaperHandwritingTypography(opts.writingStyle || "student", opts.isRtl);
  const inkCfg = opts.inkPalette ? getInkPaletteConfig(opts.inkPalette) : null;
  const fullHeader = opts.examBoardBadge
    ? `${opts.questionHeader || opts.paperTitle || "Problem"} · ${opts.examBoardBadge}`
    : opts.questionHeader || opts.paperTitle || "Problem";

  const payload = {
    paperTitle: opts.paperTitle || "Visual Lesson",
    questionHeader: fullHeader,
    questionRaw: opts.questionText || "",
    questionHtml: formatMathHtml(opts.questionText || ""),
    croppedQuestionImg: croppedImg,
    subject: opts.subject || "mathematics",
    aspectRatio: opts.aspectRatio,
    isVertical,
    isSquare,
    isRtl: opts.isRtl,
    planSteps: cleanPlanSteps.map((s) => formatMathHtml(s)),
    graphic: opts.subjectGraphic || null,
    beats: compiledBeats,
  };

  const handFont = typo.fontFamily;
  const offlineFontStyle = typo.offlineFontFaceCss
    ? `<style id="offline-handwriting-fonts">${typo.offlineFontFaceCss}</style>`
    : "";
  const extraFontLink = typo.googleFontsLinkHtml;
  const baseBg = inkCfg?.isDark ? "#0F172A" : inkCfg?.boardBg || "#F6F4EC";
  const baseInk = inkCfg?.coreInk || "#1E293B";
  const veilBg = inkCfg?.isDark ? "#0F172A" : "#FAF8F4";

  return `<!DOCTYPE html>
<html lang="${opts.isRtl ? "ar" : "en"}" dir="${opts.isRtl ? "rtl" : "ltr"}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(opts.paperTitle || "Viral Taped-Paper Lesson")}</title>
${offlineFontStyle}
${extraFontLink}
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: ${baseBg};
    color: ${baseInk};
    font-family: Georgia, 'Times New Roman', serif;
    -webkit-font-smoothing: antialiased;
  }

  /* Tactile Warm Cream Graph Paper Surface */
  #stage {
    position: relative;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    background-color: #F7F5EE;
    background-image:
      linear-gradient(to right, rgba(148, 163, 184, 0.22) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(148, 163, 184, 0.22) 1px, transparent 1px),
      radial-gradient(circle at 25% 18%, rgba(255, 255, 255, 0.55), transparent 60%),
      radial-gradient(circle at 80% 85%, rgba(214, 207, 188, 0.28), transparent 55%);
    background-size: 26px 26px, 26px 26px, 100% 100%, 100% 100%;
  }

  /* Subtle paper vignette */
  #stage::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    box-shadow: inset 0 0 90px rgba(120, 113, 96, 0.14);
    z-index: 40;
  }

  /* Taped Torn-Edge Exam Question Card */
  #question-card-wrap {
    position: absolute;
    left: ${isVertical ? "6%" : "4.5%"};
    top: ${isVertical ? "14%" : "11%"};
    width: ${isVertical ? "88%" : "58%"};
    transform-origin: top left;
    will-change: transform, opacity;
    z-index: 20;
    filter: drop-shadow(0 8px 14px rgba(30, 41, 59, 0.11));
  }

  .tape {
    position: absolute;
    width: 68px;
    height: 22px;
    background: linear-gradient(135deg, rgba(235, 224, 190, 0.82), rgba(224, 210, 172, 0.68));
    border-left: 1px dashed rgba(180, 165, 130, 0.4);
    border-right: 1px dashed rgba(180, 165, 130, 0.4);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    z-index: 4;
    pointer-events: none;
  }
  .tape-left { top: -10px; left: -14px; transform: rotate(-28deg); }
  .tape-right { top: -10px; right: -14px; transform: rotate(26deg); }

  #question-card {
    position: relative;
    background: #FFFFFF;
    padding: ${isVertical ? "18px 20px 26px" : "16px 22px 24px"};
    border-top: 1px solid rgba(203, 213, 225, 0.65);
    border-left: 1px solid rgba(203, 213, 225, 0.55);
    border-right: 1px solid rgba(203, 213, 225, 0.55);
    /* Realistic torn paper bottom silhouette */
    clip-path: polygon(
      0% 0%, 100% 0%, 100% 93%,
      96% 96%, 92% 93%, 88% 97%, 84% 94%, 80% 98%,
      75% 94%, 70% 97%, 65% 93%, 60% 98%, 55% 94%,
      50% 97%, 45% 93%, 40% 97%, 35% 94%, 30% 98%,
      25% 93%, 20% 97%, 15% 94%, 10% 98%, 5% 94%, 0% 97%
    );
  }

  .q-kicker {
    font-family: 'Source Serif 4', Georgia, serif;
    font-style: italic;
    font-size: ${isVertical ? "13px" : "12px"};
    color: #64748B;
    text-align: center;
    padding-bottom: 8px;
    margin-bottom: 10px;
    border-bottom: 1px solid #E2E8F0;
    letter-spacing: 0.01em;
  }

  .q-body {
    position: relative;
    font-size: ${isVertical ? "22px" : "20px"};
    line-height: 1.55;
    color: #0F172A;
    font-weight: 500;
    word-break: break-word;
  }

  .q-cropped-img {
    width: 100%;
    max-height: ${isVertical ? "200px" : "160px"};
    object-fit: contain;
    display: block;
    margin: 4px auto 0;
  }

  /* Inline question highlights drawn by pencil */
  .q-hl {
    position: relative;
    display: inline;
  }
  .q-hl-under {
    position: absolute;
    left: -2px;
    right: -2px;
    bottom: -5px;
    height: 8px;
    pointer-events: none;
    overflow: visible;
  }
  .q-hl-circle {
    position: absolute;
    left: -8px;
    right: -8px;
    top: -6px;
    bottom: -6px;
    width: calc(100% + 16px);
    height: calc(100% + 12px);
    pointer-events: none;
    overflow: visible;
  }

  /* Hook text shown right below the question card during Phase 1 */
  #hook-line {
    position: absolute;
    left: ${isVertical ? "8%" : "5%"};
    top: ${isVertical ? "44%" : "48%"};
    width: ${isVertical ? "84%" : "56%"};
    text-align: center;
    font-family: ${handFont};
    font-size: ${isVertical ? "40px" : "36px"};
    font-weight: 700;
    color: #7E22CE;
    opacity: 0;
    clip-path: inset(0 100% 0 0);
    will-change: opacity, clip-path;
    z-index: 18;
  }

  /* Pinned Live-Checked Strategy Plan Checklist */
  #plan-card {
    position: absolute;
    right: ${isVertical ? "4.5%" : "4%"};
    top: ${isVertical ? "3.2%" : "4%"};
    width: ${isVertical ? "44%" : "36%"};
    background: rgba(255, 253, 247, 0.94);
    border: 1px solid #D6D3C4;
    border-radius: 10px;
    padding: ${isVertical ? "10px 12px" : "12px 16px"};
    box-shadow: 0 4px 14px rgba(30, 41, 59, 0.07);
    opacity: 0;
    transform: translateY(-8px) scale(0.96);
    transform-origin: top right;
    will-change: transform, opacity;
    z-index: 22;
  }

  .plan-title {
    font-family: ${handFont};
    font-size: ${isVertical ? "20px" : "22px"};
    font-weight: 700;
    color: #7E22CE;
    margin-bottom: 5px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px dashed #D6D3C4;
    padding-bottom: 3px;
  }

  .plan-list {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .plan-step {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    font-family: ${handFont};
    font-size: ${isVertical ? "18px" : "20px"};
    line-height: 1.22;
    color: #1E293B;
    opacity: 0;
    transform: translateX(-6px);
    will-change: opacity, transform;
  }

  .plan-box {
    width: 17px;
    height: 17px;
    border: 1.8px solid #64748B;
    border-radius: 4px;
    flex-shrink: 0;
    margin-top: 2px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 800;
    color: #15803D;
    background: #FFFFFF;
  }

  .plan-step.checked .plan-box {
    border-color: #15803D;
    background: rgba(34, 197, 94, 0.14);
  }
  .plan-step.checked .plan-text {
    color: #166534;
    text-decoration: line-through;
    text-decoration-color: rgba(21, 128, 61, 0.55);
  }

  /* Main Visual Workspace: Graphic Stage + Handwritten Working Area */
  #workspace {
    position: absolute;
    left: ${isVertical ? "4.5%" : "4%"};
    right: ${isVertical ? "4.5%" : "4%"};
    top: ${isVertical ? "21.5%" : "23%"};
    bottom: ${isVertical ? "5.5%" : "6%"};
    display: flex;
    flex-direction: ${isVertical ? "column" : "row"};
    gap: ${isVertical ? "12px" : "22px"};
    z-index: 12;
  }

  #graphic-zone {
    position: relative;
    flex: ${isVertical ? "0 0 51%" : "0 0 52%"};
    display: flex;
    align-items: center;
    justify-content: center;
  }
  #graphic-zone.no-graphic {
    display: none;
  }

  #graphic-svg {
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  #working-zone {
    position: relative;
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    gap: ${isVertical ? "14px" : "16px"};
    padding: ${isVertical ? "6px 12px" : "12px 10px"};
    overflow: hidden;
  }

  #working-lines {
    display: flex;
    flex-direction: column;
    gap: ${isVertical ? "12px" : "15px"};
  }

  .hw-tok {
    display: inline-block;
    opacity: 0;
    clip-path: inset(0 100% 0 0);
    will-change: opacity, clip-path;
  }
  .hw-sp { white-space: pre-wrap; }

  .work-line {
    position: relative;
    font-family: ${handFont};
    font-size: ${isVertical ? `${Math.round(26 * typo.sizeMultiplier)}px` : `${Math.round(28 * typo.sizeMultiplier)}px`};
    font-weight: ${Math.max(400, typo.fontWeight)};
    letter-spacing: ${typo.letterSpacing};
    line-height: ${typo.lineHeight};
    opacity: 0;
    will-change: opacity, transform;
    width: fit-content;
    max-width: 100%;
  }
  .work-line.is-new-part {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px dashed rgba(148, 163, 184, 0.45);
  }

  .work-line.tone-black  { color: #1E293B; }
  .work-line.tone-blue   { color: #1D4ED8; }
  .work-line.tone-orange { color: #C2410C; }
  .work-line.tone-purple { color: #7E22CE; }
  .work-line.tone-green  { color: #15803D; }

  .work-line.circled {
    padding: 3px 16px;
    border: 2.2px solid #C2410C;
    border-radius: 999px;
    background: rgba(234, 88, 12, 0.05);
  }

  .work-line.answer-box {
    margin-top: 14px;
    padding: 10px 22px;
    border: 2.6px solid #15803D;
    border-radius: 10px;
    background: rgba(34, 197, 94, 0.14);
    color: #14532D;
    font-size: ${isVertical ? `${Math.round(30 * typo.sizeMultiplier)}px` : `${Math.round(31 * typo.sizeMultiplier)}px`};
    font-weight: 700;
    box-shadow: 0 4px 14px rgba(21, 128, 61, 0.15);
  }

  /* Takeaway summary block (Phase 4) */
  #takeaway-box {
    margin-top: 12px;
    opacity: 0;
    will-change: opacity;
  }
  .takeaway-heading {
    font-family: ${handFont};
    font-size: ${isVertical ? `${Math.round(23 * typo.sizeMultiplier)}px` : `${Math.round(24 * typo.sizeMultiplier)}px`};
    font-weight: 700;
    color: #C2410C;
    margin-bottom: 6px;
    text-decoration: underline;
    text-decoration-color: rgba(194, 65, 12, 0.45);
  }
  .takeaway-item {
    font-family: ${handFont};
    font-size: ${isVertical ? `${Math.round(21 * typo.sizeMultiplier)}px` : `${Math.round(22 * typo.sizeMultiplier)}px`};
    line-height: ${typo.lineHeight};
    color: #1E293B;
    margin-bottom: 8px;
    opacity: 0;
  }
  #paper-crossfade-veil {
    position: fixed;
    inset: 0;
    background: ${veilBg};
    z-index: 120;
    pointer-events: none;
    opacity: 0;
    will-change: opacity;
  }

  /* Math typography helpers */
  .mfrac {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    vertical-align: middle;
    margin: 0 2px;
    font-size: 0.78em;
    line-height: 1.05;
  }
  .mnum { border-bottom: 1.5px solid currentColor; padding: 0 3px; }
  .mden { padding: 0 3px; }
  .msqrt { display: inline-flex; align-items: baseline; }
  .mrad { border-top: 1.6px solid currentColor; padding: 0 2px 0 1px; margin-left: 1px; }
  sup { font-size: 0.65em; vertical-align: super; line-height: 0; }
  sub { font-size: 0.65em; vertical-align: sub; line-height: 0; }

  /* Confetti Layer */
  #confetti-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 32;
    overflow: hidden;
  }
  .confetti-piece {
    position: absolute;
    width: 10px;
    height: 4px;
    border-radius: 2px;
    opacity: 0;
    will-change: transform, opacity;
  }

  /* Color-Changing Wooden Pencil Cursor */
  #pencil-cursor {
    position: absolute;
    left: 0;
    top: 0;
    width: 150px;
    height: 150px;
    pointer-events: none;
    z-index: 35;
    opacity: 0;
    will-change: transform, opacity;
    filter: drop-shadow(5px 10px 8px rgba(15, 23, 42, 0.22));
  }
</style>
</head>
<body>
<div id="stage">
  <!-- Phase 1 Question Cutout with Masking Tape -->
  <div id="question-card-wrap">
    <div class="tape tape-left"></div>
    <div class="tape tape-right"></div>
    <div id="question-card">
      <div class="q-kicker" id="q-kicker"></div>
      <div class="q-body" id="q-body"></div>
    </div>
  </div>

  <!-- Hook Line -->
  <div id="hook-line"></div>

  <!-- Phase 2 Pinned Strategy Plan Checklist -->
  <div id="plan-card">
    <div class="plan-title">
      <span>Game Plan</span>
      <span id="plan-counter" style="font-family:'IBM Plex Mono',monospace;font-size:11px;color:#64748B;">0/0</span>
    </div>
    <ul class="plan-list" id="plan-list"></ul>
  </div>

  <!-- Phase 3 & 4 Visual Graphic + Working Sheet -->
  <div id="workspace">
    <div id="graphic-zone">
      <svg id="graphic-svg" viewBox="0 0 560 390" preserveAspectRatio="xMidYMid meet"></svg>
    </div>
    <div id="working-zone">
      <div id="working-lines"></div>
      <div id="takeaway-box">
        <div class="takeaway-heading">Key Takeaway</div>
        <div id="takeaway-list"></div>
      </div>
    </div>
  </div>

  <!-- Confetti Particles -->
  <div id="confetti-layer"></div>

  <!-- Color-Changing Wooden Pencil (Exact tip sits at SVG origin 0,0!) -->
  <svg id="pencil-cursor" viewBox="0 0 150 150" overflow="visible">
    <g transform="rotate(42)">
      <!-- Graphite tip right at (0,0) -->
      <polygon id="p-tip" points="0,0 13,-4.5 13,4.5" fill="#1E293B" />
      <!-- Exposed wood cone -->
      <polygon points="13,-4.5 31,-9.5 31,9.5 13,4.5" fill="#E8C99B" stroke="#C59F6B" stroke-width="0.6" />
      <!-- Main painted hexagonal barrel (switches color dynamically!) -->
      <rect id="p-barrel-top" x="31" y="-9.5" width="118" height="6.3" fill="#1D4ED8" />
      <rect id="p-barrel-mid" x="31" y="-3.2" width="118" height="6.4" fill="#2563EB" />
      <rect id="p-barrel-bot" x="31" y="3.2" width="118" height="6.3" fill="#1E3A8A" />
      <!-- Metallic ferrule -->
      <rect x="149" y="-9.5" width="12" height="19" rx="1" fill="#CBD5E1" stroke="#94A3B8" stroke-width="0.8" />
      <line x1="153" y1="-9.5" x2="153" y2="9.5" stroke="#94A3B8" stroke-width="0.8" />
      <line x1="157" y1="-9.5" x2="157" y2="9.5" stroke="#94A3B8" stroke-width="0.8" />
      <!-- Pink/white eraser -->
      <rect x="161" y="-8.5" width="14" height="17" rx="4" fill="#E2E8F0" stroke="#94A3B8" stroke-width="0.7" />
    </g>
  </svg>
  <div id="paper-crossfade-veil"></div>
</div>

<script>
(function () {
  const DATA = ${safeJsonForScript(payload)};
  const SVG_NS = "http://www.w3.org/2000/svg";

  const TONE_HEX = {
    black:  { stroke: "#1E293B", fill: "rgba(30, 41, 59, 0.10)",  top: "#334155", mid: "#1E293B", bot: "#0F172A" },
    blue:   { stroke: "#1D4ED8", fill: "rgba(59, 130, 246, 0.20)", top: "#3B82F6", mid: "#2563EB", bot: "#1E40AF" },
    orange: { stroke: "#C2410C", fill: "rgba(234, 88, 12, 0.18)",  top: "#EA580C", mid: "#C2410C", bot: "#9A3412" },
    purple: { stroke: "#7E22CE", fill: "rgba(147, 51, 234, 0.14)", top: "#9333EA", mid: "#7E22CE", bot: "#581C87" },
    green:  { stroke: "#15803D", fill: "rgba(34, 197, 94, 0.16)",  top: "#22C55E", mid: "#16A34A", bot: "#166534" },
  };

  function getTone(t) {
    return TONE_HEX[t] || TONE_HEX.blue;
  }

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - clamp01(t), 3); }
  function easeInOutCubic(t) {
    t = clamp01(t);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  // 1. Render Question Card + Highlight Spans
  const qKicker = document.getElementById("q-kicker");
  const qBody = document.getElementById("q-body");
  qKicker.textContent = DATA.questionHeader;

  const allHighlights = [];
  DATA.beats.forEach((b, bIdx) => {
    (b.question_highlights || []).forEach((hl) => {
      if (hl && hl.substring) {
        allHighlights.push({ ...hl, beatIdx: bIdx });
      }
    });
  });

  if (DATA.croppedQuestionImg) {
    const img = document.createElement("img");
    img.className = "q-cropped-img";
    img.src = DATA.croppedQuestionImg;
    img.alt = "Exam Question";
    qBody.appendChild(img);
  } else {
    let htmlStr = DATA.questionHtml;
    allHighlights.forEach((hl, idx) => {
      const subEsc = hl.substring
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      if (!subEsc) return;
      const pos = htmlStr.indexOf(subEsc);
      if (pos >= 0) {
        const tone = getTone(hl.tone);
        const svgMarkup =
          hl.style === "circle"
            ? '<svg class="q-hl-circle" viewBox="0 0 100 50" preserveAspectRatio="none"><ellipse data-hl-idx="' +
              idx +
              '" cx="50" cy="25" rx="46" ry="21" fill="none" stroke="' +
              tone.stroke +
              '" stroke-width="3.2" stroke-linecap="round" /></svg>'
            : '<svg class="q-hl-under" viewBox="0 0 120 12" preserveAspectRatio="none"><path data-hl-idx="' +
              idx +
              '" d="M 2 7 Q 15 2 30 7 T 60 7 T 90 7 T 118 7" fill="none" stroke="' +
              tone.stroke +
              '" stroke-width="3.2" stroke-linecap="round" /></svg>';
        htmlStr =
          htmlStr.slice(0, pos) +
          '<span class="q-hl">' +
          subEsc +
          svgMarkup +
          "</span>" +
          htmlStr.slice(pos + subEsc.length);
      }
    });
    qBody.innerHTML = htmlStr;
  }

  // Prepare stroke lengths on question highlight SVGs
  const hlElements = [];
  document.querySelectorAll("[data-hl-idx]").forEach((el) => {
    const idx = Number(el.getAttribute("data-hl-idx"));
    const len = typeof el.getTotalLength === "function" ? el.getTotalLength() : 220;
    el.style.strokeDasharray = String(len);
    el.style.strokeDashoffset = String(len);
    hlElements.push({ el, len, meta: allHighlights[idx] });
  });

  // 2. Render Pinned Strategy Plan Checklist
  const planCard = document.getElementById("plan-card");
  const planList = document.getElementById("plan-list");
  const planCounter = document.getElementById("plan-counter");
  const planStepEls = [];
  DATA.planSteps.forEach((stepHtml, idx) => {
    const li = document.createElement("li");
    li.className = "plan-step";
    li.innerHTML =
      '<span class="plan-box" data-box="' +
      idx +
      '"></span><span class="plan-text">' +
      (idx + 1) +
      ". " +
      stepHtml +
      "</span>";
    planList.appendChild(li);
    planStepEls.push(li);
  });

  // 3. Build Universal Subject Graphic SVG Elements (Deterministic Pixel Coordinates)
  const graphicZone = document.getElementById("graphic-zone");
  const graphicSvg = document.getElementById("graphic-svg");
  const graphicRegistry = new Map(); // id -> { items: [{ el, kind: "path"|"fade", len, tone }] }

  function addSvgEl(tag, attrs, parent) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach((k) => el.setAttribute(k, String(attrs[k])));
    (parent || graphicSvg).appendChild(el);
    return el;
  }

  function regGraphic(id, entry) {
    if (!graphicRegistry.has(id)) graphicRegistry.set(id, []);
    graphicRegistry.get(id).push(entry);
  }

  function buildSmoothPath(pts) {
    if (!pts.length) return "";
    if (pts.length === 1) return "M " + pts[0][0] + " " + pts[0][1];
    let d = "M " + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const mx = ((prev[0] + curr[0]) / 2).toFixed(1);
      const my = ((prev[1] + curr[1]) / 2).toFixed(1);
      d += " Q " + prev[0].toFixed(1) + " " + prev[1].toFixed(1) + " " + mx + " " + my;
    }
    const last = pts[pts.length - 1];
    d += " L " + last[0].toFixed(1) + " " + last[1].toFixed(1);
    return d;
  }

  const G = DATA.graphic;
  const hasGraphic = Boolean(G && G.kind && G.kind !== "none");
  if (!hasGraphic) {
    graphicZone.classList.add("no-graphic");
  } else {
    // Arrowhead markers per tone
    const defs = addSvgEl("defs", {});
    Object.keys(TONE_HEX).forEach((tKey) => {
      const m = addSvgEl(
        "marker",
        {
          id: "arr-" + tKey,
          viewBox: "0 0 10 10",
          refX: "8",
          refY: "5",
          markerWidth: "6",
          markerHeight: "6",
          orient: "auto-start-reverse",
        },
        defs
      );
      addSvgEl("path", { d: "M 0 1 L 10 5 L 0 9 z", fill: TONE_HEX[tKey].stroke }, m);
    });

    // Coordinate mapping helpers
    const P_LEFT = 72;
    const P_RIGHT = 505;
    const P_TOP = 34;
    const P_BOT = 335;
    const mapPlotX = (nx) => P_LEFT + (clamp01(nx / 100) * (P_RIGHT - P_LEFT));
    const mapPlotY = (ny) => P_BOT - (clamp01(ny / 100) * (P_BOT - P_TOP));
    const mapDiagX = (nx) => 36 + clamp01(nx / 100) * 488;
    const mapDiagY = (ny) => 34 + clamp01(ny / 100) * 322;

    if (G.title) {
      const titleEl = addSvgEl("text", {
        x: "280",
        y: "20",
        "text-anchor": "middle",
        "font-family": "${handFont}",
        "font-size": "22",
        "font-weight": "700",
        fill: "#475569",
        opacity: "0",
      });
      titleEl.textContent = G.title;
      regGraphic("axes", { el: titleEl, kind: "fade", tone: "black" });
    }

    // 1. Coordinate Graph Axes (for coordinate_graph & comparison_bar)
    if (G.kind === "coordinate_graph" || G.kind === "comparison_bar") {
      const yAxis = addSvgEl("path", {
        d: "M " + P_LEFT + " " + P_BOT + " L " + P_LEFT + " " + (P_TOP - 8),
        fill: "none",
        stroke: "#1E293B",
        "stroke-width": "2.4",
        "stroke-linecap": "round",
        "marker-end": "url(#arr-black)",
      });
      const xAxis = addSvgEl("path", {
        d: "M " + P_LEFT + " " + P_BOT + " L " + (P_RIGHT + 14) + " " + P_BOT,
        fill: "none",
        stroke: "#1E293B",
        "stroke-width": "2.4",
        "stroke-linecap": "round",
        "marker-end": "url(#arr-black)",
      });
      regGraphic("axes", { el: yAxis, kind: "path", len: yAxis.getTotalLength(), tone: "black" });
      regGraphic("axes", { el: xAxis, kind: "path", len: xAxis.getTotalLength(), tone: "black" });

      if (G.y_label) {
        const yl = addSvgEl("text", {
          x: String(P_LEFT + 14),
          y: String(P_TOP + 2),
          "font-family": "'Source Serif 4', Georgia, serif",
          "font-style": "italic",
          "font-size": "20",
          fill: "#1E293B",
          opacity: "0",
        });
        yl.textContent = G.y_label;
        regGraphic("axes", { el: yl, kind: "fade", tone: "black" });
      }
      if (G.x_label) {
        const xl = addSvgEl("text", {
          x: String(P_RIGHT + 10),
          y: String(P_BOT + 24),
          "font-family": "'Source Serif 4', Georgia, serif",
          "font-style": "italic",
          "font-size": "20",
          fill: "#1E293B",
          opacity: "0",
        });
        xl.textContent = G.x_label;
        regGraphic("axes", { el: xl, kind: "fade", tone: "black" });
      }
    }

    // 2. Shaded Regions (I1, I2, etc.)
    (G.shaded_regions || []).forEach((reg, rIdx) => {
      const rid = reg.id || "region_" + (rIdx + 1);
      const tone = getTone(reg.tone);
      const ptsStr = (reg.polygon || [])
        .map((p) => mapPlotX(p[0]).toFixed(1) + "," + mapPlotY(p[1]).toFixed(1))
        .join(" ");
      if (!ptsStr) return;
      const poly = addSvgEl("polygon", {
        points: ptsStr,
        fill: tone.fill,
        stroke: "none",
        opacity: "0",
      });
      regGraphic(rid, { el: poly, kind: "fade", tone: reg.tone || "blue" });

      if (reg.label) {
        let lx = 0, ly = 0;
        if (Array.isArray(reg.label_pos) && reg.label_pos.length === 2) {
          lx = mapPlotX(reg.label_pos[0]);
          ly = mapPlotY(reg.label_pos[1]);
        } else {
          const pts = reg.polygon || [];
          lx = pts.reduce((a, b) => a + mapPlotX(b[0]), 0) / Math.max(1, pts.length);
          ly = pts.reduce((a, b) => a + mapPlotY(b[1]), 0) / Math.max(1, pts.length);
        }
        const lbl = addSvgEl("text", {
          x: lx.toFixed(1),
          y: ly.toFixed(1),
          "text-anchor": "middle",
          "font-family": "'Source Serif 4', Georgia, serif",
          "font-style": "italic",
          "font-weight": "700",
          "font-size": "28",
          fill: tone.stroke,
          opacity: "0",
        });
        lbl.textContent = reg.label;
        regGraphic(rid, { el: lbl, kind: "fade", tone: reg.tone || "blue" });
      }
    });

    // 3. Curves (Function graphs, Supply/Demand, Energy Curves)
    (G.curves || []).forEach((c, cIdx) => {
      const cid = c.id || "curve_" + (cIdx + 1);
      const tone = getTone(c.tone);
      const mapped = (c.points || []).map((p) => [mapPlotX(p[0]), mapPlotY(p[1])]);
      if (mapped.length < 2) return;
      const d =
        c.smooth !== false
          ? buildSmoothPath(mapped)
          : "M " + mapped.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L ");
      const pathEl = addSvgEl("path", {
        d,
        fill: "none",
        stroke: tone.stroke,
        "stroke-width": "3.2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        ...(c.dashed ? { "stroke-dasharray": "7 6" } : {}),
      });
      regGraphic(cid, {
        el: pathEl,
        kind: "path",
        len: pathEl.getTotalLength(),
        tone: c.tone || "blue",
        isDashed: Boolean(c.dashed),
      });
      if (c.label) {
        const lastPt = mapped[mapped.length - 1];
        const lbl = addSvgEl("text", {
          x: String(Math.min(542, lastPt[0] + 8)),
          y: String(Math.max(24, lastPt[1] - 8)),
          "font-family": "${handFont}",
          "font-size": "21",
          "font-weight": "700",
          fill: tone.stroke,
          opacity: "0",
        });
        lbl.textContent = c.label;
        regGraphic(cid, { el: lbl, kind: "fade", tone: c.tone || "blue" });
      }
    });

    // 4. Key Points + Dashed Projections + Axis Ticks
    (G.points || []).forEach((pt, pIdx) => {
      const pid = pt.id || "pt_" + (pIdx + 1);
      const tone = getTone(pt.tone);
      const px = mapPlotX(pt.x);
      const py = mapPlotY(pt.y);

      if (pt.project_x) {
        const dx = addSvgEl("path", {
          d: "M " + px.toFixed(1) + " " + py.toFixed(1) + " L " + px.toFixed(1) + " " + P_BOT,
          fill: "none",
          stroke: "#64748B",
          "stroke-width": "1.6",
          "stroke-dasharray": "6 5",
        });
        regGraphic(pid, { el: dx, kind: "path", len: dx.getTotalLength(), tone: pt.tone || "purple", isDashed: true });
      }
      if (pt.project_y) {
        const dy = addSvgEl("path", {
          d: "M " + px.toFixed(1) + " " + py.toFixed(1) + " L " + P_LEFT + " " + py.toFixed(1),
          fill: "none",
          stroke: "#64748B",
          "stroke-width": "1.6",
          "stroke-dasharray": "6 5",
        });
        regGraphic(pid, { el: dy, kind: "path", len: dy.getTotalLength(), tone: pt.tone || "purple", isDashed: true });
      }
      const dot = addSvgEl("circle", {
        cx: px.toFixed(1),
        cy: py.toFixed(1),
        r: "5.5",
        fill: "#FFFFFF",
        stroke: tone.stroke,
        "stroke-width": "2.8",
        opacity: "0",
      });
      regGraphic(pid, { el: dot, kind: "fade", tone: pt.tone || "purple" });

      if (pt.label) {
        const lbl = addSvgEl("text", {
          x: String(Math.min(542, px + 10)),
          y: String(Math.max(24, py - 8)),
          "font-family": "'IBM Plex Mono', monospace",
          "font-size": "15",
          "font-weight": "600",
          fill: tone.stroke,
          opacity: "0",
        });
        lbl.textContent = pt.label;
        regGraphic(pid, { el: lbl, kind: "fade", tone: pt.tone || "purple" });
      }
      if (pt.x_tick_label) {
        const xl = addSvgEl("text", {
          x: px.toFixed(1),
          y: String(P_BOT + 22),
          "text-anchor": "middle",
          "font-family": "'IBM Plex Mono', monospace",
          "font-size": "15",
          "font-weight": "600",
          fill: "#1E293B",
          opacity: "0",
        });
        xl.textContent = pt.x_tick_label;
        regGraphic(pid, { el: xl, kind: "fade", tone: "black" });
      }
      if (pt.y_tick_label) {
        const yl = addSvgEl("text", {
          x: String(P_LEFT - 12),
          y: String(py + 5),
          "text-anchor": "end",
          "font-family": "'IBM Plex Mono', monospace",
          "font-size": "15",
          "font-weight": "600",
          fill: "#1E293B",
          opacity: "0",
        });
        yl.textContent = pt.y_tick_label;
        regGraphic(pid, { el: yl, kind: "fade", tone: "black" });
      }
    });

    // 5. Highlight Rectangle Proof Outline (e.g. I1 + I2 = full rectangle!)
    if (G.highlight_rect) {
      const hr = G.highlight_rect;
      const tone = getTone(hr.tone);
      const x1 = mapPlotX(hr.x1);
      const y1 = mapPlotY(hr.y1);
      const x2 = mapPlotX(hr.x2);
      const y2 = mapPlotY(hr.y2);
      const rectPath = addSvgEl("path", {
        d:
          "M " + x1.toFixed(1) + " " + y2.toFixed(1) +
          " L " + x2.toFixed(1) + " " + y2.toFixed(1) +
          " L " + x2.toFixed(1) + " " + y1.toFixed(1) +
          " L " + x1.toFixed(1) + " " + y1.toFixed(1) + " Z",
        fill: "none",
        stroke: tone.stroke,
        "stroke-width": "3.0",
        "stroke-linejoin": "round",
      });
      regGraphic("highlight_rect", {
        el: rectPath,
        kind: "path",
        len: rectPath.getTotalLength(),
        tone: hr.tone || "black",
      });
    }

    // 6. Curly Braces along Axes
    (G.braces || []).forEach((br, bIdx) => {
      const bid = br.id || "brace_" + (bIdx + 1);
      const tone = getTone(br.tone);
      let d = "";
      let lx = 0, ly = 0;
      if (br.side === "left") {
        const yA = mapPlotY(br.from);
        const yB = mapPlotY(br.to);
        const yMid = (yA + yB) / 2;
        const bx = P_LEFT - 32;
        d =
          "M " + (bx + 10) + " " + yA.toFixed(1) +
          " Q " + bx + " " + yA.toFixed(1) + " " + bx + " " + ((yA + yMid) / 2).toFixed(1) +
          " Q " + bx + " " + yMid.toFixed(1) + " " + (bx - 10) + " " + yMid.toFixed(1) +
          " Q " + bx + " " + yMid.toFixed(1) + " " + bx + " " + ((yB + yMid) / 2).toFixed(1) +
          " Q " + bx + " " + yB.toFixed(1) + " " + (bx + 10) + " " + yB.toFixed(1);
        lx = bx - 16;
        ly = yMid + 5;
      } else {
        const xA = mapPlotX(br.from);
        const xB = mapPlotX(br.to);
        const xMid = (xA + xB) / 2;
        const by = P_BOT + 36;
        d =
          "M " + xA.toFixed(1) + " " + (by - 10) +
          " Q " + xA.toFixed(1) + " " + by + " " + ((xA + xMid) / 2).toFixed(1) + " " + by +
          " Q " + xMid.toFixed(1) + " " + by + " " + xMid.toFixed(1) + " " + (by + 10) +
          " Q " + xMid.toFixed(1) + " " + by + " " + ((xB + xMid) / 2).toFixed(1) + " " + by +
          " Q " + xB.toFixed(1) + " " + by + " " + xB.toFixed(1) + " " + (by - 10);
        lx = xMid;
        ly = by + 26;
      }
      const bPath = addSvgEl("path", {
        d,
        fill: "none",
        stroke: tone.stroke,
        "stroke-width": "2.4",
        "stroke-linecap": "round",
      });
      regGraphic(bid, { el: bPath, kind: "path", len: bPath.getTotalLength(), tone: br.tone || "orange" });
      if (br.label) {
        const bl = addSvgEl("text", {
          x: lx.toFixed(1),
          y: ly.toFixed(1),
          "text-anchor": br.side === "left" ? "end" : "middle",
          "font-family": "${handFont}",
          "font-size": "20",
          "font-weight": "700",
          fill: tone.stroke,
          opacity: "0",
        });
        bl.textContent = br.label;
        regGraphic(bid, { el: bl, kind: "fade", tone: br.tone || "orange" });
      }
    });

    // 7. Universal Nodes & Edges (Geometry, Physics Forces/Circuits, Biology/Chem Flowcharts, Timelines)
    (G.edges || []).forEach((ed, eIdx) => {
      const eid = ed.id || "edge_" + (eIdx + 1);
      const tone = getTone(ed.tone);
      const x1 = mapDiagX(ed.from_x);
      const y1 = mapDiagY(ed.from_y);
      const x2 = mapDiagX(ed.to_x);
      const y2 = mapDiagY(ed.to_y);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2 + (Number(ed.curve_offset) || 0);
      const d =
        ed.curve_offset
          ? "M " + x1.toFixed(1) + " " + y1.toFixed(1) + " Q " + mx.toFixed(1) + " " + my.toFixed(1) + " " + x2.toFixed(1) + " " + y2.toFixed(1)
          : "M " + x1.toFixed(1) + " " + y1.toFixed(1) + " L " + x2.toFixed(1) + " " + y2.toFixed(1);
      const ePath = addSvgEl("path", {
        d,
        fill: "none",
        stroke: tone.stroke,
        "stroke-width": "2.8",
        "stroke-linecap": "round",
        ...(ed.dashed ? { "stroke-dasharray": "6 5" } : {}),
        ...(ed.arrow !== false ? { "marker-end": "url(#arr-" + (ed.tone || "black") + ")" } : {}),
      });
      regGraphic(eid, {
        el: ePath,
        kind: "path",
        len: ePath.getTotalLength(),
        tone: ed.tone || "black",
        isDashed: Boolean(ed.dashed),
      });
      if (ed.label) {
        const elbl = addSvgEl("text", {
          x: mx.toFixed(1),
          y: (my - 10).toFixed(1),
          "text-anchor": "middle",
          "font-family": "${handFont}",
          "font-size": "20",
          "font-weight": "700",
          fill: tone.stroke,
          opacity: "0",
        });
        elbl.textContent = ed.label;
        regGraphic(eid, { el: elbl, kind: "fade", tone: ed.tone || "black" });
      }
    });

    (G.nodes || []).forEach((nd, nIdx) => {
      const nid = nd.id || "node_" + (nIdx + 1);
      const tone = getTone(nd.tone);
      const cx = mapDiagX(nd.x);
      const cy = mapDiagY(nd.y);
      const w = Math.max(44, (Number(nd.w) || 22) * 4.4);
      const h = Math.max(34, (Number(nd.h) || 14) * 3.1);
      let shapeEl;
      if (nd.shape === "circle") {
        const r = Math.min(w, h) / 2;
        shapeEl = addSvgEl("circle", {
          cx: cx.toFixed(1),
          cy: cy.toFixed(1),
          r: r.toFixed(1),
          fill: tone.fill,
          stroke: tone.stroke,
          "stroke-width": "2.6",
        });
      } else if (nd.shape === "point") {
        shapeEl = addSvgEl("circle", {
          cx: cx.toFixed(1),
          cy: cy.toFixed(1),
          r: "6",
          fill: tone.stroke,
          stroke: "#FFFFFF",
          "stroke-width": "2",
        });
      } else {
        const rx = nd.shape === "pill" ? h / 2 : 10;
        shapeEl = addSvgEl("rect", {
          x: (cx - w / 2).toFixed(1),
          y: (cy - h / 2).toFixed(1),
          width: w.toFixed(1),
          height: h.toFixed(1),
          rx: rx.toFixed(1),
          fill: tone.fill,
          stroke: tone.stroke,
          "stroke-width": "2.4",
        });
      }
      const sLen = typeof shapeEl.getTotalLength === "function" ? shapeEl.getTotalLength() : 200;
      regGraphic(nid, { el: shapeEl, kind: "path", len: sLen, tone: nd.tone || "blue" });

      const tEl = addSvgEl("text", {
        x: cx.toFixed(1),
        y: (nd.shape === "point" ? cy - 12 : nd.sublabel ? cy - 2 : cy + 6).toFixed(1),
        "text-anchor": "middle",
        "font-family": "${handFont}",
        "font-size": "21",
        "font-weight": "700",
        fill: "#0F172A",
        opacity: "0",
      });
      tEl.textContent = nd.label || "";
      regGraphic(nid, { el: tEl, kind: "fade", tone: nd.tone || "blue" });

      if (nd.sublabel) {
        const subEl = addSvgEl("text", {
          x: cx.toFixed(1),
          y: (cy + 16).toFixed(1),
          "text-anchor": "middle",
          "font-family": "'IBM Plex Mono', monospace",
          "font-size": "12",
          fill: "#475569",
          opacity: "0",
        });
        subEl.textContent = nd.sublabel;
        regGraphic(nid, { el: subEl, kind: "fade", tone: nd.tone || "blue" });
      }
    });

    // Initialize all path stroke offsets hidden
    graphicRegistry.forEach((entries) => {
      entries.forEach((ent) => {
        if (ent.kind === "path") {
          ent.el.style.strokeDasharray = String(ent.len);
          ent.el.style.strokeDashoffset = String(ent.len);
          ent.el.style.opacity = "0";
        } else {
          ent.el.style.opacity = "0";
        }
      });
    });
  }

  // 4. Create Handwritten Working Lines & Takeaway Items (with sequential line-by-line token reveal!)
  function prepareViralSequentialReveal(containerEl) {
    const tokens = [];
    const origNodes = Array.from(containerEl.childNodes);
    const frag = document.createDocumentFragment();
    function wrapText(str) {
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
        wrapText(nd.textContent || "");
      } else if (nd.nodeType === 1) {
        const tk = document.createElement("span");
        tk.className = "hw-tok";
        tk.appendChild(nd);
        frag.appendChild(tk);
        tokens.push({ el: tk, weight: Math.max(2.0, (tk.textContent || "").length * 1.15) });
      }
    }
    containerEl.innerHTML = "";
    containerEl.appendChild(frag);
    const totalW = tokens.reduce((a, t) => a + t.weight, 0) || 1;
    let acc = 0;
    for (let i = 0; i < tokens.length; i++) {
      tokens[i].w0 = acc / totalW;
      acc += tokens[i].weight;
      tokens[i].w1 = acc / totalW;
    }
    return { tokens };
  }

  function applyViralSequentialReveal(seq, progress, isRtl) {
    if (!seq || !seq.tokens || seq.tokens.length === 0) return null;
    const p = clamp01(progress);
    let active = null;
    for (let i = 0; i < seq.tokens.length; i++) {
      const tk = seq.tokens[i];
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
        tk.el.style.clipPath = isRtl ? "inset(0 0 0 " + pct + ")" : "inset(0 " + pct + " 0 0)";
        active = { el: tk.el, progress: lp };
      }
    }
    return active;
  }

  const workingLinesContainer = document.getElementById("working-lines");
  const workingLineEls = [];
  let prevViralPart = "";
  DATA.beats.forEach((b, bIdx) => {
    (b.working_lines || []).forEach((wl, lineOrder) => {
      const div = document.createElement("div");
      const mPart = String(wl.raw || "").trim().match(/^(\\([a-z]\\)(?:\\s*\\([ivx]+\\))?)/i);
      const curPart = mPart ? mPart[1].replace(/\\s+/g, "").toLowerCase() : "";
      const isNewPart = Boolean(curPart && prevViralPart && curPart !== prevViralPart && !wl.is_answer_box);
      if (curPart) prevViralPart = curPart;
      div.className =
        "work-line tone-" +
        (wl.tone || "black") +
        (isNewPart ? " is-new-part" : "") +
        (wl.circle_prefix ? " circled" : "") +
        (wl.is_answer_box ? " answer-box" : "");
      div.innerHTML = wl.html;
      const seq = prepareViralSequentialReveal(div);
      workingLinesContainer.appendChild(div);
      workingLineEls.push({
        el: div,
        seq,
        beatIdx: bIdx,
        lineOrder,
        totalInBeat: (b.working_lines || []).length,
        tone: wl.tone || b.pencil_tone || "black",
        keepOnTakeaway: wl.keep_on_takeaway,
        isAnswerBox: wl.is_answer_box,
      });
    });
  });

  const takeawayBox = document.getElementById("takeaway-box");
  const takeawayList = document.getElementById("takeaway-list");
  const takeawayEls = [];
  DATA.beats.forEach((b, bIdx) => {
    (b.takeaway_bullets || []).forEach((tbHtml, tIdx) => {
      const div = document.createElement("div");
      div.className = "takeaway-item";
      div.innerHTML = (tIdx + 1) + ". " + tbHtml;
      const seq = prepareViralSequentialReveal(div);
      takeawayList.appendChild(div);
      takeawayEls.push({
        el: div,
        seq,
        beatIdx: bIdx,
        idxInBeat: tIdx,
        totalInBeat: (b.takeaway_bullets || []).length,
      });
    });
  });

  // 5. Confetti pieces (deterministic seed — no Math.random jitter across frames!)
  const confettiLayer = document.getElementById("confetti-layer");
  const CONFETTI_COLORS = ["#1D4ED8", "#EA580C", "#16A34A", "#9333EA", "#EAB308", "#EC4899"];
  const confettiPieces = [];
  for (let i = 0; i < 28; i++) {
    const piece = document.createElement("div");
    piece.className = "confetti-piece";
    piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    confettiLayer.appendChild(piece);
    const angle = (i / 28) * Math.PI * 2 + ((i % 3) * 0.14);
    const speed = 70 + ((i * 37) % 130);
    confettiPieces.push({
      el: piece,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 65,
      rot: (i * 47) % 360,
    });
  }

  // 6. Compute Beat Timeline + Phase Timestamps + SFX Event List
  function computeTimeline() {
    const injected =
      Array.isArray(window.__BEAT_DURATIONS_MS__) &&
      window.__BEAT_DURATIONS_MS__.length === DATA.beats.length
        ? window.__BEAT_DURATIONS_MS__
        : null;

    let cursor = 0;
    const segments = DATA.beats.map((b, idx) => {
      const dur = injected
        ? Math.max(1200, Number(injected[idx]) || b.defaultDurationMs)
        : b.defaultDurationMs;
      const seg = { beat: b, idx, startMs: cursor, endMs: cursor + dur, durMs: dur };
      cursor += dur;
      return seg;
    });

    const phaseTs = { understand: 0, plan: null, solve: null, takeaway: null };
    const sfxEvents = [];
    let dockedOnce = false;

    segments.forEach((seg) => {
      const ph = seg.beat.phase;
      if (phaseTs[ph] === null) phaseTs[ph] = seg.startMs;
      if (!dockedOnce && ph !== "understand") {
        dockedOnce = true;
        sfxEvents.push({ t_ms: Math.max(0, seg.startMs - 150), kind: "whoosh" });
      }
      if (seg.beat.check_plan_step !== null) {
        sfxEvents.push({ t_ms: Math.round(seg.startMs + seg.durMs * 0.72), kind: "tick" });
      }
      if (seg.beat.celebrate || (seg.beat.working_lines || []).some((w) => w.is_answer_box)) {
        sfxEvents.push({ t_ms: Math.round(seg.startMs + seg.durMs * 0.55), kind: "chime" });
      }
    });

    window.__TOTAL_DURATION_MS__ = Math.max(3000, cursor + 800);
    window.__PHASE_TIMESTAMPS_MS__ = phaseTs;
    window.__SFX_EVENTS_MS__ = sfxEvents;
    return segments;
  }

  let SEGMENTS = computeTimeline();

  // Pencil helper
  const pencilEl = document.getElementById("pencil-cursor");
  const pTip = document.getElementById("p-tip");
  const pTop = document.getElementById("p-barrel-top");
  const pMid = document.getElementById("p-barrel-mid");
  const pBot = document.getElementById("p-barrel-bot");
  const qCardWrap = document.getElementById("question-card-wrap");
  const hookLineEl = document.getElementById("hook-line");

  function setPencilTone(toneKey) {
    const t = getTone(toneKey);
    pTip.setAttribute("fill", t.stroke);
    pTop.setAttribute("fill", t.top);
    pMid.setAttribute("fill", t.mid);
    pBot.setAttribute("fill", t.bot);
  }

  function svgPointToViewport(svgEl, x, y) {
    const rect = svgEl.getBoundingClientRect();
    const vb = svgEl.viewBox.baseVal;
    if (!vb || vb.width === 0 || vb.height === 0) return { x: rect.left, y: rect.top };
    const scale = Math.min(rect.width / vb.width, rect.height / vb.height);
    const offsetX = rect.left + (rect.width - vb.width * scale) / 2;
    const offsetY = rect.top + (rect.height - vb.height * scale) / 2;
    return { x: offsetX + x * scale, y: offsetY + y * scale };
  }

  // First non-understand beat determines when question card shrinks & docks
  function getDockStartMs() {
    const seg = SEGMENTS.find((s) => s.beat.phase !== "understand");
    return seg ? seg.startMs : (SEGMENTS[0] ? SEGMENTS[0].endMs : 4000);
  }

  function getClearScratchMs() {
    const seg = SEGMENTS.find((s) => s.beat.clear_scratch_before || s.beat.phase === "takeaway");
    return seg ? seg.startMs : Infinity;
  }

  // 7. Deterministic Millisecond Seek Renderer (called by Playwright & Browser Live Scrubber)
  function seekMs(ms) {
    // Re-sync if Dokploy injected real TTS beat durations after load
    if (
      Array.isArray(window.__BEAT_DURATIONS_MS__) &&
      window.__BEAT_DURATIONS_MS__.length === DATA.beats.length &&
      SEGMENTS[0] &&
      SEGMENTS[0].durMs !== Math.max(1200, Number(window.__BEAT_DURATIONS_MS__[0]) || SEGMENTS[0].durMs)
    ) {
      SEGMENTS = computeTimeline();
    }

    const tMs = Math.max(0, Number(ms) || 0);
    const dockStartMs = getDockStartMs();
    const dockP = easeInOutCubic((tMs - (dockStartMs - 260)) / 650);

    // Question card shrink & dock to top-left corner
    const targetScale = DATA.isVertical ? 0.50 : 0.62;
    const curScale = 1 - (1 - targetScale) * dockP;
    const dxPct = DATA.isVertical ? -1.8 : -0.5;
    const dyPct = DATA.isVertical ? -10.8 : -7.6;
    qCardWrap.style.transform =
      "translate(" +
      (dxPct * dockP).toFixed(2) +
      "vw, " +
      (dyPct * dockP).toFixed(2) +
      "vh) scale(" +
      curScale.toFixed(4) +
      ")";

    // Active pencil state tracker
    let pencilActive = false;
    let pencilX = window.innerWidth * 0.5;
    let pencilY = window.innerHeight * 0.5;
    let pencilTone = "blue";

    // A. Question underlines & circles (Phase 1)
    hlElements.forEach((h) => {
      const seg = SEGMENTS[h.meta.beatIdx];
      if (!seg) return;
      const p = clamp01((tMs - seg.startMs) / Math.max(600, seg.durMs * 0.55));
      h.el.style.strokeDashoffset = String(h.len * (1 - easeOutCubic(p)));
      if (p > 0 && p < 1) {
        const rect = h.el.getBoundingClientRect();
        pencilActive = true;
        pencilTone = h.meta.tone || "blue";
        pencilX = rect.left + rect.width * p;
        pencilY = rect.top + rect.height * 0.55 + Math.sin(p * 18) * 3;
      }
    });

    // B. Hook line (shown in Phase 1, fades cleanly as card docks)
    const hookSeg = SEGMENTS.find((s) => s.beat.hook_text);
    if (hookSeg) {
      hookLineEl.innerHTML = hookSeg.beat.hook_text;
      const revealStart = hookSeg.startMs + hookSeg.durMs * 0.35;
      const revealP = clamp01((tMs - revealStart) / Math.max(600, hookSeg.durMs * 0.45));
      const fadeOut = 1 - dockP;
      hookLineEl.style.opacity = String(revealP > 0 ? fadeOut : 0);
      hookLineEl.style.clipPath = "inset(0 " + ((1 - easeOutCubic(revealP)) * 100).toFixed(1) + "% 0 0)";
      if (revealP > 0 && revealP < 1 && fadeOut > 0.2) {
        const r = hookLineEl.getBoundingClientRect();
        pencilActive = true;
        pencilTone = "purple";
        pencilX = r.left + r.width * revealP;
        pencilY = r.top + r.height * 0.62 + Math.sin(revealP * 28) * 4;
      }
    }

    // C. Pinned Strategy Plan Checklist (appears in Phase 2, stays pinned & ticks off live!)
    const planSeg = SEGMENTS.find((s) => s.beat.phase === "plan" || (s.beat.reveal_plan_steps || []).length > 0);
    if (planSeg && DATA.planSteps.length > 0) {
      const cardP = easeOutCubic((tMs - planSeg.startMs) / 480);
      planCard.style.opacity = String(cardP);
      planCard.style.transform =
        "translateY(" + ((-8) * (1 - cardP)).toFixed(1) + "px) scale(" + (0.96 + 0.04 * cardP).toFixed(4) + ")";

      let checkedCount = 0;
      planStepEls.forEach((stepEl, sIdx) => {
        // When is this plan step revealed?
        const revSeg =
          SEGMENTS.find((s) => (s.beat.reveal_plan_steps || []).includes(sIdx)) || planSeg;
        const stepOffset = (sIdx * 0.22) * revSeg.durMs;
        const sp = easeOutCubic((tMs - (revSeg.startMs + stepOffset)) / 420);
        stepEl.style.opacity = String(sp);
        stepEl.style.transform = "translateX(" + (-6 * (1 - sp)).toFixed(1) + "px)";

        // When is this plan step checked off ✓?
        const chkSeg = SEGMENTS.find((s) => s.beat.check_plan_step === sIdx);
        const isChecked = chkSeg && tMs >= chkSeg.startMs + chkSeg.durMs * 0.65;
        const box = stepEl.querySelector("[data-box]");
        if (isChecked) {
          checkedCount++;
          stepEl.classList.add("checked");
          if (box) box.textContent = "✓";
        } else {
          stepEl.classList.remove("checked");
          if (box) box.textContent = "";
        }

        if (sp > 0.05 && sp < 0.95) {
          const r = stepEl.getBoundingClientRect();
          pencilActive = true;
          pencilTone = "purple";
          pencilX = r.left + 20 + (r.width - 24) * sp;
          pencilY = r.top + r.height * 0.55;
        }
      });
      planCounter.textContent = checkedCount + "/" + DATA.planSteps.length;
    }

    // D. Subject Graphic SVG Paths & Shaded Areas (Exact getPointAtLength() Pencil Tracking!)
    if (hasGraphic) {
      // Determine first reveal segment for each graphic ID
      const revealedAt = new Map();
      SEGMENTS.forEach((seg) => {
        const ids = seg.beat.reveal_graphic_ids || [];
        if (ids.includes("all")) {
          graphicRegistry.forEach((_v, key) => {
            if (!revealedAt.has(key)) revealedAt.set(key, seg);
          });
        } else {
          ids.forEach((gid) => {
            if (!revealedAt.has(gid)) revealedAt.set(gid, seg);
          });
        }
      });
      // Any unreferenced graphic elements auto-reveal on the first solve beat
      const firstSolveSeg = SEGMENTS.find((s) => s.beat.phase === "solve") || SEGMENTS[SEGMENTS.length - 1];
      if (firstSolveSeg) {
        graphicRegistry.forEach((_v, key) => {
          if (!revealedAt.has(key)) revealedAt.set(key, firstSolveSeg);
        });
      }

      graphicRegistry.forEach((entries, gid) => {
        const seg = revealedAt.get(gid);
        if (!seg) return;
        const p = clamp01((tMs - seg.startMs) / Math.max(650, seg.durMs * 0.68));
        const ep = easeOutCubic(p);

        entries.forEach((ent) => {
          if (ent.kind === "path") {
            if (p <= 0) {
              ent.el.style.opacity = "0";
              ent.el.style.strokeDashoffset = String(ent.len);
            } else {
              ent.el.style.opacity = "1";
              if (ent.isDashed && p >= 0.99) {
                ent.el.style.strokeDasharray = "6 5";
                ent.el.style.strokeDashoffset = "0";
              } else {
                ent.el.style.strokeDasharray = String(ent.len);
                ent.el.style.strokeDashoffset = String(ent.len * (1 - ep));
              }
              if (p > 0.01 && p < 0.99 && typeof ent.el.getPointAtLength === "function") {
                const pt = ent.el.getPointAtLength(ent.len * ep);
                const vp = svgPointToViewport(graphicSvg, pt.x, pt.y);
                pencilActive = true;
                pencilTone = ent.tone || seg.beat.pencil_tone || "blue";
                pencilX = vp.x;
                pencilY = vp.y;
              }
            }
          } else {
            ent.el.style.opacity = String(ep);
          }
        });
      });
    }

    // E. Handwritten Working Lines + Smart Scratch Fade Cleanup
    const clearMs = getClearScratchMs();
    const clearP = clearMs < Infinity ? easeOutCubic((tMs - clearMs) / 480) : 0;

    let answerBoxRect = null;
    let celebrateStartMs = Infinity;

    workingLineEls.forEach((wl) => {
      const seg = SEGMENTS[wl.beatIdx];
      if (!seg) return;
      // Steady speech-matched window: 8% -> 88% of beat's real TTS duration
      const activeDur = seg.durMs * 0.80;
      const slice = activeDur / Math.max(1, wl.totalInBeat);
      const lineStart = seg.startMs + seg.durMs * 0.08 + wl.lineOrder * slice;
      const lp = clamp01((tMs - lineStart) / Math.max(450, slice * 0.94));

      if (wl.isAnswerBox) {
        if (celebrateStartMs === Infinity) celebrateStartMs = lineStart + Math.round(slice * 0.75);
      }

      if (!wl.keepOnTakeaway && clearP > 0) {
        wl.el.style.opacity = String(Math.max(0, 1 - clearP));
        wl.el.style.maxHeight = clearP > 0.95 ? "0px" : "120px";
        wl.el.style.margin = clearP > 0.95 ? "0px" : "";
        wl.el.style.padding = clearP > 0.95 ? "0px" : "";
        wl.el.style.borderWidth = clearP > 0.95 ? "0px" : "";
      } else {
        wl.el.style.opacity = lp > 0 ? "1" : "0";
        wl.el.style.maxHeight = "";
        wl.el.style.margin = "";
        wl.el.style.padding = "";
        wl.el.style.borderWidth = "";
      }
      const activeTok = applyViralSequentialReveal(wl.seq, lp, DATA.isRtl);

      if (wl.isAnswerBox && lp > 0.5) {
        answerBoxRect = wl.el.getBoundingClientRect();
      }

      if (lp > 0.01 && lp < 0.99 && (wl.keepOnTakeaway || clearP < 0.3)) {
        const targetEl = activeTok && activeTok.el ? activeTok.el : wl.el;
        const tokP = activeTok ? activeTok.progress : lp;
        const r = targetEl.getBoundingClientRect();
        if (r.width > 1 && r.height > 1) {
          pencilActive = true;
          pencilTone = wl.tone || seg.beat.pencil_tone || "black";
          pencilX = DATA.isRtl ? r.left + r.width * (1 - tokP) : r.left + r.width * tokP;
          pencilY = r.top + r.height * 0.62 + Math.sin(lp * 28) * 3.2;
        }
      }
    });

    // F. Phase 4 Exam Takeaway Bullets
    const takeawaySeg = SEGMENTS.find((s) => (s.beat.takeaway_bullets || []).length > 0);
    if (takeawaySeg) {
      const tp = easeOutCubic((tMs - takeawaySeg.startMs) / 420);
      takeawayBox.style.opacity = String(tp);
      takeawayEls.forEach((te) => {
        const seg = SEGMENTS[te.beatIdx];
        if (!seg) return;
        const activeDur = seg.durMs * 0.80;
        const slice = activeDur / Math.max(1, te.totalInBeat);
        const start = seg.startMs + seg.durMs * 0.08 + te.idxInBeat * slice;
        const p = clamp01((tMs - start) / Math.max(450, slice * 0.92));
        te.el.style.opacity = p > 0 ? "1" : "0";
        const activeTok = applyViralSequentialReveal(te.seq, p, DATA.isRtl);
        if (p > 0.01 && p < 0.99) {
          const targetEl = activeTok && activeTok.el ? activeTok.el : te.el;
          const tokP = activeTok ? activeTok.progress : p;
          const r = targetEl.getBoundingClientRect();
          if (r.width > 1 && r.height > 1) {
            pencilActive = true;
            pencilTone = "black";
            pencilX = DATA.isRtl ? r.left + r.width * (1 - tokP) : r.left + r.width * tokP;
            pencilY = r.top + r.height * 0.62 + Math.sin(p * 24) * 3;
          }
        }
      });
    }

    // G. Confetti Burst around Final Answer Box
    const celebSeg = SEGMENTS.find((s) => s.beat.celebrate);
    const burstStart = celebSeg ? celebSeg.startMs + celebSeg.durMs * 0.45 : celebrateStartMs;
    const cp = clamp01((tMs - burstStart) / 1400);
    const originX = answerBoxRect ? answerBoxRect.left + answerBoxRect.width * 0.5 : window.innerWidth * 0.5;
    const originY = answerBoxRect ? answerBoxRect.top + answerBoxRect.height * 0.5 : window.innerHeight * 0.75;

    confettiPieces.forEach((cf) => {
      if (cp <= 0 || cp >= 1) {
        cf.el.style.opacity = "0";
      } else {
        const x = originX + cf.vx * cp;
        const y = originY + cf.vy * cp + 110 * cp * cp;
        cf.el.style.opacity = String(cp < 0.7 ? 1 : (1 - cp) / 0.3);
        cf.el.style.transform =
          "translate(" + x.toFixed(1) + "px, " + y.toFixed(1) + "px) rotate(" + (cf.rot + cp * 260).toFixed(0) + "deg)";
      }
    });

    // H. Update Color-Changing Wooden Pencil Position
    if (pencilActive) {
      setPencilTone(pencilTone);
      pencilEl.style.opacity = "1";
      pencilEl.style.transform = "translate(" + pencilX.toFixed(1) + "px, " + pencilY.toFixed(1) + "px)";
    } else {
      pencilEl.style.opacity = "0";
    }

    // I. Smooth 450ms Warm-Paper Crossfade Veil at Clip Entry & Exit
    const veilEl = document.getElementById("paper-crossfade-veil");
    if (veilEl) {
      const total = window.__TOTAL_DURATION_MS__ || 15000;
      const FADE_MS = 450;
      let vOp = 0;
      if (tMs < FADE_MS) {
        vOp = 0.94 * (1 - easeOutCubic(tMs / FADE_MS));
      } else if (total > 1800 && tMs > total - FADE_MS) {
        const pOut = clamp01((tMs - (total - FADE_MS)) / FADE_MS);
        vOp = 0.94 * pOut * pOut;
      }
      veilEl.style.opacity = vOp > 0.004 ? vOp.toFixed(3) : "0";
    }
  }

  let previewPlaying = false;
  let previewStartWall = 0;
  let previewCursorMs = 0;
  let rafId = null;

  window.__PAPER_SEEK_MS__ = function (ms) {
    previewPlaying = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    previewCursorMs = ms;
    seekMs(ms);
  };
  window.__VIRAL_PAPER_READY__ = true;

  function previewTick(now) {
    if (!previewPlaying) return;
    const elapsed = now - previewStartWall;
    const total = window.__TOTAL_DURATION_MS__ || 15000;
    if (navigator.webdriver) {
      // Headless Playwright recording: play cleanly 0 -> total and hold final frame
      previewCursorMs = Math.min(elapsed, total);
      seekMs(previewCursorMs);
      if (elapsed < total + 200) {
        rafId = requestAnimationFrame(previewTick);
      } else {
        previewPlaying = false;
        rafId = null;
      }
      return;
    }
    previewCursorMs = elapsed % total;
    seekMs(previewCursorMs);
    rafId = requestAnimationFrame(previewTick);
  }

  window.addEventListener("message", (ev) => {
    const d = ev.data || {};
    if (d.type === "viral_paper_seek" && typeof d.ms === "number") {
      previewPlaying = false;
      if (rafId) cancelAnimationFrame(rafId);
      previewCursorMs = d.ms;
      seekMs(d.ms);
    } else if (d.type === "viral_paper_seek_phase" && typeof d.phase === "string") {
      const targetMs =
        window.__PHASE_TIMESTAMPS_MS__ && typeof window.__PHASE_TIMESTAMPS_MS__[d.phase] === "number"
          ? window.__PHASE_TIMESTAMPS_MS__[d.phase]
          : 0;
      previewCursorMs = targetMs;
      seekMs(targetMs);
      if (d.autoplay) {
        previewPlaying = true;
        previewStartWall = performance.now() - previewCursorMs;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(previewTick);
      } else {
        previewPlaying = false;
        if (rafId) cancelAnimationFrame(rafId);
      }
    } else if (d.type === "viral_paper_play") {
      previewPlaying = true;
      previewStartWall = performance.now() - previewCursorMs;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(previewTick);
    } else if (d.type === "viral_paper_pause") {
      previewPlaying = false;
      if (rafId) cancelAnimationFrame(rafId);
    }
  });

  // Notify parent preview frame of exact phase timestamps
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: "viral_paper_meta",
          phases: window.__PHASE_TIMESTAMPS_MS__ || {},
          totalMs: window.__TOTAL_DURATION_MS__ || 15000,
        },
        "*"
      );
    }
  } catch {
    // ignore cross-origin restrictions
  }

  // Start playback immediately at t = 0 for both Playwright capture and live preview
  seekMs(0);
  previewPlaying = true;
  previewStartWall = performance.now();
  rafId = requestAnimationFrame(previewTick);
})();
</script>
</body>
</html>`;
}
