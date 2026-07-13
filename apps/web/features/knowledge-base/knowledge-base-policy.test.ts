import assert from "node:assert/strict";
import { test } from "node:test";
import { buildKnowledgeBaseRecord, normalizeKnowledgeBaseInput } from "./knowledge-base-policy";

test("normalizeKnowledgeBaseInput trims name and optional index ref", () => {
  const input = normalizeKnowledgeBaseInput({
    name: "  商品 FAQ 知识库  ",
    indexRef: " kb_index_1 ",
    status: "ready"
  });

  assert.equal(input.name, "商品 FAQ 知识库");
  assert.equal(input.indexRef, "kb_index_1");
  assert.equal(input.status, "ready");
});

test("normalizeKnowledgeBaseInput supplies inactive status and rejects empty names", () => {
  const input = normalizeKnowledgeBaseInput({ name: "品牌资料" });

  assert.equal(input.status, "inactive");
  assert.equal(input.indexRef, null);
  assert.throws(() => normalizeKnowledgeBaseInput({ name: " " }), /Knowledge base name is required/);
});

test("normalizeKnowledgeBaseInput rejects unsupported status", () => {
  assert.throws(() => normalizeKnowledgeBaseInput({ name: "品牌资料", status: "deleted" }), /Unsupported knowledge base status/);
});

test("buildKnowledgeBaseRecord creates stable timestamps", () => {
  const record = buildKnowledgeBaseRecord({
    id: "kb_1",
    orgId: "org_1",
    name: "品牌资料",
    indexRef: null,
    status: "inactive",
    createdAt: new Date("2026-07-10T12:30:00.000Z")
  });

  assert.equal(record.id, "kb_1");
  assert.equal(record.createdAt, "2026-07-10T12:30:00.000Z");
});
