export type StudioMode = "lesson" | "single";

export type StudioTheme = "dark" | "light";

export type TeachingTemplate =
  | "standard"
  | "planner_visual"
  | "tutor_examples"
  | "deep_problem_solver"
  | "language_dialogue";

export type VideoLength = "short" | "medium" | "long";

export type RenderQuality = "l" | "m";

export type AspectRatio = "16:9" | "9:16" | "1:1" | "4:5";

export type SceneType = "2d" | "3d";

export type RenderEngine = "manim" | "motion_html";

export type EngineMode = "auto" | "viral_paper" | "manim_only" | "motion_only";

export const ENGINE_MODE_OPTIONS: Array<{
  id: EngineMode;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: "auto",
    label: "Auto (Hybrid — Recommended)",
    shortLabel: "Auto Hybrid",
    description:
      "Manim for equations, graphs & derivations; Motion HTML for intros, flashcards, timelines & recaps.",
  },
  {
    id: "viral_paper",
    label: "Viral Taped-Paper + Planner (Color-Pencil)",
    shortLabel: "Viral Taped-Paper",
    description:
      "Taped-paper question breakdown → pinned strategy checklist ticked live → color-changing pencil subject graphics.",
  },
  {
    id: "manim_only",
    label: "Manim Only",
    shortLabel: "Manim Only",
    description: "Forces all scenes to use Python / Manim Community Edition.",
  },
  {
    id: "motion_only",
    label: "Motion Graphics Only (HTML/CSS)",
    shortLabel: "Motion HTML",
    description: "Forces all scenes to HTML/CSS/JS animations (faster for non-STEM & promos).",
  },
];

export type VisualEngine =
  | "manim_2d"
  | "manim_3d"
  | "physics_sim"
  | "chemistry_mol"
  | "bio_diagram"
  | "lang_card"
  | "code_walkthrough"
  | "timeline_map";

export type SceneRole = "hook" | "intuition" | "derivation" | "visual_3d" | "recap";

export type ScienceSubject =
  | "auto"
  | "language_learning"
  | "physics"
  | "mathematics"
  | "chemistry"
  | "biology"
  | "computer_science"
  | "astronomy"
  | "history_geography"
  | "economics_business";

export type VoiceId =
  | "en-US-AndrewMultilingualNeural"
  | "en-US-AvaMultilingualNeural"
  | "en-US-AndrewNeural"
  | "en-US-JennyNeural"
  | "en-GB-SoniaNeural"
  | "en-GB-RyanNeural"
  | "ur-PK-AsadNeural"
  | "ur-PK-UzmaNeural"
  | "ar-SA-HamedNeural"
  | "ar-SA-ZariyahNeural"
  | "hi-IN-MadhurNeural"
  | "hi-IN-SwaraNeural"
  | "es-ES-AlvaroNeural"
  | "es-MX-DaliaNeural"
  | "fr-FR-HenriNeural"
  | "fr-FR-DeniseNeural"
  | "de-DE-ConradNeural"
  | "zh-CN-YunxiNeural"
  | "zh-CN-XiaoxiaoNeural"
  | "ja-JP-KeitaNeural"
  | "tr-TR-AhmetNeural";

export type VoiceEngine = "edge" | "gemini" | "elevenlabs";

export type GeminiVoiceId = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export type VoiceRate = "-15%" | "-8%" | "+0%" | "+10%" | "+18%";

export type VoicePitch = "-4Hz" | "+0Hz" | "+4Hz";

export const GEMINI_VOICE_OPTIONS: Array<{
  id: GeminiVoiceId;
  label: string;
  tone: string;
}> = [
  { id: "Kore", label: "Kore — Clear Tutor (Female)", tone: "Warm & articulate" },
  { id: "Puck", label: "Puck — Upbeat Explainer (Male)", tone: "Engaging & lively" },
  { id: "Charon", label: "Charon — Deep Lecturer (Male)", tone: "Calm & authoritative" },
  { id: "Fenrir", label: "Fenrir — Confident Narrator (Male)", tone: "Crisp & expressive" },
  { id: "Zephyr", label: "Zephyr — Friendly Guide (Female)", tone: "Bright & clear" },
];

