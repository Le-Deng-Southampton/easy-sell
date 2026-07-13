import { NextResponse } from "next/server";
import { createCompetitorReference, listCompetitorReferences } from "@/features/competitors/competitor-repository";
import { competitorErrorResponse } from "./error-response";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const result = await listCompetitorReferences(searchParams.get("productId") ?? undefined);
  return NextResponse.json(result);
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await createCompetitorReference(body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return competitorErrorResponse(error);
  }
}
