import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    version: "0.1.0",
    platform: "windows",
    downloadUrl: null,
    releaseNotes: "Initial Electron shell for loading the Web SaaS app.",
    webUrl: process.env.DESKTOP_WEB_URL ?? process.env.APP_BASE_URL ?? "http://localhost:3000"
  });
}
