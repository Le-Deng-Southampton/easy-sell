import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { DataReviewReport, Prisma } from "@prisma/client";
import { prisma } from "@content-growth/database";
import type {
  ProductFeedbackRecord,
  ProductFeedbackSignal,
  ProductFeedbackSnapshot,
  ProductFeedbackSummary
} from "@content-growth/types";
import {
  buildProductFeedbackPromptContext,
  buildProductFeedbackRecord,
  summarizeProductFeedback
} from "./product-feedback-policy";

export type ProductFeedbackDataSource = "database" | "memory";

export interface ProductFeedbackStoreResult {
  records: ProductFeedbackRecord[];
  dataSource: ProductFeedbackDataSource;
  warning?: string;
}

export interface ProductFeedbackContextResult {
  summary: ProductFeedbackSummary;
  promptContext: Record<string, unknown>;
  dataSource: ProductFeedbackDataSource;
  warning?: string;
}

const MEMORY_WARNING = "数据库不可用，内容反馈当前使用内存演示模式；重启开发服务后新增反馈会丢失。";
const FEEDBACK_KIND = "content_direction_feedback";

const globalForProductFeedback = globalThis as unknown as {
  productFeedbackMemory?: ProductFeedbackRecord[];
  productFeedbackDbWarningLogged?: boolean;
};

export async function listStoredProductFeedback(productId: string): Promise<ProductFeedbackStoreResult> {
  const databaseResult = await tryDatabase(() =>
    prisma.dataReviewReport.findMany({
      where: { productId },
      orderBy: { createdAt: "desc" },
      take: 200
    })
  );
  if (databaseResult) {
    return {
      records: databaseResult.map(mapDatabaseFeedback).filter((record): record is ProductFeedbackRecord => Boolean(record)),
      dataSource: "database"
    };
  }
  return {
    records: getMemoryRecords().filter((record) => record.productId === productId).sort(sortNewestFirst),
    dataSource: "memory",
    warning: MEMORY_WARNING
  };
}

export async function appendStoredProductFeedback(input: {
  productId: string;
  signal: ProductFeedbackSignal;
  note: string;
  snapshot: ProductFeedbackSnapshot;
}): Promise<{ record: ProductFeedbackRecord; dataSource: ProductFeedbackDataSource; warning?: string }> {
  const createdAt = new Date();
  const databaseResult = await tryDatabase(() =>
    prisma.dataReviewReport.create({
      data: {
        productId: input.productId,
        metricsJson: toInputJson({
          kind: FEEDBACK_KIND,
          signal: input.signal,
          note: input.note,
          snapshot: input.snapshot
        }),
        recommendationsJson: toInputJson([
          input.signal === "prefer"
            ? `继续探索“${input.snapshot.angle}”方向，但使用新的原创表达。`
            : input.signal === "avoid"
              ? `下一轮减少“${input.snapshot.angle}”方向，优先尝试不同切入点。`
              : `撤销“${input.snapshot.angle}”方向的当前反馈，但保留历史事件。`
        ]),
        createdAt
      }
    })
  );
  if (databaseResult) {
    const record = mapDatabaseFeedback(databaseResult);
    if (record) {
      return { record, dataSource: "database" };
    }
  }

  const record = buildProductFeedbackRecord({
    id: `feedback_${randomUUID()}`,
    productId: input.productId,
    signal: input.signal,
    note: input.note,
    snapshot: input.snapshot,
    createdAt
  });
  globalForProductFeedback.productFeedbackMemory = [record, ...getMemoryRecords()];
  return { record, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function getProductFeedbackContext(productId: string): Promise<ProductFeedbackContextResult> {
  const stored = await listStoredProductFeedback(productId);
  const summary = summarizeProductFeedback(stored.records);
  return {
    summary,
    promptContext: buildProductFeedbackPromptContext(summary),
    dataSource: stored.dataSource,
    warning: stored.warning
  };
}

function mapDatabaseFeedback(report: DataReviewReport): ProductFeedbackRecord | null {
  const metrics = readRecord(report.metricsJson);
  if (metrics.kind !== FEEDBACK_KIND || (metrics.signal !== "prefer" && metrics.signal !== "avoid" && metrics.signal !== "clear")) {
    return null;
  }
  const snapshot = readRecord(metrics.snapshot);
  const batchId = readString(snapshot.batchId);
  const angle = readString(snapshot.angle);
  const itemIndex = Number(snapshot.itemIndex);
  if (!batchId || !angle || !Number.isInteger(itemIndex) || itemIndex < 0) {
    return null;
  }
  return buildProductFeedbackRecord({
    id: report.id,
    productId: report.productId,
    signal: metrics.signal,
    note: readString(metrics.note),
    snapshot: {
      batchId,
      generationRunId: readNullableString(snapshot.generationRunId),
      itemIndex,
      angle,
      scriptBrief: readString(snapshot.scriptBrief),
      scriptId: readNullableString(snapshot.scriptId),
      scriptTitle: readNullableString(snapshot.scriptTitle)
    },
    createdAt: report.createdAt
  });
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }
  try {
    return await operation();
  } catch (error) {
    assertMemoryFallbackAllowed(error);
    if (!globalForProductFeedback.productFeedbackDbWarningLogged) {
      console.warn("[feedback] Falling back to memory store because database access failed.", error);
      globalForProductFeedback.productFeedbackDbWarningLogged = true;
    }
    return null;
  }
}

function getMemoryRecords(): ProductFeedbackRecord[] {
  globalForProductFeedback.productFeedbackMemory ??= [];
  return globalForProductFeedback.productFeedbackMemory;
}

function readRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readNullableString(value: unknown): string | null {
  const text = readString(value);
  return text || null;
}

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function sortNewestFirst(left: ProductFeedbackRecord, right: ProductFeedbackRecord): number {
  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}
