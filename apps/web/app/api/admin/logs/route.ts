import { NextResponse } from "next/server";
import { getAdminOverview } from "@/features/admin/admin-management-repository";
import { adminErrorResponse } from "@/app/api/admin/error-response";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await getAdminOverview();
    return NextResponse.json({
      logs: result.overview.adminLogs,
      dataSource: result.dataSource,
      warning: result.warning
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
