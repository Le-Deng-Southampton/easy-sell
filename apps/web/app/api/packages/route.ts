import { NextResponse } from "next/server";
import { createAssetPackage, listAssetPackages } from "@/features/packages/package-repository";
import { packageErrorResponse } from "./error-response";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await listAssetPackages();
    return NextResponse.json(result);
  } catch (error) {
    return packageErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await createAssetPackage(body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return packageErrorResponse(error);
  }
}
