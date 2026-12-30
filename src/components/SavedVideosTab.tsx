import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Download,
  Film,
  FolderOpen,
  Pencil,
  Play,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { VOICE_OPTIONS, type SavedVideoItem } from "../types";
import { getSavedVideoBlob } from "../utils/videoLibrary";

interface SavedVideosTabProps {
  videos: SavedVideoItem[];
  isLoading: boolean;
  onRename: (id: string, nextTitle: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onOpenProject?: (projectId: string) => void;
  hasProject: (projectId?: string) => boolean;
  onGoToRender: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatSavedDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function slugifyVideoFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF\u0900-\u097F]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 52);
  return cleaned ? `manimstudio-${cleaned}.mp4` : "manimstudio-video.mp4";
}

export function SavedVideosTab({
  videos,
  isLoading,
  onRename,
  onDelete,
  onClearAll,
  onOpenProject,
  hasProject,
  onGoToRender,
}: SavedVideosTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [activeBlobUrl, setActiveBlobUrl] = useState<string | null>(null);
  const [playerLoading, setPlayerLoading] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitleDraft, setEditTitleDraft] = useState("");
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const activeBlobUrlRef = useRef<string | null>(null);

  const revokeActiveBlob = () => {
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
    setActiveBlobUrl(null);
  };

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
    };
  }, []);

  // Close player cleanly if active video was deleted
  useEffect(() => {
    if (activeVideoId && !videos.some((v) => v.id === activeVideoId)) {
      setActiveVideoId(null);
      revokeActiveBlob();
    }
  }, [activeVideoId, videos]);

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === activeVideoId) ?? null,
    [videos, activeVideoId]
  );

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return videos;
    return videos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.topic.toLowerCase().includes(q) ||
        v.aspectRatio.toLowerCase().includes(q)
    );
  }, [videos, searchQuery]);

  const totalBytes = useMemo(
    () => videos.reduce((sum, v) => sum + (v.fileSizeBytes || 0), 0),
    [videos]
  );

  const handlePlayVideo = async (video: SavedVideoItem) => {
    setActiveVideoId(video.id);
    setPlayerError(null);
    setPlayerLoading(true);
    revokeActiveBlob();

    try {
      const blob = await getSavedVideoBlob(video.id);
      if (!blob || blob.size === 0) {
        setPlayerError("Video file could not be found in browser storage.");
        return;
      }
      const url = URL.createObjectURL(blob);
      activeBlobUrlRef.current = url;
      setActiveBlobUrl(url);
    } catch (err) {
      setPlayerError(err instanceof Error ? err.message : "Failed to load saved video.");
    } finally {
      setPlayerLoading(false);
    }
  };

  const handleDownloadVideo = async (video: SavedVideoItem) => {
    setDownloadingId(video.id);
    try {
      const blob = await getSavedVideoBlob(video.id);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = slugifyVideoFilename(video.title || video.topic);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleStartRename = (video: SavedVideoItem) => {
    setEditingId(video.id);
    setEditTitleDraft(video.title);
  };

  const handleCommitRename = async (id: string) => {
    const trimmed = editTitleDraft.trim();
    if (trimmed) {
      await onRename(id, trimmed);
    }
    setEditingId(null);
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 text-sm text-slate-400">
        Loading saved videos...
      </div>
    );
  }

  if (videos.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 sm:p-12 text-center min-h-[480px]">
        <div className="max-w-md space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400">
            <Film className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-white tracking-tight">No saved videos yet</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Every video you render—from single lessons or the sequential Project Queue—is
              automatically saved here in your browser so you can replay or download MP4s anytime,
              even after refreshing or closing the tab.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={onGoToRender}
              className="px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] transition-colors cursor-pointer"
            >
              Go to Render &amp; Preview
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-6 space-y-6 flex-1">
      {/* Header & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-white tracking-tight">Saved Videos</h2>
          <p className="text-xs text-slate-400 tabular-nums">
            {videos.length} {videos.length === 1 ? "video" : "videos"} saved locally in browser ·{" "}
            {formatBytes(totalBytes)} total
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved videos..."
              className="pl-8 pr-3 py-1.5 w-52 sm:w-64 rounded-lg bg-[#090D14] border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-[#FF6B00]"
            />
          </div>

          {confirmClearAll ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  await onClearAll();
                  setConfirmClearAll(false);
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-500 transition-colors cursor-pointer"
              >
                Confirm Delete All
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 bg-slate-800/80 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-red-400 bg-slate-900 border border-slate-800 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear All</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Video Player when a saved video is opened */}
      {activeVideo && (
        <section className="rounded-xl border border-slate-800 bg-[#111827] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white truncate">{activeVideo.title}</h3>
              <p className="text-xs text-slate-400 tabular-nums">
                {activeVideo.sceneCount > 1
                  ? `${activeVideo.sceneCount} scenes`
                  : "Single scene"}{" "}
                · {activeVideo.aspectRatio} · {activeVideo.quality === "l" ? "480p" : "720p"} ·{" "}
                {formatBytes(activeVideo.fileSizeBytes)}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeVideo.projectId && hasProject(activeVideo.projectId) && onOpenProject && (
                <button
                  type="button"
                  onClick={() => onOpenProject(activeVideo.projectId!)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open Project</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleDownloadVideo(activeVideo)}
                disabled={downloadingId === activeVideo.id}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download MP4</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveVideoId(null);
                  revokeActiveBlob();
                }}
                aria-label="Close video player"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            data-preserve-dark="true"
            className="bg-black flex items-center justify-center min-h-[260px]"
          >
            {playerLoading ? (
              <div className="py-16 text-xs text-slate-400">Loading MP4 from browser storage...</div>
            ) : playerError ? (
              <div className="py-12 px-6 text-xs text-red-400">{playerError}</div>
            ) : activeBlobUrl ? (
              <video
                key={activeBlobUrl}
                src={activeBlobUrl}
                controls
                autoPlay
                playsInline
                className={
                  activeVideo.aspectRatio === "9:16"
                    ? "max-h-[540px] aspect-[9/16] bg-black"
                    : "w-full max-h-[540px] aspect-video bg-black"
                }
              />
            ) : null}
          </div>
        </section>
      )}

      {/* Saved Videos Table/List */}
      {filteredVideos.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-8 text-center text-sm text-slate-400">
          No saved videos match &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-[#111827] divide-y divide-slate-800/80">
          {filteredVideos.map((video) => {
            const voiceMeta = VOICE_OPTIONS.find((v) => v.id === video.voice);
            const isPlaying = activeVideoId === video.id;
            const isEditing = editingId === video.id;

            return (
              <div
                key={video.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  isPlaying ? "bg-slate-900/60" : "hover:bg-slate-900/35"
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => handlePlayVideo(video)}
                    aria-label={`Play ${video.title}`}
                    className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 border transition-colors cursor-pointer ${
                      isPlaying
                        ? "bg-[#FF6B00] border-[#FF6B00] text-white"
                        : "bg-slate-900 border-slate-800 text-slate-300 hover:border-[#FF6B00] hover:text-[#FF6B00]"
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    {isEditing ? (
                      <div className="flex items-center gap-2 max-w-md">
                        <input
                          type="text"
                          value={editTitleDraft}
                          onChange={(e) => setEditTitleDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleCommitRename(video.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 px-2.5 py-1 rounded-md bg-[#090D14] border border-[#FF6B00] text-sm text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleCommitRename(video.id)}
                          aria-label="Save title"
                          className="p-1.5 rounded-md bg-[#FF6B00] text-white hover:bg-[#EA580C] cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel rename"
                          className="p-1.5 rounded-md bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => handlePlayVideo(video)}
                          className="text-sm font-semibold text-white hover:text-[#FF6B00] truncate text-left transition-colors cursor-pointer"
                        >
                          {video.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartRename(video)}
                          aria-label={`Rename ${video.title}`}
                          title="Rename video"
                          className="p-1 rounded text-slate-500 hover:text-slate-200 transition-colors cursor-pointer shrink-0"
                        >
                          <Pencil className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 tabular-nums">
                      <span>
                        {video.sceneCount > 1 ? `${video.sceneCount} scenes` : "Single scene"}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span>{video.aspectRatio}</span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span>{video.quality === "l" ? "480p" : "720p"}</span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span>{voiceMeta?.name ?? video.voice}</span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span>{formatBytes(video.fileSizeBytes)}</span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="text-slate-500">{formatSavedDate(video.savedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 sm:justify-end">
                  <button
                    type="button"
                    onClick={() => handlePlayVideo(video)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isPlaying ? "Playing" : "Watch"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadVideo(video)}
                    disabled={downloadingId === video.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDelete(video.id)}
                    aria-label={`Delete ${video.title}`}
                    title="Delete saved video"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800/80 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
