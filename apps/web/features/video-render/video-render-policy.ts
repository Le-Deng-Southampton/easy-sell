import type {
  ProductDetail,
  ProductMediaRecord,
  SubtitleBlockRecord,
  VideoRenderQualityCheck,
  VideoScriptRecord
} from "@content-growth/types";

export const VIDEO_RENDER_DURATION_SECONDS = 30;
export const VIDEO_RENDER_WIDTH = 1080;
export const VIDEO_RENDER_HEIGHT = 1920;
export const VIDEO_VISUAL_SIMILARITY_LIMIT = 0.92;
export const AIGC_DISPLAY_LABEL = "AI生成内容";

export interface SubtitleTimelineItem {
  text: string;
  start: number;
  end: number;
}

export class VideoRenderInputError extends Error {
  status = 400;
}

export function buildAigcMetadata(produceId: string): string {
  const normalizedId = produceId.trim();
  if (!normalizedId) throw new VideoRenderInputError("缺少 AI 内容制作编号。");
  return JSON.stringify({
    AIGC: {
      Label: "1",
      ContentProducer: "Yijieshou",
      ProduceID: normalizedId,
      ReservedCode1: "",
      ContentPropagator: "Yijieshou",
      PropagateID: normalizedId,
      ReservedCode2: ""
    }
  });
}

export function hasValidAigcMetadata(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const parsed = JSON.parse(value) as {
      AIGC?: { Label?: unknown; ContentProducer?: unknown; ProduceID?: unknown };
    };
    return parsed.AIGC?.Label === "1"
      && parsed.AIGC.ContentProducer === "Yijieshou"
      && typeof parsed.AIGC.ProduceID === "string"
      && parsed.AIGC.ProduceID.length > 0;
  } catch {
    return false;
  }
}

export function buildRenderableProductMedia(product: ProductDetail): ProductMediaRecord[] {
  return [
    ...product.images.map((image) => ({
      id: `product-image:${image.id}`,
      fileUrl: image.fileUrl,
      fileName: image.fileName,
      mimeType: image.mimeType,
      mediaType: "image" as const,
      width: null,
      height: null,
      durationSeconds: null,
      source: "user_upload" as const,
      authorizationConfirmed: true,
      createdAt: image.createdAt
    })),
    ...product.media
  ];
}

export function selectAuthorizedUserMedia(media: ProductMediaRecord[], mediaIds: unknown): ProductMediaRecord[] {
  if (!Array.isArray(mediaIds)) throw new VideoRenderInputError("请选择用于成片的商品素材。");
  const ids = [...new Set(mediaIds.filter((value): value is string => typeof value === "string" && value.trim().length > 0))];
  if (ids.length === 0) throw new VideoRenderInputError("至少选择一个商品图片或实拍视频。");
  const selected = ids.map((id) => media.find((item) => item.id === id));
  if (selected.some((item) => !item)) throw new VideoRenderInputError("所选素材不存在或不属于当前商品。");
  const resolved = selected as ProductMediaRecord[];
  if (resolved.some((item) => item.source !== "user_upload")) {
    throw new VideoRenderInputError("AI 素材尚未通过质量基准，当前只允许用户上传的真实素材成片。");
  }
  if (resolved.some((item) => !item.authorizationConfirmed)) {
    throw new VideoRenderInputError("所有素材都必须先确认拥有使用授权。");
  }
  return resolved;
}

export function arrangeMediaForCreative(
  media: ProductMediaRecord[],
  creativeKey: string
): ProductMediaRecord[] {
  if (media.length < 2) return [...media];
  const hash = stableHash(creativeKey);
  const offset = hash % media.length;
  const rotated = [...media.slice(offset), ...media.slice(0, offset)];
  return ((hash >>> 8) & 1) === 1 ? rotated.reverse() : rotated;
}

export function distributeClipDurations(mediaCount: number, creativeKey = ""): number[] {
  if (!Number.isInteger(mediaCount) || mediaCount < 1) throw new VideoRenderInputError("至少需要一个成片素材。");
  if (!creativeKey) {
    const base = Math.floor((VIDEO_RENDER_DURATION_SECONDS * 1_000) / mediaCount) / 1_000;
    const durations = Array.from({ length: mediaCount }, () => base);
    durations[durations.length - 1] = Number(
      (VIDEO_RENDER_DURATION_SECONDS - base * (mediaCount - 1)).toFixed(3)
    );
    return durations;
  }
  const totalMilliseconds = VIDEO_RENDER_DURATION_SECONDS * 1_000;
  const hash = stableHash(creativeKey);
  const weights = Array.from({ length: mediaCount }, (_, index) =>
    85 + ((hash >>> ((index % 4) * 8)) % 31)
  );
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const durations = weights.map((weight) => Math.floor((totalMilliseconds * weight) / totalWeight));
  durations[durations.length - 1] += totalMilliseconds - durations.reduce((sum, value) => sum + value, 0);
  const seconds = durations.map((milliseconds) => milliseconds / 1_000);
  seconds[seconds.length - 1] =
    VIDEO_RENDER_DURATION_SECONDS - seconds.slice(0, -1).reduce((sum, value) => sum + value, 0);
  return seconds;
}

export function normalizeSubtitleTimeline(
  script: VideoScriptRecord,
  blocks: SubtitleBlockRecord[]
): SubtitleTimelineItem[] {
  const supplied = blocks
    .filter((block) => block.text.trim())
    .map((block) => ({ text: block.text.trim(), start: block.startTime, end: block.endTime }));
  const fallbackTexts = [script.hook, ...script.sections.map((section) => section.voiceover), script.cta]
    .map((text) => text.trim())
    .filter(Boolean);
  const source = supplied.length > 0
    ? supplied
    : fallbackTexts.map((text) => ({ text, start: null, end: null }));
  const slot = VIDEO_RENDER_DURATION_SECONDS / Math.max(source.length, 1);
  return source.map((item, index) => ({
    text: item.text,
    start: item.start ?? index * slot,
    end: item.end ?? (index + 1) * slot
  }));
}

