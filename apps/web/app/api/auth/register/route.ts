import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import { AuthInputError, registerAccount } from "@/features/auth/auth-repository";
import { AUTH_COOKIE_NAME, createSessionCookieValue, SESSION_MAX_AGE_SECONDS } from "@/features/auth/session";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await registerAccount(body);
    const response = NextResponse.json({ context: result.context }, { status: 201 });
    response.cookies.set(AUTH_COOKIE_NAME, createSessionCookieValue(result.session), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_MAX_AGE_SECONDS,
      path: "/"
    });
    return response;
  } catch (error) {
    return authErrorResponse(error);
  }
}

function authErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof AuthInputError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[auth] Register API error", error);
  return NextResponse.json({ error: "注册服务暂时不可用" }, { status: 500 });
}
