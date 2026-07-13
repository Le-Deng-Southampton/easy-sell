import { NextResponse } from "next/server";
import { getScriptComplianceCheck, runScriptComplianceCheck } from "@/features/compliance/script-compliance-repository";
import { ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";

export const dynamic = "force-dynamic";

type ScriptComplianceRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ScriptComplianceRouteContext) {
  try {
    const { id } = await context.params;
    const result = await getScriptComplianceCheck(id);
    return NextResponse.json(result);
  } catch (error) {
    return complianceErrorResponse(error);
  }
}

export async function POST(_request: Request, context: ScriptComplianceRouteContext) {
  try {
    const { id } = await context.params;
    const result = await runScriptComplianceCheck(id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return complianceErrorResponse(error);
  }
}

function complianceErrorResponse(error: unknown) {
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  if (error instanceof ScriptInputError || error instanceof ScriptNotFoundError || error instanceof ScriptPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[script-compliance] Compliance API error", error);
  return NextResponse.json({ error: "合规检查服务暂时不可用" }, { status: 500 });
}
