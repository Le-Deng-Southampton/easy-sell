import { Badge, Card } from "@content-growth/ui";
import { commercialModules, demoProducts, demoScripts } from "@/features/admin/mock-data";
import { MetricGrid, ModulePage } from "@/components/module-page";

export default function DashboardPage() {
  return (
    <ModulePage
      title="商用交付控制台"
      description="统一展示 Web SaaS、Electron 桌面入口、后台任务、额度套餐、Prompt 版本和素材包生产状态。"
      status="Commercial Delivery"
    >
      <MetricGrid
        items={[
          { label: "商品档案", value: String(demoProducts.length), note: "可进入分析和脚本生成" },
          { label: "脚本素材", value: String(demoScripts.length), note: "覆盖 30/60/90 秒结构" },
          { label: "本月额度", value: "68%", note: "分析、脚本、导出统一扣减" },
          { label: "队列任务", value: "12", note: "AI、导出、合规、视频任务" }
        ]}
      />

      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">核心业务闭环</h2>
            <Badge tone="success">Ready for modules</Badge>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {commercialModules.map((item) => (
              <div key={item} className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                {item}
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">交付入口</h2>
          <div className="mt-4 space-y-3 text-sm text-slate-600">
            <div className="rounded-md bg-blue-50 p-3 text-blue-900">Web SaaS 是核心系统，统一管理数据、Prompt、额度和任务。</div>
            <div className="rounded-md bg-slate-50 p-3">Electron 只加载云端 Web，不保存 AI Key，不连接数据库。</div>
            <div className="rounded-md bg-slate-50 p-3">企业私有化通过 Docker、PostgreSQL、Redis、对象存储部署。</div>
          </div>
        </Card>
      </div>
    </ModulePage>
  );
}
