import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { Organization, OrganizationMember, Role, User } from "@prisma/client";
import { prisma } from "@content-growth/database";
import type { RoleName } from "@content-growth/types";
import { hashPassword, verifyPassword } from "@/features/auth/password";
import type { AuthSession } from "@/features/auth/session";
import { getCurrentSession } from "@/features/auth/session";
import { requiresActiveSubscription } from "@/features/auth/access-policy";

export type AuthDataSource = "database" | "memory";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  status: string;
}

export interface AuthOrganization {
  id: string;
  name: string;
  planId: string | null;
  status: string;
}

export interface AuthContext {
  user: AuthUser;
  organization: AuthOrganization;
  member: {
    id: string;
    roleName: RoleName;
    permissions: string[];
    status: string;
  };
  accessMode: "admin" | "license";
  license?: {
    id: string;
    codeLast4: string;
    deviceActivationId: string;
  };
  dataSource: AuthDataSource;
  warning?: string;
}

export interface OrganizationMemberView {
  id: string;
  name: string;
  email: string;
  roleName: RoleName;
  status: string;
}

export interface AuthResult {
  session: Omit<AuthSession, "expiresAt">;
  context: AuthContext;
}

export class AuthInputError extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
  }
}

const MEMORY_WARNING = "数据库不可用，认证与组织数据当前使用内存演示模式。";
const DEMO_PASSWORD = "demo123456";

type MemoryUser = AuthUser & { passwordHash: string };
type MemoryRole = { id: string; orgId: string; name: RoleName; permissions: string[] };
type MemoryMember = { id: string; orgId: string; userId: string; roleId: string; status: string };
type MemoryState = {
  users: MemoryUser[];
  organizations: AuthOrganization[];
  roles: MemoryRole[];
  members: MemoryMember[];
};

const globalForAuth = globalThis as unknown as {
  authMemoryState?: MemoryState;
  authDbWarningLogged?: boolean;
};

const rolePermissions: Record<RoleName, string[]> = {
  Owner: [
    "organization:manage",
    "team:manage",
    "billing:manage",
    "products:write",
    "competitors:write",
    "generation:write",
    "admin:manage"
  ],
  Admin: ["team:manage", "products:write", "competitors:write", "generation:write", "billing:read"],
  Editor: ["products:write", "competitors:write", "generation:write"],
  Viewer: ["products:read", "competitors:read", "generation:read"]
};

export async function registerAccount(input: {
  email?: string;
  password?: string;
  name?: string;
  organizationName?: string;
}): Promise<AuthResult> {
  const email = normalizeEmail(input.email);
  const password = normalizePassword(input.password);
  const name = normalizeRequiredString(input.name) ?? email.split("@")[0];
  const organizationName = normalizeRequiredString(input.organizationName) ?? `${name}的团队`;

  const databaseResult = await tryDatabase(() => registerDatabaseAccount({ email, password, name, organizationName }));
  if (databaseResult) {
    return databaseResult;
  }

  const state = getMemoryState();
  if (state.users.some((user) => user.email === email)) {
    throw new AuthInputError("该邮箱已注册", 409);
  }

  const user: MemoryUser = {
    id: `user_${randomUUID()}`,
    email,
    name,
    status: "active",
    passwordHash: hashPassword(password)
  };
  const organization: AuthOrganization = {
    id: `org_${randomUUID()}`,
    name: organizationName,
    planId: null,
    status: "active"
  };
  const role: MemoryRole = {
    id: `role_${randomUUID()}`,
    orgId: organization.id,
    name: "Owner",
    permissions: rolePermissions.Owner
  };
  const member: MemoryMember = {
    id: `member_${randomUUID()}`,
    orgId: organization.id,
    userId: user.id,
    roleId: role.id,
    status: "active"
  };

  state.users.push(user);
  state.organizations.push(organization);
  state.roles.push(role);
  state.members.push(member);

  return buildMemoryAuthResult(user, organization, member, role, MEMORY_WARNING);
}

