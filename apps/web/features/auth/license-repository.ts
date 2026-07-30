import { prisma } from "@content-growth/database";
import type { RoleName } from "@content-growth/types";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { AuthContext, AuthResult } from "./auth-repository";
import { AuthInputError } from "./auth-repository";
import { hashDeviceId, hashLicenseCode, normalizeDeviceId, normalizeLicenseCode } from "./license-crypto";

export const LICENSE_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
export const DEMO_LICENSE_CODE = "YJS-DEMO-2026";

const CUSTOMER_PERMISSIONS = [
  "billing:manage",
  "products:write",
  "competitors:write",
  "generation:write"
];

export async function activateSoftwareLicense(input: {
  code?: string;
  deviceId?: string;
  deviceLabel?: string;
}): Promise<AuthResult> {
  let code: string;
  let deviceId: string;
  try {
    code = normalizeLicenseCode(input.code);
    deviceId = normalizeDeviceId(input.deviceId);
  } catch (error) {
    throw new AuthInputError(error instanceof Error ? error.message : "激活信息无效");
  }
  const deviceLabel = String(input.deviceLabel ?? "").trim().slice(0, 80) || null;

  try {
    return await activateDatabaseLicense(code, deviceId, deviceLabel);
  } catch (error) {
    if (error instanceof AuthInputError) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (code !== DEMO_LICENSE_CODE) {
      throw new AuthInputError("激活码无效或已停用", 401);
    }
    return buildDemoActivation(deviceId);
  }
}

async function activateDatabaseLicense(
  code: string,
  deviceId: string,
  deviceLabel: string | null
): Promise<AuthResult> {
  const codeHash = hashLicenseCode(code);
  const deviceHash = hashDeviceId(deviceId);

  return prisma.$transaction(async (tx) => {
    const license = await tx.softwareLicense.findUnique({ where: { codeHash } });
    if (!license || license.status !== "active") {
      throw new AuthInputError("激活码无效或已停用", 401);
    }

    let activation = await tx.deviceActivation.findUnique({
      where: { licenseId_deviceHash: { licenseId: license.id, deviceHash } }
    });
    if (activation?.status !== "active") {
      const activeDevices = await tx.deviceActivation.count({
        where: { licenseId: license.id, status: "active" }
      });
      if (activeDevices >= license.maxDevices) {
        throw new AuthInputError("该激活码已绑定其他设备，请联系销售方解绑", 409);
      }
      activation = activation
        ? await tx.deviceActivation.update({
            where: { id: activation.id },
            data: { status: "active", releasedAt: null, deviceLabel }
          })
        : await tx.deviceActivation.create({
            data: { licenseId: license.id, deviceHash, deviceLabel, status: "active" }
          });
    } else {
      activation = await tx.deviceActivation.update({
        where: { id: activation.id },
        data: { deviceLabel }
      });
    }

    const member = await tx.organizationMember.findFirst({
      where: { orgId: license.orgId, userId: license.userId, status: "active" },
      orderBy: { createdAt: "asc" }
    });
    const [user, organization, role] = await Promise.all([
      tx.user.findFirst({ where: { id: license.userId, status: "active" } }),
      tx.organization.findFirst({ where: { id: license.orgId, status: "active" } }),
      member?.roleId ? tx.role.findUnique({ where: { id: member.roleId } }) : null
    ]);
    if (!user || !organization || !member) {
      throw new AuthInputError("授权对应的工作空间不可用，请联系销售方", 403);
    }

    const roleName = asRoleName(role?.name);
    const context: AuthContext = {
      user: { id: user.id, email: user.email, name: "已激活用户", status: user.status },
      organization: {
        id: organization.id,
        name: organization.name,
        planId: organization.planId,
        status: organization.status
      },
      member: {
        id: member.id,
        roleName,
        permissions: CUSTOMER_PERMISSIONS,
        status: member.status
      },
      accessMode: "license",
      license: { id: license.id, codeLast4: license.codeLast4, deviceActivationId: activation.id },
      dataSource: "database"
    };

    return {
      context,
      session: {
        userId: user.id,
        orgId: organization.id,
        memberId: member.id,
        roleName,
        authMode: "license",
        licenseId: license.id,
        deviceActivationId: activation.id,
        accountLicensed: true
      }
    };
  }, { isolationLevel: "Serializable" });
}

function buildDemoActivation(deviceId: string): AuthResult {
  const activationId = `activation_demo_${hashDeviceId(deviceId).slice(0, 16)}`;
  const context: AuthContext = {
    user: { id: "user_demo", email: "", name: "已激活用户", status: "active" },
    organization: { id: "org_demo", name: "演示工作空间", planId: null, status: "active" },
    member: {
      id: "member_demo",
      roleName: "Owner",
      permissions: CUSTOMER_PERMISSIONS,
      status: "active"
    },
    accessMode: "license",
    license: { id: "license_demo", codeLast4: "2026", deviceActivationId: activationId },
    dataSource: "memory",
    warning: "数据库不可用，当前使用演示激活模式。"
  };
  return {
    context,
    session: {
      userId: "user_demo",
      orgId: "org_demo",
      memberId: "member_demo",
      roleName: "Owner",
      authMode: "license",
      licenseId: "license_demo",
      deviceActivationId: activationId,
      accountLicensed: true
    }
  };
}

function asRoleName(value: string | undefined): RoleName {
  return value === "Admin" || value === "Editor" || value === "Viewer" ? value : "Owner";
}
