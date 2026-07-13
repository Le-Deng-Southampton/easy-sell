import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCompetitorStructureTags, normalizeCompetitorBreakdownOutput } from "./competitor-breakdown-policy";

test("normalizeCompetitorBreakdownOutput accepts prompt shaped output", () => {
  const breakdown = normalizeCompetitorBreakdownOutput({
    hook_type: "pain-point",
    structure_steps: ["hook", "proof", "cta"],
    selling_point_order: ["problem", "benefit"],
    conversion_pattern: "comment to receive checklist",
    structure_tags: ["hook:pain-point", "proof:demo"],
    do_not_copy_notes: ["do not copy title"]
  });

  assert.equal(breakdown.hookType, "pain-point");
  assert.deepEqual(breakdown.structureSteps, ["hook", "proof", "cta"]);
  assert.deepEqual(breakdown.sellingPointOrder, ["problem", "benefit"]);
  assert.equal(breakdown.conversionPattern, "comment to receive checklist");
  assert.deepEqual(breakdown.structureTags, ["hook:pain-point", "proof:demo"]);
  assert.deepEqual(breakdown.doNotCopyNotes, ["do not copy title"]);
});

test("normalizeCompetitorBreakdownOutput accepts legacy mock output fields", () => {
  const breakdown = normalizeCompetitorBreakdownOutput({
    hook: "scene hook",
    structure: ["open", "show", "close"],
    reusablePattern: "borrow structure only"
  });

  assert.equal(breakdown.hookType, "scene hook");
  assert.deepEqual(breakdown.structureSteps, ["open", "show", "close"]);
  assert.equal(breakdown.conversionPattern, "borrow structure only");
  assert.deepEqual(breakdown.structureTags, ["hook:scene hook", "step:open", "step:show", "step:close"]);
});

test("buildCompetitorStructureTags converts normalized breakdown into bounded tag records", () => {
  const tags = buildCompetitorStructureTags(
    normalizeCompetitorBreakdownOutput({
      hook_type: "pain-point",
      structure_steps: ["hook", "benefit"],
      structure_tags: ["hook:pain-point", "conversion:comment"]
    })
  );

  assert.deepEqual(tags, [
    { type: "hook", value: "pain-point", confidence: 0.85 },
    { type: "conversion", value: "comment", confidence: 0.85 },
    { type: "step", value: "hook", confidence: 0.75 },
    { type: "step", value: "benefit", confidence: 0.75 }
  ]);
});
