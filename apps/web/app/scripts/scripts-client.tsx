"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type {
  ProductDetail,
  ScriptRewriteRecord,
  ScriptComplianceCheckRecord,
  ScriptProductionAssetsRecord,
  VideoScriptRecord
} from "@content-growth/types";
import type { ScriptDataSource } from "@/features/scripts/script-repository";
import { VideoRenderPanel } from "./video-render-panel";

type ScriptResponse = {
  scripts?: VideoScriptRecord[];
  script?: VideoScriptRecord;
  rewrite?: ScriptRewriteRecord;
  dataSource?: ScriptDataSource;
  warning?: string;
  error?: string;
};

type ScriptAssetsResponse = {
  assets?: ScriptProductionAssetsRecord | null;
  dataSource?: ScriptDataSource;
  warning?: string;
  error?: string;
};

type ScriptComplianceResponse = {
  check?: ScriptComplianceCheckRecord | null;
  dataSource?: ScriptDataSource;
  warning?: string;
  error?: string;
};

export function ScriptsClient({
  initialProducts,
  initialSelectedProductId,
  initialScripts,
  initialDataSource,
  initialWarning
}: {
  initialProducts: ProductDetail[];
  initialSelectedProductId?: string;
  initialScripts: VideoScriptRecord[];
  initialDataSource: ScriptDataSource;
  initialWarning?: string;
}) {
  const [products] = useState(initialProducts);
  const [scripts, setScripts] = useState(initialScripts);
  const [rewritesByScriptId, setRewritesByScriptId] = useState<Record<string, ScriptRewriteRecord>>({});
  const [assetsByScriptId, setAssetsByScriptId] = useState<Record<string, ScriptProductionAssetsRecord>>({});
  const [checksByScriptId, setChecksByScriptId] = useState<Record<string, ScriptComplianceCheckRecord>>({});
  const [selectedProductId, setSelectedProductId] = useState(
    initialProducts.some((product) => product.id === initialSelectedProductId)
      ? (initialSelectedProductId as string)
      : (initialProducts[0]?.id ?? "")
  );
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [isLoading, setIsLoading] = useState(false);
  const [generatingAssetsScriptId, setGeneratingAssetsScriptId] = useState<string | null>(null);
  const [checkingScriptId, setCheckingScriptId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const selectedScripts = useMemo(
    () =>
      scripts
        .filter((script) => script.productId === selectedProductId)
        .sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()),
    [scripts, selectedProductId]
  );

  async function generateScript() {
    if (!selectedProductId) {
      setError("请先选择商品");
      return;
    }

    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/products/${selectedProductId}/scripts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          angleId: null,
          durationSeconds: 30,
          platform: "抖音"
        })
      });
      const payload = (await response.json()) as ScriptResponse;
      if (!response.ok || !payload.script) {
        throw new Error(payload.error ?? "脚本生成失败");
      }

      const script = payload.script as VideoScriptRecord;
      setScripts((current) => [script, ...current]);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("脚本已生成，正在自动准备拍摄包并检查内容…");

      setGeneratingAssetsScriptId(script.id);
      setCheckingScriptId(script.id);
      const [assetsResult, complianceResult] = await Promise.allSettled([
        requestAssets(script.id),
        requestCompliance(script.id)
      ]);
      setGeneratingAssetsScriptId(null);
      setCheckingScriptId(null);

      const incomplete: string[] = [];
      if (assetsResult.status === "rejected") incomplete.push("拍摄包");
      if (complianceResult.status === "rejected") incomplete.push("内容检查");
      if (incomplete.length > 0) {
        setMessage("脚本已生成");
        setError(`${incomplete.join("和")}暂未完成，可在当前内容下重试。`);
      } else {
        setMessage("内容已生成，拍摄包和合规检查已自动完成");
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "脚本生成失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function regenerateScript(scriptId: string) {
    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/scripts/${scriptId}/regenerate`, { method: "POST" });
      const payload = (await response.json()) as ScriptResponse;
      if (!response.ok || !payload.script) {
        throw new Error(payload.error ?? "脚本重新生成失败");
      }
      upsertScript(payload.script);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("脚本已重新生成并保存为新版本");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "脚本重新生成失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function rewriteHook(script: VideoScriptRecord) {
    if (!script.hook) {
      setError("当前脚本没有可改写的开场文本");
      return;
    }
    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/scripts/${script.id}/rewrite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceText: script.hook,
          rewriteGoal: "降低相似表达风险，保留原意并强化原创表达"
        })
      });
      const payload = (await response.json()) as ScriptResponse;
      if (!response.ok || !payload.script || !payload.rewrite) {
        throw new Error(payload.error ?? "脚本局部改写失败");
      }
      upsertScript(payload.script);
      setRewritesByScriptId((current) => ({ ...current, [script.id]: payload.rewrite as ScriptRewriteRecord }));
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("开场已局部改写并保存为新版本");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "脚本局部改写失败");
    } finally {
      setIsLoading(false);
    }
  }

  function upsertScript(script: VideoScriptRecord) {
    setScripts((current) => [script, ...current.filter((item) => item.id !== script.id)]);
  }

  async function requestAssets(scriptId: string) {
    const response = await fetch(`/api/scripts/${scriptId}/assets`, { method: "POST" });
    const payload = (await response.json()) as ScriptAssetsResponse;
    if (!response.ok || !payload.assets) {
      throw new Error(payload.error ?? "拍摄包生成失败");
    }
    setAssetsByScriptId((current) => ({ ...current, [scriptId]: payload.assets as ScriptProductionAssetsRecord }));
    setDataSource(payload.dataSource ?? dataSource);
    setWarning(payload.warning ?? "");
    return payload.assets;
  }

  async function requestCompliance(scriptId: string) {
    const response = await fetch(`/api/scripts/${scriptId}/compliance-check`, { method: "POST" });
    const payload = (await response.json()) as ScriptComplianceResponse;
    if (!response.ok || !payload.check) {
      throw new Error(payload.error ?? "合规检查失败");
    }
    setChecksByScriptId((current) => ({ ...current, [scriptId]: payload.check as ScriptComplianceCheckRecord }));
    setDataSource(payload.dataSource ?? dataSource);
    setWarning(payload.warning ?? "");
    return payload.check;
  }

  async function generateAssets(scriptId: string) {
    setGeneratingAssetsScriptId(scriptId);
    setMessage("");
    setError("");
    try {
      await requestAssets(scriptId);
      setMessage("分镜、字幕、封面和拍摄清单已生成");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "分镜素材生成失败");
    } finally {
      setGeneratingAssetsScriptId(null);
    }
  }

  async function runCompliance(scriptId: string) {
    setCheckingScriptId(scriptId);
    setMessage("");
    setError("");
    try {
      await requestCompliance(scriptId);
      setMessage("合规与相似度检查已完成");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "合规检查失败");
    } finally {
      setCheckingScriptId(null);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
      <Card>
        <div className="mb-4">
          <h2 className="text-lg font-semibold">生成获客内容</h2>
          <p className="mt-1 text-sm text-slate-500">默认生成抖音 30 秒内容，系统会自动选择角度、准备拍摄包并完成合规检查。</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="block">
            <span className="text-xs font-medium text-slate-500">选择商品</span>
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              disabled={isLoading}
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
          <Button onClick={generateScript} disabled={isLoading || !selectedProductId}>
            {isLoading ? "正在生成完整内容…" : "生成 30 秒获客内容"}
          </Button>
        </div>
        <div className="mt-3 text-xs text-slate-500">抖音 · 30 秒 · 自动选择获客角度 · 自动内容检查</div>

        {warning ? <div className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">{warning}</div> : null}
        {message ? <div className="mt-4 rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div> : null}
        {error ? <div className="mt-4 rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}

        <div className="mt-5 space-y-4">
          {selectedScripts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">当前商品还没有脚本</div>
          ) : (
            selectedScripts.map((script) => (
              <div key={script.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold">{script.title}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {script.angleTitle} · {script.durationSeconds} 秒
                    </div>
                  </div>
                  <Badge tone={checksByScriptId[script.id]?.status === "passed" ? "success" : "info"}>
                    {checksByScriptId[script.id]?.status === "passed" ? "检查通过" : "内容草稿"}
                  </Badge>
                </div>
                <p className="mt-3 text-sm font-medium text-slate-800">开场：{script.hook}</p>
                <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-slate-600">
                  {script.sections.map((section, index) => (
                    <li key={`${section.name}-${index}`}>
                      <div className="font-medium text-slate-700">{section.name}</div>
                      <div>口播：{section.voiceover}</div>
                      <div className="text-slate-500">画面：{section.visualHint}</div>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-sm text-slate-700">结尾：{script.cta}</p>
                {script.riskNotes.length > 0 ? (
                  <div className="mt-3 rounded-md bg-amber-50 p-3 text-xs text-amber-800">
                    {script.riskNotes.map((note) => (
                      <div key={note}>- {note}</div>
                    ))}
                  </div>
                ) : null}
                {!assetsByScriptId[script.id] ? (
                  <div className="mt-4">
                    <Button onClick={() => generateAssets(script.id)} disabled={generatingAssetsScriptId === script.id}>
                      {generatingAssetsScriptId === script.id ? "正在准备拍摄包…" : "生成拍摄包"}
                    </Button>
                  </div>
                ) : null}
                {assetsByScriptId[script.id] && products.find((product) => product.id === script.productId) ? (
                  <VideoRenderPanel
                    product={products.find((product) => product.id === script.productId) as ProductDetail}
                    script={script}
                  />
                ) : null}
                <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <summary className="cursor-pointer text-sm font-medium text-slate-600">调整内容</summary>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => regenerateScript(script.id)} disabled={isLoading}>
                      换一个版本
                    </Button>
                    <Button variant="secondary" onClick={() => rewriteHook(script)} disabled={isLoading}>
                      改写开场
                    </Button>
                    {!checksByScriptId[script.id] ? (
                      <Button variant="ghost" onClick={() => runCompliance(script.id)} disabled={checkingScriptId === script.id}>
                        {checkingScriptId === script.id ? "检查中" : "重新检查内容"}
                      </Button>
                    ) : null}
                  </div>
                </details>
                {rewritesByScriptId[script.id] ? (
                  <div className="mt-4 rounded-md bg-blue-50 p-3 text-sm text-blue-900">
                    <div className="font-medium">最近改写：{rewritesByScriptId[script.id].newText}</div>
                    {rewritesByScriptId[script.id].riskReductionNotes.length > 0 ? (
                      <div className="mt-1 text-xs text-slate-600">{rewritesByScriptId[script.id].riskReductionNotes.join(" / ")}</div>
                    ) : null}
                  </div>
                ) : null}
                {assetsByScriptId[script.id] ? <AssetsPreview assets={assetsByScriptId[script.id]} /> : null}
                {checksByScriptId[script.id] ? <CompliancePreview check={checksByScriptId[script.id]} /> : null}
              </div>
            ))
          )}
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">合规与相似度</h2>
        <div className="mt-4 space-y-3 text-sm">
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
            <div className="font-semibold text-amber-800">生成边界</div>
            <div className="mt-1 text-slate-700">脚本生成会使用商品资料和内容角度，不复制竞品标题、字幕、口播和品牌表达。</div>
          </div>
          <div className="rounded-md bg-slate-50 p-3 text-slate-600">生成成片时会自动执行授权、文案、时长和竖屏规格检查。</div>
        </div>
      </Card>
    </div>
  );
}

function CompliancePreview({ check }: { check: ScriptComplianceCheckRecord }) {
  const tone = check.status === "passed" ? "success" : check.status === "warning" ? "warning" : "danger";
  return (
    <div className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <div className="font-semibold">合规与相似度结果</div>
        <Badge tone={tone}>{check.status}</Badge>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-md bg-slate-50 p-3 text-sm">
          <div className="text-slate-500">风险命中</div>
          <div className="mt-1 text-xl font-semibold">{check.findings.length}</div>
        </div>
        <div className="rounded-md bg-slate-50 p-3 text-sm">
          <div className="text-slate-500">相似度峰值</div>
          <div className="mt-1 text-xl font-semibold">{check.maxSimilarityScore}%</div>
        </div>
        <div className="rounded-md bg-slate-50 p-3 text-sm">
          <div className="text-slate-500">对比来源</div>
          <div className="mt-1 text-xl font-semibold">{check.similarityChecks.length}</div>
        </div>
      </div>
      {check.findings.length > 0 ? (
        <div className="space-y-2">
          {check.findings.map((finding) => (
            <div key={finding.id} className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
              <div className="font-medium">
                {finding.riskType} · {finding.severity}
              </div>
              <div className="mt-1">命中：{finding.matchedText}</div>
              <div className="mt-1 text-slate-700">{finding.suggestion}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">未命中内置合规风险规则。</div>
      )}
      {check.similarityChecks.length > 0 ? (
        <div className="space-y-2">
          {check.similarityChecks.map((similarity) => (
            <div key={similarity.id} className="rounded-md bg-slate-50 p-3 text-sm text-slate-700">
              <div className="font-medium">
                相似度 {similarity.score}% · {similarity.riskLevel}
              </div>
              {similarity.overlappingPhrases.length > 0 ? (
                <div className="mt-1 text-xs text-slate-500">重合词：{similarity.overlappingPhrases.join("、")}</div>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">当前商品暂无竞品参考，相似度检查未产生对比记录。</div>
      )}
    </div>
  );
}

function AssetsPreview({ assets }: { assets: ScriptProductionAssetsRecord }) {
  return (
    <div className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between">
        <div className="font-semibold">分镜与交付素材</div>
        <Badge tone="success">{assets.shots.length} shots</Badge>
      </div>
      <div className="space-y-2">
        {assets.shots.map((shot) => (
          <div key={shot.index} className="rounded-md bg-white p-3 text-sm">
            <div className="font-medium">
              {shot.index}. {shot.duration}
            </div>
            <div className="mt-1 text-slate-600">画面：{shot.visual}</div>
            <div className="text-slate-600">动作：{shot.action}</div>
            <div className="text-slate-600">口播：{shot.voiceover}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-md bg-white p-3">
          <div className="text-sm font-medium">字幕</div>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-600">
            {assets.subtitles.map((subtitle) => (
              <li key={subtitle.id}>{subtitle.text}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-md bg-white p-3">
          <div className="text-sm font-medium">封面文案</div>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-600">
            {assets.coverCopies.map((cover) => (
              <li key={cover.id}>{cover.text}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-md bg-white p-3">
          <div className="text-sm font-medium">拍摄清单</div>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-600">
            {assets.shootingChecklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
