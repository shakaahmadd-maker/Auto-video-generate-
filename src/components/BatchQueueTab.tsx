import { useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Layers,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  SUBJECT_OPTIONS,
  VOICE_OPTIONS,
  type AspectRatio,
  type BatchQueueItem,
  type RenderQuality,
  type ScienceSubject,
  type VoiceId,
} from "../types";

interface BatchQueueTabProps {
  batchItems: BatchQueueItem[];
  onAddBatchItems: (topics: string[], subject: ScienceSubject) => void;
  onMoveItem: (index: number, direction: "up" | "down") => void;
  onRetryItem: (id: string) => void;
  onOpenQueueItemInEditor: (item: BatchQueueItem) => void;
  onRemoveItem: (id: string) => void;
  onClearQueue: () => void;
  isBatchRunning: boolean;
  currentIndex: number;
  onStartBatch: () => void;
  onStopBatch: () => void;
  backendUrl: string;
  quality: RenderQuality;
  aspectRatio: AspectRatio;
  voice: VoiceId;
  subtitles: boolean;
  autoHeal: boolean;
}

const DEFAULT_CURRICULUM_PRESETS: Array<{ label: string; defaultSubject: ScienceSubject; topics: string[] }> = [
  {
    label: "Language Learning Starter (8 Topics)",
    defaultSubject: "language_learning",
    topics: [
      "English present, past, and future tenses with visual timelines",
      "Essential Spanish everyday greetings and polite phrases with flashcards",
      "Arabic alphabet basics and common daily greetings with pronunciation",
      "French pronunciation rules and café ordering dialogue",
      "English phrasal verbs explained visually with sentence cards",
      "Active vs passive voice in English grammar with color-coded blocks",
      "Common Urdu polite expressions and sentence structure (SOV order)",
      "Mandarin Chinese four tones explained visually with pitch curves",
    ],
  },
  {
    label: "Physics Essentials (10 Topics)",
    defaultSubject: "physics",
    topics: [
      "Ohm's law and circuit resistance",
      "Electromagnetic induction and Faraday's law",
      "Newton's laws of motion",
      "Kinetic and potential energy conservation",
      "Wave interference and diffraction",
      "Projectile motion with gravity",
      "Doppler effect in sound waves",
      "Magnetic fields around current-carrying wires",
      "Thermodynamics and heat engines",
      "Special relativity time dilation",
    ],
  },
  {
    label: "Calculus & Math (8 Topics)",
    defaultSubject: "mathematics",
    topics: [
      "Pythagorean theorem geometric proof",
      "Derivative as instantaneous rate of change",
      "Fundamental theorem of calculus",
      "Limits and continuity intuitively",
      "Matrix multiplication and linear transformations",
      "Euler's formula in complex analysis",
      "Quadratic formula derivation",
      "Probability distributions and expected value",
    ],
  },
  {
    label: "Coding, History & Economics (8 Topics)",
    defaultSubject: "auto",
    topics: [
      "Binary search algorithm step-by-step code walkthrough",
      "How hash maps achieve O(1) lookup time",
      "Recursion and the call stack visually",
      "The ancient Silk Road trade network timeline",
      "Industrial Revolution key inventions timeline",
      "Supply, demand, and market equilibrium curves",
      "Compound interest and exponential wealth growth",
      "How HTTP and DNS load a webpage step by step",
    ],
  },
];

function slugifyFilename(title: string, seqIndex?: number): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 44);
  const prefix = typeof seqIndex === "number" ? `${String(seqIndex + 1).padStart(2, "0")}-` : "";
  return cleaned ? `${prefix}manimstudio-${cleaned}.mp4` : `${prefix}manimstudio-lesson.mp4`;
}

function getVoiceShortName(voiceId: VoiceId): string {
  const found = VOICE_OPTIONS.find((v) => v.id === voiceId);
  return found ? `${found.name} (${found.language})` : voiceId;
}

