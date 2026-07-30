import { createHmac, timingSafeEqual } from "node:crypto";
import type { RoleName } from "@content-growth/types";

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export interface AuthSession {
  userId: string;
  orgId: string;
  memberId: string;
  roleName: RoleName;
  authMode?: "admin" | "license";
  licenseId?: string;
  deviceActivationId?: string;
  accountLicensed?: boolean;
  subscriptionEndsAt?: number;
  expiresAt: number;
}

export function createSessionToken(session: AuthSession): string {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${signPayload(payload)}`;
}

export function verifySessionToken(token: string | undefined): AuthSession | null {
  if (!token) {
    return null;
  }

  const [payload, signature] = token.split(".");
  if (!payload || !signature || !isValidSignature(payload, signature)) {
    return null;
  }

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as AuthSession;
    if (
      !session.userId ||
      !session.orgId ||
      !session.memberId ||
      !session.roleName ||
      session.expiresAt < Date.now() ||
      (session.subscriptionEndsAt !== undefined && session.subscriptionEndsAt < Date.now())
    ) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function createSessionCookieValue(
  input: Omit<AuthSession, "expiresAt">,
  maxAgeSeconds = SESSION_MAX_AGE_SECONDS
): string {
  const sessionLimit = Date.now() + maxAgeSeconds * 1000;
  return createSessionToken({
    ...input,
    expiresAt: input.subscriptionEndsAt === undefined
      ? sessionLimit
      : Math.min(sessionLimit, input.subscriptionEndsAt)
  });
}

function signPayload(payload: string): string {
  return createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
}

function isValidSignature(payload: string, signature: string): boolean {
  const expected = Buffer.from(signPayload(payload), "base64url");
  const candidate = Buffer.from(signature, "base64url");
  return expected.length === candidate.length && timingSafeEqual(expected, candidate);
}

function getSessionSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured !== "replace-me") {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be configured in production.");
  }
  return "dev-auth-secret-change-me";
}
