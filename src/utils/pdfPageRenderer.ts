import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PaperBoundingBox } from "../types";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_RENDERED_PAGES = 24;
const MAX_CROP_WIDTH = 920;

/**
 * Quickly inspects the total page count of an uploaded PDF (supports 1..500+ pages)
 * without rasterizing all pages into browser memory.
 */
export async function inspectPdfPageCount(file: File): Promise<number> {
  const mime = file.type.toLowerCase();
  if (mime.startsWith("image/")) return 1;
  if (mime !== "application/pdf") return 1;
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
  });
  const pdf = await loadingTask.promise;
  return Math.max(1, pdf.numPages || 1);
}

/**
 * Lazily renders ONLY a requested page range [startPage..endPage] (1-indexed, inclusive)
 * into crisp ~1240px JPEG data URLs so 200+ page PDFs never exhaust mobile browser RAM.
 */
export async function renderPdfPageRangeToImages(
  file: File,
  startPage: number,
  endPage: number
): Promise<Array<{ pageNumber: number; dataUrl: string }>> {
  const mime = file.type.toLowerCase();
  if (mime.startsWith("image/")) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.readAsDataURL(file);
    });
    return dataUrl ? [{ pageNumber: 1, dataUrl }] : [];
  }
  if (mime !== "application/pdf") return [];

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
  });
  const pdf = await loadingTask.promise;
  const safeStart = Math.max(1, Math.min(pdf.numPages, Math.floor(startPage)));
  const safeEnd = Math.max(safeStart, Math.min(pdf.numPages, Math.floor(endPage)));
  const out: Array<{ pageNumber: number; dataUrl: string }> = [];

  for (let pageNum = safeStart; pageNum <= safeEnd; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetScale = Math.min(2.0, Math.max(1.15, 1240 / Math.max(1, baseViewport.width)));
    const viewport = page.getViewport({ scale: targetScale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    out.push({ pageNumber: pageNum, dataUrl: canvas.toDataURL("image/jpeg", 0.84) });
  }

  return out;
}

/**
 * Renders an uploaded PDF (up to 24 pages) or single image file into crisp JPEG data URLs
 * so either full original exam pages (Direct-on-PDF mode) or cropped figures can be solved live.
 */
export async function renderPaperFileToPageImages(file: File): Promise<string[]> {
  const count = await inspectPdfPageCount(file);
  const pages = await renderPdfPageRangeToImages(file, 1, Math.min(count, MAX_RENDERED_PAGES));
  return pages.map((p) => p.dataUrl);
}

export function isValidBoundingBox(box: unknown): box is PaperBoundingBox {
  if (!Array.isArray(box) || box.length !== 4) return false;
  const nums = box.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return false;
  const [ymin, xmin, ymax, xmax] = nums;
  return (
    ymin >= 0 &&
    xmin >= 0 &&
    ymax <= 1000 &&
    xmax <= 1000 &&
    ymax - ymin >= 25 &&
    xmax - xmin >= 35
  );
}

/**
 * Crops a normalized [ymin, xmin, ymax, xmax] (0..1000, top-left origin: y = 0 at top) rectangle
 * from a rendered page image with slight padding, excluding exam copyright footers (y > 915).
 */
export async function cropRegionFromPageImage(
  pageImageDataUrl: string,
  box: PaperBoundingBox,
  padNorm = 18
): Promise<string | undefined> {
  if (!pageImageDataUrl || !isValidBoundingBox(box)) return undefined;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (w < 10 || h < 10) {
        resolve(undefined);
        return;
      }

      const rawYmin = Math.max(0, box[0]);
      const rawYmax = rawYmin < 820 ? Math.min(915, box[2]) : Math.min(1000, box[2]);
      const ymin = Math.max(0, rawYmin - padNorm);
      const xmin = Math.max(0, box[1] - padNorm);
      const ymax = Math.min(rawYmin < 820 ? 915 : 1000, Math.max(ymin + 40, rawYmax + padNorm));
      const xmax = Math.min(1000, Math.max(xmin + 60, box[3] + padNorm));

      const sx = Math.round((xmin / 1000) * w);
      const sy = Math.round((ymin / 1000) * h);
      const sw = Math.max(24, Math.round(((xmax - xmin) / 1000) * w));
      const sh = Math.max(24, Math.round(((ymax - ymin) / 1000) * h));

      const scaleDown = sw > MAX_CROP_WIDTH ? MAX_CROP_WIDTH / sw : 1;
      const outW = Math.max(24, Math.round(sw * scaleDown));
      const outH = Math.max(24, Math.round(sh * scaleDown));

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(undefined);
        return;
      }

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

      resolve(canvas.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => resolve(undefined);
    img.src = pageImageDataUrl;
  });
}
