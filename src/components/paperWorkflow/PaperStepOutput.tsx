import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  ListVideo,
  Loader2,
  Plus,
  Scissors,
} from "lucide-react";
import type { PaperJobRecord, SavedVideoItem, StudioTheme } from "../../types";
import {
  getDokployVideoStreamUrl,
  getDokployVideoThumbnailUrl,
} from "../../utils/dokployDb";
import { SavedVideosTab } from "../SavedVideosTab";
import { formatBytes, formatDurationSec } from "../templateWorkflow/types";

interface PaperStepOutputProps {
  theme: StudioTheme;
  backendUrl: string;
  isConnected: boolean;
  savedVideos: SavedVideoItem[];
  loadingVideos: boolean;
  videosError: string | null;
  liveJob: PaperJobRecord | null;
  onRefreshVideos: () => Promise<void>;
  onRenameVideo: (id: string, newTitle: string) => Promise<void>;
  onDeleteVideo: (id: string) => Promise<void>;
  onClearAllVideos: () => Promise<void>;
  onOpenInVideoEditor?: (item: SavedVideoItem, blob: Blob) => void;
  onSolveAnotherPdf: () => void;
  onGoToRenderStep: () => void;
  onOpenBackendSetup: () => void;
}

export const PaperStepOutput: React.FC<PaperStepOutputProps> = ({
  theme,
  backendUrl,
  isConnected,
  savedVideos,
  loadingVideos,
  videosError,
  liveJob,
  onRefreshVideos,
  onRenameVideo,
  onDeleteVideo,
  onClearAllVideos,
  onOpenInVideoEditor,
  onSolveAnotherPdf,
  onGoToRenderStep,
  onOpenBackendSetup,
}) => {
  const isLight = theme === "light";

  // Build ordered spotlight candidates: Master Full-Paper MP4 first, then individual clips from this job,
  // falling back to latest paper videos from Dokploy SQLite
  const spotlightCandidates = useMemo(() => {
    const byId = new Map(savedVideos.map((v) => [v.id, v]));
    const ordered: SavedVideoItem[] = [];
    const seen = new Set<string>();

    if (liveJob?.master_video_id) {
      const m = byId.get(liveJob.master_video_id);
      if (m) {
        ordered.push(m);
        seen.add(m.id);
      }
    }

    if (liveJob?.items?.length) {
      for (const it of liveJob.items) {
        if (it.saved_video_id && !seen.has(it.saved_video_id)) {
          const vid = byId.get(it.saved_video_id);
          if (vid) {
            ordered.push(vid);
            seen.add(vid.id);
          }
        }
      }
    }

    if (ordered.length > 0) return ordered;

    return savedVideos
      .filter((v) => v.kind === "full_paper" || v.kind === "question_short")
      .slice(0, 12);
  }, [liveJob, savedVideos]);

  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [copiedChapters, setCopiedChapters] = useState(false);
  const [openingEditor, setOpeningEditor] = useState(false);
  const [downloadingSolvedPdf, setDownloadingSolvedPdf] = useState(false);
  const [solvedPdfError, setSolvedPdfError] = useState<string | null>(null);

  useEffect(() => {
    if (spotlightCandidates.length === 0) {
      setSelectedVideoId(null);
      return;
    }
    if (
      !selectedVideoId ||
      !spotlightCandidates.some((c) => c.id === selectedVideoId)
    ) {
      setSelectedVideoId(spotlightCandidates[0].id);
    }
  }, [selectedVideoId, spotlightCandidates]);

  const activeSpotlight = useMemo(
    () =>
      spotlightCandidates.find((c) => c.id === selectedVideoId) ||
      spotlightCandidates[0] ||
      null,
    [selectedVideoId, spotlightCandidates]
  );

  // Best available YouTube chapters text: liveJob.chapters_text or activeSpotlight.chaptersText
  const chaptersText = useMemo(() => {
    if (activeSpotlight?.chaptersText?.trim()) return activeSpotlight.chaptersText.trim();
    if (liveJob?.chapters_text?.trim()) return liveJob.chapters_text.trim();
    const masterWithChapters = spotlightCandidates.find((v) => v.chaptersText?.trim());
    return masterWithChapters?.chaptersText?.trim() || "";
  }, [activeSpotlight, liveJob?.chapters_text, spotlightCandidates]);

  const handleCopyChapters = async () => {
    if (!chaptersText) return;
    try {
      await navigator.clipboard.writeText(chaptersText);
      setCopiedChapters(true);
      window.setTimeout(() => setCopiedChapters(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleOpenEditor = async (item: SavedVideoItem) => {
    if (!onOpenInVideoEditor || !backendUrl) return;
    setOpeningEditor(true);
    try {
      const res = await fetch(getDokployVideoStreamUrl(backendUrl, item.id));
      if (!res.ok) throw new Error("Failed to fetch video stream");
      const blob = await res.blob();
      onOpenInVideoEditor(item, blob);
    } catch {
      // ignore
    } finally {
      setOpeningEditor(false);
    }
  };

  const canExportSolvedPdf = Boolean(
    liveJob && liveJob.paper_id && liveJob.completed_items > 0
  );

  const handleDownloadSolvedPdf = async () => {
    if (!liveJob?.job_id || downloadingSolvedPdf) return;
    setDownloadingSolvedPdf(true);
    setSolvedPdfError(null);
    try {
      const res = await fetch(
        `/api/paper-jobs/${encodeURIComponent(liveJob.job_id)}/export-solved-pdf`,
        { method: "POST" }
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(
          errBody.error || `Failed to export Solved PDF (HTTP ${res.status})`
        );
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug =
        (liveJob.title || "solved-paper")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 64) || "solved-paper";
      a.href = url;
      a.download = `${slug}-solved.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setSolvedPdfError(
        err instanceof Error ? err.message : "Could not export Solved PDF."
      );
    } finally {
      setDownloadingSolvedPdf(false);
    }
  };

  const panelCls = isLight
    ? "bg-white border-slate-200 text-slate-900"
    : "bg-[#11151E] border-slate-800 text-slate-100";
  const subtleCls = isLight
    ? "bg-slate-50 border-slate-200 text-slate-700"
    : "bg-[#171C28] border-slate-800 text-slate-300";
  const mutedCls = isLight ? "text-slate-500" : "text-slate-400";
  const borderCls = isLight ? "border-slate-200" : "border-slate-800";

  return (
    <div className="space-y-5">
      {/* Master Full-Paper Spotlight Player + YouTube Chapters Card */}
      <section className={`rounded-xl border overflow-hidden ${panelCls}`}>
        <div
          className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${borderCls}`}
        >
          <div className="flex items-center gap-2">
            {liveJob?.master_video_id || (liveJob?.completed_items ?? 0) > 0 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            ) : (
              <Film className="w-4 h-4 text-[#FF6B00]" />
            )}
            <h2 className="text-xs font-semibold">
              {liveJob
                ? `${liveJob.title} (${spotlightCandidates.length} output${spotlightCandidates.length === 1 ? "" : "s"})`
                : "Latest PDF Solver Videos"}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canExportSolvedPdf && (
              <button
                type="button"
                onClick={() => void handleDownloadSolvedPdf()}
                disabled={downloadingSolvedPdf}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {downloadingSolvedPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                {downloadingSolvedPdf ? "Building PDF..." : "Download Solved PDF"}
              </button>
            )}
            <button
              type="button"
              onClick={onGoToRenderStep}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${subtleCls}`}
            >
              Job Monitor
            </button>
            <button
              type="button"
              onClick={onSolveAnotherPdf}
              className="px-3.5 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Solve Another PDF (Step 1)
            </button>
          </div>
        </div>

        {solvedPdfError && (
          <div className="mx-4 mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
            {solvedPdfError}
          </div>
        )}

        {!activeSpotlight ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-xs font-semibold">No finished PDF solution videos yet</p>
            <p className={`text-xs max-w-md mx-auto ${mutedCls}`}>
              Upload a PDF in Step 1 and run a server-side solve & render job in Step 2 — both your
              individual question clips and stitched Full-Paper MP4 with YouTube chapters will
              appear here automatically.
            </p>
          </div>
        ) : (
          <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left 7 cols: Video Player + Export Actions */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-center rounded-lg bg-black overflow-hidden border border-slate-800 max-h-[420px]">
                <video
                  key={activeSpotlight.id}
                  src={getDokployVideoStreamUrl(backendUrl, activeSpotlight.id)}
                  poster={
                    activeSpotlight.hasThumbnail
                      ? getDokployVideoThumbnailUrl(backendUrl, activeSpotlight.id)
                      : undefined
                  }
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full max-h-[420px] object-contain"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold truncate">
                    {activeSpotlight.kind === "full_paper" ? "★ Master Full Paper: " : ""}
                    {activeSpotlight.title}
                  </h3>
                  <p className={`text-xs tabular-nums mt-0.5 ${mutedCls}`}>
                    {activeSpotlight.aspectRatio} ·{" "}
                    {formatDurationSec(activeSpotlight.durationSec)} ·{" "}
                    {formatBytes(activeSpotlight.fileSizeBytes)} ·{" "}
                    {activeSpotlight.quality === "m" ? "1080p HD" : "Fast Draft"}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={getDokployVideoStreamUrl(backendUrl, activeSpotlight.id)}
                    download={activeSpotlight.filename || `${activeSpotlight.title}.mp4`}
                    className="px-3.5 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download MP4
                  </a>

                  {activeSpotlight.hasThumbnail && (
                    <a
                      href={getDokployVideoThumbnailUrl(backendUrl, activeSpotlight.id)}
                      download={`${activeSpotlight.title}-thumbnail.jpg`}
                      className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${subtleCls}`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      Thumbnail
                    </a>
                  )}

                  {onOpenInVideoEditor && (
                    <button
                      type="button"
                      disabled={openingEditor}
                      onClick={() => void handleOpenEditor(activeSpotlight)}
                      className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${subtleCls}`}
                    >
                      {openingEditor ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Scissors className="w-3.5 h-3.5" />
                      )}
                      Edit Video
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Right 5 cols: YouTube Chapters + Clip Switcher */}
            <div className="lg:col-span-5 space-y-4">
              {/* YouTube Chapters Box */}
              <div className={`rounded-lg border overflow-hidden ${subtleCls}`}>
                <div
                  className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${borderCls}`}
                >
                  <span className="text-xs font-semibold inline-flex items-center gap-1.5">
                    <ListVideo className="w-3.5 h-3.5 text-[#FF6B00]" />
                    YouTube Chapters
                  </span>
                  {chaptersText && (
                    <button
                      type="button"
                      onClick={() => void handleCopyChapters()}
                      className="px-2.5 py-1 rounded-md bg-[#FF6B00]/15 hover:bg-[#FF6B00]/25 text-[#FF6B00] text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      {copiedChapters ? (
                        <>
                          <Check className="w-3 h-3" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy Chapters
                        </>
                      )}
                    </button>
                  )}
                </div>

                {chaptersText ? (
                  <pre className="p-3 text-[11px] font-mono tabular-nums whitespace-pre-wrap max-h-56 overflow-y-auto leading-relaxed">
                    {chaptersText}
                  </pre>
                ) : (
                  <div className={`p-3 text-[11px] ${mutedCls}`}>
                    Select <span className="font-semibold">Both Clips + Master</span> or{" "}
                    <span className="font-semibold">Stitched Master Video</span> in Step 1 to
                    auto-generate exact YouTube chapter timestamps for your full paper.
                  </div>
                )}
              </div>

              {/* Clip & Master Switcher */}
              {spotlightCandidates.length > 1 && (
                <div className="space-y-2">
                  <div className={`text-[11px] font-medium ${mutedCls}`}>
                    Switch Master / Individual Clips ({spotlightCandidates.length})
                  </div>
                  <div className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
                    {spotlightCandidates.map((vid, idx) => {
                      const active = vid.id === activeSpotlight.id;
                      const isMaster = vid.kind === "full_paper";
                      return (
                        <button
                          key={vid.id}
                          type="button"
                          onClick={() => setSelectedVideoId(vid.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? "border-[#FF6B00] bg-[#FF6B00]/12 text-[#FF6B00] font-semibold"
                              : subtleCls
                          }`}
                        >
                          <span className="truncate">
                            <span className="font-mono tabular-nums opacity-65 mr-1.5">
                              {isMaster ? "FULL" : `#${idx + 1}`}
                            </span>
                            {vid.title}
                          </span>
                          <span className="font-mono text-[10px] tabular-nums opacity-70 shrink-0">
                            {formatDurationSec(vid.durationSec)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Full Dokploy SQLite Video Library */}
      <SavedVideosTab
        backendUrl={backendUrl}
        backendConnected={isConnected}
        videos={savedVideos}
        loading={loadingVideos}
        error={videosError}
        onRefresh={() => {
          void onRefreshVideos();
        }}
        onRename={onRenameVideo}
        onDelete={onDeleteVideo}
        onClearAll={onClearAllVideos}
        onOpenInVideoEditor={onOpenInVideoEditor}
        onOpenBackendSetup={onOpenBackendSetup}
      />
    </div>
  );
};
