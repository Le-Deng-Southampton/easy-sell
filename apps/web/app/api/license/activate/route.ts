import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import { AuthInputError } from "@/features/auth/auth-repository";
import { activateSoftwareLicense, LICENSE_SESSION_MAX_AGE_SECONDS } from "@/features/auth/license-repository";
import { AUTH_COOKIE_NAME, createSessionCookieValue, shouldUseSecureAuthCookie } from "@/features/auth/session";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await activateSoftwareLicense(body);
    const response = NextResponse.json({ context: result.context, redirectTo: "/dashboard" });
    response.cookies.set(
      AUTH_COOKIE_NAME,
      createSessionCookieValue(result.session, LICENSE_SESSION_MAX_AGE_SECONDS),
      {
        httpOnly: true,
        sameSite: "lax",
        secure: shouldUseSecureAuthCookie(),
        maxAge: LICENSE_SESSION_MAX_AGE_SECONDS,
        path: "/"
      }
    );
    return response;
  } catch (error) {
    const unavailable = databaseUnavailableResponse(error);
    if (unavailable) return unavailable;
    if (error instanceof AuthInputError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[license] Activation API error", error);
    return NextResponse.json({ error: "激活服务暂时不可用，请稍后再试" }, { status: 500 });
  }
}
