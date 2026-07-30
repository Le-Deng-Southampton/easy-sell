import { randomUUID } from "node:crypto";
import type { CreationJobRecord } from "@content-growth/types";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { runScriptComplianceCheck } from "@/features/compliance/script-compliance-repository";
import { generateScriptProductionAssets } from "@/features/scripts/script-assets-repository";
import { generateVideoScript } from "@/features/scripts/script-repository";
import {
  CreditBalanceError,
  assertSmartCreationCreditAvailable,
  commitSmartCreationCredit,
  releaseSmartCreationCredit,
  reserveSmartCreationCredit
} from "@/features/billing/credit-wallet-repository";

type CreationJobState = {
  jobs: Map<string, CreationJobRecord>;
  jobIdByScopeKey: Map<string, string>;
};

const globalForCreationJobs = globalThis as unknown as {
  creationJobState?: CreationJobState;
};

export class CreationJobInputError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function createCreationJob(input: {
  productId?: unknown;
  idempotencyKey?: unknown;
}): Promise<{ job: CreationJobRecord; reused: boolean; warning: string }> {
  const context = await requireCurrentAuthContext();
  const productId = readRequiredString(input.productId, "请选择商品。");
  const idempotencyKey = readRequiredString(input.idempotencyKey, "缺少幂等键，请刷新页面后重试。");
  if (idempotencyKey.length > 128) {
    throw new CreationJobInputError("幂等键过长。");
  }

  const state = getState();
  const scopeKey = `${context.organization.id}:${idempotencyKey}`;
  const existingId = state.jobIdByScopeKey.get(scopeKey);
  const existing = existingId ? state.jobs.get(existingId) : undefined;
  if (existing) {
    if (existing.productId !== productId) {
      throw new CreationJobInputError("同一幂等键不能用于不同商品。", 409);
    }
    return { job: existing, reused: true, warning: memoryWarning() };
  }
  await assertSmartCreationCreditAvailable();

  const now = new Date().toISOString();
  const job: CreationJobRecord = {
    id: `creation_${randomUUID()}`,
    organizationId: context.organization.id,
    productId,
    idempotencyKey,
    status: "queued",
    stage: "queued",
    progress: 0,
    attempt: 0,
    script: null,
    assets: null,
    compliance: null,
    error: null,
    retryable: false,
    createdAt: now,
    updatedAt: now
  };
  state.jobs.set(job.id, job);
  state.jobIdByScopeKey.set(scopeKey, job.id);
  return { job, reused: false, warning: memoryWarning() };
}

export async function getCreationJob(jobId: string): Promise<{ job: CreationJobRecord; warning: string }> {
  const context = await requireCurrentAuthContext();
  const job = requireJob(jobId);
  if (job.organizationId !== context.organization.id) {
    throw new CreationJobInputError("当前账号无权访问此任务。", 403);
  }
  return { job, warning: memoryWarning() };
}

export async function runCreationJob(jobId: string): Promise<{ job: CreationJobRecord; warning: string }> {
  const { job } = await getCreationJob(jobId);
  if (job.status === "succeeded" || job.status === "running") {
    return { job, warning: memoryWarning() };
  }
  if (job.attempt >= 2) {
    throw new CreationJobInputError("此任务已达到一次重试上限。", 409);
  }

  update(job, {
    status: "running",
    stage: "script",
    progress: 10,
    attempt: job.attempt + 1,
    error: null,
    retryable: false
  });

  let creditReserved = false;
  try {
    await reserveSmartCreationCredit(job.id);
    creditReserved = true;
    const scriptResult = job.script
      ? { script: job.script }
      : await generateVideoScript({
          productId: job.productId,
          durationSeconds: 30,
          platform: "douyin",
          angleId: null
        }, { chargeQuota: false });
    update(job, { script: scriptResult.script, stage: "production_assets", progress: 45 });

    const assetsResult = job.assets
      ? { assets: job.assets }
      : await generateScriptProductionAssets(scriptResult.script.id, { chargeQuota: false });
    if (!assetsResult.assets) throw new Error("拍摄包生成后未返回可用内容。");
    update(job, { assets: assetsResult.assets, stage: "compliance", progress: 75 });

    const complianceResult = await runScriptComplianceCheck(scriptResult.script.id, { chargeQuota: false });
    if (!complianceResult.check) throw new Error("合规检查未返回结果。");
    await commitSmartCreationCredit(job.id);
    creditReserved = false;
    update(job, {
      compliance: complianceResult.check,
      status: "succeeded",
      stage: "awaiting_media",
      progress: 100,
      retryable: false
    });
  } catch (error) {
    if (creditReserved) {
      await releaseSmartCreationCredit(job.id).catch((releaseError) => {
        console.error("[creation-jobs] Unable to release reserved credit", releaseError);
      });
    }
    update(job, {
      status: "failed",
      stage: "failed",
      progress: Math.max(job.progress, 10),
      error: error instanceof Error ? error.message : "内容生成失败。",
      retryable: job.attempt < 2 && !(error instanceof CreditBalanceError)
    });
  }

  return { job, warning: memoryWarning() };
}

export async function retryCreationJob(jobId: string): Promise<{ job: CreationJobRecord; warning: string }> {
  const { job } = await getCreationJob(jobId);
  if (job.status !== "failed" || !job.retryable) {
    throw new CreationJobInputError("当前任务不可重试。", 409);
  }
  return runCreationJob(job.id);
}

function getState(): CreationJobState {
  globalForCreationJobs.creationJobState ??= {
    jobs: new Map(),
    jobIdByScopeKey: new Map()
  };
  return globalForCreationJobs.creationJobState;
}

function requireJob(jobId: string): CreationJobRecord {
  const normalized = jobId.trim();
  const job = getState().jobs.get(normalized);
  if (!job) throw new CreationJobInputError("任务不存在或本地演示服务已重启。", 404);
  return job;
}

function update(job: CreationJobRecord, patch: Partial<CreationJobRecord>): void {
  Object.assign(job, patch, { updatedAt: new Date().toISOString() });
}

function readRequiredString(value: unknown, message: string): string {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized) throw new CreationJobInputError(message);
  return normalized;
}

function memoryWarning(): string {
  return "当前为内存演示任务模式：不使用付费数据库、Redis 或对象存储；重启服务后任务记录会丢失。";
}
