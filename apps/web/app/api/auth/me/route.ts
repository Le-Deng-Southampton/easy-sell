import { NextResponse } from "next/server";
import { getCurrentAuthContext } from "@/features/auth/auth-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const context = await getCurrentAuthContext();
  if (!context) {
    return NextResponse.json({ context: null }, { status: 401 });
  }

  return NextResponse.json({ context });
}
