import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Clapperboard, FileText, Film, Loader2, Sparkles } from "lucide-react";
import type {
  AspectRatio,
  ExamBoardId,
  PaperArchetypeId,
  PaperJobRecord,
  SavedVideoItem,
  ScienceSubject,
  SpeakerPersonaId,
  StudioTheme,
  VoiceId,
} from "../types";
import {
  detectExamBoardFromText,
  normalizeExamBoardId,
  normalizePaperArchetypeId,
} from "../data/examBoards";
import {
  analyzeDokployPdfLayout,
  getDokployPaperJob,
  getDokployPdfPageImageJson,
  listDokployPaperJobs,
  uploadDokployLongPdf,
} from "../utils/dokployDb";
import {
  cropRegionFromPageImage,
  inspectPdfPageCount,
  isValidBoundingBox,
  renderPdfPageRangeToImages,
} from "../utils/pdfPageRenderer";
import { SphereForcesDiagramExample } from "./paperWorkflow/AnimatedDiagramOverlay";
import { HandwritingPadModal } from "./paperWorkflow/HandwritingPadModal";
import { PaperStepOutput } from "./paperWorkflow/PaperStepOutput";
import { PaperStepPlan } from "./paperWorkflow/PaperStepPlan";
import { PaperStepRender } from "./paperWorkflow/PaperStepRender";
import {
  createDefaultPaperPlanSettings,
  createPaperQuestionId,
  mergeParsedChunkQuestions,
  normalizeDetectedSubject,
  type ChunkParseProgress,
  type CuratedPaperQuestion,
  type PaperPlanSettings,
  type PaperWorkflowStep,
  type ParsedChunkApiQuestion,
} from "./paperWorkflow/types";

interface PdfPaperWorkflowTabsProps {
  theme: StudioTheme;
  backendUrl: string;
  isConnected: boolean;
  defaultAspectRatio: AspectRatio;
  defaultVoice: VoiceId;
  defaultSpeakerPersona: SpeakerPersonaId;
  defaultCustomSpeakerPersona: string;
  defaultSubtitles?: boolean;
  savedVideos: SavedVideoItem[];
  loadingVideos: boolean;
  videosError: string | null;
  onVideosSaved: () => Promise<void>;
  onRenameVideo: (id: string, newTitle: string) => Promise<void>;
  onDeleteVideo: (id: string) => Promise<void>;
  onClearAllVideos: () => Promise<void>;
  onOpenInVideoEditor?: (item: SavedVideoItem, blob: Blob) => void;
  onOpenBackendSetup: () => void;
}

const ACTIVE_PAPER_JOB_STORAGE_KEY = "manimstudio_active_paper_job_v1";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || "");
      const idx = str.indexOf(",");
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(new Error("Could not read file contents."));
    reader.readAsDataURL(file);
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file contents."));
    reader.readAsDataURL(file);
  });
}

