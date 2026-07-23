import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { GearSix } from "@phosphor-icons/react/dist/ssr";
import { PrimaryNavigation } from "@/components/primary-navigation";
import { getCurrentAuthContext } from "@/features/auth/auth-repository";
import { LogoutButton } from "@/features/auth/logout-button";
import { isFreeEdition } from "@/features/billing/edition-policy";

export async function AppShell({ children }: { children: ReactNode }) {
  const authContext = await getCurrentAuthContext();
  const freeEdition = isFreeEdition();

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[272px] border-r border-white/[0.07] bg-[#0b0d13] px-5 py-7 lg:flex lg:flex-col">
        <Link className="mb-12 flex items-center gap-3 px-2" href="/dashboard">
          <Image
            alt="易捷兽"
            className="h-12 w-12 rounded-[14px]"
            height={48}
            priority
            src="/images/yijieshou-app-icon.png"
            width={48}
          />
          <span className="text-[22px] font-bold tracking-[0.06em] text-white">易捷售</span>
        </Link>

        <PrimaryNavigation />

        <div className="mt-auto border-t border-white/[0.07] px-3 pt-5">
          <Link className="mb-4 flex items-center gap-2 text-sm text-slate-500 transition hover:text-white" href="/settings">
            <GearSix aria-hidden size={18} />
            设置与服务状态
          </Link>
          {freeEdition ? (
            <div className="mb-4 inline-flex rounded-full bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">免费套餐 · 永久免费</div>
          ) : null}
          {authContext ? (
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-sm font-semibold text-slate-200">
                {authContext.user.name.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-slate-200">{authContext.user.name}</div>
                <div className="truncate text-xs text-slate-600">{authContext.organization.name}</div>
              </div>
              <LogoutButton />
            </div>
          ) : (
            <Link className="text-sm text-slate-400 transition hover:text-white" href="/login">
              登录账号
            </Link>
          )}
        </div>
      </aside>

      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#0b0d13]/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mb-3 flex items-center justify-between">
          <Link className="flex items-center gap-2 font-bold tracking-[0.08em] text-white" href="/dashboard">
            <Image
              alt="易捷兽"
              className="h-9 w-9 rounded-[10px]"
              height={36}
              priority
              src="/images/yijieshou-app-icon.png"
              width={36}
            />
            易捷售
          </Link>
          <Link aria-label="设置与服务状态" className="rounded-lg p-2 text-slate-500 transition hover:bg-white/5 hover:text-white" href="/settings">
            <GearSix aria-hidden size={20} />
          </Link>
        </div>
        <PrimaryNavigation compact />
      </header>

      <div className="lg:pl-[272px]">
        <main className="app-content min-h-screen px-4 py-8 sm:px-6 lg:px-12 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
