"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function AdminLoginClient() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/admin-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "登录失败");
      router.replace("/admin");
      router.refresh();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "登录失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090b10] px-5 text-slate-100">
      <form className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#141720] p-8" onSubmit={submit}>
        <h1 className="text-xl font-bold">运营管理后台</h1>
        <p className="mt-2 text-sm text-slate-500">仅供软件销售方和运营人员使用</p>
        <input autoComplete="email" className="mt-7 w-full rounded-xl border border-white/10 bg-black/25 px-4 py-3 outline-none focus:border-violet-400" onChange={(event) => setEmail(event.target.value)} placeholder="管理员邮箱" required type="email" value={email} />
        <input autoComplete="current-password" className="mt-3 w-full rounded-xl border border-white/10 bg-black/25 px-4 py-3 outline-none focus:border-violet-400" onChange={(event) => setPassword(event.target.value)} placeholder="密码" required type="password" value={password} />
        {error ? <p className="mt-3 text-sm text-red-300">{error}</p> : null}
        <button className="mt-5 w-full rounded-xl bg-violet-500 px-4 py-3 font-semibold disabled:opacity-50" disabled={submitting} type="submit">
          {submitting ? "登录中…" : "进入后台"}
        </button>
      </form>
    </main>
  );
}
