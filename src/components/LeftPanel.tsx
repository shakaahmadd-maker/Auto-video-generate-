import { useState, type RefObject } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  ListPlus,
  Loader2,
  PenTool,
  Plug,
  Sparkles,
} from "lucide-react";
import {
  ENGINE_MODE_OPTIONS,
  EXAMPLE_TOPICS,
  GEMINI_VOICE_OPTIONS,
  SPEAKER_PERSONA_OPTIONS,
  SUBJECT_OPTIONS,
  TEACHING_TEMPLATE_OPTIONS,
  VOICE_OPTIONS,
  VOICE_PITCH_OPTIONS,
  VOICE_RATE_OPTIONS,
  type AspectRatio,
  type ConnectionStatus,
  type EngineMode,
  type GeminiVoiceId,
  type RenderQuality,
  type ScienceSubject,
  type SpeakerPersonaId,
  type StudioMode,
  type TeachingTemplate,
  type VideoLength,
  type VoiceEngine,
  type VoiceId,
  type VoicePitch,
  type VoiceRate,
} from "../types";

interface LeftPanelProps {
  mode: StudioMode;
  onModeChange: (value: StudioMode) => void;
  engineMode: EngineMode;
  onEngineModeChange: (value: EngineMode) => void;
  topic: string;
  onTopicChange: (value: string) => void;
  topicInputRef: RefObject<HTMLTextAreaElement | null>;
  subject: ScienceSubject;
  onSubjectChange: (value: ScienceSubject) => void;
  teachingTemplate: TeachingTemplate;
  onTeachingTemplateChange: (value: TeachingTemplate) => void;
  videoLength: VideoLength;
  onVideoLengthChange: (value: VideoLength) => void;
  aspectRatio: AspectRatio;
  onAspectRatioChange: (value: AspectRatio) => void;
  voice: VoiceId;
  onVoiceChange: (value: VoiceId) => void;
  voiceEngine: VoiceEngine;
  onVoiceEngineChange: (value: VoiceEngine) => void;
  geminiVoice: GeminiVoiceId;
  onGeminiVoiceChange: (value: GeminiVoiceId) => void;
  speakerPersona: SpeakerPersonaId;
  onSpeakerPersonaChange: (value: SpeakerPersonaId) => void;
  customSpeakerPersona: string;
  onCustomSpeakerPersonaChange: (value: string) => void;
  voiceRate: VoiceRate;
  onVoiceRateChange: (value: VoiceRate) => void;
  voicePitch: VoicePitch;
  onVoicePitchChange: (value: VoicePitch) => void;
  quality: RenderQuality;
  onQualityChange: (value: RenderQuality) => void;
  enable3D: boolean;
  onEnable3DChange: (value: boolean) => void;
  enableSciencePacks: boolean;
  onEnableSciencePacksChange: (value: boolean) => void;
  subtitles: boolean;
  onSubtitlesChange: (value: boolean) => void;
  enableAudioPolish: boolean;
  onEnableAudioPolishChange: (value: boolean) => void;
  autoHeal: boolean;
  onAutoHealChange: (value: boolean) => void;
  backendUrl: string;
  onBackendUrlChange: (value: string) => void;
  connectionStatus: ConnectionStatus;
  onTestConnection: () => void;
  onOpenBackendSetup: () => void;
  isGenerating: boolean;
  generationError: string | null;
  onGenerate: () => void;
  onQueueTopic: () => void;
  queueCount: number;
  onOpenPdfPaperSolver: () => void;
  parsedPaperQuestionCount: number;
}

