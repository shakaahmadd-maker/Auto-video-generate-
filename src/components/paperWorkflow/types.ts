import type {
  AspectRatio,
  DirectPdfCameraMode,
  ExamBoardId,
  ExtractedPaperQuestion,
  InkPaletteId,
  PaperAiModelTier,
  PaperArchetypeId,
  PaperBoundingBox,
  PaperPackagingMode,
  PaperSolverEngine,
  PaperStyle,
  PenStyle,
  RenderQuality,
  ScienceSubject,
  SpeakerPersonaId,
  VoiceId,
  WritingStyleId,
} from "../../types";

export type PaperWorkflowStep = "plan" | "render" | "output";

export interface CustomHandwritingStroke {
  id: string;
  tool: "pen" | "highlighter" | "arrow" | "circle";
  color: string;
  size: number;
  points: Array<[number, number]>;
}

export interface CuratedPaperQuestion extends ExtractedPaperQuestion {
  /** All PDF page numbers spanned by this question (supports merged cross-page questions) */
  pageNumbers: number[];
  /** Optional user-drawn pen/highlighter/arrow/circle strokes recorded directly on the PDF page */
  customStrokes?: CustomHandwritingStroke[];
}

export interface PaperPlanSettings {
  solverEngine: PaperSolverEngine;
  examBoard: ExamBoardId;
  paperArchetype: PaperArchetypeId;
  writingStyle: WritingStyleId;
  inkPalette: InkPaletteId;
  showMarkBadges: boolean;
  paperStyle: PaperStyle;
  penStyle: PenStyle;
  cameraMode: DirectPdfCameraMode;
  pdfLayoutMode: "on_paper" | "split_whiteboard";
  explainQuestionFirst: boolean;
  aspectRatio: AspectRatio;
  voice: VoiceId;
  speakerPersona: SpeakerPersonaId;
  customSpeakerPersona: string;
  packagingMode: PaperPackagingMode;
  aiModelTier: PaperAiModelTier;
  quality: RenderQuality;
  subtitles: boolean;
  autoThumbnail: boolean;
  enableAudioPolish: boolean;
  debugBoxes: boolean;
}

export interface ChunkParseProgress {
  active: boolean;
  currentChunkStart: number;
  currentChunkEnd: number;
  rangeStart: number;
  rangeEnd: number;
  scannedPages: number;
  totalInRange: number;
  foundCount: number;
  statusText: string;
}

export interface ParsedChunkApiQuestion {
  number: string;
  title: string;
  question_text: string;
  difficulty: "easy" | "medium" | "hard";
  has_diagram: boolean;
  diagram_description?: string;
  page_number: number;
  continues_from_previous?: boolean;
  figure_box?: PaperBoundingBox;
  question_box?: PaperBoundingBox;
}

