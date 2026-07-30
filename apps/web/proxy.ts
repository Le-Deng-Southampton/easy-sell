import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE_NAME } from "@/features/auth/session";
import { verifySessionToken } from "@/features/auth/session-token";
import { requiresActiveSubscription } from "@/features/auth/access-policy";

const PUBLIC_PAGE_PATHS = new Set(["/", "/activate", "/login", "/register", "/admin/login"]);
const PUBLIC_API_PREFIXES = [
  "/api/license/activate",
  "/api/auth/admin-login",
  "/api/health",
  "/api/system/config",
  "/api/desktop/version"
];

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  if (
    session &&
    (
      session.authMode === "admin" ||
      (session.authMode === "license" && session.accountLicensed === true) ||
      (!session.authMode && (!requiresActiveSubscription() || session.accountLicensed === true))
    )
  ) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "请先激活软件" }, { status: 401 });
  }

  const loginUrl = new URL(pathname.startsWith("/admin") ? "/admin/login" : "/activate", request.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PAGE_PATHS.has(pathname) || PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|images/|favicon.ico|icon.png).*)"]
};