export function LeftPanel({
  mode,
  onModeChange,
  engineMode,
  onEngineModeChange,
  topic,
  onTopicChange,
  topicInputRef,
  subject,
  onSubjectChange,
  teachingTemplate,
  onTeachingTemplateChange,
  videoLength,
  onVideoLengthChange,
  aspectRatio,
  onAspectRatioChange,
  voice,
  onVoiceChange,
  voiceEngine,
  onVoiceEngineChange,
  geminiVoice,
  onGeminiVoiceChange,
  speakerPersona,
  onSpeakerPersonaChange,
  customSpeakerPersona,
  onCustomSpeakerPersonaChange,
  voiceRate,
  onVoiceRateChange,
  voicePitch,
  onVoicePitchChange,
  quality,
  onQualityChange,
  enable3D,
  onEnable3DChange,
  enableSciencePacks,
  onEnableSciencePacksChange,
  subtitles,
  onSubtitlesChange,
  enableAudioPolish,
  onEnableAudioPolishChange,
  autoHeal,
  onAutoHealChange,
  backendUrl,
  onBackendUrlChange,
  connectionStatus,
  onTestConnection,
  onOpenBackendSetup,
  isGenerating,
  generationError,
  onGenerate,
  onQueueTopic,
  queueCount,
  onOpenPdfPaperSolver,
  parsedPaperQuestionCount,
}: LeftPanelProps) {
  const [justQueued, setJustQueued] = useState(false);

  const handleQueueClick = () => {
    if (!topic.trim()) return;
    onQueueTopic();
    setJustQueued(true);
    window.setTimeout(() => setJustQueued(false), 1800);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !isGenerating && topic.trim()) {
      e.preventDefault();
      onGenerate();
    }
  };

  return (
    <aside className="bg-[#0E1420] border-b lg:border-b-0 lg:border-r border-slate-800/90 flex flex-col">
      <div className="p-5 sm:p-6 space-y-5 flex-1">
        {/* Studio Mode Switch */}
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-slate-100 tracking-wide">
              Production Mode
            </span>
            <span className="text-xs text-slate-500">
              {mode === "lesson" ? "Multi-engine tutor" : "Quick single clip"}
            </span>
          </div>
          <div
            role="radiogroup"
            aria-label="Production mode"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#090D14] border border-slate-800/90"
          >
            <button
              type="button"
              role="radio"
              aria-checked={mode === "lesson"}
              onClick={() => onModeChange("lesson")}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                mode === "lesson"
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Full Lesson <span className="text-slate-400 ml-1">3–6 scenes</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === "single"}
              onClick={() => onModeChange("single")}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                mode === "single"
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Single Scene
            </button>
          </div>
        </section>

        {/* Hybrid Engine Mode Selector */}
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-slate-100 tracking-wide">
              Engine Mode
            </span>
            <span className="text-xs text-cyan-400 font-medium">
              {engineMode === "auto"
                ? "Manim + Motion HTML"
                : engineMode === "viral_paper"
                  ? "Viral Taped-Paper"
                  : engineMode === "manim_only"
                    ? "Python / Manim"
                    : "HTML / CSS / JS"}
            </span>
          </div>
          <div
            role="radiogroup"
            aria-label="Render engine mode"
            className="space-y-1.5"
          >
            {ENGINE_MODE_OPTIONS.map((opt) => {
              const selected = engineMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onEngineModeChange(opt.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                    selected
                      ? opt.id === "motion_only"
                        ? "bg-cyan-950/35 border-cyan-500/70 text-white"
                        : "bg-slate-800/90 border-[#FF6B00]/75 text-white"
                      : "bg-[#090D14] border-slate-800/90 text-slate-300 hover:border-slate-700 hover:text-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{opt.label}</span>
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        selected
                          ? opt.id === "motion_only"
                            ? "bg-cyan-400"
                            : "bg-[#FF6B00]"
                          : "bg-slate-700"
                      }`}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Quick Launch: PDF Exam Paper Solver & Writing Pen */}
        <section>
          <button
            type="button"
            onClick={onOpenPdfPaperSolver}
            className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#090D14] hover:bg-slate-800/80 border border-slate-800 hover:border-[#FF6B00]/60 transition-colors text-left cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-md bg-[#FF6B00]/15 border border-[#FF6B00]/30 flex items-center justify-center shrink-0">
                <PenTool className="w-4 h-4 text-[#FF6B00]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100 group-hover:text-white flex items-center gap-1.5">
                  <span>Upload PDF / Exam Paper</span>
                  {parsedPaperQuestionCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-[#FF6B00]/20 text-[#FF6B00] text-[10px] font-bold tabular-nums">
                      {parsedPaperQuestionCount} Qs
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 truncate">
                  Solve paper step-by-step with Writing Pen
                </p>
              </div>
            </div>
            <FileText
              className="w-4 h-4 text-slate-500 group-hover:text-[#FF6B00] shrink-0 transition-colors"
              aria-hidden="true"
            />
          </button>
        </section>

        {/* Step 1: Topic Input */}
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor="topic-input"
              className="text-sm font-semibold text-slate-100 tracking-wide"
            >
              Lesson Topic or Prompt
            </label>
            <span className="text-xs text-slate-500 tabular-nums">
              {topic.length} / 2000
            </span>
          </div>

          <textarea
            ref={topicInputRef}
            id="topic-input"
            rows={4}
            maxLength={2000}
            value={topic}
            onChange={(e) => onTopicChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Explain any topic: e.g. Spanish greetings with flashcards, English tenses, binary search, or polar covalent bonding"
            className="w-full rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-3 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors resize-y min-h-[104px]"
          />

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
            <span className="text-slate-500">Examples:</span>
            {EXAMPLE_TOPICS.map((item, idx) => (
              <span key={item.title} className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onTopicChange(item.prompt);
                    if (mode === "lesson") {
                      onSubjectChange(item.subject);
                    }
                  }}
                  className="text-slate-400 hover:text-[#FF6B00] underline decoration-slate-700 hover:decoration-[#FF6B00] underline-offset-2 transition-colors cursor-pointer"
                >
                  {item.title}
                </button>
                {idx < EXAMPLE_TOPICS.length - 1 && (
                  <span aria-hidden="true" className="text-slate-700">
                    ·
                  </span>
                )}
              </span>
            ))}
          </div>
        </section>

        {/* Subject Focus & Teaching Template (Full Lesson mode) */}
        {mode === "lesson" && (
          <>
            <section className="space-y-2">
              <label
                htmlFor="subject-select"
                className="block text-sm font-semibold text-slate-100 tracking-wide"
              >
                Subject / Learning Track
              </label>
              <div className="relative">
                <select
                  id="subject-select"
                  value={subject}
                  onChange={(e) => onSubjectChange(e.target.value as ScienceSubject)}
                  className="w-full appearance-none rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-2.5 pr-10 text-sm text-slate-100 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors cursor-pointer"
                >
                  {SUBJECT_OPTIONS.map((option) => (
                    <option
                      key={option.id}
                      value={option.id}
                      className="bg-[#0E1420] text-slate-100"
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </section>

            <section className="space-y-2">
              <label
                htmlFor="teaching-template-select"
                className="block text-sm font-semibold text-slate-100 tracking-wide"
              >
                Teaching Template
              </label>
              <div className="relative">
                <select
                  id="teaching-template-select"
                  value={teachingTemplate}
                  onChange={(e) => onTeachingTemplateChange(e.target.value as TeachingTemplate)}
                  className="w-full appearance-none rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-2.5 pr-10 text-sm text-slate-100 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors cursor-pointer"
                >
                  {TEACHING_TEMPLATE_OPTIONS.map((option) => (
                    <option
                      key={option.id}
                      value={option.id}
                      className="bg-[#0E1420] text-slate-100"
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
              <p className="text-[11px] text-slate-500">
                {TEACHING_TEMPLATE_OPTIONS.find((t) => t.id === teachingTemplate)?.description}
              </p>
            </section>
          </>
        )}

        {/* Video Length Selector */}
        <section className="space-y-2">
          <span className="block text-sm font-semibold text-slate-100 tracking-wide">
            Video Length
          </span>
          <div
            role="radiogroup"
            aria-label="Video length"
            className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#090D14] border border-slate-800/90"
          >
            <button
              type="button"
              role="radio"
              aria-checked={videoLength === "short"}
              onClick={() => onVideoLengthChange("short")}
              className={`px-2 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                videoLength === "short"
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Short{" "}
              <span className="text-slate-400 tabular-nums ml-0.5 text-[10px]">
                {mode === "lesson" ? "(45s)" : "(15s)"}
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={videoLength === "medium"}
              onClick={() => onVideoLengthChange("medium")}
              className={`px-2 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                videoLength === "medium"
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Medium{" "}
              <span className="text-slate-400 tabular-nums ml-0.5 text-[10px]">
                {mode === "lesson" ? "(90s)" : "(30s)"}
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={videoLength === "long"}
              onClick={() => onVideoLengthChange("long")}
              className={`px-2 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                videoLength === "long"
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Long{" "}
              <span className="text-slate-400 tabular-nums ml-0.5 text-[10px]">
                {mode === "lesson" ? "(150s)" : "(60s)"}
              </span>
            </button>
          </div>
        </section>

        {/* Format & Quality */}
        <section className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-300 tracking-wide">
              Aspect Ratio
            </span>
            <div
              role="radiogroup"
              aria-label="Aspect ratio"
              className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#090D14] border border-slate-800/90"
            >
              <button
                type="button"
                role="radio"
                aria-checked={aspectRatio === "16:9"}
                onClick={() => onAspectRatioChange("16:9")}
                className={`px-1.5 py-1.5 rounded-md text-[11px] font-medium tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                  aspectRatio === "16:9"
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                16:9
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={aspectRatio === "9:16"}
                onClick={() => onAspectRatioChange("9:16")}
                className={`px-1.5 py-1.5 rounded-md text-[11px] font-medium tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                  aspectRatio === "9:16"
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                9:16
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={aspectRatio === "1:1"}
                onClick={() => onAspectRatioChange("1:1")}
                className={`px-1.5 py-1.5 rounded-md text-[11px] font-medium tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                  aspectRatio === "1:1"
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                1:1
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-300 tracking-wide">
              Render Quality
            </span>
            <div
              role="radiogroup"
              aria-label="Render quality"
              className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#090D14] border border-slate-800/90"
            >
              <button
                type="button"
                role="radio"
                aria-checked={quality === "l"}
                onClick={() => onQualityChange("l")}
                className={`px-2 py-1.5 rounded-md text-xs font-medium tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                  quality === "l"
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                480p
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={quality === "m"}
                onClick={() => onQualityChange("m")}
                className={`px-2 py-1.5 rounded-md text-xs font-medium tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                  quality === "m"
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                720p
              </button>
            </div>
          </div>
        </section>

        {/* Captions in Video (Yes / No Toggle) */}
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="block text-sm font-semibold text-slate-100 tracking-wide">
              Captions in Video
            </span>
            <span className="text-[11px] text-slate-400">
              {subtitles ? "Burned into MP4" : "Clean video (no text)"}
            </span>
          </div>
          <div
            role="radiogroup"
            aria-label="Add captions in video"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#090D14] border border-slate-800/90"
          >
            <button
              type="button"
              role="radio"
              aria-checked={subtitles}
              onClick={() => onSubtitlesChange(true)}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                subtitles
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              With Captions
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!subtitles}
              onClick={() => onSubtitlesChange(false)}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                !subtitles
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              No Captions
            </button>
          </div>
        </section>

        {/* Subtle Background Music & Transition SFX Toggle */}
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="block text-sm font-semibold text-slate-100 tracking-wide">
              Background Music &amp; SFX
            </span>
            <span className="text-[11px] text-slate-400">
              {enableAudioPolish ? "Subtle bed + ticks/chime" : "Voiceover only"}
            </span>
          </div>
          <div
            role="radiogroup"
            aria-label="Subtle background music and transition SFX"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#090D14] border border-slate-800/90"
          >
            <button
              type="button"
              role="radio"
              aria-checked={enableAudioPolish}
              onClick={() => onEnableAudioPolishChange(true)}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                enableAudioPolish
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Subtle Music &amp; SFX
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!enableAudioPolish}
              onClick={() => onEnableAudioPolishChange(false)}
              className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                !enableAudioPolish
                  ? "bg-slate-800 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Voice Only
            </button>
          </div>
        </section>

        {/* Voice Engine, Language & Pronunciation Tuning */}
        <section className="space-y-3">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="block text-sm font-semibold text-slate-100 tracking-wide">
                Voice Engine
              </span>
              <span className="text-[11px] text-slate-400">
                {voiceEngine === "edge"
                  ? "100% Free Neural"
                  : voiceEngine === "gemini"
                    ? "Natural AI Tutor"
                    : "Multilingual v2"}
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Voice synthesis engine"
              className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#090D14] border border-slate-800/90"
            >
              <button
                type="button"
                role="radio"
                aria-checked={voiceEngine === "edge"}
                onClick={() => onVoiceEngineChange("edge")}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  voiceEngine === "edge"
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Edge-TTS Free
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={voiceEngine === "gemini"}
                onClick={() => onVoiceEngineChange("gemini")}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  voiceEngine === "gemini"
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Gemini TTS
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={voiceEngine === "elevenlabs"}
                onClick={() => onVoiceEngineChange("elevenlabs")}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  voiceEngine === "elevenlabs"
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                ElevenLabs
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="voice-select"
                className="block text-xs font-semibold text-slate-300 tracking-wide"
              >
                {voiceEngine === "edge" ? "Language & Edge-TTS Voice" : "Narration Language"}
              </label>
              <span className="text-xs text-slate-400">
                {VOICE_OPTIONS.find((v) => v.id === voice)?.language ?? "English"}
              </span>
            </div>
            <div className="relative">
              <select
                id="voice-select"
                value={voice}
                onChange={(e) => onVoiceChange(e.target.value as VoiceId)}
                className="w-full appearance-none rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-2.5 pr-10 text-sm text-slate-100 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors cursor-pointer"
              >
                {Array.from(new Set(VOICE_OPTIONS.map((v) => v.language))).map((lang) => (
                  <optgroup key={lang} label={lang} className="bg-[#0E1420] text-slate-300">
                    {VOICE_OPTIONS.filter((v) => v.language === lang).map((option) => (
                      <option
                        key={option.id}
                        value={option.id}
                        className="bg-[#0E1420] text-slate-100"
                      >
                        {option.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Speaker Persona & Native Accent (Works for All Languages) */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="speaker-persona-select"
                className="block text-xs font-semibold text-slate-300 tracking-wide"
              >
                Speaker Persona &amp; Accent
              </label>
              <span className="text-[11px] text-emerald-400/90">
                {speakerPersona === "standard" ? "All Languages" : "Gemini Voice Design"}
              </span>
            </div>
            <div className="relative">
              <select
                id="speaker-persona-select"
                value={speakerPersona}
                onChange={(e) => onSpeakerPersonaChange(e.target.value as SpeakerPersonaId)}
                className="w-full appearance-none rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-2 pr-10 text-xs text-slate-100 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors cursor-pointer"
              >
                {SPEAKER_PERSONA_OPTIONS.map((opt) => (
                  <option
                    key={opt.id}
                    value={opt.id}
                    className="bg-[#0E1420] text-slate-100"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              {SPEAKER_PERSONA_OPTIONS.find((p) => p.id === speakerPersona)?.description}
            </p>
            {speakerPersona === "custom" && (
              <input
                type="text"
                value={customSpeakerPersona}
                onChange={(e) => onCustomSpeakerPersonaChange(e.target.value)}
                placeholder="e.g., Native Saudi Muslim tutor in English with native Arabic letters, or native French/Turkish/Urdu teacher..."
                aria-label="Custom speaker persona description"
                className="w-full rounded-lg bg-[#090D14] border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00]"
              />
            )}
          </div>

          {voiceEngine === "gemini" && (
            <div className="space-y-1.5">
              <label
                htmlFor="gemini-voice-select"
                className="block text-xs font-semibold text-slate-300 tracking-wide"
              >
                Gemini Speaker Voice
              </label>
              <div className="relative">
                <select
                  id="gemini-voice-select"
                  value={geminiVoice}
                  onChange={(e) => onGeminiVoiceChange(e.target.value as GeminiVoiceId)}
                  className="w-full appearance-none rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-2 pr-10 text-xs text-slate-100 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors cursor-pointer"
                >
                  {GEMINI_VOICE_OPTIONS.map((option) => (
                    <option
                      key={option.id}
                      value={option.id}
                      className="bg-[#0E1420] text-slate-100"
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </div>
          )}

          {/* Speaking Speed & Pitch Tuning */}
          <div className={voiceEngine === "edge" ? "grid grid-cols-2 gap-2.5" : "space-y-1.5"}>
            <div className="space-y-1.5">
              <label
                htmlFor="voice-rate-select"
                className="block text-xs font-semibold text-slate-300 tracking-wide"
              >
                Speaking Speed
              </label>
              <div className="relative">
                <select
                  id="voice-rate-select"
                  value={voiceRate}
                  onChange={(e) => onVoiceRateChange(e.target.value as VoiceRate)}
                  className="w-full appearance-none rounded-lg bg-[#090D14] border border-slate-800 px-3 py-2 pr-8 text-xs text-slate-100 focus:outline-none focus:border-[#FF6B00] transition-colors cursor-pointer"
                >
                  {VOICE_RATE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#0E1420] text-slate-100">
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </div>

            {voiceEngine === "edge" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="voice-pitch-select"
                  className="block text-xs font-semibold text-slate-300 tracking-wide"
                >
                  Voice Pitch
                </label>
                <div className="relative">
                  <select
                    id="voice-pitch-select"
                    value={voicePitch}
                    onChange={(e) => onVoicePitchChange(e.target.value as VoicePitch)}
                    className="w-full appearance-none rounded-lg bg-[#090D14] border border-slate-800 px-3 py-2 pr-8 text-xs text-slate-100 focus:outline-none focus:border-[#FF6B00] transition-colors cursor-pointer"
                  >
                    {VOICE_PITCH_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id} className="bg-[#0E1420] text-slate-100">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                </div>
              </div>
            )}
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            {voiceEngine === "elevenlabs"
              ? "Uses ElevenLabs Multilingual v2 via server ELEVENLABS_API_KEY."
              : speakerPersona !== "standard"
                ? "Single-speaker Gemini Voice Design adapts natively to your chosen language & accent—keeping Arabic letters and terms authentic."
                : "Arabic words & letters automatically receive vowel marks (Tashkeel / حركات) in any language for accurate pronunciation."}
          </p>
        </section>

        {/* Phase 1 & 2 Automation Toggles */}
        <section className="space-y-2.5 pt-1">
          {mode === "lesson" && (
            <>
              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={enableSciencePacks}
                  onChange={(e) => onEnableSciencePacksChange(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-[#090D14] accent-[#FF6B00] cursor-pointer"
                />
                <span>
                  <span className="font-medium text-slate-200">All-Subjects Visual Kit</span>
                  <span className="block text-slate-500">
                    Routes to Language Cards, Code Walkthroughs, Timelines, Physics, RDKit &amp; SVG
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={enable3D}
                  onChange={(e) => onEnable3DChange(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-[#090D14] accent-[#FF6B00] cursor-pointer"
                />
                <span>
                  <span className="font-medium text-slate-200">Include 3D Manim scenes</span>
                  <span className="block text-slate-500">
                    Uses ThreeDScene with orbiting camera for spatial visuals
                  </span>
                </span>
              </label>
            </>
          )}

          {mode === "lesson" && (
            <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoHeal}
                onChange={(e) => onAutoHealChange(e.target.checked)}
                className="mt-0.5 rounded border-slate-700 bg-[#090D14] accent-[#FF6B00] cursor-pointer"
              />
              <span>
                <span className="font-medium text-slate-200">Auto-heal failed scenes</span>
                <span className="block text-slate-500">
                  Repairs Manim errors automatically with Gemini (up to 3 retries)
                </span>
              </span>
            </label>
          )}
        </section>

        {/* Primary CTA */}
        <div className="space-y-3 pt-1">
          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating || !topic.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] active:bg-[#D44E08] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1420] focus-visible:ring-[#FF6B00]"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>
                  {mode === "lesson" ? "Planning & Coding Lesson..." : "Generating Script & Code..."}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>
                  {mode === "lesson" ? "Generate Full Lesson" : "Generate Script & Code"}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleQueueClick}
            disabled={!topic.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
          >
            {justQueued ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Added to Project Queue ({queueCount})</span>
              </>
            ) : (
              <>
                <ListPlus className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
                <span>
                  Add Project to Sequence Queue{queueCount > 0 ? ` (${queueCount})` : ""}
                </span>
              </>
            )}
          </button>

          {generationError && (
            <div
              role="alert"
              className="rounded-lg border border-red-900/70 bg-red-950/30 px-3.5 py-3 text-xs text-red-200 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">{generationError}</p>
            </div>
          )}
        </div>

        {/* Hairline Divider & Backend URL Settings */}
        <section className="pt-5 border-t border-slate-800/80 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor="backend-url"
              className="text-sm font-semibold text-slate-100 tracking-wide"
            >
              Backend API URL
            </label>
            <button
              type="button"
              onClick={onOpenBackendSetup}
              className="text-xs text-[#FF6B00] hover:underline underline-offset-2 cursor-pointer"
            >
              Dokploy VPS Setup
            </button>
          </div>

          <div className="flex items-stretch gap-2">
            <input
              id="backend-url"
              type="text"
              value={backendUrl}
              onChange={(e) => onBackendUrlChange(e.target.value)}
              placeholder="/api/renderer or https://render.yourdomain.com"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-lg bg-[#090D14] border border-slate-800 px-3 py-2 text-xs font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors"
            />
            <button
              type="button"
              onClick={onTestConnection}
              disabled={connectionStatus.state === "testing" || !backendUrl.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
            >
              {connectionStatus.state === "testing" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plug className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Test Connection</span>
            </button>
          </div>

          {connectionStatus.state !== "idle" && (
            <div
              role="status"
              className={`flex items-start gap-2 text-xs leading-relaxed pt-0.5 ${
                connectionStatus.state === "connected"
                  ? "text-emerald-400"
                  : connectionStatus.state === "error"
                    ? "text-red-400"
                    : "text-slate-400"
              }`}
            >
              {connectionStatus.state === "connected" && (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              {connectionStatus.state === "error" && (
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              {connectionStatus.state === "testing" && (
                <Loader2 className="w-3.5 h-3.5 shrink-0 mt-0.5 animate-spin" aria-hidden="true" />
              )}
              <span>{connectionStatus.message}</span>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
