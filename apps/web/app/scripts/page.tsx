import { ModulePage } from "@/components/module-page";
import { listLatestProductAnalyses } from "@/features/analysis/analysis-repository";
import { listProducts } from "@/features/products/product-repository";
import { listVideoScripts } from "@/features/scripts/script-repository";
import { ScriptsClient } from "./scripts-client";

export const dynamic = "force-dynamic";

export default async function ScriptsPage() {
  const [productResult, analysisResult, scriptResult] = await Promise.all([
    listProducts(),
    listLatestProductAnalyses(),
    listVideoScripts()
  ]);

  return (
    <ModulePage title="脚本分镜生产" description="生成 30 / 60 / 90 秒原创脚本，并继续生成分镜、字幕、封面文案和拍摄清单。">
      <ScriptsClient
        initialProducts={productResult.products}
        initialAnalyses={analysisResult.analyses}
        initialScripts={scriptResult.scripts}
        initialDataSource={scriptResult.dataSource}
        initialWarning={scriptResult.warning ?? analysisResult.warning ?? productResult.warning}
      />
    </ModulePage>
  );
}
