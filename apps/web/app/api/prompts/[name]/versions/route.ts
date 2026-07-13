import { NextResponse } from "next/server";
import { createPromptVersion } from "@/features/admin/prompt-admin-repository";
import { promptAdminErrorResponse } from "@/app/api/prompts/error-response";

export const dynamic = "force-dynamic";

type PromptVersionsRouteContext = {
  params: Promise<{ name: string }>;
};

export async function POST(request: Request, context: PromptVersionsRouteContext) {
  try {
    const { name } = await context.params;
    const body = await request.json().catch(() => ({}));
    const result = await createPromptVersion(name, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return promptAdminErrorResponse(error);
  }
}
