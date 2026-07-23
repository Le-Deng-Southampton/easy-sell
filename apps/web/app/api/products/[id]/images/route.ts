import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import {
  getProduct,
  ProductInputError,
  ProductNotFoundError,
  ProductPermissionError,
  uploadProductImage
} from "@/features/products/product-repository";

export const dynamic = "force-dynamic";

type ProductImageRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ProductImageRouteContext) {
  try {
    const { id } = await context.params;
    const result = await getProduct(id);
    return NextResponse.json({
      images: result.product.images,
      dataSource: result.dataSource,
      warning: result.warning
    });
  } catch (error) {
    return productImageErrorResponse(error);
  }
}

export async function POST(request: Request, context: ProductImageRouteContext) {
  try {
    const { id } = await context.params;
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new ProductInputError("请上传 file 字段");
    }

    const result = await uploadProductImage(id, file);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return productImageErrorResponse(error);
  }
}

function productImageErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof ProductInputError || error instanceof ProductNotFoundError || error instanceof ProductPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[products] Product image API error", error);
  return NextResponse.json({ error: "商品图片服务暂时不可用" }, { status: 500 });
}
