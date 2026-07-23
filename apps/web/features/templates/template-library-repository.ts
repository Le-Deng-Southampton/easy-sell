import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type {
  AudienceLibrary,
  BrandVoiceTemplate,
  CategoryTemplate,
  Prisma,
  ScenarioLibrary,
  SellingPointLibrary
} from "@prisma/client";
import { prisma } from "@content-growth/database";
import type {
  AudienceLibraryRecord,
  BrandVoiceTemplateRecord,
  CategoryTemplateRecord,
  ScenarioLibraryRecord,
  SellingPointLibraryRecord,
  TemplateLibraryMutationInput,
  TemplateLibraryOverview
} from "@content-growth/types";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { assertTemplateKind, normalizeJsonObject, parseStringList, type TemplateLibraryKind } from "./template-library-policy";

export type TemplateLibraryDataSource = "database" | "memory";

export interface TemplateLibraryOverviewResult {
  templates: TemplateLibraryOverview;
  dataSource: TemplateLibraryDataSource;
  warning?: string;
}

export interface TemplateLibraryItemResult {
  item:
    | CategoryTemplateRecord
    | SellingPointLibraryRecord
    | AudienceLibraryRecord
    | ScenarioLibraryRecord
    | BrandVoiceTemplateRecord;
  dataSource: TemplateLibraryDataSource;
  warning?: string;
}

export class TemplateLibraryInputError extends Error {
  status = 400;
}

export class TemplateLibraryNotFoundError extends Error {
  status = 404;
}

export class TemplateLibraryPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

const MEMORY_WARNING = "Database is unavailable. Template library changes are stored in memory for this dev session.";

type TemplateMemoryState = TemplateLibraryOverview;

const globalForTemplateLibrary = globalThis as unknown as {
  templateLibraryMemoryState?: TemplateMemoryState;
  templateLibraryDbWarningLogged?: boolean;
};

export async function getTemplateLibraryOverview(): Promise<TemplateLibraryOverviewResult> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new TemplateLibraryPermissionError("Please sign in before reading templates.", 401);
  }
  const databaseResult = await tryDatabase(() => getDatabaseTemplateLibraryOverview(context.organization.id));
  if (databaseResult) {
    return { templates: databaseResult, dataSource: "database" };
  }

  return {
    templates: getMemoryState(context.organization.id),
    dataSource: "memory",
    warning: MEMORY_WARNING
  };
}

