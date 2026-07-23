import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { GenerationRun, ModelUsageLog, PromptTemplate, PromptVersion, User } from "@prisma/client";
import { listPromptFiles, type PromptFile } from "@content-growth/prompts";
import { prisma } from "@content-growth/database";
import type {
  GenerationRunRecord,
  GenerationRunSummary,
  JobStatus,
  ModelUsageLogRecord,
  PromptTemplateRecord,
  PromptVersionCreateInput,
  PromptVersionRecord
} from "@content-growth/types";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";

export type PromptAdminDataSource = "database" | "file" | "memory";

export interface PromptTemplateListResult {
  prompts: PromptTemplateRecord[];
  dataSource: PromptAdminDataSource;
  warning?: string;
}

export interface PromptTemplateItemResult {
  prompt: PromptTemplateRecord;
  dataSource: PromptAdminDataSource;
  warning?: string;
}

export interface GenerationRunListResult {
  runs: GenerationRunRecord[];
  summary: GenerationRunSummary;
  dataSource: PromptAdminDataSource;
  warning?: string;
}

export class PromptAdminInputError extends Error {
  status = 400;
}

export class PromptAdminNotFoundError extends Error {
  status = 404;
}

export class PromptAdminPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

const FILE_WARNING = "数据库不可用，当前展示 prompts 目录中的 Prompt 文件；修改版本不会持久化到数据库。";
const MEMORY_WARNING = "数据库不可用，当前使用内存演示 Prompt 版本；重启开发服务后新增版本会丢失。";

type PromptAdminMemoryState = {
  promptVersionsByName: Record<string, PromptVersionRecord[]>;
};

const globalForPromptAdmin = globalThis as unknown as {
  promptAdminMemoryState?: PromptAdminMemoryState;
  promptAdminDbWarningLogged?: boolean;
};

export async function listPromptTemplates(): Promise<PromptTemplateListResult> {
  const databaseResult = await tryDatabase(() => listDatabasePromptTemplates());
  if (databaseResult) {
    return { prompts: databaseResult, dataSource: "database" };
  }

  return {
    prompts: await listFilePromptTemplates(),
    dataSource: "file",
    warning: FILE_WARNING
  };
}

