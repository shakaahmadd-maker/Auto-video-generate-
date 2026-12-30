import { useEffect, useState } from "react";
import { Check, Code2, Copy, Download, RefreshCw } from "lucide-react";

interface SvgDiagramPreviewProps {
  svgMarkup: string;
  title: string;
  onChangeSvg: (nextSvg: string) => void;
  onRegenerate?: () => void;
  isRegenerating?: boolean;
}

export function SvgDiagramPreview({
  svgMarkup,
  title,
  onChangeSvg,
  onRegenerate,
  isRegenerating = false,
}: SvgDiagramPreviewProps) {
  const [blobUrl, setBlobUrl] = useState<string>("");
  const [showSource, setShowSource] = useState(false);
  const [copied, setCopied] = useState(false);

  // Render SVG via sandboxed Blob URL in <img> so scripts can never execute
  useEffect(() => {
    const cleaned = svgMarkup.trim();
    if (!cleaned.startsWith("<svg")) {
      setBlobUrl("");
      return;
    }
    const blob = new Blob([cleaned], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [svgMarkup]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(svgMarkup);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `${(title || "diagram").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#090D14] overflow-hidden">
      <div data-preserve-dark="true" className="p-4 flex items-center justify-center bg-[#090D14] min-h-[240px]">
        {blobUrl ? (
          <img
            src={blobUrl}
            alt={`Scientific diagram for ${title}`}
            referrerPolicy="no-referrer"
            className="max-h-[300px] w-auto max-w-full object-contain"
          />
        ) : (
          <p className="text-xs text-slate-500">Invalid SVG markup.</p>
        )}
      </div>

      {showSource && (
        <div className="border-t border-slate-800/90 p-3 bg-[#0B0F17]">
          <textarea
            rows={8}
            value={svgMarkup}
            onChange={(e) => onChangeSvg(e.target.value)}
            spellCheck={false}
            aria-label="Editable SVG diagram markup"
            className="w-full rounded-lg bg-[#090D14] border border-slate-800 px-3 py-2 text-xs font-mono text-slate-300 focus:outline-none focus:border-[#FF6B00] resize-y"
          />
        </div>
      )}

      <div className="px-4 py-2.5 border-t border-slate-800/90 bg-[#0E1420] flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-slate-400">
          Sent automatically as <span className="font-mono text-slate-300">diagram.svg</span> for{" "}
          <span className="font-mono text-slate-300">SVGMobject</span>
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSource((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 transition-colors cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showSource ? "Hide SVG Code" : "Edit SVG"}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 transition-colors cursor-pointer"
          >
            {copied ? (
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

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download SVG</span>
          </button>

          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              disabled={isRegenerating}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRegenerating ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Regenerate</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
