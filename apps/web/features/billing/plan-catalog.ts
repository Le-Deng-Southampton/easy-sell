import type { PlanRecord } from "@content-growth/types";
import {
  FREE_PLAN_FEATURES,
  FREE_PLAN_NAME,
  FREE_PLAN_QUOTAS
} from "./edition-policy";
import { mergeQuotaConfig } from "./quota-policy";

export type PlanDefinition = Omit<PlanRecord, "id" | "createdAt">;

export const DEFAULT_PLAN_DEFINITIONS: PlanDefinition[] = [
  {
    name: FREE_PLAN_NAME,
    priceCents: 0,
    quota: mergeQuotaConfig(FREE_PLAN_QUOTAS),
    features: FREE_PLAN_FEATURES,
    isActive: true
  },
  {
    name: "个人商家",
    priceCents: 19900,
    quota: mergeQuotaConfig({
      product_analysis: 50,
      script_generation: 100,
      shot_plan_generation: 100,
      compliance_check: 100,
      package_export: 20
    }),
    features: {
      cloudAccess: true,
      desktopClient: true,
      teamSeats: 1,
      packageExport: true
    },
    isActive: true
  },
  {
    name: "团队套餐",
    priceCents: 69900,
    quota: mergeQuotaConfig({
      product_analysis: 200,
      script_generation: 500,
      shot_plan_generation: 500,
      compliance_check: 500,
      package_export: 200
    }),
    features: {
      cloudAccess: true,
      desktopClient: true,
      teamSeats: 10,
      packageExport: true,
      batchGeneration: true
    },
    isActive: true
  },
  {
    name: "企业套餐",
    priceCents: 0,
    quota: mergeQuotaConfig({
      product_analysis: 1000,
      script_generation: 3000,
      shot_plan_generation: 3000,
      compliance_check: 3000,
      package_export: 1000
    }),
    features: {
      cloudAccess: true,
      desktopClient: true,
      teamSeats: "custom",
      privatePrompt: true,
      privateDeployment: true,
      contactSales: true
    },
    isActive: true
  }
];