export async function loginAccount(
  input: { email?: string; password?: string },
  options: { adminMode?: boolean } = {}
): Promise<AuthResult> {
  const email = normalizeEmail(input.email);
  const password = normalizePassword(input.password);

  const databaseResult = await tryDatabase(() => loginDatabaseAccount(email, password, options.adminMode === true));
  if (databaseResult) {
    return databaseResult;
  }

  const state = getMemoryState();
  const user = state.users.find((item) => item.email === email && item.status === "active");
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new AuthInputError("邮箱或密码不正确", 401);
  }

  const member = state.members.find((item) => item.userId === user.id && item.status === "active");
  const organization = member ? state.organizations.find((item) => item.id === member.orgId) : undefined;
  const role = member ? state.roles.find((item) => item.id === member.roleId) : undefined;
  if (!member || !organization || !role) {
    throw new AuthInputError("账号未加入可用组织", 403);
  }

  return buildMemoryAuthResult(user, organization, member, role, MEMORY_WARNING);
}

export async function getCurrentAuthContext(): Promise<AuthContext | null> {
  const session = await getCurrentSession();
  if (!session) {
    return null;
  }

  const databaseResult = await tryDatabase(() => getDatabaseAuthContext(session));
  if (databaseResult) {
    return databaseResult;
  }

  return getMemoryAuthContext(session, MEMORY_WARNING);
}

export async function requireCurrentAuthContext(): Promise<AuthContext> {
  const context = await getCurrentAuthContext();
  if (!context) {
    throw new AuthInputError("请先登录", 401);
  }
  return context;
}

export async function listCurrentOrganizationMembers(): Promise<{
  organization: AuthOrganization;
  members: OrganizationMemberView[];
  dataSource: AuthDataSource;
  warning?: string;
}> {
  const context = await requireCurrentAuthContext();
  if (!context.member.permissions.includes("team:manage")) {
    throw new AuthInputError("当前软件授权不包含团队成员管理", 403);
  }
  const databaseResult = await tryDatabase(async () => {
    const members = await listDatabaseOrganizationMembers(context.organization.id);
    return {
      organization: context.organization,
      members,
      dataSource: "database" as const
    };
  });

  if (databaseResult) {
    return databaseResult;
  }

  const state = getMemoryState();
  const members = state.members
    .filter((member) => member.orgId === context.organization.id)
    .map((member) => {
      const user = state.users.find((item) => item.id === member.userId);
      const role = state.roles.find((item) => item.id === member.roleId);
      return user && role
        ? {
            id: member.id,
            name: user.name,
            email: user.email,
            roleName: role.name,
            status: member.status
          }
        : null;
    })
    .filter((member): member is OrganizationMemberView => Boolean(member));

  return {
    organization: context.organization,
    members,
    dataSource: "memory",
    warning: MEMORY_WARNING
  };
}

async function registerDatabaseAccount(input: {
  email: string;
  password: string;
  name: string;
  organizationName: string;
}): Promise<AuthResult> {
  const existingUser = await prisma.user.findUnique({ where: { email: input.email } });
  if (existingUser) {
    throw new AuthInputError("该邮箱已注册", 409);
  }

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: input.email,
        name: input.name,
        passwordHash: hashPassword(input.password),
        status: "active"
      }
    });
    const organization = await tx.organization.create({
      data: {
        name: input.organizationName,
        ownerId: user.id,
        status: "active"
      }
    });
    const role = await tx.role.create({
      data: {
        orgId: organization.id,
        name: "Owner",
        permissionsJson: { permissions: rolePermissions.Owner }
      }
    });
    const member = await tx.organizationMember.create({
      data: {
        orgId: organization.id,
        userId: user.id,
        roleId: role.id,
        status: "active"
      }
    });

    return { user, organization, role, member };
  });

  return buildDatabaseAuthResult(result.user, result.organization, result.member, result.role);
}

