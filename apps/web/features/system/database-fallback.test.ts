import assert from "node:assert/strict";
import { test } from "node:test";
import { assertMemoryFallbackAllowed, DatabaseUnavailableError } from "./database-fallback";

test("development may use the explicit in-memory demo fallback", () => {
  assert.doesNotThrow(() => assertMemoryFallbackAllowed(undefined, "development"));
});

test("production fails closed when the database is unavailable", () => {
  assert.throws(
    () => assertMemoryFallbackAllowed(new Error("connection refused"), "production", false),
    (error: unknown) => {
      assert.ok(error instanceof DatabaseUnavailableError);
      assert.equal(error.status, 503);
      assert.equal(error.code, "DATABASE_UNAVAILABLE");
      assert.match(error.message, /数据库服务暂时不可用/);
      return true;
    }
  );
});

test("explicit demo mode may use the in-memory fallback in production", () => {
  assert.doesNotThrow(() => assertMemoryFallbackAllowed(undefined, "production", true));
});
