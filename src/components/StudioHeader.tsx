import { ArrowRight, Check, Moon, Plus, Sun } from "lucide-react";
import type { StudioTheme, WorkspaceTab } from "../types";

interface StudioHeaderProps {
  currentStep: 1 | 2 | 3;
  hasGeneratedContent: boolean;
  hasRenderedVideo: boolean;
  onSelectStep: (step: 1 | 2 | 3) => void;
  onNewProject: () => void;
  activeTab: WorkspaceTab;
  theme: StudioTheme;
  onToggleTheme: () => void;
}

export function StudioHeader({
  currentStep,
  hasGeneratedContent,
  hasRenderedVideo,
  onSelectStep,
  onNewProject,
  theme,
  onToggleTheme,
}: StudioHeaderProps) {
  const steps: Array<{ num: 1 | 2 | 3; label: string; completed: boolean }> = [
    { num: 1, label: "Write", completed: hasGeneratedContent },
    { num: 2, label: "Edit", completed: hasRenderedVideo },
    { num: 3, label: "Render", completed: hasRenderedVideo },
  ];

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-slate-800/90 bg-[#0B0F17]/95 backdrop-blur-sm px-4 sm:px-6">
      <div className="h-full max-w-[1680px] mx-auto flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectStep(1);
          }}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] rounded-md"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="24" height="24" rx="6" fill="#FF6B00" />
            <path
              d="M6.5 16.5V7.5L12 13L17.5 7.5V16.5"
              stroke="#0B0F17"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span style={{ fontFamily: "var(--font-display)" }}>ManimStudio</span>
        </a>

        {/* Zone 2: Step indicators (1. Write -> 2. Edit -> 3. Render) */}
        <nav
          aria-label="Workflow steps"
          className="hidden md:flex items-center gap-3 text-sm font-medium"
        >
          {steps.map((step, index) => {
            const isActive = currentStep === step.num;
            const isDone = step.completed && !isActive;

            return (
              <div key={step.num} className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSelectStep(step.num)}
                  className={`flex items-center gap-2 py-1.5 px-2 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] cursor-pointer ${
                    isActive
                      ? "text-white"
                      : isDone
                        ? "text-slate-300 hover:text-white"
                        : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums transition-colors ${
                      isActive
                        ? "bg-[#FF6B00] text-white"
                        : isDone
                          ? "bg-slate-800 text-emerald-400"
                          : "bg-slate-800/80 text-slate-400"
                    }`}
                  >
                    {isDone ? <Check className="w-3 h-3" strokeWidth={2.5} /> : step.num}
                  </span>
                  <span>
                    {step.num}. {step.label}
                  </span>
                </button>
                {index < steps.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                )}
              </div>
            );
          })}
        </nav>

        {/* Zone 3: Day/Night theme switch & New Project action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to Day Mode" : "Switch to Night Mode"}
            title={theme === "dark" ? "Switch to Day Mode" : "Switch to Night Mode"}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Day</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                <span className="hidden sm:inline">Night</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNewProject}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Project</span>
          </button>
        </div>
      </div>
    </header>
  );
}
