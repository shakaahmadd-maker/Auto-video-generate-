import fs from "fs";
import path from "path";
import {
  getWritingStyleConfig,
  normalizeWritingStyleId,
  type WritingStyleId,
} from "./src/data/examBoards";

interface BundledFontSpec {
  family: string;
  weight: number;
  file: string;
}

const ALL_BUNDLED_FONTS: BundledFontSpec[] = [
  { family: "Kalam", weight: 400, file: "Kalam-400.woff2" },
  { family: "Kalam", weight: 700, file: "Kalam-700.woff2" },
  { family: "Patrick Hand", weight: 400, file: "PatrickHand-400.woff2" },
  { family: "Caveat", weight: 700, file: "Caveat-700.woff2" },
  { family: "Dancing Script", weight: 600, file: "DancingScript-600.woff2" },
  { family: "Dancing Script", weight: 700, file: "DancingScript-700.woff2" },
];

const cachedFontFaceByKey = new Map<string, string>();

function loadBundledFontFaceRule(spec: BundledFontSpec): string {
  const key = `${spec.family}:${spec.weight}:${spec.file}`;
  const hit = cachedFontFaceByKey.get(key);
  if (hit !== undefined) return hit;
  try {
    const abs = path.resolve(process.cwd(), "assets", "fonts", spec.file);
    if (!fs.existsSync(abs)) {
      cachedFontFaceByKey.set(key, "");
      return "";
    }
    const b64 = fs.readFileSync(abs).toString("base64");
    const rule = `@font-face{font-family:'${spec.family}';font-style:normal;font-weight:${spec.weight};font-display:block;src:url('data:font/woff2;base64,${b64}') format('woff2');}`;
    cachedFontFaceByKey.set(key, rule);
    return rule;
  } catch {
    cachedFontFaceByKey.set(key, "");
    return "";
  }
}

/**
 * Returns offline base64 `@font-face` CSS rules for all bundled handwriting fonts
 * (or the specific font family needed for the active style + fallback).
 * Works 100% offline inside Dokploy Playwright containers with zero external network calls.
 */
export function getOfflineHandwritingFontCss(writingStyle?: WritingStyleId | string | null): string {
  const norm = normalizeWritingStyleId(writingStyle);
  const familiesNeeded = new Set<string>();

  if (norm === "everyday" || norm === "exam_ballpoint") {
    familiesNeeded.add("Kalam");
    familiesNeeded.add("Patrick Hand");
  } else if (norm === "neat" || norm === "goodnotes_hand" || norm === "bold_marker") {
    familiesNeeded.add("Patrick Hand");
    familiesNeeded.add("Kalam");
  } else if (norm === "student") {
    familiesNeeded.add("Caveat");
    familiesNeeded.add("Kalam");
  } else if (norm === "joined_up" || norm === "fountain_ink") {
    familiesNeeded.add("Dancing Script");
    familiesNeeded.add("Caveat");
    familiesNeeded.add("Kalam");
  } else {
    // clean_print or unknown: still include Kalam/Patrick Hand for diagram labels
    familiesNeeded.add("Kalam");
    familiesNeeded.add("Patrick Hand");
  }

  return ALL_BUNDLED_FONTS.filter((spec) => familiesNeeded.has(spec.family))
    .map(loadBundledFontFaceRule)
    .filter(Boolean)
    .join("\n");
}

export interface ResolvedHandwritingTypography {
  styleId: WritingStyleId;
  fontFamily: string;
  headingFontFamily: string;
  fontWeight: number;
  sizeMultiplier: number;
  letterSpacing: string;
  lineHeight: number;
  offlineFontFaceCss: string;
  googleFontsLinkHtml: string;
}

/**
 * Resolves exact typography tokens and offline `@font-face` CSS for any of the 3 paper solvers
 * (`direct_pdf`, `viral_paper`, `paper_html`) so Everyday / Neat / Student / Joined-up render
 * distinctly and reliably in Dokploy MP4 videos.
 */
export function resolvePaperHandwritingTypography(
  writingStyle?: WritingStyleId | string | null,
  isRtl = false
): ResolvedHandwritingTypography {
  const norm = normalizeWritingStyleId(writingStyle);
  const cfg = getWritingStyleConfig(norm);
  const offlineFontFaceCss = getOfflineHandwritingFontCss(norm);

  if (isRtl) {
    return {
      styleId: norm,
      fontFamily: "'Noto Naskh Arabic', 'Amiri', 'Segoe UI', Tahoma, sans-serif",
      headingFontFamily: "'Noto Naskh Arabic', 'Amiri', 'Segoe UI', sans-serif",
      fontWeight: 600,
      sizeMultiplier: 1.0,
      letterSpacing: "0em",
      lineHeight: 1.72,
      offlineFontFaceCss,
      googleFontsLinkHtml: `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link href="https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic:wght@500;600;700&display=swap" rel="stylesheet" />`,
    };
  }

  if (norm === "everyday" || norm === "exam_ballpoint") {
    return {
      styleId: norm,
      fontFamily: "'Kalam', 'Patrick Hand', 'Segoe Print', cursive",
      headingFontFamily: "'Kalam', 'Patrick Hand', cursive",
      fontWeight: 400,
      sizeMultiplier: 1.0,
      letterSpacing: "0.012em",
      lineHeight: 1.64,
      offlineFontFaceCss,
      googleFontsLinkHtml: "",
    };
  }

  if (norm === "neat" || norm === "goodnotes_hand" || norm === "bold_marker") {
    return {
      styleId: norm,
      fontFamily: "'Patrick Hand', 'Kalam', 'Segoe Print', cursive",
      headingFontFamily: "'Patrick Hand', 'Kalam', cursive",
      fontWeight: 400,
      sizeMultiplier: 1.03,
      letterSpacing: "0.018em",
      lineHeight: 1.62,
      offlineFontFaceCss,
      googleFontsLinkHtml: "",
    };
  }

  if (norm === "student") {
    return {
      styleId: norm,
      fontFamily: "'Caveat', 'Kalam', 'Segoe Print', cursive",
      headingFontFamily: "'Caveat', 'Kalam', cursive",
      fontWeight: 700,
      sizeMultiplier: 1.16,
      letterSpacing: "0.01em",
      lineHeight: 1.56,
      offlineFontFaceCss,
      googleFontsLinkHtml: "",
    };
  }

  if (norm === "joined_up" || norm === "fountain_ink") {
    return {
      styleId: norm,
      fontFamily: "'Dancing Script', 'Caveat', 'Kalam', cursive",
      headingFontFamily: "'Dancing Script', 'Caveat', cursive",
      fontWeight: 700,
      sizeMultiplier: 1.12,
      letterSpacing: "0.008em",
      lineHeight: 1.62,
      offlineFontFaceCss,
      googleFontsLinkHtml: "",
    };
  }

  // clean_print fallback
  return {
    styleId: norm,
    fontFamily: cfg.fontFamily,
    headingFontFamily: cfg.headingFontFamily,
    fontWeight: cfg.fontWeight,
    sizeMultiplier: 0.96,
    letterSpacing: cfg.letterSpacing,
    lineHeight: 1.58,
    offlineFontFaceCss,
    googleFontsLinkHtml: cfg.googleFontsCssUrl
      ? `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link href="${cfg.googleFontsCssUrl}" rel="stylesheet" />`
      : "",
  };
}
