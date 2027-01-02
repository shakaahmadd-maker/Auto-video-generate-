import { useEffect, useRef, useState } from "react";
import { StudioHeader } from "./components/StudioHeader";
import { LeftPanel } from "./components/LeftPanel";
import { ScriptCodeTab } from "./components/ScriptCodeTab";
import { RenderPreviewTab } from "./components/RenderPreviewTab";
import { HistoryTab } from "./components/HistoryTab";
import { BackendSetupTab } from "./components/BackendSetupTab";
import { BatchQueueTab } from "./components/BatchQueueTab";
import { SavedVideosTab } from "./components/SavedVideosTab";
import { CampaignsTab } from "./components/CampaignsTab";
import { TemplateWorkflowTabs } from "./components/TemplateWorkflowTabs";
import { PdfPaperWorkflowTabs } from "./components/PdfPaperWorkflowTabs";
import { type SolvedPaperProgress } from "./components/PdfPaperSolverTab";
import { VideoEditorTab } from "./components/VideoEditorTab";
import {
  clearAllDokployVideos,
  deleteDokployBrandLogo,
  deleteDokployCampaign,
  deleteDokployVideo,
  getDokployBrand,
  getDokployVideoStreamUrl,
  listDokployCampaigns,
  listDokployTemplates,
  listDokployVideos,
  renameDokployVideo,
  saveClipToDokployDb,
  saveDokployBrand,
  uploadBlobToDokployDb,
  uploadDokployBrandLogo,
  upsertDokployCampaign,
} from "./utils/dokployDb";
import {
  clearSavedVideos as clearLocalSavedVideos,
  deleteSavedVideo as deleteLocalSavedVideo,
  listSavedVideos as listLocalSavedVideos,
  renameSavedVideo as renameLocalSavedVideo,
  saveVideoToLibrary as saveLocalVideoToLibrary,
} from "./utils/videoLibrary";
import {
  cropRegionFromPageImage,
  isValidBoundingBox,
  renderPaperFileToPageImages,
} from "./utils/pdfPageRenderer";
import {
  PLATFORM_EXPORT_OPTIONS,
  SPEAKER_PERSONA_OPTIONS,
  VOICE_OPTIONS,
  type AspectRatio,
  type BatchQueueItem,
  type BrandSettings,
  type CampaignPaperItem,
  type CampaignRecord,
  type CampaignRunProgress,
  type ConnectionStatus,
  type CustomTemplateRecord,
  type DirectPdfCameraMode,
  type EngineMode,
  type ExtractedPaperQuestion,
  type GeminiVoiceId,
  type HistoryItem,
  type LessonScene,
  type PaperBoundingBox,
  type PaperSolverEngine,
  type PaperStyle,
  type ParsedPaperData,
  type PenStyle,
  type PlatformExportKey,
  type RenderEngine,
  type RenderQuality,
  type RenderResult,
  type SavedVideoItem,
  type SceneRenderProgress,
  type SceneRole,
  type SceneType,
  type Science3DSpec,
  type ScienceSubject,
  type SpeakerPersonaId,
  type StudioMode,
  type StudioTheme,
  type TeachingTemplate,
  type ThumbnailStyle,
  type VideoLength,
  type VisualEngine,
  type VoiceEngine,
  type VoiceId,
  type VoicePitch,
  type VoiceRate,
  type WorkspaceTab,
} from "./types";

const BACKEND_URL_STORAGE_KEY = "manimstudio_backend_url";
const HISTORY_STORAGE_KEY = "manimstudio_history_v1";
const BATCH_QUEUE_STORAGE_KEY = "manimstudio_batch_queue_v1";
const THEME_STORAGE_KEY = "manimstudio_theme_v1";
const DEFAULT_BACKEND_URL = "http://localhost:8000";
const MAX_AUTO_HEAL_ATTEMPTS = 3;

function loadInitialTheme(): StudioTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

const BLANK_MANIM_TEMPLATE = `from manim import *

class GeneratedScene(Scene):
    def construct(self):
        title = Text("My Explainer Video", font_size=44, color=WHITE)
        self.play(Write(title), run_time=1.5)
        self.wait(2)
        self.play(FadeOut(title))
`;

