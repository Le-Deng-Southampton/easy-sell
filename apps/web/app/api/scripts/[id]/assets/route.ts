import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import { generateScriptProductionAssets, getScriptProductionAssets } from "@/features/scripts/script-assets-repository";
import { ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";

export const dynamic = "force-dynamic";

type ScriptAssetsRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ScriptAssetsRouteContext) {
  try {
    const { id } = await context.params;
    const result = await getScriptProductionAssets(id);
    return NextResponse.json(result);
  } catch (error) {
    return scriptAssetsErrorResponse(error);
  }
}

export async function POST(_request: Request, context: ScriptAssetsRouteContext) {
  try {
    const { id } = await context.params;
    const result = await generateScriptProductionAssets(id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return scriptAssetsErrorResponse(error);
  }
}

function scriptAssetsErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  if (error instanceof ScriptInputError || error instanceof ScriptNotFoundError || error instanceof ScriptPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[script-assets] Script assets API error", error);
  return NextResponse.json({ error: "脚本素材生成服务暂时不可用" }, { status: 500 });
}
