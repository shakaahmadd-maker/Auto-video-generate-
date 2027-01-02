import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileText,
  GitMerge,
  Image as ImageIcon,
  Layers,
  Loader2,
  PenTool,
  Plus,
  Search,
  Square,
  SquareSlash,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  PAPER_STYLE_OPTIONS,
  PEN_STYLE_OPTIONS,
  SPEAKER_PERSONA_OPTIONS,
  SUBJECT_OPTIONS,
  VOICE_OPTIONS,
  type AspectRatio,
  type DirectPdfCameraMode,
  type ExamBoardId,
  type InkPaletteId,
  type PaperAiModelTier,
  type PaperArchetypeId,
  type PaperPackagingMode,
  type PaperSolverEngine,
  type ScienceSubject,
  type StudioTheme,
  type WritingStyleId,
} from "../../types";
import {
  EXAM_BOARDS,
  HANDWRITING_PICKER_STYLES,
  INK_PALETTES,
  PAPER_ARCHETYPES,
  getExamBoardConfig,
  getPaperArchetypeConfig,
  getWritingStyleConfig,
  normalizeWritingStyleId,
} from "../../data/examBoards";
import {
  estimatePaperApiCostUsd,
  formatPageSpan,
  getAiTierShortLabel,
  type ChunkParseProgress,
  type CuratedPaperQuestion,
  type PaperPlanSettings,
} from "./types";

interface PaperStepPlanProps {
  theme: StudioTheme;
  isConnected: boolean;
  fileName: string | null;
  fileSizeBytes: number;
  totalPages: number;
  ingestionMode: "idle" | "dokploy_pymupdf" | "client_chunk" | "image" | "text";
  isUploadingPdf: boolean;
  startPage: number;
  endPage: number;
  skipCoverPage: boolean;
  paperTitle: string;
  detectedSubject: ScienceSubject;
  detectedLanguage: string;
  detectedExamBoard?: ExamBoardId;
  detectedArchetype?: PaperArchetypeId;
  extractionMethod?: "none" | "pymupdf" | "vision";
  questions: CuratedPaperQuestion[];
  parseProgress: ChunkParseProgress | null;
  parseError: string | null;
  settings: PaperPlanSettings;
  onUploadFile: (file: File) => void;
  onParseRawText: (rawText: string) => void;
  onStartPageChange: (p: number) => void;
  onEndPageChange: (p: number) => void;
  onToggleSkipCover: (skip: boolean) => void;
  onRunChunkExtraction: () => void;
  onForceVisionScan?: () => void;
  onStopChunkExtraction: () => void;
  onClearDocument: () => void;
  onPaperTitleChange: (title: string) => void;
  onSubjectChange: (subject: ScienceSubject) => void;
  onLanguageChange: (lang: string) => void;
  onToggleQuestion: (id: string) => void;
  onSelectAllQuestions: (selected: boolean) => void;
  onUpdateQuestion: (id: string, updates: Partial<CuratedPaperQuestion>) => void;
  onMergeWithPrevious: (index: number) => void;
  onRemoveQuestion: (id: string) => void;
  onAddManualQuestion: () => void;
  onOpenHandwritingPad?: (question: CuratedPaperQuestion) => void;
  onUpdateSettings: (updater: (prev: PaperPlanSettings) => PaperPlanSettings) => void;
  onContinueToRender: () => void;
}

const ENGINE_CARDS: Array<{
  id: PaperSolverEngine;
  title: string;
  meta: string;
}> = [
  {
    id: "viral_paper",
    title: "Viral Taped-Paper + Planner (Color-Pencil)",
    meta: "Understand → Pinned Game Plan Checklist → Color-Pencil Subject Graphics & Takeaway",
  },
  {
    id: "direct_pdf",
    title: "Direct On-PDF Handwriting (Real Exam Paper)",
    meta: "Writes live onto actual PDF blank spaces & dotted lines + card-free GoodNotes overflow",
  },
  {
    id: "paper_html",
    title: "Clean Paper Notebook Only",
    meta: "Full step-by-step handwriting on lined / whiteboard sheet",
  },
  {
    id: "manim",
    title: "Manim 2D / 3D Animation",
    meta: "Vector math animations for visual derivations",
  },
];

const PACKAGING_CARDS: Array<{
  id: PaperPackagingMode;
  title: string;
  meta: string;
}> = [
  {
    id: "both",
    title: "Both: Individual Clips + Stitched Full Paper",
    meta: "Saves every question MP4 + master video with YouTube chapters",
  },
  {
    id: "clips_only",
    title: "Individual Question Clips Only",
    meta: "Saves 1 standalone MP4 per question for playlists & shorts",
  },
  {
    id: "master_only",
    title: "Stitched Full-Paper Master Video",
    meta: "Single continuous walkthrough MP4 + YouTube chapter timestamps",
  },
];

