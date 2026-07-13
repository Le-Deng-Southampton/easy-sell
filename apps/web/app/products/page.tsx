import { ModulePage } from "@/components/module-page";
import { listProducts } from "@/features/products/product-repository";
import { ProductsClient } from "./products-client";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const productResult = await listProducts();

  return (
    <ModulePage title="商品档案管理" description="维护商品名称、类目、价格、卖点、人群、场景和品牌语气，是所有 AI 生成任务的输入基础。">
      <ProductsClient
        initialProducts={productResult.products}
        initialDataSource={productResult.dataSource}
        initialWarning={productResult.warning}
      />
    </ModulePage>
  );
}
