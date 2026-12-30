import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  RefreshCw,
  Wrench,
  X,
} from "lucide-react";
import {
  VOICE_OPTIONS,
  type AspectRatio,
  type RenderQuality,
  type RenderResult,
  type SceneRenderProgress,
  type StudioMode,
  type VoiceId,
} from "../types";

interface RenderPreviewTabProps {
  mode: StudioMode;
  hasContent: boolean;
  sceneCount: number;
  topic: string;
  lessonTitle: string;
  voice: VoiceId;
  quality: RenderQuality;
  aspectRatio: AspectRatio;
  subtitles: boolean;
  autoHeal: boolean;
  backendUrl: string;
  isRendering: boolean;
  isStitching: boolean;
  sceneProgress: SceneRenderProgress[];
  renderElapsedSec: number;
  renderResult: RenderResult | null;
  renderError: string | null;
  failedSceneTitle: string | null;
  isFixingCode: boolean;
  fixError: string | null;
  fixSummary: string | null;
  onRender: () => void;
  onCancelRender: () => void;
  onAutoFix: () => void;
  onGoToEditor: () => void;
  onOpenBackendSetup: () => void;
  isCurrentRenderSaved: boolean;
  isSavingVideo: boolean;
  onSaveCurrentRender: () => void;
  onOpenSavedVideos: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function slugifyFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned ? `manimstudio-${cleaned}.mp4` : "manimstudio-explainer.mp4";
}

