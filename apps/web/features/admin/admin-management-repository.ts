import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { AdminLog, FeatureFlag, Organization, Prisma, SystemSetting, User } from "@prisma/client";
import { prisma } from "@content-growth/database";
import type {
  AdminLogRecord,
  AdminOrganizationRecord,
  AdminOverviewRecord,
  AdminUserRecord,
  FeatureFlagRecord,
  SystemSettingRecord
} from "@content-growth/types";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { AdminInputError, buildAdminMetrics, normalizeAdminJsonObject } from "./admin-management-policy";

export type AdminManagementDataSource = "database" | "memory";

export interface AdminOverviewResult {
  overview: AdminOverviewRecord;
  dataSource: AdminManagementDataSource;
  warning?: string;
}

export interface AdminMutationResult<T> {
  record: T;
  overview?: AdminOverviewRecord;
  dataSource: AdminManagementDataSource;
  warning?: string;
}

export { AdminInputError };

export class AdminPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

export class AdminNotFoundError extends Error {
  status = 404;
}

const MEMORY_WARNING = "数据库不可用，当前使用内存演示后台配置；重启开发服务后后台修改会丢失。";

type AdminMemoryState = {
  featureFlags: FeatureFlagRecord[];
  systemSettings: SystemSettingRecord[];
  adminLogs: AdminLogRecord[];
  userStatusById: Record<string, string>;
  organizationStatusById: Record<string, string>;
};

const globalForAdminManagement = globalThis as unknown as {
  adminManagementMemoryState?: AdminMemoryState;
  adminManagementDbWarningLogged?: boolean;
};

export async function getAdminOverview(): Promise<AdminOverviewResult> {
  await requireAdminManagePermission();
  const databaseResult = await tryDatabase(() => getDatabaseAdminOverview());
  if (databaseResult) {
    return { overview: databaseResult, dataSource: "database" };
  }
  return { overview: await getMemoryAdminOverview(), dataSource: "memory", warning: MEMORY_WARNING };
}

