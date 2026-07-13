import { ModulePage } from "@/components/module-page";
import { listBatchGenerations, type BatchGenerationListResult } from "@/features/batch/batch-generation-repository";
import { listProducts } from "@/features/products/product-repository";
import { BatchGenerationClient } from "./batch-generation-client";

export const dynamic = "force-dynamic";

export default async function BatchGenerationPage() {
  const productResult = await listProducts();
  const batchResult = await listBatchGenerations().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Batch generation history is unavailable.";
    const fallback: BatchGenerationListResult = {
      batches: [],
      dataSource: productResult.dataSource,
      warning: message
    };
    return fallback;
  });

  return (
    <ModulePage
      title="批量脚本生成"
      description="一次生成多个内容方向，并联动脚本草稿、分镜素材任务和批量任务记录。"
    >
      <BatchGenerationClient
        initialProducts={productResult.products}
        initialBatches={batchResult.batches}
        initialDataSource={batchResult.dataSource}
        initialWarning={batchResult.warning ?? productResult.warning}
      />
    </ModulePage>
  );
}
