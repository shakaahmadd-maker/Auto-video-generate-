import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Circle,
  Highlighter,
  Loader2,
  PenTool,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import type { StudioTheme } from "../../types";
import type { CustomHandwritingStroke } from "./types";

interface HandwritingPadModalProps {
  theme: StudioTheme;
  questionNumber: string;
  questionTitle: string;
  pageNumber: number;
  pageImageDataUrl: string | null;
  loadingPageImage: boolean;
  questionBox?: [number, number, number, number];
  initialStrokes: CustomHandwritingStroke[];
  onSaveStrokes: (strokes: CustomHandwritingStroke[]) => void;
  onClose: () => void;
}

type PadTool = "pen" | "highlighter" | "arrow" | "circle";

const INK_SWATCHES = [
  { id: "navy", color: "#1E3A8A", label: "Navy Ink" },
  { id: "red", color: "#DC2626", label: "Examiner Red" },
  { id: "green", color: "#059669", label: "Answer Emerald" },
  { id: "violet", color: "#6D28D9", label: "Formula Violet" },
  { id: "charcoal", color: "#0F172A", label: "Black Gel" },
  { id: "yellow", color: "#FACC15", label: "Yellow Marker" },
];

const NIB_SIZES = [
  { id: "fine", size: 2.2, label: "Fine" },
  { id: "med", size: 3.4, label: "Medium" },
  { id: "bold", size: 5.2, label: "Bold" },
];

function buildCirclePoints(
  x0: number,
  y0: number,
  x1: number,
  y1: number
): Array<[number, number]> {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rx = Math.max(0.012, Math.abs(x1 - x0) / 2);
  const ry = Math.max(0.012, Math.abs(y1 - y0) / 2);
  const pts: Array<[number, number]> = [];
  const segs = 28;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([
      Number((cx + Math.cos(a) * rx).toFixed(4)),
      Number((cy + Math.sin(a) * ry).toFixed(4)),
    ]);
  }
  return pts;
}

function buildArrowPoints(
  x0: number,
  y0: number,
  x1: number,
  y1: number
): Array<[number, number]> {
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const headLen = Math.min(0.032, Math.max(0.012, Math.hypot(x1 - x0, y1 - y0) * 0.25));
  const ax1 = x1 - headLen * Math.cos(ang - 0.52);
  const ay1 = y1 - headLen * Math.sin(ang - 0.52);
  const ax2 = x1 - headLen * Math.cos(ang + 0.52);
  const ay2 = y1 - headLen * Math.sin(ang + 0.52);
  return [
    [Number(x0.toFixed(4)), Number(y0.toFixed(4))],
    [Number(x1.toFixed(4)), Number(y1.toFixed(4))],
    [Number(ax1.toFixed(4)), Number(ay1.toFixed(4))],
    [Number(x1.toFixed(4)), Number(y1.toFixed(4))],
    [Number(ax2.toFixed(4)), Number(ay2.toFixed(4))],
  ];
}