export async function updateAdminUserStatus(userId: string, status: string): Promise<AdminMutationResult<AdminUserRecord>> {
  const context = await requireAdminManagePermission();
  const normalizedUserId = normalizeRequiredString(userId, "用户 ID");
  const normalizedStatus = normalizeStatus(status);
  const databaseResult = await tryDatabase(async () => {
    const user = await prisma.user.update({
      where: { id: normalizedUserId },
      data: { status: normalizedStatus }
    });
    await writeDatabaseAdminLog(context.user.id, "user.status_updated", "user", user.id);
    return mapDatabaseUser(user);
  });
  if (databaseResult) {
    return { record: databaseResult, dataSource: "database" };
  }

  getMemoryState().userStatusById[normalizedUserId] = normalizedStatus;
  const overview = await getMemoryAdminOverview();
  const user = overview.users.find((item) => item.id === normalizedUserId);
  if (!user) {
    throw new AdminNotFoundError("用户不存在");
  }
  writeMemoryAdminLog(context.user.id, context.user.email, "user.status_updated", "user", normalizedUserId);
  return { record: user, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function updateAdminOrganizationStatus(orgId: string, status: string): Promise<AdminMutationResult<AdminOrganizationRecord>> {
  const context = await requireAdminManagePermission();
  const normalizedOrgId = normalizeRequiredString(orgId, "组织 ID");
  const normalizedStatus = normalizeStatus(status);
  const databaseResult = await tryDatabase(async () => {
    const organization = await prisma.organization.update({
      where: { id: normalizedOrgId },
      data: { status: normalizedStatus }
    });
    await writeDatabaseAdminLog(context.user.id, "organization.status_updated", "organization", organization.id);
    const [mapped] = await mapDatabaseOrganizations([organization]);
    if (!mapped) {
      throw new AdminNotFoundError("组织不存在");
    }
    return mapped;
  });
  if (databaseResult) {
    return { record: databaseResult, dataSource: "database" };
  }

  getMemoryState().organizationStatusById[normalizedOrgId] = normalizedStatus;
  const overview = await getMemoryAdminOverview();
  const organization = overview.organizations.find((item) => item.id === normalizedOrgId);
  if (!organization) {
    throw new AdminNotFoundError("组织不存在");
  }
  writeMemoryAdminLog(context.user.id, context.user.email, "organization.status_updated", "organization", normalizedOrgId);
  return { record: organization, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function upsertFeatureFlag(input: {
  key?: string;
  enabled?: boolean;
  scope?: string;
  config?: unknown;
}): Promise<AdminMutationResult<FeatureFlagRecord>> {
  const context = await requireAdminManagePermission();
  const key = normalizeFlagKey(input.key);
  const enabled = Boolean(input.enabled);
  const scope = normalizeOptionalString(input.scope) ?? "global";
  const config = normalizeAdminJsonObject(input.config ?? {});
  const databaseResult = await tryDatabase(async () => {
    const flag = await prisma.featureFlag.upsert({
      where: { key },
      update: { enabled, scope, configJson: toInputJson(config) },
      create: { key, enabled, scope, configJson: toInputJson(config) }
    });
    await writeDatabaseAdminLog(context.user.id, "feature_flag.upserted", "feature_flag", flag.id);
    return mapDatabaseFeatureFlag(flag);
  });
  if (databaseResult) {
    return { record: databaseResult, dataSource: "database" };
  }

  const now = new Date().toISOString();
  const state = getMemoryState();
  const existing = state.featureFlags.find((flag) => flag.key === key);
  const record: FeatureFlagRecord = existing
    ? { ...existing, enabled, scope, config }
    : { id: `flag_${randomUUID()}`, key, enabled, scope, config, createdAt: now };
  state.featureFlags = [record, ...state.featureFlags.filter((flag) => flag.key !== key)];
  writeMemoryAdminLog(context.user.id, context.user.email, "feature_flag.upserted", "feature_flag", record.id);
  return { record, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function upsertSystemSetting(input: { key?: string; value?: unknown }): Promise<AdminMutationResult<SystemSettingRecord>> {
  const context = await requireAdminManagePermission();
  const key = normalizeSettingKey(input.key);
  const value = normalizeAdminJsonObject(input.value ?? {});
  const databaseResult = await tryDatabase(async () => {
    const setting = await prisma.systemSetting.upsert({
      where: { key },
      update: { valueJson: toInputJson(value) },
      create: { key, valueJson: toInputJson(value) }
    });
    await writeDatabaseAdminLog(context.user.id, "system_setting.upserted", "system_setting", setting.id);
    return mapDatabaseSystemSetting(setting);
  });
  if (databaseResult) {
    return { record: databaseResult, dataSource: "database" };
  }

  const now = new Date().toISOString();
  const state = getMemoryState();
  const existing = state.systemSettings.find((setting) => setting.key === key);
  const record: SystemSettingRecord = existing
    ? { ...existing, value, updatedAt: now }
    : { id: `setting_${randomUUID()}`, key, value, createdAt: now, updatedAt: now };
  state.systemSettings = [record, ...state.systemSettings.filter((setting) => setting.key !== key)];
  writeMemoryAdminLog(context.user.id, context.user.email, "system_setting.upserted", "system_setting", record.id);
  return { record, dataSource: "memory", warning: MEMORY_WARNING };
}

async function getDatabaseAdminOverview(): Promise<AdminOverviewRecord> {
  const [users, organizations, flags, settings, logs] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.organization.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.featureFlag.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.systemSetting.findMany({ orderBy: { updatedAt: "desc" } }),
    prisma.adminLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 })
  ]);
  const mappedUsers = users.map(mapDatabaseUser);
  const mappedOrganizations = await mapDatabaseOrganizations(organizations);
  const mappedFlags = flags.map(mapDatabaseFeatureFlag);
  const mappedSettings = settings.map(mapDatabaseSystemSetting);
  const mappedLogs = await mapDatabaseAdminLogs(logs);
  return {
    metrics: buildAdminMetrics({
      users: mappedUsers,
      organizations: mappedOrganizations,
      featureFlags: mappedFlags,
      systemSettings: mappedSettings,
      adminLogs: mappedLogs
    }),
    users: mappedUsers,
    organizations: mappedOrganizations,
    featureFlags: mappedFlags,
    systemSettings: mappedSettings,
    adminLogs: mappedLogs
  };
}

async function getMemoryAdminOverview(): Promise<AdminOverviewRecord> {
  const context = await requireCurrentAuthContext();
  const state = getMemoryState();
  const user: AdminUserRecord = {
    id: context.user.id,
    email: context.user.email,
    name: context.user.name,
    status: state.userStatusById[context.user.id] ?? context.user.status,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date().toISOString()
  };
  const organization: AdminOrganizationRecord = {
    id: context.organization.id,
    name: context.organization.name,
    ownerId: context.user.id,
    ownerEmail: context.user.email,
    planId: context.organization.planId,
    planName: null,
    status: state.organizationStatusById[context.organization.id] ?? context.organization.status,
    memberCount: 1,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date().toISOString()
  };
  const featureFlags = seedMemoryFeatureFlags();
  const systemSettings = seedMemorySystemSettings();
  return {
    metrics: buildAdminMetrics({
      users: [user],
      organizations: [organization],
      featureFlags,
      systemSettings,
      adminLogs: state.adminLogs
    }),
    users: [user],
    organizations: [organization],
    featureFlags,
    systemSettings,
    adminLogs: state.adminLogs
  };
}

async function mapDatabaseOrganizations(organizations: Organization[]): Promise<AdminOrganizationRecord[]> {
  if (organizations.length === 0) {
    return [];
  }
  const ownerIds = organizations.map((organization) => organization.ownerId);
  const planIds = organizations.map((organization) => organization.planId).filter((id): id is string => Boolean(id));
  const orgIds = organizations.map((organization) => organization.id);
  const [owners, plans, members] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ownerIds } } }),
    planIds.length > 0 ? prisma.plan.findMany({ where: { id: { in: planIds } } }) : Promise.resolve([]),
    prisma.organizationMember.groupBy({
      by: ["orgId"],
      where: { orgId: { in: orgIds } },
      _count: { _all: true }
    })
  ]);
  return organizations.map((organization) => ({
    id: organization.id,
    name: organization.name,
    ownerId: organization.ownerId,
    ownerEmail: owners.find((owner) => owner.id === organization.ownerId)?.email ?? null,
    planId: organization.planId,
    planName: plans.find((plan) => plan.id === organization.planId)?.name ?? null,
    status: organization.status,
    memberCount: members.find((member) => member.orgId === organization.id)?._count._all ?? 0,
    createdAt: organization.createdAt.toISOString(),
    updatedAt: organization.updatedAt.toISOString()
  }));
}

