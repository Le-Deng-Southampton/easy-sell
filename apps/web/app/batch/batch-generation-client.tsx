"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type {
  BatchGenerationRunRecord,
  ProductDetail,
  ProductFeedbackRecord,
  ProductFeedbackSignal,
  ProductFeedbackSummary
} from "@content-growth/types";
import type { BatchGenerationDataSource } from "@/features/batch/batch-generation-repository";

type BatchGenerationResponse = {
  batches?: BatchGenerationRunRecord[];
  batch?: BatchGenerationRunRecord;
  dataSource?: BatchGenerationDataSource;
  warning?: string;
  error?: string;
};

type ProductFeedbackResponse = {
  feedback?: ProductFeedbackRecord[];
  item?: ProductFeedbackRecord;
  summary?: ProductFeedbackSummary;
  dataSource?: BatchGenerationDataSource;
  warning?: string;
  error?: string;
};

const durationOptions = [30, 60, 90] as const;

export function BatchGenerationClient({
  initialProducts,
  initialBatches,
  initialFeedback,
  initialFeedbackSummary,
  initialDataSource,
  initialWarning
}: {
  initialProducts: ProductDetail[];
  initialBatches: BatchGenerationRunRecord[];
  initialFeedback: ProductFeedbackRecord[];
  initialFeedbackSummary: ProductFeedbackSummary;
  initialDataSource: BatchGenerationDataSource;
  initialWarning?: string;
}) {
  const [products] = useState(initialProducts);
  const [batches, setBatches] = useState(initialBatches);
  const [feedback, setFeedback] = useState(initialFeedback);
  const [feedbackSummary, setFeedbackSummary] = useState(initialFeedbackSummary);
  const [feedbackNotes, setFeedbackNotes] = useState<Record<string, string>>({});
  const [feedbackBusyKey, setFeedbackBusyKey] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState(initialProducts[0]?.id ?? "");
  const [generationCount, setGenerationCount] = useState(3);
  const [selectedDurations, setSelectedDurations] = useState<Array<30 | 60 | 90>>([30, 60, 90]);
  const [platform, setPlatform] = useState("通用短视频");
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const selectedProduct = products.find((product) => product.id === selectedProductId) ?? null;
  const visibleBatches = useMemo(
    () => batches.filter((batch) => !selectedProductId || batch.productId === selectedProductId),
    [batches, selectedProductId]
  );
  const latestFeedbackByItem = useMemo(() => {
    const latest = new Map<string, ProductFeedbackRecord>();
    const seen = new Set<string>();
    for (const item of [...feedback].sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())) {
      const key = `${item.snapshot.batchId}:${item.snapshot.itemIndex}`;
      if (!seen.has(key)) {
        seen.add(key);
        if (item.signal === "clear") continue;
        latest.set(key, item);
      }
    }
    return latest;
  }, [feedback]);

  async function generateBatch() {
    if (!selectedProductId) {
      setError("请先选择商品");
      return;
    }
    if (selectedDurations.length === 0) {
      setError("请至少选择一个脚本时长");
      return;
    }

    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/products/${selectedProductId}/batch-generations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generationCount,
          durationOptions: selectedDurations,
          platform
        })
      });
      const payload = (await response.json()) as BatchGenerationResponse;
      if (!response.ok || !payload.batch) {
        throw new Error(payload.error ?? "批量生成失败");
      }
      setBatches((current) => [payload.batch as BatchGenerationRunRecord, ...current.filter((item) => item.id !== payload.batch?.id)]);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage(payload.batch.status === "failed" ? "批量任务已记录失败状态" : "批量脚本已生成");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "批量生成失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function refreshBatches(productId = selectedProductId) {
    if (!productId) {
      return;
    }
    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/products/${productId}/batch-generations`, { cache: "no-store" });
      const payload = (await response.json()) as BatchGenerationResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "批量记录读取失败");
      }
      const fetched = payload.batches ?? [];
      setBatches((current) => [...fetched, ...current.filter((batch) => batch.productId !== productId)]);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("批量记录已刷新");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "批量记录读取失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function refreshFeedback(productId = selectedProductId) {
    setFeedback([]);
    setFeedbackSummary(emptyFeedbackSummary());
    if (!productId) {
      return;
    }
    try {
      const response = await fetch(`/api/products/${productId}/feedback`, { cache: "no-store" });
      const payload = (await response.json()) as ProductFeedbackResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "内容反馈读取失败");
      }
      setFeedback(payload.feedback ?? []);
      setFeedbackSummary(payload.summary ?? emptyFeedbackSummary());
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "内容反馈读取失败");
    }
  }

  async function submitFeedback(batch: BatchGenerationRunRecord, itemIndex: number, signal: ProductFeedbackSignal) {
    const key = `${batch.id}:${itemIndex}`;
    setFeedbackBusyKey(key);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/products/${batch.productId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: batch.id,
          itemIndex,
          signal,
          note: feedbackNotes[key] ?? ""
        })
      });
      const payload = (await response.json()) as ProductFeedbackResponse;
      if (!response.ok || !payload.item) {
        throw new Error(payload.error ?? "内容反馈保存失败");
      }
      setFeedback(payload.feedback ?? [payload.item, ...feedback]);
      setFeedbackSummary(payload.summary ?? emptyFeedbackSummary());
      setFeedbackNotes((current) => ({ ...current, [key]: "" }));
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage(
        signal === "prefer"
          ? "已记住：下一轮继续探索这类方向"
          : signal === "avoid"
            ? "已记住：下一轮减少这类方向"
            : "已撤销当前反馈，历史记录仍然保留"
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "内容反馈保存失败");
    } finally {
      setFeedbackBusyKey(null);
    }
  }

  function toggleDuration(duration: 30 | 60 | 90) {
    setSelectedDurations((current) =>
      current.includes(duration) ? current.filter((item) => item !== duration) : [...current, duration].sort((left, right) => left - right)
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
      <Card>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">创建批量任务</h2>
            <p className="mt-1 text-sm text-slate-500">选择商品、数量、时长和平台，系统会生成内容方向并创建对应脚本。</p>
          </div>
          <Badge tone={dataSource === "database" ? "success" : "warning"}>{dataSource === "database" ? "Database" : "Memory"}</Badge>
        </div>

        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-500">商品</span>
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              value={selectedProductId}
              onChange={(event) => {
                const productId = event.target.value;
                setSelectedProductId(productId);
                setMessage("");
                setError("");
                void refreshFeedback(productId);
              }}
            >
              {products.length === 0 ? <option value="">请先创建商品</option> : null}
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-500">生成数量</span>
              <input
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                min={1}
                max={8}
                type="number"
                value={generationCount}
                onChange={(event) => setGenerationCount(Number(event.target.value))}
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500">平台</span>
              <input
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                value={platform}
                onChange={(event) => setPlatform(event.target.value)}
                placeholder="抖音 / 小红书 / 通用短视频"
              />
            </label>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500">脚本时长</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {durationOptions.map((duration) => (
                <label key={duration} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
                  <input
                    checked={selectedDurations.includes(duration)}
                    onChange={() => toggleDuration(duration)}
                    type="checkbox"
                  />
                  {duration} 秒
                </label>
              ))}
            </div>
          </div>

          {selectedProduct ? (
            <div className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">
              <div className="font-medium text-slate-800">{selectedProduct.name}</div>
              <div className="mt-1">人群：{selectedProduct.audience || "未填写"}</div>
              <div className="mt-1">场景：{selectedProduct.scenario || "未填写"}</div>
            </div>
          ) : null}

          {warning ? <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
          {message ? <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
          {error ? <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}

          <div className="flex flex-wrap gap-2">
            <Button onClick={generateBatch} disabled={isLoading || !selectedProductId}>
              {isLoading ? "生成中" : "生成批量脚本"}
            </Button>
            <Button variant="secondary" onClick={() => refreshBatches()} disabled={isLoading || !selectedProductId}>
              刷新记录
            </Button>
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          <Card>
            <div className="text-xs text-slate-500">批量任务</div>
            <div className="mt-2 text-2xl font-semibold">{visibleBatches.length}</div>
          </Card>
          <Card>
            <div className="text-xs text-slate-500">脚本草稿</div>
            <div className="mt-2 text-2xl font-semibold">{visibleBatches.reduce((sum, batch) => sum + batch.itemCount, 0)}</div>
          </Card>
          <Card>
            <div className="text-xs text-slate-500">最近状态</div>
            <div className="mt-2 text-lg font-semibold">{visibleBatches[0]?.status ?? "暂无"}</div>
          </Card>
          <Card>
            <div className="text-xs text-slate-500">有效反馈</div>
            <div className="mt-2 text-2xl font-semibold">{feedbackSummary.activeCount}</div>
            <div className="mt-1 text-xs text-slate-500">继续 {feedbackSummary.preferCount} · 减少 {feedbackSummary.avoidCount}</div>
          </Card>
        </div>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">批量记录</h2>
            <Badge tone="info">{visibleBatches.length}</Badge>
          </div>
          <div className="space-y-3">
            {visibleBatches.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">当前商品还没有批量生成记录</div>
            ) : (
              visibleBatches.map((batch) => (
                <BatchRecord
                  key={batch.id}
                  batch={batch}
                  feedbackByItem={latestFeedbackByItem}
                  feedbackNotes={feedbackNotes}
                  feedbackBusyKey={feedbackBusyKey}
                  onFeedback={submitFeedback}
                  onFeedbackNoteChange={(key, note) => setFeedbackNotes((current) => ({ ...current, [key]: note }))}
                />
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function BatchRecord({
  batch,
  feedbackByItem,
  feedbackNotes,
  feedbackBusyKey,
  onFeedback,
  onFeedbackNoteChange
}: {
  batch: BatchGenerationRunRecord;
  feedbackByItem: Map<string, ProductFeedbackRecord>;
  feedbackNotes: Record<string, string>;
  feedbackBusyKey: string | null;
  onFeedback: (batch: BatchGenerationRunRecord, itemIndex: number, signal: ProductFeedbackSignal) => Promise<void>;
  onFeedbackNoteChange: (key: string, note: string) => void;
}) {
  const tone = batch.status === "succeeded" ? "success" : batch.status === "failed" ? "danger" : "warning";
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-semibold">{batch.productName}</div>
          <div className="mt-1 text-xs text-slate-500">
            {batch.model} · {new Date(batch.createdAt).toLocaleString()}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {batch.feedbackSignalsUsed > 0 ? <Badge tone="info">已吸收 {batch.feedbackSignalsUsed} 条反馈</Badge> : null}
          <Badge tone={tone}>{batch.status}</Badge>
        </div>
      </div>
      {batch.error ? <div className="mt-3 rounded-md bg-rose-50 p-3 text-sm text-rose-800">{batch.error}</div> : null}
      <div className="mt-3 space-y-2">
        {batch.items.map((item, index) => {
          const feedbackKey = `${batch.id}:${index}`;
          const currentFeedback = feedbackByItem.get(feedbackKey);
          const isSaving = feedbackBusyKey === feedbackKey;
          return (
          <div key={`${batch.id}-${index}`} className="rounded-md bg-slate-50 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-medium text-slate-800">{item.angle}</div>
              <div className="flex gap-2">
                <Badge tone="info">{item.durationSeconds}s</Badge>
                <Badge tone={item.assetTaskStatus === "failed" ? "danger" : "warning"}>{item.assetTaskStatus}</Badge>
              </div>
            </div>
            <div className="mt-1 text-slate-600">{item.scriptBrief}</div>
            {item.scriptTitle ? <div className="mt-2 text-xs text-slate-500">脚本：{item.scriptTitle}</div> : null}
            <div className="mt-3 border-t border-slate-200 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-slate-500">这个方向是否值得下一轮继续？</div>
                {currentFeedback ? (
                  <Badge tone={currentFeedback.signal === "prefer" ? "success" : "warning"}>
                    {currentFeedback.signal === "prefer" ? "继续探索" : "减少这类"}
                  </Badge>
                ) : null}
              </div>
              <div className="mt-2 flex flex-col gap-2 md:flex-row">
                <input
                  className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                  maxLength={200}
                  placeholder="补充原因（可选，会进入下一轮生成上下文）"
                  value={feedbackNotes[feedbackKey] ?? ""}
                  onChange={(event) => onFeedbackNoteChange(feedbackKey, event.target.value)}
                />
                <div className="flex gap-2">
                  <Button variant="secondary" disabled={isSaving} onClick={() => void onFeedback(batch, index, "prefer")}>继续探索</Button>
                  <Button variant="ghost" disabled={isSaving} onClick={() => void onFeedback(batch, index, "avoid")}>减少这类</Button>
                  {currentFeedback ? <Button variant="ghost" disabled={isSaving} onClick={() => void onFeedback(batch, index, "clear")}>撤销</Button> : null}
                </div>
              </div>
              {currentFeedback?.note ? <div className="mt-2 text-xs text-slate-500">最近原因：{currentFeedback.note}</div> : null}
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}

function emptyFeedbackSummary(): ProductFeedbackSummary {
  return {
    activeCount: 0,
    preferCount: 0,
    avoidCount: 0,
    preferredDirections: [],
    avoidedDirections: []
  };
}
