import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { AutoEditingJob, DigitalHumanJob, VideoGenerationJob } from "@prisma/client";
import { createVideoProvider } from "@content-growth/video";
import { prisma } from "@content-growth/database";
import type { VideoTaskInput, VideoTaskKind, VideoTaskRecord } from "@content-growth/types";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { consumeQuota } from "@/features/billing/billing-repository";
import { getAssetPackage, listAssetPackages } from "@/features/packages/package-repository";
import { getVideoScript, listVideoScripts } from "@/features/scripts/script-repository";
import { buildVideoTaskRecord, normalizeVideoTaskInput } from "./video-task-policy";

export type VideoTaskDataSource = "database" | "memory";

export interface VideoTaskListResult {
  tasks: VideoTaskRecord[];
  dataSource: VideoTaskDataSource;
  warning?: string;
}

export interface VideoTaskItemResult {
  task: VideoTaskRecord;
  dataSource: VideoTaskDataSource;
  warning?: string;
}

export class VideoTaskInputError extends Error {
  status = 400;
}

export class VideoTaskPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

const MEMORY_WARNING = "数据库不可用，视频 Provider 任务当前使用内存演示模式；重启开发服务后新增任务会丢失。";

type VideoTaskMemoryState = {
  tasks: VideoTaskRecord[];
};

const globalForVideoTasks = globalThis as unknown as {
  videoTaskMemoryState?: VideoTaskMemoryState;
  videoTaskDbWarningLogged?: boolean;
};

