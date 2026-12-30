import { useState } from "react";
import {
  Box,
  Check,
  Code2,
  Copy,
  FileText,
  Film,
  Image as ImageIcon,
  ListPlus,
  Loader2,
  PenLine,
  Play,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Volume2,
  Wand2,
} from "lucide-react";
import { Science3DViewer } from "./Science3DViewer";
import { SvgDiagramPreview } from "./SvgDiagramPreview";
import { MotionHtmlPreview } from "./MotionHtmlPreview";
import {
  SCENE_ROLE_LABELS,
  VISUAL_ENGINE_LABELS,
  VOICE_OPTIONS,
  type AspectRatio,
  type LessonScene,
  type RenderEngine,
  type RenderQuality,
  type SceneType,
  type StudioMode,
  type VisualEngine,
  type VoiceId,
} from "../types";

interface ScriptCodeTabProps {
  mode: StudioMode;
  lessonTitle: string;
  onLessonTitleChange: (value: string) => void;
  scenes: LessonScene[];
  activeSceneIndex: number;
  onSelectScene: (index: number) => void;
  onUpdateScene: (
    index: number,
    updates: Partial<
      Pick<
        LessonScene,
        "title" | "engine" | "sceneType" | "visualEngine" | "narration" | "manimCode" | "svgDiagram"
      >
    >
  ) => void;
  onAddScene: () => void;
  onDeleteScene: (index: number) => void;
  singleEngine: RenderEngine;
  onSingleEngineChange: (engine: RenderEngine) => void;
  narration: string;
  manimCode: string;
  onNarrationChange: (value: string) => void;
  onManimCodeChange: (value: string) => void;
  isGenerating: boolean;
  isRendering: boolean;
  isGeneratingVisual: "3d" | "svg" | null;
  visualError: string | null;
  onGenerateVisual: (kind: "3d" | "svg") => void;
  isExpandingScene: boolean;
  expandError: string | null;
  onExpandScene: () => void;
  isEditingWithPrompt: boolean;
  promptEditError: string | null;
  canUndoSceneEdit: boolean;
  onEditSceneWithPrompt: (instruction: string) => void;
  onUndoSceneEdit: () => void;
  isPolishingPronunciation: boolean;
  polishError: string | null;
  onPolishPronunciation: () => void;
  isPreviewingAudio: boolean;
  isAudioPlaying: boolean;
  audioPreviewError: string | null;
  onPreviewAudio: () => void;
  onStopAudioPreview: () => void;
  voice: VoiceId;
  quality: RenderQuality;
  aspectRatio: AspectRatio;
  subtitles: boolean;
  fixSummary: string | null;
  onDismissFixSummary: () => void;
  onRender: () => void;
  onPreviewActiveScene: () => void;
  onQueueCurrentProject: () => void;
  onStartBlank: () => void;
  onFocusTopic: () => void;
}

function estimateWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

