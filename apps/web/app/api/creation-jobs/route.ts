import { NextResponse } from "next/server";
import { createCreationJob, CreationJobInputError } from "@/features/creation/creation-job-repository";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await createCreationJob(body);
    return NextResponse.json(result, { status: result.reused ? 200 : 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

function errorResponse(error: unknown) {
  if (error instanceof CreationJobInputError || hasStatus(error)) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[creation-jobs] Unable to create job", error);
  return NextResponse.json({ error: "创建任务失败。" }, { status: 500 });
}

function hasStatus(error: unknown): error is Error & { status: number } {
  return error instanceof Error && "status" in error && typeof error.status === "number";
}
