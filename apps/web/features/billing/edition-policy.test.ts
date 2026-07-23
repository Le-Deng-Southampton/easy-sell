import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FREE_PLAN_FEATURES,
  FREE_PLAN_NAME,
  FREE_PLAN_QUOTAS,
  canSelectPlan,
  getDefaultPlanName,
  getProductEdition,
  isFreeEdition
} from "./edition-policy";

test("free edition keeps every product capability available with a positive quota", () => {
  assert.equal(FREE_PLAN_FEATURES.cloudAccess, true);
  assert.equal(FREE_PLAN_FEATURES.batchGeneration, true);
  assert.equal(FREE_PLAN_FEATURES.videoProvider, true);
  assert.equal(Object.values(FREE_PLAN_QUOTAS).every((quota) => quota > 0), true);
});

test("edition parsing is explicit and defaults to commercial branding", () => {
  assert.equal(getProductEdition("free"), "free");
  assert.equal(getProductEdition(" FREE "), "free");
  assert.equal(getProductEdition("commercial"), "commercial");
  assert.equal(getProductEdition(undefined), "commercial");
  assert.equal(isFreeEdition("free"), true);
});

test("new organizations start on the free plan in both editions", () => {
  assert.equal(getDefaultPlanName(), FREE_PLAN_NAME);
});

test("free edition cannot bypass its quota by selecting a paid plan", () => {
  assert.equal(canSelectPlan(FREE_PLAN_NAME, "free"), true);
  assert.equal(canSelectPlan("团队套餐", "free"), false);
  assert.equal(canSelectPlan("团队套餐", "commercial"), true);
});
