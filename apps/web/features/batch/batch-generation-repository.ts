import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { JobRun, Prisma } from "@prisma/client";
import { createAiProvider } from "@content-growth/ai";
import { prisma } from "@content-growth/database";
import { loadPrompt } from "@content-growth/prompts";
import type {
  BatchGenerationInput,
  BatchGenerationItemRecord,
  BatchGenerationRunRecord,
  ProductDetail
} from "@content-growth/types";
import { ensurePromptVersionRecord } from "@/features/admin/prompt-admin-repository";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { consumeQuota } from "@/features/billing/billing-repository";
import { getProduct, listProducts } from "@/features/products/product-repository";
import { persistGenerationSourceTraces } from "@/features/governance/source-trace-repository";
import { generateVideoScript } from "@/features/scripts/script-repository";
import { getTemplateLibraryOverview } from "@/features/templates/template-library-repository";
import { getProductFeedbackContext } from "@/features/feedback/product-feedback-store";
import { buildBatchGenerationRunRecord, normalizeBatchGenerationInput, normalizeBatchGenerationOutput } from "./batch-generation-policy";

export type BatchGenerationDataSource = "database" | "memory";

export interface BatchGenerationListResult {
  batches: BatchGenerationRunRecord[];
  dataSource: BatchGenerationDataSource;
  warning?: string;
}

export interface BatchGenerationItemResult {
  batch: BatchGenerationRunRecord;
  dataSource: BatchGenerationDataSource;
  warning?: string;
}

export class BatchGenerationInputError extends Error {
  status = 400;
}

export class BatchGenerationPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

const MEMORY_WARNING = "数据库不可用，批量生成记录当前使用内存演示模式；重启开发服务后新增内容会丢失。";

type BatchMemoryState = {
  batches: BatchGenerationRunRecord[];
};

const globalForBatchGeneration = globalThis as unknown as {
  batchGenerationMemoryState?: BatchMemoryState;
  batchGenerationDbWarningLogged?: boolean;
};