const AI_TIER_CARDS: Array<{
  id: PaperAiModelTier;
  title: string;
  meta: string;
}> = [
  {
    id: "smart_auto",
    title: "Smart Auto (Recommended)",
    meta: "Auto-routes: 2.5 Lite for scan & easy Qs · 3.1 Lite medium · 3.5 Lite hard/diagrams",
  },
  {
    id: "economy",
    title: "Economy — Gemini 2.5 Flash-Lite",
    meta: "Lowest cost (~5× cheaper) for all scanning & solving steps",
  },
  {
    id: "balanced",
    title: "Balanced — Gemini 3.1 Flash-Lite",
    meta: "Mid cost (~40% cheaper) with strong vision & math balance",
  },
  {
    id: "high_accuracy",
    title: "High Accuracy — Gemini 3.5 Flash-Lite",
    meta: "Maximum precision for complex STEM proofs & tight ink placement",
  },
];

const ASPECT_OPTIONS: Array<{ id: AspectRatio; label: string }> = [
  { id: "16:9", label: "16:9" },
  { id: "9:16", label: "9:16" },
  { id: "4:5", label: "4:5" },
  { id: "1:1", label: "1:1" },
];

export const PaperStepPlan: React.FC<PaperStepPlanProps> = ({
  theme,
  isConnected,
  fileName,
  fileSizeBytes,
  totalPages,
  ingestionMode,
  isUploadingPdf,
  startPage,
  endPage,
  skipCoverPage,
  paperTitle,
  detectedSubject,
  detectedLanguage,
  detectedExamBoard = "auto",
  detectedArchetype = "auto",
  extractionMethod = "none",
  questions,
  parseProgress,
  parseError,
  settings,
  onUploadFile,
  onParseRawText,
  onStartPageChange,
  onEndPageChange,
  onToggleSkipCover,
  onRunChunkExtraction,
  onForceVisionScan,
  onStopChunkExtraction,
  onClearDocument,
  onPaperTitleChange,
  onSubjectChange,
  onLanguageChange,
  onToggleQuestion,
  onSelectAllQuestions,
  onUpdateQuestion,
  onMergeWithPrevious,
  onRemoveQuestion,
  onAddManualQuestion,
  onOpenHandwritingPad,
  onUpdateSettings,
  onContinueToRender,
}) => {
  const isLight = theme === "light";
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [rawPasteText, setRawPasteText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const selectedCount = useMemo(
    () => questions.filter((q) => q.selected).length,
    [questions]
  );

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return questions.map((item, idx) => ({ item, idx }));
    return questions
      .map((item, idx) => ({ item, idx }))
      .filter(
        ({ item }) =>
          item.number.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.questionText.toLowerCase().includes(q) ||
          formatPageSpan(item.pageNumbers, item.pageNumber).toLowerCase().includes(q)
      );
  }, [questions, searchQuery]);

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

  const isScanning = Boolean(parseProgress?.active);
  const rangePagesCount = totalPages > 0 ? Math.max(1, endPage - startPage + 1) : 0;
  const costEstimate = useMemo(
    () =>
      estimatePaperApiCostUsd({
        questions,
        rangePages: rangePagesCount,
        tier: settings.aiModelTier,
      }),
    [questions, rangePagesCount, settings.aiModelTier]
  );
  const scanPct =
    parseProgress && parseProgress.totalInRange > 0
      ? Math.min(100, Math.round((parseProgress.scannedPages / parseProgress.totalInRange) * 100))
      : 0;

  const handleFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    onUploadFile(f);
  };

  const sizeLabel =
    fileSizeBytes > 0
      ? fileSizeBytes >= 1024 * 1024
        ? `${(fileSizeBytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.round(fileSizeBytes / 1024)} KB`
      : "";

  const engineSummary =
    settings.solverEngine === "viral_paper"
      ? "Viral Taped-Paper + Planner"
      : settings.solverEngine === "direct_pdf"
        ? "Direct-on-PDF + Overflow"
        : settings.solverEngine === "paper_html"
          ? "Clean Paper Only"
          : "Manim 2D/3D";

  const packagingSummary =
    settings.packagingMode === "both"
      ? "Clips + Stitched Master"
      : settings.packagingMode === "clips_only"
        ? "Individual Clips"
        : "Stitched Master Only";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (7 cols): Upload, Range Selector & Curated Question List */}
        <div className="lg:col-span-7 space-y-4">
          {/* 1. Document Ingestion & Page Range Card */}
          <section className={`rounded-xl border overflow-hidden ${panelCls}`}>
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${borderCls}`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[#FF6B00] shrink-0" />
                <h2 className="text-xs font-semibold truncate">
                  Source PDF / Exam Paper (1–200+ Pages)
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPasteModal((v) => !v)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${subtleCls}`}
                >
                  {showPasteModal ? "Close Text Input" : "Paste Raw Text"}
                </button>
                {fileName && (
                  <button
                    type="button"
                    onClick={onClearDocument}
                    disabled={isScanning || isUploadingPdf}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium text-rose-500 hover:bg-rose-500/10 disabled:opacity-40 ${borderCls}`}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Upload Dropzone */}
              {!fileName && !showPasteModal && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleFiles(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer rounded-xl border border-dashed p-6 text-center transition-colors ${
                    isDragging
                      ? "border-[#FF6B00] bg-[#FF6B00]/10"
                      : isLight
                        ? "border-slate-300 bg-slate-50/70 hover:border-[#FF6B00]"
                        : "border-slate-700 bg-[#0B0E14]/70 hover:border-[#FF6B00]"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,image/*"
                    className="hidden"
                    onChange={(e) => {
                      handleFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  {isUploadingPdf ? (
                    <div className="flex flex-col items-center gap-2 py-2">
                      <Loader2 className="w-6 h-6 text-[#FF6B00] animate-spin" />
                      <p className="text-xs font-semibold">
                        Inspecting & indexing PDF pages...
                      </p>
                      <p className={`text-[11px] ${mutedCls}`}>
                        Long PDFs are streamed lazily page-by-page without loading all pages into RAM
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-10 h-10 rounded-lg bg-[#FF6B00]/15 text-[#FF6B00] flex items-center justify-center">
                        <Upload className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-semibold">
                        Drop any Exam PDF (up to 200+ pages) or Photo here
                      </p>
                      <p className={`text-[11px] max-w-md ${mutedCls}`}>
                        Supports multi-chapter workbooks, IGCSE / A-Level / SAT / JEE past papers, and scanned images · 5-page overlapping AI extraction
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Raw Text Paste Drawer */}
              {showPasteModal && (
                <div className="space-y-2.5">
                  <textarea
                    rows={5}
                    value={rawPasteText}
                    onChange={(e) => setRawPasteText(e.target.value)}
                    placeholder="Paste numbered questions (e.g. Q1. Solve 2x + 5 = 17...)"
                    className={`w-full rounded-lg border p-3 text-xs font-mono outline-none ${inputCls}`}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPasteModal(false)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${subtleCls}`}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!rawPasteText.trim() || isScanning}
                      onClick={() => {
                        onParseRawText(rawPasteText);
                        setShowPasteModal(false);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] disabled:opacity-40 text-white text-xs font-semibold"
                    >
                      Extract Questions from Text
                    </button>
                  </div>
                </div>
              )}

              {/* Loaded Document Summary + Page Range Controls */}
              {fileName && (
                <div className="space-y-3">
                  <div
                    className={`rounded-lg border p-3 flex flex-wrap items-center justify-between gap-2 ${subtleCls}`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{fileName}</div>
                      <div className={`text-[11px] tabular-nums mt-0.5 ${mutedCls}`}>
                        {totalPages > 0 ? `${totalPages} pages detected` : "Text paper"}
                        {sizeLabel ? ` · ${sizeLabel}` : ""}
                        {" · "}
                        {ingestionMode === "dokploy_pymupdf"
                          ? "Dokploy PyMuPDF Server Cache"
                          : ingestionMode === "client_chunk"
                            ? "Lazy 5-Page Client Stream"
                            : ingestionMode === "image"
                              ? "Single Image"
                              : "Raw Text"}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isScanning || isUploadingPdf}
                      className={`px-2.5 py-1.5 rounded-md border text-[11px] font-medium disabled:opacity-40 ${panelCls}`}
                    >
                      Replace File
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/pdf,image/*"
                      className="hidden"
                      onChange={(e) => {
                        handleFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </div>

                  {/* Page Range Selector (for PDFs) */}
                  {totalPages > 0 && ingestionMode !== "text" && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-3">
                        <label className={`block text-[11px] font-medium mb-1 ${mutedCls}`}>
                          Start Page
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={totalPages}
                          value={startPage}
                          disabled={isScanning}
                          onChange={(e) =>
                            onStartPageChange(
                              Math.max(1, Math.min(totalPages, Number(e.target.value) || 1))
                            )
                          }
                          className={`w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums outline-none ${inputCls}`}
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className={`block text-[11px] font-medium mb-1 ${mutedCls}`}>
                          End Page
                        </label>
                        <input
                          type="number"
                          min={startPage}
                          max={totalPages}
                          value={endPage}
                          disabled={isScanning}
                          onChange={(e) =>
                            onEndPageChange(
                              Math.max(
                                startPage,
                                Math.min(totalPages, Number(e.target.value) || totalPages)
                              )
                            )
                          }
                          className={`w-full rounded-lg border px-2.5 py-1.5 text-xs tabular-nums outline-none ${inputCls}`}
                        />
                      </div>

                      <div className="sm:col-span-6 flex flex-wrap items-center justify-between gap-2">
                        {totalPages > 1 && (
                          <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={skipCoverPage}
                              disabled={isScanning}
                              onChange={(e) => onToggleSkipCover(e.target.checked)}
                              className="accent-[#FF6B00] rounded"
                            />
                            <span>Skip Page 1 Cover</span>
                          </label>
                        )}

                        {isScanning ? (
                          <button
                            type="button"
                            onClick={onStopChunkExtraction}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 ml-auto"
                          >
                            <X className="w-3.5 h-3.5" />
                            Stop Scan
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onRunChunkExtraction}
                            className="px-3.5 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] text-white text-xs font-semibold inline-flex items-center gap-1.5 ml-auto"
                          >
                            <Search className="w-3.5 h-3.5" />
                            {questions.length > 0 ? "Re-Scan Range" : "Extract Questions"} (
                            {rangePagesCount} {rangePagesCount === 1 ? "pg" : "pgs"})
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Live Chunk Scanning Progress Bar */}
                  {parseProgress && parseProgress.active && (
                    <div className={`rounded-lg border p-3 space-y-2 ${subtleCls}`}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Loader2 className="w-3.5 h-3.5 text-[#FF6B00] animate-spin" />
                          {parseProgress.statusText}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-[#FF6B00]">
                          {scanPct}% · {parseProgress.foundCount} found
                        </span>
                      </div>
                      <div
                        className={`h-1.5 rounded-full overflow-hidden ${
                          isLight ? "bg-slate-200" : "bg-slate-800"
                        }`}
                      >
                        <div
                          className="h-full bg-[#FF6B00] transition-all duration-300"
                          style={{ width: `${Math.max(5, scanPct)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {parseError && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 flex items-start gap-2 text-xs text-rose-400">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}
            </div>
          </section>

          {/* 2. Paper Title & Curated Question List */}
          <section className={`rounded-xl border overflow-hidden ${panelCls}`}>
            <div
              className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${borderCls}`}
            >
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#FF6B00]" />
                <h2 className="text-xs font-semibold">
                  Curated Question Plan
                </h2>
                <span className={`text-[11px] tabular-nums ${mutedCls}`}>
                  · {selectedCount}/{questions.length} selected
                </span>
                {questions.length > 0 && extractionMethod === "pymupdf" && (
                  <span className="text-[10px] font-semibold text-emerald-500">
                    · PyMuPDF Exact Layout ($0 AI)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {questions.length > 0 && extractionMethod === "pymupdf" && onForceVisionScan && !isScanning && (
                  <button
                    type="button"
                    onClick={onForceVisionScan}
                    title="Re-scan using Gemini Vision if this PDF has unusual scans or multi-column layouts"
                    className={`px-2 py-1 rounded border text-[11px] font-medium ${subtleCls}`}
                  >
                    Vision Re-Scan
                  </button>
                )}
                {questions.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectAllQuestions(true)}
                      className={`px-2 py-1 rounded border text-[11px] font-medium ${subtleCls}`}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAllQuestions(false)}
                      className={`px-2 py-1 rounded border text-[11px] font-medium ${subtleCls}`}
                    >
                      None
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onAddManualQuestion}
                  className={`px-2.5 py-1 rounded border text-[11px] font-medium inline-flex items-center gap-1 ${subtleCls}`}
                >
                  <Plus className="w-3 h-3" />
                  Add Question
                </button>
              </div>
            </div>

            {/* Paper metadata bar */}
            {(fileName || questions.length > 0) && (
              <div
                className={`px-4 py-3 border-b grid grid-cols-1 sm:grid-cols-12 gap-2.5 ${borderCls}`}
              >
                <div className="sm:col-span-6">
                  <label className={`block text-[10px] uppercase tracking-wider mb-1 ${mutedCls}`}>
                    Paper / Playlist Title
                  </label>
                  <input
                    type="text"
                    value={paperTitle}
                    onChange={(e) => onPaperTitleChange(e.target.value)}
                    placeholder="e.g. IGCSE Math Paper 2 (0580)"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={`block text-[10px] uppercase tracking-wider mb-1 ${mutedCls}`}>
                    Subject
                  </label>
                  <select
                    value={detectedSubject}
                    onChange={(e) => onSubjectChange(e.target.value as ScienceSubject)}
                    className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${inputCls}`}
                  >
                    {SUBJECT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className={`block text-[10px] uppercase tracking-wider mb-1 ${mutedCls}`}>
                    Language
                  </label>
                  <input
                    type="text"
                    value={detectedLanguage}
                    onChange={(e) => onLanguageChange(e.target.value)}
                    placeholder="English"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                  />
                </div>
              </div>
            )}

            {/* Search filter when > 4 questions */}
            {questions.length > 4 && (
              <div className={`px-4 py-2 border-b ${borderCls}`}>
                <div className="relative">
                  <Search
                    className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${mutedCls}`}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by question #, keyword, or page (e.g. p.14)..."
                    className={`w-full rounded-lg border pl-8 pr-3 py-1.5 text-xs outline-none ${inputCls}`}
                  />
                </div>
              </div>
            )}

            {/* Questions List */}
            {questions.length === 0 ? (
              <div className="p-8 text-center space-y-1.5">
                <SquareSlash className={`w-6 h-6 mx-auto opacity-40 ${mutedCls}`} />
                <p className="text-xs font-medium">No questions staged yet</p>
                <p className={`text-[11px] max-w-sm mx-auto ${mutedCls}`}>
                  Upload a PDF above and click{" "}
                  <span className="font-semibold">Extract Questions</span> (or add questions
                  manually) to curate your video sequence.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/40 max-h-[540px] overflow-y-auto">
                {filteredQuestions.map(({ item: q, idx }) => {
                  const isExpanded = expandedId === q.id;
                  const pageLabel = formatPageSpan(q.pageNumbers, q.pageNumber);
                  return (
                    <div
                      key={q.id}
                      className={`px-4 py-2.5 transition-colors ${
                        !q.selected
                          ? "opacity-55"
                          : isLight
                            ? "hover:bg-slate-50/80"
                            : "hover:bg-slate-800/30"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => onToggleQuestion(q.id)}
                          aria-label={`Select ${q.number}`}
                          className="mt-0.5 text-[#FF6B00] shrink-0"
                        >
                          {q.selected ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className={`w-4 h-4 ${mutedCls}`} />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : q.id)}
                              className="text-left min-w-0 flex-1 flex items-center gap-2"
                            >
                              <span className="font-mono text-xs font-bold tabular-nums text-[#FF6B00] shrink-0">
                                {q.number}
                              </span>
                              <span className="text-xs font-semibold truncate">
                                {q.title || "Untitled Question"}
                              </span>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-[11px] font-mono tabular-nums ${mutedCls}`}
                              >
                                {pageLabel}
                                {q.hasDiagram ? " · Fig" : ""}
                              </span>

                              {onOpenHandwritingPad && ingestionMode !== "text" && (
                                <button
                                  type="button"
                                  title="Open Interactive Handwriting Pad to draw pen notes, arrows, or circles directly on this PDF page"
                                  onClick={() => onOpenHandwritingPad(q)}
                                  className={`px-2 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                                    (q.customStrokes?.length || 0) > 0
                                      ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-500"
                                      : isLight
                                        ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                                        : "border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800"
                                  }`}
                                >
                                  <PenTool className="w-3 h-3" />
                                  <span>
                                    {(q.customStrokes?.length || 0) > 0
                                      ? `Ink (${q.customStrokes?.length})`
                                      : "Handwrite"}
                                  </span>
                                </button>
                              )}

                              {idx > 0 && (
                                <button
                                  type="button"
                                  title="Merge into previous question (for cross-page continuation)"
                                  onClick={() => onMergeWithPrevious(idx)}
                                  className={`p-1 rounded hover:bg-slate-500/15 ${mutedCls}`}
                                >
                                  <GitMerge className="w-3.5 h-3.5" />
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setExpandedId(isExpanded ? null : q.id)}
                                className={`p-1 rounded hover:bg-slate-500/15 ${mutedCls}`}
                              >
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                title="Remove question"
                                onClick={() => onRemoveQuestion(q.id)}
                                className="p-1 rounded text-rose-500/80 hover:text-rose-500 hover:bg-rose-500/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {!isExpanded && q.questionText && (
                            <p className={`text-[11px] line-clamp-2 mt-0.5 ${mutedCls}`}>
                              {q.questionText}
                            </p>
                          )}

                          {isExpanded && (
                            <div className="mt-2.5 space-y-2">
                              <div className="grid grid-cols-12 gap-2">
                                <input
                                  type="text"
                                  value={q.number}
                                  onChange={(e) =>
                                    onUpdateQuestion(q.id, { number: e.target.value })
                                  }
                                  placeholder="Q1"
                                  className={`col-span-3 rounded-md border px-2 py-1 text-xs font-mono outline-none ${inputCls}`}
                                />
                                <input
                                  type="text"
                                  value={q.title}
                                  onChange={(e) =>
                                    onUpdateQuestion(q.id, { title: e.target.value })
                                  }
                                  placeholder="Question title"
                                  className={`col-span-9 rounded-md border px-2 py-1 text-xs outline-none ${inputCls}`}
                                />
                              </div>
                              <textarea
                                rows={3}
                                value={q.questionText}
                                onChange={(e) =>
                                  onUpdateQuestion(q.id, { questionText: e.target.value })
                                }
                                placeholder="Full question text..."
                                className={`w-full rounded-md border p-2 text-xs outline-none ${inputCls}`}
                              />
                              {q.hasDiagram && (
                                <div className={`text-[11px] flex items-center gap-1.5 ${mutedCls}`}>
                                  <ImageIcon className="w-3.5 h-3.5 text-[#FF6B00]" />
                                  <span>
                                    Diagram detected
                                    {q.diagramDescription ? `: ${q.diagramDescription}` : ""}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): Visual Solving Style, Packaging & Audio Settings */}
        <div className="lg:col-span-5 space-y-4">
          <section className={`rounded-xl border overflow-hidden ${panelCls}`}>
            <div className={`px-4 py-3 border-b ${borderCls}`}>
              <h2 className="text-xs font-semibold">Solving Style & Packaging</h2>
              <p className={`text-[11px] mt-0.5 ${mutedCls}`}>
                Applied to every selected question when sent to Step 2
              </p>
            </div>

            <div className="p-4 space-y-4">
              {/* Visual Solving Engine */}
              <div className="space-y-1.5">
                <label className={`block text-[11px] font-medium ${mutedCls}`}>
                  Visual Solving Engine
                </label>
                <div className="space-y-1.5">
                  {ENGINE_CARDS.map((eng) => {
                    const active = settings.solverEngine === eng.id;
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({ ...prev, solverEngine: eng.id }))
                        }
                        className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                          active
                            ? isLight
                              ? "border-[#FF6B00] bg-orange-50/80 text-slate-900"
                              : "border-[#FF6B00] bg-[#FF6B00]/12 text-white"
                            : subtleCls
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{eng.title}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />}
                        </div>
                        <div className={`text-[11px] mt-0.5 ${mutedCls}`}>{eng.meta}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Exam Board & Sub-Paper Format */}
              <div className={`space-y-2.5 pt-3 border-t ${borderCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <label className={`block text-[11px] font-medium ${mutedCls}`}>
                    Exam Board & Sub-Paper Format
                  </label>
                  {detectedExamBoard !== "auto" && (
                    <span className="text-[10px] font-semibold text-emerald-500 truncate max-w-[170px]">
                      Detected: {getExamBoardConfig(detectedExamBoard).shortBadge}
                      {detectedArchetype !== "auto"
                        ? ` · ${getPaperArchetypeConfig(detectedArchetype).shortLabel}`
                        : ""}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={`block text-[10px] font-medium mb-1 ${mutedCls}`}>
                      Exam Board
                    </label>
                    <select
                      value={settings.examBoard}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          examBoard: e.target.value as ExamBoardId,
                        }))
                      }
                      className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${inputCls}`}
                    >
                      {EXAM_BOARDS.map((board) => (
                        <option key={board.id} value={board.id}>
                          {board.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={`block text-[10px] font-medium mb-1 ${mutedCls}`}>
                      Paper Format
                    </label>
                    <select
                      value={settings.paperArchetype}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          paperArchetype: e.target.value as PaperArchetypeId,
                        }))
                      }
                      className={`w-full rounded-lg border px-2 py-1.5 text-xs outline-none ${inputCls}`}
                    >
                      {PAPER_ARCHETYPES.map((arch) => (
                        <option key={arch.id} value={arch.id}>
                          {arch.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label
                  className={`flex items-center gap-2 text-[11px] cursor-pointer select-none ${mutedCls}`}
                >
                  <input
                    type="checkbox"
                    checked={settings.showMarkBadges}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        showMarkBadges: e.target.checked,
                      }))
                    }
                    className="rounded accent-[#FF6B00]"
                  />
                  <span>
                    Show Mark-Scheme Badges (
                    {getExamBoardConfig(settings.examBoard).markTags.slice(0, 3).join("/")}) &
                    Examiner Traps
                  </span>
                </label>
              </div>

              {/* Writing Style & Semantic Ink Studio */}
              {settings.solverEngine !== "manim" && (
                <div className={`space-y-2.5 pt-3 border-t ${borderCls}`}>
                  <div className="flex items-center justify-between gap-2">
                    <label className={`block text-[11px] font-medium ${mutedCls}`}>
                      Writing Style & Semantic Ink
                    </label>
                    <span className={`text-[10px] ${mutedCls} truncate max-w-[165px]`}>
                      {getWritingStyleConfig(settings.writingStyle).shortLabel}
                    </span>
                  </div>

                  {settings.solverEngine === "direct_pdf" && (
                    <div>
                      <label className={`block text-[10px] font-medium mb-1 ${mutedCls}`}>
                        PDF Writing Surface
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({ ...prev, pdfLayoutMode: "on_paper" }))
                          }
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium text-left transition-colors ${
                            settings.pdfLayoutMode === "on_paper"
                              ? "border-[#FF6B00] bg-[#FF6B00]/12 text-[#FF6B00]"
                              : `${subtleCls}`
                          }`}
                        >
                          Write Directly on PDF
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({
                              ...prev,
                              pdfLayoutMode: "split_whiteboard",
                            }))
                          }
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium text-left transition-colors ${
                            settings.pdfLayoutMode === "split_whiteboard"
                              ? "border-[#FF6B00] bg-[#FF6B00]/12 text-[#FF6B00]"
                              : `${subtleCls}`
                          }`}
                        >
                          Split Notebook Paper
                        </button>
                      </div>
                      <p className={`text-[10px] mt-1 ${mutedCls}`}>
                        {settings.pdfLayoutMode === "on_paper"
                          ? "PyMuPDF detects dotted answer lines & blank space and writes directly on the real exam paper."
                          : "Top question crop + bottom card-free lined GoodNotes paper (best for dense MCQs)."}
                      </p>
                    </div>
                  )}

                  <div>
                    <label className={`block text-[10px] font-medium mb-1.5 ${mutedCls}`}>
                      Handwriting
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {HANDWRITING_PICKER_STYLES.map((style) => {
                        const activeId = normalizeWritingStyleId(settings.writingStyle);
                        const active = activeId === style.id;
                        const previewSize =
                          style.id === "student"
                            ? "text-[22px]"
                            : style.id === "joined_up"
                              ? "text-[21px]"
                              : "text-[18px]";
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() =>
                              onUpdateSettings((prev) => ({
                                ...prev,
                                writingStyle: style.id as WritingStyleId,
                              }))
                            }
                            aria-pressed={active}
                            className={`rounded-xl border px-3 py-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                              active
                                ? isLight
                                  ? "bg-[#181614] border-[#181614] text-[#FAF8F4] shadow-sm"
                                  : "bg-[#FAF8F4] border-[#FAF8F4] text-[#181614] shadow-sm"
                                : isLight
                                  ? "bg-[#FAF8F4] border-slate-200/90 text-slate-900 hover:border-slate-300"
                                  : "bg-slate-900/70 border-slate-800 text-slate-100 hover:border-slate-600"
                            }`}
                          >
                            <span
                              className={`block leading-tight tracking-tight ${previewSize}`}
                              style={{
                                fontFamily: style.fontFamily,
                                fontWeight: style.fontWeight,
                              }}
                            >
                              Handwriting
                            </span>
                            <span
                              className={`block text-[11px] font-medium mt-1 ${
                                active
                                  ? isLight
                                    ? "text-stone-300"
                                    : "text-stone-600"
                                  : mutedCls
                              }`}
                            >
                              {style.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className={`text-[10px] mt-1.5 ${mutedCls}`}>
                      {getWritingStyleConfig(settings.writingStyle).description}
                    </p>
                  </div>

                  <div>
                    <label className={`block text-[10px] font-medium mb-1.5 ${mutedCls}`}>
                      Semantic Ink Palette (Formula · Steps · Traps · Answer)
                    </label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {INK_PALETTES.map((pal) => {
                        const active = settings.inkPalette === pal.id;
                        return (
                          <button
                            key={pal.id}
                            type="button"
                            title={`${pal.label} — ${pal.description}`}
                            onClick={() =>
                              onUpdateSettings((prev) => ({ ...prev, inkPalette: pal.id }))
                            }
                            className={`px-1.5 py-1.5 rounded-lg border text-center transition-colors ${
                              active
                                ? isLight
                                  ? "border-[#FF6B00] bg-orange-50/80 text-slate-900"
                                  : "border-[#FF6B00] bg-[#FF6B00]/12 text-white"
                                : subtleCls
                            }`}
                          >
                            <span className="flex items-center justify-center gap-0.5 mb-1">
                              {pal.swatches.map((hex, i) => (
                                <span
                                  key={`${pal.id}-sw-${i}`}
                                  className="w-2.5 h-2.5 rounded-full border border-slate-500/35"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <span className="block text-[10px] font-medium truncate">
                              {pal.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Clean Paper / Overflow Sheet Style + Pen + Camera */}
              {settings.solverEngine !== "manim" && settings.solverEngine !== "viral_paper" && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <label className={`block text-[11px] font-medium ${mutedCls}`}>
                      {settings.solverEngine === "direct_pdf"
                        ? "Automatic Clean Paper Overflow Sheet Style"
                        : "Paper Background Style"}
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {PAPER_STYLE_OPTIONS.map((opt) => {
                        const active = settings.paperStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onUpdateSettings((prev) => ({ ...prev, paperStyle: opt.id }))
                            }
                            className={`px-2 py-2 rounded-lg border text-center transition-colors ${
                              active
                                ? "border-[#FF6B00] bg-[#FF6B00]/12"
                                : subtleCls
                            }`}
                          >
                            <span
                              className="block w-5 h-5 rounded-full border border-slate-500/40 mx-auto mb-1"
                              style={{ backgroundColor: opt.swatchBg }}
                            />
                            <span className="block text-[11px] font-medium truncate">
                              {opt.id === "lined_paper"
                                ? "Notebook"
                                : opt.id === "whiteboard"
                                  ? "Whiteboard"
                                  : "Chalkboard"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className={`block text-[11px] font-medium mb-1 ${mutedCls}`}>
                        Writing Pen
                      </label>
                      <select
                        value={settings.penStyle}
                        onChange={(e) =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            penStyle: e.target.value as PaperPlanSettings["penStyle"],
                          }))
                        }
                        className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                      >
                        {PEN_STYLE_OPTIONS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                        <option value="none">No Pen Cursor</option>
                      </select>
                    </div>

                    {settings.solverEngine === "direct_pdf" && (
                      <div>
                        <label className={`block text-[11px] font-medium mb-1 ${mutedCls}`}>
                          PDF Camera Framing
                        </label>
                        <select
                          value={settings.cameraMode}
                          onChange={(e) =>
                            onUpdateSettings((prev) => ({
                              ...prev,
                              cameraMode: e.target.value as DirectPdfCameraMode,
                            }))
                          }
                          className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                        >
                          <option value="zoomed_question">Zoomed Question</option>
                          <option value="full_page">Full Page View</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Video Packaging Mode */}
              <div className={`space-y-1.5 pt-3 border-t ${borderCls}`}>
                <label className={`block text-[11px] font-medium ${mutedCls}`}>
                  Output Video Packaging
                </label>
                <div className="space-y-1.5">
                  {PACKAGING_CARDS.map((pkg) => {
                    const active = settings.packagingMode === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({ ...prev, packagingMode: pkg.id }))
                        }
                        className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                          active
                            ? isLight
                              ? "border-[#FF6B00] bg-orange-50/80 text-slate-900"
                              : "border-[#FF6B00] bg-[#FF6B00]/12 text-white"
                            : subtleCls
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{pkg.title}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />}
                        </div>
                        <div className={`text-[11px] mt-0.5 ${mutedCls}`}>{pkg.meta}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* AI Model / Cost Tier (Automatic Smart Router + Overrides) */}
              <div className={`space-y-1.5 pt-3 border-t ${borderCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <label className={`block text-[11px] font-medium ${mutedCls}`}>
                    AI Model & Cost Tier
                  </label>
                  <span className="text-[11px] font-mono font-semibold tabular-nums text-emerald-500">
                    Est. {costEstimate.label}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {AI_TIER_CARDS.map((tierCard) => {
                    const active = settings.aiModelTier === tierCard.id;
                    return (
                      <button
                        key={tierCard.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({ ...prev, aiModelTier: tierCard.id }))
                        }
                        className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                          active
                            ? isLight
                              ? "border-[#FF6B00] bg-orange-50/80 text-slate-900"
                              : "border-[#FF6B00] bg-[#FF6B00]/12 text-white"
                            : subtleCls
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{tierCard.title}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />}
                        </div>
                        <div className={`text-[11px] mt-0.5 ${mutedCls}`}>{tierCard.meta}</div>
                      </button>
                    );
                  })}
                </div>
                <p className={`text-[10px] ${mutedCls}`}>
                  Rendering, Edge TTS voiceover & stitching run on Dokploy VPS ($0 API fee).
                </p>
              </div>

              {/* Aspect Ratio + Voice + Persona */}
              <div className={`space-y-3 pt-3 border-t ${borderCls}`}>
                <div>
                  <label className={`block text-[11px] font-medium mb-1.5 ${mutedCls}`}>
                    Video Aspect Ratio
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {ASPECT_OPTIONS.map((ar) => {
                      const active = settings.aspectRatio === ar.id;
                      return (
                        <button
                          key={ar.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({ ...prev, aspectRatio: ar.id }))
                          }
                          className={`py-1.5 rounded-lg border text-xs font-mono font-semibold tabular-nums transition-colors ${
                            active
                              ? "border-[#FF6B00] bg-[#FF6B00] text-white"
                              : subtleCls
                          }`}
                        >
                          {ar.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className={`block text-[11px] font-medium mb-1 ${mutedCls}`}>
                    Narration Voice
                  </label>
                  <select
                    value={settings.voice}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: e.target.value as PaperPlanSettings["voice"],
                      }))
                    }
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={`block text-[11px] font-medium mb-1 ${mutedCls}`}>
                    Tutor Speaker Persona
                  </label>
                  <select
                    value={settings.speakerPersona}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        speakerPersona: e.target.value as PaperPlanSettings["speakerPersona"],
                      }))
                    }
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                  >
                    {SPEAKER_PERSONA_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>

                {settings.speakerPersona === "custom" && (
                  <input
                    type="text"
                    value={settings.customSpeakerPersona}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        customSpeakerPersona: e.target.value,
                      }))
                    }
                    placeholder="Describe accent, cadence, or language mix..."
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                  />
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className={`block text-[11px] font-medium ${mutedCls}`}>
                      Video Subtitles (Captions)
                    </label>
                    <span className={`text-[10px] ${mutedCls}`}>
                      {settings.subtitles ? "Burned into MP4" : "Clean video (no text overlay)"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings((prev) => ({ ...prev, subtitles: true }))}
                      className={`py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        settings.subtitles
                          ? "border-[#FF6B00] bg-[#FF6B00] text-white"
                          : subtleCls
                      }`}
                    >
                      Subtitles ON
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings((prev) => ({ ...prev, subtitles: false }))}
                      className={`py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        !settings.subtitles
                          ? "border-[#FF6B00] bg-[#FF6B00] text-white"
                          : subtleCls
                      }`}
                    >
                      Subtitles OFF
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={settings.explainQuestionFirst}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        explainQuestionFirst: e.target.checked,
                      }))
                    }
                    className="accent-[#FF6B00] rounded"
                  />
                  <span>Highlight & explain question before solving Step 1</span>
                </label>

                <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={settings.enableAudioPolish}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        enableAudioPolish: e.target.checked,
                      }))
                    }
                    className="accent-[#FF6B00] rounded"
                  />
                  <span>Subtle background music & transition SFX (whoosh, checklist tick, chime)</span>
                </label>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Bottom Sequential Progression Footer */}
      <div
        className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${panelCls}`}
      >
        <div className="text-xs tabular-nums">
          <span className="font-semibold">
            {selectedCount} question{selectedCount === 1 ? "" : "s"} selected
          </span>
          <span className={`mx-1.5 ${mutedCls}`}>·</span>
          <span className={mutedCls}>
            {engineSummary} · {packagingSummary} · {getAiTierShortLabel(settings.aiModelTier)} ({costEstimate.label}) · {settings.aspectRatio}
          </span>
          {!isConnected && (
            <span className="ml-2 text-amber-500 font-medium">
              (Connect Dokploy VPS in Step 2 to render)
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={selectedCount === 0 || isScanning}
          onClick={onContinueToRender}
          className="px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          Continue to Step 2: Solve & Render
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
