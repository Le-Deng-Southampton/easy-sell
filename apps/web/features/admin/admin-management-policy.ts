export class AdminInputError extends Error {
  status = 400;
}

export interface AdminMetricsInput {
  users: Array<{ status: string }>;
  organizations: Array<{ status: string }>;
  featureFlags: Array<{ enabled: boolean }>;
  systemSettings: Array<{ key: string }>;
  adminLogs: Array<{ action: string }>;
}

export interface AdminMetrics {
  users: number;
  activeUsers: number;
  organizations: number;
  activeOrganizations: number;
  enabledFeatureFlags: number;
  systemSettings: number;
  adminLogs: number;
}

export function buildAdminMetrics(input: AdminMetricsInput): AdminMetrics {
  return {
    users: input.users.length,
    activeUsers: input.users.filter((user) => user.status === "active").length,
    organizations: input.organizations.length,
    activeOrganizations: input.organizations.filter((organization) => organization.status === "active").length,
    enabledFeatureFlags: input.featureFlags.filter((flag) => flag.enabled).length,
    systemSettings: input.systemSettings.length,
    adminLogs: input.adminLogs.length
  };
}

export function normalizeAdminJsonObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new AdminInputError("配置值必须是 JSON 对象");
  }
  return value as Record<string, unknown>;
}
