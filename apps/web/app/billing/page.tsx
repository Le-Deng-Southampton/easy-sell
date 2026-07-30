import { ModulePage } from "@/components/module-page";
import { getCreditWallet } from "@/features/billing/credit-wallet-repository";
import { BillingClient } from "./billing-client";

export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const result = await getCreditWallet().catch((error) => ({
    wallet: null,
    dataSource: "memory" as const,
    warning: error instanceof Error ? error.message : "智能创作次数读取失败。"
  }));

  return (
    <ModulePage
      title="智能创作次数"
      description="永久版首次赠送 30 次。一次完整文案、拍摄指导和合规检查成功后扣 1 次；失败、本地成片和下载不扣次数。"
      status="永久版"
    >
      {result.wallet ? (
        <BillingClient
          initialWallet={result.wallet}
          initialDataSource={result.dataSource}
          initialWarning={result.warning}
        />
      ) : (
        <section className="rounded-3xl border border-white/10 bg-[#0e1118] p-6">
          <h2 className="text-lg font-semibold text-white">暂时无法读取次数</h2>
          <p className="mt-2 text-sm text-slate-500">{result.warning}</p>
        </section>
      )}
    </ModulePage>
  );
}