async function loginDatabaseAccount(email: string, password: string, adminMode = false): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status !== "active") {
    throw new AuthInputError("邮箱或密码不正确", 401);
  }

  if (!user.passwordHash && email === "demo@example.com" && password === DEMO_PASSWORD) {
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(password) } });
  } else if (!verifyPassword(password, user.passwordHash)) {
    throw new AuthInputError("邮箱或密码不正确", 401);
  }

  const member = await prisma.organizationMember.findFirst({
    where: { userId: user.id, status: "active" },
    orderBy: { createdAt: "asc" }
  });
  if (!member) {
    throw new AuthInputError("账号未加入可用组织", 403);
  }

  const [organization, role] = await Promise.all([
    prisma.organization.findFirst({ where: { id: member.orgId, status: "active" } }),
    member.roleId ? prisma.role.findUnique({ where: { id: member.roleId } }) : null
  ]);
  if (!organization) {
    throw new AuthInputError("组织不可用", 403);
  }

  const activeRole = role ?? (await ensureDatabaseRole(organization.id, "Owner"));
  if (!member.roleId) {
    await prisma.organizationMember.update({ where: { id: member.id }, data: { roleId: activeRole.id } });
  }

  const entitlement = adminMode ? {} : await resolveAccountEntitlement(organization.id);
  return buildDatabaseAuthResult(
    user,
    organization,
    { ...member, roleId: activeRole.id },
    activeRole,
    entitlement
  );
}

async function getDatabaseAuthContext(session: AuthSession): Promise<AuthContext | null> {
  const [user, organization, member] = await Promise.all([
    prisma.user.findFirst({ where: { id: session.userId, status: "active" } }),
    prisma.organization.findFirst({ where: { id: session.orgId, status: "active" } }),
    prisma.organizationMember.findFirst({
      where: {
        id: session.memberId,
        orgId: session.orgId,
        userId: session.userId,
        status: "active"
      }
    })
  ]);

  if (!user || !organization || !member) {
    return null;
  }

  if (session.authMode === "license") {
    if (!session.licenseId || !session.deviceActivationId) {
      return null;
    }
    const [license, activation] = await Promise.all([
      prisma.softwareLicense.findFirst({
        where: {
          id: session.licenseId,
          orgId: organization.id,
          userId: user.id,
          status: "active"
        }
      }),
      prisma.deviceActivation.findFirst({
        where: {
          id: session.deviceActivationId,
          licenseId: session.licenseId,
          status: "active"
        }
      })
    ]);
    if (!license || !activation) {
      return null;
    }
    const role = member.roleId ? await prisma.role.findUnique({ where: { id: member.roleId } }) : null;
    return buildDatabaseContext(
      user,
      organization,
      member,
      role ?? (await ensureDatabaseRole(organization.id, "Owner")),
      "license",
      { id: license.id, codeLast4: license.codeLast4, deviceActivationId: activation.id }
    );
  }

  if (session.authMode !== "admin") {
    const entitlement = await resolveAccountEntitlement(organization.id).catch(() => null);
    if (requiresActiveSubscription() && entitlement === null) {
      return null;
    }
  }

  const role = member.roleId ? await prisma.role.findUnique({ where: { id: member.roleId } }) : null;
  return buildDatabaseContext(user, organization, member, role ?? (await ensureDatabaseRole(organization.id, "Owner")), "admin");
}

