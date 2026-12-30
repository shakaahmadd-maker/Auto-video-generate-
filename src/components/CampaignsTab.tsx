import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import {
  PLATFORM_EXPORT_OPTIONS,
  type BrandSettings,
  type CampaignPaperItem,
  type CampaignRecord,
  type CampaignRunProgress,
  type PaperSolverEngine,
  type PlatformExportKey,
  type ThumbnailStyle,
} from "../types";
import { getDokployBrandLogoUrl } from "../utils/dokployDb";

interface CampaignsTabProps {
  backendUrl: string;
  backendConnected: boolean;
  brandSettings: BrandSettings;
  brandSaving: boolean;
  brandError: string | null;
  onSaveBrand: (payload: {
    channelName: string;
    badgeText: string;
    accentColor: string;
    thumbnailStyle: ThumbnailStyle;
  }) => Promise<void>;
  onUploadLogo: (dataUrl: string) => Promise<void>;
  onDeleteLogo: () => Promise<void>;
  campaignName: string;
  onChangeCampaignName: (name: string) => void;
  paperQueue: CampaignPaperItem[];
  onAddPapers: (files: FileList | File[]) => void;
  onRemovePaper: (paperId: string) => void;
  onClearPapers: () => void;
  onRetryFailedPapers: () => void;
  selectedPlatforms: PlatformExportKey[];
  onTogglePlatform: (key: PlatformExportKey) => void;
  solverEngine: PaperSolverEngine;
  onChangeSolverEngine: (engine: PaperSolverEngine) => void;
  explainQuestionFirst: boolean;
  onToggleExplainQuestionFirst: (val: boolean) => void;
  autoThumbnail: boolean;
  onToggleAutoThumbnail: (val: boolean) => void;
  activeVoiceSummary: string;
  runProgress: CampaignRunProgress;
  onStartCampaign: () => void;
  onPauseResumeCampaign: () => void;
  onStopCampaign: () => void;
  campaignHistory: CampaignRecord[];
  onDeleteCampaignRecord: (campaignId: string) => Promise<void>;
  onOpenSavedVideosForCampaign: (campaignId?: string) => void;
  onOpenBackendSetup: () => void;
}

