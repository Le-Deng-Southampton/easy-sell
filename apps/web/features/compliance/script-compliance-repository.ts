import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { ComplianceFinding as DbComplianceFinding, SimilarityCheck } from "@prisma/client";
import { estimateSimilarity, runComplianceCheck } from "@content-growth/compliance";
import { prisma } from "@content-growth/database";
import type { ComplianceFinding, ScriptComplianceCheckRecord, SimilarityCheckRecord } from "@content-growth/types";
import { listCompetitorReferences } from "@/features/competitors/competitor-repository";
import { getScriptProductionAssets } from "@/features/scripts/script-assets-repository";
import { getVideoScript, ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { consumeQuota } from "@/features/billing/billing-repository";

export type ComplianceDataSource = "database" | "memory";

export interface ScriptComplianceResult {
  check: ScriptComplianceCheckRecord | null;
  dataSource: ComplianceDataSource;
  warning?: string;
}

const MEMORY_WARNING = "数据库不可用，当前使用内存演示合规检查；重启开发服务后新增内容会丢失。";

type ComplianceMemoryState = {
  checksByScriptId: Record<string, ScriptComplianceCheckRecord>;
};

const globalForCompliance = globalThis as unknown as {
  complianceMemoryState?: ComplianceMemoryState;
  complianceDbWarningLogged?: boolean;
};

export async function getScriptComplianceCheck(scriptId: string): Promise<ScriptComplianceResult> {
  const script = await getVideoScript(scriptId);
  const databaseResult = await tryDatabase(() => getDatabaseComplianceCheck(script.script.id));
  if (databaseResult) {
    return { check: databaseResult, dataSource: "database" };
  }

  return {
    check: getMemoryState().checksByScriptId[script.script.id] ?? null,
    dataSource: "memory",
    warning: MEMORY_WARNING
  };
}

export async function runScriptComplianceCheck(
  scriptId: string,
  options: { chargeQuota?: boolean } = {}
): Promise<ScriptComplianceResult> {
  await requireCompliancePermission();
  const script = (await getVideoScript(scriptId)).script;
  if (options.chargeQuota ?? true) {
    await consumeQuota("compliance_check", { refId: script.id });
  }
  const assets = (await getScriptProductionAssets(script.id)).assets;
  const textForCheck = [
    script.scriptText,
    ...(assets?.subtitles.map((subtitle) => subtitle.text) ?? []),
    ...(assets?.coverCopies.map((cover) => cover.text) ?? [])
  ].join("\n");
  const findings = runComplianceCheck(textForCheck);
  const competitors = await listCompetitorReferences(script.productId);
  const similarityChecks = competitors.references.map((reference) =>
    buildSimilarityCheck({
      sourceId: reference.id,
      targetId: script.id,
      competitorText: [
        reference.content.title,
        reference.content.coverCopy,
        reference.content.speech,
        reference.content.subtitles,
        reference.notes
      ].join("\n"),
      generatedScript: script.scriptText
    })
  );
  const check = buildComplianceRecord(script.id, findings, similarityChecks);

  const databaseResult = await tryDatabase(() => persistDatabaseComplianceCheck(check));
  if (databaseResult) {
    return { check: databaseResult, dataSource: "database" };
  }

  getMemoryState().checksByScriptId[script.id] = check;
  return { check, dataSource: "memory", warning: MEMORY_WARNING };
}

async function getDatabaseComplianceCheck(scriptId: string): Promise<ScriptComplianceCheckRecord | null> {
  const [findings, similarities] = await Promise.all([
    prisma.complianceFinding.findMany({
      where: { targetType: "video_script", targetId: scriptId },
      orderBy: { createdAt: "desc" }
    }),
    prisma.similarityCheck.findMany({
      where: { targetId: scriptId },
      orderBy: { createdAt: "desc" }
    })
  ]);
  if (findings.length === 0 && similarities.length === 0) {
    return null;
  }

  const mappedFindings = findings.map(mapDatabaseFinding);
  const mappedSimilarities = similarities.map(mapDatabaseSimilarity);
  return buildComplianceRecord(scriptId, mappedFindings, mappedSimilarities);
}

async function persistDatabaseComplianceCheck(check: ScriptComplianceCheckRecord): Promise<ScriptComplianceCheckRecord> {
  await prisma.$transaction(async (tx) => {
    await tx.complianceFinding.deleteMany({ where: { targetType: "video_script", targetId: check.scriptId } });
    await tx.similarityCheck.deleteMany({ where: { targetId: check.scriptId } });
    if (check.findings.length > 0) {
      await tx.complianceFinding.createMany({
        data: check.findings.map((finding) => ({
          targetType: "video_script",
          targetId: check.scriptId,
          riskType: finding.riskType,
          severity: finding.severity,
          suggestion: encodeFindingSuggestion(finding)
        }))
      });
    }
    if (check.similarityChecks.length > 0) {
      await tx.similarityCheck.createMany({
        data: check.similarityChecks.map((similarity) => ({
          sourceId: similarity.sourceId,
          targetId: similarity.targetId,
          score: similarity.score,
          resultJson: {
            riskLevel: similarity.riskLevel,
            overlappingPhrases: similarity.overlappingPhrases,
            rewriteSuggestions: similarity.rewriteSuggestions
          }
        }))
      });
    }
  });

  const stored = await getDatabaseComplianceCheck(check.scriptId);
  return stored ?? check;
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
    if (!globalForCompliance.complianceDbWarningLogged) {
      console.warn("[script-compliance] Falling back to memory store because database access failed.", error);
      globalForCompliance.complianceDbWarningLogged = true;
    }
    return null;
  }
}

