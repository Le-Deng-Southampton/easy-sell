import { randomBytes } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { hashPassword } from "../apps/web/features/auth/password";
import { DEFAULT_PLAN_DEFINITIONS } from "../apps/web/features/billing/plan-catalog";

const prisma = new PrismaClient();

type Arguments = {
  email: string;
  name: string;
  organization: string;
  plan: string;
  days: number | null;
  renew: boolean;
};

const OWNER_PERMISSIONS = [
  "organization:manage",
  "team:manage",
  "billing:manage",
  "products:write",
  "competitors:write",
  "generation:write",
  "admin:manage"
];

async function main() {
  assertProductionDatabaseConfigured();
  const input = parseArguments(process.argv.slice(2));
  const definition = DEFAULT_PLAN_DEFINITIONS.find((plan) => plan.name === input.plan);
  if (!definition) {
    throw new Error(`未知套餐“${input.plan}”。可选：${DEFAULT_PLAN_DEFINITIONS.map((plan) => plan.name).join("、")}`);
  }

  const existingUser = await prisma.user.findUnique({ where: { email: input.email } });
  if (existingUser && !input.renew) {
    throw new Error("该邮箱已存在。如需续费，请增加 --renew。");
  }

  const temporaryPassword = existingUser ? null : createTemporaryPassword();
  const result = await prisma.$transaction(async (tx) => {
    const plan = await ensurePlan(tx, definition);
    const account = existingUser
      ? await findExistingAccount(tx, existingUser.id)
      : await createAccount(tx, input, temporaryPassword ?? "");

    const now = new Date();
    const activeSubscription = await tx.subscription.findFirst({
      where: { orgId: account.organization.id, status: "active" },
      orderBy: { createdAt: "desc" }
    });
    const startsAt = activeSubscription?.currentPeriodEndsAt && activeSubscription.currentPeriodEndsAt > now
      ? activeSubscription.currentPeriodEndsAt
      : now;
    const endsAt = input.days === null
      ? null
      : new Date(startsAt.getTime() + input.days * 24 * 60 * 60 * 1000);

    await tx.subscription.updateMany({
      where: { orgId: account.organization.id, status: "active" },
      data: { status: "renewed" }
    });
    await tx.organization.update({
      where: { id: account.organization.id },
      data: { planId: plan.id, status: "active" }
    });
    await tx.user.update({
      where: { id: account.user.id },
      data: { status: "active" }
    });
    await tx.subscription.create({
      data: {
        orgId: account.organization.id,
        planId: plan.id,
        status: "active",
        period: input.days === null ? "permanent" : `${input.days}d`,
        currentPeriodStartsAt: startsAt,
        currentPeriodEndsAt: endsAt
      }
    });
    await tx.paymentOrder.create({
      data: {
        orgId: account.organization.id,
        amount: plan.priceCents,
        status: "paid",
        provider: "manual"
      }
    });

    return {
      user: account.user,
      organization: account.organization,
      plan,
      startsAt,
      endsAt
    };
  });

  console.log("客户账号已开通");
  console.log(`账号：${result.user.email}`);
  if (temporaryPassword) {
    console.log(`临时密码：${temporaryPassword}`);
    console.log("请通过安全渠道单独发送，并要求客户首次登录后更换。");
  }
  console.log(`组织：${result.organization.name}`);
  console.log(`套餐：${result.plan.name}`);
  console.log(
    result.endsAt
      ? `有效期：${result.startsAt.toISOString()} 至 ${result.endsAt.toISOString()}`
      : "授权：永久版"
  );
}

function parseArguments(argv: string[]): Arguments {
  const values = new Map<string, string>();
  let renew = false;
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (key === "--renew") {
      renew = true;
      continue;
    }
    if (!key.startsWith("--") || !argv[index + 1]) {
      throw usageError();
    }
    values.set(key.slice(2), argv[index + 1]);
    index += 1;
  }

  const email = values.get("email")?.trim().toLowerCase();
  const name = values.get("name")?.trim();
  const organization = values.get("organization")?.trim();
  const plan = values.get("plan")?.trim() || "个人商家";
  const daysValue = values.get("days");
  const days = daysValue === undefined ? null : Number(daysValue);
  if (
    !email ||
    !email.includes("@") ||
    !name ||
    !organization ||
    (days !== null && (!Number.isInteger(days) || days < 1 || days > 3660))
  ) {
    throw usageError();
  }
  return { email, name, organization, plan, days, renew };
}

function usageError() {
  return new Error(
    "用法：pnpm account:provision -- --email customer@example.com --name 客户姓名 --organization 店铺名 [--plan 个人商家] [--days 30] [--renew]；不传 --days 即开通永久版。"
  );
}

function assertProductionDatabaseConfigured() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  let hostname = "";
  try {
    hostname = databaseUrl ? new URL(databaseUrl).hostname.toLowerCase() : "";
  } catch {
    hostname = "";
  }
  if (!hostname || hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") {
    throw new Error("账号开通已停止：必须显式配置非本机 DATABASE_URL，避免误写开发数据库。");
  }
}

async function ensurePlan(
  tx: Prisma.TransactionClient,
  definition: (typeof DEFAULT_PLAN_DEFINITIONS)[number]
) {
  const existing = await tx.plan.findFirst({ where: { name: definition.name } });
  if (existing) {
    return tx.plan.update({
      where: { id: existing.id },
      data: {
        priceCents: definition.priceCents,
        quotaJson: definition.quota as Prisma.InputJsonValue,
        featuresJson: definition.features as Prisma.InputJsonValue,
        isActive: definition.isActive
      }
    });
  }
  return tx.plan.create({
    data: {
      name: definition.name,
      priceCents: definition.priceCents,
      quotaJson: definition.quota as Prisma.InputJsonValue,
      featuresJson: definition.features as Prisma.InputJsonValue,
      isActive: definition.isActive
    }
  });
}

async function createAccount(
  tx: Prisma.TransactionClient,
  input: Arguments,
  temporaryPassword: string
) {
  const user = await tx.user.create({
    data: {
      email: input.email,
      name: input.name,
      passwordHash: hashPassword(temporaryPassword),
      status: "active"
    }
  });
  const organization = await tx.organization.create({
    data: {
      name: input.organization,
      ownerId: user.id,
      status: "active"
    }
  });
  const role = await tx.role.create({
    data: {
      orgId: organization.id,
      name: "Owner",
      permissionsJson: { permissions: OWNER_PERMISSIONS }
    }
  });
  await tx.organizationMember.create({
    data: {
      orgId: organization.id,
      userId: user.id,
      roleId: role.id,
      status: "active"
    }
  });
  return { user, organization };
}

async function findExistingAccount(tx: Prisma.TransactionClient, userId: string) {
  const user = await tx.user.findUnique({ where: { id: userId } });
  const member = await tx.organizationMember.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" }
  });
  const organization = member
    ? await tx.organization.findUnique({ where: { id: member.orgId } })
    : null;
  if (!user || !organization) {
    throw new Error("现有账号缺少组织关系，无法自动续费。");
  }
  return { user, organization };
}

function createTemporaryPassword(): string {
  return `Yjs!${randomBytes(9).toString("base64url")}`;
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
