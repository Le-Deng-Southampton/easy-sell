import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createSessionCookieValue,
  createSessionToken,
  verifySessionToken
} from "./session-token";

const baseSession = {
  userId: "user_1",
  orgId: "org_1",
  memberId: "member_1",
  roleName: "Owner" as const
};

test("session token expires at the earlier subscription boundary", () => {
  const subscriptionEndsAt = Date.now() + 60_000;
  const token = createSessionCookieValue({ ...baseSession, subscriptionEndsAt });
  const session = verifySessionToken(token);

  assert.ok(session);
  assert.equal(session.subscriptionEndsAt, subscriptionEndsAt);
  assert.equal(session.expiresAt, subscriptionEndsAt);
});

test("permanent account license marker survives token signing", () => {
  const token = createSessionCookieValue({ ...baseSession, accountLicensed: true });
  assert.equal(verifySessionToken(token)?.accountLicensed, true);
});

test("license sessions can use the explicit one-year cookie lifetime", () => {
  const token = createSessionCookieValue(
    { ...baseSession, authMode: "license", accountLicensed: true },
    60 * 60 * 24 * 365
  );
  const session = verifySessionToken(token);
  assert.ok(session);
  assert.ok(session.expiresAt > Date.now() + 300 * 24 * 60 * 60 * 1000);
});

test("expired subscriptions invalidate an otherwise valid signed token", () => {
  const token = createSessionToken({
    ...baseSession,
    subscriptionEndsAt: Date.now() - 1,
    expiresAt: Date.now() + 60_000
  });

  assert.equal(verifySessionToken(token), null);
});
