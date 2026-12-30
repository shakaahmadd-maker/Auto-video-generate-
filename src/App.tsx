import { useEffect, useRef, useState } from "react";
import { StudioHeader } from "./components/StudioHeader";
import { LeftPanel } from "./components/LeftPanel";
import { ScriptCodeTab } from "./components/ScriptCodeTab";
import { RenderPreviewTab } from "./components/RenderPreviewTab";
import { HistoryTab } from "./components/HistoryTab";
import { BackendSetupTab } from "./components/BackendSetupTab";
import { BatchQueueTab } from "./components/BatchQueueTab";
import {
  VOICE_OPTIONS,
  type AspectRatio,
  type BatchQueueItem,
  type ConnectionStatus,
  type HistoryItem,
  type LessonScene,
  type RenderQuality,
  type RenderResult,
  type SceneRenderProgress,
  type SceneRole,
  type SceneType,
  type Science3DSpec,
  type ScienceSubject,
  type StudioMode,
  type StudioTheme,
  type TeachingTemplate,
  type VideoLength,
  type VisualEngine,
  type VoiceId,
  type WorkspaceTab,
} from "./types";

const BACKEND_URL_STORAGE_KEY = "manimstudio_backend_url";
const HISTORY_STORAGE_KEY = "manimstudio_history_v1";
const BATCH_QUEUE_STORAGE_KEY = "manimstudio_batch_queue_v1";
const THEME_STORAGE_KEY = "manimstudio_theme_v1";
const DEFAULT_BACKEND_URL = "http://localhost:8000";
const MAX_AUTO_HEAL_ATTEMPTS = 3;

function loadInitialTheme(): StudioTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

const BLANK_MANIM_TEMPLATE = `from manim import *

class GeneratedScene(Scene):
    def construct(self):
        title = Text("My Explainer Video", font_size=44, color=WHITE)
        self.play(Write(title), run_time=1.5)
        self.wait(2)
        self.play(FadeOut(title))
`;

function createId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function loadInitialBackendUrl(): string {
  try {
    const saved = localStorage.getItem(BACKEND_URL_STORAGE_KEY);
    return saved && saved.trim() ? saved : DEFAULT_BACKEND_URL;
  } catch {
    return DEFAULT_BACKEND_URL;
  }
}

function normalizeScene(raw: Partial<LessonScene>, idx: number): LessonScene {
  const sceneType: SceneType = raw?.sceneType === "3d" ? "3d" : "2d";
  const visualEngine: VisualEngine =
    raw?.visualEngine ?? (sceneType === "3d" ? "manim_3d" : "manim_2d");
  return {
    id: typeof raw?.id === "string" ? raw.id : createId("scene"),
    title: typeof raw?.title === "string" && raw.title ? raw.title : `Scene ${idx + 1}`,
    role: (raw?.role as SceneRole) || "derivation",
    sceneType,
    visualEngine,
    visualPlan: typeof raw?.visualPlan === "string" ? raw.visualPlan : "",
    narration: typeof raw?.narration === "string" ? raw.narration : "",
    manimCode: typeof raw?.manimCode === "string" ? raw.manimCode : "",
    svgDiagram: typeof raw?.svgDiagram === "string" ? raw.svgDiagram : undefined,
    scene3DSpec: raw?.scene3DSpec,
  };
}

function loadInitialHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: typeof item?.id === "string" ? item.id : createId("hist"),
      mode: item?.mode === "lesson" && Array.isArray(item?.scenes) ? "lesson" : "single",
      topic: typeof item?.topic === "string" ? item.topic : "",
      lessonTitle:
        typeof item?.lessonTitle === "string" && item.lessonTitle
          ? item.lessonTitle
          : typeof item?.topic === "string"
            ? item.topic
            : "Untitled Lesson",
      subject: (item?.subject as ScienceSubject) || "auto",
      teachingTemplate: (item?.teachingTemplate as TeachingTemplate) || "standard",
      length: item?.length === "long" ? "long" : item?.length === "medium" ? "medium" : "short",
      voice: (item?.voice as VoiceId) || "en-US-AndrewNeural",
      quality: item?.quality === "m" ? "m" : "l",
      aspectRatio: item?.aspectRatio === "9:16" ? "9:16" : item?.aspectRatio === "1:1" ? "1:1" : "16:9",
      enable3D: item?.enable3D !== false,
      enableSciencePacks: item?.enableSciencePacks !== false,
      subtitles: Boolean(item?.subtitles),
      narration: typeof item?.narration === "string" ? item.narration : "",
      manimCode: typeof item?.manimCode === "string" ? item.manimCode : "",
      scenes: Array.isArray(item?.scenes)
        ? (item.scenes as Partial<LessonScene>[]).map(normalizeScene)
        : [],
      createdAt: typeof item?.createdAt === "string" ? item.createdAt : new Date().toISOString(),
      updatedAt: typeof item?.updatedAt === "string" ? item.updatedAt : new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}

