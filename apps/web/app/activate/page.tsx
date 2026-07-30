import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/features/auth/auth-repository";
import { ActivationClient } from "./activation-client";

export const dynamic = "force-dynamic";

export default async function ActivatePage() {
  const context = await getCurrentAuthContext();
  if (context) redirect("/dashboard");
  return <ActivationClient />;
}
