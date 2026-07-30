import { NextResponse } from "next/server";
import { confirmCreditPackOrder } from "@/features/billing/credit-wallet-repository";
import { creditErrorResponse } from "../../shared";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const webhookSecret = request.headers.get("x-credit-webhook-secret");
    return NextResponse.json(
      await confirmCreditPackOrder({
        orderId: body.orderId,
        webhookSecret
      })
    );
  } catch (error) {
    return creditErrorResponse(error);
  }
}
