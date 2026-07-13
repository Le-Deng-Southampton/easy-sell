import { ModulePage } from "@/components/module-page";
import { listLatestProductAnalyses } from "@/features/analysis/analysis-repository";
import { listProducts } from "@/features/products/product-repository";
import { AnalysisClient } from "./analysis-client";

export const dynamic = "force-dynamic";

export default async function AnalysisPage() {
  const [productResult, analysisResult] = await Promise.all([listProducts(), listLatestProductAnalyses()]);

  return (
    <ModulePage title="分析与内容角度" description="从商品优劣势、竞品结构和差异化机会点出发，生成可进入脚本生产的内容方向。">
      <AnalysisClient
        initialProducts={productResult.products}
        initialAnalyses={analysisResult.analyses}
        initialDataSource={analysisResult.dataSource}
        initialWarning={analysisResult.warning ?? productResult.warning}
      />
    </ModulePage>
  );
}