export async function listBatchGenerations(productId?: string): Promise<BatchGenerationListResult> {
  await requireGenerationReadPermission();
  const normalizedProductId = normalizeOptionalString(productId);
  const databaseResult = await tryDatabase(() => listDatabaseBatchGenerations(normalizedProductId));
  if (databaseResult) {
    return { batches: databaseResult, dataSource: "database" };
  }

  const productIds = new Set((await listProducts()).products.map((product) => product.id));
  const batches = getMemoryState().batches
    .filter((batch) => productIds.has(batch.productId))
    .filter((batch) => !normalizedProductId || batch.productId === normalizedProductId)
    .sort(sortByCreatedAtDesc);
  return { batches, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function generateBatchForProduct(input: BatchGenerationInput): Promise<BatchGenerationItemResult> {
  await requireGenerationWritePermission();
  const productId = normalizeOptionalString(input.productId);
  if (!productId) {
    throw new BatchGenerationInputError("请先选择商品。");
  }
  const product = (await getProduct(productId)).product;
  const normalizedInput = normalizeBatchGenerationInput(input);
  await consumeQuota("batch_generation", { refId: product.id });
  const startedAt = new Date();
  const feedbackContext = await getProductFeedbackContext(product.id);
  const feedbackSignalsUsed =
    feedbackContext.summary.preferredDirections.length + feedbackContext.summary.avoidedDirections.length;
  const pendingJob = await tryDatabase(() =>
    createDatabaseBatchJob({ product, normalizedInput, feedbackContext: feedbackContext.promptContext, startedAt })
  );

  try {
    const prompt = await loadPrompt("batch-generation");
    const provider = createAiProvider();
    const templates = await getTemplateLibraryOverview().catch(() => null);
    const generationInput = buildBatchPromptInput(
      product,
      normalizedInput,
      templates?.templates.categoryTemplates ?? [],
      feedbackContext.promptContext
    );
    const generation = await provider.generate({
      type: "batch_generation",
      promptName: prompt.name,
      promptVersion: prompt.version,
      systemPrompt: prompt.systemContent,
      input: generationInput
    });
    const batchItems = normalizeBatchGenerationOutput(generation.output, normalizedInput.durationOptions, normalizedInput.generationCount);
    const itemErrors: string[] = [];
    const items: BatchGenerationItemRecord[] = [];
    for (const item of batchItems) {
      try {
        const result = await generateVideoScript(
          {
            productId: product.id,
            durationSeconds: item.durationSeconds,
            platform: normalizedInput.platform
          },
          {
            chargeQuota: false,
            creativeDirection: item.angle,
            creativeBrief: item.scriptBrief
          }
        );
        items.push({
          ...item,
          scriptId: result.script.id,
          scriptTitle: result.script.title,
          assetTaskStatus: "queued"
        });
      } catch (error) {
        itemErrors.push(`${item.angle}: ${readErrorMessage(error)}`);
        items.push({
          ...item,
          scriptId: null,
          scriptTitle: null,
          assetTaskStatus: "failed"
        });
      }
    }
    const status = itemErrors.length > 0 ? "failed" : "succeeded";
    const error = itemErrors.length > 0 ? itemErrors.join("; ") : null;

    const databaseResult = await tryDatabase(async () => {
      const promptVersionId = await ensurePromptVersionRecord(prompt);
      const generationRunId = await persistGenerationRun({
        promptVersionId,
        input: generationInput,
        output: generation.output,
        model: generation.model,
        usage: generation.usage
      });
      if (pendingJob) {
        return finishDatabaseBatchJob({
          jobId: pendingJob.id,
          generationRunId,
          model: generation.model,
          items,
          status,
          error
        });
      }
      return persistDatabaseBatch({
        product,
        normalizedInput,
        feedbackContext: feedbackContext.promptContext,
        generationRunId,
        model: generation.model,
        items,
        status,
        error
      });
    });
    if (databaseResult) {
      return { batch: databaseResult, dataSource: "database", warning: feedbackContext.warning };
    }

    const finishedAt = new Date();
    const batch = buildBatchGenerationRunRecord({
      id: pendingJob?.id ?? `batch_${randomUUID()}`,
      productId: product.id,
      productName: product.name,
      status,
      generationRunId: `generation_${randomUUID()}`,
      model: generation.model,
      items,
      feedbackSignalsUsed,
      createdAt: startedAt,
      startedAt,
      finishedAt,
      error
    });
    getMemoryState().batches = [batch, ...getMemoryState().batches];
    return { batch, dataSource: "memory", warning: MEMORY_WARNING };
  } catch (error) {
    const errorMessage = readErrorMessage(error);
    const databaseResult = pendingJob
      ? await tryDatabase(() =>
          finishDatabaseBatchJob({
            jobId: pendingJob.id,
            generationRunId: null,
            model: "unknown",
            items: [],
            status: "failed",
            error: errorMessage
          })
        )
      : await tryDatabase(() =>
          persistDatabaseBatch({
            product,
            normalizedInput,
            feedbackContext: feedbackContext.promptContext,
            generationRunId: null,
            model: "unknown",
            items: [],
            status: "failed",
            error: errorMessage
          })
        );
    if (databaseResult) {
      return { batch: databaseResult, dataSource: "database", warning: feedbackContext.warning };
    }
    const finishedAt = new Date();
    const batch = buildBatchGenerationRunRecord({
      id: pendingJob?.id ?? `batch_${randomUUID()}`,
      productId: product.id,
      productName: product.name,
      status: "failed",
      generationRunId: null,
      model: "unknown",
      items: [],
      feedbackSignalsUsed,
      createdAt: startedAt,
      startedAt,
      finishedAt,
      error: errorMessage
    });
    getMemoryState().batches = [batch, ...getMemoryState().batches];
    return { batch, dataSource: "memory", warning: MEMORY_WARNING };
  }
}

async function listDatabaseBatchGenerations(productId?: string): Promise<BatchGenerationRunRecord[]> {
  const productIds = (await listProducts()).products.map((product) => product.id);
  const scopedProductIds = productId ? productIds.filter((id) => id === productId) : productIds;
  if (scopedProductIds.length === 0) {
    return [];
  }
  const jobs = await prisma.jobRun.findMany({
    where: { type: "batch_generation" },
    orderBy: { createdAt: "desc" },
    take: 100
  });
  const filtered = jobs.filter((job) => scopedProductIds.includes(readPayload(job).productId));
  return filtered.map(mapDatabaseBatch);
}

async function persistGenerationRun(input: {
  promptVersionId: string | null;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  model: string;
  usage: { inputTokens: number; outputTokens: number; costCents: number };
}): Promise<string> {
  const context = await requireCurrentAuthContext().catch(() => null);
  const generationRun = await prisma.generationRun.create({
    data: {
      userId: context?.user.id,
      promptVersionId: input.promptVersionId,
      model: input.model,
      inputJson: toInputJson(input.input),
      outputJson: toInputJson(input.output),
      status: "succeeded"
    }
  });
  await prisma.modelUsageLog.create({
    data: {
      generationRunId: generationRun.id,
      inputTokens: input.usage.inputTokens,
      outputTokens: input.usage.outputTokens,
      costCents: input.usage.costCents,
      model: input.model
    }
  });
  await persistGenerationSourceTraces(generationRun.id, input.input, [
    ...(input.promptVersionId ? [{ sourceType: "prompt_version", sourceId: input.promptVersionId, relation: "uses_prompt" }] : [])
  ]);
  return generationRun.id;
}

async function createDatabaseBatchJob(input: {
  product: ProductDetail;
  normalizedInput: ReturnType<typeof normalizeBatchGenerationInput>;
  feedbackContext: Record<string, unknown>;
  startedAt: Date;
}): Promise<BatchGenerationRunRecord> {
  const job = await prisma.jobRun.create({
    data: {
      type: "batch_generation",
      status: "running",
      payloadJson: toInputJson({
        productId: input.product.id,
        productName: input.product.name,
        ...input.normalizedInput,
        user_feedback: input.feedbackContext
      }),
      resultJson: toInputJson({ items: [] }),
      startedAt: input.startedAt
    }
  });
  return mapDatabaseBatch(job);
}

async function persistDatabaseBatch(input: {
  product: ProductDetail;
  normalizedInput: ReturnType<typeof normalizeBatchGenerationInput>;
  feedbackContext: Record<string, unknown>;
  generationRunId: string | null;
  model: string;
  items: BatchGenerationItemRecord[];
  status: "succeeded" | "failed";
  error: string | null;
}): Promise<BatchGenerationRunRecord> {
  const now = new Date();
  const job = await prisma.jobRun.create({
    data: {
      type: "batch_generation",
      status: input.status,
      payloadJson: toInputJson({
        productId: input.product.id,
        productName: input.product.name,
        ...input.normalizedInput,
        user_feedback: input.feedbackContext
      }),
      resultJson: toInputJson({
        generationRunId: input.generationRunId,
        model: input.model,
        items: input.items
      }),
      error: input.error,
      startedAt: now,
      finishedAt: now
    }
  });
  return mapDatabaseBatch(job);
}

async function finishDatabaseBatchJob(input: {
  jobId: string;
  generationRunId: string | null;
  model: string;
  items: BatchGenerationItemRecord[];
  status: "succeeded" | "failed";
  error: string | null;
}): Promise<BatchGenerationRunRecord> {
  const job = await prisma.jobRun.update({
    where: { id: input.jobId },
    data: {
      status: input.status,
      resultJson: toInputJson({
        generationRunId: input.generationRunId,
        model: input.model,
        items: input.items
      }),
      error: input.error,
      finishedAt: new Date()
    }
  });
  return mapDatabaseBatch(job);
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }
  try {
    return await operation();
  } catch (error) {
    if (error instanceof BatchGenerationInputError || error instanceof BatchGenerationPermissionError) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForBatchGeneration.batchGenerationDbWarningLogged) {
      console.warn("[batch] Falling back to memory store because database access failed.", error);
      globalForBatchGeneration.batchGenerationDbWarningLogged = true;
    }
    return null;
  }
}

