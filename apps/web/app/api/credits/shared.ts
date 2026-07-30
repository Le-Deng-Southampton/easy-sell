import { NextResponse } from "next/server";
import { AuthInputError } from "@/features/auth/auth-repository";
import {
  CreditBalanceError,
  CreditInputError,
  CreditWebhookError
} from "@/features/billing/credit-wallet-repository";

export function creditErrorResponse(error: unknown) {
  if (error instanceof CreditBalanceError) {
    return NextResponse.json(
      {
        error: error.message,
        remainingCredits: error.remainingCredits
      },
      { status: error.status }
    );
  }
  if (
    error instanceof AuthInputError ||
    error instanceof CreditInputError ||
    error instanceof CreditWebhookError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[credits] API error", error);
  return NextResponse.json({ error: "智能创作次数服务暂时不可用。" }, { status: 500 });
}
