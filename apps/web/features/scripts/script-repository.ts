import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { Prisma, ScriptVersion, VideoScript } from "@prisma/client";
import { createAiProvider, type AiGenerateResult, type AiProvider } from "@content-growth/ai";
import { prisma } from "@content-growth/database";
import { loadPrompt, type PromptFile } from "@content-growth/prompts";
import type {
  ContentAngle,
  ProductDetail,
  ScriptRewriteInput,
  ScriptRewriteRecord,
  VideoScriptGenerationInput,
  VideoScriptRecord,
  VideoScriptSectionRecord,
  VideoScriptVersionRecord
} from "@content-growth/types";
import { getLatestProductAnalysis, listLatestProductAnalyses } from "@/features/analysis/analysis-repository";
import { ensurePromptVersionRecord } from "@/features/admin/prompt-admin-repository";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { consumeQuota } from "@/features/billing/billing-repository";
import { persistGenerationSourceTraces } from "@/features/governance/source-trace-repository";
import { getProduct, listProducts } from "@/features/products/product-repository";
import { selectAcquisitionTemplate } from "./acquisition-template-policy";
import {
  buildDiversityContext,
  buildVariationPlan,
  evaluateScriptDiversity,
  SCRIPT_DIVERSITY_HISTORY_LIMIT,
  SCRIPT_DIVERSITY_MAX_ATTEMPTS,
  selectLeastUsedAngle,
  type ScriptDiversityEvaluation
} from "./script-diversity-policy";
import { applyScriptRewrite, normalizeRewriteOutput } from "./script-revision-policy";

export type ScriptDataSource = "database" | "memory";

export interface ScriptListResult {
  scripts: VideoScriptRecord[];
  dataSource: ScriptDataSource;
  warning?: string;
}

export interface ScriptItemResult {
  script: VideoScriptRecord;
  dataSource: ScriptDataSource;
  warning?: string;
}

export interface ScriptVersionListResult {
  versions: VideoScriptVersionRecord[];
  dataSource: ScriptDataSource;
  warning?: string;
}

export interface ScriptRewriteResult {
  script: VideoScriptRecord;
  rewrite: ScriptRewriteRecord;
  dataSource: ScriptDataSource;
  warning?: string;
}

export class ScriptInputError extends Error {
  status = 400;
}

export class ScriptNotFoundError extends Error {
  status = 404;
}

export class ScriptPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

export class ScriptDiversityError extends Error {
  status = 422;
}

interface ScriptGenerationOptions {
  chargeQuota?: boolean;
  creativeDirection?: string;
  creativeBrief?: string;
}

const MEMORY_WARNING = "数据库不可用，当前使用内存演示脚本；重启开发服务后新增内容会丢失。";

type ScriptMemoryState = {
  scripts: VideoScriptRecord[];
  versions: VideoScriptVersionRecord[];
  rewrites: ScriptRewriteRecord[];
};

const globalForScripts = globalThis as unknown as {
  scriptMemoryState?: ScriptMemoryState;
  scriptDbWarningLogged?: boolean;
  scriptGenerationLocks?: Map<string, Promise<void>>;
};

