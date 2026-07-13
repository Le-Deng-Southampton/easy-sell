"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type { AssetPackageRecord, VideoScriptRecord, VideoTaskKind, VideoTaskRecord } from "@content-growth/types";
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
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const selectedScript = scripts.find((script) => script.id === scriptId) ?? null;
  const selectedPackage = packages.find((assetPackage) => assetPackage.id === packageId) ?? null;
  const taskSummary = useMemo(
    () => ({
      video: tasks.filter((task) => task.type === "video_generation").length,
      digitalHuman: tasks.filter((task) => task.type === "digital_human_generation").length,
      autoEditing: tasks.filter((task) => task.type === "auto_editing").length
    }),
    [tasks]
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
          provider
        })
      });
      const payload = (await response.json()) as VideoTaskResponse;
      if (!response.ok || !payload.task) {
        throw new Error(payload.error ?? "视频任务创建失败");
      }
      setTasks((current) => [payload.task as VideoTaskRecord, ...current]);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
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
              <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={provider} onChange={(event) => setProvider(event.target.value)} />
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

          <div className="flex flex-wrap gap-2">
            <Button onClick={createTask} disabled={isLoading || (taskType === "auto_editing" ? !packageId : !scriptId)}>
              {isLoading ? "提交中" : "提交视频任务"}
            </Button>
            <Button variant="secondary" onClick={refreshTasks} disabled={isLoading}>
              刷新任务
            </Button>
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          <Card>
            <div className="text-xs text-slate-500">转视频</div>
            <div className="mt-2 text-2xl font-semibold">{taskSummary.video}</div>
          </Card>
          <Card>
            <div className="text-xs text-slate-500">数字人</div>
            <div className="mt-2 text-2xl font-semibold">{taskSummary.digitalHuman}</div>
          </Card>
          <Card>
            <div className="text-xs text-slate-500">自动剪辑</div>
            <div className="mt-2 text-2xl font-semibold">{taskSummary.autoEditing}</div>
          </Card>
        </div>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">任务历史</h2>
            <Badge tone="info">{tasks.length}</Badge>
          </div>
          <div className="space-y-3">
            {tasks.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">暂无视频任务</div>
            ) : (
              tasks.map((task) => <VideoTaskCard key={task.id} task={task} />)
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
    </div>
  );
}
