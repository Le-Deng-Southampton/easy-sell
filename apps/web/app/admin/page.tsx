import { Card } from "@content-growth/ui";
import { ModulePage, MetricGrid } from "@/components/module-page";
import { getAdminOverview } from "@/features/admin/admin-management-repository";
import { listGenerationRuns, listPromptTemplates } from "@/features/admin/prompt-admin-repository";
import { AdminClient } from "./admin-client";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [adminResult, promptResult, generationResult] = await Promise.all([
    getAdminOverview().catch((error) => ({
      overview: null,
      dataSource: "memory" as const,
      warning: error instanceof Error ? error.message : "后台概览读取失败"
    })),
    listPromptTemplates(),
    listGenerationRuns(20).catch((error) => ({
      runs: [],
      summary: {
        totalRuns: 0,
        succeededRuns: 0,
        failedRuns: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalCostCents: 0
      },
      dataSource: "memory" as const,
      warning: error instanceof Error ? error.message : "生成记录读取失败"
    }))
  ]);

  const overview = adminResult.overview;

  return (
    <ModulePage title="管理后台" description="管理用户、组织、套餐、Prompt、生成记录、功能开关、系统设置和审计日志。" status="Admin">
      {overview ? (
        <>
          <MetricGrid
            items={[
              { label: "用户", value: String(overview.metrics.users), note: `${overview.metrics.activeUsers} 个 active` },
              { label: "组织", value: String(overview.metrics.organizations), note: `${overview.metrics.activeOrganizations} 个 active` },
              { label: "功能开关", value: String(overview.metrics.enabledFeatureFlags), note: "已启用数量" },
              { label: "审计日志", value: String(overview.metrics.adminLogs), note: "最近后台操作" }
            ]}
          />
          <AdminClient
            initialOverview={overview}
            initialAdminDataSource={adminResult.dataSource}
            initialPrompts={promptResult.prompts}
            initialRuns={generationResult.runs}
            initialSummary={generationResult.summary}
            initialPromptDataSource={promptResult.dataSource}
            initialRunDataSource={generationResult.dataSource}
            initialWarning={adminResult.warning ?? promptResult.warning ?? generationResult.warning}
          />
        </>
      ) : (
        <Card>
          <div className="text-lg font-semibold">需要后台管理权限</div>
          <p className="mt-2 text-sm text-slate-500">{adminResult.warning}</p>
        </Card>
      )}
    </ModulePage>
  );
}