export async function createPromptVersion(name: string, input: PromptVersionCreateInput): Promise<PromptTemplateItemResult> {
  await requireAdminPermission();
  const promptName = normalizePromptName(name);
  const payload = validatePromptVersionInput(input);

  const databaseResult = await tryDatabase(() => createDatabasePromptVersion(promptName, payload));
  if (databaseResult) {
    return { prompt: databaseResult, dataSource: "database" };
  }

  const filePrompt = (await listFilePromptTemplates()).find((prompt) => prompt.name === promptName);
  if (!filePrompt) {
    throw new PromptAdminNotFoundError("Prompt 不存在");
  }
  const memoryVersions = getMemoryState().promptVersionsByName[promptName] ?? [];
  const now = new Date().toISOString();
  const version: PromptVersionRecord = {
    id: `prompt_version_${randomUUID()}`,
    templateId: filePrompt.id,
    version: payload.version,
    content: payload.content,
    filePath: filePrompt.versions[0]?.filePath ?? null,
    isActive: payload.isActive,
    createdAt: now
  };
  getMemoryState().promptVersionsByName[promptName] = payload.isActive
    ? [version, ...memoryVersions.map((item) => ({ ...item, isActive: false }))]
    : [version, ...memoryVersions];

  const prompt = await getFilePromptTemplateWithMemoryVersions(promptName);
  return { prompt, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function activatePromptVersion(name: string, versionId: string): Promise<PromptTemplateItemResult> {
  await requireAdminPermission();
  const promptName = normalizePromptName(name);
  const normalizedVersionId = normalizeRequiredString(versionId, "Prompt 版本 ID");

  const databaseResult = await tryDatabase(() => activateDatabasePromptVersion(promptName, normalizedVersionId));
  if (databaseResult) {
    return { prompt: databaseResult, dataSource: "database" };
  }

  const prompt = await getFilePromptTemplateWithMemoryVersions(promptName);
  const version = prompt.versions.find((item) => item.id === normalizedVersionId);
  if (!version) {
    throw new PromptAdminNotFoundError("Prompt 版本不存在");
  }
  getMemoryState().promptVersionsByName[promptName] = prompt.versions.map((item) => ({ ...item, isActive: item.id === normalizedVersionId }));
  return { prompt: await getFilePromptTemplateWithMemoryVersions(promptName), dataSource: "memory", warning: MEMORY_WARNING };
}

export async function listGenerationRuns(limit = 50): Promise<GenerationRunListResult> {
  await requireAdminPermission();
  const normalizedLimit = normalizeLimit(limit);
  const databaseResult = await tryDatabase(() => listDatabaseGenerationRuns(normalizedLimit));
  if (databaseResult) {
    return { ...databaseResult, dataSource: "database" };
  }

  return {
    runs: [],
    summary: emptySummary(),
    dataSource: "memory",
    warning: "数据库不可用，内存模式下暂不集中记录 GenerationRun 列表。"
  };
}

export async function ensurePromptVersionRecord(prompt: Pick<PromptFile, "name" | "version" | "content" | "filePath">): Promise<string | null> {
  const databaseResult = await tryDatabase(async () => {
    const template = await prisma.promptTemplate.upsert({
      where: { name: prompt.name },
      update: {
        isActive: true,
        description: extractPromptDescription(prompt.content)
      },
      create: {
        name: prompt.name,
        description: extractPromptDescription(prompt.content),
        isActive: true
      }
    });
    const existing = await prisma.promptVersion.findFirst({
      where: { templateId: template.id, version: prompt.version, content: prompt.content }
    });
    if (existing) {
      return existing.id;
    }
    const created = await prisma.promptVersion.create({
      data: {
        templateId: template.id,
        version: prompt.version,
        content: prompt.content,
        filePath: prompt.filePath,
        isActive: true
      }
    });
    await prisma.promptVersion.updateMany({
      where: { templateId: template.id, id: { not: created.id } },
      data: { isActive: false }
    });
    return created.id;
  });
  return databaseResult ?? null;
}

type ValidPromptVersionInput = {
  version: string;
  content: string;
  isActive: boolean;
};

async function listDatabasePromptTemplates(): Promise<PromptTemplateRecord[]> {
  await syncPromptFilesToDatabase();
  const templates = await prisma.promptTemplate.findMany({
    orderBy: { name: "asc" }
  });
  return hydrateDatabasePromptTemplates(templates);
}

async function createDatabasePromptVersion(name: string, input: ValidPromptVersionInput): Promise<PromptTemplateRecord> {
  await syncPromptFilesToDatabase();
  const template = await prisma.promptTemplate.findUnique({ where: { name } });
  if (!template) {
    throw new PromptAdminNotFoundError("Prompt 不存在");
  }
  const created = await prisma.$transaction(async (tx) => {
    const version = await tx.promptVersion.create({
      data: {
        templateId: template.id,
        version: input.version,
        content: input.content,
        filePath: null,
        isActive: input.isActive
      }
    });
    if (input.isActive) {
      await tx.promptVersion.updateMany({
        where: { templateId: template.id, id: { not: version.id } },
        data: { isActive: false }
      });
    }
    return version;
  });
  return getDatabasePromptTemplateByVersionId(created.id);
}

async function activateDatabasePromptVersion(name: string, versionId: string): Promise<PromptTemplateRecord> {
  const template = await prisma.promptTemplate.findUnique({ where: { name } });
  if (!template) {
    throw new PromptAdminNotFoundError("Prompt 不存在");
  }
  const version = await prisma.promptVersion.findFirst({ where: { id: versionId, templateId: template.id } });
  if (!version) {
    throw new PromptAdminNotFoundError("Prompt 版本不存在");
  }
  await prisma.$transaction([
    prisma.promptVersion.updateMany({ where: { templateId: template.id }, data: { isActive: false } }),
    prisma.promptVersion.update({ where: { id: version.id }, data: { isActive: true } })
  ]);
  return getDatabasePromptTemplateByVersionId(version.id);
}

async function listDatabaseGenerationRuns(limit: number): Promise<Omit<GenerationRunListResult, "dataSource" | "warning">> {
  const runs = await prisma.generationRun.findMany({
    orderBy: { createdAt: "desc" },
    take: limit
  });
  if (runs.length === 0) {
    return { runs: [], summary: emptySummary() };
  }

  const runIds = runs.map((run) => run.id);
  const userIds = runs.map((run) => run.userId).filter((id): id is string => Boolean(id));
  const promptVersionIds = runs.map((run) => run.promptVersionId).filter((id): id is string => Boolean(id));
  const [usageLogs, users, promptVersions] = await Promise.all([
    prisma.modelUsageLog.findMany({ where: { generationRunId: { in: runIds } }, orderBy: { createdAt: "asc" } }),
    userIds.length > 0 ? prisma.user.findMany({ where: { id: { in: userIds } } }) : Promise.resolve([]),
    promptVersionIds.length > 0 ? prisma.promptVersion.findMany({ where: { id: { in: promptVersionIds } } }) : Promise.resolve([])
  ]);
  const templateIds = promptVersions.map((version) => version.templateId);
  const templates = templateIds.length > 0 ? await prisma.promptTemplate.findMany({ where: { id: { in: templateIds } } }) : [];
  const mappedRuns = runs.map((run) => mapDatabaseGenerationRun(run, usageLogs, users, promptVersions, templates));
  return {
    runs: mappedRuns,
    summary: summarizeGenerationRuns(mappedRuns)
  };
}

async function syncPromptFilesToDatabase(): Promise<void> {
  const files = await listPromptFiles();
  for (const file of files) {
    await ensurePromptVersionRecord(file);
  }
}

async function getDatabasePromptTemplateByVersionId(versionId: string): Promise<PromptTemplateRecord> {
  const version = await prisma.promptVersion.findUnique({ where: { id: versionId } });
  if (!version) {
    throw new PromptAdminNotFoundError("Prompt 版本不存在");
  }
  const template = await prisma.promptTemplate.findUnique({ where: { id: version.templateId } });
  if (!template) {
    throw new PromptAdminNotFoundError("Prompt 不存在");
  }
  const [hydrated] = await hydrateDatabasePromptTemplates([template]);
  if (!hydrated) {
    throw new PromptAdminNotFoundError("Prompt 不存在");
  }
  return hydrated;
}

async function hydrateDatabasePromptTemplates(templates: PromptTemplate[]): Promise<PromptTemplateRecord[]> {
  if (templates.length === 0) {
    return [];
  }
  const templateIds = templates.map((template) => template.id);
  const versions = await prisma.promptVersion.findMany({
    where: { templateId: { in: templateIds } },
    orderBy: [{ templateId: "asc" }, { createdAt: "desc" }]
  });
  return templates.map((template) => {
    const templateVersions = versions.filter((version) => version.templateId === template.id).map(mapDatabasePromptVersion);
    const activeVersion = templateVersions.find((version) => version.isActive) ?? templateVersions[0] ?? null;
    return {
      id: template.id,
      name: template.name,
      title: promptTitleFromName(template.name),
      description: template.description ?? "",
      isActive: template.isActive,
      source: "database",
      latestVersion: activeVersion?.version ?? "0.1.0",
      activeVersionId: activeVersion?.id ?? null,
      versions: templateVersions,
      createdAt: template.createdAt.toISOString()
    };
  });
}

async function listFilePromptTemplates(): Promise<PromptTemplateRecord[]> {
  const files = await listPromptFiles();
  const memoryState = getMemoryState();
  return files.map((file) => {
    const baseVersion: PromptVersionRecord = {
      id: `file_${file.name}_${file.version}`,
      templateId: `file_${file.name}`,
      version: file.version,
      content: file.content,
      filePath: file.filePath,
      isActive: true,
      createdAt: new Date(0).toISOString()
    };
    const memoryVersions = memoryState.promptVersionsByName[file.name] ?? [];
    const versions = memoryVersions.length > 0 ? [...memoryVersions, { ...baseVersion, isActive: false }] : [baseVersion];
    const activeVersion = versions.find((version) => version.isActive) ?? versions[0];
    return {
      id: `file_${file.name}`,
      name: file.name,
      title: file.title,
      description: file.summary,
      isActive: true,
      source: memoryVersions.length > 0 ? "memory" : "file",
      latestVersion: activeVersion.version,
      activeVersionId: activeVersion.id,
      versions,
      createdAt: new Date(0).toISOString()
    };
  });
}

async function getFilePromptTemplateWithMemoryVersions(name: string): Promise<PromptTemplateRecord> {
  const prompt = (await listFilePromptTemplates()).find((item) => item.name === name);
  if (!prompt) {
    throw new PromptAdminNotFoundError("Prompt 不存在");
  }
  return prompt;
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
      error instanceof PromptAdminInputError ||
      error instanceof PromptAdminNotFoundError ||
      error instanceof PromptAdminPermissionError
    ) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForPromptAdmin.promptAdminDbWarningLogged) {
      console.warn("[prompt-admin] Falling back because database access failed.", error);
      globalForPromptAdmin.promptAdminDbWarningLogged = true;
    }
    return null;
  }
}