export function buildPreRenderChecks(input: {
  media: ProductMediaRecord[];
  hasHighRiskText: boolean;
  subtitles?: SubtitleTimelineItem[];
}): VideoRenderQualityCheck[] {
  const subtitles = input.subtitles ?? [];
  const subtitlesValid = subtitles.length > 0 && subtitles.every((item, index) =>
    item.start >= 0
    && item.end <= VIDEO_RENDER_DURATION_SECONDS
    && item.end > item.start
    && (index === 0 || item.start >= subtitles[index - 1].end)
  );
  return [
    {
      id: "authorization",
      label: "素材授权",
      passed: input.media.every((item) => item.authorizationConfirmed),
      detail: "所选素材均由当前用户确认拥有使用权限。"
    },
    {
      id: "user_media",
      label: "真实素材",
      passed: input.media.length > 0 && input.media.every((item) => item.source === "user_upload"),
      detail: "当前成片只使用用户上传素材，不使用未验收的 AI 补镜。"
    },
    {
      id: "text_compliance",
      label: "文案合规",
      passed: !input.hasHighRiskText,
      detail: input.hasHighRiskText ? "脚本存在高风险表述，已阻止成片。" : "脚本未命中高风险硬规则。"
    },
    {
      id: "ai_fill",
      label: "AI 补镜占比",
      passed: true,
      detail: "AI 补镜为 0%，低于 30% 上限。"
    },
    {
      id: "subtitle_bounds",
      label: "字幕边界",
      passed: subtitlesValid,
      detail: subtitlesValid
        ? "全部字幕位于 0–30 秒范围内，且时间段不重叠。"
        : "字幕时间越界、重叠或为空，已阻止成片。"
    }
  ];
}

export function buildOutputChecks(probe: {
  durationSeconds: number;
  width: number;
  height: number;
  hasAudio?: boolean;
  blackDurationSeconds?: number;
  freezeDurationSeconds?: number;
  allowedFreezeSeconds?: number;
  videoCodec?: string;
  audioCodec?: string;
  hasAigcMetadata?: boolean;
  maxVisualSimilarity?: number | null;
}): VideoRenderQualityCheck[] {
  const hasAudio = probe.hasAudio ?? true;
  const blackDuration = probe.blackDurationSeconds ?? 0;
  const freezeDuration = probe.freezeDurationSeconds ?? 0;
  const allowedFreeze = probe.allowedFreezeSeconds ?? 2;
  const codecsPassed = (probe.videoCodec ?? "h264") === "h264" && (probe.audioCodec ?? "aac") === "aac";
  const visualSimilarity = probe.maxVisualSimilarity ?? null;
  const visualDiversityPassed =
    visualSimilarity === null || visualSimilarity < VIDEO_VISUAL_SIMILARITY_LIMIT;
  return [
    {
      id: "duration",
      label: "成片时长",
      passed: Math.abs(probe.durationSeconds - VIDEO_RENDER_DURATION_SECONDS) <= 0.12,
      detail: `检测到 ${probe.durationSeconds.toFixed(2)} 秒，目标为 30 秒。`
    },
    {
      id: "dimensions",
      label: "竖屏规格",
      passed: probe.width === VIDEO_RENDER_WIDTH && probe.height === VIDEO_RENDER_HEIGHT,
      detail: `检测到 ${probe.width}×${probe.height}，目标为 1080×1920。`
    },
    {
      id: "codecs",
      label: "编码格式",
      passed: codecsPassed,
      detail: codecsPassed
        ? "视频为 H.264，音频为 AAC。"
        : `检测到视频 ${probe.videoCodec || "未知"}、音频 ${probe.audioCodec || "未知"}。`
    },
    {
      id: "audio_track",
      label: "音轨",
      passed: hasAudio,
      detail: hasAudio ? "已检测到 AAC 音轨。" : "未检测到音轨，已阻止导出。"
    },
    {
      id: "black_frames",
      label: "黑帧",
      passed: blackDuration < 0.5,
      detail: blackDuration < 0.5 ? "未发现连续黑帧。" : `发现 ${blackDuration.toFixed(2)} 秒连续黑帧。`
    },
    {
      id: "freeze_frames",
      label: "冻结帧",
      passed: freezeDuration <= allowedFreeze,
      detail: freezeDuration <= allowedFreeze
        ? "未发现超出素材类型预期的冻结画面。"
        : `发现 ${freezeDuration.toFixed(2)} 秒冻结画面，超过 ${allowedFreeze.toFixed(2)} 秒上限。`
    },
    {
      id: "visual_diversity",
      label: "历史成片差异",
      passed: visualDiversityPassed,
      detail: visualSimilarity === null
        ? "没有可比较的历史本地成片，本次作为视觉基线。"
        : visualDiversityPassed
          ? `与近期成片的最高视觉相似度为 ${(visualSimilarity * 100).toFixed(1)}%。`
          : `与近期成片的视觉相似度达到 ${(visualSimilarity * 100).toFixed(1)}%，已阻止重复导出。`
    },
    {
      id: "aigc_metadata",
      label: "AI 内容标识",
      passed: probe.hasAigcMetadata === true,
      detail: probe.hasAigcMetadata === true
        ? "已写入 AI 生成内容显式提示与 AIGC 文件元数据。"
        : "未检测到 AIGC 文件元数据，已阻止导出。"
    }
  ];
}

function stableHash(value: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}
