import { NextResponse } from "next/server";
import {
  CompetitorInputError,
  CompetitorNotFoundError,
  CompetitorPermissionError,
  deleteCompetitorReference,
  getCompetitorReference,
  updateCompetitorReference
} from "@/features/competitors/competitor-repository";

export const dynamic = "force-dynamic";

type CompetitorRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: CompetitorRouteContext) {
  try {
    const { id } = await context.params;
    const result = await getCompetitorReference(id);
    return NextResponse.json(result);
  } catch (error) {
    return competitorErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: CompetitorRouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const result = await updateCompetitorReference(id, body);
    return NextResponse.json(result);
  } catch (error) {
    return competitorErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: CompetitorRouteContext) {
  try {
    const { id } = await context.params;
    const result = await deleteCompetitorReference(id);
    return NextResponse.json(result);
  } catch (error) {
    return competitorErrorResponse(error);
  }
}

function competitorErrorResponse(error: unknown) {
  if (error instanceof CompetitorInputError || error instanceof CompetitorNotFoundError || error instanceof CompetitorPermissionError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[competitors] Unexpected API error", error);
  return NextResponse.json({ error: "竞品参考服务暂时不可用" }, { status: 500 });
}
