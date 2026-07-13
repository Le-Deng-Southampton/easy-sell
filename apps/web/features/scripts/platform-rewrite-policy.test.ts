import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizePlatformRewriteInput, normalizePlatformRewriteOutput } from "./platform-rewrite-policy";

test("normalizePlatformRewriteInput filters supported target platforms and trims requirements", () => {
  const input = normalizePlatformRewriteInput({
    targetPlatforms: ["douyin", "xhs", "unknown", "kuaishou", "douyin"],
    rewriteGoal: "  reduce similarity  "
  });

  assert.deepEqual(input.targetPlatforms, ["douyin", "xhs", "kuaishou"]);
  assert.equal(input.rewriteGoal, "reduce similarity");
});

test("normalizePlatformRewriteInput supplies default platforms and goal", () => {
  const input = normalizePlatformRewriteInput({});

  assert.deepEqual(input.targetPlatforms, ["douyin", "xhs", "kuaishou"]);
  assert.equal(input.rewriteGoal, "Adapt the script for each platform while preserving product claims and compliance boundaries.");
});

test("normalizePlatformRewriteOutput reads prompt shaped variants and fills fallbacks", () => {
  const variants = normalizePlatformRewriteOutput(
    {
      variants: [
        {
          platform: "douyin",
          title: "Douyin title",
          hook: "Douyin hook",
          body: ["line 1", "line 2"],
          cta: "Douyin CTA",
          hashtags: ["#tag"],
          notes: ["fast cut"]
        },
        {
          target_platform: "xhs",
          title: "",
          hook: "",
          body: "single body",
          cta: "",
          hashtags: "#xhs",
          notes: "note"
        }
      ]
    },
    ["douyin", "xhs", "kuaishou"]
  );

  assert.equal(variants.length, 3);
  assert.deepEqual(variants[0], {
    platform: "douyin",
    title: "Douyin title",
    hook: "Douyin hook",
    body: ["line 1", "line 2"],
    cta: "Douyin CTA",
    hashtags: ["#tag"],
    notes: ["fast cut"]
  });
  assert.equal(variants[1]?.platform, "xhs");
  assert.equal(variants[1]?.title, "xhs 平台改写脚本");
  assert.deepEqual(variants[1]?.body, ["single body"]);
  assert.deepEqual(variants[2]?.body, ["围绕 kuaishou 平台生成合规改写版本。"]);
});
