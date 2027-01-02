import type {
  AspectRatio,
  BrandSettings,
  CampaignRecord,
  CustomTemplateFieldDef,
  CustomTemplateRecord,
  RenderQuality,
  SavedVideoItem,
  TemplateBatchItemPayload,
  TemplateBatchStatus,
  ThumbnailStyle,
  VideoAssetKind,
  VoiceId,
} from "../types";

function cleanBase(backendUrl: string): string {
  return (backendUrl || "").trim().replace(/\/+$/, "");
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: string; error?: string };
    return data.detail || data.error || `${fallback} (HTTP ${res.status})`;
  } catch {
    return `${fallback} (HTTP ${res.status})`;
  }
}

function mapRawBrand(raw: Record<string, unknown>): BrandSettings {
  const styleRaw = raw.thumbnail_style;
  const thumbnailStyle: ThumbnailStyle =
    styleRaw === "clean_exam" || styleRaw === "dark_studio" ? styleRaw : "bold_youtube";
  return {
    channelName: typeof raw.channel_name === "string" ? raw.channel_name : "ManimStudio Academy",
    badgeText: typeof raw.badge_text === "string" ? raw.badge_text : "STEP-BY-STEP SOLVED",
    accentColor: typeof raw.accent_color === "string" ? raw.accent_color : "#6366f1",
    thumbnailStyle,
    hasLogo: Boolean(raw.has_logo),
    logoFilename: typeof raw.logo_filename === "string" ? raw.logo_filename : null,
    logoMime: typeof raw.logo_mime === "string" ? raw.logo_mime : null,
    updatedAt: Number(raw.updated_at) || Date.now(),
  };
}

function mapRawVideo(raw: Record<string, unknown>): SavedVideoItem {
  const aspectRaw = raw.aspectRatio;
  const aspectRatio: AspectRatio =
    aspectRaw === "9:16" || aspectRaw === "1:1" || aspectRaw === "4:5" ? aspectRaw : "16:9";
  const quality: RenderQuality = raw.quality === "m" ? "m" : "l";
  const kindRaw = raw.kind;
  const kind: VideoAssetKind =
    kindRaw === "full_paper" || kindRaw === "question_short" || kindRaw === "template_video"
      ? kindRaw
      : "lesson";
  const createdMs = Number(raw.createdAt) || Date.now();
  const durationSec = Number(raw.durationSec) || 0;

  return {
    id: String(raw.id || ""),
    title: String(raw.title || "Untitled Video"),
    topic: String(raw.paperTitle || raw.title || ""),
    filename: typeof raw.filename === "string" ? raw.filename : undefined,
    subject: "auto",
    voice: (typeof raw.voice === "string" && raw.voice ? raw.voice : "en-US-AndrewNeural") as VoiceId,
    quality,
    aspectRatio,
    sceneCount: Math.max(1, Number(raw.sceneCount) || 1),
    fileSizeBytes: Math.max(0, Number(raw.sizeBytes) || 0),
    renderDurationMs: Math.round(durationSec * 1000),
    durationSec,
    kind,
    platform: typeof raw.platform === "string" ? raw.platform : "youtube_16x9",
    campaignId: typeof raw.campaignId === "string" ? raw.campaignId : null,
    campaignName: typeof raw.campaignName === "string" ? raw.campaignName : null,
    paperTitle: typeof raw.paperTitle === "string" ? raw.paperTitle : null,
    questionNumber: typeof raw.questionNumber === "string" ? raw.questionNumber : null,
    chaptersText: typeof raw.chaptersText === "string" ? raw.chaptersText : null,
    hasThumbnail: Boolean(raw.hasThumbnail),
    storageBackend: "dokploy_db",
    savedAt: new Date(createdMs).toISOString(),
  };
}

export function getDokployBrandLogoUrl(backendUrl: string, cacheBust?: number): string {
  const base = cleanBase(backendUrl);
  if (!base) return "";
  return `${base}/db/brand/logo${cacheBust ? `?v=${cacheBust}` : ""}`;
}

export function getDokployVideoStreamUrl(backendUrl: string, videoId: string): string {
  const base = cleanBase(backendUrl);
  if (!base || !videoId) return "";
  return `${base}/db/videos/${encodeURIComponent(videoId)}/stream`;
}

export function getDokployVideoThumbnailUrl(backendUrl: string, videoId: string): string {
  const base = cleanBase(backendUrl);
  if (!base || !videoId) return "";
  return `${base}/db/videos/${encodeURIComponent(videoId)}/thumbnail`;
}

