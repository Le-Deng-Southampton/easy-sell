import { NextResponse } from "next/server";
import {
  CompetitorInputError,
  CompetitorNotFoundError,
  CompetitorPermissionError
} from "@/features/competitors/competitor-repository";

export function competitorErrorResponse(error: unknown) {
  if (error instanceof CompetitorInputError || error instanceof CompetitorNotFoundError || error instanceof CompetitorPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[competitors] Unexpected API error", error);
  return NextResponse.json({ error: "竞品参考服务暂时不可用" }, { status: 500 });
}
