/**
 * Real Paper Tutor HTML5 Engine Compiler
 * Builds a self-contained, offline-safe HTML5/SVG/JS animated exam sheet with:
 * - Genuine handwriting font stack & realistic ink tones
 * - Cropped PDF paper screenshots with live pen annotations drawn directly on top
 * - Live geometric construction canvas (ruler lines, compass arcs, angles, points)
 * - Exact millisecond beat-by-beat audio-visual synchronization via window.__BEAT_DURATIONS_MS__
 * - Smooth downward-scrolling paper camera keeping active writing above the subtitle safe zone
 */

import type { WritingStyleId } from "./src/data/examBoards";
import { resolvePaperHandwritingTypography } from "./serverHandwritingFonts";

export type PaperAnnotationItem =
  | {
      type: "circle";
      cx: number;
      cy: number;
      r: number;
      color?: string;
      label?: string;
    }
  | {
      type: "line" | "dashed_line" | "arrow";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color?: string;
      label?: string;
    }
  | {
      type: "label";
      x: number;
      y: number;
      text: string;
      color?: string;
    }
  | {
      type: "highlight_box";
      x: number;
      y: number;
      w: number;
      h: number;
      color?: string;
    }
  | {
      type: "angle_arc";
      cx: number;
      cy: number;
      r: number;
      start_deg: number;
      end_deg: number;
      color?: string;
      label?: string;
    };

export type PaperConstructionItem =
  | {
      type: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color?: string;
      dashed?: boolean;
      label?: string;
    }
  | {
      type: "arc";
      cx: number;
      cy: number;
      r: number;
      start_deg: number;
      end_deg: number;
      color?: string;
      compass_tick?: boolean;
      label?: string;
    }
  | {
      type: "circle";
      cx: number;
      cy: number;
      r: number;
      color?: string;
      fill?: string;
      label?: string;
    }
  | {
      type: "dot";
      x: number;
      y: number;
      color?: string;
      label?: string;
    }
  | {
      type: "angle";
      cx: number;
      cy: number;
      r: number;
      start_deg: number;
      end_deg: number;
      color?: string;
      label?: string;
    }
  | {
      type: "polygon";
      points: Array<[number, number]>;
      color?: string;
      fill?: string;
    }
  | {
      type: "text";
      x: number;
      y: number;
      text: string;
      color?: string;
    };

export interface PaperHandwritingLine {
  text: string;
  tone?: "ink" | "accent" | "answer" | "muted";
  underline?: boolean;
}

export interface PaperSolutionBeat {
  id: string;
  kind:
    | "question"
    | "figure_intro"
    | "figure_annotate"
    | "geometry_draw"
    | "step"
    | "equation"
    | "answer";
  spoken_narration: string;
  heading?: string;
  question_highlights?: string[];
  handwriting_lines?: PaperHandwritingLine[];
  annotations?: PaperAnnotationItem[];
  construction_steps?: PaperConstructionItem[];
}

export interface BuildRealPaperHtmlOptions {
  paperTitle: string;
  questionNumber: string;
  questionTitle: string;
  questionText: string;
  paperStyle: "lined_paper" | "whiteboard" | "chalkboard";
  penStyle: "stylus" | "hand_pen" | "none";
  writingStyle?: WritingStyleId;
  aspectRatio: "16:9" | "9:16" | "1:1" | "4:5";
  isRtl: boolean;
  figureMode: "cropped_image" | "geometric_construction" | "none";
  croppedImageDataUrl?: string;
  beats: PaperSolutionBeat[];
}

