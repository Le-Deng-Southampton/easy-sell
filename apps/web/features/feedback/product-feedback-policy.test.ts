import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProductFeedbackRecord } from "@content-growth/types";
import {
  buildProductFeedbackPromptContext,
  normalizeProductFeedbackInput,
  summarizeProductFeedback
} from "./product-feedback-policy";

test("normalizeProductFeedbackInput validates signal, index and note", () => {
  assert.deepEqual(
    normalizeProductFeedbackInput({ batchId: " batch_1 ", itemIndex: 2, signal: "prefer", note: " 更适合目标人群 " }),
    { batchId: "batch_1", itemIndex: 2, signal: "prefer", note: "更适合目标人群" }
  );
  assert.throws(() => normalizeProductFeedbackInput({ batchId: "batch_1", itemIndex: -1, signal: "prefer" }), /itemIndex/);
  assert.throws(() => normalizeProductFeedbackInput({ batchId: "batch_1", itemIndex: 0, signal: "maybe" }), /signal/);
  assert.equal(normalizeProductFeedbackInput({ batchId: "batch_1", itemIndex: 0, signal: "clear" }).signal, "clear");
});

test("clear removes an active signal while preserving its history", () => {
  const records: ProductFeedbackRecord[] = [
    record("old", "prefer", "2026-07-18T10:00:00.000Z", "真实场景", "继续", 0),
    record("clear", "clear", "2026-07-18T11:00:00.000Z", "真实场景", "", 0)
  ];
  const summary = summarizeProductFeedback(records);
  assert.equal(summary.activeCount, 0);
  assert.equal(records.length, 2);
});

test("summarizeProductFeedback keeps the latest signal per batch item", () => {
  const records: ProductFeedbackRecord[] = [
    record("old", "avoid", "2026-07-18T10:00:00.000Z", "流程演示", "太常见", 0),
    record("new", "prefer", "2026-07-18T11:00:00.000Z", "流程演示", "换成真实场景后可用", 0),
    record("other", "avoid", "2026-07-18T12:00:00.000Z", "夸张对比", "不符合品牌", 1)
  ];

  const summary = summarizeProductFeedback(records);
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.preferCount, 1);
  assert.equal(summary.avoidCount, 1);
  assert.equal(summary.preferredDirections[0]?.angle, "流程演示");
  assert.equal(summary.avoidedDirections[0]?.angle, "夸张对比");

  const context = buildProductFeedbackPromptContext(summary);
  assert.equal(context.signals_used, 2);
  assert.deepEqual(context.preferred_directions, summary.preferredDirections);
});

function record(
  id: string,
  signal: "prefer" | "avoid" | "clear",
  createdAt: string,
  angle: string,
  note: string,
  itemIndex: number
): ProductFeedbackRecord {
  return {
    id,
    productId: "product_1",
    signal,
    note,
    snapshot: {
      batchId: "batch_1",
      generationRunId: "generation_1",
      itemIndex,
      angle,
      scriptBrief: `${angle} brief`,
      scriptId: null,
      scriptTitle: null
    },
    createdAt
  };
}
