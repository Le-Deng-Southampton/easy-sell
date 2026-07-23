import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import {
  TemplateLibraryInputError,
  TemplateLibraryNotFoundError,
  TemplateLibraryPermissionError
} from "@/features/templates/template-library-repository";

export function templateLibraryErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (
    error instanceof TemplateLibraryInputError ||
    error instanceof TemplateLibraryNotFoundError ||
    error instanceof TemplateLibraryPermissionError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof Error && error.message.startsWith("Unsupported template kind")) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  console.error("[templates] Template library API error", error);
  return NextResponse.json({ error: "Template library is temporarily unavailable." }, { status: 500 });
}
