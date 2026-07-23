import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";
import { PackageInputError, PackageNotFoundError, PackagePermissionError } from "@/features/packages/package-repository";
import { ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";
import {
  createVideoTask,
  listVideoTasks,
  VideoTaskInputError,
  VideoTaskPermissionError
} from "@/features/video-tasks/video-task-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await listVideoTasks();
    return NextResponse.json(result);
  } catch (error) {
    return videoTaskErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await createVideoTask(body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return videoTaskErrorResponse(error);
  }
}

function videoTaskErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  if (
    error instanceof VideoTaskInputError ||
    error instanceof VideoTaskPermissionError ||
    error instanceof ScriptInputError ||
    error instanceof ScriptNotFoundError ||
    error instanceof ScriptPermissionError ||
    error instanceof PackageInputError ||
    error instanceof PackageNotFoundError ||
    error instanceof PackagePermissionError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[video-tasks] API error", error);
  return NextResponse.json({ error: "视频任务暂时不可用。" }, { status: 500 });
}
