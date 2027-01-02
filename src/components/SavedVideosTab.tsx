import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Database,
  Download,
  Edit3,
  Film,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { SavedVideoItem, VideoAssetKind } from "../types";
import {
  getDokployVideoStreamUrl,
  getDokployVideoThumbnailUrl,
} from "../utils/dokployDb";
import { getSavedVideoBlob } from "../utils/videoLibrary";

interface SavedVideosTabProps {
  backendUrl: string;
  backendConnected: boolean;
  videos: SavedVideoItem[];
  loading: boolean;
  error: string | null;
  activeCampaignFilterId?: string | null;
  onClearCampaignFilter?: () => void;
  onRefresh: () => void;
  onRename: (id: string, newTitle: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onOpenInVideoEditor?: (item: SavedVideoItem, blob: Blob) => void;
  onOpenBackendSetup: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "--:--";
  const total = Math.round(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export const SavedVideosTab: React.FC<SavedVideosTabProps> = ({
  backendUrl,
  backendConnected,
  videos,
  loading,
  error,
  activeCampaignFilterId,
  onClearCampaignFilter,
  onRefresh,
  onRename,
  onDelete,
  onClearAll,
  onOpenInVideoEditor,
  onOpenBackendSetup,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | VideoAssetKind>("all");
  const [aspectFilter, setAspectFilter] = useState<"all" | "16:9" | "9:16" | "1:1" | "4:5">("all");

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [localBlobUrls, setLocalBlobUrls] = useState<Record<string, string>>({});
  const localBlobUrlsRef = useRef<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedChaptersId, setCopiedChaptersId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    localBlobUrlsRef.current = localBlobUrls;
  }, [localBlobUrls]);

  useEffect(() => {
    return () => {
      Object.values(localBlobUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const isLocalItem = (item: SavedVideoItem) =>
    item.id.startsWith("local_") || item.storageBackend === "local_indexeddb";

  const ensureLocalBlobUrl = async (id: string): Promise<string> => {
    if (localBlobUrlsRef.current[id]) return localBlobUrlsRef.current[id];
    const blob = await getSavedVideoBlob(id);
    if (!blob) throw new Error("Local saved video file was not found in browser storage.");
    const url = URL.createObjectURL(blob);
    setLocalBlobUrls((prev) => ({ ...prev, [id]: url }));
    return url;
  };

  const handleStartPlay = async (item: SavedVideoItem) => {
    setActionError(null);
    if (isLocalItem(item)) {
      setBusyId(item.id);
      try {
        await ensureLocalBlobUrl(item.id);
        setPlayingId(item.id);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Could not load local video.");
      } finally {
        setBusyId(null);
      }
      return;
    }
    setPlayingId(item.id);
  };

  const totalBytes = useMemo(
    () => videos.reduce((acc, v) => acc + (v.fileSizeBytes || 0), 0),
    [videos]
  );

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return videos.filter((v) => {
      if (activeCampaignFilterId && v.campaignId !== activeCampaignFilterId) return false;
      if (kindFilter !== "all" && (v.kind || "lesson") !== kindFilter) return false;
      if (aspectFilter !== "all" && v.aspectRatio !== aspectFilter) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        (v.paperTitle || "").toLowerCase().includes(q) ||
        (v.campaignName || "").toLowerCase().includes(q) ||
        (v.questionNumber || "").toLowerCase().includes(q) ||
        (v.platform || "").toLowerCase().includes(q)
      );
    });
  }, [videos, searchQuery, kindFilter, aspectFilter, activeCampaignFilterId]);

  const handleDownloadMp4 = async (item: SavedVideoItem) => {
    setActionError(null);
    try {
      let url = "";
      let shouldRevoke = false;
      if (isLocalItem(item)) {
        const blob = await getSavedVideoBlob(item.id);
        if (!blob) throw new Error("Local saved video file was not found.");
        url = URL.createObjectURL(blob);
        shouldRevoke = true;
      } else {
        url = getDokployVideoStreamUrl(backendUrl, item.id);
      }
      if (!url) return;
      const a = document.createElement("a");
      a.href = url;
      a.download = item.filename || `${item.title.replace(/[^a-z0-9-_]+/gi, "-")}.mp4`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (shouldRevoke) {
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to download MP4.");
    }
  };

  const handleDownloadThumbnail = (item: SavedVideoItem) => {
    const url = getDokployVideoThumbnailUrl(backendUrl, item.id);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${item.title.replace(/[^a-z0-9-_]+/gi, "-")}-thumbnail.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleCopyChapters = async (item: SavedVideoItem) => {
    if (!item.chaptersText) return;
    try {
      await navigator.clipboard.writeText(item.chaptersText);
      setCopiedChaptersId(item.id);
      setTimeout(() => setCopiedChaptersId(null), 2200);
    } catch {
      setActionError("Could not copy chapters to clipboard.");
    }
  };

  const handleOpenEditor = async (item: SavedVideoItem) => {
    if (!onOpenInVideoEditor) return;
    setBusyId(item.id);
    setActionError(null);
    try {
      let blob: Blob | null = null;
      if (isLocalItem(item)) {
        blob = await getSavedVideoBlob(item.id);
        if (!blob) throw new Error("Local saved video file was not found.");
      } else {
        const url = getDokployVideoStreamUrl(backendUrl, item.id);
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Failed to fetch video from Dokploy DB (HTTP ${res.status})`);
        blob = await res.blob();
      }
      onOpenInVideoEditor(item, blob);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to load video into editor.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRename = async (id: string) => {
    const next = editingTitle.trim();
    if (!next) return;
    setBusyId(id);
    setActionError(null);
    try {
      await onRename(id, next);
      setEditingId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to rename video.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOne = async (id: string) => {
    setBusyId(id);
    setActionError(null);
    try {
      if (playingId === id) setPlayingId(null);
      await onDelete(id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to delete video.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Database className="w-5 h-5 text-emerald-400" />
              Saved Video Library
            </h2>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              {videos.length} Saved • {formatBytes(totalBytes)}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Rendered full papers, per-question clips, and studio lessons auto-save to your Dokploy SQLite database (with automatic local backup if offline).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {videos.length > 0 && (
            confirmClearAll ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs">
                <span className="text-rose-200 font-medium">Delete all saved videos?</span>
                <button
                  type="button"
                  onClick={async () => {
                    setConfirmClearAll(false);
                    setPlayingId(null);
                    await onClearAll();
                  }}
                  className="rounded bg-rose-600 hover:bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 hover:border-rose-500/40 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:text-rose-300"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear All
              </button>
            )
          )}
        </div>
      </div>

      {/* Disconnected / Error banners */}
      {!backendConnected && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Dokploy Backend Disconnected — Showing Local Saved Videos</p>
              <p className="text-amber-200/80 mt-0.5">
                Connect your Dokploy renderer URL to sync and stream server-stored videos alongside local backups.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBackendSetup}
            className="shrink-0 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs px-3.5 py-1.5"
          >
            Backend Setup
          </button>
        </div>
      )}

      {(error || actionError) && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error || actionError}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {(
            [
              { id: "all", label: "All Videos" },
              { id: "template_video", label: "Templates" },
              { id: "full_paper", label: "Full Papers" },
              { id: "question_short", label: "Question Shorts" },
              { id: "lesson", label: "Studio Lessons" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKindFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                kindFilter === tab.id
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-800/70 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}

          {activeCampaignFilterId && onClearCampaignFilter && (
            <button
              type="button"
              onClick={onClearCampaignFilter}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1.5 text-xs font-semibold text-indigo-200"
            >
              Campaign Filter Active
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={aspectFilter}
            onChange={(e) => setAspectFilter(e.target.value as "all" | "16:9" | "9:16" | "1:1" | "4:5")}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">All Formats</option>
            <option value="16:9">16:9 YouTube</option>
            <option value="9:16">9:16 Shorts / Reels</option>
            <option value="4:5">4:5 Portrait</option>
            <option value="1:1">1:1 Square</option>
          </select>

          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, paper, Q#..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Video Grid */}
      {loading && videos.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 py-16 text-center">
          <Loader2 className="w-7 h-7 text-indigo-400 animate-spin mx-auto mb-2" />
          <p className="text-xs text-slate-400">Loading videos from Dokploy SQLite database...</p>
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 py-14 text-center space-y-2">
          <Film className="w-9 h-9 text-slate-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-300">No saved videos found</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Render a lesson, solve a paper, or run a Multi-Paper Campaign — every video and its branded thumbnail will automatically save here in your Dokploy database.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredVideos.map((item) => {
            const localSaved = isLocalItem(item);
            const streamUrl = localSaved
              ? localBlobUrls[item.id] || ""
              : getDokployVideoStreamUrl(backendUrl, item.id);
            const thumbUrl =
              !localSaved && item.hasThumbnail
                ? getDokployVideoThumbnailUrl(backendUrl, item.id)
                : "";
            const isPlaying = playingId === item.id;
            const isBusy = busyId === item.id;
            const kindLabel =
              item.kind === "full_paper"
                ? "Full Paper"
                : item.kind === "question_short"
                  ? item.questionNumber
                    ? `${item.questionNumber} Short`
                    : "Question Short"
                  : "Lesson";

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden flex flex-col shadow-lg shadow-slate-950/40"
              >
                {/* Thumbnail or Video Player */}
                <div className="relative aspect-video bg-slate-950 flex items-center justify-center overflow-hidden">
                  {isPlaying && streamUrl ? (
                    <video
                      src={streamUrl}
                      poster={thumbUrl || undefined}
                      controls
                      autoPlay
                      playsInline
                      className="w-full h-full object-contain bg-black"
                    />
                  ) : (
                    <>
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-slate-600 gap-1.5">
                          <Film className="w-8 h-8" />
                          <span className="text-[11px]">MP4 Video</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleStartPlay(item)}
                        className="absolute inset-0 bg-slate-950/35 hover:bg-slate-950/20 flex items-center justify-center transition group"
                      >
                        <span className="w-12 h-12 rounded-full bg-indigo-600/95 group-hover:scale-105 text-white flex items-center justify-center shadow-xl transition">
                          {isBusy ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <Play className="w-5 h-5 ml-0.5" />
                          )}
                        </span>
                      </button>

                      {/* Overlay badges */}
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                            item.kind === "question_short"
                              ? "bg-emerald-500 text-slate-950"
                              : item.kind === "full_paper"
                                ? "bg-indigo-600 text-white"
                                : "bg-slate-800/90 text-slate-200"
                          }`}
                        >
                          {item.kind === "question_short" ? (
                            <Scissors className="w-2.5 h-2.5" />
                          ) : (
                            <Layers className="w-2.5 h-2.5" />
                          )}
                          {kindLabel}
                        </span>
                        <span className="rounded-md bg-slate-950/85 border border-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {item.aspectRatio}
                        </span>
                        {localSaved && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                            <HardDrive className="w-2.5 h-2.5" />
                            Local
                          </span>
                        )}
                      </div>

                      <span className="absolute bottom-2 right-2 rounded-md bg-slate-950/90 px-2 py-0.5 text-[11px] font-bold text-white">
                        {formatDuration(item.durationSec || item.renderDurationMs / 1000)}
                      </span>
                    </>
                  )}
                </div>

                {/* Card Body */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    {editingId === item.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveRename(item.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 rounded-lg border border-indigo-500 bg-slate-950 px-2.5 py-1 text-xs text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveRename(item.id)}
                          className="p-1.5 rounded-lg bg-emerald-600 text-white"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-white leading-snug line-clamp-2">
                          {item.title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditingTitle(item.title);
                          }}
                          title="Rename"
                          className="p-1 text-slate-500 hover:text-indigo-300 shrink-0"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-400">
                      <span>{formatBytes(item.fileSizeBytes)}</span>
                      <span>•</span>
                      <span>{item.sceneCount} scene{item.sceneCount === 1 ? "" : "s"}</span>
                      <span>•</span>
                      <span>{new Date(item.savedAt).toLocaleDateString()}</span>
                    </div>

                    {item.campaignName && (
                      <p className="text-[11px] text-indigo-300 truncate">
                        Campaign: {item.campaignName}
                      </p>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => void handleDownloadMp4(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1.5 text-[11px] font-semibold text-white transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download MP4
                    </button>

                    {!localSaved && item.hasThumbnail && (
                      <button
                        type="button"
                        onClick={() => handleDownloadThumbnail(item)}
                        title="Download Branded Thumbnail JPG"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-200"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-pink-400" />
                        Thumb
                      </button>
                    )}

                    {item.chaptersText && (
                      <button
                        type="button"
                        onClick={() => handleCopyChapters(item)}
                        title="Copy YouTube Chapters"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-2 py-1.5 text-[11px] font-medium text-slate-200"
                      >
                        {copiedChaptersId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                      </button>
                    )}

                    {onOpenInVideoEditor && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleOpenEditor(item)}
                        title="Edit in AI Video Editor"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-2 py-1.5 text-[11px] font-medium text-slate-200 disabled:opacity-40"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteOne(item.id)}
                      title="Delete permanently from Dokploy DB"
                      className="inline-flex items-center rounded-lg border border-slate-700 hover:border-rose-500/40 bg-slate-900 px-2 py-1.5 text-slate-400 hover:text-rose-400 disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