function escapeHtmlText(str: string): string {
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
    // Cap embedded image to ~1.5 MB base64 (~1.1 MB decoded)
    if (trimmed.length <= 1_600_000) {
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

function estimateBeatDurationMs(beat: PaperSolutionBeat): number {
  const words = (beat.spoken_narration || "").trim().split(/\s+/).filter(Boolean).length;
  // Natural clear tutor speed (~140 wpm = 2.33 words/sec) + natural beat pause
  const baseMs = Math.round((words / 2.32) * 1000) + 650;
  return Math.max(2600, Math.min(18000, baseMs));
}

export function buildRealPaperHtml(opts: BuildRealPaperHtmlOptions): string {
  const safeImage = sanitizeImageDataUrl(opts.croppedImageDataUrl);
  const hasCroppedImage = Boolean(safeImage);
  const hasConstruction = opts.beats.some(
    (b) => Array.isArray(b.construction_steps) && b.construction_steps.length > 0
  );

  const palettes = {
    lined_paper: {
      bg: "#FCF9F1",
      ruleLine: "#DDE7F3",
      marginLine: "#E99B9B",
      headerBg: "#F3EFE4",
      headerBorder: "#CBD5E1",
      headerText: "#1E293B",
      questionBg: "#FFFFFF",
      questionBorder: "#D6DFEA",
      questionText: "#1E293B",
      ink: "#15327A",
      accent: "#B91C1C",
      answer: "#047857",
      answerBg: "rgba(16, 185, 129, 0.08)",
      muted: "#475569",
      canvasBg: "#FFFDF8",
      canvasBorder: "#CBD5E1",
      canvasGrid: "#E8EEF5",
      penBarrel: "#1E3A8A",
      penGrip: "#0F172A",
      penNib: "#CBD5E1",
      penInkTip: "#15327A",
    },
    whiteboard: {
      bg: "#FFFFFF",
      ruleLine: "#F1F5F9",
      marginLine: "#E2E8F0",
      headerBg: "#F8FAFC",
      headerBorder: "#CBD5E1",
      headerText: "#0F172A",
      questionBg: "#F8FAFC",
      questionBorder: "#CBD5E1",
      questionText: "#0F172A",
      ink: "#0F172A",
      accent: "#EA580C",
      answer: "#059669",
      answerBg: "rgba(16, 185, 129, 0.08)",
      muted: "#475569",
      canvasBg: "#FFFFFF",
      canvasBorder: "#CBD5E1",
      canvasGrid: "#F1F5F9",
      penBarrel: "#0F172A",
      penGrip: "#EA580C",
      penNib: "#94A3B8",
      penInkTip: "#0F172A",
    },
    chalkboard: {
      bg: "#0F1A24",
      ruleLine: "rgba(148, 163, 184, 0.12)",
      marginLine: "rgba(248, 113, 113, 0.25)",
      headerBg: "#162432",
      headerBorder: "#293E54",
      headerText: "#F1F5F9",
      questionBg: "#152330",
      questionBorder: "#2B4055",
      questionText: "#F8FAFC",
      ink: "#E2F1FF",
      accent: "#FB923C",
      answer: "#34D399",
      answerBg: "rgba(52, 211, 153, 0.1)",
      muted: "#94A3B8",
      canvasBg: "#13212E",
      canvasBorder: "#2B4055",
      canvasGrid: "rgba(148, 163, 184, 0.12)",
      penBarrel: "#38BDF8",
      penGrip: "#0EA5E9",
      penNib: "#F8FAFC",
      penInkTip: "#38BDF8",
    },
  };

  const p = palettes[opts.paperStyle] || palettes.lined_paper;
  const isVertical = opts.aspectRatio === "9:16" || opts.aspectRatio === "4:5";
  const isSquare = opts.aspectRatio === "1:1";
  const marginOffset = isVertical ? 42 : 76;
  const contentPadLeft = opts.isRtl ? (isVertical ? 26 : 56) : marginOffset + (isVertical ? 18 : 28);
  const contentPadRight = opts.isRtl ? marginOffset + (isVertical ? 18 : 28) : isVertical ? 26 : 56;
  const typo = resolvePaperHandwritingTypography(opts.writingStyle || "student", opts.isRtl);
  const handwritingFont = typo.fontFamily;
  const offlineFontStyle = typo.offlineFontFaceCss
    ? `<style id="offline-handwriting-fonts">${typo.offlineFontFaceCss}</style>`
    : "";
  const extraFontLink = typo.googleFontsLinkHtml;
  const baseBodyPx = opts.isRtl
    ? isVertical
      ? 28
      : 32
    : isVertical
      ? 28
      : isSquare
        ? 30
        : 32;
  const baseHeadPx = opts.isRtl
    ? isVertical
      ? 24
      : 27
    : isVertical
      ? 24
      : 27;
  const handwritingSize = `${Math.round(baseBodyPx * typo.sizeMultiplier)}px`;
  const headingSize = `${Math.round(baseHeadPx * typo.sizeMultiplier)}px`;

  const compiledPlan = {
    paperTitle: opts.paperTitle,
    questionNumber: opts.questionNumber,
    questionTitle: opts.questionTitle,
    questionText: opts.questionText,
    paperStyle: opts.paperStyle,
    penStyle: opts.penStyle,
    aspectRatio: opts.aspectRatio,
    isRtl: opts.isRtl,
    hasCroppedImage,
    hasConstruction,
    palette: p,
    beats: opts.beats.map((b, idx) => ({
      id: b.id || `beat_${idx + 1}`,
      kind: b.kind || "step",
      spoken_narration: b.spoken_narration || "",
      estimated_ms: estimateBeatDurationMs(b),
      heading: b.heading || "",
      question_highlights: Array.isArray(b.question_highlights) ? b.question_highlights : [],
      handwriting_lines: Array.isArray(b.handwriting_lines) ? b.handwriting_lines : [],
      annotations: Array.isArray(b.annotations) ? b.annotations : [],
      construction_steps: Array.isArray(b.construction_steps) ? b.construction_steps : [],
    })),
  };

  const handPenSvg =
    opts.penStyle === "none"
      ? ""
      : opts.penStyle === "hand_pen"
        ? `<svg id="pen-svg" width="128" height="128" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <filter id="penShadow" x="-10%" y="-10%" width="140%" height="140%">
              <feDropShadow dx="2" dy="5" stdDeviation="3" flood-color="#000000" flood-opacity="0.22"/>
            </filter>
          </defs>
          <g filter="url(#penShadow)">
            <!-- Pen Nib anchored precisely at (4, 4) -->
            <polygon points="4,4 16,10 10,16" fill="${p.penNib}" stroke="#334155" stroke-width="1"/>
            <circle cx="4" cy="4" r="2.2" fill="${p.penInkTip}"/>
            <!-- Pen Barrel -->
            <path d="M13 13 L74 74 L65 83 L4 22 Z" fill="${p.penBarrel}" stroke="#0F172A" stroke-width="1.2"/>
            <path d="M10 16 L24 30 L30 24 L16 10 Z" fill="${p.penGrip}"/>
            <path d="M58 58 L70 70 L66 74 L54 62 Z" fill="#F59E0B"/>
            <!-- Realistic Tutor Hand holding pen below the writing line -->
            <ellipse cx="62" cy="70" rx="22" ry="15" transform="rotate(34 62 70)" fill="#F3C39B" stroke="#C88E65" stroke-width="1.4"/>
            <rect x="28" y="34" width="24" height="11" rx="5.5" transform="rotate(28 28 34)" fill="#F5C9A4" stroke="#C88E65" stroke-width="1.3"/>
            <rect x="24" y="48" width="26" height="10.5" rx="5.2" transform="rotate(14 24 48)" fill="#EBB68A" stroke="#C88E65" stroke-width="1.2"/>
            <rect x="33" y="59" width="25" height="10" rx="5" transform="rotate(18 33 59)" fill="#E4AA7C" stroke="#C88E65" stroke-width="1.2"/>
            <path d="M74 68 L122 104 L106 126 L58 88 Z" fill="#334155" opacity="0.92"/>
          </g>
        </svg>`
      : `<svg id="pen-svg" width="96" height="96" viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <filter id="penShadow" x="-10%" y="-10%" width="140%" height="140%">
              <feDropShadow dx="2" dy="4" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.22"/>
            </filter>
          </defs>
          <g filter="url(#penShadow)">
            <!-- Precision Nib anchored at (4, 4) -->
            <polygon points="4,4 18,10 10,18" fill="${p.penNib}" stroke="#334155" stroke-width="1"/>
            <circle cx="4" cy="4" r="2.2" fill="${p.penInkTip}"/>
            <!-- Sleek Fountain / Ballpoint Pen -->
            <path d="M14 14 L78 78 C81 81 81 85 78 88 C75 91 71 91 68 88 L4 24 Z" fill="${p.penBarrel}" stroke="#0F172A" stroke-width="1.2"/>
            <path d="M12 18 L28 34 L34 28 L18 12 Z" fill="${p.penGrip}"/>
            <line x1="20" y1="20" x2="72" y2="72" stroke="rgba(255,255,255,0.28)" stroke-width="2" stroke-linecap="round"/>
            <path d="M56 56 L66 66 L63 69 L53 59 Z" fill="#F59E0B"/>
          </g>
        </svg>`;

  const safeHeaderText = escapeHtmlText(
    `${opts.paperTitle}${opts.questionNumber ? ` — ${opts.questionNumber}` : ""}`
  );
  const safeQuestionLabel = escapeHtmlText(
    `${opts.questionNumber}${opts.questionTitle ? `: ${opts.questionTitle}` : ""}`
  );
  const safeQuestionBody = escapeHtmlText(opts.questionText);

  return `<!DOCTYPE html>
<html lang="${opts.isRtl ? "ar" : "en"}" dir="${opts.isRtl ? "rtl" : "ltr"}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${offlineFontStyle}
  ${extraFontLink}
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: ${p.bg};
      color: ${p.ink};
      font-family: Georgia, "Times New Roman", "Noto Serif", serif;
      -webkit-font-smoothing: antialiased;
    }

    #viewport {
      position: relative;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: ${p.bg};
    }

    /* Subtle notebook top bar pinned cleanly at top */
    #top-ribbon {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 52px;
      z-index: 30;
      background: ${p.headerBg};
      border-bottom: 1.5px solid ${p.headerBorder};
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 28px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
    }
    #top-ribbon .paper-title {
      font-size: ${isVertical ? "15px" : "18px"};
      font-weight: 700;
      color: ${p.headerText};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #top-ribbon .beat-pill {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      font-weight: 600;
      color: ${p.muted};
      padding: 3px 10px;
      border-radius: 999px;
      border: 1px solid ${p.headerBorder};
      background: ${p.bg};
      white-space: nowrap;
    }

    /* Continuous downward-scrolling ruled exam paper track */
    #paper-track {
      position: absolute;
      top: 52px;
      left: 0;
      right: 0;
      min-height: 2400px;
      padding: 24px ${contentPadRight}px 300px ${contentPadLeft}px;
      background-color: ${p.bg};
      background-image: ${
        opts.paperStyle === "lined_paper"
          ? `repeating-linear-gradient(to bottom, transparent 0px, transparent 43px, ${p.ruleLine} 43px, ${p.ruleLine} 44px)`
          : opts.paperStyle === "whiteboard"
            ? `radial-gradient(${p.ruleLine} 1.5px, transparent 1.5px)`
            : `repeating-linear-gradient(to bottom, transparent 0px, transparent 47px, ${p.ruleLine} 47px, ${p.ruleLine} 48px)`
      };
      background-size: ${opts.paperStyle === "whiteboard" ? "28px 28px" : "100% 44px"};
      will-change: transform;
      transform: translate3d(0, 0, 0);
    }

    /* Notebook vertical margin rule */
    #margin-rule {
      position: absolute;
      top: 0;
      bottom: 0;
      ${opts.isRtl ? `right: ${marginOffset}px;` : `left: ${marginOffset}px;`}
      width: 2px;
      background: ${p.marginLine};
      opacity: ${opts.paperStyle === "lined_paper" ? "0.85" : "0.35"};
      pointer-events: none;
    }

    /* Printed exam question card at top of sheet */
    .question-box {
      position: relative;
      background: ${p.questionBg};
      border: 1.5px solid ${p.questionBorder};
      border-radius: 10px;
      padding: 14px 18px;
      margin-bottom: 20px;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
      opacity: 0;
      transform: translateY(8px);
      transition: opacity 0.45s ease, transform 0.45s ease;
    }
    .question-box.visible {
      opacity: 1;
      transform: translateY(0);
    }
    .question-box .q-header {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: ${isVertical ? "14px" : "16px"};
      font-weight: 700;
      color: ${p.accent};
      margin-bottom: 6px;
    }
    .question-box .q-body {
      font-size: ${isVertical ? "16px" : "19px"};
      line-height: 1.55;
      color: ${p.questionText};
      white-space: pre-wrap;
    }
    .q-hl {
      background-image: ${
        opts.paperStyle === "chalkboard"
          ? "linear-gradient(104deg, rgba(250, 204, 21, 0.30) 0%, rgba(253, 224, 71, 0.42) 94%, rgba(250, 204, 21, 0.24) 100%)"
          : "linear-gradient(104deg, rgba(253, 224, 71, 0.56) 0%, rgba(250, 204, 21, 0.74) 94%, rgba(253, 224, 71, 0.44) 100%)"
      };
      background-repeat: no-repeat;
      background-size: 0% 88%;
      background-position: ${opts.isRtl ? "100% 74%" : "0% 74%"};
      border-radius: 3px;
      padding: 0 2px;
      box-decoration-break: clone;
      -webkit-box-decoration-break: clone;
    }
    #pen-actor.highlighting::after {
      content: "";
      position: absolute;
      left: -6px;
      top: -6px;
      width: 14px;
      height: 14px;
      border-radius: 999px;
      background: rgba(250, 204, 21, 0.65);
      box-shadow: 0 0 12px rgba(250, 204, 21, 0.9);
      pointer-events: none;
    }

    /* Cropped PDF Paper Figure Container + Pixel-Exact Live SVG Annotation Layer */
    #figure-section {
      position: relative;
      margin: 10px auto 24px auto;
      max-width: ${isVertical ? "100%" : "740px"};
      background: #FFFFFF;
      border: 1.5px solid ${p.questionBorder};
      border-radius: 10px;
      padding: 10px 12px 12px 12px;
      box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08);
      text-align: center;
      opacity: 0;
      transform: scale(0.98);
      transition: opacity 0.5s ease, transform 0.5s ease;
      display: ${hasCroppedImage ? "block" : "none"};
    }
    #figure-section.visible {
      opacity: 1;
      transform: scale(1);
    }
    /* Shrink-wrap EXACTLY to the rendered image pixels so 0..100% SVG annotations have ZERO letterbox drift */
    #figure-stage {
      position: relative;
      display: inline-block;
      max-width: 100%;
      line-height: 0;
      margin: 0 auto;
      vertical-align: top;
    }
    #figure-img {
      display: block;
      width: auto;
      height: auto;
      max-width: 100%;
      max-height: ${isVertical ? "300px" : "330px"};
      border-radius: 4px;
    }
    #figure-overlay {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
      pointer-events: none;
    }
    .fig-caption {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 11px;
      font-weight: 600;
      color: #64748B;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 6px;
      text-align: ${opts.isRtl ? "right" : "left"};
    }

    /* Dedicated Geometric Construction Drafting Board (Never overlaps text!) */
    #construction-section {
      position: relative;
      margin: 12px auto 24px auto;
      max-width: ${isVertical ? "100%" : "720px"};
      background: ${p.canvasBg};
      border: 1.5px solid ${p.canvasBorder};
      border-radius: 10px;
      padding: 10px 12px;
      box-shadow: 0 3px 12px rgba(15, 23, 42, 0.06);
      display: ${hasConstruction ? "block" : "none"};
      opacity: 0;
      transition: opacity 0.45s ease;
    }
    #construction-section.visible {
      opacity: 1;
    }
    #construction-svg {
      width: 100%;
      height: auto;
      display: block;
      border-radius: 6px;
      background-image:
        linear-gradient(to right, ${p.canvasGrid} 1px, transparent 1px),
        linear-gradient(to bottom, ${p.canvasGrid} 1px, transparent 1px);
      background-size: 24px 24px;
    }

    /* Handwritten Solution Steps Flow (generous human-tutor breathing space) */
    #solution-flow {
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    .beat-block {
      position: relative;
      padding: 6px 0 12px 0;
    }

    .beat-heading {
      font-family: ${handwritingFont};
      font-size: ${headingSize};
      font-weight: 700;
      letter-spacing: ${typo.letterSpacing};
      color: ${p.accent};
      line-height: 1.45;
      margin-bottom: 8px;
      min-height: 1.2em;
    }

    .hw-line {
      font-family: ${handwritingFont};
      font-size: ${handwritingSize};
      font-weight: ${Math.max(400, typo.fontWeight)};
      letter-spacing: ${typo.letterSpacing};
      line-height: ${typo.lineHeight};
      color: ${p.ink};
      margin: 8px 0;
      min-height: 1.3em;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .hw-line.tone-accent { color: ${p.accent}; }
    .hw-line.tone-answer { color: ${p.answer}; font-weight: 700; }
    .hw-line.tone-muted {
      color: ${p.muted};
      font-size: 0.90em;
      margin-top: 12px;
      padding: 8px 14px;
      border-left: 3px solid ${p.accent};
      background: rgba(245, 158, 11, 0.08);
      border-radius: 0 8px 8px 0;
    }
    #paper-crossfade-veil {
      position: fixed;
      inset: 0;
      background: ${p.bg};
      z-index: 120;
      pointer-events: none;
      opacity: 0;
      will-change: opacity;
    }
    .hw-line .ink-underline {
      border-bottom: 2.5px solid ${p.accent};
      padding-bottom: 1px;
    }
    .hw-line .ink-underline:empty {
      border-bottom: none;
      padding-bottom: 0;
    }
    .math-frac {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      vertical-align: middle;
      margin: 0 0.16em;
      line-height: 1.02;
      font-size: 0.84em;
    }
    .math-frac .math-num {
      display: block;
      padding: 0 0.22em 0.06em 0.22em;
      border-bottom: 2px solid currentColor;
      text-align: center;
    }
    .math-frac .math-den {
      display: block;
      padding: 0.06em 0.22em 0 0.22em;
      text-align: center;
    }

    .answer-frame {
      display: inline-block;
      margin-top: 8px;
      padding: 10px 20px;
      border-radius: 10px;
      border: 3px solid transparent;
      background: transparent;
      transition: border-color 0.45s ease, background-color 0.45s ease, box-shadow 0.45s ease;
    }
    .answer-frame.boxed {
      border-color: ${p.answer};
      background: ${p.answerBg};
      box-shadow: 0 4px 14px rgba(4, 120, 87, 0.14);
    }

    /* Live Floating Writing Pen Layer (in paper-track coordinates) */
    #pen-actor {
      position: absolute;
      top: 0;
      left: 0;
      z-index: 50;
      pointer-events: none;
      opacity: 0;
      transform: translate3d(-200px, -200px, 0);
      transition: opacity 0.25s ease;
      will-change: transform;
    }
    #pen-actor.active {
      opacity: 1;
    }
    /* Anchor nib (4, 4) right on the writing cursor */
    #pen-actor svg {
      transform: translate(-4px, -4px);
      display: block;
    }

    /* Compass Arm for Geometry Construction Arcs */
    .compass-arm {
      stroke: #475569;
      stroke-width: 1.6;
      stroke-dasharray: 4 3;
      opacity: 0.7;
    }

    .annot-label {
      font-family: ${handwritingFont};
      font-weight: 700;
      paint-order: stroke;
      stroke: #FFFFFF;
      stroke-width: 3px;
      stroke-linejoin: round;
    }
  </style>
</head>
<body>
  <div id="viewport">
    <header id="top-ribbon">
      <div class="paper-title">${safeHeaderText}</div>
      <div class="beat-pill" id="step-indicator">Preparing paper...</div>
    </header>

    <div id="paper-track">
      <div id="margin-rule"></div>

      <article id="question-card" class="question-box">
        <div class="q-header">${safeQuestionLabel}</div>
        <div class="q-body">${safeQuestionBody}</div>
      </article>

      <section id="figure-section">
        <div class="fig-caption">Original Paper Figure — Solved &amp; Annotated Live</div>
        <div id="figure-stage">
          ${hasCroppedImage ? `<img id="figure-img" src="${safeImage}" alt="Exam paper figure" />` : ""}
          <svg id="figure-overlay" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <marker id="arrow-red" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
              </marker>
              <marker id="arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#1D4ED8" />
              </marker>
              <marker id="arrow-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669" />
              </marker>
            </defs>
          </svg>
        </div>
      </section>

      <section id="construction-section">
        <div class="fig-caption" style="color: ${p.muted}">Live Geometric Drawing &amp; Construction</div>
        <svg id="construction-svg" viewBox="0 0 640 340"></svg>
      </section>

      <main id="solution-flow"></main>

      <div id="pen-actor">${handPenSvg}</div>
    </div>
    <div id="paper-crossfade-veil"></div>
  </div>

  <script type="application/json" id="paper-plan">${safeJsonForScriptTag(compiledPlan)}</script>

  <script>
    (function () {
      const planEl = document.getElementById("paper-plan");
      const plan = JSON.parse(planEl ? planEl.textContent || "{}" : "{}");
      const beats = Array.isArray(plan.beats) ? plan.beats : [];
      const isRtl = Boolean(plan.isRtl);

      const viewportEl = document.getElementById("viewport");
      const paperTrack = document.getElementById("paper-track");
      const questionCard = document.getElementById("question-card");
      const figureSection = document.getElementById("figure-section");
      const figureOverlay = document.getElementById("figure-overlay");
      const constructionSection = document.getElementById("construction-section");
      const constructionSvg = document.getElementById("construction-svg");
      const solutionFlow = document.getElementById("solution-flow");
      const penActor = document.getElementById("pen-actor");
      const stepIndicator = document.getElementById("step-indicator");

      const SVG_NS = "http://www.w3.org/2000/svg";
      const injectedDurations = Array.isArray(window.__BEAT_DURATIONS_MS__)
        ? window.__BEAT_DURATIONS_MS__
        : null;

      // Build exact millisecond schedule for every beat
      let cursorMs = 250;
      const schedule = beats.map((beat, idx) => {
        const rawDur =
          injectedDurations && Number(injectedDurations[idx]) > 400
            ? Number(injectedDurations[idx])
            : Number(beat.estimated_ms) || 4000;
        const startMs = cursorMs;
        const endMs = startMs + rawDur;
        cursorMs = endMs;
        return { beat, idx, startMs, endMs, durationMs: rawDur };
      });

      const totalDurationMs = Math.max(3000, cursorMs + 400);

      // Safely wrap exact key phrases inside the printed question body for live yellow marker sweeps (no innerHTML)
      const qBodyEl = questionCard ? questionCard.querySelector(".q-body") : null;
      function buildQuestionHighlightNodes(phrases) {
        if (!qBodyEl || !Array.isArray(phrases) || phrases.length === 0) return [];
        const fullStr = qBodyEl.textContent || "";
        if (!fullStr) return [];
        const lowerFull = fullStr.toLowerCase();
        const ranges = [];
        for (let i = 0; i < phrases.length; i++) {
          const phrase = String(phrases[i] || "").trim();
          if (phrase.length < 2) continue;
          const lowerPhrase = phrase.toLowerCase();
          let searchFrom = 0;
          while (searchFrom < lowerFull.length) {
            const idx = lowerFull.indexOf(lowerPhrase, searchFrom);
            if (idx === -1) break;
            const end = idx + phrase.length;
            const overlaps = ranges.some((r) => !(end <= r.start || idx >= r.end));
            if (!overlaps) {
              ranges.push({ start: idx, end, order: i });
              break;
            }
            searchFrom = idx + 1;
          }
        }
        if (ranges.length === 0) return [];
        const byPos = ranges.slice().sort((a, b) => a.start - b.start);
        while (qBodyEl.firstChild) qBodyEl.removeChild(qBodyEl.firstChild);
        let cursor = 0;
        const createdByOrder = [];
        byPos.forEach((r) => {
          if (r.start > cursor) {
            qBodyEl.appendChild(document.createTextNode(fullStr.slice(cursor, r.start)));
          }
          const span = document.createElement("span");
          span.className = "q-hl";
          span.textContent = fullStr.slice(r.start, r.end);
          qBodyEl.appendChild(span);
          createdByOrder.push({ order: r.order, el: span });
          cursor = r.end;
        });
        if (cursor < fullStr.length) {
          qBodyEl.appendChild(document.createTextNode(fullStr.slice(cursor)));
        }
        createdByOrder.sort((a, b) => a.order - b.order);
        return createdByOrder.map(({ el }) => ({
          el,
          update(p) {
            const clamped = Math.max(0, Math.min(1, p));
            el.style.backgroundSize = (clamped * 100).toFixed(1) + "% 88%";
            if (!paperTrack) return null;
            const rect = el.getBoundingClientRect();
            const trackRect = paperTrack.getBoundingClientRect();
            if (rect.width <= 0 && rect.height <= 0) return null;
            const x = isRtl
              ? rect.right - rect.width * clamped - trackRect.left
              : rect.left + rect.width * clamped - trackRect.left;
            const y = rect.top + rect.height * 0.56 - trackRect.top;
            return { x, y };
          },
        }));
      }

      // Pre-build DOM nodes for each beat's text, question highlights, annotations, and construction steps
      let questionHlBuilt = false;
      const beatState = schedule.map((entry) => {
        const { beat, idx } = entry;
        const block = document.createElement("div");
        block.className = "beat-block";
        block.dataset.beatIndex = String(idx);

        let qhlNodes = [];
        if (!questionHlBuilt && Array.isArray(beat.question_highlights) && beat.question_highlights.length > 0) {
          qhlNodes = buildQuestionHighlightNodes(beat.question_highlights);
          if (qhlNodes.length > 0) questionHlBuilt = true;
        }

        let headingEl = null;
        if (beat.heading && beat.heading.trim()) {
          headingEl = document.createElement("div");
          headingEl.className = "beat-heading";
          headingEl.textContent = "";
          block.appendChild(headingEl);
        }

        let answerContainer = null;
        const lineContainer = beat.kind === "answer"
          ? ((answerContainer = document.createElement("div")),
             (answerContainer.className = "answer-frame"),
             block.appendChild(answerContainer),
             answerContainer)
          : block;

        const lineNodes = (beat.handwriting_lines || []).map((ln) => {
          const div = document.createElement("div");
          div.className = "hw-line" + (ln.tone ? " tone-" + ln.tone : "");
          const span = document.createElement("span");
          if (ln.underline && beat.kind !== "answer") span.className = "ink-underline";
          div.appendChild(span);
          lineContainer.appendChild(div);
          return {
            el: div,
            span,
            fullText: String(ln.text || ""),
            lastRenderedLen: -1,
          };
        });

        if (headingEl || lineNodes.length > 0) {
          solutionFlow.appendChild(block);
        }

        // Pre-create SVG annotation elements on the cropped figure
        const annotNodes = (beat.annotations || []).map((ann) => buildAnnotationNode(ann));
        // Pre-create SVG geometric construction elements
        const constructNodes = (beat.construction_steps || []).map((st) => buildConstructionNode(st));

        return {
          ...entry,
          block,
          qhlNodes,
          headingEl,
          headingText: String(beat.heading || ""),
          answerContainer,
          lineNodes,
          annotNodes,
          constructNodes,
        };
      });

      function svgEl(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        if (attrs) {
          Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
        }
        return el;
      }

      function describeArcPath(cx, cy, r, startDeg, endDeg) {
        const rad = (d) => (d * Math.PI) / 180;
        const x1 = cx + r * Math.cos(rad(startDeg));
        const y1 = cy + r * Math.sin(rad(startDeg));
        const x2 = cx + r * Math.cos(rad(endDeg));
        const y2 = cy + r * Math.sin(rad(endDeg));
        const sweep = endDeg >= startDeg ? 1 : 0;
        const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
        return {
          d: "M " + x1.toFixed(2) + " " + y1.toFixed(2) + " A " + r.toFixed(2) + " " + r.toFixed(2) + " 0 " + largeArc + " " + sweep + " " + x2.toFixed(2) + " " + y2.toFixed(2),
          start: { x: x1, y: y1 },
          end: { x: x2, y: y2 },
        };
      }

      function buildAnnotationNode(ann) {
        if (!figureOverlay) return null;
        const color = ann.color || "#DC2626";
        const g = svgEl("g", { opacity: "0" });
        figureOverlay.appendChild(g);

        if (ann.type === "highlight_box") {
          const boxStroke = ann.color || "#F59E0B";
          const rect = svgEl("rect", {
            x: ann.x,
            y: ann.y,
            width: 0,
            height: ann.h,
            rx: "1.4",
            fill: boxStroke,
            "fill-opacity": "0.16",
            stroke: boxStroke,
            "stroke-width": "0.75",
            "stroke-opacity": "0.85",
          });
          g.appendChild(rect);
          return {
            g,
            ann,
            update(p) {
              g.setAttribute("opacity", p > 0 ? "1" : "0");
              rect.setAttribute("width", String((ann.w || 10) * p));
              return { xPct: ann.x + (ann.w || 10) * p, yPct: ann.y + (ann.h || 6) * 0.6 };
            },
          };
        }

        if (ann.type === "circle") {
          const r = Math.max(2, Number(ann.r) || 6);
          const circ = 2 * Math.PI * r;
          const el = svgEl("circle", {
            cx: ann.cx,
            cy: ann.cy,
            r,
            fill: "none",
            stroke: color,
            "stroke-width": "0.9",
            "stroke-dasharray": circ.toFixed(2),
            "stroke-dashoffset": circ.toFixed(2),
          });
          g.appendChild(el);
          let lbl = null;
          if (ann.label) {
            lbl = svgEl("text", {
              x: ann.cx,
              y: Math.max(6, ann.cy - r - 2),
              fill: color,
              "font-size": "4.8",
              "text-anchor": "middle",
              class: "annot-label",
              opacity: "0",
            });
            lbl.textContent = ann.label;
            g.appendChild(lbl);
          }
          return {
            g,
            ann,
            update(p) {
              g.setAttribute("opacity", p > 0 ? "1" : "0");
              el.setAttribute("stroke-dashoffset", String(circ * (1 - p)));
              if (lbl) lbl.setAttribute("opacity", p > 0.7 ? String((p - 0.7) / 0.3) : "0");
              const ang = p * Math.PI * 2;
              return { xPct: ann.cx + r * Math.cos(ang), yPct: ann.cy + r * Math.sin(ang) };
            },
          };
        }

        if (ann.type === "line" || ann.type === "dashed_line" || ann.type === "arrow") {
          const dx = (ann.x2 || 0) - (ann.x1 || 0);
          const dy = (ann.y2 || 0) - (ann.y1 || 0);
          const len = Math.max(1, Math.hypot(dx, dy));
          const markerId = color.toLowerCase().includes("1d4ed8") || color.toLowerCase().includes("15327a")
            ? "url(#arrow-blue)"
            : color.toLowerCase().includes("059669") || color.toLowerCase().includes("047857")
              ? "url(#arrow-green)"
              : "url(#arrow-red)";
          const line = svgEl("line", {
            x1: ann.x1,
            y1: ann.y1,
            x2: ann.x1,
            y2: ann.y1,
            stroke: color,
            "stroke-width": "0.95",
            "stroke-linecap": "round",
            ...(ann.type === "dashed_line" ? { "stroke-dasharray": "2.2 1.6" } : {}),
            ...(ann.type === "arrow" ? { "marker-end": markerId } : {}),
          });
          g.appendChild(line);
          let lbl = null;
          if (ann.label) {
            lbl = svgEl("text", {
              x: (ann.x1 + ann.x2) / 2,
              y: Math.max(6, (ann.y1 + ann.y2) / 2 - 2.2),
              fill: color,
              "font-size": "4.6",
              "text-anchor": "middle",
              class: "annot-label",
              opacity: "0",
            });
            lbl.textContent = ann.label;
            g.appendChild(lbl);
          }
          return {
            g,
            ann,
            update(p) {
              g.setAttribute("opacity", p > 0 ? "1" : "0");
              const cx = ann.x1 + dx * p;
              const cy = ann.y1 + dy * p;
              line.setAttribute("x2", String(cx));
              line.setAttribute("y2", String(cy));
              if (lbl) lbl.setAttribute("opacity", p > 0.65 ? String((p - 0.65) / 0.35) : "0");
              return { xPct: cx, yPct: cy, len };
            },
          };
        }

        if (ann.type === "angle_arc") {
          const r = Math.max(3, Number(ann.r) || 8);
          const arc = describeArcPath(ann.cx, ann.cy, r, ann.start_deg || 0, ann.end_deg || 90);
          const path = svgEl("path", {
            d: arc.d,
            fill: "none",
            stroke: color,
            "stroke-width": "0.9",
          });
          g.appendChild(path);
          const totalLen = Math.max(1, r * Math.abs((ann.end_deg - ann.start_deg) * Math.PI / 180));
          path.setAttribute("stroke-dasharray", totalLen.toFixed(2));
          path.setAttribute("stroke-dashoffset", totalLen.toFixed(2));
          let lbl = null;
          if (ann.label) {
            const midRad = (((ann.start_deg + ann.end_deg) / 2) * Math.PI) / 180;
            lbl = svgEl("text", {
              x: ann.cx + (r + 4.5) * Math.cos(midRad),
              y: ann.cy + (r + 4.5) * Math.sin(midRad),
              fill: color,
              "font-size": "4.8",
              "text-anchor": "middle",
              class: "annot-label",
              opacity: "0",
            });
            lbl.textContent = ann.label;
            g.appendChild(lbl);
          }
          return {
            g,
            ann,
            update(p) {
              g.setAttribute("opacity", p > 0 ? "1" : "0");
              path.setAttribute("stroke-dashoffset", String(totalLen * (1 - p)));
              if (lbl) lbl.setAttribute("opacity", p > 0.7 ? String((p - 0.7) / 0.3) : "0");
              const curDeg = ann.start_deg + (ann.end_deg - ann.start_deg) * p;
              const curRad = (curDeg * Math.PI) / 180;
              return { xPct: ann.cx + r * Math.cos(curRad), yPct: ann.cy + r * Math.sin(curRad) };
            },
          };
        }

        // Default: handwritten ink label directly on figure
        const txt = svgEl("text", {
          x: ann.x || 50,
          y: ann.y || 50,
          fill: color,
          "font-size": "5.2",
          "text-anchor": "middle",
          class: "annot-label",
        });
        g.appendChild(txt);
        const full = String(ann.text || "");
        return {
          g,
          ann,
          update(p) {
            g.setAttribute("opacity", p > 0 ? "1" : "0");
            const count = Math.ceil(full.length * p);
            txt.textContent = full.slice(0, count);
            return { xPct: (ann.x || 50) + (p - 0.5) * 6, yPct: ann.y || 50 };
          },
        };
      }

      function buildConstructionNode(st) {
        if (!constructionSvg) return null;
        const color = st.color || plan.palette.ink || "#15327A";
        const g = svgEl("g", { opacity: "0" });
        constructionSvg.appendChild(g);

        if (st.type === "line") {
          const dx = st.x2 - st.x1;
          const dy = st.y2 - st.y1;
          const line = svgEl("line", {
            x1: st.x1,
            y1: st.y1,
            x2: st.x1,
            y2: st.y1,
            stroke: color,
            "stroke-width": "3",
            "stroke-linecap": "round",
            ...(st.dashed ? { "stroke-dasharray": "8 6" } : {}),
          });
          g.appendChild(line);
          let lbl = null;
          if (st.label) {
            lbl = svgEl("text", {
              x: (st.x1 + st.x2) / 2,
              y: (st.y1 + st.y2) / 2 - 10,
              fill: color,
              "font-size": "22",
              "text-anchor": "middle",
              "font-family": ${JSON.stringify(handwritingFont)},
              "font-weight": "700",
              opacity: "0",
            });
            lbl.textContent = st.label;
            g.appendChild(lbl);
          }
          return {
            g,
            update(p) {
              g.setAttribute("opacity", p > 0 ? "1" : "0");
              const cx = st.x1 + dx * p;
              const cy = st.y1 + dy * p;
              line.setAttribute("x2", String(cx));
              line.setAttribute("y2", String(cy));
              if (lbl) lbl.setAttribute("opacity", p > 0.7 ? String((p - 0.7) / 0.3) : "0");
              return { xSvg: cx, ySvg: cy };
            },
          };
        }

        if (st.type === "arc" || st.type === "angle") {
          const r = Math.max(8, Number(st.r) || 40);
          const arc = describeArcPath(st.cx, st.cy, r, st.start_deg, st.end_deg);
          const path = svgEl("path", {
            d: arc.d,
            fill: "none",
            stroke: color,
            "stroke-width": st.type === "arc" ? "2.4" : "2.6",
            ...(st.compass_tick ? { "stroke-dasharray": "7 5" } : {}),
          });
          const len = Math.max(1, r * Math.abs((st.end_deg - st.start_deg) * Math.PI / 180));
          path.setAttribute("stroke-dasharray", len.toFixed(2));
          path.setAttribute("stroke-dashoffset", len.toFixed(2));
          g.appendChild(path);

          // Live compass pivot arm during arc sweep
          let compassLine = null;
          let pivotDot = null;
          if (st.type === "arc") {
            compassLine = svgEl("line", {
              x1: st.cx,
              y1: st.cy,
              x2: arc.start.x,
              y2: arc.start.y,
              class: "compass-arm",
              opacity: "0",
            });
            pivotDot = svgEl("circle", { cx: st.cx, cy: st.cy, r: "3.5", fill: "#DC2626", opacity: "0" });
            g.appendChild(compassLine);
            g.appendChild(pivotDot);
          }

          let lbl = null;
          if (st.label) {
            const midRad = (((st.start_deg + st.end_deg) / 2) * Math.PI) / 180;
            lbl = svgEl("text", {
              x: st.cx + (r + 22) * Math.cos(midRad),
              y: st.cy + (r + 22) * Math.sin(midRad),
              fill: color,
              "font-size": "21",
              "text-anchor": "middle",
              "font-family": ${JSON.stringify(handwritingFont)},
              "font-weight": "700",
              opacity: "0",
            });
            lbl.textContent = st.label;
            g.appendChild(lbl);
          }
          return {
            g,
            update(p) {
              g.setAttribute("opacity", p > 0 ? "1" : "0");
              path.setAttribute("stroke-dashoffset", String(len * (1 - p)));
              const curDeg = st.start_deg + (st.end_deg - st.start_deg) * p;
              const curRad = (curDeg * Math.PI) / 180;
              const cx = st.cx + r * Math.cos(curRad);
              const cy = st.cy + r * Math.sin(curRad);
              if (compassLine && pivotDot) {
                const showCompass = p > 0.02 && p < 0.96 ? "0.75" : "0";
                compassLine.setAttribute("opacity", showCompass);
                pivotDot.setAttribute("opacity", showCompass);
                compassLine.setAttribute("x2", String(cx));
                compassLine.setAttribute("y2", String(cy));
              }
              if (lbl) lbl.setAttribute("opacity", p > 0.72 ? String((p - 0.72) / 0.28) : "0");
              return { xSvg: cx, ySvg: cy };
            },
          };
        }

        if (st.type === "circle") {
          const r = Math.max(10, Number(st.r) || 60);
          const circ = 2 * Math.PI * r;
          const el = svgEl("circle", {
            cx: st.cx,
            cy: st.cy,
            r,
            fill: st.fill || "none",
            stroke: color,
            "stroke-width": "2.8",
            "stroke-dasharray": circ.toFixed(2),
            "stroke-dashoffset": circ.toFixed(2),
          });
          g.appendChild(el);
          return {
            g,
            update(p) {
              g.setAttribute("opacity", p > 0 ? "1" : "0");
              el.setAttribute("stroke-dashoffset", String(circ * (1 - p)));
              const a = p * Math.PI * 2;
              return { xSvg: st.cx + r * Math.cos(a), ySvg: st.cy + r * Math.sin(a) };
            },
          };
        }

        if (st.type === "polygon" && Array.isArray(st.points) && st.points.length >= 3) {
          const ptsStr = st.points.map((pt) => pt[0] + "," + pt[1]).join(" ");
          const poly = svgEl("polygon", {
            points: ptsStr,
            fill: st.fill || "rgba(30, 58, 138, 0.06)",
            stroke: color,
            "stroke-width": "3",
            "stroke-linejoin": "round",
          });
          g.appendChild(poly);
          return {
            g,
            update(p) {
              g.setAttribute("opacity", String(p));
              const pt = st.points[Math.min(st.points.length - 1, Math.floor(p * st.points.length))];
              return { xSvg: pt[0], ySvg: pt[1] };
            },
          };
        }

        if (st.type === "dot") {
          const dot = svgEl("circle", { cx: st.x, cy: st.y, r: "5", fill: color });
          g.appendChild(dot);
          let lbl = null;
          if (st.label) {
            lbl = svgEl("text", {
              x: st.x,
              y: st.y - 12,
              fill: color,
              "font-size": "24",
              "text-anchor": "middle",
              "font-family": ${JSON.stringify(handwritingFont)},
              "font-weight": "700",
            });
            lbl.textContent = st.label;
            g.appendChild(lbl);
          }
          return {
            g,
            update(p) {
              g.setAttribute("opacity", p > 0 ? "1" : "0");
              return { xSvg: st.x, ySvg: st.y };
            },
          };
        }

        const txt = svgEl("text", {
          x: st.x || 320,
          y: st.y || 170,
          fill: color,
          "font-size": "23",
          "text-anchor": "middle",
          "font-family": ${JSON.stringify(handwritingFont)},
          "font-weight": "700",
        });
        g.appendChild(txt);
        const full = String(st.text || "");
        return {
          g,
          update(p) {
            g.setAttribute("opacity", p > 0 ? "1" : "0");
            txt.textContent = full.slice(0, Math.ceil(full.length * p));
            return { xSvg: st.x || 320, ySvg: st.y || 170 };
          },
        };
      }

      // Safely render handwritten text with neat stacked vertical numeric fractions (e.g. 7/13, 15 / 100, -1/3)
      // Preserves units like km/h, m/s, L/100 km as normal inline text.
      const FRAC_RE = /(?<![A-Za-z0-9.])(-?\\d{1,4})\\s*\\/\\s*(\\d{1,4})(?![A-Za-z0-9./])/g;
      function setHandwrittenContent(span, text) {
        while (span.firstChild) span.removeChild(span.firstChild);
        if (!text) return;
        let lastIdx = 0;
        FRAC_RE.lastIndex = 0;
        let match;
        while ((match = FRAC_RE.exec(text)) !== null) {
          if (match.index > lastIdx) {
            span.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
          }
          const fracEl = document.createElement("span");
          fracEl.className = "math-frac";
          const numEl = document.createElement("span");
          numEl.className = "math-num";
          numEl.textContent = match[1];
          const denEl = document.createElement("span");
          denEl.className = "math-den";
          denEl.textContent = match[2];
          fracEl.appendChild(numEl);
          fracEl.appendChild(denEl);
          span.appendChild(fracEl);
          lastIdx = match.index + match[0].length;
        }
        if (lastIdx < text.length) {
          span.appendChild(document.createTextNode(text.slice(lastIdx)));
        }
      }

      // Measure exact writing tip coordinates inside #paper-track (handles text nodes & stacked fractions)
      function getInlineEndPos(el) {
        if (!el || !paperTrack) return null;
        const trackRect = paperTrack.getBoundingClientRect();
        const lastNode = el.lastChild;
        if (lastNode && lastNode.nodeType === Node.TEXT_NODE && lastNode.textContent && lastNode.textContent.length > 0) {
          const range = document.createRange();
          const len = lastNode.textContent.length;
          range.setStart(lastNode, Math.max(0, len - 1));
          range.setEnd(lastNode, len);
          const rect = range.getBoundingClientRect();
          if (rect.width > 0 || rect.height > 0) {
            return {
              x: (isRtl ? rect.left : rect.right) - trackRect.left,
              y: rect.bottom - trackRect.top - 5,
            };
          }
        } else if (lastNode && lastNode.nodeType === Node.ELEMENT_NODE) {
          const rect = lastNode.getBoundingClientRect();
          if (rect.width > 0 || rect.height > 0) {
            return {
              x: (isRtl ? rect.left : rect.right) - trackRect.left,
              y: rect.bottom - trackRect.top - 6,
            };
          }
        }
        const box = el.getBoundingClientRect();
        return {
          x: (isRtl ? box.right : box.left) - trackRect.left,
          y: box.top - trackRect.top + 22,
        };
      }

      function getOverlayTrackPos(xPct, yPct) {
        if (!figureOverlay || !paperTrack) return null;
        const r = figureOverlay.getBoundingClientRect();
        const t = paperTrack.getBoundingClientRect();
        return {
          x: r.left - t.left + (xPct / 100) * r.width,
          y: r.top - t.top + (yPct / 100) * r.height,
        };
      }

      function getConstructionTrackPos(xSvg, ySvg) {
        if (!constructionSvg || !paperTrack) return null;
        const r = constructionSvg.getBoundingClientRect();
        const t = paperTrack.getBoundingClientRect();
        return {
          x: r.left - t.left + (xSvg / 640) * r.width,
          y: r.top - t.top + (ySvg / 340) * r.height,
        };
      }

      let cameraY = 0;
      let targetCameraY = 0;
      let penX = 120;
      let penY = 120;
      let penVisible = false;

      function updateCameraTarget(focusTrackY) {
        const vpH = viewportEl ? viewportEl.clientHeight : 720;
        // Keep active pen/figure comfortably in upper-middle band, well above bottom caption bar!
        const desiredScreenY = Math.round(vpH * 0.36);
        const rawTarget = Math.max(0, focusTrackY - desiredScreenY);
        targetCameraY = rawTarget;
      }

      function renderAtTime(elapsedMs) {
        // Show printed question card right away
        if (elapsedMs >= 50 && questionCard) {
          questionCard.classList.add("visible");
        }
        if (elapsedMs >= 180 && plan.hasCroppedImage && figureSection) {
          figureSection.classList.add("visible");
        }
        if (elapsedMs >= 220 && plan.hasConstruction && constructionSection) {
          constructionSection.classList.add("visible");
        }

        let activeFocusY = 140;
        let currentPenTarget = null;
        let isHighlightingNow = false;
        let activeStepLabel = "Question";

        for (let i = 0; i < beatState.length; i++) {
          const b = beatState[i];
          const localMs = elapsedMs - b.startMs;

          if (localMs < 0) {
            // Future beat: keep hidden
            if (b.qhlNodes && b.qhlNodes.length > 0) {
              b.qhlNodes.forEach((qh) => qh.update(0));
            }
            if (b.headingEl) b.headingEl.textContent = "";
            b.lineNodes.forEach((ln) => {
              if (ln.lastRenderedLen !== 0) {
                setHandwrittenContent(ln.span, "");
                ln.lastRenderedLen = 0;
              }
            });
            if (b.answerContainer) b.answerContainer.classList.remove("boxed");
            b.annotNodes.forEach((an) => an && an.update(0));
            b.constructNodes.forEach((cn) => cn && cn.update(0));
            continue;
          }

          // Steady speech-matched window: 6% lead-in -> 88% of this beat's real TTS audio duration
          const leadInMs = b.durationMs * 0.06;
          const writeWindowMs = Math.max(900, b.durationMs * 0.82);
          const progress = Math.max(0, Math.min(1, (localMs - leadInMs) / writeWindowMs));
          const isBeatActive = elapsedMs >= b.startMs && elapsedMs <= b.endMs;

          if (isBeatActive) {
            activeStepLabel =
              b.beat.kind === "answer"
                ? "Final Answer"
                : b.beat.kind === "question"
                  ? "Explaining Question"
                  : b.beat.kind === "figure_annotate" || b.beat.kind === "figure_intro"
                    ? "Solving on Figure"
                    : b.beat.kind === "geometry_draw"
                      ? "Drawing Figure"
                      : "Step " + (i + 1) + " of " + beatState.length;
          }

          // Partition beat progress cleanly: question highlights FIRST (top) -> figure/construction -> heading & lines (below)
          // so the camera glides downward smoothly instead of jumping down-then-back-up!
          const hasQhl = b.qhlNodes && b.qhlNodes.length > 0;
          const hasHeading = Boolean(b.headingEl && b.headingText);
          const hasAnnots = b.annotNodes.length > 0;
          const hasConstruct = b.constructNodes.length > 0;
          const hasLines = b.lineNodes.length > 0;

          const segments = [];
          if (hasQhl) segments.push({ type: "qhl", weight: Math.max(1.8, b.qhlNodes.length * 1.1) });
          if (hasAnnots) segments.push({ type: "annots", weight: Math.max(1.5, b.annotNodes.length * 0.95) });
          if (hasConstruct) segments.push({ type: "construct", weight: Math.max(1.7, b.constructNodes.length * 0.95) });
          if (hasHeading) segments.push({ type: "heading", weight: 0.95 });
          if (hasLines) {
            b.lineNodes.forEach((ln, lIdx) => {
              segments.push({ type: "line", lIdx, weight: Math.max(0.9, ln.fullText.length / 24) });
            });
          }

          const totalWeight = segments.reduce((acc, s) => acc + s.weight, 0) || 1;
          let accWeight = 0;

          for (let sIdx = 0; sIdx < segments.length; sIdx++) {
            const seg = segments[sIdx];
            const segStart = accWeight / totalWeight;
            const segEnd = (accWeight + seg.weight) / totalWeight;
            accWeight += seg.weight;
            const segP = Math.max(0, Math.min(1, (progress - segStart) / Math.max(0.001, segEnd - segStart)));

            if (seg.type === "qhl") {
              const count = b.qhlNodes.length;
              b.qhlNodes.forEach((qh, qIdx) => {
                const qStart = qIdx / count;
                const qEnd = (qIdx + 1) / count;
                const qP = Math.max(0, Math.min(1, (segP - qStart) / Math.max(0.001, qEnd - qStart)));
                const tip = qh.update(qP);
                if (isBeatActive && qP > 0 && qP < 1 && tip) {
                  currentPenTarget = tip;
                  isHighlightingNow = true;
                  activeFocusY = questionCard
                    ? questionCard.offsetTop + questionCard.offsetHeight * 0.45
                    : tip.y;
                }
              });
            } else if (seg.type === "heading" && b.headingEl) {
              const chars = Math.ceil(b.headingText.length * segP);
              b.headingEl.textContent = b.headingText.slice(0, chars);
              if (isBeatActive && segP > 0 && segP < 1) {
                const pos = getInlineEndPos(b.headingEl);
                if (pos) {
                  currentPenTarget = pos;
                  activeFocusY = pos.y;
                }
              }
            } else if (seg.type === "annots") {
              const count = b.annotNodes.length;
              b.annotNodes.forEach((an, aIdx) => {
                if (!an) return;
                const aStart = aIdx / count;
                const aEnd = (aIdx + 1) / count;
                const aP = Math.max(0, Math.min(1, (segP - aStart) / Math.max(0.001, aEnd - aStart)));
                const tip = an.update(aP);
                if (isBeatActive && aP > 0 && aP < 1 && tip) {
                  const pos = getOverlayTrackPos(tip.xPct, tip.yPct);
                  if (pos) {
                    currentPenTarget = pos;
                    // Frame the entire figure section cleanly so it never clips top or bottom
                    activeFocusY = figureSection
                      ? figureSection.offsetTop + figureSection.offsetHeight * 0.45
                      : pos.y;
                  }
                }
              });
            } else if (seg.type === "construct") {
              const count = b.constructNodes.length;
              b.constructNodes.forEach((cn, cIdx) => {
                if (!cn) return;
                const cStart = cIdx / count;
                const cEnd = (cIdx + 1) / count;
                const cP = Math.max(0, Math.min(1, (segP - cStart) / Math.max(0.001, cEnd - cStart)));
                const tip = cn.update(cP);
                if (isBeatActive && cP > 0 && cP < 1 && tip) {
                  const pos = getConstructionTrackPos(tip.xSvg, tip.ySvg);
                  if (pos) {
                    currentPenTarget = pos;
                    activeFocusY = constructionSection
                      ? constructionSection.offsetTop + constructionSection.offsetHeight * 0.45
                      : pos.y;
                  }
                }
              });
            } else if (seg.type === "line") {
              const ln = b.lineNodes[seg.lIdx];
              const chars = Math.ceil(ln.fullText.length * segP);
              if (ln.lastRenderedLen !== chars) {
                setHandwrittenContent(ln.span, ln.fullText.slice(0, chars));
                ln.lastRenderedLen = chars;
              }
              if (isBeatActive && segP > 0 && segP < 1) {
                const pos = getInlineEndPos(ln.span);
                if (pos) {
                  currentPenTarget = pos;
                  activeFocusY = pos.y;
                }
              }
            }
          }

          // Box final answer cleanly once its text finishes writing
          if (b.answerContainer) {
            if (progress >= 0.92) {
              b.answerContainer.classList.add("boxed");
            } else {
              b.answerContainer.classList.remove("boxed");
            }
          }

          if (isBeatActive && !currentPenTarget) {
            // Beat is in natural breathing pause — keep camera focused gently on this beat block, question card, or figure
            if ((hasQhl || b.beat.kind === "question") && !hasLines && questionCard) {
              activeFocusY = questionCard.offsetTop + questionCard.offsetHeight * 0.45;
            } else if (hasAnnots && !hasLines && figureSection) {
              activeFocusY = figureSection.offsetTop + figureSection.offsetHeight * 0.45;
            } else if (hasConstruct && !hasLines && constructionSection) {
              activeFocusY = constructionSection.offsetTop + constructionSection.offsetHeight * 0.45;
            } else if (b.block && b.block.parentNode) {
              activeFocusY = b.block.offsetTop + b.block.offsetHeight * 0.5;
            } else if (plan.hasCroppedImage && figureSection) {
              activeFocusY = figureSection.offsetTop + figureSection.offsetHeight * 0.45;
            }
          }
        }

        if (stepIndicator) {
          stepIndicator.textContent =
            elapsedMs >= totalDurationMs - 400 ? "Solution Complete" : activeStepLabel;
        }

        updateCameraTarget(activeFocusY);

        if (currentPenTarget) {
          // Natural cursive pen-stroke oscillation (smooth glide when highlighting, cursive vertical bobbing when writing)
          const strokeWiggleY = isHighlightingNow
            ? Math.sin(elapsedMs * 0.018) * 1.1
            : Math.sin(elapsedMs * 0.044) * 4.4 + Math.sin(elapsedMs * 0.019) * 1.8;
          const strokeWiggleX = isHighlightingNow ? 0 : Math.cos(elapsedMs * 0.023) * 1.4;
          penX += (currentPenTarget.x + strokeWiggleX - penX) * 0.38;
          penY += (currentPenTarget.y + strokeWiggleY - penY) * 0.38;
          penVisible = true;
        } else {
          penVisible = false;
        }

        cameraY += (targetCameraY - cameraY) * 0.1;
        if (paperTrack) {
          paperTrack.style.transform = "translate3d(0, " + (-cameraY).toFixed(2) + "px, 0)";
        }
        if (penActor) {
          penActor.classList.toggle("active", penVisible);
          penActor.classList.toggle("highlighting", penVisible && isHighlightingNow);
          penActor.style.transform = "translate3d(" + penX.toFixed(1) + "px, " + penY.toFixed(1) + "px, 0)";
        }

        // Smooth 450ms warm-paper crossfade veil at clip entry & exit
        const veilEl = document.getElementById("paper-crossfade-veil");
        if (veilEl) {
          const FADE_MS = 450;
          let vOp = 0;
          if (elapsedMs < FADE_MS) {
            const pIn = Math.max(0, Math.min(1, elapsedMs / FADE_MS));
            vOp = 0.94 * (1 - (1 - Math.pow(1 - pIn, 3)));
          } else if (totalDurationMs > 1800 && elapsedMs > totalDurationMs - FADE_MS) {
            const pOut = Math.max(0, Math.min(1, (elapsedMs - (totalDurationMs - FADE_MS)) / FADE_MS));
            vOp = 0.94 * pOut * pOut;
          }
          veilEl.style.opacity = vOp > 0.004 ? vOp.toFixed(3) : "0";
        }
      }

      // Expose deterministic seek hook + total duration for optional frame-accurate capture
      window.__PAPER_TOTAL_DURATION_MS__ = totalDurationMs;
      window.__PAPER_SEEK_MS__ = function (ms) {
        renderAtTime(ms);
        // Snap camera smoothly when seeking directly
        cameraY = targetCameraY;
        if (paperTrack) {
          paperTrack.style.transform = "translate3d(0, " + (-cameraY).toFixed(2) + "px, 0)";
        }
      };

      const startedAt = performance.now();
      function tick(now) {
        const elapsed = now - startedAt;
        renderAtTime(elapsed);
        if (elapsed < totalDurationMs + 1200) {
          requestAnimationFrame(tick);
        } else if (penActor) {
          penActor.classList.remove("active");
        }
      }
      requestAnimationFrame(tick);
    })();
  </script>
</body>
</html>
`;
}