export const VOICE_RATE_OPTIONS: Array<{ id: VoiceRate; label: string }> = [
  { id: "-15%", label: "0.85x Slow" },
  { id: "-8%", label: "0.92x Clear" },
  { id: "+0%", label: "1.0x Normal" },
  { id: "+10%", label: "1.1x Brisk" },
  { id: "+18%", label: "1.18x Fast" },
];

export type SpeakerPersonaId =
  | "standard"
  | "ksa_muslim_male"
  | "ksa_muslim_female"
  | "native_accent_auto"
  | "urdu_pak_english"
  | "british_muslim"
  | "egyptian_english"
  | "custom";

export interface SpeakerPersonaOption {
  id: SpeakerPersonaId;
  label: string;
  shortLabel: string;
  recommendedGeminiVoice: GeminiVoiceId;
  description: string;
}

export const SPEAKER_PERSONA_OPTIONS: SpeakerPersonaOption[] = [
  {
    id: "standard",
    label: "Standard Clear Tutor (Default)",
    shortLabel: "Standard Tutor",
    recommendedGeminiVoice: "Kore",
    description: "Neutral, crisp studio tutor voice matching your selected narration language.",
  },
  {
    id: "ksa_muslim_male",
    label: "KSA Native Muslim Speaker — Male (Fluent + Native Arabic Letters)",
    shortLabel: "KSA Native Male",
    recommendedGeminiVoice: "Charon",
    description:
      "Educated Saudi Arabian Muslim male teacher: smooth fluent speech in your chosen language with authentic native Arabic Makharij (ح، خ، ع، غ، ق، ص، ض، ط، ظ).",
  },
  {
    id: "ksa_muslim_female",
    label: "KSA Native Muslim Speaker — Female (Fluent + Native Arabic Letters)",
    shortLabel: "KSA Native Female",
    recommendedGeminiVoice: "Kore",
    description:
      "Warm Saudi Arabian Muslim female teacher: natural fluent speech in your chosen language with authentic native Arabic Makharij and smooth code-switching.",
  },
  {
    id: "native_accent_auto",
    label: "Native Local Speaker (All Languages — Auto Accent)",
    shortLabel: "Native Auto (All Langs)",
    recommendedGeminiVoice: "Fenrir",
    description:
      "Automatically speaks like a real native teacher of whichever narration language you choose, pronouncing embedded native alphabets and cultural terms authentically.",
  },
  {
    id: "urdu_pak_english",
    label: "Pakistani / Urdu-English Muslim Tutor (Bilingual Native)",
    shortLabel: "Urdu-English Native",
    recommendedGeminiVoice: "Fenrir",
    description:
      "Articulate South Asian Muslim educator with smooth English and authentic Urdu/Arabic pronunciation.",
  },
  {
    id: "british_muslim",
    label: "British Muslim Academic Tutor (UK English + Native Arabic)",
    shortLabel: "British Muslim",
    recommendedGeminiVoice: "Charon",
    description:
      "Refined British English tutor who pronounces Arabic alphabets, names, and Islamic terms natively.",
  },
  {
    id: "egyptian_english",
    label: "Egyptian Bilingual Scholar (Fluent + Native Arabic)",
    shortLabel: "Egyptian Native",
    recommendedGeminiVoice: "Puck",
    description:
      "Warm Egyptian educator delivering clear explanations with native Arabic articulation.",
  },
  {
    id: "custom",
    label: "Custom Speaker Persona (Any Accent / Language Mix)",
    shortLabel: "Custom Persona",
    recommendedGeminiVoice: "Kore",
    description:
      "Describe any accent, cultural background, or multilingual pronunciation style in your own words.",
  },
];

export const VOICE_PITCH_OPTIONS: Array<{ id: VoicePitch; label: string }> = [
  { id: "-4Hz", label: "Deep" },
  { id: "+0Hz", label: "Natural" },
  { id: "+4Hz", label: "Bright" },
];

