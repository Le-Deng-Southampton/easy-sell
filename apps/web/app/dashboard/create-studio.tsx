"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CreationJobRecord, CreditWalletRecord, ProductDetail } from "@content-growth/types";
import {
  BagSimple,
  CaretDown,
  CheckCircle,
  Clock,
  MagicWand,
  SpinnerGap,
  TiktokLogo,
  WarningCircle
} from "@phosphor-icons/react";
import { VideoRenderPanel } from "../scripts/video-render-panel";
import { InlineReferenceImport } from "./inline-reference-import";

type CreationJobResponse = {
  job?: CreationJobRecord;
  warning?: string;
  error?: string;
};

type CreditWalletResponse = {
  wallet?: CreditWalletRecord;
  error?: string;
};

const stageLabels: Record<CreationJobRecord["stage"], string> = {
  queued: "任务已创建",
  script: "正在生成获客脚本",
  production_assets: "正在生成拍摄包与字幕",
  compliance: "正在执行合规检查",
  awaiting_media: "脚本与拍摄包已完成，请选择素材成片",
  failed: "任务执行失败"
};

export function CreateStudio({
  products,
  demoMode,
  initialWallet
}: {
  products: ProductDetail[];
  demoMode: boolean;
  initialWallet: CreditWalletRecord;
}) {
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id ?? "");
  const [chooserOpen, setChooserOpen] = useState(false);
  const [job, setJob] = useState<CreationJobRecord | null>(null);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [isStarting, setIsStarting] = useState(false);
  const [wallet, setWallet] = useState(initialWallet);
  const idempotencyKeys = useRef(new Map<string, string>());
  const selectedProduct = useMemo(
    () => products.find((product) => product.id === selectedProductId) ?? products[0],
    [products, selectedProductId]
  );

  useEffect(() => {
    setJob(null);
    setError("");
  }, [selectedProductId]);

  if (!selectedProduct) {
    return (
      <section className="mx-auto flex min-h-[72vh] max-w-3xl flex-col items-center justify-center text-center">
        <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
          <BagSimple aria-hidden size={30} />
        </span>
        <h1 className="text-3xl font-bold text-white">先添加一件商品</h1>
        <p className="mt-3 max-w-md text-sm leading-7 text-slate-500">
          填写商品名称和一个核心卖点，再上传真实素材即可生成 30 秒成片。
        </p>
        <Link className="mt-8 rounded-xl bg-violet-500 px-6 py-3 text-sm font-semibold text-white" href="/products">
          添加商品
        </Link>
      </section>
    );
  }

  const primaryImage = selectedProduct.images.find((image) => image.isPrimary) ?? selectedProduct.images[0];
  const imageUrl = primaryImage?.fileUrl ?? "/images/tea-tree-serum.png";
  const sellingPointSummary =
    selectedProduct.sellingPoints.slice(0, 3).map((item) => item.title).join(" · ")
    || selectedProduct.category
    || "待补充商品卖点";

  async function startGeneration() {
    if (wallet.remainingCredits <= 0) {
      setError("智能创作次数不足，请先购买次数。");
      return;
    }
    setIsStarting(true);
    setError("");
    const idempotencyKey =
      idempotencyKeys.current.get(selectedProduct.id)
      ?? `${selectedProduct.id}:${crypto.randomUUID()}`;
    idempotencyKeys.current.set(selectedProduct.id, idempotencyKey);

    try {
      const createResponse = await fetch("/api/creation-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: selectedProduct.id, idempotencyKey })
      });
      const created = (await createResponse.json()) as CreationJobResponse;
      if (!createResponse.ok || !created.job) throw new Error(created.error ?? "创建任务失败。");
      setJob(created.job);
      setWarning(created.warning ?? "");

      if (created.job.status !== "succeeded" && created.job.status !== "running") {
        void fetch(`/api/creation-jobs/${encodeURIComponent(created.job.id)}/run`, { method: "POST" })
          .catch(() => undefined);
      }
      await pollJob(created.job.id);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "生成失败。");
    } finally {
      setIsStarting(false);
    }
  }

  async function retryGeneration() {
    if (!job) return;
    setIsStarting(true);
    setError("");
    try {
      void fetch(`/api/creation-jobs/${encodeURIComponent(job.id)}/retry`, { method: "POST" })
        .catch(() => undefined);
      await pollJob(job.id);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "重试失败。");
    } finally {
      setIsStarting(false);
    }
  }

  async function pollJob(jobId: string) {
    for (let index = 0; index < 360; index += 1) {
      const response = await fetch(`/api/creation-jobs/${encodeURIComponent(jobId)}`, { cache: "no-store" });
      const payload = (await response.json()) as CreationJobResponse;
      if (!response.ok || !payload.job) throw new Error(payload.error ?? "读取任务进度失败。");
      setJob(payload.job);
      setWarning(payload.warning ?? "");
      if (payload.job.status === "succeeded" || payload.job.status === "failed") {
        await refreshWallet().catch(() => undefined);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error("任务仍在运行，请稍后从内容记录页继续查看。");
  }

  async function refreshWallet() {
    const response = await fetch("/api/credits", { cache: "no-store" });
    const payload = (await response.json()) as CreditWalletResponse;
    if (response.ok && payload.wallet) {
      setWallet(payload.wallet);
    }
  }

  return (
    <section className="mx-auto max-w-[1120px] pb-16 pt-2 lg:pt-8">
      <header className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[46px]">
          从商品到可下载成片
        </h1>
        <p className="mt-4 text-sm text-slate-500 sm:text-base">
          选择商品，一次完成获客脚本、真实素材成片与导出检查
        </p>
      </header>

      {demoMode ? (
        <div className="mt-8 rounded-2xl border border-amber-400/20 bg-amber-400/5 px-5 py-4 text-sm text-amber-200">
          当前为演示模式，重启服务后新增任务和内容可能丢失，请勿存放正式素材。
        </div>
      ) : null}

      <div className="relative mt-8 rounded-[28px] border border-violet-500/60 bg-[#0c0f16]/70 px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
        <h2 className="text-2xl font-bold leading-[1.45] text-white sm:text-[28px]">
          为
          <button
            aria-expanded={chooserOpen}
            className="group mx-2 inline-flex items-center gap-1 rounded-lg px-1 text-violet-400 hover:bg-violet-400/10"
            onClick={() => setChooserOpen((open) => !open)}
            type="button"
          >
            {selectedProduct.name}
            <CaretDown aria-hidden className={`transition ${chooserOpen ? "rotate-180" : ""}`} size={19} />
          </button>
          生成 <span className="text-violet-400">30 秒抖音获客内容</span>
        </h2>

        {chooserOpen ? (
          <div className="absolute left-5 top-[82px] z-20 w-[min(420px,calc(100%-40px))] rounded-2xl border border-white/10 bg-[#171a24] p-2 shadow-2xl sm:left-8 lg:left-12">
            {products.map((product) => (
              <button
                key={product.id}
                className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm ${
                  product.id === selectedProduct.id ? "bg-violet-500/15 text-violet-200" : "text-slate-300 hover:bg-white/[0.05]"
                }`}
                onClick={() => {
                  setSelectedProductId(product.id);
                  setChooserOpen(false);
                }}
                type="button"
              >
                <span className="truncate">{product.name}</span>
                <span className="ml-4 shrink-0 text-xs text-slate-600">{product.category}</span>
              </button>
            ))}
          </div>
        ) : null}

        <div className="mt-8 flex flex-col gap-5 sm:flex-row sm:flex-wrap sm:items-center">
          <span className="inline-flex items-center gap-2 text-sm text-slate-400">
            <Clock aria-hidden size={20} /> 固定 30 秒
          </span>
          <span className="inline-flex items-center gap-2 text-sm text-slate-400">
            <TiktokLogo aria-hidden size={20} weight="fill" /> 1080×1920 MP4
          </span>
          <span className="inline-flex items-center gap-2 text-sm text-slate-400">
            <CheckCircle aria-hidden size={20} weight="fill" /> 只用授权真实素材
          </span>
        </div>
      </div>

      <div className="mt-10 flex items-center gap-6">
        <img alt={`${selectedProduct.name}商品图`} className="h-28 w-28 rounded-2xl object-cover" src={imageUrl} />
        <div className="min-w-0">
          <p className="text-sm text-slate-500">当前商品</p>
          <h2 className="mt-2 truncate text-xl font-semibold text-white">{selectedProduct.name}</h2>
          <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-500">{sellingPointSummary}</p>
        </div>
      </div>

      <InlineReferenceImport productId={selectedProduct.id} productName={selectedProduct.name} />

      {!job ? (
        <div className="mt-10 flex flex-col items-center">
          <div className="mb-4 flex items-center gap-3 text-sm">
            <span className={`rounded-full px-3 py-1 ${
              wallet.remainingCredits > 0
                ? "bg-emerald-400/10 text-emerald-300"
                : "bg-red-400/10 text-red-300"
            }`}>
              剩余 {wallet.remainingCredits} 次智能创作
            </span>
            <Link className="text-violet-300 hover:text-violet-200" href="/billing">
              购买次数
            </Link>
          </div>
          <button
            className="inline-flex min-h-20 w-full max-w-[410px] items-center justify-center gap-3 rounded-full bg-gradient-to-r from-violet-600 to-violet-500 px-8 text-xl font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isStarting || wallet.remainingCredits <= 0}
            onClick={startGeneration}
            type="button"
          >
            {isStarting ? <SpinnerGap aria-hidden className="animate-spin" size={24} /> : <MagicWand aria-hidden size={24} weight="fill" />}
            {isStarting
              ? "正在创建任务…"
              : wallet.remainingCredits > 0
                ? "生成 30 秒获客内容"
                : "次数不足，请先购买"}
          </button>
          <p className="mt-3 text-sm text-slate-600">成功生成完整文案与拍摄指导后扣 1 次；失败不扣次数</p>
        </div>
      ) : (
        <section className="mt-10 rounded-3xl border border-white/10 bg-[#0e1118] p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white">{stageLabels[job.stage]}</p>
              <p className="mt-1 text-xs text-slate-500">第 {job.attempt} 次执行 · 重复点击不会创建重复任务</p>
            </div>
            <span className="rounded-full bg-violet-500/10 px-3 py-1 text-xs text-violet-300">{job.progress}%</span>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${job.progress}%` }} />
          </div>

          {job.status === "running" || job.status === "queued" ? (
            <div className="mt-5 flex items-center gap-3 text-sm text-slate-400">
              <SpinnerGap aria-hidden className="animate-spin text-violet-400" size={20} />
              商品和已完成阶段会保留，供应商或模型失败不会清空前序结果。
            </div>
          ) : null}

          {job.status === "failed" ? (
            <div className="mt-5 rounded-2xl border border-red-400/20 bg-red-400/5 p-4">
              <div className="flex gap-2 text-sm text-red-300">
                <WarningCircle aria-hidden className="shrink-0" size={19} />
                {job.error ?? "任务失败。"}
              </div>
              {job.retryable ? (
                <button className="mt-4 rounded-xl bg-white/10 px-4 py-2 text-sm text-white" onClick={retryGeneration} type="button">
                  重试一次
                </button>
              ) : null}
            </div>
          ) : null}

          {job.status === "succeeded" && job.script && job.assets && job.compliance ? (
            <div className="mt-6 space-y-5">
              <div className="grid gap-3 md:grid-cols-3">
                <ResultCard label="获客脚本" value={job.script.title} />
                <ResultCard label="拍摄包" value={`${job.assets.shots.length} 个镜头 · ${job.assets.subtitles.length} 条字幕`} />
                <ResultCard label="合规检查" value={job.compliance.status === "passed" ? "已通过" : `需关注 ${job.compliance.findings.length} 项`} />
              </div>
              <div className="rounded-2xl border border-emerald-400/15 bg-emerald-400/5 p-4 text-sm text-emerald-200">
                <CheckCircle aria-hidden className="mr-2 inline" size={18} weight="fill" />
                用户素材成片路径已就绪。包装、Logo 和商品特写只使用真实素材。
              </div>
              <VideoRenderPanel product={selectedProduct} script={job.script} />
              <Link className="inline-block text-sm text-violet-300 hover:text-violet-200" href="/scripts">
                打开内容记录与历史版本
              </Link>
            </div>
          ) : null}
        </section>
      )}

      {warning ? <p className="mt-4 text-center text-xs text-amber-300/70">{warning}</p> : null}
      {error ? <p className="mt-4 text-center text-sm text-red-300">{error}</p> : null}
    </section>
  );
}

function ResultCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/15 p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-2 text-sm leading-6 text-slate-200">{value}</p>
    </div>
  );
}