async function resolveAccountEntitlement(
  orgId: string
): Promise<{ accountLicensed?: boolean; subscriptionEndsAt?: number }> {
  if (!requiresActiveSubscription()) {
    return {};
  }

  const now = new Date();
  const subscription = await prisma.subscription.findFirst({
    where: {
      orgId,
      status: "active",
      OR: [
        { currentPeriodEndsAt: null },
        { currentPeriodEndsAt: { gt: now } }
      ]
    },
    orderBy: { createdAt: "desc" }
  });

  if (!subscription) {
    throw new AuthInputError("账号套餐未开通或已到期，请续费后重新登录。", 402);
  }

  const plan = await prisma.plan.findFirst({
    where: { id: subscription.planId, isActive: true }
  });
  if (!plan) {
    throw new AuthInputError("账号套餐当前不可用，请联系销售方。", 403);
  }

  return {
    accountLicensed: true,
    subscriptionEndsAt: subscription.currentPeriodEndsAt?.getTime()
  };
}

async function listDatabaseOrganizationMembers(orgId: string): Promise<OrganizationMemberView[]> {
  const members = await prisma.organizationMember.findMany({
    where: { orgId },
    orderBy: { createdAt: "asc" }
  });
  const userIds = members.map((member) => member.userId);
  const roleIds = members.map((member) => member.roleId).filter((roleId): roleId is string => Boolean(roleId));
  const [users, roles] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: userIds } } }),
    prisma.role.findMany({ where: { id: { in: roleIds } } })
  ]);

  return members
    .map((member) => {
      const user = users.find((item) => item.id === member.userId);
      const role = roles.find((item) => item.id === member.roleId);
      return user
        ? {
            id: member.id,
            name: user.name,
            email: user.email,
            roleName: normalizeRoleName(role?.name) ?? "Viewer",
            status: member.status
          }
        : null;
    })
    .filter((member): member is OrganizationMemberView => Boolean(member));
}

async function ensureDatabaseRole(orgId: string, roleName: RoleName): Promise<Role> {
  const existing = await prisma.role.findFirst({ where: { orgId, name: roleName } });
  if (existing) {
    return existing;
  }

  return prisma.role.create({
    data: {
      orgId,
      name: roleName,
      permissionsJson: { permissions: rolePermissions[roleName] }
    }
  });
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }

  try {
    return await operation();
  } catch (error) {
    if (error instanceof AuthInputError) {
      throw error;
    }

    assertMemoryFallbackAllowed(error);
    if (!globalForAuth.authDbWarningLogged) {
      console.warn("[auth] Falling back to memory store because database access failed.", error);
      globalForAuth.authDbWarningLogged = true;
    }
    return null;
  }
}

function buildDatabaseAuthResult(
  user: User,
  organization: Organization,
  member: OrganizationMember,
  role: Role,
  entitlement: { accountLicensed?: boolean; subscriptionEndsAt?: number } = {}
): AuthResult {
  const context = buildDatabaseContext(user, organization, member, role, "admin");
  return {
    context,
    session: {
      userId: user.id,
      orgId: organization.id,
      memberId: member.id,
      roleName: context.member.roleName,
      authMode: "admin",
      ...entitlement
    }
  };
}

function buildDatabaseContext(
  user: User,
  organization: Organization,
  member: OrganizationMember,
  role: Role,
  accessMode: "admin" | "license",
  license?: AuthContext["license"]
): AuthContext {
  const roleName = normalizeRoleName(role.name) ?? "Viewer";
  const permissions = readPermissions(role, roleName);
  return {
    user: {
      id: user.id,
      email: accessMode === "license" ? "" : user.email,
      name: accessMode === "license" ? "已激活用户" : user.name,
      status: user.status
    },
    organization: {
      id: organization.id,
      name: organization.name,
      planId: organization.planId,
      status: organization.status
    },
    member: {
      id: member.id,
      roleName,
      permissions: accessMode === "license"
        ? permissions.filter((permission) => permission !== "admin:manage" && permission !== "team:manage")
        : permissions,
      status: member.status
    },
    accessMode,
    license,
    dataSource: "database"
  };
}

