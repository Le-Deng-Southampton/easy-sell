import { NextResponse } from "next/server";
import { getGovernanceOverview, GovernancePermissionError } from "@/features/governance/governance-repository";

export async function GET() {
  try {
    return NextResponse.json(await getGovernanceOverview());
  } catch (error) {
    if (error instanceof GovernancePermissionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[governance] Governance API error", error);
    return NextResponse.json({ error: "治理诊断暂时不可用。" }, { status: 500 });
  }
}
