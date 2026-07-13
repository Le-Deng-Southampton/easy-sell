import { NextResponse } from "next/server";
import { activatePromptVersion } from "@/features/admin/prompt-admin-repository";
import { promptAdminErrorResponse } from "@/app/api/prompts/error-response";

export const dynamic = "force-dynamic";

type PromptVersionRouteContext = {
  params: Promise<{ name: string; versionId: string }>;
};

export async function PATCH(_request: Request, context: PromptVersionRouteContext) {
  try {
    const { name, versionId } = await context.params;
    const result = await activatePromptVersion(name, versionId);
    return NextResponse.json(result);
  } catch (error) {
    return promptAdminErrorResponse(error);
  }
}
