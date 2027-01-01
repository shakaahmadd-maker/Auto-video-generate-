import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Clapperboard, Film, Layers, Loader2 } from "lucide-react";
import {
  BUILTIN_MOTION_TEMPLATES,
  compileMotionTemplateHtml,
  customTemplateToMotionDef,
  generateTemplateSampleCsv,
  type MotionTemplateDef,
} from "../data/motionTemplates";
import type {
  BrandSettings,
  CustomTemplateRecord,
  RenderQuality,
  SavedVideoItem,
  StudioTheme,
  TemplateBatchItemPayload,
  TemplateBatchStatus,
  VoiceId,
} from "../types";
import {
  cancelDokployTemplateBatch,
  getDokployBrandLogoUrl,
  getDokployTemplateBatchStatus,
  listDokployTemplateBatches,
  startDokployTemplateBatch,
} from "../utils/dokployDb";
import { CustomTemplateModal } from "./templateWorkflow/CustomTemplateModal";
import { TemplateStepOutput } from "./templateWorkflow/TemplateStepOutput";
import { TemplateStepPlan } from "./templateWorkflow/TemplateStepPlan";
import { TemplateStepRender } from "./templateWorkflow/TemplateStepRender";
import {
  createInitialDraftPlan,
  freezeDraftToStagedItem,
  type DraftVideoPlan,
  type RenderSourceMode,
  type StagedRenderItem,
  type WorkflowStep,
} from "./templateWorkflow/types";

interface TemplateWorkflowTabsProps {
  theme: StudioTheme;
  backendUrl: string;
  isConnected: boolean;
  brandSettings: BrandSettings | null;
  customTemplates: CustomTemplateRecord[];
  savedVideos: SavedVideoItem[];
  loadingVideos: boolean;
  videosError: string | null;
  onRefreshCustomTemplates: () => Promise<void>;
  onVideosSaved: () => Promise<void>;
  onRenameVideo: (id: string, newTitle: string) => Promise<void>;
  onDeleteVideo: (id: string) => Promise<void>;
  onClearAllVideos: () => Promise<void>;
  onOpenInVideoEditor?: (item: SavedVideoItem, blob: Blob) => void;
  onOpenBackendSetup: () => void;
}

const ACTIVE_BATCH_STORAGE_KEY = "manimstudio_active_template_batch_v2";