export async function getDokployBrand(backendUrl: string): Promise<BrandSettings> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/brand`, { method: "GET" });
  if (!res.ok) throw new Error(await parseError(res, "Failed to load brand settings"));
  const data = (await res.json()) as Record<string, unknown>;
  return mapRawBrand(data);
}

export async function saveDokployBrand(
  backendUrl: string,
  payload: {
    channelName: string;
    badgeText: string;
    accentColor: string;
    thumbnailStyle: ThumbnailStyle;
  }
): Promise<BrandSettings> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/brand`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      channel_name: payload.channelName,
      badge_text: payload.badgeText,
      accent_color: payload.accentColor,
      thumbnail_style: payload.thumbnailStyle,
    }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to save brand settings"));
  const data = (await res.json()) as Record<string, unknown>;
  return mapRawBrand(data);
}

export async function uploadDokployBrandLogo(
  backendUrl: string,
  dataUrl: string
): Promise<BrandSettings> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/brand/logo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data_url: dataUrl }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to upload channel logo"));
  const data = (await res.json()) as Record<string, unknown>;
  return mapRawBrand(data);
}

export async function deleteDokployBrandLogo(backendUrl: string): Promise<BrandSettings> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/brand/logo`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseError(res, "Failed to remove channel logo"));
  const data = (await res.json()) as Record<string, unknown>;
  return mapRawBrand(data);
}

export async function listDokployVideos(
  backendUrl: string,
  filters?: { campaignId?: string; kind?: string; platform?: string }
): Promise<SavedVideoItem[]> {
  const base = cleanBase(backendUrl);
  if (!base) return [];
  const params = new URLSearchParams();
  if (filters?.campaignId) params.set("campaign_id", filters.campaignId);
  if (filters?.kind) params.set("kind", filters.kind);
  if (filters?.platform) params.set("platform", filters.platform);
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${base}/db/videos${qs}`, { method: "GET" });
  if (!res.ok) throw new Error(await parseError(res, "Failed to load videos from Dokploy database"));
  const data = (await res.json()) as { videos?: Array<Record<string, unknown>> };
  return (data.videos || []).map(mapRawVideo);
}

export interface SaveClipToDokployOptions {
  clipId: string;
  title: string;
  filename: string;
  aspectRatio: AspectRatio;
  voice: string;
  quality: RenderQuality;
  sceneCount: number;
  kind?: VideoAssetKind;
  platform?: string;
  campaignId?: string;
  campaignName?: string;
  paperTitle?: string;
  questionNumber?: string;
  chaptersText?: string;
  autoThumbnail?: boolean;
  embedThumbnail?: boolean;
}

export async function saveClipToDokployDb(
  backendUrl: string,
  opts: SaveClipToDokployOptions
): Promise<SavedVideoItem> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/videos/save-from-clip`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clip_id: opts.clipId,
      title: opts.title,
      filename: opts.filename,
      aspect_ratio: opts.aspectRatio,
      voice: opts.voice,
      quality: opts.quality,
      scene_count: opts.sceneCount,
      kind: opts.kind || "lesson",
      platform: opts.platform || (opts.aspectRatio === "9:16" ? "shorts_reels_9x16" : opts.aspectRatio === "1:1" ? "instagram_square_1x1" : "youtube_16x9"),
      campaign_id: opts.campaignId || null,
      campaign_name: opts.campaignName || null,
      paper_title: opts.paperTitle || null,
      question_number: opts.questionNumber || null,
      chapters_text: opts.chaptersText || null,
      auto_thumbnail: opts.autoThumbnail !== false,
      embed_thumbnail: opts.embedThumbnail !== false,
    }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to save video to Dokploy database"));
  const data = (await res.json()) as { video: Record<string, unknown> };
  return mapRawVideo(data.video);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error("Failed to read video blob"));
    reader.readAsDataURL(blob);
  });
}

export async function uploadBlobToDokployDb(
  backendUrl: string,
  blob: Blob,
  opts: Omit<SaveClipToDokployOptions, "clipId">
): Promise<SavedVideoItem> {
  const base = cleanBase(backendUrl);
  const videoBase64 = await blobToBase64(blob);
  const res = await fetch(`${base}/db/videos/upload`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      video_base64: videoBase64,
      title: opts.title,
      filename: opts.filename,
      aspect_ratio: opts.aspectRatio,
      voice: opts.voice,
      quality: opts.quality,
      scene_count: opts.sceneCount,
      kind: opts.kind || "lesson",
      platform: opts.platform || (opts.aspectRatio === "9:16" ? "shorts_reels_9x16" : opts.aspectRatio === "1:1" ? "instagram_square_1x1" : "youtube_16x9"),
      campaign_id: opts.campaignId || null,
      campaign_name: opts.campaignName || null,
      paper_title: opts.paperTitle || null,
      question_number: opts.questionNumber || null,
      chapters_text: opts.chaptersText || null,
      auto_thumbnail: opts.autoThumbnail !== false,
      embed_thumbnail: opts.embedThumbnail !== false,
    }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to upload video to Dokploy database"));
  const data = (await res.json()) as { video: Record<string, unknown> };
  return mapRawVideo(data.video);
}

export async function renameDokployVideo(
  backendUrl: string,
  videoId: string,
  newTitle: string
): Promise<SavedVideoItem> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/videos/${encodeURIComponent(videoId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: newTitle }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to rename video"));
  const data = (await res.json()) as { video: Record<string, unknown> };
  return mapRawVideo(data.video);
}

export async function deleteDokployVideo(backendUrl: string, videoId: string): Promise<void> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/videos/${encodeURIComponent(videoId)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to delete video from database"));
}

export async function clearAllDokployVideos(backendUrl: string): Promise<void> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/videos`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseError(res, "Failed to clear Dokploy video database"));
}

