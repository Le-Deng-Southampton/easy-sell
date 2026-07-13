"use client";

import { FormEvent, useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type {
  TemplateLibraryKind,
  TemplateLibraryMutationInput,
  TemplateLibraryOverview
} from "@content-growth/types";
import type { TemplateLibraryDataSource } from "@/features/templates/template-library-repository";

type TemplateResponse = {
  templates?: TemplateLibraryOverview;
  item?: TemplateLibraryOverview[keyof TemplateLibraryOverview][number];
  deleted?: true;
  dataSource?: TemplateLibraryDataSource;
  warning?: string;
  error?: string;
};

type TemplateFormState = {
  kind: TemplateLibraryKind;
  category: string;
  type: string;
  label: string;
  name: string;
  examples: string;
  painPoints: string;
  content: string;
  rules: string;
  isActive: boolean;
};

const emptyForm: TemplateFormState = {
  kind: "category",
  category: "通用",
  type: "script_structure",
  label: "",
  name: "",
  examples: "",
  painPoints: "",
  content: JSON.stringify({ hook: "场景痛点", proof: "可信证明", cta: "自然行动引导" }, null, 2),
  rules: JSON.stringify({ tone: "清楚、克制、可信", avoid: ["绝对化", "贬低竞品"] }, null, 2),
  isActive: true
};

const kindLabels: Record<TemplateLibraryKind, string> = {
  category: "类目结构",
  "selling-point": "卖点库",
  audience: "人群库",
  scenario: "场景库",
  "brand-voice": "品牌语气"
};

export function TemplatesClient({
  initialTemplates,
  initialDataSource,
  initialWarning
}: {
  initialTemplates: TemplateLibraryOverview;
  initialDataSource: TemplateLibraryDataSource;
  initialWarning?: string;
}) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [form, setForm] = useState<TemplateFormState>(emptyForm);
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const totals = useMemo(
    () => ({
      category: templates.categoryTemplates.length,
      "selling-point": templates.sellingPoints.length,
      audience: templates.audiences.length,
      scenario: templates.scenarios.length,
      "brand-voice": templates.brandVoices.length
    }),
    [templates]
  );

  async function refreshTemplates() {
    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/templates", { cache: "no-store" });
      const payload = (await response.json()) as TemplateResponse;
      if (!response.ok || !payload.templates) {
        throw new Error(payload.error ?? "模板库读取失败");
      }
      setTemplates(payload.templates);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("模板库已刷新");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "模板库读取失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function createTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formToPayload(form))
      });
      const payload = (await response.json()) as TemplateResponse;
      if (!response.ok || !payload.item) {
        throw new Error(payload.error ?? "模板创建失败");
      }
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setForm({ ...emptyForm, kind: form.kind, category: form.category });
      setMessage("模板已创建");
      await refreshTemplates();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "模板创建失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function deleteTemplate(kind: TemplateLibraryKind, id: string) {
    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/templates/${kind}/${id}`, { method: "DELETE" });
      const payload = (await response.json()) as TemplateResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "模板删除失败");
      }
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("模板已删除");
      await refreshTemplates();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "模板删除失败");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
      <Card>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">新增模板</h2>
            <p className="mt-1 text-sm text-slate-500">模板库会作为商品分析、脚本和改写的可复用内容资产。</p>
          </div>
          <Badge tone={dataSource === "database" ? "success" : "warning"}>{dataSource === "database" ? "Database" : "Memory"}</Badge>
        </div>

        <form className="mt-4 space-y-3" onSubmit={createTemplate}>
          <Field label="模板类型">
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              value={form.kind}
              onChange={(event) => setForm((current) => ({ ...current, kind: event.target.value as TemplateLibraryKind }))}
            >
              {Object.entries(kindLabels).map(([kind, label]) => (
                <option key={kind} value={kind}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="类目">
              <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} />
            </Field>
            <Field label="结构类型">
              <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))} />
            </Field>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="卖点标签">
              <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={form.label} onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))} placeholder="适用于卖点库" />
            </Field>
            <Field label="名称">
              <input className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="人群/场景/品牌语气名称" />
            </Field>
          </div>
          <Field label="示例">
            <textarea className="mt-1 min-h-20 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={form.examples} onChange={(event) => setForm((current) => ({ ...current, examples: event.target.value }))} placeholder="每行一个示例，适用于卖点库和场景库" />
          </Field>
          <Field label="痛点">
            <textarea className="mt-1 min-h-20 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" value={form.painPoints} onChange={(event) => setForm((current) => ({ ...current, painPoints: event.target.value }))} placeholder="每行一个痛点，适用于人群库" />
          </Field>
          <Field label="类目结构 JSON">
            <textarea className="mt-1 min-h-28 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs" value={form.content} onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))} />
          </Field>
          <Field label="品牌语气 JSON">
            <textarea className="mt-1 min-h-28 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs" value={form.rules} onChange={(event) => setForm((current) => ({ ...current, rules: event.target.value }))} />
          </Field>

          {warning ? <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
          {message ? <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
          {error ? <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading}>
              创建模板
            </Button>
            <Button variant="secondary" onClick={refreshTemplates} disabled={isLoading}>
              刷新
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-5">
        <div className="grid gap-3 md:grid-cols-5">
          {Object.entries(kindLabels).map(([kind, label]) => (
            <Card key={kind}>
              <div className="text-xs text-slate-500">{label}</div>
              <div className="mt-2 text-2xl font-semibold">{totals[kind as TemplateLibraryKind]}</div>
            </Card>
          ))}
        </div>

        <TemplateSection title="类目结构" kind="category" items={templates.categoryTemplates} onDelete={deleteTemplate} />
        <TemplateSection title="卖点库" kind="selling-point" items={templates.sellingPoints} onDelete={deleteTemplate} />
        <TemplateSection title="人群库" kind="audience" items={templates.audiences} onDelete={deleteTemplate} />
        <TemplateSection title="场景库" kind="scenario" items={templates.scenarios} onDelete={deleteTemplate} />
        <TemplateSection title="品牌语气" kind="brand-voice" items={templates.brandVoices} onDelete={deleteTemplate} />
      </div>
    </div>
  );
}

function TemplateSection({
  title,
  kind,
  items,
  onDelete
}: {
  title: string;
  kind: TemplateLibraryKind;
  items: TemplateLibraryOverview[keyof TemplateLibraryOverview];
  onDelete: (kind: TemplateLibraryKind, id: string) => void;
}) {
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Badge tone="info">{items.length}</Badge>
      </div>
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-md border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">暂无模板</div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="rounded-md border border-slate-200 p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium">{describeTemplateItem(item)}</div>
                  <div className="mt-1 text-xs text-slate-500">{item.createdAt.slice(0, 10)}</div>
                </div>
                <Button variant="ghost" onClick={() => onDelete(kind, item.id)}>
                  删除
                </Button>
              </div>
              <pre className="mt-3 max-h-36 overflow-auto rounded bg-slate-50 p-3 text-xs text-slate-600">{JSON.stringify(item, null, 2)}</pre>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function describeTemplateItem(item: TemplateLibraryOverview[keyof TemplateLibraryOverview][number]): string {
  if ("label" in item) {
    return `${item.category} / ${item.label}`;
  }
  if ("name" in item && "category" in item) {
    return `${item.category} / ${item.name}`;
  }
  if ("name" in item) {
    return item.name;
  }
  return `${item.category} / ${item.type}`;
}

function formToPayload(form: TemplateFormState): TemplateLibraryMutationInput {
  return {
    kind: form.kind,
    category: form.category,
    type: form.type,
    label: form.label,
    name: form.name,
    examples: form.examples,
    painPoints: form.painPoints,
    content: parseJson(form.content, "类目结构 JSON"),
    rules: parseJson(form.rules, "品牌语气 JSON"),
    isActive: form.isActive
  };
}

function parseJson(value: string, label: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(value || "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new Error(`${label} 必须是 JSON 对象`);
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`${label} 解析失败：${error.message}`);
    }
    throw new Error(`${label} 解析失败`);
  }
}
