import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldUseSecureAuthCookie } from "./session";

test("desktop localhost auth cookie stays usable in a production build", () => {
  assert.equal(shouldUseSecureAuthCookie("production", true), false);
  assert.equal(shouldUseSecureAuthCookie("production", false), true);
});