function buildMemoryAuthResult(
  user: AuthUser,
  organization: AuthOrganization,
  member: MemoryMember,
  role: MemoryRole,
  warning?: string
): AuthResult {
  const publicUser: AuthUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    status: user.status
  };
  const context: AuthContext = {
    user: publicUser,
    organization,
    member: {
      id: member.id,
      roleName: role.name,
      permissions: role.permissions,
      status: member.status
    },
    accessMode: "admin",
    dataSource: "memory",
    warning
  };

  return {
    context,
    session: {
      userId: user.id,
      orgId: organization.id,
      memberId: member.id,
      roleName: role.name,
      authMode: "admin"
    }
  };
}

function getMemoryAuthContext(session: AuthSession, warning?: string): AuthContext | null {
  const state = getMemoryState();
  const user = state.users.find((item) => item.id === session.userId && item.status === "active");
  const organization = state.organizations.find((item) => item.id === session.orgId && item.status === "active");
  const member = state.members.find(
    (item) => item.id === session.memberId && item.userId === session.userId && item.orgId === session.orgId && item.status === "active"
  );
  const role = member ? state.roles.find((item) => item.id === member.roleId) : undefined;
  if (!user || !organization || !member || !role) {
    return null;
  }

  const context = buildMemoryAuthResult(user, organization, member, role, warning).context;
  if (session.authMode === "license") {
    if (session.licenseId !== "license_demo" || !session.deviceActivationId?.startsWith("activation_demo_")) {
      return null;
    }
    return {
      ...context,
      user: { ...context.user, email: "", name: "已激活用户" },
      accessMode: "license",
      license: {
        id: session.licenseId,
        codeLast4: "2026",
        deviceActivationId: session.deviceActivationId
      },
      member: {
        ...context.member,
        permissions: context.member.permissions.filter(
          (permission) => permission !== "admin:manage" && permission !== "team:manage"
        )
      }
    };
  }
  return context;
}

function getMemoryState(): MemoryState {
  if (!globalForAuth.authMemoryState) {
    const demoUser: MemoryUser = {
      id: "user_demo",
      email: "demo@example.com",
      name: "Demo Admin",
      status: "active",
      passwordHash: hashPassword(DEMO_PASSWORD)
    };
    const demoOrganization: AuthOrganization = {
      id: "org_demo",
      name: "演示团队",
      planId: null,
      status: "active"
    };
    const ownerRole: MemoryRole = {
      id: "role_demo_owner",
      orgId: demoOrganization.id,
      name: "Owner",
      permissions: rolePermissions.Owner
    };
    const member: MemoryMember = {
      id: "member_demo_owner",
      orgId: demoOrganization.id,
      userId: demoUser.id,
      roleId: ownerRole.id,
      status: "active"
    };

    globalForAuth.authMemoryState = {
      users: [demoUser],
      organizations: [demoOrganization],
      roles: [ownerRole],
      members: [member]
    };
  }

  return globalForAuth.authMemoryState;
}

function readPermissions(role: Role, fallbackRole: RoleName): string[] {
  const raw = role.permissionsJson;
  if (raw && typeof raw === "object" && !Array.isArray(raw) && "permissions" in raw) {
    const permissions = (raw as { permissions?: unknown }).permissions;
    if (Array.isArray(permissions)) {
      return permissions.map(String);
    }
  }
  return rolePermissions[fallbackRole];
}

function normalizeRoleName(roleName: string | undefined): RoleName | null {
  if (roleName === "Owner" || roleName === "Admin" || roleName === "Editor" || roleName === "Viewer") {
    return roleName;
  }
  return null;
}

function normalizeEmail(email: unknown): string {
  if (typeof email !== "string") {
    throw new AuthInputError("邮箱不能为空");
  }
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new AuthInputError("邮箱格式不正确");
  }
  return normalized;
}

function normalizePassword(password: unknown): string {
  if (typeof password !== "string" || password.length < 8) {
    throw new AuthInputError("密码至少需要 8 位");
  }
  return password;
}

function normalizeRequiredString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}
