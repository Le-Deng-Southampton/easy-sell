import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { AnalysisRun, ContentAngle as DbContentAngle, Prisma, ProductAnalysisResult } from "@prisma/client";
import { createAiProvider } from "@content-growth/ai";
import { prisma } from "@content-growth/database";
import { loadPrompt } from "@content-growth/prompts";
import type { ContentAngle, ProductAnalysisRecord, ProductDetail } from "@content-growth/types";
import { ensurePromptVersionRecord } from "@/features/admin/prompt-admin-repository";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { consumeQuota } from "@/features/billing/billing-repository";
import { listCompetitorReferences } from "@/features/competitors/competitor-repository";
import { getProduct, listProducts } from "@/features/products/product-repository";
import { persistGenerationSourceTraces } from "@/features/governance/source-trace-repository";

export type AnalysisDataSource = "database" | "memory";

export interface AnalysisListResult {
  analyses: ProductAnalysisRecord[];
  dataSource: AnalysisDataSource;
  warning?: string;
}

export interface AnalysisItemResult {
  analysis: ProductAnalysisRecord | null;
  dataSource: AnalysisDataSource;
  warning?: string;
}

export class AnalysisInputError extends Error {
  status = 400;
}

export class AnalysisNotFoundError extends Error {
  status = 404;
}

export class AnalysisPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

const MEMORY_WARNING = "数据库不可用，当前使用内存演示分析结果；重启开发服务后新增内容会丢失。";

type AnalysisMemoryState = {
  analyses: ProductAnalysisRecord[];
};

const globalForAnalysis = globalThis as unknown as {
  analysisMemoryState?: AnalysisMemoryState;
  analysisDbWarningLogged?: boolean;
};

