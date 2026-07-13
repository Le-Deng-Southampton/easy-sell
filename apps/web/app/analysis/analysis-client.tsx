"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type { ProductAnalysisRecord, ProductDetail } from "@content-growth/types";
import type { AnalysisDataSource } from "@/features/analysis/analysis-repository";

type AnalysisResponse = {
  analysis?: ProductAnalysisRecord | null;
  dataSource?: AnalysisDataSource;
  warning?: string;
  error?: string;
};

export function AnalysisClient({
  initialProducts,
  initialAnalyses,
  initialDataSource,
  initialWarning
}: {
  initialProducts: ProductDetail[];
  initialAnalyses: ProductAnalysisRecord[];
  initialDataSource: AnalysisDataSource;
  initialWarning?: string;
}) {
  const [products] = useState(initialProducts);
  const [analyses, setAnalyses] = useState(initialAnalyses);
  const [selectedProductId, setSelectedProductId] = useState(initialProducts[0]?.id ?? "");
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const selectedProduct = products.find((product) => product.id === selectedProductId) ?? null;
  const selectedAnalysis = useMemo(
    () => analyses.find((analysis) => analysis.productId === selectedProductId) ?? null,
    [analyses, selectedProductId]
  );

  async function generateAnalysis() {
    if (!selectedProductId) {
      setError("请先选择商品");
      return;
    }

    setIsLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/products/${selectedProductId}/analysis`, { method: "POST" });
      const payload = (await response.json()) as AnalysisResponse;
      if (!response.ok || !payload.analysis) {
        throw new Error(payload.error ?? "商品分析生成失败");
      }

      setAnalyses((current) => [payload.analysis as ProductAnalysisRecord, ...current.filter((item) => item.productId !== selectedProductId)]);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("商品分析已生成");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "商品分析生成失败");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
      <Card>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">商品诊断结果</h2>
            <p className="mt-1 text-sm text-slate-500">选择商品后调用 AI 生成优劣势、机会点和风险提示，并写入生成记录。</p>
          </div>
          <Badge tone={dataSource === "database" ? "success" : "warning"}>{dataSource === "database" ? "Database" : "Memory"}</Badge>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-slate-500">选择商品</span>
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              value={selectedProductId}
              onChange={(event) => {
                setSelectedProductId(event.target.value);
                setMessage("");
                setError("");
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

          {selectedProduct ? (
            <div className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">
              {selectedProduct.category}
              {selectedProduct.price ? ` · ￥${selectedProduct.price}` : ""}
              {selectedProduct.brandTone ? ` · ${selectedProduct.brandTone}` : ""}
            </div>
          ) : null}

          {selectedAnalysis ? (
            <div className="space-y-3 text-sm">
              <InsightBlock tone="success" title="优势" items={selectedAnalysis.advantages} />
              <InsightBlock tone="warning" title="短板" items={selectedAnalysis.weaknesses} />
              <InsightBlock tone="info" title="购买理由" items={selectedAnalysis.buyingReasons} />
              <InsightBlock tone="neutral" title="用户顾虑" items={selectedAnalysis.customerConcerns} />
              <InsightBlock tone="info" title="内容机会" items={selectedAnalysis.opportunities} />
              <InsightBlock tone="warning" title="风险提示" items={selectedAnalysis.riskNotes} />
              <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-500">
                模型：{selectedAnalysis.model} · 生成记录：{selectedAnalysis.generationRunId ?? "-"} ·{" "}
                {new Date(selectedAnalysis.createdAt).toLocaleString()}
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">当前商品还没有分析结果</div>
          )}

          {warning ? <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
          {message ? <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
          {error ? <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}

          <Button onClick={generateAnalysis} disabled={isLoading || !selectedProductId}>
            {isLoading ? "生成中" : "提交 AI 分析任务"}
          </Button>
        </div>
      </Card>

      <Card>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">差异化内容角度</h2>
          <Badge tone="info">可生成脚本</Badge>
        </div>
        <div className="space-y-3">
          {selectedAnalysis?.angles.length ? (
            selectedAnalysis.angles.map((angle) => (
              <div key={angle.id} className="rounded-lg border border-slate-200 p-4">
                <div className="font-semibold">{angle.title}</div>
                <p className="mt-2 text-sm text-slate-600">{angle.reason}</p>
                {angle.targetAudience ? <p className="mt-2 text-xs text-slate-500">人群：{angle.targetAudience}</p> : null}
                {angle.shootingScene ? <p className="mt-1 text-xs text-slate-500">场景：{angle.shootingScene}</p> : null}
                <p className="mt-2 text-xs text-amber-700">{angle.riskNote}</p>
              </div>
            ))
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
              生成商品分析后会同步生成内容角度
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function InsightBlock({
  title,
  items,
  tone
}: {
  title: string;
  items: string[];
  tone: "success" | "warning" | "info" | "neutral";
}) {
  const toneClass = {
    success: "bg-emerald-50 text-emerald-800",
    warning: "bg-amber-50 text-amber-800",
    info: "bg-blue-50 text-blue-800",
    neutral: "bg-slate-50 text-slate-700"
  }[tone];

  return (
    <div className={`rounded-md p-3 ${toneClass}`}>
      <div className="font-medium">{title}</div>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {(items.length > 0 ? items : ["暂无"]).map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
