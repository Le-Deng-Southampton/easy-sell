import type { CreditPackId, CreditPackRecord } from "@content-growth/types";

export const STARTER_SMART_CREATION_CREDITS = 30;
export const SMART_CREATION_USAGE_ACTION = "smart_creation";
export const SMART_CREATION_RESERVATION_ACTION = "smart_creation_reserved";
export const CREDIT_PURCHASE_ACTION = "credit_purchase";

export const CREDIT_PACKS: readonly CreditPackRecord[] = [
  {
    id: "credits_100",
    name: "100 次智能创作",
    credits: 100,
    priceCents: 2990,
    description: "适合偶尔更新商品内容的个人商户"
  },
  {
    id: "credits_500",
    name: "500 次智能创作",
    credits: 500,
    priceCents: 9900,
    description: "适合多商品、持续更新内容的商户"
  }
];

export function getCreditPack(packId: unknown): CreditPackRecord | null {
  const normalized = typeof packId === "string" ? packId.trim() : "";
  return CREDIT_PACKS.find((pack) => pack.id === normalized) ?? null;
}

export function isCreditPackId(value: string): value is CreditPackId {
  return CREDIT_PACKS.some((pack) => pack.id === value);
}

export function calculateCreditBalance(input: {
  starterCredits?: number;
  purchasedCredits: number;
  usedCredits: number;
  reservedCredits?: number;
}) {
  const starterCredits = normalizeCount(input.starterCredits ?? STARTER_SMART_CREATION_CREDITS);
  const purchasedCredits = normalizeCount(input.purchasedCredits);
  const usedCredits = normalizeCount(input.usedCredits);
  const reservedCredits = normalizeCount(input.reservedCredits ?? 0);
  return {
    starterCredits,
    purchasedCredits,
    usedCredits,
    reservedCredits,
    remainingCredits: Math.max(starterCredits + purchasedCredits - usedCredits - reservedCredits, 0)
  };
}

export function creditPackProvider(packId: CreditPackId): string {
  return `credit-pack:${packId}`;
}

export function packIdFromProvider(provider: string | null): CreditPackId | null {
  const value = provider?.startsWith("credit-pack:") ? provider.slice("credit-pack:".length) : "";
  return isCreditPackId(value) ? value : null;
}

function normalizeCount(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}
