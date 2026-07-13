export type PlatformRewriteTarget = "douyin" | "xhs" | "kuaishou" | "bilibili" | "video-account";

export interface NormalizedPlatformRewriteInput {
  targetPlatforms: PlatformRewriteTarget[];
  rewriteGoal: string;
}

export interface NormalizedPlatformRewriteVariant {
  platform: PlatformRewriteTarget;
  title: string;
  hook: string;
  body: string[];
  cta: string;
  hashtags: string[];
  notes: string[];
}

const SUPPORTED_PLATFORMS: PlatformRewriteTarget[] = ["douyin", "xhs", "kuaishou", "bilibili", "video-account"];
const DEFAULT_PLATFORMS: PlatformRewriteTarget[] = ["douyin", "xhs", "kuaishou"];
const DEFAULT_GOAL = "Adapt the script for each platform while preserving product claims and compliance boundaries.";

export function normalizePlatformRewriteInput(input: {
  targetPlatforms?: unknown;
  rewriteGoal?: unknown;
}): NormalizedPlatformRewriteInput {
  const requested = Array.isArray(input.targetPlatforms)
    ? input.targetPlatforms.map(String).filter((value): value is PlatformRewriteTarget => isSupportedPlatform(value))
    : [];
  return {
    targetPlatforms: requested.length > 0 ? dedupePlatforms(requested) : [...DEFAULT_PLATFORMS],
    rewriteGoal: readString(input.rewriteGoal) || DEFAULT_GOAL
  };
}

export function normalizePlatformRewriteOutput(
  output: Record<string, unknown>,
  targetPlatforms: PlatformRewriteTarget[]
): NormalizedPlatformRewriteVariant[] {
  const rawVariants = Array.isArray(output.variants ?? output.platform_variants)
    ? ((output.variants ?? output.platform_variants) as unknown[])
    : [];
  return targetPlatforms.map((platform) => {
    const raw = rawVariants
      .map((item) => (typeof item === "object" && item !== null ? (item as Record<string, unknown>) : null))
      .find((item) => item && normalizePlatformName(item.platform ?? item.target_platform) === platform);
    return normalizeVariant(platform, raw ?? {});
  });
}

function normalizeVariant(platform: PlatformRewriteTarget, raw: Record<string, unknown>): NormalizedPlatformRewriteVariant {
  return {
    platform,
    title: readString(raw.title) || `${platform} 平台改写脚本`,
    hook: readString(raw.hook) || `适配 ${platform} 的开场表达。`,
    body: readStringArray(raw.body ?? raw.sections, [`围绕 ${platform} 平台生成合规改写版本。`]),
    cta: readString(raw.cta) || "根据自身需求理性选择。",
    hashtags: readStringArray(raw.hashtags, []),
    notes: readStringArray(raw.notes, [])
  };
}

function isSupportedPlatform(value: string): value is PlatformRewriteTarget {
  return SUPPORTED_PLATFORMS.includes(value as PlatformRewriteTarget);
}

function normalizePlatformName(value: unknown): PlatformRewriteTarget | null {
  const platform = readString(value);
  return isSupportedPlatform(platform) ? platform : null;
}

function dedupePlatforms(values: PlatformRewriteTarget[]): PlatformRewriteTarget[] {
  return SUPPORTED_PLATFORMS.filter((platform) => values.includes(platform));
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readStringArray(value: unknown, fallback: string[]): string[] {
  if (Array.isArray(value)) {
    const items = value.map(String).map((item) => item.trim()).filter(Boolean);
    return items.length > 0 ? items : fallback;
  }
  const item = readString(value);
  return item ? [item] : fallback;
}
