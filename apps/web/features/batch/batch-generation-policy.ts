import type { BatchGenerationItemRecord, BatchGenerationRunRecord, JobStatus } from "@content-growth/types";

export interface NormalizedBatchGenerationInput {
  generationCount: number;
  durationOptions: Array<30 | 60 | 90>;
  platform: string;
}

export interface NormalizedBatchGenerationItem {
  angle: string;
  durationSeconds: 30 | 60 | 90;
  scriptBrief: string;
}

export interface BuildBatchGenerationRunRecordInput {
  id: string;
  productId: string;
  productName: string;
  status: JobStatus;
  generationRunId: string | null;
  model: string;
  items: BatchGenerationItemRecord[];
  feedbackSignalsUsed?: number;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  error: string | null;
}

const SUPPORTED_DURATIONS = [30, 60, 90] as const;

export function normalizeBatchGenerationInput(input: {
  generationCount?: unknown;
  durationOptions?: unknown;
  platform?: unknown;
}): NormalizedBatchGenerationInput {
  const count = Number(input.generationCount ?? 3);
  const durationOptions = Array.isArray(input.durationOptions)
    ? input.durationOptions.map(Number).filter((duration): duration is 30 | 60 | 90 => isSupportedDuration(duration))
    : [...SUPPORTED_DURATIONS];

  return {
    generationCount: Math.min(Math.max(Number.isFinite(count) ? Math.floor(count) : 3, 1), 8),
    durationOptions: durationOptions.length > 0 ? dedupeDurations(durationOptions) : [...SUPPORTED_DURATIONS],
    platform: readString(input.platform) || "通用短视频"
  };
}

export function normalizeBatchGenerationOutput(
  output: Record<string, unknown>,
  durationOptions: Array<30 | 60 | 90>,
  generationCount: number
): NormalizedBatchGenerationItem[] {
  const rawItems = Array.isArray(output.batch_items ?? output.batchItems) ? ((output.batch_items ?? output.batchItems) as unknown[]) : [];
  const items = Array.from({ length: generationCount }, (_, index) => {
    const raw = typeof rawItems[index] === "object" && rawItems[index] !== null ? (rawItems[index] as Record<string, unknown>) : {};
    const fallbackAngle = `批量方向 ${index + 1}`;
    const angle = readString(raw.angle) || fallbackAngle;
    const rawDuration = Number(raw.duration_seconds ?? raw.durationSeconds);
    const durationSeconds = isSupportedDuration(rawDuration) && durationOptions.includes(rawDuration) ? rawDuration : durationOptions[0];
    const scriptBrief = readString(raw.script_brief ?? raw.scriptBrief) || `围绕${angle} 生成原创脚本。`;
    return { angle, durationSeconds, scriptBrief };
  });
  return items;
}

export function buildBatchGenerationRunRecord(input: BuildBatchGenerationRunRecordInput): BatchGenerationRunRecord {
  return {
    id: input.id,
    productId: input.productId,
    productName: input.productName,
    status: input.status,
    generationRunId: input.generationRunId,
    model: input.model,
    itemCount: input.items.length,
    items: input.items,
    feedbackSignalsUsed: Math.max(0, Math.floor(input.feedbackSignalsUsed ?? 0)),
    createdAt: input.createdAt.toISOString(),
    startedAt: input.startedAt?.toISOString() ?? null,
    finishedAt: input.finishedAt?.toISOString() ?? null,
    error: input.error
  };
}

function dedupeDurations(values: Array<30 | 60 | 90>): Array<30 | 60 | 90> {
  return SUPPORTED_DURATIONS.filter((duration) => values.includes(duration));
}

function isSupportedDuration(value: number): value is 30 | 60 | 90 {
  return value === 30 || value === 60 || value === 90;
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
