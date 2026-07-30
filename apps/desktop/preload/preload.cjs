const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("contentGrowthDesktop", {
  version: process.versions.electron,
  mode: "embedded-web-product",
  capabilities: ["inline-reference-import", "license-device-binding"],
  getDeviceIdentity: () => ipcRenderer.invoke("license:get-device-identity")
});
