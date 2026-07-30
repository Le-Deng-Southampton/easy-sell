import { cookies } from "next/headers";
import {
  createSessionCookieValue,
  createSessionToken,
  type AuthSession,
  SESSION_MAX_AGE_SECONDS,
  verifySessionToken
} from "./session-token";

export const AUTH_COOKIE_NAME = "content_growth_session";
export {
  createSessionCookieValue,
  createSessionToken,
  type AuthSession,
  SESSION_MAX_AGE_SECONDS,
  verifySessionToken
};

export function shouldUseSecureAuthCookie(
  nodeEnv = process.env.NODE_ENV,
  desktopLocalMode = process.env.DESKTOP_LOCAL_MODE === "1"
): boolean {
  return nodeEnv === "production" && !desktopLocalMode;
}

export async function getCurrentSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(AUTH_COOKIE_NAME)?.value);
}
