import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";
import { ProductNotFoundError, ProductPermissionError } from "@/features/products/product-repository";
import { ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";
import { VideoTaskPermissionError } from "@/features/video-tasks/video-task-repository";
import { VideoRenderInputError } from "@/features/video-render/video-render-policy";
import { renderProductVideo } from "@/features/video-render/video-renderer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 240;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    return NextResponse.json(await renderProductVideo(body), { status: 201 });
  } catch (error) {
    const unavailable = databaseUnavailableResponse(error);
    if (unavailable) return unavailable;
    if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
      return billingErrorResponse(error);
    }
    if (
      error instanceof VideoRenderInputError ||
      error instanceof ProductNotFoundError ||
      error instanceof ProductPermissionError ||
      error instanceof ScriptInputError ||
      error instanceof ScriptNotFoundError ||
      error instanceof ScriptPermissionError ||
      error instanceof VideoTaskPermissionError
    ) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[video-renders] Render failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "成片生成失败，请稍后重试。" },
      { status: 500 }
    );
  }
}