async function requireAdminPermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new PromptAdminPermissionError("请先登录", 401);
  }
  if (!context.member.permissions.includes("admin:manage")) {
    throw new PromptAdminPermissionError("当前角色没有后台管理权限");
  }
}

function mapDatabasePromptVersion(version: PromptVersion): PromptVersionRecord {
  return {
    id: version.id,
    templateId: version.templateId,
    version: version.version,
    content: version.content,
    filePath: version.filePath,
    isActive: version.isActive,
    createdAt: version.createdAt.toISOString()
  };
}

function mapDatabaseGenerationRun(
  run: GenerationRun,
  usageLogs: ModelUsageLog[],
  users: User[],
  promptVersions: PromptVersion[],
  templates: PromptTemplate[]
): GenerationRunRecord {
  const usage = usageLogs.filter((log) => log.generationRunId === run.id).map(mapDatabaseUsageLog);
  const promptVersion = promptVersions.find((version) => version.id === run.promptVersionId) ?? null;
  const promptTemplate = promptVersion ? templates.find((template) => template.id === promptVersion.templateId) ?? null : null;
  return {
    id: run.id,
    userId: run.userId,
    userEmail: users.find((user) => user.id === run.userId)?.email ?? null,
    promptVersionId: run.promptVersionId,
    promptName: promptTemplate?.name ?? null,
    promptVersion: promptVersion?.version ?? null,
    model: run.model,
    inputJson: readJsonRecord(run.inputJson),
    outputJson: readJsonRecord(run.outputJson),
    status: normalizeJobStatus(run.status),
    errorMessage: run.errorMessage,
    usage,
    totalInputTokens: usage.reduce((sum, log) => sum + log.inputTokens, 0),
    totalOutputTokens: usage.reduce((sum, log) => sum + log.outputTokens, 0),
    totalCostCents: usage.reduce((sum, log) => sum + log.costCents, 0),
    createdAt: run.createdAt.toISOString()
  };
}

