import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canSelfServePlanChanges,
  isPublicRegistrationEnabled,
  requiresActiveSubscription,
  shouldShowDemoCredentials
} from "./access-policy";

test("commercial account sales close public registration by default", () => {
  assert.equal(isPublicRegistrationEnabled(undefined, false), false);
  assert.equal(isPublicRegistrationEnabled("1", false), true);
  assert.equal(isPublicRegistrationEnabled("0", true), false);
});

test("commercial production requires an active subscription by default", () => {
  assert.equal(requiresActiveSubscription(undefined, "production", false), true);
  assert.equal(requiresActiveSubscription(undefined, "development", false), false);
  assert.equal(requiresActiveSubscription("subscription", "development", true), true);
  assert.equal(requiresActiveSubscription("open", "production", false), false);
});

test("demo credentials only appear in an explicit demo mode", () => {
  assert.equal(shouldShowDemoCredentials(undefined), false);
  assert.equal(shouldShowDemoCredentials("1"), true);
});

test("manual account sales disable unpaid self-service plan changes", () => {
  assert.equal(canSelfServePlanChanges(undefined, true), false);
  assert.equal(canSelfServePlanChanges("1", true), true);
  assert.equal(canSelfServePlanChanges(undefined, false), true);
});