const BLANK_MOTION_HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background: radial-gradient(circle at 20% 20%, #1e293b 0%, #0b0f17 70%);
      color: #f8fafc;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      display: flex; align-items: center; justify-content: center;
    }
    .card {
      max-width: 82%; padding: 6vh 6vw; border-radius: 24px;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(56, 189, 248, 0.35);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
      text-align: center;
      animation: popIn 0.8s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .eyebrow {
      font-size: 2.2vh; letter-spacing: 0.22em; text-transform: uppercase;
      color: #38bdf8; margin-bottom: 2vh; font-weight: 700;
    }
    h1 {
      font-size: 6.5vh; line-height: 1.15; font-weight: 800; margin-bottom: 2.2vh;
    }
    p {
      font-size: 2.8vh; color: #cbd5e1; line-height: 1.5;
    }
    @keyframes popIn {
      from { opacity: 0; transform: translateY(28px) scale(0.96); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="eyebrow">Motion Graphics Scene</div>
    <h1>Key Concept Card</h1>
    <p>Edit this HTML/CSS/JS scene or use AI Prompt Edit to customize your flashcard, timeline, or title.</p>
  </div>
</body>
</html>
`;

function createId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function loadInitialBackendUrl(): string {
  try {
    const saved = localStorage.getItem(BACKEND_URL_STORAGE_KEY);
    return saved && saved.trim() ? saved : DEFAULT_BACKEND_URL;
  } catch {
    return DEFAULT_BACKEND_URL;
  }
}

function normalizeScene(raw: Partial<LessonScene>, idx: number): LessonScene {
  const sceneType: SceneType = raw?.sceneType === "3d" ? "3d" : "2d";
  const visualEngine: VisualEngine =
    raw?.visualEngine ?? (sceneType === "3d" ? "manim_3d" : "manim_2d");
  const engine: RenderEngine = raw?.engine === "motion_html" ? "motion_html" : "manim";
  return {
    id: typeof raw?.id === "string" ? raw.id : createId("scene"),
    title: typeof raw?.title === "string" && raw.title ? raw.title : `Scene ${idx + 1}`,
    role: (raw?.role as SceneRole) || "derivation",
    engine,
    sceneType,
    visualEngine,
    visualPlan: typeof raw?.visualPlan === "string" ? raw.visualPlan : "",
    narration: typeof raw?.narration === "string" ? raw.narration : "",
    narrationBeats: Array.isArray(raw?.narrationBeats)
      ? raw.narrationBeats.map((b) => String(b)).filter(Boolean)
      : undefined,
    manimCode: typeof raw?.manimCode === "string" ? raw.manimCode : "",
    svgDiagram: typeof raw?.svgDiagram === "string" ? raw.svgDiagram : undefined,
    scene3DSpec: raw?.scene3DSpec,
  };
}

function loadInitialHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: typeof item?.id === "string" ? item.id : createId("hist"),
      mode: item?.mode === "lesson" && Array.isArray(item?.scenes) ? "lesson" : "single",
      topic: typeof item?.topic === "string" ? item.topic : "",
      lessonTitle:
        typeof item?.lessonTitle === "string" && item.lessonTitle
          ? item.lessonTitle
          : typeof item?.topic === "string"
            ? item.topic
            : "Untitled Lesson",
      subject: (item?.subject as ScienceSubject) || "auto",
      teachingTemplate: (item?.teachingTemplate as TeachingTemplate) || "standard",
      length: item?.length === "long" ? "long" : item?.length === "medium" ? "medium" : "short",
      voice: (item?.voice as VoiceId) || "en-US-AndrewNeural",
      quality: item?.quality === "m" ? "m" : "l",
      aspectRatio: item?.aspectRatio === "9:16" ? "9:16" : item?.aspectRatio === "1:1" ? "1:1" : "16:9",
      enable3D: item?.enable3D !== false,
      enableSciencePacks: item?.enableSciencePacks !== false,
      subtitles: Boolean(item?.subtitles),
      engineMode:
        item?.engineMode === "viral_paper" ||
        item?.engineMode === "manim_only" ||
        item?.engineMode === "motion_only"
          ? item.engineMode
          : "auto",
      singleEngine: item?.singleEngine === "motion_html" ? "motion_html" : "manim",
      narration: typeof item?.narration === "string" ? item.narration : "",
      manimCode: typeof item?.manimCode === "string" ? item.manimCode : "",
      scenes: Array.isArray(item?.scenes)
        ? (item.scenes as Partial<LessonScene>[]).map(normalizeScene)
        : [],
      createdAt: typeof item?.createdAt === "string" ? item.createdAt : new Date().toISOString(),
      updatedAt: typeof item?.updatedAt === "string" ? item.updatedAt : new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}

function loadInitialBatchQueue(): BatchQueueItem[] {
  try {
    const raw = localStorage.getItem(BATCH_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: typeof item?.id === "string" ? item.id : createId("batch"),
      projectId: typeof item?.projectId === "string" ? item.projectId : undefined,
      mode: item?.mode === "single" ? "single" : "lesson",
      topic: typeof item?.topic === "string" ? item.topic : "",
      lessonTitle: typeof item?.lessonTitle === "string" ? item.lessonTitle : undefined,
      subject: (item?.subject as ScienceSubject) || "auto",
      teachingTemplate: item?.teachingTemplate as TeachingTemplate | undefined,
      length: item?.length as VideoLength | undefined,
      voice: item?.voice as VoiceId | undefined,
      quality: item?.quality as RenderQuality | undefined,
      aspectRatio: item?.aspectRatio as AspectRatio | undefined,
      subtitles: typeof item?.subtitles === "boolean" ? item.subtitles : undefined,
      engineMode:
        item?.engineMode === "auto" ||
        item?.engineMode === "viral_paper" ||
        item?.engineMode === "manim_only" ||
        item?.engineMode === "motion_only"
          ? item.engineMode
          : undefined,
      singleEngine:
        item?.singleEngine === "manim" || item?.singleEngine === "motion_html"
          ? item.singleEngine
          : undefined,
      status: "pending",
      sceneCount: Number(item?.sceneCount) || (Array.isArray(item?.scenes) && item.scenes.length > 0 ? item.scenes.length : 3),
      scenes: Array.isArray(item?.scenes)
        ? (item.scenes as Partial<LessonScene>[]).map(normalizeScene)
        : undefined,
      narration: typeof item?.narration === "string" ? item.narration : undefined,
      manimCode: typeof item?.manimCode === "string" ? item.manimCode : undefined,
      createdAt: typeof item?.createdAt === "string" ? item.createdAt : new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

async function extractBackendError(response: Response): Promise<string> {
  const contentType = response.headers.get("content-type") || "";
  try {
    if (contentType.includes("application/json")) {
      const data = await response.json();
      if (typeof data?.detail === "string") return data.detail;
      if (typeof data?.error === "string") return data.error;
      if (typeof data?.message === "string") return data.message;
      return JSON.stringify(data, null, 2);
    }
    const text = await response.text();
    return text.trim() || `HTTP ${response.status} ${response.statusText}`;
  } catch {
    return `HTTP ${response.status} ${response.statusText}`;
  }
}

function sanitizeNarrationForTts(rawText: string): string {
  return (rawText || "")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/\[[^\]]{1,40}\]/g, " ")
    .replace(/[*_`#~^$<>\\|]+/g, " ")
    .replace(/[→←↔⇌•●▪■►]+/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveCompatibleVoice(narrationText: string, selectedVoice: VoiceId): VoiceId {
  const text = sanitizeNarrationForTts(narrationText);
  if (!text) return selectedVoice;

  const arabicCount = (text.match(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g) || [])
    .length;
  const urduSpecific = (text.match(/[\u067E\u0686\u0688\u0691\u0698\u06AF\u06BA\u06BE\u06CC\u06D2]/g) || [])
    .length;
  const devanagariCount = (text.match(/[\u0900-\u097F]/g) || []).length;
  const jpKanaCount = (text.match(/[\u3040-\u30FF]/g) || []).length;
  const cjkCount = (text.match(/[\u4E00-\u9FFF]/g) || []).length;
  const latinCount = (text.match(/[A-Za-z]/g) || []).length;

  const totalLetters = arabicCount + devanagariCount + jpKanaCount + cjkCount + latinCount;
  if (totalLetters === 0) return selectedVoice;

  const isFemale =
    /Jenny|Sonia|Uzma|Zariyah|Swara|Dalia|Denise|Xiaoxiao|Ava/i.test(selectedVoice);
  const isMonolingualEnglish =
    selectedVoice.startsWith("en-") && !selectedVoice.includes("Multilingual");

  if (isMonolingualEnglish) {
    const nonLatinCount = arabicCount + devanagariCount + jpKanaCount + cjkCount;
    if (nonLatinCount / totalLetters >= 0.25) {
      // Mixed English + non-Latin script -> Multilingual neural voice speaks both seamlessly
      if (latinCount / totalLetters >= 0.25) {
        return isFemale ? "en-US-AvaMultilingualNeural" : "en-US-AndrewMultilingualNeural";
      }
      if (arabicCount >= devanagariCount && arabicCount >= cjkCount && arabicCount >= jpKanaCount) {
        if (urduSpecific >= 2) {
          return isFemale ? "ur-PK-UzmaNeural" : "ur-PK-AsadNeural";
        }
        return isFemale ? "ar-SA-ZariyahNeural" : "ar-SA-HamedNeural";
      }
      if (devanagariCount >= cjkCount && devanagariCount >= jpKanaCount) {
        return isFemale ? "hi-IN-SwaraNeural" : "hi-IN-MadhurNeural";
      }
      if (jpKanaCount / totalLetters >= 0.15) {
        return "ja-JP-KeitaNeural";
      }
      if (cjkCount > 0) {
        return isFemale ? "zh-CN-XiaoxiaoNeural" : "zh-CN-YunxiNeural";
      }
    }
  }

  return selectedVoice;
}

function isNonCodeRenderError(errMsg: string): boolean {
  return /noaudioreceived|edge-tts|voiceover \(|voice may not be able to speak|cannot reach|blocked by browser|network or proxy timeout|failed to fetch|does not have \/render-scene|ffmpeg stitch error|playwright is not installed/i.test(
    errMsg
  );
}

function resolveNarrationLanguage(voiceId: VoiceId): string {
  const lang = VOICE_OPTIONS.find((v) => v.id === voiceId)?.language ?? "English";
  return lang === "Multilingual"
    ? "the exact language of the topic prompt (Arabic, Urdu, Hindi, English, etc.)"
    : lang;
}

function isRtlVoiceSelected(voiceId: VoiceId, text?: string): boolean {
  const voiceOption = VOICE_OPTIONS.find((v) => v.id === voiceId);
  if (voiceOption?.isRtl) return true;
  return Boolean(text && /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text));
}

function extractBcp47FromVoice(voiceId: VoiceId): string {
  const match = voiceId.match(/^([a-z]{2}-[A-Z]{2})-/);
  return match ? match[1] : "en-US";
}

export default function App() {
  // Theme & Left Panel State
  const [theme, setTheme] = useState<StudioTheme>(loadInitialTheme);
  const [mode, setMode] = useState<StudioMode>("lesson");
  const [engineMode, setEngineMode] = useState<EngineMode>("auto");
  const [singleEngine, setSingleEngine] = useState<RenderEngine>("manim");
  const [topic, setTopic] = useState("");
  const [subject, setSubject] = useState<ScienceSubject>("auto");
  const [teachingTemplate, setTeachingTemplate] = useState<TeachingTemplate>("standard");
  const [videoLength, setVideoLength] = useState<VideoLength>("short");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [voice, setVoice] = useState<VoiceId>("en-US-AndrewNeural");
  const [voiceEngine, setVoiceEngine] = useState<VoiceEngine>("edge");
  const [geminiVoice, setGeminiVoice] = useState<GeminiVoiceId>("Kore");
  const [speakerPersona, setSpeakerPersona] = useState<SpeakerPersonaId>("standard");
  const [customSpeakerPersona, setCustomSpeakerPersona] = useState("");
  const [voiceRate, setVoiceRate] = useState<VoiceRate>("+0%");
  const [voicePitch, setVoicePitch] = useState<VoicePitch>("+0Hz");
  const [quality, setQuality] = useState<RenderQuality>("l");
  const [enable3D, setEnable3D] = useState(true);
  const [enableSciencePacks, setEnableSciencePacks] = useState(true);
  const [subtitles, setSubtitles] = useState(true);
  const [enableAudioPolish, setEnableAudioPolish] = useState(true);
  const [singleNarrationBeats, setSingleNarrationBeats] = useState<string[] | undefined>(undefined);
  const [autoHeal, setAutoHeal] = useState(true);
  const [backendUrl, setBackendUrl] = useState<string>(loadInitialBackendUrl);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    state: "idle",
    message: "",
  });

  // Mobile View Toggle State
  const [mobileView, setMobileView] = useState<"controls" | "workspace">("controls");

  // Right Panel & Content State
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("editor");
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState("");
  const [scenes, setScenes] = useState<LessonScene[]>([]);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [narration, setNarration] = useState("");
  const [manimCode, setManimCode] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>(loadInitialHistory);

  // Phase 3 Batch Queue State
  const [batchItems, setBatchItems] = useState<BatchQueueItem[]>(loadInitialBatchQueue);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchCurrentIndex, setBatchCurrentIndex] = useState(0);

  // Generation & Visual Stage State
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [isGeneratingVisual, setIsGeneratingVisual] = useState<"3d" | "svg" | null>(null);
  const [visualError, setVisualError] = useState<string | null>(null);
  const [isExpandingScene, setIsExpandingScene] = useState(false);
  const [expandError, setExpandError] = useState<string | null>(null);
  const [isEditingWithPrompt, setIsEditingWithPrompt] = useState(false);
  const [promptEditError, setPromptEditError] = useState<string | null>(null);
  const [lastSceneEditSnapshot, setLastSceneEditSnapshot] = useState<{
    mode: StudioMode;
    sceneIndex: number | null;
    narration: string;
    manimCode: string;
    visualPlan?: string;
  } | null>(null);
  const [isPolishingPronunciation, setIsPolishingPronunciation] = useState(false);
  const [polishError, setPolishError] = useState<string | null>(null);
  const [isPreviewingAudio, setIsPreviewingAudio] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [audioPreviewError, setAudioPreviewError] = useState<string | null>(null);

  // Render & Multi-Scene Pipeline State
  const [isRendering, setIsRendering] = useState(false);
  const [isStitching, setIsStitching] = useState(false);
  const [sceneProgress, setSceneProgress] = useState<SceneRenderProgress[]>([]);
  const [renderElapsedSec, setRenderElapsedSec] = useState(0);
  const [renderResult, setRenderResult] = useState<RenderResult | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [failedSceneIndex, setFailedSceneIndex] = useState<number | null>(null);

  // Saved Videos Library State (IndexedDB persistent MP4 storage)
  const [savedVideos, setSavedVideos] = useState<SavedVideoItem[]>([]);
  const [isLoadingSavedVideos, setIsLoadingSavedVideos] = useState(true);
  const [isSavingVideo, setIsSavingVideo] = useState(false);

  // Manual Auto-Fix State
  const [isFixingCode, setIsFixingCode] = useState(false);
  const [fixError, setFixError] = useState<string | null>(null);
  const [fixSummary, setFixSummary] = useState<string | null>(null);

  // PDF Exam Paper Solver + Writing Pen State
  const [parsedPaper, setParsedPaper] = useState<ParsedPaperData | null>(null);
  const [paperSolverEngine, setPaperSolverEngine] = useState<PaperSolverEngine>("direct_pdf");
  const [paperCameraMode, setPaperCameraMode] = useState<DirectPdfCameraMode | null>("zoomed_question");
  const [explainQuestionFirst, setExplainQuestionFirst] = useState(true);
  const [paperStyle, setPaperStyle] = useState<PaperStyle | null>("lined_paper");
  const [penStyle, setPenStyle] = useState<PenStyle>("hand_pen");
  const [paperOutputMode, setPaperOutputMode] = useState<"combined_lesson" | "separate_queue">(
    "combined_lesson"
  );

  const handleSpeakerPersonaChange = (next: SpeakerPersonaId) => {
    setSpeakerPersona(next);
    if (next !== "standard") {
      // Automatically activate Gemini TTS Voice Design so native accent / KSA persona works immediately
      setVoiceEngine("gemini");
      const matched = SPEAKER_PERSONA_OPTIONS.find((p) => p.id === next);
      if (matched && next !== "native_accent_auto" && next !== "custom") {
        setGeminiVoice(matched.recommendedGeminiVoice);
      }
    }
  };
  const [isParsingPaper, setIsParsingPaper] = useState(false);
  const [parsePaperError, setParsePaperError] = useState<string | null>(null);
  const [isSolvingPaper, setIsSolvingPaper] = useState(false);
  const [solvePaperError, setSolvePaperError] = useState<string | null>(null);
  const [solveProgress, setSolveProgress] = useState<SolvedPaperProgress | null>(null);

  // Dokploy SQLite Database, Channel Branding & Automated Multi-Paper Campaign State
  const [dokployDbError, setDokployDbError] = useState<string | null>(null);
  const [brandSettings, setBrandSettings] = useState<BrandSettings>({
    channelName: "ManimStudio Academy",
    badgeText: "STEP-BY-STEP SOLVED",
    accentColor: "#6366f1",
    thumbnailStyle: "bold_youtube",
    hasLogo: false,
    updatedAt: Date.now(),
  });
  const [brandSaving, setBrandSaving] = useState(false);
  const [brandError, setBrandError] = useState<string | null>(null);

  const [campaignName, setCampaignName] = useState("");
  const [campaignPaperQueue, setCampaignPaperQueue] = useState<CampaignPaperItem[]>([]);
  const [campaignSelectedPlatforms, setCampaignSelectedPlatforms] = useState<PlatformExportKey[]>([
    "full_youtube_16x9",
    "short_reels_9x16",
  ]);
  const [campaignAutoThumbnail, setCampaignAutoThumbnail] = useState(true);
  const [campaignHistory, setCampaignHistory] = useState<CampaignRecord[]>([]);
  const [customTemplates, setCustomTemplates] = useState<CustomTemplateRecord[]>([]);
  const [campaignFilterId, setCampaignFilterId] = useState<string | null>(null);
  const [campaignRunProgress, setCampaignRunProgress] = useState<CampaignRunProgress>({
    active: false,
    paused: false,
    campaignId: "",
    campaignName: "",
    paperIndex: 0,
    totalPapers: 0,
    activePaperName: "",
    activeQuestionLabel: "",
    activeFormatLabel: "",
    videosSaved: 0,
    statusMessage: "",
  });

  const topicInputRef = useRef<HTMLTextAreaElement | null>(null);
  const renderAbortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);
  const paperSolveAbortRef = useRef<AbortController | null>(null);
  const campaignAbortRef = useRef<AbortController | null>(null);
  const campaignPausedRef = useRef<boolean>(false);
  const blobUrlRef = useRef<string | null>(null);
  const latestRenderBlobRef = useRef<Blob | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);

  const mergeSavedVideoLists = (
    serverList: SavedVideoItem[],
    localList: SavedVideoItem[]
  ): SavedVideoItem[] => {
    const byId = new Map<string, SavedVideoItem>();
    for (const item of serverList) {
      byId.set(item.id, { ...item, storageBackend: item.storageBackend || "dokploy_db" });
    }
    for (const item of localList) {
      if (!byId.has(item.id)) {
        byId.set(item.id, { ...item, storageBackend: "local_indexeddb" });
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
    );
  };

  const persistRenderedVideoToLibrary = async (opts: {
    base: string;
    blob: Blob;
    clipId?: string;
    title: string;
    filename: string;
    topic?: string;
    subject?: ScienceSubject;
    aspectRatio: AspectRatio;
    voice: VoiceId;
    quality: RenderQuality;
    sceneCount: number;
    kind?: "full_paper" | "question_short" | "lesson" | "template_video";
    renderDurationMs?: number;
    durationSec?: number;
  }): Promise<SavedVideoItem> => {
    const cleanBase = normalizeUrl(opts.base);
    if (cleanBase) {
      // 1) Prefer server-side clip move (instant, zero large base64 upload) when a clipId exists
      if (opts.clipId) {
        try {
          const saved = await saveClipToDokployDb(cleanBase, {
            clipId: opts.clipId,
            title: opts.title,
            filename: opts.filename,
            aspectRatio: opts.aspectRatio,
            voice: opts.voice,
            quality: opts.quality,
            sceneCount: opts.sceneCount,
            kind: opts.kind || "lesson",
            autoThumbnail: campaignAutoThumbnail,
            embedThumbnail: campaignAutoThumbnail,
          });
          setSavedVideos((prev) => [saved, ...prev.filter((v) => v.id !== saved.id)]);
          return saved;
        } catch {
          // Fall through to direct blob upload
        }
      }
      // 2) Try direct upload to Dokploy SQLite DB
      try {
        const saved = await uploadBlobToDokployDb(cleanBase, opts.blob, {
          title: opts.title,
          filename: opts.filename,
          aspectRatio: opts.aspectRatio,
          voice: opts.voice,
          quality: opts.quality,
          sceneCount: opts.sceneCount,
          kind: opts.kind || "lesson",
          autoThumbnail: campaignAutoThumbnail,
          embedThumbnail: campaignAutoThumbnail,
        });
        setSavedVideos((prev) => [saved, ...prev.filter((v) => v.id !== saved.id)]);
        return saved;
      } catch {
        // Fall through to local IndexedDB backup so created videos are NEVER lost
      }
    }

    // 3) Guaranteed fallback: persist MP4 blob in browser IndexedDB library
    const localItem: SavedVideoItem = {
      id: `local_${createId("vid")}`,
      title: opts.title,
      topic: opts.topic || opts.title,
      filename: opts.filename,
      subject: opts.subject || subject,
      voice: opts.voice,
      quality: opts.quality,
      aspectRatio: opts.aspectRatio,
      sceneCount: opts.sceneCount,
      fileSizeBytes: opts.blob.size,
      renderDurationMs: opts.renderDurationMs || 0,
      durationSec: opts.durationSec,
      kind: opts.kind || "lesson",
      hasThumbnail: false,
      storageBackend: "local_indexeddb",
      savedAt: new Date().toISOString(),
    };
    const savedLocal = await saveLocalVideoToLibrary(localItem, opts.blob);
    setSavedVideos((prev) => [savedLocal, ...prev.filter((v) => v.id !== savedLocal.id)]);
    return savedLocal;
  };

  // Sync videos from BOTH Dokploy SQLite DB and local IndexedDB backup, plus branding/campaigns/templates
  const refreshDokployLibrary = async (targetUrl?: string) => {
    const base = normalizeUrl(targetUrl ?? backendUrl);
    setIsLoadingSavedVideos(true);
    setDokployDbError(null);
    const localList = await listLocalSavedVideos().catch(() => [] as SavedVideoItem[]);
    if (!base) {
      setSavedVideos(mergeSavedVideoLists([], localList));
      setIsLoadingSavedVideos(false);
      return;
    }
    try {
      const [videosList, brand, campaignsList, templatesList] = await Promise.all([
        listDokployVideos(base),
        getDokployBrand(base).catch(() => null),
        listDokployCampaigns(base).catch(() => [] as CampaignRecord[]),
        listDokployTemplates(base).catch(() => [] as CustomTemplateRecord[]),
      ]);
      setSavedVideos(mergeSavedVideoLists(videosList, localList));
      if (brand) setBrandSettings(brand);
      setCampaignHistory(campaignsList);
      setCustomTemplates(templatesList);
    } catch (err) {
      setSavedVideos(mergeSavedVideoLists([], localList));
      setDokployDbError(
        err instanceof Error
          ? err.message
          : "Could not load videos from Dokploy SQLite database. Local saved videos remain accessible."
      );
    } finally {
      setIsLoadingSavedVideos(false);
    }
  };

  useEffect(() => {
    if (connectionStatus.state === "connected") {
      void refreshDokployLibrary(backendUrl);
    } else {
      void listLocalSavedVideos()
        .then((localList) => setSavedVideos((prev) => mergeSavedVideoLists(prev.filter((v) => !v.id.startsWith("local_")), localList)))
        .catch(() => {})
        .finally(() => setIsLoadingSavedVideos(false));
    }
  }, [connectionStatus.state, backendUrl]);

  // Prevent accidental tab closing or navigation away while a campaign is actively rendering
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (campaignRunProgress.active) {
        e.preventDefault();
        e.returnValue = "A multi-paper campaign is currently rendering. Are you sure you want to leave?";
        return e.returnValue;
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [campaignRunProgress.active]);

  // Sync Day / Night theme class on <html> and persist preference
  useEffect(() => {
    document.documentElement.classList.toggle("theme-day", theme === "light");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  // Persist backend URL
  useEffect(() => {
    try {
      localStorage.setItem(BACKEND_URL_STORAGE_KEY, backendUrl);
    } catch {
      // Ignore
    }
  }, [backendUrl]);

  // Auto-detect bundled Docker Compose renderer (/api/renderer) when using default URL
  useEffect(() => {
    if (backendUrl !== DEFAULT_BACKEND_URL && backendUrl !== "/api/renderer") return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);

    fetch("/api/renderer/health", { method: "GET", signal: controller.signal })
      .then(async (res) => {
        window.clearTimeout(timer);
        if (!res.ok || cancelled) return;
        const info = await res.json().catch(() => ({}));
        if (cancelled || info?.status !== "ok") return;
        setBackendUrl("/api/renderer");
        const caps: string[] = Array.isArray(info?.capabilities) ? info.capabilities : [];
        const hasDb = caps.includes("sqlite_database");
        const packs: string[] = [];
        if (info?.science_packs?.manim_physics) packs.push("Physics");
        if (info?.science_packs?.rdkit) packs.push("RDKit");
        if (info?.science_packs?.scipy) packs.push("SciPy");
        setConnectionStatus({
          state: "connected",
          message: hasDb
            ? "Connected — v5.0 Studio Engine + Dokploy SQLite DB ready"
            : packs.length > 0
              ? `Connected — Built-in Docker Renderer ready (${packs.join(", ")} + SVG)`
              : "Connected — Built-in Docker Renderer ready",
          supportsMultiScene: true,
          supportsPhase2: true,
          supportsDatabase: hasDb,
          checkedAt: new Date().toISOString(),
        });
      })
      .catch(() => {
        window.clearTimeout(timer);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  // Persist history (with quota fallback for large multi-page Direct-on-PDF lessons)
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 8)));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [history]);

  // Persist multi-project sequential queue (excluding transient blob URLs)
  useEffect(() => {
    try {
      localStorage.setItem(
        BATCH_QUEUE_STORAGE_KEY,
        JSON.stringify(
          batchItems.map(({ renderedBlobUrl: _blob, status: _st, error: _err, ...rest }) => rest)
        )
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [batchItems]);

  // Elapsed timer while rendering
  useEffect(() => {
    if (!isRendering) return;
    setRenderElapsedSec(0);
    const interval = window.setInterval(() => {
      setRenderElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRendering]);

  // Cleanup object URL and active fetch on unmount
  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
      renderAbortRef.current?.abort();
      batchAbortRef.current?.abort();
      paperSolveAbortRef.current?.abort();
    };
  }, []);

  const replaceBlobUrl = (nextResult: RenderResult | null) => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    if (nextResult) {
      blobUrlRef.current = nextResult.blobUrl;
    }
    setRenderResult(nextResult);
  };

  const syncHistoryItem = (id: string, updates: Partial<HistoryItem>) => {
    setHistory((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              ...updates,
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
  };

  const handleBackendUrlChange = (value: string) => {
    setBackendUrl(value);
    if (connectionStatus.state !== "idle") {
      setConnectionStatus({ state: "idle", message: "" });
    }
  };

  const handleTestConnection = async () => {
    const base = normalizeUrl(backendUrl);
    if (!base) return;
    setConnectionStatus({ state: "testing", message: `Checking ${base}/health...` });

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(`${base}/health`, {
        method: "GET",
        signal: controller.signal,
      });
      window.clearTimeout(timeout);

      if (response.ok) {
        let capsMessage = `Connected — Backend healthy (${response.status} OK)`;
        let supportsMulti = false;
        let supportsPhase2 = false;
        let supportsDatabase = false;
        try {
          const info = await response.json();
          const caps: string[] = Array.isArray(info?.capabilities) ? info.capabilities : [];
          supportsMulti = caps.includes("multi_scene");
          supportsPhase2 = caps.includes("phase2_science_packs");
          supportsDatabase = caps.includes("sqlite_database");
          const supportsHybrid = caps.includes("hybrid_motion_html");
          const supportsPaperTutor = caps.includes("beat_synced_paper_tutor");

          if (supportsDatabase) {
            capsMessage = "Connected — v5.0 Studio Engine + Dokploy SQLite DB & Auto-Thumbnails ready";
          } else if (supportsPaperTutor) {
            const hasPlaywright = info?.tools?.playwright !== false;
            capsMessage = hasPlaywright
              ? "Connected — v4.2 Engine ready (redeploy v5.0 for Dokploy SQLite DB & Thumbnails)"
              : "Connected — v4.1 API (redeploy Dockerfile with Playwright)";
          } else if (supportsHybrid) {
            const hasPlaywright = info?.tools?.playwright !== false;
            capsMessage = hasPlaywright
              ? "Connected — v4.0 Hybrid Engine ready (update to v5.0 for Dokploy DB)"
              : "Connected — v4.0 Hybrid API (redeploy Dockerfile with Playwright for Motion HTML)";
          } else if (supportsPhase2) {
            const packs: string[] = [];
            if (info?.science_packs?.manim_physics) packs.push("Physics");
            if (info?.science_packs?.rdkit) packs.push("RDKit");
            if (info?.science_packs?.scipy) packs.push("SciPy");
            capsMessage =
              packs.length > 0
                ? `Connected — Phase 2 Engine ready (${packs.join(", ")} + SVG)`
                : "Connected — Phase 2 Multi-Scene & 3D Engine ready";
          } else if (supportsMulti) {
            capsMessage = "Connected — Phase 1 Multi-Scene & 3D Engine ready";
          }
        } catch {
          // Plain text health check
        }
        setConnectionStatus({
          state: "connected",
          message: capsMessage,
          supportsMultiScene: supportsMulti,
          supportsPhase2,
          supportsDatabase,
          checkedAt: new Date().toISOString(),
        });
      } else {
        const detail = await extractBackendError(response);
        setConnectionStatus({
          state: "error",
          message: `Backend responded with HTTP ${response.status}: ${detail.slice(0, 120)}`,
        });
      }
    } catch (err) {
      window.clearTimeout(timeout);
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      setConnectionStatus({
        state: "error",
        message: isAbort
          ? "Connection timed out after 8s. Ensure your Dokploy VPS or local server is running."
          : `Could not reach ${base}/health. Open Backend Setup to deploy on Dokploy VPS.`,
      });
    }
  };

  const handleGenerate = async () => {
    const trimmedTopic = topic.trim();
    if (!trimmedTopic || isGenerating) return;

    setIsGenerating(true);
    setGenerationError(null);
    setVisualError(null);
    setFixSummary(null);
    setRenderError(null);
    setFailedSceneIndex(null);
    setSceneProgress([]);
    setActiveTab("editor");

    const narrationLanguage = resolveNarrationLanguage(voice);
    const rtlFlag = isRtlVoiceSelected(voice, trimmedTopic);

    try {
      if (mode === "lesson") {
        const response = await fetch("/api/generate-lesson", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: trimmedTopic,
            subject,
            teaching_template: teachingTemplate,
            length: videoLength,
            aspect_ratio: aspectRatio,
            enable_3d: enable3D,
            enable_science_packs: enableSciencePacks,
            narration_language: narrationLanguage,
            speaker_persona: speakerPersona,
            custom_speaker_persona: customSpeakerPersona,
            engine_mode: engineMode,
            is_rtl: rtlFlag,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            typeof data?.error === "string"
              ? data.error
              : `Lesson generation failed with HTTP ${response.status}.`
          );
        }

        const generatedScenes: LessonScene[] = Array.isArray(data.scenes)
          ? data.scenes.map(
              (s: {
                title?: string;
                role?: SceneRole;
                engine?: RenderEngine;
                scene_type?: SceneType;
                visual_engine?: VisualEngine;
                visual_plan?: string;
                narration?: string;
                narration_beats?: unknown[];
                manim_code?: string;
                svg_diagram?: string;
              }) => {
                const st: SceneType = s.scene_type === "3d" ? "3d" : "2d";
                const eng: RenderEngine =
                  engineMode === "manim_only"
                    ? "manim"
                    : engineMode === "motion_only" || engineMode === "viral_paper" || teachingTemplate === "planner_visual"
                      ? "motion_html"
                      : s.engine === "motion_html"
                        ? "motion_html"
                        : "manim";
                const beats = Array.isArray(s.narration_beats)
                  ? s.narration_beats.map((b) => String(b || "").trim()).filter(Boolean)
                  : undefined;
                return {
                  id: createId("scene"),
                  title: String(s.title ?? "Scene"),
                  role: s.role ?? "derivation",
                  engine: eng,
                  sceneType: st,
                  visualEngine: s.visual_engine ?? (st === "3d" ? "manim_3d" : "manim_2d"),
                  visualPlan: String(s.visual_plan ?? ""),
                  narration: String(s.narration ?? ""),
                  narrationBeats: beats && beats.length >= 2 ? beats : undefined,
                  manimCode: String(s.manim_code ?? ""),
                  svgDiagram:
                    typeof s.svg_diagram === "string" && s.svg_diagram.trim().startsWith("<svg")
                      ? s.svg_diagram.trim()
                      : undefined,
                };
              }
            )
          : [];

        if (generatedScenes.length === 0) {
          throw new Error("No scenes were returned. Please try generating again.");
        }

        const nextTitle =
          typeof data.lesson_title === "string" && data.lesson_title.trim()
            ? data.lesson_title.trim()
            : trimmedTopic.slice(0, 80);

        setLessonTitle(nextTitle);
        setScenes(generatedScenes);
        setActiveSceneIndex(0);
        setNarration(generatedScenes[0].narration);
        setManimCode(generatedScenes[0].manimCode);
        replaceBlobUrl(null);

        const now = new Date().toISOString();
        const newId = createId("proj");
        const newItem: HistoryItem = {
          id: newId,
          mode: "lesson",
          topic: trimmedTopic,
          lessonTitle: nextTitle,
          subject,
          teachingTemplate,
          length: videoLength,
          voice,
          quality,
          aspectRatio,
          enable3D,
          enableSciencePacks,
          subtitles,
          engineMode,
          narration: generatedScenes[0].narration,
          manimCode: generatedScenes[0].manimCode,
          scenes: generatedScenes,
          createdAt: now,
          updatedAt: now,
        };
        setActiveProjectId(newId);
        setHistory((prev) => [newItem, ...prev].slice(0, 50));
      } else {
        const response = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: trimmedTopic,
            subject,
            teaching_template: teachingTemplate,
            length: videoLength,
            aspect_ratio: aspectRatio,
            narration_language: narrationLanguage,
            speaker_persona: speakerPersona,
            custom_speaker_persona: customSpeakerPersona,
            engine_mode: engineMode,
            is_rtl: rtlFlag,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            typeof data?.error === "string"
              ? data.error
              : `Generation failed with HTTP ${response.status}.`
          );
        }

        const nextNarration = String(data.narration ?? "");
        const nextCode = String(data.manim_code ?? "");
        const nextBeats = Array.isArray(data.narration_beats)
          ? (data.narration_beats as unknown[]).map((b) => String(b || "").trim()).filter(Boolean)
          : undefined;
        const nextEngine: RenderEngine =
          engineMode === "manim_only"
            ? "manim"
            : engineMode === "motion_only" || engineMode === "viral_paper" || teachingTemplate === "planner_visual"
              ? "motion_html"
              : data.engine === "motion_html"
                ? "motion_html"
                : "manim";

        setLessonTitle(
          typeof data.title === "string" && data.title.trim()
            ? data.title.trim()
            : trimmedTopic.slice(0, 80)
        );
        setSingleEngine(nextEngine);
        setSingleNarrationBeats(nextBeats && nextBeats.length >= 2 ? nextBeats : undefined);
        setNarration(nextNarration);
        setManimCode(nextCode);
        replaceBlobUrl(null);

        const now = new Date().toISOString();
        const newId = createId("proj");
        const newItem: HistoryItem = {
          id: newId,
          mode: "single",
          topic: trimmedTopic,
          lessonTitle: trimmedTopic.slice(0, 80),
          subject,
          length: videoLength,
          voice,
          quality,
          aspectRatio,
          enable3D: false,
          enableSciencePacks: false,
          subtitles,
          engineMode,
          singleEngine: nextEngine,
          narration: nextNarration,
          manimCode: nextCode,
          scenes: [],
          createdAt: now,
          updatedAt: now,
        };
        setActiveProjectId(newId);
        setHistory((prev) => [newItem, ...prev].slice(0, 50));
      }
      setMobileView("workspace");
    } catch (err) {
      setGenerationError(
        err instanceof Error ? err.message : "Failed to generate script and Manim code."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateVisual = async (kind: "3d" | "svg") => {
    const active = scenes[activeSceneIndex];
    if (!active || isGeneratingVisual) return;

    const targetIndex = activeSceneIndex;
    setIsGeneratingVisual(kind);
    setVisualError(null);

    try {
      const response = await fetch("/api/generate-visual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          title: active.title,
          topic: lessonTitle || topic,
          subject,
          narration: active.narration,
          visual_plan: active.visualPlan,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Visual generation failed with HTTP ${response.status}.`
        );
      }

      if (kind === "3d" && data.scene_3d_spec) {
        const spec = data.scene_3d_spec as Science3DSpec;
        setScenes((prev) => {
          const next = prev.map((s, idx) =>
            idx === targetIndex ? { ...s, scene3DSpec: spec } : s
          );
          if (activeProjectId) {
            syncHistoryItem(activeProjectId, { scenes: next });
          }
          return next;
        });
      } else if (kind === "svg" && typeof data.svg_diagram === "string") {
        const svg = data.svg_diagram as string;
        setScenes((prev) => {
          const next = prev.map((s, idx) =>
            idx === targetIndex ? { ...s, svgDiagram: svg } : s
          );
          if (activeProjectId) {
            syncHistoryItem(activeProjectId, { scenes: next });
          }
          return next;
        });
      }
    } catch (err) {
      setVisualError(err instanceof Error ? err.message : "Could not generate visual preview.");
    } finally {
      setIsGeneratingVisual(null);
    }
  };

  const handleExpandScene = async () => {
    if (isExpandingScene || isGenerating || isRendering) return;

    const isLesson = mode === "lesson";
    const targetIdx = isLesson ? activeSceneIndex : null;
    const activeScene = targetIdx !== null ? scenes[targetIdx] : null;
    const currentNarration = activeScene ? activeScene.narration : narration;
    const currentCode = activeScene ? activeScene.manimCode : manimCode;

    if (!currentNarration.trim() && !currentCode.trim()) return;

    setIsExpandingScene(true);
    setExpandError(null);
    setFixSummary(null);

    const narrationLanguage = resolveNarrationLanguage(voice);
    const activeEngine: RenderEngine = activeScene
      ? activeScene.engine ?? "manim"
      : singleEngine;

    try {
      const response = await fetch("/api/expand-scene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: lessonTitle || topic,
          title: activeScene ? activeScene.title : lessonTitle || topic,
          narration: currentNarration,
          manim_code: currentCode,
          engine: activeEngine,
          scene_type: activeScene ? activeScene.sceneType : "2d",
          visual_engine: activeScene ? activeScene.visualEngine : "manim_2d",
          aspect_ratio: aspectRatio,
          narration_language: narrationLanguage,
          is_rtl: isRtlVoiceSelected(voice, currentNarration),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Scene expansion failed with HTTP ${response.status}.`
        );
      }

      const nextNarration = String(data.narration ?? "").trim();
      const nextCode = String(data.manim_code ?? "").trim();
      const nextVisualPlan =
        typeof data.visual_plan === "string" && data.visual_plan.trim()
          ? data.visual_plan.trim()
          : undefined;
      const summary =
        typeof data.expansion_summary === "string" && data.expansion_summary.trim()
          ? data.expansion_summary.trim()
          : "Expanded this scene with deeper steps and an extra worked example.";

      if (!nextNarration || !nextCode) {
        throw new Error("Gemini returned an empty expanded scene. Please try again.");
      }

      if (targetIdx !== null && activeScene) {
        setScenes((prev) => {
          const next = prev.map((s, idx) =>
            idx === targetIdx
              ? {
                  ...s,
                  narration: nextNarration,
                  manimCode: nextCode,
                  visualPlan: nextVisualPlan ?? s.visualPlan,
                }
              : s
          );
          if (activeProjectId) {
            syncHistoryItem(activeProjectId, { scenes: next });
          }
          return next;
        });
      } else {
        setNarration(nextNarration);
        setManimCode(nextCode);
        if (activeProjectId) {
          syncHistoryItem(activeProjectId, {
            narration: nextNarration,
            manimCode: nextCode,
          });
        }
      }

      setFixSummary(summary);
    } catch (err) {
      setExpandError(err instanceof Error ? err.message : "Could not expand this scene.");
    } finally {
      setIsExpandingScene(false);
    }
  };

  const handleEditSceneWithPrompt = async (instruction: string) => {
    const cleanInstruction = instruction.trim();
    if (!cleanInstruction) return;

    const activeScene = mode === "lesson" ? scenes[activeSceneIndex] : null;
    const currentNarration = activeScene ? activeScene.narration : narration;
    const currentCode = activeScene ? activeScene.manimCode : manimCode;

    if (!currentCode.trim()) {
      setPromptEditError("Generate or write scene code first before applying an AI prompt edit.");
      return;
    }

    const targetIdx = mode === "lesson" && activeScene ? activeSceneIndex : null;
    const narrationLanguage = resolveNarrationLanguage(voice);
    const activeEngine: RenderEngine = activeScene
      ? activeScene.engine ?? "manim"
      : singleEngine;

    setIsEditingWithPrompt(true);
    setPromptEditError(null);
    setFixSummary(null);

    try {
      const response = await fetch("/api/edit-scene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction: cleanInstruction,
          topic: lessonTitle || topic,
          title: activeScene ? activeScene.title : lessonTitle || topic,
          narration: currentNarration,
          manim_code: currentCode,
          engine: activeEngine,
          scene_type: activeScene ? activeScene.sceneType : "2d",
          visual_engine: activeScene ? activeScene.visualEngine : "manim_2d",
          aspect_ratio: aspectRatio,
          narration_language: narrationLanguage,
          is_rtl: isRtlVoiceSelected(voice, currentNarration),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `AI scene edit failed with HTTP ${response.status}.`
        );
      }

      const nextNarration = String(data.narration ?? currentNarration).trim();
      const nextCode = String(data.manim_code ?? "").trim();
      const nextVisualPlan =
        typeof data.visual_plan === "string" && data.visual_plan.trim()
          ? data.visual_plan.trim()
          : undefined;
      const summary =
        typeof data.edit_summary === "string" && data.edit_summary.trim()
          ? data.edit_summary.trim()
          : "Applied your AI prompt edit to this scene.";

      if (!nextCode) {
        throw new Error("Gemini returned empty edited scene code. Please try again.");
      }

      setLastSceneEditSnapshot({
        mode,
        sceneIndex: targetIdx,
        narration: currentNarration,
        manimCode: currentCode,
        visualPlan: activeScene?.visualPlan,
      });

      if (targetIdx !== null && activeScene) {
        setScenes((prev) => {
          const next = prev.map((s, idx) =>
            idx === targetIdx
              ? {
                  ...s,
                  narration: nextNarration,
                  manimCode: nextCode,
                  visualPlan: nextVisualPlan ?? s.visualPlan,
                }
              : s
          );
          if (activeProjectId) {
            syncHistoryItem(activeProjectId, { scenes: next });
          }
          return next;
        });
      } else {
        setNarration(nextNarration);
        setManimCode(nextCode);
        if (activeProjectId) {
          syncHistoryItem(activeProjectId, {
            narration: nextNarration,
            manimCode: nextCode,
          });
        }
      }

      setFixSummary(summary);
    } catch (err) {
      setPromptEditError(err instanceof Error ? err.message : "Could not edit this scene.");
    } finally {
      setIsEditingWithPrompt(false);
    }
  };

  const handleUndoSceneEdit = () => {
    if (!lastSceneEditSnapshot) return;
    const snap = lastSceneEditSnapshot;

    if (snap.mode === "lesson" && snap.sceneIndex !== null) {
      setScenes((prev) => {
        if (!prev[snap.sceneIndex!]) return prev;
        const next = prev.map((s, idx) =>
          idx === snap.sceneIndex
            ? {
                ...s,
                narration: snap.narration,
                manimCode: snap.manimCode,
                visualPlan: snap.visualPlan ?? s.visualPlan,
              }
            : s
        );
        if (activeProjectId) {
          syncHistoryItem(activeProjectId, { scenes: next });
        }
        return next;
      });
    } else {
      setNarration(snap.narration);
      setManimCode(snap.manimCode);
      if (activeProjectId) {
        syncHistoryItem(activeProjectId, {
          narration: snap.narration,
          manimCode: snap.manimCode,
        });
      }
    }

    setLastSceneEditSnapshot(null);
    setPromptEditError(null);
    setFixSummary("Reverted the last AI prompt edit.");
  };

  const handleSaveEditedVideoToLibrary = async (
    title: string,
    blob: Blob,
    durationSec: number
  ) => {
    const base = normalizeUrl(backendUrl);
    const cleanTitle = title.trim() || "Edited Video";
    await persistRenderedVideoToLibrary({
      base,
      blob,
      title: cleanTitle,
      filename: `${cleanTitle.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase()}.mp4`,
      aspectRatio,
      voice,
      quality,
      sceneCount: 1,
      kind: "lesson",
      durationSec,
    });
  };

  const requestCodeFix = async (
    brokenCode: string,
    errorText: string,
    sceneNarration: string,
    sceneType: SceneType,
    engine: RenderEngine = "manim"
  ): Promise<{ manim_code: string; fix_summary: string }> => {
    const response = await fetch("/api/fix-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        manim_code: brokenCode,
        error_message: errorText,
        narration: sceneNarration,
        scene_type: sceneType,
        engine,
        aspect_ratio: aspectRatio,
        is_rtl: isRtlVoiceSelected(voice, sceneNarration),
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof data?.error === "string"
          ? data.error
          : `Auto-fix failed with HTTP ${response.status}.`
      );
    }
    const fixedCode = String(data.manim_code ?? "").trim();
    if (!fixedCode) {
      throw new Error("Gemini returned empty repaired code.");
    }
    return {
      manim_code: fixedCode,
      fix_summary: String(
        data.fix_summary ??
          (engine === "motion_html"
            ? "Repaired Motion HTML/CSS/JS code based on backend error."
            : "Repaired Manim code based on backend error.")
      ),
    };
  };

  const formatRenderNetworkError = (base: string, endpoint: string, err: unknown): string => {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isNetworkFetchError =
      err instanceof TypeError ||
      /failed to fetch|networkerror|load failed|fetch failed/i.test(rawMsg);

    if (!isNetworkFetchError) {
      return rawMsg || `Render error at ${base}${endpoint}.`;
    }

    const isHttpsPage =
      typeof window !== "undefined" && window.location.protocol === "https:";

    if (isHttpsPage && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(base)) {
      return (
        `Cannot reach "${base}" from a live HTTPS website.\n\n` +
        `Fix:\n` +
        `1. Scroll to "Backend API URL" at the bottom of the left panel.\n` +
        `2. Paste your live Dokploy renderer URL (for example: https://render.myclass.website).\n` +
        `3. Click "Test Connection" to confirm it is green, then click "Retry Render".`
      );
    }

    if (isHttpsPage && /^http:\/\//i.test(base)) {
      return (
        `Blocked by browser security: an HTTPS site cannot call an insecure HTTP URL ("${base}").\n\n` +
        `Fix: Change your Backend API URL to use https:// instead of http://.`
      );
    }

    return (
      `Network or proxy timeout error reaching ${base}${endpoint} (${rawMsg || "Failed to fetch"}).\n\n` +
      `How to fix:\n` +
      `1. Click "Test Connection" in the left panel to verify your renderer is online.\n` +
      `2. If your renderer took over 60–100s (Cloudflare/Traefik timeout), redeploy the /renderer app in Dokploy so v3.1.0 async background jobs are active.\n` +
      `3. Tip: Set RENDERER_URL=${base.startsWith("http") ? base : "https://render.yourdomain.com"} in your Web App environment variables on Dokploy to route seamlessly via /api/renderer.`
    );
  };

  const pollRenderJob = async (
    base: string,
    jobId: string,
    signal: AbortSignal
  ): Promise<{ ok: true; clipId: string; durationSec?: number } | { ok: false; error: string }> => {
    let consecutivePollErrors = 0;

    while (!signal.aborted) {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(resolve, 2200);
        const onAbort = () => {
          window.clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        };
        if (signal.aborted) {
          onAbort();
        } else {
          signal.addEventListener("abort", onAbort, { once: true });
        }
      });

      if (signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }

      let pollResp: Response;
      try {
        pollResp = await fetch(`${base}/jobs/${encodeURIComponent(jobId)}`, {
          method: "GET",
          signal,
        });
        consecutivePollErrors = 0;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") throw err;
        consecutivePollErrors += 1;
        if (consecutivePollErrors >= 4) {
          throw err;
        }
        continue;
      }

      if (!pollResp.ok) {
        const detail = await extractBackendError(pollResp);
        return { ok: false, error: detail };
      }

      const statusData = await pollResp.json().catch(() => ({}));
      if (statusData?.status === "done" && statusData?.clip_id) {
        return {
          ok: true,
          clipId: String(statusData.clip_id),
          durationSec:
            typeof statusData.duration_sec === "number" ? statusData.duration_sec : undefined,
        };
      }
      if (statusData?.status === "error") {
        return {
          ok: false,
          error:
            typeof statusData.error === "string" && statusData.error.trim()
              ? statusData.error
              : "Renderer reported an unknown error while rendering this scene.",
        };
      }
    }

    throw new DOMException("Aborted", "AbortError");
  };

  const renderSceneClipOnBackend = async (
    base: string,
    payload: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<
    | { ok: true; clipId: string; durationSec?: number; supportsClipsRoute: boolean }
    | { ok: false; error: string; isNotFound?: boolean }
  > => {
    // 1. Try timeout-proof async background job endpoint first (renderer v3.1.0+)
    const jobResp = await fetch(`${base}/jobs/render-scene`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify(payload),
    });

    if (jobResp.ok) {
      const jobData = await jobResp.json().catch(() => ({}));
      if (typeof jobData?.job_id === "string" && jobData.job_id) {
        const polled = await pollRenderJob(base, jobData.job_id, signal);
        if (polled.ok) {
          return {
            ok: true,
            clipId: polled.clipId,
            durationSec: polled.durationSec,
            supportsClipsRoute: true,
          };
        }
        return { ok: false, error: polled.error };
      }
    } else if (jobResp.status !== 404) {
      const errText = await extractBackendError(jobResp);
      return { ok: false, error: errText };
    }

    // 2. Fallback for renderer v3.0.0 without /jobs/render-scene
    const syncResp = await fetch(`${base}/render-scene`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify(payload),
    });

    if (syncResp.ok) {
      const clipData = await syncResp.json().catch(() => ({}));
      if (!clipData?.clip_id) {
        return {
          ok: false,
          error: "Backend /render-scene succeeded but did not return clip_id.",
        };
      }
      return {
        ok: true,
        clipId: String(clipData.clip_id),
        durationSec: typeof clipData.duration_sec === "number" ? clipData.duration_sec : undefined,
        supportsClipsRoute: false,
      };
    }

    if (syncResp.status === 404) {
      return {
        ok: false,
        isNotFound: true,
        error: `Your backend at ${base} does not have /render-scene yet (HTTP 404).\n\nOpen the "Backend Setup" tab to deploy the Dokploy Docker server, or switch to Single Scene mode.`,
      };
    }

    return { ok: false, error: await extractBackendError(syncResp) };
  };

  const stitchClipsOnBackend = async (
    base: string,
    clipIds: string[],
    signal: AbortSignal
  ): Promise<Blob> => {
    // 1. Try timeout-proof async stitch job first (renderer v3.1.0+)
    const jobResp = await fetch(`${base}/jobs/stitch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ clip_ids: clipIds }),
    });

    if (jobResp.ok) {
      const jobData = await jobResp.json().catch(() => ({}));
      if (typeof jobData?.job_id === "string" && jobData.job_id) {
        const polled = await pollRenderJob(base, jobData.job_id, signal);
        if (!polled.ok) {
          throw new Error(`FFmpeg Stitch Error:\n${polled.error}`);
        }
        const dlResp = await fetch(`${base}/clips/${encodeURIComponent(polled.clipId)}`, {
          method: "GET",
          signal,
        });
        if (!dlResp.ok) {
          throw new Error(`Failed to download stitched video: ${await extractBackendError(dlResp)}`);
        }
        const blob = await dlResp.blob();
        if (blob.size === 0) {
          throw new Error("Backend returned an empty stitched video.");
        }
        return blob;
      }
    } else if (jobResp.status !== 404) {
      throw new Error(`FFmpeg Stitch Error:\n${await extractBackendError(jobResp)}`);
    }

    // 2. Fallback for renderer v3.0.0 synchronous /stitch
    const stitchResp = await fetch(`${base}/stitch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ clip_ids: clipIds }),
    });

    if (!stitchResp.ok) {
      throw new Error(`FFmpeg Stitch Error:\n${await extractBackendError(stitchResp)}`);
    }

    const blob = await stitchResp.blob();
    if (blob.size === 0) {
      throw new Error("Backend returned an empty stitched video.");
    }
    return blob;
  };

  const synthesizeExternalAudio = async (
    text: string,
    engine: VoiceEngine,
    effectiveVoice: VoiceId,
    gemVoice: GeminiVoiceId,
    rate: VoiceRate,
    signal?: AbortSignal,
    options?: {
      beats?: string[] | null;
      speakerPersona?: SpeakerPersonaId;
      customSpeakerPersona?: string;
      narrationLanguage?: string;
    }
  ): Promise<{
    audio_base64: string | null;
    audio_mime_type: string | null;
    beat_durations_ms: number[] | null;
  }> => {
    if (engine === "edge") {
      return { audio_base64: null, audio_mime_type: null, beat_durations_ms: null };
    }

    const endpoint = engine === "elevenlabs" ? "/api/tts/elevenlabs" : "/api/tts/gemini";
    const resolvedPersona = options?.speakerPersona ?? speakerPersona;
    const resolvedCustomPersona = options?.customSpeakerPersona ?? customSpeakerPersona;
    const resolvedLangName = options?.narrationLanguage ?? resolveNarrationLanguage(effectiveVoice);
    const cleanedBeats =
      Array.isArray(options?.beats) && options.beats.length >= 2 ? options.beats : undefined;

    const body =
      engine === "elevenlabs"
        ? { text }
        : {
            text,
            voice: gemVoice,
            voice_rate: rate,
            language_code: extractBcp47FromVoice(effectiveVoice),
            narration_language: resolvedLangName,
            speaker_persona: resolvedPersona,
            custom_speaker_persona: resolvedCustomPersona,
            beats: cleanedBeats,
          };

    const resp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify(body),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(
        typeof data?.error === "string"
          ? data.error
          : `Voiceover (${engine}) failed with HTTP ${resp.status}.`
      );
    }
    if (typeof data?.audio_base64 !== "string" || !data.audio_base64) {
      throw new Error(`Voiceover (${engine}) returned empty audio.`);
    }
    const beatDurations =
      Array.isArray(data?.beat_durations_ms) && data.beat_durations_ms.length >= 2
        ? data.beat_durations_ms.map((n: unknown) => Math.max(500, Math.round(Number(n) || 1500)))
        : null;
    return {
      audio_base64: data.audio_base64,
      audio_mime_type: typeof data.mime_type === "string" ? data.mime_type : "audio/wav",
      beat_durations_ms: beatDurations,
    };
  };

  const handleStopAudioPreview = () => {
    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current.src = "";
      audioPreviewRef.current = null;
    }
    setIsAudioPlaying(false);
  };

  const handlePreviewAudio = async () => {
    const activeScene = mode === "lesson" ? scenes[activeSceneIndex] : undefined;
    const rawNarration = mode === "lesson" ? activeScene?.narration ?? "" : narration;
    const cleaned = sanitizeNarrationForTts(rawNarration);
    if (!cleaned || isPreviewingAudio) return;

    handleStopAudioPreview();
    setIsPreviewingAudio(true);
    setAudioPreviewError(null);

    try {
      const effectiveVoice = resolveCompatibleVoice(cleaned, voice);
      const previewEngine: VoiceEngine = voiceEngine === "elevenlabs" ? "elevenlabs" : "gemini";
      const result = await synthesizeExternalAudio(
        cleaned,
        previewEngine,
        effectiveVoice,
        geminiVoice,
        voiceRate,
        undefined,
        {
          speakerPersona,
          customSpeakerPersona,
          narrationLanguage: resolveNarrationLanguage(effectiveVoice),
        }
      );
      if (!result.audio_base64) {
        throw new Error("No preview audio returned.");
      }
      const mime = result.audio_mime_type || "audio/wav";
      const audio = new Audio(`data:${mime};base64,${result.audio_base64}`);
      audioPreviewRef.current = audio;
      audio.onended = () => {
        setIsAudioPlaying(false);
        audioPreviewRef.current = null;
      };
      audio.onerror = () => {
        setIsAudioPlaying(false);
        setAudioPreviewError("Browser could not play the synthesized audio preview.");
        audioPreviewRef.current = null;
      };
      await audio.play();
      setIsAudioPlaying(true);
    } catch (err) {
      setAudioPreviewError(err instanceof Error ? err.message : "Could not synthesize audio preview.");
    } finally {
      setIsPreviewingAudio(false);
    }
  };

  const handlePolishPronunciation = async () => {
    const isLesson = mode === "lesson";
    const targetIdx = isLesson ? activeSceneIndex : null;
    const activeScene = targetIdx !== null ? scenes[targetIdx] : undefined;
    const currentText = isLesson ? activeScene?.narration ?? "" : narration;
    if (!currentText.trim() || isPolishingPronunciation) return;

    setIsPolishingPronunciation(true);
    setPolishError(null);
    setFixSummary(null);

    try {
      const response = await fetch("/api/polish-pronunciation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          narration: currentText,
          narration_language: resolveNarrationLanguage(voice),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Pronunciation polish failed with HTTP ${response.status}.`
        );
      }
      const polished = String(data.polished_narration ?? "").trim();
      if (!polished) {
        throw new Error("Gemini returned empty polished narration.");
      }

      if (targetIdx !== null && activeScene) {
        setScenes((prev) => {
          const next = prev.map((s, idx) =>
            idx === targetIdx ? { ...s, narration: polished } : s
          );
          if (activeProjectId) {
            syncHistoryItem(activeProjectId, { scenes: next });
          }
          return next;
        });
      } else {
        setNarration(polished);
        if (activeProjectId) {
          syncHistoryItem(activeProjectId, { narration: polished });
        }
      }
      setFixSummary(
        typeof data.polish_summary === "string" && data.polish_summary.trim()
          ? data.polish_summary.trim()
          : "Polished pronunciation and added Arabic vowel marks (Tashkeel) where needed."
      );
    } catch (err) {
      setPolishError(err instanceof Error ? err.message : "Could not polish pronunciation.");
    } finally {
      setIsPolishingPronunciation(false);
    }
  };

  const renderSingleClip = async (
    clipNarration: string,
    clipCode: string,
    sceneIdxForError: number | null,
    svgDiagram?: string,
    clipEngine: RenderEngine = "manim",
    narrationBeats?: string[]
  ) => {
    const base = normalizeUrl(backendUrl);
    if (!base) {
      setActiveTab("render");
      setRenderError("Please enter a valid Backend API URL (e.g., https://render.yourdomain.com).");
      return;
    }

    renderAbortRef.current?.abort();
    const controller = new AbortController();
    renderAbortRef.current = controller;

    setActiveTab("render");
    setIsRendering(true);
    setIsStitching(false);
    setSceneProgress([]);
    setRenderError(null);
    setFailedSceneIndex(sceneIdxForError);
    setFixError(null);
    setFixSummary(null);

    const startedAt = performance.now();
    const cleanedNarration = sanitizeNarrationForTts(clipNarration);
    const effectiveVoice = resolveCompatibleVoice(cleanedNarration, voice);

    try {
      const cleanedBeats =
        Array.isArray(narrationBeats) && narrationBeats.length >= 2
          ? narrationBeats.map((b) => sanitizeNarrationForTts(b) || b)
          : null;

      const extAudio = await synthesizeExternalAudio(
        cleanedNarration || clipNarration,
        voiceEngine,
        effectiveVoice,
        geminiVoice,
        voiceRate,
        controller.signal,
        {
          beats: clipEngine === "motion_html" ? cleanedBeats : null,
          speakerPersona,
          customSpeakerPersona,
          narrationLanguage: resolveNarrationLanguage(effectiveVoice),
        }
      );

      const payload = {
        narration: cleanedNarration || clipNarration,
        narration_beats: cleanedBeats,
        manim_code: clipCode,
        engine: clipEngine,
        html_code: clipEngine === "motion_html" ? clipCode : null,
        voice: effectiveVoice,
        voice_rate: voiceRate,
        voice_pitch: voicePitch,
        audio_base64: extAudio.audio_base64,
        audio_mime_type: extAudio.audio_mime_type,
        beat_durations_ms: extAudio.beat_durations_ms,
        quality,
        scene_name: "GeneratedScene",
        aspect_ratio: aspectRatio,
        subtitles,
        enable_audio_polish: enableAudioPolish,
        svg_diagram: svgDiagram ?? null,
      };

      // Try async background job first so Cloudflare/Traefik never time out single clips either
      const jobResp = await fetch(`${base}/jobs/render-scene`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });

      let blob: Blob;
      let renderedClipId: string | undefined;

      if (jobResp.ok) {
        const jobData = await jobResp.json().catch(() => ({}));
        if (typeof jobData?.job_id !== "string" || !jobData.job_id) {
          setRenderError("Backend started job but did not return job_id.");
          return;
        }
        const polled = await pollRenderJob(base, jobData.job_id, controller.signal);
        if (!polled.ok) {
          setRenderError(polled.error);
          return;
        }
        renderedClipId = polled.clipId;
        const clipResp = await fetch(`${base}/clips/${encodeURIComponent(polled.clipId)}`, {
          method: "GET",
          signal: controller.signal,
        });
        if (!clipResp.ok) {
          setRenderError(await extractBackendError(clipResp));
          return;
        }
        blob = await clipResp.blob();
      } else if (jobResp.status === 404) {
        // Fallback to synchronous /render for older backend
        const response = await fetch(`${base}/render`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          setRenderError(await extractBackendError(response));
          return;
        }

        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          setRenderError(await extractBackendError(response));
          return;
        }
        blob = await response.blob();
      } else {
        setRenderError(await extractBackendError(jobResp));
        return;
      }

      if (blob.size === 0) {
        setRenderError("Backend returned an empty video response.");
        return;
      }

      const durationMs = Math.round(performance.now() - startedAt);
      const renderedAt = new Date().toISOString();
      const url = URL.createObjectURL(blob);
      latestRenderBlobRef.current = blob;

      let savedVideoId: string | undefined;
      try {
        const videoTitle =
          sceneIdxForError !== null && scenes[sceneIdxForError]
            ? `${lessonTitle || topic || "Lesson"} — ${scenes[sceneIdxForError].title}`
            : lessonTitle || topic || "Rendered Explainer Video";
        const saved = await persistRenderedVideoToLibrary({
          base,
          blob,
          clipId: renderedClipId,
          title: videoTitle,
          filename: `${videoTitle.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase().slice(0, 80)}.mp4`,
          aspectRatio,
          voice: effectiveVoice,
          quality,
          sceneCount: 1,
          kind: "lesson",
          renderDurationMs: durationMs,
        });
        savedVideoId = saved.id;
      } catch (saveErr) {
        setDokployDbError(
          saveErr instanceof Error ? saveErr.message : "Could not auto-save rendered video."
        );
      }

      replaceBlobUrl({
        blobUrl: url,
        fileSizeBytes: blob.size,
        durationMs,
        voice: effectiveVoice,
        quality,
        aspectRatio,
        sceneCount: 1,
        renderedAt,
        savedVideoId,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setRenderError(formatRenderNetworkError(base, "/render", err));
    } finally {
      setIsRendering(false);
    }
  };

  const renderFullLesson = async () => {
    if (isRendering || scenes.length === 0) return;

    const base = normalizeUrl(backendUrl);
    if (!base) {
      setActiveTab("render");
      setRenderError("Please enter a valid Backend API URL (e.g., https://render.yourdomain.com).");
      return;
    }

    renderAbortRef.current?.abort();
    const controller = new AbortController();
    renderAbortRef.current = controller;

    setActiveTab("render");
    setIsRendering(true);
    setIsStitching(false);
    setRenderError(null);
    setFailedSceneIndex(null);
    setFixError(null);
    setFixSummary(null);

    const startedAt = performance.now();
    const workingScenes = scenes.map((s) => ({ ...s }));
    const initialProgress: SceneRenderProgress[] = workingScenes.map((s) => ({
      sceneId: s.id,
      title: s.title,
      engine: s.engine ?? "manim",
      sceneType: s.sceneType,
      visualEngine: s.visualEngine,
      stage: "queued",
      healAttempt: 0,
      maxHealAttempts: autoHeal ? MAX_AUTO_HEAL_ATTEMPTS : 0,
    }));
    setSceneProgress(initialProgress);

    const updateProgress = (index: number, patch: Partial<SceneRenderProgress>) => {
      setSceneProgress((prev) =>
        prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
      );
    };

    const clipIds: string[] = [];

    try {
      for (let i = 0; i < workingScenes.length; i++) {
        if (controller.signal.aborted) return;

        let currentCode = workingScenes[i].manimCode;
        const maxAttempts = autoHeal ? MAX_AUTO_HEAL_ATTEMPTS : 0;
        let renderedClipId: string | null = null;
        let lastErr = "";

        for (let attempt = 0; attempt <= maxAttempts; attempt++) {
          if (controller.signal.aborted) return;

          updateProgress(i, {
            stage: "rendering",
            healAttempt: attempt,
          });

          const cleanedNarration = sanitizeNarrationForTts(workingScenes[i].narration);
          const effectiveVoice = resolveCompatibleVoice(cleanedNarration, voice);

          const sceneEngine: RenderEngine = workingScenes[i].engine ?? "manim";
          const sceneBeats =
            Array.isArray(workingScenes[i].narrationBeats) &&
            workingScenes[i].narrationBeats!.length >= 2
              ? workingScenes[i].narrationBeats!.map((b) => sanitizeNarrationForTts(b) || b)
              : null;

          let extAudio: {
            audio_base64: string | null;
            audio_mime_type: string | null;
            beat_durations_ms: number[] | null;
          } = {
            audio_base64: null,
            audio_mime_type: null,
            beat_durations_ms: null,
          };
          if (voiceEngine !== "edge") {
            try {
              extAudio = await synthesizeExternalAudio(
                cleanedNarration || workingScenes[i].narration,
                voiceEngine,
                effectiveVoice,
                geminiVoice,
                voiceRate,
                controller.signal,
                {
                  beats: sceneEngine === "motion_html" ? sceneBeats : null,
                  speakerPersona,
                  customSpeakerPersona,
                  narrationLanguage: resolveNarrationLanguage(effectiveVoice),
                }
              );
            } catch (ttsErr) {
              if (ttsErr instanceof DOMException && ttsErr.name === "AbortError") return;
              lastErr = ttsErr instanceof Error ? ttsErr.message : String(ttsErr);
              break;
            }
          }

          const outcome = await renderSceneClipOnBackend(
            base,
            {
              narration: cleanedNarration || workingScenes[i].narration,
              narration_beats: sceneBeats,
              manim_code: currentCode,
              engine: sceneEngine,
              html_code: sceneEngine === "motion_html" ? currentCode : null,
              voice: effectiveVoice,
              voice_rate: voiceRate,
              voice_pitch: voicePitch,
              audio_base64: extAudio.audio_base64,
              audio_mime_type: extAudio.audio_mime_type,
              beat_durations_ms: extAudio.beat_durations_ms,
              quality,
              scene_name: "GeneratedScene",
              aspect_ratio: aspectRatio,
              subtitles,
              enable_audio_polish: enableAudioPolish,
              svg_diagram: workingScenes[i].svgDiagram ?? null,
            },
            controller.signal
          );

          if (outcome.ok) {
            renderedClipId = outcome.clipId;
            updateProgress(i, {
              stage: "done",
              durationSec: outcome.durationSec,
            });
            break;
          }

          if (outcome.isNotFound) {
            throw new Error(outcome.error);
          }

          lastErr = outcome.error;

          if (isNonCodeRenderError(lastErr)) {
            break;
          }

          if (attempt < maxAttempts) {
            updateProgress(i, {
              stage: "healing",
              healAttempt: attempt + 1,
            });

            try {
              const repaired = await requestCodeFix(
                currentCode,
                lastErr,
                workingScenes[i].narration,
                workingScenes[i].sceneType,
                sceneEngine
              );
              currentCode = repaired.manim_code;
              workingScenes[i] = { ...workingScenes[i], manimCode: currentCode };

              setScenes([...workingScenes]);
              if (activeProjectId) {
                syncHistoryItem(activeProjectId, { scenes: [...workingScenes] });
              }
              updateProgress(i, { lastFixSummary: repaired.fix_summary });
            } catch (healErr) {
              lastErr = `${lastErr}\n\n(Auto-heal failed: ${
                healErr instanceof Error ? healErr.message : String(healErr)
              })`;
              break;
            }
          }
        }

        if (!renderedClipId) {
          updateProgress(i, { stage: "failed", error: lastErr });
          setFailedSceneIndex(i);
          setActiveSceneIndex(i);
          setRenderError(lastErr || `Scene ${i + 1} failed to render.`);
          return;
        }

        clipIds.push(renderedClipId);
      }

      if (controller.signal.aborted) return;
      setIsStitching(true);

      const blob = await stitchClipsOnBackend(base, clipIds, controller.signal);

      const durationMs = Math.round(performance.now() - startedAt);
      const renderedAt = new Date().toISOString();
      const url = URL.createObjectURL(blob);
      latestRenderBlobRef.current = blob;

      let savedVideoId: string | undefined;
      try {
        const videoTitle = lessonTitle || topic || "Rendered Lesson Video";
        const saved = await persistRenderedVideoToLibrary({
          base,
          blob,
          clipId: clipIds.length === 1 ? clipIds[0] : undefined,
          title: videoTitle,
          filename: `${videoTitle.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase().slice(0, 80)}.mp4`,
          aspectRatio,
          voice,
          quality,
          sceneCount: clipIds.length,
          kind: "lesson",
          renderDurationMs: durationMs,
        });
        savedVideoId = saved.id;
      } catch (saveErr) {
        setDokployDbError(
          saveErr instanceof Error ? saveErr.message : "Could not auto-save rendered lesson."
        );
      }

      replaceBlobUrl({
        blobUrl: url,
        fileSizeBytes: blob.size,
        durationMs,
        voice,
        quality,
        aspectRatio,
        sceneCount: clipIds.length,
        renderedAt,
        savedVideoId,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setRenderError(formatRenderNetworkError(base, "/render-scene", err));
    } finally {
      setIsRendering(false);
      setIsStitching(false);
    }
  };

  // Phase 3: Multi-Project Sequential Queue Factory (supports both pre-edited projects & fresh topics)
  const startBatchQueue = async () => {
    const base = normalizeUrl(backendUrl);
    if (!base || batchItems.length === 0 || isBatchRunning) return;

    batchAbortRef.current?.abort();
    const controller = new AbortController();
    batchAbortRef.current = controller;

    setIsBatchRunning(true);

    const items = [...batchItems];
    for (let i = 0; i < items.length; i++) {
      if (controller.signal.aborted) break;
      if (items[i].status === "done") continue;

      const proj = items[i];
      const itemMode: StudioMode = proj.mode === "single" ? "single" : "lesson";
      const itemVoice: VoiceId = proj.voice ?? voice;
      const itemVoiceEngine: VoiceEngine = proj.voiceEngine ?? voiceEngine;
      const itemGeminiVoice: GeminiVoiceId = proj.geminiVoice ?? geminiVoice;
      const itemSpeakerPersona: SpeakerPersonaId = proj.speakerPersona ?? speakerPersona;
      const itemCustomSpeakerPersona: string = proj.customSpeakerPersona ?? customSpeakerPersona;
      const itemVoiceRate: VoiceRate = proj.voiceRate ?? voiceRate;
      const itemVoicePitch: VoicePitch = proj.voicePitch ?? voicePitch;
      const itemQuality: RenderQuality = proj.quality ?? quality;
      const itemAspect: AspectRatio = proj.aspectRatio ?? aspectRatio;
      const itemSubtitles: boolean = proj.subtitles ?? subtitles;
      const itemLength: VideoLength = proj.length ?? videoLength;
      const itemTemplate: TeachingTemplate = proj.teachingTemplate ?? teachingTemplate;
      const itemSubject: ScienceSubject = proj.subject ?? subject;
      const itemEngineMode: EngineMode = proj.engineMode ?? engineMode;
      const narrationLanguage = resolveNarrationLanguage(itemVoice);
      const itemIsRtl = isRtlVoiceSelected(itemVoice, proj.topic);

      setBatchCurrentIndex(i);

      try {
        let workingScenes: LessonScene[] = [];
        let lessonTitleStr = proj.lessonTitle || proj.topic;
        const hasPrebuiltLesson = Array.isArray(proj.scenes) && proj.scenes.length > 0;
        const hasPrebuiltSingle =
          itemMode === "single" && Boolean(proj.narration?.trim() && proj.manimCode?.trim());

        if (hasPrebuiltLesson) {
          // Skip Gemini generation: render the user's exact edited scenes directly in sequence
          workingScenes = proj.scenes!.map((s) => ({ ...s }));
          setBatchItems((prev) =>
            prev.map((item, idx) =>
              idx === i
                ? {
                    ...item,
                    status: "rendering",
                    error: undefined,
                    sceneCount: workingScenes.length,
                  }
                : item
            )
          );
        } else if (hasPrebuiltSingle) {
          const singleEng: RenderEngine =
            proj.singleEngine === "motion_html" ? "motion_html" : "manim";
          workingScenes = [
            {
              id: createId("scene"),
              title: lessonTitleStr || "Single Scene",
              role: "derivation",
              engine: singleEng,
              sceneType: proj.manimCode!.includes("ThreeDScene") ? "3d" : "2d",
              visualEngine: proj.manimCode!.includes("ThreeDScene") ? "manim_3d" : "manim_2d",
              visualPlan: "Single scene project.",
              narration: proj.narration!,
              manimCode: proj.manimCode!,
            },
          ];
          setBatchItems((prev) =>
            prev.map((item, idx) =>
              idx === i ? { ...item, status: "rendering", error: undefined, sceneCount: 1 } : item
            )
          );
        } else {
          // Fresh queued topic: generate script + scenes first with its own project settings
          setBatchItems((prev) =>
            prev.map((item, idx) =>
              idx === i ? { ...item, status: "generating", error: undefined } : item
            )
          );

          if (itemMode === "single") {
            const genResp = await fetch("/api/generate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                topic: proj.topic,
                length: itemLength,
                aspect_ratio: itemAspect,
                narration_language: narrationLanguage,
                speaker_persona: itemSpeakerPersona,
                custom_speaker_persona: itemCustomSpeakerPersona,
                engine_mode: itemEngineMode,
                is_rtl: itemIsRtl,
              }),
            });
            const genData = await genResp.json().catch(() => ({}));
            if (!genResp.ok) {
              throw new Error(
                typeof genData?.error === "string"
                  ? genData.error
                  : `Generation failed with HTTP ${genResp.status}.`
              );
            }
            const nextNar = String(genData.narration ?? "").trim();
            const nextCode = String(genData.manim_code ?? "").trim();
            const nextEng: RenderEngine =
              itemEngineMode === "manim_only"
                ? "manim"
                : itemEngineMode === "motion_only"
                  ? "motion_html"
                  : genData.engine === "motion_html"
                    ? "motion_html"
                    : "manim";
            if (!nextNar || !nextCode) {
              throw new Error("No narration or code generated for topic.");
            }
            workingScenes = [
              {
                id: createId("scene"),
                title: proj.topic.slice(0, 60),
                role: "derivation",
                engine: nextEng,
                sceneType: nextCode.includes("ThreeDScene") ? "3d" : "2d",
                visualEngine: nextCode.includes("ThreeDScene") ? "manim_3d" : "manim_2d",
                visualPlan: "Single scene explainer.",
                narration: nextNar,
                manimCode: nextCode,
              },
            ];
            lessonTitleStr = proj.topic.slice(0, 80);
          } else {
            const genResp = await fetch("/api/generate-lesson", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                topic: proj.topic,
                subject: itemSubject,
                teaching_template: itemTemplate,
                length: itemLength,
                aspect_ratio: itemAspect,
                enable_3d: enable3D,
                enable_science_packs: enableSciencePacks,
                narration_language: narrationLanguage,
                speaker_persona: itemSpeakerPersona,
                custom_speaker_persona: itemCustomSpeakerPersona,
                engine_mode: itemEngineMode,
                is_rtl: itemIsRtl,
              }),
            });

            const genData = await genResp.json().catch(() => ({}));
            if (!genResp.ok) {
              throw new Error(
                typeof genData?.error === "string"
                  ? genData.error
                  : `Generation failed with HTTP ${genResp.status}.`
              );
            }

            const generatedScenes: LessonScene[] = Array.isArray(genData.scenes)
              ? genData.scenes.map(
                  (s: {
                    title?: string;
                    role?: SceneRole;
                    engine?: RenderEngine;
                    scene_type?: SceneType;
                    visual_engine?: VisualEngine;
                    visual_plan?: string;
                    narration?: string;
                    manim_code?: string;
                    svg_diagram?: string;
                  }) => {
                    const st: SceneType = s.scene_type === "3d" ? "3d" : "2d";
                    const eng: RenderEngine =
                      itemEngineMode === "manim_only"
                        ? "manim"
                        : itemEngineMode === "motion_only"
                          ? "motion_html"
                          : s.engine === "motion_html"
                            ? "motion_html"
                            : "manim";
                    return {
                      id: createId("scene"),
                      title: String(s.title ?? "Scene"),
                      role: s.role ?? "derivation",
                      engine: eng,
                      sceneType: st,
                      visualEngine: s.visual_engine ?? (st === "3d" ? "manim_3d" : "manim_2d"),
                      visualPlan: String(s.visual_plan ?? ""),
                      narration: String(s.narration ?? ""),
                      manimCode: String(s.manim_code ?? ""),
                      svgDiagram:
                        typeof s.svg_diagram === "string" && s.svg_diagram.trim().startsWith("<svg")
                          ? s.svg_diagram.trim()
                          : undefined,
                    };
                  }
                )
              : [];

            if (generatedScenes.length === 0) {
              throw new Error("No scenes generated for topic.");
            }

            workingScenes = generatedScenes;
            lessonTitleStr =
              typeof genData.lesson_title === "string" && genData.lesson_title.trim()
                ? genData.lesson_title.trim()
                : proj.topic;
          }

          setBatchItems((prev) =>
            prev.map((item, idx) =>
              idx === i
                ? {
                    ...item,
                    status: "rendering",
                    lessonTitle: lessonTitleStr,
                    sceneCount: workingScenes.length,
                    scenes: itemMode === "lesson" ? workingScenes : undefined,
                    narration: workingScenes[0]?.narration,
                    manimCode: workingScenes[0]?.manimCode,
                  }
                : item
            )
          );
        }

        // 2. Render each scene clip on the FastAPI backend (timeout-proof async job polling)
        const clipIds: string[] = [];

        for (let sIdx = 0; sIdx < workingScenes.length; sIdx++) {
          if (controller.signal.aborted) break;
          let currentCode = workingScenes[sIdx].manimCode;
          const maxAttempts = autoHeal ? MAX_AUTO_HEAL_ATTEMPTS : 0;
          let sceneClipId: string | null = null;
          let sceneErr = "";

          for (let attempt = 0; attempt <= maxAttempts; attempt++) {
            if (controller.signal.aborted) break;
            const cleanedSceneNar = sanitizeNarrationForTts(workingScenes[sIdx].narration);
            const effectiveSceneVoice = resolveCompatibleVoice(cleanedSceneNar, itemVoice);
            const sceneEngine: RenderEngine = workingScenes[sIdx].engine ?? "manim";
            const batchSceneBeats =
              Array.isArray(workingScenes[sIdx].narrationBeats) &&
              workingScenes[sIdx].narrationBeats!.length >= 2
                ? workingScenes[sIdx].narrationBeats!.map((b) => sanitizeNarrationForTts(b) || b)
                : null;

            let extSceneAudio: {
              audio_base64: string | null;
              audio_mime_type: string | null;
              beat_durations_ms: number[] | null;
            } = {
              audio_base64: null,
              audio_mime_type: null,
              beat_durations_ms: null,
            };
            if (itemVoiceEngine !== "edge") {
              try {
                extSceneAudio = await synthesizeExternalAudio(
                  cleanedSceneNar || workingScenes[sIdx].narration,
                  itemVoiceEngine,
                  effectiveSceneVoice,
                  itemGeminiVoice,
                  itemVoiceRate,
                  controller.signal,
                  {
                    beats: sceneEngine === "motion_html" ? batchSceneBeats : null,
                    speakerPersona: itemSpeakerPersona,
                    customSpeakerPersona: itemCustomSpeakerPersona,
                    narrationLanguage: resolveNarrationLanguage(effectiveSceneVoice),
                  }
                );
              } catch (ttsErr) {
                if (ttsErr instanceof DOMException && ttsErr.name === "AbortError") break;
                sceneErr = ttsErr instanceof Error ? ttsErr.message : String(ttsErr);
                break;
              }
            }

            const outcome = await renderSceneClipOnBackend(
              base,
              {
                narration: cleanedSceneNar || workingScenes[sIdx].narration,
                narration_beats: batchSceneBeats,
                manim_code: currentCode,
                engine: sceneEngine,
                html_code: sceneEngine === "motion_html" ? currentCode : null,
                voice: effectiveSceneVoice,
                voice_rate: itemVoiceRate,
                voice_pitch: itemVoicePitch,
                audio_base64: extSceneAudio.audio_base64,
                audio_mime_type: extSceneAudio.audio_mime_type,
                beat_durations_ms: extSceneAudio.beat_durations_ms,
                quality: itemQuality,
                scene_name: "GeneratedScene",
                aspect_ratio: itemAspect,
                subtitles: itemSubtitles,
                svg_diagram: workingScenes[sIdx].svgDiagram ?? null,
              },
              controller.signal
            );

            if (outcome.ok) {
              sceneClipId = outcome.clipId;
              workingScenes[sIdx] = { ...workingScenes[sIdx], manimCode: currentCode };
              break;
            }

            sceneErr = outcome.error;
            if (outcome.isNotFound || isNonCodeRenderError(sceneErr)) break;

            if (attempt < maxAttempts) {
              try {
                const rep = await requestCodeFix(
                  currentCode,
                  sceneErr,
                  workingScenes[sIdx].narration,
                  workingScenes[sIdx].sceneType,
                  sceneEngine
                );
                currentCode = rep.manim_code;
              } catch {
                break;
              }
            }
          }

          if (!sceneClipId) {
            throw new Error(`Scene ${sIdx + 1} render failed: ${sceneErr}`);
          }
          clipIds.push(sceneClipId);
        }

        if (controller.signal.aborted) break;

        // 3. Stitch scenes into final lesson MP4
        const blob = await stitchClipsOnBackend(base, clipIds, controller.signal);
        const blobUrl = URL.createObjectURL(blob);

        let linkedProjectId = proj.projectId;
        // Save newly generated project into Projects library automatically (avoid duplicate if already linked)
        if (!linkedProjectId) {
          const now = new Date().toISOString();
          const newProjId = createId("proj");
          linkedProjectId = newProjId;
          const histItem: HistoryItem = {
            id: newProjId,
            mode: itemMode,
            topic: proj.topic,
            lessonTitle: lessonTitleStr,
            subject: itemSubject,
            teachingTemplate: itemTemplate,
            length: itemLength,
            voice: itemVoice,
            quality: itemQuality,
            aspectRatio: itemAspect,
            enable3D,
            enableSciencePacks,
            subtitles: itemSubtitles,
            narration: workingScenes[0].narration,
            manimCode: workingScenes[0].manimCode,
            scenes: itemMode === "lesson" ? workingScenes : [],
            createdAt: now,
            updatedAt: now,
          };
          setHistory((prev) => [histItem, ...prev].slice(0, 50));
        }

        // Auto-save completed sequential queue video into Dokploy SQLite DB (or local IndexedDB fallback)
        try {
          const videoTitle = lessonTitleStr || proj.topic || "Queued Lesson Video";
          await persistRenderedVideoToLibrary({
            base,
            blob,
            clipId: clipIds.length === 1 ? clipIds[0] : undefined,
            title: videoTitle,
            filename: `${videoTitle.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase().slice(0, 80)}.mp4`,
            topic: proj.topic,
            subject: itemSubject,
            aspectRatio: itemAspect,
            voice: itemVoice,
            quality: itemQuality,
            sceneCount: clipIds.length,
            kind: "lesson",
          });
        } catch (saveErr) {
          setDokployDbError(
            saveErr instanceof Error ? saveErr.message : "Could not auto-save queued video."
          );
        }

        setBatchItems((prev) =>
          prev.map((item, idx) =>
            idx === i
              ? {
                  ...item,
                  projectId: linkedProjectId,
                  status: "done",
                  renderedBlobUrl: blobUrl,
                  scenes: itemMode === "lesson" ? workingScenes : item.scenes,
                }
              : item
          )
        );
      } catch (err) {
        if (controller.signal.aborted) break;
        const msg = formatRenderNetworkError(base, "/render-scene", err);
        setBatchItems((prev) =>
          prev.map((item, idx) => (idx === i ? { ...item, status: "failed", error: msg } : item))
        );
      }
    }

    setIsBatchRunning(false);
  };

  const handleAddBatchItems = (topics: string[], subj: ScienceSubject) => {
    const newEntries: BatchQueueItem[] = topics.map((t) => ({
      id: createId("batch"),
      mode,
      topic: t,
      subject: subj,
      teachingTemplate,
      length: videoLength,
      voice,
      voiceEngine,
      geminiVoice,
      speakerPersona,
      customSpeakerPersona,
      voiceRate,
      voicePitch,
      quality,
      aspectRatio,
      subtitles,
      engineMode,
      status: "pending",
      sceneCount: videoLength === "long" ? 7 : videoLength === "medium" ? 5 : 3,
      createdAt: new Date().toISOString(),
    }));
    setBatchItems((prev) => [...prev, ...newEntries]);
  };

  const handleQueueDraftTopic = () => {
    const trimmed = topic.trim();
    if (!trimmed) return;
    const entry: BatchQueueItem = {
      id: createId("batch"),
      mode,
      topic: trimmed,
      subject,
      teachingTemplate,
      length: videoLength,
      voice,
      voiceEngine,
      geminiVoice,
      speakerPersona,
      customSpeakerPersona,
      voiceRate,
      voicePitch,
      quality,
      aspectRatio,
      subtitles,
      engineMode,
      status: "pending",
      sceneCount: mode === "single" ? 1 : videoLength === "long" ? 7 : videoLength === "medium" ? 5 : 3,
      createdAt: new Date().toISOString(),
    };
    setBatchItems((prev) => [...prev, entry]);
    setTopic("");
    window.requestAnimationFrame(() => {
      topicInputRef.current?.focus();
    });
  };

  const handleQueueCurrentProject = () => {
    const hasScenes = mode === "lesson" && scenes.length > 0;
    const hasSingle = mode === "single" && narration.trim() && manimCode.trim();
    if (!hasScenes && !hasSingle) return;

    const entry: BatchQueueItem = {
      id: createId("batch"),
      projectId: activeProjectId ?? undefined,
      mode,
      topic: topic.trim() || lessonTitle.trim() || "Untitled Project",
      lessonTitle: lessonTitle.trim() || topic.trim() || "Untitled Project",
      subject,
      teachingTemplate,
      length: videoLength,
      voice,
      voiceEngine,
      geminiVoice,
      speakerPersona,
      customSpeakerPersona,
      voiceRate,
      voicePitch,
      quality,
      aspectRatio,
      subtitles,
      engineMode,
      singleEngine,
      status: "pending",
      sceneCount: hasScenes ? scenes.length : 1,
      scenes: hasScenes ? scenes.map((s) => ({ ...s })) : undefined,
      narration: hasScenes ? scenes[0].narration : narration,
      manimCode: hasScenes ? scenes[0].manimCode : manimCode,
      createdAt: new Date().toISOString(),
    };
    setBatchItems((prev) => [...prev, entry]);
    setActiveTab("batch");
    setMobileView("workspace");
  };

  const handleQueueHistoryProject = (item: HistoryItem) => {
    const entry: BatchQueueItem = {
      id: createId("batch"),
      projectId: item.id,
      mode: item.mode,
      topic: item.topic,
      lessonTitle: item.lessonTitle,
      subject: item.subject,
      teachingTemplate: item.teachingTemplate ?? "standard",
      length: item.length,
      voice: item.voice,
      quality: item.quality,
      aspectRatio: item.aspectRatio,
      subtitles: item.subtitles,
      engineMode: item.engineMode,
      singleEngine: item.singleEngine,
      status: "pending",
      sceneCount: item.mode === "lesson" ? item.scenes.length : 1,
      scenes: item.mode === "lesson" ? item.scenes.map((s) => ({ ...s })) : undefined,
      narration: item.narration,
      manimCode: item.manimCode,
      createdAt: new Date().toISOString(),
    };
    setBatchItems((prev) => [...prev, entry]);
    setActiveTab("batch");
  };

  const handleQueueAllHistoryProjects = () => {
    if (history.length === 0) return;
    const entries: BatchQueueItem[] = history.map((item) => ({
      id: createId("batch"),
      projectId: item.id,
      mode: item.mode,
      topic: item.topic,
      lessonTitle: item.lessonTitle,
      subject: item.subject,
      teachingTemplate: item.teachingTemplate ?? "standard",
      length: item.length,
      voice: item.voice,
      quality: item.quality,
      aspectRatio: item.aspectRatio,
      subtitles: item.subtitles,
      engineMode: item.engineMode,
      singleEngine: item.singleEngine,
      status: "pending",
      sceneCount: item.mode === "lesson" ? item.scenes.length : 1,
      scenes: item.mode === "lesson" ? item.scenes.map((s) => ({ ...s })) : undefined,
      narration: item.narration,
      manimCode: item.manimCode,
      createdAt: new Date().toISOString(),
    }));
    setBatchItems((prev) => [...prev, ...entries]);
    setActiveTab("batch");
  };

  const handleMoveBatchItem = (index: number, direction: "up" | "down") => {
    setBatchItems((prev) => {
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleRetryBatchItem = (id: string) => {
    setBatchItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: "pending", error: undefined } : item))
    );
  };

  const handleOpenQueueItemInEditor = (item: BatchQueueItem) => {
    setActiveProjectId(item.projectId ?? null);
    setMode(item.mode ?? "lesson");
    setTopic(item.topic);
    setLessonTitle(item.lessonTitle || item.topic);
    setSubject(item.subject);
    if (item.teachingTemplate) setTeachingTemplate(item.teachingTemplate);
    if (item.length) setVideoLength(item.length);
    if (item.voice) setVoice(item.voice);
    if (item.quality) setQuality(item.quality);
    if (item.aspectRatio) setAspectRatio(item.aspectRatio);
    if (typeof item.subtitles === "boolean") setSubtitles(item.subtitles);
    if (item.engineMode) setEngineMode(item.engineMode);
    if (item.singleEngine) setSingleEngine(item.singleEngine);
    if (Array.isArray(item.scenes) && item.scenes.length > 0) {
      setScenes(item.scenes.map((s) => ({ ...s })));
      setActiveSceneIndex(0);
      setNarration(item.scenes[0].narration);
      setManimCode(item.scenes[0].manimCode);
    } else if (item.narration || item.manimCode) {
      setScenes([]);
      setNarration(item.narration ?? "");
      setManimCode(item.manimCode ?? "");
    }
    setActiveTab("editor");
  };

  const handleRender = () => {
    if (mode === "lesson") {
      void renderFullLesson();
    } else {
      void renderSingleClip(
        narration,
        manimCode,
        null,
        undefined,
        singleEngine,
        singleNarrationBeats
      );
    }
  };

  const handlePreviewActiveScene = () => {
    const active = scenes[activeSceneIndex];
    if (!active) return;
    void renderSingleClip(
      active.narration,
      active.manimCode,
      activeSceneIndex,
      active.svgDiagram,
      active.engine ?? "manim",
      active.narrationBeats
    );
  };

  const handleCancelRender = () => {
    renderAbortRef.current?.abort();
    setIsRendering(false);
    setIsStitching(false);
  };

  const handleManualAutoFix = async () => {
    if (isFixingCode || !renderError) return;

    const targetIdx = mode === "lesson" ? failedSceneIndex ?? activeSceneIndex : null;
    const targetScene = targetIdx !== null ? scenes[targetIdx] : null;
    const brokenCode = targetScene ? targetScene.manimCode : manimCode;
    const targetNarration = targetScene ? targetScene.narration : narration;
    const targetType: SceneType = targetScene ? targetScene.sceneType : "2d";
    const targetEngine: RenderEngine = targetScene
      ? targetScene.engine ?? "manim"
      : singleEngine;

    if (!brokenCode.trim()) return;

    setIsFixingCode(true);
    setFixError(null);

    try {
      const repaired = await requestCodeFix(
        brokenCode,
        renderError,
        targetNarration,
        targetType,
        targetEngine
      );

      if (targetIdx !== null && targetScene) {
        const nextScenes = scenes.map((s, idx) =>
          idx === targetIdx ? { ...s, manimCode: repaired.manim_code } : s
        );
        setScenes(nextScenes);
        if (activeProjectId) {
          syncHistoryItem(activeProjectId, { scenes: nextScenes });
        }
      } else {
        setManimCode(repaired.manim_code);
        if (activeProjectId) {
          syncHistoryItem(activeProjectId, { manimCode: repaired.manim_code });
        }
      }

      setFixSummary(repaired.fix_summary);
      setRenderError(null);
    } catch (err) {
      setFixError(err instanceof Error ? err.message : "Failed to auto-fix scene code.");
    } finally {
      setIsFixingCode(false);
    }
  };

  const handleUpdateScene = (
    index: number,
    updates: Partial<
      Pick<
        LessonScene,
        "title" | "engine" | "sceneType" | "visualEngine" | "narration" | "manimCode" | "svgDiagram"
      >
    >
  ) => {
    setScenes((prev) => {
      const next = prev.map((scene, idx) => (idx === index ? { ...scene, ...updates } : scene));
      if (activeProjectId) {
        syncHistoryItem(activeProjectId, { scenes: next });
      }
      return next;
    });
  };

  const handleAddScene = () => {
    const useMotionHtml = engineMode === "motion_only" || engineMode === "viral_paper";
    const newScene: LessonScene = {
      id: createId("scene"),
      title: `Scene ${scenes.length + 1}`,
      role: "derivation",
      engine: useMotionHtml ? "motion_html" : "manim",
      sceneType: "2d",
      visualEngine: "manim_2d",
      visualPlan: useMotionHtml
        ? "Custom Motion HTML animated card."
        : "Custom board explanation scene.",
      narration: "Let's look closely at the next step of this concept.",
      manimCode: useMotionHtml ? BLANK_MOTION_HTML_TEMPLATE : BLANK_MANIM_TEMPLATE,
    };
    const next = [...scenes, newScene];
    setScenes(next);
    setActiveSceneIndex(next.length - 1);
    if (activeProjectId) {
      syncHistoryItem(activeProjectId, { scenes: next });
    }
  };

  const handleDeleteScene = (index: number) => {
    if (scenes.length <= 1) return;
    const next = scenes.filter((_, idx) => idx !== index);
    setScenes(next);
    setActiveSceneIndex(Math.max(0, Math.min(activeSceneIndex, next.length - 1)));
    if (activeProjectId) {
      syncHistoryItem(activeProjectId, { scenes: next });
    }
  };

  const handleLessonTitleChange = (value: string) => {
    setLessonTitle(value);
    if (activeProjectId) {
      syncHistoryItem(activeProjectId, { lessonTitle: value });
    }
  };

  const handleNarrationChange = (value: string) => {
    setNarration(value);
    if (activeProjectId) {
      syncHistoryItem(activeProjectId, { narration: value });
    }
  };

  const handleManimCodeChange = (value: string) => {
    setManimCode(value);
    if (activeProjectId) {
      syncHistoryItem(activeProjectId, { manimCode: value });
    }
  };

  const handleSelectHistory = (item: HistoryItem) => {
    setActiveProjectId(item.id);
    setMode(item.mode);
    setTopic(item.topic);
    setLessonTitle(item.lessonTitle);
    setSubject(item.subject);
    setTeachingTemplate(item.teachingTemplate || "standard");
    setVideoLength(item.length);
    setVoice(item.voice);
    setQuality(item.quality);
    setAspectRatio(item.aspectRatio);
    setEnable3D(item.enable3D);
    setEnableSciencePacks(item.enableSciencePacks);
    setSubtitles(item.subtitles);
    setEngineMode(item.engineMode ?? "auto");
    setSingleEngine(item.singleEngine ?? "manim");
    setNarration(item.narration);
    setManimCode(item.manimCode);
    setScenes(item.scenes);
    setActiveSceneIndex(0);
    setSceneProgress([]);
    setRenderError(null);
    setFailedSceneIndex(null);
    setFixError(null);
    setFixSummary(null);
    setExpandError(null);
    setGenerationError(null);
    setVisualError(null);
    replaceBlobUrl(null);
    setActiveTab("editor");
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeProjectId === id) {
      setActiveProjectId(null);
    }
  };

  const handleClearHistory = () => {
    setHistory([]);
    setActiveProjectId(null);
  };

  const handleSaveCurrentRender = async () => {
    if (!renderResult || !latestRenderBlobRef.current || isSavingVideo) return;
    const base = normalizeUrl(backendUrl);
    setIsSavingVideo(true);
    setDokployDbError(null);
    try {
      const videoTitle = lessonTitle || topic || "Rendered Explainer Video";
      const saved = await persistRenderedVideoToLibrary({
        base,
        blob: latestRenderBlobRef.current,
        title: videoTitle,
        filename: `${videoTitle.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase().slice(0, 80)}.mp4`,
        aspectRatio: renderResult.aspectRatio,
        voice: renderResult.voice,
        quality: renderResult.quality,
        sceneCount: renderResult.sceneCount,
        kind: "lesson",
        renderDurationMs: renderResult.durationMs,
      });
      setRenderResult((prev) => (prev ? { ...prev, savedVideoId: saved.id } : prev));
    } catch (err) {
      setDokployDbError(err instanceof Error ? err.message : "Could not save video to library.");
    } finally {
      setIsSavingVideo(false);
    }
  };

  const handleRenameSavedVideo = async (id: string, nextTitle: string) => {
    if (id.startsWith("local_")) {
      await renameLocalSavedVideo(id, nextTitle);
      setSavedVideos((prev) =>
        prev.map((v) => (v.id === id ? { ...v, title: nextTitle.trim() || v.title } : v))
      );
      return;
    }
    const base = normalizeUrl(backendUrl);
    const updated = await renameDokployVideo(base, id, nextTitle);
    setSavedVideos((prev) => prev.map((v) => (v.id === id ? updated : v)));
  };

  const handleDeleteSavedVideo = async (id: string) => {
    if (id.startsWith("local_")) {
      await deleteLocalSavedVideo(id);
    } else {
      const base = normalizeUrl(backendUrl);
      await deleteDokployVideo(base, id);
    }
    setSavedVideos((prev) => prev.filter((v) => v.id !== id));
    setRenderResult((prev) =>
      prev && prev.savedVideoId === id ? { ...prev, savedVideoId: undefined } : prev
    );
  };

  const handleClearSavedVideos = async () => {
    const base = normalizeUrl(backendUrl);
    await Promise.allSettled([
      clearLocalSavedVideos(),
      base ? clearAllDokployVideos(base) : Promise.resolve(),
    ]);
    setSavedVideos([]);
    setRenderResult((prev) => (prev ? { ...prev, savedVideoId: undefined } : prev));
  };

  // === DOKPLOY CHANNEL BRANDING & AUTOMATED MULTI-PAPER CAMPAIGN HANDLERS ===
  const handleSaveBrandSettings = async (payload: {
    channelName: string;
    badgeText: string;
    accentColor: string;
    thumbnailStyle: ThumbnailStyle;
  }) => {
    const base = normalizeUrl(backendUrl);
    if (!base) return;
    setBrandSaving(true);
    setBrandError(null);
    try {
      const updated = await saveDokployBrand(base, payload);
      setBrandSettings(updated);
    } catch (err) {
      setBrandError(err instanceof Error ? err.message : "Failed to save brand settings.");
    } finally {
      setBrandSaving(false);
    }
  };

  const handleUploadBrandLogo = async (dataUrl: string) => {
    const base = normalizeUrl(backendUrl);
    if (!base) throw new Error("Connect your Dokploy backend first.");
    setBrandSaving(true);
    setBrandError(null);
    try {
      const updated = await uploadDokployBrandLogo(base, dataUrl);
      setBrandSettings(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to upload logo.";
      setBrandError(msg);
      throw err;
    } finally {
      setBrandSaving(false);
    }
  };

  const handleDeleteBrandLogo = async () => {
    const base = normalizeUrl(backendUrl);
    if (!base) return;
    setBrandSaving(true);
    setBrandError(null);
    try {
      const updated = await deleteDokployBrandLogo(base);
      setBrandSettings(updated);
    } catch (err) {
      setBrandError(err instanceof Error ? err.message : "Failed to remove logo.");
    } finally {
      setBrandSaving(false);
    }
  };

  const handleAddCampaignPapers = (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => {
      const m = f.type || "";
      return m === "application/pdf" || m.startsWith("image/") || f.name.toLowerCase().endsWith(".pdf");
    });
    if (list.length === 0) return;
    const items: CampaignPaperItem[] = list.map((file) => ({
      id: createId("cp"),
      file,
      name: file.name,
      sizeBytes: file.size,
      status: "queued",
    }));
    setCampaignPaperQueue((prev) => [...prev, ...items]);
    if (!campaignName.trim() && list[0]) {
      setCampaignName(list[0].name.replace(/\.[^.]+$/, "") + (list.length > 1 ? ` + ${list.length - 1} Papers` : ""));
    }
  };

  const handleToggleCampaignPlatform = (key: PlatformExportKey) => {
    setCampaignSelectedPlatforms((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleDeleteCampaignRecord = async (campaignId: string) => {
    const base = normalizeUrl(backendUrl);
    if (!base) return;
    await deleteDokployCampaign(base, campaignId);
    setCampaignHistory((prev) => prev.filter((c) => c.id !== campaignId));
  };

  const stitchClipsToClipIdOnServer = async (
    base: string,
    clipIds: string[],
    signal: AbortSignal
  ): Promise<string> => {
    if (clipIds.length === 1) return clipIds[0];
    const jobResp = await fetch(`${base}/jobs/stitch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ clip_ids: clipIds }),
    });
    if (!jobResp.ok) {
      throw new Error(`Stitch job failed: ${await extractBackendError(jobResp)}`);
    }
    const jobData = await jobResp.json().catch(() => ({}));
    if (typeof jobData?.job_id !== "string" || !jobData.job_id) {
      throw new Error("Stitch job did not return a job_id.");
    }
    const polled = await pollRenderJob(base, jobData.job_id, signal);
    if (!polled.ok) {
      throw new Error(`FFmpeg Stitch Error: ${polled.error}`);
    }
    return polled.clipId;
  };

  const formatChapterTimestamp = (seconds: number): string => {
    const s = Math.max(0, Math.floor(seconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  const waitWhileCampaignPaused = async (signal: AbortSignal) => {
    while (campaignPausedRef.current && !signal.aborted) {
      await new Promise((r) => window.setTimeout(r, 350));
    }
  };

  const handleStartCampaign = async () => {
    const base = normalizeUrl(backendUrl);
    if (!base || campaignPaperQueue.length === 0 || campaignSelectedPlatforms.length === 0) return;

    const activeOptions = PLATFORM_EXPORT_OPTIONS.filter((o) =>
      campaignSelectedPlatforms.includes(o.key)
    );
    if (activeOptions.length === 0) return;

    const uniqueAspects = Array.from(new Set(activeOptions.map((o) => o.aspectRatio))) as AspectRatio[];
    const fullFormatOptions = activeOptions.filter((o) => o.kind === "full_paper");
    const shortFormatOptions = activeOptions.filter((o) => o.kind === "question_short");

    const cid = createId("camp");
    const campTitle = campaignName.trim() || `Exam Paper Campaign (${new Date().toLocaleDateString()})`;
    const createdAt = Date.now();
    const controller = new AbortController();
    campaignAbortRef.current = controller;
    campaignPausedRef.current = false;

    const queueSnapshot = campaignPaperQueue.map((p) => ({ ...p }));
    const totalPapers = queueSnapshot.length;
    let completedPapers = 0;
    let totalVideosSaved = 0;

    setCampaignRunProgress({
      active: true,
      paused: false,
      campaignId: cid,
      campaignName: campTitle,
      paperIndex: 0,
      totalPapers,
      activePaperName: queueSnapshot[0]?.name || "",
      activeQuestionLabel: "",
      activeFormatLabel: "",
      videosSaved: 0,
      statusMessage: "Initializing campaign in Dokploy SQLite database...",
    });

    await upsertDokployCampaign(base, {
      id: cid,
      name: campTitle,
      status: "running",
      totalPapers,
      completedPapers: 0,
      totalVideos: 0,
      platforms: campaignSelectedPlatforms,
      config: { solverEngine: paperSolverEngine, explainQuestionFirst },
      createdAt,
    }).catch(() => undefined);

    const updatePaperStatus = (paperId: string, patch: Partial<CampaignPaperItem>) => {
      setCampaignPaperQueue((prev) =>
        prev.map((item) => (item.id === paperId ? { ...item, ...patch } : item))
      );
    };

    try {
      for (let pIdx = 0; pIdx < queueSnapshot.length; pIdx++) {
        if (controller.signal.aborted) break;
        await waitWhileCampaignPaused(controller.signal);
        if (controller.signal.aborted) break;

        const paperItem = queueSnapshot[pIdx];
        if (paperItem.status === "done") {
          completedPapers += 1;
          continue;
        }

        let paperVideosCount = 0;
        updatePaperStatus(paperItem.id, {
          status: "parsing",
          error: undefined,
          progressText: "Extracting pages & reading exam questions...",
        });
        setCampaignRunProgress((prev) => ({
          ...prev,
          paperIndex: pIdx,
          activePaperName: paperItem.name,
          activeQuestionLabel: "",
          activeFormatLabel: "",
          statusMessage: `Parsing paper ${pIdx + 1}/${totalPapers}: ${paperItem.name}`,
        }));

        try {
          // 1. Lazy rasterization of ONE paper at a time so 20-50 PDFs never exhaust RAM
          const pageImages = await renderPaperFileToPageImages(paperItem.file).catch(() => [] as string[]);
          const fileDataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ""));
            reader.onerror = () => reject(new Error("Could not read PDF/image file."));
            reader.readAsDataURL(paperItem.file);
          });
          const mime =
            paperItem.file.type ||
            (paperItem.file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/png");

          const parseResp = await fetch("/api/parse-paper", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              file_base64: fileDataUrl,
              mime_type: mime,
              file_name: paperItem.name,
            }),
          });
          const parseData = (await parseResp.json().catch(() => ({}))) as Record<string, unknown>;
          if (!parseResp.ok) {
            throw new Error(
              typeof parseData.error === "string" ? parseData.error : `Failed to parse ${paperItem.name}`
            );
          }

          const rawQuestions = Array.isArray(parseData.questions) ? parseData.questions : [];
          if (rawQuestions.length === 0) {
            throw new Error("No questions detected in this paper.");
          }
          const paperTitle =
            typeof parseData.paper_title === "string" && parseData.paper_title.trim()
              ? parseData.paper_title.trim()
              : paperItem.name.replace(/\.[^.]+$/, "");
          const paperSubject =
            typeof parseData.subject === "string" && parseData.subject.trim()
              ? parseData.subject.trim()
              : subject;
          const narrationLang = resolveNarrationLanguage(voice);
          const isRtlScript =
            voice.startsWith("ar-") || voice.startsWith("ur-") || voice.startsWith("fa-") || voice.startsWith("he-");

          updatePaperStatus(paperItem.id, {
            status: "solving",
            questionCount: rawQuestions.length,
            completedQuestions: 0,
            progressText: `Found ${rawQuestions.length} questions — solving & exporting...`,
          });

          // Track clips per aspect ratio for full lengthy video stitching + YouTube chapters
          const clipsByAspect: Record<AspectRatio, string[]> = {
            "16:9": [],
            "9:16": [],
            "1:1": [],
            "4:5": [],
          };
          const chapterEntriesByAspect: Record<AspectRatio, Array<{ startSec: number; label: string }>> = {
            "16:9": [],
            "9:16": [],
            "1:1": [],
            "4:5": [],
          };
          const elapsedByAspect: Record<AspectRatio, number> = {
            "16:9": 0,
            "9:16": 0,
            "1:1": 0,
            "4:5": 0,
          };

          for (let qIdx = 0; qIdx < rawQuestions.length; qIdx++) {
            if (controller.signal.aborted) break;
            await waitWhileCampaignPaused(controller.signal);
            if (controller.signal.aborted) break;

            const rq = rawQuestions[qIdx] as Record<string, unknown>;
            const qNum =
              typeof rq.number === "string" && rq.number.trim() ? rq.number.trim() : `Q${qIdx + 1}`;
            const qTitle =
              typeof rq.title === "string" && rq.title.trim() ? rq.title.trim() : `Question ${qIdx + 1}`;
            const qText = typeof rq.question_text === "string" ? rq.question_text.trim() : "";
            const diagramDesc =
              typeof rq.diagram_description === "string" ? rq.diagram_description.trim() : "";
            const pageNum = Math.max(1, Math.round(Number(rq.page_number) || 1));
            const pageImageUrl = pageImages[pageNum - 1] || pageImages[0] || "";
            const rawBbox = rq.bounding_box as PaperBoundingBox | undefined;
            const rawQBox = rq.question_box as PaperBoundingBox | undefined;

            const effectiveEngine: PaperSolverEngine =
              paperSolverEngine === "direct_pdf" && !pageImageUrl ? "paper_html" : paperSolverEngine;

            let croppedQuestionOrFigureUrl = "";
            if (effectiveEngine === "direct_pdf" && pageImageUrl && isValidBoundingBox(rawQBox)) {
              croppedQuestionOrFigureUrl =
                (await cropRegionFromPageImage(pageImageUrl, rawQBox, 18).catch(() => "")) || "";
            } else if (pageImageUrl && isValidBoundingBox(rawBbox)) {
              croppedQuestionOrFigureUrl =
                (await cropRegionFromPageImage(pageImageUrl, rawBbox, 18).catch(() => "")) || "";
            }

            setCampaignRunProgress((prev) => ({
              ...prev,
              activeQuestionLabel: `${qNum} (${qIdx + 1}/${rawQuestions.length})`,
              activeFormatLabel: "Solving with AI Tutor",
              statusMessage: `Solving ${qNum}: ${qTitle}`,
            }));
            updatePaperStatus(paperItem.id, {
              status: "solving",
              completedQuestions: qIdx,
              progressText: `Solving ${qNum} (${qIdx + 1}/${rawQuestions.length})...`,
            });

            // Solve ONCE per question!
            const primaryAspect = uniqueAspects[0] || "16:9";
            const solveResp = await fetch("/api/solve-paper-question", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                paper_title: paperTitle,
                subject: paperSubject,
                number: qNum,
                title: qTitle,
                question_text: qText,
                diagram_description: diagramDesc,
                cropped_image_data_url: croppedQuestionOrFigureUrl || undefined,
                page_image_data_url: pageImageUrl || undefined,
                page_number: pageNum,
                question_box: rawQBox || undefined,
                renderer_url: backendUrl || undefined,
                camera_mode: paperCameraMode,
                paper_style: paperStyle,
                pen_style: penStyle,
                solver_engine: effectiveEngine,
                aspect_ratio: primaryAspect,
                narration_language: narrationLang,
                speaker_persona: speakerPersona,
                custom_speaker_persona: customSpeakerPersona,
                explain_question_first: explainQuestionFirst,
              }),
            });
            const solved = (await solveResp.json().catch(() => ({}))) as Record<string, unknown>;
            if (!solveResp.ok) {
              throw new Error(
                typeof solved.error === "string"
                  ? `${qNum}: ${solved.error}`
                  : `Failed to solve ${qNum}`
              );
            }

            const solvedNarration = sanitizeNarrationForTts(String(solved.narration || ""));
            const solvedBeats = Array.isArray(solved.narration_beats)
              ? (solved.narration_beats as unknown[])
                  .filter((b): b is string => typeof b === "string" && b.trim().length > 0)
                  .map((b) => sanitizeNarrationForTts(b) || b)
              : null;
            const solvedEngine: RenderEngine =
              solved.engine === "motion_html" ? "motion_html" : "manim";
            const solvedCode = String(solved.manim_code || "");
            const planData =
              solved.plan_data && typeof solved.plan_data === "object"
                ? (solved.plan_data as Record<string, unknown>)
                : null;

            const effectiveVoice = resolveCompatibleVoice(solvedNarration, voice);

            // Synthesize external voiceover ONCE per question and reuse across all platform formats!
            const extAudio = await synthesizeExternalAudio(
              solvedNarration,
              voiceEngine,
              effectiveVoice,
              geminiVoice,
              voiceRate,
              controller.signal,
              {
                beats: solvedEngine === "motion_html" ? solvedBeats : null,
                speakerPersona,
                customSpeakerPersona,
                narrationLanguage: resolveNarrationLanguage(effectiveVoice),
              }
            );

            // Render across every unique aspect ratio needed (16:9, 9:16, 1:1)
            for (const ar of uniqueAspects) {
              if (controller.signal.aborted) break;
              await waitWhileCampaignPaused(controller.signal);

              setCampaignRunProgress((prev) => ({
                ...prev,
                activeFormatLabel: `Rendering ${ar}`,
                statusMessage: `Rendering ${qNum} in ${ar} format on Dokploy...`,
              }));
              updatePaperStatus(paperItem.id, {
                status: "rendering",
                progressText: `Rendering ${qNum} (${qIdx + 1}/${rawQuestions.length}) • ${ar}...`,
              });

              let codeForAspect = solvedCode;
              if (ar !== primaryAspect && planData && solvedEngine === "motion_html") {
                const compileResp = await fetch("/api/compile-paper-html", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  signal: controller.signal,
                  body: JSON.stringify({
                    plan_data: planData,
                    aspect_ratio: ar,
                    paper_title: paperTitle,
                    question_number: qNum,
                    question_title: qTitle,
                    question_text: qText,
                    paper_style: paperStyle,
                    pen_style: penStyle,
                    camera_mode: paperCameraMode,
                    is_rtl: isRtlScript,
                    page_image_data_url: pageImageUrl || undefined,
                    cropped_image_data_url: croppedQuestionOrFigureUrl || undefined,
                  }),
                });
                if (compileResp.ok) {
                  const compiled = (await compileResp.json().catch(() => ({}))) as { html?: string };
                  if (compiled.html) codeForAspect = compiled.html;
                }
              }

              const jobResp = await fetch(`${base}/jobs/render-scene`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: controller.signal,
                body: JSON.stringify({
                  narration: solvedNarration,
                  narration_beats: solvedBeats,
                  manim_code: codeForAspect,
                  engine: solvedEngine,
                  html_code: solvedEngine === "motion_html" ? codeForAspect : null,
                  voice: effectiveVoice,
                  voice_rate: voiceRate,
                  voice_pitch: voicePitch,
                  audio_base64: extAudio.audio_base64,
                  audio_mime_type: extAudio.audio_mime_type,
                  beat_durations_ms: extAudio.beat_durations_ms,
                  quality,
                  scene_name: "GeneratedScene",
                  aspect_ratio: ar,
                  subtitles,
                }),
              });
              if (!jobResp.ok) {
                throw new Error(`${qNum} (${ar}) render failed: ${await extractBackendError(jobResp)}`);
              }
              const jobData = await jobResp.json().catch(() => ({}));
              const polled = await pollRenderJob(base, String(jobData.job_id || ""), controller.signal);
              if (!polled.ok) {
                throw new Error(`${qNum} (${ar}) render failed: ${polled.error}`);
              }

              clipsByAspect[ar].push(polled.clipId);
              chapterEntriesByAspect[ar].push({
                startSec: elapsedByAspect[ar],
                label: `${qNum} — ${qTitle}`,
              });
              elapsedByAspect[ar] += polled.durationSec || 25;

              // Immediately extract & save Per-Question Short Video(s) for this aspect ratio into Dokploy DB!
              const matchingShortFormats = shortFormatOptions.filter((opt) => opt.aspectRatio === ar);
              for (const shortOpt of matchingShortFormats) {
                const shortTitle = `${qNum}: ${qTitle} — ${paperTitle}`;
                const savedShort = await saveClipToDokployDb(base, {
                  clipId: polled.clipId,
                  title: shortTitle,
                  filename: `${paperTitle}-${qNum}-${shortOpt.platformTag}`
                    .replace(/[^a-z0-9-_]+/gi, "-")
                    .toLowerCase()
                    .slice(0, 100) + ".mp4",
                  aspectRatio: ar,
                  voice: effectiveVoice,
                  quality,
                  sceneCount: 1,
                  kind: "question_short",
                  platform: shortOpt.platformTag,
                  campaignId: cid,
                  campaignName: campTitle,
                  paperTitle,
                  questionNumber: qNum,
                  autoThumbnail: campaignAutoThumbnail,
                  embedThumbnail: campaignAutoThumbnail,
                });
                paperVideosCount += 1;
                totalVideosSaved += 1;
                setSavedVideos((prev) => [savedShort, ...prev]);
                setCampaignRunProgress((prev) => ({
                  ...prev,
                  videosSaved: totalVideosSaved,
                }));
              }
            }
          }

          if (controller.signal.aborted) break;

          // Stitch & save Full Lengthy Paper Video(s) with YouTube Chapters + Branded Embedded Thumbnail!
          for (const fullOpt of fullFormatOptions) {
            const ar = fullOpt.aspectRatio;
            const clipIdsForFull = clipsByAspect[ar];
            if (clipIdsForFull.length === 0) continue;

            setCampaignRunProgress((prev) => ({
              ...prev,
              activeQuestionLabel: "Full Paper Stitch",
              activeFormatLabel: fullOpt.shortLabel,
              statusMessage: `Stitching full lengthy paper (${fullOpt.shortLabel}) & generating cover thumbnail...`,
            }));
            updatePaperStatus(paperItem.id, {
              status: "rendering",
              progressText: `Stitching full paper (${fullOpt.shortLabel}) & saving to Dokploy DB...`,
            });

            const stitchedClipId = await stitchClipsToClipIdOnServer(
              base,
              clipIdsForFull,
              controller.signal
            );
            const chaptersText = chapterEntriesByAspect[ar]
              .map((c) => `${formatChapterTimestamp(c.startSec)} ${c.label}`)
              .join("\n");

            const savedFull = await saveClipToDokployDb(base, {
              clipId: stitchedClipId,
              title: `${paperTitle} — Full Paper Solved`,
              filename: `${paperTitle}-full-${fullOpt.platformTag}`
                .replace(/[^a-z0-9-_]+/gi, "-")
                .toLowerCase()
                .slice(0, 100) + ".mp4",
              aspectRatio: ar,
              voice,
              quality,
              sceneCount: clipIdsForFull.length,
              kind: "full_paper",
              platform: fullOpt.platformTag,
              campaignId: cid,
              campaignName: campTitle,
              paperTitle,
              chaptersText,
              autoThumbnail: campaignAutoThumbnail,
              embedThumbnail: campaignAutoThumbnail,
            });
            paperVideosCount += 1;
            totalVideosSaved += 1;
            setSavedVideos((prev) => [savedFull, ...prev]);
            setCampaignRunProgress((prev) => ({
              ...prev,
              videosSaved: totalVideosSaved,
            }));
          }

          completedPapers += 1;
          updatePaperStatus(paperItem.id, {
            status: "done",
            completedQuestions: rawQuestions.length,
            generatedVideosCount: paperVideosCount,
            progressText: `Completed — ${paperVideosCount} video${paperVideosCount === 1 ? "" : "s"} saved to Dokploy DB`,
          });

          await upsertDokployCampaign(base, {
            id: cid,
            name: campTitle,
            status: completedPapers >= totalPapers ? "completed" : "running",
            totalPapers,
            completedPapers,
            totalVideos: totalVideosSaved,
            platforms: campaignSelectedPlatforms,
            config: { solverEngine: paperSolverEngine, explainQuestionFirst },
            createdAt,
          }).catch(() => undefined);
        } catch (paperErr) {
          if (controller.signal.aborted) break;
          updatePaperStatus(paperItem.id, {
            status: "error",
            error: paperErr instanceof Error ? paperErr.message : "Paper processing failed.",
          });
        }
      }
    } finally {
      const finalStatus = controller.signal.aborted
        ? "stopped"
        : completedPapers >= totalPapers
          ? "completed"
          : "partial";
      await upsertDokployCampaign(base, {
        id: cid,
        name: campTitle,
        status: finalStatus,
        totalPapers,
        completedPapers,
        totalVideos: totalVideosSaved,
        platforms: campaignSelectedPlatforms,
        config: { solverEngine: paperSolverEngine, explainQuestionFirst },
        createdAt,
      }).catch(() => undefined);
      void listDokployCampaigns(base)
        .then((rows) => setCampaignHistory(rows))
        .catch(() => undefined);

      setCampaignRunProgress((prev) => ({
        ...prev,
        active: false,
        paused: false,
        statusMessage: `Finished (${completedPapers}/${totalPapers} papers, ${totalVideosSaved} videos saved to Dokploy DB).`,
      }));
    }
  };

  // PDF / Exam Paper Upload & Extraction Handlers
  const applyParsedPaperPayload = async (
    data: Record<string, unknown>,
    fallbackName: string,
    pageImages: string[] = []
  ) => {
    const rawList = Array.isArray(data.questions) ? data.questions : [];
    const questions: ExtractedPaperQuestion[] = await Promise.all(
      rawList.map(async (q: unknown, idx: number) => {
        const rec = (q && typeof q === "object" ? q : {}) as Record<string, unknown>;
        const pageNumRaw = Number(rec.page_number);
        const pageNumber =
          Number.isFinite(pageNumRaw) && pageNumRaw >= 1
            ? Math.min(Math.max(1, Math.floor(pageNumRaw)), Math.max(1, pageImages.length || 1))
            : 1;
        const figureBox: PaperBoundingBox | undefined = isValidBoundingBox(rec.figure_box)
          ? rec.figure_box
          : undefined;
        const questionBox: PaperBoundingBox | undefined = isValidBoundingBox(rec.question_box)
          ? rec.question_box
          : undefined;

        let croppedImageDataUrl: string | undefined;
        const targetPageImg = pageImages[pageNumber - 1];
        if (targetPageImg && figureBox) {
          try {
            croppedImageDataUrl = await cropRegionFromPageImage(targetPageImg, figureBox);
          } catch {
            // Non-fatal: user can still manually crop with Adjust Crop
          }
        }

        return {
          id: createId("pq"),
          number:
            typeof rec.number === "string" && rec.number.trim() ? rec.number.trim() : `Q${idx + 1}`,
          title:
            typeof rec.title === "string" && rec.title.trim()
              ? rec.title.trim()
              : `Question ${idx + 1}`,
          questionText: typeof rec.question_text === "string" ? rec.question_text.trim() : "",
          difficulty:
            rec.difficulty === "easy" || rec.difficulty === "hard" ? rec.difficulty : "medium",
          hasDiagram: Boolean(rec.has_diagram || figureBox),
          diagramDescription:
            typeof rec.diagram_description === "string" ? rec.diagram_description.trim() : "",
          pageNumber,
          figureBox,
          questionBox,
          croppedImageDataUrl,
          includeCroppedImage: Boolean(croppedImageDataUrl),
          selected: true,
        };
      })
    );

    const detectedSubj = (typeof data.detected_subject === "string"
      ? data.detected_subject
      : "auto") as ScienceSubject;

    setParsedPaper({
      fileName: typeof data.file_name === "string" && data.file_name ? data.file_name : fallbackName,
      paperTitle:
        typeof data.paper_title === "string" && data.paper_title.trim()
          ? data.paper_title.trim()
          : fallbackName.replace(/\.[^.]+$/, ""),
      detectedSubject: detectedSubj,
      detectedLanguage:
        typeof data.detected_language === "string" && data.detected_language.trim()
          ? data.detected_language.trim()
          : "English",
      summary:
        typeof data.summary === "string" && data.summary.trim()
          ? data.summary.trim()
          : `Extracted ${questions.length} question(s) ready for step-by-step solving.`,
      questions,
      pageImages: pageImages.length > 0 ? pageImages : undefined,
    });
    if (detectedSubj !== "auto") {
      setSubject(detectedSubj);
    }
    setSolvePaperError(null);
    setSolveProgress(null);
  };

  const handleUploadPaperFile = async (file: File) => {
    const allowedMimes = new Set([
      "application/pdf",
      "image/png",
      "image/jpeg",
      "image/webp",
    ]);
    const mime = file.type.toLowerCase();
    if (!allowedMimes.has(mime)) {
      setParsePaperError(
        "Unsupported file type. Please upload a PDF, PNG, JPEG, or WebP exam paper."
      );
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setParsePaperError("File is larger than 12 MB. Please upload a smaller PDF or photo.");
      return;
    }

    setIsParsingPaper(true);
    setParsePaperError(null);
    setSolvePaperError(null);

    try {
      // Rasterize PDF/image pages locally in parallel with Gemini paper analysis for instant figure cropping
      const pageImagesPromise = renderPaperFileToPageImages(file).catch(() => [] as string[]);

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Could not read the selected file."));
        reader.readAsDataURL(file);
      });

      const [resp, pageImages] = await Promise.all([
        fetch("/api/parse-paper", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            file_base64: dataUrl,
            mime_type: mime,
            file_name: file.name,
          }),
        }),
        pageImagesPromise,
      ]);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Paper analysis failed with HTTP ${resp.status}.`
        );
      }
      await applyParsedPaperPayload(data, file.name, pageImages);
    } catch (err) {
      setParsePaperError(
        err instanceof Error ? err.message : "Could not analyze the uploaded paper."
      );
    } finally {
      setIsParsingPaper(false);
    }
  };

  const handleParseRawPaperText = async (rawText: string) => {
    if (!rawText.trim() || isParsingPaper) return;
    setIsParsingPaper(true);
    setParsePaperError(null);
    setSolvePaperError(null);

    try {
      const resp = await fetch("/api/parse-paper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raw_text: rawText.trim(),
          file_name: "Pasted Exam Paper",
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Question extraction failed with HTTP ${resp.status}.`
        );
      }
      await applyParsedPaperPayload(data, "Pasted Exam Paper", []);
    } catch (err) {
      setParsePaperError(
        err instanceof Error ? err.message : "Could not extract questions from the pasted text."
      );
    } finally {
      setIsParsingPaper(false);
    }
  };

  const handleSolveSelectedPaperQuestions = async () => {
    if (!parsedPaper || isSolvingPaper) return;
    const selectedQuestions = parsedPaper.questions.filter(
      (q) => q.selected && q.questionText.trim()
    );
    if (selectedQuestions.length === 0) return;

    paperSolveAbortRef.current?.abort();
    const controller = new AbortController();
    paperSolveAbortRef.current = controller;

    setIsSolvingPaper(true);
    setSolvePaperError(null);
    setFixSummary(null);

    const solvedScenes: LessonScene[] = [];
    const completedAnswers: Array<{
      questionId: string;
      number: string;
      answerSummary: string;
    }> = [];
    const narrationLanguage = resolveNarrationLanguage(voice);
    const activeSubj =
      parsedPaper.detectedSubject !== "auto" ? parsedPaper.detectedSubject : subject;

    try {
      for (let i = 0; i < selectedQuestions.length; i++) {
        if (controller.signal.aborted) break;
        const q = selectedQuestions[i];
        setSolveProgress({
          total: selectedQuestions.length,
          currentIndex: i,
          currentLabel: `${q.number}: ${q.title}`,
          completedAnswers: [...completedAnswers],
        });

        const pageImgForSolve =
          paperSolverEngine === "direct_pdf" &&
          parsedPaper.pageImages &&
          parsedPaper.pageImages.length > 0
            ? parsedPaper.pageImages[
                Math.min(
                  parsedPaper.pageImages.length - 1,
                  Math.max(0, (q.pageNumber ?? 1) - 1)
                )
              ]
            : undefined;

        let croppedImgForSolve =
          paperSolverEngine === "paper_html" &&
          q.includeCroppedImage !== false &&
          q.croppedImageDataUrl
            ? q.croppedImageDataUrl
            : undefined;

        if (
          paperSolverEngine === "direct_pdf" &&
          pageImgForSolve &&
          isValidBoundingBox(q.questionBox)
        ) {
          croppedImgForSolve =
            (await cropRegionFromPageImage(pageImgForSolve, q.questionBox, 18).catch(
              () => undefined
            )) || undefined;
        }

        const resp = await fetch("/api/solve-paper-question", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            number: q.number,
            title: q.title,
            question_text: q.questionText,
            diagram_description: q.hasDiagram ? q.diagramDescription ?? "" : "",
            paper_title: parsedPaper.paperTitle,
            subject: activeSubj,
            solver_engine: paperSolverEngine,
            camera_mode: paperCameraMode,
            paper_style: paperStyle,
            pen_style: penStyle,
            explain_question_first: explainQuestionFirst,
            aspect_ratio: aspectRatio,
            narration_language: narrationLanguage,
            speaker_persona: speakerPersona,
            custom_speaker_persona: customSpeakerPersona,
            page_number: q.pageNumber ?? 1,
            question_box: q.questionBox,
            renderer_url: backendUrl || undefined,
            cropped_image_data_url: croppedImgForSolve,
            page_image_data_url: pageImgForSolve,
          }),
        });

        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(
            typeof data?.error === "string"
              ? data.error
              : `Solving ${q.number} failed with HTTP ${resp.status}.`
          );
        }

        const resolvedEngine: RenderEngine =
          data.engine === "motion_html" ? "motion_html" : "manim";
        const resolvedBeats = Array.isArray(data.narration_beats)
          ? data.narration_beats.map((b: unknown) => String(b)).filter(Boolean)
          : undefined;

        const sceneObj: LessonScene = {
          id: createId("scene"),
          title:
            typeof data.title === "string" && data.title.trim()
              ? data.title.trim()
              : `${q.number}: ${q.title}`,
          role: "derivation",
          engine: resolvedEngine,
          sceneType: "2d",
          visualEngine: "manim_2d",
          visualPlan:
            typeof data.visual_plan === "string" && data.visual_plan.trim()
              ? data.visual_plan.trim()
              : `Step-by-step writing-pen solution for ${q.number}.`,
          narration: String(data.narration ?? "").trim(),
          narrationBeats: resolvedBeats,
          manimCode: String(data.manim_code ?? "").trim(),
        };

        solvedScenes.push(sceneObj);
        completedAnswers.push({
          questionId: q.id,
          number: q.number,
          answerSummary: typeof data.answer_summary === "string" ? data.answer_summary.trim() : "",
        });
        setSolveProgress({
          total: selectedQuestions.length,
          currentIndex: i,
          currentLabel: `${q.number}: ${q.title}`,
          completedAnswers: [...completedAnswers],
        });
      }

      if (controller.signal.aborted || solvedScenes.length === 0) return;

      const now = new Date().toISOString();

      if (paperOutputMode === "separate_queue") {
        const newHistoryItems: HistoryItem[] = [];
        const newQueueItems: BatchQueueItem[] = [];

        solvedScenes.forEach((sc, idx) => {
          const q = selectedQuestions[idx];
          const projId = createId("proj");
          const itemTitle = `${parsedPaper.paperTitle} — ${sc.title}`;
          newHistoryItems.push({
            id: projId,
            mode: "lesson",
            topic: q.questionText,
            lessonTitle: itemTitle,
            subject: activeSubj,
            teachingTemplate: "deep_problem_solver",
            length: "medium",
            voice,
            voiceEngine,
            geminiVoice,
            speakerPersona,
            customSpeakerPersona,
            voiceRate,
            voicePitch,
            quality,
            aspectRatio,
            enable3D: false,
            enableSciencePacks: false,
            subtitles,
            singleEngine: sc.engine,
            narration: sc.narration,
            manimCode: sc.manimCode,
            scenes: [sc],
            createdAt: now,
            updatedAt: now,
          });
          newQueueItems.push({
            id: createId("batch"),
            projectId: projId,
            mode: "lesson",
            topic: q.questionText,
            lessonTitle: itemTitle,
            subject: activeSubj,
            teachingTemplate: "deep_problem_solver",
            length: "medium",
            voice,
            voiceEngine,
            geminiVoice,
            speakerPersona,
            customSpeakerPersona,
            voiceRate,
            voicePitch,
            quality,
            aspectRatio,
            subtitles,
            singleEngine: sc.engine,
            status: "pending",
            sceneCount: 1,
            scenes: [sc],
            narration: sc.narration,
            manimCode: sc.manimCode,
            createdAt: now,
          });
        });

        setHistory((prev) => [...newHistoryItems, ...prev].slice(0, 50));
        setBatchItems((prev) => [...prev, ...newQueueItems]);
        setActiveTab("batch");
        setMobileView("workspace");
      } else {
        const newId = createId("proj");
        const finalLessonTitle = parsedPaper.paperTitle || "Solved Exam Paper";
        const newItem: HistoryItem = {
          id: newId,
          mode: "lesson",
          topic: `${finalLessonTitle} (${solvedScenes.length} solved paper questions with Writing Pen)`,
          lessonTitle: finalLessonTitle,
          subject: activeSubj,
          teachingTemplate: "deep_problem_solver",
          length: solvedScenes.length >= 6 ? "long" : solvedScenes.length >= 4 ? "medium" : "short",
          voice,
          voiceEngine,
          geminiVoice,
          speakerPersona,
          customSpeakerPersona,
          voiceRate,
          voicePitch,
          quality,
          aspectRatio,
          enable3D: false,
          enableSciencePacks: false,
          subtitles,
          singleEngine: solvedScenes[0].engine,
          narration: solvedScenes[0].narration,
          manimCode: solvedScenes[0].manimCode,
          scenes: solvedScenes,
          createdAt: now,
          updatedAt: now,
        };
        setMode("lesson");
        setTopic(newItem.topic);
        setLessonTitle(finalLessonTitle);
        setSubject(activeSubj);
        setScenes(solvedScenes);
        setActiveSceneIndex(0);
        setSingleEngine(solvedScenes[0].engine ?? "manim");
        setNarration(solvedScenes[0].narration);
        setManimCode(solvedScenes[0].manimCode);
        setActiveProjectId(newId);
        setHistory((prev) => [newItem, ...prev].slice(0, 50));
        replaceBlobUrl(null);
        setFixSummary(
          paperSolverEngine === "direct_pdf"
            ? `Solved ${solvedScenes.length} question(s) directly on the original PDF exam paper with beat-synced handwriting! Preview the live annotated pages below or click Render Full Lesson.`
            : paperSolverEngine === "paper_html"
              ? `Solved ${solvedScenes.length} question(s) with Real Handwriting Paper & Beat-Sync! Preview the live animated paper below or click Render Full Lesson.`
              : `Solved ${solvedScenes.length} paper question(s) with Classic Manim Writing Pen! Review any step below or click Render Full Lesson.`
        );
        setActiveTab("editor");
        setMobileView("workspace");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setSolvePaperError(
        err instanceof Error ? err.message : "Failed while solving paper questions."
      );
    } finally {
      setIsSolvingPaper(false);
    }
  };

  const handleNewProject = () => {
    renderAbortRef.current?.abort();
    setIsRendering(false);
    setIsStitching(false);
    setActiveProjectId(null);
    setTopic("");
    setLessonTitle("");
    setScenes([]);
    setActiveSceneIndex(0);
    setNarration("");
    setManimCode("");
    setSceneProgress([]);
    setGenerationError(null);
    setVisualError(null);
    setRenderError(null);
    setFailedSceneIndex(null);
    setFixError(null);
    setFixSummary(null);
    setExpandError(null);
    replaceBlobUrl(null);
    setActiveTab("editor");
    window.requestAnimationFrame(() => {
      topicInputRef.current?.focus();
    });
  };

  const handleStartBlank = () => {
    const useMotionHtml = engineMode === "motion_only" || engineMode === "viral_paper";
    if (mode === "lesson") {
      const blankScene: LessonScene = {
        id: createId("scene"),
        title: "Introduction",
        role: "hook",
        engine: useMotionHtml ? "motion_html" : "manim",
        sceneType: "2d",
        visualEngine: "manim_2d",
        visualPlan: useMotionHtml
          ? "Opening Motion HTML title card."
          : "Opening title and concept introduction on the board.",
        narration: "Welcome to this visual explainer.",
        manimCode: useMotionHtml ? BLANK_MOTION_HTML_TEMPLATE : BLANK_MANIM_TEMPLATE,
      };
      setLessonTitle("Untitled Lesson");
      setScenes([blankScene]);
      setActiveSceneIndex(0);
    } else {
      setSingleEngine(useMotionHtml ? "motion_html" : "manim");
      setNarration("Welcome to this visual explainer.");
      setManimCode(useMotionHtml ? BLANK_MOTION_HTML_TEMPLATE : BLANK_MANIM_TEMPLATE);
    }
    setActiveTab("editor");
  };

  const hasGeneratedContent =
    mode === "lesson"
      ? scenes.length > 0
      : narration.trim().length > 0 || manimCode.trim().length > 0;

  const currentStep: 1 | 2 | 3 =
    activeTab === "render" || isRendering || Boolean(renderResult)
      ? 3
      : hasGeneratedContent
        ? 2
        : 1;

  const handleSelectStep = (step: 1 | 2 | 3) => {
    if (step === 1) {
      topicInputRef.current?.focus();
      topicInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (step === 2) {
      setActiveTab("editor");
    } else {
      setActiveTab("render");
    }
  };

  const failedSceneTitle =
    failedSceneIndex !== null && scenes[failedSceneIndex] ? scenes[failedSceneIndex].title : null;

  return (
    <div id="top" className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      <StudioHeader
        currentStep={currentStep}
        hasGeneratedContent={hasGeneratedContent}
        hasRenderedVideo={Boolean(renderResult)}
        onSelectStep={handleSelectStep}
        onNewProject={handleNewProject}
        activeTab={activeTab}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
      />

      {/* Mobile View Switcher Bar (< lg screens) */}
      <div className="flex lg:hidden bg-[#090D14] border-b border-slate-800/90 p-2.5 gap-2 sticky top-16 z-20 shadow-md">
        <button
          type="button"
          onClick={() => setMobileView("controls")}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            mobileView === "controls"
              ? "bg-[#FF6B00] text-white shadow-sm"
              : "bg-slate-800/80 text-slate-300 hover:text-white"
          }`}
        >
          1. Topic & Settings
        </button>
        <button
          type="button"
          onClick={() => setMobileView("workspace")}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            mobileView === "workspace"
              ? "bg-[#FF6B00] text-white shadow-sm"
              : "bg-slate-800/80 text-slate-300 hover:text-white"
          }`}
        >
          2. Workspace & Preview
        </button>
      </div>

      {/* Responsive Two-Panel Studio Layout */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[430px_minmax(0,1fr)]">
        {/* Left Panel: Topic Input, Lesson Settings & Dokploy Backend Connection */}
        <div className={`${mobileView === "controls" ? "block" : "hidden"} lg:block`}>
          <LeftPanel
            mode={mode}
            onModeChange={setMode}
            engineMode={engineMode}
            onEngineModeChange={setEngineMode}
            topic={topic}
            onTopicChange={setTopic}
            topicInputRef={topicInputRef}
            subject={subject}
            onSubjectChange={setSubject}
            teachingTemplate={teachingTemplate}
            onTeachingTemplateChange={setTeachingTemplate}
            videoLength={videoLength}
            onVideoLengthChange={setVideoLength}
            aspectRatio={aspectRatio}
            onAspectRatioChange={setAspectRatio}
            voice={voice}
            onVoiceChange={setVoice}
            voiceEngine={voiceEngine}
            onVoiceEngineChange={setVoiceEngine}
            geminiVoice={geminiVoice}
            onGeminiVoiceChange={setGeminiVoice}
            speakerPersona={speakerPersona}
            onSpeakerPersonaChange={handleSpeakerPersonaChange}
            customSpeakerPersona={customSpeakerPersona}
            onCustomSpeakerPersonaChange={setCustomSpeakerPersona}
            voiceRate={voiceRate}
            onVoiceRateChange={setVoiceRate}
            voicePitch={voicePitch}
            onVoicePitchChange={setVoicePitch}
            quality={quality}
            onQualityChange={setQuality}
            enable3D={enable3D}
            onEnable3DChange={setEnable3D}
            enableSciencePacks={enableSciencePacks}
            onEnableSciencePacksChange={setEnableSciencePacks}
            subtitles={subtitles}
            onSubtitlesChange={setSubtitles}
            enableAudioPolish={enableAudioPolish}
            onEnableAudioPolishChange={setEnableAudioPolish}
            autoHeal={autoHeal}
            onAutoHealChange={setAutoHeal}
            backendUrl={backendUrl}
            onBackendUrlChange={handleBackendUrlChange}
            connectionStatus={connectionStatus}
            onTestConnection={handleTestConnection}
            onOpenBackendSetup={() => {
              setActiveTab("backend");
              setMobileView("workspace");
            }}
            isGenerating={isGenerating}
            generationError={generationError}
            onGenerate={handleGenerate}
            onQueueTopic={handleQueueDraftTopic}
            queueCount={batchItems.length}
            onOpenPdfPaperSolver={() => {
              setActiveTab("paper");
              setMobileView("workspace");
            }}
            parsedPaperQuestionCount={parsedPaper?.questions.length ?? 0}
          />
        </div>

        {/* Right Panel: Tabbed Workspace */}
        <section className={`flex flex-col min-w-0 bg-[#0B0F17] ${mobileView === "workspace" ? "flex" : "hidden"} lg:flex`}>
          {/* Workspace Tabs Bar */}
          <div className="border-b border-slate-800/90 px-4 sm:px-6 flex items-center justify-between gap-4 bg-[#0B0F17] overflow-x-auto">
            <div
              role="tablist"
              aria-label="Studio workspace views"
              className="flex items-center gap-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "editor"}
                onClick={() => setActiveTab("editor")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "editor"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Script &amp; Code
                {activeTab === "editor" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "paper"}
                onClick={() => setActiveTab("paper")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "paper"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span>PDF Paper Solver</span>
                {parsedPaper && parsedPaper.questions.length > 0 && (
                  <span className="ml-1.5 text-xs text-[#FF6B00] font-semibold tabular-nums">
                    {parsedPaper.questions.length}
                  </span>
                )}
                {activeTab === "paper" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "campaigns"}
                onClick={() => setActiveTab("campaigns")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "campaigns"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span>Campaigns</span>
                {(campaignPaperQueue.length > 0 || campaignRunProgress.active) && (
                  <span
                    className={`ml-1.5 text-xs tabular-nums ${
                      campaignRunProgress.active ? "text-emerald-400 font-semibold" : "text-slate-500"
                    }`}
                  >
                    {campaignRunProgress.active ? "LIVE" : campaignPaperQueue.length}
                  </span>
                )}
                {activeTab === "campaigns" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "templates"}
                onClick={() => setActiveTab("templates")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "templates"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span>Templates</span>
                <span className="ml-1.5 text-xs tabular-nums text-slate-500">
                  {34 + customTemplates.length}
                </span>
                {activeTab === "templates" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "video_editor"}
                onClick={() => setActiveTab("video_editor")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "video_editor"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                AI Video Editor
                {activeTab === "video_editor" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "render"}
                onClick={() => setActiveTab("render")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "render"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Render &amp; Preview
                {activeTab === "render" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "videos"}
                onClick={() => setActiveTab("videos")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "videos"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span>Saved Videos</span>
                {savedVideos.length > 0 && (
                  <span className="ml-1.5 text-xs text-slate-500 tabular-nums">
                    {savedVideos.length}
                  </span>
                )}
                {activeTab === "videos" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "batch"}
                onClick={() => setActiveTab("batch")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "batch"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span>Project Queue</span>
                {batchItems.length > 0 && (
                  <span className="ml-1.5 text-xs text-slate-500 tabular-nums">
                    {batchItems.length}
                  </span>
                )}
                {activeTab === "batch" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "history"}
                onClick={() => setActiveTab("history")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "history"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span>Projects</span>
                {history.length > 0 && (
                  <span className="ml-1.5 text-xs text-slate-500 tabular-nums">
                    {history.length}
                  </span>
                )}
                {activeTab === "history" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "backend"}
                onClick={() => setActiveTab("backend")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "backend"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Backend Setup
                {activeTab === "backend" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>
            </div>

            {/* Compact mobile step readout */}
            <div className="md:hidden text-xs text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
              Step {currentStep} of 3
            </div>
          </div>

          {/* Active Tab Panel */}
          <div className="flex-1 flex flex-col">
            {activeTab === "editor" && (
              <ScriptCodeTab
                mode={mode}
                lessonTitle={lessonTitle}
                onLessonTitleChange={handleLessonTitleChange}
                scenes={scenes}
                activeSceneIndex={activeSceneIndex}
                onSelectScene={(idx) => {
                  setActiveSceneIndex(idx);
                  setVisualError(null);
                  setExpandError(null);
                  setPromptEditError(null);
                }}
                onUpdateScene={handleUpdateScene}
                onAddScene={handleAddScene}
                onDeleteScene={handleDeleteScene}
                singleEngine={singleEngine}
                onSingleEngineChange={(nextEng) => {
                  setSingleEngine(nextEng);
                  if (activeProjectId) {
                    syncHistoryItem(activeProjectId, { singleEngine: nextEng });
                  }
                }}
                narration={narration}
                manimCode={manimCode}
                onNarrationChange={handleNarrationChange}
                onManimCodeChange={handleManimCodeChange}
                isGenerating={isGenerating}
                isRendering={isRendering}
                isGeneratingVisual={isGeneratingVisual}
                visualError={visualError}
                onGenerateVisual={handleGenerateVisual}
                isExpandingScene={isExpandingScene}
                expandError={expandError}
                onExpandScene={handleExpandScene}
                isEditingWithPrompt={isEditingWithPrompt}
                promptEditError={promptEditError}
                canUndoSceneEdit={Boolean(lastSceneEditSnapshot)}
                onEditSceneWithPrompt={(inst) => void handleEditSceneWithPrompt(inst)}
                onUndoSceneEdit={handleUndoSceneEdit}
                isPolishingPronunciation={isPolishingPronunciation}
                polishError={polishError}
                onPolishPronunciation={() => void handlePolishPronunciation()}
                isPreviewingAudio={isPreviewingAudio}
                isAudioPlaying={isAudioPlaying}
                audioPreviewError={audioPreviewError}
                onPreviewAudio={() => void handlePreviewAudio()}
                onStopAudioPreview={handleStopAudioPreview}
                voice={voice}
                quality={quality}
                aspectRatio={aspectRatio}
                subtitles={subtitles}
                fixSummary={fixSummary}
                onDismissFixSummary={() => setFixSummary(null)}
                onRender={handleRender}
                onPreviewActiveScene={handlePreviewActiveScene}
                onQueueCurrentProject={handleQueueCurrentProject}
                onStartBlank={handleStartBlank}
                onFocusTopic={() => handleSelectStep(1)}
              />
            )}

            {activeTab === "video_editor" && (
              <VideoEditorTab
                backendUrl={backendUrl}
                hasLatestRenderedVideo={Boolean(renderResult && latestRenderBlobRef.current)}
                latestRenderTitle={lessonTitle || topic || "Latest Rendered Video"}
                savedVideos={savedVideos}
                onLoadLatestRenderBlob={() => latestRenderBlobRef.current}
                onLoadSavedVideoBlob={async (id) => {
                  const url = getDokployVideoStreamUrl(normalizeUrl(backendUrl), id);
                  if (!url) return null;
                  const r = await fetch(url);
                  return r.ok ? await r.blob() : null;
                }}
                onSaveEditedVideo={handleSaveEditedVideoToLibrary}
                onOpenBackendSetup={() => {
                  setActiveTab("backend");
                  setMobileView("workspace");
                }}
              />
            )}

            {activeTab === "campaigns" && (
              <CampaignsTab
                backendUrl={normalizeUrl(backendUrl)}
                backendConnected={connectionStatus.state === "connected"}
                brandSettings={brandSettings}
                brandSaving={brandSaving}
                brandError={brandError}
                onSaveBrand={handleSaveBrandSettings}
                onUploadLogo={handleUploadBrandLogo}
                onDeleteLogo={handleDeleteBrandLogo}
                campaignName={campaignName}
                onChangeCampaignName={setCampaignName}
                paperQueue={campaignPaperQueue}
                onAddPapers={handleAddCampaignPapers}
                onRemovePaper={(paperId) =>
                  setCampaignPaperQueue((prev) => prev.filter((p) => p.id !== paperId))
                }
                onClearPapers={() => setCampaignPaperQueue([])}
                onRetryFailedPapers={() =>
                  setCampaignPaperQueue((prev) =>
                    prev.map((p) =>
                      p.status === "error"
                        ? { ...p, status: "queued", error: undefined, progressText: undefined }
                        : p
                    )
                  )
                }
                selectedPlatforms={campaignSelectedPlatforms}
                onTogglePlatform={handleToggleCampaignPlatform}
                solverEngine={paperSolverEngine}
                onChangeSolverEngine={setPaperSolverEngine}
                explainQuestionFirst={explainQuestionFirst}
                onToggleExplainQuestionFirst={setExplainQuestionFirst}
                autoThumbnail={campaignAutoThumbnail}
                onToggleAutoThumbnail={setCampaignAutoThumbnail}
                activeVoiceSummary={`${
                  SPEAKER_PERSONA_OPTIONS.find((p) => p.id === speakerPersona)?.shortLabel || "Standard"
                } • ${
                  voiceEngine === "gemini"
                    ? `Gemini ${geminiVoice}`
                    : voiceEngine === "elevenlabs"
                      ? "ElevenLabs"
                      : VOICE_OPTIONS.find((v) => v.id === voice)?.label || voice
                }`}
                runProgress={campaignRunProgress}
                onStartCampaign={() => void handleStartCampaign()}
                onPauseResumeCampaign={() => {
                  const next = !campaignPausedRef.current;
                  campaignPausedRef.current = next;
                  setCampaignRunProgress((prev) => ({ ...prev, paused: next }));
                }}
                onStopCampaign={() => {
                  campaignPausedRef.current = false;
                  campaignAbortRef.current?.abort();
                }}
                campaignHistory={campaignHistory}
                onDeleteCampaignRecord={handleDeleteCampaignRecord}
                onOpenSavedVideosForCampaign={(cid) => {
                  setCampaignFilterId(cid || null);
                  setActiveTab("videos");
                }}
                onOpenBackendSetup={() => {
                  setActiveTab("backend");
                  setMobileView("workspace");
                }}
              />
            )}

            {activeTab === "templates" && (
              <TemplateWorkflowTabs
                theme={theme}
                backendUrl={normalizeUrl(backendUrl)}
                isConnected={connectionStatus.state === "connected"}
                brandSettings={brandSettings}
                customTemplates={customTemplates}
                savedVideos={savedVideos}
                loadingVideos={isLoadingSavedVideos}
                videosError={dokployDbError}
                onRefreshCustomTemplates={async () => {
                  const base = normalizeUrl(backendUrl);
                  if (!base) return;
                  const list = await listDokployTemplates(base).catch(() => [] as CustomTemplateRecord[]);
                  setCustomTemplates(list);
                }}
                onVideosSaved={async () => {
                  await refreshDokployLibrary(backendUrl);
                }}
                onRenameVideo={handleRenameSavedVideo}
                onDeleteVideo={handleDeleteSavedVideo}
                onClearAllVideos={handleClearSavedVideos}
                onOpenInVideoEditor={(_item, blob) => {
                  latestRenderBlobRef.current = blob;
                  setActiveTab("video_editor");
                }}
                onOpenBackendSetup={() => {
                  setActiveTab("backend");
                  setMobileView("workspace");
                }}
              />
            )}

            {activeTab === "paper" && (
              <PdfPaperWorkflowTabs
                theme={theme}
                backendUrl={normalizeUrl(backendUrl)}
                isConnected={connectionStatus.state === "connected"}
                defaultAspectRatio={aspectRatio}
                defaultVoice={voice}
                defaultSpeakerPersona={speakerPersona}
                defaultCustomSpeakerPersona={customSpeakerPersona}
                defaultSubtitles={subtitles}
                savedVideos={savedVideos}
                loadingVideos={isLoadingSavedVideos}
                videosError={dokployDbError}
                onVideosSaved={async () => {
                  await refreshDokployLibrary(backendUrl);
                }}
                onRenameVideo={handleRenameSavedVideo}
                onDeleteVideo={handleDeleteSavedVideo}
                onClearAllVideos={handleClearSavedVideos}
                onOpenInVideoEditor={(_item, blob) => {
                  latestRenderBlobRef.current = blob;
                  setActiveTab("video_editor");
                }}
                onOpenBackendSetup={() => {
                  setActiveTab("backend");
                  setMobileView("workspace");
                }}
              />
            )}

            {activeTab === "render" && (
              <RenderPreviewTab
                mode={mode}
                hasContent={hasGeneratedContent}
                sceneCount={mode === "lesson" ? scenes.length : 1}
                topic={topic}
                lessonTitle={lessonTitle}
                voice={voice}
                quality={quality}
                aspectRatio={aspectRatio}
                subtitles={subtitles}
                autoHeal={autoHeal}
                backendUrl={backendUrl}
                isRendering={isRendering}
                isStitching={isStitching}
                sceneProgress={sceneProgress}
                renderElapsedSec={renderElapsedSec}
                renderResult={renderResult}
                renderError={renderError}
                failedSceneTitle={failedSceneTitle}
                isFixingCode={isFixingCode}
                fixError={fixError}
                fixSummary={fixSummary}
                onRender={handleRender}
                onCancelRender={handleCancelRender}
                onAutoFix={handleManualAutoFix}
                onGoToEditor={() => setActiveTab("editor")}
                onOpenBackendSetup={() => setActiveTab("backend")}
                isCurrentRenderSaved={Boolean(
                  renderResult?.savedVideoId &&
                    savedVideos.some((v) => v.id === renderResult.savedVideoId)
                )}
                isSavingVideo={isSavingVideo}
                onSaveCurrentRender={() => void handleSaveCurrentRender()}
                onOpenSavedVideos={() => setActiveTab("videos")}
              />
            )}

            {activeTab === "videos" && (
              <SavedVideosTab
                backendUrl={normalizeUrl(backendUrl)}
                backendConnected={connectionStatus.state === "connected"}
                videos={savedVideos}
                loading={isLoadingSavedVideos}
                error={dokployDbError}
                activeCampaignFilterId={campaignFilterId}
                onClearCampaignFilter={() => setCampaignFilterId(null)}
                onRefresh={() => void refreshDokployLibrary(backendUrl)}
                onRename={handleRenameSavedVideo}
                onDelete={handleDeleteSavedVideo}
                onClearAll={handleClearSavedVideos}
                onOpenInVideoEditor={(_item, blob) => {
                  latestRenderBlobRef.current = blob;
                  setActiveTab("video_editor");
                }}
                onOpenBackendSetup={() => {
                  setActiveTab("backend");
                  setMobileView("workspace");
                }}
              />
            )}

            {activeTab === "batch" && (
              <BatchQueueTab
                batchItems={batchItems}
                onAddBatchItems={handleAddBatchItems}
                onMoveItem={handleMoveBatchItem}
                onRetryItem={handleRetryBatchItem}
                onOpenQueueItemInEditor={handleOpenQueueItemInEditor}
                onRemoveItem={(id) => setBatchItems((prev) => prev.filter((b) => b.id !== id))}
                onClearQueue={() => setBatchItems([])}
                isBatchRunning={isBatchRunning}
                currentIndex={batchCurrentIndex}
                onStartBatch={() => void startBatchQueue()}
                onStopBatch={() => {
                  batchAbortRef.current?.abort();
                  setIsBatchRunning(false);
                }}
                backendUrl={backendUrl}
                quality={quality}
                aspectRatio={aspectRatio}
                voice={voice}
                subtitles={subtitles}
                autoHeal={autoHeal}
              />
            )}

            {activeTab === "history" && (
              <HistoryTab
                items={history}
                activeProjectId={activeProjectId}
                onSelect={handleSelectHistory}
                onQueueProject={handleQueueHistoryProject}
                onQueueAllProjects={handleQueueAllHistoryProjects}
                onDelete={handleDeleteHistory}
                onClearAll={handleClearHistory}
                onFocusTopic={() => handleSelectStep(1)}
              />
            )}

            {activeTab === "backend" && (
              <BackendSetupTab
                backendUrl={backendUrl}
                onTestConnection={handleTestConnection}
              />
            )}
          </div>
        </section>
      </main>

      {/* Global Persistent Floating Campaign Progress Banner (Visible across all tabs during active background runs) */}
      {campaignRunProgress.active && (
        <div className="fixed bottom-4 right-4 z-50 max-w-md w-full mx-4 sm:mx-0 rounded-2xl border border-indigo-500/50 bg-slate-900/95 backdrop-blur-md p-4 shadow-2xl shadow-indigo-950/80 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-200">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                Campaign Running ({campaignRunProgress.paperIndex + 1}/{campaignRunProgress.totalPapers})
              </span>
            </div>
            <span className="text-[11px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
              {campaignRunProgress.videosSaved} videos saved to Dokploy DB
            </span>
          </div>
          <p className="text-xs text-slate-200 font-medium truncate">
            {campaignRunProgress.statusMessage}
          </p>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab("campaigns");
                setMobileView("workspace");
              }}
              className="flex-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white text-center transition"
            >
              View Campaigns Tab
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !campaignPausedRef.current;
                campaignPausedRef.current = next;
                setCampaignRunProgress((prev) => ({ ...prev, paused: next }));
              }}
              className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
            >
              {campaignRunProgress.paused ? "Resume" : "Pause"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
