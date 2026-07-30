import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { CoverCopy, Prisma, ShootingChecklist, ShotPlan, SubtitleBlock } from "@prisma/client";
import { createAiProvider } from "@content-growth/ai";
import { prisma } from "@content-growth/database";
import { loadPrompt } from "@content-growth/prompts";
import type { ScriptProductionAssetsRecord, ShotPlanItemRecord, VideoScriptRecord } from "@content-growth/types";
import { ensurePromptVersionRecord } from "@/features/admin/prompt-admin-repository";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { consumeQuota } from "@/features/billing/billing-repository";
import { persistGenerationSourceTraces } from "@/features/governance/source-trace-repository";
import { getProduct } from "@/features/products/product-repository";
import { getVideoScript, ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";

export type ScriptAssetsDataSource = "database" | "memory";

export interface ScriptAssetsResult {
  assets: ScriptProductionAssetsRecord | null;
  dataSource: ScriptAssetsDataSource;
  warning?: string;
}

const MEMORY_WARNING = "数据库不可用，当前使用内存演示脚本素材；重启开发服务后新增内容会丢失。";

type ScriptAssetsMemoryState = {
  assetsByScriptId: Record<string, ScriptProductionAssetsRecord>;
};

const globalForScriptAssets = globalThis as unknown as {
  scriptAssetsMemoryState?: ScriptAssetsMemoryState;
  scriptAssetsDbWarningLogged?: boolean;
};

export async function getScriptProductionAssets(scriptId: string): Promise<ScriptAssetsResult> {
  const script = await getVideoScript(scriptId);
  const databaseResult = await tryDatabase(() => getDatabaseAssets(script.script));
  if (databaseResult) {
    return { assets: databaseResult, dataSource: "database" };
  }

  return {
    assets: getMemoryState().assetsByScriptId[script.script.id] ?? null,
    dataSource: "memory",
    warning: MEMORY_WARNING
  };
}

export async function generateScriptProductionAssets(
  scriptId: string,
  options: { chargeQuota?: boolean } = {}
): Promise<ScriptAssetsResult> {
  await requireGenerationPermission();
  const script = (await getVideoScript(scriptId)).script;
  if (options.chargeQuota ?? true) {
    await consumeQuota("shot_plan_generation", { refId: script.id });
  }
  const product = (await getProduct(script.productId)).product;
  const prompt = await loadPrompt("shot-plan");
  const provider = createAiProvider();
  const generationInput = {
    productName: product.name,
    video_script: script,
    product_images: product.images,
    shooting_constraints: ["竖屏短视频", "真实使用场景", "不复制竞品画面", "封面避免夸大承诺"]
  };
  const generation = await provider.generate({
    type: "shot_plan_generation",
    promptName: prompt.name,
    promptVersion: prompt.version,
    systemPrompt: prompt.systemContent,
    input: generationInput
  });
  const normalized = normalizeAssetsOutput(generation.output, script.id);

  const databaseResult = await tryDatabase(async () =>
    persistDatabaseAssets({
      script,
      normalized,
      generationInput,
      generationOutput: generation.output,
      generationUsage: generation.usage,
      model: generation.model,
      promptVersionId: await ensurePromptVersionRecord(prompt)
    })
  );
  if (databaseResult) {
    return { assets: databaseResult, dataSource: "database" };
  }

  const assets: ScriptProductionAssetsRecord = {
    ...normalized,
    generationRunId: `generation_${randomUUID()}`,
    model: generation.model,
    createdAt: new Date().toISOString()
  };
  getMemoryState().assetsByScriptId[script.id] = assets;
  return { assets, dataSource: "memory", warning: MEMORY_WARNING };
}

async function getDatabaseAssets(script: VideoScriptRecord): Promise<ScriptProductionAssetsRecord | null> {
  const [shotPlan, subtitles, coverCopies, checklist] = await Promise.all([
    prisma.shotPlan.findFirst({ where: { scriptId: script.id }, orderBy: { createdAt: "desc" } }),
    prisma.subtitleBlock.findMany({ where: { scriptId: script.id }, orderBy: { startTime: "asc" } }),
    prisma.coverCopy.findMany({ where: { scriptId: script.id }, orderBy: { createdAt: "asc" } }),
    prisma.shootingChecklist.findFirst({ where: { scriptId: script.id }, orderBy: { createdAt: "desc" } })
  ]);

  if (!shotPlan && subtitles.length === 0 && coverCopies.length === 0 && !checklist) {
    return null;
  }

  const shotPayload = readJsonRecord(shotPlan?.shotsJson);
  const checklistPayload = readJsonRecord(checklist?.itemsJson);
  return {
    scriptId: script.id,
    shots: readShots(shotPayload.items ?? shotPlan?.shotsJson),
    subtitles: subtitles.map(mapSubtitle),
    coverCopies: coverCopies.map(mapCoverCopy),
    shootingChecklist: readStringArray(checklistPayload.items ?? checklist?.itemsJson),
    generationRunId: typeof shotPayload.generationRunId === "string" ? shotPayload.generationRunId : null,
    model: typeof shotPayload.model === "string" ? shotPayload.model : "unknown",
    createdAt: (shotPlan?.createdAt ?? checklist?.createdAt ?? new Date()).toISOString()
  };
}

async function persistDatabaseAssets(input: {
  script: VideoScriptRecord;
  normalized: Omit<ScriptProductionAssetsRecord, "generationRunId" | "model" | "createdAt">;
  generationInput: Record<string, unknown>;
  generationOutput: Record<string, unknown>;
  generationUsage: { inputTokens: number; outputTokens: number; costCents: number };
  model: string;
  promptVersionId: string | null;
}): Promise<ScriptProductionAssetsRecord> {
  const context = await requireCurrentAuthContext().catch(() => null);
  const generationRunId = await prisma.$transaction(async (tx) => {
    const generationRun = await tx.generationRun.create({
      data: {
        userId: context?.user.id,
        promptVersionId: input.promptVersionId,
        model: input.model,
        inputJson: toInputJson(input.generationInput),
        outputJson: toInputJson(input.generationOutput),
        status: "succeeded"
      }
    });
    await tx.modelUsageLog.create({
      data: {
        generationRunId: generationRun.id,
        inputTokens: input.generationUsage.inputTokens,
        outputTokens: input.generationUsage.outputTokens,
        costCents: input.generationUsage.costCents,
        model: input.model
      }
    });
    await tx.shotPlan.deleteMany({ where: { scriptId: input.script.id } });
    await tx.subtitleBlock.deleteMany({ where: { scriptId: input.script.id } });
    await tx.coverCopy.deleteMany({ where: { scriptId: input.script.id } });
    await tx.shootingChecklist.deleteMany({ where: { scriptId: input.script.id } });

    await tx.shotPlan.create({
      data: {
        scriptId: input.script.id,
        shotsJson: toInputJson({
          items: input.normalized.shots,
          generationRunId: generationRun.id,
          model: input.model
        })
      }
    });
    if (input.normalized.subtitles.length > 0) {
      await tx.subtitleBlock.createMany({
        data: input.normalized.subtitles.map((subtitle) => ({
          scriptId: input.script.id,
          startTime: subtitle.startTime,
          endTime: subtitle.endTime,
          text: subtitle.text
        }))
      });
    }
    if (input.normalized.coverCopies.length > 0) {
      await tx.coverCopy.createMany({
        data: input.normalized.coverCopies.map((cover) => ({
          scriptId: input.script.id,
          text: cover.text,
          style: cover.style
        }))
      });
    }
    await tx.shootingChecklist.create({
      data: {
        scriptId: input.script.id,
        itemsJson: toInputJson({
          items: input.normalized.shootingChecklist,
          generationRunId: generationRun.id,
          model: input.model
        })
      }
    });
    return generationRun.id;
  });

  await persistGenerationSourceTraces(generationRunId, input.generationInput, [
    { sourceType: "script", sourceId: input.script.id, relation: "uses_script" },
    ...(input.promptVersionId ? [{ sourceType: "prompt_version", sourceId: input.promptVersionId, relation: "uses_prompt" }] : [])
  ]);

  const assets = await getDatabaseAssets(input.script);
  if (!assets) {
    throw new ScriptNotFoundError("脚本素材写入后读取失败");
  }
  return { ...assets, generationRunId };
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }

  try {
    return await operation();
  } catch (error) {
    if (error instanceof ScriptInputError || error instanceof ScriptNotFoundError || error instanceof ScriptPermissionError) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForScriptAssets.scriptAssetsDbWarningLogged) {
      console.warn("[script-assets] Falling back to memory store because database access failed.", error);
      globalForScriptAssets.scriptAssetsDbWarningLogged = true;
    }
    return null;
  }
}

