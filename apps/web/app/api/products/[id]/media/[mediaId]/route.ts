import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import {
  deleteProductMedia,
  ProductInputError,
  ProductNotFoundError,
  ProductPermissionError
} from "@/features/products/product-repository";

type ProductMediaItemRouteContext = {
  params: Promise<{ id: string; mediaId: string }>;
};

export async function DELETE(_request: Request, context: ProductMediaItemRouteContext) {
  try {
    const { id, mediaId } = await context.params;
    return NextResponse.json(await deleteProductMedia(id, mediaId));
  } catch (error) {
    const unavailable = databaseUnavailableResponse(error);
    if (unavailable) return unavailable;
    if (error instanceof ProductInputError || error instanceof ProductNotFoundError || error instanceof ProductPermissionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[products] Product media item API error", error);
    return NextResponse.json({ error: "商品素材服务暂时不可用" }, { status: 500 });
  }
}