export const PdfPaperWorkflowTabs: React.FC<PdfPaperWorkflowTabsProps> = ({
  theme,
  backendUrl,
  isConnected,
  defaultAspectRatio,
  defaultVoice,
  defaultSpeakerPersona,
  defaultCustomSpeakerPersona,
  defaultSubtitles = true,
  savedVideos,
  loadingVideos,
  videosError,
  onVideosSaved,
  onRenameVideo,
  onDeleteVideo,
  onClearAllVideos,
  onOpenInVideoEditor,
  onOpenBackendSetup,
}) => {
  const isLight = theme === "light";

  // Hoisted 3-step active stage (zero state loss across tab transitions)
  const [activeStep, setActiveStep] = useState<PaperWorkflowStep>("plan");

  // Step 1 hoisted document & curated questions state
  const uploadedFileRef = useRef<File | null>(null);
  const cachedPagesRef = useRef<Map<number, string>>(new Map());
  const parseAbortRef = useRef<AbortController | null>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(0);
  const [dokployPaperId, setDokployPaperId] = useState<string | null>(null);
  const [ingestionMode, setIngestionMode] = useState<
    "idle" | "dokploy_pymupdf" | "client_chunk" | "image" | "text"
  >("idle");
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);

  const [totalPages, setTotalPages] = useState<number>(0);
  const [startPage, setStartPage] = useState<number>(1);
  const [endPage, setEndPage] = useState<number>(1);
  const [skipCoverPage, setSkipCoverPage] = useState<boolean>(false);

  const [paperTitle, setPaperTitle] = useState<string>("");
  const [detectedSubject, setDetectedSubject] = useState<ScienceSubject>("mathematics");
  const [detectedLanguage, setDetectedLanguage] = useState<string>("English");
  const [detectedExamBoard, setDetectedExamBoard] = useState<ExamBoardId>("auto");
  const [extractionMethod, setExtractionMethod] = useState<"none" | "pymupdf" | "vision">("none");
  const [detectedArchetype, setDetectedArchetype] = useState<PaperArchetypeId>("auto");
  const [questions, setQuestions] = useState<CuratedPaperQuestion[]>([]);
  const [parseProgress, setParseProgress] = useState<ChunkParseProgress | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [handwritingPadQId, setHandwritingPadQId] = useState<string | null>(null);
  const [handwritingPadPageImg, setHandwritingPadPageImg] = useState<string | null>(null);
  const [loadingHandwritingPage, setLoadingHandwritingPage] = useState(false);
  const [showDiagramDemo, setShowDiagramDemo] = useState(false);

  // Hoisted solving + packaging settings (defaults: Direct-on-PDF + Overflow, Both Clips + Master)
  const [settings, setSettings] = useState<PaperPlanSettings>(() =>
    createDefaultPaperPlanSettings({
      aspectRatio: defaultAspectRatio,
      voice: defaultVoice,
      speakerPersona: defaultSpeakerPersona,
      customSpeakerPersona: defaultCustomSpeakerPersona,
      subtitles: defaultSubtitles,
    })
  );

  // Step 2 & 3 hoisted server-side background job state (mobile-safe!)
  const [activeJobId, setActiveJobId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_PAPER_JOB_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [liveJob, setLiveJob] = useState<PaperJobRecord | null>(null);
  const [recentJobs, setRecentJobs] = useState<PaperJobRecord[]>([]);
  const [isStartingJob, setIsStartingJob] = useState(false);
  const [jobError, setJobError] = useState<string | null>(null);
  const lastNotifiedJobDoneRef = useRef<string | null>(null);
  const lastSavedCountRef = useRef<number>(0);

  const selectedQuestions = useMemo(
    () => questions.filter((q) => q.selected),
    [questions]
  );

  // Load recent paper jobs from Dokploy SQLite
  const refreshRecentJobs = useCallback(async () => {
    if (!isConnected || !backendUrl) return;
    try {
      const jobs = await listDokployPaperJobs(backendUrl, 15);
      setRecentJobs(jobs);
    } catch {
      // Pre-v5.3.0 container — non-fatal
    }
  }, [backendUrl, isConnected]);

  useEffect(() => {
    void refreshRecentJobs();
  }, [refreshRecentJobs]);

  // Poll active background paper job from Express orchestrator / Dokploy SQLite
  useEffect(() => {
    if (!activeJobId) return;
    let cancelled = false;
    let timer: number | null = null;

    const poll = async () => {
      try {
        const qs = backendUrl
          ? `?renderer_url=${encodeURIComponent(backendUrl)}`
          : "";
        const res = await fetch(
          `/api/paper-jobs/${encodeURIComponent(activeJobId)}${qs}`,
          { method: "GET" }
        );
        if (!res.ok) {
          if (res.status === 404) {
            try {
              localStorage.removeItem(ACTIVE_PAPER_JOB_STORAGE_KEY);
            } catch {
              // ignore
            }
            return;
          }
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as { job?: PaperJobRecord };
        if (cancelled || !data.job) return;
        const job = data.job;
        setLiveJob(job);

        // Refresh Saved Videos immediately as each individual question finishes saving
        if (job.completed_items > lastSavedCountRef.current) {
          lastSavedCountRef.current = job.completed_items;
          void onVideosSaved();
        }

        const isTerminal =
          job.status === "done" ||
          job.status === "partial_error" ||
          job.status === "cancelled" ||
          job.status === "error";

        if (isTerminal) {
          try {
            localStorage.removeItem(ACTIVE_PAPER_JOB_STORAGE_KEY);
          } catch {
            // ignore
          }
          const notifyKey = `${job.job_id}:${job.updated_at}:${job.completed_items}:${job.master_video_id || ""}`;
          if (lastNotifiedJobDoneRef.current !== notifyKey) {
            lastNotifiedJobDoneRef.current = notifyKey;
            if (job.completed_items > 0 || job.master_video_id) {
              await onVideosSaved();
            }
            await refreshRecentJobs();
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

    const onVis = () => {
      if (document.visibilityState === "visible" && !cancelled) {
        if (timer) window.clearTimeout(timer);
        void poll();
      }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [activeJobId, backendUrl, onVideosSaved, refreshRecentJobs]);

  // Step 1: Upload PDF (1-200+ pages) or Image
  const handleUploadFile = useCallback(
    async (file: File) => {
      parseAbortRef.current?.abort();
      setParseError(null);
      setParseProgress(null);
      setQuestions([]);
      setExtractionMethod("none");
      cachedPagesRef.current.clear();
      uploadedFileRef.current = file;
      setFileName(file.name);
      setFileSizeBytes(file.size);
      setDokployPaperId(null);

      const cleanBaseTitle = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
      setPaperTitle(cleanBaseTitle || "Exam Paper Solution");

      // Immediate filename-based Exam Board & Sub-Paper detection (e.g. 9702_s24_qp_11.pdf, 0580_m24_qp_42.pdf)
      const hint = detectExamBoardFromText(file.name);
      setDetectedExamBoard(hint.board);
      setDetectedArchetype(hint.archetype);
      setSettings((prev) => ({
        ...prev,
        examBoard: hint.board !== "auto" ? hint.board : prev.examBoard,
        paperArchetype: hint.archetype !== "auto" ? hint.archetype : prev.paperArchetype,
      }));

      const mime = (file.type || "").toLowerCase();
      setIsUploadingPdf(true);

      try {
        if (mime.startsWith("image/")) {
          const dataUrl = await fileToDataUrl(file);
          cachedPagesRef.current.set(1, dataUrl);
          setIngestionMode("image");
          setTotalPages(1);
          setStartPage(1);
          setEndPage(1);
          setSkipCoverPage(false);
          return;
        }

        // PDF file: attempt Dokploy v5.3.0 PyMuPDF upload first when connected (supports 1..200+ pages off-browser)
        let usedDokploy = false;
        if (isConnected && backendUrl && file.size <= 58 * 1024 * 1024) {
          try {
            const pdfBase64 = await fileToBase64(file);
            const info = await uploadDokployLongPdf(backendUrl, {
              filename: file.name,
              title: cleanBaseTitle || file.name,
              pdfBase64,
            });
            if (info.paper_id && info.has_pymupdf && info.total_pages > 0) {
              setDokployPaperId(info.paper_id);
              setIngestionMode("dokploy_pymupdf");
              setTotalPages(info.total_pages);
              setStartPage(1);
              setEndPage(info.total_pages);
              setSkipCoverPage(false);
              usedDokploy = true;
            }
          } catch {
            // Gracefully fall back to unlimited lazy client-side 5-page chunking
          }
        }

        if (!usedDokploy) {
          const count = await inspectPdfPageCount(file);
          setIngestionMode("client_chunk");
          setTotalPages(count);
          setStartPage(1);
          setEndPage(count);
          setSkipCoverPage(false);
        }
      } catch (err) {
        setParseError(
          err instanceof Error ? err.message : "Could not inspect the uploaded PDF file."
        );
      } finally {
        setIsUploadingPdf(false);
      }
    },
    [backendUrl, isConnected]
  );

  // Step 1: Parse Raw Text fallback
  const handleParseRawText = useCallback(async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    parseAbortRef.current?.abort();
    const ctrl = new AbortController();
    parseAbortRef.current = ctrl;

    setParseError(null);
    setFileName("Pasted Exam Paper.txt");
    setFileSizeBytes(trimmed.length);
    setIngestionMode("text");
    setDokployPaperId(null);
    setTotalPages(0);
    setParseProgress({
      active: true,
      currentChunkStart: 1,
      currentChunkEnd: 1,
      rangeStart: 1,
      rangeEnd: 1,
      scannedPages: 0,
      totalInRange: 1,
      foundCount: 0,
      statusText: "Extracting questions from pasted text...",
    });

    try {
      const res = await fetch("/api/parse-paper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raw_text: trimmed,
          file_name: "Pasted Exam Paper",
          ai_model_tier: settings.aiModelTier,
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to parse text (HTTP ${res.status})`);
      }
      const data = (await res.json()) as {
        paper_title?: string;
        detected_subject?: string;
        detected_language?: string;
        questions?: ParsedChunkApiQuestion[];
      };
      if (data.paper_title) setPaperTitle(data.paper_title);
      if (data.detected_subject) {
        setDetectedSubject(normalizeDetectedSubject(data.detected_subject));
      }
      if (data.detected_language) setDetectedLanguage(data.detected_language);

      const mapped: CuratedPaperQuestion[] = (data.questions || []).map((q, idx) => ({
        id: createPaperQuestionId(),
        number: q.number || `Q${idx + 1}`,
        title: q.title || `Question ${idx + 1}`,
        questionText: q.question_text || "",
        difficulty: q.difficulty || "medium",
        hasDiagram: Boolean(q.has_diagram),
        diagramDescription: q.diagram_description || "",
        pageNumber: 1,
        pageNumbers: [1],
        selected: true,
      }));
      setQuestions(mapped);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setParseError(err instanceof Error ? err.message : "Failed to parse raw paper text.");
      }
    } finally {
      setParseProgress(null);
    }
  }, [settings.aiModelTier]);

  // Step 1: Hybrid PyMuPDF instant layout extraction (digital PDFs, $0 AI) with automatic Gemini Vision fallback (scanned PDFs / images)
  const handleRunChunkExtraction = useCallback(async (forceVision = false) => {
    if (totalPages <= 0) return;
    parseAbortRef.current?.abort();
    const ctrl = new AbortController();
    parseAbortRef.current = ctrl;

    const rStart = Math.max(1, Math.min(totalPages, startPage));
    const rEnd = Math.max(rStart, Math.min(totalPages, endPage));
    const totalInRange = rEnd - rStart + 1;

    setParseError(null);
    setExtractionMethod("none");
    let accumulated: CuratedPaperQuestion[] = [];
    setQuestions([]);

    // 5-page window with 1-page overlap (step = 4) for seamless cross-page continuity
    const WINDOW_SIZE = 5;
    const STEP = 4;
    let firstMetaApplied = false;

    try {
      // Fast Path: Native PyMuPDF layout & exact bounding-box extraction (<1s, $0 AI)
      if (!forceVision && ingestionMode === "dokploy_pymupdf" && dokployPaperId && backendUrl) {
        setParseProgress({
          active: true,
          currentChunkStart: rStart,
          currentChunkEnd: rEnd,
          rangeStart: rStart,
          rangeEnd: rEnd,
          scannedPages: 0,
          totalInRange,
          foundCount: 0,
          statusText: `Analyzing PDF structure natively with PyMuPDF (${totalInRange} ${totalInRange === 1 ? "page" : "pages"})...`,
        });
        try {
          const layout = await analyzeDokployPdfLayout(
            backendUrl,
            dokployPaperId,
            {
              startPage: rStart,
              endPage: rEnd,
              skipCoverPage,
            },
            ctrl.signal
          );
          if (ctrl.signal.aborted) return;

          if (!layout.fallback_to_vision && Array.isArray(layout.questions) && layout.questions.length > 0) {
            if (layout.paper_title && layout.paper_title !== fileName) {
              setPaperTitle(layout.paper_title);
            }
            if (layout.detected_subject && layout.detected_subject !== "auto") {
              setDetectedSubject(normalizeDetectedSubject(layout.detected_subject));
            }
            if (layout.detected_language) {
              setDetectedLanguage(layout.detected_language);
            }
            const boardFromLayout = normalizeExamBoardId(layout.detected_exam_board);
            const archFromLayout = normalizePaperArchetypeId(layout.detected_paper_archetype);
            if (boardFromLayout !== "auto") {
              setDetectedExamBoard(boardFromLayout);
              setSettings((prev) =>
                prev.examBoard === "auto" ? { ...prev, examBoard: boardFromLayout } : prev
              );
            }
            if (archFromLayout !== "auto") {
              setDetectedArchetype(archFromLayout);
              setSettings((prev) =>
                prev.paperArchetype === "auto" ? { ...prev, paperArchetype: archFromLayout } : prev
              );
            }

            const normalizedLayoutQuestions: ParsedChunkApiQuestion[] = layout.questions.map(
              (q, idx) => ({
                number: q.number || `Q${idx + 1}`,
                title: q.title || `Question ${idx + 1}`,
                question_text: q.question_text || "",
                difficulty: q.difficulty || "medium",
                has_diagram: Boolean(q.has_diagram),
                diagram_description: q.diagram_description || "",
                page_number: q.page_number || rStart,
                page_numbers:
                  Array.isArray(q.page_numbers) && q.page_numbers.length > 0
                    ? q.page_numbers
                    : [q.page_number || rStart],
                continues_from_previous: Boolean(q.continues_from_previous),
                question_box: q.question_box || undefined,
                figure_box: q.figure_box || undefined,
              })
            );
            const mapped = mergeParsedChunkQuestions([], normalizedLayoutQuestions);
            setQuestions(mapped);
            setExtractionMethod("pymupdf");
            return;
          }
        } catch (pyErr) {
          if ((pyErr as Error)?.name === "AbortError") return;
          // Scanned PDF or older Dokploy container (< v5.5.0): seamlessly fall through to Gemini Vision chunk scanner
        }
      }

      setExtractionMethod("vision");
      for (let winStart = rStart; winStart <= rEnd; winStart += STEP) {
        if (ctrl.signal.aborted) break;
        const winEnd = Math.min(rEnd, winStart + WINDOW_SIZE - 1);
        const scannedSoFar = Math.min(totalInRange, winStart - rStart);

        setParseProgress({
          active: true,
          currentChunkStart: winStart,
          currentChunkEnd: winEnd,
          rangeStart: rStart,
          rangeEnd: rEnd,
          scannedPages: scannedSoFar,
          totalInRange,
          foundCount: accumulated.length,
          statusText:
            winStart === winEnd
              ? `Loading & scanning page ${winStart} of ${totalPages}...`
              : `Scanning pages ${winStart}–${winEnd} of ${totalPages}...`,
        });

        const chunkPayloadPages: Array<{ page_number: number; image_data_url: string }> = [];

        if (ingestionMode === "dokploy_pymupdf" && dokployPaperId && backendUrl) {
          for (let p = winStart; p <= winEnd; p++) {
            if (ctrl.signal.aborted) break;
            let dataUrl = cachedPagesRef.current.get(p);
            if (!dataUrl) {
              const pageJson = await getDokployPdfPageImageJson(backendUrl, dokployPaperId, p);
              dataUrl = pageJson.data_url;
              cachedPagesRef.current.set(p, dataUrl);
            }
            if (dataUrl) {
              chunkPayloadPages.push({ page_number: p, image_data_url: dataUrl });
            }
          }
        } else if (ingestionMode === "image") {
          const d = cachedPagesRef.current.get(1);
          if (d) chunkPayloadPages.push({ page_number: 1, image_data_url: d });
        } else if (uploadedFileRef.current) {
          const missingPages: number[] = [];
          for (let p = winStart; p <= winEnd; p++) {
            if (!cachedPagesRef.current.has(p)) missingPages.push(p);
          }
          if (missingPages.length > 0) {
            const rendered = await renderPdfPageRangeToImages(
              uploadedFileRef.current,
              missingPages[0],
              missingPages[missingPages.length - 1]
            );
            for (const r of rendered) {
              cachedPagesRef.current.set(r.pageNumber, r.dataUrl);
            }
          }
          for (let p = winStart; p <= winEnd; p++) {
            const d = cachedPagesRef.current.get(p);
            if (d) chunkPayloadPages.push({ page_number: p, image_data_url: d });
          }
        }

        if (ctrl.signal.aborted) break;
        if (chunkPayloadPages.length === 0) {
          throw new Error(`Could not render page images for pages ${winStart}–${winEnd}.`);
        }

        const res = await fetch("/api/parse-paper-chunk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            file_name: fileName || "Exam Paper",
            total_pages: totalPages,
            ai_model_tier: settings.aiModelTier,
            pages: chunkPayloadPages,
          }),
          signal: ctrl.signal,
        });

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(
            errBody.error || `Chunk scan failed on pages ${winStart}–${winEnd} (HTTP ${res.status})`
          );
        }

        const data = (await res.json()) as {
          paper_title?: string;
          detected_subject?: string;
          detected_language?: string;
          detected_exam_board?: string;
          detected_paper_archetype?: string;
          questions?: ParsedChunkApiQuestion[];
        };

        if (!firstMetaApplied) {
          firstMetaApplied = true;
          if (data.paper_title && data.paper_title !== fileName) {
            setPaperTitle(data.paper_title);
          }
          if (data.detected_subject) {
            setDetectedSubject(normalizeDetectedSubject(data.detected_subject));
          }
          if (data.detected_language) {
            setDetectedLanguage(data.detected_language);
          }
          const boardFromChunk = normalizeExamBoardId(data.detected_exam_board);
          const archFromChunk = normalizePaperArchetypeId(data.detected_paper_archetype);
          if (boardFromChunk !== "auto") {
            setDetectedExamBoard(boardFromChunk);
            setSettings((prev) =>
              prev.examBoard === "auto" ? { ...prev, examBoard: boardFromChunk } : prev
            );
          }
          if (archFromChunk !== "auto") {
            setDetectedArchetype(archFromChunk);
            setSettings((prev) =>
              prev.paperArchetype === "auto" ? { ...prev, paperArchetype: archFromChunk } : prev
            );
          }
        }

        if (Array.isArray(data.questions) && data.questions.length > 0) {
          accumulated = mergeParsedChunkQuestions(accumulated, data.questions);
          setQuestions(accumulated);
        }

        setParseProgress({
          active: true,
          currentChunkStart: winStart,
          currentChunkEnd: winEnd,
          rangeStart: rStart,
          rangeEnd: rEnd,
          scannedPages: Math.min(totalInRange, winEnd - rStart + 1),
          totalInRange,
          foundCount: accumulated.length,
          statusText:
            winEnd >= rEnd
              ? `Finished scanning ${totalInRange} pages`
              : `Scanned through page ${winEnd} of ${rEnd}...`,
        });

        if (winEnd >= rEnd) break;
      }

      if (accumulated.length === 0 && !ctrl.signal.aborted) {
        setParseError(
          `No numbered questions were detected on pages ${rStart}–${rEnd}. Try widening the page range or adding questions manually.`
        );
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setParseError(
          err instanceof Error ? err.message : "Failed during chunked PDF question extraction."
        );
      }
    } finally {
      setParseProgress(null);
    }
  }, [backendUrl, dokployPaperId, endPage, fileName, ingestionMode, settings.aiModelTier, skipCoverPage, startPage, totalPages]);

  const handleStopChunkExtraction = useCallback(() => {
    parseAbortRef.current?.abort();
    setParseProgress(null);
  }, []);

  const handleToggleSkipCover = useCallback(
    (skip: boolean) => {
      setSkipCoverPage(skip);
      if (skip && totalPages > 1 && startPage === 1) {
        setStartPage(2);
      } else if (!skip && startPage === 2) {
        setStartPage(1);
      }
    },
    [startPage, totalPages]
  );

  const handleMergeWithPrevious = useCallback((index: number) => {
    if (index <= 0) return;
    setQuestions((prev) => {
      if (index >= prev.length) return prev;
      const target = prev[index];
      const prior = prev[index - 1];
      const mergedPages = Array.from(
        new Set([...prior.pageNumbers, ...target.pageNumbers])
      ).sort((a, b) => a - b);
      const merged: CuratedPaperQuestion = {
        ...prior,
        questionText: `${prior.questionText}\n${target.questionText}`.trim(),
        pageNumbers: mergedPages,
        hasDiagram: prior.hasDiagram || target.hasDiagram,
        diagramDescription: prior.diagramDescription || target.diagramDescription,
      };
      const copy = [...prev];
      copy.splice(index - 1, 2, merged);
      return copy;
    });
  }, []);

  const handleClearDocument = useCallback(() => {
    parseAbortRef.current?.abort();
    uploadedFileRef.current = null;
    cachedPagesRef.current.clear();
    setFileName(null);
    setFileSizeBytes(0);
    setDokployPaperId(null);
    setIngestionMode("idle");
    setTotalPages(0);
    setStartPage(1);
    setEndPage(1);
    setSkipCoverPage(false);
    setPaperTitle("");
    setDetectedExamBoard("auto");
    setDetectedArchetype("auto");
    setQuestions([]);
    setParseError(null);
    setParseProgress(null);
    setHandwritingPadQId(null);
    setHandwritingPadPageImg(null);
  }, []);

  const handleOpenHandwritingPad = useCallback(
    async (question: CuratedPaperQuestion) => {
      const targetPage = question.pageNumbers[0] || question.pageNumber || 1;
      setHandwritingPadQId(question.id);
      const cached = cachedPagesRef.current.get(targetPage);
      if (cached) {
        setHandwritingPadPageImg(cached);
        setLoadingHandwritingPage(false);
        return;
      }

      setHandwritingPadPageImg(null);
      setLoadingHandwritingPage(true);
      try {
        if (ingestionMode === "dokploy_pymupdf" && dokployPaperId && backendUrl) {
          const pageJson = await getDokployPdfPageImageJson(backendUrl, dokployPaperId, targetPage);
          if (pageJson.data_url) {
            cachedPagesRef.current.set(targetPage, pageJson.data_url);
            setHandwritingPadPageImg(pageJson.data_url);
          }
        } else if (uploadedFileRef.current && ingestionMode === "client_chunk") {
          const rendered = await renderPdfPageRangeToImages(
            uploadedFileRef.current,
            targetPage,
            targetPage
          );
          if (rendered[0]?.dataUrl) {
            cachedPagesRef.current.set(targetPage, rendered[0].dataUrl);
            setHandwritingPadPageImg(rendered[0].dataUrl);
          }
        }
      } catch {
        setHandwritingPadPageImg(null);
      } finally {
        setLoadingHandwritingPage(false);
      }
    },
    [backendUrl, dokployPaperId, ingestionMode]
  );

  // Step 2: Launch Server-Side Background Solve, Render & Stitch Job
  const handleStartBackgroundJob = useCallback(async () => {
    if (!isConnected || !backendUrl || selectedQuestions.length === 0) return;
    setIsStartingJob(true);
    setJobError(null);

    try {
      // Collect inline page images ONLY when Dokploy doesn't hold the PDF via PyMuPDF
      const inlinePageImages: Record<number, string> = {};
      if (!dokployPaperId) {
        const neededPages = new Set<number>();
        for (const q of selectedQuestions) {
          neededPages.add(q.pageNumbers[0] || q.pageNumber || 1);
        }
        for (const pn of neededPages) {
          let dataUrl = cachedPagesRef.current.get(pn);
          if (!dataUrl && uploadedFileRef.current && ingestionMode === "client_chunk") {
            const rendered = await renderPdfPageRangeToImages(uploadedFileRef.current, pn, pn);
            if (rendered[0]?.dataUrl) {
              dataUrl = rendered[0].dataUrl;
              cachedPagesRef.current.set(pn, dataUrl);
            }
          }
          if (dataUrl) inlinePageImages[pn] = dataUrl;
        }
      }

      // Pre-crop ONLY the single target question region whenever a local page image + questionBox are available
      const preparedItems = await Promise.all(
        selectedQuestions.map(async (q) => {
          const primaryPage = q.pageNumbers[0] || q.pageNumber || 1;
          let croppedUrl = q.croppedImageDataUrl;
          if (!croppedUrl && isValidBoundingBox(q.questionBox)) {
            const localPage = inlinePageImages[primaryPage] || cachedPagesRef.current.get(primaryPage);
            if (localPage) {
              croppedUrl = await cropRegionFromPageImage(localPage, q.questionBox, 18).catch(
                () => undefined
              );
            }
          }
          return {
            number: q.number,
            title: q.title,
            questionText: q.questionText,
            diagramDescription: q.diagramDescription || "",
            difficulty: q.difficulty,
            hasDiagram: q.hasDiagram,
            pageNumbers: q.pageNumbers,
            pageNumber: primaryPage,
            questionBox: q.questionBox,
            figureBox: q.figureBox,
            croppedImageDataUrl: croppedUrl,
            customStrokes: q.customStrokes && q.customStrokes.length > 0 ? q.customStrokes : undefined,
          };
        })
      );

      const res = await fetch("/api/paper-jobs/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          renderer_url: backendUrl,
          paper_id: dokployPaperId,
          title: paperTitle.trim() || fileName || "Exam Paper Solution",
          subject: detectedSubject,
          detected_language: detectedLanguage || "English",
          packaging_mode: settings.packagingMode,
          ai_model_tier: settings.aiModelTier,
          aspect_ratio: settings.aspectRatio,
          quality: settings.quality,
          subtitles: settings.subtitles,
          auto_thumbnail: settings.autoThumbnail,
          enable_audio_polish: settings.enableAudioPolish,
          solver_engine: settings.solverEngine,
          paper_style: settings.paperStyle,
          pen_style: settings.penStyle,
          camera_mode: settings.cameraMode,
          pdf_layout_mode: settings.pdfLayoutMode,
          explain_question_first: settings.explainQuestionFirst,
          debug_boxes: settings.debugBoxes,
          exam_board: settings.examBoard,
          paper_archetype: settings.paperArchetype,
          writing_style: settings.writingStyle,
          ink_palette: settings.inkPalette,
          show_mark_badges: settings.showMarkBadges,
          voice: settings.voice,
          speaker_persona: settings.speakerPersona,
          custom_speaker_persona: settings.customSpeakerPersona,
          inline_page_images: inlinePageImages,
          items: preparedItems,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Failed to start paper job (HTTP ${res.status})`);
      }

      const data = (await res.json()) as { job: PaperJobRecord };
      lastNotifiedJobDoneRef.current = null;
      lastSavedCountRef.current = 0;
      setLiveJob(data.job);
      setActiveJobId(data.job.job_id);
      try {
        localStorage.setItem(ACTIVE_PAPER_JOB_STORAGE_KEY, data.job.job_id);
      } catch {
        // ignore
      }
      void refreshRecentJobs();
    } catch (err) {
      setJobError(
        err instanceof Error ? err.message : "Failed to dispatch background paper job."
      );
    } finally {
      setIsStartingJob(false);
    }
  }, [
    backendUrl,
    detectedLanguage,
    detectedSubject,
    dokployPaperId,
    fileName,
    ingestionMode,
    isConnected,
    paperTitle,
    refreshRecentJobs,
    selectedQuestions,
    settings,
  ]);

  const handleCancelJob = useCallback(async () => {
    if (!activeJobId) return;
    try {
      const res = await fetch(`/api/paper-jobs/${encodeURIComponent(activeJobId)}/cancel`, {
        method: "POST",
      });
      if (res.ok) {
        const data = (await res.json()) as { job?: PaperJobRecord };
        if (data.job) setLiveJob(data.job);
      }
    } catch (err) {
      setJobError(err instanceof Error ? err.message : "Failed to cancel job.");
    }
  }, [activeJobId]);

  const handleRetryFailedOnly = useCallback(async () => {
    if (!liveJob?.job_id) return;
    setJobError(null);
    try {
      const res = await fetch(
        `/api/paper-jobs/${encodeURIComponent(liveJob.job_id)}/retry-failed`,
        { method: "POST" }
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Failed to retry failed items (HTTP ${res.status})`);
      }
      const data = (await res.json()) as { job: PaperJobRecord };
      lastNotifiedJobDoneRef.current = null;
      setLiveJob(data.job);
      setActiveJobId(data.job.job_id);
      try {
        localStorage.setItem(ACTIVE_PAPER_JOB_STORAGE_KEY, data.job.job_id);
      } catch {
        // ignore
      }
    } catch (err) {
      setJobError(err instanceof Error ? err.message : "Failed to retry failed questions.");
    }
  }, [liveJob?.job_id]);

  const handleSelectHistoryJob = useCallback(
    async (summaryJob: PaperJobRecord) => {
      setJobError(null);
      setActiveJobId(summaryJob.job_id);
      setLiveJob(summaryJob);
      if (isConnected && backendUrl) {
        try {
          const full = await getDokployPaperJob(backendUrl, summaryJob.job_id);
          setLiveJob(full);
        } catch {
          // keep summary if full fetch fails
        }
      }
    },
    [backendUrl, isConnected]
  );

  const isRunningJob =
    liveJob?.status === "queued" ||
    liveJob?.status === "running" ||
    liveJob?.status === "stitching";

  const stepperWrapCls = isLight
    ? "bg-white border-slate-200 text-slate-900"
    : "bg-[#11151E] border-slate-800 text-slate-100";
  const mutedCls = isLight ? "text-slate-500" : "text-slate-400";

  const steps: Array<{
    id: PaperWorkflowStep;
    num: string;
    title: string;
    meta: string;
    icon: React.ElementType;
    done?: boolean;
  }> = [
    {
      id: "plan",
      num: "1",
      title: "Upload & Plan",
      meta:
        questions.length > 0
          ? `${selectedQuestions.length}/${questions.length} Qs · ${totalPages || 1} pg`
          : fileName
            ? `${totalPages} pages loaded`
            : "PDF (1–200+ pgs) & Style",
      icon: FileText,
      done: selectedQuestions.length > 0 && activeStep !== "plan",
    },
    {
      id: "render",
      num: "2",
      title: "Solve & Render",
      meta:
        isRunningJob && liveJob
          ? liveJob.status === "stitching"
            ? "Stitching Master MP4..."
            : `${liveJob.completed_items + liveJob.failed_items}/${liveJob.total_items} processed`
          : liveJob
            ? `${liveJob.completed_items}/${liveJob.total_items} saved`
            : selectedQuestions.length > 0
              ? `${selectedQuestions.length} ready on server`
              : "Background Queue",
      icon: Clapperboard,
      done: liveJob?.status === "done",
    },
    {
      id: "output",
      num: "3",
      title: "Final Videos",
      meta: liveJob?.master_video_id
        ? `Master + ${liveJob.completed_items} clips · Chapters`
        : `${savedVideos.length} saved in Dokploy DB`,
      icon: Film,
      done: Boolean(liveJob?.master_video_id || (liveJob?.completed_items ?? 0) > 0),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Sequential 3-Stage Top Stepper + Diagram Preview Launcher */}
      <nav
        aria-label="Long-PDF video solver sequence"
        className={`rounded-xl border p-2 ${stepperWrapCls}`}
      >
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 flex-1">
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
          <button
            type="button"
            onClick={() => setShowDiagramDemo(true)}
            title="Preview animated tutor-ink diagram drawing (forces, graphs, waves, checkmarks)"
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors ${
              isLight
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Diagram Preview</span>
          </button>
        </div>
      </nav>

      {/* Active Stage View */}
      {activeStep === "plan" && (
        <PaperStepPlan
          theme={theme}
          isConnected={isConnected}
          fileName={fileName}
          fileSizeBytes={fileSizeBytes}
          totalPages={totalPages}
          ingestionMode={ingestionMode}
          isUploadingPdf={isUploadingPdf}
          startPage={startPage}
          endPage={endPage}
          skipCoverPage={skipCoverPage}
          paperTitle={paperTitle}
          detectedSubject={detectedSubject}
          detectedLanguage={detectedLanguage}
          detectedExamBoard={detectedExamBoard}
          detectedArchetype={detectedArchetype}
          extractionMethod={extractionMethod}
          questions={questions}
          parseProgress={parseProgress}
          parseError={parseError}
          settings={settings}
          onUploadFile={(f) => void handleUploadFile(f)}
          onParseRawText={(txt) => void handleParseRawText(txt)}
          onStartPageChange={setStartPage}
          onEndPageChange={setEndPage}
          onToggleSkipCover={handleToggleSkipCover}
          onRunChunkExtraction={() => void handleRunChunkExtraction(false)}
          onForceVisionScan={() => void handleRunChunkExtraction(true)}
          onStopChunkExtraction={handleStopChunkExtraction}
          onClearDocument={handleClearDocument}
          onPaperTitleChange={setPaperTitle}
          onSubjectChange={setDetectedSubject}
          onLanguageChange={setDetectedLanguage}
          onToggleQuestion={(id) =>
            setQuestions((prev) =>
              prev.map((q) => (q.id === id ? { ...q, selected: !q.selected } : q))
            )
          }
          onSelectAllQuestions={(sel) =>
            setQuestions((prev) => prev.map((q) => ({ ...q, selected: sel })))
          }
          onUpdateQuestion={(id, updates) =>
            setQuestions((prev) =>
              prev.map((q) => (q.id === id ? { ...q, ...updates } : q))
            )
          }
          onMergeWithPrevious={handleMergeWithPrevious}
          onRemoveQuestion={(id) =>
            setQuestions((prev) => prev.filter((q) => q.id !== id))
          }
          onAddManualQuestion={() =>
            setQuestions((prev) => [
              ...prev,
              {
                id: createPaperQuestionId(),
                number: `Q${prev.length + 1}`,
                title: `Custom Question ${prev.length + 1}`,
                questionText: "",
                difficulty: "medium",
                hasDiagram: false,
                diagramDescription: "",
                pageNumber: startPage || 1,
                pageNumbers: [startPage || 1],
                selected: true,
              },
            ])
          }
          onOpenHandwritingPad={(q) => void handleOpenHandwritingPad(q)}
          onUpdateSettings={setSettings}
          onContinueToRender={() => setActiveStep("render")}
        />
      )}

      {handwritingPadQId && (() => {
        const activePadQ = questions.find((q) => q.id === handwritingPadQId);
        if (!activePadQ) return null;
        return (
          <HandwritingPadModal
            theme={theme}
            questionNumber={activePadQ.number}
            questionTitle={activePadQ.title}
            pageNumber={activePadQ.pageNumbers[0] || activePadQ.pageNumber || 1}
            pageImageDataUrl={handwritingPadPageImg}
            loadingPageImage={loadingHandwritingPage}
            questionBox={activePadQ.questionBox}
            initialStrokes={activePadQ.customStrokes || []}
            onSaveStrokes={(strokes) => {
              setQuestions((prev) =>
                prev.map((q) =>
                  q.id === activePadQ.id ? { ...q, customStrokes: strokes } : q
                )
              );
            }}
            onClose={() => setHandwritingPadQId(null)}
          />
        );
      })()}

      {showDiagramDemo && (
        <SphereForcesDiagramExample onClose={() => setShowDiagramDemo(false)} />
      )}

      {activeStep === "render" && (
        <PaperStepRender
          theme={theme}
          isConnected={isConnected}
          paperTitle={paperTitle}
          selectedQuestions={selectedQuestions}
          settings={settings}
          isStartingJob={isStartingJob}
          jobError={jobError}
          liveJob={liveJob}
          recentJobs={recentJobs}
          onQualityChange={(q) => setSettings((prev) => ({ ...prev, quality: q }))}
          onSubtitlesChange={(v) => setSettings((prev) => ({ ...prev, subtitles: v }))}
          onAutoThumbnailChange={(v) => setSettings((prev) => ({ ...prev, autoThumbnail: v }))}
          onDebugBoxesChange={(v) => setSettings((prev) => ({ ...prev, debugBoxes: v }))}
          onStartBackgroundJob={() => void handleStartBackgroundJob()}
          onCancelJob={() => void handleCancelJob()}
          onRetryFailedOnly={() => void handleRetryFailedOnly()}
          onSelectHistoryJob={(j) => void handleSelectHistoryJob(j)}
          onRefreshRecentJobs={() => void refreshRecentJobs()}
          onGoToStepPlan={() => setActiveStep("plan")}
          onGoToStepOutput={() => {
            void onVideosSaved();
            setActiveStep("output");
          }}
          onOpenBackendSetup={onOpenBackendSetup}
        />
      )}

      {activeStep === "output" && (
        <PaperStepOutput
          theme={theme}
          backendUrl={backendUrl}
          isConnected={isConnected}
          savedVideos={savedVideos}
          loadingVideos={loadingVideos}
          videosError={videosError}
          liveJob={liveJob}
          onRefreshVideos={onVideosSaved}
          onRenameVideo={onRenameVideo}
          onDeleteVideo={onDeleteVideo}
          onClearAllVideos={onClearAllVideos}
          onOpenInVideoEditor={onOpenInVideoEditor}
          onSolveAnotherPdf={() => setActiveStep("plan")}
          onGoToRenderStep={() => setActiveStep("render")}
          onOpenBackendSetup={onOpenBackendSetup}
        />
      )}
    </div>
  );
};
