import { NextResponse } from "next/server";
import { updateAdminOrganizationStatus } from "@/features/admin/admin-management-repository";
import { adminErrorResponse } from "@/app/api/admin/error-response";

export const dynamic = "force-dynamic";

type AdminOrganizationRouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: AdminOrganizationRouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const result = await updateAdminOrganizationStatus(id, body.status);
    return NextResponse.json(result);
  } catch (error) {
    return adminErrorResponse(error);
  }
}
