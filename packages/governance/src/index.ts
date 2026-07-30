import { createHash } from "node:crypto";

export const POLICY_VERSION = "content-growth-policy-v1";
export const CONSTITUTION_MARKER = "=== 易捷售生成策略 ===";

export const PRODUCT_CONSTITUTION = `${CONSTITUTION_MARKER}

一、闭环：每个生成结果必须提供修改、重试或删除入口；失败不能清空用户已经确认的数据。

二、真实能力：界面只展示已经接通并经过验证的能力；测试 Provider 和假结果不得冒充真实结果。

三、可追溯：生成记录必须保留商品、脚本、参考素材、Prompt 版本和反馈来源；不得编造来源。

四、授权与合规：只处理用户主动提供、明确授权或允许使用的数据；授权和合规硬规则不可被用户偏好覆盖。

五、原创与人工确认：可借鉴内容结构，不复制受保护表达；AI 补镜未经人工确认不得进入最终成片。`;

export type GovernanceClosureStatus = "passed" | "warning" | "failed";

export interface GovernanceTraceRef {
  sourceType: string;
  sourceId: string;
  relation: string;
}

export interface GovernanceProvenance {
  scheme: "content-growth-policy-1";
  policyVersion: typeof POLICY_VERSION;
  fingerprint: string;
  promptName: string;
  promptVersion: string;
  generationType: string;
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
  if (normalized.includes(CONSTITUTION_MARKER)) return normalized;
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
    policyVersion: POLICY_VERSION,
    promptName: input.promptName,
    promptVersion: input.promptVersion,
    generationType: input.generationType,
    traceRefs
  };
  const provenance: GovernanceProvenance = {
    scheme: "content-growth-policy-1",
    policyVersion: POLICY_VERSION,
    fingerprint: createHash("sha256").update(stableStringify(provenanceBase)).digest("hex"),
    promptName: input.promptName,
    promptVersion: input.promptVersion,
    generationType: input.generationType,
    traceRefs,
    createdAt: new Date().toISOString()
  };
  input.input._governance = { policyVersion: POLICY_VERSION, provenance };
  return { systemPrompt, input: input.input, provenance };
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
  const failedChecks = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
  const closure: GovernanceClosureReport = {
    status: failedChecks.length === 0 ? "passed" : checks.structuredOutput && checks.provenanceAttached ? "warning" : "failed",
    checks,
    feedbackChannel: feedbackChannel || "none",
    failedChecks
  };
  const metadata = { provenance: input.provenance, closure };
  return { output: { ...input.output, _governance: metadata }, metadata };
}

export function readGovernanceMetadata(value: unknown): GovernanceMetadata | null {
  const metadata = readRecord(readRecord(value)._governance);
  const provenance = readRecord(metadata.provenance);
  const closure = readRecord(metadata.closure);
  if (!readString(provenance.fingerprint) || !readString(closure.status)) return null;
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
      if (sourceId) refs.push({ sourceType, sourceId, relation });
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
