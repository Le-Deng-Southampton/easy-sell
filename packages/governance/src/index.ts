/*
 * SPDX-License-Identifier: AGPL-3.0-only
 * Adapted from Vaan21th/daemonkey-agent at commit 806ebe98ecb46a57dc383ba97cbb96de5a61bcb5.
 * Original concepts and implementation sources:
 * product_constitution.py, daemon_provenance.py, workers/closure_check.py.
 * Adaptation: TypeScript integration for the short-video content growth platform, 2026-07-19.
 */

import { createHash } from "node:crypto";

export const DAEMONKEY_ADAPTATION = Object.freeze({
  repository: "https://github.com/Vaan21th/daemonkey-agent",
  commit: "806ebe98ecb46a57dc383ba97cbb96de5a61bcb5",
  license: "AGPL-3.0-only",
  adaptedAt: "2026-07-19"
});

export const CONSTITUTION_MARKER = "=== 短视频内容增长平台产品宪法 ===";

export const PRODUCT_CONSTITUTION = `${CONSTITUTION_MARKER}

一、闭环：任何 AI 输出都必须有用户反馈或重试通道，反馈必须进入后续模型调用；不能只展示结果。

二、能力优先：先确保服务端能力、自然语言调用和持久化链路跑通，再把能力呈现在界面中；禁止只有按钮没有真实能力。

三、可追溯：每个分析、推荐和生成结果必须能说明使用了哪些商品、脚本、竞品、Prompt 与反馈来源；禁止编造来源。

四、授权与合规：只处理用户授权、主动提供或页面可见且允许使用的数据；反馈不能覆盖商品事实、合规规则和授权边界。

五、原创：可借鉴结构和用户偏好，不复制竞品原文、画面或受保护表达。`;

export type GovernanceClosureStatus = "passed" | "warning" | "failed";

export interface GovernanceTraceRef {
  sourceType: string;
  sourceId: string;
  relation: string;
}

export interface GovernanceProvenance {
  scheme: "content-growth-prov-1";
  fingerprint: string;
  promptName: string;
  promptVersion: string;
  generationType: string;
  upstream: typeof DAEMONKEY_ADAPTATION;
  traceRefs: GovernanceTraceRef[];
  createdAt: string;
}

export interface GovernanceClosureReport {
  status: GovernanceClosureStatus;
  checks: {
    constitutionApplied: boolean;
    structuredOutput: boolean;
    provenanceAttached: boolean;
    feedbackChannelAvailable: boolean;
  };
  feedbackChannel: string;
  failedChecks: string[];
}

export interface GovernanceMetadata {
  provenance: GovernanceProvenance;
  closure: GovernanceClosureReport;
}

export function applyProductConstitution(prompt: string): string {
  const normalized = prompt.trim();
  if (normalized.includes(CONSTITUTION_MARKER)) {
    return normalized;
  }
  return `${PRODUCT_CONSTITUTION}\n\n=== 当前任务 Prompt ===\n\n${normalized}`;
}

export function prepareGovernedGeneration(input: {
  generationType: string;
  promptName: string;
  promptVersion: string;
  systemPrompt?: string;
  input: Record<string, unknown>;
}): { systemPrompt: string; input: Record<string, unknown>; provenance: GovernanceProvenance } {
  const systemPrompt = applyProductConstitution(input.systemPrompt ?? `执行 ${input.promptName} 任务并返回结构化结果。`);
  const traceRefs = collectTraceRefs(input.input);
  const provenanceBase = {
    promptName: input.promptName,
    promptVersion: input.promptVersion,
    generationType: input.generationType,
    upstreamCommit: DAEMONKEY_ADAPTATION.commit,
    traceRefs
  };
  const provenance: GovernanceProvenance = {
    scheme: "content-growth-prov-1",
    fingerprint: createHash("sha256").update(stableStringify(provenanceBase)).digest("hex"),
    promptName: input.promptName,
    promptVersion: input.promptVersion,
    generationType: input.generationType,
    upstream: DAEMONKEY_ADAPTATION,
    traceRefs,
    createdAt: new Date().toISOString()
  };
  const governedInput = input.input;
  governedInput._governance = {
    constitution: "content-growth-constitution-v1",
    provenance
  };
  return { systemPrompt, input: governedInput, provenance };
}

