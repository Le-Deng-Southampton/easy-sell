import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    appBaseUrl: process.env.APP_BASE_URL ?? "http://localhost:3000",
    desktopWebUrl: process.env.DESKTOP_WEB_URL ?? "http://localhost:3000",
    aiProvider: process.env.AI_PROVIDER ?? "mock",
    videoProvider: process.env.VIDEO_PROVIDER ?? "mock",
    featureFlags: {
      desktop_client: true,
      batch_generation: true,
      video_provider: true
    }
  });
}
