import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { listPromptFiles, parsePromptMetadata } from "./index";

test("parsePromptMetadata extracts title, version, and summary", () => {
  const metadata = parsePromptMetadata(
    "product-analysis",
    `# Product Analysis Prompt

Version: 1.2.3

## 用途
用于生成商品分析。
`,
    "prompts/product-analysis.md"
  );

  assert.deepEqual(metadata, {
    name: "product-analysis",
    title: "Product Analysis Prompt",
    version: "1.2.3",
    summary: "用于生成商品分析。",
    filePath: "prompts/product-analysis.md"
  });
});

test("listPromptFiles reads markdown prompts in name order", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "prompt-files-"));
  try {
    await writeFile(path.join(root, "script-generation.md"), "# Script\n\nVersion: 0.2.0\n\n## 用途\n生成脚本。", "utf8");
    await writeFile(path.join(root, "content-angle.md"), "# Angle\n\nVersion: 0.1.0\n\n## 用途\n生成角度。", "utf8");

    const prompts = await listPromptFiles(root);

    assert.equal(prompts.length, 2);
    assert.deepEqual(
      prompts.map((prompt) => `${prompt.name}:${prompt.version}`),
      ["content-angle:0.1.0", "script-generation:0.2.0"]
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
