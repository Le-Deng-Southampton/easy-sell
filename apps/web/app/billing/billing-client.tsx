"use client";

import { useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type { BillingOverviewRecord } from "@content-growth/types";
import type { BillingDataSource } from "@/features/billing/billing-repository";

type BillingResponse = {
  billing?: BillingOverviewRecord;
  dataSource?: BillingDataSource;
  warning?: string;
  error?: string;
};

export function BillingClient({
  initialBilling,
  initialDataSource,
  initialWarning
}: {
  initialBilling: BillingOverviewRecord;
  initialDataSource: BillingDataSource;
  initialWarning?: string;
}) {
  const [billing, setBilling] = useState(initialBilling);
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [changingPlanId, setChangingPlanId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function refreshBilling() {
    setIsRefreshing(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/billing", { cache: "no-store" });
      const payload = (await response.json()) as BillingResponse;
      if (!response.ok || !payload.billing) {
        throw new Error(payload.error ?? "套餐额度读取失败");
      }
      setBilling(payload.billing);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("套餐额度已刷新");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "套餐额度读取失败");
    } finally {
      setIsRefreshing(false);
    }
  }

  async function changePlan(planId: string) {
    setChangingPlanId(planId);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/billing/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId })
      });
      const payload = (await response.json()) as BillingResponse;
      if (!response.ok || !payload.billing) {
        throw new Error(payload.error ?? "套餐切换失败");
      }
      setBilling(payload.billing);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("套餐配置已更新");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "套餐切换失败");
    } finally {
      setChangingPlanId(null);
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">当前额度</h2>
            <p className="mt-1 text-sm text-slate-500">{billing.organizationName} / {billing.currentPlan.name}</p>
          </div>
          <div className="flex gap-2">
            <Badge tone={dataSource === "database" ? "success" : "warning"}>{dataSource}</Badge>
            <Button variant="secondary" onClick={refreshBilling} disabled={isRefreshing}>
              {isRefreshing ? "刷新中" : "刷新"}
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          {billing.balances.map((balance) => {
            const percent = balance.limit > 0 ? Math.min((balance.used / balance.limit) * 100, 100) : 0;
            const tone = balance.remaining <= 0 ? "danger" : balance.remaining <= Math.max(1, balance.limit * 0.15) ? "warning" : "success";
            return (
              <div key={balance.actionType} className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold">{balance.label}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      已用 {balance.used} / {balance.limit}，剩余 {balance.remaining}
                    </div>
                  </div>
                  <Badge tone={tone}>{balance.remaining > 0 ? "available" : "exhausted"}</Badge>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-blue-600" style={{ width: `${percent}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        {warning ? <div className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
        {message ? <div className="mt-4 rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
        {error ? <div className="mt-4 rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}
      </Card>

      <div className="space-y-5">
        <Card>
          <h2 className="text-lg font-semibold">套餐配置</h2>
          <div className="mt-4 grid gap-3">
            {billing.availablePlans.map((plan) => {
              const isCurrent = plan.id === billing.currentPlan.id;
              return (
                <div key={plan.id} className={`rounded-lg border p-4 ${isCurrent ? "border-blue-300 bg-blue-50" : "border-slate-200 bg-white"}`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="font-semibold">{plan.name}</div>
                        {isCurrent ? <Badge tone="success">current</Badge> : null}
                      </div>
                      <div className="mt-1 text-xl font-bold">{formatPlanPrice(plan)}</div>
                      <div className="mt-2 text-xs text-slate-500">{formatPlanFeatures(plan.features)}</div>
                    </div>
                    <Button
                      variant={isCurrent ? "secondary" : "primary"}
                      onClick={() => changePlan(plan.id)}
                      disabled={isCurrent || changingPlanId === plan.id || billing.edition === "free"}
                    >
                      {changingPlanId === plan.id
                        ? "配置中"
                        : isCurrent
                          ? "已启用"
                          : billing.edition === "free"
                            ? "正式版可升级"
                            : "配置套餐"}
                    </Button>
                  </div>
                  <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                    {Object.entries(plan.quota).map(([actionType, value]) => (
                      <div key={actionType} className="rounded-md bg-white/80 px-2 py-1">
                        {actionType}: {value}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">最近用量</h2>
          <div className="mt-4 space-y-2">
            {billing.recentUsage.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">暂无扣减记录</div>
            ) : (
              billing.recentUsage.map((usage) => (
                <div key={usage.id} className="flex flex-col gap-2 rounded-lg bg-slate-50 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="font-medium">{usage.label}</div>
                    <div className="mt-1 text-xs text-slate-500">{formatDate(usage.createdAt)} / ref {usage.refId ?? "-"}</div>
                  </div>
                  <Badge tone="info">-{usage.quantity}</Badge>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function formatPlanPrice(plan: BillingOverviewRecord["currentPlan"]): string {
  if (plan.priceCents > 0) {
    return `¥${(plan.priceCents / 100).toFixed(0)} / 月`;
  }
  return plan.features.contactSales ? "联系销售" : "永久免费";
}

function formatPlanFeatures(features: Record<string, unknown>): string {
  const entries = Object.entries(features);
  if (entries.length === 0) {
    return "基础功能";
  }
  const featureLabels: Record<string, string> = {
    cloudAccess: "云端访问",
    teamSeats: "成员席位",
    packageExport: "素材包导出",
    batchGeneration: "批量生成",
    platformRewrite: "平台改写",
    videoProvider: "视频任务",
    digitalHuman: "数字人",
    autoEditing: "自动剪辑",
    privatePrompt: "私有 Prompt",
    privateDeployment: "私有化部署"
  };
  return entries
    .filter(([key]) => key !== "contactSales")
    .map(([key, value]) => `${featureLabels[key] ?? key}: ${value === true ? "支持" : String(value)}`)
    .join(" / ");
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}
