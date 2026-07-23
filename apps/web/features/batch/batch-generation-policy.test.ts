import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBatchGenerationRunRecord, normalizeBatchGenerationInput, normalizeBatchGenerationOutput } from "./batch-generation-policy";

test("normalizeBatchGenerationInput clamps count and filters supported durations", () => {
  const input = normalizeBatchGenerationInput({
    generationCount: 12,
    durationOptions: [15, 30, 60, 90, 120],
    platform: "抖音"
  });

  assert.equal(input.generationCount, 8);
  assert.deepEqual(input.durationOptions, [30, 60, 90]);
  assert.equal(input.platform, "抖音");
});

test("normalizeBatchGenerationInput supplies safe defaults", () => {
  const input = normalizeBatchGenerationInput({});

  assert.equal(input.generationCount, 3);
  assert.deepEqual(input.durationOptions, [30, 60, 90]);
  assert.equal(input.platform, "通用短视频");
});

test("normalizeBatchGenerationOutput reads prompt shaped batch items", () => {
  const items = normalizeBatchGenerationOutput(
    {
      batch_items: [
        { angle: "痛点对比", duration_seconds: 30, script_brief: "先痛点后证明" },
        { angle: "流程演示", duration_seconds: 120, script_brief: "unsupported duration" },
        { angle: "", duration_seconds: 60, script_brief: "" }
      ]
    },
    [30, 60],
    3
  );

  assert.deepEqual(items, [
    { angle: "痛点对比", durationSeconds: 30, scriptBrief: "先痛点后证明" },
    { angle: "流程演示", durationSeconds: 30, scriptBrief: "unsupported duration" },
    { angle: "批量方向 3", durationSeconds: 60, scriptBrief: "围绕批量方向 3 生成原创脚本。" }
  ]);
});

test("buildBatchGenerationRunRecord preserves failed job details for history", () => {
  const record = buildBatchGenerationRunRecord({
    id: "job_failed",
    productId: "prod_1",
    productName: "Test product",
    status: "failed",
    generationRunId: null,
    model: "mock-ai",
    feedbackSignalsUsed: 3,
    items: [
      {
        angle: "Angle",
        durationSeconds: 30,
        scriptBrief: "Brief",
        scriptId: null,
        scriptTitle: null,
        assetTaskStatus: "failed"
      }
    ],
    createdAt: new Date("2026-07-10T10:00:00.000Z"),
    startedAt: new Date("2026-07-10T10:00:00.000Z"),
    finishedAt: new Date("2026-07-10T10:00:03.000Z"),
    error: "provider failed"
  });

  assert.equal(record.status, "failed");
  assert.equal(record.itemCount, 1);
  assert.equal(record.error, "provider failed");
  assert.equal(record.feedbackSignalsUsed, 3);
  assert.equal(record.items[0]?.assetTaskStatus, "failed");
  assert.equal(record.createdAt, "2026-07-10T10:00:00.000Z");
});