export async function listVideoTasks(): Promise<VideoTaskListResult> {
  await requireGenerationReadPermission();
  const databaseResult = await tryDatabase(() => listDatabaseVideoTasks());
  if (databaseResult) {
    return { tasks: databaseResult, dataSource: "database" };
  }
  const scriptIds = new Set((await listVideoScripts()).scripts.map((script) => script.id));
  const packageIds = new Set((await listAssetPackages()).packages.map((assetPackage) => assetPackage.id));
  const tasks = getMemoryState().tasks
    .filter((task) => (task.scriptId ? scriptIds.has(task.scriptId) : true))
    .filter((task) => (task.packageId ? packageIds.has(task.packageId) : true))
    .sort(sortByCreatedAtDesc);
  return { tasks, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function createVideoTask(input: VideoTaskInput): Promise<VideoTaskItemResult> {
  await requireGenerationWritePermission();
  let normalized: ReturnType<typeof normalizeVideoTaskInput>;
  try {
    normalized = normalizeVideoTaskInput(input);
  } catch (error) {
    throw new VideoTaskInputError(error instanceof Error ? error.message : "Invalid video task input.");
  }
  if (normalized.scriptId) {
    await getVideoScript(normalized.scriptId);
  }
  if (normalized.packageId) {
    await getAssetPackage(normalized.packageId);
  }
  let provider: ReturnType<typeof createVideoProvider>;
  try {
    provider = createVideoProvider(normalized.provider);
  } catch (error) {
    throw new VideoTaskInputError(error instanceof Error ? error.message : "Unsupported video provider.");
  }
  await consumeQuota(normalized.type, { refId: normalized.scriptId ?? normalized.packageId });
  const result = await provider.submit({
    type: normalized.type,
    input: {
      scriptId: normalized.scriptId,
      packageId: normalized.packageId,
      avatarId: normalized.avatarId,
      configuration: normalized.configuration
    }
  });

  const databaseResult = await tryDatabase(() =>
    persistDatabaseVideoTask({
      type: normalized.type,
      scriptId: normalized.scriptId,
      packageId: normalized.packageId,
      avatarId: normalized.avatarId,
      configuration: normalized.configuration,
      provider: result.provider,
      status: result.status,
      outputUrl: result.outputUrl ?? null,
      error: result.errorMessage ?? null
    })
  );
  if (databaseResult) {
    return { task: databaseResult, dataSource: "database" };
  }

  const task = buildVideoTaskRecord({
    id: `video_task_${randomUUID()}`,
    type: normalized.type,
    scriptId: normalized.scriptId,
    packageId: normalized.packageId,
    provider: result.provider,
    configuration: normalized.configuration,
    status: result.status,
    outputUrl: result.outputUrl ?? null,
    error: result.errorMessage ?? null,
    createdAt: new Date()
  });
  getMemoryState().tasks = [task, ...getMemoryState().tasks];
  return { task, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function recordCompletedLocalVideoTask(input: {
  scriptId: string;
  outputUrl: string;
}): Promise<VideoTaskItemResult> {
  await requireGenerationWritePermission();
  await getVideoScript(input.scriptId);
  await consumeQuota("video_generation", { refId: input.scriptId });
  const configuration: VideoTaskRecord["configuration"] = {
    aspectRatio: "9:16",
    captions: true,
    language: "zh-CN",
    qualityMode: "quality",
    approvalConfirmed: true
  };
  const databaseResult = await tryDatabase(() =>
    persistDatabaseVideoTask({
      type: "video_generation",
      scriptId: input.scriptId,
      packageId: null,
      avatarId: null,
      configuration,
      provider: "local-ffmpeg",
      status: "succeeded",
      outputUrl: input.outputUrl,
      error: null
    })
  );
  if (databaseResult) {
    return { task: databaseResult, dataSource: "database" };
  }

  const task = buildVideoTaskRecord({
    id: `video_task_${randomUUID()}`,
    type: "video_generation",
    scriptId: input.scriptId,
    packageId: null,
    provider: "local-ffmpeg",
    configuration,
    status: "succeeded",
    outputUrl: input.outputUrl,
    error: null,
    createdAt: new Date()
  });
  getMemoryState().tasks = [task, ...getMemoryState().tasks];
  return { task, dataSource: "memory", warning: MEMORY_WARNING };
}

async function listDatabaseVideoTasks(): Promise<VideoTaskRecord[]> {
  const [scriptResult, packageResult] = await Promise.all([listVideoScripts(), listAssetPackages()]);
  const scriptIds = scriptResult.scripts.map((script) => script.id);
  const packageIds = packageResult.packages.map((assetPackage) => assetPackage.id);
  const [videoJobs, digitalHumanJobs, autoEditingJobs] = await Promise.all([
    scriptIds.length > 0 ? prisma.videoGenerationJob.findMany({ where: { scriptId: { in: scriptIds } }, orderBy: { createdAt: "desc" }, take: 100 }) : [],
    scriptIds.length > 0 ? prisma.digitalHumanJob.findMany({ where: { scriptId: { in: scriptIds } }, orderBy: { createdAt: "desc" }, take: 100 }) : [],
    packageIds.length > 0 ? prisma.autoEditingJob.findMany({ where: { packageId: { in: packageIds } }, orderBy: { createdAt: "desc" }, take: 100 }) : []
  ]);
  return [
    ...videoJobs.map(mapVideoGenerationJob),
    ...digitalHumanJobs.map(mapDigitalHumanJob),
    ...autoEditingJobs.map(mapAutoEditingJob)
  ].sort(sortByCreatedAtDesc);
}

async function persistDatabaseVideoTask(input: {
  type: VideoTaskKind;
  scriptId: string | null;
  packageId: string | null;
  avatarId: string | null;
  configuration: VideoTaskRecord["configuration"];
  provider: string;
  status: VideoTaskRecord["status"];
  outputUrl: string | null;
  error: string | null;
}): Promise<VideoTaskRecord> {
  if (input.type === "auto_editing") {
    if (!input.packageId) {
      throw new VideoTaskInputError("packageId is required for auto editing tasks.");
    }
    return mapAutoEditingJob(
      await prisma.autoEditingJob.create({
        data: {
          packageId: input.packageId,
          provider: input.provider,
          configJson: { ...input.configuration },
          status: input.status,
          outputUrl: input.outputUrl,
          error: input.error
        }
      })
    );
  }
  if (!input.scriptId) {
    throw new VideoTaskInputError("scriptId is required for script video tasks.");
  }
  if (input.type === "digital_human_generation") {
    return mapDigitalHumanJob(
      await prisma.digitalHumanJob.create({
        data: {
          scriptId: input.scriptId,
          provider: input.provider,
          avatarId: input.avatarId,
          configJson: { ...input.configuration },
          status: input.status,
          outputUrl: input.outputUrl,
          error: input.error
        }
      })
    );
  }
  return mapVideoGenerationJob(
    await prisma.videoGenerationJob.create({
      data: {
        scriptId: input.scriptId,
        provider: input.provider,
        configJson: { ...input.configuration },
        status: input.status,
        outputUrl: input.outputUrl,
        error: input.error
      }
    })
  );
}

function mapVideoGenerationJob(job: VideoGenerationJob): VideoTaskRecord {
  return buildVideoTaskRecord({
    id: job.id,
    type: "video_generation",
    scriptId: job.scriptId,
    packageId: null,
    provider: job.provider,
    configuration: job.configJson,
    status: normalizeStatus(job.status),
    outputUrl: job.outputUrl,
    error: job.error,
    createdAt: job.createdAt
  });
}

function mapDigitalHumanJob(job: DigitalHumanJob): VideoTaskRecord {
  return buildVideoTaskRecord({
    id: job.id,
    type: "digital_human_generation",
    scriptId: job.scriptId,
    packageId: null,
    provider: job.provider,
    configuration: job.configJson,
    status: normalizeStatus(job.status),
    outputUrl: job.outputUrl,
    error: job.error,
    createdAt: job.createdAt
  });
}

function mapAutoEditingJob(job: AutoEditingJob): VideoTaskRecord {
  return buildVideoTaskRecord({
    id: job.id,
    type: "auto_editing",
    scriptId: null,
    packageId: job.packageId,
    provider: job.provider,
    configuration: job.configJson,
    status: normalizeStatus(job.status),
    outputUrl: job.outputUrl,
    error: job.error,
    createdAt: job.createdAt
  });
}

async function requireGenerationReadPermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new VideoTaskPermissionError("请先登录后再读取视频任务。", 401);
  }
  if (!context.member.permissions.includes("generation:read") && !context.member.permissions.includes("generation:write")) {
    throw new VideoTaskPermissionError("当前角色不能读取视频任务。");
  }
}

async function requireGenerationWritePermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new VideoTaskPermissionError("请先登录后再创建视频任务。", 401);
  }
  if (!context.member.permissions.includes("generation:write")) {
    throw new VideoTaskPermissionError("当前角色不能创建视频任务。");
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
    if (error instanceof VideoTaskInputError || error instanceof VideoTaskPermissionError) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForVideoTasks.videoTaskDbWarningLogged) {
      console.warn("[video-tasks] Falling back to memory store because database access failed.", error);
      globalForVideoTasks.videoTaskDbWarningLogged = true;
    }
    return null;
  }
}

function normalizeStatus(value: string): VideoTaskRecord["status"] {
  if (value === "queued" || value === "running" || value === "succeeded" || value === "failed" || value === "cancelled") {
    return value;
  }
  return "queued";
}

function getMemoryState(): VideoTaskMemoryState {
  if (!globalForVideoTasks.videoTaskMemoryState) {
    globalForVideoTasks.videoTaskMemoryState = { tasks: [] };
  }
  globalForVideoTasks.videoTaskMemoryState.tasks ??= [];
  return globalForVideoTasks.videoTaskMemoryState;
}

function sortByCreatedAtDesc(left: VideoTaskRecord, right: VideoTaskRecord): number {
  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}
