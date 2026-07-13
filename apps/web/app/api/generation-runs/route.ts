import { NextResponse } from "next/server";
import { listGenerationRuns } from "@/features/admin/prompt-admin-repository";
import { promptAdminErrorResponse } from "@/app/api/prompts/error-response";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const limit = url.searchParams.get("limit");
    const result = await listGenerationRuns(limit ? Number(limit) : undefined);
    return NextResponse.json(result);
  } catch (error) {
    return promptAdminErrorResponse(error);
  }
}
