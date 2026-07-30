"use client";

import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type DesktopBridge = {
  getDeviceIdentity?: () => Promise<{ deviceId: string; deviceLabel: string }>;
};

declare global {
  interface Window {
    contentGrowthDesktop?: DesktopBridge;
  }
}

export function ActivationClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [code, setCode] = useState("");
  const [device, setDevice] = useState<{ deviceId: string; deviceLabel: string } | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void resolveDeviceIdentity().then(setDevice).catch(() => {
      setError("无法识别当前设备，请重启软件后再试");
    });
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!device) return;
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/license/activate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, ...device })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "激活失败，请检查激活码");
      const requestedNext = searchParams.get("next");
      const destination = requestedNext?.startsWith("/") && !requestedNext.startsWith("//")
        ? requestedNext
        : body.redirectTo || "/dashboard";
      router.replace(destination);
      router.refresh();
    } catch (activationError) {
      setError(activationError instanceof Error ? activationError.message : "激活失败，请稍后再试");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090b10] px-5 py-12 text-slate-100">
      <section className="w-full max-w-[480px] rounded-[28px] border border-white/[0.08] bg-gradient-to-b from-[#171a23] to-[#0f1118] p-7 shadow-2xl shadow-black/40 sm:p-10">
        <div className="mb-8 flex items-center gap-4">
          <Image alt="易捷售" className="h-14 w-14 rounded-2xl" height={56} priority src="/images/icons/brand.png" width={56} />
          <div>
            <h1 className="text-2xl font-bold tracking-wide text-white">激活易捷售</h1>
            <p className="mt-1 text-sm text-slate-400">购买软件后首次输入一次，以后自动进入</p>
          </div>
        </div>

        <form onSubmit={submit}>
          <label className="text-sm font-medium text-slate-300" htmlFor="license-code">软件激活码</label>
          <input
            autoCapitalize="characters"
            autoComplete="off"
            autoFocus
            className="mt-3 w-full rounded-2xl border border-white/10 bg-black/25 px-4 py-4 font-mono text-base tracking-[0.08em] text-white outline-none transition placeholder:text-slate-700 focus:border-violet-400/60 focus:ring-4 focus:ring-violet-500/10"
            id="license-code"
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder="YJS-XXXX-XXXX-XXXX"
            required
            value={code}
          />
          {error ? <div className="mt-4 rounded-xl border border-red-400/15 bg-red-400/8 px-3 py-2 text-sm text-red-300">{error}</div> : null}
          <button
            className="mt-6 w-full rounded-2xl bg-violet-500 px-4 py-4 text-base font-semibold text-white shadow-lg shadow-violet-950/30 transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!device || submitting || code.trim().length < 8}
            type="submit"
          >
            {submitting ? "正在激活…" : device ? "激活并进入软件" : "正在识别本机…"}
          </button>
        </form>

        <div className="mt-7 grid gap-2 text-xs leading-5 text-slate-500">
          <p>激活码默认绑定 1 台设备；AI 智能次数用完后可在软件内另行购买。</p>
          <p>软件不会把你的 AI 密钥保存到本机，激活码也不会以明文存入服务器。</p>
        </div>
      </section>
    </main>
  );
}

async function resolveDeviceIdentity(): Promise<{ deviceId: string; deviceLabel: string }> {
  const desktopIdentity = await window.contentGrowthDesktop?.getDeviceIdentity?.();
  if (desktopIdentity?.deviceId) return desktopIdentity;

  const storageKey = "yijieshou_browser_device_id";
  let deviceId = window.localStorage.getItem(storageKey);
  if (!deviceId) {
    deviceId = `browser-${crypto.randomUUID()}`;
    window.localStorage.setItem(storageKey, deviceId);
  }
  return { deviceId, deviceLabel: "浏览器设备" };
}
