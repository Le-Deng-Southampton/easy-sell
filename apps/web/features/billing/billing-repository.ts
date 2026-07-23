import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { Plan, Prisma, Subscription, UsageLedger } from "@prisma/client";
import { prisma } from "@content-growth/database";
import type {
  BillingActionType,
  BillingOverviewRecord,
  PlanRecord,
  QuotaBalanceRecord,
  SubscriptionRecord,
  UsageLedgerRecord
} from "@content-growth/types";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { BILLING_ACTION_LABELS, buildQuotaBalances, canConsumeQuota, isBillingActionType, mergeQuotaConfig } from "./quota-policy";
import {
  FREE_PLAN_FEATURES,
  FREE_PLAN_NAME,
  FREE_PLAN_QUOTAS,
  canSelectPlan,
  getDefaultPlanName,
  getProductEdition
} from "./edition-policy";

export type BillingDataSource = "database" | "memory";

export interface BillingOverviewResult {
  billing: BillingOverviewRecord;
  dataSource: BillingDataSource;
  warning?: string;
}

export interface QuotaConsumeResult {
  balance: QuotaBalanceRecord;
  ledger: UsageLedgerRecord;
  dataSource: BillingDataSource;
  warning?: string;
}

export class BillingInputError extends Error {
  status = 400;
}

export class BillingPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

export class BillingQuotaExceededError extends Error {
  status = 402;
  constructor(
    message: string,
    public actionType: BillingActionType,
    public limit: number,
    public used: number,
    public remaining: number
  ) {
    super(message);
  }
}

const MEMORY_WARNING = "数据库不可用，当前使用内存演示套餐和额度；重启开发服务后用量记录会丢失。";

type MemoryBillingState = {
  planIdByOrgId: Record<string, string>;
  usage: UsageLedgerRecord[];
};

const globalForBilling = globalThis as unknown as {
  billingMemoryState?: MemoryBillingState;
  billingDbWarningLogged?: boolean;
};

const DEFAULT_PLAN_DEFINITIONS: Array<Omit<PlanRecord, "id" | "createdAt">> = [
  {
    name: FREE_PLAN_NAME,
    priceCents: 0,
    quota: mergeQuotaConfig(FREE_PLAN_QUOTAS),
    features: FREE_PLAN_FEATURES,
    isActive: true
  },
  {
    name: "个人商家",
    priceCents: 19900,
    quota: mergeQuotaConfig({
      product_analysis: 50,
      script_generation: 100,
      shot_plan_generation: 100,
      compliance_check: 100,
      package_export: 20
    }),
    features: {
      teamSeats: 1,
      packageExport: true
    },
    isActive: true
  },
  {
    name: "团队套餐",
    priceCents: 69900,
    quota: mergeQuotaConfig({
      product_analysis: 200,
      script_generation: 500,
      shot_plan_generation: 500,
      compliance_check: 500,
      package_export: 200
    }),
    features: {
      teamSeats: 10,
      packageExport: true,
      batchGeneration: true
    },
    isActive: true
  },
  {
    name: "企业套餐",
    priceCents: 0,
    quota: mergeQuotaConfig({
      product_analysis: 1000,
      script_generation: 3000,
      shot_plan_generation: 3000,
      compliance_check: 3000,
      package_export: 1000
    }),
    features: {
      teamSeats: "custom",
      privatePrompt: true,
      privateDeployment: true,
      contactSales: true
    },
    isActive: true
  }
];

export async function getBillingOverview(): Promise<BillingOverviewResult> {
  const context = await requireCurrentAuthContext();
  const databaseResult = await tryDatabase(() => getDatabaseBillingOverview(context.organization.id, context.organization.name));
  if (databaseResult) {
    return { billing: databaseResult, dataSource: "database" };
  }

  return {
    billing: getMemoryBillingOverview(context.organization.id, context.organization.name),
    dataSource: "memory",
    warning: MEMORY_WARNING
  };
}

