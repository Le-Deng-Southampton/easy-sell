import { NextResponse } from "next/server";
import { CreationJobInputError, retryCreationJob } from "@/features/creation/creation-job-repository";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    return NextResponse.json(await retryCreationJob(id));
  } catch (error) {
    if (error instanceof CreationJobInputError || hasStatus(error)) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "重试任务失败。" }, { status: 500 });
  }
}

function hasStatus(error: unknown): error is Error & { status: number } {
  return error instanceof Error && "status" in error && typeof error.status === "number";
}
