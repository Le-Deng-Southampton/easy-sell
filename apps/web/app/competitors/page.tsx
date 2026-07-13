import { ModulePage } from "@/components/module-page";
import { listCompetitorReferences } from "@/features/competitors/competitor-repository";
import { listProducts } from "@/features/products/product-repository";
import { CompetitorsClient } from "./competitors-client";

export const dynamic = "force-dynamic";

export default async function CompetitorsPage() {
  const [productResult, competitorResult] = await Promise.all([listProducts(), listCompetitorReferences()]);

  return (
    <ModulePage
      title="竞品参考内容录入"
      description="只处理用户主动提供的公开参考内容，系统进行结构化拆解，不批量抓取平台数据。"
      status="Compliance-first"
    >
      <CompetitorsClient
        initialProducts={productResult.products}
        initialReferences={competitorResult.references}
        initialDataSource={competitorResult.dataSource}
        initialWarning={competitorResult.warning ?? productResult.warning}
      />
    </ModulePage>
  );
}
