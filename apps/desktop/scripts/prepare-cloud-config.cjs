const { mkdirSync, writeFileSync } = require("node:fs");
const path = require("node:path");

const rawUrl = process.env.DESKTOP_WEB_URL?.trim();
if (!rawUrl) {
  throw new Error("打包已停止：请先设置 DESKTOP_WEB_URL 为正式云端 HTTPS 地址。");
}

let serviceUrl;
try {
  serviceUrl = new URL(rawUrl);
} catch {
  throw new Error("打包已停止：DESKTOP_WEB_URL 不是有效 URL。");
}

const allowInsecure = process.env.DESKTOP_ALLOW_INSECURE_BUILD === "1";
if (serviceUrl.protocol !== "https:" && !(allowInsecure && serviceUrl.protocol === "http:")) {
  throw new Error("打包已停止：正式安装包只允许 HTTPS 服务地址。");
}

serviceUrl.pathname = serviceUrl.pathname.replace(/\/+$/, "");
serviceUrl.search = "";
serviceUrl.hash = "";

const outputDir = path.resolve(__dirname, "../build");
const outputPath = path.join(outputDir, "desktop-cloud-config.json");
mkdirSync(outputDir, { recursive: true });
writeFileSync(outputPath, `${JSON.stringify({
  distribution: "cloud-account",
  webUrl: serviceUrl.toString().replace(/\/$/, "")
}, null, 2)}\n`, "utf8");

console.log(`Desktop cloud service configured: ${serviceUrl.origin}`);
