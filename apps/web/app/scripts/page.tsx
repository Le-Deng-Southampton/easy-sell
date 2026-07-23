import { ModulePage } from "@/components/module-page";
import { listProducts } from "@/features/products/product-repository";
import { listVideoScripts } from "@/features/scripts/script-repository";
import { ScriptsClient } from "./scripts-client";

export const dynamic = "force-dynamic";

export default async function ScriptsPage({
  searchParams
}: {
  searchParams: Promise<{ productId?: string }>;
}) {
  const requested = await searchParams;
  const [productResult, scriptResult] = await Promise.all([listProducts(), listVideoScripts()]);

  return (
    <ModulePage
      title="内容记录"
      description="生成或查看脚本，并继续导出拍摄包或 30 秒竖屏成片。"
      status="创作内容"
    >
      <ScriptsClient
        initialProducts={productResult.products}
        initialSelectedProductId={requested.productId}
        initialScripts={scriptResult.scripts}
        initialDataSource={scriptResult.dataSource}
        initialWarning={scriptResult.warning ?? productResult.warning}
      />
    </ModulePage>
  );
}
