import { NextResponse } from "next/server";
import {
  deleteProductImage,
  ProductInputError,
  ProductNotFoundError,
  ProductPermissionError
} from "@/features/products/product-repository";

export const dynamic = "force-dynamic";

type ProductImageItemRouteContext = {
  params: Promise<{ id: string; imageId: string }>;
};

export async function DELETE(_request: Request, context: ProductImageItemRouteContext) {
  try {
    const { id, imageId } = await context.params;
    const result = await deleteProductImage(id, imageId);
    return NextResponse.json(result);
  } catch (error) {
    return productImageErrorResponse(error);
  }
}

function productImageErrorResponse(error: unknown) {
  if (error instanceof ProductInputError || error instanceof ProductNotFoundError || error instanceof ProductPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[products] Product image item API error", error);
  return NextResponse.json({ error: "商品图片服务暂时不可用" }, { status: 500 });
}
