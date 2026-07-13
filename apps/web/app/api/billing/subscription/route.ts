import { NextResponse } from "next/server";
import { changeCurrentSubscription } from "@/features/billing/billing-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await changeCurrentSubscription(body.planId);
    return NextResponse.json(result);
  } catch (error) {
    return billingErrorResponse(error);
  }
}
