import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import { AuthInputError, loginAccount } from "@/features/auth/auth-repository";
import {
  AUTH_COOKIE_NAME,
  createSessionCookieValue,
  SESSION_MAX_AGE_SECONDS,
  shouldUseSecureAuthCookie
} from "@/features/auth/session";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await loginAccount(body, { adminMode: true });
    if (!result.context.member.permissions.includes("admin:manage")) {
      throw new AuthInputError("该账号没有后台管理权限", 403);
    }
    const response = NextResponse.json({ context: result.context, redirectTo: "/admin" });
    response.cookies.set(AUTH_COOKIE_NAME, createSessionCookieValue({
      ...result.session,
      authMode: "admin",
      accountLicensed: true,
      subscriptionEndsAt: undefined
    }), {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureAuthCookie(),
      maxAge: SESSION_MAX_AGE_SECONDS,
      path: "/"
    });
    return response;
  } catch (error) {
    const unavailable = databaseUnavailableResponse(error);
    if (unavailable) return unavailable;
    if (error instanceof AuthInputError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[auth] Admin login API error", error);
    return NextResponse.json({ error: "后台登录服务暂时不可用" }, { status: 500 });
  }
}
