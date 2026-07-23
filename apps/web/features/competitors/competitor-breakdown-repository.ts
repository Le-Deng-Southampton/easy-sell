import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { AnalysisRun, Prisma } from "@prisma/client";
import { createAiProvider } from "@content-growth/ai";
import { prisma } from "@content-growth/database";
import { loadPrompt } from "@content-growth/prompts";
import type { CompetitorBreakdownRecord, CompetitorReferenceRecord } from "@content-growth/types";
import { ensurePromptVersionRecord } from "@/features/admin/prompt-admin-repository";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { consumeQuota } from "@/features/billing/billing-repository";
import { persistGenerationSourceTraces } from "@/features/governance/source-trace-repository";
import {
  CompetitorPermissionError,
  getCompetitorReference,
  replaceCompetitorReferenceTags,
  requireCompetitorWritePermission
} from "./competitor-repository";
import { buildCompetitorStructureTags, normalizeCompetitorBreakdownOutput } from "./competitor-breakdown-policy";

export type CompetitorBreakdownDataSource = "database" | "memory";

export interface CompetitorBreakdownItemResult {
  breakdown: CompetitorBreakdownRecord | null;
  dataSource: CompetitorBreakdownDataSource;
  warning?: string;
}

const MEMORY_WARNING = "Database is unavailable. Competitor breakdowns are stored in memory for this dev session.";

type CompetitorBreakdownMemoryState = {
  breakdowns: CompetitorBreakdownRecord[];
};

const globalForCompetitorBreakdowns = globalThis as unknown as {
  competitorBreakdownMemoryState?: CompetitorBreakdownMemoryState;
  competitorBreakdownDbWarningLogged?: boolean;
};

export async function getLatestCompetitorBreakdown(referenceId: string): Promise<CompetitorBreakdownItemResult> {
  const reference = (await getCompetitorReference(referenceId)).reference;
  const databaseResult = await tryDatabase(() => getDatabaseBreakdown(reference));
  if (databaseResult !== null) {
    return { breakdown: databaseResult, dataSource: "database" };
  }

  const breakdown =
    getMemoryState().breakdowns
      .filter((item) => item.referenceId === reference.id)
      .sort(sortByCreatedAtDesc)[0] ?? null;
  return { breakdown, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function generateCompetitorBreakdown(referenceId: string): Promise<CompetitorBreakdownItemResult> {
  await requireGenerationPermission();
  await requireCompetitorWritePermission();
  const reference = (await getCompetitorReference(referenceId)).reference;
  await consumeQuota("competitor_breakdown", { refId: reference.id });

  const prompt = await loadPrompt("competitor-breakdown");
  const provider = createAiProvider();
  const input = buildBreakdownInput(reference);
  const generation = await provider.generate({
    type: "competitor_breakdown",
    promptName: prompt.name,
    promptVersion: prompt.version,
    systemPrompt: prompt.systemContent,
    input
  });
  const normalized = normalizeCompetitorBreakdownOutput(generation.output);
  await replaceCompetitorReferenceTags(reference.id, buildCompetitorStructureTags(normalized));

  const databaseResult = await tryDatabase(() =>
    persistDatabaseBreakdown({
      reference,
      input,
      output: generation.output,
      model: generation.model,
      promptVersionId: null,
      prompt,
      usage: generation.usage
    })
  );
  if (databaseResult) {
    return { breakdown: databaseResult, dataSource: "database" };
  }

  const breakdown: CompetitorBreakdownRecord = {
    id: `breakdown_${randomUUID()}`,
    referenceId: reference.id,
    productId: reference.productId,
    productName: reference.productName,
    ...normalized,
    generationRunId: `generation_${randomUUID()}`,
    model: generation.model,
    createdAt: new Date().toISOString()
  };
  const state = getMemoryState();
  state.breakdowns = [breakdown, ...state.breakdowns.filter((item) => item.referenceId !== reference.id)];
  return { breakdown, dataSource: "memory", warning: MEMORY_WARNING };
}

async function getDatabaseBreakdown(reference: CompetitorReferenceRecord): Promise<CompetitorBreakdownRecord | null> {
  const runs = await prisma.analysisRun.findMany({
    where: { productId: reference.productId, type: "competitor_breakdown" },
    orderBy: { createdAt: "desc" },
    take: 20
  });
  const run = runs.find((item) => readInputReferenceId(item.inputJson) === reference.id);
  if (!run) {
    return null;
  }
  return hydrateDatabaseBreakdown(reference, run);
}

async function persistDatabaseBreakdown(input: {
  reference: CompetitorReferenceRecord;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  model: string;
  promptVersionId: string | null;
  prompt: { name: string; version: string; content: string; filePath: string };
  usage: { inputTokens: number; outputTokens: number; costCents: number };
}): Promise<CompetitorBreakdownRecord> {
  const context = await requireCurrentAuthContext().catch(() => null);
  const promptVersionId = input.promptVersionId ?? (await ensurePromptVersionRecord(input.prompt));
  const runId = await prisma.$transaction(async (tx) => {
    const generationRun = await tx.generationRun.create({
      data: {
        userId: context?.user.id,
        promptVersionId,
        model: input.model,
        inputJson: toInputJson(input.input),
        outputJson: toInputJson(input.output),
        status: "succeeded"
      }
    });
    await tx.modelUsageLog.create({
      data: {
        generationRunId: generationRun.id,
        inputTokens: input.usage.inputTokens,
        outputTokens: input.usage.outputTokens,
        costCents: input.usage.costCents,
        model: input.model
      }
    });
    const analysisRun = await tx.analysisRun.create({
      data: {
        productId: input.reference.productId,
        type: "competitor_breakdown",
        inputJson: toInputJson(input.input),
        outputJson: toInputJson(input.output),
        generationRunId: generationRun.id
      }
    });
    return { analysisRunId: analysisRun.id, generationRunId: generationRun.id };
  });

  await persistGenerationSourceTraces(runId.generationRunId, input.input, [
    { sourceType: "competitor_reference", sourceId: input.reference.id, relation: "uses_reference" },
    ...(promptVersionId ? [{ sourceType: "prompt_version", sourceId: promptVersionId, relation: "uses_prompt" }] : [])
  ]);

  const run = await prisma.analysisRun.findUnique({ where: { id: runId.analysisRunId } });
  if (!run) {
    return buildRecordFromOutput(input.reference, `breakdown_${randomUUID()}`, null, input.model, input.output, new Date());
  }
  return hydrateDatabaseBreakdown(input.reference, run);
}

async function hydrateDatabaseBreakdown(reference: CompetitorReferenceRecord, run: AnalysisRun): Promise<CompetitorBreakdownRecord> {
  const generationRun = run.generationRunId ? await prisma.generationRun.findUnique({ where: { id: run.generationRunId } }) : null;
  return buildRecordFromOutput(reference, run.id, run.generationRunId, generationRun?.model ?? "unknown", readJsonRecord(run.outputJson), run.createdAt);
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }

  try {
    return await operation();
  } catch (error) {
    if (error instanceof CompetitorPermissionError) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForCompetitorBreakdowns.competitorBreakdownDbWarningLogged) {
      console.warn("[competitors] Falling back to memory store because competitor breakdown persistence failed.", error);
      globalForCompetitorBreakdowns.competitorBreakdownDbWarningLogged = true;
    }
    return null;
  }
}

