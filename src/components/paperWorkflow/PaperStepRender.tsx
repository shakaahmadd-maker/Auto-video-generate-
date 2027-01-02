import React from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Film,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Server,
  Square,
  XCircle,
} from "lucide-react";
import type {
  PaperJobItemRecord,
  PaperJobRecord,
  RenderQuality,
  StudioTheme,
} from "../../types";
import {
  getExamBoardConfig,
  getInkPaletteConfig,
  getPaperArchetypeConfig,
  getWritingStyleConfig,
} from "../../data/examBoards";
import {
  formatPageSpan,
  formatSecShort,
  getAiTierShortLabel,
  type CuratedPaperQuestion,
  type PaperPlanSettings,
} from "./types";

interface PaperStepRenderProps {
  theme: StudioTheme;
  isConnected: boolean;
  paperTitle: string;
  selectedQuestions: CuratedPaperQuestion[];
  settings: PaperPlanSettings;
  isStartingJob: boolean;
  jobError: string | null;
  liveJob: PaperJobRecord | null;
  recentJobs: PaperJobRecord[];
  onQualityChange: (q: RenderQuality) => void;
  onSubtitlesChange: (val: boolean) => void;
  onAutoThumbnailChange: (val: boolean) => void;
  onDebugBoxesChange: (val: boolean) => void;
  onStartBackgroundJob: () => void;
  onCancelJob: () => void;
  onRetryFailedOnly: () => void;
  onSelectHistoryJob: (job: PaperJobRecord) => void;
  onRefreshRecentJobs: () => void;
  onGoToStepPlan: () => void;
  onGoToStepOutput: () => void;
  onOpenBackendSetup: () => void;
}

