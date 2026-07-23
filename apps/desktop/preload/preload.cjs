const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("contentGrowthDesktop", {
  version: process.versions.electron,
  mode: "embedded-web-product",
  capabilities: ["inline-reference-import"]
});
