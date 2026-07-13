const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("contentGrowthDesktop", {
  version: process.versions.electron,
  mode: "web-saas-shell"
});