export async function changeCurrentSubscription(planId: string): Promise<BillingOverviewResult> {
  const context = await requireBillingManagePermission();
  const normalizedPlanId = normalizeRequiredString(planId, "套餐 ID");
  const databaseResult = await tryDatabase(() =>
    changeDatabaseSubscription(context.organization.id, context.organization.name, normalizedPlanId)
  );
  if (databaseResult) {
    return { billing: databaseResult, dataSource: "database" };
  }

  const plans = getMemoryPlans();
  const plan = plans.find((item) => item.id === normalizedPlanId && item.isActive);
  if (!plan) {
    throw new BillingInputError("套餐不存在或已停用");
  }
  assertPlanChangeAllowed(plan.name);
  getMemoryState().planIdByOrgId[context.organization.id] = normalizedPlanId;
  return {
    billing: getMemoryBillingOverview(context.organization.id, context.organization.name),
    dataSource: "memory",
    warning: MEMORY_WARNING
  };
}

export async function consumeQuota(
  actionType: BillingActionType,
  options: { quantity?: number; refId?: string | null } = {}
): Promise<QuotaConsumeResult> {
  const context = await requireCurrentAuthContext();
  const quantity = normalizeQuantity(options.quantity);
  const databaseResult = await tryDatabase(() =>
    consumeDatabaseQuota(context.organization.id, context.user.id, actionType, quantity, options.refId ?? null)
  );
  if (databaseResult) {
    return { ...databaseResult, dataSource: "database" };
  }

  const result = consumeMemoryQuota(context.organization.id, context.user.id, actionType, quantity, options.refId ?? null);
  return { ...result, dataSource: "memory", warning: MEMORY_WARNING };
}

async function getDatabaseBillingOverview(orgId: string, orgName: string): Promise<BillingOverviewRecord> {
  const plans = await ensureDefaultPlans();
  const { plan, subscription } = await ensureDatabaseSubscription(orgId, plans);
  const usageRows = await prisma.usageLedger.findMany({
    where: {
      orgId,
      createdAt: { gte: startOfMonth() }
    },
    orderBy: { createdAt: "desc" }
  });
  return {
    edition: getProductEdition(),
    organizationId: orgId,
    organizationName: orgName,
    currentPlan: mapDatabasePlan(plan),
    subscription: subscription ? mapDatabaseSubscription(subscription) : null,
    availablePlans: plans.map(mapDatabasePlan),
    balances: buildQuotaBalances(mergeQuotaConfig(plan.quotaJson), usageRows),
    recentUsage: usageRows.filter((row) => isBillingActionType(row.actionType)).slice(0, 20).map(mapDatabaseUsageLedger)
  };
}

async function changeDatabaseSubscription(orgId: string, orgName: string, planId: string): Promise<BillingOverviewRecord> {
  const plans = await ensureDefaultPlans();
  const plan = plans.find((item) => item.id === planId && item.isActive);
  if (!plan) {
    throw new BillingInputError("套餐不存在或已停用");
  }
  assertPlanChangeAllowed(plan.name);
  await prisma.$transaction([
    prisma.subscription.updateMany({ where: { orgId, status: "active" }, data: { status: "cancelled" } }),
    prisma.subscription.create({ data: { orgId, planId: plan.id, status: "active", period: "monthly" } }),
    prisma.organization.update({ where: { id: orgId }, data: { planId: plan.id } })
  ]);
  return getDatabaseBillingOverview(orgId, orgName);
}

async function consumeDatabaseQuota(
  orgId: string,
  userId: string,
  actionType: BillingActionType,
  quantity: number,
  refId: string | null
): Promise<Omit<QuotaConsumeResult, "dataSource" | "warning">> {
  const plans = await ensureDefaultPlans();
  const { plan } = await ensureDatabaseSubscription(orgId, plans);
  const used = await prisma.usageLedger
    .aggregate({
      where: {
        orgId,
        actionType,
        createdAt: { gte: startOfMonth() }
      },
      _sum: { quantity: true }
    })
    .then((result) => result._sum.quantity ?? 0);
  const quotas = mergeQuotaConfig(plan.quotaJson);
  const decision = canConsumeQuota(quotas, actionType, quantity, used);
  if (!decision.allowed) {
    throw quotaExceeded(decision.actionType, decision.limit, decision.used, decision.remaining);
  }

  const ledger = await prisma.usageLedger.create({
    data: {
      orgId,
      userId,
      actionType,
      quantity,
      refId
    }
  });
  const balance = buildQuotaBalances(quotas, [{ actionType, quantity: used + quantity }]).find((item) => item.actionType === actionType);
  if (!balance) {
    throw new BillingInputError("无法读取额度余额");
  }
  return { balance, ledger: mapDatabaseUsageLedger(ledger) };
}