export const HandwritingPadModal: React.FC<HandwritingPadModalProps> = ({
  theme,
  questionNumber,
  questionTitle,
  pageNumber,
  pageImageDataUrl,
  loadingPageImage,
  questionBox,
  initialStrokes,
  onSaveStrokes,
  onClose,
}) => {
  const isLight = theme === "light";
  const [strokes, setStrokes] = useState<CustomHandwritingStroke[]>(initialStrokes || []);
  const [redoStack, setRedoStack] = useState<CustomHandwritingStroke[]>([]);
  const [tool, setTool] = useState<PadTool>("pen");
  const [color, setColor] = useState<string>("#1E3A8A");
  const [nibSize, setNibSize] = useState<number>(3.4);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);
  const drawingRef = useRef<{
    active: boolean;
    startPt: [number, number] | null;
    livePoints: Array<[number, number]>;
  }>({ active: false, startPt: null, livePoints: [] });

  const drawStrokeOnCtx = useCallback(
    (ctx: CanvasRenderingContext2D, stroke: CustomHandwritingStroke, w: number, h: number) => {
      const pts = stroke.points;
      if (!pts || pts.length < 2) return;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = stroke.color || "#1E3A8A";
      if (stroke.tool === "highlighter") {
        ctx.globalAlpha = 0.34;
        ctx.lineWidth = Math.max(14, (stroke.size || 3.4) * 4.2);
      } else {
        ctx.globalAlpha = 0.96;
        ctx.lineWidth = Math.max(1.8, (stroke.size || 3.4) * (w / 900));
      }

      ctx.beginPath();
      ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
      for (let i = 1; i < pts.length - 1; i++) {
        const px0 = pts[i][0] * w;
        const py0 = pts[i][1] * h;
        const px1 = pts[i + 1][0] * w;
        const py1 = pts[i + 1][1] * h;
        ctx.quadraticCurveTo(px0, py0, (px0 + px1) / 2, (py0 + py1) / 2);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last[0] * w, last[1] * h);
      ctx.stroke();
      ctx.restore();
    },
    []
  );

  const redrawCanvas = useCallback(
    (previewStroke?: CustomHandwritingStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Subtle guide rectangle around the detected question region
      if (questionBox && questionBox.length === 4) {
        const scale = Math.max(...questionBox) > 1.5 ? 1000 : 1;
        const y0 = (questionBox[0] / scale) * canvas.height;
        const x0 = (questionBox[1] / scale) * canvas.width;
        const y1 = (questionBox[2] / scale) * canvas.height;
        const x1 = (questionBox[3] / scale) * canvas.width;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = "rgba(37, 99, 235, 0.32)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
        ctx.restore();
      }

      for (const s of strokes) {
        drawStrokeOnCtx(ctx, s, canvas.width, canvas.height);
      }
      if (previewStroke) {
        drawStrokeOnCtx(ctx, previewStroke, canvas.width, canvas.height);
      }
    },
    [drawStrokeOnCtx, questionBox, strokes]
  );

  const syncCanvasResolution = useCallback(() => {
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;
    const rect = img.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    redrawCanvas(null);
  }, [redrawCanvas]);

  useEffect(() => {
    redrawCanvas(null);
  }, [redrawCanvas]);

  useEffect(() => {
    const onResize = () => syncCanvasResolution();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [syncCanvasResolution]);

  const handleImageLoad = () => {
    syncCanvasResolution();
    // Auto-scroll right to the active question region on the PDF page
    if (scrollWrapRef.current && imgRef.current && questionBox && questionBox.length === 4) {
      const scale = Math.max(...questionBox) > 1.5 ? 1000 : 1;
      const yNorm = Math.max(0, questionBox[0] / scale - 0.04);
      const targetTop = yNorm * imgRef.current.clientHeight;
      scrollWrapRef.current.scrollTop = Math.max(0, targetTop);
    }
  };

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return [Number(nx.toFixed(4)), Number(ny.toFixed(4))];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);
    drawingRef.current = {
      active: true,
      startPt: pt,
      livePoints: [pt],
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current.active || !drawingRef.current.startPt) return;
    const pt = getNormPoint(e);
    const activeColor = tool === "highlighter" && color === "#1E3A8A" ? "#FACC15" : color;

    if (tool === "pen" || tool === "highlighter") {
      const prev = drawingRef.current.livePoints[drawingRef.current.livePoints.length - 1];
      if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= 0.0025) {
        drawingRef.current.livePoints.push(pt);
      }
      redrawCanvas({
        id: "live",
        tool,
        color: activeColor,
        size: nibSize,
        points: drawingRef.current.livePoints,
      });
    } else if (tool === "arrow") {
      const [sx, sy] = drawingRef.current.startPt;
      const pts = buildArrowPoints(sx, sy, pt[0], pt[1]);
      drawingRef.current.livePoints = pts;
      redrawCanvas({
        id: "live",
        tool: "arrow",
        color: activeColor,
        size: nibSize,
        points: pts,
      });
    } else if (tool === "circle") {
      const [sx, sy] = drawingRef.current.startPt;
      const pts = buildCirclePoints(sx, sy, pt[0], pt[1]);
      drawingRef.current.livePoints = pts;
      redrawCanvas({
        id: "live",
        tool: "circle",
        color: activeColor,
        size: nibSize,
        points: pts,
      });
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current.active) return;
    const pts = drawingRef.current.livePoints;
    drawingRef.current.active = false;
    drawingRef.current.startPt = null;
    drawingRef.current.livePoints = [];

    if (pts.length >= 2) {
      const activeColor = tool === "highlighter" && color === "#1E3A8A" ? "#FACC15" : color;
      const newStroke: CustomHandwritingStroke = {
        id: `sk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        tool,
        color: activeColor,
        size: nibSize,
        points: pts,
      };
      setStrokes((prev) => [...prev, newStroke]);
      setRedoStack([]);
    }
  };

  const handleUndo = () => {
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, last]);
      return prev.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const restored = prev[prev.length - 1];
      setStrokes((s) => [...s, restored]);
      return prev.slice(0, -1);
    });
  };

  const panelCls = isLight
    ? "bg-white border-slate-200 text-slate-900"
    : "bg-[#11151E] border-slate-800 text-slate-100";
  const toolbarBtnCls = (active: boolean) =>
    active
      ? "bg-[#FF6B00] text-white border-[#FF6B00]"
      : isLight
        ? "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
        : "bg-[#171C28] border-slate-700 text-slate-300 hover:bg-slate-800";

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div
        className={`w-full max-w-5xl h-[90vh] rounded-xl border shadow-2xl flex flex-col overflow-hidden ${panelCls}`}
      >
        {/* Top Header */}
        <div
          className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${
            isLight ? "border-slate-200" : "border-slate-800"
          }`}
        >
          <div className="min-w-0">
            <h3 className="text-sm font-semibold truncate">
              Handwrite Directly on Exam Paper — {questionNumber}: {questionTitle}
            </h3>
            <p className={`text-[11px] mt-0.5 ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              Page {pageNumber} · Draw pen notes, arrows, circles, or highlights directly on the
              paper — every stroke animates live in your rendered video.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg ${
              isLight ? "hover:bg-slate-100 text-slate-600" : "hover:bg-slate-800 text-slate-400"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawing Toolbar */}
        <div
          className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 ${
            isLight ? "bg-slate-50 border-slate-200" : "bg-[#0D111A] border-slate-800"
          }`}
        >
          {/* Tools */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTool("pen");
                if (color === "#FACC15") setColor("#1E3A8A");
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${toolbarBtnCls(tool === "pen")}`}
            >
              <PenTool className="w-3.5 h-3.5" />
              Pen
            </button>
            <button
              type="button"
              onClick={() => {
                setTool("highlighter");
                setColor("#FACC15");
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${toolbarBtnCls(tool === "highlighter")}`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              Highlight
            </button>
            <button
              type="button"
              onClick={() => setTool("arrow")}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${toolbarBtnCls(tool === "arrow")}`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Arrow
            </button>
            <button
              type="button"
              onClick={() => setTool("circle")}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${toolbarBtnCls(tool === "circle")}`}
            >
              <Circle className="w-3.5 h-3.5" />
              Circle
            </button>
          </div>

          {/* Ink Colors */}
          <div className="flex items-center gap-1.5">
            {INK_SWATCHES.map((sw) => (
              <button
                key={sw.id}
                type="button"
                title={sw.label}
                onClick={() => setColor(sw.color)}
                className={`w-6 h-6 rounded-full border-2 transition-transform ${
                  color === sw.color ? "scale-115 border-[#FF6B00] ring-2 ring-[#FF6B00]/30" : "border-white/70"
                }`}
                style={{ backgroundColor: sw.color }}
              />
            ))}
          </div>

          {/* Nib Size + Undo/Redo/Clear */}
          <div className="flex items-center gap-1.5">
            {NIB_SIZES.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setNibSize(n.size)}
                className={`px-2 py-1 rounded border text-[11px] font-medium ${toolbarBtnCls(nibSize === n.size)}`}
              >
                {n.label}
              </button>
            ))}

            <div className="w-px h-5 bg-slate-500/25 mx-1" />

            <button
              type="button"
              onClick={handleUndo}
              disabled={strokes.length === 0}
              title="Undo stroke"
              className={`p-1.5 rounded-lg border disabled:opacity-35 ${toolbarBtnCls(false)}`}
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo stroke"
              className={`p-1.5 rounded-lg border disabled:opacity-35 ${toolbarBtnCls(false)}`}
            >
              <RotateCcw className="w-3.5 h-3.5 scale-x-[-1]" />
            </button>
            <button
              type="button"
              onClick={() => {
                setStrokes([]);
                setRedoStack([]);
              }}
              disabled={strokes.length === 0}
              title="Clear all strokes"
              className="p-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 disabled:opacity-35"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable PDF Exam Sheet + Transparent Interactive Drawing Canvas */}
        <div
          ref={scrollWrapRef}
          className={`flex-1 overflow-y-auto p-4 flex justify-center ${
            isLight ? "bg-[#E8E3D9]" : "bg-[#090C12]"
          }`}
        >
          {loadingPageImage ? (
            <div className="self-center flex flex-col items-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-[#FF6B00]" />
              <span>Loading Page {pageNumber} from exam paper...</span>
            </div>
          ) : !pageImageDataUrl ? (
            <div className="self-center text-center max-w-md space-y-1 text-xs text-slate-400">
              <p className="font-semibold text-slate-300">Page preview unavailable</p>
              <p>
                Connect to your Dokploy renderer or upload a PDF file to draw directly on Page{" "}
                {pageNumber}.
              </p>
            </div>
          ) : (
            <div className="relative inline-block self-start bg-white shadow-xl rounded max-w-[820px] w-full">
              <img
                ref={imgRef}
                src={pageImageDataUrl}
                alt={`Page ${pageNumber}`}
                onLoad={handleImageLoad}
                draggable={false}
                className="block w-full h-auto select-none pointer-events-none"
              />
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{ touchAction: "none" }}
                className="absolute inset-0 w-full h-full cursor-crosshair"
              />
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className={`px-4 py-3 border-t flex items-center justify-between gap-3 ${
            isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-[#11151E]"
          }`}
        >
          <span className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
            {strokes.length === 0
              ? "No custom strokes yet — draw freely with mouse, touch, or stylus."
              : `${strokes.length} handwritten stroke${strokes.length === 1 ? "" : "s"} will animate live over this PDF page.`}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-3.5 py-1.5 rounded-lg border text-xs font-medium ${toolbarBtnCls(false)}`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveStrokes(strokes);
                onClose();
              }}
              className="px-4 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#e86000] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              Save Handwriting ({strokes.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
