import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { AssetPackage as DbAssetPackage, AssetPackageItem, ExportJob, Prisma } from "@prisma/client";
import { prisma } from "@content-growth/database";
import { createStorageAdapter } from "@content-growth/storage";
import type {
  AssetPackageCreateInput,
  AssetPackageItemRecord,
  AssetPackageItemType,
  AssetPackageRecord,
  ExportJobRecord,
  JobStatus,
  ProductAnalysisRecord,
  ProductDetail,
  ScriptComplianceCheckRecord,
  ScriptProductionAssetsRecord,
  VideoScriptRecord
} from "@content-growth/types";
import { getLatestProductAnalysis } from "@/features/analysis/analysis-repository";
import { requireCurrentAuthContext } from "@/features/auth/auth-repository";
import { consumeQuota } from "@/features/billing/billing-repository";
import { getProduct, listProducts } from "@/features/products/product-repository";
import { getScriptComplianceCheck } from "@/features/compliance/script-compliance-repository";
import { getScriptProductionAssets } from "@/features/scripts/script-assets-repository";
import { getVideoScript, ScriptInputError, ScriptNotFoundError, ScriptPermissionError } from "@/features/scripts/script-repository";

export type PackageDataSource = "database" | "memory";

export interface PackageListResult {
  packages: AssetPackageRecord[];
  dataSource: PackageDataSource;
  warning?: string;
}

export interface PackageItemResult {
  package: AssetPackageRecord;
  dataSource: PackageDataSource;
  warning?: string;
}

export interface PackageExportResult {
  package: AssetPackageRecord;
  exportJob: ExportJobRecord;
  dataSource: PackageDataSource;
  warning?: string;
}

export class PackageInputError extends Error {
  status = 400;
}

export class PackageNotFoundError extends Error {
  status = 404;
}

export class PackagePermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

const MEMORY_WARNING = "数据库不可用，当前使用内存演示素材包；重启开发服务后新增内容会丢失。";

type PackageMemoryState = {
  packages: AssetPackageRecord[];
};

const globalForPackages = globalThis as unknown as {
  packageMemoryState?: PackageMemoryState;
  packageDbWarningLogged?: boolean;
};

