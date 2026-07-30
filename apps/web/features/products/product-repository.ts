import { randomUUID } from "node:crypto";
import { assertMemoryFallbackAllowed } from "@/features/system/database-fallback";
import type { Prisma, Product, ProductAudience, ProductImage, ProductMedia, ProductScenario, ProductSellingPoint } from "@prisma/client";
import { prisma } from "@content-growth/database";
import { createStorageAdapter } from "@content-growth/storage";
import type {
  ProductAudienceInput,
  ProductDetail,
  ProductImageRecord,
  ProductMediaKind,
  ProductMediaRecord,
  ProductMutationInput,
  ProductScenarioInput,
  ProductSellingPointInput,
  ProductStatus
} from "@content-growth/types";
import { demoProducts } from "@/features/admin/mock-data";
import { getCurrentAuthContext, requireCurrentAuthContext } from "@/features/auth/auth-repository";

export type ProductDataSource = "database" | "memory";

export interface ProductListResult {
  products: ProductDetail[];
  dataSource: ProductDataSource;
  warning?: string;
}

export interface ProductItemResult {
  product: ProductDetail;
  dataSource: ProductDataSource;
  warning?: string;
}

export interface ProductImageResult {
  image: ProductImageRecord;
  product: ProductDetail;
  dataSource: ProductDataSource;
  warning?: string;
}

export interface ProductMediaResult {
  media: ProductMediaRecord;
  product: ProductDetail;
  dataSource: ProductDataSource;
  warning?: string;
}

export class ProductInputError extends Error {
  status = 400;
}

export class ProductNotFoundError extends Error {
  status = 404;
}

export class ProductPermissionError extends Error {
  constructor(
    message: string,
    public status = 403
  ) {
    super(message);
  }
}

const MEMORY_WARNING = "数据库不可用，当前使用内存演示数据；重启开发服务后新增内容会丢失。";
const DEMO_USER_EMAIL = "demo@example.com";
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);

type ProductMemoryState = {
  products: ProductDetail[];
};

const globalForProducts = globalThis as unknown as {
  productMemoryState?: ProductMemoryState;
  productDbWarningLogged?: boolean;
};

export async function listProducts(): Promise<ProductListResult> {
  const databaseResult = await tryDatabase(() => listDatabaseProducts());
  if (databaseResult) {
    return { products: databaseResult, dataSource: "database" };
  }

  return {
    products: [...getMemoryState().products].sort(sortByUpdatedAtDesc),
    dataSource: "memory",
    warning: MEMORY_WARNING
  };
}