function mapDatabaseUsageLog(log: ModelUsageLog): ModelUsageLogRecord {
  return {
    id: log.id,
    generationRunId: log.generationRunId,
    inputTokens: log.inputTokens,
    outputTokens: log.outputTokens,
    costCents: log.costCents,
    model: log.model,
    createdAt: log.createdAt.toISOString()
  };
}

function summarizeGenerationRuns(runs: GenerationRunRecord[]): GenerationRunSummary {
  return {
    totalRuns: runs.length,
    succeededRuns: runs.filter((run) => run.status === "succeeded").length,
    failedRuns: runs.filter((run) => run.status === "failed").length,
    totalInputTokens: runs.reduce((sum, run) => sum + run.totalInputTokens, 0),
    totalOutputTokens: runs.reduce((sum, run) => sum + run.totalOutputTokens, 0),
    totalCostCents: runs.reduce((sum, run) => sum + run.totalCostCents, 0)
  };
}

function emptySummary(): GenerationRunSummary {
  return {
    totalRuns: 0,
    succeededRuns: 0,
    failedRuns: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCostCents: 0
  };
}

function validatePromptVersionInput(input: PromptVersionCreateInput): ValidPromptVersionInput {
  return {
    version: normalizeRequiredString(input.version, "Prompt 版本号"),
    content: normalizeRequiredString(input.content, "Prompt 内容"),
    isActive: input.isActive ?? true
  };
}

function normalizePromptName(value: string): string {
  const name = normalizeRequiredString(value, "Prompt 名称");
  if (!/^[a-z0-9-]+$/i.test(name)) {
    throw new PromptAdminInputError("Prompt 名称只能包含字母、数字和连字符");
  }
  return name;
}

function normalizeRequiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PromptAdminInputError(`${label}不能为空`);
  }
  return value.trim();
}

function normalizeLimit(value: unknown): number {
  const limit = Number(value);
  if (!Number.isFinite(limit)) {
    return 50;
  }
  return Math.min(Math.max(Math.floor(limit), 1), 100);
}

function normalizeJobStatus(value: string): JobStatus {
  return value === "queued" || value === "running" || value === "succeeded" || value === "failed" || value === "cancelled"
    ? value
    : "queued";
}

function extractPromptDescription(content: string): string {
  return (
    content
      .match(/##\s*用途\s*\n+([\s\S]*?)(?:\n##\s+|$)/i)?.[1]
      ?.split("\n")
      .map((line) => line.replace(/^[-*]\s*/, "").trim())
      .filter(Boolean)[0] ?? ""
  );
}

function promptTitleFromName(name: string): string {
  return name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function readJsonRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function getMemoryState(): PromptAdminMemoryState {
  if (!globalForPromptAdmin.promptAdminMemoryState) {
    globalForPromptAdmin.promptAdminMemoryState = {
      promptVersionsByName: {}
    };
  }
  return globalForPromptAdmin.promptAdminMemoryState;
}