export const TemplateWorkflowTabs: React.FC<TemplateWorkflowTabsProps> = ({
  theme,
  backendUrl,
  isConnected,
  brandSettings,
  customTemplates,
  savedVideos,
  loadingVideos,
  videosError,
  onRefreshCustomTemplates,
  onVideosSaved,
  onRenameVideo,
  onDeleteVideo,
  onClearAllVideos,
  onOpenInVideoEditor,
  onOpenBackendSetup,
}) => {
  const isLight = theme === "light";

  // Unified catalog: 34 built-in + custom VPS templates
  const allTemplates = useMemo<MotionTemplateDef[]>(() => {
    const customDefs = customTemplates.map(customTemplateToMotionDef);
    return [...BUILTIN_MOTION_TEMPLATES, ...customDefs];
  }, [customTemplates]);

  // Hoisted sequential step state (Step 1 -> Step 2 -> Step 3)
  const [activeStep, setActiveStep] = useState<WorkflowStep>("plan");
  const [showCustomModal, setShowCustomModal] = useState(false);

  // Hoisted Step 1 draft state (NEVER lost when switching steps!)
  const [draft, setDraft] = useState<DraftVideoPlan>(() =>
    createInitialDraftPlan(BUILTIN_MOTION_TEMPLATES[0])
  );

  // Hoisted Step 2 staging queue + CSV bulk state + render settings
  const [stagedJobs, setStagedJobs] = useState<StagedRenderItem[]>([]);
  const [renderSource, setRenderSource] = useState<RenderSourceMode>("staged");
  const [csvText, setCsvText] = useState<string>(() =>
    generateTemplateSampleCsv(BUILTIN_MOTION_TEMPLATES[0])
  );
  const [csvBatchName, setCsvBatchName] = useState<string>(
    `${BUILTIN_MOTION_TEMPLATES[0].name} Batch`
  );
  const [csvVoice, setCsvVoice] = useState<VoiceId>("en-US-AndrewNeural");
  const [quality, setQuality] = useState<RenderQuality>("m");
  const [autoThumbnail, setAutoThumbnail] = useState<boolean>(true);

  // Server-side batch execution & Dokploy SQLite batch history
  const [activeBatchId, setActiveBatchId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_BATCH_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [batchStatus, setBatchStatus] = useState<TemplateBatchStatus | null>(null);
  const [recentBatches, setRecentBatches] = useState<TemplateBatchStatus[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [recentOutputIds, setRecentOutputIds] = useState<string[]>([]);
  const [canRetryFailed, setCanRetryFailed] = useState(false);

  const lastSubmittedItemsRef = useRef<TemplateBatchItemPayload[]>([]);
  const lastNotifiedBatchDoneRef = useRef<string | null>(null);

  // Optional brand logo data URL (embedded cleanly into offline HTML watermark)
  const [brandLogoDataUrl, setBrandLogoDataUrl] = useState<string | null>(null);

  const channelName = brandSettings?.channelName || "ManimStudio Academy";

  useEffect(() => {
    let cancelled = false;
    if (!isConnected || !backendUrl || !brandSettings?.hasLogo) {
      setBrandLogoDataUrl(null);
      return;
    }
    const logoUrl = getDokployBrandLogoUrl(backendUrl, brandSettings.updatedAt);
    fetch(logoUrl)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || cancelled) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (!cancelled && typeof reader.result === "string") {
            setBrandLogoDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {
        if (!cancelled) setBrandLogoDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [backendUrl, brandSettings?.hasLogo, brandSettings?.updatedAt, isConnected]);

  const activeTemplate = useMemo<MotionTemplateDef>(() => {
    return (
      allTemplates.find((t) => t.id === draft.templateId) || BUILTIN_MOTION_TEMPLATES[0]
    );
  }, [allTemplates, draft.templateId]);

  const compiledPreviewHtml = useMemo(() => {
    return compileMotionTemplateHtml(activeTemplate, draft.values, {
      aspectRatio: draft.aspectRatio,
      palette: draft.palette,
      durationSec: draft.durationSec,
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
    draft.values,
  ]);

  const handleSelectTemplate = useCallback(
    (templateId: string) => {
      const target =
        allTemplates.find((t) => t.id === templateId) || BUILTIN_MOTION_TEMPLATES[0];
      setDraft((prev) => {
        const next = createInitialDraftPlan(target);
        // Preserve user's chosen voice & watermark preference when browsing templates
        return {
          ...next,
          voice: prev.voice,
          showWatermark: prev.showWatermark,
        };
      });
      setCsvText(generateTemplateSampleCsv(target));
      setCsvBatchName(`${target.name} Batch`);
    },
    [allTemplates]
  );

  const handleResetDraftFields = useCallback(() => {
    setDraft((prev) => ({
      ...prev,
      values: { ...activeTemplate.defaults },
      palette: { ...activeTemplate.defaultPalette },
      effect: "slide_up",
      durationSec: activeTemplate.defaultDurationSec || 10,
      speed: 1.0,
    }));
  }, [activeTemplate]);

  const stageCurrentDraft = useCallback((): StagedRenderItem => {
    const frozen = freezeDraftToStagedItem(
      draft,
      activeTemplate,
      channelName,
      brandLogoDataUrl
    );
    setStagedJobs((prev) => [...prev, frozen]);
    return frozen;
  }, [activeTemplate, brandLogoDataUrl, channelName, draft]);

  const handleContinueToRender = useCallback(() => {
    stageCurrentDraft();
    setRenderSource("staged");
    setActiveStep("render");
  }, [stageCurrentDraft]);

  const refreshBatchHistory = useCallback(async () => {
    if (!isConnected || !backendUrl) return;
    try {
      const batches = await listDokployTemplateBatches(backendUrl, 15);
      setRecentBatches(batches);
    } catch {
      // ignore if older renderer doesn't have /jobs/template-batches yet
    }
  }, [backendUrl, isConnected]);

  // Initial fetch of recent batches from Dokploy SQLite
  useEffect(() => {
    void refreshBatchHistory();
  }, [refreshBatchHistory]);

  // Poll active Dokploy server-side batch job (survives mobile tab switch / close)
  useEffect(() => {
    if (!activeBatchId || !backendUrl || !isConnected) return;

    let cancelled = false;
    let timer: number | null = null;

    const poll = async () => {
      try {
        const status = await getDokployTemplateBatchStatus(backendUrl, activeBatchId);
        if (cancelled) return;
        setBatchStatus(status);

        const isTerminal =
          status.status === "done" ||
          status.status === "error" ||
          status.status === "cancelled";

        if (isTerminal) {
          try {
            localStorage.removeItem(ACTIVE_BATCH_STORAGE_KEY);
          } catch {
            // ignore
          }
          if (lastNotifiedBatchDoneRef.current !== status.batch_id) {
            lastNotifiedBatchDoneRef.current = status.batch_id;
            const savedIds = (status.saved_videos || [])
              .map((v) => v.id)
              .filter(Boolean);
            if (savedIds.length > 0) {
              setRecentOutputIds(savedIds);
              await onVideosSaved();
            }
            await refreshBatchHistory();
          }
          return;
        }
        timer = window.setTimeout(() => void poll(), 2200);
      } catch {
        if (!cancelled) {
          timer = window.setTimeout(() => void poll(), 4000);
        }
      }
    };

    void poll();

    const onVisChange = () => {
      if (document.visibilityState === "visible" && !cancelled) {
        if (timer) window.clearTimeout(timer);
        void poll();
      }
    };
    document.addEventListener("visibilitychange", onVisChange);

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisChange);
    };
  }, [activeBatchId, backendUrl, isConnected, onVideosSaved, refreshBatchHistory]);

  const handleStartRenderBatch = useCallback(
    async (batchName: string, items: TemplateBatchItemPayload[]) => {
      if (!isConnected || !backendUrl || items.length === 0) return;
      setIsSubmitting(true);
      setSubmitError(null);
      try {
        const started = await startDokployTemplateBatch(backendUrl, {
          batchName,
          items,
        });
        lastSubmittedItemsRef.current = items;
        setCanRetryFailed(true);
        lastNotifiedBatchDoneRef.current = null;
        setActiveBatchId(started.batch_id);
        setBatchStatus({
          batch_id: started.batch_id,
          batch_name: batchName,
          status: "queued",
          cancelled: false,
          total: started.total,
          completed: 0,
          failed: 0,
          current_index: 0,
          current_title: items[0]?.title || "",
          saved_videos: [],
          errors: [],
          created_at: Date.now(),
          updated_at: Date.now(),
        });
        try {
          localStorage.setItem(ACTIVE_BATCH_STORAGE_KEY, started.batch_id);
        } catch {
          // ignore
        }
        if (renderSource === "staged") {
          setStagedJobs([]);
        }
        void refreshBatchHistory();
      } catch (err) {
        setSubmitError(
          err instanceof Error
            ? err.message
            : "Failed to dispatch render batch to Dokploy VPS."
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [backendUrl, isConnected, refreshBatchHistory, renderSource]
  );

  const handleCancelActiveBatch = useCallback(async () => {
    if (!activeBatchId || !backendUrl) return;
    try {
      await cancelDokployTemplateBatch(backendUrl, activeBatchId);
      setBatchStatus((prev) =>
        prev ? { ...prev, cancelled: true, status: "cancelled" } : prev
      );
      void refreshBatchHistory();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to cancel batch job.");
    }
  }, [activeBatchId, backendUrl, refreshBatchHistory]);

  const handleRetryFailedRows = useCallback(async () => {
    if (!batchStatus || !batchStatus.errors?.length) return;
    const prevItems = lastSubmittedItemsRef.current;
    if (prevItems.length === 0) return;

    const failedIndices = new Set(batchStatus.errors.map((e) => e.index - 1));
    const retryItems = prevItems.filter((_item, idx) => failedIndices.has(idx));
    if (retryItems.length === 0) return;

    await handleStartRenderBatch(`${batchStatus.batch_name} (Retry)`, retryItems);
  }, [batchStatus, handleStartRenderBatch]);

  const handleSelectHistoryBatch = useCallback((b: TemplateBatchStatus) => {
    setActiveBatchId(b.batch_id);
    setBatchStatus(b);
    setCanRetryFailed(false);
    const savedIds = (b.saved_videos || []).map((v) => v.id).filter(Boolean);
    if (savedIds.length > 0) {
      setRecentOutputIds(savedIds);
    }
  }, []);

  const isRunningJob =
    batchStatus?.status === "queued" || batchStatus?.status === "running";

  const stepperWrapCls = isLight
    ? "bg-white border-slate-200 text-slate-900"
    : "bg-[#11151E] border-slate-800 text-slate-100";
  const mutedCls = isLight ? "text-slate-500" : "text-slate-400";

  const steps: Array<{
    id: WorkflowStep;
    num: string;
    title: string;
    meta: string;
    icon: React.ElementType;
    done?: boolean;
  }> = [
    {
      id: "plan",
      num: "1",
      title: "Plan & Settings",
      meta: `${activeTemplate.name} · ${draft.aspectRatio}`,
      icon: Layers,
      done: stagedJobs.length > 0 || activeStep !== "plan",
    },
    {
      id: "render",
      num: "2",
      title: "Generate & Render",
      meta: isRunningJob && batchStatus
        ? `Rendering ${batchStatus.completed + batchStatus.failed}/${batchStatus.total}`
        : stagedJobs.length > 0
          ? `${stagedJobs.length} staged in queue`
          : "Queue & CSV Bulk",
      icon: Clapperboard,
      done: batchStatus?.status === "done",
    },
    {
      id: "output",
      num: "3",
      title: "Final Videos",
      meta:
        recentOutputIds.length > 0
          ? `${recentOutputIds.length} new · ${savedVideos.length} total`
          : `${savedVideos.length} saved in Dokploy DB`,
      icon: Film,
      done: recentOutputIds.length > 0,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Sequential 3-Stage Top Stepper */}
      <nav
        aria-label="Template video production sequence"
        className={`rounded-xl border p-2 ${stepperWrapCls}`}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {steps.map((step, index) => {
            const Icon = step.icon;
            const active = activeStep === step.id;
            const showSpinner = step.id === "render" && isRunningJob;

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveStep(step.id)}
                className={`relative flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-left transition-colors ${
                  active
                    ? isLight
                      ? "bg-orange-50/90 border-[#FF6B00] text-slate-900"
                      : "bg-[#FF6B00]/12 border-[#FF6B00] text-white"
                    : isLight
                      ? "border-transparent hover:bg-slate-50 text-slate-700"
                      : "border-transparent hover:bg-slate-800/60 text-slate-300"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold tabular-nums shrink-0 ${
                      active
                        ? "bg-[#FF6B00] text-white"
                        : step.done
                          ? "bg-emerald-500/15 text-emerald-500"
                          : isLight
                            ? "bg-slate-100 text-slate-600"
                            : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {showSpinner ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : step.done && !active ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      step.num
                    )}
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 opacity-75 shrink-0" />
                      <span className="text-xs font-semibold truncate">{step.title}</span>
                    </div>
                    <div className={`text-[11px] truncate tabular-nums mt-0.5 ${mutedCls}`}>
                      {step.meta}
                    </div>
                  </div>
                </div>

                {index < steps.length - 1 && (
                  <ChevronRight className={`w-4 h-4 hidden md:block shrink-0 ${mutedCls}`} />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Active Stage View (Zero state loss — all state hoisted above) */}
      {activeStep === "plan" && (
        <TemplateStepPlan
          theme={theme}
          allTemplates={allTemplates}
          activeTemplate={activeTemplate}
          draft={draft}
          compiledPreviewHtml={compiledPreviewHtml}
          stagedCount={stagedJobs.length}
          channelName={channelName}
          onSelectTemplate={handleSelectTemplate}
          onUpdateDraft={setDraft}
          onResetDraftFields={handleResetDraftFields}
          onAddToQueue={() => {
            stageCurrentDraft();
          }}
          onContinueToRender={handleContinueToRender}
          onOpenCustomTemplateModal={() => setShowCustomModal(true)}
        />
      )}

      {activeStep === "render" && (
        <TemplateStepRender
          theme={theme}
          isConnected={isConnected}
          activeTemplate={activeTemplate}
          draft={draft}
          channelName={channelName}
          brandLogoDataUrl={brandLogoDataUrl}
          renderSource={renderSource}
          onRenderSourceChange={setRenderSource}
          stagedJobs={stagedJobs}
          onRemoveStagedJob={(id) =>
            setStagedJobs((prev) => prev.filter((item) => item.id !== id))
          }
          onClearStagedJobs={() => setStagedJobs([])}
          onStageCurrentDraft={() => {
            stageCurrentDraft();
          }}
          csvText={csvText}
          onCsvTextChange={setCsvText}
          csvBatchName={csvBatchName}
          onCsvBatchNameChange={setCsvBatchName}
          csvVoice={csvVoice}
          onCsvVoiceChange={setCsvVoice}
          quality={quality}
          onQualityChange={setQuality}
          autoThumbnail={autoThumbnail}
          onAutoThumbnailChange={setAutoThumbnail}
          isSubmitting={isSubmitting}
          submitError={submitError}
          activeBatchId={activeBatchId}
          batchStatus={batchStatus}
          recentBatches={recentBatches}
          canRetryFailed={canRetryFailed}
          onStartRenderBatch={handleStartRenderBatch}
          onCancelActiveBatch={handleCancelActiveBatch}
          onRetryFailedRows={handleRetryFailedRows}
          onSelectHistoryBatch={handleSelectHistoryBatch}
          onRefreshBatchHistory={refreshBatchHistory}
          onGoToStepPlan={() => setActiveStep("plan")}
          onGoToStepOutput={() => {
            void onVideosSaved();
            setActiveStep("output");
          }}
          onOpenBackendSetup={onOpenBackendSetup}
        />
      )}

      {activeStep === "output" && (
        <TemplateStepOutput
          theme={theme}
          backendUrl={backendUrl}
          isConnected={isConnected}
          savedVideos={savedVideos}
          loadingVideos={loadingVideos}
          videosError={videosError}
          recentOutputIds={recentOutputIds}
          onRefreshVideos={onVideosSaved}
          onRenameVideo={onRenameVideo}
          onDeleteVideo={onDeleteVideo}
          onClearAllVideos={onClearAllVideos}
          onOpenInVideoEditor={onOpenInVideoEditor}
          onPlanNewVideo={() => setActiveStep("plan")}
          onGoToRenderStep={() => setActiveStep("render")}
          onOpenBackendSetup={onOpenBackendSetup}
        />
      )}

      {/* Secondary Custom VPS Template Modal */}
      <CustomTemplateModal
        open={showCustomModal}
        theme={theme}
        backendUrl={backendUrl}
        isConnected={isConnected}
        customTemplates={customTemplates}
        onClose={() => setShowCustomModal(false)}
        onRefreshCustomTemplates={onRefreshCustomTemplates}
        onSelectTemplateInPlan={(tplId) => {
          handleSelectTemplate(tplId);
          setActiveStep("plan");
        }}
        onOpenBackendSetup={onOpenBackendSetup}
      />
    </div>
  );
};
