import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdminMetrics, normalizeAdminJsonObject } from "./admin-management-policy";

test("buildAdminMetrics summarizes core admin resources", () => {
  const metrics = buildAdminMetrics({
    users: [{ status: "active" }, { status: "disabled" }],
    organizations: [{ status: "active" }, { status: "active" }, { status: "suspended" }],
    featureFlags: [{ enabled: true }, { enabled: false }, { enabled: true }],
    systemSettings: [{ key: "desktop_web_url" }, { key: "provider_config" }],
    adminLogs: [{ action: "feature_flag.updated" }]
  });

  assert.deepEqual(metrics, {
    users: 2,
    activeUsers: 1,
    organizations: 3,
    activeOrganizations: 2,
    enabledFeatureFlags: 2,
    systemSettings: 2,
    adminLogs: 1
  });
});

test("normalizeAdminJsonObject rejects arrays and primitive values", () => {
  assert.deepEqual(normalizeAdminJsonObject({ enabled: true }), { enabled: true });
  assert.throws(() => normalizeAdminJsonObject(["bad"]), /必须是 JSON 对象/);
  assert.throws(() => normalizeAdminJsonObject("bad"), /必须是 JSON 对象/);
});