export async function createTemplateLibraryItem(input: TemplateLibraryMutationInput): Promise<TemplateLibraryItemResult> {
  const context = await requireTemplateWritePermission();
  const kind = assertTemplateKind(String(input.kind ?? ""));
  const normalized = normalizeTemplateInput(kind, input, context.organization.id);

  const databaseResult = await tryDatabase(() => createDatabaseTemplateItem(kind, normalized));
  if (databaseResult) {
    return { item: databaseResult, dataSource: "database" };
  }

  const item = createMemoryTemplateItem(kind, normalized, context.organization.id);
  return { item, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function updateTemplateLibraryItem(
  kindValue: string,
  id: string,
  input: TemplateLibraryMutationInput
): Promise<TemplateLibraryItemResult> {
  const context = await requireTemplateWritePermission();
  const kind = assertTemplateKind(kindValue);
  const normalized = normalizeTemplateInput(kind, { ...input, kind }, context.organization.id, "update");

  const databaseResult = await tryDatabase(() => updateDatabaseTemplateItem(kind, id, normalized, context.organization.id));
  if (databaseResult) {
    return { item: databaseResult, dataSource: "database" };
  }

  const item = updateMemoryTemplateItem(kind, id, normalized, context.organization.id);
  return { item, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function deleteTemplateLibraryItem(
  kindValue: string,
  id: string
): Promise<{ deleted: true; dataSource: TemplateLibraryDataSource; warning?: string }> {
  const context = await requireTemplateWritePermission();
  const kind = assertTemplateKind(kindValue);

  const databaseResult = await tryDatabase(async () => {
    await deleteDatabaseTemplateItem(kind, id, context.organization.id);
    return true;
  });
  if (databaseResult) {
    return { deleted: true, dataSource: "database" };
  }

  deleteMemoryTemplateItem(kind, id, context.organization.id);
  return { deleted: true, dataSource: "memory", warning: MEMORY_WARNING };
}

type NormalizedTemplateInput = {
  category: string;
  type: string;
  label: string;
  name: string;
  content: Record<string, unknown>;
  rules: Record<string, unknown>;
  examples: string[];
  painPoints: string[];
  isActive: boolean;
  orgId: string;
};

async function getDatabaseTemplateLibraryOverview(orgId: string): Promise<TemplateLibraryOverview> {
  await ensureDefaultDatabaseTemplates(orgId);
  const [categoryTemplates, sellingPoints, audiences, scenarios, brandVoices] = await Promise.all([
    prisma.categoryTemplate.findMany({ orderBy: [{ category: "asc" }, { createdAt: "desc" }] }),
    prisma.sellingPointLibrary.findMany({ orderBy: [{ category: "asc" }, { createdAt: "desc" }] }),
    prisma.audienceLibrary.findMany({ orderBy: [{ category: "asc" }, { createdAt: "desc" }] }),
    prisma.scenarioLibrary.findMany({ orderBy: [{ category: "asc" }, { createdAt: "desc" }] }),
    prisma.brandVoiceTemplate.findMany({ where: { orgId }, orderBy: { createdAt: "desc" } })
  ]);

  return {
    categoryTemplates: categoryTemplates.map(mapCategoryTemplate),
    sellingPoints: sellingPoints.map(mapSellingPoint),
    audiences: audiences.map(mapAudience),
    scenarios: scenarios.map(mapScenario),
    brandVoices: brandVoices.map(mapBrandVoice)
  };
}

async function createDatabaseTemplateItem(kind: TemplateLibraryKind, input: NormalizedTemplateInput): Promise<TemplateLibraryItemResult["item"]> {
  switch (kind) {
    case "category":
      return mapCategoryTemplate(
        await prisma.categoryTemplate.create({
          data: { category: input.category, type: input.type, contentJson: toInputJson(input.content), isActive: input.isActive }
        })
      );
    case "selling-point":
      return mapSellingPoint(
        await prisma.sellingPointLibrary.create({
          data: { category: input.category, label: input.label, examplesJson: toInputJson(input.examples) }
        })
      );
    case "audience":
      return mapAudience(
        await prisma.audienceLibrary.create({
          data: { category: input.category, name: input.name, painPointsJson: toInputJson(input.painPoints) }
        })
      );
    case "scenario":
      return mapScenario(
        await prisma.scenarioLibrary.create({
          data: { category: input.category, name: input.name, examplesJson: toInputJson(input.examples) }
        })
      );
    case "brand-voice":
      return mapBrandVoice(
        await prisma.brandVoiceTemplate.create({
          data: { orgId: input.orgId, name: input.name, rulesJson: toInputJson(input.rules) }
        })
      );
  }
}

async function updateDatabaseTemplateItem(
  kind: TemplateLibraryKind,
  id: string,
  input: NormalizedTemplateInput,
  orgId: string
): Promise<TemplateLibraryItemResult["item"]> {
  switch (kind) {
    case "category":
      return mapCategoryTemplate(
        await prisma.categoryTemplate.update({
          where: { id },
          data: { category: input.category, type: input.type, contentJson: toInputJson(input.content), isActive: input.isActive }
        })
      );
    case "selling-point":
      return mapSellingPoint(
        await prisma.sellingPointLibrary.update({
          where: { id },
          data: { category: input.category, label: input.label, examplesJson: toInputJson(input.examples) }
        })
      );
    case "audience":
      return mapAudience(
        await prisma.audienceLibrary.update({
          where: { id },
          data: { category: input.category, name: input.name, painPointsJson: toInputJson(input.painPoints) }
        })
      );
    case "scenario":
      return mapScenario(
        await prisma.scenarioLibrary.update({
          where: { id },
          data: { category: input.category, name: input.name, examplesJson: toInputJson(input.examples) }
        })
      );
    case "brand-voice": {
      const existing = await prisma.brandVoiceTemplate.findFirst({ where: { id, orgId } });
      if (!existing) {
        throw new TemplateLibraryNotFoundError("Brand voice template not found.");
      }
      return mapBrandVoice(await prisma.brandVoiceTemplate.update({ where: { id }, data: { name: input.name, rulesJson: toInputJson(input.rules) } }));
    }
  }
}

async function deleteDatabaseTemplateItem(kind: TemplateLibraryKind, id: string, orgId: string): Promise<void> {
  switch (kind) {
    case "category":
      await prisma.categoryTemplate.delete({ where: { id } });
      return;
    case "selling-point":
      await prisma.sellingPointLibrary.delete({ where: { id } });
      return;
    case "audience":
      await prisma.audienceLibrary.delete({ where: { id } });
      return;
    case "scenario":
      await prisma.scenarioLibrary.delete({ where: { id } });
      return;
    case "brand-voice": {
      const existing = await prisma.brandVoiceTemplate.findFirst({ where: { id, orgId } });
      if (!existing) {
        throw new TemplateLibraryNotFoundError("Brand voice template not found.");
      }
      await prisma.brandVoiceTemplate.delete({ where: { id } });
    }
  }
}

async function ensureDefaultDatabaseTemplates(orgId: string): Promise<void> {
  const [categoryCount, brandVoiceCount] = await Promise.all([
    prisma.categoryTemplate.count(),
    prisma.brandVoiceTemplate.count({ where: { orgId } })
  ]);
  if (categoryCount === 0) {
    await prisma.$transaction([
      prisma.categoryTemplate.create({
        data: { category: "食品", type: "script_structure", contentJson: toInputJson({ hook: "场景痛点", proof: "配料和口感", riskNotes: ["避免功效夸大"] }) }
      }),
      prisma.sellingPointLibrary.create({
        data: { category: "食品", label: "真实口感", examplesJson: toInputJson(["开袋即食", "低负担配料", "办公室补给"]) }
      }),
      prisma.audienceLibrary.create({
        data: { category: "食品", name: "通勤上班族", painPointsJson: toInputJson(["没时间准备", "担心热量", "需要方便携带"]) }
      }),
      prisma.scenarioLibrary.create({
        data: { category: "食品", name: "办公室下午茶", examplesJson: toInputJson(["桌面开箱", "同事分享", "口感近景"]) }
      })
    ]);
  }
  if (brandVoiceCount === 0) {
    await prisma.brandVoiceTemplate.create({
      data: {
        orgId,
        name: "默认克制表达",
        rulesJson: toInputJson({ tone: "清楚、可信、不过度承诺", avoid: ["绝对化", "贬低竞品", "未经证实功效"] })
      }
    });
  }
}

async function requireTemplateWritePermission() {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new TemplateLibraryPermissionError("Please sign in before managing templates.", 401);
  }
  if (!context.member.permissions.includes("products:write") && !context.member.permissions.includes("admin:manage")) {
    throw new TemplateLibraryPermissionError("Current role cannot manage template library.");
  }
  return context;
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
      error instanceof TemplateLibraryInputError ||
      error instanceof TemplateLibraryNotFoundError ||
      error instanceof TemplateLibraryPermissionError
    ) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForTemplateLibrary.templateLibraryDbWarningLogged) {
      console.warn("[templates] Falling back to memory store because database access failed.", error);
      globalForTemplateLibrary.templateLibraryDbWarningLogged = true;
    }
    return null;
  }
}

