import type { BillingActionType, QuotaBalanceRecord } from "@content-growth/types";

export const BILLING_ACTION_LABELS: Record<BillingActionType, string> = {
  product_analysis: "Product analysis",
  competitor_breakdown: "Competitor breakdown",
  script_generation: "Script generation",
  shot_plan_generation: "Shot plan assets",
  compliance_check: "Compliance check",
  package_export: "Package export",
  rewrite_generation: "Rewrite generation",
  batch_generation: "Batch generation",
  platform_rewrite: "Platform rewrite",
  video_generation: "Video generation",
  digital_human_generation: "Digital human",
  auto_editing: "Auto editing"
};

export const DEFAULT_QUOTAS: Record<BillingActionType, number> = {
  product_analysis: 100,
  competitor_breakdown: 100,
  script_generation: 300,
  shot_plan_generation: 300,
  compliance_check: 300,
  package_export: 100,
  rewrite_generation: 100,
  batch_generation: 50,
  platform_rewrite: 100,
  video_generation: 30,
  digital_human_generation: 20,
  auto_editing: 30
};

export interface UsageQuantityRow {
  actionType: string;
  quantity: number;
}

export interface QuotaDecision {
  allowed: boolean;
  actionType: BillingActionType;
  limit: number;
  used: number;
  quantity: number;
  remaining: number;
}

const BILLING_ACTIONS = Object.keys(DEFAULT_QUOTAS) as BillingActionType[];

export function mergeQuotaConfig(value: unknown): Record<BillingActionType, number> {
  const source = typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return BILLING_ACTIONS.reduce(
    (quotas, actionType) => ({
      ...quotas,
      [actionType]: normalizeQuotaValue(source[actionType], DEFAULT_QUOTAS[actionType])
    }),
    {} as Record<BillingActionType, number>
  );
}

export function canConsumeQuota(
  quotas: Record<BillingActionType, number>,
  actionType: BillingActionType,
  quantity: number,
  used: number
): QuotaDecision {
  const normalizedQuantity = Math.max(1, Math.floor(quantity));
  const limit = quotas[actionType];
  const remainingBefore = Math.max(limit - used, 0);
  const allowed = used + normalizedQuantity <= limit;
  return {
    allowed,
    actionType,
    limit,
    used,
    quantity: normalizedQuantity,
    remaining: allowed ? remainingBefore - normalizedQuantity : remainingBefore
  };
}

export function buildQuotaBalances(quotas: Record<BillingActionType, number>, ledgerRows: UsageQuantityRow[]): QuotaBalanceRecord[] {
  return BILLING_ACTIONS.map((actionType) => {
    const used = ledgerRows
      .filter((row) => row.actionType === actionType)
      .reduce((sum, row) => sum + Math.max(0, Math.floor(row.quantity)), 0);
    const limit = quotas[actionType];
    return {
      actionType,
      label: BILLING_ACTION_LABELS[actionType],
      limit,
      used,
      remaining: Math.max(limit - used, 0)
    };
  });
}

export function isBillingActionType(value: string): value is BillingActionType {
  return BILLING_ACTIONS.includes(value as BillingActionType);
}

function normalizeQuotaValue(value: unknown, fallback: number): number {
  const quota = Number(value);
  if (!Number.isFinite(quota) || quota < 0) {
    return fallback;
  }
  return Math.floor(quota);
}
