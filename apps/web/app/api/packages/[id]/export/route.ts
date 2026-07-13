import { NextResponse } from "next/server";
import { exportAssetPackage } from "@/features/packages/package-repository";
import { packageErrorResponse } from "@/app/api/packages/error-response";

export const dynamic = "force-dynamic";

type PackageExportRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: PackageExportRouteContext) {
  try {
    const { id } = await context.params;
    const result = await exportAssetPackage(id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return packageErrorResponse(error);
  }
}
