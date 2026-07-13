import { NextResponse } from "next/server";
import {
  PromptAdminInputError,
  PromptAdminNotFoundError,
  PromptAdminPermissionError
} from "@/features/admin/prompt-admin-repository";

export function promptAdminErrorResponse(error: unknown) {
  if (error instanceof PromptAdminInputError || error instanceof PromptAdminNotFoundError || error instanceof PromptAdminPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[prompt-admin] API error", error);
  return NextResponse.json({ error: "Prompt 管理服务暂时不可用" }, { status: 500 });
}