async function requireGenerationPermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new ScriptPermissionError("请先登录", 401);
  }
  if (!context.member.permissions.includes("generation:write")) {
    throw new ScriptPermissionError("当前角色没有素材生成权限");
  }
}

function normalizeAssetsOutput(
  output: Record<string, unknown>,
  scriptId: string
): Omit<ScriptProductionAssetsRecord, "generationRunId" | "model" | "createdAt"> {
  const shots = readShots(output.shots);
  const subtitles = readStringArray(output.subtitles).map((text, index) => ({
    id: `subtitle_${randomUUID()}`,
    startTime: index * 3,
    endTime: (index + 1) * 3,
    text
  }));
  const coverCopies = readStringArray(output.coverCopies ?? output.cover_copies).map((text, index) => ({
    id: `cover_${randomUUID()}`,
    text,
    style: index === 0 ? "primary" : "alternative"
  }));

  return {
    scriptId,
    shots,
    subtitles,
    coverCopies,
    shootingChecklist: readStringArray(output.shootingChecklist ?? output.shooting_checklist)
  };
}

function readShots(value: unknown): ShotPlanItemRecord[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((shot) => (typeof shot === "object" && shot !== null ? (shot as Record<string, unknown>) : null))
    .filter((shot): shot is Record<string, unknown> => Boolean(shot))
    .map((shot, index) => ({
      index: Number(shot.index ?? index + 1),
      duration: String(shot.duration ?? "").trim(),
      visual: String(shot.visual ?? "").trim(),
      action: String(shot.action ?? "").trim(),
      voiceover: String(shot.voiceover ?? "").trim()
    }))
    .filter((shot) => shot.visual || shot.action || shot.voiceover);
}

function mapSubtitle(subtitle: SubtitleBlock) {
  return {
    id: subtitle.id,
    startTime: subtitle.startTime,
    endTime: subtitle.endTime,
    text: subtitle.text
  };
}

function mapCoverCopy(cover: CoverCopy) {
  return {
    id: cover.id,
    text: cover.text,
    style: cover.style ?? ""
  };
}

function readJsonRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String).map((item) => item.trim()).filter(Boolean) : [];
}

function toInputJson(value: Record<string, unknown>): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function getMemoryState(): ScriptAssetsMemoryState {
  if (!globalForScriptAssets.scriptAssetsMemoryState) {
    globalForScriptAssets.scriptAssetsMemoryState = {
      assetsByScriptId: {}
    };
  }
  return globalForScriptAssets.scriptAssetsMemoryState;
}