export const PaperStepRender: React.FC<PaperStepRenderProps> = ({
  theme,
  isConnected,
  paperTitle,
  selectedQuestions,
  settings,
  isStartingJob,
  jobError,
  liveJob,
  recentJobs,
  onQualityChange,
  onSubtitlesChange,
  onAutoThumbnailChange,
  onDebugBoxesChange,
  onStartBackgroundJob,
  onCancelJob,
  onRetryFailedOnly,
  onSelectHistoryJob,
  onRefreshRecentJobs,
  onGoToStepPlan,
  onGoToStepOutput,
  onOpenBackendSetup,
}) => {
  const isLight = theme === "light";

  const panelCls = isLight
    ? "bg-white border-slate-200 text-slate-900"
    : "bg-[#11151E] border-slate-800 text-slate-100";
  const subtleCls = isLight
    ? "bg-slate-50 border-slate-200 text-slate-700"
    : "bg-[#171C28] border-slate-800 text-slate-300";
  const mutedCls = isLight ? "text-slate-500" : "text-slate-400";
  const borderCls = isLight ? "border-slate-200" : "border-slate-800";

  const isRunning =
    liveJob?.status === "queued" ||
    liveJob?.status === "running" ||
    liveJob?.status === "stitching";

  const totalItems = liveJob?.total_items || 0;
  const completedItems = liveJob?.completed_items || 0;
  const failedItems = liveJob?.failed_items || 0;
  const remainingItems = Math.max(0, totalItems - completedItems - failedItems);
  const processedPct =
    totalItems > 0
      ? Math.min(100, Math.round(((completedItems + failedItems) / totalItems) * 100))
      : 0;

  const canRetry =
    Boolean(liveJob) &&
    !isRunning &&
    failedItems > 0 &&
    (liveJob?.status === "partial_error" || liveJob?.status === "error");

  const hasOutputs =
    Boolean(liveJob?.master_video_id) || completedItems > 0;

  const renderItemStatus = (item: PaperJobItemRecord) => {
    switch (item.status) {
      case "saved":
        return (
          <span className="inline-flex items-center gap-1 text-emerald-500 font-medium text-[11px]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Saved
          </span>
        );
      case "solving":
        return (
          <span className="inline-flex items-center gap-1 text-[#FF6B00] font-medium text-[11px]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Solving AI
          </span>
        );
      case "rendering":
        return (
          <span className="inline-flex items-center gap-1 text-amber-500 font-medium text-[11px]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Rendering MP4
          </span>
        );
      case "failed":
        return (
          <span className="inline-flex items-center gap-1 text-rose-500 font-medium text-[11px]">
            <XCircle className="w-3.5 h-3.5" />
            Failed
          </span>
        );
      default:
        return (
          <span className={`inline-flex items-center gap-1 text-[11px] ${mutedCls}`}>
            <Clock className="w-3 h-3" />
            Pending
          </span>
        );
    }
  };

  const formatJobStatusLabel = (status?: PaperJobRecord["status"]) => {
    switch (status) {
      case "queued":
        return "Queued on Server";
      case "running":
        return "Solving & Rendering";
      case "stitching":
        return "Stitching Master Video & Chapters";
      case "done":
        return "Completed";
      case "partial_error":
        return "Completed with Failed Items";
      case "cancelled":
        return "Cancelled";
      case "error":
        return "Failed";
      default:
        return "Idle";
    }
  };

  return (
    <div className="space-y-4">
      {/* Dokploy Connection Banner if disconnected */}
      {!isConnected && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-400">
            <Server className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Dokploy Render Engine Not Connected</p>
              <p className="opacity-85 mt-0.5">
                Connect your Dokploy VPS renderer to run server-side solving, Playwright/FFmpeg
                rendering, and Master MP4 stitching.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBackendSetup}
            className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold shrink-0"
          >
            Configure Dokploy VPS
          </button>
        </div>
      )}

      {/* Pre-Flight Launch Control Panel */}
      <section className={`rounded-xl border overflow-hidden ${panelCls}`}>
        <div
          className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${borderCls}`}
        >
          <div className="min-w-0">
            <h2 className="text-xs font-semibold truncate">
              Staged Paper Run: {paperTitle || "Exam Paper Solution"}
            </h2>
            <p className={`text-[11px] tabular-nums mt-0.5 ${mutedCls}`}>
              {selectedQuestions.length} question{selectedQuestions.length === 1 ? "" : "s"} staged ·{" "}
              {getExamBoardConfig(settings.examBoard).shortBadge}
              {settings.paperArchetype !== "auto"
                ? ` (${getPaperArchetypeConfig(settings.paperArchetype).shortLabel})`
                : ""}{" "}
              ·{" "}
              {settings.solverEngine === "viral_paper"
                ? "Viral Taped-Paper + Planner"
                : settings.solverEngine === "direct_pdf"
                  ? "Split-Screen Exam + Whiteboard"
                  : settings.solverEngine === "paper_html"
                    ? "Clean Paper Notebook"
                    : "Manim 2D/3D"}{" "}
              {settings.solverEngine !== "manim"
                ? `· ${getWritingStyleConfig(settings.writingStyle).shortLabel} · ${getInkPaletteConfig(settings.inkPalette).shortLabel} `
                : ""}
              · {getAiTierShortLabel(settings.aiModelTier)} · {settings.aspectRatio} ·{" "}
              {settings.subtitles ? "Subtitles ON" : "Subtitles OFF"}
              {settings.enableAudioPolish ? " · BGM & SFX" : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={onGoToStepPlan}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${subtleCls}`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Edit Plan (Step 1)
          </button>
        </div>

        <div className="p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            {/* Quality Selector */}
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-medium ${mutedCls}`}>Quality:</span>
              <div className="inline-flex rounded-lg border overflow-hidden border-slate-700/60">
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => onQualityChange("m")}
                  className={`px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    settings.quality === "m"
                      ? "bg-[#FF6B00] text-white"
                      : isLight
                        ? "bg-slate-50 text-slate-600"
                        : "bg-[#171C28] text-slate-300"
                  }`}
                >
                  1080p HD 30fps
                </button>
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => onQualityChange("l")}
                  className={`px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    settings.quality === "l"
                      ? "bg-[#FF6B00] text-white"
                      : isLight
                        ? "bg-slate-50 text-slate-600"
                        : "bg-[#171C28] text-slate-300"
                  }`}
                >
                  Fast Draft 15fps
                </button>
              </div>
            </div>

            {/* Subtitles ON/OFF Toggle */}
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-medium ${mutedCls}`}>Subtitles:</span>
              <div className="inline-flex rounded-lg border overflow-hidden border-slate-700/60">
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => onSubtitlesChange(true)}
                  className={`px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    settings.subtitles
                      ? "bg-[#FF6B00] text-white"
                      : isLight
                        ? "bg-slate-50 text-slate-600"
                        : "bg-[#171C28] text-slate-300"
                  }`}
                >
                  ON
                </button>
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => onSubtitlesChange(false)}
                  className={`px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    !settings.subtitles
                      ? "bg-[#FF6B00] text-white"
                      : isLight
                        ? "bg-slate-50 text-slate-600"
                        : "bg-[#171C28] text-slate-300"
                  }`}
                >
                  OFF
                </button>
              </div>
            </div>

            {/* Auto-Thumbnail Toggle */}
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.autoThumbnail}
                disabled={isRunning}
                onChange={(e) => onAutoThumbnailChange(e.target.checked)}
                className="accent-[#FF6B00] rounded"
              />
              <span>Auto-generate thumbnails</span>
            </label>

            {/* DEBUG_BOXES Alignment Verification Toggle */}
            <label
              className="inline-flex items-center gap-1.5 text-xs cursor-pointer select-none"
              title="Draws a thin red border around the question crop and yellow borders around highlight boxes (DEBUG_BOXES=true)"
            >
              <input
                type="checkbox"
                checked={settings.debugBoxes}
                disabled={isRunning}
                onChange={(e) => onDebugBoxesChange(e.target.checked)}
                className="accent-[#EF4444] rounded"
              />
              <span>DEBUG_BOXES (red crop / yellow HL)</span>
            </label>
          </div>

          <button
            type="button"
            disabled={!isConnected || selectedQuestions.length === 0 || isStartingJob || isRunning}
            onClick={onStartBackgroundJob}
            className="px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            {isStartingJob ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Dispatching to Server...
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                Start Background Solve & Render ({selectedQuestions.length})
              </>
            )}
          </button>
        </div>

        {jobError && (
          <div className="px-4 pb-4">
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 flex items-start gap-2 text-xs text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{jobError}</span>
            </div>
          </div>
        )}
      </section>

      {/* Main Split: Live Server Monitor + Per-Question Table (left 8) | Recent Dokploy Jobs (right 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-4">
          {!liveJob ? (
            <section className={`rounded-xl border p-8 text-center space-y-2 ${panelCls}`}>
              <Layers className={`w-7 h-7 mx-auto opacity-40 ${mutedCls}`} />
              <p className="text-xs font-semibold">Ready for Server-Side Background Execution</p>
              <p className={`text-xs max-w-md mx-auto ${mutedCls}`}>
                Click <span className="font-semibold">Start Background Solve & Render</span> above.
                Solving, TTS audio, Direct-on-PDF ink + Clean Paper overflow, clip saving, and
                Master MP4 stitching run off-thread on the server — safe to switch apps or close
                your mobile tab anytime.
              </p>
            </section>
          ) : (
            <section className={`rounded-xl border overflow-hidden ${panelCls}`}>
              {/* Live Job Summary Header */}
              <div
                className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${borderCls}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {isRunning ? (
                      <Loader2 className="w-4 h-4 text-[#FF6B00] animate-spin shrink-0" />
                    ) : liveJob.status === "done" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : liveJob.status === "partial_error" ? (
                      <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    )}
                    <h3 className="text-xs font-semibold truncate">{liveJob.title}</h3>
                  </div>
                  <p className={`text-[11px] mt-0.5 tabular-nums ${mutedCls}`}>
                    {formatJobStatusLabel(liveJob.status)} · {liveJob.current_label || "Working..."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isRunning && (
                    <button
                      type="button"
                      onClick={onCancelJob}
                      className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      Cancel Job
                    </button>
                  )}

                  {canRetry && (
                    <button
                      type="button"
                      onClick={onRetryFailedOnly}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retry Failed Only ({failedItems})
                    </button>
                  )}

                  {hasOutputs && (
                    <button
                      type="button"
                      onClick={onGoToStepOutput}
                      className="px-3.5 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Film className="w-3.5 h-3.5" />
                      Final Videos & Chapters
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Overall Progress & Counters */}
              <div className={`px-4 py-3 border-b space-y-2.5 ${borderCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <div className="flex items-center gap-3">
                    <span className="text-emerald-500 font-semibold">
                      {completedItems} Saved
                    </span>
                    <span className={failedItems > 0 ? "text-rose-500 font-semibold" : mutedCls}>
                      {failedItems} Failed
                    </span>
                    <span className={mutedCls}>{remainingItems} Remaining</span>
                  </div>
                  <span className="font-mono font-bold text-[#FF6B00]">
                    {liveJob.status === "stitching" ? "Stitching..." : `${processedPct}%`}
                  </span>
                </div>

                <div
                  className={`h-2 rounded-full overflow-hidden ${
                    isLight ? "bg-slate-200" : "bg-slate-800"
                  }`}
                >
                  <div
                    className={`h-full transition-all duration-300 ${
                      liveJob.status === "done"
                        ? "bg-emerald-500"
                        : liveJob.status === "error"
                          ? "bg-rose-500"
                          : "bg-[#FF6B00]"
                    }`}
                    style={{
                      width: `${
                        liveJob.status === "stitching"
                          ? 96
                          : Math.max(processedPct, isRunning ? 4 : 0)
                      }%`,
                    }}
                  />
                </div>

                {liveJob.status === "stitching" && (
                  <div className="text-[11px] text-[#FF6B00] font-medium flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    FFmpeg is concatenating {completedItems} saved question clips into 1 Master
                    Full-Paper MP4 and calculating YouTube chapter timestamps...
                  </div>
                )}

                {isRunning && liveJob.status !== "stitching" && (
                  <p className={`text-[11px] ${mutedCls}`}>
                    Running on server · Checkpointed in Dokploy SQLite after every question · Safe
                    to close or switch tabs on mobile.
                  </p>
                )}

                {liveJob.master_video_id && (
                  <div className="text-[11px] text-emerald-500 font-medium flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Master Full-Paper Video & YouTube Chapters saved to Dokploy SQLite!
                  </div>
                )}
              </div>

              {/* High-Density Per-Question Status Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr
                      className={`border-b text-[10px] uppercase tracking-wider ${borderCls} ${mutedCls}`}
                    >
                      <th className="py-2 px-3 font-semibold">#</th>
                      <th className="py-2 px-3 font-semibold">Question</th>
                      <th className="py-2 px-3 font-semibold">Page</th>
                      <th className="py-2 px-3 font-semibold">Overflow</th>
                      <th className="py-2 px-3 font-semibold text-right">Duration</th>
                      <th className="py-2 px-3 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/40 text-xs">
                    {(liveJob.items || []).map((item) => (
                      <React.Fragment key={item.item_id}>
                        <tr className="h-10">
                          <td className="px-3 py-2 font-mono font-bold tabular-nums text-[#FF6B00] whitespace-nowrap">
                            {item.question_number}
                          </td>
                          <td className="px-3 py-2 max-w-[260px] truncate font-medium">
                            {item.question_title}
                          </td>
                          <td className={`px-3 py-2 font-mono text-[11px] tabular-nums whitespace-nowrap ${mutedCls}`}>
                            {formatPageSpan(item.page_numbers)}
                          </td>
                          <td className={`px-3 py-2 text-[11px] tabular-nums whitespace-nowrap ${mutedCls}`}>
                            {item.overflow_sheets_count > 0
                              ? `+${item.overflow_sheets_count} sheet${item.overflow_sheets_count === 1 ? "" : "s"}`
                              : "On-PDF"}
                          </td>
                          <td className={`px-3 py-2 font-mono text-[11px] tabular-nums text-right whitespace-nowrap ${mutedCls}`}>
                            {item.duration_sec > 0 ? formatSecShort(item.duration_sec) : "—"}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {renderItemStatus(item)}
                          </td>
                        </tr>
                        {item.status === "failed" && item.error_message && (
                          <tr className="bg-rose-500/8">
                            <td colSpan={6} className="px-3 py-1.5 text-[11px] text-rose-400">
                              {item.error_message}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* Right 4 cols: Recent Paper Jobs History from Dokploy SQLite */}
        <aside className={`lg:col-span-4 rounded-xl border overflow-hidden ${panelCls}`}>
          <div
            className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${borderCls}`}
          >
            <h3 className="text-xs font-semibold">Recent Paper Jobs</h3>
            <button
              type="button"
              onClick={onRefreshRecentJobs}
              title="Refresh from Dokploy SQLite"
              className={`p-1 rounded hover:bg-slate-500/15 ${mutedCls}`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentJobs.length === 0 ? (
            <div className="p-5 text-center">
              <p className={`text-xs ${mutedCls}`}>
                No saved paper jobs in Dokploy SQLite yet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/40 max-h-[460px] overflow-y-auto">
              {recentJobs.map((job) => {
                const active = liveJob?.job_id === job.job_id;
                return (
                  <button
                    key={job.job_id}
                    type="button"
                    onClick={() => onSelectHistoryJob(job)}
                    className={`w-full text-left px-4 py-3 transition-colors ${
                      active
                        ? isLight
                          ? "bg-orange-50/80"
                          : "bg-[#FF6B00]/10"
                        : isLight
                          ? "hover:bg-slate-50"
                          : "hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{job.title}</span>
                      <span
                        className={`text-[10px] font-semibold shrink-0 ${
                          job.status === "done"
                            ? "text-emerald-500"
                            : job.status === "running" || job.status === "stitching"
                              ? "text-[#FF6B00]"
                              : job.status === "partial_error"
                                ? "text-amber-500"
                                : "text-rose-500"
                        }`}
                      >
                        {job.status === "done"
                          ? "Done"
                          : job.status === "running"
                            ? "Running"
                            : job.status === "stitching"
                              ? "Stitching"
                              : job.status === "partial_error"
                                ? "Partial"
                                : job.status === "cancelled"
                                  ? "Cancelled"
                                  : "Error"}
                      </span>
                    </div>
                    <div className={`text-[11px] tabular-nums mt-0.5 ${mutedCls}`}>
                      {job.completed_items}/{job.total_items} saved · {job.aspect_ratio}
                      {job.master_video_id ? " · Master MP4" : ""}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