export async function listDokployCampaigns(backendUrl: string): Promise<CampaignRecord[]> {
  const base = cleanBase(backendUrl);
  if (!base) return [];
  const res = await fetch(`${base}/db/campaigns`, { method: "GET" });
  if (!res.ok) throw new Error(await parseError(res, "Failed to load campaigns"));
  const data = (await res.json()) as { campaigns?: CampaignRecord[] };
  return Array.isArray(data.campaigns) ? data.campaigns : [];
}

export async function upsertDokployCampaign(
  backendUrl: string,
  campaign: {
    id: string;
    name: string;
    status: string;
    totalPapers: number;
    completedPapers: number;
    totalVideos: number;
    platforms: string[];
    config?: Record<string, unknown>;
    createdAt?: number;
  }
): Promise<void> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/campaigns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      total_papers: campaign.totalPapers,
      completed_papers: campaign.completedPapers,
      total_videos: campaign.totalVideos,
      platforms: campaign.platforms,
      config: campaign.config || {},
      created_at: campaign.createdAt || Date.now(),
    }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to save campaign record"));
}

export async function deleteDokployCampaign(backendUrl: string, campaignId: string): Promise<void> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/campaigns/${encodeURIComponent(campaignId)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to delete campaign"));
}

export async function listDokployTemplates(backendUrl: string): Promise<CustomTemplateRecord[]> {
  const base = cleanBase(backendUrl);
  if (!base) return [];
  const res = await fetch(`${base}/db/templates`, { method: "GET" });
  if (!res.ok) throw new Error(await parseError(res, "Failed to load custom templates from Dokploy VPS"));
  const data = (await res.json()) as { templates?: CustomTemplateRecord[] };
  return Array.isArray(data.templates) ? data.templates : [];
}

export async function saveDokployTemplate(
  backendUrl: string,
  payload: {
    id?: string;
    name: string;
    category: string;
    description: string;
    htmlCode: string;
    fields: CustomTemplateFieldDef[];
    defaults: Record<string, string>;
    isRtl: boolean;
  }
): Promise<CustomTemplateRecord> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/templates`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: payload.id || undefined,
      name: payload.name,
      category: payload.category,
      description: payload.description,
      html_code: payload.htmlCode,
      fields: payload.fields,
      defaults: payload.defaults,
      is_rtl: payload.isRtl,
    }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to save custom template to Dokploy VPS"));
  const data = (await res.json()) as { template: CustomTemplateRecord };
  return data.template;
}

export async function deleteDokployTemplate(backendUrl: string, templateId: string): Promise<void> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/templates/${encodeURIComponent(templateId)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to delete custom template"));
}

export async function startDokployTemplateBatch(
  backendUrl: string,
  payload: {
    batchName: string;
    items: TemplateBatchItemPayload[];
  }
): Promise<{ batch_id: string; status: string; total: number }> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/jobs/template-batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      batch_name: payload.batchName,
      items: payload.items,
    }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to start server-side template render batch"));
  return (await res.json()) as { batch_id: string; status: string; total: number };
}

export async function getDokployTemplateBatchStatus(
  backendUrl: string,
  batchId: string
): Promise<TemplateBatchStatus> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/jobs/template-batch/${encodeURIComponent(batchId)}`, {
    method: "GET",
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to fetch batch job status"));
  const raw = (await res.json()) as TemplateBatchStatus & {
    saved_videos?: Array<Record<string, unknown>>;
  };
  return {
    ...raw,
    saved_videos: Array.isArray(raw.saved_videos) ? raw.saved_videos.map(mapRawVideo) : [],
  };
}

