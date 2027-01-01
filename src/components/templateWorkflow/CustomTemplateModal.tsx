import React, { useMemo, useRef, useState } from "react";
import {
  Code2,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  STARTER_CUSTOM_HTML_EXAMPLE,
  TEMPLATE_ASPECT_RATIOS,
  TEMPLATE_CATEGORIES,
  compileMotionTemplateHtml,
  customTemplateToMotionDef,
  extractPlaceholdersFromHtml,
  type TemplateAspectRatio,
  type TemplateCategoryId,
} from "../../data/motionTemplates";
import type { CustomTemplateRecord, StudioTheme } from "../../types";
import { deleteDokployTemplate, saveDokployTemplate } from "../../utils/dokployDb";
import { getPreviewFrameDimensions, readFileAsText } from "./types";

interface CustomTemplateModalProps {
  open: boolean;
  theme: StudioTheme;
  backendUrl: string;
  isConnected: boolean;
  customTemplates: CustomTemplateRecord[];
  onClose: () => void;
  onRefreshCustomTemplates: () => Promise<void>;
  onSelectTemplateInPlan: (templateId: string) => void;
  onOpenBackendSetup: () => void;
}

export const CustomTemplateModal: React.FC<CustomTemplateModalProps> = ({
  open,
  theme,
  backendUrl,
  isConnected,
  customTemplates,
  onClose,
  onRefreshCustomTemplates,
  onSelectTemplateInPlan,
  onOpenBackendSetup,
}) => {
  const isLight = theme === "light";

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("My Brand Motion Card");
  const [category, setCategory] = useState<TemplateCategoryId>("edu_news");
  const [description, setDescription] = useState(
    "Custom self-contained HTML/CSS/JS motion template stored on Dokploy VPS"
  );
  const [isRtl, setIsRtl] = useState(false);
  const [htmlCode, setHtmlCode] = useState(STARTER_CUSTOM_HTML_EXAMPLE);
  const [previewAspect, setPreviewAspect] = useState<TemplateAspectRatio>("9:16");
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const detectedFields = useMemo(() => extractPlaceholdersFromHtml(htmlCode), [htmlCode]);

  const previewHtml = useMemo(() => {
    const mockRecord: CustomTemplateRecord = {
      id: editingId || "preview_custom",
      name: name.trim() || "Preview Template",
      category,
      description,
      htmlCode,
      fields: detectedFields.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        options: f.options,
        rtl: f.rtl,
      })),
      defaults: Object.fromEntries(
        detectedFields.map((f) => [
          f.key,
          f.type === "image" ? "" : f.label,
        ])
      ),
      isRtl,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const def = customTemplateToMotionDef(mockRecord);
    return compileMotionTemplateHtml(def, def.defaults, {
      aspectRatio: previewAspect,
      palette: def.defaultPalette,
      durationSec: 8,
      speed: 1,
      effect: "slide_up",
    });
  }, [category, description, detectedFields, editingId, htmlCode, isRtl, name, previewAspect]);

  if (!open) return null;

  const surfaceCls = isLight
    ? "bg-white text-slate-900 border-slate-200"
    : "bg-[#0F131B] text-slate-100 border-slate-800";
  const subtleCls = isLight
    ? "bg-slate-50 border-slate-200 text-slate-700"
    : "bg-[#151A25] border-slate-800 text-slate-300";
  const inputCls = isLight
    ? "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-[#FF6B00]"
    : "bg-[#0B0E14] border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-[#FF6B00]";
  const mutedCls = isLight ? "text-slate-500" : "text-slate-400";

  const handleResetNew = () => {
    setEditingId(null);
    setName("My Brand Motion Card");
    setCategory("edu_news");
    setDescription("Custom self-contained HTML/CSS/JS motion template stored on Dokploy VPS");
    setIsRtl(false);
    setHtmlCode(STARTER_CUSTOM_HTML_EXAMPLE);
    setStatusMessage(null);
  };

  const handleUploadHtmlFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      setHtmlCode(text);
      if (!editingId) {
        const cleanName = file.name.replace(/\.(html|htm)$/i, "").replace(/[-_]+/g, " ").trim();
        if (cleanName) setName(cleanName);
      }
      setStatusMessage({ type: "ok", text: `Loaded ${file.name}` });
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to read HTML file.",
      });
    }
  };

  const handleSave = async () => {
    if (!isConnected || !backendUrl) {
      setStatusMessage({
        type: "error",
        text: "Connect your Dokploy Renderer first to save templates to VPS SQLite.",
      });
      return;
    }
    if (!name.trim() || !htmlCode.trim()) {
      setStatusMessage({ type: "error", text: "Template name and HTML code are required." });
      return;
    }
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const fields = detectedFields.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        options: f.options,
        rtl: f.rtl,
      }));
      const defaults = Object.fromEntries(
        fields.map((f) => [f.key, f.type === "image" ? "" : f.label])
      );

      const saved = await saveDokployTemplate(backendUrl, {
        id: editingId || undefined,
        name: name.trim(),
        category,
        description: description.trim(),
        htmlCode,
        fields,
        defaults,
        isRtl,
      });
      await onRefreshCustomTemplates();
      setEditingId(saved.id);
      setStatusMessage({
        type: "ok",
        text: `Saved "${saved.name}" to Dokploy VPS database.`,
      });
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save custom template.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (tpl: CustomTemplateRecord) => {
    if (!backendUrl) return;
    try {
      await deleteDokployTemplate(backendUrl, tpl.id);
      if (editingId === tpl.id) handleResetNew();
      await onRefreshCustomTemplates();
      setStatusMessage({ type: "ok", text: `Deleted "${tpl.name}".` });
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete template.",
      });
    }
  };

  const previewDims = getPreviewFrameDimensions(previewAspect);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Custom VPS Motion Templates"
    >
      <div
        className={`w-full max-w-6xl max-h-[92vh] flex flex-col rounded-xl border shadow-2xl overflow-hidden ${surfaceCls}`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 px-5 py-3.5 border-b ${
            isLight ? "border-slate-200" : "border-slate-800"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Code2 className="w-5 h-5 text-[#FF6B00] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">Custom VPS Motion Templates</h2>
              <p className={`text-xs truncate ${mutedCls}`}>
                Upload or author self-contained HTML/CSS/JS with strict {"{{placeholders}}"} · Stored on Dokploy SQLite
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetNew}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${subtleCls}`}
            >
              <Plus className="w-3.5 h-3.5" />
              New Blank
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${subtleCls}`}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload .html
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".html,.htm,text/html"
              onChange={handleUploadHtmlFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className={`p-1.5 rounded-lg border transition-colors ${subtleCls}`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/40">
          {/* Left: Editor Form */}
          <div className="lg:col-span-7 p-4 sm:p-5 space-y-4">
            {!isConnected && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                  isLight
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-200"
                }`}
              >
                <span>Connect your Dokploy Renderer to persist custom templates on your VPS.</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBackendSetup();
                  }}
                  className="px-2.5 py-1 rounded bg-[#FF6B00] text-white font-medium shrink-0"
                >
                  Connect VPS
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>
                  Template Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                  placeholder="e.g. Physics Equation Reel"
                />
              </div>
              <div>
                <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TemplateCategoryId)}
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                >
                  {TEMPLATE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="sm:col-span-2">
                <label className={`block text-xs font-medium mb-1 ${mutedCls}`}>Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                  placeholder="Short note about this template's purpose"
                />
              </div>
              <label
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer ${subtleCls}`}
              >
                <input
                  type="checkbox"
                  checked={isRtl}
                  onChange={(e) => setIsRtl(e.target.checked)}
                  className="accent-[#FF6B00]"
                />
                <span>RTL (Arabic / Urdu)</span>
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className={`text-xs font-medium ${mutedCls}`}>
                  HTML / CSS / JS Source (Offline-Safe)
                </label>
                <span className={`text-[11px] tabular-nums ${mutedCls}`}>
                  {detectedFields.length} detected placeholder{detectedFields.length === 1 ? "" : "s"}
                </span>
              </div>
              <textarea
                value={htmlCode}
                onChange={(e) => setHtmlCode(e.target.value)}
                rows={13}
                spellCheck={false}
                className={`w-full px-3 py-2.5 rounded-lg border font-mono text-xs leading-relaxed outline-none resize-y ${inputCls}`}
              />
              <p className={`mt-1.5 text-[11px] ${mutedCls}`}>
                Placeholders:{" "}
                {detectedFields.length > 0
                  ? detectedFields.map((f) => `{{${f.key}}}`).join(" · ")
                  : "None detected yet — add {{title}}, {{subtitle}}, or {{image_url}} in your HTML."}
              </p>
            </div>

            {statusMessage && (
              <div
                className={`px-3 py-2 rounded-lg border text-xs ${
                  statusMessage.type === "ok"
                    ? isLight
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : isLight
                      ? "bg-rose-50 border-rose-200 text-rose-800"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                }`}
              >
                {statusMessage.text}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className={`text-[11px] ${mutedCls}`}>
                CSS variables injected automatically: <code>--bg</code> · <code>--surface</code> ·{" "}
                <code>--accent</code> · <code>--text</code>
              </span>
              <button
                type="button"
                disabled={isSaving || !isConnected}
                onClick={handleSave}
                className="px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {editingId ? "Update on VPS" : "Save to VPS"}
              </button>
            </div>
          </div>

          {/* Right: Live Preview + Saved VPS Templates */}
          <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col gap-5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-semibold">Live Preview</span>
                <div className="flex items-center gap-1">
                  {TEMPLATE_ASPECT_RATIOS.map((ar) => (
                    <button
                      key={ar.id}
                      type="button"
                      onClick={() => setPreviewAspect(ar.id)}
                      className={`px-2 py-1 rounded text-[11px] font-medium tabular-nums transition-colors ${
                        previewAspect === ar.id
                          ? "bg-[#FF6B00] text-white"
                          : isLight
                            ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                      }`}
                    >
                      {ar.id}
                    </button>
                  ))}
                </div>
              </div>
              <div
                className={`rounded-lg border p-3 flex items-center justify-center overflow-hidden ${subtleCls}`}
              >
                <iframe
                  title="Custom template preview"
                  srcDoc={previewHtml}
                  sandbox="allow-scripts"
                  style={{
                    width: `${Math.round(previewDims.width * 0.72)}px`,
                    height: `${Math.round(previewDims.height * 0.72)}px`,
                  }}
                  className="rounded border border-slate-700/60 bg-black shrink-0"
                />
              </div>
            </div>

            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold">
                  Saved on Dokploy VPS ({customTemplates.length})
                </span>
              </div>
              {customTemplates.length === 0 ? (
                <div className={`p-4 rounded-lg border text-xs text-center ${subtleCls}`}>
                  No custom VPS templates saved yet. Write or upload an HTML file on the left and click{" "}
                  <strong>Save to VPS</strong>.
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {customTemplates.map((tpl) => {
                    const active = editingId === tpl.id;
                    return (
                      <div
                        key={tpl.id}
                        className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                          active
                            ? "border-[#FF6B00] bg-[#FF6B00]/10"
                            : subtleCls
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{tpl.name}</div>
                          <div className={`text-[11px] truncate ${mutedCls}`}>
                            {tpl.category} · {tpl.fields?.length || 0} fields
                            {tpl.isRtl ? " · RTL" : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectTemplateInPlan(tpl.id);
                              onClose();
                            }}
                            className="px-2 py-1 rounded bg-[#FF6B00] text-white text-[11px] font-medium hover:bg-[#e86000]"
                          >
                            Use
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(tpl.id);
                              setName(tpl.name);
                              setCategory((tpl.category as TemplateCategoryId) || "edu_news");
                              setDescription(tpl.description || "");
                              setIsRtl(Boolean(tpl.isRtl));
                              setHtmlCode(tpl.htmlCode);
                              setStatusMessage(null);
                            }}
                            className={`px-2 py-1 rounded border text-[11px] ${subtleCls}`}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(tpl)}
                            aria-label={`Delete ${tpl.name}`}
                            className="p-1 rounded text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
