import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { RoleName } from "@content-growth/types";

export const AUTH_COOKIE_NAME = "content_growth_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export interface AuthSession {
  userId: string;
  orgId: string;
  memberId: string;
  roleName: RoleName;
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
    if (!session.userId || !session.orgId || !session.memberId || !session.roleName || session.expiresAt < Date.now()) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export async function getCurrentSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(AUTH_COOKIE_NAME)?.value);
}

export function createSessionCookieValue(input: Omit<AuthSession, "expiresAt">): string {
  return createSessionToken({
    ...input,
    expiresAt: Date.now() + SESSION_MAX_AGE_SECONDS * 1000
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
  return process.env.AUTH_SECRET && process.env.AUTH_SECRET !== "replace-me" ? process.env.AUTH_SECRET : "dev-auth-secret-change-me";
}
