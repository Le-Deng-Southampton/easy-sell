import { NextResponse } from "next/server";
import { getCreditWallet } from "@/features/billing/credit-wallet-repository";
import { creditErrorResponse } from "./shared";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getCreditWallet());
  } catch (error) {
    return creditErrorResponse(error);
  }
}
