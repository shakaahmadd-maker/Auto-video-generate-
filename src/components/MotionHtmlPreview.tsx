import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2, Pause, Play, RotateCcw, Sparkles } from "lucide-react";
import type { AspectRatio } from "../types";

interface MotionHtmlPreviewProps {
  htmlCode: string;
  aspectRatio: AspectRatio;
  estimatedDurationSec: number;
  isRtl: boolean;
}

const OFFLINE_CSP_META = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:;">`;

function buildSandboxedSrcDoc(rawHtml: string, isRtl: boolean): string {
  const trimmed = (rawHtml || "").trim();
  if (!trimmed) {
    return `<!DOCTYPE html>
<html lang="en"${isRtl ? ' dir="rtl"' : ""}>
<head>
  <meta charset="UTF-8" />
  ${OFFLINE_CSP_META}
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 100vw;
      height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0B0F17;
      color: #94A3B8;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 16px;
      text-align: center;
      padding: 24px;
    }
  </style>
</head>
<body>
  <div>Enter or generate Motion HTML/CSS/JS code to preview animations live.</div>
</body>
</html>`;
  }

  // Inject strict offline CSP meta inside <head> (or prepend if partial HTML fragment)
  let doc = trimmed;
  if (/<head[^>]*>/i.test(doc)) {
    doc = doc.replace(/<head([^>]*)>/i, `<head$1>\n${OFFLINE_CSP_META}`);
  } else if (/<html[^>]*>/i.test(doc)) {
    doc = doc.replace(/<html([^>]*)>/i, `<html$1>\n<head>${OFFLINE_CSP_META}</head>`);
  } else {
    doc = `<!DOCTYPE html>\n<html${isRtl ? ' dir="rtl"' : ""}>\n<head><meta charset="UTF-8" />${OFFLINE_CSP_META}</head>\n<body>\n${doc}\n</body>\n</html>`;
  }

  // Ensure dir="rtl" is present when RTL language is active and not already specified
  if (isRtl && /<html(?![^>]*\bdir=)[^>]*>/i.test(doc)) {
    doc = doc.replace(/<html([^>]*)>/i, `<html$1 dir="rtl">`);
  }

  return doc;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function MotionHtmlPreview({
  htmlCode,
  aspectRatio,
  estimatedDurationSec,
  isRtl,
}: MotionHtmlPreviewProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [replayKey, setReplayKey] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [activePhase, setActivePhase] = useState<"understand" | "plan" | "solve" | "takeaway" | null>(null);

  // Debounce live edits slightly so typing doesn't flash the iframe on every keystroke
  const [debouncedHtml, setDebouncedHtml] = useState(htmlCode);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedHtml(htmlCode);
      setElapsedSec(0);
      setIsPlaying(true);
      setActivePhase(null);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [htmlCode]);

  const isViralPaperHtml = useMemo(
    () =>
      debouncedHtml.includes("__VIRAL_PAPER_READY__") ||
      debouncedHtml.includes("viral_paper_seek"),
    [debouncedHtml]
  );

  // Elapsed timer synchronized with replayKey and debouncedHtml
  useEffect(() => {
    setElapsedSec(0);
    setIsPlaying(true);
    const start = Date.now();
    const interval = window.setInterval(() => {
      const next = (Date.now() - start) / 1000;
      setElapsedSec(next);
    }, 250);
    return () => window.clearInterval(interval);
  }, [replayKey, debouncedHtml]);

  const sendViralControl = (payload: Record<string, unknown>) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(payload, "*");
    } catch {
      // ignore iframe postMessage errors
    }
  };

  const handleJumpPhase = (phase: "understand" | "plan" | "solve" | "takeaway") => {
    setActivePhase(phase);
    setIsPlaying(true);
    sendViralControl({ type: "viral_paper_seek_phase", phase, autoplay: true });
  };

  const handleTogglePlayPause = () => {
    if (isPlaying) {
      setIsPlaying(false);
      sendViralControl({ type: "viral_paper_pause" });
    } else {
      setIsPlaying(true);
      sendViralControl({ type: "viral_paper_play" });
    }
  };

  const srcDoc = useMemo(
    () => buildSandboxedSrcDoc(debouncedHtml, isRtl),
    [debouncedHtml, isRtl]
  );

  const looksLikeHtml =
    /<!doctype\s+html|<html|<body|<style|<div/i.test(htmlCode.trim());

  const aspectContainerClass =
    aspectRatio === "9:16"
      ? "aspect-[9/16] max-h-[420px] mx-auto"
      : aspectRatio === "4:5"
        ? "aspect-[4/5] max-h-[420px] mx-auto"
        : aspectRatio === "1:1"
          ? "aspect-square max-h-[380px] mx-auto"
          : "aspect-video w-full";

  const clampedProgress = Math.min(
    100,
    estimatedDurationSec > 0 ? (elapsedSec / estimatedDurationSec) * 100 : 0
  );

  return (
    <div className="rounded-xl border border-cyan-900/60 bg-[#090D14] flex flex-col overflow-hidden">
      {/* Header Bar */}
      <div className="px-3.5 py-2.5 border-b border-slate-800/90 bg-[#0E1420] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold text-white whitespace-nowrap">
            Live Motion Preview
          </span>
          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">
            {aspectRatio}
          </span>
          {isRtl && (
            <span className="px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-800/70 text-[10px] font-mono text-cyan-300">
              RTL
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            {formatTimer(Math.min(elapsedSec, estimatedDurationSec))} / {formatTimer(estimatedDurationSec)}
          </span>
          <button
            type="button"
            onClick={() => setReplayKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Replay Animation</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Shrink preview" : "Expand preview"}
            title={expanded ? "Compact view" : "Larger preview"}
            className="p-1.5 rounded-md text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
          >
            {expanded ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Sandboxed Live Canvas */}
      <div className="p-3 bg-[#06090F] flex-1 flex flex-col items-center justify-center">
        {!looksLikeHtml && htmlCode.trim().length > 0 ? (
          <div className="w-full rounded-lg border border-amber-900/60 bg-amber-950/20 p-5 text-center space-y-2">
            <p className="text-xs font-semibold text-amber-300">
              Current editor code looks like Python/Manim, not HTML5
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Use the <span className="text-slate-200 font-medium">Convert to Motion HTML</span>{" "}
              button or type an AI prompt above to turn this scene into an animated HTML/CSS/JS
              motion graphic.
            </p>
          </div>
        ) : (
          <div
            className={`relative rounded-lg overflow-hidden border border-slate-800 bg-black shadow-lg ${
              expanded
                ? aspectRatio === "9:16"
                  ? "aspect-[9/16] h-[540px] mx-auto"
                  : aspectRatio === "4:5"
                    ? "aspect-[4/5] h-[520px] mx-auto"
                    : aspectRatio === "1:1"
                      ? "aspect-square h-[480px] mx-auto"
                      : "aspect-video w-full"
                : aspectContainerClass
            }`}
          >
            <iframe
              ref={iframeRef}
              key={`${replayKey}-${aspectRatio}-${isRtl ? "rtl" : "ltr"}`}
              title="Live Motion HTML Scene Preview"
              srcDoc={srcDoc}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              className="w-full h-full border-0 bg-[#0B0F17]"
            />
          </div>
        )}
      </div>

      {/* Interactive 4-Phase Jump Bar for Viral Taped-Paper & Planner scenes */}
      {isViralPaperHtml && looksLikeHtml && (
        <div className="px-3 py-2 border-t border-slate-800/90 bg-[#0E1420] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleTogglePlayPause}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700/80 transition-colors cursor-pointer"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3 h-3 text-cyan-400" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                  <span>Play</span>
                </>
              )}
            </button>
            {(
              [
                { id: "understand", label: "1. Understand" },
                { id: "plan", label: "2. Plan" },
                { id: "solve", label: "3. Solve" },
                { id: "takeaway", label: "4. Takeaway" },
              ] as const
            ).map((ph) => {
              const active = activePhase === ph.id;
              return (
                <button
                  key={ph.id}
                  type="button"
                  onClick={() => handleJumpPhase(ph.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#FF6B00]/15 border-[#FF6B00]/70 text-[#FF6B00]"
                      : "bg-[#090D14] border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
                  }`}
                >
                  {ph.label}
                </button>
              );
            })}
          </div>
          <span className="text-[10px] font-mono text-slate-500">
            Jump phase
          </span>
        </div>
      )}

      {/* Timeline Progress Strip */}
      <div className="h-1 bg-slate-900 w-full overflow-hidden">
        <div
          className="h-full bg-cyan-500 transition-all duration-200"
          style={{ width: `${clampedProgress}%` }}
        />
      </div>
    </div>
  );
}