export type WorkspaceTab =
  | "editor"
  | "paper"
  | "campaigns"
  | "templates"
  | "video_editor"
  | "render"
  | "videos"
  | "history"
  | "backend"
  | "batch";

export interface VideoEditPlan {
  trimStart: number;
  trimEnd: number | null;
  speed: number;
  volume: number;
  brightness: number;
  contrast: number;
  saturation: number;
  titleText: string;
  titlePosition: "top" | "bottom" | "center";
  subtitleText: string;
  burnCaptions: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  aspectCrop: "original" | "16:9" | "9:16" | "1:1";
  editSummary: string;
}

export type PaperStyle = "lined_paper" | "whiteboard" | "chalkboard";

export type PenStyle = "stylus" | "hand_pen" | "none";

export type PaperSolverEngine = "viral_paper" | "direct_pdf" | "paper_html" | "manim";

export type DirectPdfCameraMode = "zoomed_question" | "full_page";

export type {
  ExamBoardId,
  InkPaletteId,
  PaperArchetypeId,
  WritingStyleId,
} from "./data/examBoards";

/** Normalized [ymin, xmin, ymax, xmax] bounding box in 0..1000 page coordinates */
export type PaperBoundingBox = [number, number, number, number];

export interface ExtractedPaperQuestion {
  id: string;
  number: string;
  title: string;
  questionText: string;
  difficulty: "easy" | "medium" | "hard";
  hasDiagram: boolean;
  diagramDescription?: string;
  pageNumber?: number;
  figureBox?: PaperBoundingBox;
  questionBox?: PaperBoundingBox;
  croppedImageDataUrl?: string;
  includeCroppedImage?: boolean;
  selected: boolean;
}

export interface ParsedPaperData {
  fileName: string;
  paperTitle: string;
  detectedSubject: ScienceSubject;
  detectedLanguage: string;
  summary: string;
  pageImages?: string[];
  questions: ExtractedPaperQuestion[];
}

export const PAPER_STYLE_OPTIONS: Array<{
  id: PaperStyle;
  label: string;
  description: string;
  swatchBg: string;
  swatchInk: string;
}> = [
  {
    id: "lined_paper",
    label: "Notebook / Exam Paper",
    description: "Warm cream ruled paper, red margin line & navy/blue pen ink",
    swatchBg: "#FDFBF7",
    swatchInk: "#1E3A8A",
  },
  {
    id: "whiteboard",
    label: "Clean Whiteboard",
    description: "Bright crisp whiteboard with black, blue & orange markers",
    swatchBg: "#FFFFFF",
    swatchInk: "#0F172A",
  },
  {
    id: "chalkboard",
    label: "Dark Chalkboard",
    description: "Deep slate board with high-contrast chalk & glowing stylus ink",
    swatchBg: "#0F172A",
    swatchInk: "#38BDF8",
  },
];

export const PEN_STYLE_OPTIONS: Array<{
  id: PenStyle;
  label: string;
  description: string;
}> = [
  {
    id: "stylus",
    label: "Sleek Writing Pen",
    description: "Precision tilted pen nib tracing every equation and diagram",
  },
  {
    id: "hand_pen",
    label: "Hand Holding Pen",
    description: "Tutor hand holding a pen writing live on the paper sheet",
  },
];

export type BatchItemStatus = "pending" | "generating" | "rendering" | "done" | "failed";

export interface BatchQueueItem {
  id: string;
  projectId?: string;
  mode?: StudioMode;
  engineMode?: EngineMode;
  singleEngine?: RenderEngine;
  topic: string;
  subject: ScienceSubject;
  teachingTemplate?: TeachingTemplate;
  length?: VideoLength;
  voice?: VoiceId;
  voiceEngine?: VoiceEngine;
  geminiVoice?: GeminiVoiceId;
  speakerPersona?: SpeakerPersonaId;
  customSpeakerPersona?: string;
  voiceRate?: VoiceRate;
  voicePitch?: VoicePitch;
  quality?: RenderQuality;
  aspectRatio?: AspectRatio;
  subtitles?: boolean;
  status: BatchItemStatus;
  lessonTitle?: string;
  sceneCount: number;
  scenes?: LessonScene[];
  narration?: string;
  manimCode?: string;
  error?: string;
  renderedBlobUrl?: string;
  createdAt: string;
}

