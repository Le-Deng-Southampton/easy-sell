import { NextResponse } from "next/server";
import { getAiProviderStatus } from "@content-growth/ai";
import { FREE_PLAN_NAME, getProductEdition } from "@/features/billing/edition-policy";
import { isPublicRegistrationEnabled, requiresActiveSubscription } from "@/features/auth/access-policy";

export function GET() {
  const ai = getAiProviderStatus();
  return NextResponse.json({
    appBaseUrl: process.env.APP_BASE_URL ?? "http://localhost:3000",
    desktopWebUrl: process.env.DESKTOP_WEB_URL ?? "http://localhost:3000",
    edition: getProductEdition(),
    defaultPlan: FREE_PLAN_NAME,
    cloudAccess: true,
    publicRegistration: isPublicRegistrationEnabled(),
    accountAccessMode: requiresActiveSubscription() ? "licensed" : "open",
    aiProvider: ai.provider,
    aiModel: ai.model,
    aiReady: ai.ready,
    videoProvider: process.env.VIDEO_PROVIDER ?? "mock",
    featureFlags: {
      desktop_client: true,
      batch_generation: true,
      video_provider: true,
      deepseek_chat: ai.provider === "deepseek-chat"
    }
  });
}
