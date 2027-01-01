/**
 * Direct-on-PDF Paper Tutor HTML5 Engine Compiler (iPad / GoodNotes Style)
 * Renders the authentic high-resolution uploaded exam PDF page as the live canvas and
 * animates real handwriting, diagram markings, compass constructions, and math-calibrated
 * graph plots directly inside the paper's white spaces, tables, grids, and dotted answer lines.
 * Locked 1:1 to spoken audio via window.__BEAT_DURATIONS_MS__.
 */

export interface DirectPdfHandwritingZone {
  /** Left anchor (or right anchor in RTL) in 0..100% of PDF page width */
  x: number;
  /** Top baseline anchor in 0..100% of PDF page height */
  y: number;
  /** Max width in 0..100% of PDF page width before wrapping */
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
      tone?: "blue" | "red" | "green" | "pencil";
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
  /** Exact [x_pct, y_pct] (0..100) of the grid origin (x_min, y_min) on the PDF page */
  origin_pct: [number, number];
  /** Exact [x_pct, y_pct] (0..100) of the grid top-right (x_max, y_max) on the PDF page */
  top_right_pct: [number, number];
  x_min: number;
  x_max: number;
  y_min: number;
  y_max: number;
  /** Mathematical (x, y) coordinates to plot cleanly onto the printed grid */
  points: Array<[number, number]>;
  connect?: "smooth" | "straight" | "none";
  tone?: "blue" | "red" | "green" | "pencil";
  /** Optional dashed guide segments in mathematical (x, y) coordinates */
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
  /** Vertical page focus (0..100%) for smooth downward camera panning */
  focus_y_pct: number;
  /** Optional explicit routing: 'overflow' forces a clean continuation sheet */
  sheet?: "pdf" | "overflow";
  handwriting_zones?: DirectPdfHandwritingZone[];
  annotations?: DirectPdfAnnotation[];
  grid_plot?: DirectPdfGridPlot;
}

export interface BuildDirectPdfPaperHtmlOptions {
  paperTitle: string;
  questionNumber: string;
  questionTitle: string;
  pageNumber: number;
  pageImageDataUrl: string;
  questionBox?: [number, number, number, number]; // [ymin, xmin, ymax, xmax] 0..1000
  penStyle: "stylus" | "hand_pen" | "none";
  paperStyle?: "lined_paper" | "whiteboard" | "chalkboard" | null;
  cameraMode: "zoomed_question" | "full_page";
  aspectRatio: "16:9" | "9:16" | "1:1" | "4:5";
  isRtl: boolean;
  beats: DirectPdfBeat[];
}

export interface DirectPdfOverflowPlan {
  /** 0 = original PDF page; 1, 2, ... = Clean Paper continuation sheets */
  beatSheetIndex: number[];
  overflowSheetCount: number;
}

/**
 * Deterministically routes long multi-part derivations onto Clean Paper continuation
 * sheets whenever handwriting exceeds the available blank working space on the PDF page.
 */
