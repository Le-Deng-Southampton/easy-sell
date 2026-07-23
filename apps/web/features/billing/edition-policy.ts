import type { BillingActionType, ProductEdition } from "@content-growth/types";

export const FREE_PLAN_NAME = "免费套餐";

export const FREE_PLAN_QUOTAS: Record<BillingActionType, number> = {
  product_analysis: 5,
  competitor_breakdown: 3,
  script_generation: 10,
  shot_plan_generation: 10,
  compliance_check: 10,
  package_export: 3,
  rewrite_generation: 5,
  batch_generation: 2,
  platform_rewrite: 5,
  video_generation: 2,
  digital_human_generation: 1,
  auto_editing: 2
};

export const FREE_PLAN_FEATURES: Record<string, unknown> = {
  cloudAccess: true,
  teamSeats: 1,
  packageExport: true,
  batchGeneration: true,
  platformRewrite: true,
  videoProvider: true,
  digitalHuman: true,
  autoEditing: true
};

export function getProductEdition(value = process.env.APP_EDITION): ProductEdition {
  return value?.trim().toLowerCase() === "free" ? "free" : "commercial";
}

export function isFreeEdition(value = process.env.APP_EDITION): boolean {
  return getProductEdition(value) === "free";
}

export function canSelectPlan(planName: string, value = process.env.APP_EDITION): boolean {
  return !isFreeEdition(value) || planName === FREE_PLAN_NAME;
}

export function getDefaultPlanName(): string {
  return FREE_PLAN_NAME;
}
