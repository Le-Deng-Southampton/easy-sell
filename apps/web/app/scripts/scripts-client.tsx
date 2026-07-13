"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@content-growth/ui";
import type {
  PlatformRewriteJobRecord,
  ProductAnalysisRecord,
  ProductDetail,
  ScriptRewriteRecord,
  ScriptComplianceCheckRecord,
  ScriptProductionAssetsRecord,
  VideoScriptVersionRecord,
  VideoScriptRecord
} from "@content-growth/types";
import type { ScriptDataSource } from "@/features/scripts/script-repository";

type ScriptResponse = {
  scripts?: VideoScriptRecord[];
  script?: VideoScriptRecord;
  versions?: VideoScriptVersionRecord[];
  rewrite?: ScriptRewriteRecord;
  rewrites?: PlatformRewriteJobRecord[];
  platformRewrite?: PlatformRewriteJobRecord;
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
  initialAnalyses,
  initialScripts,
  initialDataSource,
  initialWarning
}: {
  initialProducts: ProductDetail[];
  initialAnalyses: ProductAnalysisRecord[];
  initialScripts: VideoScriptRecord[];
  initialDataSource: ScriptDataSource;
  initialWarning?: string;
}) {
  const [products] = useState(initialProducts);
  const [analyses] = useState(initialAnalyses);
  const [scripts, setScripts] = useState(initialScripts);
  const [versionsByScriptId, setVersionsByScriptId] = useState<Record<string, VideoScriptVersionRecord[]>>({});
  const [rewritesByScriptId, setRewritesByScriptId] = useState<Record<string, ScriptRewriteRecord>>({});
  const [platformRewritesByScriptId, setPlatformRewritesByScriptId] = useState<Record<string, PlatformRewriteJobRecord[]>>({});
  const [assetsByScriptId, setAssetsByScriptId] = useState<Record<string, ScriptProductionAssetsRecord>>({});
  const [checksByScriptId, setChecksByScriptId] = useState<Record<string, ScriptComplianceCheckRecord>>({});
  const [selectedProductId, setSelectedProductId] = useState(initialProducts[0]?.id ?? "");
  const [selectedAngleId, setSelectedAngleId] = useState<string>("");
  const [durationSeconds, setDurationSeconds] = useState<30 | 60 | 90>(30);
  const [platform, setPlatform] = useState("通用短视频");
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [isLoading, setIsLoading] = useState(false);
  const [generatingAssetsScriptId, setGeneratingAssetsScriptId] = useState<string | null>(null);
  const [checkingScriptId, setCheckingScriptId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const selectedAnalysis = analyses.find((analysis) => analysis.productId === selectedProductId) ?? null;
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
          angleId: selectedAngleId || null,
          durationSeconds,
          platform
        })
      });
      const payload = (await response.json()) as ScriptResponse;
      if (!response.ok || !payload.script) {
        throw new Error(payload.error ?? "脚本生成失败");
      }

      setScripts((current) => [payload.script as VideoScriptRecord, ...current]);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("脚本已生成");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "脚本生成失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function refreshScripts(productId = selectedProductId) {
    if (!productId) {
      return;
    }
    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/products/${productId}/scripts`, { cache: "no-store" });
      const payload = (await response.json()) as ScriptResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "脚本读取失败");
      }
      const fetchedScripts = payload.scripts ?? [];
      setScripts((current) => [...fetchedScripts, ...current.filter((script) => script.productId !== productId)]);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("脚本列表已刷新");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "脚本读取失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function loadVersions(scriptId: string) {
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/scripts/${scriptId}/versions`, { cache: "no-store" });
      const payload = (await response.json()) as ScriptResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "脚本版本读取失败");
      }
      setVersionsByScriptId((current) => ({ ...current, [scriptId]: payload.versions ?? [] }));
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "脚本版本读取失败");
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
      await loadVersions(scriptId);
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
      await loadVersions(script.id);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "脚本局部改写失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function createPlatformRewrite(scriptId: string) {
    setIsLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/scripts/${scriptId}/platform-rewrite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetPlatforms: ["douyin", "xhs", "kuaishou"],
          rewriteGoal: "适配抖音、小红书、快手的平台节奏，保留合规边界"
        })
      });
      const payload = (await response.json()) as ScriptResponse;
      if (!response.ok || !payload.platformRewrite) {
        throw new Error(payload.error ?? "平台改写失败");
      }
      setPlatformRewritesByScriptId((current) => ({
        ...current,
        [scriptId]: [payload.platformRewrite as PlatformRewriteJobRecord, ...(current[scriptId] ?? [])]
      }));
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("平台改写已生成");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "平台改写失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function loadPlatformRewrites(scriptId: string) {
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/scripts/${scriptId}/platform-rewrite`, { cache: "no-store" });
      const payload = (await response.json()) as ScriptResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "平台改写记录读取失败");
      }
      setPlatformRewritesByScriptId((current) => ({ ...current, [scriptId]: payload.rewrites ?? [] }));
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "平台改写记录读取失败");
    }
  }

  function upsertScript(script: VideoScriptRecord) {
    setScripts((current) => [script, ...current.filter((item) => item.id !== script.id)]);
  }

  async function generateAssets(scriptId: string) {
    setGeneratingAssetsScriptId(scriptId);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/scripts/${scriptId}/assets`, { method: "POST" });
      const payload = (await response.json()) as ScriptAssetsResponse;
      if (!response.ok || !payload.assets) {
        throw new Error(payload.error ?? "分镜素材生成失败");
      }
      setAssetsByScriptId((current) => ({ ...current, [scriptId]: payload.assets as ScriptProductionAssetsRecord }));
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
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
      const response = await fetch(`/api/scripts/${scriptId}/compliance-check`, { method: "POST" });
      const payload = (await response.json()) as ScriptComplianceResponse;
      if (!response.ok || !payload.check) {
        throw new Error(payload.error ?? "合规检查失败");
      }
      setChecksByScriptId((current) => ({ ...current, [scriptId]: payload.check as ScriptComplianceCheckRecord }));
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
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
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">脚本草稿</h2>
            <p className="mt-1 text-sm text-slate-500">基于商品和内容角度生成原创 30/60/90 秒脚本。</p>
          </div>
          <Badge tone={dataSource === "database" ? "success" : "warning"}>{dataSource === "database" ? "Database" : "Memory"}</Badge>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="block">
            <span className="text-xs font-medium text-slate-500">商品</span>
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              value={selectedProductId}
              onChange={(event) => {
                setSelectedProductId(event.target.value);
                setSelectedAngleId("");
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
          <label className="block">
            <span className="text-xs font-medium text-slate-500">内容角度</span>
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              value={selectedAngleId}
              onChange={(event) => setSelectedAngleId(event.target.value)}
            >
              <option value="">自动选择 / 无角度</option>
              {selectedAnalysis?.angles.map((angle) => (
                <option key={angle.id} value={angle.id}>
                  {angle.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-500">时长</span>
            <select
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              value={durationSeconds}
              onChange={(event) => setDurationSeconds(Number(event.target.value) as 30 | 60 | 90)}
            >
              <option value={30}>30 秒</option>
              <option value={60}>60 秒</option>
              <option value={90}>90 秒</option>
            </select>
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

        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={generateScript} disabled={isLoading || !selectedProductId}>
            {isLoading ? "生成中" : "生成脚本"}
          </Button>
          <Button variant="secondary" onClick={() => refreshScripts()} disabled={isLoading || !selectedProductId}>
            刷新脚本
          </Button>
        </div>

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
                      {script.angleTitle} · v{script.versionNo} · {script.model}
                    </div>
                  </div>
                  <Badge tone="info">{script.durationSeconds}s</Badge>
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
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => loadVersions(script.id)} disabled={isLoading}>
                    查看版本
                  </Button>
                  <Button variant="secondary" onClick={() => regenerateScript(script.id)} disabled={isLoading}>
                    重新生成
                  </Button>
                  <Button variant="secondary" onClick={() => rewriteHook(script)} disabled={isLoading}>
                    改写开场
                  </Button>
                  <Button variant="secondary" onClick={() => createPlatformRewrite(script.id)} disabled={isLoading}>
                    平台改写
                  </Button>
                  <Button variant="secondary" onClick={() => loadPlatformRewrites(script.id)} disabled={isLoading}>
                    查看平台版本
                  </Button>
                  <Button variant="secondary" onClick={() => generateAssets(script.id)} disabled={generatingAssetsScriptId === script.id}>
                    {generatingAssetsScriptId === script.id ? "生成中" : "生成分镜/素材"}
                  </Button>
                  <Button variant="ghost" onClick={() => runCompliance(script.id)} disabled={checkingScriptId === script.id}>
                    {checkingScriptId === script.id ? "检查中" : "合规/相似度检查"}
                  </Button>
                </div>
                {rewritesByScriptId[script.id] ? (
                  <div className="mt-4 rounded-md bg-blue-50 p-3 text-sm text-blue-900">
                    <div className="font-medium">最近改写：{rewritesByScriptId[script.id].newText}</div>
                    {rewritesByScriptId[script.id].riskReductionNotes.length > 0 ? (
                      <div className="mt-1 text-xs text-slate-600">{rewritesByScriptId[script.id].riskReductionNotes.join(" / ")}</div>
                    ) : null}
                  </div>
                ) : null}
                {versionsByScriptId[script.id]?.length ? (
                  <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
                    <div className="font-medium text-slate-800">历史版本</div>
                    <div className="mt-2 space-y-2">
                      {versionsByScriptId[script.id].slice(0, 5).map((version) => (
                        <div key={version.id} className="rounded bg-white p-2 text-xs text-slate-600">
                          v{version.versionNo} · {version.title || script.title} · {version.model}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                {platformRewritesByScriptId[script.id]?.length ? <PlatformRewritePreview rewrites={platformRewritesByScriptId[script.id]} /> : null}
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
          <div className="rounded-md bg-slate-50 p-3 text-slate-600">下一步会接入合规检查、相似度检查、分镜、字幕、封面和拍摄清单。</div>
        </div>
      </Card>
    </div>
  );
}

function PlatformRewritePreview({ rewrites }: { rewrites: PlatformRewriteJobRecord[] }) {
  return (
    <div className="mt-4 space-y-3 rounded-lg border border-blue-100 bg-blue-50 p-4">
      <div className="flex items-center justify-between">
        <div className="font-semibold text-blue-950">平台改写版本</div>
        <Badge tone="info">{rewrites.length}</Badge>
      </div>
      {rewrites.slice(0, 3).map((rewrite) => (
        <div key={rewrite.id} className="space-y-3 rounded-md bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{rewrite.model}</span>
            <Badge tone={rewrite.status === "succeeded" ? "success" : rewrite.status === "failed" ? "danger" : "warning"}>{rewrite.status}</Badge>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {rewrite.variants.map((variant) => (
              <div key={`${rewrite.id}-${variant.platform}`} className="rounded-md border border-slate-200 p-3 text-sm">
                <div className="font-semibold text-slate-900">{variant.platform}</div>
                <div className="mt-2 font-medium text-slate-800">{variant.title}</div>
                <div className="mt-2 text-slate-700">{variant.hook}</div>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-600">
                  {variant.body.map((line, index) => (
                    <li key={`${variant.platform}-${index}`}>{line}</li>
                  ))}
                </ul>
                <div className="mt-2 text-slate-700">{variant.cta}</div>
                {variant.hashtags.length > 0 ? <div className="mt-2 text-xs text-blue-700">{variant.hashtags.join(" ")}</div> : null}
                {variant.notes.length > 0 ? <div className="mt-2 text-xs text-slate-500">{variant.notes.join(" / ")}</div> : null}
              </div>
            ))}
          </div>
        </div>
      ))}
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
      <div className="text-xs text-slate-500">
        模型：{assets.model} · 生成记录：{assets.generationRunId ?? "-"}
      </div>
    </div>
  );
}