export function computeDirectPdfOverflowPlan(
  beats: DirectPdfBeat[],
  questionBox?: [number, number, number, number]
): DirectPdfOverflowPlan {
  const MAX_PDF_LINES = 6;
  const MAX_OVERFLOW_LINES_PER_SHEET = 7;
  const maxSafePdfY = questionBox
    ? Math.min(91, Math.max(58, questionBox[2] / 10 + 6))
    : 89;

  let pdfLinesUsed = 0;
  let overflowActive = false;
  let currentOverflowSheet = 0;
  let currentOverflowLines = 0;

  const beatSheetIndex = beats.map((beat, idx) => {
    const zones = Array.isArray(beat.handwriting_zones) ? beat.handwriting_zones : [];
    const hasVisualOnPdf =
      (Array.isArray(beat.annotations) && beat.annotations.length > 0) ||
      Boolean(beat.grid_plot && beat.grid_plot.points?.length);

    if (!overflowActive) {
      const explicitOverflow = beat.sheet === "overflow";
      const spillsBottom = zones.some((z) => Number(z.y) > maxSafePdfY);
      const exceedsPdfCapacity =
        idx > 0 &&
        !hasVisualOnPdf &&
        zones.length > 0 &&
        (pdfLinesUsed >= MAX_PDF_LINES ||
          (pdfLinesUsed + zones.length > MAX_PDF_LINES + 1 && pdfLinesUsed >= 4) ||
          (spillsBottom && pdfLinesUsed >= 3));

      if (explicitOverflow || exceedsPdfCapacity) {
        overflowActive = true;
        currentOverflowSheet = 1;
        currentOverflowLines = 0;
      } else {
        pdfLinesUsed += zones.length;
        return 0;
      }
    }

    // Already on overflow continuation sheets
    const lineCount = Math.max(1, zones.length);
    if (
      currentOverflowLines > 0 &&
      currentOverflowLines + lineCount > MAX_OVERFLOW_LINES_PER_SHEET
    ) {
      currentOverflowSheet += 1;
      currentOverflowLines = 0;
    }
    currentOverflowLines += lineCount;
    return currentOverflowSheet;
  });

  return {
    beatSheetIndex,
    overflowSheetCount: currentOverflowSheet,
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
    if (trimmed.length <= 2_100_000) {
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
  return Math.max(2500, Math.min(18000, baseMs));
}

export function buildDirectPdfPaperHtml(opts: BuildDirectPdfPaperHtmlOptions): string {
  const safePageImg = sanitizeImageDataUrl(opts.pageImageDataUrl);
  const initialFocusPct = opts.questionBox
    ? Math.max(5, Math.min(88, Math.round((opts.questionBox[0] + Math.min(opts.questionBox[2], opts.questionBox[0] + 240)) / 20)))
    : Math.max(8, Math.min(85, opts.beats[0]?.focus_y_pct ?? 18));

  const fallbackDurationsMs = opts.beats.map(estimateBeatDurationMs);

  const penSvg =
    opts.penStyle === "none"
      ? ""
      : opts.penStyle === "hand_pen"
        ? `<svg width="112" height="112" viewBox="0 0 112 112" fill="none" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;filter:drop-shadow(3px 6px 5px rgba(15,23,42,0.30));">
          <!-- Nib tip anchored at (4, 4) -->
          <path d="M4 4 L15 9 L9 15 Z" fill="#1E293B"/>
          <circle cx="4" cy="4" r="1.7" fill="#15327A"/>
          <!-- Pen barrel -->
          <path d="M11 11 L64 64 L73 55 L20 2 Z" fill="#1E40AF" stroke="#0F172A" stroke-width="1.3" stroke-linejoin="round"/>
          <path d="M15 15 L23 7 L27 11 L19 19 Z" fill="#E2E8F0"/>
          <path d="M53 53 L64 64 L73 55 L62 44 Z" fill="#F59E0B"/>
          <!-- Stylized hand fingers gripping pen -->
          <path d="M42 29 C54 22 72 26 83 38 C95 51 98 70 86 82 C75 93 57 90 45 78 C36 68 33 56 36 47 C43 44 51 48 56 54 C60 58 67 54 65 48 C62 41 51 35 42 29 Z" fill="#F1C29B" stroke="#9A6B4C" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M29 36 C36 31 46 34 52 40 C56 44 55 51 49 52 C42 53 33 49 27 43 C25 40 26 38 29 36 Z" fill="#F7D0B0" stroke="#9A6B4C" stroke-width="1.4"/>
          <path d="M44 63 C50 61 58 64 63 70" stroke="#C58B65" stroke-width="1.6" stroke-linecap="round"/>
        </svg>`
        : `<svg width="96" height="96" viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;filter:drop-shadow(2px 5px 4px rgba(15,23,42,0.28));">
          <!-- Stylus tip anchored at (4, 4) -->
          <path d="M4 4 L15 8 L8 15 Z" fill="#0F172A"/>
          <circle cx="4" cy="4" r="1.7" fill="#15327A"/>
          <path d="M10 10 L70 70 L79 61 L19 1 Z" fill="#F8FAFC" stroke="#334155" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M19 19 L27 11 L32 16 L24 24 Z" fill="#3B82F6"/>
          <path d="M62 62 L70 70 L79 61 L71 53 Z" fill="#FF6B00"/>
        </svg>`;

  const dirAttr = opts.isRtl ? "rtl" : "ltr";
  const fontFamily = opts.isRtl
    ? "'Amiri', 'Noto Naskh Arabic', 'Kalam', Georgia, serif"
    : "'Caveat', 'Kalam', 'Patrick Hand', 'Segoe Print', 'Comic Sans MS', cursive";

  const overflowPlan = computeDirectPdfOverflowPlan(opts.beats, opts.questionBox);

  const payload = {
    beats: opts.beats,
    beatSheetIndex: overflowPlan.beatSheetIndex,
    overflowSheetCount: overflowPlan.overflowSheetCount,
    fallbackDurationsMs,
    cameraMode: opts.cameraMode,
    isRtl: opts.isRtl,
    initialFocusPct,
    questionBox: opts.questionBox ?? null,
    aspectRatio: opts.aspectRatio,
    questionNumber: opts.questionNumber,
    questionTitle: opts.questionTitle,
    pageNumber: opts.pageNumber,
    paperStyle: opts.paperStyle || "lined_paper",
  };

  const overflowPalette =
    opts.paperStyle === "chalkboard"
      ? {
          bg: "#0F172A",
          line: "rgba(148,163,184,0.16)",
          margin: "rgba(56,189,248,0.28)",
          ink: "#F8FAFC",
          headerBg: "#1E293B",
          headerBorder: "#334155",
          sub: "#94A3B8",
        }
      : opts.paperStyle === "whiteboard"
        ? {
            bg: "#FFFFFF",
            line: "rgba(148,163,184,0.16)",
            margin: "rgba(203,213,225,0.45)",
            ink: "#0F172A",
            headerBg: "#F8FAFC",
            headerBorder: "#E2E8F0",
            sub: "#475569",
          }
        : {
            bg: "#FDFBF7",
            line: "rgba(148,163,184,0.34)",
            margin: "rgba(248,113,113,0.45)",
            ink: "#15327A",
            headerBg: "#EFF6FF",
            headerBorder: "#BFDBFE",
            sub: "#475569",
          };

  const deskBackground =
    opts.paperStyle === "whiteboard"
      ? "radial-gradient(circle at 50% 15%, #ffffff 0%, #e2e8f0 88%)"
      : opts.paperStyle === "lined_paper"
        ? "radial-gradient(circle at 50% 15%, #f5efe3 0%, #dfd5c3 88%)"
        : "radial-gradient(circle at 50% 15%, #1e293b 0%, #0b1120 82%)";
  const sheetShadow =
    opts.paperStyle === "chalkboard" || !opts.paperStyle
      ? "0 22px 60px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.12)"
      : "0 18px 46px rgba(15, 23, 42, 0.18), 0 0 0 1px rgba(15, 23, 42, 0.10)";

  return `<!DOCTYPE html>
<html lang="${opts.isRtl ? "ar" : "en"}" dir="${dirAttr}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(opts.questionNumber)} — ${escapeHtml(opts.paperTitle)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: ${deskBackground};
      font-family: ${fontFamily};
      -webkit-font-smoothing: antialiased;
      user-select: none;
    }

    #viewport {
      position: relative;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      display: flex;
      justify-content: center;
      align-items: ${opts.cameraMode === "full_page" ? "center" : "flex-start"};
    }

    #camera-stage {
      position: relative;
      will-change: transform;
      transform: translate3d(0, 0, 0);
      padding: ${opts.cameraMode === "full_page" ? "2.4vh 2vw" : "3vh 0 26vh 0"};
      display: flex;
      justify-content: center;
      width: 100%;
    }

    #pdf-sheet {
      position: relative;
      background: #ffffff;
      border-radius: 6px;
      box-shadow: ${sheetShadow};
      overflow: hidden;
      line-height: 0;
      ${
        opts.cameraMode === "full_page"
          ? `height: 93vh; width: auto; max-width: 96vw;`
          : opts.aspectRatio === "9:16"
            ? `width: 96vw; max-width: 980px;`
            : opts.aspectRatio === "1:1"
              ? `width: 95vw; max-width: 1020px;`
              : `width: min(92vw, 1140px);`
      }
    }

    #pdf-page-img {
      display: block;
      ${
        opts.cameraMode === "full_page"
          ? `height: 100%; width: auto; max-width: 100%; object-fit: contain;`
          : `width: 100%; height: auto;`
      }
      pointer-events: none;
    }

    #ink-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      overflow: visible;
    }

    #handwriting-layer {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      overflow: visible;
      line-height: 1.24;
    }

    .hw-zone {
      position: absolute;
      font-family: ${fontFamily};
      font-weight: 600;
      letter-spacing: ${opts.isRtl ? "0" : "0.01em"};
      white-space: pre-wrap;
      word-break: break-word;
      opacity: 0;
      will-change: clip-path, opacity;
      text-shadow: 0 0 0.6px currentColor;
    }

    .hw-zone.has-box {
      padding: 0.22em 0.52em;
      border-radius: 0.34em;
      border: 2.2px solid currentColor;
      background: rgba(236, 253, 245, 0.72);
    }

    .hw-underline {
      display: block;
      height: 2.2px;
      margin-top: 2px;
      border-radius: 2px;
      background: currentColor;
      transform-origin: ${opts.isRtl ? "right center" : "left center"};
      transform: scaleX(0);
    }

    #writing-pen {
      position: absolute;
      left: 0;
      top: 0;
      width: 112px;
      height: 112px;
      pointer-events: none;
      z-index: 40;
      opacity: 0;
      will-change: transform, opacity;
      transform-origin: 4px 4px;
    }

    #compass-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 35;
      overflow: visible;
    }

    .page-pill {
      position: fixed;
      top: 12px;
      ${opts.isRtl ? "right: 14px;" : "left: 14px;"}
      z-index: 50;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 11px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.02em;
      backdrop-filter: blur(6px);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
    }
    .page-pill .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #FF6B00;
    }
    .page-pill .sub {
      color: #94a3b8;
      font-weight: 500;
    }

    /* Automatic Clean Paper Overflow Continuation Stage */
    #overflow-stage {
      position: fixed;
      inset: 0;
      z-index: 45;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 4.5vh 3.5vw;
      background: ${deskBackground};
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.28s ease;
    }
    #overflow-stage.active {
      opacity: 1;
    }
    .overflow-sheet {
      position: relative;
      width: min(92vw, 1080px);
      height: min(88vh, 920px);
      border-radius: 10px;
      background-color: ${overflowPalette.bg};
      background-image: repeating-linear-gradient(
        to bottom,
        transparent 0px,
        transparent 46px,
        ${overflowPalette.line} 46px,
        ${overflowPalette.line} 47px
      );
      box-shadow: ${sheetShadow};
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .overflow-sheet::before {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      ${opts.isRtl ? "right: 64px;" : "left: 64px;"}
      width: 2px;
      background: ${overflowPalette.margin};
      pointer-events: none;
    }
    .overflow-header {
      position: relative;
      z-index: 2;
      padding: 16px 28px 14px ${opts.isRtl ? "28px" : "84px"};
      ${opts.isRtl ? "padding-right: 84px;" : ""}
      background: ${overflowPalette.headerBg};
      border-bottom: 1.5px solid ${overflowPalette.headerBorder};
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .overflow-title {
      font-size: clamp(15px, 2.1vmin, 22px);
      font-weight: 700;
      color: ${opts.paperStyle === "chalkboard" ? "#F8FAFC" : "#0F172A"};
    }
    .overflow-badge {
      font-size: clamp(12px, 1.5vmin, 15px);
      font-weight: 600;
      color: ${overflowPalette.sub};
      white-space: nowrap;
    }
    .overflow-lines {
      position: relative;
      z-index: 2;
      flex: 1;
      padding: 24px 36px 24px ${opts.isRtl ? "36px" : "88px"};
      ${opts.isRtl ? "padding-right: 88px;" : ""}
      display: flex;
      flex-direction: column;
      gap: clamp(14px, 2.2vh, 24px);
    }
    .ov-line {
      font-family: ${fontFamily};
      font-size: clamp(22px, 3.2vmin, 34px);
      font-weight: 600;
      line-height: 1.28;
      opacity: 0;
      will-change: clip-path, opacity;
      align-self: ${opts.isRtl ? "flex-end" : "flex-start"};
      max-width: 100%;
    }
    .ov-line.has-box {
      padding: 0.24em 0.6em;
      border-radius: 0.36em;
      border: 2.5px solid currentColor;
      background: ${opts.paperStyle === "chalkboard" ? "rgba(16, 185, 129, 0.16)" : "rgba(236, 253, 245, 0.84)"};
    }
  </style>
</head>
<body>
  <div class="page-pill">
    <span class="dot"></span>
    <span>${escapeHtml(opts.questionNumber)}</span>
    <span class="sub" id="page-pill-sub">Page ${opts.pageNumber}</span>
  </div>

  <div id="viewport">
    <div id="camera-stage">
      <div id="pdf-sheet">
        <img id="pdf-page-img" src="${safePageImg}" alt="Exam paper page ${opts.pageNumber}" />
        <svg id="ink-svg" viewBox="0 0 1000 1414" preserveAspectRatio="none"></svg>
        <svg id="compass-svg" viewBox="0 0 1000 1414" preserveAspectRatio="none"></svg>
        <div id="handwriting-layer"></div>
        <div id="writing-pen">${penSvg}</div>
      </div>
    </div>
  </div>

  <div id="overflow-stage" aria-hidden="true"></div>

  <script>
    (function () {
      const DATA = ${safeJsonForScriptTag(payload)};
      const TONES =
        DATA.paperStyle === "chalkboard"
          ? {
              blue: "#38BDF8",
              red: "#F87171",
              green: "#34D399",
              pencil: "#E2E8F0",
            }
          : {
              blue: "#15327A",
              red: "#C81E1E",
              green: "#047857",
              pencil: "#374151",
            };

      const viewport = document.getElementById("viewport");
      const cameraStage = document.getElementById("camera-stage");
      const pdfSheet = document.getElementById("pdf-sheet");
      const pdfImg = document.getElementById("pdf-page-img");
      const inkSvg = document.getElementById("ink-svg");
      const compassSvg = document.getElementById("compass-svg");
      const hwLayer = document.getElementById("handwriting-layer");
      const penEl = document.getElementById("writing-pen");
      const overflowStage = document.getElementById("overflow-stage");
      const pagePillSub = document.getElementById("page-pill-sub");
      const overflowSheetEls = {};

      const SVG_NS = "http://www.w3.org/2000/svg";
      let vbH = 1414;

      function syncViewBox() {
        const nw = pdfImg.naturalWidth || 1000;
        const nh = pdfImg.naturalHeight || 1414;
        vbH = Math.max(400, Math.round(1000 * (nh / Math.max(1, nw))));
        inkSvg.setAttribute("viewBox", "0 0 1000 " + vbH);
        compassSvg.setAttribute("viewBox", "0 0 1000 " + vbH);
      }

      function pctToSvg(xPct, yPct) {
        return {
          x: (xPct / 100) * 1000,
          y: (yPct / 100) * vbH,
        };
      }

      function createSvgEl(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        if (attrs) {
          for (const k in attrs) el.setAttribute(k, String(attrs[k]));
        }
        return el;
      }

      function degToRad(d) {
        return (d * Math.PI) / 180;
      }

      function buildArcPath(cx, cy, r, startDeg, endDeg) {
        let s = startDeg;
        let e = endDeg;
        if (Math.abs(e - s) < 1) e = s + 45;
        const x1 = cx + r * Math.cos(degToRad(s));
        const y1 = cy + r * Math.sin(degToRad(s));
        const x2 = cx + r * Math.cos(degToRad(e));
        const y2 = cy + r * Math.sin(degToRad(e));
        const largeArc = Math.abs(e - s) > 180 ? 1 : 0;
        const sweep = e >= s ? 1 : 0;
        return "M " + x1.toFixed(1) + " " + y1.toFixed(1) +
               " A " + r.toFixed(1) + " " + r.toFixed(1) + " 0 " + largeArc + " " + sweep + " " +
               x2.toFixed(1) + " " + y2.toFixed(1);
      }

      // Smooth Catmull-Rom to cubic Bezier path through points [[x, y], ...]
      function buildSmoothPath(pts) {
        if (!pts || pts.length === 0) return "";
        if (pts.length === 1) return "M " + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
        if (pts.length === 2) {
          return "M " + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1) +
                 " L " + pts[1][0].toFixed(1) + " " + pts[1][1].toFixed(1);
        }
        let d = "M " + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[Math.max(0, i - 1)];
          const p1 = pts[i];
          const p2 = pts[i + 1];
          const p3 = pts[Math.min(pts.length - 1, i + 2)];
          const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
          const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
          const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
          const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
          d += " C " + cp1x.toFixed(1) + " " + cp1y.toFixed(1) + ", " +
               cp2x.toFixed(1) + " " + cp2y.toFixed(1) + ", " +
               p2[0].toFixed(1) + " " + p2[1].toFixed(1);
        }
        return d;
      }

      function addStrokeItem(items, pathEl, meta) {
        if (meta && meta.prepend && inkSvg.firstChild) {
          inkSvg.insertBefore(pathEl, inkSvg.firstChild);
        } else {
          inkSvg.appendChild(pathEl);
        }
        let len = 120;
        try {
          len = Math.max(8, pathEl.getTotalLength());
        } catch (_) {}
        pathEl.style.strokeDasharray = String(len);
        pathEl.style.strokeDashoffset = String(len);
        pathEl.style.opacity = "0";
        items.push({
          kind: "stroke",
          el: pathEl,
          len,
          labelEl: meta && meta.labelEl ? meta.labelEl : null,
          compass: meta && meta.compass ? meta.compass : null,
          yPct: meta && typeof meta.yPct === "number" ? meta.yPct : 50,
          weight: Math.max(0.6, Math.min(2.6, len / 180)),
        });
      }

      function createSvgLabel(x, y, text, color) {
        const t = createSvgEl("text", {
          x: x.toFixed(1),
          y: y.toFixed(1),
          fill: color,
          "font-size": "24",
          "font-weight": "700",
          "font-family": "${opts.isRtl ? "Amiri, Noto Naskh Arabic, serif" : "Caveat, Kalam, Patrick Hand, cursive"}",
          "paint-order": "stroke",
          stroke: "rgba(255,255,255,0.9)",
          "stroke-width": "5",
          "stroke-linejoin": "round",
        });
        t.textContent = text;
        t.style.opacity = "0";
        inkSvg.appendChild(t);
        return t;
      }

      // Build all visual elements per beat
      let beatPlans = [];
      let totalDurationMs = 1000;
      let built = false;

      function buildSceneElements() {
        if (built) return;
        built = true;
        syncViewBox();

        const rawDurs = Array.isArray(window.__BEAT_DURATIONS_MS__) &&
          window.__BEAT_DURATIONS_MS__.length === DATA.beats.length
          ? window.__BEAT_DURATIONS_MS__
          : DATA.fallbackDurationsMs;

        // Track placed handwriting lines to prevent accidental vertical collisions
        const placedLines = [];
        let cursorMs = 0;

        const ensureOverflowSheet = (sheetIdx) => {
          if (overflowSheetEls[sheetIdx]) return overflowSheetEls[sheetIdx];
          const sheetEl = document.createElement("div");
          sheetEl.className = "overflow-sheet";
          sheetEl.style.display = "none";

          const header = document.createElement("div");
          header.className = "overflow-header";

          const titleEl = document.createElement("div");
          titleEl.className = "overflow-title";
          titleEl.textContent = DATA.questionNumber + " — " + DATA.questionTitle;

          const badgeEl = document.createElement("div");
          badgeEl.className = "overflow-badge";
          badgeEl.textContent =
            "Continuation Sheet " + sheetIdx + " of " + Math.max(1, DATA.overflowSheetCount);

          header.appendChild(titleEl);
          header.appendChild(badgeEl);

          const linesEl = document.createElement("div");
          linesEl.className = "overflow-lines";

          sheetEl.appendChild(header);
          sheetEl.appendChild(linesEl);
          overflowStage.appendChild(sheetEl);
          overflowSheetEls[sheetIdx] = { sheetEl, linesEl };
          return overflowSheetEls[sheetIdx];
        };

        beatPlans = DATA.beats.map((beat, bIdx) => {
          const durMs = Math.max(1100, Number(rawDurs[bIdx]) || DATA.fallbackDurationsMs[bIdx] || 3500);
          const startMs = cursorMs;
          const endMs = cursorMs + durMs;
          cursorMs = endMs;
          const sheetIdx = Array.isArray(DATA.beatSheetIndex) ? (DATA.beatSheetIndex[bIdx] || 0) : 0;

          const items = [];

          // If this beat overflows onto a Clean Paper continuation sheet, render legible flow lines there
          if (sheetIdx > 0) {
            const ov = ensureOverflowSheet(sheetIdx);
            const zones = Array.isArray(beat.handwriting_zones) && beat.handwriting_zones.length > 0
              ? beat.handwriting_zones
              : [{ text: beat.spoken_narration || "", tone: beat.kind === "answer" ? "green" : "blue", box: beat.kind === "answer" }];

            zones.forEach((zone) => {
              if (!zone || !zone.text) return;
              const color = TONES[zone.tone || (beat.kind === "answer" ? "green" : "blue")] || TONES.blue;
              const el = document.createElement("div");
              el.className = "ov-line" + (zone.box || beat.kind === "answer" ? " has-box" : "");
              el.style.color = color;
              const span = document.createElement("span");
              span.textContent = zone.text;
              el.appendChild(span);
              let underlineEl = null;
              if (zone.underline) {
                underlineEl = document.createElement("span");
                underlineEl.className = "hw-underline";
                el.appendChild(underlineEl);
              }
              ov.linesEl.appendChild(el);
              items.push({
                kind: "overflow_text",
                el,
                underlineEl,
                weight: Math.max(0.8, Math.min(3.2, (zone.text.length || 12) / 22)),
              });
            });

            const totalW = items.reduce((acc, it) => acc + it.weight, 0) || 1;
            let accW = 0;
            const scheduled = items.map((it) => {
              const t0 = (accW / totalW) * 0.88;
              accW += it.weight;
              const t1 = (accW / totalW) * 0.88;
              return { ...it, t0, t1 };
            });

            return {
              startMs,
              endMs,
              durMs,
              sheetIdx,
              focusYPct: DATA.initialFocusPct,
              items: scheduled,
            };
          }

          // 1. Calibrated Grid Plot (precision plotting on printed exam grids)
          if (beat.grid_plot && Array.isArray(beat.grid_plot.points) && beat.grid_plot.points.length > 0) {
            const gp = beat.grid_plot;
            const color = TONES[gp.tone || "blue"] || TONES.blue;
            const ox = gp.origin_pct[0];
            const oy = gp.origin_pct[1];
            const tx = gp.top_right_pct[0];
            const ty = gp.top_right_pct[1];
            const dx = Math.max(0.0001, gp.x_max - gp.x_min);
            const dy = Math.max(0.0001, gp.y_max - gp.y_min);

            const mapMathToSvg = (mx, my) => {
              const px = ox + ((mx - gp.x_min) / dx) * (tx - ox);
              const py = oy + ((my - gp.y_min) / dy) * (ty - oy);
              const pt = pctToSvg(px, py);
              return [pt.x, pt.y, py];
            };

            const svgPts = gp.points.map((p) => mapMathToSvg(p[0], p[1]));

            // Plot crisp X marks for each point
            svgPts.forEach(([sx, sy, py]) => {
              const r = 7.5;
              const d = "M " + (sx - r).toFixed(1) + " " + (sy - r).toFixed(1) +
                        " L " + (sx + r).toFixed(1) + " " + (sy + r).toFixed(1) +
                        " M " + (sx + r).toFixed(1) + " " + (sy - r).toFixed(1) +
                        " L " + (sx - r).toFixed(1) + " " + (sy + r).toFixed(1);
              const pEl = createSvgEl("path", {
                d,
                fill: "none",
                stroke: color,
                "stroke-width": "3.2",
                "stroke-linecap": "round",
              });
              addStrokeItem(items, pEl, { yPct: py });
            });

            // Connect points with smooth curve or straight segments
            if (gp.connect !== "none" && svgPts.length >= 2) {
              const pts2 = svgPts.map(([sx, sy]) => [sx, sy]);
              const pathD = gp.connect === "straight"
                ? pts2.map((pt, idx) => (idx === 0 ? "M " : "L ") + pt[0].toFixed(1) + " " + pt[1].toFixed(1)).join(" ")
                : buildSmoothPath(pts2);
              const curveEl = createSvgEl("path", {
                d: pathD,
                fill: "none",
                stroke: color,
                "stroke-width": "3.4",
                "stroke-linecap": "round",
                "stroke-linejoin": "round",
              });
              addStrokeItem(items, curveEl, { yPct: (oy + ty) / 2 });
            }

            // Optional dashed reading guides (e.g., median / quartile lines)
            if (Array.isArray(gp.guides)) {
              gp.guides.forEach((g) => {
                const gColor = TONES[g.tone || "red"] || TONES.red;
                const [x1, y1, py1] = mapMathToSvg(g.from[0], g.from[1]);
                const [x2, y2] = mapMathToSvg(g.to[0], g.to[1]);
                const gEl = createSvgEl("path", {
                  d: "M " + x1.toFixed(1) + " " + y1.toFixed(1) + " L " + x2.toFixed(1) + " " + y2.toFixed(1),
                  fill: "none",
                  stroke: gColor,
                  "stroke-width": "2.6",
                  "stroke-dasharray": "9 6",
                  "stroke-linecap": "round",
                });
                const lbl = g.label ? createSvgLabel((x1 + x2) / 2 + 8, (y1 + y2) / 2 - 8, g.label, gColor) : null;
                addStrokeItem(items, gEl, { yPct: py1, labelEl: lbl });
              });
            }
          }

          // 2. Direct Diagram / Figure & Question Highlighter Annotations
          const HL_TONES = {
            yellow: "rgba(253, 224, 71, 0.50)",
            green: "rgba(134, 239, 172, 0.44)",
            pink: "rgba(249, 168, 212, 0.44)",
            blue: "rgba(147, 197, 253, 0.42)",
          };
          if (Array.isArray(beat.annotations)) {
            beat.annotations.forEach((ann) => {
              const color = TONES[ann.tone || "red"] || TONES.red;
              if (ann.type === "highlighter") {
                const p1 = pctToSvg(ann.x1, ann.y1);
                const p2 = pctToSvg(ann.x2, ann.y2);
                const strokeW = Math.max(14, ((Number(ann.thickness) || 1.65) / 100) * vbH);
                const hlColor = HL_TONES[ann.tone || "yellow"] || HL_TONES.yellow;
                const el = createSvgEl("path", {
                  d: "M " + p1.x.toFixed(1) + " " + p1.y.toFixed(1) + " L " + p2.x.toFixed(1) + " " + p2.y.toFixed(1),
                  fill: "none",
                  stroke: hlColor,
                  "stroke-width": strokeW.toFixed(1),
                  "stroke-linecap": "round",
                });
                el.style.mixBlendMode = "multiply";
                addStrokeItem(items, el, { yPct: (ann.y1 + ann.y2) / 2, prepend: true });
              } else if (ann.type === "circle") {
                const c = pctToSvg(ann.cx, ann.cy);
                const r = Math.max(8, (ann.r / 100) * 1000);
                const d = "M " + (c.x - r).toFixed(1) + " " + c.y.toFixed(1) +
                          " A " + r.toFixed(1) + " " + r.toFixed(1) + " 0 1 0 " + (c.x + r).toFixed(1) + " " + c.y.toFixed(1) +
                          " A " + r.toFixed(1) + " " + r.toFixed(1) + " 0 1 0 " + (c.x - r).toFixed(1) + " " + c.y.toFixed(1);
                const el = createSvgEl("path", {
                  d,
                  fill: "none",
                  stroke: color,
                  "stroke-width": "3.2",
                  "stroke-linecap": "round",
                });
                const lbl = ann.label ? createSvgLabel(c.x + r + 8, c.y + 6, ann.label, color) : null;
                addStrokeItem(items, el, { yPct: ann.cy, labelEl: lbl });
              } else if (ann.type === "line" || ann.type === "dashed_line" || ann.type === "arrow") {
                const p1 = pctToSvg(ann.x1, ann.y1);
                const p2 = pctToSvg(ann.x2, ann.y2);
                let d = "M " + p1.x.toFixed(1) + " " + p1.y.toFixed(1) + " L " + p2.x.toFixed(1) + " " + p2.y.toFixed(1);
                if (ann.type === "arrow") {
                  const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
                  const head = 15;
                  const ax1 = p2.x - head * Math.cos(ang - 0.42);
                  const ay1 = p2.y - head * Math.sin(ang - 0.42);
                  const ax2 = p2.x - head * Math.cos(ang + 0.42);
                  const ay2 = p2.y - head * Math.sin(ang + 0.42);
                  d += " M " + ax1.toFixed(1) + " " + ay1.toFixed(1) +
                       " L " + p2.x.toFixed(1) + " " + p2.y.toFixed(1) +
                       " L " + ax2.toFixed(1) + " " + ay2.toFixed(1);
                }
                const attrs = {
                  d,
                  fill: "none",
                  stroke: color,
                  "stroke-width": "3.0",
                  "stroke-linecap": "round",
                  "stroke-linejoin": "round",
                };
                if (ann.type === "dashed_line") attrs["stroke-dasharray"] = "10 7";
                const el = createSvgEl("path", attrs);
                const lbl = ann.label ? createSvgLabel((p1.x + p2.x) / 2 + 8, (p1.y + p2.y) / 2 - 10, ann.label, color) : null;
                addStrokeItem(items, el, { yPct: (ann.y1 + ann.y2) / 2, labelEl: lbl });
              } else if (ann.type === "angle_arc" || ann.type === "compass_arc") {
                const c = pctToSvg(ann.cx, ann.cy);
                const r = Math.max(12, (ann.r / 100) * 1000);
                const d = buildArcPath(c.x, c.y, r, ann.start_deg, ann.end_deg);
                const el = createSvgEl("path", {
                  d,
                  fill: "none",
                  stroke: color,
                  "stroke-width": ann.type === "compass_arc" ? "2.6" : "3.0",
                  "stroke-linecap": "round",
                });
                const midDeg = (ann.start_deg + ann.end_deg) / 2;
                const lx = c.x + (r + 22) * Math.cos(degToRad(midDeg));
                const ly = c.y + (r + 22) * Math.sin(degToRad(midDeg));
                const lbl = ann.label ? createSvgLabel(lx, ly, ann.label, color) : null;
                addStrokeItem(items, el, {
                  yPct: ann.cy,
                  labelEl: lbl,
                  compass: ann.type === "compass_arc" ? { cx: c.x, cy: c.y } : null,
                });
              } else if (ann.type === "highlight_box") {
                const tl = pctToSvg(ann.x, ann.y);
                const w = (ann.w / 100) * 1000;
                const h = (ann.h / 100) * vbH;
                const d = "M " + tl.x.toFixed(1) + " " + tl.y.toFixed(1) +
                          " H " + (tl.x + w).toFixed(1) +
                          " V " + (tl.y + h).toFixed(1) +
                          " H " + tl.x.toFixed(1) + " Z";
                const el = createSvgEl("path", {
                  d,
                  fill: color === TONES.green ? "rgba(16,185,129,0.10)" : "rgba(250,204,21,0.16)",
                  stroke: color,
                  "stroke-width": "3.0",
                  "stroke-linejoin": "round",
                });
                addStrokeItem(items, el, { yPct: ann.y + ann.h / 2 });
              } else if (ann.type === "dot") {
                const p = pctToSvg(ann.x, ann.y);
                const r = 7;
                const d = ann.style === "circle"
                  ? "M " + (p.x - 5).toFixed(1) + " " + p.y.toFixed(1) + " A 5 5 0 1 0 " + (p.x + 5).toFixed(1) + " " + p.y.toFixed(1) + " A 5 5 0 1 0 " + (p.x - 5).toFixed(1) + " " + p.y.toFixed(1)
                  : "M " + (p.x - r).toFixed(1) + " " + (p.y - r).toFixed(1) + " L " + (p.x + r).toFixed(1) + " " + (p.y + r).toFixed(1) +
                    " M " + (p.x + r).toFixed(1) + " " + (p.y - r).toFixed(1) + " L " + (p.x - r).toFixed(1) + " " + (p.y + r).toFixed(1);
                const el = createSvgEl("path", {
                  d,
                  fill: ann.style === "circle" ? color : "none",
                  stroke: color,
                  "stroke-width": "3.2",
                  "stroke-linecap": "round",
                });
                const lbl = ann.label ? createSvgLabel(p.x + 12, p.y - 8, ann.label, color) : null;
                addStrokeItem(items, el, { yPct: ann.y, labelEl: lbl });
              } else if (ann.type === "curve" && Array.isArray(ann.points) && ann.points.length >= 2) {
                const pts = ann.points.map((pt) => {
                  const s = pctToSvg(pt[0], pt[1]);
                  return [s.x, s.y];
                });
                const el = createSvgEl("path", {
                  d: buildSmoothPath(pts),
                  fill: "none",
                  stroke: color,
                  "stroke-width": "3.4",
                  "stroke-linecap": "round",
                  "stroke-linejoin": "round",
                });
                addStrokeItem(items, el, { yPct: ann.points[Math.floor(ann.points.length / 2)][1] });
              } else if (ann.type === "checkmark") {
                const p = pctToSvg(ann.x, ann.y);
                const d = "M " + (p.x - 10).toFixed(1) + " " + p.y.toFixed(1) +
                          " L " + (p.x - 2).toFixed(1) + " " + (p.y + 10).toFixed(1) +
                          " L " + (p.x + 16).toFixed(1) + " " + (p.y - 12).toFixed(1);
                const el = createSvgEl("path", {
                  d,
                  fill: "none",
                  stroke: color,
                  "stroke-width": "4.0",
                  "stroke-linecap": "round",
                  "stroke-linejoin": "round",
                });
                addStrokeItem(items, el, { yPct: ann.y });
              }
            });
          }

          // 3. Handwritten Text Zones (directly inside PDF white spaces, tables, and dotted answer lines)
          if (Array.isArray(beat.handwriting_zones)) {
            beat.handwriting_zones.forEach((zone) => {
              const color = TONES[zone.tone || "blue"] || TONES.blue;
              let yPct = Math.max(2, Math.min(96, Number(zone.y) || 20));
              const xPct = Math.max(2, Math.min(94, Number(zone.x) || 10));
              const wPct = Math.max(12, Math.min(96 - xPct, Number(zone.width) || 76));

              // Gentle collision guard against previously placed lines in the same column
              for (const prev of placedLines) {
                if (Math.abs(prev.x - xPct) < 26 && Math.abs(prev.y - yPct) < 2.2) {
                  yPct = Math.min(96, prev.y + 2.65);
                }
              }
              placedLines.push({ x: xPct, y: yPct });

              const sizeFactor =
                zone.size === "lg" ? 0.0255 : zone.size === "sm" ? 0.0178 : zone.size === "xs" ? 0.0148 : 0.0215;

              const el = document.createElement("div");
              el.className = "hw-zone" + (zone.box ? " has-box" : "");
              el.style.left = xPct + "%";
              el.style.top = yPct + "%";
              el.style.maxWidth = wPct + "%";
              el.style.color = color;
              el.style.textAlign = zone.align || (DATA.isRtl ? "right" : "left");
              el.dataset.sizeFactor = String(sizeFactor);

              const span = document.createElement("span");
              span.textContent = zone.text;
              el.appendChild(span);

              let underlineEl = null;
              if (zone.underline) {
                underlineEl = document.createElement("span");
                underlineEl.className = "hw-underline";
                el.appendChild(underlineEl);
              }

              hwLayer.appendChild(el);
              items.push({
                kind: "text",
                el,
                underlineEl,
                xPct,
                yPct,
                weight: Math.max(0.7, Math.min(3.0, (zone.text.length || 8) / 22)),
              });
            });
          }

          // Compute normalized sub-timings inside this beat (use first 88% for smooth writing, 12% calm pause)
          const totalW = items.reduce((acc, it) => acc + it.weight, 0) || 1;
          let accW = 0;
          const scheduled = items.map((it) => {
            const t0 = (accW / totalW) * 0.88;
            accW += it.weight;
            const t1 = (accW / totalW) * 0.88;
            return { ...it, t0, t1 };
          });

          const focusYPct = typeof beat.focus_y_pct === "number"
            ? beat.focus_y_pct
            : scheduled[0]
              ? scheduled[0].yPct
              : DATA.initialFocusPct;

          return {
            startMs,
            endMs,
            durMs,
            sheetIdx: 0,
            focusYPct,
            items: scheduled,
          };
        });

        totalDurationMs = Math.max(1500, cursorMs);
        updateFontSizes();
      }

      function updateFontSizes() {
        const sheetW = pdfSheet.clientWidth || 1000;
        const nodes = hwLayer.querySelectorAll(".hw-zone");
        nodes.forEach((node) => {
          const f = Number(node.dataset.sizeFactor) || 0.0215;
          node.style.fontSize = Math.max(11, Math.round(sheetW * f)) + "px";
        });
      }

      // Compass visual helper (pivots from center to arc tip during compass_arc)
      const compassGroup = createSvgEl("g", { opacity: "0" });
      const leg1 = createSvgEl("line", { stroke: "#475569", "stroke-width": "3.2", "stroke-linecap": "round" });
      const leg2 = createSvgEl("line", { stroke: "#1E40AF", "stroke-width": "3.2", "stroke-linecap": "round" });
      const pivotDot = createSvgEl("circle", { r: "4.5", fill: "#0F172A" });
      const hingeDot = createSvgEl("circle", { r: "6.5", fill: "#94A3B8", stroke: "#334155", "stroke-width": "2" });
      compassGroup.appendChild(leg1);
      compassGroup.appendChild(leg2);
      compassGroup.appendChild(pivotDot);
      compassGroup.appendChild(hingeDot);
      compassSvg.appendChild(compassGroup);

      function showCompass(cx, cy, tx, ty) {
        const midX = (cx + tx) / 2;
        const midY = (cy + ty) / 2 - 82;
        leg1.setAttribute("x1", cx.toFixed(1));
        leg1.setAttribute("y1", cy.toFixed(1));
        leg1.setAttribute("x2", midX.toFixed(1));
        leg1.setAttribute("y2", midY.toFixed(1));
        leg2.setAttribute("x1", tx.toFixed(1));
        leg2.setAttribute("y1", ty.toFixed(1));
        leg2.setAttribute("x2", midX.toFixed(1));
        leg2.setAttribute("y2", midY.toFixed(1));
        pivotDot.setAttribute("cx", cx.toFixed(1));
        pivotDot.setAttribute("cy", cy.toFixed(1));
        hingeDot.setAttribute("cx", midX.toFixed(1));
        hingeDot.setAttribute("cy", midY.toFixed(1));
        compassGroup.setAttribute("opacity", "1");
      }

      function hideCompass() {
        compassGroup.setAttribute("opacity", "0");
      }

      let currentCamY = 0;
      let targetCamY = 0;
      let camInitialized = false;

      function computeDesiredCamY(focusYPct) {
        if (DATA.cameraMode === "full_page") return 0;
        const vh = viewport.clientHeight || 720;
        const sheetH = pdfSheet.clientHeight || 1400;
        const targetPx = (focusYPct / 100) * sheetH;
        // Keep active writing around 37% from top of viewport (well clear of bottom captions)
        const desired = targetPx - vh * 0.37;
        const maxScroll = Math.max(0, sheetH - vh + vh * 0.24);
        return Math.max(0, Math.min(maxScroll, desired));
      }

      function renderAtTime(elapsedMs, instantCam) {
        if (!built) buildSceneElements();
        updateFontSizes();

        const t = Math.max(0, Math.min(totalDurationMs, elapsedMs));
        const sheetW = pdfSheet.clientWidth || 1000;
        const sheetH = pdfSheet.clientHeight || 1414;

        let activePenX = null;
        let activePenY = null;
        let activeFocusY = DATA.initialFocusPct;
        let activeSheetIdx = 0;
        let compassActive = false;

        for (let b = 0; b < beatPlans.length; b++) {
          const bp = beatPlans[b];
          const beatP = t < bp.startMs ? 0 : t >= bp.endMs ? 1 : (t - bp.startMs) / bp.durMs;
          if (t >= bp.startMs && t <= bp.endMs) {
            activeFocusY = bp.focusYPct;
            activeSheetIdx = bp.sheetIdx || 0;
          } else if (t > bp.endMs && b === beatPlans.length - 1) {
            activeFocusY = bp.focusYPct;
            activeSheetIdx = bp.sheetIdx || 0;
          }

          for (let j = 0; j < bp.items.length; j++) {
            const it = bp.items[j];
            const itemP =
              beatP <= it.t0
                ? 0
                : beatP >= it.t1
                  ? 1
                  : (beatP - it.t0) / Math.max(0.001, it.t1 - it.t0);

            if (it.kind === "overflow_text") {
              if (itemP <= 0) {
                it.el.style.opacity = "0";
                it.el.style.clipPath = DATA.isRtl ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)";
                if (it.underlineEl) it.underlineEl.style.transform = "scaleX(0)";
              } else {
                const revealP = Math.min(1, itemP / 0.92);
                const hiddenPct = ((1 - revealP) * 100).toFixed(2) + "%";
                it.el.style.opacity = "1";
                it.el.style.clipPath = DATA.isRtl
                  ? "inset(0 0 0 " + hiddenPct + ")"
                  : "inset(0 " + hiddenPct + " 0 0)";
                if (it.underlineEl) {
                  const uP = itemP > 0.78 ? Math.min(1, (itemP - 0.78) / 0.22) : 0;
                  it.underlineEl.style.transform = "scaleX(" + uP.toFixed(3) + ")";
                }
              }
            } else if (it.kind === "text") {
              if (itemP <= 0) {
                it.el.style.opacity = "0";
                it.el.style.clipPath = DATA.isRtl ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)";
                if (it.underlineEl) it.underlineEl.style.transform = "scaleX(0)";
              } else {
                const revealP = Math.min(1, itemP / 0.92);
                const hiddenPct = ((1 - revealP) * 100).toFixed(2) + "%";
                it.el.style.opacity = "1";
                it.el.style.clipPath = DATA.isRtl
                  ? "inset(0 0 0 " + hiddenPct + ")"
                  : "inset(0 " + hiddenPct + " 0 0)";
                if (it.underlineEl) {
                  const uP = itemP > 0.78 ? Math.min(1, (itemP - 0.78) / 0.22) : 0;
                  it.underlineEl.style.transform = "scaleX(" + uP.toFixed(3) + ")";
                }

                if (itemP > 0 && itemP < 0.995) {
                  const rectW = it.el.offsetWidth || sheetW * 0.25;
                  const rectH = it.el.offsetHeight || 24;
                  const leftPx = (it.xPct / 100) * sheetW;
                  const topPx = (it.yPct / 100) * sheetH;
                  const wiggle = Math.sin(revealP * 28) * 2.2;
                  activePenX = DATA.isRtl
                    ? leftPx + rectW * (1 - revealP)
                    : leftPx + rectW * revealP;
                  activePenY = topPx + rectH * 0.62 + wiggle;
                  activeFocusY = it.yPct;
                }
              }
            } else if (it.kind === "stroke") {
              if (itemP <= 0) {
                it.el.style.opacity = "0";
                it.el.style.strokeDashoffset = String(it.len);
                if (it.labelEl) it.labelEl.style.opacity = "0";
              } else {
                it.el.style.opacity = "1";
                it.el.style.strokeDashoffset = String((it.len * (1 - itemP)).toFixed(2));
                if (it.labelEl) {
                  it.labelEl.style.opacity = itemP > 0.65 ? String(Math.min(1, (itemP - 0.65) / 0.35)) : "0";
                }
                if (itemP > 0 && itemP < 0.995) {
                  try {
                    const pt = it.el.getPointAtLength(it.len * itemP);
                    if (it.compass) {
                      showCompass(it.compass.cx, it.compass.cy, pt.x, pt.y);
                      compassActive = true;
                    } else {
                      activePenX = (pt.x / 1000) * sheetW;
                      activePenY = (pt.y / vbH) * sheetH;
                    }
                    activeFocusY = (pt.y / vbH) * 100;
                  } catch (_) {}
                }
              }
            }
          }
        }

        // Toggle Clean Paper overflow sheet visibility seamlessly
        if (activeSheetIdx > 0) {
          overflowStage.classList.add("active");
          Object.keys(overflowSheetEls).forEach((k) => {
            overflowSheetEls[k].sheetEl.style.display = Number(k) === activeSheetIdx ? "flex" : "none";
          });
          if (pagePillSub) {
            pagePillSub.textContent = "Sheet " + activeSheetIdx + " (Overflow)";
          }
        } else {
          overflowStage.classList.remove("active");
          if (pagePillSub) {
            pagePillSub.textContent = "Page " + DATA.pageNumber;
          }
        }

        if (!compassActive) hideCompass();

        // Position writing pen cleanly anchored at nib (4, 4)
        if (activeSheetIdx === 0 && activePenX !== null && activePenY !== null && t < totalDurationMs - 250) {
          penEl.style.opacity = "1";
          penEl.style.transform =
            "translate3d(" + (activePenX - 4).toFixed(1) + "px, " + (activePenY - 4).toFixed(1) + "px, 0)";
        } else {
          penEl.style.opacity = "0";
        }

        // Smooth camera tracking
        targetCamY = computeDesiredCamY(activeFocusY);
        if (!camInitialized || instantCam) {
          currentCamY = targetCamY;
          camInitialized = true;
        } else {
          currentCamY += (targetCamY - currentCamY) * 0.085;
        }
        cameraStage.style.transform = "translate3d(0, " + (-currentCamY).toFixed(2) + "px, 0)";
      }

      let rafId = null;
      let startPerf = null;

      function tick(now) {
        if (startPerf === null) startPerf = now;
        const elapsed = now - startPerf;
        renderAtTime(elapsed, false);
        if (elapsed <= totalDurationMs + 450) {
          rafId = requestAnimationFrame(tick);
        }
      }

      function startPlayback() {
        buildSceneElements();
        renderAtTime(0, true);
        startPerf = null;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(tick);
      }

      window.__PAPER_SEEK_MS__ = function (ms) {
        if (rafId) cancelAnimationFrame(rafId);
        renderAtTime(ms, true);
      };

      window.addEventListener("resize", () => {
        updateFontSizes();
        targetCamY = computeDesiredCamY(DATA.initialFocusPct);
      });

      if (pdfImg.complete && pdfImg.naturalWidth > 0) {
        startPlayback();
      } else {
        pdfImg.addEventListener("load", startPlayback, { once: true });
        setTimeout(() => {
          if (!built) startPlayback();
        }, 450);
      }
    })();
  </script>
</body>
</html>`;
}
