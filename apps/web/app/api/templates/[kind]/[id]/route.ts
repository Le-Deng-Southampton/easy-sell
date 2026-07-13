import { NextResponse } from "next/server";
import { deleteTemplateLibraryItem, updateTemplateLibraryItem } from "@/features/templates/template-library-repository";
import { templateLibraryErrorResponse } from "../../error-response";

export const dynamic = "force-dynamic";

type TemplateItemRouteContext = {
  params: Promise<{ kind: string; id: string }>;
};

export async function PATCH(request: Request, context: TemplateItemRouteContext) {
  try {
    const { kind, id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const result = await updateTemplateLibraryItem(kind, id, body);
    return NextResponse.json(result);
  } catch (error) {
    return templateLibraryErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: TemplateItemRouteContext) {
  try {
    const { kind, id } = await context.params;
    const result = await deleteTemplateLibraryItem(kind, id);
    return NextResponse.json(result);
  } catch (error) {
    return templateLibraryErrorResponse(error);
  }
}
