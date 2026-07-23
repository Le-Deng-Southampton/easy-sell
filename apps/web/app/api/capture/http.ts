import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import { AuthInputError } from "@/features/auth/auth-repository";
import { CaptureInputError } from "@/features/capture/capture-repository";
import {
  CompetitorInputError,
  CompetitorNotFoundError,
  CompetitorPermissionError
} from "@/features/competitors/competitor-repository";

export function captureErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (
    error instanceof CaptureInputError ||
    error instanceof AuthInputError ||
    error instanceof CompetitorInputError ||
    error instanceof CompetitorNotFoundError ||
    error instanceof CompetitorPermissionError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[capture] API error", error);
  return NextResponse.json({ error: "参考视频导入服务暂时不可用" }, { status: 500 });
}
