import { ModulePage } from "@/components/module-page";
import { listAssetPackages } from "@/features/packages/package-repository";
import { listVideoScripts } from "@/features/scripts/script-repository";
import { PackagesClient } from "./packages-client";

export const dynamic = "force-dynamic";

export default async function PackagesPage() {
  const [scriptResult, packageResult] = await Promise.all([listVideoScripts(), listAssetPackages()]);

  return (
    <ModulePage title="素材包保存与导出" description="把商品分析、内容角度、脚本、分镜、字幕、封面、拍摄清单和检查结果固化为可导出的交付包。">
      <PackagesClient
        initialScripts={scriptResult.scripts}
        initialPackages={packageResult.packages}
        initialDataSource={packageResult.dataSource}
        initialWarning={packageResult.warning ?? scriptResult.warning}
      />
    </ModulePage>
  );
}
