import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/features/auth/auth-repository";
import { AdminLoginClient } from "./admin-login-client";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const context = await getCurrentAuthContext();
  if (context?.accessMode === "admin" && context.member.permissions.includes("admin:manage")) {
    redirect("/admin");
  }
  return <AdminLoginClient />;
}
