import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import { AdminInputError, AdminNotFoundError, AdminPermissionError } from "@/features/admin/admin-management-repository";

export function adminErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof AdminInputError || error instanceof AdminNotFoundError || error instanceof AdminPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[admin-management] API error", error);
  return NextResponse.json({ error: "后台管理服务暂时不可用" }, { status: 500 });
}
