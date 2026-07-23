import type {
  ProductFeedbackInput,
  ProductFeedbackRecord,
  ProductFeedbackSummary
} from "@content-growth/types";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { listBatchGenerations } from "@/features/batch/batch-generation-repository";
import { getProduct } from "@/features/products/product-repository";
import { normalizeProductFeedbackInput, summarizeProductFeedback } from "./product-feedback-policy";
import {
  appendStoredProductFeedback,
  listStoredProductFeedback,
  type ProductFeedbackDataSource
} from "./product-feedback-store";

export interface ProductFeedbackListResult {
  feedback: ProductFeedbackRecord[];
  summary: ProductFeedbackSummary;
  dataSource: ProductFeedbackDataSource;
  warning?: string;
}

export interface ProductFeedbackItemResult extends ProductFeedbackListResult {
  item: ProductFeedbackRecord;
}

export class ProductFeedbackInputError extends Error {
  status = 400;
}

export class ProductFeedbackPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

export async function listProductFeedback(productId: string): Promise<ProductFeedbackListResult> {
  await requireFeedbackReadPermission();
  await getProduct(productId);
  const stored = await listStoredProductFeedback(productId);
  return {
    feedback: stored.records,
    summary: summarizeProductFeedback(stored.records),
    dataSource: stored.dataSource,
    warning: stored.warning
  };
}

export async function createProductFeedback(productId: string, input: ProductFeedbackInput): Promise<ProductFeedbackItemResult> {
  await requireFeedbackWritePermission();
  await getProduct(productId);
  let normalized: ReturnType<typeof normalizeProductFeedbackInput>;
  try {
    normalized = normalizeProductFeedbackInput(input);
  } catch (error) {
    throw new ProductFeedbackInputError(error instanceof Error ? error.message : "Invalid feedback input.");
  }

  const batchResult = await listBatchGenerations(productId);
  const batch = batchResult.batches.find((item) => item.id === normalized.batchId);
  const batchItem = batch?.items[normalized.itemIndex];
  if (!batch || !batchItem) {
    throw new ProductFeedbackInputError("找不到对应的批量生成方向，无法保存反馈。");
  }

  const stored = await appendStoredProductFeedback({
    productId,
    signal: normalized.signal,
    note: normalized.note,
    snapshot: {
      batchId: batch.id,
      generationRunId: batch.generationRunId,
      itemIndex: normalized.itemIndex,
      angle: batchItem.angle,
      scriptBrief: batchItem.scriptBrief,
      scriptId: batchItem.scriptId,
      scriptTitle: batchItem.scriptTitle
    }
  });
  const latest = await listStoredProductFeedback(productId);
  return {
    item: stored.record,
    feedback: latest.records,
    summary: summarizeProductFeedback(latest.records),
    dataSource: latest.dataSource,
    warning: latest.warning ?? stored.warning ?? batchResult.warning
  };
}

async function requireFeedbackReadPermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new ProductFeedbackPermissionError("请先登录后再读取内容反馈。", 401);
  }
  if (!context.member.permissions.includes("generation:read") && !context.member.permissions.includes("generation:write")) {
    throw new ProductFeedbackPermissionError("当前角色不能读取内容反馈。");
  }
}

async function requireFeedbackWritePermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new ProductFeedbackPermissionError("请先登录后再提交内容反馈。", 401);
  }
  if (!context.member.permissions.includes("generation:write")) {
    throw new ProductFeedbackPermissionError("当前角色不能提交内容反馈。");
  }
}