export async function getProduct(id: string): Promise<ProductItemResult> {
  assertId(id);

  const databaseResult = await tryDatabase(() => getDatabaseProduct(id));
  if (databaseResult) {
    return { product: databaseResult, dataSource: "database" };
  }

  const product = getMemoryState().products.find((item) => item.id === id);
  if (!product) {
    throw new ProductNotFoundError("商品不存在");
  }

  return { product, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function createProduct(input: ProductMutationInput): Promise<ProductItemResult> {
  await requireProductPermission("products:write");
  const payload = validateProductInput(input, "create");
  const databaseResult = await tryDatabase(() => createDatabaseProduct(payload));
  if (databaseResult) {
    return { product: databaseResult, dataSource: "database" };
  }

  const now = new Date().toISOString();
  const product: ProductDetail = {
    id: `prod_${randomUUID()}`,
    name: payload.name,
    category: payload.category,
    price: payload.price ?? "",
    brandTone: payload.brandTone ?? "",
    images: [],
    media: [],
    audience: formatAudienceSummary(payload.audiences),
    scenario: formatScenarioSummary(payload.scenarios),
    status: payload.status ?? "ready",
    sellingPoints: payload.sellingPoints.map((point) => ({
      id: `sp_${randomUUID()}`,
      title: point.title,
      description: point.description ?? ""
    })),
    audiences: payload.audiences.map((audience) => ({
      id: `aud_${randomUUID()}`,
      name: audience.name,
      painPoints: audience.painPoints ?? []
    })),
    scenarios: payload.scenarios.map((scenario) => ({
      id: `scene_${randomUUID()}`,
      name: scenario.name,
      description: scenario.description ?? ""
    })),
    createdAt: now,
    updatedAt: now
  };

  getMemoryState().products.unshift(product);
  return { product, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function updateProduct(id: string, input: ProductMutationInput): Promise<ProductItemResult> {
  await requireProductPermission("products:write");
  assertId(id);
  const payload = validateProductInput(input, "update");
  const databaseResult = await tryDatabase(() => updateDatabaseProduct(id, payload));
  if (databaseResult) {
    return { product: databaseResult, dataSource: "database" };
  }

  const state = getMemoryState();
  const index = state.products.findIndex((item) => item.id === id);
  if (index === -1) {
    throw new ProductNotFoundError("商品不存在");
  }

  const existing = state.products[index];
  const sellingPoints =
    payload.sellingPoints?.map((point) => ({
      id: `sp_${randomUUID()}`,
      title: point.title,
      description: point.description ?? ""
    })) ?? existing.sellingPoints;
  const audiences =
    payload.audiences?.map((audience) => ({
      id: `aud_${randomUUID()}`,
      name: audience.name,
      painPoints: audience.painPoints ?? []
    })) ?? existing.audiences;
  const scenarios =
    payload.scenarios?.map((scenario) => ({
      id: `scene_${randomUUID()}`,
      name: scenario.name,
      description: scenario.description ?? ""
    })) ?? existing.scenarios;

  const updated: ProductDetail = {
    ...existing,
    name: payload.name ?? existing.name,
    category: payload.category ?? existing.category,
    price: payload.price ?? existing.price,
    brandTone: payload.brandTone ?? existing.brandTone,
    status: payload.status ?? existing.status,
    sellingPoints,
    audiences,
    scenarios,
    audience: formatAudienceRecordSummary(audiences),
    scenario: formatScenarioRecordSummary(scenarios),
    updatedAt: new Date().toISOString()
  };

  state.products[index] = updated;
  return { product: updated, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function deleteProduct(id: string): Promise<{ deleted: true; dataSource: ProductDataSource; warning?: string }> {
  await requireProductPermission("products:write");
  assertId(id);
  const databaseResult = await tryDatabase(async () => {
    await deleteDatabaseProduct(id);
    return true;
  });

  if (databaseResult) {
    return { deleted: true, dataSource: "database" };
  }

  const state = getMemoryState();
  const index = state.products.findIndex((item) => item.id === id);
  if (index === -1) {
    throw new ProductNotFoundError("商品不存在");
  }

  await Promise.all([
    ...state.products[index].images.map((image) => deleteStoredFile(image.fileUrl)),
    ...state.products[index].media.map((media) => deleteStoredFile(media.fileUrl))
  ]);
  state.products.splice(index, 1);
  return { deleted: true, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function uploadProductImage(productId: string, file: File): Promise<ProductImageResult> {
  await requireProductPermission("products:write");
  assertId(productId);
  const imageInput = await validateImageFile(file);

  const databaseResult = await tryDatabase(() => uploadDatabaseProductImage(productId, imageInput));
  if (databaseResult) {
    return { ...databaseResult, dataSource: "database" };
  }

  const state = getMemoryState();
  const product = state.products.find((item) => item.id === productId);
  if (!product) {
    throw new ProductNotFoundError("商品不存在");
  }

  const key = buildProductImageKey("memory", productId, imageInput.fileName);
  const stored = await createStorageAdapter().put(key, imageInput.buffer);
  const image: ProductImageRecord = {
    id: `img_${randomUUID()}`,
    fileUrl: stored.url,
    fileName: imageInput.fileName,
    mimeType: imageInput.mimeType,
    isPrimary: product.images.length === 0,
    createdAt: new Date().toISOString()
  };

  product.images = image.isPrimary ? [image, ...product.images.map((item) => ({ ...item, isPrimary: false }))] : [...product.images, image];
  product.updatedAt = new Date().toISOString();
  return { image, product, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function deleteProductImage(
  productId: string,
  imageId: string
): Promise<{ deleted: true; product: ProductDetail; dataSource: ProductDataSource; warning?: string }> {
  await requireProductPermission("products:write");
  assertId(productId);
  assertId(imageId);

  const databaseResult = await tryDatabase(async () => {
    const product = await deleteDatabaseProductImage(productId, imageId);
    return { deleted: true as const, product, dataSource: "database" as const };
  });
  if (databaseResult) {
    return databaseResult;
  }

  const state = getMemoryState();
  const product = state.products.find((item) => item.id === productId);
  if (!product) {
    throw new ProductNotFoundError("商品不存在");
  }

  const image = product.images.find((item) => item.id === imageId);
  if (!image) {
    throw new ProductNotFoundError("商品图片不存在");
  }

  await deleteStoredFile(image.fileUrl);
  const remainingImages = product.images.filter((item) => item.id !== imageId);
  product.images = ensurePrimaryImage(remainingImages);
  product.updatedAt = new Date().toISOString();

  return { deleted: true, product, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function uploadProductMedia(
  productId: string,
  file: File,
  metadata: {
    width?: unknown;
    height?: unknown;
    durationSeconds?: unknown;
    authorizationConfirmed?: unknown;
  }
): Promise<ProductMediaResult> {
  await requireProductPermission("products:write");
  assertId(productId);
  const mediaInput = await validateMediaFile(file, metadata);

  const databaseResult = await tryDatabase(() => uploadDatabaseProductMedia(productId, mediaInput));
  if (databaseResult) {
    return { ...databaseResult, dataSource: "database" };
  }

  const product = getMemoryState().products.find((item) => item.id === productId);
  if (!product) {
    throw new ProductNotFoundError("商品不存在");
  }

  const key = buildProductMediaKey("memory", productId, mediaInput.mediaType, mediaInput.fileName);
  const stored = await createStorageAdapter().put(key, mediaInput.buffer);
  const media: ProductMediaRecord = {
    id: `media_${randomUUID()}`,
    fileUrl: stored.url,
    fileName: mediaInput.fileName,
    mimeType: mediaInput.mimeType,
    mediaType: mediaInput.mediaType,
    width: mediaInput.width,
    height: mediaInput.height,
    durationSeconds: mediaInput.durationSeconds,
    source: "user_upload",
    authorizationConfirmed: true,
    createdAt: new Date().toISOString()
  };
  product.media = [...product.media, media];
  product.updatedAt = new Date().toISOString();
  return { media, product, dataSource: "memory", warning: MEMORY_WARNING };
}

export async function deleteProductMedia(
  productId: string,
  mediaId: string
): Promise<{ deleted: true; product: ProductDetail; dataSource: ProductDataSource; warning?: string }> {
  await requireProductPermission("products:write");
  assertId(productId);
  assertId(mediaId);

  const databaseResult = await tryDatabase(async () => {
    const product = await deleteDatabaseProductMedia(productId, mediaId);
    return { deleted: true as const, product, dataSource: "database" as const };
  });
  if (databaseResult) {
    return databaseResult;
  }

  const product = getMemoryState().products.find((item) => item.id === productId);
  if (!product) {
    throw new ProductNotFoundError("商品不存在");
  }
  const media = product.media.find((item) => item.id === mediaId);
  if (!media) {
    throw new ProductNotFoundError("商品素材不存在");
  }
  await deleteStoredFile(media.fileUrl);
  product.media = product.media.filter((item) => item.id !== mediaId);
  product.updatedAt = new Date().toISOString();
  return { deleted: true, product, dataSource: "memory", warning: MEMORY_WARNING };
}

async function tryDatabase<T>(operation: () => Promise<T>): Promise<T | null> {
  if (!process.env.DATABASE_URL) {
    assertMemoryFallbackAllowed();
    return null;
  }

  try {
    return await operation();
  } catch (error) {
    if (error instanceof ProductInputError || error instanceof ProductNotFoundError || error instanceof ProductPermissionError) {
      throw error;
    }

    assertMemoryFallbackAllowed(error);
    if (!globalForProducts.productDbWarningLogged) {
      console.warn("[products] Falling back to memory store because database access failed.", error);
      globalForProducts.productDbWarningLogged = true;
    }
    return null;
  }
}

async function listDatabaseProducts(): Promise<ProductDetail[]> {
  const orgId = await resolveActiveOrganizationId();
  const products = await prisma.product.findMany({
    where: { orgId },
    orderBy: { updatedAt: "desc" }
  });

  return hydrateProductDetails(products);
}

async function getDatabaseProduct(id: string): Promise<ProductDetail> {
  const orgId = await resolveActiveOrganizationId();
  const product = await prisma.product.findFirst({ where: { id, orgId } });
  if (!product) {
    throw new ProductNotFoundError("商品不存在");
  }

  const [detail] = await hydrateProductDetails([product]);
  return detail;
}

async function createDatabaseProduct(input: RequiredProductInput): Promise<ProductDetail> {
  const orgId = await resolveActiveOrganizationId();
  const product = await prisma.$transaction(async (tx) => {
    const created = await tx.product.create({
      data: {
        orgId,
        name: input.name,
        category: input.category,
        price: input.price,
        brandTone: input.brandTone,
        status: input.status ?? "ready"
      }
    });
    await replaceProductChildren(tx, created.id, input);
    return created;
  });

  return getDatabaseProduct(product.id);
}

async function updateDatabaseProduct(id: string, input: ProductMutationInput): Promise<ProductDetail> {
  const orgId = await resolveActiveOrganizationId();
  await prisma.$transaction(async (tx) => {
    const existing = await tx.product.findFirst({ where: { id, orgId } });
    if (!existing) {
      throw new ProductNotFoundError("商品不存在");
    }

    await tx.product.update({
      where: { id },
      data: {
        name: input.name,
        category: input.category,
        price: input.price,
        brandTone: input.brandTone,
        status: input.status
      }
    });

    await replaceProductChildren(tx, id, input);
  });

  return getDatabaseProduct(id);
}

async function deleteDatabaseProduct(id: string): Promise<void> {
  const orgId = await resolveActiveOrganizationId();
  const images = await prisma.productImage.findMany({ where: { productId: id } });
  const media = await prisma.productMedia.findMany({ where: { productId: id } });
  const exportFileUrls: string[] = [];
  await prisma.$transaction(async (tx) => {
    const existing = await tx.product.findFirst({ where: { id, orgId } });
    if (!existing) {
      throw new ProductNotFoundError("商品不存在");
    }

    await tx.productImage.deleteMany({ where: { productId: id } });
    await tx.productMedia.deleteMany({ where: { productId: id } });
    const competitorReferences = await tx.competitorReference.findMany({ where: { productId: id } });
    const competitorReferenceIds = competitorReferences.map((reference) => reference.id);
    if (competitorReferenceIds.length > 0) {
      await tx.competitorContent.deleteMany({ where: { referenceId: { in: competitorReferenceIds } } });
      await tx.competitorMetric.deleteMany({ where: { referenceId: { in: competitorReferenceIds } } });
      await tx.competitorStructureTag.deleteMany({ where: { referenceId: { in: competitorReferenceIds } } });
      await tx.competitorReference.deleteMany({ where: { id: { in: competitorReferenceIds } } });
    }
    const scripts = await tx.videoScript.findMany({ where: { productId: id } });
    const scriptIds = scripts.map((script) => script.id);
    const assetPackages = await tx.assetPackage.findMany({ where: { productId: id } });
    const packageIds = assetPackages.map((assetPackage) => assetPackage.id);
    if (packageIds.length > 0) {
      const exportJobs = await tx.exportJob.findMany({ where: { packageId: { in: packageIds } } });
      exportFileUrls.push(...exportJobs.map((job) => job.fileUrl).filter((fileUrl): fileUrl is string => Boolean(fileUrl)));
      await tx.exportJob.deleteMany({ where: { packageId: { in: packageIds } } });
      await tx.assetPackageItem.deleteMany({ where: { packageId: { in: packageIds } } });
      await tx.assetPackage.deleteMany({ where: { id: { in: packageIds } } });
    }
    if (scriptIds.length > 0) {
      await tx.scriptVersion.deleteMany({ where: { scriptId: { in: scriptIds } } });
      await tx.shotPlan.deleteMany({ where: { scriptId: { in: scriptIds } } });
      await tx.subtitleBlock.deleteMany({ where: { scriptId: { in: scriptIds } } });
      await tx.coverCopy.deleteMany({ where: { scriptId: { in: scriptIds } } });
      await tx.shootingChecklist.deleteMany({ where: { scriptId: { in: scriptIds } } });
      await tx.videoScript.deleteMany({ where: { id: { in: scriptIds } } });
    }
    await tx.productSellingPoint.deleteMany({ where: { productId: id } });
    await tx.productAudience.deleteMany({ where: { productId: id } });
    await tx.productScenario.deleteMany({ where: { productId: id } });
    await tx.product.delete({ where: { id } });
  });
  await Promise.all([
    ...images.map((image) => deleteStoredFile(image.fileUrl)),
    ...media.map((item) => deleteStoredFile(item.fileUrl)),
    ...exportFileUrls.map((fileUrl) => deleteStoredFile(fileUrl))
  ]);
}

async function uploadDatabaseProductImage(
  productId: string,
  imageInput: ValidatedImageFile
): Promise<Omit<ProductImageResult, "dataSource" | "warning">> {
  const orgId = await resolveActiveOrganizationId();
  const existing = await prisma.product.findFirst({ where: { id: productId, orgId } });
  if (!existing) {
    throw new ProductNotFoundError("商品不存在");
  }

  const key = buildProductImageKey(orgId, productId, imageInput.fileName);
  const stored = await createStorageAdapter().put(key, imageInput.buffer);
  const existingImageCount = await prisma.productImage.count({ where: { productId } });

  const image = await prisma.productImage.create({
    data: {
      productId,
      fileUrl: stored.url,
      fileName: imageInput.fileName,
      mimeType: imageInput.mimeType,
      isPrimary: existingImageCount === 0
    }
  });

  if (image.isPrimary) {
    await prisma.productImage.updateMany({
      where: { productId, id: { not: image.id } },
      data: { isPrimary: false }
    });
  }

  const product = await getDatabaseProduct(productId);
  return { image: mapDatabaseImage(image), product };
}

async function deleteDatabaseProductImage(productId: string, imageId: string): Promise<ProductDetail> {
  const orgId = await resolveActiveOrganizationId();
  const product = await prisma.product.findFirst({ where: { id: productId, orgId } });
  if (!product) {
    throw new ProductNotFoundError("商品不存在");
  }

  const image = await prisma.productImage.findFirst({ where: { id: imageId, productId } });
  if (!image) {
    throw new ProductNotFoundError("商品图片不存在");
  }

  await prisma.productImage.delete({ where: { id: imageId } });
  await deleteStoredFile(image.fileUrl);

  const remainingImages = await prisma.productImage.findMany({
    where: { productId },
    orderBy: { createdAt: "asc" }
  });
  if (image.isPrimary && remainingImages.length > 0) {
    await prisma.productImage.update({
      where: { id: remainingImages[0].id },
      data: { isPrimary: true }
    });
  }

  return getDatabaseProduct(productId);
}

async function uploadDatabaseProductMedia(
  productId: string,
  mediaInput: ValidatedMediaFile
): Promise<Omit<ProductMediaResult, "dataSource" | "warning">> {
  const orgId = await resolveActiveOrganizationId();
  const existing = await prisma.product.findFirst({ where: { id: productId, orgId } });
  if (!existing) {
    throw new ProductNotFoundError("商品不存在");
  }
  const key = buildProductMediaKey(orgId, productId, mediaInput.mediaType, mediaInput.fileName);
  const stored = await createStorageAdapter().put(key, mediaInput.buffer);
  const media = await prisma.productMedia.create({
    data: {
      productId,
      fileUrl: stored.url,
      fileName: mediaInput.fileName,
      mimeType: mediaInput.mimeType,
      mediaType: mediaInput.mediaType,
      width: mediaInput.width,
      height: mediaInput.height,
      durationSeconds: mediaInput.durationSeconds,
      source: "user_upload",
      authorizationConfirmed: true
    }
  });
  return { media: mapDatabaseMedia(media), product: await getDatabaseProduct(productId) };
}

async function deleteDatabaseProductMedia(productId: string, mediaId: string): Promise<ProductDetail> {
  const orgId = await resolveActiveOrganizationId();
  const product = await prisma.product.findFirst({ where: { id: productId, orgId } });
  if (!product) {
    throw new ProductNotFoundError("商品不存在");
  }
  const media = await prisma.productMedia.findFirst({ where: { id: mediaId, productId } });
  if (!media) {
    throw new ProductNotFoundError("商品素材不存在");
  }
  await prisma.productMedia.delete({ where: { id: mediaId } });
  await deleteStoredFile(media.fileUrl);
  return getDatabaseProduct(productId);
}

async function replaceProductChildren(
  tx: Prisma.TransactionClient,
  productId: string,
  input: ProductMutationInput
): Promise<void> {
  if (input.sellingPoints) {
    await tx.productSellingPoint.deleteMany({ where: { productId } });
    if (input.sellingPoints.length > 0) {
      await tx.productSellingPoint.createMany({
        data: input.sellingPoints.map((point) => ({
          productId,
          title: point.title,
          description: point.description ?? null
        }))
      });
    }
  }

  if (input.audiences) {
    await tx.productAudience.deleteMany({ where: { productId } });
    if (input.audiences.length > 0) {
      await tx.productAudience.createMany({
        data: input.audiences.map((audience) => ({
          productId,
          name: audience.name,
          painPointsJson: audience.painPoints ?? []
        }))
      });
    }
  }

  if (input.scenarios) {
    await tx.productScenario.deleteMany({ where: { productId } });
    if (input.scenarios.length > 0) {
      await tx.productScenario.createMany({
        data: input.scenarios.map((scenario) => ({
          productId,
          name: scenario.name,
          description: scenario.description ?? null
        }))
      });
    }
  }
}

async function hydrateProductDetails(products: Product[]): Promise<ProductDetail[]> {
  if (products.length === 0) {
    return [];
  }

  const productIds = products.map((product) => product.id);
  const [images, media, sellingPoints, audiences, scenarios] = await Promise.all([
    prisma.productImage.findMany({
      where: { productId: { in: productIds } },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }]
    }),
    prisma.productMedia.findMany({
      where: { productId: { in: productIds } },
      orderBy: { createdAt: "asc" }
    }),
    prisma.productSellingPoint.findMany({
      where: { productId: { in: productIds } },
      orderBy: { createdAt: "asc" }
    }),
    prisma.productAudience.findMany({
      where: { productId: { in: productIds } },
      orderBy: { createdAt: "asc" }
    }),
    prisma.productScenario.findMany({
      where: { productId: { in: productIds } },
      orderBy: { createdAt: "asc" }
    })
  ]);

  return products.map((product) =>
    mapDatabaseProduct(
      product,
      images.filter((image) => image.productId === product.id),
      media.filter((item) => item.productId === product.id),
      sellingPoints.filter((point) => point.productId === product.id),
      audiences.filter((audience) => audience.productId === product.id),
      scenarios.filter((scenario) => scenario.productId === product.id)
    )
  );
}

async function resolveActiveOrganizationId(): Promise<string> {
  const context = await getCurrentAuthContext();
  if (context) {
    return context.organization.id;
  }

  if (process.env.NODE_ENV === "production" && process.env.DESKTOP_LOCAL_MODE !== "1") {
    throw new ProductPermissionError("请先登录有效账号", 401);
  }

  const existing = await prisma.organization.findFirst({
    where: { status: "active" },
    orderBy: { createdAt: "asc" }
  });

  if (existing) {
    return existing.id;
  }

  const user = await prisma.user.upsert({
    where: { email: DEMO_USER_EMAIL },
    update: { status: "active" },
    create: {
      email: DEMO_USER_EMAIL,
      name: "Demo Admin",
      status: "active"
    }
  });

  const organization = await prisma.organization.create({
    data: {
      name: "演示团队",
      ownerId: user.id,
      status: "active"
    }
  });

  await prisma.organizationMember.create({
    data: {
      orgId: organization.id,
      userId: user.id,
      status: "active"
    }
  });

  return organization.id;
}

async function requireProductPermission(permission: "products:write"): Promise<void> {
  const context = await requireCurrentAuthContext().catch(() => null);
  if (!context) {
    throw new ProductPermissionError("请先登录", 401);
  }
  if (!context.member.permissions.includes(permission)) {
    throw new ProductPermissionError("当前角色没有商品写入权限");
  }
}

type ValidatedImageFile = {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
};

type ValidatedMediaFile = {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  mediaType: ProductMediaKind;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
};

async function validateImageFile(file: File): Promise<ValidatedImageFile> {
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new ProductInputError("请上传商品图片文件");
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new ProductInputError("仅支持 JPG、PNG、WebP 或 GIF 图片");
  }
  if (file.size <= 0) {
    throw new ProductInputError("图片文件不能为空");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new ProductInputError("图片大小不能超过 8MB");
  }

  return {
    buffer: Buffer.from(await file.arrayBuffer()),
    fileName: sanitizeFileName(file.name, file.type),
    mimeType: file.type
  };
}

function buildProductImageKey(orgId: string, productId: string, fileName: string): string {
  return `organizations/${sanitizePathSegment(orgId)}/products/${sanitizePathSegment(productId)}/images/${randomUUID()}-${fileName}`;
}

function buildProductMediaKey(orgId: string, productId: string, mediaType: ProductMediaKind, fileName: string): string {
  return `organizations/${sanitizePathSegment(orgId)}/products/${sanitizePathSegment(productId)}/media/${mediaType}/${randomUUID()}-${fileName}`;
}

async function validateMediaFile(
  file: File,
  metadata: {
    width?: unknown;
    height?: unknown;
    durationSeconds?: unknown;
    authorizationConfirmed?: unknown;
  }
): Promise<ValidatedMediaFile> {
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new ProductInputError("请上传商品素材文件");
  }
  const mediaType: ProductMediaKind | null = ALLOWED_IMAGE_TYPES.has(file.type)
    ? "image"
    : ALLOWED_VIDEO_TYPES.has(file.type)
      ? "video"
      : null;
  if (!mediaType) {
    throw new ProductInputError("仅支持 JPG、PNG、WebP、GIF、MP4、WebM 或 MOV 素材");
  }
  const maxBytes = mediaType === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size <= 0) {
    throw new ProductInputError("素材文件不能为空");
  }
  if (file.size > maxBytes) {
    throw new ProductInputError(mediaType === "image" ? "图片大小不能超过 8MB" : "视频大小不能超过 200MB");
  }
  if (metadata.authorizationConfirmed !== true && metadata.authorizationConfirmed !== "true") {
    throw new ProductInputError("请先确认拥有该素材的使用权");
  }
  return {
    buffer: Buffer.from(await file.arrayBuffer()),
    fileName: sanitizeFileName(file.name, file.type),
    mimeType: file.type,
    mediaType,
    width: normalizePositiveInteger(metadata.width),
    height: normalizePositiveInteger(metadata.height),
    durationSeconds: normalizePositiveNumber(metadata.durationSeconds)
  };
}

function sanitizeFileName(fileName: string, mimeType: string): string {
  const fallbackExtension = extensionFromMimeType(mimeType);
  const normalized = fileName
    .trim()
    .toLowerCase()
    .replaceAll("\\", "-")
    .replaceAll("/", "-")
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const safeName = normalized || `product-image${fallbackExtension}`;
  return /\.[a-z0-9]+$/.test(safeName) ? safeName : `${safeName}${fallbackExtension}`;
}

function sanitizePathSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "-");
}

function extensionFromMimeType(mimeType: string): string {
  switch (mimeType) {
    case "image/jpeg":
      return ".jpg";
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    case "image/gif":
      return ".gif";
    case "video/mp4":
      return ".mp4";
    case "video/webm":
      return ".webm";
    case "video/quicktime":
      return ".mov";
    default:
      return ".img";
  }
}

function mapDatabaseImage(image: ProductImage): ProductImageRecord {
  return {
    id: image.id,
    fileUrl: image.fileUrl,
    fileName: image.fileName ?? "product-image",
    mimeType: image.mimeType ?? "application/octet-stream",
    isPrimary: image.isPrimary,
    createdAt: image.createdAt.toISOString()
  };
}

function mapDatabaseMedia(media: ProductMedia): ProductMediaRecord {
  return {
    id: media.id,
    fileUrl: media.fileUrl,
    fileName: media.fileName ?? "product-media",
    mimeType: media.mimeType,
    mediaType: media.mediaType === "video" ? "video" : "image",
    width: media.width,
    height: media.height,
    durationSeconds: media.durationSeconds,
    source: media.source === "ai_generated" ? "ai_generated" : "user_upload",
    authorizationConfirmed: media.authorizationConfirmed,
    createdAt: media.createdAt.toISOString()
  };
}

function ensurePrimaryImage(images: ProductImageRecord[]): ProductImageRecord[] {
  if (images.length === 0) {
    return [];
  }
  if (images.some((image) => image.isPrimary)) {
    return images;
  }
  return images.map((image, index) => ({ ...image, isPrimary: index === 0 }));
}

async function deleteStoredFile(fileUrl: string): Promise<void> {
  const key = fileUrl.startsWith("/uploads/") ? fileUrl.slice("/uploads/".length) : "";
  if (!key) {
    return;
  }
  await createStorageAdapter().delete?.(key);
}

type RequiredProductInput = ProductMutationInput & {
  name: string;
  category: string;
  sellingPoints: ProductSellingPointInput[];
  audiences: ProductAudienceInput[];
  scenarios: ProductScenarioInput[];
};

function validateProductInput(input: ProductMutationInput, mode: "create"): RequiredProductInput;
function validateProductInput(input: ProductMutationInput, mode: "update"): ProductMutationInput;
function validateProductInput(input: ProductMutationInput, mode: "create" | "update"): RequiredProductInput | ProductMutationInput {
  const name = normalizeOptionalString(input.name);
  const category = normalizeOptionalString(input.category);
  const price = normalizeOptionalString(input.price);
  const brandTone = normalizeOptionalString(input.brandTone);
  const status = normalizeStatus(input.status);
  const sellingPoints =
    input.sellingPoints === undefined ? undefined : normalizeSellingPoints(assertArray(input.sellingPoints, "卖点"));
  const audiences = input.audiences === undefined ? undefined : normalizeAudiences(assertArray(input.audiences, "目标人群"));
  const scenarios = input.scenarios === undefined ? undefined : normalizeScenarios(assertArray(input.scenarios, "使用场景"));

  if (mode === "create") {
    if (!name) {
      throw new ProductInputError("商品名称不能为空");
    }
    if (!category) {
      throw new ProductInputError("商品类目不能为空");
    }

    return {
      name,
      category,
      price,
      brandTone,
      status,
      sellingPoints: sellingPoints ?? [],
      audiences: audiences ?? [],
      scenarios: scenarios ?? []
    };
  }

  if (input.name !== undefined && !name) {
    throw new ProductInputError("商品名称不能为空");
  }
  if (input.category !== undefined && !category) {
    throw new ProductInputError("商品类目不能为空");
  }

  return {
    name,
    category,
    price,
    brandTone,
    status,
    sellingPoints,
    audiences,
    scenarios
  };
}

function normalizeSellingPoints(points: ProductSellingPointInput[]): ProductSellingPointInput[] {
  return points
    .map((point) => {
      const record = toRecord(point);
      return {
        title: normalizeOptionalString(record.title) ?? "",
        description: normalizeOptionalString(record.description)
      };
    })
    .filter((point) => point.title.length > 0);
}

function normalizeAudiences(audiences: ProductAudienceInput[]): ProductAudienceInput[] {
  return audiences
    .map((audience) => {
      const record = toRecord(audience);
      return {
        name: normalizeOptionalString(record.name) ?? "",
        painPoints: Array.isArray(record.painPoints)
          ? record.painPoints.map((item) => String(item).trim()).filter(Boolean)
          : []
      };
    })
    .filter((audience) => audience.name.length > 0);
}

function normalizeScenarios(scenarios: ProductScenarioInput[]): ProductScenarioInput[] {
  return scenarios
    .map((scenario) => {
      const record = toRecord(scenario);
      return {
        name: normalizeOptionalString(record.name) ?? "",
        description: normalizeOptionalString(record.description)
      };
    })
    .filter((scenario) => scenario.name.length > 0);
}

function assertArray<T>(value: T[] | undefined, label: string): T[] {
  if (!Array.isArray(value)) {
    throw new ProductInputError(`${label}必须是数组`);
  }
  return value;
}

function toRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeStatus(status: unknown): ProductStatus | undefined {
  if (status === "draft" || status === "ready" || status === "analyzing" || status === "completed") {
    return status;
  }
  return undefined;
}

function assertId(id: string): void {
  if (!id || id.trim().length === 0) {
    throw new ProductInputError("商品 ID 不能为空");
  }
}

function mapDatabaseProduct(
  product: Product,
  images: ProductImage[],
  media: ProductMedia[],
  sellingPoints: ProductSellingPoint[],
  audiences: ProductAudience[],
  scenarios: ProductScenario[]
): ProductDetail {
  const audienceRecords = audiences.map((audience) => ({
    id: audience.id,
    name: audience.name,
    painPoints: Array.isArray(audience.painPointsJson) ? audience.painPointsJson.map(String) : []
  }));
  const scenarioRecords = scenarios.map((scenario) => ({
    id: scenario.id,
    name: scenario.name,
    description: scenario.description ?? ""
  }));

  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: product.price ?? "",
    brandTone: product.brandTone ?? "",
    images: images.map(mapDatabaseImage),
    media: media.map(mapDatabaseMedia),
    audience: formatAudienceRecordSummary(audienceRecords),
    scenario: formatScenarioRecordSummary(scenarioRecords),
    status: normalizeStatus(product.status) ?? "draft",
    sellingPoints: sellingPoints.map((point) => ({
      id: point.id,
      title: point.title,
      description: point.description ?? ""
    })),
    audiences: audienceRecords,
    scenarios: scenarioRecords,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString()
  };
}

function getMemoryState(): ProductMemoryState {
  if (!globalForProducts.productMemoryState) {
    const now = new Date().toISOString();
    globalForProducts.productMemoryState = {
      products: demoProducts.map((product) => ({
        ...product,
        brandTone: "专业、克制、可信",
        images: [],
        media: [],
        sellingPoints: [
          {
            id: `${product.id}_sp_1`,
            title: "核心卖点",
            description: "来自初始化演示数据，可在商品档案中替换为真实卖点。"
          }
        ],
        audiences: [
          {
            id: `${product.id}_aud_1`,
            name: product.audience,
            painPoints: []
          }
        ],
        scenarios: [
          {
            id: `${product.id}_scene_1`,
            name: product.scenario,
            description: ""
          }
        ],
        createdAt: now,
        updatedAt: now
      }))
    };
  }

  globalForProducts.productMemoryState.products = globalForProducts.productMemoryState.products.map((product) => ({
    ...product,
    images: product.images ?? [],
    media: product.media ?? []
  }));

  return globalForProducts.productMemoryState;
}

function formatAudienceSummary(audiences: ProductAudienceInput[] = []): string {
  return audiences.map((audience) => audience.name).filter(Boolean).join("、") || "未设置";
}

function formatScenarioSummary(scenarios: ProductScenarioInput[] = []): string {
  return scenarios.map((scenario) => scenario.name).filter(Boolean).join("、") || "未设置";
}

function formatAudienceRecordSummary(audiences: Array<{ name: string }>): string {
  return audiences.map((audience) => audience.name).filter(Boolean).join("、") || "未设置";
}

function formatScenarioRecordSummary(scenarios: Array<{ name: string }>): string {
  return scenarios.map((scenario) => scenario.name).filter(Boolean).join("、") || "未设置";
}

function sortByUpdatedAtDesc(left: ProductDetail, right: ProductDetail): number {
  return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
}

function normalizePositiveInteger(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : null;
}

function normalizePositiveNumber(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number * 1000) / 1000 : null;
}
