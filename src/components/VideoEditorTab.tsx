import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  FolderOpen,
  Loader2,
  RotateCcw,
  Scissors,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import type { SavedVideoItem, VideoEditPlan } from "../types";

interface VideoEditorTabProps {
  backendUrl: string;
  hasLatestRenderedVideo: boolean;
  latestRenderTitle: string;
  savedVideos: SavedVideoItem[];
  onLoadLatestRenderBlob: () => Blob | null;
  onLoadSavedVideoBlob: (id: string) => Promise<Blob | null>;
  onSaveEditedVideo: (title: string, blob: Blob, durationSec: number) => Promise<void>;
  onOpenBackendSetup: () => void;
}

const DEFAULT_EDIT_PLAN: VideoEditPlan = {
  trimStart: 0,
  trimEnd: null,
  speed: 1,
  volume: 1,
  brightness: 0,
  contrast: 1,
  saturation: 1,
  titleText: "",
  titlePosition: "top",
  subtitleText: "",
  burnCaptions: false,
  fadeInSec: 0,
  fadeOutSec: 0,
  aspectCrop: "original",
  editSummary: "Original video (no edits applied yet).",
};

const QUICK_VIDEO_PROMPTS = [
  "Speed up 1.25x and boost volume slightly",
  "Crop to 9:16 vertical Shorts format",
  "Add smooth 1s fade in and fade out",
  "Make it brighter and more vibrant",
  "Add top title banner 'Step-by-Step Solution'",
  "Turn captions ON",
  "Reset all edits",
];

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read video file."));
    reader.readAsDataURL(blob);
  });
}

