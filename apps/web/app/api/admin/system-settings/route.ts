import { NextResponse } from "next/server";
import { getAdminOverview, upsertSystemSetting } from "@/features/admin/admin-management-repository";
import { adminErrorResponse } from "@/app/api/admin/error-response";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await getAdminOverview();
    return NextResponse.json({
      systemSettings: result.overview.systemSettings,
      dataSource: result.dataSource,
      warning: result.warning
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await upsertSystemSetting(body);
    return NextResponse.json(result);
  } catch (error) {
    return adminErrorResponse(error);
  }
}