export async function cancelDokployTemplateBatch(backendUrl: string, batchId: string): Promise<void> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/jobs/template-batch/${encodeURIComponent(batchId)}/cancel`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to cancel batch job"));
}

export async function listDokployTemplateBatches(
  backendUrl: string,
  limit = 12
): Promise<TemplateBatchStatus[]> {
  const base = cleanBase(backendUrl);
  if (!base) return [];
  const res = await fetch(`${base}/jobs/template-batches?limit=${encodeURIComponent(String(limit))}`, {
    method: "GET",
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to load recent template render batches"));
  const data = (await res.json()) as {
    batches?: Array<TemplateBatchStatus & { saved_videos?: Array<Record<string, unknown>> }>;
  };
  if (!Array.isArray(data.batches)) return [];
  return data.batches.map((raw) => ({
    ...raw,
    saved_videos: Array.isArray(raw.saved_videos) ? raw.saved_videos.map(mapRawVideo) : [],
  }));
}

export async function uploadDokployLongPdf(
  backendUrl: string,
  payload: { filename: string; title?: string; pdfBase64: string }
): Promise<{
  paper_id: string;
  filename: string;
  title: string;
  total_pages: number;
  has_pymupdf: boolean;
  created_at: number;
}> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/papers/upload`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: payload.filename,
      title: payload.title,
      pdf_base64: payload.pdfBase64,
    }),
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to upload PDF to Dokploy VPS"));
  return (await res.json()) as {
    paper_id: string;
    filename: string;
    title: string;
    total_pages: number;
    has_pymupdf: boolean;
    created_at: number;
  };
}

export async function getDokployPdfPageImageJson(
  backendUrl: string,
  paperId: string,
  pageNumber: number
): Promise<{ paper_id: string; page_number: number; data_url: string }> {
  const base = cleanBase(backendUrl);
  const res = await fetch(
    `${base}/db/papers/${encodeURIComponent(paperId)}/page/${encodeURIComponent(String(pageNumber))}?format=json`,
    { method: "GET" }
  );
  if (!res.ok) throw new Error(await parseError(res, `Failed to load PDF page ${pageNumber}`));
  return (await res.json()) as { paper_id: string; page_number: number; data_url: string };
}

export interface DokployPyMuPdfLayoutResponse {
  paper_id: string;
  engine: "pymupdf";
  total_pages: number;
  scanned_pages: number;
  avg_chars_per_page: number;
  is_scanned_pdf: boolean;
  fallback_to_vision: boolean;
  paper_title?: string;
  detected_subject?: string;
  detected_exam_board?: string;
  detected_paper_archetype?: string;
  detected_language?: string;
  questions?: Array<{
    number?: string;
    title?: string;
    question_text?: string;
    difficulty?: "easy" | "medium" | "hard";
    has_diagram?: boolean;
    diagram_description?: string;
    page_number?: number;
    page_numbers?: number[];
    continues_from_previous?: boolean;
    question_box?: [number, number, number, number] | null;
    figure_box?: [number, number, number, number] | null;
    marks?: number | null;
  }>;
}

export async function analyzeDokployPdfLayout(
  backendUrl: string,
  paperId: string,
  payload: {
    startPage: number;
    endPage: number;
    skipCoverPage: boolean;
  },
  signal?: AbortSignal
): Promise<DokployPyMuPdfLayoutResponse> {
  const base = cleanBase(backendUrl);
  const res = await fetch(
    `${base}/db/papers/${encodeURIComponent(paperId)}/analyze-layout`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        start_page: payload.startPage,
        end_page: payload.endPage,
        skip_cover_page: payload.skipCoverPage,
      }),
      signal,
    }
  );
  if (!res.ok) throw new Error(await parseError(res, "PyMuPDF layout analyzer unavailable"));
  return (await res.json()) as DokployPyMuPdfLayoutResponse;
}

export async function listDokployPaperJobs(
  backendUrl: string,
  limit = 15
): Promise<import("../types").PaperJobRecord[]> {
  const base = cleanBase(backendUrl);
  if (!base) return [];
  const res = await fetch(`${base}/db/paper-jobs?limit=${encodeURIComponent(String(limit))}`, {
    method: "GET",
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to load paper jobs from Dokploy SQLite"));
  const data = (await res.json()) as { jobs?: import("../types").PaperJobRecord[] };
  return Array.isArray(data.jobs) ? data.jobs : [];
}

export async function getDokployPaperJob(
  backendUrl: string,
  jobId: string
): Promise<import("../types").PaperJobRecord> {
  const base = cleanBase(backendUrl);
  const res = await fetch(`${base}/db/paper-jobs/${encodeURIComponent(jobId)}`, {
    method: "GET",
  });
  if (!res.ok) throw new Error(await parseError(res, "Failed to load paper job details"));
  const data = (await res.json()) as { job: import("../types").PaperJobRecord };
  return data.job;
}



