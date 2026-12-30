import { useState } from "react";
import { Check, Copy, Download, Server, Terminal } from "lucide-react";
import {
  DOKPLOY_COMPOSE_YML,
  DOKPLOY_DOCKERFILE,
  FASTAPI_MAIN_PY,
  FASTAPI_REQUIREMENTS_TXT,
} from "../data/fastapiBackendTemplate";

interface BackendSetupTabProps {
  backendUrl: string;
  onTestConnection: () => void;
}

type DeployTarget = "dokploy" | "local";
type FileTab = "dockerfile" | "compose" | "main" | "requirements";

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const FILE_META: Record<
  FileTab,
  { filename: string; subtitle: string; content: string }
> = {
  dockerfile: {
    filename: "Dockerfile",
    subtitle: "Python 3.11 + FFmpeg + Manim CE + Playwright Chromium + Caveat/Kalam/Amiri Handwriting & Noto Fonts",
    content: DOKPLOY_DOCKERFILE,
  },
  compose: {
    filename: "docker-compose.yml",
    subtitle: "Ready for Dokploy Compose or Docker deployment on port 8000",
    content: DOKPLOY_COMPOSE_YML,
  },
  main: {
    filename: "main.py",
    subtitle: "FastAPI v4.1 Hybrid & Beat-Synced Paper Engine — Manim + Playwright Chromium + Per-Beat Edge-TTS + FFmpeg",
    content: FASTAPI_MAIN_PY,
  },
  requirements: {
    filename: "requirements.txt",
    subtitle: "100% free open-source Hybrid Engine Python dependencies (Manim + Playwright + Edge-TTS)",
    content: FASTAPI_REQUIREMENTS_TXT,
  },
};