async function ensureDefaultPlans(): Promise<Plan[]> {
  const existing = await prisma.plan.findMany({
    where: { isActive: true },
    orderBy: { priceCents: "asc" }
  });
  const createdPlans: Plan[] = [];
  for (const definition of DEFAULT_PLAN_DEFINITIONS) {
    const existingPlan = existing.find((plan) => plan.name === definition.name);
    if (existingPlan) {
      createdPlans.push(existingPlan);
      continue;
    }
    const created = await prisma.plan.create({
      data: {
        name: definition.name,
        priceCents: definition.priceCents,
        quotaJson: toInputJson(definition.quota),
        featuresJson: toInputJson(definition.features),
        isActive: true
      }
    });
    createdPlans.push(created);
  }
  return [...existing, ...createdPlans.filter((plan) => !existing.some((item) => item.id === plan.id))].sort((left, right) => left.priceCents - right.priceCents);
}

async function ensureDatabaseSubscription(orgId: string, plans: Plan[]): Promise<{ plan: Plan; subscription: Subscription | null }> {
  const activeSubscription = await prisma.subscription.findFirst({
    where: { orgId, status: "active" },
    orderBy: { createdAt: "desc" }
  });
  if (activeSubscription) {
    const plan = plans.find((item) => item.id === activeSubscription.planId);
    if (plan) {
      return { plan, subscription: activeSubscription };
    }
  }

  const organization = await prisma.organization.findUnique({ where: { id: orgId } });
  const organizationPlan = organization?.planId ? plans.find((plan) => plan.id === organization.planId) : null;
  const fallbackPlan = organizationPlan ?? plans.find((plan) => plan.name === getDefaultPlanName()) ?? plans[0];
  if (!fallbackPlan) {
    throw new BillingInputError("没有可用套餐");
  }
  const subscription = await prisma.subscription.create({
    data: {
      orgId,
      planId: fallbackPlan.id,
      status: "active",
      period: "monthly"
    }
  });
  await prisma.organization.update({ where: { id: orgId }, data: { planId: fallbackPlan.id } });
  return { plan: fallbackPlan, subscription };
}

function getMemoryBillingOverview(orgId: string, orgName: string): BillingOverviewRecord {
  const plans = getMemoryPlans();
  const planId = getMemoryState().planIdByOrgId[orgId] ?? plans.find((plan) => plan.name === getDefaultPlanName())?.id ?? plans[0].id;
  getMemoryState().planIdByOrgId[orgId] = planId;
  const currentPlan = plans.find((plan) => plan.id === planId) ?? plans[0];
  const usage = getMemoryState().usage.filter((row) => row.orgId === orgId && new Date(row.createdAt) >= startOfMonth());
  return {
    edition: getProductEdition(),
    organizationId: orgId,
    organizationName: orgName,
    currentPlan,
    subscription: {
      id: `memory_subscription_${orgId}`,
      orgId,
      planId: currentPlan.id,
      status: "active",
      period: "monthly",
      createdAt: new Date(0).toISOString()
    },
    availablePlans: plans,
    balances: buildQuotaBalances(currentPlan.quota, usage),
    recentUsage: usage.slice(0, 20)
  };
}