function loadInitialBatchQueue(): BatchQueueItem[] {
  try {
    const raw = localStorage.getItem(BATCH_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: typeof item?.id === "string" ? item.id : createId("batch"),
      topic: typeof item?.topic === "string" ? item.topic : "",
      subject: (item?.subject as ScienceSubject) || "auto",
      status: "pending",
      sceneCount: Number(item?.sceneCount) || 3,
      createdAt: typeof item?.createdAt === "string" ? item.createdAt : new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

async function extractBackendError(response: Response): Promise<string> {
  const contentType = response.headers.get("content-type") || "";
  try {
    if (contentType.includes("application/json")) {
      const data = await response.json();
      if (typeof data?.detail === "string") return data.detail;
      if (typeof data?.error === "string") return data.error;
      if (typeof data?.message === "string") return data.message;
      return JSON.stringify(data, null, 2);
    }
    const text = await response.text();
    return text.trim() || `HTTP ${response.status} ${response.statusText}`;
  } catch {
    return `HTTP ${response.status} ${response.statusText}`;
  }
}

export default function App() {
  // Theme & Left Panel State
  const [theme, setTheme] = useState<StudioTheme>(loadInitialTheme);
  const [mode, setMode] = useState<StudioMode>("lesson");
  const [topic, setTopic] = useState("");
  const [subject, setSubject] = useState<ScienceSubject>("auto");
  const [teachingTemplate, setTeachingTemplate] = useState<TeachingTemplate>("standard");
  const [videoLength, setVideoLength] = useState<VideoLength>("short");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [voice, setVoice] = useState<VoiceId>("en-US-AndrewNeural");
  const [quality, setQuality] = useState<RenderQuality>("l");
  const [enable3D, setEnable3D] = useState(true);
  const [enableSciencePacks, setEnableSciencePacks] = useState(true);
  const [subtitles, setSubtitles] = useState(true);
  const [autoHeal, setAutoHeal] = useState(true);
  const [backendUrl, setBackendUrl] = useState<string>(loadInitialBackendUrl);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    state: "idle",
    message: "",
  });

  // Mobile View Toggle State
  const [mobileView, setMobileView] = useState<"controls" | "workspace">("controls");

  // Right Panel & Content State
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("editor");
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState("");
  const [scenes, setScenes] = useState<LessonScene[]>([]);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [narration, setNarration] = useState("");
  const [manimCode, setManimCode] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>(loadInitialHistory);

  // Phase 3 Batch Queue State
  const [batchItems, setBatchItems] = useState<BatchQueueItem[]>(loadInitialBatchQueue);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchCurrentIndex, setBatchCurrentIndex] = useState(0);

  // Generation & Visual Stage State
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [isGeneratingVisual, setIsGeneratingVisual] = useState<"3d" | "svg" | null>(null);
  const [visualError, setVisualError] = useState<string | null>(null);
  const [isExpandingScene, setIsExpandingScene] = useState(false);
  const [expandError, setExpandError] = useState<string | null>(null);

  // Render & Multi-Scene Pipeline State
  const [isRendering, setIsRendering] = useState(false);
  const [isStitching, setIsStitching] = useState(false);
  const [sceneProgress, setSceneProgress] = useState<SceneRenderProgress[]>([]);
  const [renderElapsedSec, setRenderElapsedSec] = useState(0);
  const [renderResult, setRenderResult] = useState<RenderResult | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [failedSceneIndex, setFailedSceneIndex] = useState<number | null>(null);

  // Manual Auto-Fix State
  const [isFixingCode, setIsFixingCode] = useState(false);
  const [fixError, setFixError] = useState<string | null>(null);
  const [fixSummary, setFixSummary] = useState<string | null>(null);

  const topicInputRef = useRef<HTMLTextAreaElement | null>(null);
  const renderAbortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  // Sync Day / Night theme class on <html> and persist preference
  useEffect(() => {
    document.documentElement.classList.toggle("theme-day", theme === "light");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  // Persist backend URL
  useEffect(() => {
    try {
      localStorage.setItem(BACKEND_URL_STORAGE_KEY, backendUrl);
    } catch {
      // Ignore
    }
  }, [backendUrl]);

  // Auto-detect bundled Docker Compose renderer (/api/renderer) when using default URL
  useEffect(() => {
    if (backendUrl !== DEFAULT_BACKEND_URL && backendUrl !== "/api/renderer") return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);

    fetch("/api/renderer/health", { method: "GET", signal: controller.signal })
      .then(async (res) => {
        window.clearTimeout(timer);
        if (!res.ok || cancelled) return;
        const info = await res.json().catch(() => ({}));
        if (cancelled || info?.status !== "ok") return;
        setBackendUrl("/api/renderer");
        const packs: string[] = [];
        if (info?.science_packs?.manim_physics) packs.push("Physics");
        if (info?.science_packs?.rdkit) packs.push("RDKit");
        if (info?.science_packs?.scipy) packs.push("SciPy");
        setConnectionStatus({
          state: "connected",
          message:
            packs.length > 0
              ? `Connected — Built-in Docker Renderer ready (${packs.join(", ")} + SVG)`
              : "Connected — Built-in Docker Renderer ready",
          supportsMultiScene: true,
          supportsPhase2: true,
          checkedAt: new Date().toISOString(),
        });
      })
      .catch(() => {
        window.clearTimeout(timer);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  // Persist history
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore
    }
  }, [history]);

  // Persist batch queue
  useEffect(() => {
    try {
      localStorage.setItem(
        BATCH_QUEUE_STORAGE_KEY,
        JSON.stringify(batchItems.map((b) => ({ id: b.id, topic: b.topic, subject: b.subject, sceneCount: b.sceneCount })))
      );
    } catch {
      // Ignore
    }
  }, [batchItems]);

  // Elapsed timer while rendering
  useEffect(() => {
    if (!isRendering) return;
    setRenderElapsedSec(0);
    const interval = window.setInterval(() => {
      setRenderElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRendering]);

  // Cleanup object URL and active fetch on unmount
  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
      renderAbortRef.current?.abort();
      batchAbortRef.current?.abort();
    };
  }, []);

  const replaceBlobUrl = (nextResult: RenderResult | null) => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    if (nextResult) {
      blobUrlRef.current = nextResult.blobUrl;
    }
    setRenderResult(nextResult);
  };

  const syncHistoryItem = (id: string, updates: Partial<HistoryItem>) => {
    setHistory((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              ...updates,
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
  };

  const handleBackendUrlChange = (value: string) => {
    setBackendUrl(value);
    if (connectionStatus.state !== "idle") {
      setConnectionStatus({ state: "idle", message: "" });
    }
  };

  const handleTestConnection = async () => {
    const base = normalizeUrl(backendUrl);
    if (!base) return;
    setConnectionStatus({ state: "testing", message: `Checking ${base}/health...` });

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(`${base}/health`, {
        method: "GET",
        signal: controller.signal,
      });
      window.clearTimeout(timeout);

      if (response.ok) {
        let capsMessage = `Connected — Backend healthy (${response.status} OK)`;
        let supportsMulti = false;
        let supportsPhase2 = false;
        try {
          const info = await response.json();
          const caps: string[] = Array.isArray(info?.capabilities) ? info.capabilities : [];
          supportsMulti = caps.includes("multi_scene");
          supportsPhase2 = caps.includes("phase2_science_packs");

          if (supportsPhase2) {
            const packs: string[] = [];
            if (info?.science_packs?.manim_physics) packs.push("Physics");
            if (info?.science_packs?.rdkit) packs.push("RDKit");
            if (info?.science_packs?.scipy) packs.push("SciPy");
            capsMessage =
              packs.length > 0
                ? `Connected — Phase 2 Engine ready (${packs.join(", ")} + SVG)`
                : "Connected — Phase 2 Multi-Scene & 3D Engine ready";
          } else if (supportsMulti) {
            capsMessage = "Connected — Phase 1 Multi-Scene & 3D Engine ready";
          }
        } catch {
          // Plain text health check
        }
        setConnectionStatus({
          state: "connected",
          message: capsMessage,
          supportsMultiScene: supportsMulti,
          supportsPhase2,
          checkedAt: new Date().toISOString(),
        });
      } else {
        const detail = await extractBackendError(response);
        setConnectionStatus({
          state: "error",
          message: `Backend responded with HTTP ${response.status}: ${detail.slice(0, 120)}`,
        });
      }
    } catch (err) {
      window.clearTimeout(timeout);
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      setConnectionStatus({
        state: "error",
        message: isAbort
          ? "Connection timed out after 8s. Ensure your Dokploy VPS or local server is running."
          : `Could not reach ${base}/health. Open Backend Setup to deploy on Dokploy VPS.`,
      });
    }
  };

  const handleGenerate = async () => {
    const trimmedTopic = topic.trim();
    if (!trimmedTopic || isGenerating) return;

    setIsGenerating(true);
    setGenerationError(null);
    setVisualError(null);
    setFixSummary(null);
    setRenderError(null);
    setFailedSceneIndex(null);
    setSceneProgress([]);
    setActiveTab("editor");

    const narrationLanguage =
      VOICE_OPTIONS.find((v) => v.id === voice)?.language ?? "English";

    try {
      if (mode === "lesson") {
        const response = await fetch("/api/generate-lesson", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: trimmedTopic,
            subject,
            teaching_template: teachingTemplate,
            length: videoLength,
            aspect_ratio: aspectRatio,
            enable_3d: enable3D,
            enable_science_packs: enableSciencePacks,
            narration_language: narrationLanguage,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            typeof data?.error === "string"
              ? data.error
              : `Lesson generation failed with HTTP ${response.status}.`
          );
        }

        const generatedScenes: LessonScene[] = Array.isArray(data.scenes)
          ? data.scenes.map(
              (s: {
                title?: string;
                role?: SceneRole;
                scene_type?: SceneType;
                visual_engine?: VisualEngine;
                visual_plan?: string;
                narration?: string;
                manim_code?: string;
                svg_diagram?: string;
              }) => {
                const st: SceneType = s.scene_type === "3d" ? "3d" : "2d";
                return {
                  id: createId("scene"),
                  title: String(s.title ?? "Scene"),
                  role: s.role ?? "derivation",
                  sceneType: st,
                  visualEngine: s.visual_engine ?? (st === "3d" ? "manim_3d" : "manim_2d"),
                  visualPlan: String(s.visual_plan ?? ""),
                  narration: String(s.narration ?? ""),
                  manimCode: String(s.manim_code ?? ""),
                  svgDiagram:
                    typeof s.svg_diagram === "string" && s.svg_diagram.trim().startsWith("<svg")
                      ? s.svg_diagram.trim()
                      : undefined,
                };
              }
            )
          : [];

        if (generatedScenes.length === 0) {
          throw new Error("No scenes were returned. Please try generating again.");
        }

        const nextTitle =
          typeof data.lesson_title === "string" && data.lesson_title.trim()
            ? data.lesson_title.trim()
            : trimmedTopic.slice(0, 80);

        setLessonTitle(nextTitle);
        setScenes(generatedScenes);
        setActiveSceneIndex(0);
        setNarration(generatedScenes[0].narration);
        setManimCode(generatedScenes[0].manimCode);
        replaceBlobUrl(null);

        const now = new Date().toISOString();
        const newId = createId("proj");
        const newItem: HistoryItem = {
          id: newId,
          mode: "lesson",
          topic: trimmedTopic,
          lessonTitle: nextTitle,
          subject,
          teachingTemplate,
          length: videoLength,
          voice,
          quality,
          aspectRatio,
          enable3D,
          enableSciencePacks,
          subtitles,
          narration: generatedScenes[0].narration,
          manimCode: generatedScenes[0].manimCode,
          scenes: generatedScenes,
          createdAt: now,
          updatedAt: now,
        };
        setActiveProjectId(newId);
        setHistory((prev) => [newItem, ...prev].slice(0, 50));
      } else {
        const response = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: trimmedTopic,
            length: videoLength,
            aspect_ratio: aspectRatio,
            narration_language: narrationLanguage,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            typeof data?.error === "string"
              ? data.error
              : `Generation failed with HTTP ${response.status}.`
          );
        }

        const nextNarration = String(data.narration ?? "");
        const nextCode = String(data.manim_code ?? "");

        setLessonTitle(trimmedTopic.slice(0, 80));
        setNarration(nextNarration);
        setManimCode(nextCode);
        replaceBlobUrl(null);

        const now = new Date().toISOString();
        const newId = createId("proj");
        const newItem: HistoryItem = {
          id: newId,
          mode: "single",
          topic: trimmedTopic,
          lessonTitle: trimmedTopic.slice(0, 80),
          subject,
          length: videoLength,
          voice,
          quality,
          aspectRatio,
          enable3D: false,
          enableSciencePacks: false,
          subtitles,
          narration: nextNarration,
          manimCode: nextCode,
          scenes: [],
          createdAt: now,
          updatedAt: now,
        };
        setActiveProjectId(newId);
        setHistory((prev) => [newItem, ...prev].slice(0, 50));
      }
      setMobileView("workspace");
    } catch (err) {
      setGenerationError(
        err instanceof Error ? err.message : "Failed to generate script and Manim code."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateVisual = async (kind: "3d" | "svg") => {
    const active = scenes[activeSceneIndex];
    if (!active || isGeneratingVisual) return;

    const targetIndex = activeSceneIndex;
    setIsGeneratingVisual(kind);
    setVisualError(null);

    try {
      const response = await fetch("/api/generate-visual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          title: active.title,
          topic: lessonTitle || topic,
          subject,
          narration: active.narration,
          visual_plan: active.visualPlan,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Visual generation failed with HTTP ${response.status}.`
        );
      }

      if (kind === "3d" && data.scene_3d_spec) {
        const spec = data.scene_3d_spec as Science3DSpec;
        setScenes((prev) => {
          const next = prev.map((s, idx) =>
            idx === targetIndex ? { ...s, scene3DSpec: spec } : s
          );
          if (activeProjectId) {
            syncHistoryItem(activeProjectId, { scenes: next });
          }
          return next;
        });
      } else if (kind === "svg" && typeof data.svg_diagram === "string") {
        const svg = data.svg_diagram as string;
        setScenes((prev) => {
          const next = prev.map((s, idx) =>
            idx === targetIndex ? { ...s, svgDiagram: svg } : s
          );
          if (activeProjectId) {
            syncHistoryItem(activeProjectId, { scenes: next });
          }
          return next;
        });
      }
    } catch (err) {
      setVisualError(err instanceof Error ? err.message : "Could not generate visual preview.");
    } finally {
      setIsGeneratingVisual(null);
    }
  };

  const handleExpandScene = async () => {
    if (isExpandingScene || isGenerating || isRendering) return;

    const isLesson = mode === "lesson";
    const targetIdx = isLesson ? activeSceneIndex : null;
    const activeScene = targetIdx !== null ? scenes[targetIdx] : null;
    const currentNarration = activeScene ? activeScene.narration : narration;
    const currentCode = activeScene ? activeScene.manimCode : manimCode;

    if (!currentNarration.trim() && !currentCode.trim()) return;

    setIsExpandingScene(true);
    setExpandError(null);
    setFixSummary(null);

    const narrationLanguage =
      VOICE_OPTIONS.find((v) => v.id === voice)?.language ?? "English";

    try {
      const response = await fetch("/api/expand-scene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: lessonTitle || topic,
          title: activeScene ? activeScene.title : lessonTitle || topic,
          narration: currentNarration,
          manim_code: currentCode,
          scene_type: activeScene ? activeScene.sceneType : "2d",
          visual_engine: activeScene ? activeScene.visualEngine : "manim_2d",
          aspect_ratio: aspectRatio,
          narration_language: narrationLanguage,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Scene expansion failed with HTTP ${response.status}.`
        );
      }

      const nextNarration = String(data.narration ?? "").trim();
      const nextCode = String(data.manim_code ?? "").trim();
      const nextVisualPlan =
        typeof data.visual_plan === "string" && data.visual_plan.trim()
          ? data.visual_plan.trim()
          : undefined;
      const summary =
        typeof data.expansion_summary === "string" && data.expansion_summary.trim()
          ? data.expansion_summary.trim()
          : "Expanded this scene with deeper steps and an extra worked example.";

      if (!nextNarration || !nextCode) {
        throw new Error("Gemini returned an empty expanded scene. Please try again.");
      }

      if (targetIdx !== null && activeScene) {
        setScenes((prev) => {
          const next = prev.map((s, idx) =>
            idx === targetIdx
              ? {
                  ...s,
                  narration: nextNarration,
                  manimCode: nextCode,
                  visualPlan: nextVisualPlan ?? s.visualPlan,
                }
              : s
          );
          if (activeProjectId) {
            syncHistoryItem(activeProjectId, { scenes: next });
          }
          return next;
        });
      } else {
        setNarration(nextNarration);
        setManimCode(nextCode);
        if (activeProjectId) {
          syncHistoryItem(activeProjectId, {
            narration: nextNarration,
            manimCode: nextCode,
          });
        }
      }

      setFixSummary(summary);
    } catch (err) {
      setExpandError(err instanceof Error ? err.message : "Could not expand this scene.");
    } finally {
      setIsExpandingScene(false);
    }
  };

  const requestCodeFix = async (
    brokenCode: string,
    errorText: string,
    sceneNarration: string,
    sceneType: SceneType
  ): Promise<{ manim_code: string; fix_summary: string }> => {
    const response = await fetch("/api/fix-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        manim_code: brokenCode,
        error_message: errorText,
        narration: sceneNarration,
        scene_type: sceneType,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof data?.error === "string"
          ? data.error
          : `Auto-fix failed with HTTP ${response.status}.`
      );
    }
    const fixedCode = String(data.manim_code ?? "").trim();
    if (!fixedCode) {
      throw new Error("Gemini returned empty repaired code.");
    }
    return {
      manim_code: fixedCode,
      fix_summary: String(data.fix_summary ?? "Repaired Manim code based on backend error."),
    };
  };

  const formatRenderNetworkError = (base: string, endpoint: string, err: unknown): string => {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isNetworkFetchError =
      err instanceof TypeError ||
      /failed to fetch|networkerror|load failed|fetch failed/i.test(rawMsg);

    if (!isNetworkFetchError) {
      return rawMsg || `Render error at ${base}${endpoint}.`;
    }

    const isHttpsPage =
      typeof window !== "undefined" && window.location.protocol === "https:";

    if (isHttpsPage && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(base)) {
      return (
        `Cannot reach "${base}" from a live HTTPS website.\n\n` +
        `Fix:\n` +
        `1. Scroll to "Backend API URL" at the bottom of the left panel.\n` +
        `2. Paste your live Dokploy renderer URL (for example: https://render.myclass.website).\n` +
        `3. Click "Test Connection" to confirm it is green, then click "Retry Render".`
      );
    }

    if (isHttpsPage && /^http:\/\//i.test(base)) {
      return (
        `Blocked by browser security: an HTTPS site cannot call an insecure HTTP URL ("${base}").\n\n` +
        `Fix: Change your Backend API URL to use https:// instead of http://.`
      );
    }

    return (
      `Network or proxy timeout error reaching ${base}${endpoint} (${rawMsg || "Failed to fetch"}).\n\n` +
      `How to fix:\n` +
      `1. Click "Test Connection" in the left panel to verify your renderer is online.\n` +
      `2. If your renderer took over 60–100s (Cloudflare/Traefik timeout), redeploy the /renderer app in Dokploy so v3.1.0 async background jobs are active.\n` +
      `3. Tip: Set RENDERER_URL=${base.startsWith("http") ? base : "https://render.yourdomain.com"} in your Web App environment variables on Dokploy to route seamlessly via /api/renderer.`
    );
  };

  const pollRenderJob = async (
    base: string,
    jobId: string,
    signal: AbortSignal
  ): Promise<{ ok: true; clipId: string; durationSec?: number } | { ok: false; error: string }> => {
    let consecutivePollErrors = 0;

    while (!signal.aborted) {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(resolve, 2200);
        const onAbort = () => {
          window.clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        };
        if (signal.aborted) {
          onAbort();
        } else {
          signal.addEventListener("abort", onAbort, { once: true });
        }
      });

      if (signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }

      let pollResp: Response;
      try {
        pollResp = await fetch(`${base}/jobs/${encodeURIComponent(jobId)}`, {
          method: "GET",
          signal,
        });
        consecutivePollErrors = 0;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") throw err;
        consecutivePollErrors += 1;
        if (consecutivePollErrors >= 4) {
          throw err;
        }
        continue;
      }

      if (!pollResp.ok) {
        const detail = await extractBackendError(pollResp);
        return { ok: false, error: detail };
      }

      const statusData = await pollResp.json().catch(() => ({}));
      if (statusData?.status === "done" && statusData?.clip_id) {
        return {
          ok: true,
          clipId: String(statusData.clip_id),
          durationSec:
            typeof statusData.duration_sec === "number" ? statusData.duration_sec : undefined,
        };
      }
      if (statusData?.status === "error") {
        return {
          ok: false,
          error:
            typeof statusData.error === "string" && statusData.error.trim()
              ? statusData.error
              : "Renderer reported an unknown error while rendering this scene.",
        };
      }
    }

    throw new DOMException("Aborted", "AbortError");
  };

  const renderSceneClipOnBackend = async (
    base: string,
    payload: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<
    | { ok: true; clipId: string; durationSec?: number; supportsClipsRoute: boolean }
    | { ok: false; error: string; isNotFound?: boolean }
  > => {
    // 1. Try timeout-proof async background job endpoint first (renderer v3.1.0+)
    const jobResp = await fetch(`${base}/jobs/render-scene`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify(payload),
    });

    if (jobResp.ok) {
      const jobData = await jobResp.json().catch(() => ({}));
      if (typeof jobData?.job_id === "string" && jobData.job_id) {
        const polled = await pollRenderJob(base, jobData.job_id, signal);
        if (polled.ok) {
          return {
            ok: true,
            clipId: polled.clipId,
            durationSec: polled.durationSec,
            supportsClipsRoute: true,
          };
        }
        return { ok: false, error: polled.error };
      }
    } else if (jobResp.status !== 404) {
      const errText = await extractBackendError(jobResp);
      return { ok: false, error: errText };
    }

    // 2. Fallback for renderer v3.0.0 without /jobs/render-scene
    const syncResp = await fetch(`${base}/render-scene`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify(payload),
    });

    if (syncResp.ok) {
      const clipData = await syncResp.json().catch(() => ({}));
      if (!clipData?.clip_id) {
        return {
          ok: false,
          error: "Backend /render-scene succeeded but did not return clip_id.",
        };
      }
      return {
        ok: true,
        clipId: String(clipData.clip_id),
        durationSec: typeof clipData.duration_sec === "number" ? clipData.duration_sec : undefined,
        supportsClipsRoute: false,
      };
    }

    if (syncResp.status === 404) {
      return {
        ok: false,
        isNotFound: true,
        error: `Your backend at ${base} does not have /render-scene yet (HTTP 404).\n\nOpen the "Backend Setup" tab to deploy the Dokploy Docker server, or switch to Single Scene mode.`,
      };
    }

    return { ok: false, error: await extractBackendError(syncResp) };
  };

  const stitchClipsOnBackend = async (
    base: string,
    clipIds: string[],
    signal: AbortSignal
  ): Promise<Blob> => {
    // 1. Try timeout-proof async stitch job first (renderer v3.1.0+)
    const jobResp = await fetch(`${base}/jobs/stitch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ clip_ids: clipIds }),
    });

    if (jobResp.ok) {
      const jobData = await jobResp.json().catch(() => ({}));
      if (typeof jobData?.job_id === "string" && jobData.job_id) {
        const polled = await pollRenderJob(base, jobData.job_id, signal);
        if (!polled.ok) {
          throw new Error(`FFmpeg Stitch Error:\n${polled.error}`);
        }
        const dlResp = await fetch(`${base}/clips/${encodeURIComponent(polled.clipId)}`, {
          method: "GET",
          signal,
        });
        if (!dlResp.ok) {
          throw new Error(`Failed to download stitched video: ${await extractBackendError(dlResp)}`);
        }
        const blob = await dlResp.blob();
        if (blob.size === 0) {
          throw new Error("Backend returned an empty stitched video.");
        }
        return blob;
      }
    } else if (jobResp.status !== 404) {
      throw new Error(`FFmpeg Stitch Error:\n${await extractBackendError(jobResp)}`);
    }

    // 2. Fallback for renderer v3.0.0 synchronous /stitch
    const stitchResp = await fetch(`${base}/stitch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ clip_ids: clipIds }),
    });

    if (!stitchResp.ok) {
      throw new Error(`FFmpeg Stitch Error:\n${await extractBackendError(stitchResp)}`);
    }

    const blob = await stitchResp.blob();
    if (blob.size === 0) {
      throw new Error("Backend returned an empty stitched video.");
    }
    return blob;
  };

  const renderSingleClip = async (
    clipNarration: string,
    clipCode: string,
    sceneIdxForError: number | null,
    svgDiagram?: string
  ) => {
    const base = normalizeUrl(backendUrl);
    if (!base) {
      setActiveTab("render");
      setRenderError("Please enter a valid Backend API URL (e.g., https://render.yourdomain.com).");
      return;
    }

    renderAbortRef.current?.abort();
    const controller = new AbortController();
    renderAbortRef.current = controller;

    setActiveTab("render");
    setIsRendering(true);
    setIsStitching(false);
    setSceneProgress([]);
    setRenderError(null);
    setFailedSceneIndex(sceneIdxForError);
    setFixError(null);
    setFixSummary(null);

    const startedAt = performance.now();
    const payload = {
      narration: clipNarration,
      manim_code: clipCode,
      voice,
      quality,
      scene_name: "GeneratedScene",
      aspect_ratio: aspectRatio,
      subtitles,
      svg_diagram: svgDiagram ?? null,
    };

    try {
      // Try async background job first so Cloudflare/Traefik never time out single clips either
      const jobResp = await fetch(`${base}/jobs/render-scene`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });

      let blob: Blob;

      if (jobResp.ok) {
        const jobData = await jobResp.json().catch(() => ({}));
        if (typeof jobData?.job_id !== "string" || !jobData.job_id) {
          setRenderError("Backend started job but did not return job_id.");
          return;
        }
        const polled = await pollRenderJob(base, jobData.job_id, controller.signal);
        if (!polled.ok) {
          setRenderError(polled.error);
          return;
        }
        const clipResp = await fetch(`${base}/clips/${encodeURIComponent(polled.clipId)}`, {
          method: "GET",
          signal: controller.signal,
        });
        if (!clipResp.ok) {
          setRenderError(await extractBackendError(clipResp));
          return;
        }
        blob = await clipResp.blob();
      } else if (jobResp.status === 404) {
        // Fallback to synchronous /render for older backend
        const response = await fetch(`${base}/render`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          setRenderError(await extractBackendError(response));
          return;
        }

        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          setRenderError(await extractBackendError(response));
          return;
        }
        blob = await response.blob();
      } else {
        setRenderError(await extractBackendError(jobResp));
        return;
      }

      if (blob.size === 0) {
        setRenderError("Backend returned an empty video response.");
        return;
      }

      const url = URL.createObjectURL(blob);
      replaceBlobUrl({
        blobUrl: url,
        fileSizeBytes: blob.size,
        durationMs: Math.round(performance.now() - startedAt),
        voice,
        quality,
        aspectRatio,
        sceneCount: 1,
        renderedAt: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setRenderError(formatRenderNetworkError(base, "/render", err));
    } finally {
      setIsRendering(false);
    }
  };

  const renderFullLesson = async () => {
    if (isRendering || scenes.length === 0) return;

    const base = normalizeUrl(backendUrl);
    if (!base) {
      setActiveTab("render");
      setRenderError("Please enter a valid Backend API URL (e.g., https://render.yourdomain.com).");
      return;
    }

    renderAbortRef.current?.abort();
    const controller = new AbortController();
    renderAbortRef.current = controller;

    setActiveTab("render");
    setIsRendering(true);
    setIsStitching(false);
    setRenderError(null);
    setFailedSceneIndex(null);
    setFixError(null);
    setFixSummary(null);

    const startedAt = performance.now();
    const workingScenes = scenes.map((s) => ({ ...s }));
    const initialProgress: SceneRenderProgress[] = workingScenes.map((s) => ({
      sceneId: s.id,
      title: s.title,
      sceneType: s.sceneType,
      visualEngine: s.visualEngine,
      stage: "queued",
      healAttempt: 0,
      maxHealAttempts: autoHeal ? MAX_AUTO_HEAL_ATTEMPTS : 0,
    }));
    setSceneProgress(initialProgress);

    const updateProgress = (index: number, patch: Partial<SceneRenderProgress>) => {
      setSceneProgress((prev) =>
        prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
      );
    };

    const clipIds: string[] = [];

    try {
      for (let i = 0; i < workingScenes.length; i++) {
        if (controller.signal.aborted) return;

        let currentCode = workingScenes[i].manimCode;
        const maxAttempts = autoHeal ? MAX_AUTO_HEAL_ATTEMPTS : 0;
        let renderedClipId: string | null = null;
        let lastErr = "";

        for (let attempt = 0; attempt <= maxAttempts; attempt++) {
          if (controller.signal.aborted) return;

          updateProgress(i, {
            stage: "rendering",
            healAttempt: attempt,
          });

          const outcome = await renderSceneClipOnBackend(
            base,
            {
              narration: workingScenes[i].narration,
              manim_code: currentCode,
              voice,
              quality,
              scene_name: "GeneratedScene",
              aspect_ratio: aspectRatio,
              subtitles,
              svg_diagram: workingScenes[i].svgDiagram ?? null,
            },
            controller.signal
          );

          if (outcome.ok) {
            renderedClipId = outcome.clipId;
            updateProgress(i, {
              stage: "done",
              durationSec: outcome.durationSec,
            });
            break;
          }

          if (outcome.isNotFound) {
            throw new Error(outcome.error);
          }

          lastErr = outcome.error;

          if (attempt < maxAttempts) {
            updateProgress(i, {
              stage: "healing",
              healAttempt: attempt + 1,
            });

            try {
              const repaired = await requestCodeFix(
                currentCode,
                lastErr,
                workingScenes[i].narration,
                workingScenes[i].sceneType
              );
              currentCode = repaired.manim_code;
              workingScenes[i] = { ...workingScenes[i], manimCode: currentCode };

              setScenes([...workingScenes]);
              if (activeProjectId) {
                syncHistoryItem(activeProjectId, { scenes: [...workingScenes] });
              }
              updateProgress(i, { lastFixSummary: repaired.fix_summary });
            } catch (healErr) {
              lastErr = `${lastErr}\n\n(Auto-heal failed: ${
                healErr instanceof Error ? healErr.message : String(healErr)
              })`;
              break;
            }
          }
        }

        if (!renderedClipId) {
          updateProgress(i, { stage: "failed", error: lastErr });
          setFailedSceneIndex(i);
          setActiveSceneIndex(i);
          setRenderError(lastErr || `Scene ${i + 1} failed to render.`);
          return;
        }

        clipIds.push(renderedClipId);
      }

      if (controller.signal.aborted) return;
      setIsStitching(true);

      const blob = await stitchClipsOnBackend(base, clipIds, controller.signal);

      const url = URL.createObjectURL(blob);
      replaceBlobUrl({
        blobUrl: url,
        fileSizeBytes: blob.size,
        durationMs: Math.round(performance.now() - startedAt),
        voice,
        quality,
        aspectRatio,
        sceneCount: clipIds.length,
        renderedAt: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setRenderError(formatRenderNetworkError(base, "/render-scene", err));
    } finally {
      setIsRendering(false);
      setIsStitching(false);
    }
  };

  // Phase 3: A-to-Z Batch Queue Automation Factory
  const startBatchQueue = async () => {
    const base = normalizeUrl(backendUrl);
    if (!base || batchItems.length === 0 || isBatchRunning) return;

    batchAbortRef.current?.abort();
    const controller = new AbortController();
    batchAbortRef.current = controller;

    setIsBatchRunning(true);

    const items = [...batchItems];
    for (let i = 0; i < items.length; i++) {
      if (controller.signal.aborted) break;
      if (items[i].status === "done") continue;

      setBatchCurrentIndex(i);
      setBatchItems((prev) =>
        prev.map((item, idx) => (idx === i ? { ...item, status: "generating", error: undefined } : item))
      );

      try {
        const narrationLanguage =
          VOICE_OPTIONS.find((v) => v.id === voice)?.language ?? "English";

        // 1. Generate multi-scene lesson plan from Gemini
        const genResp = await fetch("/api/generate-lesson", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            topic: items[i].topic,
            subject: items[i].subject,
            teaching_template: teachingTemplate,
            length: videoLength,
            aspect_ratio: aspectRatio,
            enable_3d: enable3D,
            enable_science_packs: enableSciencePacks,
            narration_language: narrationLanguage,
          }),
        });

        const genData = await genResp.json().catch(() => ({}));
        if (!genResp.ok) {
          throw new Error(
            typeof genData?.error === "string"
              ? genData.error
              : `Generation failed with HTTP ${genResp.status}.`
          );
        }

        const generatedScenes: LessonScene[] = Array.isArray(genData.scenes)
          ? genData.scenes.map(
              (s: {
                title?: string;
                role?: SceneRole;
                scene_type?: SceneType;
                visual_engine?: VisualEngine;
                visual_plan?: string;
                narration?: string;
                manim_code?: string;
                svg_diagram?: string;
              }) => {
                const st: SceneType = s.scene_type === "3d" ? "3d" : "2d";
                return {
                  id: createId("scene"),
                  title: String(s.title ?? "Scene"),
                  role: s.role ?? "derivation",
                  sceneType: st,
                  visualEngine: s.visual_engine ?? (st === "3d" ? "manim_3d" : "manim_2d"),
                  visualPlan: String(s.visual_plan ?? ""),
                  narration: String(s.narration ?? ""),
                  manimCode: String(s.manim_code ?? ""),
                  svgDiagram:
                    typeof s.svg_diagram === "string" && s.svg_diagram.trim().startsWith("<svg")
                      ? s.svg_diagram.trim()
                      : undefined,
                };
              }
            )
          : [];

        if (generatedScenes.length === 0) {
          throw new Error("No scenes generated for topic.");
        }

        const lessonTitleStr =
          typeof genData.lesson_title === "string" && genData.lesson_title.trim()
            ? genData.lesson_title.trim()
            : items[i].topic;

        setBatchItems((prev) =>
          prev.map((item, idx) =>
            idx === i ? { ...item, status: "rendering", lessonTitle: lessonTitleStr, sceneCount: generatedScenes.length } : item
          )
        );

        // 2. Render each scene clip on the FastAPI backend (timeout-proof async job polling)
        const clipIds: string[] = [];
        const workingScenes = generatedScenes.map((s) => ({ ...s }));

        for (let sIdx = 0; sIdx < workingScenes.length; sIdx++) {
          if (controller.signal.aborted) break;
          let currentCode = workingScenes[sIdx].manimCode;
          const maxAttempts = autoHeal ? MAX_AUTO_HEAL_ATTEMPTS : 0;
          let sceneClipId: string | null = null;
          let sceneErr = "";

          for (let attempt = 0; attempt <= maxAttempts; attempt++) {
            if (controller.signal.aborted) break;
            const outcome = await renderSceneClipOnBackend(
              base,
              {
                narration: workingScenes[sIdx].narration,
                manim_code: currentCode,
                voice,
                quality,
                scene_name: "GeneratedScene",
                aspect_ratio: aspectRatio,
                subtitles,
                svg_diagram: workingScenes[sIdx].svgDiagram ?? null,
              },
              controller.signal
            );

            if (outcome.ok) {
              sceneClipId = outcome.clipId;
              break;
            }

            sceneErr = outcome.error;
            if (outcome.isNotFound) break;

            if (attempt < maxAttempts) {
              try {
                const rep = await requestCodeFix(
                  currentCode,
                  sceneErr,
                  workingScenes[sIdx].narration,
                  workingScenes[sIdx].sceneType
                );
                currentCode = rep.manim_code;
              } catch {
                break;
              }
            }
          }

          if (!sceneClipId) {
            throw new Error(`Scene ${sIdx + 1} render failed: ${sceneErr}`);
          }
          clipIds.push(sceneClipId);
        }

        if (controller.signal.aborted) break;

        // 3. Stitch scenes into final lesson MP4
        const blob = await stitchClipsOnBackend(base, clipIds, controller.signal);
        const blobUrl = URL.createObjectURL(blob);

        setBatchItems((prev) =>
          prev.map((item, idx) =>
            idx === i ? { ...item, status: "done", renderedBlobUrl: blobUrl } : item
          )
        );

        // Also add to history automatically
        const now = new Date().toISOString();
        const histItem: HistoryItem = {
          id: createId("hist"),
          mode: "lesson",
          topic: items[i].topic,
          lessonTitle: lessonTitleStr,
          subject: items[i].subject,
          teachingTemplate,
          length: videoLength,
          voice,
          quality,
          aspectRatio,
          enable3D,
          enableSciencePacks,
          subtitles,
          narration: generatedScenes[0].narration,
          manimCode: generatedScenes[0].manimCode,
          scenes: generatedScenes,
          createdAt: now,
          updatedAt: now,
        };
        setHistory((prev) => [histItem, ...prev].slice(0, 50));
      } catch (err) {
        if (controller.signal.aborted) break;
        const msg = err instanceof Error ? err.message : "Batch render failed.";
        setBatchItems((prev) =>
          prev.map((item, idx) => (idx === i ? { ...item, status: "failed", error: msg } : item))
        );
      }
    }

    setIsBatchRunning(false);
  };

  const handleAddBatchItems = (topics: string[], subj: ScienceSubject) => {
    const newEntries: BatchQueueItem[] = topics.map((t) => ({
      id: createId("batch"),
      topic: t,
      subject: subj,
      status: "pending",
      sceneCount: 3,
      createdAt: new Date().toISOString(),
    }));
    setBatchItems((prev) => [...prev, ...newEntries]);
  };

  const handleRender = () => {
    if (mode === "lesson") {
      void renderFullLesson();
    } else {
      void renderSingleClip(narration, manimCode, null);
    }
  };

  const handlePreviewActiveScene = () => {
    const active = scenes[activeSceneIndex];
    if (!active) return;
    void renderSingleClip(active.narration, active.manimCode, activeSceneIndex, active.svgDiagram);
  };

  const handleCancelRender = () => {
    renderAbortRef.current?.abort();
    setIsRendering(false);
    setIsStitching(false);
  };

  const handleManualAutoFix = async () => {
    if (isFixingCode || !renderError) return;

    const targetIdx = mode === "lesson" ? failedSceneIndex ?? activeSceneIndex : null;
    const targetScene = targetIdx !== null ? scenes[targetIdx] : null;
    const brokenCode = targetScene ? targetScene.manimCode : manimCode;
    const targetNarration = targetScene ? targetScene.narration : narration;
    const targetType: SceneType = targetScene ? targetScene.sceneType : "2d";

    if (!brokenCode.trim()) return;

    setIsFixingCode(true);
    setFixError(null);

    try {
      const repaired = await requestCodeFix(brokenCode, renderError, targetNarration, targetType);

      if (targetIdx !== null && targetScene) {
        const nextScenes = scenes.map((s, idx) =>
          idx === targetIdx ? { ...s, manimCode: repaired.manim_code } : s
        );
        setScenes(nextScenes);
        if (activeProjectId) {
          syncHistoryItem(activeProjectId, { scenes: nextScenes });
        }
      } else {
        setManimCode(repaired.manim_code);
        if (activeProjectId) {
          syncHistoryItem(activeProjectId, { manimCode: repaired.manim_code });
        }
      }

      setFixSummary(repaired.fix_summary);
      setRenderError(null);
    } catch (err) {
      setFixError(err instanceof Error ? err.message : "Failed to auto-fix Manim code.");
    } finally {
      setIsFixingCode(false);
    }
  };

  const handleUpdateScene = (
    index: number,
    updates: Partial<
      Pick<
        LessonScene,
        "title" | "sceneType" | "visualEngine" | "narration" | "manimCode" | "svgDiagram"
      >
    >
  ) => {
    setScenes((prev) => {
      const next = prev.map((scene, idx) => (idx === index ? { ...scene, ...updates } : scene));
      if (activeProjectId) {
        syncHistoryItem(activeProjectId, { scenes: next });
      }
      return next;
    });
  };

  const handleAddScene = () => {
    const newScene: LessonScene = {
      id: createId("scene"),
      title: `Scene ${scenes.length + 1}`,
      role: "derivation",
      sceneType: "2d",
      visualEngine: "manim_2d",
      visualPlan: "Custom board explanation scene.",
      narration: "Let's look closely at the next step of this concept.",
      manimCode: BLANK_MANIM_TEMPLATE,
    };
    const next = [...scenes, newScene];
    setScenes(next);
    setActiveSceneIndex(next.length - 1);
    if (activeProjectId) {
      syncHistoryItem(activeProjectId, { scenes: next });
    }
  };

  const handleDeleteScene = (index: number) => {
    if (scenes.length <= 1) return;
    const next = scenes.filter((_, idx) => idx !== index);
    setScenes(next);
    setActiveSceneIndex(Math.max(0, Math.min(activeSceneIndex, next.length - 1)));
    if (activeProjectId) {
      syncHistoryItem(activeProjectId, { scenes: next });
    }
  };

  const handleLessonTitleChange = (value: string) => {
    setLessonTitle(value);
    if (activeProjectId) {
      syncHistoryItem(activeProjectId, { lessonTitle: value });
    }
  };

  const handleNarrationChange = (value: string) => {
    setNarration(value);
    if (activeProjectId) {
      syncHistoryItem(activeProjectId, { narration: value });
    }
  };

  const handleManimCodeChange = (value: string) => {
    setManimCode(value);
    if (activeProjectId) {
      syncHistoryItem(activeProjectId, { manimCode: value });
    }
  };

  const handleSelectHistory = (item: HistoryItem) => {
    setActiveProjectId(item.id);
    setMode(item.mode);
    setTopic(item.topic);
    setLessonTitle(item.lessonTitle);
    setSubject(item.subject);
    setTeachingTemplate(item.teachingTemplate || "standard");
    setVideoLength(item.length);
    setVoice(item.voice);
    setQuality(item.quality);
    setAspectRatio(item.aspectRatio);
    setEnable3D(item.enable3D);
    setEnableSciencePacks(item.enableSciencePacks);
    setSubtitles(item.subtitles);
    setNarration(item.narration);
    setManimCode(item.manimCode);
    setScenes(item.scenes);
    setActiveSceneIndex(0);
    setSceneProgress([]);
    setRenderError(null);
    setFailedSceneIndex(null);
    setFixError(null);
    setFixSummary(null);
    setExpandError(null);
    setGenerationError(null);
    setVisualError(null);
    replaceBlobUrl(null);
    setActiveTab("editor");
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeProjectId === id) {
      setActiveProjectId(null);
    }
  };

  const handleClearHistory = () => {
    setHistory([]);
    setActiveProjectId(null);
  };

  const handleNewProject = () => {
    renderAbortRef.current?.abort();
    setIsRendering(false);
    setIsStitching(false);
    setActiveProjectId(null);
    setTopic("");
    setLessonTitle("");
    setScenes([]);
    setActiveSceneIndex(0);
    setNarration("");
    setManimCode("");
    setSceneProgress([]);
    setGenerationError(null);
    setVisualError(null);
    setRenderError(null);
    setFailedSceneIndex(null);
    setFixError(null);
    setFixSummary(null);
    setExpandError(null);
    replaceBlobUrl(null);
    setActiveTab("editor");
    window.requestAnimationFrame(() => {
      topicInputRef.current?.focus();
    });
  };

  const handleStartBlank = () => {
    if (mode === "lesson") {
      const blankScene: LessonScene = {
        id: createId("scene"),
        title: "Introduction",
        role: "hook",
        sceneType: "2d",
        visualEngine: "manim_2d",
        visualPlan: "Opening title and concept introduction on the board.",
        narration: "Welcome to this visual science explainer.",
        manimCode: BLANK_MANIM_TEMPLATE,
      };
      setLessonTitle("Untitled Science Lesson");
      setScenes([blankScene]);
      setActiveSceneIndex(0);
    } else {
      setNarration("Welcome to this visual explainer.");
      setManimCode(BLANK_MANIM_TEMPLATE);
    }
    setActiveTab("editor");
  };

  const hasGeneratedContent =
    mode === "lesson"
      ? scenes.length > 0
      : narration.trim().length > 0 || manimCode.trim().length > 0;

  const currentStep: 1 | 2 | 3 =
    activeTab === "render" || isRendering || Boolean(renderResult)
      ? 3
      : hasGeneratedContent
        ? 2
        : 1;

  const handleSelectStep = (step: 1 | 2 | 3) => {
    if (step === 1) {
      topicInputRef.current?.focus();
      topicInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (step === 2) {
      setActiveTab("editor");
    } else {
      setActiveTab("render");
    }
  };

  const failedSceneTitle =
    failedSceneIndex !== null && scenes[failedSceneIndex] ? scenes[failedSceneIndex].title : null;

  return (
    <div id="top" className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      <StudioHeader
        currentStep={currentStep}
        hasGeneratedContent={hasGeneratedContent}
        hasRenderedVideo={Boolean(renderResult)}
        onSelectStep={handleSelectStep}
        onNewProject={handleNewProject}
        activeTab={activeTab}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
      />

      {/* Mobile View Switcher Bar (< lg screens) */}
      <div className="flex lg:hidden bg-[#090D14] border-b border-slate-800/90 p-2.5 gap-2 sticky top-16 z-20 shadow-md">
        <button
          type="button"
          onClick={() => setMobileView("controls")}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            mobileView === "controls"
              ? "bg-[#FF6B00] text-white shadow-sm"
              : "bg-slate-800/80 text-slate-300 hover:text-white"
          }`}
        >
          1. Topic & Settings
        </button>
        <button
          type="button"
          onClick={() => setMobileView("workspace")}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            mobileView === "workspace"
              ? "bg-[#FF6B00] text-white shadow-sm"
              : "bg-slate-800/80 text-slate-300 hover:text-white"
          }`}
        >
          2. Workspace & Preview
        </button>
      </div>

      {/* Responsive Two-Panel Studio Layout */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[430px_minmax(0,1fr)]">
        {/* Left Panel: Topic Input, Lesson Settings & Dokploy Backend Connection */}
        <div className={`${mobileView === "controls" ? "block" : "hidden"} lg:block`}>
          <LeftPanel
            mode={mode}
            onModeChange={setMode}
            topic={topic}
            onTopicChange={setTopic}
            topicInputRef={topicInputRef}
            subject={subject}
            onSubjectChange={setSubject}
            teachingTemplate={teachingTemplate}
            onTeachingTemplateChange={setTeachingTemplate}
            videoLength={videoLength}
            onVideoLengthChange={setVideoLength}
            aspectRatio={aspectRatio}
            onAspectRatioChange={setAspectRatio}
            voice={voice}
            onVoiceChange={setVoice}
            quality={quality}
            onQualityChange={setQuality}
            enable3D={enable3D}
            onEnable3DChange={setEnable3D}
            enableSciencePacks={enableSciencePacks}
            onEnableSciencePacksChange={setEnableSciencePacks}
            subtitles={subtitles}
            onSubtitlesChange={setSubtitles}
            autoHeal={autoHeal}
            onAutoHealChange={setAutoHeal}
            backendUrl={backendUrl}
            onBackendUrlChange={handleBackendUrlChange}
            connectionStatus={connectionStatus}
            onTestConnection={handleTestConnection}
            onOpenBackendSetup={() => {
              setActiveTab("backend");
              setMobileView("workspace");
            }}
            isGenerating={isGenerating}
            generationError={generationError}
            onGenerate={handleGenerate}
          />
        </div>

        {/* Right Panel: Tabbed Workspace */}
        <section className={`flex flex-col min-w-0 bg-[#0B0F17] ${mobileView === "workspace" ? "flex" : "hidden"} lg:flex`}>
          {/* Workspace Tabs Bar */}
          <div className="border-b border-slate-800/90 px-4 sm:px-6 flex items-center justify-between gap-4 bg-[#0B0F17] overflow-x-auto">
            <div
              role="tablist"
              aria-label="Studio workspace views"
              className="flex items-center gap-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "editor"}
                onClick={() => setActiveTab("editor")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "editor"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Script &amp; Code
                {activeTab === "editor" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "render"}
                onClick={() => setActiveTab("render")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "render"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Render &amp; Preview
                {activeTab === "render" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "batch"}
                onClick={() => setActiveTab("batch")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "batch"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span>A-to-Z Batch Queue</span>
                {batchItems.length > 0 && (
                  <span className="ml-1.5 text-xs text-slate-500 tabular-nums">
                    {batchItems.length}
                  </span>
                )}
                {activeTab === "batch" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "history"}
                onClick={() => setActiveTab("history")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "history"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span>History</span>
                {history.length > 0 && (
                  <span className="ml-1.5 text-xs text-slate-500 tabular-nums">
                    {history.length}
                  </span>
                )}
                {activeTab === "history" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "backend"}
                onClick={() => setActiveTab("backend")}
                className={`relative py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  activeTab === "backend"
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Backend Setup
                {activeTab === "backend" && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#FF6B00]" />
                )}
              </button>
            </div>

            {/* Compact mobile step readout */}
            <div className="md:hidden text-xs text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
              Step {currentStep} of 3
            </div>
          </div>

          {/* Active Tab Panel */}
          <div className="flex-1 flex flex-col">
            {activeTab === "editor" && (
              <ScriptCodeTab
                mode={mode}
                lessonTitle={lessonTitle}
                onLessonTitleChange={handleLessonTitleChange}
                scenes={scenes}
                activeSceneIndex={activeSceneIndex}
                onSelectScene={(idx) => {
                  setActiveSceneIndex(idx);
                  setVisualError(null);
                  setExpandError(null);
                }}
                onUpdateScene={handleUpdateScene}
                onAddScene={handleAddScene}
                onDeleteScene={handleDeleteScene}
                narration={narration}
                manimCode={manimCode}
                onNarrationChange={handleNarrationChange}
                onManimCodeChange={handleManimCodeChange}
                isGenerating={isGenerating}
                isRendering={isRendering}
                isGeneratingVisual={isGeneratingVisual}
                visualError={visualError}
                onGenerateVisual={handleGenerateVisual}
                isExpandingScene={isExpandingScene}
                expandError={expandError}
                onExpandScene={handleExpandScene}
                voice={voice}
                quality={quality}
                aspectRatio={aspectRatio}
                subtitles={subtitles}
                fixSummary={fixSummary}
                onDismissFixSummary={() => setFixSummary(null)}
                onRender={handleRender}
                onPreviewActiveScene={handlePreviewActiveScene}
                onStartBlank={handleStartBlank}
                onFocusTopic={() => handleSelectStep(1)}
              />
            )}

            {activeTab === "render" && (
              <RenderPreviewTab
                mode={mode}
                hasContent={hasGeneratedContent}
                sceneCount={mode === "lesson" ? scenes.length : 1}
                topic={topic}
                lessonTitle={lessonTitle}
                voice={voice}
                quality={quality}
                aspectRatio={aspectRatio}
                subtitles={subtitles}
                autoHeal={autoHeal}
                backendUrl={backendUrl}
                isRendering={isRendering}
                isStitching={isStitching}
                sceneProgress={sceneProgress}
                renderElapsedSec={renderElapsedSec}
                renderResult={renderResult}
                renderError={renderError}
                failedSceneTitle={failedSceneTitle}
                isFixingCode={isFixingCode}
                fixError={fixError}
                fixSummary={fixSummary}
                onRender={handleRender}
                onCancelRender={handleCancelRender}
                onAutoFix={handleManualAutoFix}
                onGoToEditor={() => setActiveTab("editor")}
                onOpenBackendSetup={() => setActiveTab("backend")}
              />
            )}

            {activeTab === "batch" && (
              <BatchQueueTab
                batchItems={batchItems}
                onAddBatchItems={handleAddBatchItems}
                onRemoveItem={(id) => setBatchItems((prev) => prev.filter((b) => b.id !== id))}
                onClearQueue={() => setBatchItems([])}
                isBatchRunning={isBatchRunning}
                currentIndex={batchCurrentIndex}
                onStartBatch={() => void startBatchQueue()}
                onStopBatch={() => {
                  batchAbortRef.current?.abort();
                  setIsBatchRunning(false);
                }}
                backendUrl={backendUrl}
                quality={quality}
                aspectRatio={aspectRatio}
                voice={voice}
                subtitles={subtitles}
                autoHeal={autoHeal}
              />
            )}

            {activeTab === "history" && (
              <HistoryTab
                items={history}
                activeProjectId={activeProjectId}
                onSelect={handleSelectHistory}
                onDelete={handleDeleteHistory}
                onClearAll={handleClearHistory}
                onFocusTopic={() => handleSelectStep(1)}
              />
            )}

            {activeTab === "backend" && (
              <BackendSetupTab
                backendUrl={backendUrl}
                onTestConnection={handleTestConnection}
              />
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
