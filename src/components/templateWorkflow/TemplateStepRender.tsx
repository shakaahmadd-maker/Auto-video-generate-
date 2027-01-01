import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Film,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import {
  compileMotionTemplateHtml,
  generateTemplateSampleCsv,
  parseTemplateCsv,
  type MotionTemplateDef,
  type ParsedCsvRow,
} from "../../data/motionTemplates";
import {
  VOICE_OPTIONS,
  type RenderQuality,
  type StudioTheme,
  type TemplateBatchItemPayload,
  type TemplateBatchStatus,
  type VoiceId,
} from "../../types";
import {
  buildBatchPayloadFromStagedItem,
  getPreviewFrameDimensions,
  readFileAsText,
  type DraftVideoPlan,
  type RenderSourceMode,
  type StagedRenderItem,
} from "./types";

interface TemplateStepRenderProps {
  theme: StudioTheme;
  isConnected: boolean;
  activeTemplate: MotionTemplateDef;
  draft: DraftVideoPlan;
  channelName: string;
  brandLogoDataUrl: string | null;
  renderSource: RenderSourceMode;
  onRenderSourceChange: (mode: RenderSourceMode) => void;
  stagedJobs: StagedRenderItem[];
  onRemoveStagedJob: (id: string) => void;
  onClearStagedJobs: () => void;
  onStageCurrentDraft: () => void;
  csvText: string;
  onCsvTextChange: (text: string) => void;
  csvBatchName: string;
  onCsvBatchNameChange: (name: string) => void;
  csvVoice: VoiceId;
  onCsvVoiceChange: (voice: VoiceId) => void;
  quality: RenderQuality;
  onQualityChange: (q: RenderQuality) => void;
  autoThumbnail: boolean;
  onAutoThumbnailChange: (val: boolean) => void;
  isSubmitting: boolean;
  submitError: string | null;
  activeBatchId: string | null;
  batchStatus: TemplateBatchStatus | null;
  recentBatches: TemplateBatchStatus[];
  canRetryFailed: boolean;
  onStartRenderBatch: (batchName: string, items: TemplateBatchItemPayload[]) => Promise<void>;
  onCancelActiveBatch: () => Promise<void>;
  onRetryFailedRows: () => Promise<void>;
  onSelectHistoryBatch: (batch: TemplateBatchStatus) => void;
  onRefreshBatchHistory: () => Promise<void>;
  onGoToStepPlan: () => void;
  onGoToStepOutput: () => void;
  onOpenBackendSetup: () => void;
}