export function BatchQueueTab({
  batchItems,
  onAddBatchItems,
  onMoveItem,
  onRetryItem,
  onOpenQueueItemInEditor,
  onRemoveItem,
  onClearQueue,
  isBatchRunning,
  currentIndex,
  onStartBatch,
  onStopBatch,
  backendUrl,
  quality,
  aspectRatio,
  voice,
  subtitles,
  autoHeal,
}: BatchQueueTabProps) {
  const [pastedText, setPastedText] = useState("");
  const [subject, setSubject] = useState<ScienceSubject>("auto");

  const handleAddCustom = () => {
    const lines = pastedText
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) return;
    onAddBatchItems(lines, subject);
    setPastedText("");
  };

  const handleAddPreset = (label: string) => {
    const found = DEFAULT_CURRICULUM_PRESETS.find((p) => p.label === label);
    if (!found) return;
    onAddBatchItems(found.topics, subject === "auto" ? found.defaultSubject : subject);
  };

  const completedItems = batchItems
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item.status === "done" && Boolean(item.renderedBlobUrl));
  const completedCount = batchItems.filter((i) => i.status === "done").length;
  const failedCount = batchItems.filter((i) => i.status === "failed").length;
  const pendingCount = batchItems.filter((i) => i.status === "pending" || i.status === "failed").length;

  const handleDownloadAllReady = () => {
    completedItems.forEach(({ item, idx }, i) => {
      if (!item.renderedBlobUrl) return;
      window.setTimeout(() => {
        const a = document.createElement("a");
        a.href = item.renderedBlobUrl!;
        a.download = slugifyFilename(item.lessonTitle || item.topic, idx);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }, i * 300);
    });
  };

  return (
    <div className="p-5 sm:p-6 space-y-6 flex-1">
      {/* Header & Stats */}
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-[#FF6B00]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-white tracking-tight">
              Multi-Project Sequential Queue
            </h2>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            Carry multiple projects at once—each with its own language, voice, aspect ratio, template,
            or pre-edited scenes—reorder them, and render the entire video sequence automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {batchItems.length > 0 && (
            <div className="flex items-center gap-3 px-3.5 py-2 rounded-lg bg-[#090D14] border border-slate-800 text-xs tabular-nums text-slate-300">
              <span>Projects: {batchItems.length}</span>
              <span className="text-emerald-400">Done: {completedCount}</span>
              {failedCount > 0 && <span className="text-red-400">Failed: {failedCount}</span>}
            </div>
          )}

          {completedItems.length >= 2 && (
            <button
              type="button"
              onClick={handleDownloadAllReady}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download All ({completedItems.length})</span>
            </button>
          )}

          {isBatchRunning ? (
            <button
              type="button"
              onClick={onStopBatch}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-500 transition-colors cursor-pointer"
            >
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Stop Sequence</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartBatch}
              disabled={batchItems.length === 0 || pendingCount === 0}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>
                {completedCount > 0
                  ? `Run Remaining (${pendingCount})`
                  : `Render Sequence (${batchItems.length})`}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Queue List Table (Promoted to top so multi-project sequence is always front & center) */}
      <section className="pt-4 border-t border-slate-800/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-white">
            Video Sequence ({batchItems.length} {batchItems.length === 1 ? "Project" : "Projects"})
          </h3>
          {batchItems.length > 0 && !isBatchRunning && (
            <button
              type="button"
              onClick={onClearQueue}
              className="text-xs text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
            >
              Clear Queue
            </button>
          )}
        </div>

        {batchItems.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-500 rounded-lg border border-slate-800/80 bg-[#090D14]/50 space-y-1.5">
            <p className="text-slate-300 font-medium text-sm">Your project queue is empty</p>
            <p>
              Use <span className="text-slate-200 font-medium">Add Project to Sequence Queue</span> in
              the left panel, queue saved lessons from the{" "}
              <span className="text-slate-200 font-medium">Projects</span> tab, or paste multiple topics
              below.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#090D14]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E1420] text-slate-400 uppercase font-mono text-[10px] tracking-wider border-b border-slate-800">
                <tr>
                  <th className="px-3 py-3 font-semibold w-16">Order</th>
                  <th className="px-4 py-3 font-semibold">Project / Topic</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Project Settings</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {batchItems.map((item, idx) => {
                  const isCurrent = isBatchRunning && currentIndex === idx;
                  const itemAspect = item.aspectRatio ?? aspectRatio;
                  const itemQuality = item.quality ?? quality;
                  const itemVoice = item.voice ?? voice;
                  const hasPrebuiltScenes =
                    (Array.isArray(item.scenes) && item.scenes.length > 0) ||
                    (item.mode === "single" && Boolean(item.manimCode?.trim()));

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isCurrent ? "bg-slate-800/40" : "hover:bg-slate-900/40"
                      }`}
                    >
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-slate-400 tabular-nums w-5 text-center">
                            {idx + 1}
                          </span>
                          {!isBatchRunning && batchItems.length > 1 && (
                            <div className="flex flex-col">
                              <button
                                type="button"
                                onClick={() => onMoveItem(idx, "up")}
                                disabled={idx === 0}
                                aria-label="Move project earlier in sequence"
                                className="p-0.5 text-slate-500 hover:text-white disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onMoveItem(idx, "down")}
                                disabled={idx === batchItems.length - 1}
                                aria-label="Move project later in sequence"
                                className="p-0.5 text-slate-500 hover:text-white disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-200 max-w-md">
                          {item.lessonTitle || item.topic}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                          <span className={hasPrebuiltScenes ? "text-emerald-400" : "text-slate-400"}>
                            {hasPrebuiltScenes
                              ? item.mode === "single"
                                ? "Ready single scene"
                                : `Ready (${item.scenes?.length ?? item.sceneCount} edited scenes)`
                              : "Auto-generate script & scenes"}
                          </span>
                          {item.lessonTitle && item.lessonTitle !== item.topic && (
                            <span className="truncate max-w-[240px]">· {item.topic}</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {item.status === "pending" && (
                          <span className="text-slate-500">Queued</span>
                        )}
                        {item.status === "generating" && (
                          <span className="inline-flex items-center gap-1.5 text-[#FF6B00]">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>Planning Lesson...</span>
                          </span>
                        )}
                        {item.status === "rendering" && (
                          <span className="inline-flex items-center gap-1.5 text-amber-400">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>Rendering Video...</span>
                          </span>
                        )}
                        {item.status === "done" && (
                          <span className="inline-flex items-center gap-1.5 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Done ({item.sceneCount} {item.sceneCount === 1 ? "scene" : "scenes"})</span>
                          </span>
                        )}
                        {item.status === "failed" && (
                          <span
                            className="inline-flex items-center gap-1.5 text-red-400"
                            title={item.error}
                          >
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate max-w-[200px]">
                              {item.error || "Render failed"}
                            </span>
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-400 tabular-nums whitespace-nowrap">
                        <div className="font-mono text-[11px]">
                          {itemAspect} · {itemQuality === "l" ? "480p" : "720p"}
                          {item.length ? ` · ${item.length}` : ""}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {getVoiceShortName(itemVoice)}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {item.renderedBlobUrl && (
                            <a
                              href={item.renderedBlobUrl}
                              download={slugifyFilename(item.lessonTitle || item.topic, idx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FF6B00] hover:bg-[#EA580C] text-white font-medium transition-colors"
                            >
                              <Download className="w-3 h-3" aria-hidden="true" />
                              <span>MP4</span>
                            </a>
                          )}

                          {hasPrebuiltScenes && !isBatchRunning && (
                            <button
                              type="button"
                              onClick={() => onOpenQueueItemInEditor(item)}
                              title="Open this project in Script & Code editor"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
                            >
                              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          )}

                          {item.status === "failed" && !isBatchRunning && (
                            <button
                              type="button"
                              onClick={() => onRetryItem(item.id)}
                              title="Reset to queued so it runs again"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-amber-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" aria-hidden="true" />
                              <span>Re-queue</span>
                            </button>
                          )}

                          {!isBatchRunning && (
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.id)}
                              aria-label={`Remove ${item.lessonTitle || item.topic}`}
                              className="p-1.5 rounded text-slate-500 hover:text-red-400 hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="pt-1 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>Backend: {backendUrl.replace(/\/+$/, "")}</span>
          <span>Subtitles: {subtitles ? "Enabled" : "Disabled"}</span>
          <span>Auto-heal: {autoHeal ? "Enabled" : "Disabled"}</span>
        </div>
      </section>

      {/* Add Multiple Topics Input & Curriculum Presets */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-5 border-t border-slate-800/80">
        <div className="space-y-3">
          <label htmlFor="batch-textarea" className="block text-sm font-semibold text-white">
            Bulk Add Topics (One per line)
          </label>
          <textarea
            id="batch-textarea"
            rows={5}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Ohm's law&#10;Mitosis cell division&#10;Pythagorean theorem&#10;Electromagnetic induction"
            className="w-full rounded-lg bg-[#090D14] border border-slate-800 px-3.5 py-3 text-xs font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors resize-y"
          />
          <div className="flex items-center justify-between gap-3">
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value as ScienceSubject)}
              aria-label="Subject focus for pasted topics"
              className="rounded-lg bg-[#090D14] border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-[#FF6B00] cursor-pointer"
            >
              {SUBJECT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#0E1420] text-slate-100">
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleAddCustom}
              disabled={!pastedText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add to Sequence</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <span className="block text-sm font-semibold text-white">Curriculum Presets</span>
          <div className="space-y-2">
            {DEFAULT_CURRICULUM_PRESETS.map((preset) => (
              <div
                key={preset.label}
                className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#090D14] border border-slate-800"
              >
                <div>
                  <p className="text-xs font-medium text-slate-200">{preset.label}</p>
                  <p className="text-[11px] text-slate-500">
                    {preset.topics.length} curated lessons (captures current voice &amp; format)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddPreset(preset.label)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>Load Preset</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