function consumeMemoryQuota(
  orgId: string,
  userId: string,
  actionType: BillingActionType,
  quantity: number,
  refId: string | null
): Omit<QuotaConsumeResult, "dataSource" | "warning"> {
  const overview = getMemoryBillingOverview(orgId, orgId);
  const used = overview.balances.find((balance) => balance.actionType === actionType)?.used ?? 0;
  const decision = canConsumeQuota(overview.currentPlan.quota, actionType, quantity, used);
  if (!decision.allowed) {
    throw quotaExceeded(decision.actionType, decision.limit, decision.used, decision.remaining);
  }
  const ledger: UsageLedgerRecord = {
    id: `usage_${randomUUID()}`,
    orgId,
    userId,
    actionType,
    label: BILLING_ACTION_LABELS[actionType],
    quantity,
    refId,
    createdAt: new Date().toISOString()
  };
  getMemoryState().usage = [ledger, ...getMemoryState().usage];
  const balance = buildQuotaBalances(overview.currentPlan.quota, [
    { actionType, quantity: used + quantity }
  ]).find((item) => item.actionType === actionType);
  if (!balance) {
    throw new BillingInputError("无法读取额度余额");
  }
  return { balance, ledger };
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }

  try {
    return await operation();
  } catch (error) {
    if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForBilling.billingDbWarningLogged) {
      console.warn("[billing] Falling back to memory store because database access failed.", error);
      globalForBilling.billingDbWarningLogged = true;
    }
    return null;
  }
}

async function requireBillingManagePermission() {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new BillingPermissionError("请先登录", 401);
  }
  if (!context.member.permissions.includes("billing:manage")) {
    throw new BillingPermissionError("当前角色没有套餐配置权限");
  }
  return context;
}

function quotaExceeded(actionType: BillingActionType, limit: number, used: number, remaining: number): BillingQuotaExceededError {
  return new BillingQuotaExceededError(`${BILLING_ACTION_LABELS[actionType]}额度不足`, actionType, limit, used, remaining);
}

function assertPlanChangeAllowed(planName: string): void {
  if (!canSelectPlan(planName)) {
    throw new BillingPermissionError("免费版保留完整功能入口，但不能直接切换到付费套餐；请在正式云端版本中完成升级。");
  }
}

function mapDatabasePlan(plan: Plan): PlanRecord {
  return {
    id: plan.id,
    name: plan.name,
    priceCents: plan.priceCents,
    quota: mergeQuotaConfig(plan.quotaJson),
    features: readJsonRecord(plan.featuresJson),
    isActive: plan.isActive,
    createdAt: plan.createdAt.toISOString()
  };
}

function mapDatabaseSubscription(subscription: Subscription): SubscriptionRecord {
  return {
    id: subscription.id,
    orgId: subscription.orgId,
    planId: subscription.planId,
    status: subscription.status,
    period: subscription.period,
    createdAt: subscription.createdAt.toISOString()
  };
}

function mapDatabaseUsageLedger(row: UsageLedger): UsageLedgerRecord {
  const actionType = isBillingActionType(row.actionType) ? row.actionType : "product_analysis";
  return {
    id: row.id,
    orgId: row.orgId,
    userId: row.userId,
    actionType,
    label: BILLING_ACTION_LABELS[actionType],
    quantity: row.quantity,
    refId: row.refId,
    createdAt: row.createdAt.toISOString()
  };
}

function getMemoryPlans(): PlanRecord[] {
  return DEFAULT_PLAN_DEFINITIONS.map((plan, index) => ({
    ...plan,
    id: `memory_plan_${index + 1}`,
    createdAt: new Date(0).toISOString()
  }));
}

function getMemoryState(): MemoryBillingState {
  if (!globalForBilling.billingMemoryState) {
    globalForBilling.billingMemoryState = {
      planIdByOrgId: {},
      usage: []
    };
  }
  return globalForBilling.billingMemoryState;
}

function normalizeRequiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new BillingInputError(`${label}不能为空`);
  }
  return value.trim();
}

function normalizeQuantity(value: unknown): number {
  const quantity = Number(value ?? 1);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new BillingInputError("扣减数量必须大于 0");
  }
  return Math.floor(quantity);
}

function readJsonRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function startOfMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}
