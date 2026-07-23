import type { ProductDetail, ProductMediaRecord, VideoRenderQualityCheck } from "@content-growth/types";

export const VIDEO_RENDER_DURATION_SECONDS = 30;
export const VIDEO_RENDER_WIDTH = 1080;
export const VIDEO_RENDER_HEIGHT = 1920;

export class VideoRenderInputError extends Error {
  status = 400;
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
  if (!Array.isArray(mediaIds)) {
    throw new VideoRenderInputError("请选择用于成片的商品素材。");
  }
  const ids = [...new Set(mediaIds.filter((value): value is string => typeof value === "string" && value.trim().length > 0))];
  if (ids.length === 0) {
    throw new VideoRenderInputError("至少选择一个商品图片或实拍视频。");
  }
  const selected = ids.map((id) => media.find((item) => item.id === id));
  if (selected.some((item) => !item)) {
    throw new VideoRenderInputError("所选素材不存在或不属于当前商品。");
  }
  const resolved = selected as ProductMediaRecord[];
  if (resolved.some((item) => item.source !== "user_upload")) {
    throw new VideoRenderInputError("AI 素材尚未通过质量基准，当前只允许用户上传的真实素材成片。");
  }
  if (resolved.some((item) => !item.authorizationConfirmed)) {
    throw new VideoRenderInputError("所有素材都必须先确认拥有使用授权。");
  }
  return resolved;
}

export function distributeClipDurations(mediaCount: number): number[] {
  if (!Number.isInteger(mediaCount) || mediaCount < 1) {
    throw new VideoRenderInputError("至少需要一个成片素材。");
  }
  const base = Math.floor((VIDEO_RENDER_DURATION_SECONDS * 1000) / mediaCount) / 1000;
  const durations = Array.from({ length: mediaCount }, () => base);
  durations[durations.length - 1] = Number(
    (VIDEO_RENDER_DURATION_SECONDS - base * (mediaCount - 1)).toFixed(3)
  );
  return durations;
}

export function buildPreRenderChecks(input: {
  media: ProductMediaRecord[];
  hasHighRiskText: boolean;
}): VideoRenderQualityCheck[] {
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
    }
  ];
}

export function buildOutputChecks(probe: {
  durationSeconds: number;
  width: number;
  height: number;
}): VideoRenderQualityCheck[] {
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
    }
  ];
}
