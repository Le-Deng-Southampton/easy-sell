import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDesktopConfig, resolveDesktopWebUrl } from "./desktop-config.js";

test("resolveDesktopWebUrl prefers DESKTOP_WEB_URL over APP_BASE_URL", () => {
  const url = resolveDesktopWebUrl({
    DESKTOP_WEB_URL: "https://desktop.example.com",
    APP_BASE_URL: "https://app.example.com"
  });

  assert.equal(url, "https://desktop.example.com");
});

test("resolveDesktopWebUrl falls back to localhost for invalid values", () => {
  const url = resolveDesktopWebUrl({
    DESKTOP_WEB_URL: "not a url",
    APP_BASE_URL: "ftp://unsupported.example.com"
  });

  assert.equal(url, "http://localhost:3000");
});

test("buildDesktopConfig creates a stable window title and preload path", () => {
  const config = buildDesktopConfig({
    env: { DESKTOP_WEB_URL: "https://desktop.example.com", ELECTRON_SMOKE_TEST: "1" },
    appVersion: "1.2.3",
    mainDir: "C:/app/main"
  });

  assert.equal(config.webUrl, "https://desktop.example.com");
  assert.equal(config.title, "AI 短视频内容增长平台 v1.2.3");
  assert.equal(config.smokeTest, true);
  assert.match(config.preloadPath.replaceAll("\\", "/"), /C:\/app\/preload\/preload\.cjs$/);
});