export interface VoiceOption {
  id: VoiceId;
  name: string;
  language: string;
  meta: string;
  label: string;
  isRtl?: boolean;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  // Multilingual (Auto-speaks mixed scripts cleanly)
  {
    id: "en-US-AndrewMultilingualNeural",
    name: "Andrew (Multilingual)",
    language: "Multilingual",
    meta: "Male, Any Language",
    label: "Andrew — Multilingual (Male, Auto Language)",
  },
  {
    id: "en-US-AvaMultilingualNeural",
    name: "Ava (Multilingual)",
    language: "Multilingual",
    meta: "Female, Any Language",
    label: "Ava — Multilingual (Female, Auto Language)",
  },
  // English
  {
    id: "en-US-AndrewNeural",
    name: "Andrew",
    language: "English",
    meta: "Male, US",
    label: "Andrew — English (Male, US)",
  },
  {
    id: "en-US-JennyNeural",
    name: "Jenny",
    language: "English",
    meta: "Female, US",
    label: "Jenny — English (Female, US)",
  },
  {
    id: "en-GB-SoniaNeural",
    name: "Sonia",
    language: "English",
    meta: "Female, UK",
    label: "Sonia — English (Female, UK)",
  },
  {
    id: "en-GB-RyanNeural",
    name: "Ryan",
    language: "English",
    meta: "Male, UK",
    label: "Ryan — English (Male, UK)",
  },
  // Urdu
  {
    id: "ur-PK-AsadNeural",
    name: "Asad",
    language: "Urdu",
    meta: "Male, PK",
    label: "Asad — Urdu (Male, PK)",
    isRtl: true,
  },
  {
    id: "ur-PK-UzmaNeural",
    name: "Uzma",
    language: "Urdu",
    meta: "Female, PK",
    label: "Uzma — Urdu (Female, PK)",
    isRtl: true,
  },
  // Arabic
  {
    id: "ar-SA-HamedNeural",
    name: "Hamed",
    language: "Arabic",
    meta: "Male, SA",
    label: "Hamed — Arabic (Male, SA)",
    isRtl: true,
  },
  {
    id: "ar-SA-ZariyahNeural",
    name: "Zariyah",
    language: "Arabic",
    meta: "Female, SA",
    label: "Zariyah — Arabic (Female, SA)",
    isRtl: true,
  },
  // Hindi
  {
    id: "hi-IN-MadhurNeural",
    name: "Madhur",
    language: "Hindi",
    meta: "Male, IN",
    label: "Madhur — Hindi (Male, IN)",
  },
  {
    id: "hi-IN-SwaraNeural",
    name: "Swara",
    language: "Hindi",
    meta: "Female, IN",
    label: "Swara — Hindi (Female, IN)",
  },
  // Spanish
  {
    id: "es-ES-AlvaroNeural",
    name: "Alvaro",
    language: "Spanish",
    meta: "Male, ES",
    label: "Alvaro — Spanish (Male, ES)",
  },
  {
    id: "es-MX-DaliaNeural",
    name: "Dalia",
    language: "Spanish",
    meta: "Female, MX",
    label: "Dalia — Spanish (Female, MX)",
  },
  // French
  {
    id: "fr-FR-HenriNeural",
    name: "Henri",
    language: "French",
    meta: "Male, FR",
    label: "Henri — French (Male, FR)",
  },
  {
    id: "fr-FR-DeniseNeural",
    name: "Denise",
    language: "French",
    meta: "Female, FR",
    label: "Denise — French (Female, FR)",
  },
  // German
  {
    id: "de-DE-ConradNeural",
    name: "Conrad",
    language: "German",
    meta: "Male, DE",
    label: "Conrad — German (Male, DE)",
  },
  // Chinese Mandarin
  {
    id: "zh-CN-YunxiNeural",
    name: "Yunxi",
    language: "Chinese (Mandarin)",
    meta: "Male, CN",
    label: "Yunxi — Mandarin Chinese (Male, CN)",
  },
  {
    id: "zh-CN-XiaoxiaoNeural",
    name: "Xiaoxiao",
    language: "Chinese (Mandarin)",
    meta: "Female, CN",
    label: "Xiaoxiao — Mandarin Chinese (Female, CN)",
  },
  // Japanese
  {
    id: "ja-JP-KeitaNeural",
    name: "Keita",
    language: "Japanese",
    meta: "Male, JP",
    label: "Keita — Japanese (Male, JP)",
  },
  // Turkish
  {
    id: "tr-TR-AhmetNeural",
    name: "Ahmet",
    language: "Turkish",
    meta: "Male, TR",
    label: "Ahmet — Turkish (Male, TR)",
  },
];

