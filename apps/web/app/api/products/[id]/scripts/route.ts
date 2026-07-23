import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import {
  generateVideoScript,
  listVideoScripts,
  ScriptInputError,
  ScriptNotFoundError,
  ScriptPermissionError
} from "@/features/scripts/script-repository";
import { ProductNotFoundError } from "@/features/products/product-repository";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";

export const dynamic = "force-dynamic";

type ProductScriptsRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ProductScriptsRouteContext) {
  try {
    const { id } = await context.params;
    const result = await listVideoScripts(id);
    return NextResponse.json(result);
  } catch (error) {
    return scriptErrorResponse(error);
  }
}

export async function POST(request: Request, context: ProductScriptsRouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const result = await generateVideoScript({
      ...body,
      productId: id
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return scriptErrorResponse(error);
  }
}

function scriptErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  if (
    error instanceof ScriptInputError ||
    error instanceof ScriptNotFoundError ||
    error instanceof ScriptPermissionError ||
    error instanceof ProductNotFoundError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[scripts] Product scripts API error", error);
  return NextResponse.json({ error: "脚本生成服务暂时不可用" }, { status: 500 });
}
