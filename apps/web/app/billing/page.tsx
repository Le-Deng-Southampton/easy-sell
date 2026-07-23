import { Card } from "@content-growth/ui";
import type { BillingOverviewRecord } from "@content-growth/types";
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
    <ModulePage
      title="额度、套餐与订阅配置"
      description="免费套餐保留与原版一致的内容能力和云端访问，仅按月额度区分使用规模。"
    >
      {billing ? (
        <>
          <MetricGrid
            items={[
              { label: "当前套餐", value: billing.currentPlan.name, note: formatPlanPrice(billing.currentPlan) },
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

function formatPlanPrice(plan: BillingOverviewRecord["currentPlan"]): string {
  if (plan.priceCents > 0) {
    return `¥${(plan.priceCents / 100).toFixed(0)} / 月`;
  }
  return plan.features.contactSales ? "联系销售" : "永久免费";
}
