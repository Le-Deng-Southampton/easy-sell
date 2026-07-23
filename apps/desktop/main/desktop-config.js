import path from "node:path";

const DEFAULT_WEB_URL = "http://localhost:3000";
const APP_TITLE = "易捷售｜短视频获客内容助手";

export function resolveDesktopWebUrl(env = process.env) {
  return normalizeHttpUrl(env.DESKTOP_WEB_URL) ?? normalizeHttpUrl(env.APP_BASE_URL) ?? DEFAULT_WEB_URL;
}

export function buildDesktopConfig({
  env = process.env,
  appVersion,
  mainDir
}) {
  return {
    webUrl: resolveDesktopWebUrl(env),
    title: `${APP_TITLE} v${appVersion}`,
    preloadPath: path.resolve(mainDir, "../preload/preload.cjs"),
    smokeTest: env.ELECTRON_SMOKE_TEST === "1"
  };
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