export const SUBJECT_OPTIONS: Array<{ id: ScienceSubject; label: string }> = [
  { id: "auto", label: "Auto-Detect Subject" },
  { id: "language_learning", label: "Language Learning (Vocab, Grammar & Script)" },
  { id: "physics", label: "Physics" },
  { id: "mathematics", label: "Mathematics" },
  { id: "chemistry", label: "Chemistry" },
  { id: "biology", label: "Biology" },
  { id: "computer_science", label: "Computer Science & Coding" },
  { id: "astronomy", label: "Astronomy & Earth Science" },
  { id: "history_geography", label: "History & Geography" },
  { id: "economics_business", label: "Economics & Finance" },
];

export const TEACHING_TEMPLATE_OPTIONS: Array<{
  id: TeachingTemplate;
  label: string;
  description: string;
}> = [
  {
    id: "standard",
    label: "Standard Explainer",
    description: "Hook → Visual intuition → Step-by-step board breakdown → Recap",
  },
  {
    id: "planner_visual",
    label: "Planner: Understand → Plan → Solve (Visual)",
    description:
      "Taped-paper question breakdown, pinned live-ticked checklist, color-pencil subject graphics & takeaway",
  },
  {
    id: "tutor_examples",
    label: "Tutor + 2 Worked Examples",
    description: "Concept rule + Easy Example #1 + Harder Example #2 + Recap",
  },
  {
    id: "deep_problem_solver",
    label: "Deep Problem Solver + Quiz",
    description: "Full derivation, edge cases, common mistakes & student practice quiz",
  },
  {
    id: "language_dialogue",
    label: "Language Vocab + Dialogue",
    description: "Flashcards, pronunciation, color-coded grammar & real dialogue",
  },
];

export const SCENE_ROLE_LABELS: Record<SceneRole, string> = {
  hook: "Hook",
  intuition: "Intuition",
  derivation: "Board Breakdown",
  visual_3d: "3D Visual",
  recap: "Recap",
};

export const VISUAL_ENGINE_LABELS: Record<VisualEngine, string> = {
  manim_2d: "2D Board",
  manim_3d: "3D Manim",
  physics_sim: "Physics Sim",
  chemistry_mol: "Chemistry / RDKit",
  bio_diagram: "SVG Diagram",
  lang_card: "Language Cards & Grammar",
  code_walkthrough: "Code Walkthrough",
  timeline_map: "Timeline & Concept Map",
};

