import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { CompetitorContent, CompetitorMetric, CompetitorReference, CompetitorStructureTag, Prisma } from "@prisma/client";
import { prisma } from "@content-growth/database";
import type { CompetitorReferenceInput, CompetitorReferenceRecord } from "@content-growth/types";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { getProduct, listProducts } from "@/features/products/product-repository";

export type CompetitorDataSource = "database" | "memory";

export interface CompetitorListResult {
  references: CompetitorReferenceRecord[];
  dataSource: CompetitorDataSource;
  warning?: string;
}

export interface CompetitorItemResult {
  reference: CompetitorReferenceRecord;
  dataSource: CompetitorDataSource;
  warning?: string;
}

export class CompetitorInputError extends Error {
  status = 400;
}

export class CompetitorNotFoundError extends Error {
  status = 404;
}

export class CompetitorPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

const MEMORY_WARNING = "数据库不可用，当前使用内存演示竞品数据；重启开发服务后新增内容会丢失。";

type CompetitorMemoryState = {
  references: CompetitorReferenceRecord[];
};

const globalForCompetitors = globalThis as unknown as {
  competitorMemoryState?: CompetitorMemoryState;
  competitorDbWarningLogged?: boolean;
};

export async function listCompetitorReferences(productId?: string): Promise<CompetitorListResult> {
  const normalizedProductId = normalizeOptionalString(productId);
  const databaseResult = await tryDatabase(() => listDatabaseCompetitors(normalizedProductId));
  if (databaseResult) {
    return { references: databaseResult, dataSource: "database" };
  }

  const currentProductIds = new Set((await listProducts()).products.map((product) => product.id));
  const references = getMemoryState().references
    .filter((reference) => currentProductIds.has(reference.productId))
    .filter((reference) => !normalizedProductId || reference.productId === normalizedProductId)
    .sort(sortByCreatedAtDesc);
  return { references, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function getCompetitorReference(id: string): Promise<CompetitorItemResult> {
  assertId(id);
  const databaseResult = await tryDatabase(() => getDatabaseCompetitor(id));
  if (databaseResult) {
    return { reference: databaseResult, dataSource: "database" };
  }

  const reference = getMemoryState().references.find((item) => item.id === id);
  if (!reference) {
    throw new CompetitorNotFoundError("竞品参考不存在");
  }

  return { reference, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function createCompetitorReference(input: CompetitorReferenceInput): Promise<CompetitorItemResult> {
  await requireCompetitorPermission("competitors:write");
  const payload = await validateCompetitorInput(input, "create");

  const databaseResult = await tryDatabase(() => createDatabaseCompetitor(payload));
  if (databaseResult) {
    return { reference: databaseResult, dataSource: "database" };
  }

  const product = await getProduct(payload.productId);
  const reference: CompetitorReferenceRecord = {
    id: `comp_${randomUUID()}`,
    productId: payload.productId,
    productName: product.product.name,
    platform: payload.platform ?? "",
    sourceUrl: payload.sourceUrl ?? "",
    notes: payload.notes ?? "",
    content: {
      title: payload.title ?? "",
      speech: payload.speech ?? "",
      subtitles: payload.subtitles ?? "",
      coverCopy: payload.coverCopy ?? ""
    },
    metric: {
      likes: payload.likes ?? null,
      comments: payload.comments ?? null,
      shares: payload.shares ?? null,
      notes: payload.metricNotes ?? ""
    },
    tags: payload.tags.map((tag) => ({
      id: `tag_${randomUUID()}`,
      type: tag.type,
      value: tag.value,
      confidence: tag.confidence ?? null
    })),
    createdAt: new Date().toISOString()
  };

  getMemoryState().references.unshift(reference);
  return { reference, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function upsertCapturedCompetitorReference(
  input: CompetitorReferenceInput,
  scope: { orgId: string }
): Promise<CompetitorItemResult> {
  const payload = await validateCompetitorInput(input, "create");
  const databaseResult = await tryDatabase(() => upsertDatabaseCapturedCompetitor(payload, scope.orgId));
  if (databaseResult) {
    return { reference: databaseResult, dataSource: "database" };
  }

  const product = await getProduct(payload.productId);
  const state = getMemoryState();
  const existingIndex = state.references.findIndex(
    (item) => item.productId === payload.productId && item.sourceUrl === payload.sourceUrl
  );
  const reference: CompetitorReferenceRecord = {
    id: existingIndex >= 0 ? state.references[existingIndex].id : `comp_${randomUUID()}`,
    productId: payload.productId,
    productName: product.product.name,
    platform: payload.platform ?? "douyin",
    sourceUrl: payload.sourceUrl ?? "",
    notes: payload.notes ?? "",
    content: {
      title: payload.title ?? "",
      speech: payload.speech ?? "",
      subtitles: payload.subtitles ?? "",
      coverCopy: payload.coverCopy ?? ""
    },
    metric: {
      likes: payload.likes ?? null,
      comments: payload.comments ?? null,
      shares: payload.shares ?? null,
      notes: payload.metricNotes ?? ""
    },
    tags: payload.tags.map((tag) => ({
      id: `tag_${randomUUID()}`,
      type: tag.type,
      value: tag.value,
      confidence: tag.confidence ?? null
    })),
    createdAt: existingIndex >= 0 ? state.references[existingIndex].createdAt : new Date().toISOString()
  };
  if (existingIndex >= 0) {
    state.references[existingIndex] = reference;
  } else {
    state.references.unshift(reference);
  }
  return { reference, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function updateCompetitorReference(id: string, input: CompetitorReferenceInput): Promise<CompetitorItemResult> {
  await requireCompetitorPermission("competitors:write");
  assertId(id);
  const payload = await validateCompetitorInput(input, "update");

  const databaseResult = await tryDatabase(() => updateDatabaseCompetitor(id, payload));
  if (databaseResult) {
    return { reference: databaseResult, dataSource: "database" };
  }

  const state = getMemoryState();
  const index = state.references.findIndex((item) => item.id === id);
  if (index === -1) {
    throw new CompetitorNotFoundError("竞品参考不存在");
  }

  const existing = state.references[index];
  const product = payload.productId ? await getProduct(payload.productId) : null;
  const updated: CompetitorReferenceRecord = {
    ...existing,
    productId: payload.productId || existing.productId,
    productName: product?.product.name ?? existing.productName,
    platform: payload.platform ?? existing.platform,
    sourceUrl: payload.sourceUrl ?? existing.sourceUrl,
    notes: payload.notes ?? existing.notes,
    content: {
      title: payload.title ?? existing.content.title,
      speech: payload.speech ?? existing.content.speech,
      subtitles: payload.subtitles ?? existing.content.subtitles,
      coverCopy: payload.coverCopy ?? existing.content.coverCopy
    },
    metric: {
      likes: payload.likes === undefined ? existing.metric.likes : payload.likes,
      comments: payload.comments === undefined ? existing.metric.comments : payload.comments,
      shares: payload.shares === undefined ? existing.metric.shares : payload.shares,
      notes: payload.metricNotes ?? existing.metric.notes
    },
    tags: payload.tags.length > 0 ? payload.tags.map((tag) => ({ id: `tag_${randomUUID()}`, ...tag })) : existing.tags
  };

  state.references[index] = updated;
  return { reference: updated, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function deleteCompetitorReference(id: string): Promise<{ deleted: true; dataSource: CompetitorDataSource; warning?: string }> {
  await requireCompetitorPermission("competitors:write");
  assertId(id);

  const databaseResult = await tryDatabase(async () => {
    await deleteDatabaseCompetitor(id);
    return true;
  });
  if (databaseResult) {
    return { deleted: true, dataSource: "database" };
  }

  const state = getMemoryState();
  const index = state.references.findIndex((item) => item.id === id);
  if (index === -1) {
    throw new CompetitorNotFoundError("竞品参考不存在");
  }
  state.references.splice(index, 1);
  return { deleted: true, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function replaceCompetitorReferenceTags(
  id: string,
  tags: CompetitorReferenceInput["tags"]
): Promise<CompetitorItemResult> {
  await requireCompetitorWritePermission();
  assertId(id);
  const normalizedTags = normalizeTags(tags);

  const databaseResult = await tryDatabase(async () => {
    await replaceDatabaseCompetitorTags(id, normalizedTags);
    return getDatabaseCompetitor(id);
  });
  if (databaseResult) {
    return { reference: databaseResult, dataSource: "database" };
  }

  const state = getMemoryState();
  const index = state.references.findIndex((item) => item.id === id);
  if (index === -1) {
    throw new CompetitorNotFoundError("绔炲搧鍙傝€冧笉瀛樺湪");
  }
  const existing = state.references[index];
  const updated: CompetitorReferenceRecord = {
    ...existing,
    tags: normalizedTags.map((tag) => ({
      id: `tag_${randomUUID()}`,
      type: tag.type,
      value: tag.value,
      confidence: tag.confidence
    }))
  };
  state.references[index] = updated;
  return { reference: updated, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function requireCompetitorWritePermission(): Promise<void> {
  await requireCompetitorPermission("competitors:write");
}

async function listDatabaseCompetitors(productId?: string): Promise<CompetitorReferenceRecord[]> {
  const productIds = await resolveCurrentProductIds();
  const scopedProductIds = productId ? productIds.filter((id) => id === productId) : productIds;
  if (scopedProductIds.length === 0) {
    return [];
  }

  const references = await prisma.competitorReference.findMany({
    where: { productId: { in: scopedProductIds } },
    orderBy: { createdAt: "desc" }
  });
  return hydrateDatabaseCompetitors(references);
}

async function getDatabaseCompetitor(id: string): Promise<CompetitorReferenceRecord> {
  const productIds = await resolveCurrentProductIds();
  const reference = await prisma.competitorReference.findFirst({
    where: { id, productId: { in: productIds } }
  });
  if (!reference) {
    throw new CompetitorNotFoundError("竞品参考不存在");
  }

  const [hydrated] = await hydrateDatabaseCompetitors([reference]);
  return hydrated;
}

async function replaceDatabaseCompetitorTags(id: string, tags: NormalizedCompetitorInput["tags"]): Promise<void> {
  const productIds = await resolveCurrentProductIds();
  const existing = await prisma.competitorReference.findFirst({
    where: { id, productId: { in: productIds } }
  });
  if (!existing) {
    throw new CompetitorNotFoundError("绔炲搧鍙傝€冧笉瀛樺湪");
  }

  await prisma.$transaction(async (tx) => {
    await tx.competitorStructureTag.deleteMany({ where: { referenceId: id } });
    if (tags.length > 0) {
      await tx.competitorStructureTag.createMany({
        data: tags.map((tag) => ({
          referenceId: id,
          type: tag.type,
          value: tag.value,
          confidence: tag.confidence
        }))
      });
    }
  });
}

async function createDatabaseCompetitor(input: NormalizedCompetitorInput): Promise<CompetitorReferenceRecord> {
  await assertProductInCurrentScope(input.productId);

  const reference = await prisma.$transaction(async (tx) => {
    const created = await tx.competitorReference.create({
      data: {
        productId: input.productId,
        platform: input.platform,
        sourceUrl: input.sourceUrl,
        notes: input.notes
      }
    });
    await replaceCompetitorChildren(tx, created.id, input);
    return created;
  });

  return getDatabaseCompetitor(reference.id);
}

async function upsertDatabaseCapturedCompetitor(
  input: NormalizedCompetitorInput,
  orgId: string
): Promise<CompetitorReferenceRecord> {
  const product = await prisma.product.findFirst({ where: { id: input.productId, orgId } });
  if (!product) {
    throw new CompetitorPermissionError("商品不属于当前账号");
  }
  const existing = input.sourceUrl
    ? await prisma.competitorReference.findFirst({
        where: { productId: input.productId, sourceUrl: input.sourceUrl }
      })
    : null;
  const reference = await prisma.$transaction(async (tx) => {
    const record = existing
      ? await tx.competitorReference.update({
          where: { id: existing.id },
          data: { platform: input.platform, notes: input.notes }
        })
      : await tx.competitorReference.create({
          data: {
            productId: input.productId,
            platform: input.platform,
            sourceUrl: input.sourceUrl,
            notes: input.notes
          }
        });
    await replaceCompetitorChildren(tx, record.id, input);
    return record;
  });
  const [hydrated] = await hydrateDatabaseCompetitors([reference]);
  return hydrated;
}

async function updateDatabaseCompetitor(id: string, input: NormalizedCompetitorInput): Promise<CompetitorReferenceRecord> {
  const productIds = await resolveCurrentProductIds();
  const existing = await prisma.competitorReference.findFirst({
    where: { id, productId: { in: productIds } }
  });
  if (!existing) {
    throw new CompetitorNotFoundError("竞品参考不存在");
  }
  if (input.productId) {
    await assertProductInCurrentScope(input.productId);
  }

  await prisma.$transaction(async (tx) => {
    await tx.competitorReference.update({
      where: { id },
      data: {
        productId: input.productId || undefined,
        platform: input.platform,
        sourceUrl: input.sourceUrl,
        notes: input.notes
      }
    });
    await replaceCompetitorChildren(tx, id, input);
  });

  return getDatabaseCompetitor(id);
}

async function deleteDatabaseCompetitor(id: string): Promise<void> {
  const productIds = await resolveCurrentProductIds();
  const existing = await prisma.competitorReference.findFirst({
    where: { id, productId: { in: productIds } }
  });
  if (!existing) {
    throw new CompetitorNotFoundError("竞品参考不存在");
  }

  await prisma.$transaction(async (tx) => {
    await tx.competitorContent.deleteMany({ where: { referenceId: id } });
    await tx.competitorMetric.deleteMany({ where: { referenceId: id } });
    await tx.competitorStructureTag.deleteMany({ where: { referenceId: id } });
    await tx.competitorReference.delete({ where: { id } });
  });
}

async function hydrateDatabaseCompetitors(references: CompetitorReference[]): Promise<CompetitorReferenceRecord[]> {
  if (references.length === 0) {
    return [];
  }

  const referenceIds = references.map((reference) => reference.id);
  const productIds = references.map((reference) => reference.productId);
  const [products, contents, metrics, tags] = await Promise.all([
    prisma.product.findMany({ where: { id: { in: productIds } } }),
    prisma.competitorContent.findMany({ where: { referenceId: { in: referenceIds } } }),
    prisma.competitorMetric.findMany({ where: { referenceId: { in: referenceIds } } }),
    prisma.competitorStructureTag.findMany({
      where: { referenceId: { in: referenceIds } },
      orderBy: { createdAt: "asc" }
    })
  ]);

  return references.map((reference) =>
    mapDatabaseReference(
      reference,
      products.find((product) => product.id === reference.productId)?.name ?? "未知商品",
      contents.find((content) => content.referenceId === reference.id),
      metrics.find((metric) => metric.referenceId === reference.id),
      tags.filter((tag) => tag.referenceId === reference.id)
    )
  );
}

async function replaceCompetitorChildren(
  tx: Prisma.TransactionClient,
  referenceId: string,
  input: NormalizedCompetitorInput
): Promise<void> {
  await tx.competitorContent.deleteMany({ where: { referenceId } });
  await tx.competitorMetric.deleteMany({ where: { referenceId } });
  await tx.competitorStructureTag.deleteMany({ where: { referenceId } });

  await tx.competitorContent.create({
    data: {
      referenceId,
      title: input.title,
      speech: input.speech,
      subtitles: input.subtitles,
      coverCopy: input.coverCopy
    }
  });
  await tx.competitorMetric.create({
    data: {
      referenceId,
      likes: input.likes,
      comments: input.comments,
      shares: input.shares,
      notes: input.metricNotes
    }
  });
  if (input.tags.length > 0) {
    await tx.competitorStructureTag.createMany({
      data: input.tags.map((tag) => ({
        referenceId,
        type: tag.type,
        value: tag.value,
        confidence: tag.confidence
      }))
    });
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
    if (error instanceof CompetitorInputError || error instanceof CompetitorNotFoundError || error instanceof CompetitorPermissionError) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForCompetitors.competitorDbWarningLogged) {
      console.warn("[competitors] Falling back to memory store because database access failed.", error);
      globalForCompetitors.competitorDbWarningLogged = true;
    }
    return null;
  }
}

async function resolveCurrentProductIds(): Promise<string[]> {
  const result = await listProducts();
  return result.products.map((product) => product.id);
}

async function assertProductInCurrentScope(productId: string): Promise<void> {
  const result = await listProducts();
  if (!result.products.some((product) => product.id === productId)) {
    throw new CompetitorInputError("请选择当前组织下的商品");
  }
}

async function requireCompetitorPermission(permission: "competitors:write"): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new CompetitorPermissionError("请先登录", 401);
  }
  if (!context.member.permissions.includes(permission)) {
    throw new CompetitorPermissionError("当前角色没有竞品写入权限");
  }
}

type NormalizedCompetitorInput = {
  productId: string;
  platform?: string;
  sourceUrl?: string;
  notes?: string;
  title?: string;
  speech?: string;
  subtitles?: string;
  coverCopy?: string;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  metricNotes?: string;
  tags: Array<{ type: string; value: string; confidence: number | null }>;
};

async function validateCompetitorInput(input: CompetitorReferenceInput, mode: "create" | "update"): Promise<NormalizedCompetitorInput> {
  const productId = normalizeOptionalString(input.productId);
  const platform = normalizeOptionalString(input.platform);
  const sourceUrl = normalizeOptionalString(input.sourceUrl);
  const notes = normalizeOptionalString(input.notes);
  const title = normalizeOptionalString(input.title);
  const speech = normalizeOptionalString(input.speech);
  const subtitles = normalizeOptionalString(input.subtitles);
  const coverCopy = normalizeOptionalString(input.coverCopy);
  const likes = normalizeOptionalInteger(input.likes, "点赞数");
  const comments = normalizeOptionalInteger(input.comments, "评论数");
  const shares = normalizeOptionalInteger(input.shares, "分享数");
  const metricNotes = normalizeOptionalString(input.metricNotes);
  const tags = normalizeTags(input.tags);

  if (mode === "create" && !productId) {
    throw new CompetitorInputError("请选择关联商品");
  }
  if (mode === "create" && !sourceUrl && !title && !speech && !subtitles && !coverCopy && !notes) {
    throw new CompetitorInputError("至少填写参考链接、标题、口播、字幕、封面文案或备注中的一项");
  }
  if (productId) {
    await assertProductInCurrentScope(productId);
  }

  return {
    productId: productId ?? "",
    platform,
    sourceUrl,
    notes,
    title,
    speech,
    subtitles,
    coverCopy,
    likes,
    comments,
    shares,
    metricNotes,
    tags
  };
}

function normalizeTags(tags: CompetitorReferenceInput["tags"]): NormalizedCompetitorInput["tags"] {
  if (tags === undefined) {
    return [];
  }
  if (!Array.isArray(tags)) {
    throw new CompetitorInputError("结构标签必须是数组");
  }
  return tags
    .map((tag) => ({
      type: normalizeOptionalString(tag.type) ?? "",
      value: normalizeOptionalString(tag.value) ?? "",
      confidence: normalizeOptionalConfidence(tag.confidence)
    }))
    .filter((tag) => tag.type && tag.value);
}

function normalizeOptionalInteger(value: unknown, label: string): number | null | undefined {
  if (value === undefined || value === null || value === "") {
    return value === null ? null : undefined;
  }
  const numberValue = Number(value);
  if (!Number.isInteger(numberValue) || numberValue < 0) {
    throw new CompetitorInputError(`${label}必须是非负整数`);
  }
  return numberValue;
}

function normalizeOptionalConfidence(value: unknown): number | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue) || numberValue < 0 || numberValue > 1) {
    throw new CompetitorInputError("标签置信度必须在 0 到 1 之间");
  }
  return numberValue;
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function assertId(id: string): void {
  if (!id || id.trim().length === 0) {
    throw new CompetitorInputError("竞品参考 ID 不能为空");
  }
}

function mapDatabaseReference(
  reference: CompetitorReference,
  productName: string,
  content: CompetitorContent | undefined,
  metric: CompetitorMetric | undefined,
  tags: CompetitorStructureTag[]
): CompetitorReferenceRecord {
  return {
    id: reference.id,
    productId: reference.productId,
    productName,
    platform: reference.platform ?? "",
    sourceUrl: reference.sourceUrl ?? "",
    notes: reference.notes ?? "",
    content: {
      title: content?.title ?? "",
      speech: content?.speech ?? "",
      subtitles: content?.subtitles ?? "",
      coverCopy: content?.coverCopy ?? ""
    },
    metric: {
      likes: metric?.likes ?? null,
      comments: metric?.comments ?? null,
      shares: metric?.shares ?? null,
      notes: metric?.notes ?? ""
    },
    tags: tags.map((tag) => ({
      id: tag.id,
      type: tag.type,
      value: tag.value,
      confidence: tag.confidence
    })),
    createdAt: reference.createdAt.toISOString()
  };
}

function getMemoryState(): CompetitorMemoryState {
  if (!globalForCompetitors.competitorMemoryState) {
    globalForCompetitors.competitorMemoryState = {
      references: []
    };
  }
  return globalForCompetitors.competitorMemoryState;
}

function sortByCreatedAtDesc(left: CompetitorReferenceRecord, right: CompetitorReferenceRecord): number {
  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}
