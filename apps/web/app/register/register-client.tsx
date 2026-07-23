"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card } from "@content-growth/ui";

export function RegisterClient({ freeEdition = false }: { freeEdition?: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, organizationName, password })
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "注册失败");
      }

      router.push("/dashboard");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "注册失败");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center">
      <Card className="w-full">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold">注册组织空间</h1>
          {freeEdition ? <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">免费套餐</span> : null}
        </div>
        <p className="mt-2 text-sm text-slate-600">
          {freeEdition
            ? "创建账号即可获得永久免费套餐，使用与原版一致的内容流程和云端能力。"
            : "创建账号后会自动生成组织空间，并授予 Owner 权限。"}
        </p>
        <form className="mt-5 space-y-3" onSubmit={handleSubmit}>
          <input
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
            placeholder="邮箱"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <input
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
            placeholder="姓名"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <input
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
            placeholder="组织名称"
            value={organizationName}
            onChange={(event) => setOrganizationName(event.target.value)}
          />
          <input
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
            placeholder="密码，至少 8 位"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error ? <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</div> : null}
          <Button className="w-full" type="submit" disabled={isLoading}>
            {freeEdition ? "免费创建并进入云端" : "创建账号"}
          </Button>
        </form>
        <Link className="mt-4 block text-sm text-blue-700" href="/login">
          已有账号，去登录
        </Link>
      </Card>
    </div>
  );
}
