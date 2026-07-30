import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, shouldUseSecureAuthCookie } from "@/features/auth/session";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureAuthCookie(),
    maxAge: 0,
    path: "/"
  });
  return response;
}
