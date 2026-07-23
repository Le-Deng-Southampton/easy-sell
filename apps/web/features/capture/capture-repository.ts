import type { CompetitorReferenceRecord } from "@content-growth/types";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import {
  requireCompetitorWritePermission,
  upsertCapturedCompetitorReference
} from "@/features/competitors/competitor-repository";

const FORBIDDEN_CAPTURE_KEYS = new Set([
  "cookie",
  "cookies",
  "html",
  "rawhtml",
  "binary",
  "blob",
  "file",
  "password",
  "authorization"
]);

export interface CapturedPageInput {
  productId: string;
  sourceUrl: string;
  title: string;
  author: string;
  visibleText: string;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  authorizationConfirmed: true;
}

export class CaptureInputError extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
  }
}

export async function importCapturedPageForCurrentUser(rawInput: unknown): Promise<{
  reference: CompetitorReferenceRecord;
}> {
  assertNoForbiddenCaptureFields(rawInput);
  const input = normalizeCapturedPageInput(rawInput);
  await requireCompetitorWritePermission();
  const context = await requireCurrentAuthContext();
  const result = await upsertCapturedCompetitorReference(
    {
      productId: input.productId,
      platform: "douyin",
      sourceUrl: input.sourceUrl,
      title: input.title,
      speech: input.visibleText,
      subtitles: "",
      coverCopy: "",
      likes: input.likes,
      comments: input.comments,
      shares: input.shares,
      notes: input.author ? `页面可见作者：${input.author}` : "由网页内嵌参考导入",
      metricNotes: "仅记录用户主动粘贴并确认的页面可见数据",
      tags: []
    },
    { orgId: context.organization.id }
  );
  return { reference: result.reference };
}

export function normalizeCapturedPageInput(rawInput: unknown): CapturedPageInput {
  const input = toRecord(rawInput);
  if (input.authorizationConfirmed !== true) {
    throw new CaptureInputError("请确认内容来自当前公开页面且拥有使用权限");
  }
  return {
    productId: readRequiredString(input.productId, "请选择要关联的商品"),
    sourceUrl: normalizeDouyinVideoUrl(input.sourceUrl),
    title: readRequiredString(input.title, "页面标题不能为空", 300),
    author: readOptionalString(input.author, 120),
    visibleText: readRequiredString(input.visibleText, "请粘贴页面当前可见的文案或口播", 10_000),
    likes: normalizeMetric(input.likes),
    comments: normalizeMetric(input.comments),
    shares: normalizeMetric(input.shares),
    authorizationConfirmed: true
  };
}

export function assertNoForbiddenCaptureFields(value: unknown, path = "payload"): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoForbiddenCaptureFields(item, `${path}[${index}]`));
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_CAPTURE_KEYS.has(key.toLowerCase())) {
      throw new CaptureInputError(`导入内容不能包含 ${path}.${key}`);
    }
    assertNoForbiddenCaptureFields(child, `${path}.${key}`);
  }
}

function normalizeDouyinVideoUrl(value: unknown): string {
  const raw = readRequiredString(value, "抖音视频链接不能为空", 2_000);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new CaptureInputError("抖音视频链接格式不正确");
  }
  if (
    url.protocol !== "https:" ||
    !["www.douyin.com", "douyin.com"].includes(url.hostname) ||
    !/^\/video\/\d+\/?$/.test(url.pathname)
  ) {
    throw new CaptureInputError("只支持抖音单条视频的完整公开链接");
  }
  url.search = "";
  url.hash = "";
  return url.toString();
}

function normalizeMetric(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw new CaptureInputError("互动数据必须是非负数字");
  return Math.round(number);
}

function readRequiredString(value: unknown, message: string, maxLength = 160): string {
  const normalized = readOptionalString(value, maxLength);
  if (!normalized) throw new CaptureInputError(message);
  return normalized;
}

function readOptionalString(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function toRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
