import { NextResponse } from "next/server";
import { importCapturedPageForCurrentUser } from "@/features/capture/capture-repository";
import { captureErrorResponse } from "../http";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    return NextResponse.json(await importCapturedPageForCurrentUser(body), { status: 201 });
  } catch (error) {
    return captureErrorResponse(error);
  }
}
