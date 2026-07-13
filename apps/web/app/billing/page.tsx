import { Card } from "@content-growth/ui";
import { ModulePage, MetricGrid } from "@/components/module-page";
import { getBillingOverview } from "@/features/billing/billing-repository";
import { BillingClient } from "./billing-client";

export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const result = await getBillingOverview().catch((error) => ({
    billing: null,
    dataSource: "memory" as const,
    warning: error instanceof Error ? error.message : "套餐额度读取失败"
  }));

  const billing = result.billing;

  return (
    <ModulePage title="额度、套餐与订阅配置" description="按组织套餐控制商品分析、脚本生成、分镜素材、合规检查和素材包导出额度。">
      {billing ? (
        <>
          <MetricGrid
            items={[
              { label: "当前套餐", value: billing.currentPlan.name, note: formatPrice(billing.currentPlan.priceCents) },
              { label: "本月已用", value: String(billing.balances.reduce((sum, balance) => sum + balance.used, 0)), note: "全部计费动作合计" },
              { label: "本月剩余", value: String(billing.balances.reduce((sum, balance) => sum + balance.remaining, 0)), note: "按套餐额度计算" },
              { label: "用量记录", value: String(billing.recentUsage.length), note: "最近 20 条扣减流水" }
            ]}
          />
          <BillingClient
            initialBilling={billing}
            initialDataSource={result.dataSource}
            initialWarning={result.warning}
          />
        </>
      ) : (
        <Card>
          <div className="text-lg font-semibold">请先登录</div>
          <p className="mt-2 text-sm text-slate-500">{result.warning}</p>
        </Card>
      )}
    </ModulePage>
  );
}

function formatPrice(priceCents: number): string {
  return priceCents > 0 ? `¥${(priceCents / 100).toFixed(0)} / 月` : "联系销售";
}
