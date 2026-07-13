"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type {
  AdminOverviewRecord,
  AdminOrganizationRecord,
  AdminUserRecord,
  FeatureFlagRecord,
  GenerationRunRecord,
  GenerationRunSummary,
  PromptTemplateRecord,
  SystemSettingRecord
} from "@content-growth/types";
import type { AdminManagementDataSource } from "@/features/admin/admin-management-repository";
import type { PromptAdminDataSource } from "@/features/admin/prompt-admin-repository";

type AdminOverviewResponse = {
  overview?: AdminOverviewRecord;
  dataSource?: AdminManagementDataSource;
  warning?: string;
  error?: string;
};

type AdminMutationResponse<T> = {
  record?: T;
  dataSource?: AdminManagementDataSource;
  warning?: string;
  error?: string;
};

type PromptResponse = {
  prompts?: PromptTemplateRecord[];
  prompt?: PromptTemplateRecord;
  dataSource?: PromptAdminDataSource;
  warning?: string;
  error?: string;
};

export function AdminClient({
  initialOverview,
  initialAdminDataSource,
  initialPrompts,
  initialRuns,
  initialSummary,
  initialPromptDataSource,
  initialRunDataSource,
  initialWarning
}: {
  initialOverview: AdminOverviewRecord;
  initialAdminDataSource: AdminManagementDataSource;
  initialPrompts: PromptTemplateRecord[];
  initialRuns: GenerationRunRecord[];
  initialSummary: GenerationRunSummary;
  initialPromptDataSource: PromptAdminDataSource;
  initialRunDataSource: PromptAdminDataSource;
  initialWarning?: string;
}) {
  const [overview, setOverview] = useState(initialOverview);
  const [adminDataSource, setAdminDataSource] = useState(initialAdminDataSource);
  const [prompts, setPrompts] = useState(initialPrompts);
  const [runs] = useState(initialRuns);
  const [summary] = useState(initialSummary);
  const [promptDataSource, setPromptDataSource] = useState(initialPromptDataSource);
  const [runDataSource] = useState(initialRunDataSource);
  const [selectedPromptName, setSelectedPromptName] = useState(initialPrompts[0]?.name ?? "");
  const [promptVersion, setPromptVersion] = useState("");
  const [promptContent, setPromptContent] = useState(initialPrompts[0]?.versions[0]?.content ?? "");
  const [flagKey, setFlagKey] = useState("video_provider");
  const [flagEnabled, setFlagEnabled] = useState(false);
  const [flagScope, setFlagScope] = useState("global");
  const [flagConfig, setFlagConfig] = useState("{}");
  const [settingKey, setSettingKey] = useState("desktop_web_url");
  const [settingValue, setSettingValue] = useState('{"url":"http://localhost:3000"}');
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const selectedPrompt = useMemo(
    () => prompts.find((prompt) => prompt.name === selectedPromptName) ?? prompts[0] ?? null,
    [prompts, selectedPromptName]
  );

  function choosePrompt(name: string) {
    const prompt = prompts.find((item) => item.name === name);
    setSelectedPromptName(name);
    setPromptContent(prompt?.versions[0]?.content ?? "");
    setPromptVersion("");
  }

  async function refreshOverview() {
    setBusyKey("overview");
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/overview", { cache: "no-store" });
      const payload = (await response.json()) as AdminOverviewResponse;
      if (!response.ok || !payload.overview) {
        throw new Error(payload.error ?? "后台概览读取失败");
      }
      setOverview(payload.overview);
      setAdminDataSource(payload.dataSource ?? adminDataSource);
      setWarning(payload.warning ?? "");
      setMessage("后台概览已刷新");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "后台概览读取失败");
    } finally {
      setBusyKey(null);
    }
  }

  async function updateUserStatus(userId: string, status: string) {
    await patchAdminRecord<AdminUserRecord>(`/api/admin/users/${userId}`, { status }, (record) => {
      setOverview((current) => ({ ...current, users: current.users.map((user) => (user.id === record.id ? record : user)) }));
    });
  }

  async function updateOrganizationStatus(orgId: string, status: string) {
    await patchAdminRecord<AdminOrganizationRecord>(`/api/admin/organizations/${orgId}`, { status }, (record) => {
      setOverview((current) => ({
        ...current,
        organizations: current.organizations.map((organization) => (organization.id === record.id ? record : organization))
      }));
    });
  }

  async function patchAdminRecord<T extends { id: string }>(path: string, body: Record<string, unknown>, apply: (record: T) => void) {
    setBusyKey(path);
    setMessage("");
    setError("");
    try {
      const response = await fetch(path, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const payload = (await response.json()) as AdminMutationResponse<T>;
      if (!response.ok || !payload.record) {
        throw new Error(payload.error ?? "后台记录更新失败");
      }
      apply(payload.record);
      setAdminDataSource(payload.dataSource ?? adminDataSource);
      setWarning(payload.warning ?? "");
      setMessage("后台记录已更新");
      await refreshOverview();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "后台记录更新失败");
    } finally {
      setBusyKey(null);
    }
  }

  async function saveFeatureFlag() {
    let config: Record<string, unknown>;
    try {
      config = JSON.parse(flagConfig);
    } catch {
      setError("功能开关配置必须是 JSON 对象");
      return;
    }
    await postAdminRecord<FeatureFlagRecord>("/api/admin/feature-flags", { key: flagKey, enabled: flagEnabled, scope: flagScope, config }, (record) => {
      setOverview((current) => ({
        ...current,
        featureFlags: [record, ...current.featureFlags.filter((flag) => flag.key !== record.key)]
      }));
    });
  }

  async function saveSystemSetting() {
    let value: Record<string, unknown>;
    try {
      value = JSON.parse(settingValue);
    } catch {
      setError("系统设置值必须是 JSON 对象");
      return;
    }
    await postAdminRecord<SystemSettingRecord>("/api/admin/system-settings", { key: settingKey, value }, (record) => {
      setOverview((current) => ({
        ...current,
        systemSettings: [record, ...current.systemSettings.filter((setting) => setting.key !== record.key)]
      }));
    });
  }

  async function postAdminRecord<T extends { id: string }>(path: string, body: Record<string, unknown>, apply: (record: T) => void) {
    setBusyKey(path);
    setMessage("");
    setError("");
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const payload = (await response.json()) as AdminMutationResponse<T>;
      if (!response.ok || !payload.record) {
        throw new Error(payload.error ?? "后台配置保存失败");
      }
      apply(payload.record);
      setAdminDataSource(payload.dataSource ?? adminDataSource);
      setWarning(payload.warning ?? "");
      setMessage("后台配置已保存");
      await refreshOverview();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "后台配置保存失败");
    } finally {
      setBusyKey(null);
    }
  }

  async function createPromptVersion() {
    if (!selectedPrompt) {
      setError("请选择 Prompt");
      return;
    }
    setBusyKey("prompt");
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/prompts/${selectedPrompt.name}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: promptVersion, content: promptContent, isActive: true })
      });
      const payload = (await response.json()) as PromptResponse;
      if (!response.ok || !payload.prompt) {
        throw new Error(payload.error ?? "Prompt 版本创建失败");
      }
      setPrompts((current) => current.map((prompt) => (prompt.name === payload.prompt?.name ? payload.prompt : prompt)));
      setPromptDataSource(payload.dataSource ?? promptDataSource);
      setWarning(payload.warning ?? "");
      setPromptVersion("");
      setMessage("Prompt 版本已创建并激活");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Prompt 版本创建失败");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={adminDataSource === "database" ? "success" : "warning"}>Admin {adminDataSource}</Badge>
        <Badge tone={promptDataSource === "database" ? "success" : "warning"}>Prompt {promptDataSource}</Badge>
        <Badge tone={runDataSource === "database" ? "success" : "warning"}>Runs {runDataSource}</Badge>
        <Button variant="secondary" onClick={refreshOverview} disabled={busyKey === "overview"}>
          {busyKey === "overview" ? "刷新中" : "刷新后台数据"}
        </Button>
      </div>

      {warning ? <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
      {message ? <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
      {error ? <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}

      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <Card>
          <h2 className="text-lg font-semibold">用户与组织</h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              {overview.users.map((user) => (
                <div key={user.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">{user.name}</div>
                      <div className="text-xs text-slate-500">{user.email}</div>
                    </div>
                    <Badge tone={user.status === "active" ? "success" : "warning"}>{user.status}</Badge>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Button variant="secondary" onClick={() => updateUserStatus(user.id, "active")}>
                      active
                    </Button>
                    <Button variant="ghost" onClick={() => updateUserStatus(user.id, "disabled")}>
                      disable
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="space-y-3">
              {overview.organizations.map((organization) => (
                <div key={organization.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">{organization.name}</div>
                      <div className="text-xs text-slate-500">
                        {organization.memberCount} members / {organization.planName ?? "no plan"}
                      </div>
                    </div>
                    <Badge tone={organization.status === "active" ? "success" : "warning"}>{organization.status}</Badge>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Button variant="secondary" onClick={() => updateOrganizationStatus(organization.id, "active")}>
                      active
                    </Button>
                    <Button variant="ghost" onClick={() => updateOrganizationStatus(organization.id, "suspended")}>
                      suspend
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">功能开关与系统设置</h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-500">功能开关键</span>
                <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={flagKey} onChange={(event) => setFlagKey(event.target.value)} />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-500">Scope</span>
                <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={flagScope} onChange={(event) => setFlagScope(event.target.value)} />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={flagEnabled} onChange={(event) => setFlagEnabled(event.target.checked)} />
                启用
              </label>
              <textarea className="h-24 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs" value={flagConfig} onChange={(event) => setFlagConfig(event.target.value)} />
              <Button onClick={saveFeatureFlag} disabled={busyKey === "/api/admin/feature-flags"}>
                保存功能开关
              </Button>
              <div className="space-y-2">
                {overview.featureFlags.map((flag) => (
                  <div key={flag.id} className="flex items-center justify-between rounded-md bg-slate-50 p-2 text-sm">
                    <span>{flag.key}</span>
                    <Badge tone={flag.enabled ? "success" : "neutral"}>{flag.enabled ? "on" : "off"}</Badge>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-500">系统设置键</span>
                <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={settingKey} onChange={(event) => setSettingKey(event.target.value)} />
              </label>
              <textarea className="h-28 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs" value={settingValue} onChange={(event) => setSettingValue(event.target.value)} />
              <Button onClick={saveSystemSetting} disabled={busyKey === "/api/admin/system-settings"}>
                保存系统设置
              </Button>
              <div className="space-y-2">
                {overview.systemSettings.map((setting) => (
                  <div key={setting.id} className="rounded-md bg-slate-50 p-2 text-sm">
                    <div className="font-medium">{setting.key}</div>
                    <div className="mt-1 truncate text-xs text-slate-500">{JSON.stringify(setting.value)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <Card>
          <h2 className="text-lg font-semibold">Prompt 版本</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-2">
              {prompts.map((prompt) => (
                <button key={prompt.name} type="button" className="w-full rounded-lg border border-slate-200 p-3 text-left text-sm" onClick={() => choosePrompt(prompt.name)}>
                  <div className="font-semibold">{prompt.name}</div>
                  <div className="mt-1 text-xs text-slate-500">active {prompt.latestVersion}</div>
                </button>
              ))}
            </div>
            <div className="space-y-3">
              <input className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={promptVersion} onChange={(event) => setPromptVersion(event.target.value)} placeholder="新版本号，例如 0.1.2" />
              <textarea className="h-48 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs" value={promptContent} onChange={(event) => setPromptContent(event.target.value)} />
              <Button onClick={createPromptVersion} disabled={busyKey === "prompt"}>
                创建并激活版本
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">GenerationRun 与审计日志</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <Metric label="成功" value={String(summary.succeededRuns)} />
            <Metric label="失败" value={String(summary.failedRuns)} />
            <Metric label="Token" value={String(summary.totalInputTokens + summary.totalOutputTokens)} />
          </div>
          <div className="mt-4 space-y-3">
            {runs.slice(0, 5).map((run) => (
              <div key={run.id} className="rounded-md bg-slate-50 p-3 text-sm">
                <div className="font-medium">{run.promptName ?? "unknown prompt"}</div>
                <div className="mt-1 text-xs text-slate-500">{run.model} / {run.status}</div>
              </div>
            ))}
            {overview.adminLogs.map((log) => (
              <div key={log.id} className="rounded-md border border-slate-200 p-3 text-sm">
                <div className="font-medium">{log.action}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {log.adminEmail ?? log.adminId} / {log.targetType ?? "-"} / {log.targetId ?? "-"}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-slate-50 p-3">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold text-slate-900">{value}</div>
    </div>
  );
}
