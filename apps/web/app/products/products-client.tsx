"use client";

import { ChangeEvent, FormEvent, useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type { ProductDetail, ProductMutationInput, ProductStatus } from "@content-growth/types";
import type { ProductDataSource } from "@/features/products/product-repository";

type ProductFormState = {
  name: string;
  category: string;
  price: string;
  brandTone: string;
  status: ProductStatus;
  sellingPoints: string;
  audiences: string;
  scenarios: string;
};

type ProductListResponse = {
  products?: ProductDetail[];
  product?: ProductDetail;
  dataSource?: ProductDataSource;
  warning?: string;
  error?: string;
};

const emptyForm: ProductFormState = {
  name: "",
  category: "",
  price: "",
  brandTone: "",
  status: "ready",
  sellingPoints: "",
  audiences: "",
  scenarios: ""
};

const statusMeta: Record<ProductStatus, { label: string; tone: "neutral" | "success" | "warning" | "info" }> = {
  draft: { label: "草稿", tone: "neutral" },
  ready: { label: "可分析", tone: "info" },
  analyzing: { label: "分析中", tone: "warning" },
  completed: { label: "已完成", tone: "success" }
};

export function ProductsClient({
  initialProducts,
  initialDataSource,
  initialWarning
}: {
  initialProducts: ProductDetail[];
  initialDataSource: ProductDataSource;
  initialWarning?: string;
}) {
  const [products, setProducts] = useState<ProductDetail[]>(initialProducts);
  const [dataSource, setDataSource] = useState<ProductDataSource>(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [form, setForm] = useState<ProductFormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadingProductId, setUploadingProductId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const sortedProducts = useMemo(
    () => [...products].sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()),
    [products]
  );

  async function refreshProducts() {
    setIsLoading(true);
    setError("");

    try {
      const response = await fetch("/api/products", { cache: "no-store" });
      const payload = (await response.json()) as ProductListResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "商品列表读取失败");
      }

      setProducts(payload.products ?? []);
      setDataSource(payload.dataSource ?? "memory");
      setWarning(payload.warning ?? "");
      setMessage("商品列表已刷新");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "商品列表读取失败");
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
      const payload = formToPayload(form);
      const response = await fetch(editingId ? `/api/products/${editingId}` : "/api/products", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = (await response.json()) as ProductListResponse;
      if (!response.ok || !result.product) {
        throw new Error(result.error ?? "商品保存失败");
      }

      setProducts((current) => {
        const next = current.filter((product) => product.id !== result.product?.id);
        return [result.product as ProductDetail, ...next];
      });
      setDataSource(result.dataSource ?? dataSource);
      setWarning(result.warning ?? "");
      setForm(emptyForm);
      setEditingId(null);
      setMessage(editingId ? "商品档案已更新" : "商品档案已创建");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "商品保存失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDelete(productId: string) {
    const product = products.find((item) => item.id === productId);
    if (!product || !window.confirm(`确认删除「${product.name}」？`)) {
      return;
    }

    setIsLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/products/${productId}`, { method: "DELETE" });
      const result = (await response.json()) as ProductListResponse;
      if (!response.ok) {
        throw new Error(result.error ?? "商品删除失败");
      }

      setProducts((current) => current.filter((item) => item.id !== productId));
      setDataSource(result.dataSource ?? dataSource);
      setWarning(result.warning ?? "");
      if (editingId === productId) {
        resetForm();
      }
      setMessage("商品档案已删除");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "商品删除失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleImageUpload(productId: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setUploadingProductId(productId);
    setError("");
    setMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch(`/api/products/${productId}/images`, {
        method: "POST",
        body: formData
      });
      const result = (await response.json()) as ProductListResponse;
      if (!response.ok || !result.product) {
        throw new Error(result.error ?? "图片上传失败");
      }

      replaceProduct(result.product);
      setDataSource(result.dataSource ?? dataSource);
      setWarning(result.warning ?? "");
      setMessage("商品图片已上传");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "图片上传失败");
    } finally {
      setUploadingProductId(null);
    }
  }

  async function handleImageDelete(productId: string, imageId: string) {
    setUploadingProductId(productId);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/products/${productId}/images/${imageId}`, { method: "DELETE" });
      const result = (await response.json()) as ProductListResponse;
      if (!response.ok || !result.product) {
        throw new Error(result.error ?? "图片删除失败");
      }

      replaceProduct(result.product);
      setDataSource(result.dataSource ?? dataSource);
      setWarning(result.warning ?? "");
      setMessage("商品图片已删除");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "图片删除失败");
    } finally {
      setUploadingProductId(null);
    }
  }

  function startEditing(product: ProductDetail) {
    setEditingId(product.id);
    setForm({
      name: product.name,
      category: product.category,
      price: product.price,
      brandTone: product.brandTone,
      status: product.status,
      sellingPoints: product.sellingPoints.map((point) => [point.title, point.description].filter(Boolean).join(" - ")).join("\n"),
      audiences: product.audiences.map((audience) => audience.name).join("\n"),
      scenarios: product.scenarios.map((scenario) => [scenario.name, scenario.description].filter(Boolean).join(" - ")).join("\n")
    });
    setMessage("");
    setError("");
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setError("");
  }

  function replaceProduct(product: ProductDetail) {
    setProducts((current) => {
      const next = current.filter((item) => item.id !== product.id);
      return [product, ...next];
    });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
      <Card>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{editingId ? "编辑商品" : "创建商品"}</h2>
            <p className="mt-1 text-sm text-slate-500">商品档案会作为后续分析、脚本和素材包生成的统一输入。</p>
          </div>
          <Badge tone={dataSource === "database" ? "success" : "warning"}>{dataSource === "database" ? "Database" : "Memory"}</Badge>
        </div>

        <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
          <Field label="商品名称" required>
            <input
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="例如：茶树控油净痘精华液"
            />
          </Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="类目" required>
              <input
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                value={form.category}
                onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                placeholder="美妆 / 小家电 / 食品"
              />
            </Field>
            <Field label="价格">
              <input
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                value={form.price}
                onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))}
                placeholder="129"
              />
            </Field>
          </div>
          <Field label="品牌语气">
            <input
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={form.brandTone}
              onChange={(event) => setForm((current) => ({ ...current, brandTone: event.target.value }))}
              placeholder="专业、克制、可信"
            />
          </Field>
          <Field label="商品状态">
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              value={form.status}
              onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as ProductStatus }))}
            >
              {Object.entries(statusMeta).map(([status, meta]) => (
                <option key={status} value={status}>
                  {meta.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="卖点">
            <textarea
              className="mt-1 min-h-24 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              value={form.sellingPoints}
              onChange={(event) => setForm((current) => ({ ...current, sellingPoints: event.target.value }))}
              placeholder={"每行一个卖点，可写成：控油清爽 - 适合短视频场景演示"}
            />
          </Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="目标人群">
              <textarea
                className="mt-1 min-h-20 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                value={form.audiences}
                onChange={(event) => setForm((current) => ({ ...current, audiences: event.target.value }))}
                placeholder="每行一个人群"
              />
            </Field>
            <Field label="使用场景">
              <textarea
                className="mt-1 min-h-20 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                value={form.scenarios}
                onChange={(event) => setForm((current) => ({ ...current, scenarios: event.target.value }))}
                placeholder="每行一个场景"
              />
            </Field>
          </div>

          {warning ? <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
          {message ? <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
          {error ? <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading}>
              {editingId ? "保存修改" : "保存商品档案"}
            </Button>
            {editingId ? (
              <Button variant="secondary" onClick={resetForm} disabled={isLoading}>
                取消编辑
              </Button>
            ) : null}
            <Button variant="ghost" onClick={refreshProducts} disabled={isLoading}>
              刷新列表
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">商品列表</h2>
            <p className="mt-1 text-sm text-slate-500">当前组织下共有 {products.length} 个商品档案。</p>
          </div>
          <Badge tone="info">组织隔离</Badge>
        </div>

        <div className="space-y-3">
          {sortedProducts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">暂无商品档案</div>
          ) : (
            sortedProducts.map((product) => (
              <div key={product.id} className="rounded-lg border border-slate-200 p-4">
                <div className="grid gap-4 md:grid-cols-[120px_1fr]">
                  <div className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                    {product.images[0] ? (
                      <img className="h-full w-full object-cover" src={product.images[0].fileUrl} alt={product.name} />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-slate-400">暂无图片</div>
                    )}
                  </div>
                  <div>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="font-semibold">{product.name}</div>
                        <div className="mt-1 text-sm text-slate-500">
                          {product.category}
                          {product.price ? ` · ￥${product.price}` : ""}
                        </div>
                      </div>
                      <Badge tone={statusMeta[product.status].tone}>{statusMeta[product.status].label}</Badge>
                    </div>

                    <div className="mt-3 grid gap-2 text-sm text-slate-600 md:grid-cols-2">
                      <span>人群：{product.audience}</span>
                      <span>场景：{product.scenario}</span>
                      <span>品牌语气：{product.brandTone || "未设置"}</span>
                      <span>卖点：{product.sellingPoints.length || 0} 条</span>
                    </div>

                    {product.sellingPoints.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {product.sellingPoints.slice(0, 4).map((point) => (
                          <span key={point.id} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                            {point.title}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    {product.images.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {product.images.map((image) => (
                          <div key={image.id} className="group relative h-14 w-14 overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                            <img className="h-full w-full object-cover" src={image.fileUrl} alt={image.fileName} />
                            <button
                              className="absolute inset-x-0 bottom-0 bg-slate-950/75 py-0.5 text-[10px] text-white opacity-0 transition group-hover:opacity-100"
                              type="button"
                              onClick={() => handleImageDelete(product.id, image.id)}
                              disabled={uploadingProductId === product.id}
                            >
                              删除
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={() => startEditing(product)} disabled={isLoading || uploadingProductId === product.id}>
                        编辑
                      </Button>
                      <Button variant="ghost" onClick={() => handleDelete(product.id)} disabled={isLoading || uploadingProductId === product.id}>
                        删除
                      </Button>
                      <label className="inline-flex cursor-pointer rounded-md bg-slate-100 px-3 py-2 text-sm font-medium text-slate-900 transition hover:bg-slate-200">
                        {uploadingProductId === product.id ? "上传中" : "上传图片"}
                        <input
                          className="sr-only"
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          disabled={uploadingProductId === product.id}
                          onChange={(event) => handleImageUpload(product.id, event)}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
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

function formToPayload(form: ProductFormState): ProductMutationInput {
  return {
    name: form.name,
    category: form.category,
    price: form.price,
    brandTone: form.brandTone,
    status: form.status,
    sellingPoints: lines(form.sellingPoints).map((line) => {
      const [title, ...descriptionParts] = line.split(" - ");
      return { title, description: descriptionParts.join(" - ") };
    }),
    audiences: lines(form.audiences).map((name) => ({ name })),
    scenarios: lines(form.scenarios).map((line) => {
      const [name, ...descriptionParts] = line.split(" - ");
      return { name, description: descriptionParts.join(" - ") };
    })
  };
}

function lines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
