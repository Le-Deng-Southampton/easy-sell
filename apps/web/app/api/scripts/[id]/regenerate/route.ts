import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { regenerateVideoScript, ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";

export const dynamic = "force-dynamic";

type ScriptRegenerateRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: ScriptRegenerateRouteContext) {
  try {
    const { id } = await context.params;
    const result = await regenerateVideoScript(id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return scriptGenerationErrorResponse(error);
  }
}

function scriptGenerationErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  if (error instanceof ScriptInputError || error instanceof ScriptNotFoundError || error instanceof ScriptPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[scripts] Script regenerate API error", error);
  return NextResponse.json({ error: "Script regeneration is temporarily unavailable." }, { status: 500 });
}
