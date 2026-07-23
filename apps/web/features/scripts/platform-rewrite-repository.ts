import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { PlatformRewriteJob, Prisma } from "@prisma/client";
import { createAiProvider } from "@content-growth/ai";
import { prisma } from "@content-growth/database";
import { loadPrompt } from "@content-growth/prompts";
import type {
  PlatformRewriteInput,
  PlatformRewriteJobRecord,
  PlatformRewriteTarget,
  PlatformRewriteVariantRecord,
  VideoScriptRecord
} from "@content-growth/types";
import { ensurePromptVersionRecord } from "@/features/admin/prompt-admin-repository";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { consumeQuota } from "@/features/billing/billing-repository";
import { persistGenerationSourceTraces } from "@/features/governance/source-trace-repository";
import { getVideoScript } from "./script-repository";
import { normalizePlatformRewriteInput, normalizePlatformRewriteOutput } from "./platform-rewrite-policy";

export type PlatformRewriteDataSource = "database" | "memory";

export interface PlatformRewriteListResult {
  rewrites: PlatformRewriteJobRecord[];
  dataSource: PlatformRewriteDataSource;
  warning?: string;
}

export interface PlatformRewriteItemResult {
  rewrite: PlatformRewriteJobRecord;
  dataSource: PlatformRewriteDataSource;
  warning?: string;
}

export class PlatformRewriteInputError extends Error {
  status = 400;
}

export class PlatformRewritePermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

const MEMORY_WARNING = "数据库不可用，平台改写记录当前使用内存演示模式；重启开发服务后新增内容会丢失。";

type PlatformRewriteMemoryState = {
  rewrites: PlatformRewriteJobRecord[];
};

const globalForPlatformRewrite = globalThis as unknown as {
  platformRewriteMemoryState?: PlatformRewriteMemoryState;
  platformRewriteDbWarningLogged?: boolean;
};

export async function listPlatformRewrites(scriptId: string): Promise<PlatformRewriteListResult> {
  await requireGenerationReadPermission();
  const script = (await getVideoScript(scriptId)).script;
  const databaseResult = await tryDatabase(() => listDatabasePlatformRewrites(script.id));
  if (databaseResult) {
    return { rewrites: databaseResult, dataSource: "database" };
  }

  const rewrites = getMemoryState().rewrites
    .filter((rewrite) => rewrite.scriptId === script.id)
    .sort(sortByCreatedAtDesc);
  return { rewrites, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function createPlatformRewrite(scriptId: string, input: PlatformRewriteInput): Promise<PlatformRewriteItemResult> {
  await requireGenerationWritePermission();
  const script = (await getVideoScript(scriptId)).script;
  const normalizedInput = normalizePlatformRewriteInput(input);
  await consumeQuota("platform_rewrite", { refId: script.id });

  const prompt = await loadPrompt("platform-rewrite");
  const provider = createAiProvider();
  const generationInput = buildPlatformRewritePromptInput(script, normalizedInput);
  const generation = await provider.generate({
    type: "platform_rewrite",
    promptName: prompt.name,
    promptVersion: prompt.version,
    systemPrompt: prompt.systemContent,
    input: generationInput
  });
  const variants = normalizePlatformRewriteOutput(generation.output, normalizedInput.targetPlatforms);

  const databaseResult = await tryDatabase(async () => {
    const promptVersionId = await ensurePromptVersionRecord(prompt);
    const generationRun = await prisma.generationRun.create({
      data: {
        userId: (await requireCurrentAuthContext()).user.id,
        promptVersionId,
        model: generation.model,
        inputJson: toInputJson(generationInput),
        outputJson: toInputJson(generation.output),
        status: "succeeded"
      }
    });
    await prisma.modelUsageLog.create({
      data: {
        generationRunId: generationRun.id,
        inputTokens: generation.usage.inputTokens,
        outputTokens: generation.usage.outputTokens,
        costCents: generation.usage.costCents,
        model: generation.model
      }
    });
    const job = await prisma.platformRewriteJob.create({
      data: {
        scriptId: script.id,
        targetPlatform: normalizedInput.targetPlatforms.join(","),
        status: "succeeded",
        resultJson: toInputJson({
          targetPlatforms: normalizedInput.targetPlatforms,
          variants,
          generationRunId: generationRun.id,
          model: generation.model,
          error: null
        })
      }
    });
    await persistGenerationSourceTraces(generationRun.id, generationInput, [
      { sourceType: "script", sourceId: script.id, relation: "uses_script" },
      ...(promptVersionId ? [{ sourceType: "prompt_version", sourceId: promptVersionId, relation: "uses_prompt" }] : [])
    ]);
    return mapDatabasePlatformRewrite(job);
  });
  if (databaseResult) {
    return { rewrite: databaseResult, dataSource: "database" };
  }

  const rewrite: PlatformRewriteJobRecord = {
    id: `platform_rewrite_${randomUUID()}`,
    scriptId: script.id,
    targetPlatforms: normalizedInput.targetPlatforms,
    status: "succeeded",
    variants,
    generationRunId: `generation_${randomUUID()}`,
    model: generation.model,
    error: null,
    createdAt: new Date().toISOString()
  };
  getMemoryState().rewrites = [rewrite, ...getMemoryState().rewrites];
  return { rewrite, dataSource: "memory", warning: MEMORY_WARNING };
}

async function listDatabasePlatformRewrites(scriptId: string): Promise<PlatformRewriteJobRecord[]> {
  const jobs = await prisma.platformRewriteJob.findMany({
    where: { scriptId },
    orderBy: { createdAt: "desc" },
    take: 50
  });
  return jobs.map(mapDatabasePlatformRewrite);
}

function buildPlatformRewritePromptInput(
  script: VideoScriptRecord,
  input: ReturnType<typeof normalizePlatformRewriteInput>
): Record<string, unknown> {
  return {
    scriptId: script.id,
    productName: script.productName,
    original_script: {
      title: script.title,
      hook: script.hook,
      sections: script.sections,
      cta: script.cta,
      riskNotes: script.riskNotes,
      scriptText: script.scriptText
    },
    target_platforms: input.targetPlatforms,
    rewrite_goal: input.rewriteGoal,
    compliance_notes: ["不得复制竞品原文", "避免绝对化和医疗化表达", "保持商品卖点边界"]
  };
}

function mapDatabasePlatformRewrite(job: PlatformRewriteJob): PlatformRewriteJobRecord {
  const result = readJsonRecord(job.resultJson);
  const variants = readVariants(result.variants);
  return {
    id: job.id,
    scriptId: job.scriptId,
    targetPlatforms: readPlatforms(result.targetPlatforms).length > 0 ? readPlatforms(result.targetPlatforms) : readPlatforms(job.targetPlatform.split(",")),
    status: normalizeStatus(job.status),
    variants,
    generationRunId: typeof result.generationRunId === "string" ? result.generationRunId : null,
    model: typeof result.model === "string" ? result.model : "unknown",
    error: typeof result.error === "string" ? result.error : null,
    createdAt: job.createdAt.toISOString()
  };
}

async function requireGenerationReadPermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new PlatformRewritePermissionError("请先登录后再读取平台改写记录。", 401);
  }
  if (!context.member.permissions.includes("generation:read") && !context.member.permissions.includes("generation:write")) {
    throw new PlatformRewritePermissionError("当前角色不能读取平台改写记录。");
  }
}