export async function listVideoScripts(productId?: string): Promise<ScriptListResult> {
  const normalizedProductId = normalizeOptionalString(productId);
  const databaseResult = await tryDatabase(() => listDatabaseScripts(normalizedProductId));
  if (databaseResult) {
    return { scripts: databaseResult, dataSource: "database" };
  }

  const productIds = new Set((await listProducts()).products.map((product) => product.id));
  const scripts = getMemoryState().scripts
    .filter((script) => productIds.has(script.productId))
    .filter((script) => !normalizedProductId || script.productId === normalizedProductId)
    .sort(sortByUpdatedAtDesc);
  return { scripts, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function getVideoScript(scriptId: string): Promise<ScriptItemResult> {
  const normalizedScriptId = normalizeOptionalString(scriptId);
  if (!normalizedScriptId) {
    throw new ScriptInputError("脚本 ID 不能为空");
  }

  const databaseResult = await tryDatabase(async () => {
    const productIds = (await listProducts()).products.map((product) => product.id);
    const script = await prisma.videoScript.findFirst({
      where: { id: normalizedScriptId, productId: { in: productIds } }
    });
    if (!script) {
      throw new ScriptNotFoundError("脚本不存在");
    }
    const [hydrated] = await hydrateDatabaseScripts([script]);
    if (!hydrated) {
      throw new ScriptNotFoundError("脚本不存在");
    }
    return hydrated;
  });
  if (databaseResult) {
    return { script: databaseResult, dataSource: "database" };
  }

  const productIds = new Set((await listProducts()).products.map((product) => product.id));
  const script = getMemoryState().scripts.find((item) => item.id === normalizedScriptId && productIds.has(item.productId));
  if (!script) {
    throw new ScriptNotFoundError("脚本不存在");
  }
  return { script, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function generateVideoScript(
  input: VideoScriptGenerationInput,
  options: ScriptGenerationOptions = {}
): Promise<ScriptItemResult> {
  await requireGenerationPermission();
  const payload = await validateScriptInput(input);
  const product = (await getProduct(payload.productId)).product;
  if (options.chargeQuota ?? true) {
    await consumeQuota("script_generation", { refId: product.id });
  }
  return withProductGenerationLock(product.id, async () => {
    const history = (await listVideoScripts(product.id)).scripts.slice(0, SCRIPT_DIVERSITY_HISTORY_LIMIT);
    const analysis = (await getLatestProductAnalysis(product.id)).analysis;
    const angle = resolveSelectedAngle(analysis?.angles ?? [], payload.angleId, history);
    const prompt = await loadPrompt("script-generation");
    const provider = createAiProvider();
    const generated = await generateDistinctCandidate({
      provider,
      prompt,
      product,
      history,
      durationSeconds: payload.durationSeconds,
      baseInput: buildScriptInput(product, angle, payload.durationSeconds, payload.platform),
      creativeDirection: options.creativeDirection,
      creativeBrief: options.creativeBrief
    });
    const { generation, generationInput, normalized } = generated;

    const databaseResult = await tryDatabase(async () =>
      persistDatabaseScript({
        product,
        angle,
        durationSeconds: payload.durationSeconds,
        normalized,
        generationInput,
        generationOutput: generation.output,
        generationUsage: generation.usage,
        model: generation.model,
        promptVersionId: await ensurePromptVersionRecord(prompt)
      })
    );
    if (databaseResult) {
      return { script: databaseResult, dataSource: "database" };
    }

    const script: VideoScriptRecord = {
      id: `script_${randomUUID()}`,
      productId: product.id,
      productName: product.name,
      angleId: angle?.id ?? null,
      angleTitle: angle?.title ?? "未选择内容角度",
      durationSeconds: payload.durationSeconds,
      title: normalized.title,
      hook: normalized.hook,
      sections: normalized.sections,
      cta: normalized.cta,
      riskNotes: normalized.riskNotes,
      scriptText: buildScriptText(normalized),
      status: "draft",
      generationRunId: `generation_${randomUUID()}`,
      model: generation.model,
      versionNo: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const state = getMemoryState();
    state.scripts = [script, ...state.scripts];
    state.versions = [
      buildVersionRecordFromScript(script, `version_${randomUUID()}`, script.versionNo, script.createdAt),
      ...state.versions
    ];
    return { script, dataSource: "memory", warning: MEMORY_WARNING };
  });
}

export async function listScriptVersions(scriptId: string): Promise<ScriptVersionListResult> {
  const script = (await getVideoScript(scriptId)).script;
  const databaseResult = await tryDatabase(() => listDatabaseScriptVersions(script.id));
  if (databaseResult) {
    return { versions: databaseResult, dataSource: "database" };
  }

  const versions = getMemoryState().versions
    .filter((version) => version.scriptId === script.id)
    .sort((left, right) => right.versionNo - left.versionNo);
  return { versions, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function regenerateVideoScript(scriptId: string): Promise<ScriptItemResult> {
  await requireGenerationPermission();
  const current = (await getVideoScript(scriptId)).script;
  const product = (await getProduct(current.productId)).product;
  await consumeQuota("script_generation", { refId: current.id });

  return withProductGenerationLock(product.id, async () => {
    const prompt = await loadPrompt("script-generation");
    const provider = createAiProvider();
    const history = (await listVideoScripts(product.id)).scripts.slice(0, SCRIPT_DIVERSITY_HISTORY_LIMIT);
    const baseInput = {
      ...buildScriptInput(product, null, current.durationSeconds, "regenerate"),
      scriptId: current.id,
      previous_script: current.scriptText,
      regenerate_goal: "Create a fresh original version for the same product and duration."
    };
    const generated = await generateDistinctCandidate({
      provider,
      prompt,
      product,
      history,
      durationSeconds: current.durationSeconds,
      baseInput,
      creativeDirection: "重新创作",
      creativeBrief: "与当前版本及该商品历史脚本保持实质差异。"
    });
    const { generation, generationInput, normalized } = generated;

    const databaseResult = await tryDatabase(() =>
      updateDatabaseScriptWithNewVersion({
        current,
        normalized,
        generationInput,
        generationOutput: generation.output,
        generationUsage: generation.usage,
        model: generation.model,
        promptVersionId: null,
        prompt
      })
    );
    if (databaseResult) {
      return { script: databaseResult, dataSource: "database" };
    }

    const updated = buildUpdatedMemoryScript(current, normalized, generation.model, `generation_${randomUUID()}`);
    replaceMemoryScript(updated);
    return { script: updated, dataSource: "memory", warning: MEMORY_WARNING };
  });
}

export async function rewriteVideoScript(scriptId: string, input: ScriptRewriteInput): Promise<ScriptRewriteResult> {
  await requireGenerationPermission();
  const current = (await getVideoScript(scriptId)).script;
  const sourceText = normalizeOptionalString(input.sourceText);
  if (!sourceText) {
    throw new ScriptInputError("Source text cannot be empty.");
  }
  const rewriteGoal = normalizeOptionalString(input.rewriteGoal) ?? "Reduce similarity risk and keep the meaning original.";
  await consumeQuota("rewrite_generation", { refId: current.id });

  const prompt = await loadPrompt("rewrite");
  const provider = createAiProvider();
  const generationInput = {
    scriptId: current.id,
    productName: current.productName,
    source_text: sourceText,
    rewrite_goal: rewriteGoal,
    brand_voice: "",
    compliance_findings: []
  };
  const generation = await provider.generate({
    type: "rewrite_generation",
    promptName: prompt.name,
    promptVersion: prompt.version,
    systemPrompt: prompt.systemContent,
    input: generationInput
  });
  const rewriteOutput = normalizeRewriteOutput(generation.output);
  if (!rewriteOutput.rewrittenText) {
    throw new ScriptInputError("Rewrite result is empty.");
  }
  const rewritten = applyScriptRewrite(current, sourceText, rewriteOutput.rewrittenText);
  const normalized: NormalizedScript = {
    title: rewritten.title,
    hook: rewritten.hook,
    sections: rewritten.sections,
    cta: rewritten.cta,
    riskNotes: rewritten.riskNotes
  };

  const databaseResult = await tryDatabase(() =>
    persistDatabaseRewrite({
      current,
      rewritten,
      normalized,
      sourceText,
      rewriteGoal,
      rewriteOutput,
      generationInput,
      generationOutput: generation.output,
      generationUsage: generation.usage,
      model: generation.model,
      prompt
    })
  );
  if (databaseResult) {
    return { ...databaseResult, dataSource: "database" };
  }

  const generationRunId = `generation_${randomUUID()}`;
  const updated: VideoScriptRecord = {
    ...rewritten,
    generationRunId,
    model: generation.model,
    versionNo: current.versionNo + 1,
    updatedAt: new Date().toISOString()
  };
  replaceMemoryScript(updated);
  const rewrite: ScriptRewriteRecord = {
    id: `rewrite_${randomUUID()}`,
    scriptId: current.id,
    sourceText,
    newText: rewriteOutput.rewrittenText,
    reason: rewriteGoal,
    changes: rewriteOutput.changes,
    riskReductionNotes: rewriteOutput.riskReductionNotes,
    versionNo: updated.versionNo,
    createdAt: updated.updatedAt
  };
  const state = getMemoryState();
  state.rewrites = [rewrite, ...state.rewrites];
  return { script: updated, rewrite, dataSource: "memory", warning: MEMORY_WARNING };
}

async function listDatabaseScripts(productId?: string): Promise<VideoScriptRecord[]> {
  const productIds = (await listProducts()).products.map((product) => product.id);
  const scopedProductIds = productId ? productIds.filter((id) => id === productId) : productIds;
  if (scopedProductIds.length === 0) {
    return [];
  }
  const scripts = await prisma.videoScript.findMany({
    where: { productId: { in: scopedProductIds } },
    orderBy: { updatedAt: "desc" }
  });
  return hydrateDatabaseScripts(scripts);
}

async function persistDatabaseScript(input: {
  product: ProductDetail;
  angle: ContentAngle | null;
  durationSeconds: 30 | 60 | 90;
  normalized: NormalizedScript;
  generationInput: Record<string, unknown>;
  generationOutput: Record<string, unknown>;
  generationUsage: { inputTokens: number; outputTokens: number; costCents: number };
  model: string;
  promptVersionId: string | null;
}): Promise<VideoScriptRecord> {
  const context = await requireCurrentAuthContext().catch(() => null);
  const fullScriptJson = {
    title: input.normalized.title,
    durationSeconds: input.durationSeconds,
    hook: input.normalized.hook,
    sections: input.normalized.sections,
    cta: input.normalized.cta,
    riskNotes: input.normalized.riskNotes
  };
  const script = await prisma.$transaction(async (tx) => {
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
    const created = await tx.videoScript.create({
      data: {
        productId: input.product.id,
        angleId: input.angle?.id,
        duration: input.durationSeconds,
        title: input.normalized.title,
        scriptText: buildScriptText(input.normalized),
        status: "draft"
      }
    });
    await tx.scriptVersion.create({
      data: {
        scriptId: created.id,
        versionNo: 1,
        contentJson: toInputJson({
          ...fullScriptJson,
          generationRunId: generationRun.id,
          model: input.model
        })
      }
    });
    return { created, generationRunId: generationRun.id };
  });

  await persistGenerationSourceTraces(script.generationRunId, input.generationInput, [
    { sourceType: "product", sourceId: input.product.id, relation: "uses_product" },
    ...(input.angle ? [{ sourceType: "content_angle", sourceId: input.angle.id, relation: "uses_angle" }] : []),
    ...(input.promptVersionId ? [{ sourceType: "prompt_version", sourceId: input.promptVersionId, relation: "uses_prompt" }] : [])
  ]);

  const [hydrated] = await hydrateDatabaseScripts([script.created]);
  if (!hydrated) {
    throw new ScriptNotFoundError("脚本写入后读取失败");
  }
  return hydrated;
}

async function listDatabaseScriptVersions(scriptId: string): Promise<VideoScriptVersionRecord[]> {
  const versions = await prisma.scriptVersion.findMany({
    where: { scriptId },
    orderBy: { versionNo: "desc" }
  });
  return versions.map(mapDatabaseScriptVersion);
}

async function updateDatabaseScriptWithNewVersion(input: {
  current: VideoScriptRecord;
  normalized: NormalizedScript;
  generationInput: Record<string, unknown>;
  generationOutput: Record<string, unknown>;
  generationUsage: { inputTokens: number; outputTokens: number; costCents: number };
  model: string;
  promptVersionId: string | null;
  prompt: { name: string; version: string; content: string; filePath: string };
}): Promise<VideoScriptRecord> {
  const context = await requireCurrentAuthContext().catch(() => null);
  const promptVersionId = input.promptVersionId ?? (await ensurePromptVersionRecord(input.prompt));
  const nextVersionNo = await getNextDatabaseVersionNo(input.current.id);
  const generationRunId = await prisma.$transaction(async (tx) => {
    const generationRun = await tx.generationRun.create({
      data: {
        userId: context?.user.id,
        promptVersionId,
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
    await tx.videoScript.update({
      where: { id: input.current.id },
      data: {
        title: input.normalized.title,
        scriptText: buildScriptText(input.normalized),
        status: "draft"
      }
    });
    await tx.scriptVersion.create({
      data: {
        scriptId: input.current.id,
        versionNo: nextVersionNo,
        contentJson: toInputJson({
          ...versionContentFromNormalized(input.normalized, generationRun.id, input.model),
          rewrite: false
        })
      }
    });
    return generationRun.id;
  });
  await persistGenerationSourceTraces(generationRunId, input.generationInput, [
    { sourceType: "script", sourceId: input.current.id, relation: "uses_script" },
    ...(promptVersionId ? [{ sourceType: "prompt_version", sourceId: promptVersionId, relation: "uses_prompt" }] : [])
  ]);
  return (await getVideoScript(input.current.id)).script;
}

async function persistDatabaseRewrite(input: {
  current: VideoScriptRecord;
  rewritten: VideoScriptRecord;
  normalized: NormalizedScript;
  sourceText: string;
  rewriteGoal: string;
  rewriteOutput: { rewrittenText: string; changes: string[]; riskReductionNotes: string[] };
  generationInput: Record<string, unknown>;
  generationOutput: Record<string, unknown>;
  generationUsage: { inputTokens: number; outputTokens: number; costCents: number };
  model: string;
  prompt: { name: string; version: string; content: string; filePath: string };
}): Promise<Omit<ScriptRewriteResult, "dataSource" | "warning">> {
  const context = await requireCurrentAuthContext().catch(() => null);
  const promptVersionId = await ensurePromptVersionRecord(input.prompt);
  const nextVersionNo = await getNextDatabaseVersionNo(input.current.id);
  const ids = await prisma.$transaction(async (tx) => {
    const generationRun = await tx.generationRun.create({
      data: {
        userId: context?.user.id,
        promptVersionId,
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
    await tx.videoScript.update({
      where: { id: input.current.id },
      data: {
        title: input.rewritten.title,
        scriptText: input.rewritten.scriptText,
        status: "draft"
      }
    });
    await tx.scriptVersion.create({
      data: {
        scriptId: input.current.id,
        versionNo: nextVersionNo,
        contentJson: toInputJson({
          ...versionContentFromNormalized(input.normalized, generationRun.id, input.model),
          rewrite: true,
          rewriteGoal: input.rewriteGoal
        })
      }
    });
    const rewrite = await tx.rewriteRecord.create({
      data: {
        scriptId: input.current.id,
        sourceText: input.sourceText,
        newText: input.rewriteOutput.rewrittenText,
        reason: JSON.stringify({
          rewriteGoal: input.rewriteGoal,
          changes: input.rewriteOutput.changes,
          riskReductionNotes: input.rewriteOutput.riskReductionNotes
        })
      }
    });
    return { generationRunId: generationRun.id, rewriteId: rewrite.id, rewriteCreatedAt: rewrite.createdAt };
  });
  await persistGenerationSourceTraces(ids.generationRunId, input.generationInput, [
    { sourceType: "script", sourceId: input.current.id, relation: "uses_script" },
    ...(promptVersionId ? [{ sourceType: "prompt_version", sourceId: promptVersionId, relation: "uses_prompt" }] : [])
  ]);
  const script = (await getVideoScript(input.current.id)).script;
  return {
    script,
    rewrite: {
      id: ids.rewriteId,
      scriptId: input.current.id,
      sourceText: input.sourceText,
      newText: input.rewriteOutput.rewrittenText,
      reason: input.rewriteGoal,
      changes: input.rewriteOutput.changes,
      riskReductionNotes: input.rewriteOutput.riskReductionNotes,
      versionNo: nextVersionNo,
      createdAt: ids.rewriteCreatedAt.toISOString()
    }
  };
}

async function getNextDatabaseVersionNo(scriptId: string): Promise<number> {
  const latest = await prisma.scriptVersion.findFirst({
    where: { scriptId },
    orderBy: { versionNo: "desc" }
  });
  return (latest?.versionNo ?? 0) + 1;
}

async function hydrateDatabaseScripts(scripts: VideoScript[]): Promise<VideoScriptRecord[]> {
  if (scripts.length === 0) {
    return [];
  }
  const productIds = scripts.map((script) => script.productId);
  const scriptIds = scripts.map((script) => script.id);
  const angleIds = scripts.map((script) => script.angleId).filter((id): id is string => Boolean(id));
  const [products, versions, angles] = await Promise.all([
    prisma.product.findMany({ where: { id: { in: productIds } } }),
    prisma.scriptVersion.findMany({
      where: { scriptId: { in: scriptIds } },
      orderBy: [{ scriptId: "asc" }, { versionNo: "desc" }]
    }),
    prisma.contentAngle.findMany({ where: { id: { in: angleIds } } })
  ]);

  return scripts.map((script) => {
    const version = versions.find((item) => item.scriptId === script.id);
    const content = readVersionContent(version);
    const productName = products.find((product) => product.id === script.productId)?.name ?? "未知商品";
    const angle = angles.find((item) => item.id === script.angleId);
    return {
      id: script.id,
      productId: script.productId,
      productName,
      angleId: script.angleId,
      angleTitle: angle?.title ?? "未选择内容角度",
      durationSeconds: normalizeDuration(script.duration),
      title: script.title,
      hook: content.hook,
      sections: content.sections,
      cta: content.cta,
      riskNotes: content.riskNotes,
      scriptText: script.scriptText,
      status: script.status,
      generationRunId: content.generationRunId,
      model: content.model,
      versionNo: version?.versionNo ?? 1,
      createdAt: script.createdAt.toISOString(),
      updatedAt: script.updatedAt.toISOString()
    };
  });
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }
  try {
    return await operation();
  } catch (error) {
    if (
      error instanceof ScriptInputError
      || error instanceof ScriptNotFoundError
      || error instanceof ScriptPermissionError
      || error instanceof ScriptDiversityError
    ) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForScripts.scriptDbWarningLogged) {
      console.warn("[scripts] Falling back to memory store because database access failed.", error);
      globalForScripts.scriptDbWarningLogged = true;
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
    throw new ScriptPermissionError("当前角色没有脚本生成权限");
  }
}

type NormalizedScript = {
  title: string;
  hook: string;
  sections: VideoScriptSectionRecord[];
  cta: string;
  riskNotes: string[];
};

async function validateScriptInput(input: VideoScriptGenerationInput): Promise<{
  productId: string;
  angleId: string | null;
  durationSeconds: 30 | 60 | 90;
  platform: string;
}> {
  const productId = normalizeOptionalString(input.productId);
  if (!productId) {
    throw new ScriptInputError("请选择商品");
  }
  await getProduct(productId);
  return {
    productId,
    angleId: normalizeOptionalString(input.angleId) ?? null,
    durationSeconds: normalizeDuration(input.durationSeconds ?? 30),
    platform: normalizeOptionalString(input.platform) ?? "通用短视频"
  };
}

function buildScriptInput(product: ProductDetail, angle: ContentAngle | null, durationSeconds: 30 | 60 | 90, platform: string) {
  const acquisitionTemplate = selectAcquisitionTemplate(product);
  return {
    productId: product.id,
    productName: product.name,
    product_profile: product,
    selected_angle: angle,
    durationSeconds,
    duration_seconds: durationSeconds,
    platform,
    acquisition_template: acquisitionTemplate,
    brand_voice: product.brandTone,
    compliance_notes: ["不得复制竞品文案", "避免绝对化和医疗化表达", "不得贬低竞品"]
  };
}

async function generateDistinctCandidate(input: {
  provider: AiProvider;
  prompt: PromptFile;
  product: ProductDetail;
  history: VideoScriptRecord[];
  durationSeconds: 30 | 60 | 90;
  baseInput: Record<string, unknown>;
  creativeDirection?: string;
  creativeBrief?: string;
}): Promise<{
  generation: AiGenerateResult;
  generationInput: Record<string, unknown>;
  normalized: NormalizedScript;
  evaluation: ScriptDiversityEvaluation;
}> {
  let previousEvaluation: ScriptDiversityEvaluation | undefined;

  for (let attempt = 1; attempt <= SCRIPT_DIVERSITY_MAX_ATTEMPTS; attempt += 1) {
    const generationInput = {
      ...input.baseInput,
      creative_direction: input.creativeDirection?.trim() || null,
      creative_brief: input.creativeBrief?.trim() || null,
      diversity_attempt: attempt,
      variation_plan: buildVariationPlan(
        input.product,
        input.history.length,
        attempt,
        input.creativeDirection
      ),
      diversity_context: buildDiversityContext(input.history, previousEvaluation)
    };
    const generation = await input.provider.generate({
      type: "script_generation",
      promptName: input.prompt.name,
      promptVersion: input.prompt.version,
      systemPrompt: input.prompt.systemContent,
      input: generationInput
    });
    const normalized = normalizeScriptOutput(generation.output, input.durationSeconds);
    const evaluation = evaluateScriptDiversity(normalized, input.history);
    if (evaluation.passed) {
      return { generation, generationInput, normalized, evaluation };
    }
    previousEvaluation = evaluation;
  }

  const closest = previousEvaluation?.closestScriptId
    ? `，最接近历史脚本 ${previousEvaluation.closestScriptId}`
    : "";
  throw new ScriptDiversityError(
    `连续 ${SCRIPT_DIVERSITY_MAX_ATTEMPTS} 次生成均未通过差异度门槛${closest}。请补充新的商品素材、卖点或使用场景后再试。`
  );
}

function normalizeScriptOutput(output: Record<string, unknown>, durationSeconds: 30 | 60 | 90): NormalizedScript {
  const sections = Array.isArray(output.sections)
    ? output.sections
        .map((section) => (typeof section === "object" && section !== null ? (section as Record<string, unknown>) : null))
        .filter((section): section is Record<string, unknown> => Boolean(section))
        .map((section) => ({
          name: String(section.name ?? "段落").trim(),
          voiceover: String(section.voiceover ?? "").trim(),
          visualHint: String(section.visualHint ?? section.visual_hint ?? "").trim()
        }))
        .filter((section) => section.voiceover || section.visualHint)
    : [];

  return {
    title: String(output.title ?? `${durationSeconds} 秒原创短视频脚本`).trim(),
    hook: String(output.hook ?? "").trim(),
    sections,
    cta: String(output.cta ?? "").trim(),
    riskNotes: readStringArray(output.riskNotes ?? output.risk_notes)
  };
}

function resolveSelectedAngle(
  angles: ContentAngle[],
  angleId: string | null,
  history: Pick<VideoScriptRecord, "angleId">[] = []
): ContentAngle | null {
  if (!angleId) {
    return selectLeastUsedAngle(angles, history);
  }
  return angles.find((angle) => angle.id === angleId) ?? null;
}

function readVersionContent(version: ScriptVersion | undefined): {
  hook: string;
  sections: VideoScriptSectionRecord[];
  cta: string;
  riskNotes: string[];
  generationRunId: string | null;
  model: string;
} {
  const content = typeof version?.contentJson === "object" && version.contentJson !== null ? (version.contentJson as Record<string, unknown>) : {};
  return {
    hook: String(content.hook ?? "").trim(),
    sections: readSections(content.sections),
    cta: String(content.cta ?? "").trim(),
    riskNotes: readStringArray(content.riskNotes ?? content.risk_notes),
    generationRunId: typeof content.generationRunId === "string" ? content.generationRunId : null,
    model: typeof content.model === "string" ? content.model : "unknown"
  };
}

function mapDatabaseScriptVersion(version: ScriptVersion): VideoScriptVersionRecord {
  const content = typeof version.contentJson === "object" && version.contentJson !== null ? (version.contentJson as Record<string, unknown>) : {};
  return {
    id: version.id,
    scriptId: version.scriptId,
    versionNo: version.versionNo,
    title: String(content.title ?? "").trim(),
    hook: String(content.hook ?? "").trim(),
    sections: readSections(content.sections),
    cta: String(content.cta ?? "").trim(),
    riskNotes: readStringArray(content.riskNotes ?? content.risk_notes),
    generationRunId: typeof content.generationRunId === "string" ? content.generationRunId : null,
    model: typeof content.model === "string" ? content.model : "unknown",
    createdAt: version.createdAt.toISOString()
  };
}

function versionContentFromNormalized(script: NormalizedScript, generationRunId: string | null, model: string): Record<string, unknown> {
  return {
    title: script.title,
    hook: script.hook,
    sections: script.sections,
    cta: script.cta,
    riskNotes: script.riskNotes,
    generationRunId,
    model
  };
}

function buildUpdatedMemoryScript(
  current: VideoScriptRecord,
  normalized: NormalizedScript,
  model: string,
  generationRunId: string
): VideoScriptRecord {
  const updatedAt = new Date().toISOString();
  return {
    ...current,
    title: normalized.title,
    hook: normalized.hook,
    sections: normalized.sections,
    cta: normalized.cta,
    riskNotes: normalized.riskNotes,
    scriptText: buildScriptText(normalized),
    generationRunId,
    model,
    versionNo: current.versionNo + 1,
    updatedAt
  };
}

function replaceMemoryScript(script: VideoScriptRecord): void {
  const state = getMemoryState();
  state.scripts = [script, ...state.scripts.filter((item) => item.id !== script.id)];
  state.versions = [buildVersionRecordFromScript(script, `version_${randomUUID()}`, script.versionNo, script.updatedAt), ...state.versions];
}

function buildVersionRecordFromScript(
  script: VideoScriptRecord,
  id: string,
  versionNo: number,
  createdAt: string
): VideoScriptVersionRecord {
  return {
    id,
    scriptId: script.id,
    versionNo,
    title: script.title,
    hook: script.hook,
    sections: script.sections,
    cta: script.cta,
    riskNotes: script.riskNotes,
    generationRunId: script.generationRunId,
    model: script.model,
    createdAt
  };
}

function readSections(value: unknown): VideoScriptSectionRecord[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((section) => (typeof section === "object" && section !== null ? (section as Record<string, unknown>) : null))
    .filter((section): section is Record<string, unknown> => Boolean(section))
    .map((section) => ({
      name: String(section.name ?? "段落").trim(),
      voiceover: String(section.voiceover ?? "").trim(),
      visualHint: String(section.visualHint ?? section.visual_hint ?? "").trim()
    }));
}

function buildScriptText(script: NormalizedScript): string {
  const sectionText = script.sections
    .map((section, index) => `${index + 1}. ${section.name}\n口播：${section.voiceover}\n画面：${section.visualHint}`)
    .join("\n\n");
  const riskText = script.riskNotes.length > 0 ? `\n\n风险提示：\n${script.riskNotes.map((note) => `- ${note}`).join("\n")}` : "";
  return `标题：${script.title}\n\n开场：${script.hook}\n\n${sectionText}\n\n结尾：${script.cta}${riskText}`;
}

function normalizeDuration(value: unknown): 30 | 60 | 90 {
  const duration = Number(value);
  if (duration === 30 || duration === 60 || duration === 90) {
    return duration;
  }
  throw new ScriptInputError("脚本时长只能是 30、60 或 90 秒");
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String).map((item) => item.trim()).filter(Boolean) : [];
}

function toInputJson(value: Record<string, unknown>): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function getMemoryState(): ScriptMemoryState {
  if (!globalForScripts.scriptMemoryState) {
    globalForScripts.scriptMemoryState = {
      scripts: [],
      versions: [],
      rewrites: []
    };
  }
  globalForScripts.scriptMemoryState.scripts ??= [];
  globalForScripts.scriptMemoryState.versions ??= [];
  globalForScripts.scriptMemoryState.rewrites ??= [];
  return globalForScripts.scriptMemoryState;
}

async function withProductGenerationLock<T>(
  productId: string,
  operation: () => Promise<T>
): Promise<T> {
  globalForScripts.scriptGenerationLocks ??= new Map();
  const locks = globalForScripts.scriptGenerationLocks;
  const previous = locks.get(productId) ?? Promise.resolve();
  let release!: () => void;
  const currentGate = new Promise<void>((resolve) => {
    release = () => resolve();
  });
  const queued = previous.then(() => currentGate);
  locks.set(productId, queued);
  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (locks.get(productId) === queued) {
      locks.delete(productId);
    }
  }
}

function sortByUpdatedAtDesc(left: VideoScriptRecord, right: VideoScriptRecord): number {
  return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
}
