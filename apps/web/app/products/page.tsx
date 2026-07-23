import { ModulePage } from "@/components/module-page";
import { listProducts } from "@/features/products/product-repository";
import { ProductsClient } from "./products-client";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const productResult = await listProducts();

  return (
    <ModulePage title="我的商品" description="维护商品资料，上传商品图片和拥有授权的实拍视频。" status="创作准备">
      <ProductsClient
        initialProducts={productResult.products}
        initialDataSource={productResult.dataSource}
        initialWarning={productResult.warning}
      />
    </ModulePage>
  );
}
