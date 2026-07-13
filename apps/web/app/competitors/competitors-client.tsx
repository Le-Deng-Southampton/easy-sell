"use client";

import { FormEvent, useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type { CompetitorBreakdownRecord, CompetitorReferenceInput, CompetitorReferenceRecord, ProductDetail } from "@content-growth/types";
import type { CompetitorDataSource } from "@/features/competitors/competitor-repository";

type CompetitorFormState = {
  productId: string;
  platform: string;
  sourceUrl: string;
  title: string;
  coverCopy: string;
  speech: string;
  subtitles: string;
  notes: string;
  likes: string;
  comments: string;
  shares: string;
  metricNotes: string;
  tags: string;
};

type CompetitorResponse = {
  references?: CompetitorReferenceRecord[];
  reference?: CompetitorReferenceRecord;
  breakdown?: CompetitorBreakdownRecord | null;
  dataSource?: CompetitorDataSource;
  warning?: string;
  error?: string;
  deleted?: true;
};

const emptyForm: CompetitorFormState = {
  productId: "",
  platform: "",
  sourceUrl: "",
  title: "",
  coverCopy: "",
  speech: "",
  subtitles: "",
  notes: "",
  likes: "",
  comments: "",
  shares: "",
  metricNotes: "",
  tags: ""
};

export function CompetitorsClient({
  initialProducts,
  initialReferences,
  initialDataSource,
  initialWarning
}: {
  initialProducts: ProductDetail[];
  initialReferences: CompetitorReferenceRecord[];
  initialDataSource: CompetitorDataSource;
  initialWarning?: string;
}) {
  const [products] = useState(initialProducts);
  const [references, setReferences] = useState(initialReferences);
  const [breakdowns, setBreakdowns] = useState<Record<string, CompetitorBreakdownRecord>>({});
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [form, setForm] = useState<CompetitorFormState>({
    ...emptyForm,
    productId: initialProducts[0]?.id ?? ""
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const sortedReferences = useMemo(
    () => [...references].sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()),
    [references]
  );

  async function refreshReferences() {
    setIsLoading(true);
    setError("");
    try {
      const response = await fetch("/api/competitors", { cache: "no-store" });
      const payload = (await response.json()) as CompetitorResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "竞品参考读取失败");
      }
      setReferences(payload.references ?? []);
      setDataSource(payload.dataSource ?? "memory");
      setWarning(payload.warning ?? "");
      setMessage("竞品参考列表已刷新");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "竞品参考读取失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(editingId ? `/api/competitors/${editingId}` : "/api/competitors", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formToPayload(form))
      });
      const payload = (await response.json()) as CompetitorResponse;
      if (!response.ok || !payload.reference) {
        throw new Error(payload.error ?? "竞品参考保存失败");
      }

      replaceReference(payload.reference);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setForm({ ...emptyForm, productId: products[0]?.id ?? "" });
      setEditingId(null);
      setMessage(editingId ? "竞品参考已更新" : "竞品参考已保存");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "竞品参考保存失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDelete(referenceId: string) {
    const reference = references.find((item) => item.id === referenceId);
    if (!reference || !window.confirm(`确认删除「${reference.content.title || reference.sourceUrl || reference.productName}」？`)) {
      return;
    }

    setIsLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/competitors/${referenceId}`, { method: "DELETE" });
      const payload = (await response.json()) as CompetitorResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "竞品参考删除失败");
      }
      setReferences((current) => current.filter((item) => item.id !== referenceId));
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      if (editingId === referenceId) {
        resetForm();
      }
      setMessage("竞品参考已删除");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "竞品参考删除失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGenerateBreakdown(referenceId: string) {
    setIsLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/competitors/${referenceId}/breakdown`, { method: "POST" });
      const payload = (await response.json()) as CompetitorResponse;
      if (!response.ok || !payload.breakdown) {
        throw new Error(payload.error ?? "竞品拆解生成失败");
      }
      setBreakdowns((current) => ({ ...current, [referenceId]: payload.breakdown as CompetitorBreakdownRecord }));
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      await refreshReferences();
      setMessage("竞品结构拆解已生成");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "竞品拆解生成失败");
    } finally {
      setIsLoading(false);
    }
  }

  function startEditing(reference: CompetitorReferenceRecord) {
    setEditingId(reference.id);
    setForm({
      productId: reference.productId,
      platform: reference.platform,
      sourceUrl: reference.sourceUrl,
      title: reference.content.title,
      coverCopy: reference.content.coverCopy,
      speech: reference.content.speech,
      subtitles: reference.content.subtitles,
      notes: reference.notes,
      likes: reference.metric.likes === null ? "" : String(reference.metric.likes),
      comments: reference.metric.comments === null ? "" : String(reference.metric.comments),
      shares: reference.metric.shares === null ? "" : String(reference.metric.shares),
      metricNotes: reference.metric.notes,
      tags: reference.tags.map((tag) => [tag.type, tag.value, tag.confidence ?? ""].join(":")).join("\n")
    });
    setMessage("");
    setError("");
  }

  function resetForm() {
    setEditingId(null);
    setForm({ ...emptyForm, productId: products[0]?.id ?? "" });
    setMessage("");
    setError("");
  }

  function replaceReference(reference: CompetitorReferenceRecord) {
    setReferences((current) => [reference, ...current.filter((item) => item.id !== reference.id)]);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
      <Card>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{editingId ? "编辑参考内容" : "手动录入参考内容"}</h2>
            <p className="mt-1 text-sm text-slate-500">只保存用户主动提供的公开内容和结构标签，不自动抓取平台数据。</p>
          </div>
          <Badge tone={dataSource === "database" ? "success" : "warning"}>{dataSource === "database" ? "Database" : "Memory"}</Badge>
        </div>

        <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
          <Field label="关联商品" required>
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              value={form.productId}
              onChange={(event) => setForm((current) => ({ ...current, productId: event.target.value }))}
            >
              {products.length === 0 ? <option value="">请先创建商品</option> : null}
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid gap-3 md:grid-cols-2">
            <Field label="平台">
              <input
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                value={form.platform}
                onChange={(event) => setForm((current) => ({ ...current, platform: event.target.value }))}
                placeholder="抖音 / 小红书 / 视频号"
              />
            </Field>
            <Field label="公开参考链接">
              <input
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                value={form.sourceUrl}
                onChange={(event) => setForm((current) => ({ ...current, sourceUrl: event.target.value }))}
                placeholder="用户手动提供的 URL"
              />
            </Field>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <Field label="标题">
              <input
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                placeholder="参考内容标题"
              />
            </Field>
            <Field label="封面文案">
              <input
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                value={form.coverCopy}
                onChange={(event) => setForm((current) => ({ ...current, coverCopy: event.target.value }))}
                placeholder="封面文字，由用户手动提供"
              />
            </Field>
          </div>

          <Field label="口播 / 字幕 / 评论摘要">
            <textarea
              className="mt-1 min-h-28 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={form.speech}
              onChange={(event) => setForm((current) => ({ ...current, speech: event.target.value }))}
              placeholder="口播或评论摘要"
            />
          </Field>
          <Field label="字幕">
            <textarea
              className="mt-1 min-h-20 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={form.subtitles}
              onChange={(event) => setForm((current) => ({ ...current, subtitles: event.target.value }))}
              placeholder="字幕文本，可留空"
            />
          </Field>

          <div className="grid gap-3 md:grid-cols-3">
            <Field label="点赞">
              <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={form.likes} onChange={(event) => setForm((current) => ({ ...current, likes: event.target.value }))} />
            </Field>
            <Field label="评论">
              <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={form.comments} onChange={(event) => setForm((current) => ({ ...current, comments: event.target.value }))} />
            </Field>
            <Field label="分享">
              <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={form.shares} onChange={(event) => setForm((current) => ({ ...current, shares: event.target.value }))} />
            </Field>
          </div>

          <Field label="结构标签">
            <textarea
              className="mt-1 min-h-20 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={form.tags}
              onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))}
              placeholder={"每行一个标签：hook:痛点开场:0.8"}
            />
          </Field>
          <Field label="备注">
            <textarea
              className="mt-1 min-h-20 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={form.notes}
              onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
              placeholder="为什么值得参考、需规避什么表达"
            />
          </Field>

          {warning ? <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
          {message ? <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
          {error ? <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading || products.length === 0}>
              {editingId ? "保存修改" : "保存竞品参考"}
            </Button>
            {editingId ? (
              <Button variant="secondary" onClick={resetForm} disabled={isLoading}>
                取消编辑
              </Button>
            ) : null}
            <Button variant="ghost" onClick={refreshReferences} disabled={isLoading}>
              刷新列表
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-5">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">合规边界</h2>
            <Badge tone="warning">不抓取</Badge>
          </div>
          <ul className="mt-4 space-y-3 text-sm text-slate-600">
            <li>不绕过登录、验证码或反爬机制。</li>
            <li>不复制竞品标题、字幕、口播、画面和品牌表达。</li>
            <li>公开互动数据由用户手动补充，未来只通过官方授权接口获取。</li>
            <li>“爆款结构参考”只拆解结构，不搬运内容。</li>
          </ul>
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">参考内容列表</h2>
              <p className="mt-1 text-sm text-slate-500">当前组织下共有 {references.length} 条竞品参考。</p>
            </div>
            <Badge tone="info">结构拆解输入</Badge>
          </div>
          <div className="space-y-3">
            {sortedReferences.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">暂无竞品参考</div>
            ) : (
              sortedReferences.map((reference) => (
                <div key={reference.id} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="font-semibold">{reference.content.title || reference.content.coverCopy || "未命名参考"}</div>
                      <div className="mt-1 text-sm text-slate-500">
                        {reference.productName}
                        {reference.platform ? ` · ${reference.platform}` : ""}
                      </div>
                    </div>
                    <Badge tone="neutral">{reference.tags.length} tags</Badge>
                  </div>
                  {reference.sourceUrl ? <div className="mt-2 truncate text-sm text-blue-700">{reference.sourceUrl}</div> : null}
                  <p className="mt-3 line-clamp-3 text-sm text-slate-600">
                    {reference.content.speech || reference.content.subtitles || reference.notes || "未填写正文内容"}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1">赞 {reference.metric.likes ?? "-"}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1">评 {reference.metric.comments ?? "-"}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1">转 {reference.metric.shares ?? "-"}</span>
                    {reference.tags.slice(0, 4).map((tag) => (
                      <span key={tag.id} className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-700">
                        {tag.type}:{tag.value}
                      </span>
                    ))}
                  </div>
                  {breakdowns[reference.id] ? (
                    <div className="mt-4 rounded-md border border-blue-100 bg-blue-50 p-3 text-sm text-slate-700">
                      <div className="font-medium text-blue-900">AI 结构拆解：{breakdowns[reference.id].hookType || "未识别开场"}</div>
                      <div className="mt-2 text-xs text-slate-600">{breakdowns[reference.id].structureSteps.join(" / ")}</div>
                      {breakdowns[reference.id].conversionPattern ? (
                        <div className="mt-2 text-xs text-slate-600">转化模式：{breakdowns[reference.id].conversionPattern}</div>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => handleGenerateBreakdown(reference.id)} disabled={isLoading}>
                      AI 拆解
                    </Button>
                    <Button variant="secondary" onClick={() => startEditing(reference)} disabled={isLoading}>
                      编辑
                    </Button>
                    <Button variant="ghost" onClick={() => handleDelete(reference.id)} disabled={isLoading}>
                      删除
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Field({ label, children, required = false }: { label: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-500">
        {label}
        {required ? <span className="text-rose-600"> *</span> : null}
      </span>
      {children}
    </label>
  );
}

function formToPayload(form: CompetitorFormState): CompetitorReferenceInput {
  return {
    productId: form.productId,
    platform: form.platform,
    sourceUrl: form.sourceUrl,
    title: form.title,
    coverCopy: form.coverCopy,
    speech: form.speech,
    subtitles: form.subtitles,
    notes: form.notes,
    likes: parseOptionalNumber(form.likes),
    comments: parseOptionalNumber(form.comments),
    shares: parseOptionalNumber(form.shares),
    metricNotes: form.metricNotes,
    tags: parseTags(form.tags)
  };
}

function parseOptionalNumber(value: string): number | undefined {
  const trimmed = value.trim();
  return trimmed ? Number(trimmed) : undefined;
}

function parseTags(value: string): CompetitorReferenceInput["tags"] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [type, tagValue, confidence] = line.split(":");
      return {
        type,
        value: tagValue,
        confidence: confidence ? Number(confidence) : null
      };
    });
}
