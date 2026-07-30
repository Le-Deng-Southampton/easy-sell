"use client";

import { useState } from "react";
import type {
  CreditOrderRecord,
  CreditPackId,
  CreditWalletRecord
} from "@content-growth/types";
import { CheckCircle, Clock, Coins, ShieldCheck } from "@phosphor-icons/react";
import type { CreditDataSource } from "@/features/billing/credit-wallet-repository";

type WalletResponse = {
  wallet?: CreditWalletRecord;
  dataSource?: CreditDataSource;
  warning?: string;
  error?: string;
};

type OrderResponse = {
  order?: CreditOrderRecord;
  dataSource?: CreditDataSource;
  warning?: string;
  error?: string;
};

export function BillingClient({
  initialWallet,
  initialDataSource,
  initialWarning
}: {
  initialWallet: CreditWalletRecord;
  initialDataSource: CreditDataSource;
  initialWarning?: string;
}) {
  const [wallet, setWallet] = useState(initialWallet);
  const [dataSource, setDataSource] = useState(initialDataSource);
  const [warning, setWarning] = useState(initialWarning ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [creatingPackId, setCreatingPackId] = useState<CreditPackId | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastOrder, setLastOrder] = useState<CreditOrderRecord | null>(null);

  async function refreshWallet() {
    setIsRefreshing(true);
    clearFeedback();
    try {
      const response = await fetch("/api/credits", { cache: "no-store" });
      const payload = (await response.json()) as WalletResponse;
      if (!response.ok || !payload.wallet) {
        throw new Error(payload.error ?? "智能创作次数读取失败。");
      }
      setWallet(payload.wallet);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage("剩余次数已刷新。");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "智能创作次数读取失败。");
    } finally {
      setIsRefreshing(false);
    }
  }

  async function createOrder(packId: CreditPackId) {
    setCreatingPackId(packId);
    clearFeedback();
    try {
      const response = await fetch("/api/credits/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId })
      });
      const payload = (await response.json()) as OrderResponse;
      if (!response.ok || !payload.order) {
        throw new Error(payload.error ?? "次数包订单创建失败。");
      }
      setLastOrder(payload.order);
      setDataSource(payload.dataSource ?? dataSource);
      setWarning(payload.warning ?? "");
      setMessage(
        payload.dataSource === "database"
          ? "待支付订单已创建。接入微信或支付宝支付回调后，成功付款才会增加次数。"
          : "演示订单已创建，但本地演示不会收款或增加次数。"
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "次数包订单创建失败。");
    } finally {
      setCreatingPackId(null);
    }
  }

  function clearFeedback() {
    setMessage("");
    setError("");
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="rounded-[28px] border border-violet-500/30 bg-gradient-to-br from-violet-500/15 to-[#0e1118] p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
              <Coins aria-hidden size={25} weight="duotone" />
            </span>
            <span className={`rounded-full px-3 py-1 text-xs ${
              dataSource === "database"
                ? "bg-emerald-400/10 text-emerald-300"
                : "bg-amber-400/10 text-amber-200"
            }`}>
              {dataSource === "database" ? "正式余额" : "本地演示余额"}
            </span>
          </div>
          <p className="mt-8 text-sm text-slate-500">剩余智能创作次数</p>
          <div className="mt-2 text-6xl font-bold tracking-tight text-white">{wallet.remainingCredits}</div>
          <p className="mt-4 text-sm leading-6 text-slate-400">
            一次完整创作包含获客文案、拍摄指导、字幕内容和合规检查。
          </p>
          <button
            className="mt-6 rounded-xl border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-60"
            disabled={isRefreshing}
            onClick={refreshWallet}
            type="button"
          >
            {isRefreshing ? "刷新中…" : "刷新余额"}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
          <Metric label="永久版赠送" value={wallet.starterCredits} />
          <Metric label="已购买" value={wallet.purchasedCredits} />
          <Metric label="已完成创作" value={wallet.usedCredits} />
        </div>
      </section>

      <section className="rounded-[28px] border border-white/10 bg-[#0e1118] p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-white">购买次数</h2>
            <p className="mt-2 text-sm text-slate-500">次数长期有效，不按月清零。</p>
          </div>
          <div className="inline-flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck aria-hidden size={17} />
            只有服务端确认付款后才会到账
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {wallet.packs.map((pack) => (
            <article
              key={pack.id}
              className={`rounded-2xl border p-5 ${
                pack.id === "credits_500"
                  ? "border-violet-500/40 bg-violet-500/[0.08]"
                  : "border-white/10 bg-black/10"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-white">{pack.name}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-500">{pack.description}</p>
                </div>
                {pack.id === "credits_500" ? (
                  <span className="shrink-0 rounded-full bg-violet-500/15 px-2.5 py-1 text-xs text-violet-300">更划算</span>
                ) : null}
              </div>
              <div className="mt-6 flex items-end justify-between gap-4">
                <div className="text-3xl font-bold text-white">
                  ¥{(pack.priceCents / 100).toFixed(pack.priceCents % 100 === 0 ? 0 : 1)}
                </div>
                <button
                  className="rounded-xl bg-violet-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={creatingPackId !== null}
                  onClick={() => createOrder(pack.id)}
                  type="button"
                >
                  {creatingPackId === pack.id ? "创建订单…" : "购买次数"}
                </button>
              </div>
            </article>
          ))}
        </div>

        {lastOrder ? (
          <div className="mt-5 rounded-2xl border border-amber-400/15 bg-amber-400/5 p-4 text-sm text-amber-100">
            <div className="flex items-center gap-2 font-medium">
              <Clock aria-hidden size={18} />
              订单待支付
            </div>
            <p className="mt-2 break-all text-xs text-amber-100/70">
              订单号 {lastOrder.id} · {lastOrder.credits} 次 · ¥{(lastOrder.amountCents / 100).toFixed(1)}
            </p>
          </div>
        ) : null}
      </section>

      <section className="rounded-[28px] border border-white/10 bg-[#0e1118] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <CheckCircle aria-hidden className="text-emerald-300" size={22} weight="fill" />
          <div>
            <h2 className="font-semibold text-white">本地成片不扣次数</h2>
            <p className="mt-1 text-sm text-slate-500">配音、剪辑、重新导出和下载均可重复使用。</p>
          </div>
        </div>

        <div className="mt-6 space-y-2">
          {wallet.recentTransactions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-600">
              暂无次数记录
            </div>
          ) : (
            wallet.recentTransactions.map((transaction) => (
              <div
                key={transaction.id}
                className="flex items-center justify-between gap-4 rounded-2xl bg-white/[0.03] px-4 py-3"
              >
                <div>
                  <p className="text-sm text-slate-300">{transaction.label}</p>
                  <p className="mt-1 text-xs text-slate-600">{formatDate(transaction.createdAt)}</p>
                </div>
                <span className={transaction.credits > 0 ? "text-emerald-300" : "text-slate-400"}>
                  {transaction.credits > 0 ? "+" : ""}
                  {transaction.credits}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {warning ? <div className="rounded-2xl bg-amber-400/5 p-4 text-sm text-amber-200">{warning}</div> : null}
      {message ? <div className="rounded-2xl bg-emerald-400/5 p-4 text-sm text-emerald-200">{message}</div> : null}
      {error ? <div className="rounded-2xl bg-red-400/5 p-4 text-sm text-red-300">{error}</div> : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#0e1118] p-5">
      <p className="text-xs text-slate-600">{label}</p>
      <p className="mt-3 text-2xl font-bold text-white">{value}</p>
    </div>
  );
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}
