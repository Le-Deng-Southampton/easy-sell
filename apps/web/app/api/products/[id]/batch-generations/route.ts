import { NextResponse } from "next/server";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import {
  BatchGenerationInputError,
  BatchGenerationPermissionError,
  generateBatchForProduct,
  listBatchGenerations
} from "@/features/batch/batch-generation-repository";
import { ProductNotFoundError } from "@/features/products/product-repository";
import { ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";

export const dynamic = "force-dynamic";

type ProductBatchGenerationsRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ProductBatchGenerationsRouteContext) {
  try {
    const { id } = await context.params;
    const result = await listBatchGenerations(id);
    return NextResponse.json(result);
  } catch (error) {
    return batchGenerationErrorResponse(error);
  }
}

export async function POST(request: Request, context: ProductBatchGenerationsRouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const result = await generateBatchForProduct({ ...body, productId: id });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return batchGenerationErrorResponse(error);
  }
}

function batchGenerationErrorResponse(error: unknown) {
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  if (
    error instanceof BatchGenerationInputError ||
    error instanceof BatchGenerationPermissionError ||
    error instanceof ProductNotFoundError ||
    error instanceof ScriptInputError ||
    error instanceof ScriptNotFoundError ||
    error instanceof ScriptPermissionError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[batch] Product batch generation API error", error);
  return NextResponse.json({ error: "批量生成暂时不可用。" }, { status: 500 });
}