export function RenderPreviewTab({
  mode,
  hasContent,
  sceneCount,
  topic,
  lessonTitle,
  voice,
  quality,
  aspectRatio,
  subtitles,
  autoHeal,
  backendUrl,
  isRendering,
  isStitching,
  sceneProgress,
  renderElapsedSec,
  renderResult,
  renderError,
  failedSceneTitle,
  isFixingCode,
  fixError,
  fixSummary,
  onRender,
  onCancelRender,
  onAutoFix,
  onGoToEditor,
  onOpenBackendSetup,
  isCurrentRenderSaved,
  isSavingVideo,
  onSaveCurrentRender,
  onOpenSavedVideos,
}: RenderPreviewTabProps) {
  const selectedVoice = VOICE_OPTIONS.find((v) => v.id === voice);
  const qualityText = quality === "l" ? "480p Fast Draft (l)" : "720p Medium (m)";
  const isMultiSceneRun = sceneProgress.length > 0;
  const completedCount = sceneProgress.filter((s) => s.stage === "done").length;

  const singleRenderStages = [
    {
      label: "Synthesizing Edge-TTS voiceover track",
      active: renderElapsedSec < 8,
      done: renderElapsedSec >= 8,
    },
    {
      label: "Rendering Manim scene frames (GeneratedScene)",
      active: renderElapsedSec >= 8 && renderElapsedSec < 38,
      done: renderElapsedSec >= 38,
    },
    {
      label: "Syncing audio & muxing final MP4",
      active: renderElapsedSec >= 38,
      done: false,
    },
  ];

  // Empty state: nothing generated yet
  if (!hasContent && !renderResult && !isRendering) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 sm:p-12 text-center min-h-[480px]">
        <div className="max-w-md space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400">
            <Film className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-white tracking-tight">
              No lesson ready to render
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Generate or write your narration and Manim scene code first, then come here to render
              and preview the final MP4 video.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={onGoToEditor}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
            >
              Go to Script &amp; Code
            </button>
          </div>
        </div>
      </div>
    );
  }

  const progressPercent = isMultiSceneRun
    ? isStitching
      ? 94
      : Math.min(90, Math.max(8, Math.round((completedCount / sceneProgress.length) * 88) + 6))
    : Math.min(92, Math.max(12, Math.round((renderElapsedSec / 55) * 100)));

  return (
    <div className="p-5 sm:p-6 space-y-6 flex-1">
      {/* Rendering Progress State */}
      {isRendering && (
        <section
          aria-live="polite"
          className="rounded-xl border border-slate-800 bg-[#111827] p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <Loader2 className="w-5 h-5 text-[#FF6B00] animate-spin shrink-0" aria-hidden="true" />
                <h2 className="text-lg font-semibold text-white">
                  {isStitching
                    ? "Stitching All Scenes with FFmpeg"
                    : isMultiSceneRun
                      ? `Rendering Full Lesson (${completedCount}/${sceneProgress.length} scenes)`
                      : "Rendering Final Video"}
                </h2>
              </div>
              <p className="text-sm text-slate-400">
                {isMultiSceneRun
                  ? "Each scene takes roughly 30–60 seconds. Audio-first sync and auto-healing run automatically."
                  : "Manim rendering and voiceover muxing typically takes 30–60 seconds. Keep this tab open."}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-sm font-medium text-slate-200 tabular-nums">
                {formatElapsed(renderElapsedSec)}
              </span>
              <button
                type="button"
                onClick={onCancelRender}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#FF6B00] transition-all duration-500 ease-out rounded-full"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Multi-Scene Live Tracker OR Single-Scene Stage Tracker */}
          {isMultiSceneRun ? (
            <div className="divide-y divide-slate-800/80 border-t border-b border-slate-800/80">
              {sceneProgress.map((item, idx) => (
                <div
                  key={item.sceneId}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.stage === "done" && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    )}
                    {item.stage === "rendering" && (
                      <Loader2 className="w-4 h-4 text-[#FF6B00] animate-spin shrink-0" aria-hidden="true" />
                    )}
                    {item.stage === "healing" && (
                      <Wrench className="w-4 h-4 text-amber-400 animate-spin shrink-0" aria-hidden="true" />
                    )}
                    {item.stage === "failed" && (
                      <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
                    )}
                    {item.stage === "queued" && (
                      <span className="w-4 h-4 flex items-center justify-center shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-600" />
                      </span>
                    )}
                    <span
                      className={`truncate ${
                        item.stage === "rendering" || item.stage === "healing"
                          ? "text-white font-medium"
                          : item.stage === "done"
                            ? "text-slate-200"
                            : item.stage === "failed"
                              ? "text-red-300"
                              : "text-slate-500"
                      }`}
                    >
                      {idx + 1}. {item.title}{" "}
                      <span
                        className={`font-mono ${
                          item.engine === "motion_html" ? "text-cyan-400" : "text-slate-500"
                        }`}
                      >
                        ({item.engine === "motion_html" ? "HTML" : item.sceneType.toUpperCase()})
                      </span>
                    </span>
                  </div>

                  <div className="text-right tabular-nums shrink-0">
                    {item.stage === "queued" && <span className="text-slate-500">Queued</span>}
                    {item.stage === "rendering" && (
                      <span className="text-[#FF6B00]">
                        {item.healAttempt > 0
                          ? `Re-rendering after repair (${item.healAttempt}/${item.maxHealAttempts})`
                          : item.engine === "motion_html"
                            ? "Audio + Motion HTML rendering..."
                            : "Audio + Manim rendering..."}
                      </span>
                    )}
                    {item.stage === "healing" && (
                      <span className="text-amber-300">
                        Auto-healing with Gemini ({item.healAttempt}/{item.maxHealAttempts})...
                      </span>
                    )}
                    {item.stage === "done" && (
                      <span className="text-emerald-400">
                        Synced{item.durationSec ? ` · ${item.durationSec.toFixed(1)}s` : ""}
                        {item.healAttempt > 0 ? " · Auto-fixed" : ""}
                      </span>
                    )}
                    {item.stage === "failed" && <span className="text-red-400">Failed</span>}
                  </div>
                </div>
              ))}

              <div className="py-3 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  {isStitching ? (
                    <Loader2 className="w-4 h-4 text-[#FF6B00] animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-600" />
                    </span>
                  )}
                  <span className={isStitching ? "text-white font-medium" : "text-slate-500"}>
                    Final Assembly: Stitch all clips with FFmpeg
                  </span>
                </div>
                <span className={isStitching ? "text-[#FF6B00]" : "text-slate-500"}>
                  {isStitching ? "Muxing MP4..." : "Waiting"}
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 pt-1">
              {singleRenderStages.map((stage) => (
                <div
                  key={stage.label}
                  className={`flex items-center gap-3 text-xs ${
                    stage.done
                      ? "text-emerald-400"
                      : stage.active
                        ? "text-slate-100 font-medium"
                        : "text-slate-500"
                  }`}
                >
                  {stage.done ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : stage.active ? (
                    <Loader2
                      className="w-4 h-4 text-[#FF6B00] animate-spin shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-600" />
                    </span>
                  )}
                  <span>{stage.label}</span>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-mono text-slate-300">
              {backendUrl.replace(/\/+$/, "")}
              {isMultiSceneRun ? "/render-scene" : "/render"}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>{selectedVoice?.label ?? voice}</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>{qualityText}</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>{aspectRatio}</span>
          </div>
        </section>
      )}

      {/* Auto-Fix Success Confirmation */}
      {fixSummary && !isRendering && !renderError && (
        <section
          role="status"
          className="rounded-xl border border-emerald-900/70 bg-emerald-950/25 p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Code Repaired with Gemini</span>
            </div>
            <p className="text-xs text-emerald-200/85 leading-relaxed">{fixSummary}</p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onGoToEditor}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
            >
              Review Code
            </button>
            <button
              type="button"
              onClick={onRender}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Render</span>
            </button>
          </div>
        </section>
      )}

      {/* Render Error Box + Auto-Fix Code with Gemini */}
      {renderError && !isRendering && (() => {
        const isConnectionError =
          /cannot reach|blocked by browser|network or proxy timeout|failed to fetch|backend api url|renderer unreachable|does not have \/render-scene/i.test(
            renderError
          );
        const isVoiceError =
          !isConnectionError &&
          /noaudioreceived|edge-tts|voiceover \(|voice may not be able to speak|speech synthesis|elevenlabs/i.test(
            renderError
          );
        const isNonCodeError = isConnectionError || isVoiceError;

        return (
          <section
            role="alert"
            className="rounded-xl border border-red-900/75 bg-red-950/25 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-red-200">
                  {isConnectionError
                    ? "Cannot Reach Render Backend"
                    : isVoiceError
                      ? failedSceneTitle
                        ? `Voiceover Error on "${failedSceneTitle}"`
                        : "Voiceover Synthesis Failed (Edge-TTS)"
                      : failedSceneTitle
                        ? `Render Failed on "${failedSceneTitle}"`
                        : "Render Failed"}
                </h3>
                <p className="text-xs text-red-200/75">
                  {isConnectionError ? (
                    <>
                      This is a backend connection or proxy timeout issue (not a Manim code bug).
                      Check your <span className="text-red-100 font-medium">Backend API URL</span> in
                      the left panel (currently{" "}
                      <span className="font-mono text-red-100">{backendUrl || "empty"}</span>) or open{" "}
                      <button
                        type="button"
                        onClick={onOpenBackendSetup}
                        className="underline text-white hover:text-[#FF6B00] cursor-pointer"
                      >
                        Backend Setup
                      </button>
                      .
                    </>
                  ) : isVoiceError ? (
                    <>
                      This is an Edge-TTS voice/language mismatch or unpronounceable symbol issue
                      (not a Manim Python code bug). Select a matching language voice (for example{" "}
                      <span className="text-red-100 font-medium">
                        Arabic, Urdu, Hindi, or Andrew — Multilingual
                      </span>
                      ) in the left panel, or clean up special symbols in your narration, then click{" "}
                      <span className="text-red-100 font-medium">Retry Render</span>.
                    </>
                  ) : (
                    <>
                      The FastAPI backend returned an error. If this is a Manim Python error, click{" "}
                      <span className="text-red-100 font-medium">Auto-Fix Code with Gemini</span> below;
                      if your server isn&apos;t updated yet, open{" "}
                      <button
                        type="button"
                        onClick={onOpenBackendSetup}
                        className="underline text-white hover:text-[#FF6B00] cursor-pointer"
                      >
                        Backend Setup
                      </button>
                      .
                    </>
                  )}
                </p>
              </div>
            </div>

            <pre className="w-full max-h-64 overflow-auto rounded-lg bg-[#090D14] border border-red-900/50 p-4 text-xs font-mono text-red-200/90 whitespace-pre-wrap break-words leading-relaxed">
              {renderError}
            </pre>

            {fixError && (
              <p className="text-xs text-amber-300 leading-relaxed">Auto-fix error: {fixError}</p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {!isNonCodeError && (
                <button
                  type="button"
                  onClick={onAutoFix}
                  disabled={isFixingCode}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
                >
                  {isFixingCode ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Repairing Code with Gemini...</span>
                    </>
                  ) : (
                    <>
                      <Wrench className="w-4 h-4" aria-hidden="true" />
                      <span>Auto-Fix Code with Gemini</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onRender}
                disabled={isFixingCode}
                className={
                  isNonCodeError
                    ? "inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 transition-colors cursor-pointer"
                    : "inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-50 transition-colors cursor-pointer"
                }
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Retry Render</span>
              </button>

              {isConnectionError ? (
                <button
                  type="button"
                  onClick={onOpenBackendSetup}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
                >
                  <span>Open Backend Setup</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onGoToEditor}
                  disabled={isFixingCode}
                  className={
                    isVoiceError
                      ? "inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
                      : "px-3 py-2.5 text-sm font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  }
                >
                  {isVoiceError ? "Edit Narration" : "Edit Code Manually"}
                </button>
              )}
            </div>
          </section>
        );
      })()}

      {/* Video Preview Player */}
      {renderResult && !isRendering && (
        <section className="space-y-4">
          <div className="rounded-xl overflow-hidden border border-slate-800 bg-black flex justify-center">
            <video
              key={renderResult.blobUrl}
              src={renderResult.blobUrl}
              controls
              playsInline
              className={
                renderResult.aspectRatio === "9:16"
                  ? "max-h-[580px] aspect-[9/16] bg-black"
                  : "w-full aspect-video bg-black"
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-white">
                {lessonTitle || "Rendered Explainer Video"}
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                <span>
                  {renderResult.sceneCount > 1
                    ? `${renderResult.sceneCount} stitched scenes`
                    : "Single scene"}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span>{renderResult.quality === "l" ? "480p Fast Draft" : "720p Medium"}</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span>{renderResult.aspectRatio}</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span>{formatBytes(renderResult.fileSizeBytes)}</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span>Rendered in {(renderResult.durationMs / 1000).toFixed(1)}s</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={renderResult.blobUrl}
                download={slugifyFilename(lessonTitle || topic)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download MP4</span>
              </a>

              {isCurrentRenderSaved ? (
                <button
                  type="button"
                  onClick={onOpenSavedVideos}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-emerald-300 bg-emerald-950/25 hover:bg-emerald-950/40 border border-emerald-900/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BookmarkCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Saved in Library</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSaveCurrentRender}
                  disabled={isSavingVideo}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSavingVideo ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{isSavingVideo ? "Saving..." : "Save Video"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onRender}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Re-render</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Ready to Render Card */}
      {!isRendering && !renderResult && !renderError && (
        <section className="rounded-xl border border-slate-800 bg-[#111827] p-6 sm:p-8 space-y-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-lg font-semibold text-white tracking-tight">
              {mode === "lesson"
                ? `Ready to render your ${sceneCount}-scene science lesson`
                : "Ready to render your Manim video"}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              {mode === "lesson"
                ? "Your free local FastAPI backend will synthesize Edge-TTS audio + word-timed captions first, render each 2D/3D Manim scene synced to exact voice duration, auto-repair any code errors with Gemini, and stitch everything into one MP4."
                : "This sends your narration and GeneratedScene code to your FastAPI backend, synthesizes Edge-TTS audio, and returns the combined MP4 (typically 30–60 seconds)."}
            </p>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 pt-4 border-t border-slate-800/80 text-sm">
            <div className="space-y-1">
              <dt className="text-xs text-slate-500">Voiceover</dt>
              <dd className="font-medium text-slate-200 truncate">
                {selectedVoice?.name ?? voice}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs text-slate-500">Format &amp; Quality</dt>
              <dd className="font-medium text-slate-200 tabular-nums">
                {aspectRatio} · {quality === "l" ? "480p" : "720p"}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs text-slate-500">Pipeline Features</dt>
              <dd className="font-medium text-slate-200">
                {subtitles ? "Subtitles On" : "No Subtitles"}
                {mode === "lesson" && autoHeal ? " · Auto-Heal" : ""}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs text-slate-500">Backend Endpoint</dt>
              <dd className="font-mono text-xs text-slate-300 truncate pt-0.5">
                {backendUrl.replace(/\/+$/, "")}
              </dd>
            </div>
          </dl>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRender}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
            >
              <Film className="w-4 h-4" aria-hidden="true" />
              <span>
                {mode === "lesson"
                  ? `Render Full Lesson (${sceneCount} Scenes)`
                  : "Render Final Video"}
              </span>
            </button>
            <button
              type="button"
              onClick={onGoToEditor}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              Back to Script &amp; Code
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
