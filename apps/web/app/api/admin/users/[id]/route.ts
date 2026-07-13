import { NextResponse } from "next/server";
import { updateAdminUserStatus } from "@/features/admin/admin-management-repository";
import { adminErrorResponse } from "@/app/api/admin/error-response";

export const dynamic = "force-dynamic";

type AdminUserRouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: AdminUserRouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const result = await updateAdminUserStatus(id, body.status);
    return NextResponse.json(result);
  } catch (error) {
    return adminErrorResponse(error);
  }
}
