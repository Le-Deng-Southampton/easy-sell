import { NextResponse } from "next/server";
import { listPromptTemplates } from "@/features/admin/prompt-admin-repository";
import { promptAdminErrorResponse } from "./error-response";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await listPromptTemplates();
    return NextResponse.json(result);
  } catch (error) {
    return promptAdminErrorResponse(error);
  }
}