export async function listAssetPackages(): Promise<PackageListResult> {
  const databaseResult = await tryDatabase(() => listDatabasePackages());
  if (databaseResult) {
    return { packages: databaseResult, dataSource: "database" };
  }

  const productIds = new Set((await listProducts()).products.map((product) => product.id));
  const packages = getMemoryState().packages
    .filter((assetPackage) => productIds.has(assetPackage.productId))
    .sort(sortByCreatedAtDesc);
  return { packages, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function getAssetPackage(packageId: string): Promise<PackageItemResult> {
  const normalizedPackageId = normalizeOptionalString(packageId);
  if (!normalizedPackageId) {
    throw new PackageInputError("素材包 ID 不能为空");
  }

  const databaseResult = await tryDatabase(() => getDatabasePackage(normalizedPackageId));
  if (databaseResult) {
    return { package: databaseResult, dataSource: "database" };
  }

  const productIds = new Set((await listProducts()).products.map((product) => product.id));
  const assetPackage = getMemoryState().packages.find((item) => item.id === normalizedPackageId && productIds.has(item.productId));
  if (!assetPackage) {
    throw new PackageNotFoundError("素材包不存在");
  }
  return { package: assetPackage, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function createAssetPackage(input: AssetPackageCreateInput): Promise<PackageItemResult> {
  await requirePackagePermission();
  const scriptId = normalizeOptionalString(input.scriptId);
  if (!scriptId) {
    throw new PackageInputError("请选择要打包的脚本");
  }

  const snapshot = await buildPackageSnapshot(scriptId, normalizeOptionalString(input.name));
  const databaseResult = await tryDatabase(() => persistDatabasePackage(snapshot));
  if (databaseResult) {
    return { package: databaseResult, dataSource: "database" };
  }

  const now = new Date().toISOString();
  const packageId = `pkg_${randomUUID()}`;
  const assetPackage: AssetPackageRecord = {
    id: packageId,
    productId: snapshot.product.id,
    productName: snapshot.product.name,
    scriptId: snapshot.script.id,
    scriptTitle: snapshot.script.title,
    name: snapshot.name,
    status: "ready",
    itemCount: snapshot.items.length,
    items: snapshot.items.map((item) => ({
      id: `pkg_item_${randomUUID()}`,
      packageId,
      type: item.type,
      title: item.title,
      content: item.content,
      createdAt: now
    })),
    exports: [],
    createdAt: now
  };
  getMemoryState().packages = [assetPackage, ...getMemoryState().packages];
  return { package: assetPackage, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function exportAssetPackage(packageId: string): Promise<PackageExportResult> {
  await requirePackagePermission();
  const normalizedPackageId = normalizeOptionalString(packageId);
  if (!normalizedPackageId) {
    throw new PackageInputError("素材包 ID 不能为空");
  }

  const existingPackage = await getAssetPackage(normalizedPackageId);
  await consumeQuota("package_export", { refId: existingPackage.package.id });

  const databaseResult = await tryDatabase(() => exportDatabasePackage(normalizedPackageId));
  if (databaseResult) {
    return { ...databaseResult, dataSource: "database" };
  }

  const state = getMemoryState();
  const productIds = new Set((await listProducts()).products.map((product) => product.id));
  const packageIndex = state.packages.findIndex((item) => item.id === normalizedPackageId && productIds.has(item.productId));
  if (packageIndex === -1) {
    throw new PackageNotFoundError("素材包不存在");
  }

  const assetPackage = state.packages[packageIndex];
  const now = new Date().toISOString();
  const exportJobId = `export_${randomUUID()}`;
  const stored = await createStorageAdapter().put(
    buildExportKey(assetPackage.id, exportJobId),
    Buffer.from(buildPackageMarkdown(assetPackage), "utf8")
  );
  const exportJob: ExportJobRecord = {
    id: exportJobId,
    packageId: assetPackage.id,
    status: "succeeded",
    format: "markdown",
    fileUrl: stored.url,
    error: null,
    createdAt: now
  };
  const updatedPackage: AssetPackageRecord = {
    ...assetPackage,
    status: "exported",
    exports: [exportJob, ...assetPackage.exports]
  };
  state.packages[packageIndex] = updatedPackage;
  return {
    package: updatedPackage,
    exportJob,
    dataSource: "memory",
    warning: MEMORY_WARNING
  };
}

type PackageSnapshot = {
  name: string;
  product: ProductDetail;
  script: VideoScriptRecord;
  items: Array<{
    type: AssetPackageItemType;
    title: string;
    content: Record<string, unknown>;
  }>;
};

async function buildPackageSnapshot(scriptId: string, name?: string): Promise<PackageSnapshot> {
  const script = (await getVideoScript(scriptId)).script;
  const [productResult, analysisResult, assetsResult, complianceResult] = await Promise.all([
    getProduct(script.productId),
    getLatestProductAnalysis(script.productId),
    getScriptProductionAssets(script.id),
    getScriptComplianceCheck(script.id)
  ]);

  const product = productResult.product;
  const items = buildPackageItems({
    product,
    analysis: analysisResult.analysis,
    script,
    assets: assetsResult.assets,
    compliance: complianceResult.check
  });

  return {
    name: name ?? `${product.name} ${script.durationSeconds}s 交付素材包`,
    product,
    script,
    items
  };
}

function buildPackageItems(input: {
  product: ProductDetail;
  analysis: ProductAnalysisRecord | null;
  script: VideoScriptRecord;
  assets: ScriptProductionAssetsRecord | null;
  compliance: ScriptComplianceCheckRecord | null;
}): PackageSnapshot["items"] {
  const items: PackageSnapshot["items"] = [
    {
      type: "product",
      title: "商品档案",
      content: input.product as unknown as Record<string, unknown>
    },
    {
      type: "script",
      title: "短视频脚本",
      content: input.script as unknown as Record<string, unknown>
    }
  ];

  if (input.analysis) {
    items.splice(1, 0, {
      type: "analysis",
      title: "商品分析与内容角度",
      content: input.analysis as unknown as Record<string, unknown>
    });
  }

  if (input.assets) {
    items.push(
      {
        type: "shot_plan",
        title: "分镜方案",
        content: { shots: input.assets.shots }
      },
      {
        type: "subtitles",
        title: "字幕块",
        content: { subtitles: input.assets.subtitles }
      },
      {
        type: "cover_copies",
        title: "封面文案",
        content: { coverCopies: input.assets.coverCopies }
      },
      {
        type: "shooting_checklist",
        title: "拍摄清单",
        content: { shootingChecklist: input.assets.shootingChecklist }
      }
    );
  }

  if (input.compliance) {
    items.push({
      type: "compliance",
      title: "合规与相似度检查",
      content: input.compliance as unknown as Record<string, unknown>
    });
  }

  return items;
}

async function listDatabasePackages(): Promise<AssetPackageRecord[]> {
  const productIds = (await listProducts()).products.map((product) => product.id);
  if (productIds.length === 0) {
    return [];
  }

  const packages = await prisma.assetPackage.findMany({
    where: { productId: { in: productIds } },
    orderBy: { createdAt: "desc" }
  });
  return hydrateDatabasePackages(packages);
}

async function getDatabasePackage(packageId: string): Promise<AssetPackageRecord> {
  const productIds = (await listProducts()).products.map((product) => product.id);
  const assetPackage = await prisma.assetPackage.findFirst({
    where: { id: packageId, productId: { in: productIds } }
  });
  if (!assetPackage) {
    throw new PackageNotFoundError("素材包不存在");
  }

  const [hydrated] = await hydrateDatabasePackages([assetPackage]);
  if (!hydrated) {
    throw new PackageNotFoundError("素材包不存在");
  }
  return hydrated;
}

async function persistDatabasePackage(snapshot: PackageSnapshot): Promise<AssetPackageRecord> {
  const created = await prisma.$transaction(async (tx) => {
    const assetPackage = await tx.assetPackage.create({
      data: {
        productId: snapshot.product.id,
        scriptId: snapshot.script.id,
        name: snapshot.name,
        status: "ready"
      }
    });

    if (snapshot.items.length > 0) {
      await tx.assetPackageItem.createMany({
        data: snapshot.items.map((item) => ({
          packageId: assetPackage.id,
          type: item.type,
          contentJson: toInputJson({
            title: item.title,
            content: item.content
          })
        }))
      });
    }

    return assetPackage;
  });

  return getDatabasePackage(created.id);
}

async function exportDatabasePackage(packageId: string): Promise<Omit<PackageExportResult, "dataSource" | "warning">> {
  const assetPackage = await getDatabasePackage(packageId);
  const job = await prisma.exportJob.create({
    data: {
      packageId: assetPackage.id,
      status: "running"
    }
  });

  try {
    const stored = await createStorageAdapter().put(
      buildExportKey(assetPackage.id, job.id),
      Buffer.from(buildPackageMarkdown(assetPackage), "utf8")
    );
    const [updatedJob, updatedPackage] = await prisma.$transaction([
      prisma.exportJob.update({
        where: { id: job.id },
        data: {
          status: "succeeded",
          fileUrl: stored.url,
          error: null
        }
      }),
      prisma.assetPackage.update({
        where: { id: assetPackage.id },
        data: { status: "exported" }
      })
    ]);

    const hydrated = await getDatabasePackage(updatedPackage.id);
    return {
      package: hydrated,
      exportJob: mapDatabaseExportJob(updatedJob)
    };
  } catch (error) {
    await prisma.exportJob.update({
      where: { id: job.id },
      data: {
        status: "failed",
        error: error instanceof Error ? error.message : "导出失败"
      }
    });
    throw error;
  }
}

async function hydrateDatabasePackages(packages: DbAssetPackage[]): Promise<AssetPackageRecord[]> {
  if (packages.length === 0) {
    return [];
  }

  const packageIds = packages.map((assetPackage) => assetPackage.id);
  const productIds = packages.map((assetPackage) => assetPackage.productId);
  const scriptIds = packages.map((assetPackage) => assetPackage.scriptId).filter((id): id is string => Boolean(id));
  const [products, scripts, items, exportJobs] = await Promise.all([
    prisma.product.findMany({ where: { id: { in: productIds } } }),
    scriptIds.length > 0 ? prisma.videoScript.findMany({ where: { id: { in: scriptIds } } }) : Promise.resolve([]),
    prisma.assetPackageItem.findMany({
      where: { packageId: { in: packageIds } },
      orderBy: { createdAt: "asc" }
    }),
    prisma.exportJob.findMany({
      where: { packageId: { in: packageIds } },
      orderBy: { createdAt: "desc" }
    })
  ]);

  return packages.map((assetPackage) => {
    const packageItems = items.filter((item) => item.packageId === assetPackage.id).map(mapDatabasePackageItem);
    const packageExports = exportJobs.filter((job) => job.packageId === assetPackage.id).map(mapDatabaseExportJob);
    return {
      id: assetPackage.id,
      productId: assetPackage.productId,
      productName: products.find((product) => product.id === assetPackage.productId)?.name ?? "未知商品",
      scriptId: assetPackage.scriptId,
      scriptTitle: scripts.find((script) => script.id === assetPackage.scriptId)?.title ?? null,
      name: assetPackage.name,
      status: normalizePackageStatus(assetPackage.status),
      itemCount: packageItems.length,
      items: packageItems,
      exports: packageExports,
      createdAt: assetPackage.createdAt.toISOString()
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
      error instanceof PackageInputError ||
      error instanceof PackageNotFoundError ||
      error instanceof PackagePermissionError ||
      error instanceof ScriptInputError ||
      error instanceof ScriptNotFoundError ||
      error instanceof ScriptPermissionError
    ) {
      throw error;
    }
    assertMemoryFallbackAllowed(error);
    if (!globalForPackages.packageDbWarningLogged) {
      console.warn("[packages] Falling back to memory store because database access failed.", error);
      globalForPackages.packageDbWarningLogged = true;
    }
    return null;
  }
}

async function requirePackagePermission(): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new PackagePermissionError("请先登录", 401);
  }
  if (!context.member.permissions.includes("generation:write")) {
    throw new PackagePermissionError("当前角色没有素材包生成和导出权限");
  }
}

function mapDatabasePackageItem(item: AssetPackageItem): AssetPackageItemRecord {
  const payload = readJsonRecord(item.contentJson);
  return {
    id: item.id,
    packageId: item.packageId,
    type: normalizePackageItemType(item.type),
    title: typeof payload.title === "string" ? payload.title : item.type,
    content: readJsonRecord(payload.content),
    createdAt: item.createdAt.toISOString()
  };
}

function mapDatabaseExportJob(job: ExportJob): ExportJobRecord {
  return {
    id: job.id,
    packageId: job.packageId,
    status: normalizeJobStatus(job.status),
    format: "markdown",
    fileUrl: job.fileUrl,
    error: job.error,
    createdAt: job.createdAt.toISOString()
  };
}

function buildPackageMarkdown(assetPackage: AssetPackageRecord): string {
  const lines = [
    `# ${assetPackage.name}`,
    "",
    `- 商品：${assetPackage.productName}`,
    `- 脚本：${assetPackage.scriptTitle ?? assetPackage.scriptId ?? "-"}`,
    `- 创建时间：${assetPackage.createdAt}`,
    `- 素材项：${assetPackage.itemCount}`,
    ""
  ];

  for (const item of assetPackage.items) {
    lines.push(`## ${item.title}`, "", renderItemMarkdown(item), "");
  }

  return `${lines.join("\n").trim()}\n`;
}

function renderItemMarkdown(item: AssetPackageItemRecord): string {
  switch (item.type) {
    case "product":
      return renderProductItem(item.content);
    case "analysis":
      return renderAnalysisItem(item.content);
    case "script":
      return renderScriptItem(item.content);
    case "shot_plan":
      return renderShotPlanItem(item.content);
    case "subtitles":
      return renderArraySection(item.content.subtitles, (subtitle) => {
        const record = readJsonRecord(subtitle);
        return `- [${record.startTime ?? 0}s-${record.endTime ?? 0}s] ${record.text ?? ""}`;
      });
    case "cover_copies":
      return renderArraySection(item.content.coverCopies, (cover) => {
        const record = readJsonRecord(cover);
        return `- ${record.text ?? ""}${record.style ? `（${record.style}）` : ""}`;
      });
    case "shooting_checklist":
      return renderArraySection(item.content.shootingChecklist, (value) => `- ${String(value)}`);
    case "compliance":
      return renderComplianceItem(item.content);
    default:
      return `\`\`\`json\n${JSON.stringify(item.content, null, 2)}\n\`\`\``;
  }
}

function renderProductItem(content: Record<string, unknown>): string {
  return [
    `- 名称：${content.name ?? ""}`,
    `- 类目：${content.category ?? ""}`,
    `- 价格：${content.price ?? ""}`,
    `- 人群：${content.audience ?? ""}`,
    `- 场景：${content.scenario ?? ""}`,
    `- 品牌语气：${content.brandTone ?? ""}`
  ].join("\n");
}

function renderAnalysisItem(content: Record<string, unknown>): string {
  return [
    renderArraySection(content.advantages, (value) => `- 优势：${String(value)}`),
    renderArraySection(content.buyingReasons, (value) => `- 购买理由：${String(value)}`),
    renderArraySection(content.customerConcerns, (value) => `- 用户顾虑：${String(value)}`),
    renderArraySection(content.angles, (value) => {
      const angle = readJsonRecord(value);
      return `- 角度：${angle.title ?? ""}；理由：${angle.reason ?? ""}`;
    })
  ]
    .filter(Boolean)
    .join("\n");
}

function renderScriptItem(content: Record<string, unknown>): string {
  const sections = Array.isArray(content.sections)
    ? content.sections
        .map((section, index) => {
          const record = readJsonRecord(section);
          return `${index + 1}. ${record.name ?? "段落"}\n   - 口播：${record.voiceover ?? ""}\n   - 画面：${record.visualHint ?? ""}`;
        })
        .join("\n")
    : "";
  return [`### ${content.title ?? "脚本"}`, "", `开场：${content.hook ?? ""}`, "", sections, "", `结尾：${content.cta ?? ""}`]
    .filter((line) => line !== "")
    .join("\n");
}

function renderShotPlanItem(content: Record<string, unknown>): string {
  return renderArraySection(content.shots, (shot) => {
    const record = readJsonRecord(shot);
    return [
      `- ${record.index ?? ""}. ${record.duration ?? ""}`,
      `  - 画面：${record.visual ?? ""}`,
      `  - 动作：${record.action ?? ""}`,
      `  - 口播：${record.voiceover ?? ""}`
    ].join("\n");
  });
}

function renderComplianceItem(content: Record<string, unknown>): string {
  const findings = Array.isArray(content.findings) ? content.findings : [];
  return [
    `- 状态：${content.status ?? ""}`,
    `- 最高相似度：${content.maxSimilarityScore ?? 0}%`,
    findings.length > 0
      ? renderArraySection(findings, (finding) => {
          const record = readJsonRecord(finding);
          return `- ${record.severity ?? ""} / ${record.riskType ?? ""}：${record.matchedText ?? ""}；建议：${record.suggestion ?? ""}`;
        })
      : "- 未命中内置合规风险"
  ].join("\n");
}

function renderArraySection(value: unknown, render: (item: unknown) => string): string {
  return Array.isArray(value) && value.length > 0 ? value.map(render).join("\n") : "";
}

function buildExportKey(packageId: string, exportJobId: string): string {
  return `exports/packages/${sanitizePathSegment(packageId)}/${sanitizePathSegment(exportJobId)}.md`;
}

function sanitizePathSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "-");
}

function normalizePackageItemType(value: string): AssetPackageItemType {
  const allowed: AssetPackageItemType[] = [
    "product",
    "analysis",
    "script",
    "shot_plan",
    "subtitles",
    "cover_copies",
    "shooting_checklist",
    "compliance"
  ];
  return allowed.includes(value as AssetPackageItemType) ? (value as AssetPackageItemType) : "script";
}

function normalizePackageStatus(value: string): AssetPackageRecord["status"] {
  return value === "draft" || value === "ready" || value === "exporting" || value === "exported" || value === "failed"
    ? value
    : "ready";
}

function normalizeJobStatus(value: string): JobStatus {
  return value === "queued" || value === "running" || value === "succeeded" || value === "failed" || value === "cancelled"
    ? value
    : "queued";
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readJsonRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function toInputJson(value: Record<string, unknown>): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function getMemoryState(): PackageMemoryState {
  if (!globalForPackages.packageMemoryState) {
    globalForPackages.packageMemoryState = {
      packages: []
    };
  }
  return globalForPackages.packageMemoryState;
}

function sortByCreatedAtDesc(left: AssetPackageRecord, right: AssetPackageRecord): number {
  return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}
