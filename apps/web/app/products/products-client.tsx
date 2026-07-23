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
  category: "其他",
  price: "",
  brandTone: "真实、清楚、可信",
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

  async function handleAssetUpload(productId: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    const isVideo = file.type.startsWith("video/");
    if (isVideo && !window.confirm("请确认：该视频由你拍摄或已获得使用授权。确认继续上传？")) {
      return;
    }

    setUploadingProductId(productId);
    setError("");
    setMessage("");

    try {
      const metadata = isVideo ? await readVideoMetadata(file) : {};
      const formData = new FormData();
      formData.append("file", file);
      if (isVideo) {
        formData.append("authorizationConfirmed", "true");
        if (metadata.width) formData.append("width", String(metadata.width));
        if (metadata.height) formData.append("height", String(metadata.height));
        if (metadata.durationSeconds) formData.append("durationSeconds", String(metadata.durationSeconds));
      }
      const response = await fetch(`/api/products/${productId}/${isVideo ? "media" : "images"}`, {
        method: "POST",
        body: formData
      });
      const result = (await response.json()) as ProductListResponse;
      if (!response.ok || !result.product) {
        throw new Error(result.error ?? "素材上传失败");
      }

      replaceProduct(result.product);
      setDataSource(result.dataSource ?? dataSource);
      setWarning(result.warning ?? "");
      setMessage(isVideo ? "实拍视频已上传并记录素材授权" : "商品图片已上传");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "素材上传失败");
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

  async function handleMediaDelete(productId: string, mediaId: string) {
    setUploadingProductId(productId);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/products/${productId}/media/${mediaId}`, { method: "DELETE" });
      const result = (await response.json()) as ProductListResponse;
      if (!response.ok || !result.product) {
        throw new Error(result.error ?? "素材删除失败");
      }
      replaceProduct(result.product);
      setDataSource(result.dataSource ?? dataSource);
      setWarning(result.warning ?? "");
      setMessage("商品素材已删除");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "素材删除失败");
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
        <div>
          <h2 className="text-lg font-semibold">{editingId ? "编辑商品" : "添加商品"}</h2>
          <p className="mt-1 text-sm text-slate-500">先填写名称和核心卖点，其他信息可以稍后补充。</p>
        </div>

        <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
          <Field label="商品名称" required>
            <input
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              required
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="例如：茶树控油净痘精华液"
            />
          </Field>
          <Field label="核心卖点" required>
            <textarea
              className="mt-1 min-h-24 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
              required
              value={form.sellingPoints}
              onChange={(event) => setForm((current) => ({ ...current, sellingPoints: event.target.value }))}
              placeholder={"每行一个卖点，例如：清爽不黏腻\n适合通勤随身携带"}
            />
          </Field>

          <details className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-600">补充信息（可选）</summary>
            <div className="mt-4 space-y-3">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="类目">
                  <input
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                    value={form.category}
                    onChange={(event) => setForm((current) => ({ ...current, category: event.target.value || "其他" }))}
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
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="目标人群">
                  <textarea
                    className="mt-1 min-h-20 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                    value={form.audiences}
                    onChange={(event) => setForm((current) => ({ ...current, audiences: event.target.value }))}
                    placeholder="例如：经常出油的年轻上班族"
                  />
                </Field>
                <Field label="使用场景">
                  <textarea
                    className="mt-1 min-h-20 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                    value={form.scenarios}
                    onChange={(event) => setForm((current) => ({ ...current, scenarios: event.target.value }))}
                    placeholder="例如：早晨护肤、通勤补涂"
                  />
                </Field>
              </div>
            </div>
          </details>

          {warning ? <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
          {message ? <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
          {error ? <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isLoading}>
              {editingId ? "保存修改" : "保存并添加素材"}
            </Button>
            {editingId ? (
              <Button variant="secondary" onClick={resetForm} disabled={isLoading}>
                取消编辑
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      <Card>
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">商品列表</h2>
            <p className="mt-1 text-sm text-slate-500">已添加 {products.length} 件商品。</p>
          </div>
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
                      <span>素材：{product.images.length} 张图片 · {product.media.filter((item) => item.mediaType === "video").length} 段视频</span>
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

                    {product.media.length > 0 ? (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {product.media.map((media) => (
                          <div key={media.id} className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                            {media.mediaType === "video" ? (
                              <video className="aspect-video w-full bg-black object-cover" controls preload="metadata" src={media.fileUrl} />
                            ) : (
                              <img className="aspect-video w-full object-cover" src={media.fileUrl} alt={media.fileName} />
                            )}
                            <div className="flex items-center justify-between gap-3 px-3 py-2 text-xs text-slate-500">
                              <span className="truncate">{media.fileName}</span>
                              <button
                                className="shrink-0 text-rose-400 hover:text-rose-300"
                                type="button"
                                onClick={() => handleMediaDelete(product.id, media.id)}
                                disabled={uploadingProductId === product.id}
                              >
                                删除
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    <div className="mt-4 flex flex-wrap items-start gap-2">
                      <label className="inline-flex cursor-pointer rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-violet-500">
                        {uploadingProductId === product.id ? "上传中" : "添加图片或实拍视频"}
                        <input
                          className="sr-only"
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                          disabled={uploadingProductId === product.id}
                          onChange={(event) => handleAssetUpload(product.id, event)}
                        />
                      </label>
                      <details className="relative">
                        <summary className="cursor-pointer list-none rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-500 hover:text-slate-200">
                          管理
                        </summary>
                        <div className="absolute right-0 top-11 z-10 flex min-w-28 flex-col gap-1 rounded-xl border border-slate-200 bg-slate-50 p-2 shadow-xl">
                          <button
                            className="rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100"
                            onClick={() => startEditing(product)}
                            disabled={isLoading || uploadingProductId === product.id}
                            type="button"
                          >
                            编辑商品
                          </button>
                          <button
                            className="rounded-lg px-3 py-2 text-left text-sm text-rose-400 hover:bg-rose-500/10"
                            onClick={() => handleDelete(product.id)}
                            disabled={isLoading || uploadingProductId === product.id}
                            type="button"
                          >
                            删除商品
                          </button>
                        </div>
                      </details>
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

function readVideoMetadata(file: File): Promise<{ width?: number; height?: number; durationSeconds?: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const metadata = {
        width: video.videoWidth || undefined,
        height: video.videoHeight || undefined,
        durationSeconds: Number.isFinite(video.duration) ? video.duration : undefined
      };
      URL.revokeObjectURL(url);
      resolve(metadata);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("无法读取视频信息，请确认文件未损坏"));
    };
    video.src = url;
  });
}

function lines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
