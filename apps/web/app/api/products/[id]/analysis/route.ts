import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import {
  AnalysisInputError,
  AnalysisNotFoundError,
  AnalysisPermissionError,
  generateProductAnalysis,
  getLatestProductAnalysis
} from "@/features/analysis/analysis-repository";
import { ProductNotFoundError } from "@/features/products/product-repository";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";

export const dynamic = "force-dynamic";

type ProductAnalysisRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ProductAnalysisRouteContext) {
  try {
    const { id } = await context.params;
    const result = await getLatestProductAnalysis(id);
    return NextResponse.json(result);
  } catch (error) {
    return analysisErrorResponse(error);
  }
}

export async function POST(_request: Request, context: ProductAnalysisRouteContext) {
  try {
    const { id } = await context.params;
    const result = await generateProductAnalysis(id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return analysisErrorResponse(error);
  }
}

function analysisErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  if (
    error instanceof AnalysisInputError ||
    error instanceof AnalysisNotFoundError ||
    error instanceof AnalysisPermissionError ||
    error instanceof ProductNotFoundError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[analysis] Product analysis API error", error);
  return NextResponse.json({ error: "商品分析服务暂时不可用" }, { status: 500 });
}