export function BackendSetupTab({ backendUrl, onTestConnection }: BackendSetupTabProps) {
  const [target, setTarget] = useState<DeployTarget>("dokploy");
  const [activeFile, setActiveFile] = useState<FileTab>("dockerfile");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const localCommands = `pip install -r requirements.txt\nplaywright install chromium\nuvicorn main:app --host 0.0.0.0 --port 8000 --reload`;
  const gitCommands = `git init && git add Dockerfile docker-compose.yml main.py requirements.txt\ngit commit -m "Deploy ManimStudio v4.1 Hybrid & Beat-Synced Paper renderer"`;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadAllBundle = () => {
    downloadTextFile("Dockerfile", DOKPLOY_DOCKERFILE);
    window.setTimeout(() => downloadTextFile("docker-compose.yml", DOKPLOY_COMPOSE_YML), 150);
    window.setTimeout(() => downloadTextFile("requirements.txt", FASTAPI_REQUIREMENTS_TXT), 300);
    window.setTimeout(() => downloadTextFile("main.py", FASTAPI_MAIN_PY), 450);
  };

  const currentFile = FILE_META[activeFile];

  return (
    <div className="p-5 sm:p-6 space-y-6 flex-1">
      {/* Header & Target Switcher */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="text-lg font-semibold text-white tracking-tight">
              Self-Hosted Hybrid &amp; Paper Tutor Render Server v4.1 (Dokploy VPS &amp; Local)
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Deploy this 100% free open-source engine on your Dokploy VPS to render 2D/3D{" "}
              <span className="font-mono text-slate-300">Manim CE</span> scenes,{" "}
              <span className="font-mono text-cyan-300">Playwright Chromium</span> Motion HTML &amp;
              beat-synced Real Handwriting Paper solutions (with bundled Caveat/Kalam/Amiri fonts),
              per-beat Edge-TTS voiceovers, burnt-in subtitles, and seamless FFmpeg stitching.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadAllBundle}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download All 4 Files</span>
            </button>
            <button
              type="button"
              onClick={onTestConnection}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] transition-colors whitespace-nowrap cursor-pointer"
            >
              Test {backendUrl.replace(/\/+$/, "")}/health
            </button>
          </div>
        </div>

        {/* Target Mode Switch */}
        <div
          role="tablist"
          aria-label="Deployment target"
          className="inline-flex items-center gap-1.5 p-1 rounded-lg bg-[#090D14] border border-slate-800/90"
        >
          <button
            type="button"
            role="tab"
            aria-selected={target === "dokploy"}
            onClick={() => {
              setTarget("dokploy");
              setActiveFile("dockerfile");
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              target === "dokploy"
                ? "bg-slate-800 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Server className="w-3.5 h-3.5 text-[#FF6B00]" aria-hidden="true" />
            <span>Dokploy VPS (Recommended)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={target === "local"}
            onClick={() => {
              setTarget("local");
              setActiveFile("main");
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              target === "local"
                ? "bg-slate-800 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Local Machine</span>
          </button>
        </div>
      </section>

      {/* Step-by-Step Guide */}
      {target === "dokploy" ? (
        <section className="pt-5 border-t border-slate-800/80 space-y-4">
          <h3 className="text-sm font-semibold text-white">Deploy on Dokploy in 4 Steps</h3>

          <ol className="space-y-3 text-sm text-slate-300">
            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-[#FF6B00] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                1
              </span>
              <div className="space-y-1">
                <p className="font-medium text-slate-100">
                  Create a small Git repository with all 4 files below
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Click <span className="text-slate-200">Download All 4 Files</span> (
                  <span className="font-mono text-slate-300">Dockerfile</span>,{" "}
                  <span className="font-mono text-slate-300">docker-compose.yml</span>,{" "}
                  <span className="font-mono text-slate-300">main.py</span>,{" "}
                  <span className="font-mono text-slate-300">requirements.txt</span>) and push them
                  to GitHub, GitLab, or Gitea.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-[#FF6B00] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                2
              </span>
              <div className="space-y-1">
                <p className="font-medium text-slate-100">
                  Create an Application in Dokploy (Build Type: Dockerfile)
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  In Dokploy Dashboard → Project → <span className="text-slate-200">Create Service → Application</span>{" "}
                  (or <span className="text-slate-200">Compose</span>). Connect your repository,
                  select <span className="font-mono text-slate-300">Dockerfile</span>, and click{" "}
                  <span className="text-slate-200">Deploy</span>. First build takes ~3–5 minutes to
                  install Manim CE, FFmpeg, RDKit, and SciPy.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-[#FF6B00] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                3
              </span>
              <div className="space-y-1">
                <p className="font-medium text-slate-100">
                  Attach an HTTPS Domain on Container Port 8000
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Open the <span className="text-slate-200">Domains</span> tab in Dokploy, add a
                  subdomain like <span className="font-mono text-slate-200">render.yourdomain.com</span>{" "}
                  pointing to Container Port <span className="font-mono text-slate-200">8000</span>{" "}
                  with HTTPS / Let&apos;s Encrypt enabled. HTTPS is important so your browser can
                  connect without mixed-content blocks.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-[#FF6B00] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                4
              </span>
              <div className="space-y-1">
                <p className="font-medium text-slate-100">
                  Connect ManimStudio &amp; Tune Concurrency for Your VPS
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Paste <span className="font-mono text-slate-200">https://render.yourdomain.com</span>{" "}
                  into the left panel&apos;s <span className="text-slate-200">Backend API URL</span>{" "}
                  and click <span className="text-slate-200">Test Connection</span>. On a 2–4 GB RAM
                  VPS, keep <span className="font-mono text-slate-300">MAX_CONCURRENT_RENDERS=1</span>{" "}
                  or <span className="font-mono text-slate-300">2</span>; rendered temp clips
                  auto-delete after 2 hours so disk space stays clean.
                </p>
              </div>
            </li>
          </ol>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs text-slate-500">Quick git helper</span>
            <button
              type="button"
              onClick={() => copyText("git", gitCommands)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              {copiedKey === "git" ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <pre className="rounded-lg bg-[#090D14] border border-slate-800 px-4 py-3 text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
            <code>{gitCommands}</code>
          </pre>
        </section>
      ) : (
        <section className="pt-5 border-t border-slate-800/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Run Locally with Python 3.10+</h3>
            <button
              type="button"
              onClick={() => copyText("local", localCommands)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
            >
              {copiedKey === "local" ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy Commands</span>
                </>
              )}
            </button>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Requires Python 3.10+ and <span className="font-mono text-slate-200">ffmpeg</span> on
            your system PATH. Save <span className="font-mono text-slate-300">main.py</span> and{" "}
            <span className="font-mono text-slate-300">requirements.txt</span> in a folder and run:
          </p>

          <pre className="rounded-lg bg-[#090D14] border border-slate-800 px-4 py-3 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed flex items-start gap-2.5">
            <Terminal className="w-4 h-4 text-[#FF6B00] shrink-0 mt-0.5" aria-hidden="true" />
            <code>{localCommands}</code>
          </pre>
        </section>
      )}

      {/* Tabbed File Viewer */}
      <section className="pt-5 border-t border-slate-800/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Server configuration files" className="flex items-center gap-1.5 overflow-x-auto">
            {(["dockerfile", "compose", "main", "requirements"] as FileTab[]).map((key) => {
              const isSelected = activeFile === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveFile(key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? "bg-slate-800 text-white border border-slate-700"
                      : "text-slate-400 hover:text-slate-200 border border-transparent"
                  }`}
                >
                  {FILE_META[key].filename}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copyText(activeFile, currentFile.content)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
            >
              {copiedKey === activeFile ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy {currentFile.filename}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(currentFile.filename, currentFile.content)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#EA580C] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download</span>
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-500">{currentFile.subtitle}</p>

        <pre className="max-h-[440px] overflow-auto rounded-lg bg-[#090D14] border border-slate-800 p-4 text-xs font-mono text-slate-300 leading-6">
          <code>{currentFile.content}</code>
        </pre>
      </section>
    </div>
  );
}
