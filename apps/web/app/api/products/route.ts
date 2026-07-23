import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import {
  createProduct,
  listProducts,
  ProductInputError,
  ProductNotFoundError,
  ProductPermissionError
} from "@/features/products/product-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await listProducts();
    return NextResponse.json(result);
  } catch (error) {
    return productErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await createProduct(body);
    return NextResponse.json(result, { status: 201 });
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
