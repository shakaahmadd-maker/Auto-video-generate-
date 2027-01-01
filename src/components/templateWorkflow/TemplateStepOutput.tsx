import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Plus,
  Scissors,
} from "lucide-react";
import type { SavedVideoItem, StudioTheme } from "../../types";
import {
  getDokployVideoStreamUrl,
  getDokployVideoThumbnailUrl,
} from "../../utils/dokployDb";
import { SavedVideosTab } from "../SavedVideosTab";
import { formatBytes, formatDurationSec } from "./types";

interface TemplateStepOutputProps {
  theme: StudioTheme;
  backendUrl: string;
  isConnected: boolean;
  savedVideos: SavedVideoItem[];
  loadingVideos: boolean;
  videosError: string | null;
  recentOutputIds: string[];
  onRefreshVideos: () => Promise<void>;
  onRenameVideo: (id: string, newTitle: string) => Promise<void>;
  onDeleteVideo: (id: string) => Promise<void>;
  onClearAllVideos: () => Promise<void>;
  onOpenInVideoEditor?: (item: SavedVideoItem, blob: Blob) => void;
  onPlanNewVideo: () => void;
  onGoToRenderStep: () => void;
  onOpenBackendSetup: () => void;
}

export const TemplateStepOutput: React.FC<TemplateStepOutputProps> = ({
  theme,
  backendUrl,
  isConnected,
  savedVideos,
  loadingVideos,
  videosError,
  recentOutputIds,
  onRefreshVideos,
  onRenameVideo,
  onDeleteVideo,
  onClearAllVideos,
  onOpenInVideoEditor,
  onPlanNewVideo,
  onGoToRenderStep,
  onOpenBackendSetup,
}) => {
  const isLight = theme === "light";

  // Videos just completed in this session (or fallback to most recent template videos)
  const spotlightCandidates = useMemo(() => {
    if (recentOutputIds.length > 0) {
      const idSet = new Set(recentOutputIds);
      const matched = savedVideos.filter((v) => idSet.has(v.id));
      if (matched.length > 0) return matched;
    }
    return savedVideos.filter((v) => v.kind === "template_video").slice(0, 6);
  }, [recentOutputIds, savedVideos]);

  const [selectedSpotlightId, setSelectedSpotlightId] = useState<string | null>(null);
  const [openingEditor, setOpeningEditor] = useState(false);

  useEffect(() => {
    if (spotlightCandidates.length === 0) {
      setSelectedSpotlightId(null);
      return;
    }
    if (
      !selectedSpotlightId ||
      !spotlightCandidates.some((c) => c.id === selectedSpotlightId)
    ) {
      setSelectedSpotlightId(spotlightCandidates[0].id);
    }
  }, [selectedSpotlightId, spotlightCandidates]);

  const activeSpotlight = useMemo(
    () =>
      spotlightCandidates.find((c) => c.id === selectedSpotlightId) ||
      spotlightCandidates[0] ||
      null,
    [selectedSpotlightId, spotlightCandidates]
  );

  const panelCls = isLight
    ? "bg-white border-slate-200 text-slate-900"
    : "bg-[#11151E] border-slate-800 text-slate-100";
  const subtleCls = isLight
    ? "bg-slate-50 border-slate-200 text-slate-700"
    : "bg-[#171C28] border-slate-800 text-slate-300";
  const mutedCls = isLight ? "text-slate-500" : "text-slate-400";
  const borderCls = isLight ? "border-slate-200" : "border-slate-800";

  const handleOpenEditor = async (item: SavedVideoItem) => {
    if (!onOpenInVideoEditor || !backendUrl) return;
    setOpeningEditor(true);
    try {
      const res = await fetch(getDokployVideoStreamUrl(backendUrl, item.id));
      if (!res.ok) throw new Error("Failed to fetch video stream");
      const blob = await res.blob();
      onOpenInVideoEditor(item, blob);
    } catch {
      // ignore error
    } finally {
      setOpeningEditor(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Spotlight Player for newly rendered / latest template videos */}
      <section className={`rounded-xl border overflow-hidden ${panelCls}`}>
        <div
          className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${borderCls}`}
        >
          <div className="flex items-center gap-2">
            {recentOutputIds.length > 0 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            ) : (
              <Film className="w-4 h-4 text-[#FF6B00]" />
            )}
            <h2 className="text-xs font-semibold">
              {recentOutputIds.length > 0
                ? `Just Completed (${spotlightCandidates.length})`
                : "Latest Template Output"}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoToRenderStep}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${subtleCls}`}
            >
              Render Queue
            </button>
            <button
              type="button"
              onClick={onPlanNewVideo}
              className="px-3.5 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Plan New Video (Step 1)
            </button>
          </div>
        </div>

        {!activeSpotlight ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-xs font-medium">No rendered template videos yet.</p>
            <p className={`text-xs max-w-md mx-auto ${mutedCls}`}>
              Plan your first template in Step 1 and run a server-side render in Step 2 — finished
              MP4s appear right here automatically.
            </p>
          </div>
        ) : (
          <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            {/* Video Player */}
            <div className="lg:col-span-7 flex items-center justify-center rounded-lg bg-black overflow-hidden border border-slate-800 max-h-[420px]">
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

            {/* Metadata + Direct Export Actions */}
            <div className="lg:col-span-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold tracking-tight leading-snug">
                  {activeSpotlight.title}
                </h3>
                <p className={`mt-1 text-xs tabular-nums ${mutedCls}`}>
                  {activeSpotlight.aspectRatio} · {formatDurationSec(activeSpotlight.durationSec)} ·{" "}
                  {formatBytes(activeSpotlight.fileSizeBytes)} ·{" "}
                  {activeSpotlight.quality === "m" ? "1080p HD" : "Fast Draft"}
                </p>
                {activeSpotlight.campaignName && (
                  <p className={`mt-1 text-[11px] ${mutedCls}`}>
                    Batch: {activeSpotlight.campaignName}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={getDokployVideoStreamUrl(backendUrl, activeSpotlight.id)}
                  download={activeSpotlight.filename || `${activeSpotlight.title}.mp4`}
                  className="px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] text-white text-xs font-semibold inline-flex items-center gap-1.5"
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
                    Open in Video Editor
                  </button>
                )}
              </div>

              {spotlightCandidates.length > 1 && (
                <div className={`pt-3 border-t space-y-2 ${borderCls}`}>
                  <div className={`text-[11px] font-medium ${mutedCls}`}>
                    Batch Output Switcher ({spotlightCandidates.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {spotlightCandidates.map((vid, idx) => {
                      const active = vid.id === activeSpotlight.id;
                      return (
                        <button
                          key={vid.id}
                          type="button"
                          onClick={() => setSelectedSpotlightId(vid.id)}
                          className={`px-2.5 py-1.5 rounded-md border text-[11px] font-medium truncate max-w-[200px] transition-colors ${
                            active
                              ? "border-[#FF6B00] bg-[#FF6B00]/12 text-[#FF6B00]"
                              : subtleCls
                          }`}
                        >
                          <span className="font-mono tabular-nums opacity-60 mr-1">
                            #{idx + 1}
                          </span>
                          {vid.title}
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
