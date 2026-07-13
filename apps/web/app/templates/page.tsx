import { ModulePage } from "@/components/module-page";
import { getTemplateLibraryOverview } from "@/features/templates/template-library-repository";
import { TemplatesClient } from "./templates-client";

export default async function TemplatesPage() {
  const result = await getTemplateLibraryOverview().catch((error) => {
    if (!(error instanceof Error && "status" in error && error.status === 401)) {
      console.error("[templates] Failed to load template library page", error);
    }
    return null;
  });

  return (
    <ModulePage title="类目模板与内容资产库" description="管理类目结构、常用卖点、人群、场景和品牌语气，作为 AI 生成的稳定输入。">
      <TemplatesClient
        initialTemplates={
          result?.templates ?? {
            categoryTemplates: [],
            sellingPoints: [],
            audiences: [],
            scenarios: [],
            brandVoices: []
          }
        }
        initialDataSource={result?.dataSource ?? "memory"}
        initialWarning={result?.warning}
      />
    </ModulePage>
  );
}
