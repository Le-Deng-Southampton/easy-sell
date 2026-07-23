"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type {
  AssetPackageRecord,
  JobStatus,
  VideoAspectRatio,
  VideoQualityMode,
  VideoScriptRecord,
  VideoTaskKind,
  VideoTaskRecord
} from "@content-growth/types";
import { videoProviderCatalog } from "@content-growth/video";
import type { VideoTaskDataSource } from "@/features/video-tasks/video-task-repository";

type VideoTaskResponse = {
  tasks?: VideoTaskRecord[];
  task?: VideoTaskRecord;
  dataSource?: VideoTaskDataSource;
  warning?: string;
  error?: string;
};

const taskLabels: Record<VideoTaskKind, string> = {
  video_generation: "图文/脚本转视频",
  digital_human_generation: "数字人口播",
  auto_editing: "自动剪辑"
};

export function VideoTasksClient({
  initialScripts,
  initialPackages,
  initialTasks,
  initialDataSource,
  initialWarning
}: {
  initialScripts: VideoScriptRecord[];
  initialPackages: AssetPackageRecord[];
  initialTasks: VideoTaskRecord[];
  initialDataSource: VideoTaskDataSource;
  initialWarning?: string;
}) {
  const [scripts] = useState(initialScripts);
  const [packages] = useState(initialPackages);
  const [tasks, setTasks] = useState(initialTasks);
  const [taskType, setTaskType] = useState<VideoTaskKind>("video_generation");
  const [scriptId, setScriptId] = useState(initialScripts[0]?.id ?? "");
  const [packageId, setPackageId] = useState(initialPackages[0]?.id ?? "");
  const [avatarId, setAvatarId] = useState("default-avatar");
  const [provider, setProvider] = useState("mock-video-provider");
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>("9:16");
  const [qualityMode, setQualityMode] = useState<VideoQualityMode>("economy");
  const [language, setLanguage] = useState("zh-CN");
  const [captions, setCaptions] = useState(true);
  const [approvalConfirmed, setApprovalConfirmed] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | JobStatus>("all");
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const selectedScript = scripts.find((script) => script.id === scriptId) ?? null;
  const selectedPackage = packages.find((assetPackage) => assetPackage.id === packageId) ?? null;
  const taskSummary = useMemo(
    () => ({
      queued: tasks.filter((task) => task.status === "queued").length,
      active: tasks.filter((task) => task.status === "running").length,
      succeeded: tasks.filter((task) => task.status === "succeeded").length,
      failed: tasks.filter((task) => task.status === "failed").length
    }),
    [tasks]
  );
  const visibleTasks = useMemo(
    () => tasks.filter((task) => statusFilter === "all" || task.status === statusFilter),
    [statusFilter, tasks]
  );

  async function createTask() {
    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/video-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: taskType,
          scriptId: taskType === "auto_editing" ? undefined : scriptId,
          packageId: taskType === "auto_editing" ? packageId : undefined,
          avatarId: taskType === "digital_human_generation" ? avatarId : undefined,
          provider,
          aspectRatio,
          qualityMode,
          language,
          captions,
          approvalConfirmed
        })
      });
      const payload = (await response.json()) as VideoTaskResponse;
      if (!response.ok || !payload.task) {
        throw new Error(payload.error ?? "视频任务创建失败");
      }
      setTasks((current) => [payload.task as VideoTaskRecord, ...current]);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setApprovalConfirmed(false);
      setMessage("视频任务已提交");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "视频任务创建失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function refreshTasks() {
    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/video-tasks", { cache: "no-store" });
      const payload = (await response.json()) as VideoTaskResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "视频任务读取失败");
      }
      setTasks(payload.tasks ?? []);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("视频任务已刷新");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "视频任务读取失败");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
      <Card>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">创建视频任务</h2>
            <p className="mt-1 text-sm text-slate-500">提交到 Video Provider Adapter，当前 mock provider 返回 queued 状态。</p>
          </div>
          <Badge tone={dataSource === "database" ? "success" : "warning"}>{dataSource === "database" ? "Database" : "Memory"}</Badge>
        </div>

        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-500">任务类型</span>
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              value={taskType}
              onChange={(event) => setTaskType(event.target.value as VideoTaskKind)}
            >
              {Object.entries(taskLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          {taskType === "auto_editing" ? (
            <label className="block">
              <span className="text-xs font-medium text-slate-500">素材包</span>
              <select className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" value={packageId} onChange={(event) => setPackageId(event.target.value)}>
                {packages.length === 0 ? <option value="">请先创建素材包</option> : null}
                {packages.map((assetPackage) => (
                  <option key={assetPackage.id} value={assetPackage.id}>
                    {assetPackage.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="block">
              <span className="text-xs font-medium text-slate-500">脚本</span>
              <select className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" value={scriptId} onChange={(event) => setScriptId(event.target.value)}>
                {scripts.length === 0 ? <option value="">请先生成脚本</option> : null}
                {scripts.map((script) => (
                  <option key={script.id} value={script.id}>
                    {script.title}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-500">Provider</span>
              <select
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                value={provider}
                onChange={(event) => setProvider(event.target.value)}
              >
                {videoProviderCatalog.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500">数字人 Avatar</span>
              <input
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                value={avatarId}
                onChange={(event) => setAvatarId(event.target.value)}
                disabled={taskType !== "digital_human_generation"}
              />
            </label>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">生产规格</div>
                <div className="mt-1 text-xs text-slate-500">规格会随任务保存并传递给 Provider，便于复现和审计。</div>
              </div>
              <Badge tone="info">Task manifest</Badge>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-500">画幅</span>
                <select
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                  value={aspectRatio}
                  onChange={(event) => setAspectRatio(event.target.value as VideoAspectRatio)}
                >
                  <option value="9:16">9:16 竖屏</option>
                  <option value="1:1">1:1 方形</option>
                  <option value="16:9">16:9 横屏</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-500">生成档位</span>
                <select
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                  value={qualityMode}
                  onChange={(event) => setQualityMode(event.target.value as VideoQualityMode)}
                >
                  <option value="economy">经济档 · 快速验证</option>
                  <option value="quality">质量档 · 正式生产</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-500">语言</span>
                <input
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                  maxLength={32}
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                  placeholder="zh-CN"
                />
              </label>
              <label className="flex items-center gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
                <input checked={captions} onChange={(event) => setCaptions(event.target.checked)} type="checkbox" />
                自动生成并烧录字幕
              </label>
            </div>
          </div>

          <div className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">
            {taskType === "auto_editing" ? (
              <>
                <div className="font-medium text-slate-800">{selectedPackage?.name ?? "未选择素材包"}</div>
                <div className="mt-1">自动剪辑会基于素材包快照提交任务。</div>
              </>
            ) : (
              <>
                <div className="font-medium text-slate-800">{selectedScript?.title ?? "未选择脚本"}</div>
                <div className="mt-1">{selectedScript?.productName ?? ""}</div>
              </>
            )}
          </div>

          {warning ? <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
          {message ? <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
          {error ? <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}

          <label className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <input
              className="mt-0.5"
              checked={approvalConfirmed}
              onChange={(event) => setApprovalConfirmed(event.target.checked)}
              type="checkbox"
            />
            <span>我已检查脚本或素材包，确认内容、版权来源和生产规格可以进入视频生成。</span>
          </label>

          <div className="flex flex-wrap gap-2">
            <Button onClick={createTask} disabled={isLoading || !approvalConfirmed || (taskType === "auto_editing" ? !packageId : !scriptId)}>
              {isLoading ? "提交中" : "提交视频任务"}
            </Button>
            <Button variant="secondary" onClick={refreshTasks} disabled={isLoading}>
              刷新任务
            </Button>
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          <Card>
            <div className="text-xs text-slate-500">排队中</div>
            <div className="mt-2 text-2xl font-semibold">{taskSummary.queued}</div>
          </Card>
          <Card>
            <div className="text-xs text-slate-500">执行中</div>
            <div className="mt-2 text-2xl font-semibold">{taskSummary.active}</div>
          </Card>
          <Card>
            <div className="text-xs text-slate-500">已完成</div>
            <div className="mt-2 text-2xl font-semibold">{taskSummary.succeeded}</div>
          </Card>
          <Card>
            <div className="text-xs text-slate-500">失败</div>
            <div className="mt-2 text-2xl font-semibold">{taskSummary.failed}</div>
          </Card>
        </div>

        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">任务历史</h2>
            <div className="flex items-center gap-2">
              <select
                aria-label="按状态筛选视频任务"
                className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as "all" | JobStatus)}
              >
                <option value="all">全部状态</option>
                <option value="queued">排队中</option>
                <option value="running">执行中</option>
                <option value="succeeded">已完成</option>
                <option value="failed">失败</option>
                <option value="cancelled">已取消</option>
              </select>
              <Badge tone="info">{visibleTasks.length}</Badge>
            </div>
          </div>
          <div className="space-y-3">
            {visibleTasks.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">当前筛选条件下暂无视频任务</div>
            ) : (
              visibleTasks.map((task) => <VideoTaskCard key={task.id} task={task} />)
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function VideoTaskCard({ task }: { task: VideoTaskRecord }) {
  const tone = task.status === "succeeded" ? "success" : task.status === "failed" ? "danger" : "warning";
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-semibold">{taskLabels[task.type]}</div>
          <div className="mt-1 text-xs text-slate-500">
            {task.provider} · {new Date(task.createdAt).toLocaleString()}
          </div>
        </div>
        <Badge tone={tone}>{task.status}</Badge>
      </div>
      <div className="mt-3 text-sm text-slate-600">
        {task.scriptId ? <div>脚本：{task.scriptId}</div> : null}
        {task.packageId ? <div>素材包：{task.packageId}</div> : null}
        {task.outputUrl ? <div>输出：{task.outputUrl}</div> : null}
        {task.error ? <div className="text-rose-700">错误：{task.error}</div> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <Badge tone="info">{task.configuration.aspectRatio}</Badge>
        <Badge>{task.configuration.language}</Badge>
        <Badge tone={task.configuration.qualityMode === "quality" ? "success" : "neutral"}>
          {task.configuration.qualityMode === "quality" ? "质量档" : "经济档"}
        </Badge>
        <Badge tone={task.configuration.captions ? "success" : "neutral"}>{task.configuration.captions ? "含字幕" : "无字幕"}</Badge>
        <Badge tone={task.configuration.approvalConfirmed ? "success" : "warning"}>
          {task.configuration.approvalConfirmed ? "已人工确认" : "历史任务未记录确认"}
        </Badge>
      </div>
    </div>
  );
}
