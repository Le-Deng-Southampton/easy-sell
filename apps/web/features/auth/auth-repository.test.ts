import assert from "node:assert/strict";
import { test } from "node:test";
import { loginAccount } from "./auth-repository";

test("memory authentication never exposes the password hash in its public context", async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const result = await loginAccount({ email: "demo@example.com", password: "demo123456" });
    assert.equal("passwordHash" in result.context.user, false);
  } finally {
    if (previousDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = previousDatabaseUrl;
    }
  }
});
