import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CONSTITUTION_MARKER,
  applyProductConstitution,
  collectTraceRefs,
  finalizeGovernedGeneration,
  prepareGovernedGeneration
} from "./index";

test("product constitution is injected once", () => {
  const once = applyProductConstitution("生成原创脚本");
  assert.match(once, new RegExp(CONSTITUTION_MARKER));
  assert.equal(applyProductConstitution(once), once);
});

test("governed generation adds stable provenance and closure", () => {
  const payload: Record<string, unknown> = { productId: "product_1", scriptId: "script_1" };
  const prepared = prepareGovernedGeneration({
    generationType: "script_generation",
    promptName: "script-generation",
    promptVersion: "0.1.0",
    input: payload
  });
  assert.equal(prepared.provenance.traceRefs.length, 2);
  assert.ok(payload._governance);
  const finished = finalizeGovernedGeneration({
    generationType: "script_generation",
    systemPrompt: prepared.systemPrompt,
    output: { title: "原创脚本" },
    provenance: prepared.provenance
  });
  assert.equal(finished.metadata.closure.status, "passed");
  assert.ok(finished.output._governance);
});

test("trace collection removes duplicate source references", () => {
  assert.deepEqual(collectTraceRefs({ productId: "p1", nested: { product_id: "p1" } }), [
    { sourceType: "product", sourceId: "p1", relation: "uses_product" }
  ]);
});
