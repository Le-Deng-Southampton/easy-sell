import { Badge, Card } from "@content-growth/ui";
import { MetricGrid, ModulePage } from "@/components/module-page";
import { getGovernanceOverview, type GovernanceOverview } from "@/features/governance/governance-repository";

export const dynamic = "force-dynamic";

export default async function GovernancePage() {
  const overview = await getGovernanceOverview().catch((error: unknown) => fallbackOverview(error));
  const coverage = overview.metrics.recentRuns > 0
    ? Math.round((overview.metrics.protectedRuns / overview.metrics.recentRuns) * 100)
    : 0;

  return (
    <ModulePage
      title="AI 治理与闭环诊断"
      description="统一检查产品宪法、来源指纹、用户反馈通道和任务闭环，快速识别旧记录与断链任务。"
      status="Daemonkey Adaptation"
    >
      {overview.warning ? <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{overview.warning}</div> : null}
      <MetricGrid items={[
        { label: "治理覆盖率", value: `${coverage}%`, note: `${overview.metrics.protectedRuns}/${overview.metrics.recentRuns} 条近期生成记录` },
        { label: "闭环通过", value: String(overview.metrics.closurePassedRuns), note: "宪法、结构输出、追溯与反馈通道均通过" },
        { label: "来源引用", value: String(overview.metrics.sourceTraceRefs), note: "生成元数据与 SourceTrace 合计" },
        { label: "反馈事件", value: String(overview.metrics.feedbackEvents), note: `已闭合后台任务 ${overview.metrics.closedJobs} 个` }
      ]} />

      <div className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">产品宪法</h2>
            <Badge tone="success">运行时强制注入</Badge>
          </div>
          <div className="mt-4 whitespace-pre-line rounded-lg bg-slate-950 p-4 text-sm leading-6 text-slate-200">
            {overview.constitution}
          </div>
          <div className="mt-4 text-xs leading-5 text-slate-500">
            上游：Vaan21th/daemonkey-agent · {overview.upstream.commit.slice(0, 8)} · {overview.upstream.license}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">最近生成记录</h2>
            <Badge tone={overview.dataSource === "database" ? "success" : "warning"}>{overview.dataSource}</Badge>
          </div>
          <div className="mt-4 space-y-3">
            {overview.runs.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">暂无可诊断的数据库生成记录</div>
            ) : overview.runs.slice(0, 20).map((run) => (
              <div key={run.id} className="rounded-md border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium text-slate-800">{run.model}</div>
                  <Badge tone={run.closureStatus === "passed" ? "success" : run.closureStatus === "failed" ? "danger" : "warning"}>
                    {run.closureStatus}
                  </Badge>
                </div>
                <div className="mt-2 text-xs text-slate-500">
                  {new Date(run.createdAt).toLocaleString()} · 来源 {run.sourceCount} · 反馈通道 {run.feedbackChannel ?? "旧记录未记录"}
                </div>
                <div className="mt-1 break-all font-mono text-[11px] text-slate-400">
                  {run.fingerprint ? run.fingerprint.slice(0, 24) : "legacy record without provenance"}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </ModulePage>
  );
}

function fallbackOverview(error: unknown): GovernanceOverview {
  const message = error instanceof Error ? error.message : "治理诊断暂时不可用。";
  return {
    constitution: "治理配置读取失败。",
    constitutionMarker: "",
    upstream: {
      repository: "https://github.com/Vaan21th/daemonkey-agent",
      commit: "806ebe98ecb46a57dc383ba97cbb96de5a61bcb5",
      license: "AGPL-3.0-only",
      adaptedAt: "2026-07-19"
    },
    metrics: { recentRuns: 0, protectedRuns: 0, closurePassedRuns: 0, sourceTraceRefs: 0, feedbackEvents: 0, closedJobs: 0 },
    runs: [],
    dataSource: "runtime",
    warning: message
  };
}