async function requireGenerationWritePermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new PlatformRewritePermissionError("请先登录后再运行平台改写。", 401);
  }
  if (!context.member.permissions.includes("generation:write")) {
    throw new PlatformRewritePermissionError("当前角色不能运行平台改写。");
  }
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }
  try {
    return await operation();
  } catch (error) {
    if (error instanceof PlatformRewriteInputError || error instanceof PlatformRewritePermissionError) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForPlatformRewrite.platformRewriteDbWarningLogged) {
      console.warn("[platform-rewrite] Falling back to memory store because database access failed.", error);
      globalForPlatformRewrite.platformRewriteDbWarningLogged = true;
    }
    return null;
  }
}

function readVariants(value: unknown): PlatformRewriteVariantRecord[] {
  return Array.isArray(value) ? (value as PlatformRewriteVariantRecord[]) : [];
}

function readPlatforms(value: unknown): PlatformRewriteTarget[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map(String)
    .filter((platform): platform is PlatformRewriteTarget =>
      platform === "douyin" || platform === "xhs" || platform === "kuaishou" || platform === "bilibili" || platform === "video-account"
    );
}

function normalizeStatus(value: string): PlatformRewriteJobRecord["status"] {
  if (value === "queued" || value === "running" || value === "succeeded" || value === "failed" || value === "cancelled") {
    return value;
  }
  return "queued";
}

function readJsonRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function getMemoryState(): PlatformRewriteMemoryState {
  if (!globalForPlatformRewrite.platformRewriteMemoryState) {
    globalForPlatformRewrite.platformRewriteMemoryState = { rewrites: [] };
  }
  globalForPlatformRewrite.platformRewriteMemoryState.rewrites ??= [];
  return globalForPlatformRewrite.platformRewriteMemoryState;
}

function sortByCreatedAtDesc(left: PlatformRewriteJobRecord, right: PlatformRewriteJobRecord): number {
  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}
