import { NextResponse } from "next/server";
import { getAssetPackage } from "@/features/packages/package-repository";
import { packageErrorResponse } from "@/app/api/packages/error-response";

export const dynamic = "force-dynamic";

type PackageRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: PackageRouteContext) {
  try {
    const { id } = await context.params;
    const result = await getAssetPackage(id);
    return NextResponse.json(result);
  } catch (error) {
    return packageErrorResponse(error);
  }
}
