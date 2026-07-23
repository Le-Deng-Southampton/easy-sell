import { NextResponse } from "next/server";
import {
  createProductFeedback,
  listProductFeedback,
  ProductFeedbackInputError,
  ProductFeedbackPermissionError
} from "@/features/feedback/product-feedback-repository";
import { ProductNotFoundError, ProductPermissionError } from "@/features/products/product-repository";

export const dynamic = "force-dynamic";

type ProductFeedbackRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ProductFeedbackRouteContext) {
  try {
    const { id } = await context.params;
    return NextResponse.json(await listProductFeedback(id));
  } catch (error) {
    return productFeedbackErrorResponse(error);
  }
}

export async function POST(request: Request, context: ProductFeedbackRouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    return NextResponse.json(await createProductFeedback(id, body), { status: 201 });
  } catch (error) {
    return productFeedbackErrorResponse(error);
  }
}

function productFeedbackErrorResponse(error: unknown) {
  if (
    error instanceof ProductFeedbackInputError ||
    error instanceof ProductFeedbackPermissionError ||
    error instanceof ProductNotFoundError ||
    error instanceof ProductPermissionError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[feedback] Product feedback API error", error);
  return NextResponse.json({ error: "内容反馈暂时不可用。" }, { status: 500 });
}