async function requireGenerationPermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new CompetitorPermissionError("Please sign in before generating competitor breakdowns.", 401);
  }
  if (!context.member.permissions.includes("generation:write")) {
    throw new CompetitorPermissionError("Current role cannot run AI generation.");
  }
}

function buildBreakdownInput(reference: CompetitorReferenceRecord): Record<string, unknown> {
  return {
    referenceId: reference.id,
    productId: reference.productId,
    productName: reference.productName,
    platform: reference.platform,
    reference_title: reference.content.title,
    reference_speech: reference.content.speech,
    reference_subtitles: reference.content.subtitles,
    reference_cover_copy: reference.content.coverCopy,
    user_provided_metrics: reference.metric,
    user_notes: reference.notes
  };
}

function buildRecordFromOutput(
  reference: CompetitorReferenceRecord,
  id: string,
  generationRunId: string | null,
  model: string,
  output: Record<string, unknown>,
  createdAt: Date
): CompetitorBreakdownRecord {
  return {
    id,
    referenceId: reference.id,
    productId: reference.productId,
    productName: reference.productName,
    ...normalizeCompetitorBreakdownOutput(output),
    generationRunId,
    model,
    createdAt: createdAt.toISOString()
  };
}

function readInputReferenceId(value: unknown): string {
  return readJsonRecord(value).referenceId?.toString() ?? "";
}

function readJsonRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function toInputJson(value: Record<string, unknown>): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function getMemoryState(): CompetitorBreakdownMemoryState {
  if (!globalForCompetitorBreakdowns.competitorBreakdownMemoryState) {
    globalForCompetitorBreakdowns.competitorBreakdownMemoryState = {
      breakdowns: []
    };
  }
  return globalForCompetitorBreakdowns.competitorBreakdownMemoryState;
}

function sortByCreatedAtDesc(left: CompetitorBreakdownRecord, right: CompetitorBreakdownRecord): number {
  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}
