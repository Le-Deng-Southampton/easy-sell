import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDesktopConfig, isTrustedNavigation } from "./desktop-config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEVICE_IDENTITY_CHANNEL = "license:get-device-identity";

function getDeviceIdentity() {
  const identityPath = path.join(app.getPath("userData"), "device-identity.json");
  try {
    if (existsSync(identityPath)) {
      const stored = JSON.parse(readFileSync(identityPath, "utf8"));
      if (typeof stored.deviceId === "string" && stored.deviceId.length >= 8) {
        return { deviceId: stored.deviceId, deviceLabel: `${process.platform} 桌面设备` };
      }
    }
  } catch {
    // A damaged local identity is safely replaced below.
  }

  const deviceId = `desktop-${randomUUID()}`;
  writeFileSync(identityPath, JSON.stringify({ deviceId }, null, 2), {
    encoding: "utf8",
    mode: 0o600
  });
  return { deviceId, deviceLabel: `${process.platform} 桌面设备` };
}

function resolveWindowIcon() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "desktop-icon.png")
    : path.resolve(__dirname, "../../web/public/images/icons/brand.png");
}

function createWindow(webUrl, config) {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1024,
    minHeight: 720,
    title: config.title,
    icon: resolveWindowIcon(),
    webPreferences: {
      preload: config.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadURL(webUrl);

  mainWindow.webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (!isTrustedNavigation(targetUrl, config.serviceOrigin)) {
      event.preventDefault();
      if (targetUrl.startsWith("https://")) {
        void shell.openExternal(targetUrl);
      }
    }
  });

  if (config.smokeTest) {
    mainWindow.webContents.once("did-finish-load", () => {
      app.quit();
    });
    mainWindow.webContents.once("did-fail-load", () => {
      process.exitCode = 1;
      app.quit();
    });
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });
}

async function startApplication() {
  const config = buildDesktopConfig({
    appVersion: app.getVersion(),
    mainDir: __dirname,
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath
  });
  if (!config.webUrl) {
    throw new Error("安装包未绑定正式云端服务地址，请联系销售方重新获取安装包。");
  }
  createWindow(config.webUrl, config);
}

app.whenReady().then(async () => {
  try {
    ipcMain.removeHandler(DEVICE_IDENTITY_CHANNEL);
    ipcMain.handle(DEVICE_IDENTITY_CHANNEL, () => getDeviceIdentity());
    await startApplication();
  } catch (error) {
    process.exitCode = 1;
    dialog.showErrorBox(
      "易捷售启动失败",
      `${error instanceof Error ? error.message : String(error)}\n\n启动日志：${getDesktopLogPath()}`
    );
    app.quit();
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void startApplication();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
