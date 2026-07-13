import { NextResponse } from "next/server";
import { getBillingOverview } from "@/features/billing/billing-repository";
import { billingErrorResponse } from "./error-response";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await getBillingOverview();
    return NextResponse.json(result);
  } catch (error) {
    return billingErrorResponse(error);
  }
}
