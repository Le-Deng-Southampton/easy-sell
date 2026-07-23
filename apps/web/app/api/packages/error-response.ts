import { NextResponse } from "next/server";
import { databaseUnavailableResponse } from "@/app/api/database-error-response";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";
import { PackageInputError, PackageNotFoundError, PackagePermissionError } from "@/features/packages/package-repository";
import { ProductNotFoundError } from "@/features/products/product-repository";
import { ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";

export function packageErrorResponse(error: unknown) {
  const unavailable = databaseUnavailableResponse(error);
  if (unavailable) return unavailable;
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  if (
    error instanceof PackageInputError ||
    error instanceof PackageNotFoundError ||
    error instanceof PackagePermissionError ||
    error instanceof ProductNotFoundError ||
    error instanceof ScriptInputError ||
    error instanceof ScriptNotFoundError ||
    error instanceof ScriptPermissionError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[packages] Package API error", error);
  return NextResponse.json({ error: "素材包服务暂时不可用" }, { status: 500 });
}