export function finalizeGovernedGeneration(input: {
  generationType: string;
  systemPrompt: string;
  output: Record<string, unknown>;
  provenance: GovernanceProvenance;
}): { output: Record<string, unknown>; metadata: GovernanceMetadata } {
  const feedbackChannel = feedbackChannelFor(input.generationType);
  const checks = {
    constitutionApplied: input.systemPrompt.includes(CONSTITUTION_MARKER),
    structuredOutput: Object.keys(input.output).length > 0,
    provenanceAttached: Boolean(input.provenance.fingerprint),
    feedbackChannelAvailable: Boolean(feedbackChannel)
  };
  const failedChecks = Object.entries(checks)
    .filter(([, passed]) => !passed)
    .map(([name]) => name);
  const closure: GovernanceClosureReport = {
    status: failedChecks.length === 0 ? "passed" : checks.structuredOutput && checks.provenanceAttached ? "warning" : "failed",
    checks,
    feedbackChannel: feedbackChannel || "none",
    failedChecks
  };
  const metadata = { provenance: input.provenance, closure };
  return {
    output: { ...input.output, _governance: metadata },
    metadata
  };
}

export function readGovernanceMetadata(value: unknown): GovernanceMetadata | null {
  const output = readRecord(value);
  const metadata = readRecord(output._governance);
  const provenance = readRecord(metadata.provenance);
  const closure = readRecord(metadata.closure);
  if (!readString(provenance.fingerprint) || !readString(closure.status)) {
    return null;
  }
  return metadata as unknown as GovernanceMetadata;
}

export function collectTraceRefs(input: Record<string, unknown>): GovernanceTraceRef[] {
  const mappings: Array<[string, string, string]> = [
    ["productId", "product", "uses_product"],
    ["product_id", "product", "uses_product"],
    ["scriptId", "script", "uses_script"],
    ["script_id", "script", "uses_script"],
    ["referenceId", "competitor_reference", "uses_reference"],
    ["reference_id", "competitor_reference", "uses_reference"],
    ["angleId", "content_angle", "uses_angle"],
    ["angle_id", "content_angle", "uses_angle"],
    ["batchId", "batch_generation", "uses_batch"],
    ["batch_id", "batch_generation", "uses_batch"]
  ];
  const refs: GovernanceTraceRef[] = [];
  visitRecords(input, (record) => {
    for (const [key, sourceType, relation] of mappings) {
      const sourceId = readString(record[key]);
      if (sourceId) {
        refs.push({ sourceType, sourceId, relation });
      }
    }
  });
  const seen = new Set<string>();
  return refs.filter((ref) => {
    const key = `${ref.sourceType}:${ref.sourceId}:${ref.relation}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 50);
}

function feedbackChannelFor(generationType: string): string {
  const channels: Record<string, string> = {
    batch_generation: "batch-direction-feedback",
    product_analysis: "regenerate-analysis",
    content_angle_generation: "regenerate-analysis",
    competitor_breakdown: "regenerate-breakdown",
    script_generation: "rewrite-or-regenerate-script",
    shot_plan_generation: "regenerate-production-assets",
    rewrite_generation: "rewrite-again",
    platform_rewrite: "regenerate-platform-variants",
    compliance_check: "edit-and-recheck",
    similarity_check: "rewrite-and-recheck"
  };
  return channels[generationType] ?? "retry-generation";
}

function visitRecords(value: unknown, visit: (record: Record<string, unknown>) => void, depth = 0): void {
  if (depth > 4) return;
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 100)) visitRecords(item, visit, depth + 1);
    return;
  }
  const record = readRecord(value);
  if (Object.keys(record).length === 0) return;
  visit(record);
  for (const nested of Object.values(record)) visitRecords(nested, visit, depth + 1);
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const record = readRecord(value);
  if (Object.keys(record).length > 0) {
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function readRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