async function requireGenerationReadPermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new BatchGenerationPermissionError("请先登录后再读取批量生成记录。", 401);
  }
  if (!context.member.permissions.includes("generation:read") && !context.member.permissions.includes("generation:write")) {
    throw new BatchGenerationPermissionError("当前角色不能读取批量生成记录。");
  }
}

async function requireGenerationWritePermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new BatchGenerationPermissionError("请先登录后再运行批量生成。", 401);
  }
  if (!context.member.permissions.includes("generation:write")) {
    throw new BatchGenerationPermissionError("当前角色不能运行批量生成。");
  }
}

function buildBatchPromptInput(
  product: ProductDetail,
  input: ReturnType<typeof normalizeBatchGenerationInput>,
  categoryTemplates: unknown[],
  feedbackContext: Record<string, unknown>
): Record<string, unknown> {
  return {
    productId: product.id,
    productName: product.name,
    product_profile: product,
    generation_count: input.generationCount,
    duration_options: input.durationOptions,
    platform: input.platform,
    category_templates: categoryTemplates,
    user_feedback: feedbackContext
  };
}

function mapDatabaseBatch(job: JobRun): BatchGenerationRunRecord {
  const payload = readPayload(job);
  const result = readResult(job);
  const items = readBatchItems(result.items);
  const feedbackContext = readJsonRecord(readJsonRecord(job.payloadJson).user_feedback);
  return {
    id: job.id,
    productId: payload.productId,
    productName: payload.productName,
    status: normalizeJobStatus(job.status),
    generationRunId: typeof result.generationRunId === "string" ? result.generationRunId : null,
    model: typeof result.model === "string" ? result.model : "unknown",
    itemCount: items.length,
    items,
    feedbackSignalsUsed: normalizeFeedbackCount(feedbackContext.signals_used),
    createdAt: job.createdAt.toISOString(),
    startedAt: job.startedAt?.toISOString() ?? null,
    finishedAt: job.finishedAt?.toISOString() ?? null,
    error: job.error
  };
}

