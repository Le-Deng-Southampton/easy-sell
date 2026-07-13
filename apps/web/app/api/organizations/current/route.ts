import { NextResponse } from "next/server";
import { AuthInputError, requireCurrentAuthContext } from "@/features/auth/auth-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const context = await requireCurrentAuthContext();
    return NextResponse.json({
      organization: context.organization,
      member: context.member,
      dataSource: context.dataSource,
      warning: context.warning
    });
  } catch (error) {
    if (error instanceof AuthInputError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("[organizations] Current API error", error);
    return NextResponse.json({ error: "组织服务暂时不可用" }, { status: 500 });
  }
}
