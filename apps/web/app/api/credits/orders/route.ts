import { NextResponse } from "next/server";
import { createCreditPackOrder } from "@/features/billing/credit-wallet-repository";
import { creditErrorResponse } from "../shared";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    return NextResponse.json(await createCreditPackOrder(body.packId), { status: 201 });
  } catch (error) {
    return creditErrorResponse(error);
  }
}