export const EXAMPLE_TOPICS: Array<{ title: string; subject: ScienceSubject; prompt: string }> = [
  {
    title: "Pythagorean theorem",
    subject: "mathematics",
    prompt: "Explain the Pythagorean theorem visually with a right triangle and area squares",
  },
  {
    title: "English tenses visually",
    subject: "language_learning",
    prompt: "Teach Past, Present, and Future continuous tenses with timeline examples, flashcards, and color-coded grammar",
  },
  {
    title: "Spanish greetings & phrases",
    subject: "language_learning",
    prompt: "Teach 5 essential everyday Spanish greetings with pronunciation breakdown, English translation cards, and a short dialogue",
  },
  {
    title: "Binary search algorithm",
    subject: "computer_science",
    prompt: "Explain how binary search cuts a sorted array in half step by step with visual pointers and code walkthrough",
  },
  {
    title: "Electromagnetic waves",
    subject: "physics",
    prompt: "Explain how electric and magnetic fields oscillate perpendicularly in 3D to form light waves",
  },
  {
    title: "Silk Road trade timeline",
    subject: "history_geography",
    prompt: "Explain how the ancient Silk Road connected East and West with an animated historical timeline and concept map",
  },
];

export interface Science3DNode {
  id: string;
  label?: string;
  kind: "sphere" | "box" | "cylinder" | "torus" | "cone" | "orbit_ring" | "arrow" | "wave";
  position: [number, number, number];
  scale?: [number, number, number];
  rotation?: [number, number, number];
  target?: [number, number, number]; // used for cylinder bond or arrow endpoint
  radius?: number;
  color: string;
  metalness?: number;
  roughness?: number;
  animation?: "none" | "spin" | "orbit" | "bob" | "wave_travel";
  orbitRadius?: number;
  orbitSpeed?: number;
  orbitTilt?: number;
}

export interface Science3DSpec {
  title: string;
  subtitle?: string;
  preset: "molecule" | "atom" | "wave" | "orbital" | "geometry" | "custom";
  cameraPosition?: [number, number, number];
  nodes: Science3DNode[];
}

export interface LessonScene {
  id: string;
  title: string;
  role: SceneRole;
  engine?: RenderEngine;
  sceneType: SceneType;
  visualEngine: VisualEngine;
  visualPlan: string;
  narration: string;
  narrationBeats?: string[];
  manimCode: string;
  svgDiagram?: string;
  scene3DSpec?: Science3DSpec;
}

export type SceneRenderStage =
  | "queued"
  | "rendering"
  | "healing"
  | "done"
  | "failed";

export interface SceneRenderProgress {
  sceneId: string;
  title: string;
  engine?: RenderEngine;
  sceneType: SceneType;
  visualEngine: VisualEngine;
  stage: SceneRenderStage;
  healAttempt: number;
  maxHealAttempts: number;
  durationSec?: number;
  lastFixSummary?: string;
  error?: string;
}

export interface HistoryItem {
  id: string;
  mode: StudioMode;
  engineMode?: EngineMode;
  singleEngine?: RenderEngine;
  topic: string;
  lessonTitle: string;
  subject: ScienceSubject;
  teachingTemplate?: TeachingTemplate;
  length: VideoLength;
  voice: VoiceId;
  voiceEngine?: VoiceEngine;
  geminiVoice?: GeminiVoiceId;
  speakerPersona?: SpeakerPersonaId;
  customSpeakerPersona?: string;
  voiceRate?: VoiceRate;
  voicePitch?: VoicePitch;
  quality: RenderQuality;
  aspectRatio: AspectRatio;
  enable3D: boolean;
  enableSciencePacks: boolean;
  subtitles: boolean;
  narration: string;
  manimCode: string;
  scenes: LessonScene[];
  createdAt: string;
  updatedAt: string;
}

export interface ConnectionStatus {
  state: "idle" | "testing" | "connected" | "error";
  message: string;
  supportsMultiScene?: boolean;
  supportsPhase2?: boolean;
  supportsDatabase?: boolean;
  checkedAt?: string;
}

export interface RenderResult {
  blobUrl: string;
  fileSizeBytes: number;
  durationMs: number;
  voice: VoiceId;
  quality: RenderQuality;
  aspectRatio: AspectRatio;
  sceneCount: number;
  renderedAt: string;
  savedVideoId?: string;
}

export type VideoAssetKind = "full_paper" | "question_short" | "lesson" | "template_video";

