import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import {
  getProduct,
  ProductInputError,
  ProductNotFoundError,
  ProductPermissionError,
  uploadProductMedia
} from "@/features/products/product-repository";

export const dynamic = "force-dynamic";

type ProductMediaRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ProductMediaRouteContext) {
  try {
    const { id } = await context.params;
    const result = await getProduct(id);
    return NextResponse.json({
      media: result.product.media,
      dataSource: result.dataSource,
      warning: result.warning
    });
  } catch (error) {
    return productMediaErrorResponse(error);
  }
}

export async function POST(request: Request, context: ProductMediaRouteContext) {
  try {
    const { id } = await context.params;
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new ProductInputError("请上传 file 字段");
    }
    const result = await uploadProductMedia(id, file, {
      width: formData.get("width"),
      height: formData.get("height"),
      durationSeconds: formData.get("durationSeconds"),
      authorizationConfirmed: formData.get("authorizationConfirmed")
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return productMediaErrorResponse(error);
  }
}

function productMediaErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof ProductInputError || error instanceof ProductNotFoundError || error instanceof ProductPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[products] Product media API error", error);
  return NextResponse.json({ error: "商品素材服务暂时不可用" }, { status: 500 });
}
