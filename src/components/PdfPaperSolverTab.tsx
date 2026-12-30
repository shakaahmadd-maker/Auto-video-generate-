import { useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardType,
  FileText,
  FileUp,
  Image as ImageIcon,
  Layers,
  ListOrdered,
  Loader2,
  PenTool,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import {
  PAPER_STYLE_OPTIONS,
  PEN_STYLE_OPTIONS,
  type AspectRatio,
  type ExtractedPaperQuestion,
  type PaperStyle,
  type ParsedPaperData,
  type PenStyle,
  type VoiceId,
} from "../types";

export interface SolvedPaperProgress {
  total: number;
  currentIndex: number;
  currentLabel: string;
  completedAnswers: Array<{ questionId: string; number: string; answerSummary: string }>;
}

interface PdfPaperSolverTabProps {
  parsedPaper: ParsedPaperData | null;
  paperStyle: PaperStyle;
  onPaperStyleChange: (style: PaperStyle) => void;
  penStyle: PenStyle;
  onPenStyleChange: (style: PenStyle) => void;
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
        "number" | "title" | "questionText" | "diagramDescription" | "hasDiagram"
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

  const selectedCount = parsedPaper
    ? parsedPaper.questions.filter((q) => q.selected && q.questionText.trim()).length
    : 0;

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
              PDF Exam Paper Solver &amp; Writing Pen
            </h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
            Upload a PDF worksheet, exam paper, or photo scan. Gemini extracts every question and
            animates step-by-step solutions on paper with a live moving writing pen, synced teacher
            voiceover, and automatic page scrolling.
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

      {/* Paper Surface, Pen Style & Output Mode Configuration */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0E1420] p-4 sm:p-5 space-y-4">
        <div className="space-y-2">
          <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
            1. Paper Surface Style
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {PAPER_STYLE_OPTIONS.map((opt) => {
              const active = paperStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isSolvingPaper}
                  onClick={() => onPaperStyleChange(opt.id)}
                  className={`flex items-center gap-3 p-3 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-60 ${
                    active
                      ? "border-[#FF6B00] bg-[#FF6B00]/10 ring-1 ring-[#FF6B00]/40"
                      : "border-slate-800 bg-[#090D14] hover:border-slate-700"
                  }`}
                >
                  {renderPaperSwatch(opt.id)}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100 truncate">{opt.label}</div>
                    <div className="text-[11px] text-slate-400 leading-snug line-clamp-2 mt-0.5">
                      {opt.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 border-t border-slate-800/80">
          {/* Pen Style */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              2. Writing Pen Animation
            </span>
            <div className="grid grid-cols-2 gap-2">
              {PEN_STYLE_OPTIONS.map((opt) => {
                const active = penStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isSolvingPaper}
                    onClick={() => onPenStyleChange(opt.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      active
                        ? "border-[#FF6B00] bg-[#FF6B00]/10 text-white"
                        : "border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700"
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
              3. Video Output Format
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
                    Reading paper &amp; extracting all questions...
                  </div>
                  <p className="text-xs text-slate-400">
                    Detecting equations, sub-parts, diagrams, and language automatically.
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
                      Supports PDF, PNG, JPG, and WebP up to 12 MB (Math, Physics, Chemistry,
                      Arabic, Urdu, English)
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
                      Designing Writing-Pen Solution {solveProgress.currentIndex + 1} of{" "}
                      {solveProgress.total}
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
                      Math.round((solveProgress.completedAnswers.length / Math.max(1, solveProgress.total)) * 100)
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
                        {done.answerSummary || "Step-by-step pen animation ready"}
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
                        {q.hasDiagram && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-sky-950/60 text-sky-300 border border-sky-900/60">
                            <ImageIcon className="w-3 h-3" />
                            Diagram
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

                      {q.hasDiagram && (
                        <input
                          type="text"
                          value={q.diagramDescription ?? ""}
                          disabled={isSolvingPaper}
                          onChange={(e) =>
                            onUpdateQuestion(q.id, { diagramDescription: e.target.value })
                          }
                          placeholder="Diagram details (e.g. Right triangle ABC with base 6 cm, height 8 cm)"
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
                {PAPER_STYLE_OPTIONS.find((p) => p.id === paperStyle)?.label} +{" "}
                {PEN_STYLE_OPTIONS.find((p) => p.id === penStyle)?.label}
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
                    <span>Solving with Writing Pen...</span>
                  </>
                ) : (
                  <>
                    <PenTool className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {outputMode === "separate_queue"
                        ? `Solve & Send ${selectedCount} to Project Queue`
                        : `Solve ${selectedCount} ${selectedCount === 1 ? "Question" : "Questions"} with Writing Pen`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
