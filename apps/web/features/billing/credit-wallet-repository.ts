import { randomUUID, timingSafeEqual } from "node:crypto";
import type { PaymentOrder, Prisma, UsageLedger } from "@prisma/client";
import { prisma } from "@content-growth/database";
import type {
  CreditOrderRecord,
  CreditPackId,
  CreditTransactionRecord,
  CreditWalletRecord
} from "@content-growth/types";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import {
  CREDIT_PACKS,
  CREDIT_PURCHASE_ACTION,
  SMART_CREATION_RESERVATION_ACTION,
  SMART_CREATION_USAGE_ACTION,
  STARTER_SMART_CREATION_CREDITS,
  calculateCreditBalance,
  creditPackProvider,
  getCreditPack,
  packIdFromProvider
} from "./credit-policy";

export type CreditDataSource = "database" | "memory";

export interface CreditWalletResult {
  wallet: CreditWalletRecord;
  dataSource: CreditDataSource;
  warning?: string;
}

export interface CreditOrderResult {
  order: CreditOrderRecord;
  dataSource: CreditDataSource;
  warning?: string;
}

export class CreditInputError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export class CreditBalanceError extends Error {
  readonly status = 402;
  constructor(
    message: string,
    public remainingCredits: number
  ) {
    super(message);
  }
}

export class CreditWebhookError extends Error {
  constructor(message: string, public status = 401) {
    super(message);
  }
}

type MemoryCreditState = {
  usage: Array<{
    id: string;
    orgId: string;
    userId: string | null;
    actionType: string;
    quantity: number;
    refId: string | null;
    createdAt: string;
  }>;
  orders: CreditOrderRecord[];
};

const MEMORY_WARNING = "当前为本地演示余额：重启应用后次数和订单会重置，不能用于正式收款。";

const globalForCredits = globalThis as unknown as {
  creditMemoryState?: MemoryCreditState;
  creditDbWarningLogged?: boolean;
};

export async function getCreditWallet(): Promise<CreditWalletResult> {
  const context = await requireCurrentAuthContext();
  const databaseResult = await tryDatabase(() =>
    getDatabaseWallet(context.organization.id, context.organization.name)
  );
  if (databaseResult) {
    return { wallet: databaseResult, dataSource: "database" };
  }
  return {
    wallet: getMemoryWallet(context.organization.id, context.organization.name),
    dataSource: "memory",
    warning: MEMORY_WARNING
  };
}

export async function assertSmartCreationCreditAvailable(): Promise<void> {
  const result = await getCreditWallet();
  if (result.wallet.remainingCredits <= 0) {
    throw new CreditBalanceError("智能创作次数不足，请先购买次数。", 0);
  }
}

export async function reserveSmartCreationCredit(refId: string): Promise<void> {
  const context = await requireCurrentAuthContext();
  const normalizedRefId = normalizeRefId(refId);
  const databaseResult = await tryDatabase(() =>
    reserveDatabaseCredit(context.organization.id, context.user.id, normalizedRefId)
  );
  if (databaseResult) return;
  reserveMemoryCredit(context.organization.id, context.user.id, normalizedRefId);
}

export async function commitSmartCreationCredit(refId: string): Promise<void> {
  const context = await requireCurrentAuthContext();
  const normalizedRefId = normalizeRefId(refId);
  const databaseResult = await tryDatabase(() =>
    commitDatabaseCredit(context.organization.id, normalizedRefId)
  );
  if (databaseResult) return;
  commitMemoryCredit(context.organization.id, normalizedRefId);
}

export async function releaseSmartCreationCredit(refId: string): Promise<void> {
  const context = await requireCurrentAuthContext();
  const normalizedRefId = normalizeRefId(refId);
  const databaseResult = await tryDatabase(() =>
    releaseDatabaseCredit(context.organization.id, normalizedRefId)
  );
  if (databaseResult) return;
  releaseMemoryCredit(context.organization.id, normalizedRefId);
}