export function ScriptCodeTab({
  mode,
  lessonTitle,
  onLessonTitleChange,
  scenes,
  activeSceneIndex,
  onSelectScene,
  onUpdateScene,
  onAddScene,
  onDeleteScene,
  singleEngine,
  onSingleEngineChange,
  narration,
  manimCode,
  onNarrationChange,
  onManimCodeChange,
  isGenerating,
  isRendering,
  isGeneratingVisual,
  visualError,
  onGenerateVisual,
  isExpandingScene,
  expandError,
  onExpandScene,
  isEditingWithPrompt,
  promptEditError,
  canUndoSceneEdit,
  onEditSceneWithPrompt,
  onUndoSceneEdit,
  isPolishingPronunciation,
  polishError,
  onPolishPronunciation,
  isPreviewingAudio,
  isAudioPlaying,
  audioPreviewError,
  onPreviewAudio,
  onStopAudioPreview,
  voice,
  quality,
  aspectRatio,
  subtitles,
  fixSummary,
  onDismissFixSummary,
  onRender,
  onPreviewActiveScene,
  onQueueCurrentProject,
  onStartBlank,
  onFocusTopic,
}: ScriptCodeTabProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedNarration, setCopiedNarration] = useState(false);
  const [visualView, setVisualView] = useState<"3d" | "svg">("3d");
  const [editPromptInput, setEditPromptInput] = useState("");

  const QUICK_SCENE_EDITS = [
    "Make the text larger and easier to read",
    "Slow down animations and add clearer pauses",
    "Highlight the key step in red and box the final answer in green",
    "Switch to clean white paper background with dark blue ink",
    "Simplify the narration so a beginner understands easily",
  ];

  const handleSubmitEditPrompt = () => {
    const trimmed = editPromptInput.trim();
    if (!trimmed || isEditingWithPrompt) return;
    onEditSceneWithPrompt(trimmed);
    setEditPromptInput("");
  };

  const isLessonMode = mode === "lesson";
  const activeScene = isLessonMode ? scenes[activeSceneIndex] ?? scenes[0] : undefined;

  const currentEngine: RenderEngine = isLessonMode
    ? activeScene?.engine === "motion_html"
      ? "motion_html"
      : "manim"
    : singleEngine;
  const isMotionHtml = currentEngine === "motion_html";

  const currentNarration = isLessonMode ? activeScene?.narration ?? "" : narration;
  const currentCode = isLessonMode ? activeScene?.manimCode ?? "" : manimCode;

  const hasContent = isLessonMode
    ? scenes.length > 0
    : narration.trim().length > 0 || manimCode.trim().length > 0;

  const totalLessonWords = isLessonMode
    ? scenes.reduce((sum, s) => sum + estimateWords(s.narration), 0)
    : estimateWords(narration);
  const totalLessonSeconds = Math.max(1, Math.round(totalLessonWords / 2.5));
  const threeDCount = scenes.filter((s) => s.engine !== "motion_html" && s.sceneType === "3d").length;
  const motionHtmlCount = scenes.filter((s) => s.engine === "motion_html").length;
  const manimCount = scenes.length - motionHtmlCount;
  const svgCount = scenes.filter((s) => Boolean(s.svgDiagram)).length;

  const sceneWordCount = estimateWords(currentNarration);
  const sceneEstSeconds = Math.max(1, Math.round(sceneWordCount / 2.5));
  const codeLineCount = currentCode ? currentCode.split("\n").length : 0;

  const selectedVoice = VOICE_OPTIONS.find((v) => v.id === voice);
  const isRtlVoice = Boolean(selectedVoice?.isRtl) || /[\u0600-\u06FF]/.test(currentNarration);
  const qualityLabel = quality === "l" ? "480p Fast Draft" : "720p Medium";

  const codeLooksLikeHtml = /<!doctype\s+html|<html|<body|<style|<div/i.test(currentCode.trim());
  const codeLooksLikePython = /\bfrom\s+manim\s+import\b|\bclass\s+GeneratedScene\b|\bdef\s+construct\b/.test(
    currentCode
  );
  const hasEngineCodeMismatch =
    currentCode.trim().length > 0 &&
    ((isMotionHtml && !codeLooksLikeHtml && codeLooksLikePython) ||
      (!isMotionHtml && codeLooksLikeHtml && !codeLooksLikePython));

  const handleEngineSwitch = (nextEngine: RenderEngine) => {
    if (isLessonMode) {
      onUpdateScene(activeSceneIndex, { engine: nextEngine });
    } else {
      onSingleEngineChange(nextEngine);
    }
  };

  const has3DSpec = Boolean(activeScene?.scene3DSpec);
  const hasSvg = Boolean(activeScene?.svgDiagram);
  const effectiveVisualView: "3d" | "svg" =
    visualView === "3d" && has3DSpec
      ? "3d"
      : visualView === "svg" && hasSvg
        ? "svg"
        : has3DSpec
          ? "3d"
          : "svg";

  const handleCopyCode = async () => {
    if (!currentCode) return;
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCopyNarration = async () => {
    if (!currentNarration) return;
    try {
      await navigator.clipboard.writeText(currentNarration);
      setCopiedNarration(true);
      window.setTimeout(() => setCopiedNarration(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleNarrationInput = (value: string) => {
    if (isLessonMode) {
      onUpdateScene(activeSceneIndex, { narration: value });
    } else {
      onNarrationChange(value);
    }
  };

  const handleCodeInput = (value: string) => {
    if (isLessonMode) {
      onUpdateScene(activeSceneIndex, { manimCode: value });
    } else {
      onManimCodeChange(value);
    }
  };

  const handleVisualEngineChange = (engine: VisualEngine) => {
    if (!activeScene) return;
    const nextType: SceneType = engine === "manim_3d" ? "3d" : "2d";
    let nextCode = activeScene.manimCode;
    if (nextType === "3d" && nextCode.includes("class GeneratedScene(Scene):")) {
      nextCode = nextCode.replace(
        "class GeneratedScene(Scene):",
        "class GeneratedScene(ThreeDScene):"
      );
    } else if (nextType === "2d" && nextCode.includes("class GeneratedScene(ThreeDScene):")) {
      nextCode = nextCode.replace(
        "class GeneratedScene(ThreeDScene):",
        "class GeneratedScene(Scene):"
      );
    }
    onUpdateScene(activeSceneIndex, {
      visualEngine: engine,
      sceneType: nextType,
      manimCode: nextCode,
    });
  };

  const handleCodeKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${currentCode.slice(0, start)}    ${currentCode.slice(end)}`;
      handleCodeInput(updated);
      window.requestAnimationFrame(() => {
        target.selectionStart = start + 4;
        target.selectionEnd = start + 4;
      });
    }
  };

  if (isGenerating) {
    return (
      <div
        className="p-6 space-y-6 animate-pulse"
        aria-busy="true"
        aria-label="Generating lesson script and Manim scenes"
      >
        {isLessonMode && (
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="h-9 w-36 rounded-lg bg-slate-800/80" />
            <div className="h-9 w-36 rounded-lg bg-slate-800/60" />
            <div className="h-9 w-36 rounded-lg bg-slate-800/60" />
            <div className="h-9 w-36 rounded-lg bg-slate-800/50" />
          </div>
        )}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="h-4 w-44 rounded bg-slate-800" />
            <div className="h-3 w-28 rounded bg-slate-800/80" />
          </div>
          <div className="h-32 w-full rounded-lg bg-[#111827] border border-slate-800/80" />
        </div>
        <div className="border-t border-slate-800/80 pt-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="h-4 w-48 rounded bg-slate-800" />
            <div className="h-7 w-24 rounded bg-slate-800/80" />
          </div>
          <div className="h-80 w-full rounded-lg bg-[#111827] border border-slate-800/80" />
        </div>
      </div>
    );
  }

  if (!hasContent) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 sm:p-12 text-center min-h-[480px]">
        <div className="max-w-md space-y-5">
          <div className="w-12 h-12 mx-auto rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-[#FF6B00]">
            <Code2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-white tracking-tight">
              {isLessonMode
                ? "Your multi-scene science storyboard will appear here"
                : "Your script and Manim scene will appear here"}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Enter any science topic on the left and click{" "}
              <span className="text-slate-200 font-medium">
                {isLessonMode ? "Generate Full Lesson" : "Generate Script & Code"}
              </span>{" "}
              to plan tutor narration, 2D/3D Manim scenes, Physics/Chemistry packs, and interactive
              3D &amp; SVG previews.
            </p>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onFocusTopic}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
            >
              <PenLine className="w-4 h-4" aria-hidden="true" />
              <span>Write a Topic</span>
            </button>
            <button
              type="button"
              onClick={onStartBlank}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-300 bg-slate-800/70 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              <span>Start Blank Template</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1">
      {/* Multi-Scene Lesson Header & Storyboard Switcher */}
      {isLessonMode && scenes.length > 0 && (
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-800/90 bg-[#0E1420]/50 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <input
              type="text"
              value={lessonTitle}
              onChange={(e) => onLessonTitleChange(e.target.value)}
              aria-label="Lesson title"
              placeholder="Lesson title..."
              className="min-w-[220px] flex-1 bg-transparent text-base font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:underline decoration-[#FF6B00] underline-offset-4"
            />
            <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums shrink-0">
              <span>{scenes.length} scenes</span>
              {manimCount > 0 && motionHtmlCount > 0 ? (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-amber-400">{manimCount} Manim</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-cyan-400">{motionHtmlCount} HTML</span>
                </>
              ) : motionHtmlCount > 0 ? (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-cyan-400">Motion HTML</span>
                </>
              ) : null}
              {threeDCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>{threeDCount} 3D</span>
                </>
              )}
              {svgCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>{svgCount} SVG</span>
                </>
              )}
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>~{totalLessonSeconds}s total</span>
            </div>
          </div>

          {/* Horizontal Scene Switcher */}
          <div
            role="tablist"
            aria-label="Lesson scenes"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            {scenes.map((scene, idx) => {
              const isSelected = idx === activeSceneIndex;
              const isSceneHtml = scene.engine === "motion_html";
              return (
                <button
                  key={scene.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onSelectScene(idx)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                    isSelected
                      ? isSceneHtml
                        ? "bg-slate-800 text-white border-cyan-500/80"
                        : "bg-slate-800 text-white border-[#FF6B00]/80"
                      : "bg-[#090D14] text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  <span className="tabular-nums text-slate-500">{idx + 1}.</span>
                  <span className="max-w-[140px] truncate">{scene.title}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold tracking-wide ${
                      isSceneHtml
                        ? "bg-cyan-950/90 text-cyan-300 border border-cyan-800/70"
                        : "bg-amber-950/70 text-amber-300 border border-amber-800/60"
                    }`}
                  >
                    {isSceneHtml ? "HTML" : "MANIM"}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={onAddScene}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 border border-dashed border-slate-700/90 hover:border-slate-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Scene</span>
            </button>
          </div>
        </div>
      )}

      <div className="p-5 sm:p-6 space-y-6 flex-1">
        {fixSummary && (
          <div
            role="status"
            className="rounded-lg border border-emerald-900/70 bg-emerald-950/25 px-4 py-3 flex items-start justify-between gap-4 text-sm text-emerald-200"
          >
            <div className="space-y-0.5">
              <p className="font-medium text-emerald-300">Scene updated with Gemini</p>
              <p className="text-xs text-emerald-200/80 leading-relaxed">{fixSummary}</p>
            </div>
            <button
              type="button"
              onClick={onDismissFixSummary}
              className="text-xs text-emerald-400 hover:text-emerald-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {expandError && (
          <div
            role="alert"
            className="rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-2.5 text-xs text-red-200"
          >
            {expandError}
          </div>
        )}

        {/* Active Scene Controls + Visual Engine Selector (Full Lesson Mode) */}
        {isLessonMode && activeScene && (
          <div className="space-y-4 pb-5 border-b border-slate-800/80">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="text"
                    value={activeScene.title}
                    onChange={(e) => onUpdateScene(activeSceneIndex, { title: e.target.value })}
                    aria-label="Scene title"
                    className="min-w-[180px] flex-1 max-w-md bg-transparent text-sm font-semibold text-white focus:outline-none focus:underline decoration-[#FF6B00] underline-offset-4"
                  />
                  <span className="text-xs text-slate-500">
                    {SCENE_ROLE_LABELS[activeScene.role]}
                  </span>
                </div>
                {activeScene.visualPlan && (
                  <p className="text-xs text-slate-400 leading-relaxed">{activeScene.visualPlan}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Per-Scene Render Engine Toggle (Manim vs Motion HTML) */}
                <div
                  role="radiogroup"
                  aria-label="Scene render engine"
                  className="inline-flex items-center p-0.5 rounded-lg bg-[#090D14] border border-slate-800"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!isMotionHtml}
                    onClick={() => handleEngineSwitch("manim")}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      !isMotionHtml
                        ? "bg-[#FF6B00] text-white shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Manim
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isMotionHtml}
                    onClick={() => handleEngineSwitch("motion_html")}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      isMotionHtml
                        ? "bg-cyan-600 text-white shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Motion HTML
                  </button>
                </div>

                {!isMotionHtml && (
                  <select
                    aria-label="Visual engine"
                    value={activeScene.visualEngine}
                    onChange={(e) => handleVisualEngineChange(e.target.value as VisualEngine)}
                    className="rounded-lg bg-[#090D14] border border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:outline-none focus:border-[#FF6B00] cursor-pointer"
                  >
                    {(Object.keys(VISUAL_ENGINE_LABELS) as VisualEngine[]).map((eng) => (
                      <option key={eng} value={eng} className="bg-[#0E1420] text-slate-100">
                        {VISUAL_ENGINE_LABELS[eng]}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={onExpandScene}
                  disabled={isExpandingScene || isGenerating || isRendering || !currentNarration.trim()}
                  title="Deepen this scene with extra worked examples, intermediate steps, and longer pacing"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-[#FF6B00]/50 hover:border-[#FF6B00] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {isExpandingScene ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF6B00]" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
                  )}
                  <span>{isExpandingScene ? "Expanding..." : "AI Expand Scene"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setVisualView("3d");
                    onGenerateVisual("3d");
                  }}
                  disabled={isGeneratingVisual !== null}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isGeneratingVisual === "3d" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF6B00]" aria-hidden="true" />
                  ) : (
                    <Box className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
                  )}
                  <span>{has3DSpec ? "Refresh 3D" : "Preview in 3D"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setVisualView("svg");
                    onGenerateVisual("svg");
                  }}
                  disabled={isGeneratingVisual !== null}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isGeneratingVisual === "svg" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  )}
                  <span>{hasSvg ? "Refresh SVG" : "Generate SVG"}</span>
                </button>

                {scenes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteScene(activeSceneIndex)}
                    aria-label="Delete scene"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-slate-800/80 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {visualError && (
              <p role="alert" className="text-xs text-red-400">
                {visualError}
              </p>
            )}

            {/* Phase 2 Interactive Visual Stage (Three.js 3D Viewer & Safe SVG Diagram) */}
            {(has3DSpec || hasSvg) && (
              <div className="space-y-2.5 pt-1">
                {has3DSpec && hasSvg && (
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#090D14] border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setVisualView("3d")}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        effectiveVisualView === "3d"
                          ? "bg-slate-800 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Interactive 3D Stage (Three.js)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisualView("svg")}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        effectiveVisualView === "svg"
                          ? "bg-slate-800 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Vector Diagram (SVG)
                    </button>
                  </div>
                )}

                {effectiveVisualView === "3d" && activeScene.scene3DSpec && (
                  <Science3DViewer
                    spec={activeScene.scene3DSpec}
                    onRegenerate={() => onGenerateVisual("3d")}
                    isRegenerating={isGeneratingVisual === "3d"}
                  />
                )}

                {effectiveVisualView === "svg" && activeScene.svgDiagram && (
                  <SvgDiagramPreview
                    svgMarkup={activeScene.svgDiagram}
                    title={activeScene.title}
                    onChangeSvg={(nextSvg) =>
                      onUpdateScene(activeSceneIndex, { svgDiagram: nextSvg })
                    }
                    onRegenerate={() => onGenerateVisual("svg")}
                    isRegenerating={isGeneratingVisual === "svg"}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* #1 Edit Scene with AI Prompt Bar */}
        <section className="rounded-xl border border-slate-800/90 bg-[#0E1420] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-[#FF6B00]" aria-hidden="true" />
              <span className="text-xs font-semibold text-white tracking-wide">
                Edit {isLessonMode ? `Scene ${activeSceneIndex + 1}` : "Video"} with AI Prompt
              </span>
            </div>
            {canUndoSceneEdit && (
              <button
                type="button"
                onClick={onUndoSceneEdit}
                disabled={isEditingWithPrompt}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Undo Last Edit</span>
              </button>
            )}
          </div>

          <div className="flex items-stretch gap-2">
            <input
              type="text"
              value={editPromptInput}
              disabled={isEditingWithPrompt || isGenerating || isRendering}
              onChange={(e) => setEditPromptInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmitEditPrompt();
                }
              }}
              placeholder="Describe any edit: e.g. 'Make equations larger, highlight step 2 in red, and slow down by 30%'"
              className="min-w-0 flex-1 rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-2 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors"
            />
            <button
              type="button"
              onClick={handleSubmitEditPrompt}
              disabled={
                isEditingWithPrompt ||
                isGenerating ||
                isRendering ||
                !editPromptInput.trim() ||
                (!currentNarration.trim() && !currentCode.trim())
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isEditingWithPrompt ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Editing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Apply Prompt</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 mr-1">Quick edits:</span>
            {QUICK_SCENE_EDITS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={isEditingWithPrompt || isGenerating || isRendering}
                onClick={() => onEditSceneWithPrompt(preset)}
                className="px-2 py-1 rounded-md text-[11px] text-slate-300 hover:text-white bg-[#090D14] hover:bg-slate-800 border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {preset}
              </button>
            ))}
          </div>

          {promptEditError && (
            <p role="alert" className="text-xs text-red-400">
              {promptEditError}
            </p>
          )}
        </section>

        {/* Narration Editor */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <label
                htmlFor="narration-editor"
                className="text-sm font-semibold text-white tracking-wide"
              >
                {isLessonMode
                  ? `Scene ${activeSceneIndex + 1} Voiceover Narration`
                  : "Voiceover Narration"}
              </label>
              <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                <span>{sceneWordCount} words</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span>~{sceneEstSeconds}s est.</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onPolishPronunciation}
                disabled={isPolishingPronunciation || !currentNarration.trim()}
                title="Add full Arabic Tashkeel (حركات) and smooth spoken phrasing for better TTS pronunciation"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-200 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPolishingPronunciation ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF6B00]" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
                )}
                <span>{isPolishingPronunciation ? "Polishing..." : "Polish Pronunciation"}</span>
              </button>

              {isAudioPlaying ? (
                <button
                  type="button"
                  onClick={onStopAudioPreview}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-white bg-[#FF6B00] hover:bg-[#EA580C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                  <span>Stop Audio</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPreviewAudio}
                  disabled={isPreviewingAudio || !currentNarration.trim()}
                  title="Listen to how this narration sounds before rendering video"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-200 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPreviewingAudio ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  )}
                  <span>{isPreviewingAudio ? "Synthesizing..." : "Listen"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyNarration}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
              >
                {copiedNarration ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Script</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {(polishError || audioPreviewError) && (
            <p role="alert" className="text-xs text-red-400">
              {polishError || audioPreviewError}
            </p>
          )}

          <textarea
            id="narration-editor"
            rows={4}
            value={currentNarration}
            onChange={(e) => handleNarrationInput(e.target.value)}
            placeholder="Plain, natural spoken tutor voiceover script..."
            className="w-full rounded-lg bg-[#111827] border border-slate-800 px-4 py-3 text-[15px] leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors resize-y min-h-[112px]"
          />
        </section>

        {/* Code Editor (+ Live Sandboxed Motion HTML Preview when engine === "motion_html") */}
        <section className="pt-6 border-t border-slate-800/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="manim-code-editor"
                className="text-sm font-semibold text-white tracking-wide"
              >
                {isMotionHtml ? "Motion Graphics HTML / CSS / JS" : "Manim Python Code"}
              </label>
              <span
                className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold ${
                  isMotionHtml
                    ? "bg-cyan-950/80 text-cyan-300 border border-cyan-800/70"
                    : "bg-amber-950/70 text-amber-300 border border-amber-800/60"
                }`}
              >
                {isMotionHtml ? "Motion HTML" : "Manim CE"}
              </span>
              <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                <span>
                  {isMotionHtml
                    ? "<!DOCTYPE html>"
                    : isLessonMode && activeScene?.sceneType === "3d"
                      ? "GeneratedScene(ThreeDScene)"
                      : "GeneratedScene(Scene)"}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span>{codeLineCount} lines</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isLessonMode && (
                <div
                  role="radiogroup"
                  aria-label="Single scene render engine"
                  className="inline-flex items-center p-0.5 rounded-lg bg-[#090D14] border border-slate-800"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!isMotionHtml}
                    onClick={() => handleEngineSwitch("manim")}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      !isMotionHtml
                        ? "bg-[#FF6B00] text-white shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Manim
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isMotionHtml}
                    onClick={() => handleEngineSwitch("motion_html")}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      isMotionHtml
                        ? "bg-cyan-600 text-white shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Motion HTML
                  </button>
                </div>
              )}

              {!isLessonMode && (
                <button
                  type="button"
                  onClick={onExpandScene}
                  disabled={isExpandingScene || isGenerating || isRendering || !currentNarration.trim()}
                  title="Deepen this scene with extra worked examples and step-by-step pacing"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-slate-200 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-[#FF6B00]/50 hover:border-[#FF6B00] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                >
                  {isExpandingScene ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF6B00]" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
                  )}
                  <span>{isExpandingScene ? "Expanding..." : "AI Expand Scene"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-slate-200 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Copied Code</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {hasEngineCodeMismatch && (
            <div className="rounded-lg border border-amber-900/70 bg-amber-950/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-amber-200">
                This scene is set to{" "}
                <span className="font-semibold">
                  {isMotionHtml ? "Motion HTML" : "Manim Python"}
                </span>
                , but the editor still contains{" "}
                {isMotionHtml ? "Python/Manim" : "HTML/CSS"} code.
              </p>
              <button
                type="button"
                disabled={isEditingWithPrompt || isGenerating || isRendering}
                onClick={() =>
                  onEditSceneWithPrompt(
                    isMotionHtml
                      ? "Convert this entire scene from Manim Python into a crisp, self-contained animated HTML5/CSS/JS motion graphic timed to the narration."
                      : "Convert this entire scene from Motion HTML into clean, runnable Manim Community Edition Python code (class GeneratedScene(Scene)) synced to the narration."
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                {isEditingWithPrompt ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  Convert to {isMotionHtml ? "Motion HTML" : "Manim"} with AI
                </span>
              </button>
            </div>
          )}

          <div
            className={
              isMotionHtml
                ? "grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch"
                : "block"
            }
          >
            <textarea
              id="manim-code-editor"
              rows={16}
              value={currentCode}
              onChange={(e) => handleCodeInput(e.target.value)}
              onKeyDown={handleCodeKeyDown}
              spellCheck={false}
              placeholder={
                isMotionHtml
                  ? "<!DOCTYPE html>\n<html lang=\"en\">\n<head><style>...</style></head>\n<body>...</body>\n</html>"
                  : "from manim import *\n\nclass GeneratedScene(Scene):\n    def construct(self):\n        ..."
              }
              className="w-full rounded-lg bg-[#090D14] border border-slate-800 px-4 py-3.5 text-[13px] leading-6 font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors resize-y min-h-[320px] whitespace-pre overflow-x-auto"
            />

            {isMotionHtml && (
              <MotionHtmlPreview
                htmlCode={currentCode}
                aspectRatio={aspectRatio}
                estimatedDurationSec={sceneEstSeconds}
                isRtl={isRtlVoice}
              />
            )}
          </div>
        </section>
      </div>

      {/* Bottom Action Bar */}
      <div className="px-5 sm:px-6 py-4 border-t border-slate-800/90 bg-[#0E1420]/70 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
          <span>{selectedVoice?.name ?? voice}</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>{qualityLabel}</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>{aspectRatio}</span>
          {subtitles && (
            <>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>Subtitles On</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onQueueCurrentProject}
            disabled={
              isLessonMode
                ? scenes.length === 0 || scenes.some((s) => !s.narration.trim() || !s.manimCode.trim())
                : !narration.trim() || !manimCode.trim()
            }
            title="Save this edited project into the Sequential Video Queue so you can render multiple projects in order"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ListPlus className="w-4 h-4 text-[#FF6B00]" aria-hidden="true" />
            <span>Add to Queue</span>
          </button>

          {isLessonMode && scenes.length > 1 && (
            <button
              type="button"
              onClick={onPreviewActiveScene}
              disabled={isRendering || !currentNarration.trim() || !currentCode.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Preview Scene {activeSceneIndex + 1}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRender}
            disabled={
              isRendering ||
              (isLessonMode
                ? scenes.length === 0 || scenes.some((s) => !s.narration.trim() || !s.manimCode.trim())
                : !narration.trim() || !manimCode.trim())
            }
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] active:bg-[#D44E08] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
          >
            <Film className="w-4 h-4" aria-hidden="true" />
            <span>
              {isRendering
                ? "Rendering..."
                : isLessonMode
                  ? `Render Full Lesson (${scenes.length} Scenes)`
                  : "Render Final Video"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
