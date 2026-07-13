import { NextResponse } from "next/server";
import { AuthInputError, listCurrentOrganizationMembers } from "@/features/auth/auth-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await listCurrentOrganizationMembers();
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthInputError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("[organizations] Members API error", error);
    return NextResponse.json({ error: "组织成员服务暂时不可用" }, { status: 500 });
  }
}
