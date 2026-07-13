import assert from "node:assert/strict";
import { test } from "node:test";
import { applyScriptRewrite, normalizeRewriteOutput } from "./script-revision-policy";
import type { VideoScriptRecord } from "@content-growth/types";

const baseScript: VideoScriptRecord = {
  id: "script_1",
  productId: "product_1",
  productName: "Demo Product",
  angleId: null,
  angleTitle: "Angle",
  durationSeconds: 30,
  title: "Demo Script",
  hook: "Old hook",
  sections: [{ name: "Proof", voiceover: "Old proof line", visualHint: "Show product" }],
  cta: "Old CTA",
  riskNotes: ["No exaggerated claims"],
  scriptText: "Old hook\nOld proof line\nOld CTA",
  status: "draft",
  generationRunId: "generation_1",
  model: "mock",
  versionNo: 1,
  createdAt: new Date(0).toISOString(),
  updatedAt: new Date(0).toISOString()
};

test("normalizeRewriteOutput reads prompt shaped rewrite result", () => {
  const output = normalizeRewriteOutput({
    rewritten_text: "New original line",
    changes: ["shorter"],
    risk_reduction_notes: ["removed absolute claim"]
  });

  assert.equal(output.rewrittenText, "New original line");
  assert.deepEqual(output.changes, ["shorter"]);
  assert.deepEqual(output.riskReductionNotes, ["removed absolute claim"]);
});

test("applyScriptRewrite replaces a matching structured field", () => {
  const updated = applyScriptRewrite(baseScript, "Old proof line", "New proof line");

  assert.equal(updated.sections[0].voiceover, "New proof line");
  assert.match(updated.scriptText, /New proof line/);
  assert.equal(updated.hook, "Old hook");
});

test("applyScriptRewrite rejects source text outside structured script fields", () => {
  assert.throws(() => applyScriptRewrite(baseScript, "Not in script", "Replacement"), /Source text/);
});
