import { useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardType,
  Crop,
  FileText,
  FileUp,
  Highlighter,
  Image as ImageIcon,
  Layers,
  ListOrdered,
  Loader2,
  Mic,
  PenTool,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  PAPER_STYLE_OPTIONS,
  PEN_STYLE_OPTIONS,
  SPEAKER_PERSONA_OPTIONS,
  type AspectRatio,
  type DirectPdfCameraMode,
  type ExtractedPaperQuestion,
  type PaperBoundingBox,
  type PaperSolverEngine,
  type PaperStyle,
  type ParsedPaperData,
  type PenStyle,
  type SpeakerPersonaId,
  type VoiceId,
} from "../types";
import { cropRegionFromPageImage } from "../utils/pdfPageRenderer";

export interface SolvedPaperProgress {
  total: number;
  currentIndex: number;
  currentLabel: string;
  completedAnswers: Array<{ questionId: string; number: string; answerSummary: string }>;
}

interface PdfPaperSolverTabProps {
  parsedPaper: ParsedPaperData | null;
  paperStyle: PaperStyle | null;
  onPaperStyleChange: (style: PaperStyle | null) => void;
  penStyle: PenStyle;
  onPenStyleChange: (style: PenStyle) => void;
  solverEngine: PaperSolverEngine;
  onSolverEngineChange: (engine: PaperSolverEngine) => void;
  cameraMode: DirectPdfCameraMode | null;
  onCameraModeChange: (mode: DirectPdfCameraMode | null) => void;
  explainQuestionFirst: boolean;
  onExplainQuestionFirstChange: (enabled: boolean) => void;
  speakerPersona: SpeakerPersonaId;
  onSpeakerPersonaChange: (persona: SpeakerPersonaId) => void;
  customSpeakerPersona: string;
  onCustomSpeakerPersonaChange: (text: string) => void;
  outputMode: "combined_lesson" | "separate_queue";
  onOutputModeChange: (mode: "combined_lesson" | "separate_queue") => void;
  aspectRatio: AspectRatio;
  voice: VoiceId;
  isParsingPaper: boolean;
  parsePaperError: string | null;
  isSolvingPaper: boolean;
  solvePaperError: string | null;
  solveProgress: SolvedPaperProgress | null;
  onUploadPaperFile: (file: File) => void;
  onParseRawPaperText: (rawText: string) => void;
  onUpdatePaperTitle: (title: string) => void;
  onToggleQuestion: (id: string) => void;
  onSelectAllQuestions: (selected: boolean) => void;
  onUpdateQuestion: (
    id: string,
    updates: Partial<
      Pick<
        ExtractedPaperQuestion,
        | "number"
        | "title"
        | "questionText"
        | "diagramDescription"
        | "hasDiagram"
        | "pageNumber"
        | "figureBox"
        | "croppedImageDataUrl"
        | "includeCroppedImage"
      >
    >
  ) => void;
  onAddManualQuestion: () => void;
  onRemoveQuestion: (id: string) => void;
  onClearPaper: () => void;
  onSolveSelected: (autoRenderAfter?: boolean) => void;
  onCancelSolve: () => void;
}

const ACCEPTED_TYPES = ".pdf,application/pdf,image/png,image/jpeg,image/webp";

