import type {
  MotionTemplateDef,
  TemplateAspectRatio,
  TemplateEffectId,
  TemplatePalette,
} from "../../data/motionTemplates";
import { compileMotionTemplateHtml } from "../../data/motionTemplates";
import type { RenderQuality, TemplateBatchItemPayload, VoiceId } from "../../types";

export type WorkflowStep = "plan" | "render" | "output";
export type AudioMode = "silent" | "edge_tts" | "upload_audio";
export type RenderSourceMode = "staged" | "csv";

export interface DraftVideoPlan {
  templateId: string;
  aspectRatio: TemplateAspectRatio;
  videoTitle: string;
  values: Record<string, string>;
  palette: TemplatePalette;
  effect: TemplateEffectId;
  durationSec: number;
  speed: number;
  showWatermark: boolean;
  audioMode: AudioMode;
  narration: string;
  voice: VoiceId;
  subtitles: boolean;
  uploadedAudioBase64: string | null;
  uploadedAudioMime: string | null;
  uploadedAudioName: string | null;
}

export interface StagedRenderItem {
  id: string;
  stagedAt: number;
  templateId: string;
  templateName: string;
  videoTitle: string;
  aspectRatio: TemplateAspectRatio;
  durationSec: number;
  audioMode: AudioMode;
  narration: string;
  voice: VoiceId;
  subtitles: boolean;
  uploadedAudioBase64: string | null;
  uploadedAudioMime: string | null;
  uploadedAudioName: string | null;
  compiledHtml: string;
  palette: TemplatePalette;
}

export function createInitialDraftPlan(template: MotionTemplateDef): DraftVideoPlan {
  const defaultTitle =
    template.defaults.title ||
    template.defaults.headline ||
    template.defaults.term ||
    template.defaults.topic ||
    template.name;

  return {
    templateId: template.id,
    aspectRatio: "9:16",
    videoTitle: defaultTitle,
    values: { ...template.defaults },
    palette: { ...template.defaultPalette },
    effect: "slide_up",
    durationSec: template.defaultDurationSec || 10,
    speed: 1.0,
    showWatermark: true,
    audioMode: "silent",
    narration: "",
    voice: "en-US-AndrewNeural",
    subtitles: true,
    uploadedAudioBase64: null,
    uploadedAudioMime: null,
    uploadedAudioName: null,
  };
}

export function freezeDraftToStagedItem(
  draft: DraftVideoPlan,
  template: MotionTemplateDef,
  channelName: string,
  brandLogoDataUrl: string | null
): StagedRenderItem {
  const compiledHtml = compileMotionTemplateHtml(template, draft.values, {
    aspectRatio: draft.aspectRatio,
    palette: draft.palette,
    durationSec: draft.durationSec,
    speed: draft.speed,
    effect: draft.effect,
    showBrandWatermark: draft.showWatermark,
    channelName,
    brandLogoDataUrl,
  });

  const cleanTitle = (draft.videoTitle || template.name || "Template Video").trim();

  return {
    id: `stg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    stagedAt: Date.now(),
    templateId: template.id,
    templateName: template.name,
    videoTitle: cleanTitle,
    aspectRatio: draft.aspectRatio,
    durationSec: draft.durationSec,
    audioMode: draft.audioMode,
    narration: draft.audioMode === "edge_tts" ? draft.narration.trim() : "",
    voice: draft.voice,
    subtitles: draft.audioMode === "edge_tts" ? draft.subtitles : false,
    uploadedAudioBase64: draft.audioMode === "upload_audio" ? draft.uploadedAudioBase64 : null,
    uploadedAudioMime: draft.audioMode === "upload_audio" ? draft.uploadedAudioMime : null,
    uploadedAudioName: draft.audioMode === "upload_audio" ? draft.uploadedAudioName : null,
    compiledHtml,
    palette: { ...draft.palette },
  };
}

export function buildBatchPayloadFromStagedItem(
  item: StagedRenderItem,
  quality: RenderQuality,
  autoThumbnail: boolean
): TemplateBatchItemPayload {
  const slug =
    item.videoTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 56) || "template-video";

  return {
    title: item.videoTitle,
    filename: `${slug}-${item.aspectRatio.replace(":", "x")}.mp4`,
    html_code: item.compiledHtml,
    aspect_ratio: item.aspectRatio,
    quality,
    narration: item.audioMode === "edge_tts" ? item.narration : "",
    voice: item.voice,
    voice_rate: "+0%",
    voice_pitch: "+0Hz",
    audio_base64: item.audioMode === "upload_audio" ? item.uploadedAudioBase64 : null,
    audio_mime_type: item.audioMode === "upload_audio" ? item.uploadedAudioMime : null,
    silent_duration_sec: item.durationSec,
    subtitles: item.audioMode === "edge_tts" && item.subtitles && Boolean(item.narration.trim()),
    template_name: item.templateName,
    auto_thumbnail: autoThumbnail,
    embed_thumbnail: autoThumbnail,
  };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error || new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error || new Error("Failed to read text file"));
    reader.readAsText(file);
  });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function formatDurationSec(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "--:--";
  const total = Math.round(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function getPreviewFrameDimensions(aspect: TemplateAspectRatio): {
  width: number;
  height: number;
} {
  switch (aspect) {
    case "16:9":
      return { width: 480, height: 270 };
    case "1:1":
      return { width: 340, height: 340 };
    case "4:5":
      return { width: 312, height: 390 };
    case "9:16":
    default:
      return { width: 256, height: 455 };
  }
}
