import assert from "node:assert/strict";
import { test } from "node:test";
import { buildQuotaBalances, canConsumeQuota, mergeQuotaConfig } from "./quota-policy";

test("mergeQuotaConfig keeps defaults for omitted actions and accepts plan overrides", () => {
  const quota = mergeQuotaConfig({
    product_analysis: 3,
    package_export: 2
  });

  assert.equal(quota.product_analysis, 3);
  assert.equal(quota.package_export, 2);
  assert.equal(quota.competitor_breakdown, 100);
  assert.equal(quota.rewrite_generation, 100);
  assert.equal(quota.batch_generation, 50);
  assert.equal(quota.platform_rewrite, 100);
  assert.equal(quota.video_generation, 30);
  assert.equal(quota.digital_human_generation, 20);
  assert.equal(quota.auto_editing, 30);
  assert.equal(quota.script_generation, 300);
  assert.equal(quota.shot_plan_generation, 300);
  assert.equal(quota.compliance_check, 300);
});

test("canConsumeQuota rejects a request that would exceed the action limit", () => {
  const decision = canConsumeQuota(
    { product_analysis: 2, competitor_breakdown: 100, script_generation: 300, shot_plan_generation: 300, compliance_check: 300, package_export: 100, rewrite_generation: 100, batch_generation: 50, platform_rewrite: 100, video_generation: 30, digital_human_generation: 20, auto_editing: 30 },
    "product_analysis",
    1,
    2
  );

  assert.equal(decision.allowed, false);
  assert.equal(decision.limit, 2);
  assert.equal(decision.used, 2);
  assert.equal(decision.remaining, 0);
});

test("buildQuotaBalances reports used and remaining quota for all configured actions", () => {
  const balances = buildQuotaBalances(
    { product_analysis: 5, competitor_breakdown: 4, script_generation: 4, shot_plan_generation: 3, compliance_check: 2, package_export: 1, rewrite_generation: 2, batch_generation: 6, platform_rewrite: 7, video_generation: 8, digital_human_generation: 9, auto_editing: 10 },
    [
      { actionType: "product_analysis", quantity: 2 },
      { actionType: "script_generation", quantity: 1 },
      { actionType: "unknown_action", quantity: 99 }
    ]
  );

  assert.deepEqual(
    balances.map((balance) => [balance.actionType, balance.limit, balance.used, balance.remaining]),
    [
      ["product_analysis", 5, 2, 3],
      ["competitor_breakdown", 4, 0, 4],
      ["script_generation", 4, 1, 3],
      ["shot_plan_generation", 3, 0, 3],
      ["compliance_check", 2, 0, 2],
      ["package_export", 1, 0, 1],
      ["rewrite_generation", 2, 0, 2],
      ["batch_generation", 6, 0, 6],
      ["platform_rewrite", 7, 0, 7],
      ["video_generation", 8, 0, 8],
      ["digital_human_generation", 9, 0, 9],
      ["auto_editing", 10, 0, 10]
    ]
  );
});
