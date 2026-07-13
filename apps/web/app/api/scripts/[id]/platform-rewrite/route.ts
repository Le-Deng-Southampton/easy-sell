import { NextResponse } from "next/server";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";
import {
  createPlatformRewrite,
  listPlatformRewrites,
  PlatformRewriteInputError,
  PlatformRewritePermissionError
} from "@/features/scripts/platform-rewrite-repository";
import { ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";

export const dynamic = "force-dynamic";

type ScriptPlatformRewriteRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ScriptPlatformRewriteRouteContext) {
  try {
    const { id } = await context.params;
    const result = await listPlatformRewrites(id);
    return NextResponse.json(result);
  } catch (error) {
    return platformRewriteErrorResponse(error);
  }
}

export async function POST(request: Request, context: ScriptPlatformRewriteRouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const result = await createPlatformRewrite(id, body);
    return NextResponse.json(
      { platformRewrite: result.rewrite, dataSource: result.dataSource, warning: result.warning },
      { status: 201 }
    );
  } catch (error) {
    return platformRewriteErrorResponse(error);
  }
}

function platformRewriteErrorResponse(error: unknown) {
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  if (
    error instanceof PlatformRewriteInputError ||
    error instanceof PlatformRewritePermissionError ||
    error instanceof ScriptInputError ||
    error instanceof ScriptNotFoundError ||
    error instanceof ScriptPermissionError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[platform-rewrite] API error", error);
  return NextResponse.json({ error: "平台改写暂时不可用。" }, { status: 500 });
}