export async function listLatestProductAnalyses(): Promise<AnalysisListResult> {
  const databaseResult = await tryDatabase(() => listDatabaseAnalyses());
  if (databaseResult) {
    return { analyses: databaseResult, dataSource: "database" };
  }

  const currentProductIds = new Set((await listProducts()).products.map((product) => product.id));
  const analyses = getMemoryState().analyses.filter((analysis) => currentProductIds.has(analysis.productId)).sort(sortByCreatedAtDesc);
  return { analyses, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function getLatestProductAnalysis(productId: string): Promise<AnalysisItemResult> {
  assertId(productId);
  const product = await getProduct(productId);

  const databaseResult = await tryDatabase(() => getDatabaseAnalysis(product.product));
  if (databaseResult) {
    return { analysis: databaseResult, dataSource: "database" };
  }

  const analysis = getMemoryState().analyses.find((item) => item.productId === productId) ?? null;
  return { analysis, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function generateProductAnalysis(productId: string): Promise<AnalysisItemResult> {
  await requireGenerationPermission();
  assertId(productId);
  const product = (await getProduct(productId)).product;
  await consumeQuota("product_analysis", { refId: product.id });
  const competitorResult = await listCompetitorReferences(productId);
  const input = buildAnalysisInput(product, competitorResult.references);
  const productPrompt = await loadPrompt("product-analysis");
  const anglePrompt = await loadPrompt("content-angle");
  const provider = createAiProvider();

  const analysisGeneration = await provider.generate({
    type: "product_analysis",
    promptName: productPrompt.name,
    promptVersion: productPrompt.version,
    systemPrompt: productPrompt.systemContent,
    input
  });
  const normalizedAnalysis = normalizeAnalysisOutput(analysisGeneration.output);

  const angleGeneration = await provider.generate({
    type: "content_angle_generation",
    promptName: anglePrompt.name,
    promptVersion: anglePrompt.version,
    systemPrompt: anglePrompt.systemContent,
    input: {
      productName: product.name,
      product_analysis: normalizedAnalysis,
      competitor_references: competitorResult.references,
      brand_voice: product.brandTone
    }
  });
  const angles = normalizeAnglesOutput(angleGeneration.output, product.id);

  const databaseResult = await tryDatabase(async () =>
    persistDatabaseAnalysis({
      product,
      input,
      normalizedAnalysis,
      angles,
      model: analysisGeneration.model,
      promptVersion: productPrompt.version,
      promptVersionId: await ensurePromptVersionRecord(productPrompt),
      generationOutput: analysisGeneration.output,
      generationUsage: analysisGeneration.usage
    })
  );
  if (databaseResult) {
    return { analysis: databaseResult, dataSource: "database" };
  }

  const analysis: ProductAnalysisRecord = {
    id: `analysis_${randomUUID()}`,
    productId: product.id,
    productName: product.name,
    ...normalizedAnalysis,
    angles,
    generationRunId: `generation_${randomUUID()}`,
    model: analysisGeneration.model,
    createdAt: new Date().toISOString()
  };
  const state = getMemoryState();
  state.analyses = [analysis, ...state.analyses.filter((item) => item.productId !== product.id)];
  return { analysis, dataSource: "memory", warning: MEMORY_WARNING };
}

async function listDatabaseAnalyses(): Promise<ProductAnalysisRecord[]> {
  const productIds = (await listProducts()).products.map((product) => product.id);
  if (productIds.length === 0) {
    return [];
  }

  const latestRuns = await prisma.analysisRun.findMany({
    where: { productId: { in: productIds }, type: "product_analysis" },
    orderBy: { createdAt: "desc" }
  });
  const seen = new Set<string>();
  const uniqueLatestRuns = latestRuns.filter((run) => {
    if (seen.has(run.productId)) {
      return false;
    }
    seen.add(run.productId);
    return true;
  });
  return hydrateDatabaseAnalyses(uniqueLatestRuns);
}

async function getDatabaseAnalysis(product: ProductDetail): Promise<ProductAnalysisRecord | null> {
  const run = await prisma.analysisRun.findFirst({
    where: { productId: product.id, type: "product_analysis" },
    orderBy: { createdAt: "desc" }
  });
  if (!run) {
    return null;
  }

  const [analysis] = await hydrateDatabaseAnalyses([run]);
  return analysis ?? null;
}

async function persistDatabaseAnalysis(input: {
  product: ProductDetail;
  input: Record<string, unknown>;
  normalizedAnalysis: NormalizedAnalysis;
  angles: ContentAngle[];
  model: string;
  promptVersion: string;
  promptVersionId: string | null;
  generationOutput: Record<string, unknown>;
  generationUsage: { inputTokens: number; outputTokens: number; costCents: number };
}): Promise<ProductAnalysisRecord> {
  const context = await requireCurrentAuthContext().catch(() => null);
  const result = await prisma.$transaction(async (tx) => {
    const generationRun = await tx.generationRun.create({
      data: {
        userId: context?.user.id,
        promptVersionId: input.promptVersionId,
        model: input.model,
        inputJson: toInputJson(input.input),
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
    await tx.analysisRun.create({
      data: {
        productId: input.product.id,
        type: "product_analysis",
        inputJson: toInputJson(input.input),
        outputJson: toInputJson(input.generationOutput),
        generationRunId: generationRun.id
      }
    });
    await tx.productAnalysisResult.create({
      data: {
        productId: input.product.id,
        advantages: input.normalizedAnalysis.advantages,
        weaknesses: input.normalizedAnalysis.weaknesses,
        opportunitiesJson: input.normalizedAnalysis.opportunities
      }
    });
    await tx.contentAngle.deleteMany({ where: { productId: input.product.id } });
    if (input.angles.length > 0) {
      await tx.contentAngle.createMany({
        data: input.angles.map((angle) => ({
          productId: input.product.id,
          title: angle.title,
          reason: angle.reason,
          riskNote: angle.riskNote
        }))
      });
    }
    return generationRun.id;
  });

  await persistGenerationSourceTraces(result, input.input, [
    { sourceType: "product", sourceId: input.product.id, relation: "uses_product" },
    ...(input.promptVersionId ? [{ sourceType: "prompt_version", sourceId: input.promptVersionId, relation: "uses_prompt" }] : [])
  ]);

  const analysis = await getDatabaseAnalysis(input.product);
  if (!analysis) {
    throw new AnalysisNotFoundError("分析结果写入后读取失败");
  }
  return { ...analysis, generationRunId: result };
}

async function hydrateDatabaseAnalyses(runs: AnalysisRun[]): Promise<ProductAnalysisRecord[]> {
  if (runs.length === 0) {
    return [];
  }

  const productIds = runs.map((run) => run.productId);
  const [products, results, angles, generationRuns] = await Promise.all([
    prisma.product.findMany({ where: { id: { in: productIds } } }),
    prisma.productAnalysisResult.findMany({
      where: { productId: { in: productIds } },
      orderBy: { createdAt: "desc" }
    }),
    prisma.contentAngle.findMany({
      where: { productId: { in: productIds } },
      orderBy: { createdAt: "asc" }
    }),
    prisma.generationRun.findMany({
      where: { id: { in: runs.map((run) => run.generationRunId).filter((id): id is string => Boolean(id)) } }
    })
  ]);

  return runs.map((run) => {
    const productName = products.find((product) => product.id === run.productId)?.name ?? "未知商品";
    const result = results.find((item) => item.productId === run.productId);
    const generationRun = generationRuns.find((item) => item.id === run.generationRunId);
    const normalized = normalizeDatabaseResult(result, run.outputJson);
    return {
      id: run.id,
      productId: run.productId,
      productName,
      ...normalized,
      angles: angles.filter((angle) => angle.productId === run.productId).map(mapDatabaseAngle),
      generationRunId: run.generationRunId,
      model: generationRun?.model ?? "unknown",
      createdAt: run.createdAt.toISOString()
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
    if (error instanceof AnalysisInputError || error instanceof AnalysisNotFoundError || error instanceof AnalysisPermissionError) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForAnalysis.analysisDbWarningLogged) {
      console.warn("[analysis] Falling back to memory store because database access failed.", error);
      globalForAnalysis.analysisDbWarningLogged = true;
    }
    return null;
  }
}

async function requireGenerationPermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new AnalysisPermissionError("请先登录", 401);
  }
  if (!context.member.permissions.includes("generation:write")) {
    throw new AnalysisPermissionError("当前角色没有 AI 生成权限");
  }
}

type NormalizedAnalysis = {
  advantages: string[];
  weaknesses: string[];
  buyingReasons: string[];
  customerConcerns: string[];
  opportunities: string[];
  riskNotes: string[];
};

function buildAnalysisInput(product: ProductDetail, competitors: unknown[]): Record<string, unknown> {
  return {
    productId: product.id,
    productName: product.name,
    category: product.category,
    price: product.price,
    brandTone: product.brandTone,
    sellingPoints: product.sellingPoints,
    audiences: product.audiences,
    scenarios: product.scenarios,
    imageCount: product.images.length,
    competitorReferences: competitors
  };
}

function normalizeAnalysisOutput(output: Record<string, unknown>): NormalizedAnalysis {
  return {
    advantages: readStringArray(output.advantages),
    weaknesses: readStringArray(output.weaknesses),
    buyingReasons: readStringArray(output.buyingReasons ?? output.buying_reasons),
    customerConcerns: readStringArray(output.customerConcerns ?? output.customer_concerns),
    opportunities: readStringArray(output.contentOpportunities ?? output.content_opportunities ?? output.opportunities),
    riskNotes: readStringArray(output.riskNotes ?? output.risk_notes)
  };
}

function normalizeAnglesOutput(output: Record<string, unknown>, productId: string): ContentAngle[] {
  const rawAngles = Array.isArray(output.angles) ? output.angles : [];
  return rawAngles
    .map((angle) => (typeof angle === "object" && angle !== null ? (angle as Record<string, unknown>) : null))
    .filter((angle): angle is Record<string, unknown> => Boolean(angle))
    .map((angle) => ({
      id: `angle_${randomUUID()}`,
      productId,
      title: String(angle.title ?? "").trim(),
      reason: String(angle.reason ?? "").trim(),
      targetAudience: String(angle.targetAudience ?? angle.target_audience ?? "").trim(),
      shootingScene: String(angle.shootingScene ?? angle.shooting_scene ?? "").trim(),
      riskNote: String(angle.riskNote ?? angle.risk_note ?? "").trim(),
      createdAt: new Date().toISOString()
    }))
    .filter((angle) => angle.title && angle.reason);
}

function normalizeDatabaseResult(result: ProductAnalysisResult | undefined, outputJson: unknown): NormalizedAnalysis {
  const output = typeof outputJson === "object" && outputJson !== null ? (outputJson as Record<string, unknown>) : {};
  return {
    advantages: readStringArray(result?.advantages ?? output.advantages),
    weaknesses: readStringArray(result?.weaknesses ?? output.weaknesses),
    buyingReasons: readStringArray(output.buyingReasons ?? output.buying_reasons),
    customerConcerns: readStringArray(output.customerConcerns ?? output.customer_concerns),
    opportunities: readStringArray(result?.opportunitiesJson ?? output.contentOpportunities ?? output.content_opportunities ?? output.opportunities),
    riskNotes: readStringArray(output.riskNotes ?? output.risk_notes)
  };
}

function mapDatabaseAngle(angle: DbContentAngle): ContentAngle {
  return {
    id: angle.id,
    productId: angle.productId,
    title: angle.title,
    reason: angle.reason ?? "",
    riskNote: angle.riskNote ?? "",
    createdAt: angle.createdAt.toISOString()
  };
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String).map((item) => item.trim()).filter(Boolean) : [];
}

function toInputJson(value: Record<string, unknown>): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function assertId(id: string): void {
  if (!id || id.trim().length === 0) {
    throw new AnalysisInputError("商品 ID 不能为空");
  }
}

function getMemoryState(): AnalysisMemoryState {
  if (!globalForAnalysis.analysisMemoryState) {
    globalForAnalysis.analysisMemoryState = {
      analyses: []
    };
  }
  return globalForAnalysis.analysisMemoryState;
}

function sortByCreatedAtDesc(left: ProductAnalysisRecord, right: ProductAnalysisRecord): number {
  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}