export interface SavedVideoItem {
  id: string;
  title: string;
  topic: string;
  filename?: string;
  projectId?: string;
  subject: ScienceSubject;
  voice: VoiceId;
  quality: RenderQuality;
  aspectRatio: AspectRatio;
  sceneCount: number;
  fileSizeBytes: number;
  renderDurationMs: number;
  durationSec?: number;
  kind?: VideoAssetKind;
  platform?: string;
  campaignId?: string | null;
  campaignName?: string | null;
  paperTitle?: string | null;
  questionNumber?: string | null;
  chaptersText?: string | null;
  hasThumbnail?: boolean;
  storageBackend?: "dokploy_db" | "local_indexeddb";
  savedAt: string;
}

export type ThumbnailStyle = "bold_youtube" | "clean_exam" | "dark_studio";

export interface BrandSettings {
  channelName: string;
  badgeText: string;
  accentColor: string;
  thumbnailStyle: ThumbnailStyle;
  hasLogo: boolean;
  logoFilename?: string | null;
  logoMime?: string | null;
  updatedAt: number;
}

export type PlatformExportKey =
  | "full_youtube_16x9"
  | "full_vertical_9x16"
  | "full_square_1x1"
  | "short_reels_9x16"
  | "short_square_1x1"
  | "short_clip_16x9";

export interface PlatformExportOption {
  key: PlatformExportKey;
  label: string;
  shortLabel: string;
  kind: "full_paper" | "question_short";
  aspectRatio: AspectRatio;
  platformTag: string;
  description: string;
  defaultEnabled: boolean;
}

export const PLATFORM_EXPORT_OPTIONS: PlatformExportOption[] = [
  {
    key: "full_youtube_16x9",
    label: "YouTube Full Paper (16:9 Widescreen)",
    shortLabel: "YouTube 16:9 Full",
    kind: "full_paper",
    aspectRatio: "16:9",
    platformTag: "youtube_16x9",
    description: "Complete lengthy exam paper walkthrough with auto-generated YouTube timestamps & cover thumbnail.",
    defaultEnabled: true,
  },
  {
    key: "full_vertical_9x16",
    label: "Full Paper Vertical (9:16 Mobile)",
    shortLabel: "Mobile 9:16 Full",
    kind: "full_paper",
    aspectRatio: "9:16",
    platformTag: "vertical_full_9x16",
    description: "Entire paper stitched vertically for mobile-first LMS, Telegram, and WhatsApp channels.",
    defaultEnabled: false,
  },
  {
    key: "full_square_1x1",
    label: "Full Paper Square (1:1 Feed)",
    shortLabel: "Square 1:1 Full",
    kind: "full_paper",
    aspectRatio: "1:1",
    platformTag: "square_full_1x1",
    description: "Complete paper stitched in 1:1 square format for Facebook / LinkedIn / Instagram feeds.",
    defaultEnabled: false,
  },
  {
    key: "short_reels_9x16",
    label: "Per-Question Shorts / Reels / TikTok (9:16)",
    shortLabel: "Shorts/Reels 9:16",
    kind: "question_short",
    aspectRatio: "9:16",
    platformTag: "shorts_reels_9x16",
    description: "Automatically extracts a dedicated vertical short video for EVERY single question in the paper.",
    defaultEnabled: true,
  },
  {
    key: "short_square_1x1",
    label: "Per-Question Square Clips (1:1 Feed)",
    shortLabel: "Square 1:1 Clip",
    kind: "question_short",
    aspectRatio: "1:1",
    platformTag: "instagram_square_1x1",
    description: "Extracts a crisp 1:1 square clip for each question for Instagram, LinkedIn, and Facebook.",
    defaultEnabled: false,
  },
  {
    key: "short_clip_16x9",
    label: "Per-Question Landscape Clips (16:9)",
    shortLabel: "YouTube 16:9 Clip",
    kind: "question_short",
    aspectRatio: "16:9",
    platformTag: "youtube_clip_16x9",
    description: "Extracts an individual widescreen 16:9 video for each question (great for playlists & LMS modules).",
    defaultEnabled: false,
  },
];

