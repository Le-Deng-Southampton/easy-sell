import { NextResponse } from "next/server";
import {
  createProduct,
  listProducts,
  ProductInputError,
  ProductNotFoundError,
  ProductPermissionError
} from "@/features/products/product-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await listProducts();
  return NextResponse.json(result);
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
  if (error instanceof ProductInputError || error instanceof ProductNotFoundError || error instanceof ProductPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[products] Unexpected API error", error);
  return NextResponse.json({ error: "商品服务暂时不可用" }, { status: 500 });
}