const ACCENT_SWATCHES = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#0ea5e9",
  "#ec4899",
  "#8b5cf6",
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const CampaignsTab: React.FC<CampaignsTabProps> = ({
  backendUrl,
  backendConnected,
  brandSettings,
  brandSaving,
  brandError,
  onSaveBrand,
  onUploadLogo,
  onDeleteLogo,
  campaignName,
  onChangeCampaignName,
  paperQueue,
  onAddPapers,
  onRemovePaper,
  onClearPapers,
  onRetryFailedPapers,
  selectedPlatforms,
  onTogglePlatform,
  solverEngine,
  onChangeSolverEngine,
  explainQuestionFirst,
  onToggleExplainQuestionFirst,
  autoThumbnail,
  onToggleAutoThumbnail,
  activeVoiceSummary,
  runProgress,
  onStartCampaign,
  onPauseResumeCampaign,
  onStopCampaign,
  campaignHistory,
  onDeleteCampaignRecord,
  onOpenSavedVideosForCampaign,
  onOpenBackendSetup,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [channelName, setChannelName] = useState(brandSettings.channelName);
  const [badgeText, setBadgeText] = useState(brandSettings.badgeText);
  const [accentColor, setAccentColor] = useState(brandSettings.accentColor);
  const [thumbnailStyle, setThumbnailStyle] = useState<ThumbnailStyle>(brandSettings.thumbnailStyle);
  const [logoUploadError, setLogoUploadError] = useState<string | null>(null);
  const [localLogoPreview, setLocalLogoPreview] = useState<string | null>(null);
  const [savedBrandToast, setSavedBrandToast] = useState(false);

  useEffect(() => {
    setChannelName(brandSettings.channelName);
    setBadgeText(brandSettings.badgeText);
    setAccentColor(brandSettings.accentColor);
    setThumbnailStyle(brandSettings.thumbnailStyle);
  }, [
    brandSettings.channelName,
    brandSettings.badgeText,
    brandSettings.accentColor,
    brandSettings.thumbnailStyle,
  ]);

  const logoSrc =
    localLogoPreview ||
    (brandSettings.hasLogo && backendConnected
      ? getDokployBrandLogoUrl(backendUrl, brandSettings.updatedAt)
      : "");

  const fullOptions = PLATFORM_EXPORT_OPTIONS.filter((o) => o.kind === "full_paper");
  const shortOptions = PLATFORM_EXPORT_OPTIONS.filter((o) => o.kind === "question_short");
  const failedCount = paperQueue.filter((p) => p.status === "error").length;

  const handleLogoFileSelected = (file: File | undefined) => {
    if (!file) return;
    setLogoUploadError(null);
    if (!/^image\/(png|jpeg|jpg|webp|svg\+xml)$/.test(file.type)) {
      setLogoUploadError("Please choose a PNG, JPG, WebP, or SVG logo image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoUploadError("Logo must be under 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      setLocalLogoPreview(dataUrl);
      try {
        await onUploadLogo(dataUrl);
      } catch (err) {
        setLogoUploadError(err instanceof Error ? err.message : "Failed to upload logo.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleBrandSaveClick = async () => {
    setSavedBrandToast(false);
    await onSaveBrand({
      channelName: channelName.trim() || "ManimStudio Academy",
      badgeText: badgeText.trim() || "STEP-BY-STEP SOLVED",
      accentColor,
      thumbnailStyle,
    });
    setSavedBrandToast(true);
    setTimeout(() => setSavedBrandToast(false), 2400);
  };

  const previewBgStyle: React.CSSProperties =
    thumbnailStyle === "clean_exam"
      ? { background: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)", color: "#0f172a" }
      : thumbnailStyle === "dark_studio"
        ? {
            background: `radial-gradient(circle at 20% 20%, ${accentColor}44 0%, #090d16 60%, #020617 100%)`,
            color: "#f8fafc",
          }
        : {
            background: `linear-gradient(135deg, #0b1120 0%, #111827 52%, ${accentColor}55 100%)`,
            color: "#ffffff",
          };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Rocket className="w-5 h-5 text-indigo-400" />
              Automated Multi-Paper Campaigns & Multi-Platform Exporter
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              <Database className="w-3 h-3" />
              Saved to Dokploy Database (No Browser Storage)
            </span>
          </div>
          <p className="text-xs text-slate-400 max-w-3xl">
            Add as many exam PDFs or images as you want. Each paper is solved & voiced once, then automatically exported as{" "}
            <span className="text-slate-200 font-medium">full lengthy videos</span> AND{" "}
            <span className="text-slate-200 font-medium">individual short videos for every question</span> with your channel logo and auto-embedded thumbnails.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenSavedVideosForCampaign()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 transition"
          >
            <FolderOpen className="w-3.5 h-3.5 text-indigo-400" />
            Open Dokploy Library
          </button>
        </div>
      </div>

      {!backendConnected && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Dokploy Renderer & SQLite Database Not Connected</p>
              <p className="text-amber-200/80 mt-0.5">
                Connect or deploy your Dokploy v5.0.0 renderer to permanently store your channel logo, generated videos, and thumbnails in the Dokploy database.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBackendSetup}
            className="shrink-0 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs px-3 py-1.5 transition"
          >
            Open Backend Setup
          </button>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Multi-Paper Queue + Multi-Platform Selector + Runner */}
        <div className="xl:col-span-7 space-y-5">
          {/* 1. Campaign Info & Unlimited Papers Dropzone */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-400" />
                  1. Campaign Papers Queue ({paperQueue.length})
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Add unlimited PDF or image exam papers — processed automatically one by one without exhausting memory.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {failedCount > 0 && !runProgress.active && (
                  <button
                    type="button"
                    onClick={onRetryFailedPapers}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Retry Failed ({failedCount})
                  </button>
                )}
                {paperQueue.length > 0 && !runProgress.active && (
                  <button
                    type="button"
                    onClick={onClearPapers}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:text-rose-300 hover:border-rose-500/40"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Campaign Name
              </label>
              <input
                type="text"
                value={campaignName}
                disabled={runProgress.active}
                onChange={(e) => onChangeCampaignName(e.target.value)}
                placeholder="e.g., Cambridge O-Level Math Past Papers 2024-2025"
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
              />
            </div>

            {/* Multi-file dropzone */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!runProgress.active && e.dataTransfer.files?.length) {
                  onAddPapers(e.dataTransfer.files);
                }
              }}
              className="rounded-xl border-2 border-dashed border-slate-700/90 hover:border-indigo-500/60 bg-slate-950/50 p-5 text-center transition"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    onAddPapers(e.target.files);
                    e.target.value = "";
                  }
                }}
              />
              <Upload className="w-7 h-7 text-indigo-400 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-200">
                Drop as many exam PDFs or images as you want here
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Supports multi-page PDFs and PNG/JPG worksheets. You can add batches multiple times.
              </p>
              <button
                type="button"
                disabled={runProgress.active}
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-3.5 py-1.5 text-xs font-semibold text-white transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Exam Papers
              </button>
            </div>

            {/* Paper Queue List */}
            {paperQueue.length > 0 && (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {paperQueue.map((paper, idx) => {
                  const statusTone =
                    paper.status === "done"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : paper.status === "error"
                        ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                        : paper.status === "queued"
                          ? "border-slate-700 bg-slate-800/80 text-slate-300"
                          : "border-indigo-500/40 bg-indigo-500/15 text-indigo-300";

                  return (
                    <div
                      key={paper.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-slate-500">#{idx + 1}</span>
                          <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                          <span className="text-xs font-semibold text-slate-100 truncate">
                            {paper.name}
                          </span>
                          <span className="text-[10px] text-slate-500 shrink-0">
                            ({formatBytes(paper.sizeBytes)})
                          </span>
                        </div>
                        {paper.progressText && (
                          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                            {paper.progressText}
                          </p>
                        )}
                        {paper.error && (
                          <p className="text-[11px] text-rose-400 mt-0.5 line-clamp-2">
                            {paper.error}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {typeof paper.generatedVideosCount === "number" && paper.generatedVideosCount > 0 && (
                          <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-md px-2 py-0.5">
                            {paper.generatedVideosCount} videos
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusTone}`}
                        >
                          {(paper.status === "parsing" ||
                            paper.status === "solving" ||
                            paper.status === "rendering") && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          {paper.status === "done" && <CheckCircle2 className="w-3 h-3" />}
                          {paper.status}
                        </span>
                        {!runProgress.active && (
                          <button
                            type="button"
                            onClick={() => onRemovePaper(paper.id)}
                            title="Remove paper"
                            className="p-1 text-slate-500 hover:text-rose-400 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Multi-Platform Output Formats */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Film className="w-4 h-4 text-emerald-400" />
                2. Multi-Platform Video Exports (Full Lengthy + Per-Question Shorts)
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Every question is solved & voiced ONCE, then exported across all selected platform formats automatically.
              </p>
            </div>

            {/* Full Lengthy Paper Videos */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5" />
                Full Lengthy Paper Videos (All Questions Stitched + Chapters)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {fullOptions.map((opt) => {
                  const checked = selectedPlatforms.includes(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={runProgress.active}
                      onClick={() => onTogglePlatform(opt.key)}
                      className={`text-left rounded-xl border p-3 transition ${
                        checked
                          ? "border-indigo-500 bg-indigo-500/15 text-white"
                          : "border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700"
                      } disabled:opacity-60`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{opt.shortLabel}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            checked
                              ? "bg-indigo-500 text-white"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {opt.aspectRatio}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1.5 leading-relaxed">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Per-Question Extracted Short Videos */}
            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5" />
                Extract Short Video for EACH Question Automatically
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {shortOptions.map((opt) => {
                  const checked = selectedPlatforms.includes(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={runProgress.active}
                      onClick={() => onTogglePlatform(opt.key)}
                      className={`text-left rounded-xl border p-3 transition ${
                        checked
                          ? "border-emerald-500 bg-emerald-500/15 text-white"
                          : "border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700"
                      } disabled:opacity-60`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{opt.shortLabel}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            checked
                              ? "bg-emerald-500 text-slate-950"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {opt.aspectRatio}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1.5 leading-relaxed">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Engine & Thumbnail Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Visual Solution Engine
                </label>
                <select
                  value={solverEngine}
                  disabled={runProgress.active}
                  onChange={(e) => onChangeSolverEngine(e.target.value as PaperSolverEngine)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="direct_pdf">Direct on Original Exam PDF (Recommended)</option>
                  <option value="paper_html">Real Handwriting Notebook Paper</option>
                  <option value="manim">Classic Manim Writing Pen</option>
                </select>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={explainQuestionFirst}
                    disabled={runProgress.active}
                    onChange={(e) => onToggleExplainQuestionFirst(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
                  />
                  <span>Explain question + yellow highlighter intro first</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoThumbnail}
                    disabled={runProgress.active}
                    onChange={(e) => onToggleAutoThumbnail(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
                  />
                  <span>Auto-generate & embed branded thumbnail in every MP4</span>
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3.5 py-2.5 flex items-center justify-between gap-3 text-[11px] text-slate-400">
              <span>
                Active Tutor Voice: <strong className="text-slate-200">{activeVoiceSummary}</strong>
              </span>
              <span className="text-indigo-300 font-medium">
                {selectedPlatforms.length} format{selectedPlatforms.length === 1 ? "" : "s"} active
              </span>
            </div>

            {/* Live Progress or Start Button */}
            {runProgress.active ? (
              <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-200">
                    {runProgress.paused ? (
                      <Pause className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                    )}
                    <span>
                      {runProgress.paused ? "Campaign Paused" : "Campaign Running"} — Paper{" "}
                      {runProgress.paperIndex + 1} / {runProgress.totalPapers}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-emerald-300">
                    {runProgress.videosSaved} videos saved to Dokploy DB
                  </span>
                </div>
                <div className="text-xs text-slate-200 space-y-0.5">
                  <p className="font-semibold truncate">{runProgress.activePaperName}</p>
                  <p className="text-[11px] text-slate-300">{runProgress.statusMessage}</p>
                  {(runProgress.activeQuestionLabel || runProgress.activeFormatLabel) && (
                    <p className="text-[11px] text-indigo-300">
                      {[runProgress.activeQuestionLabel, runProgress.activeFormatLabel]
                        .filter(Boolean)
                        .join(" • ")}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onPauseResumeCampaign}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {runProgress.paused ? (
                      <>
                        <Play className="w-3.5 h-3.5 text-emerald-400" /> Resume
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5 text-amber-400" /> Pause
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onStopCampaign}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Square className="w-3.5 h-3.5" /> Stop Campaign
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={
                  !backendConnected ||
                  paperQueue.length === 0 ||
                  selectedPlatforms.length === 0
                }
                onClick={onStartCampaign}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-950/50 transition"
              >
                <Rocket className="w-4 h-4" />
                Start Automated Multi-Paper Campaign ({paperQueue.length} Paper
                {paperQueue.length === 1 ? "" : "s"} × {selectedPlatforms.length} Format
                {selectedPlatforms.length === 1 ? "" : "s"})
              </button>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols): Logo Branding Upload + Live Thumbnail Preview + Campaign History */}
        <div className="xl:col-span-5 space-y-5">
          {/* Channel Branding & Logo Upload */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Palette className="w-4 h-4 text-pink-400" />
                Channel Logo & Auto-Thumbnail Branding
              </h3>
              <span className="text-[10px] font-semibold uppercase text-slate-400">
                Stored in Dokploy DB
              </span>
            </div>

            {/* Logo Uploader */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-14 h-14 rounded-xl border border-slate-700 bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                  {logoSrc ? (
                    <img
                      src={logoSrc}
                      alt="Channel logo"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <ImageIcon className="w-6 h-6 text-slate-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Channel Logo</p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {brandSettings.hasLogo || localLogoPreview
                      ? "Logo active on every auto-generated thumbnail"
                      : "PNG, JPG, WebP, or SVG (transparent PNG best)"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    handleLogoFileSelected(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  disabled={!backendConnected || brandSaving}
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                >
                  <Upload className="w-3 h-3" />
                  Upload
                </button>
                {(brandSettings.hasLogo || localLogoPreview) && (
                  <button
                    type="button"
                    disabled={!backendConnected || brandSaving}
                    onClick={async () => {
                      setLocalLogoPreview(null);
                      await onDeleteLogo();
                    }}
                    className="inline-flex items-center rounded-lg border border-slate-700 hover:border-rose-500/40 bg-slate-800 p-1.5 text-slate-300 hover:text-rose-300"
                    title="Remove logo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {(logoUploadError || brandError) && (
              <p className="text-[11px] text-rose-400">{logoUploadError || brandError}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Channel / Academy Name
                </label>
                <input
                  type="text"
                  value={channelName}
                  onChange={(e) => setChannelName(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Thumbnail Badge Label
                </label>
                <input
                  type="text"
                  value={badgeText}
                  onChange={(e) => setBadgeText(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                  Brand Accent Color
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAccentColor(hex)}
                      style={{ backgroundColor: hex }}
                      className={`w-6 h-6 rounded-full border-2 transition ${
                        accentColor.toLowerCase() === hex.toLowerCase()
                          ? "border-white scale-110"
                          : "border-transparent opacity-80 hover:opacity-100"
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                  Thumbnail Style
                </label>
                <select
                  value={thumbnailStyle}
                  onChange={(e) => setThumbnailStyle(e.target.value as ThumbnailStyle)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="bold_youtube">Bold YouTube Studio</option>
                  <option value="clean_exam">Clean Light Exam Paper</option>
                  <option value="dark_studio">Deep Dark Minimal Studio</option>
                </select>
              </div>
            </div>

            {/* Live Thumbnail Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-semibold flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-indigo-400" />
                  Live Auto-Thumbnail Preview (16:9 YouTube)
                </span>
                <span>Embedded in every MP4</span>
              </div>
              <div
                style={previewBgStyle}
                className="aspect-video w-full rounded-xl border border-slate-700/80 p-3.5 flex items-stretch gap-3 overflow-hidden shadow-inner"
              >
                <div className="flex-1 flex flex-col justify-between min-w-0">
                  <div className="inline-flex items-center gap-2 rounded-lg bg-slate-900/75 border border-white/15 px-2 py-1 w-fit max-w-full">
                    {logoSrc ? (
                      <img src={logoSrc} alt="" className="h-5 w-auto max-w-[48px] object-contain rounded" />
                    ) : (
                      <span
                        style={{ backgroundColor: accentColor }}
                        className="w-5 h-5 rounded text-[10px] font-black text-white flex items-center justify-center shrink-0"
                      >
                        {(channelName || "M").slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="text-[10px] font-bold text-white truncate">
                      {channelName || "ManimStudio Academy"}
                    </span>
                  </div>
                  <div className="my-1">
                    <span
                      style={{ backgroundColor: accentColor }}
                      className="inline-block text-[9px] font-extrabold uppercase tracking-wider text-white px-2 py-0.5 rounded mb-1"
                    >
                      {badgeText || "FULL PAPER SOLVED"}
                    </span>
                    <p className="text-sm font-black leading-tight line-clamp-2">
                      {campaignName.trim() || "O-Level Math Paper 1 — Complete Walkthrough"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      style={{ backgroundColor: accentColor }}
                      className="h-1 w-8 rounded-full"
                    />
                    <span className="text-[9px] opacity-80 font-semibold">
                      Step-by-Step Solution
                    </span>
                  </div>
                </div>
                <div
                  style={{ borderColor: accentColor }}
                  className="w-[44%] rounded-lg border-2 bg-slate-900/80 relative flex flex-col items-center justify-center p-2 text-center -rotate-1"
                >
                  <span className="text-[10px] font-bold text-slate-300">Live Solved Frame</span>
                  <span className="text-[9px] text-slate-400 mt-0.5">Auto-extracted from video</span>
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-slate-950/90 px-1.5 py-0.5 text-[9px] font-bold text-white">
                    18:42
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!backendConnected || brandSaving}
              onClick={handleBrandSaveClick}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-40 px-4 py-2 text-xs font-semibold text-white transition"
            >
              {brandSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : savedBrandToast ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Database className="w-3.5 h-3.5 text-indigo-400" />
              )}
              {savedBrandToast ? "Brand Saved to Dokploy Database!" : "Save Branding to Dokploy DB"}
            </button>
          </div>

          {/* Campaign History */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-400" />
              Campaign History ({campaignHistory.length})
            </h3>
            {campaignHistory.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">
                Completed multi-paper campaigns will appear here and stay saved in your Dokploy database.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {campaignHistory.map((camp) => (
                  <div
                    key={camp.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{camp.name}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {camp.completedPapers}/{camp.totalPapers} papers •{" "}
                        <span className="text-emerald-300 font-semibold">
                          {camp.totalVideos} videos
                        </span>{" "}
                        • {new Date(camp.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenSavedVideosForCampaign(camp.id)}
                        className="rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/30 px-2.5 py-1 text-[11px] font-semibold text-indigo-200"
                      >
                        View Videos
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCampaignRecord(camp.id)}
                        title="Delete campaign log"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