function normalizeTemplateInput(
  kind: TemplateLibraryKind,
  input: TemplateLibraryMutationInput,
  orgId: string,
  mode: "create" | "update" = "create"
): NormalizedTemplateInput {
  const category = readString(input.category) || "通用";
  const type = readString(input.type) || "script_structure";
  const label = readString(input.label);
  const name = readString(input.name);
  const content = normalizeJsonObject(input.content, "content");
  const rules = normalizeJsonObject(input.rules, "rules");
  const examples = parseStringList(input.examples);
  const painPoints = parseStringList(input.painPoints);
  const isActive = input.isActive === undefined ? true : Boolean(input.isActive);

  if (kind === "selling-point" && !label) {
    throw new TemplateLibraryInputError("Selling point label cannot be empty.");
  }
  if ((kind === "audience" || kind === "scenario" || kind === "brand-voice") && !name) {
    throw new TemplateLibraryInputError("Template name cannot be empty.");
  }
  if (kind === "category" && mode === "create" && Object.keys(content).length === 0) {
    throw new TemplateLibraryInputError("Category template content cannot be empty.");
  }

  return { category, type, label, name, content, rules, examples, painPoints, isActive, orgId };
}

function createMemoryTemplateItem(kind: TemplateLibraryKind, input: NormalizedTemplateInput, orgId: string): TemplateLibraryItemResult["item"] {
  const state = getMemoryState(orgId);
  const createdAt = new Date().toISOString();
  switch (kind) {
    case "category": {
      const item: CategoryTemplateRecord = { id: `tpl_category_${randomUUID()}`, category: input.category, type: input.type, content: input.content, isActive: input.isActive, createdAt };
      state.categoryTemplates = [item, ...state.categoryTemplates];
      return item;
    }
    case "selling-point": {
      const item: SellingPointLibraryRecord = { id: `tpl_selling_${randomUUID()}`, category: input.category, label: input.label, examples: input.examples, createdAt };
      state.sellingPoints = [item, ...state.sellingPoints];
      return item;
    }
    case "audience": {
      const item: AudienceLibraryRecord = { id: `tpl_audience_${randomUUID()}`, category: input.category, name: input.name, painPoints: input.painPoints, createdAt };
      state.audiences = [item, ...state.audiences];
      return item;
    }
    case "scenario": {
      const item: ScenarioLibraryRecord = { id: `tpl_scenario_${randomUUID()}`, category: input.category, name: input.name, examples: input.examples, createdAt };
      state.scenarios = [item, ...state.scenarios];
      return item;
    }
    case "brand-voice": {
      const item: BrandVoiceTemplateRecord = { id: `tpl_voice_${randomUUID()}`, orgId, name: input.name, rules: input.rules, createdAt };
      state.brandVoices = [item, ...state.brandVoices];
      return item;
    }
  }
}