export async function createCreditPackOrder(packId: unknown): Promise<CreditOrderResult> {
  const context = await requireCurrentAuthContext();
  if (!context.member.permissions.includes("billing:manage")) {
    throw new CreditInputError("当前账号没有购买次数权限。", 403);
  }
  const pack = getCreditPack(packId);
  if (!pack) throw new CreditInputError("请选择有效的次数包。");

  const databaseResult = await tryDatabase(async () => {
    const order = await prisma.paymentOrder.create({
      data: {
        orgId: context.organization.id,
        amount: pack.priceCents,
        status: "pending",
        provider: creditPackProvider(pack.id)
      }
    });
    return mapDatabaseOrder(order, pack.id);
  });
  if (databaseResult) {
    return { order: databaseResult, dataSource: "database" };
  }

  const order: CreditOrderRecord = {
    id: `credit_order_${randomUUID()}`,
    organizationId: context.organization.id,
    packId: pack.id,
    credits: pack.credits,
    amountCents: pack.priceCents,
    status: "pending",
    provider: creditPackProvider(pack.id),
    createdAt: new Date().toISOString()
  };
  getMemoryState().orders.unshift(order);
  return { order, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function confirmCreditPackOrder(input: {
  orderId?: unknown;
  webhookSecret?: string | null;
}): Promise<CreditOrderResult> {
  assertWebhookSecret(input.webhookSecret);
  const orderId = normalizeRefId(input.orderId);
  if (!process.env.DATABASE_URL) {
    throw new CreditInputError("正式支付确认必须使用数据库。", 503);
  }

  const order = await prisma.$transaction(
    async (tx) => {
      const current = await tx.paymentOrder.findUnique({ where: { id: orderId } });
      if (!current) throw new CreditInputError("次数包订单不存在。", 404);
      const packId = packIdFromProvider(current.provider);
      const pack = packId ? getCreditPack(packId) : null;
      if (!pack || current.amount !== pack.priceCents) {
        throw new CreditInputError("订单金额或次数包配置不匹配。", 409);
      }
      if (current.status === "cancelled") {
        throw new CreditInputError("订单已取消。", 409);
      }
      const existingGrant = await tx.usageLedger.findFirst({
        where: { orgId: current.orgId, actionType: CREDIT_PURCHASE_ACTION, refId: current.id }
      });
      if (!existingGrant) {
        await tx.usageLedger.create({
          data: {
            orgId: current.orgId,
            actionType: CREDIT_PURCHASE_ACTION,
            quantity: pack.credits,
            refId: current.id
          }
        });
      }
      return current.status === "paid"
        ? current
        : tx.paymentOrder.update({ where: { id: current.id }, data: { status: "paid" } });
    },
    { isolationLevel: "Serializable" }
  );
  const packId = packIdFromProvider(order.provider);
  if (!packId) throw new CreditInputError("订单次数包无法识别。", 409);
  return { order: mapDatabaseOrder(order, packId), dataSource: "database" };
}

async function getDatabaseWallet(orgId: string, orgName: string): Promise<CreditWalletRecord> {
  const [purchased, used, reserved, recentRows] = await Promise.all([
    aggregateUsage(orgId, CREDIT_PURCHASE_ACTION),
    aggregateUsage(orgId, SMART_CREATION_USAGE_ACTION),
    aggregateUsage(orgId, SMART_CREATION_RESERVATION_ACTION),
    prisma.usageLedger.findMany({
      where: {
        orgId,
        actionType: { in: [CREDIT_PURCHASE_ACTION, SMART_CREATION_USAGE_ACTION] }
      },
      orderBy: { createdAt: "desc" },
      take: 20
    })
  ]);
  const balance = calculateCreditBalance({
    purchasedCredits: purchased,
    usedCredits: used,
    reservedCredits: reserved
  });
  return {
    organizationId: orgId,
    organizationName: orgName,
    ...balance,
    packs: [...CREDIT_PACKS],
    recentTransactions: [
      ...recentRows.map(mapDatabaseTransaction),
      starterTransaction()
    ].sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, 20)
  };
}

async function aggregateUsage(orgId: string, actionType: string): Promise<number> {
  return prisma.usageLedger
    .aggregate({ where: { orgId, actionType }, _sum: { quantity: true } })
    .then((result) => result._sum.quantity ?? 0);
}

async function reserveDatabaseCredit(orgId: string, userId: string, refId: string): Promise<true> {
  await prisma.$transaction(
    async (tx) => {
      const existing = await tx.usageLedger.findFirst({
        where: {
          orgId,
          refId,
          actionType: { in: [SMART_CREATION_USAGE_ACTION, SMART_CREATION_RESERVATION_ACTION] }
        }
      });
      if (existing) return;

      const [purchased, used, reserved] = await Promise.all([
        aggregateTransactionUsage(tx, orgId, CREDIT_PURCHASE_ACTION),
        aggregateTransactionUsage(tx, orgId, SMART_CREATION_USAGE_ACTION),
        aggregateTransactionUsage(tx, orgId, SMART_CREATION_RESERVATION_ACTION)
      ]);
      const balance = calculateCreditBalance({
        purchasedCredits: purchased,
        usedCredits: used,
        reservedCredits: reserved
      });
      if (balance.remainingCredits <= 0) {
        throw new CreditBalanceError("智能创作次数不足，请先购买次数。", 0);
      }
      await tx.usageLedger.create({
        data: {
          orgId,
          userId,
          actionType: SMART_CREATION_RESERVATION_ACTION,
          quantity: 1,
          refId
        }
      });
    },
    { isolationLevel: "Serializable" }
  );
  return true;
}

async function aggregateTransactionUsage(
  tx: Prisma.TransactionClient,
  orgId: string,
  actionType: string
): Promise<number> {
  return tx.usageLedger
    .aggregate({ where: { orgId, actionType }, _sum: { quantity: true } })
    .then((result) => result._sum.quantity ?? 0);
}

async function commitDatabaseCredit(orgId: string, refId: string): Promise<true> {
  const consumed = await prisma.usageLedger.findFirst({
    where: { orgId, refId, actionType: SMART_CREATION_USAGE_ACTION }
  });
  if (consumed) return true;
  const result = await prisma.usageLedger.updateMany({
    where: { orgId, refId, actionType: SMART_CREATION_RESERVATION_ACTION },
    data: { actionType: SMART_CREATION_USAGE_ACTION }
  });
  if (result.count === 0) throw new CreditInputError("找不到待结算的智能创作次数。", 409);
  return true;
}

async function releaseDatabaseCredit(orgId: string, refId: string): Promise<true> {
  await prisma.usageLedger.deleteMany({
    where: { orgId, refId, actionType: SMART_CREATION_RESERVATION_ACTION }
  });
  return true;
}

function getMemoryWallet(orgId: string, orgName: string): CreditWalletRecord {
  const usage = getMemoryState().usage.filter((row) => row.orgId === orgId);
  const purchased = sumMemoryUsage(usage, CREDIT_PURCHASE_ACTION);
  const used = sumMemoryUsage(usage, SMART_CREATION_USAGE_ACTION);
  const reserved = sumMemoryUsage(usage, SMART_CREATION_RESERVATION_ACTION);
  const balance = calculateCreditBalance({
    purchasedCredits: purchased,
    usedCredits: used,
    reservedCredits: reserved
  });
  return {
    organizationId: orgId,
    organizationName: orgName,
    ...balance,
    packs: [...CREDIT_PACKS],
    recentTransactions: [
      ...usage
        .filter((row) => [CREDIT_PURCHASE_ACTION, SMART_CREATION_USAGE_ACTION].includes(row.actionType))
        .map(mapMemoryTransaction),
      starterTransaction()
    ].sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, 20)
  };
}