async function requireCompliancePermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new ScriptPermissionError("请先登录", 401);
  }
  if (!context.member.permissions.includes("generation:write")) {
    throw new ScriptPermissionError("当前角色没有合规检查权限");
  }
}

function buildSimilarityCheck({
  sourceId,
  targetId,
  competitorText,
  generatedScript
}: {
  sourceId: string;
  targetId: string;
  competitorText: string;
  generatedScript: string;
}): SimilarityCheckRecord {
  const score = estimateSimilarity(competitorText, generatedScript);
  const riskLevel = score >= 65 ? "high" : score >= 35 ? "medium" : "low";
  return {
    id: `similarity_${randomUUID()}`,
    sourceId,
    targetId,
    score,
    riskLevel,
    overlappingPhrases: findOverlappingTokens(competitorText, generatedScript),
    rewriteSuggestions:
      riskLevel === "low"
        ? []
        : ["调整开场表达，避免沿用竞品措辞。", "重写相似段落的语序和信息组织。", "用商品自身卖点替换竞品表达。"],
    createdAt: new Date().toISOString()
  };
}

function buildComplianceRecord(
  scriptId: string,
  findings: ComplianceFinding[],
  similarityChecks: SimilarityCheckRecord[]
): ScriptComplianceCheckRecord {
  const maxSimilarityScore = similarityChecks.reduce((max, check) => Math.max(max, check.score), 0);
  const hasHighRisk = findings.some((finding) => finding.severity === "high") || similarityChecks.some((check) => check.riskLevel === "high");
  const hasWarning = findings.length > 0 || similarityChecks.some((check) => check.riskLevel === "medium");
  return {
    scriptId,
    findings,
    similarityChecks,
    maxSimilarityScore,
    status: hasHighRisk ? "failed" : hasWarning ? "warning" : "passed",
    createdAt: new Date().toISOString()
  };
}

function mapDatabaseFinding(finding: DbComplianceFinding): ComplianceFinding {
  const decoded = decodeFindingSuggestion(finding.suggestion);
  return {
    id: finding.id,
    severity: normalizeSeverity(finding.severity),
    riskType: finding.riskType,
    matchedText: decoded.matchedText,
    suggestion: decoded.suggestion
  };
}

function mapDatabaseSimilarity(similarity: SimilarityCheck): SimilarityCheckRecord {
  const result = typeof similarity.resultJson === "object" && similarity.resultJson !== null ? (similarity.resultJson as Record<string, unknown>) : {};
  return {
    id: similarity.id,
    sourceId: similarity.sourceId,
    targetId: similarity.targetId,
    score: similarity.score,
    riskLevel: normalizeRiskLevel(result.riskLevel),
    overlappingPhrases: readStringArray(result.overlappingPhrases),
    rewriteSuggestions: readStringArray(result.rewriteSuggestions),
    createdAt: similarity.createdAt.toISOString()
  };
}

function encodeFindingSuggestion(finding: ComplianceFinding): string {
  return JSON.stringify({
    matchedText: finding.matchedText,
    suggestion: finding.suggestion
  });
}

function decodeFindingSuggestion(value: string | null): { matchedText: string; suggestion: string } {
  if (!value) {
    return { matchedText: "", suggestion: "" };
  }
  try {
    const parsed = JSON.parse(value) as { matchedText?: unknown; suggestion?: unknown };
    return {
      matchedText: typeof parsed.matchedText === "string" ? parsed.matchedText : "",
      suggestion: typeof parsed.suggestion === "string" ? parsed.suggestion : value
    };
  } catch {
    return { matchedText: "", suggestion: value };
  }
}

function findOverlappingTokens(source: string, target: string): string[] {
  const sourceTokens = new Set(tokenize(source));
  const targetTokens = tokenize(target);
  return [...new Set(targetTokens.filter((token) => sourceTokens.has(token)))].slice(0, 12);
}

function tokenize(text: string): string[] {
  return text
    .split(/\s+|，|。|、|！|？|,|\.|!|\?|\n/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
}

function normalizeSeverity(value: string): ComplianceFinding["severity"] {
  return value === "high" || value === "medium" || value === "low" ? value : "low";
}

function normalizeRiskLevel(value: unknown): SimilarityCheckRecord["riskLevel"] {
  return value === "high" || value === "medium" || value === "low" ? value : "low";
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String).map((item) => item.trim()).filter(Boolean) : [];
}

function getMemoryState(): ComplianceMemoryState {
  if (!globalForCompliance.complianceMemoryState) {
    globalForCompliance.complianceMemoryState = {
      checksByScriptId: {}
    };
  }
  return globalForCompliance.complianceMemoryState;
}