export function VideoEditorTab({
  backendUrl,
  hasLatestRenderedVideo,
  latestRenderTitle,
  savedVideos,
  onLoadLatestRenderBlob,
  onLoadSavedVideoBlob,
  onSaveEditedVideo,
  onOpenBackendSetup,
}: VideoEditorTabProps) {
  const [sourceBlob, setSourceBlob] = useState<Blob | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string>("");
  const [videoDuration, setVideoDuration] = useState<number>(0);

  const [editPlan, setEditPlan] = useState<VideoEditPlan>(DEFAULT_EDIT_PLAN);
  const [promptInput, setPromptInput] = useState("");
  const [isPlanning, setIsPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportedSizeBytes, setExportedSizeBytes] = useState<number>(0);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
    };
  }, [sourceUrl, exportedUrl]);

  // Apply live preview playbackRate & volume whenever editPlan updates
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.playbackRate = Math.max(0.5, Math.min(2.0, editPlan.speed));
    vid.volume = Math.max(0, Math.min(1, editPlan.volume));
    vid.muted = editPlan.volume === 0;
  }, [editPlan.speed, editPlan.volume]);

  const loadSourceBlob = (blob: Blob, name: string) => {
    if (blob.size > 45 * 1024 * 1024) {
      setExportError("Video is larger than 45 MB. Please upload a shorter or 480p/720p MP4 clip.");
      return;
    }
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    if (exportedUrl) {
      URL.revokeObjectURL(exportedUrl);
      setExportedUrl(null);
    }
    const url = URL.createObjectURL(blob);
    setSourceBlob(blob);
    setSourceUrl(url);
    setSourceName(name);
    setEditPlan(DEFAULT_EDIT_PLAN);
    setPlanError(null);
    setExportError(null);
    setSavedNotice(null);
  };

  const handleFileUpload = (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) {
      setPlanError("Please select an MP4, WebM, or MOV video file.");
      return;
    }
    loadSourceBlob(file, file.name);
  };

  const handleImportLatestRender = () => {
    const blob = onLoadLatestRenderBlob();
    if (!blob) return;
    loadSourceBlob(blob, latestRenderTitle || "Latest Rendered Video.mp4");
  };

  const handleImportSavedVideo = async (id: string) => {
    const found = savedVideos.find((v) => v.id === id);
    if (!found) return;
    const blob = await onLoadSavedVideoBlob(id);
    if (!blob) {
      setPlanError("Could not load that saved video from browser storage.");
      return;
    }
    loadSourceBlob(blob, `${found.title}.mp4`);
  };

  const handleApplyPrompt = async (customPrompt?: string) => {
    const instruction = (customPrompt ?? promptInput).trim();
    if (!instruction || !sourceBlob || isPlanning) return;

    setIsPlanning(true);
    setPlanError(null);

    try {
      const resp = await fetch("/api/plan-video-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction,
          video_duration_sec: videoDuration || 30,
          video_name: sourceName,
          current_plan: {
            trim_start: editPlan.trimStart,
            trim_end: editPlan.trimEnd,
            speed: editPlan.speed,
            volume: editPlan.volume,
            brightness: editPlan.brightness,
            contrast: editPlan.contrast,
            saturation: editPlan.saturation,
            title_text: editPlan.titleText,
            title_position: editPlan.titlePosition,
            subtitle_text: editPlan.subtitleText,
            burn_captions: editPlan.burnCaptions,
            fade_in_sec: editPlan.fadeInSec,
            fade_out_sec: editPlan.fadeOutSec,
            aspect_crop: editPlan.aspectCrop,
          },
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.plan) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `AI Edit Planner failed with HTTP ${resp.status}.`
        );
      }
      const nextPlan = data.plan as VideoEditPlan;
      setEditPlan(nextPlan);
      if (!customPrompt) setPromptInput("");
      if (videoRef.current && nextPlan.trimStart > 0) {
        videoRef.current.currentTime = nextPlan.trimStart;
      }
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : "Could not generate edit plan.");
    } finally {
      setIsPlanning(false);
    }
  };

  const handleExportMp4 = async () => {
    if (!sourceBlob || isExporting) return;
    const base = backendUrl.trim().replace(/\/+$/, "");
    if (!base) {
      setExportError("Set your Backend API URL in the left panel before exporting edited MP4s.");
      return;
    }

    setIsExporting(true);
    setExportError(null);
    setSavedNotice(null);
    setExportStatus("Encoding video for FFmpeg renderer...");

    try {
      const videoBase64 = await blobToBase64(sourceBlob);
      const payload = {
        video_base64: videoBase64,
        trim_start: editPlan.trimStart,
        trim_end: editPlan.trimEnd,
        speed: editPlan.speed,
        volume: editPlan.volume,
        brightness: editPlan.brightness,
        contrast: editPlan.contrast,
        saturation: editPlan.saturation,
        title_text: editPlan.titleText,
        title_position: editPlan.titlePosition,
        subtitle_text: editPlan.subtitleText,
        burn_captions: editPlan.burnCaptions,
        fade_in_sec: editPlan.fadeInSec,
        fade_out_sec: editPlan.fadeOutSec,
        aspect_crop: editPlan.aspectCrop,
      };

      setExportStatus("Running FFmpeg edits on renderer...");
      let outBlob: Blob | null = null;
      let outDurSec = videoDuration || 15;

      // Try timeout-proof async job endpoint first
      const jobResp = await fetch(`${base}/jobs/edit-video`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (jobResp.ok) {
        const jobData = await jobResp.json().catch(() => ({}));
        const jobId = String(jobData?.job_id ?? "");
        if (!jobId) throw new Error("Renderer did not return a job ID.");

        // Poll until done
        for (let attempt = 0; attempt < 180; attempt++) {
          await new Promise((r) => window.setTimeout(r, 2000));
          const poll = await fetch(`${base}/jobs/${encodeURIComponent(jobId)}`);
          const status = await poll.json().catch(() => ({}));
          if (status?.status === "done" && status?.clip_id) {
            outDurSec = Number(status.duration_sec) || outDurSec;
            setExportStatus("Downloading edited MP4...");
            const dl = await fetch(`${base}/clips/${encodeURIComponent(String(status.clip_id))}`);
            if (!dl.ok) throw new Error(`Failed to download edited clip (HTTP ${dl.status}).`);
            outBlob = await dl.blob();
            break;
          }
          if (status?.status === "error") {
            throw new Error(String(status.error || "FFmpeg edit job failed."));
          }
        }
      } else if (jobResp.status === 404) {
        throw new Error(
          `Your renderer at ${base} needs to be redeployed to v3.5.0 to enable server-side MP4 export (/jobs/edit-video). Push to GitHub and click Redeploy on your renderer in Dokploy.`
        );
      } else {
        const errData = await jobResp.json().catch(() => ({}));
        throw new Error(
          String(errData?.detail || errData?.error || `Export failed with HTTP ${jobResp.status}.`)
        );
      }

      if (!outBlob || outBlob.size === 0) {
        throw new Error("Renderer returned an empty edited MP4.");
      }

      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      const nextUrl = URL.createObjectURL(outBlob);
      setExportedUrl(nextUrl);
      setExportedSizeBytes(outBlob.size);

      const cleanTitle = `${sourceName.replace(/\.[^.]+$/, "")} (AI Edited)`;
      try {
        await onSaveEditedVideo(cleanTitle, outBlob, outDurSec);
        setSavedNotice("Exported MP4 automatically saved to your Saved Videos tab!");
      } catch {
        // Non-fatal
      }
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Could not export edited MP4.");
    } finally {
      setIsExporting(false);
      setExportStatus("");
    }
  };

  const liveCssFilter = `brightness(${(1 + editPlan.brightness).toFixed(2)}) contrast(${editPlan.contrast.toFixed(2)}) saturate(${editPlan.saturation.toFixed(2)})`;

  return (
    <div className="p-5 sm:p-6 space-y-6 max-w-5xl w-full">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Scissors className="w-5 h-5 text-[#FF6B00]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-white">AI Prompt MP4 Video Editor</h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
            Upload any MP4 video (or import from your Rendered / Saved Videos) and edit it by typing
            a prompt — trim, change speed, boost audio, crop to 9:16 Shorts, add title banners, or
            burn captions on or off with instant live preview and FFmpeg MP4 export.
          </p>
        </div>

        {sourceBlob && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load Another Video</span>
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        className="hidden"
        onChange={(e) => {
          handleFileUpload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* Video Picker Zone (when no video loaded yet) */}
      {!sourceBlob && (
        <section className="rounded-xl border border-slate-800/90 bg-[#0E1420] p-6 space-y-5">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl border-2 border-dashed border-slate-700/90 hover:border-[#FF6B00]/70 bg-[#090D14] p-8 sm:p-10 text-center transition-colors cursor-pointer space-y-3"
          >
            <div className="w-12 h-12 rounded-xl bg-slate-800/90 border border-slate-700/80 flex items-center justify-center mx-auto">
              <Film className="w-6 h-6 text-[#FF6B00]" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">
                Click to upload an MP4, WebM, or MOV video (up to 45 MB)
              </p>
              <p className="text-xs text-slate-400">
                Or import one of your ManimStudio rendered videos below in 1 click.
              </p>
            </div>
            <div>
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C]">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Choose Video File
              </span>
            </div>
          </div>

          {(hasLatestRenderedVideo || savedVideos.length > 0) && (
            <div className="space-y-3 pt-2 border-t border-slate-800/80">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Or Import From Your Studio Videos
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                {hasLatestRenderedVideo && (
                  <button
                    type="button"
                    onClick={handleImportLatestRender}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-[#FF6B00]/50 transition-colors cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5 text-[#FF6B00]" />
                    <span>Import Latest Render ({latestRenderTitle || "Current Video"})</span>
                  </button>
                )}

                {savedVideos.length > 0 && (
                  <div className="inline-flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) void handleImportSavedVideo(e.target.value);
                      }}
                      className="rounded-lg bg-[#090D14] border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-[#FF6B00] cursor-pointer"
                    >
                      <option value="" disabled>
                        Pick from Saved Videos ({savedVideos.length})...
                      </option>
                      {savedVideos.map((v) => (
                        <option key={v.id} value={v.id} className="bg-[#0E1420] text-slate-100">
                          {v.title} ({v.aspectRatio})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main Editor Workspace when video is loaded */}
      {sourceBlob && sourceUrl && (
        <div className="space-y-5">
          {/* AI Prompt Bar */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0E1420] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-[#FF6B00]" aria-hidden="true" />
                <span className="text-sm font-semibold text-white">
                  Tell AI How to Edit This Video
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditPlan(DEFAULT_EDIT_PLAN)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Edits</span>
              </button>
            </div>

            <div className="flex items-stretch gap-2">
              <input
                type="text"
                value={promptInput}
                disabled={isPlanning || isExporting}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleApplyPrompt();
                  }
                }}
                placeholder="e.g. 'Trim from 0:03 to 0:25, speed up 1.2x, add top title Chapter 1, boost audio, and burn captions'"
                className="min-w-0 flex-1 rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00]"
              />
              <button
                type="button"
                disabled={isPlanning || isExporting || !promptInput.trim()}
                onClick={() => void handleApplyPrompt()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPlanning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Planning...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Apply AI Edit</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_VIDEO_PROMPTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isPlanning || isExporting}
                  onClick={() => void handleApplyPrompt(chip)}
                  className="px-2 py-1 rounded-md text-[11px] text-slate-300 hover:text-white bg-[#090D14] hover:bg-slate-800 border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>

            {editPlan.editSummary && (
              <div className="rounded-lg bg-[#090D14] border border-slate-800/90 px-3 py-2 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{editPlan.editSummary}</span>
              </div>
            )}

            {planError && (
              <p role="alert" className="text-xs text-red-400">
                {planError}
              </p>
            )}
          </section>

          {/* Live Preview + Structured Fine-Tune Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-5">
            {/* Live Preview Stage */}
            <section className="rounded-xl border border-slate-800/90 bg-[#0E1420] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-semibold text-slate-200 truncate">{sourceName}</span>
                <span className="tabular-nums shrink-0">
                  {formatSec(editPlan.trimStart)} →{" "}
                  {formatSec(editPlan.trimEnd ?? videoDuration)} · {editPlan.speed}x
                </span>
              </div>

              <div className="relative rounded-lg overflow-hidden bg-black border border-slate-800 flex items-center justify-center min-h-[260px]">
                <video
                  ref={videoRef}
                  src={sourceUrl}
                  controls
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      setVideoDuration(dur);
                    }
                  }}
                  onTimeUpdate={(e) => {
                    const vid = e.currentTarget;
                    const endBound = editPlan.trimEnd;
                    if (endBound !== null && vid.currentTime >= endBound) {
                      vid.pause();
                      vid.currentTime = editPlan.trimStart;
                    }
                  }}
                  style={{ filter: liveCssFilter }}
                  className="w-full max-h-[380px] object-contain"
                />

                {/* Live Title Banner Preview */}
                {editPlan.titleText.trim() && (
                  <div
                    className={`pointer-events-none absolute inset-x-4 flex justify-center ${
                      editPlan.titlePosition === "top"
                        ? "top-4"
                        : editPlan.titlePosition === "center"
                          ? "top-1/2 -translate-y-1/2"
                          : "bottom-12"
                    }`}
                  >
                    <span className="px-3.5 py-1.5 rounded bg-black/70 text-white text-sm font-semibold shadow-md">
                      {editPlan.titleText}
                    </span>
                  </div>
                )}

                {/* Live Caption Preview */}
                {editPlan.burnCaptions && editPlan.subtitleText.trim() && (
                  <div className="pointer-events-none absolute inset-x-6 bottom-12 flex justify-center">
                    <span className="px-3 py-1 rounded bg-black/80 text-white text-xs text-center line-clamp-2">
                      {editPlan.subtitleText.slice(0, 110)}
                    </span>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-500">
                Live preview reflects speed, trim range, color adjustments, title banner, and
                captions. Click <strong>Export Edited MP4</strong> to burn all edits permanently
                with FFmpeg.
              </p>
            </section>

            {/* Editable Edit Plan Controls */}
            <section className="rounded-xl border border-slate-800/90 bg-[#0E1420] p-4 space-y-3.5 text-xs">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Active Edit Plan (Fine-Tune Anytime)
              </h3>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-slate-400">Trim Start (sec)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={editPlan.trimStart}
                    onChange={(e) =>
                      setEditPlan((p) => ({ ...p, trimStart: Math.max(0, Number(e.target.value) || 0) }))
                    }
                    className="w-full rounded-md bg-[#090D14] border border-slate-800 px-2.5 py-1.5 text-slate-100 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Trim End (sec, blank = full)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={editPlan.trimEnd ?? ""}
                    placeholder={videoDuration ? videoDuration.toFixed(1) : "End"}
                    onChange={(e) =>
                      setEditPlan((p) => ({
                        ...p,
                        trimEnd: e.target.value === "" ? null : Math.max(0, Number(e.target.value)),
                      }))
                    }
                    className="w-full rounded-md bg-[#090D14] border border-slate-800 px-2.5 py-1.5 text-slate-100 tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-400">Speed ({editPlan.speed}x)</span>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={editPlan.speed}
                    onChange={(e) => setEditPlan((p) => ({ ...p, speed: Number(e.target.value) }))}
                    className="w-full accent-[#FF6B00]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Volume ({Math.round(editPlan.volume * 100)}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={2.5}
                    step={0.1}
                    value={editPlan.volume}
                    onChange={(e) => setEditPlan((p) => ({ ...p, volume: Number(e.target.value) }))}
                    className="w-full accent-[#FF6B00]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Crop Ratio</span>
                  <select
                    value={editPlan.aspectCrop}
                    onChange={(e) =>
                      setEditPlan((p) => ({
                        ...p,
                        aspectCrop: e.target.value as VideoEditPlan["aspectCrop"],
                      }))
                    }
                    className="w-full rounded-md bg-[#090D14] border border-slate-800 px-2 py-1 text-slate-100"
                  >
                    <option value="original">Original</option>
                    <option value="16:9">16:9</option>
                    <option value="9:16">9:16</option>
                    <option value="1:1">1:1</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-400">Brightness</span>
                  <input
                    type="range"
                    min={-0.35}
                    max={0.35}
                    step={0.05}
                    value={editPlan.brightness}
                    onChange={(e) =>
                      setEditPlan((p) => ({ ...p, brightness: Number(e.target.value) }))
                    }
                    className="w-full accent-[#FF6B00]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Contrast</span>
                  <input
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    value={editPlan.contrast}
                    onChange={(e) => setEditPlan((p) => ({ ...p, contrast: Number(e.target.value) }))}
                    className="w-full accent-[#FF6B00]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Saturation</span>
                  <input
                    type="range"
                    min={0}
                    max={2.0}
                    step={0.1}
                    value={editPlan.saturation}
                    onChange={(e) =>
                      setEditPlan((p) => ({ ...p, saturation: Number(e.target.value) }))
                    }
                    className="w-full accent-[#FF6B00]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-2">
                <label className="space-y-1">
                  <span className="text-slate-400">Title Banner Overlay</span>
                  <input
                    type="text"
                    value={editPlan.titleText}
                    maxLength={90}
                    placeholder="Optional overlay heading..."
                    onChange={(e) => setEditPlan((p) => ({ ...p, titleText: e.target.value }))}
                    className="w-full rounded-md bg-[#090D14] border border-slate-800 px-2.5 py-1.5 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Position</span>
                  <select
                    value={editPlan.titlePosition}
                    onChange={(e) =>
                      setEditPlan((p) => ({
                        ...p,
                        titlePosition: e.target.value as VideoEditPlan["titlePosition"],
                      }))
                    }
                    className="w-full rounded-md bg-[#090D14] border border-slate-800 px-2 py-1.5 text-slate-100"
                  >
                    <option value="top">Top</option>
                    <option value="center">Center</option>
                    <option value="bottom">Bottom</option>
                  </select>
                </label>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-medium text-slate-200">Burn Captions Into Exported MP4</span>
                  <input
                    type="checkbox"
                    checked={editPlan.burnCaptions}
                    onChange={(e) =>
                      setEditPlan((p) => ({ ...p, burnCaptions: e.target.checked }))
                    }
                    className="rounded border-slate-700 accent-[#FF6B00] cursor-pointer"
                  />
                </label>
                {editPlan.burnCaptions && (
                  <textarea
                    rows={2}
                    value={editPlan.subtitleText}
                    onChange={(e) => setEditPlan((p) => ({ ...p, subtitleText: e.target.value }))}
                    placeholder="Paste caption text to auto-pace and burn onto the video..."
                    className="w-full rounded-md bg-[#090D14] border border-slate-800 px-2.5 py-1.5 text-slate-100 resize-y"
                  />
                )}
              </div>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExportMp4()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{exportStatus || "Exporting Edited MP4..."}</span>
                  </>
                ) : (
                  <>
                    <Film className="w-4 h-4" />
                    <span>Export Edited MP4 (FFmpeg)</span>
                  </>
                )}
              </button>
            </section>
          </div>

          {exportError && (
            <div
              role="alert"
              className="rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-3 text-xs text-red-200 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{exportError}</p>
              </div>
              <button
                type="button"
                onClick={onOpenBackendSetup}
                className="text-xs font-semibold text-[#FF6B00] hover:underline shrink-0 cursor-pointer"
              >
                Backend Setup
              </button>
            </div>
          )}

          {/* Exported Result Player */}
          {exportedUrl && (
            <section className="rounded-xl border border-emerald-800/70 bg-emerald-950/20 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span className="text-sm font-semibold">
                    Edited MP4 Ready ({(exportedSizeBytes / (1024 * 1024)).toFixed(2)} MB)
                  </span>
                </div>
                <a
                  href={exportedUrl}
                  download={`${sourceName.replace(/\.[^.]+$/, "") || "manimstudio"}-edited.mp4`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Edited MP4</span>
                </a>
              </div>
              {savedNotice && <p className="text-xs text-emerald-200/90">{savedNotice}</p>}
              <video
                src={exportedUrl}
                controls
                className="w-full max-h-[380px] rounded-lg bg-black border border-slate-800"
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