async function mapDatabaseAdminLogs(logs: AdminLog[]): Promise<AdminLogRecord[]> {
  const adminIds = logs.map((log) => log.adminId);
  const users = adminIds.length > 0 ? await prisma.user.findMany({ where: { id: { in: adminIds } } }) : [];
  return logs.map((log) => ({
    id: log.id,
    adminId: log.adminId,
    adminEmail: users.find((user) => user.id === log.adminId)?.email ?? null,
    action: log.action,
    targetType: log.targetType,
    targetId: log.targetId,
    createdAt: log.createdAt.toISOString()
  }));
}

async function writeDatabaseAdminLog(adminId: string, action: string, targetType: string, targetId: string): Promise<void> {
  await prisma.adminLog.create({
    data: {
      adminId,
      action,
      targetType,
      targetId
    }
  });
}

function writeMemoryAdminLog(adminId: string, adminEmail: string, action: string, targetType: string, targetId: string): void {
  getMemoryState().adminLogs = [
    {
      id: `admin_log_${randomUUID()}`,
      adminId,
      adminEmail,
      action,
      targetType,
      targetId,
      createdAt: new Date().toISOString()
    },
    ...getMemoryState().adminLogs
  ].slice(0, 50);
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }
  try {
    return await operation();
  } catch (error) {
    if (error instanceof AdminInputError || error instanceof AdminPermissionError || error instanceof AdminNotFoundError) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForAdminManagement.adminManagementDbWarningLogged) {
      console.warn("[admin-management] Falling back to memory store because database access failed.", error);
      globalForAdminManagement.adminManagementDbWarningLogged = true;
    }
    return null;
  }
}

