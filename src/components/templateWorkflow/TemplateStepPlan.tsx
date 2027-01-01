import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Code2,
  Copy,
  Image as ImageIcon,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Sliders,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  TEMPLATE_ASPECT_RATIOS,
  TEMPLATE_CATEGORIES,
  TEMPLATE_COLOR_PRESETS,
  TEMPLATE_EFFECTS,
  type MotionTemplateDef,
  type TemplateCategoryId,
  type TemplateEffectId,
} from "../../data/motionTemplates";
import { VOICE_OPTIONS, type StudioTheme, type VoiceId } from "../../types";
import {
  getPreviewFrameDimensions,
  readFileAsDataUrl,
  type AudioMode,
  type DraftVideoPlan,
} from "./types";

type CategoryFilter = "all" | "starters" | "custom" | TemplateCategoryId;
type InspectorTab = "content" | "style" | "audio";

interface TemplateStepPlanProps {
  theme: StudioTheme;
  allTemplates: MotionTemplateDef[];
  activeTemplate: MotionTemplateDef;
  draft: DraftVideoPlan;
  compiledPreviewHtml: string;
  stagedCount: number;
  channelName: string;
  onSelectTemplate: (templateId: string) => void;
  onUpdateDraft: (updater: (prev: DraftVideoPlan) => DraftVideoPlan) => void;
  onResetDraftFields: () => void;
  onAddToQueue: () => void;
  onContinueToRender: () => void;
  onOpenCustomTemplateModal: () => void;
}