export const TemplateStepRender: React.FC<TemplateStepRenderProps> = ({
  theme,
  isConnected,
  activeTemplate,
  draft,
  channelName,
  brandLogoDataUrl,
  renderSource,
  onRenderSourceChange,
  stagedJobs,
  onRemoveStagedJob,
  onClearStagedJobs,
  onStageCurrentDraft,
  csvText,
  onCsvTextChange,
  csvBatchName,
  onCsvBatchNameChange,
  csvVoice,
  onCsvVoiceChange,
  quality,
  onQualityChange,
  autoThumbnail,
  onAutoThumbnailChange,
  isSubmitting,
  submitError,
  activeBatchId,
  batchStatus,
  recentBatches,
  canRetryFailed,
  onStartRenderBatch,
  onCancelActiveBatch,
  onRetryFailedRows,
  onSelectHistoryBatch,
  onRefreshBatchHistory,
  onGoToStepPlan,
  onGoToStepOutput,
  onOpenBackendSetup,
}) => {
  const isLight = theme === "light";

  const [previewStagedId, setPreviewStagedId] = useState<string | null>(null);
  const [previewCsvRowIdx, setPreviewCsvRowIdx] = useState<number | null>(null);
  const [isRefreshingHistory, setIsRefreshingHistory] = useState(false);

  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  const parsedCsv = useMemo(
    () => parseTemplateCsv(csvText, activeTemplate),
    [csvText, activeTemplate]
  );

  const previewCsvHtml = useMemo(() => {
    if (previewCsvRowIdx === null) return null;
    const row: ParsedCsvRow | undefined = parsedCsv.rows.find(
      (r) => r.rowIndex === previewCsvRowIdx
    );
    if (!row) return null;
    const palette = {
      ...draft.palette,
      accent: row.accentColor || draft.palette.accent,
      bg: row.bgColor || draft.palette.bg,
    };
    return compileMotionTemplateHtml(activeTemplate, row.values, {
      aspectRatio: draft.aspectRatio,
      palette,
      durationSec: row.durationSec || draft.durationSec,
      speed: draft.speed,
      effect: draft.effect,
      showBrandWatermark: draft.showWatermark,
      channelName,
      brandLogoDataUrl,
    });
  }, [
    activeTemplate,
    brandLogoDataUrl,
    channelName,
    draft.aspectRatio,
    draft.durationSec,
    draft.effect,
    draft.palette,
    draft.showWatermark,
    draft.speed,
    parsedCsv.rows,
    previewCsvRowIdx,
  ]);

  const panelCls = isLight
    ? "bg-white border-slate-200 text-slate-900"
    : "bg-[#11151E] border-slate-800 text-slate-100";
  const subtleCls = isLight
    ? "bg-slate-50 border-slate-200 text-slate-700"
    : "bg-[#171C28] border-slate-800 text-slate-300";
  const inputCls = isLight
    ? "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-[#FF6B00]"
    : "bg-[#0B0E14] border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-[#FF6B00]";
  const mutedCls = isLight ? "text-slate-500" : "text-slate-400";
  const borderCls = isLight ? "border-slate-200" : "border-slate-800";

  const isBatchActive =
    batchStatus?.status === "queued" || batchStatus?.status === "running";

  const handleDownloadSampleCsv = () => {
    const sample = generateTemplateSampleCsv(activeTemplate);
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeTemplate.id}-sample.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      onCsvTextChange(text);
      const baseName = file.name.replace(/\.csv$/i, "").trim();
      if (baseName) onCsvBatchNameChange(baseName);
      setPreviewCsvRowIdx(null);
    } catch {
      // ignore read failure
    }
  };

  const handleDispatchRender = async () => {
    if (!isConnected || isSubmitting || isBatchActive) return;

    if (renderSource === "staged") {
      if (stagedJobs.length === 0) return;
      const items = stagedJobs.map((item) =>
        buildBatchPayloadFromStagedItem(item, quality, autoThumbnail)
      );
      const batchName =
        stagedJobs.length === 1
          ? stagedJobs[0].videoTitle
          : `${stagedJobs[0].videoTitle} (+${stagedJobs.length - 1} more)`;
      await onStartRenderBatch(batchName, items);
      return;
    }

    if (parsedCsv.rows.length === 0) return;
    const items: TemplateBatchItemPayload[] = parsedCsv.rows.map((row) => {
      const palette = {
        ...draft.palette,
        accent: row.accentColor || draft.palette.accent,
        bg: row.bgColor || draft.palette.bg,
      };
      const dur = row.durationSec || draft.durationSec;
      const compiledHtml = compileMotionTemplateHtml(activeTemplate, row.values, {
        aspectRatio: draft.aspectRatio,
        palette,
        durationSec: dur,
        speed: draft.speed,
        effect: draft.effect,
        showBrandWatermark: draft.showWatermark,
        channelName,
        brandLogoDataUrl,
      });
      const slug =
        row.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 56) || `row-${row.rowIndex}`;

      return {
        title: row.title,
        filename: `${slug}-${draft.aspectRatio.replace(":", "x")}.mp4`,
        html_code: compiledHtml,
        aspect_ratio: draft.aspectRatio,
        quality,
        narration: (row.narration || "").trim(),
        voice: csvVoice,
        voice_rate: "+0%",
        voice_pitch: "+0Hz",
        audio_base64: null,
        audio_mime_type: null,
        silent_duration_sec: dur,
        subtitles: Boolean((row.narration || "").trim()),
        template_name: activeTemplate.name,
        auto_thumbnail: autoThumbnail,
        embed_thumbnail: autoThumbnail,
      };
    });

    await onStartRenderBatch(
      csvBatchName.trim() || `${activeTemplate.name} CSV Batch`,
      items
    );
  };

  const pendingItemCount =
    renderSource === "staged" ? stagedJobs.length : parsedCsv.rows.length;

  const progressPercent = useMemo(() => {
    if (!batchStatus || batchStatus.total <= 0) return 0;
    const done = batchStatus.completed + batchStatus.failed;
    return Math.min(100, Math.round((done / batchStatus.total) * 100));
  }, [batchStatus]);

  const previewStagedItem = useMemo(
    () => stagedJobs.find((s) => s.id === previewStagedId) || null,
    [previewStagedId, stagedJobs]
  );

  return (
    <div className="space-y-4">
      {!isConnected && (
        <div
          className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            isLight
              ? "bg-amber-50 border-amber-200 text-amber-900"
              : "bg-amber-500/10 border-amber-500/30 text-amber-200"
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Dokploy Renderer is not connected. Connect your VPS URL to run background MP4 renders.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenBackendSetup}
            className="px-3 py-1.5 rounded-lg bg-[#FF6B00] text-white font-semibold shrink-0"
          >
            Connect Dokploy VPS
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (7 cols): Source Queue (Staged or CSV Bulk) + Render Settings */}
        <div className="lg:col-span-7 space-y-4">
          <section className={`rounded-xl border overflow-hidden ${panelCls}`}>
            {/* Source Toggle Header */}
            <div
              className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${borderCls}`}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onRenderSourceChange("staged")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    renderSource === "staged"
                      ? "bg-[#FF6B00] text-white"
                      : isLight
                        ? "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Staged Queue</span>
                  <span className="tabular-nums opacity-90">({stagedJobs.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => onRenderSourceChange("csv")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    renderSource === "csv"
                      ? "bg-[#FF6B00] text-white"
                      : isLight
                        ? "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>CSV Bulk Import</span>
                  <span className="tabular-nums opacity-90">({parsedCsv.rows.length})</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onGoToStepPlan}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${subtleCls} hover:border-[#FF6B00]`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Step 1
              </button>
            </div>

            {/* SOURCE A: STAGED QUEUE */}
            {renderSource === "staged" && (
              <div className="p-4 space-y-3">
                {stagedJobs.length === 0 ? (
                  <div className={`p-6 rounded-lg border text-center space-y-3 ${subtleCls}`}>
                    <p className="text-xs font-medium">No videos staged for rendering yet.</p>
                    <p className={`text-xs max-w-md mx-auto ${mutedCls}`}>
                      Configure your template in Step 1 and click &ldquo;Continue to Step 2&rdquo;, or
                      stage your current active draft directly below.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={onStageCurrentDraft}
                        className="px-3.5 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Stage Current Draft ({draft.videoTitle || activeTemplate.name})
                      </button>
                      <button
                        type="button"
                        onClick={onGoToStepPlan}
                        className={`px-3 py-2 rounded-lg border text-xs font-medium ${panelCls}`}
                      >
                        Open Step 1 Editor
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={mutedCls}>
                        Frozen snapshots ready for Playwright + FFmpeg rendering on Dokploy VPS
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={onGoToStepPlan}
                          className="text-[#FF6B00] hover:underline font-medium inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Plan Another
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClearStagedJobs();
                            setPreviewStagedId(null);
                          }}
                          className="text-rose-400 hover:underline"
                        >
                          Clear Queue
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                      {stagedJobs.map((item, idx) => {
                        const isPreviewing = previewStagedId === item.id;
                        return (
                          <div
                            key={item.id}
                            className={`px-3 py-2.5 rounded-lg border flex items-center justify-between gap-3 ${
                              isPreviewing ? "border-[#FF6B00]" : subtleCls
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className={`text-xs font-mono tabular-nums ${mutedCls}`}>
                                #{idx + 1}
                              </span>
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                                style={{ backgroundColor: item.palette.accent }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium truncate">
                                  {item.videoTitle}
                                </div>
                                <div className={`text-[11px] truncate tabular-nums ${mutedCls}`}>
                                  {item.templateName} · {item.aspectRatio} · {item.durationSec}s ·{" "}
                                  {item.audioMode === "silent"
                                    ? "Silent"
                                    : item.audioMode === "edge_tts"
                                      ? `Edge-TTS (${item.voice})`
                                      : item.uploadedAudioName || "Uploaded Audio"}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewStagedId(isPreviewing ? null : item.id)
                                }
                                className={`px-2 py-1 rounded border text-[11px] inline-flex items-center gap-1 ${panelCls}`}
                              >
                                <Eye className="w-3 h-3" />
                                {isPreviewing ? "Hide" : "Preview"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onRemoveStagedJob(item.id);
                                  if (previewStagedId === item.id) setPreviewStagedId(null);
                                }}
                                aria-label={`Remove ${item.videoTitle}`}
                                className="p-1.5 rounded text-rose-400 hover:bg-rose-500/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {previewStagedItem && (
                      <div className={`p-3 rounded-lg border flex flex-col items-center gap-2 ${subtleCls}`}>
                        <div className="w-full flex items-center justify-between text-[11px]">
                          <span className="font-medium truncate">
                            Snapshot Preview: {previewStagedItem.videoTitle}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPreviewStagedId(null)}
                            className={mutedCls}
                          >
                            Close
                          </button>
                        </div>
                        {(() => {
                          const dims = getPreviewFrameDimensions(previewStagedItem.aspectRatio);
                          return (
                            <iframe
                              title="Staged snapshot preview"
                              srcDoc={previewStagedItem.compiledHtml}
                              sandbox="allow-scripts"
                              style={{
                                width: `${Math.round(dims.width * 0.72)}px`,
                                height: `${Math.round(dims.height * 0.72)}px`,
                              }}
                              className="rounded border border-slate-700 bg-black"
                            />
                          );
                        })()}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* SOURCE B: CSV BULK IMPORT */}
            {renderSource === "csv" && (
              <div className="p-4 space-y-3.5">
                <div className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${subtleCls}`}>
                  <div>
                    <span className="font-medium">Active Template Binding:</span>{" "}
                    <span>{activeTemplate.name}</span>
                    <span className={`ml-2 tabular-nums ${mutedCls}`}>
                      {draft.aspectRatio} · {draft.effect} · {draft.durationSec}s default
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadSampleCsv}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 ${panelCls}`}
                    >
                      <Download className="w-3 h-3" />
                      Sample CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => csvFileInputRef.current?.click()}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 ${panelCls}`}
                    >
                      <Upload className="w-3 h-3" />
                      Upload .csv
                    </button>
                    <input
                      ref={csvFileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleUploadCsvFile}
                      className="hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>
                      Batch Campaign Name
                    </label>
                    <input
                      type="text"
                      value={csvBatchName}
                      onChange={(e) => onCsvBatchNameChange(e.target.value)}
                      placeholder={`${activeTemplate.name} Batch`}
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>
                      Voice for CSV <code>narration</code> Column
                    </label>
                    <select
                      value={csvVoice}
                      onChange={(e) => onCsvVoiceChange(e.target.value as VoiceId)}
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                    >
                      {VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} ({v.language})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className={mutedCls}>
                      CSV Data (paste rows or upload a spreadsheet — up to 200 videos per job)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onCsvTextChange(generateTemplateSampleCsv(activeTemplate));
                        setPreviewCsvRowIdx(null);
                      }}
                      className="text-[11px] text-[#FF6B00] hover:underline"
                    >
                      Load Sample Rows
                    </button>
                  </div>
                  <textarea
                    rows={5}
                    value={csvText}
                    onChange={(e) => onCsvTextChange(e.target.value)}
                    spellCheck={false}
                    className={`w-full px-3 py-2 rounded-lg border font-mono text-[11px] leading-relaxed outline-none resize-y ${inputCls}`}
                  />
                </div>

                {parsedCsv.error ? (
                  <p className="text-xs text-rose-400">{parsedCsv.error}</p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium tabular-nums">
                        Parsed Rows ({parsedCsv.rows.length})
                      </span>
                      <span className={`text-[11px] ${mutedCls}`}>
                        Click any row to spot-check rendered HTML before dispatching
                      </span>
                    </div>

                    <div className={`rounded-lg border overflow-hidden ${borderCls}`}>
                      <div className="max-h-44 overflow-y-auto divide-y divide-slate-800/30">
                        {parsedCsv.rows.map((row) => {
                          const active = previewCsvRowIdx === row.rowIndex;
                          return (
                            <button
                              key={row.rowIndex}
                              type="button"
                              onClick={() =>
                                setPreviewCsvRowIdx(active ? null : row.rowIndex)
                              }
                              className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors ${
                                active
                                  ? "bg-[#FF6B00]/12 text-[#FF6B00]"
                                  : isLight
                                    ? "hover:bg-slate-50"
                                    : "hover:bg-slate-800/50"
                              }`}
                            >
                              <span className="truncate">
                                <span className="font-mono tabular-nums opacity-60 mr-2">
                                  #{row.rowIndex}
                                </span>
                                {row.title}
                              </span>
                              <span className={`text-[11px] tabular-nums shrink-0 ${mutedCls}`}>
                                {row.durationSec || draft.durationSec}s ·{" "}
                                {row.narration ? "Edge-TTS" : "Silent"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {previewCsvHtml && (
                      <div className={`p-3 rounded-lg border flex flex-col items-center gap-2 ${subtleCls}`}>
                        <div className="w-full flex items-center justify-between text-[11px]">
                          <span className="font-medium tabular-nums">
                            CSV Row #{previewCsvRowIdx} Spot-Check Preview
                          </span>
                          <button
                            type="button"
                            onClick={() => setPreviewCsvRowIdx(null)}
                            className={mutedCls}
                          >
                            Close
                          </button>
                        </div>
                        {(() => {
                          const dims = getPreviewFrameDimensions(draft.aspectRatio);
                          return (
                            <iframe
                              title="CSV row spot-check preview"
                              srcDoc={previewCsvHtml}
                              sandbox="allow-scripts"
                              style={{
                                width: `${Math.round(dims.width * 0.72)}px`,
                                height: `${Math.round(dims.height * 0.72)}px`,
                              }}
                              className="rounded border border-slate-700 bg-black"
                            />
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Render Options & Primary Dispatch CTA */}
          <section className={`rounded-xl border p-4 space-y-3.5 ${panelCls}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`block text-xs font-medium mb-1.5 ${mutedCls}`}>
                  Render Quality
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onQualityChange("m")}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      quality === "m"
                        ? "bg-[#FF6B00] border-[#FF6B00] text-white"
                        : subtleCls
                    }`}
                  >
                    1080p HD · 30fps
                  </button>
                  <button
                    type="button"
                    onClick={() => onQualityChange("l")}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      quality === "l"
                        ? "bg-[#FF6B00] border-[#FF6B00] text-white"
                        : subtleCls
                    }`}
                  >
                    Fast Draft · 15fps
                  </button>
                </div>
              </div>

              <div>
                <label className={`block text-xs font-medium mb-1.5 ${mutedCls}`}>
                  Thumbnail & Packaging
                </label>
                <label
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer ${subtleCls}`}
                >
                  <span>Auto-generate & embed MP4 cover thumbnail</span>
                  <input
                    type="checkbox"
                    checked={autoThumbnail}
                    onChange={(e) => onAutoThumbnailChange(e.target.checked)}
                    className="accent-[#FF6B00]"
                  />
                </label>
              </div>
            </div>

            {submitError && (
              <div
                className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                  isLight
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-200"
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className={`text-[11px] ${mutedCls}`}>
                Renders run asynchronously on Dokploy VPS. Safe to switch apps or close your mobile
                tab after starting.
              </p>

              <button
                type="button"
                disabled={
                  !isConnected || isSubmitting || isBatchActive || pendingItemCount === 0
                }
                onClick={handleDispatchRender}
                className="px-5 py-2.5 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
                <span>
                  {isBatchActive
                    ? "Dokploy Batch Running..."
                    : `Start Rendering on Dokploy (${pendingItemCount} ${
                        pendingItemCount === 1 ? "Video" : "Videos"
                      })`}
                </span>
              </button>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): Live Server Execution Monitor + Recent SQLite Batches */}
        <div className="lg:col-span-5 space-y-4">
          <section className={`rounded-xl border p-4 space-y-4 ${panelCls}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#FF6B00]" />
                <h3 className="text-xs font-semibold">Dokploy Server Execution Monitor</h3>
              </div>
              {batchStatus && (
                <span
                  className={`text-[11px] font-semibold uppercase tracking-wide tabular-nums ${
                    batchStatus.status === "done"
                      ? "text-emerald-500"
                      : batchStatus.status === "error" || batchStatus.status === "cancelled"
                        ? "text-rose-400"
                        : "text-[#FF6B00]"
                  }`}
                >
                  {batchStatus.status}
                </span>
              )}
            </div>

            {!batchStatus ? (
              <div className={`p-5 rounded-lg border text-xs space-y-1.5 ${subtleCls}`}>
                <p className="font-medium">Ready for server-side rendering</p>
                <p className={mutedCls}>
                  When you start a job, Playwright + FFmpeg render each video sequentially on your
                  Dokploy container and save every finished MP4 directly into Dokploy SQLite.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium truncate">{batchStatus.batch_name}</span>
                    <span className="font-mono tabular-nums shrink-0">
                      {batchStatus.completed + batchStatus.failed}/{batchStatus.total} (
                      {progressPercent}%)
                    </span>
                  </div>
                  <div
                    className={`w-full h-2 rounded-full overflow-hidden ${
                      isLight ? "bg-slate-200" : "bg-slate-800"
                    }`}
                  >
                    <div
                      className={`h-full transition-all duration-300 ${
                        batchStatus.status === "done"
                          ? "bg-emerald-500"
                          : batchStatus.status === "error"
                            ? "bg-rose-500"
                            : "bg-[#FF6B00]"
                      }`}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                <div className={`grid grid-cols-3 gap-2 text-center p-2.5 rounded-lg border ${subtleCls}`}>
                  <div>
                    <div className="text-base font-semibold tabular-nums text-emerald-500">
                      {batchStatus.completed}
                    </div>
                    <div className={`text-[11px] ${mutedCls}`}>Saved</div>
                  </div>
                  <div>
                    <div className="text-base font-semibold tabular-nums text-rose-400">
                      {batchStatus.failed}
                    </div>
                    <div className={`text-[11px] ${mutedCls}`}>Failed</div>
                  </div>
                  <div>
                    <div className="text-base font-semibold tabular-nums">
                      {Math.max(0, batchStatus.total - batchStatus.completed - batchStatus.failed)}
                    </div>
                    <div className={`text-[11px] ${mutedCls}`}>Remaining</div>
                  </div>
                </div>

                {isBatchActive && (
                  <div className={`p-3 rounded-lg border text-xs space-y-1 ${subtleCls}`}>
                    <div className="flex items-center gap-2 font-medium">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF6B00] shrink-0" />
                      <span className="truncate">
                        Rendering #{batchStatus.current_index}: {batchStatus.current_title}
                      </span>
                    </div>
                    <p className={`text-[11px] ${mutedCls}`}>
                      Running on Dokploy VPS (Job ID: <code>{activeBatchId}</code>). You can safely
                      close this tab on mobile and come back later.
                    </p>
                  </div>
                )}

                {batchStatus.errors && batchStatus.errors.length > 0 && (
                  <div
                    className={`p-3 rounded-lg border space-y-1.5 text-xs ${
                      isLight
                        ? "bg-rose-50 border-rose-200 text-rose-800"
                        : "bg-rose-500/10 border-rose-500/30 text-rose-200"
                    }`}
                  >
                    <div className="font-semibold">
                      Failed Items ({batchStatus.errors.length})
                    </div>
                    <div className="max-h-28 overflow-y-auto space-y-1 text-[11px]">
                      {batchStatus.errors.map((errItem, i) => (
                        <div key={`${errItem.index}-${i}`}>
                          <span className="font-mono tabular-nums">Row #{errItem.index}</span> (
                          {errItem.title}): {errItem.error}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Action buttons for monitor */}
                <div className="flex flex-wrap items-center gap-2">
                  {isBatchActive && (
                    <button
                      type="button"
                      onClick={onCancelActiveBatch}
                      className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-400 hover:bg-rose-500/10 text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      Cancel Job
                    </button>
                  )}

                  {!isBatchActive && batchStatus.failed > 0 && canRetryFailed && (
                    <button
                      type="button"
                      onClick={onRetryFailedRows}
                      className="px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-400 hover:bg-amber-500/10 text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retry Failed ({batchStatus.failed})
                    </button>
                  )}

                  {batchStatus.completed > 0 && (
                    <button
                      type="button"
                      onClick={onGoToStepOutput}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 ml-auto"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Open Step 3: Final Videos ({batchStatus.completed})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Recent Server Batches persisted in Dokploy SQLite */}
          <section className={`rounded-xl border p-4 space-y-3 ${panelCls}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold">Recent Server Batches (Dokploy SQLite)</h3>
              <button
                type="button"
                disabled={!isConnected || isRefreshingHistory}
                onClick={async () => {
                  setIsRefreshingHistory(true);
                  try {
                    await onRefreshBatchHistory();
                  } finally {
                    setIsRefreshingHistory(false);
                  }
                }}
                className={`p-1.5 rounded-md border ${subtleCls}`}
                title="Refresh server batch history"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshingHistory ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            {recentBatches.length === 0 ? (
              <p className={`text-xs ${mutedCls}`}>
                No server render batches recorded on this Dokploy container yet.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {recentBatches.map((b) => {
                  const selected = activeBatchId === b.batch_id;
                  return (
                    <button
                      key={b.batch_id}
                      type="button"
                      onClick={() => onSelectHistoryBatch(b)}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                        selected ? "border-[#FF6B00] bg-[#FF6B00]/10" : subtleCls
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium truncate">{b.batch_name}</span>
                        <span
                          className={`text-[11px] font-medium uppercase shrink-0 ${
                            b.status === "done"
                              ? "text-emerald-500"
                              : b.status === "running" || b.status === "queued"
                                ? "text-[#FF6B00]"
                                : "text-rose-400"
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <div className={`text-[11px] mt-0.5 tabular-nums ${mutedCls}`}>
                        {b.completed}/{b.total} saved
                        {b.failed > 0 ? ` · ${b.failed} failed` : ""} ·{" "}
                        {new Date(b.updated_at || b.created_at).toLocaleString()}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