async function requireAdminManagePermission() {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new AdminPermissionError("请先登录", 401);
  }
  if (!context.member.permissions.includes("admin:manage")) {
    throw new AdminPermissionError("当前角色没有后台管理权限");
  }
  return context;
}

function mapDatabaseUser(user: User): AdminUserRecord {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    status: user.status,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString()
  };
}

function mapDatabaseFeatureFlag(flag: FeatureFlag): FeatureFlagRecord {
  return {
    id: flag.id,
    key: flag.key,
    enabled: flag.enabled,
    scope: flag.scope,
    config: readJsonRecord(flag.configJson),
    createdAt: flag.createdAt.toISOString()
  };
}

function mapDatabaseSystemSetting(setting: SystemSetting): SystemSettingRecord {
  return {
    id: setting.id,
    key: setting.key,
    value: readJsonRecord(setting.valueJson),
    createdAt: setting.createdAt.toISOString(),
    updatedAt: setting.updatedAt.toISOString()
  };
}

function seedMemoryFeatureFlags(): FeatureFlagRecord[] {
  const state = getMemoryState();
  if (state.featureFlags.length === 0) {
    const now = new Date().toISOString();
    state.featureFlags = [
      { id: "memory_flag_batch_generation", key: "batch_generation", enabled: true, scope: "global", config: {}, createdAt: now },
      { id: "memory_flag_desktop_client", key: "desktop_client", enabled: true, scope: "global", config: {}, createdAt: now },
      { id: "memory_flag_video_provider", key: "video_provider", enabled: false, scope: "global", config: {}, createdAt: now }
    ];
  }
  return state.featureFlags;
}

function seedMemorySystemSettings(): SystemSettingRecord[] {
  const state = getMemoryState();
  if (state.systemSettings.length === 0) {
    const now = new Date().toISOString();
    state.systemSettings = [
      { id: "memory_setting_desktop_web_url", key: "desktop_web_url", value: { url: "http://localhost:3000" }, createdAt: now, updatedAt: now }
    ];
  }
  return state.systemSettings;
}

function getMemoryState(): AdminMemoryState {
  if (!globalForAdminManagement.adminManagementMemoryState) {
    globalForAdminManagement.adminManagementMemoryState = {
      featureFlags: [],
      systemSettings: [],
      adminLogs: [],
      userStatusById: {},
      organizationStatusById: {}
    };
  }
  return globalForAdminManagement.adminManagementMemoryState;
}

function normalizeFlagKey(value: unknown): string {
  const key = normalizeRequiredString(value, "功能开关键");
  if (!/^[a-z0-9_.:-]+$/i.test(key)) {
    throw new AdminInputError("功能开关键只能包含字母、数字、下划线、点、冒号和连字符");
  }
  return key;
}

function normalizeSettingKey(value: unknown): string {
  const key = normalizeRequiredString(value, "系统设置键");
  if (!/^[a-z0-9_.:-]+$/i.test(key)) {
    throw new AdminInputError("系统设置键只能包含字母、数字、下划线、点、冒号和连字符");
  }
  return key;
}

function normalizeStatus(value: unknown): string {
  const status = normalizeRequiredString(value, "状态");
  if (!["active", "disabled", "suspended", "cancelled"].includes(status)) {
    throw new AdminInputError("状态只能是 active、disabled、suspended 或 cancelled");
  }
  return status;
}

function normalizeRequiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new AdminInputError(`${label}不能为空`);
  }
  return value.trim();
}

function normalizeOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function readJsonRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
