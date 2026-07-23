"use client";

import { useRouter } from "next/navigation";
import { Button } from "@content-growth/ui";

export function LogoutButton() {
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <Button className="!px-2.5 !py-1.5 !text-xs" variant="ghost" onClick={logout}>
      退出
    </Button>
  );
}