function updateMemoryTemplateItem(
  kind: TemplateLibraryKind,
  id: string,
  input: NormalizedTemplateInput,
  orgId: string
): TemplateLibraryItemResult["item"] {
  const state = getMemoryState(orgId);
  const current = findMemoryItem(state, kind, id);
  if (!current) {
    throw new TemplateLibraryNotFoundError("Template item not found.");
  }
  deleteMemoryTemplateItem(kind, id, orgId);
  return createMemoryTemplateItem(kind, input, orgId);
}

function deleteMemoryTemplateItem(kind: TemplateLibraryKind, id: string, orgId: string): void {
  const state = getMemoryState(orgId);
  const before = countMemoryItems(state);
  state.categoryTemplates = kind === "category" ? state.categoryTemplates.filter((item) => item.id !== id) : state.categoryTemplates;
  state.sellingPoints = kind === "selling-point" ? state.sellingPoints.filter((item) => item.id !== id) : state.sellingPoints;
  state.audiences = kind === "audience" ? state.audiences.filter((item) => item.id !== id) : state.audiences;
  state.scenarios = kind === "scenario" ? state.scenarios.filter((item) => item.id !== id) : state.scenarios;
  state.brandVoices = kind === "brand-voice" ? state.brandVoices.filter((item) => item.id !== id) : state.brandVoices;
  if (countMemoryItems(state) === before) {
    throw new TemplateLibraryNotFoundError("Template item not found.");
  }
}

