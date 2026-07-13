import Link from "next/link";
import type { ReactNode } from "react";
import { navigationItems } from "@/features/admin/mock-data";
import { getCurrentAuthContext } from "@/features/auth/auth-repository";
import { LogoutButton } from "@/features/auth/logout-button";

export async function AppShell({ children }: { children: ReactNode }) {
  const authContext = await getCurrentAuthContext();

  return (
    <div className="min-h-screen bg-slate-100 text-slate-950">
      <aside className="fixed inset-y-0 left-0 hidden w-68 border-r border-slate-200 bg-white px-4 py-5 lg:block">
        <div className="mb-8 flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-lg font-bold text-white">AI</div>
          <div>
            <div className="text-sm font-bold">短视频内容增长平台</div>
            <div className="text-xs text-slate-500">Web SaaS + Desktop</div>
          </div>
        </div>
        <nav className="space-y-1">
          {navigationItems.map((item) => (
            <Link
              key={item.href}
              className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
              href={item.href}
            >
              <span>{item.label}</span>
              {item.badge ? <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">{item.badge}</span> : null}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="lg:pl-68">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 px-5 py-3 backdrop-blur">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">商用交付版控制台</div>
              <div className="text-xs text-slate-500">云端统一管理 AI、Prompt、额度、套餐和素材包</div>
            </div>
            <div className="flex items-center gap-3 text-sm">
              {authContext ? (
                <>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">{authContext.organization.name}</span>
                  <span className="hidden text-slate-600 sm:inline">
                    {authContext.user.name} · {authContext.member.roleName}
                  </span>
                  <LogoutButton />
                </>
              ) : (
                <Link className="rounded-md bg-slate-900 px-3 py-2 text-white" href="/login">
                  登录
                </Link>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-5 py-6">{children}</main>
      </div>
    </div>
  );
}
