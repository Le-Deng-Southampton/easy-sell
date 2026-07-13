import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    ok: true,
    service: "ai-short-video-growth-web",
    delivery: ["web-saas", "electron-client", "private-deployment"],
    timestamp: new Date().toISOString()
  });
}