function reserveMemoryCredit(orgId: string, userId: string, refId: string): void {
  const state = getMemoryState();
  const existing = state.usage.find(
    (row) =>
      row.orgId === orgId &&
      row.refId === refId &&
      [SMART_CREATION_USAGE_ACTION, SMART_CREATION_RESERVATION_ACTION].includes(row.actionType)
  );
  if (existing) return;
  const wallet = getMemoryWallet(orgId, orgId);
  if (wallet.remainingCredits <= 0) {
    throw new CreditBalanceError("智能创作次数不足，请先购买次数。", 0);
  }
  state.usage.unshift({
    id: `credit_usage_${randomUUID()}`,
    orgId,
    userId,
    actionType: SMART_CREATION_RESERVATION_ACTION,
    quantity: 1,
    refId,
    createdAt: new Date().toISOString()
  });
}

function commitMemoryCredit(orgId: string, refId: string): void {
  const row = getMemoryState().usage.find(
    (item) => item.orgId === orgId && item.refId === refId && item.actionType === SMART_CREATION_RESERVATION_ACTION
  );
  if (row) {
    row.actionType = SMART_CREATION_USAGE_ACTION;
    return;
  }
  const consumed = getMemoryState().usage.some(
    (item) => item.orgId === orgId && item.refId === refId && item.actionType === SMART_CREATION_USAGE_ACTION
  );
  if (!consumed) throw new CreditInputError("找不到待结算的智能创作次数。", 409);
}

