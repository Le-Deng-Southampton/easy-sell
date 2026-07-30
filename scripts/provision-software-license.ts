import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { createLicenseCode, hashLicenseCode } from "../apps/web/features/auth/license-crypto";

const prisma = new PrismaClient();
const CUSTOMER_PERMISSIONS = [
  "billing:manage",
  "products:write",
  "competitors:write",
  "generation:write"
];

async function main() {
  assertProductionDatabaseConfigured();
  const input = parseArguments(process.argv.slice(2));
  const code = createLicenseCode();
  const internalId = randomUUID();

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: `license-${internalId}@internal.yijieshou.local`,
        name: "已激活用户",
        passwordHash: null,
        status: "active"
      }
    });
    const organization = await tx.organization.create({
      data: { name: input.organization, ownerId: user.id, status: "active" }
    });
    const role = await tx.role.create({
      data: {
        orgId: organization.id,
        name: "Owner",
        permissionsJson: { permissions: CUSTOMER_PERMISSIONS }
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
    const license = await tx.softwareLicense.create({
      data: {
        codeHash: hashLicenseCode(code),
        codeLast4: code.slice(-4),
        orgId: organization.id,
        userId: user.id,
        maxDevices: input.maxDevices,
        status: "active"
      }
    });
    await tx.paymentOrder.create({
      data: {
        orgId: organization.id,
        amount: input.amountCents,
        status: "paid",
        provider: "manual-software-sale"
      }
    });
    return { license, organization };
  });

  console.log("软件授权已开通");
  console.log(`客户/店铺：${result.organization.name}`);
  console.log(`激活码：${code}`);
  console.log(`设备数：${result.license.maxDevices}`);
  console.log("该激活码只会显示这一次，请通过安全渠道发送给客户。");
}

function parseArguments(argv: string[]) {
  const values = new Map<string, string>();
  for (let index = 0; index < argv.length; index += 2) {
    if (!argv[index]?.startsWith("--") || !argv[index + 1]) throw usageError();
    values.set(argv[index].slice(2), argv[index + 1]);
  }
  const organization = values.get("organization")?.trim();
  const maxDevices = Number(values.get("devices") ?? "1");
  const amountCents = Number(values.get("amount-cents") ?? "29900");
  if (
    !organization ||
    organization.length > 80 ||
    !Number.isInteger(maxDevices) ||
    maxDevices < 1 ||
    maxDevices > 10 ||
    !Number.isInteger(amountCents) ||
    amountCents < 0
  ) {
    throw usageError();
  }
  return { organization, maxDevices, amountCents };
}

function usageError() {
  return new Error(
    "用法：pnpm license:provision -- --organization 店铺名称 [--devices 1] [--amount-cents 29900]"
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
  if (!hostname || ["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    throw new Error("授权开通已停止：必须显式配置非本机 DATABASE_URL，避免误写开发数据库。");
  }
  if (!process.env.LICENSE_CODE_SECRET || process.env.LICENSE_CODE_SECRET === "replace-me") {
    throw new Error("授权开通已停止：必须配置 LICENSE_CODE_SECRET。");
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