export const TemplateStepPlan: React.FC<TemplateStepPlanProps> = ({
  theme,
  allTemplates,
  activeTemplate,
  draft,
  compiledPreviewHtml,
  stagedCount,
  channelName,
  onSelectTemplate,
  onUpdateDraft,
  onResetDraftFields,
  onAddToQueue,
  onContinueToRender,
  onOpenCustomTemplateModal,
}) => {
  const isLight = theme === "light";

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("content");
  const [previewKey, setPreviewKey] = useState(0);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [addedToast, setAddedToast] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTemplates.filter((tpl) => {
      if (categoryFilter === "starters" && !tpl.featuredStarter) return false;
      if (categoryFilter === "custom" && !tpl.isCustom) return false;
      if (
        categoryFilter !== "all" &&
        categoryFilter !== "starters" &&
        categoryFilter !== "custom" &&
        tpl.category !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q)
      );
    });
  }, [allTemplates, categoryFilter, searchQuery]);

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

  const previewDims = getPreviewFrameDimensions(draft.aspectRatio);
  const activeAspectInfo =
    TEMPLATE_ASPECT_RATIOS.find((a) => a.id === draft.aspectRatio) || TEMPLATE_ASPECT_RATIOS[2];

  const validateBeforeStage = (): boolean => {
    if (draft.audioMode === "edge_tts" && !draft.narration.trim()) {
      setInspectorTab("audio");
      setValidationError(
        "Voiceover narration is empty. Type your script below or switch Audio Mode to Silent Motion."
      );
      return false;
    }
    if (draft.audioMode === "upload_audio" && !draft.uploadedAudioBase64) {
      setInspectorTab("audio");
      setValidationError(
        "Upload an audio track (.mp3 / .wav) or switch Audio Mode to Silent Motion."
      );
      return false;
    }
    setValidationError(null);
    return true;
  };

  const handleContinueClick = () => {
    if (!validateBeforeStage()) return;
    onContinueToRender();
  };

  const handleAddQueueClick = () => {
    if (!validateBeforeStage()) return;
    onAddToQueue();
    setAddedToast(true);
    window.setTimeout(() => setAddedToast(false), 1800);
  };

  const handleCopyHtml = async () => {
    try {
      await navigator.clipboard.writeText(compiledPreviewHtml);
      setCopiedHtml(true);
      window.setTimeout(() => setCopiedHtml(false), 1800);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  const handleImageFieldUpload = async (fieldKey: string, file?: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onUpdateDraft((prev) => ({
        ...prev,
        values: { ...prev.values, [fieldKey]: dataUrl },
      }));
    } catch {
      // ignore read failure
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const commaIdx = dataUrl.indexOf(",");
      const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      onUpdateDraft((prev) => ({
        ...prev,
        audioMode: "upload_audio",
        uploadedAudioBase64: b64,
        uploadedAudioMime: file.type || "audio/mpeg",
        uploadedAudioName: file.name,
      }));
      setValidationError(null);
    } catch {
      setValidationError("Could not read the uploaded audio file.");
    }
  };

  const customCount = useMemo(() => allTemplates.filter((t) => t.isCustom).length, [allTemplates]);

  return (
    <div className="space-y-4">
      {/* Main 3-zone Plan & Settings workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* ZONE 1: Template Catalog Rail (Left 3 cols) */}
        <section className={`lg:col-span-3 rounded-xl border flex flex-col overflow-hidden ${panelCls}`}>
          <div className={`px-3.5 py-3 border-b space-y-2.5 ${borderCls}`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold tracking-tight">Template Library</h2>
                <p className={`text-[11px] tabular-nums ${mutedCls}`}>
                  {allTemplates.length} templates · Zero-AI HTML
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCustomTemplateModal}
                className={`px-2 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${subtleCls} hover:border-[#FF6B00]`}
                title="Create or upload a custom HTML/CSS/JS template on Dokploy VPS"
              >
                <Code2 className="w-3 h-3 text-[#FF6B00]" />
                Custom
              </button>
            </div>

            <div className="relative">
              <Search
                className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${mutedCls}`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search 34+ templates..."
                className={`w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "starters", label: "6 Starters" },
                  ...TEMPLATE_CATEGORIES.map((c) => ({
                    id: c.id as CategoryFilter,
                    label: c.shortLabel,
                  })),
                  { id: "custom", label: `VPS (${customCount})` },
                ] as Array<{ id: CategoryFilter; label: string }>
              ).map((cat) => {
                const active = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                      active
                        ? "bg-[#FF6B00] text-white"
                        : isLight
                          ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable template list */}
          <div className="p-2 space-y-1 max-h-[300px] lg:max-h-[590px] overflow-y-auto">
            {filteredTemplates.length === 0 ? (
              <div className={`p-5 text-center text-xs ${mutedCls}`}>
                No templates match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredTemplates.map((tpl) => {
                const selected = tpl.id === activeTemplate.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      onSelectTemplate(tpl.id);
                      setValidationError(null);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                      selected
                        ? isLight
                          ? "bg-orange-50/80 border-[#FF6B00] text-slate-900"
                          : "bg-[#FF6B00]/12 border-[#FF6B00] text-white"
                        : isLight
                          ? "border-transparent hover:bg-slate-50 text-slate-800"
                          : "border-transparent hover:bg-slate-800/60 text-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium truncate">{tpl.name}</span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                        style={{ backgroundColor: tpl.defaultPalette.accent }}
                      />
                    </div>
                    <p className={`text-[11px] truncate mt-0.5 ${mutedCls}`}>
                      {tpl.isCustom
                        ? "Custom VPS"
                        : tpl.featuredStarter
                          ? "Starter"
                          : TEMPLATE_CATEGORIES.find((c) => c.id === tpl.category)?.shortLabel}
                      {" · "}
                      {tpl.defaultDurationSec}s
                      {tpl.isRtl ? " · RTL" : ""}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* ZONE 2: Live Interactive Stage Preview (Center 5 cols) */}
        <section className={`lg:col-span-5 rounded-xl border flex flex-col overflow-hidden ${panelCls}`}>
          {/* Format bar */}
          <div
            className={`px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${borderCls}`}
          >
            <div className="flex items-center gap-1">
              {TEMPLATE_ASPECT_RATIOS.map((ar) => {
                const active = draft.aspectRatio === ar.id;
                return (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() => onUpdateDraft((prev) => ({ ...prev, aspectRatio: ar.id }))}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium tabular-nums transition-colors ${
                      active
                        ? "bg-[#FF6B00] text-white"
                        : isLight
                          ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {ar.id}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewKey((k) => k + 1)}
                className={`px-2 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 ${subtleCls}`}
                title="Replay motion animation"
              >
                <RotateCcw className="w-3 h-3" />
                Replay
              </button>
              <button
                type="button"
                onClick={handleCopyHtml}
                className={`px-2 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 ${subtleCls}`}
                title="Copy compiled self-contained HTML"
              >
                {copiedHtml ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    HTML
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Stage canvas */}
          <div
            className={`p-4 flex flex-col items-center justify-center min-h-[420px] lg:min-h-[530px] ${
              isLight ? "bg-slate-100/80" : "bg-[#090C12]"
            }`}
          >
            <div className="w-full flex items-center justify-center overflow-hidden">
              <iframe
                key={`${activeTemplate.id}-${draft.aspectRatio}-${previewKey}`}
                title="Live motion template preview"
                srcDoc={compiledPreviewHtml}
                sandbox="allow-scripts"
                style={{
                  width: `${previewDims.width}px`,
                  height: `${previewDims.height}px`,
                  maxWidth: "100%",
                }}
                className="rounded-lg border border-slate-700/70 bg-black shadow-lg"
              />
            </div>

            <p className={`mt-3 text-[11px] tabular-nums text-center ${mutedCls}`}>
              {activeTemplate.name} · {activeAspectInfo.dims} ·{" "}
              {draft.durationSec}s ·{" "}
              {draft.audioMode === "silent"
                ? "Silent Motion"
                : draft.audioMode === "edge_tts"
                  ? "Free Edge-TTS"
                  : draft.uploadedAudioName || "Uploaded Audio"}
            </p>
          </div>
        </section>

        {/* ZONE 3: Content, Style & Audio Inspector (Right 4 cols) */}
        <section className={`lg:col-span-4 rounded-xl border flex flex-col overflow-hidden ${panelCls}`}>
          {/* Inspector tabs */}
          <div className={`grid grid-cols-3 border-b text-xs font-medium ${borderCls}`}>
            {(
              [
                { id: "content", label: "Content", icon: Layers },
                { id: "style", label: "Style & Motion", icon: Sliders },
                { id: "audio", label: "Audio & Script", icon: Volume2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = inspectorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInspectorTab(tab.id)}
                  className={`py-2.5 px-2 inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                    active
                      ? "border-[#FF6B00] text-[#FF6B00]"
                      : `border-transparent ${mutedCls} hover:text-current`
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-4 space-y-3.5 max-h-[550px] overflow-y-auto">
            {validationError && (
              <div
                className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                  isLight
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-200"
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{validationError}</span>
              </div>
            )}

            {/* TAB 1: CONTENT */}
            {inspectorTab === "content" && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <label className={`text-xs font-medium ${mutedCls}`}>
                    Output Video Title
                  </label>
                  <button
                    type="button"
                    onClick={onResetDraftFields}
                    className={`text-[11px] hover:underline ${mutedCls}`}
                  >
                    Reset defaults
                  </button>
                </div>
                <input
                  type="text"
                  value={draft.videoTitle}
                  onChange={(e) =>
                    onUpdateDraft((prev) => ({ ...prev, videoTitle: e.target.value }))
                  }
                  placeholder="Title saved in Dokploy Library"
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                />

                <div className={`border-t pt-3 space-y-3 ${borderCls}`}>
                  {activeTemplate.fields.map((field) => {
                    const value = draft.values[field.key] ?? "";
                    const isRtlField = Boolean(field.rtl || activeTemplate.isRtl);

                    if (field.type === "image") {
                      return (
                        <div key={field.key} className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className={`text-xs font-medium ${mutedCls}`}>
                              {field.label}
                            </label>
                            {value && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateDraft((prev) => ({
                                    ...prev,
                                    values: { ...prev.values, [field.key]: "" },
                                  }))
                                }
                                className="text-[11px] text-rose-400 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <label
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-dashed cursor-pointer text-xs ${subtleCls} hover:border-[#FF6B00]`}
                          >
                            <span className="inline-flex items-center gap-2 truncate">
                              <ImageIcon className="w-3.5 h-3.5 shrink-0 text-[#FF6B00]" />
                              {value ? "Image embedded (click to replace)" : "Upload PNG / JPG / WebP"}
                            </span>
                            <Upload className="w-3.5 h-3.5 shrink-0" />
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = "";
                                void handleImageFieldUpload(field.key, f);
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>
                      );
                    }

                    if (field.type === "textarea") {
                      return (
                        <div key={field.key} className="space-y-1">
                          <label className={`block text-xs font-medium ${mutedCls}`}>
                            {field.label}{" "}
                            <span className="opacity-60 font-mono text-[10px]">
                              {"{{"}
                              {field.key}
                              {"}}"}
                            </span>
                          </label>
                          <textarea
                            rows={3}
                            dir={isRtlField ? "rtl" : "ltr"}
                            value={value}
                            onChange={(e) =>
                              onUpdateDraft((prev) => ({
                                ...prev,
                                values: { ...prev.values, [field.key]: e.target.value },
                              }))
                            }
                            placeholder={field.placeholder}
                            className={`w-full px-3 py-2 rounded-lg border text-xs outline-none resize-y ${inputCls}`}
                          />
                        </div>
                      );
                    }

                    return (
                      <div key={field.key} className="space-y-1">
                        <label className={`block text-xs font-medium ${mutedCls}`}>
                          {field.label}{" "}
                          <span className="opacity-60 font-mono text-[10px]">
                            {"{{"}
                            {field.key}
                            {"}}"}
                          </span>
                        </label>
                        <input
                          type="text"
                          dir={isRtlField ? "rtl" : "ltr"}
                          value={value}
                          onChange={(e) =>
                            onUpdateDraft((prev) => ({
                              ...prev,
                              values: { ...prev.values, [field.key]: e.target.value },
                            }))
                          }
                          placeholder={field.placeholder}
                          className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* TAB 2: STYLE & MOTION */}
            {inspectorTab === "style" && (
              <div className="space-y-4">
                <div>
                  <label className={`block text-xs font-medium mb-2 ${mutedCls}`}>
                    Color Presets
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {TEMPLATE_COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() =>
                          onUpdateDraft((prev) => ({
                            ...prev,
                            palette: { ...preset.palette },
                          }))
                        }
                        className={`px-2.5 py-2 rounded-lg border text-left text-xs flex items-center gap-2 transition-colors ${subtleCls} hover:border-[#FF6B00]`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/20"
                          style={{ backgroundColor: preset.palette.accent }}
                        />
                        <span className="truncate">{preset.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      { key: "bg", label: "Background" },
                      { key: "surface", label: "Card Surface" },
                      { key: "accent", label: "Accent" },
                      { key: "text", label: "Text Color" },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${subtleCls}`}
                    >
                      <span>{item.label}</span>
                      <input
                        type="color"
                        value={draft.palette[item.key]}
                        onChange={(e) =>
                          onUpdateDraft((prev) => ({
                            ...prev,
                            palette: { ...prev.palette, [item.key]: e.target.value },
                          }))
                        }
                        className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                      />
                    </label>
                  ))}
                </div>

                <div>
                  <label className={`block text-xs font-medium mb-1.5 ${mutedCls}`}>
                    Entrance Motion Effect
                  </label>
                  <select
                    value={draft.effect}
                    onChange={(e) =>
                      onUpdateDraft((prev) => ({
                        ...prev,
                        effect: e.target.value as TemplateEffectId,
                      }))
                    }
                    className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                  >
                    {TEMPLATE_EFFECTS.map((eff) => (
                      <option key={eff.id} value={eff.id}>
                        {eff.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className={mutedCls}>Target Duration</span>
                      <span className="font-medium tabular-nums">{draft.durationSec}s</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={45}
                      step={1}
                      value={draft.durationSec}
                      onChange={(e) =>
                        onUpdateDraft((prev) => ({
                          ...prev,
                          durationSec: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#FF6B00]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className={mutedCls}>Motion Speed</span>
                      <span className="font-medium tabular-nums">{draft.speed.toFixed(1)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.1}
                      value={draft.speed}
                      onChange={(e) =>
                        onUpdateDraft((prev) => ({
                          ...prev,
                          speed: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#FF6B00]"
                    />
                  </div>
                </div>

                <label
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-xs cursor-pointer ${subtleCls}`}
                >
                  <div>
                    <div className="font-medium">Channel Watermark</div>
                    <div className={`text-[11px] ${mutedCls}`}>
                      Overlays {channelName || "your brand"} inside the motion frame
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.showWatermark}
                    onChange={(e) =>
                      onUpdateDraft((prev) => ({ ...prev, showWatermark: e.target.checked }))
                    }
                    className="accent-[#FF6B00]"
                  />
                </label>
              </div>
            )}

            {/* TAB 3: AUDIO & SCRIPT */}
            {inspectorTab === "audio" && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "silent", label: "Silent", icon: VolumeX },
                      { id: "edge_tts", label: "Free Voice", icon: Volume2 },
                      { id: "upload_audio", label: "Upload MP3", icon: Upload },
                    ] as Array<{ id: AudioMode; label: string; icon: React.ElementType }>
                  ).map((mode) => {
                    const Icon = mode.icon;
                    const active = draft.audioMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          onUpdateDraft((prev) => ({ ...prev, audioMode: mode.id }));
                          setValidationError(null);
                        }}
                        className={`px-2 py-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                          active
                            ? "bg-[#FF6B00] border-[#FF6B00] text-white"
                            : subtleCls
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>

                {draft.audioMode === "silent" && (
                  <div className={`p-3 rounded-lg border text-xs leading-relaxed ${subtleCls}`}>
                    Zero-cost silent motion video ({draft.durationSec}s). Ideal for Instagram Reels,
                    LinkedIn carousels, or adding trending background music directly in TikTok /
                    YouTube Shorts.
                  </div>
                )}

                {draft.audioMode === "edge_tts" && (
                  <div className="space-y-3">
                    <div>
                      <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>
                        Free Edge-TTS Voice (Zero AI Cost)
                      </label>
                      <select
                        value={draft.voice}
                        onChange={(e) =>
                          onUpdateDraft((prev) => ({
                            ...prev,
                            voice: e.target.value as VoiceId,
                          }))
                        }
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label} ({v.language})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>
                        Spoken Script / Voiceover
                      </label>
                      <textarea
                        rows={5}
                        dir={activeTemplate.isRtl ? "rtl" : "ltr"}
                        value={draft.narration}
                        onChange={(e) => {
                          onUpdateDraft((prev) => ({ ...prev, narration: e.target.value }));
                          if (validationError) setValidationError(null);
                        }}
                        placeholder="Write the exact narration to speak over this template..."
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none resize-y ${inputCls}`}
                      />
                    </div>

                    <label
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer ${subtleCls}`}
                    >
                      <span>Burn synchronized subtitles onto MP4</span>
                      <input
                        type="checkbox"
                        checked={draft.subtitles}
                        onChange={(e) =>
                          onUpdateDraft((prev) => ({ ...prev, subtitles: e.target.checked }))
                        }
                        className="accent-[#FF6B00]"
                      />
                    </label>
                  </div>
                )}

                {draft.audioMode === "upload_audio" && (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => audioFileInputRef.current?.click()}
                      className={`w-full px-3 py-4 rounded-lg border border-dashed text-xs font-medium flex flex-col items-center gap-1.5 ${subtleCls} hover:border-[#FF6B00]`}
                    >
                      <Upload className="w-4 h-4 text-[#FF6B00]" />
                      <span>
                        {draft.uploadedAudioName
                          ? `Selected: ${draft.uploadedAudioName}`
                          : "Choose MP3, WAV, or M4A Audio Track"}
                      </span>
                    </button>
                    <input
                      ref={audioFileInputRef}
                      type="file"
                      accept="audio/*"
                      onChange={handleAudioUpload}
                      className="hidden"
                    />
                    {draft.uploadedAudioName && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateDraft((prev) => ({
                            ...prev,
                            uploadedAudioBase64: null,
                            uploadedAudioMime: null,
                            uploadedAudioName: null,
                          }))
                        }
                        className="text-xs text-rose-400 hover:underline"
                      >
                        Remove uploaded audio
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Bottom Stage Progression Footer Bar */}
      <div
        className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${panelCls}`}
      >
        <div className="text-xs">
          <span className="font-semibold">{draft.videoTitle || activeTemplate.name}</span>
          <span className={`ml-2 tabular-nums ${mutedCls}`}>
            {draft.aspectRatio} · {draft.durationSec}s ·{" "}
            {stagedCount > 0
              ? `${stagedCount} video${stagedCount === 1 ? "" : "s"} already staged in Step 2`
              : "Stage to Step 2 when ready to render"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAddQueueClick}
            className={`px-3.5 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${subtleCls} hover:border-[#FF6B00]`}
          >
            {addedToast ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                Added to Queue ({stagedCount})
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                Add to Queue{stagedCount > 0 ? ` (${stagedCount})` : ""}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleContinueClick}
            className="px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Continue to Step 2: Render</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