export function PdfPaperSolverTab({
  parsedPaper,
  paperStyle,
  onPaperStyleChange,
  penStyle,
  onPenStyleChange,
  solverEngine,
  onSolverEngineChange,
  cameraMode,
  onCameraModeChange,
  explainQuestionFirst,
  onExplainQuestionFirstChange,
  speakerPersona,
  onSpeakerPersonaChange,
  customSpeakerPersona,
  onCustomSpeakerPersonaChange,
  outputMode,
  onOutputModeChange,
  aspectRatio,
  isParsingPaper,
  parsePaperError,
  isSolvingPaper,
  solvePaperError,
  solveProgress,
  onUploadPaperFile,
  onParseRawPaperText,
  onUpdatePaperTitle,
  onToggleQuestion,
  onSelectAllQuestions,
  onUpdateQuestion,
  onAddManualQuestion,
  onRemoveQuestion,
  onClearPaper,
  onSolveSelected,
  onCancelSolve,
}: PdfPaperSolverTabProps) {
  const [inputMode, setInputMode] = useState<"file" | "paste">("file");
  const [pasteText, setPasteText] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Interactive Figure Cropper modal state
  const [cropQuestionId, setCropQuestionId] = useState<string | null>(null);
  const [cropPageIndex, setCropPageIndex] = useState(0);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const cropImgRef = useRef<HTMLImageElement | null>(null);

  const selectedCount = parsedPaper
    ? parsedPaper.questions.filter((q) => q.selected && q.questionText.trim()).length
    : 0;

  const pageImages = parsedPaper?.pageImages ?? [];
  const croppingQuestion = cropQuestionId
    ? parsedPaper?.questions.find((q) => q.id === cropQuestionId) ?? null
    : null;

  const handleFileSelected = (file: File | undefined | null) => {
    if (!file || isParsingPaper || isSolvingPaper) return;
    onUploadPaperFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFileSelected(file);
  };

  const openCropModal = (q: ExtractedPaperQuestion) => {
    const initialPage = Math.max(0, Math.min(pageImages.length - 1, (q.pageNumber ?? 1) - 1));
    setCropPageIndex(initialPage);
    setDragStart(null);
    setDragCurrent(null);
    setCropQuestionId(q.id);
  };

  const getNormalizedPointerPos = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cropImgRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(1000, Math.round(((e.clientX - rect.left) / rect.width) * 1000)));
    const y = Math.max(0, Math.min(1000, Math.round(((e.clientY - rect.top) / rect.height) * 1000)));
    return { x, y };
  };

  const activeSelectionBox: PaperBoundingBox | null =
    dragStart && dragCurrent
      ? [
          Math.min(dragStart.y, dragCurrent.y),
          Math.min(dragStart.x, dragCurrent.x),
          Math.max(dragStart.y, dragCurrent.y),
          Math.max(dragStart.x, dragCurrent.x),
        ]
      : null;

  const handleConfirmManualCrop = async () => {
    if (!croppingQuestion || !activeSelectionBox) return;
    const pageDataUrl = pageImages[cropPageIndex];
    if (!pageDataUrl) return;
    const cropped = await cropRegionFromPageImage(pageDataUrl, activeSelectionBox, 6);
    if (cropped) {
      onUpdateQuestion(croppingQuestion.id, {
        hasDiagram: true,
        pageNumber: cropPageIndex + 1,
        figureBox: activeSelectionBox,
        croppedImageDataUrl: cropped,
        includeCroppedImage: true,
      });
    }
    setCropQuestionId(null);
    setDragStart(null);
    setDragCurrent(null);
  };

  const renderPaperSwatch = (styleId: PaperStyle) => {
    if (styleId === "lined_paper") {
      return (
        <div className="w-12 h-9 rounded border border-slate-300 bg-[#FDFBF7] relative overflow-hidden shrink-0">
          <div className="absolute inset-y-0 left-2.5 w-px bg-red-300" />
          <div className="absolute inset-x-0 top-2.5 h-px bg-slate-200" />
          <div className="absolute inset-x-0 top-4.5 h-px bg-slate-200" />
          <div className="absolute inset-x-0 top-6.5 h-px bg-slate-200" />
          <div className="absolute left-3.5 top-2.5 text-[7px] font-bold text-[#1E3A8A]">2x=8</div>
        </div>
      );
    }
    if (styleId === "whiteboard") {
      return (
        <div className="w-12 h-9 rounded border border-slate-300 bg-white relative overflow-hidden shrink-0 flex items-center justify-center">
          <span className="text-[8px] font-bold text-slate-900">x = 4</span>
          <div className="absolute bottom-1 inset-x-2 h-0.5 bg-orange-500 rounded" />
        </div>
      );
    }
    return (
      <div className="w-12 h-9 rounded border border-slate-700 bg-[#0F172A] relative overflow-hidden shrink-0 flex items-center justify-center">
        <span className="text-[8px] font-bold text-sky-400">a²+b²</span>
        <div className="absolute bottom-1 inset-x-2 h-0.5 bg-emerald-400 rounded" />
      </div>
    );
  };

  return (
    <div className="p-5 sm:p-6 space-y-6 max-w-5xl w-full">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <PenTool className="w-5 h-5 text-[#FF6B00]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-white">
              PDF Exam Paper Solver &amp; Real Handwriting Pen
            </h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
            Upload a PDF exam paper or photo. Automatically crops real figures &amp; graphs from the
            paper, annotates directly on them, writes in natural handwriting synced beat-by-beat to
            the teacher&apos;s voice, and smoothly scrolls downward like a real tutor on paper.
          </p>
        </div>

        {parsedPaper && !isSolvingPaper && (
          <button
            type="button"
            onClick={onClearPaper}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upload Another Paper</span>
          </button>
        )}
      </div>

      {/* Paper Surface, Pen Style, Solver Engine & Output Mode Configuration */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0E1420] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
          <div className="text-xs font-semibold text-slate-200">
            Paper Solver Options{" "}
            <span className="font-normal text-slate-400">
              — click any active optional card or use Select / Deselect to turn it on or off
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={isSolvingPaper}
              onClick={() => {
                if (!paperStyle) onPaperStyleChange("lined_paper");
                if (!cameraMode) onCameraModeChange("zoomed_question");
                if (penStyle === "none") onPenStyleChange("hand_pen");
                onExplainQuestionFirstChange(true);
              }}
              className="px-2.5 py-1 rounded-md border border-slate-700/90 bg-[#090D14] text-slate-200 hover:border-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              Select All
            </button>
            <button
              type="button"
              disabled={isSolvingPaper}
              onClick={() => {
                onPaperStyleChange(null);
                onCameraModeChange(null);
                onPenStyleChange("none");
                onExplainQuestionFirstChange(false);
              }}
              className="px-2.5 py-1 rounded-md border border-slate-700/90 bg-[#090D14] text-slate-300 hover:border-amber-400 hover:text-amber-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              Deselect Optional
            </button>
          </div>
        </div>

        {/* Solver Engine Selector */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
            1. Full Paper Solution Mode
          </span>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={isSolvingPaper}
              onClick={() => onSolverEngineChange("direct_pdf")}
              className={`p-3 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-60 ${
                solverEngine === "direct_pdf"
                  ? "border-emerald-400 bg-emerald-500/10 ring-1 ring-emerald-400/40 text-white"
                  : "border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700"
              }`}
            >
              <div className="text-xs font-semibold flex items-center justify-between gap-2">
                <span>Direct on Original PDF (iPad Style)</span>
                {solverEngine === "direct_pdf" && (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                Writes directly in the real exam paper&apos;s blank spaces, dotted answer lines,
                tables, diagrams &amp; graph grids — full paper solution synced beat-by-beat.
              </p>
            </button>

            <button
              type="button"
              disabled={isSolvingPaper}
              onClick={() => onSolverEngineChange("paper_html")}
              className={`p-3 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-60 ${
                solverEngine === "paper_html"
                  ? "border-cyan-400 bg-cyan-500/10 ring-1 ring-cyan-400/40 text-white"
                  : "border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700"
              }`}
            >
              <div className="text-xs font-semibold flex items-center justify-between gap-2">
                <span>Lined Notebook Sheet (Beat-Synced)</span>
                {solverEngine === "paper_html" && (
                  <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                Handwritten sheet with cropped PDF figures + live ink annotations, compass/ruler
                drawings, and smooth downward scrolling.
              </p>
            </button>

            <button
              type="button"
              disabled={isSolvingPaper}
              onClick={() => onSolverEngineChange("manim")}
              className={`p-3 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-60 ${
                solverEngine === "manim"
                  ? "border-[#FF6B00] bg-[#FF6B00]/10 ring-1 ring-[#FF6B00]/40 text-white"
                  : "border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700"
              }`}
            >
              <div className="text-xs font-semibold flex items-center justify-between gap-2">
                <span>Classic Manim Paper (Python)</span>
                {solverEngine === "manim" && (
                  <Check className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                Generates editable Python Manim CE scenes rendered via Manim on your Dokploy server.
              </p>
            </button>
          </div>
        </div>

        {/* 2. Paper Surface Style (Always Retained — Selectable / Deselectable) */}
        <div className="space-y-2 pt-2 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                2. Paper Surface Style
              </span>
              {!paperStyle && (
                <span className="text-[11px] text-amber-300/90">
                  Deselected (default backdrop)
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={isSolvingPaper}
              onClick={() => onPaperStyleChange(paperStyle ? null : "lined_paper")}
              className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                paperStyle
                  ? "border-slate-700 bg-[#090D14] text-slate-300 hover:border-amber-400 hover:text-amber-300"
                  : "border-emerald-500/50 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              }`}
            >
              {paperStyle ? "Deselect" : "Select"}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {PAPER_STYLE_OPTIONS.map((opt) => {
              const active = paperStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isSolvingPaper}
                  aria-pressed={active}
                  onClick={() => onPaperStyleChange(active ? null : opt.id)}
                  className={`flex items-center gap-3 p-3 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-60 ${
                    active
                      ? "border-[#FF6B00] bg-[#FF6B00]/10 ring-1 ring-[#FF6B00]/40"
                      : "border-slate-800 bg-[#090D14] hover:border-slate-700 opacity-85 hover:opacity-100"
                  }`}
                >
                  {renderPaperSwatch(opt.id)}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-100 flex items-center justify-between gap-1">
                      <span className="truncate">{opt.label}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />}
                    </div>
                    <div className="text-[11px] text-slate-400 leading-snug line-clamp-2 mt-0.5">
                      {opt.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Original PDF Camera Framing (Extra Option — Selectable / Deselectable) */}
        <div className="space-y-2 pt-2 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                3. Original PDF Camera Framing
              </span>
              <span className="text-[11px] text-slate-500">
                {!cameraMode
                  ? "Deselected (uses default auto framing)"
                  : solverEngine === "direct_pdf"
                    ? "Active for Direct on Original PDF mode"
                    : "Used when Direct on Original PDF (iPad Style) mode is selected"}
              </span>
            </div>
            <button
              type="button"
              disabled={isSolvingPaper}
              onClick={() => onCameraModeChange(cameraMode ? null : "zoomed_question")}
              className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                cameraMode
                  ? "border-slate-700 bg-[#090D14] text-slate-300 hover:border-amber-400 hover:text-amber-300"
                  : "border-emerald-500/50 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              }`}
            >
              {cameraMode ? "Deselect" : "Select"}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isSolvingPaper}
              aria-pressed={cameraMode === "zoomed_question"}
              onClick={() =>
                onCameraModeChange(cameraMode === "zoomed_question" ? null : "zoomed_question")
              }
              className={`p-3 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-60 ${
                cameraMode === "zoomed_question"
                  ? "border-emerald-400 bg-emerald-500/10 ring-1 ring-emerald-400/40 text-white"
                  : "border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700 opacity-85 hover:opacity-100"
              }`}
            >
              <div className="text-xs font-semibold flex items-center justify-between gap-2">
                <span>Zoomed Question Pan (Recommended)</span>
                {cameraMode === "zoomed_question" && (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                YouTube-readable framing zoomed comfortably to page width, smoothly gliding down
                from printed question to diagram, working space, and dotted answer line.
              </p>
            </button>

            <button
              type="button"
              disabled={isSolvingPaper}
              aria-pressed={cameraMode === "full_page"}
              onClick={() => onCameraModeChange(cameraMode === "full_page" ? null : "full_page")}
              className={`p-3 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-60 ${
                cameraMode === "full_page"
                  ? "border-emerald-400 bg-emerald-500/10 ring-1 ring-emerald-400/40 text-white"
                  : "border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700 opacity-85 hover:opacity-100"
              }`}
            >
              <div className="text-xs font-semibold flex items-center justify-between gap-2">
                <span>Full A4 Page View</span>
                {cameraMode === "full_page" && (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                Keeps the entire original exam PDF page visible on screen while the pen writes
                directly into each blank working area and answer box.
              </p>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
          {/* Pen Style (Selectable / Deselectable) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  4. Writing Pen Animation
                </span>
                {penStyle === "none" && (
                  <span className="text-[11px] text-amber-300/90">Deselected (no pen overlay)</span>
                )}
              </div>
              <button
                type="button"
                disabled={isSolvingPaper}
                onClick={() => onPenStyleChange(penStyle === "none" ? "hand_pen" : "none")}
                className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                  penStyle !== "none"
                    ? "border-slate-700 bg-[#090D14] text-slate-300 hover:border-amber-400 hover:text-amber-300"
                    : "border-emerald-500/50 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                }`}
              >
                {penStyle !== "none" ? "Deselect" : "Select"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PEN_STYLE_OPTIONS.map((opt) => {
                const active = penStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isSolvingPaper}
                    aria-pressed={active}
                    onClick={() => onPenStyleChange(active ? "none" : opt.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      active
                        ? "border-[#FF6B00] bg-[#FF6B00]/10 text-white"
                        : "border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700 opacity-85 hover:opacity-100"
                    }`}
                  >
                    <div className="text-xs font-semibold flex items-center justify-between gap-1">
                      <span>{opt.label}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Output Mode */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              5. Video Output Format
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isSolvingPaper}
                onClick={() => onOutputModeChange("combined_lesson")}
                className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                  outputMode === "combined_lesson"
                    ? "border-[#FF6B00] bg-[#FF6B00]/10 text-white"
                    : "border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700"
                }`}
              >
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                  <span>One Full Video</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Every question becomes a scene stitched into 1 complete solved paper video.
                </p>
              </button>

              <button
                type="button"
                disabled={isSolvingPaper}
                onClick={() => onOutputModeChange("separate_queue")}
                className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                  outputMode === "separate_queue"
                    ? "border-[#FF6B00] bg-[#FF6B00]/10 text-white"
                    : "border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700"
                }`}
              >
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <ListOrdered className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                  <span>Separate Queue Videos</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Sends each question as its own project to Project Queue for separate MP4s.
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* 6. Tutor Question Explanation + Live Yellow Highlighter & 7. Speaker Persona (All Languages) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
          {/* 6. Explain & Highlight Question First (Selectable / Deselectable) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  6. Explain &amp; Highlight Question First
                </span>
                {!explainQuestionFirst && (
                  <span className="text-[11px] text-amber-300/90">Deselected</span>
                )}
              </div>
              <button
                type="button"
                disabled={isSolvingPaper}
                onClick={() => onExplainQuestionFirstChange(!explainQuestionFirst)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                  explainQuestionFirst
                    ? "border-slate-700 bg-[#090D14] text-slate-300 hover:border-amber-400 hover:text-amber-300"
                    : "border-emerald-500/50 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                }`}
              >
                {explainQuestionFirst ? "Deselect" : "Select"}
              </button>
            </div>
            <button
              type="button"
              disabled={isSolvingPaper}
              aria-pressed={explainQuestionFirst}
              onClick={() => onExplainQuestionFirstChange(!explainQuestionFirst)}
              className={`w-full p-3 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-60 ${
                explainQuestionFirst
                  ? "border-amber-400 bg-amber-400/10 ring-1 ring-amber-400/35 text-white"
                  : "border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700 opacity-85 hover:opacity-100"
              }`}
            >
              <div className="text-xs font-semibold flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Highlighter className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Live Yellow Highlighter Intro (All Languages)</span>
                </span>
                {explainQuestionFirst && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                Before writing the solution, the tutor explains what the question is asking in your
                selected language, sweeps a translucent yellow marker across key numbers &amp;
                phrases, then says &ldquo;Now let&apos;s start solving it&rdquo; and begins writing.
              </p>
            </button>
          </div>

          {/* 7. Speaker Persona & Native Accent (Synced with Left Panel — All Languages) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Mic className="w-3.5 h-3.5 text-emerald-400" />
                <span>7. Speaker Persona &amp; Accent</span>
              </span>
              <span className="text-[11px] text-emerald-400/90">
                {speakerPersona === "standard" ? "All Languages" : "Voice Design Active"}
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="relative">
                <select
                  aria-label="Speaker persona and accent for paper solver"
                  disabled={isSolvingPaper}
                  value={speakerPersona}
                  onChange={(e) => onSpeakerPersonaChange(e.target.value as SpeakerPersonaId)}
                  className="w-full appearance-none rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-2.5 pr-10 text-xs text-slate-100 focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {SPEAKER_PERSONA_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#0E1420] text-slate-100">
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                {SPEAKER_PERSONA_OPTIONS.find((p) => p.id === speakerPersona)?.description}
              </p>
              {speakerPersona === "custom" && (
                <input
                  type="text"
                  disabled={isSolvingPaper}
                  value={customSpeakerPersona}
                  onChange={(e) => onCustomSpeakerPersonaChange(e.target.value)}
                  placeholder="Describe accent & pronunciation (e.g. KSA native Muslim English teacher, native Spanish/Urdu/French tutor...)"
                  aria-label="Custom speaker persona"
                  className="w-full rounded-lg bg-[#090D14] border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Upload or Paste Paper Zone (shown when no paper extracted yet) */}
      {!parsedPaper && (
        <section className="rounded-xl border border-slate-800/90 bg-[#0E1420] p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
            <button
              type="button"
              onClick={() => setInputMode("file")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                inputMode === "file"
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <FileUp className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
              <span>Upload PDF or Paper Photo</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode("paste")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                inputMode === "paste"
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <ClipboardType className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
              <span>Paste Questions Text</span>
            </button>
          </div>

          {inputMode === "file" ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => !isParsingPaper && fileInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-8 sm:p-10 text-center transition-colors cursor-pointer ${
                isDragging
                  ? "border-[#FF6B00] bg-[#FF6B00]/10"
                  : "border-slate-700/90 bg-[#090D14] hover:border-slate-600"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_TYPES}
                className="hidden"
                onChange={(e) => {
                  handleFileSelected(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />

              {isParsingPaper ? (
                <div className="space-y-3 py-2">
                  <Loader2
                    className="w-9 h-9 text-[#FF6B00] animate-spin mx-auto"
                    aria-hidden="true"
                  />
                  <div className="text-sm font-semibold text-white">
                    Reading paper, rendering pages &amp; cropping figures...
                  </div>
                  <p className="text-xs text-slate-400">
                    Detecting equations, sub-parts, graph/diagram boxes, and language automatically.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-slate-800/90 border border-slate-700/80 flex items-center justify-center mx-auto">
                    <FileText className="w-6 h-6 text-[#FF6B00]" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-white">
                      Drop your PDF exam paper or worksheet photo here
                    </p>
                    <p className="text-xs text-slate-400">
                      Supports PDF, PNG, JPG, and WebP up to 12 MB · Auto-crops real exam diagrams,
                      graphs &amp; tables
                    </p>
                  </div>
                  <div className="pt-1">
                    <span className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] transition-colors">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      Choose PDF or Image File
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <textarea
                rows={7}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                disabled={isParsingPaper}
                placeholder={`Paste your exam paper or homework questions here, for example:\n\nQ1. Solve for x: 3x² - 12x + 9 = 0\nQ2. A right triangle has base 6 cm and height 8 cm. Find the hypotenuse and area.\nQ3. Find the derivative of f(x) = 4x³ - 2x + 7.`}
                className="w-full rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] resize-y"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  Gemini will split your pasted text into separate numbered questions.
                </span>
                <button
                  type="button"
                  disabled={isParsingPaper || !pasteText.trim()}
                  onClick={() => onParseRawPaperText(pasteText)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {isParsingPaper ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Extracting Questions...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Extract Questions</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {parsePaperError && (
            <div
              role="alert"
              className="rounded-lg border border-red-900/70 bg-red-950/30 px-3.5 py-3 text-xs text-red-200 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">{parsePaperError}</p>
            </div>
          )}
        </section>
      )}

      {/* Extracted Questions Review & Solve Section */}
      {parsedPaper && (
        <section className="space-y-4">
          {/* Paper Meta Card */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0E1420] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[220px] space-y-1">
                <label
                  htmlFor="paper-title-input"
                  className="text-[11px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  Paper / Lesson Title
                </label>
                <input
                  id="paper-title-input"
                  type="text"
                  value={parsedPaper.paperTitle}
                  disabled={isSolvingPaper}
                  onChange={(e) => onUpdatePaperTitle(e.target.value)}
                  className="w-full rounded-lg bg-[#090D14] border border-slate-800 px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:border-[#FF6B00]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 pt-4">
                <span className="px-2.5 py-1 rounded-md bg-slate-800/90 border border-slate-700/80 text-slate-200">
                  {parsedPaper.fileName}
                </span>
                {pageImages.length > 0 && (
                  <span className="px-2.5 py-1 rounded-md bg-cyan-950/60 border border-cyan-800/70 text-cyan-200 tabular-nums">
                    {pageImages.length} {pageImages.length === 1 ? "page" : "pages"} captured
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-md bg-slate-800/90 border border-slate-700/80 text-slate-300">
                  {parsedPaper.detectedLanguage}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-slate-800/90 border border-slate-700/80 text-slate-300 tabular-nums">
                  {aspectRatio}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">{parsedPaper.summary}</p>

            {/* Selection Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-200 tabular-nums">
                  {selectedCount} of {parsedPaper.questions.length} selected
                </span>
                <span className="text-slate-600">·</span>
                <button
                  type="button"
                  disabled={isSolvingPaper}
                  onClick={() => onSelectAllQuestions(true)}
                  className="text-slate-400 hover:text-[#FF6B00] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Select All
                </button>
                <span className="text-slate-600">·</span>
                <button
                  type="button"
                  disabled={isSolvingPaper}
                  onClick={() => onSelectAllQuestions(false)}
                  className="text-slate-400 hover:text-[#FF6B00] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Deselect All
                </button>
              </div>

              <button
                type="button"
                disabled={isSolvingPaper}
                onClick={onAddManualQuestion}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
                <span>Add Question</span>
              </button>
            </div>
          </div>

          {/* Live Solving Progress Card */}
          {isSolvingPaper && solveProgress && (
            <div className="rounded-xl border border-[#FF6B00]/50 bg-[#FF6B00]/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Loader2 className="w-4 h-4 text-[#FF6B00] animate-spin shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Solving &amp; Verifying Beat-Synced Paper Solution{" "}
                      {solveProgress.currentIndex + 1} of {solveProgress.total}
                    </div>
                    <div className="text-xs text-slate-300">{solveProgress.currentLabel}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCancelSolve}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-200 bg-red-950/50 hover:bg-red-950/80 border border-red-800/70 transition-colors cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              </div>

              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#FF6B00] transition-all duration-300"
                  style={{
                    width: `${Math.max(
                      8,
                      Math.round(
                        (solveProgress.completedAnswers.length / Math.max(1, solveProgress.total)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>

              {solveProgress.completedAnswers.length > 0 && (
                <div className="space-y-1 pt-1">
                  {solveProgress.completedAnswers.map((done) => (
                    <div
                      key={done.questionId}
                      className="flex items-center gap-2 text-xs text-emerald-300"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-semibold">{done.number}:</span>
                      <span className="text-slate-200 truncate">
                        {done.answerSummary || "Beat-synced handwriting solution ready"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {solvePaperError && (
            <div
              role="alert"
              className="rounded-lg border border-red-900/70 bg-red-950/30 px-3.5 py-3 text-xs text-red-200 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">{solvePaperError}</p>
            </div>
          )}

          {/* Question Cards List */}
          <div className="space-y-3">
            {parsedPaper.questions.map((q) => {
              const solvedBadge = solveProgress?.completedAnswers.find(
                (a) => a.questionId === q.id
              );
              return (
                <div
                  key={q.id}
                  className={`rounded-xl border p-4 transition-colors ${
                    q.selected
                      ? "border-slate-700/90 bg-[#0E1420]"
                      : "border-slate-800/70 bg-[#090D14]/60 opacity-65"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={q.selected}
                      disabled={isSolvingPaper}
                      onChange={() => onToggleQuestion(q.id)}
                      aria-label={`Select ${q.number}`}
                      className="mt-1.5 rounded border-slate-700 bg-[#090D14] accent-[#FF6B00] cursor-pointer"
                    />

                    <div className="flex-1 min-w-0 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={q.number}
                          disabled={isSolvingPaper}
                          onChange={(e) => onUpdateQuestion(q.id, { number: e.target.value })}
                          className="w-16 rounded-md bg-[#090D14] border border-slate-800 px-2 py-1 text-xs font-bold text-[#FF6B00] focus:outline-none focus:border-[#FF6B00]"
                        />
                        <input
                          type="text"
                          value={q.title}
                          disabled={isSolvingPaper}
                          onChange={(e) => onUpdateQuestion(q.id, { title: e.target.value })}
                          className="flex-1 min-w-[160px] rounded-md bg-[#090D14] border border-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-100 focus:outline-none focus:border-[#FF6B00]"
                        />
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide ${
                            q.difficulty === "hard"
                              ? "bg-red-950/60 text-red-300 border border-red-900/60"
                              : q.difficulty === "easy"
                                ? "bg-emerald-950/60 text-emerald-300 border border-emerald-900/60"
                                : "bg-amber-950/60 text-amber-300 border border-amber-900/60"
                          }`}
                        >
                          {q.difficulty}
                        </span>
                        {pageImages.length > 0 ? (
                          <select
                            value={Math.min(pageImages.length, Math.max(1, q.pageNumber ?? 1))}
                            disabled={isSolvingPaper}
                            aria-label={`PDF page for ${q.number}`}
                            onChange={(e) =>
                              onUpdateQuestion(q.id, { pageNumber: Number(e.target.value) })
                            }
                            className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800/90 text-slate-200 border border-slate-700/80 focus:outline-none focus:border-emerald-400 cursor-pointer"
                          >
                            {pageImages.map((_, pIdx) => (
                              <option key={pIdx} value={pIdx + 1}>
                                Page {pIdx + 1}
                              </option>
                            ))}
                          </select>
                        ) : q.pageNumber ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800/80 text-slate-400">
                            p.{q.pageNumber}
                          </span>
                        ) : null}
                        {q.hasDiagram && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-sky-950/60 text-sky-300 border border-sky-900/60">
                            <ImageIcon className="w-3 h-3" />
                            Figure
                          </span>
                        )}
                        {solvedBadge && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-950/70 text-emerald-300 border border-emerald-800/70">
                            <CheckCircle2 className="w-3 h-3" />
                            Solved
                          </span>
                        )}
                      </div>

                      <textarea
                        rows={2}
                        value={q.questionText}
                        disabled={isSolvingPaper}
                        onChange={(e) => onUpdateQuestion(q.id, { questionText: e.target.value })}
                        placeholder="Question statement..."
                        className="w-full rounded-lg bg-[#090D14] border border-slate-800 px-3 py-2 text-xs leading-relaxed text-slate-200 focus:outline-none focus:border-[#FF6B00] resize-y"
                      />

                      {/* Direct-on-PDF Original Page Preview OR Notebook Cropped Figure Adjuster */}
                      {solverEngine === "direct_pdf" && pageImages.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-900/50 bg-emerald-950/15 p-2.5">
                          <img
                            src={
                              pageImages[
                                Math.min(pageImages.length - 1, Math.max(0, (q.pageNumber ?? 1) - 1))
                              ]
                            }
                            alt={`Original PDF page ${q.pageNumber ?? 1} for ${q.number}`}
                            className="h-20 w-14 object-cover object-top rounded border border-slate-700/80 bg-white shrink-0"
                          />
                          <div className="flex-1 min-w-[180px] space-y-1">
                            <div className="text-xs font-medium text-emerald-200">
                              Solves directly on Original PDF Page{" "}
                              {Math.min(pageImages.length, Math.max(1, q.pageNumber ?? 1))}
                            </div>
                            <p className="text-[11px] text-slate-400 leading-snug">
                              Writes blue/red/green ink straight into this page&apos;s blank working
                              spaces, printed diagrams, tables, grids, and dotted answer lines.
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={isSolvingPaper}
                            onClick={() => openCropModal(q)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-cyan-200 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-800/70 transition-colors shrink-0 cursor-pointer"
                          >
                            <Crop className="w-3 h-3" />
                            <span>{q.croppedImageDataUrl ? "Adjust Crop" : "Crop Figure"}</span>
                          </button>
                        </div>
                      ) : (q.croppedImageDataUrl || pageImages.length > 0) ? (
                        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800/90 bg-[#090D14] p-2.5">
                          {q.croppedImageDataUrl ? (
                            <>
                              <img
                                src={q.croppedImageDataUrl}
                                alt={`Cropped figure for ${q.number}`}
                                className="h-20 max-w-[180px] object-contain rounded border border-slate-700/80 bg-white p-1 shrink-0"
                              />
                              <div className="flex-1 min-w-[180px] space-y-1.5">
                                <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={q.includeCroppedImage !== false}
                                    disabled={isSolvingPaper}
                                    onChange={(e) =>
                                      onUpdateQuestion(q.id, {
                                        includeCroppedImage: e.target.checked,
                                      })
                                    }
                                    className="rounded border-slate-700 accent-cyan-400 cursor-pointer"
                                  />
                                  <span>
                                    Keep paper screenshot on solved sheet &amp; annotate on it
                                  </span>
                                </label>
                                <div className="flex flex-wrap items-center gap-2">
                                  {pageImages.length > 0 && (
                                    <button
                                      type="button"
                                      disabled={isSolvingPaper}
                                      onClick={() => openCropModal(q)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-cyan-200 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-800/70 transition-colors cursor-pointer"
                                    >
                                      <Crop className="w-3 h-3" />
                                      <span>Adjust Crop</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={isSolvingPaper}
                                    onClick={() =>
                                      onUpdateQuestion(q.id, {
                                        croppedImageDataUrl: undefined,
                                        includeCroppedImage: false,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-400 hover:text-red-300 transition-colors cursor-pointer"
                                  >
                                    Remove Screenshot
                                  </button>
                                </div>
                              </div>
                            </>
                          ) : (
                            <div className="flex items-center justify-between w-full gap-2">
                              <span className="text-[11px] text-slate-400">
                                {q.hasDiagram
                                  ? "No auto-crop matched this figure — drag a box on the PDF page to attach it."
                                  : "Optional: crop a figure, table, or printed question block from the uploaded PDF."}
                              </span>
                              <button
                                type="button"
                                disabled={isSolvingPaper}
                                onClick={() => openCropModal(q)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium text-cyan-200 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-800/70 transition-colors shrink-0 cursor-pointer"
                              >
                                <Crop className="w-3 h-3" />
                                <span>Crop from Paper</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ) : null}

                      {q.hasDiagram && (
                        <input
                          type="text"
                          value={q.diagramDescription ?? ""}
                          disabled={isSolvingPaper}
                          onChange={(e) =>
                            onUpdateQuestion(q.id, { diagramDescription: e.target.value })
                          }
                          placeholder="Diagram details (e.g. Distance-time graph stage BC from 12 km to 30 km in 45 min)"
                          className="w-full rounded-lg bg-[#090D14] border border-slate-800 px-3 py-1.5 text-[11px] text-sky-200 placeholder:text-slate-500 focus:outline-none focus:border-[#FF6B00]"
                        />
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isSolvingPaper}
                      onClick={() => onRemoveQuestion(q.id)}
                      title="Remove question"
                      className="p-1.5 rounded-md text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Primary Solve Action Bar */}
          <div className="sticky bottom-4 z-10 rounded-xl border border-slate-700/90 bg-[#0E1420]/95 backdrop-blur-md p-4 shadow-xl flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              <span className="font-semibold text-white">{selectedCount}</span>{" "}
              {selectedCount === 1 ? "question" : "questions"} ready ·{" "}
              <span className="text-slate-400">
                {solverEngine === "direct_pdf"
                  ? `Direct on Original PDF (${
                      cameraMode === "full_page"
                        ? "Full A4 Page"
                        : cameraMode === "zoomed_question"
                          ? "Zoomed Pan"
                          : "Auto Framing"
                    })`
                  : solverEngine === "paper_html"
                    ? `Lined Notebook · ${PAPER_STYLE_OPTIONS.find((p) => p.id === paperStyle)?.label ?? "Default Paper"}`
                    : `Manim Paper · ${PAPER_STYLE_OPTIONS.find((p) => p.id === paperStyle)?.label ?? "Default Paper"}`}
                {penStyle === "none" ? " · No Pen Overlay" : ""}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isSolvingPaper || selectedCount === 0}
                onClick={() => onSolveSelected(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isSolvingPaper ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>
                      {solverEngine === "direct_pdf"
                        ? "Writing Directly on PDF Paper..."
                        : "Solving with Real Handwriting..."}
                    </span>
                  </>
                ) : (
                  <>
                    <PenTool className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {outputMode === "separate_queue"
                        ? `Solve & Send ${selectedCount} to Project Queue`
                        : solverEngine === "direct_pdf"
                          ? selectedCount === parsedPaper.questions.length && selectedCount > 1
                            ? `Solve Full Paper (${selectedCount} Qs) on Original PDF`
                            : `Solve ${selectedCount} ${selectedCount === 1 ? "Question" : "Questions"} on Original PDF`
                          : `Solve ${selectedCount} ${selectedCount === 1 ? "Question" : "Questions"} on Paper`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Interactive Paper Screenshot Cropper Modal */}
      {croppingQuestion && pageImages.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Crop figure for ${croppingQuestion.number}`}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-[#0E1420] border border-slate-700 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Crop Screenshot from Paper — {croppingQuestion.number}: {croppingQuestion.title}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Click and drag over the diagram, graph, table, or question block you want kept on
                  the solved sheet.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {pageImages.length > 1 && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-400">Page:</span>
                    <select
                      value={cropPageIndex}
                      onChange={(e) => {
                        setCropPageIndex(Number(e.target.value));
                        setDragStart(null);
                        setDragCurrent(null);
                      }}
                      className="rounded bg-[#090D14] border border-slate-700 px-2 py-1 text-xs text-slate-200"
                    >
                      {pageImages.map((_, idx) => (
                        <option key={idx} value={idx}>
                          Page {idx + 1} of {pageImages.length}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setCropQuestionId(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 bg-[#070B12] flex justify-center">
              <div
                className="relative inline-block select-none cursor-crosshair"
                onMouseDown={(e) => {
                  const pos = getNormalizedPointerPos(e);
                  if (!pos) return;
                  setDragStart(pos);
                  setDragCurrent(pos);
                }}
                onMouseMove={(e) => {
                  if (!dragStart) return;
                  const pos = getNormalizedPointerPos(e);
                  if (pos) setDragCurrent(pos);
                }}
                onMouseUp={() => {
                  // Keep selection box visible for confirmation
                }}
              >
                <img
                  ref={cropImgRef}
                  src={pageImages[cropPageIndex]}
                  alt={`Paper page ${cropPageIndex + 1}`}
                  draggable={false}
                  className="max-h-[65vh] w-auto rounded border border-slate-700 bg-white block"
                />

                {activeSelectionBox && (
                  <div
                    className="absolute border-2 border-cyan-400 bg-cyan-400/20 pointer-events-none"
                    style={{
                      top: `${activeSelectionBox[0] / 10}%`,
                      left: `${activeSelectionBox[1] / 10}%`,
                      height: `${(activeSelectionBox[2] - activeSelectionBox[0]) / 10}%`,
                      width: `${(activeSelectionBox[3] - activeSelectionBox[1]) / 10}%`,
                    }}
                  />
                )}
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-400">
                {activeSelectionBox
                  ? "Selection ready — click Save Crop to attach this figure."
                  : "Drag a rectangle across any diagram or question area above."}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCropQuestionId(null)}
                  className="px-3 py-1.5 rounded-lg text-xs text-slate-300 bg-slate-800 hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    !activeSelectionBox ||
                    activeSelectionBox[2] - activeSelectionBox[0] < 25 ||
                    activeSelectionBox[3] - activeSelectionBox[1] < 35
                  }
                  onClick={() => void handleConfirmManualCrop()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>Save Crop</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
