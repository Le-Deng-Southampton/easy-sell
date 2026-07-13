import { NextResponse } from "next/server";
import { listScriptVersions, ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";

export const dynamic = "force-dynamic";

type ScriptVersionsRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ScriptVersionsRouteContext) {
  try {
    const { id } = await context.params;
    const result = await listScriptVersions(id);
    return NextResponse.json(result);
  } catch (error) {
    return scriptRevisionErrorResponse(error);
  }
}

function scriptRevisionErrorResponse(error: unknown) {
  if (error instanceof ScriptInputError || error instanceof ScriptNotFoundError || error instanceof ScriptPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[scripts] Script versions API error", error);
  return NextResponse.json({ error: "Script versions are temporarily unavailable." }, { status: 500 });
}
