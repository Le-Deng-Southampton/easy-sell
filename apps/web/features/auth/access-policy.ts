import { isFreeEdition } from "@/features/billing/edition-policy";

export function isPublicRegistrationEnabled(
  value = process.env.ALLOW_PUBLIC_REGISTRATION,
  freeEdition = isFreeEdition()
): boolean {
  if (value === "1" || value?.toLowerCase() === "true") {
    return true;
  }
  if (value === "0" || value?.toLowerCase() === "false") {
    return false;
  }
  return freeEdition;
}

export function requiresActiveSubscription(
  value = process.env.ACCOUNT_ACCESS_MODE,
  nodeEnv = process.env.NODE_ENV,
  freeEdition = isFreeEdition()
): boolean {
  if (value === "licensed" || value === "subscription") {
    return true;
  }
  if (value === "open") {
    return false;
  }
  return nodeEnv === "production" && !freeEdition;
}

export function shouldShowDemoCredentials(
  desktopLocalMode = process.env.DESKTOP_LOCAL_MODE
): boolean {
  return desktopLocalMode === "1";
}

export function canSelfServePlanChanges(
  value = process.env.ALLOW_SELF_SERVICE_PLAN_CHANGES,
  subscriptionRequired = requiresActiveSubscription()
): boolean {
  if (value === "1" || value?.toLowerCase() === "true") {
    return true;
  }
  if (value === "0" || value?.toLowerCase() === "false") {
    return false;
  }
  return !subscriptionRequired;
}