export function createPaperQuestionId(): string {
  return `pq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeQuestionNumKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^question\s*/i, "q")
    .replace(/^q\s*\.?\s*/i, "q")
    .replace(/[^a-z0-9]/g, "");
}

function appendUniquePages(existing: number[], incoming: number[]): number[] {
  const set = new Set<number>(existing);
  for (const p of incoming) {
    if (Number.isFinite(p) && p >= 1) set.add(Math.floor(p));
  }
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Merges incoming 5-page overlapping chunk questions into the accumulated question list:
 * - Deduplicates questions seen again on the 1-page overlap window
 * - Appends `continues_from_previous` fragments cleanly onto the immediately preceding question
 * - Merges same question number across adjacent pages into a single multi-page item
 */
export function mergeParsedChunkQuestions(
  existing: CuratedPaperQuestion[],
  incoming: ParsedChunkApiQuestion[]
): CuratedPaperQuestion[] {
  const next = existing.map((q) => ({ ...q, pageNumbers: [...q.pageNumbers] }));

  for (const raw of incoming) {
    const pageNum = Math.max(1, Math.floor(Number(raw.page_number) || 1));
    const normKey = normalizeQuestionNumKey(raw.number || "");
    const rawText = (raw.question_text || "").trim();
    const rawTitle = (raw.title || "").trim();

    // 1. Exact overlap duplicate check: same normalized number on an already-recorded page
    const exactDup = next.find(
      (q) =>
        normKey &&
        normalizeQuestionNumKey(q.number) === normKey &&
        q.pageNumbers.includes(pageNum)
    );
    if (exactDup) {
      // Keep the longer/richer extracted text if overlap produced better text
      if (rawText.length > exactDup.questionText.length + 12) {
        exactDup.questionText = rawText;
      }
      if (!exactDup.questionBox && raw.question_box) {
        exactDup.questionBox = raw.question_box;
      }
      if (!exactDup.figureBox && raw.figure_box) {
        exactDup.figureBox = raw.figure_box;
        exactDup.hasDiagram = exactDup.hasDiagram || raw.has_diagram;
      }
      continue;
    }

    // 2. Explicit continuation from previous page (e.g. starts with "(b)" / "(c)" at top of page)
    if (raw.continues_from_previous && next.length > 0) {
      const prev = next[next.length - 1];
      const lastPrevPage = prev.pageNumbers[prev.pageNumbers.length - 1] || prev.pageNumber || 1;
      if (pageNum >= lastPrevPage && pageNum <= lastPrevPage + 1) {
        if (rawText && !prev.questionText.includes(rawText.slice(0, 60))) {
          prev.questionText = `${prev.questionText}\n${rawText}`.trim();
        }
        prev.pageNumbers = appendUniquePages(prev.pageNumbers, [pageNum]);
        if (raw.has_diagram) {
          prev.hasDiagram = true;
          if (!prev.diagramDescription && raw.diagram_description) {
            prev.diagramDescription = raw.diagram_description;
          }
        }
        continue;
      }
    }

    // 3. Same question number spanning directly across adjacent page (page N -> page N+1)
    const adjacentSame =
      next.length > 0
        ? next[next.length - 1]
        : null;
    if (
      adjacentSame &&
      normKey &&
      normalizeQuestionNumKey(adjacentSame.number) === normKey &&
      pageNum === (adjacentSame.pageNumbers[adjacentSame.pageNumbers.length - 1] || 1) + 1
    ) {
      if (rawText && !adjacentSame.questionText.includes(rawText.slice(0, 60))) {
        adjacentSame.questionText = `${adjacentSame.questionText}\n${rawText}`.trim();
      }
      adjacentSame.pageNumbers = appendUniquePages(adjacentSame.pageNumbers, [pageNum]);
      if (raw.has_diagram) {
        adjacentSame.hasDiagram = true;
      }
      continue;
    }

    // 4. Fresh question entry
    next.push({
      id: createPaperQuestionId(),
      number: raw.number?.trim() || `Q${next.length + 1}`,
      title: rawTitle || `Page ${pageNum} Question`,
      questionText: rawText,
      difficulty:
        raw.difficulty === "easy" || raw.difficulty === "hard" ? raw.difficulty : "medium",
      hasDiagram: Boolean(raw.has_diagram),
      diagramDescription: raw.diagram_description?.trim() || "",
      pageNumber: pageNum,
      pageNumbers: [pageNum],
      figureBox: raw.figure_box,
      questionBox: raw.question_box,
      selected: true,
    });
  }

  return next;
}

export function formatPageSpan(pageNumbers?: number[], fallbackPage?: number): string {
  const nums =
    pageNumbers && pageNumbers.length > 0
      ? Array.from(new Set(pageNumbers)).sort((a, b) => a - b)
      : fallbackPage
        ? [fallbackPage]
        : [];
  if (nums.length === 0) return "Text";
  if (nums.length === 1) return `p.${nums[0]}`;
  return `pp.${nums[0]}–${nums[nums.length - 1]}`;
}

export function formatSecShort(sec?: number | null): string {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export function createDefaultPaperPlanSettings(overrides?: {
  aspectRatio?: AspectRatio;
  voice?: VoiceId;
  speakerPersona?: SpeakerPersonaId;
  customSpeakerPersona?: string;
  subtitles?: boolean;
}): PaperPlanSettings {
  return {
    solverEngine: "direct_pdf",
    examBoard: "auto",
    paperArchetype: "auto",
    writingStyle: "goodnotes_hand",
    inkPalette: "et_physics",
    showMarkBadges: true,
    paperStyle: "lined_paper",
    penStyle: "stylus",
    cameraMode: "zoomed_question",
    pdfLayoutMode: "on_paper",
    explainQuestionFirst: true,
    aspectRatio: overrides?.aspectRatio || "16:9",
    voice: overrides?.voice || "en-US-AndrewMultilingualNeural",
    speakerPersona: overrides?.speakerPersona || "standard",
    customSpeakerPersona: overrides?.customSpeakerPersona || "",
    packagingMode: "both",
    aiModelTier: "smart_auto",
    quality: "m",
    subtitles: overrides?.subtitles !== undefined ? overrides.subtitles : true,
    autoThumbnail: true,
    enableAudioPolish: true,
    debugBoxes: false,
  };
}

export function getAiTierShortLabel(tier: PaperAiModelTier): string {
  switch (tier) {
    case "economy":
      return "Economy (2.5 Lite)";
    case "balanced":
      return "Balanced (3.1 Lite)";
    case "high_accuracy":
      return "High Accuracy (3.5 Lite)";
    default:
      return "Smart Auto";
  }
}

/**
 * Transparent live estimate of Gemini API token cost (USD) for scanning + solving.
 * Video rendering, Edge TTS voiceover & stitching run on Dokploy VPS ($0 API fee).
 */
export function estimatePaperApiCostUsd(params: {
  questions: CuratedPaperQuestion[];
  rangePages: number;
  tier: PaperAiModelTier;
}): { lowUsd: number; highUsd: number; label: string } {
  const { questions, rangePages, tier } = params;
  const selected = questions.filter((q) => q.selected);
  const chunks = Math.max(0, Math.ceil(Math.max(0, rangePages) / 4));

  // Per-chunk scan estimate + per-question solve estimate
  const scanRate =
    tier === "smart_auto" || tier === "economy"
      ? 0.0012
      : tier === "balanced"
        ? 0.0032
        : 0.005;

  let solveCost = 0;
  for (const q of selected) {
    if (tier === "economy") {
      solveCost += 0.0014;
    } else if (tier === "balanced") {
      solveCost += 0.0044;
    } else if (tier === "high_accuracy") {
      solveCost += 0.007;
    } else {
      // smart_auto: 2.5 Lite for easy, 3.1 Lite for medium, 3.5 Lite for hard/diagram
      if (q.difficulty === "hard" || q.hasDiagram) {
        solveCost += 0.007;
      } else if (q.difficulty === "easy") {
        solveCost += 0.0014;
      } else {
        solveCost += 0.0044;
      }
    }
  }

  const base = chunks * scanRate + solveCost;
  const lowUsd = Math.max(0, base * 0.8);
  const highUsd = Math.max(0, base * 1.25);

  if (base <= 0) {
    return { lowUsd: 0, highUsd: 0, label: "$0.00" };
  }
  if (highUsd < 0.01) {
    return { lowUsd, highUsd, label: "< $0.01" };
  }
  return {
    lowUsd,
    highUsd,
    label: `~$${lowUsd.toFixed(2)}–$${highUsd.toFixed(2)}`,
  };
}

export function normalizeDetectedSubject(raw: unknown): ScienceSubject {
  const allowed: ScienceSubject[] = [
    "auto",
    "language_learning",
    "physics",
    "mathematics",
    "chemistry",
    "biology",
    "computer_science",
    "astronomy",
    "history_geography",
    "economics_business",
  ];
  return allowed.includes(raw as ScienceSubject) ? (raw as ScienceSubject) : "mathematics";
}