export interface CampaignPaperItem {
  id: string;
  file: File;
  name: string;
  sizeBytes: number;
  status: "queued" | "parsing" | "solving" | "rendering" | "done" | "error";
  progressText?: string;
  questionCount?: number;
  completedQuestions?: number;
  generatedVideosCount?: number;
  error?: string;
}

export interface CampaignRecord {
  id: string;
  name: string;
  status: string;
  totalPapers: number;
  completedPapers: number;
  totalVideos: number;
  platforms: string[];
  config?: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export interface CampaignRunProgress {
  active: boolean;
  paused: boolean;
  campaignId: string;
  campaignName: string;
  paperIndex: number;
  totalPapers: number;
  activePaperName: string;
  activeQuestionLabel: string;
  activeFormatLabel: string;
  videosSaved: number;
  statusMessage: string;
}

export interface CustomTemplateFieldDef {
  key: string;
  label: string;
  type: "text" | "textarea" | "image" | "select" | "number";
  options?: string[];
  rtl?: boolean;
}

export interface CustomTemplateRecord {
  id: string;
  name: string;
  category: string;
  description: string;
  htmlCode: string;
  fields: CustomTemplateFieldDef[];
  defaults: Record<string, string>;
  isRtl: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TemplateBatchItemPayload {
  title: string;
  filename?: string;
  html_code: string;
  aspect_ratio: AspectRatio;
  quality: RenderQuality;
  narration?: string;
  voice?: string;
  voice_rate?: string;
  voice_pitch?: string;
  audio_base64?: string | null;
  audio_mime_type?: string | null;
  silent_duration_sec?: number;
  subtitles?: boolean;
  platform?: string;
  template_name?: string;
  auto_thumbnail?: boolean;
  embed_thumbnail?: boolean;
}

export interface TemplateBatchStatus {
  batch_id: string;
  batch_name: string;
  status: "queued" | "running" | "done" | "error" | "cancelled";
  cancelled?: boolean;
  total: number;
  completed: number;
  failed: number;
  current_index: number;
  current_title: string;
  saved_videos: SavedVideoItem[];
  errors: Array<{ index: number; title: string; error: string }>;
  created_at: number;
  updated_at: number;
}

export type PaperPackagingMode = "both" | "clips_only" | "master_only";

export type PaperAiModelTier = "smart_auto" | "economy" | "balanced" | "high_accuracy";

export interface LongPdfUploadInfo {
  paper_id: string;
  filename: string;
  title: string;
  total_pages: number;
  has_pymupdf: boolean;
  created_at: number;
}

export type PaperJobItemStatus =
  | "pending"
  | "solving"
  | "rendering"
  | "saved"
  | "failed";

export interface PaperJobItemRecord {
  item_id: string;
  job_id: string;
  sort_order: number;
  question_number: string;
  question_title: string;
  question_text: string;
  page_numbers: number[];
  question_box?: PaperBoundingBox | null;
  figure_box?: PaperBoundingBox | null;
  status: PaperJobItemStatus;
  overflow_sheets_count: number;
  saved_video_id?: string | null;
  duration_sec: number;
  error_message?: string | null;
  updated_at: number;
}

export type PaperJobStatus =
  | "queued"
  | "running"
  | "stitching"
  | "done"
  | "partial_error"
  | "cancelled"
  | "error";

export interface PaperJobRecord {
  job_id: string;
  paper_id?: string | null;
  title: string;
  status: PaperJobStatus;
  cancelled: boolean;
  packaging_mode: PaperPackagingMode;
  aspect_ratio: AspectRatio;
  quality: RenderQuality;
  config?: Record<string, unknown>;
  master_video_id?: string | null;
  chapters_text?: string | null;
  total_items: number;
  completed_items: number;
  failed_items: number;
  current_label: string;
  created_at: number;
  updated_at: number;
  items?: PaperJobItemRecord[];
}