function readBatchItems(value: unknown): BatchGenerationItemRecord[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => (typeof item === "object" && item !== null ? (item as Record<string, unknown>) : null))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .map((item) => ({
      angle: String(item.angle ?? "").trim(),
      durationSeconds: normalizeDuration(item.durationSeconds ?? item.duration_seconds),
      scriptBrief: String(item.scriptBrief ?? item.script_brief ?? "").trim(),
      scriptId: typeof item.scriptId === "string" ? item.scriptId : null,
      scriptTitle: typeof item.scriptTitle === "string" ? item.scriptTitle : null,
      assetTaskStatus: normalizeJobStatus(String(item.assetTaskStatus ?? "queued"))
    }));
}

function normalizeDuration(value: unknown): 30 | 60 | 90 {
  const duration = Number(value);
  return duration === 30 || duration === 60 || duration === 90 ? duration : 30;
}

function normalizeFeedbackCount(value: unknown): number {
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}

function normalizeJobStatus(value: string): BatchGenerationRunRecord["status"] {
  if (value === "queued" || value === "running" || value === "succeeded" || value === "failed" || value === "cancelled") {
    return value;
  }
  return "queued";
}

function readPayload(job: JobRun): { productId: string; productName: string } {
  const payload = readJsonRecord(job.payloadJson);
  return {
    productId: String(payload.productId ?? ""),
    productName: String(payload.productName ?? "Unknown product")
  };
}

function readResult(job: JobRun): Record<string, unknown> {
  return readJsonRecord(job.resultJson);
}

function readJsonRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "批量生成失败。";
}

function getMemoryState(): BatchMemoryState {
  if (!globalForBatchGeneration.batchGenerationMemoryState) {
    globalForBatchGeneration.batchGenerationMemoryState = {
      batches: []
    };
  }
  globalForBatchGeneration.batchGenerationMemoryState.batches ??= [];
  return globalForBatchGeneration.batchGenerationMemoryState;
}

function sortByCreatedAtDesc(left: BatchGenerationRunRecord, right: BatchGenerationRunRecord): number {
  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}
