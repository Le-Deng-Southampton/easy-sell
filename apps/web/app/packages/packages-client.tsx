"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type { AssetPackageItemRecord, AssetPackageRecord, ExportJobRecord, VideoScriptRecord } from "@content-growth/types";
import type { PackageDataSource } from "@/features/packages/package-repository";

type PackageResponse = {
  packages?: AssetPackageRecord[];
  package?: AssetPackageRecord;
  exportJob?: ExportJobRecord;
  dataSource?: PackageDataSource;
  warning?: string;
  error?: string;
};

export function PackagesClient({
  initialScripts,
  initialPackages,
  initialDataSource,
  initialWarning
}: {
  initialScripts: VideoScriptRecord[];
  initialPackages: AssetPackageRecord[];
  initialDataSource: PackageDataSource;
  initialWarning?: string;
}) {
  const [scripts] = useState(initialScripts);
  const [packages, setPackages] = useState(initialPackages);
  const [selectedScriptId, setSelectedScriptId] = useState(initialScripts[0]?.id ?? "");
  const [packageName, setPackageName] = useState("");
  const [selectedPackageId, setSelectedPackageId] = useState(initialPackages[0]?.id ?? "");
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [exportingPackageId, setExportingPackageId] = useState<string | null>(null);

  const selectedPackage = useMemo(
    () => packages.find((assetPackage) => assetPackage.id === selectedPackageId) ?? packages[0] ?? null,
    [packages, selectedPackageId]
  );

  async function refreshPackages() {
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/packages", { cache: "no-store" });
      const payload = (await response.json()) as PackageResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "素材包读取失败");
      }
      const fetchedPackages = payload.packages ?? [];
      setPackages(fetchedPackages);
      setSelectedPackageId((current) => current || fetchedPackages[0]?.id || "");
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("素材包列表已刷新");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "素材包读取失败");
    }
  }

  async function createPackage() {
    if (!selectedScriptId) {
      setError("请先生成并选择一个脚本");
      return;
    }

    setIsCreating(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/packages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scriptId: selectedScriptId,
          name: packageName || undefined
        })
      });
      const payload = (await response.json()) as PackageResponse;
      if (!response.ok || !payload.package) {
        throw new Error(payload.error ?? "素材包创建失败");
      }
      setPackages((current) => [payload.package as AssetPackageRecord, ...current]);
      setSelectedPackageId(payload.package.id);
      setPackageName("");
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("素材包已创建");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "素材包创建失败");
    } finally {
      setIsCreating(false);
    }
  }

  async function exportPackage(packageId: string) {
    setExportingPackageId(packageId);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/packages/${packageId}/export`, { method: "POST" });
      const payload = (await response.json()) as PackageResponse;
      if (!response.ok || !payload.package || !payload.exportJob) {
        throw new Error(payload.error ?? "素材包导出失败");
      }
      const updatedPackage = payload.package;
      setPackages((current) => current.map((assetPackage) => (assetPackage.id === updatedPackage.id ? updatedPackage : assetPackage)));
      setSelectedPackageId(updatedPackage.id);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("Markdown 导出已生成");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "素材包导出失败");
    } finally {
      setExportingPackageId(null);
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">创建交付包</h2>
            <p className="mt-1 text-sm text-slate-500">选择脚本后会快照当前已生成的分析、分镜、字幕、封面、清单和检查结果。</p>
          </div>
          <Badge tone={dataSource === "database" ? "success" : "warning"}>{dataSource === "database" ? "Database" : "Memory"}</Badge>
        </div>

        <div className="space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-slate-500">脚本</span>
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              value={selectedScriptId}
              onChange={(event) => setSelectedScriptId(event.target.value)}
            >
              {scripts.length === 0 ? <option value="">请先在脚本页生成脚本</option> : null}
              {scripts.map((script) => (
                <option key={script.id} value={script.id}>
                  {script.productName} / {script.durationSeconds}s / {script.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-500">素材包名称</span>
            <input
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={packageName}
              onChange={(event) => setPackageName(event.target.value)}
              placeholder="留空则自动使用商品名和脚本时长"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={createPackage} disabled={isCreating || !selectedScriptId}>
            {isCreating ? "创建中" : "创建素材包"}
          </Button>
          <Button variant="secondary" onClick={refreshPackages}>
            刷新列表
          </Button>
        </div>

        {warning ? <div className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
        {message ? <div className="mt-4 rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
        {error ? <div className="mt-4 rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}

        <div className="mt-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-700">已有素材包</h3>
          {packages.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">还没有素材包</div>
          ) : (
            packages.map((assetPackage) => (
              <button
                key={assetPackage.id}
                className={`w-full rounded-lg border p-4 text-left transition ${
                  selectedPackage?.id === assetPackage.id ? "border-blue-300 bg-blue-50" : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
                type="button"
                onClick={() => setSelectedPackageId(assetPackage.id)}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">{assetPackage.name}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {assetPackage.productName} / {assetPackage.itemCount} 项 / {formatDate(assetPackage.createdAt)}
                    </div>
                  </div>
                  <Badge tone={assetPackage.status === "exported" ? "success" : "info"}>{assetPackage.status}</Badge>
                </div>
              </button>
            ))
          )}
        </div>
      </Card>

      <Card>
        {selectedPackage ? (
          <div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold">{selectedPackage.name}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedPackage.productName} / {selectedPackage.scriptTitle ?? "未绑定脚本"} / {selectedPackage.itemCount} 项
                </p>
              </div>
              <Button onClick={() => exportPackage(selectedPackage.id)} disabled={exportingPackageId === selectedPackage.id}>
                {exportingPackageId === selectedPackage.id ? "导出中" : "导出 Markdown"}
              </Button>
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-3">
              <Metric label="素材项" value={String(selectedPackage.itemCount)} />
              <Metric label="导出任务" value={String(selectedPackage.exports.length)} />
              <Metric label="状态" value={selectedPackage.status} />
            </div>

            {selectedPackage.exports.length > 0 ? (
              <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm font-semibold">导出记录</div>
                <div className="mt-3 space-y-2">
                  {selectedPackage.exports.map((exportJob) => (
                    <div key={exportJob.id} className="flex flex-col gap-2 rounded-md bg-white p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <span className="font-medium">{exportJob.format.toUpperCase()}</span>
                        <span className="ml-2 text-slate-500">{formatDate(exportJob.createdAt)}</span>
                      </div>
                      {exportJob.fileUrl ? (
                        <a className="text-sm font-medium text-blue-700 hover:text-blue-800" href={exportJob.fileUrl} target="_blank" rel="noreferrer">
                          打开文件
                        </a>
                      ) : (
                        <Badge tone={exportJob.status === "failed" ? "danger" : "warning"}>{exportJob.status}</Badge>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="mt-5 space-y-3">
              {selectedPackage.items.map((item) => (
                <PackageItemPreview key={item.id} item={item} />
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">创建素材包后会在这里展示快照内容</div>
        )}
      </Card>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-semibold text-slate-900">{value}</div>
    </div>
  );
}

function PackageItemPreview({ item }: { item: AssetPackageItemRecord }) {
  const summary = summarizeItem(item);
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="font-semibold">{item.title}</div>
        <Badge tone="neutral">{item.type}</Badge>
      </div>
      <div className="mt-3 space-y-1 text-sm text-slate-600">
        {summary.map((line) => (
          <div key={line}>{line}</div>
        ))}
      </div>
    </div>
  );
}

function summarizeItem(item: AssetPackageItemRecord): string[] {
  switch (item.type) {
    case "product":
      return [`商品：${item.content.name ?? "-"}`, `类目：${item.content.category ?? "-"}`, `人群：${item.content.audience ?? "-"}`];
    case "analysis":
      return [
        `优势：${readArray(item.content.advantages).length} 条`,
        `购买理由：${readArray(item.content.buyingReasons).length} 条`,
        `内容角度：${readArray(item.content.angles).length} 条`
      ];
    case "script":
      return [`标题：${item.content.title ?? "-"}`, `时长：${item.content.durationSeconds ?? "-"}s`, `段落：${readArray(item.content.sections).length} 段`];
    case "shot_plan":
      return [`分镜：${readArray(item.content.shots).length} 条`];
    case "subtitles":
      return [`字幕：${readArray(item.content.subtitles).length} 条`];
    case "cover_copies":
      return [`封面文案：${readArray(item.content.coverCopies).length} 条`];
    case "shooting_checklist":
      return [`拍摄清单：${readArray(item.content.shootingChecklist).length} 项`];
    case "compliance":
      return [`状态：${item.content.status ?? "-"}`, `风险命中：${readArray(item.content.findings).length} 条`, `相似度峰值：${item.content.maxSimilarityScore ?? 0}%`];
    default:
      return ["已保存为结构化 JSON 快照"];
  }
}

function readArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}
