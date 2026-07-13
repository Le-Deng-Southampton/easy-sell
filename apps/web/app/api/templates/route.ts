import { NextResponse } from "next/server";
import { createTemplateLibraryItem, getTemplateLibraryOverview } from "@/features/templates/template-library-repository";
import { templateLibraryErrorResponse } from "./error-response";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const result = await getTemplateLibraryOverview();
    return NextResponse.json(result);
  } catch (error) {
    return templateLibraryErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await createTemplateLibraryItem(body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return templateLibraryErrorResponse(error);
  }
}
