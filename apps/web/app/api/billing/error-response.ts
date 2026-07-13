import { NextResponse } from "next/server";
import { AuthInputError } from "@/features/auth/auth-repository";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";

export function billingErrorResponse(error: unknown) {
  if (error instanceof BillingQuotaExceededError) {
    return NextResponse.json(
      {
        error: error.message,
        actionType: error.actionType,
        limit: error.limit,
        used: error.used,
        remaining: error.remaining
      },
      { status: error.status }
    );
  }
  if (error instanceof AuthInputError || error instanceof BillingInputError || error instanceof BillingPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[billing] API error", error);
  return NextResponse.json({ error: "额度套餐服务暂时不可用" }, { status: 500 });
}
