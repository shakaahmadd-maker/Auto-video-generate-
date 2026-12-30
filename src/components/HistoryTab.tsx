import { useMemo, useState } from "react";
import { ArrowUpRight, Clock, ListPlus, Search, Trash2 } from "lucide-react";
import type { HistoryItem } from "../types";

interface HistoryTabProps {
  items: HistoryItem[];
  activeProjectId: string | null;
  onSelect: (item: HistoryItem) => void;
  onQueueProject: (item: HistoryItem) => void;
  onQueueAllProjects: () => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onFocusTopic: () => void;
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function HistoryTab({
  items,
  activeProjectId,
  onSelect,
  onQueueProject,
  onQueueAllProjects,
  onDelete,
  onClearAll,
  onFocusTopic,
}: HistoryTabProps) {
  const [query, setQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.topic.toLowerCase().includes(q) ||
        item.lessonTitle.toLowerCase().includes(q) ||
        item.narration.toLowerCase().includes(q) ||
        item.voice.toLowerCase().includes(q)
    );
  }, [items, query]);

  if (items.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 sm:p-12 text-center min-h-[480px]">
        <div className="max-w-md space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400">
            <Clock className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-white tracking-tight">
              No saved projects yet
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Every multi-scene lesson and Manim script you create is saved here as a project so you
              can switch between projects or send them to the Sequential Video Queue anytime.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={onFocusTopic}
              className="px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] transition-colors cursor-pointer"
            >
              Generate Your First Lesson
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-6 space-y-5 flex-1">
      {/* Search & Clear Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter saved lessons by topic or script..."
            aria-label="Filter saved lessons"
            className="w-full rounded-lg bg-[#090D14] border border-slate-800 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00] transition-colors"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onQueueAllProjects}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
          >
            <ListPlus className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
            <span>Queue All ({items.length})</span>
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Clear all {items.length} projects?</span>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="px-2.5 py-1.5 rounded-md font-medium text-red-200 bg-red-950/60 hover:bg-red-900/70 border border-red-900/70 transition-colors cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-1.5 rounded-md font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="text-xs font-medium text-slate-400 hover:text-red-400 transition-colors px-2 py-1.5 cursor-pointer"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* History Rows */}
      {filteredItems.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-400">
          No saved lessons match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <ul className="divide-y divide-slate-800/80 border-t border-b border-slate-800/80">
          {filteredItems.map((item) => {
            const isActive = item.id === activeProjectId;
            const previewText =
              item.mode === "lesson" && item.scenes.length > 0
                ? item.scenes.map((s) => s.narration).join(" ")
                : item.narration;

            return (
              <li
                key={item.id}
                className={`group flex items-start justify-between gap-4 py-4 px-3 -mx-3 rounded-lg transition-colors ${
                  isActive ? "bg-slate-800/40" : "hover:bg-slate-900/60"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="flex-1 min-w-0 text-left space-y-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] rounded"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-100 group-hover:text-white truncate">
                      {item.lessonTitle || item.topic || "Untitled Manim Project"}
                    </span>
                    {isActive && (
                      <span className="text-xs font-medium text-[#FF6B00] shrink-0">Active</span>
                    )}
                  </div>

                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {previewText}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums pt-0.5">
                    <span>
                      {item.mode === "lesson"
                        ? `Full Lesson (${item.scenes.length} scenes)`
                        : "Single Scene"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.aspectRatio || "16:9"}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.voice}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.quality === "l" ? "480p" : "720p"}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(item.updatedAt)}</span>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onQueueProject(item)}
                    title="Add this project to the Sequential Video Queue"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
                  >
                    <ListPlus className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
                    <span className="hidden sm:inline">Queue</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    aria-label={`Open ${item.lessonTitle || item.topic}`}
                    title="Open project in editor"
                    className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    aria-label={`Delete ${item.lessonTitle || item.topic}`}
                    className="p-2 rounded-md text-slate-500 hover:text-red-400 hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
