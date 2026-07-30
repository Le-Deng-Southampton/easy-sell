import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildDesktopConfig,
  isTrustedNavigation,
  readBundledCloudConfig,
  resolveDesktopWebUrl
} from "./desktop-config.js";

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
  assert.equal(config.distributionMode, "development");
  assert.equal(config.title, "易捷售｜短视频获客内容助手 v1.2.3");
  assert.equal(config.smokeTest, true);
  assert.equal(config.serviceOrigin, "https://desktop.example.com");
  assert.match(config.preloadPath.replaceAll("\\", "/"), /C:\/app\/preload\/preload\.cjs$/);
});

test("packaged desktop reads the immutable cloud account service URL", () => {
  const config = buildDesktopConfig({
    env: {},
    appVersion: "1.2.3",
    mainDir: "C:/app/main",
    isPackaged: true,
    resourcesPath: "C:/app/resources",
    readConfigFile: () => JSON.stringify({
      distribution: "cloud-account",
      webUrl: "https://app.example.com"
    })
  });

  assert.equal(config.webUrl, "https://app.example.com");
  assert.equal(config.distributionMode, "cloud-account");
  assert.equal(config.serviceOrigin, "https://app.example.com");
});

test("packaged desktop fails closed when its cloud config is absent or insecure", () => {
  const missing = buildDesktopConfig({
    env: { DESKTOP_WEB_URL: "https://environment-override.example.com" },
    appVersion: "1.2.3",
    mainDir: "C:/app/main",
    isPackaged: true,
    resourcesPath: "C:/app/resources",
    readConfigFile: () => {
      throw new Error("missing");
    }
  });
  const insecure = readBundledCloudConfig("C:/app/resources", () => JSON.stringify({
    webUrl: "http://customer-service.example.com"
  }));

  assert.equal(missing.webUrl, null);
  assert.equal(insecure, null);
});

test("packaged runtime URL override requires an explicit diagnostic opt-in", () => {
  const config = buildDesktopConfig({
    env: {
      DESKTOP_ALLOW_RUNTIME_URL_OVERRIDE: "1",
      DESKTOP_WEB_URL: "https://diagnostic.example.com"
    },
    appVersion: "1.2.3",
    mainDir: "C:/app/main",
    isPackaged: true,
    resourcesPath: "C:/app/resources",
    readConfigFile: () => {
      throw new Error("missing");
    }
  });

  assert.equal(config.webUrl, "https://diagnostic.example.com");
});

test("desktop navigation stays on the configured account service origin", () => {
  assert.equal(isTrustedNavigation("https://app.example.com/dashboard", "https://app.example.com"), true);
  assert.equal(isTrustedNavigation("https://phishing.example.com/login", "https://app.example.com"), false);
  assert.equal(isTrustedNavigation("file:///C:/Windows/System32/calc.exe", "https://app.example.com"), false);
});
