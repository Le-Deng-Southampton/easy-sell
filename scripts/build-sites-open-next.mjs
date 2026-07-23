import path from "node:path";
import { pathToFileURL } from "node:url";

const workspaceRoot = path.resolve(import.meta.dirname, "..");
const appRoot = path.join(workspaceRoot, "apps", "web");
const cliPath = path.join(
  appRoot,
  "node_modules",
  "@opennextjs",
  "cloudflare",
  "dist",
  "cli",
  "index.js"
);

process.chdir(appRoot);
await import("./open-next-windows-preload.cjs");
await import(pathToFileURL(cliPath).href);
