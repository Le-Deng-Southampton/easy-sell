import { NextResponse } from "next/server";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { rewriteVideoScript, ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";

export const dynamic = "force-dynamic";

type ScriptRewriteRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: ScriptRewriteRouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const result = await rewriteVideoScript(id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return scriptRewriteErrorResponse(error);
  }
}

function scriptRewriteErrorResponse(error: unknown) {
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  if (error instanceof ScriptInputError || error instanceof ScriptNotFoundError || error instanceof ScriptPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[scripts] Script rewrite API error", error);
  return NextResponse.json({ error: "Script rewrite is temporarily unavailable." }, { status: 500 });
}
