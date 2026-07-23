import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import {
  deleteProduct,
  getProduct,
  ProductInputError,
  ProductNotFoundError,
  ProductPermissionError,
  updateProduct
} from "@/features/products/product-repository";

export const dynamic = "force-dynamic";

type ProductRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ProductRouteContext) {
  try {
    const { id } = await context.params;
    const result = await getProduct(id);
    return NextResponse.json(result);
  } catch (error) {
    return productErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: ProductRouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const result = await updateProduct(id, body);
    return NextResponse.json(result);
  } catch (error) {
    return productErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: ProductRouteContext) {
  try {
    const { id } = await context.params;
    const result = await deleteProduct(id);
    return NextResponse.json(result);
  } catch (error) {
    return productErrorResponse(error);
  }
}

function productErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof ProductInputError || error instanceof ProductNotFoundError || error instanceof ProductPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[products] Unexpected API error", error);
  return NextResponse.json({ error: "商品服务暂时不可用" }, { status: 500 });
}
