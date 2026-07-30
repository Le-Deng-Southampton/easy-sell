import { readFileSync } from "node:fs";
import path from "node:path";

const DEFAULT_WEB_URL = "http://localhost:3000";
const APP_TITLE = "易捷售｜短视频获客内容助手";
const CLOUD_CONFIG_FILE = "desktop-cloud-config.json";

export function resolveDesktopWebUrl(env = process.env) {
  return normalizeHttpUrl(env.DESKTOP_WEB_URL) ?? normalizeHttpUrl(env.APP_BASE_URL) ?? DEFAULT_WEB_URL;
}

export function buildDesktopConfig({
  env = process.env,
  appVersion,
  mainDir,
  isPackaged = false,
  resourcesPath,
  readConfigFile = readFileSync
}) {
  const bundledConfig = isPackaged
    ? readBundledCloudConfig(resourcesPath, readConfigFile)
    : null;
  const environmentUrl = normalizeHttpUrl(env.DESKTOP_WEB_URL) ?? normalizeHttpUrl(env.APP_BASE_URL);
  const runtimeOverride = isPackaged && env.DESKTOP_ALLOW_RUNTIME_URL_OVERRIDE === "1"
    ? environmentUrl
    : null;
  const webUrl = bundledConfig?.webUrl ?? runtimeOverride ?? (isPackaged ? null : environmentUrl ?? DEFAULT_WEB_URL);

  return {
    webUrl,
    distributionMode: isPackaged ? "cloud-account" : "development",
    title: `${APP_TITLE} v${appVersion}`,
    preloadPath: path.resolve(mainDir, "../preload/preload.cjs"),
    smokeTest: env.ELECTRON_SMOKE_TEST === "1",
    serviceOrigin: webUrl ? new URL(webUrl).origin : null
  };
}

export function readBundledCloudConfig(resourcesPath, readConfigFile = readFileSync) {
  if (!resourcesPath) {
    return null;
  }

  try {
    const filePath = path.join(resourcesPath, CLOUD_CONFIG_FILE);
    const parsed = JSON.parse(readConfigFile(filePath, "utf8"));
    const webUrl = normalizeHttpUrl(parsed.webUrl);
    if (!webUrl || new URL(webUrl).protocol !== "https:") {
      return null;
    }
    return {
      webUrl,
      distribution: parsed.distribution === "cloud-account" ? parsed.distribution : "cloud-account"
    };
  } catch {
    return null;
  }
}

export function isTrustedNavigation(targetUrl, serviceOrigin) {
  try {
    const target = new URL(targetUrl);
    return Boolean(serviceOrigin) && target.origin === serviceOrigin && (target.protocol === "https:" || target.hostname === "localhost");
  } catch {
    return false;
  }
}

function normalizeHttpUrl(value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString().replace(/\/$/, "") : null;
  } catch {
    return null;
  }
}