function findMemoryItem(state: TemplateMemoryState, kind: TemplateLibraryKind, id: string): TemplateLibraryItemResult["item"] | undefined {
  switch (kind) {
    case "category":
      return state.categoryTemplates.find((item) => item.id === id);
    case "selling-point":
      return state.sellingPoints.find((item) => item.id === id);
    case "audience":
      return state.audiences.find((item) => item.id === id);
    case "scenario":
      return state.scenarios.find((item) => item.id === id);
    case "brand-voice":
      return state.brandVoices.find((item) => item.id === id);
  }
}

function countMemoryItems(state: TemplateMemoryState): number {
  return state.categoryTemplates.length + state.sellingPoints.length + state.audiences.length + state.scenarios.length + state.brandVoices.length;
}

function getMemoryState(orgId: string): TemplateMemoryState {
  if (!globalForTemplateLibrary.templateLibraryMemoryState) {
    globalForTemplateLibrary.templateLibraryMemoryState = {
      categoryTemplates: [
        {
          id: "tpl_category_food",
          category: "食品",
          type: "script_structure",
          content: { hook: "场景痛点", proof: "配料和口感", riskNotes: ["避免功效夸大"] },
          isActive: true,
          createdAt: new Date(0).toISOString()
        }
      ],
      sellingPoints: [
        { id: "tpl_selling_food", category: "食品", label: "真实口感", examples: ["开袋即食", "低负担配料", "办公室补给"], createdAt: new Date(0).toISOString() }
      ],
      audiences: [
        { id: "tpl_audience_worker", category: "食品", name: "通勤上班族", painPoints: ["没时间准备", "担心热量", "需要方便携带"], createdAt: new Date(0).toISOString() }
      ],
      scenarios: [
        { id: "tpl_scenario_office", category: "食品", name: "办公室下午茶", examples: ["桌面开箱", "同事分享", "口感近景"], createdAt: new Date(0).toISOString() }
      ],
      brandVoices: [
        {
          id: `tpl_voice_${orgId}`,
          orgId,
          name: "默认克制表达",
          rules: { tone: "清楚、可信、不过度承诺", avoid: ["绝对化", "贬低竞品", "未经证实功效"] },
          createdAt: new Date(0).toISOString()
        }
      ]
    };
  }
  return globalForTemplateLibrary.templateLibraryMemoryState;
}

function mapCategoryTemplate(row: CategoryTemplate): CategoryTemplateRecord {
  return {
    id: row.id,
    category: row.category,
    type: row.type,
    content: readJsonObject(row.contentJson),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString()
  };
}

function mapSellingPoint(row: SellingPointLibrary): SellingPointLibraryRecord {
  return {
    id: row.id,
    category: row.category,
    label: row.label,
    examples: parseStringList(row.examplesJson),
    createdAt: row.createdAt.toISOString()
  };
}

function mapAudience(row: AudienceLibrary): AudienceLibraryRecord {
  return {
    id: row.id,
    category: row.category,
    name: row.name,
    painPoints: parseStringList(row.painPointsJson),
    createdAt: row.createdAt.toISOString()
  };
}

function mapScenario(row: ScenarioLibrary): ScenarioLibraryRecord {
  return {
    id: row.id,
    category: row.category,
    name: row.name,
    examples: parseStringList(row.examplesJson),
    createdAt: row.createdAt.toISOString()
  };
}

function mapBrandVoice(row: BrandVoiceTemplate): BrandVoiceTemplateRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    name: row.name,
    rules: readJsonObject(row.rulesJson),
    createdAt: row.createdAt.toISOString()
  };
}

function readJsonObject(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