function releaseMemoryCredit(orgId: string, refId: string): void {
  getMemoryState().usage = getMemoryState().usage.filter(
    (item) => !(item.orgId === orgId && item.refId === refId && item.actionType === SMART_CREATION_RESERVATION_ACTION)
  );
}

function starterTransaction(): CreditTransactionRecord {
  return {
    id: "starter_credit_grant",
    kind: "starter_grant",
    credits: STARTER_SMART_CREATION_CREDITS,
    label: "永久版首次赠送",
    refId: null,
    createdAt: new Date(0).toISOString()
  };
}

function mapDatabaseTransaction(row: UsageLedger): CreditTransactionRecord {
  const purchase = row.actionType === CREDIT_PURCHASE_ACTION;
  return {
    id: row.id,
    kind: purchase ? "purchase" : "usage",
    credits: purchase ? row.quantity : -row.quantity,
    label: purchase ? "次数包到账" : "完整智能创作",
    refId: row.refId,
    createdAt: row.createdAt.toISOString()
  };
}

function mapMemoryTransaction(row: MemoryCreditState["usage"][number]): CreditTransactionRecord {
  const purchase = row.actionType === CREDIT_PURCHASE_ACTION;
  return {
    id: row.id,
    kind: purchase ? "purchase" : "usage",
    credits: purchase ? row.quantity : -row.quantity,
    label: purchase ? "次数包到账" : "完整智能创作",
    refId: row.refId,
    createdAt: row.createdAt
  };
}

function mapDatabaseOrder(order: PaymentOrder, packId: CreditPackId): CreditOrderRecord {
  const pack = getCreditPack(packId);
  if (!pack) throw new CreditInputError("订单次数包无法识别。", 409);
  return {
    id: order.id,
    organizationId: order.orgId,
    packId,
    credits: pack.credits,
    amountCents: order.amount,
    status: normalizeOrderStatus(order.status),
    provider: order.provider ?? creditPackProvider(packId),
    createdAt: order.createdAt.toISOString()
  };
}

function normalizeOrderStatus(status: string): CreditOrderRecord["status"] {
  return status === "paid" || status === "cancelled" ? status : "pending";
}

function sumMemoryUsage(rows: MemoryCreditState["usage"], actionType: string): number {
  return rows
    .filter((row) => row.actionType === actionType)
    .reduce((sum, row) => sum + Math.max(0, Math.floor(row.quantity)), 0);
}

function normalizeRefId(value: unknown): string {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized || normalized.length > 160) throw new CreditInputError("次数记录标识无效。");
  return normalized;
}

function assertWebhookSecret(value: string | null | undefined): void {
  const configured = process.env.CREDIT_WEBHOOK_SECRET?.trim() ?? "";
  const supplied = value?.trim() ?? "";
  if (!configured || !supplied) throw new CreditWebhookError("支付回调密钥未配置或无效。");
  const configuredBuffer = Buffer.from(configured);
  const suppliedBuffer = Buffer.from(supplied);
  if (
    configuredBuffer.length !== suppliedBuffer.length ||
    !timingSafeEqual(configuredBuffer, suppliedBuffer)
  ) {
    throw new CreditWebhookError("支付回调密钥无效。");
  }
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }
  try {
    return await operation();
  } catch (error) {
    if (
      error instanceof CreditInputError ||
      error instanceof CreditBalanceError ||
      error instanceof CreditWebhookError
    ) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForCredits.creditDbWarningLogged) {
      console.warn("[credits] Falling back to memory store because database access failed.", error);
      globalForCredits.creditDbWarningLogged = true;
    }
    return null;
  }
}

function getMemoryState(): MemoryCreditState {
  globalForCredits.creditMemoryState ??= { usage: [], orders: [] };
  return globalForCredits.creditMemoryState;
}
