"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Package, PlayCircle, Sparkle } from "@phosphor-icons/react";

const navigationItems = [
  { href: "/dashboard", label: "开始创作", icon: Sparkle },
  { href: "/products", label: "我的商品", icon: Package },
  { href: "/scripts", label: "内容记录", icon: PlayCircle }
];

export function PrimaryNavigation({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();

  return (
    <nav aria-label="主导航" className={compact ? "grid grid-cols-3 gap-1" : "space-y-2"}>
      {navigationItems.map((item) => {
        const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            aria-current={active ? "page" : undefined}
            className={
              compact
                ? `flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] transition ${
                    active ? "bg-violet-500/15 text-violet-300" : "text-slate-500 hover:text-slate-200"
                  }`
                : `group flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                    active
                      ? "bg-violet-500/15 text-violet-300 ring-1 ring-inset ring-violet-400/10"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
                  }`
            }
            href={item.href}
          >
            <Icon aria-hidden size={compact ? 20 : 21} weight={active ? "fill" : "regular"} />
            <span className={compact ? "truncate" : ""}>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
