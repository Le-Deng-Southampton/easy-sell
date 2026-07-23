import { NextResponse } from "next/server";
import { DatabaseUnavailableError } from "@/features/system/database-fallback";

export function databaseUnavailableResponse(error: unknown) {
  if (!(error instanceof DatabaseUnavailableError)) {
    return null;
  }
  return NextResponse.json(
    {
      error: error.message,
      code: error.code
    },
    { status: error.status }
  );
}
