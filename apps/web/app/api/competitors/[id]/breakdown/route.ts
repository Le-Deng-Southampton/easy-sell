import { NextResponse } from "next/server";
import { BillingInputError, BillingPermissionError, BillingQuotaExceededError } from "@/features/billing/billing-repository";
import { generateCompetitorBreakdown, getLatestCompetitorBreakdown } from "@/features/competitors/competitor-breakdown-repository";
import { billingErrorResponse } from "@/app/api/billing/error-response";
import { competitorErrorResponse } from "../../error-response";

export const dynamic = "force-dynamic";

type CompetitorBreakdownRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: CompetitorBreakdownRouteContext) {
  try {
    const { id } = await context.params;
    const result = await getLatestCompetitorBreakdown(id);
    return NextResponse.json(result);
  } catch (error) {
    return breakdownErrorResponse(error);
  }
}

export async function POST(_request: Request, context: CompetitorBreakdownRouteContext) {
  try {
    const { id } = await context.params;
    const result = await generateCompetitorBreakdown(id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return breakdownErrorResponse(error);
  }
}

function breakdownErrorResponse(error: unknown) {
  if (error instanceof BillingInputError || error instanceof BillingPermissionError || error instanceof BillingQuotaExceededError) {
    return billingErrorResponse(error);
  }
  return competitorErrorResponse(error);
}
