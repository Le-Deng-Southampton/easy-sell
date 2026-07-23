import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { applyProductConstitution } from "@content-growth/governance";

export interface PromptFile {
  name: string;
  version: string;
  content: string;
  systemContent: string;
  filePath: string;
}

export interface PromptMetadata {
  name: string;
  title: string;
  version: string;
  summary: string;
  filePath: string;
}

export async function loadPrompt(name: string): Promise<PromptFile> {
  const filePath = path.join(resolvePromptRoot(), `${name}.md`);
  const sourceContent = await readFile(filePath, "utf8");
  const version = parsePromptVersion(sourceContent);
  return {
    name,
    version,
    content: sourceContent,
    systemContent: applyProductConstitution(sourceContent),
    filePath
  };
}

export function parsePromptVersion(content: string) {
  return content.match(/Version:\s*([^\n]+)/i)?.[1]?.trim() ?? "0.1.0";
}

export function parsePromptMetadata(name: string, content: string, filePath: string): PromptMetadata {
  const title = content.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? name;
  const summary = extractSectionPreview(content, "用途");
  return {
    name,
    title,
    version: parsePromptVersion(content),
    summary,
    filePath
  };
}

export async function listPromptFiles(rootDir = resolvePromptRoot()): Promise<Array<PromptMetadata & { content: string }>> {
  const entries = await readdir(rootDir, { withFileTypes: true });
  const markdownFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right));

  return Promise.all(
    markdownFiles.map(async (fileName) => {
      const filePath = path.join(rootDir, fileName);
      const content = await readFile(filePath, "utf8");
      const name = fileName.replace(/\.md$/i, "");
      return {
        ...parsePromptMetadata(name, content, filePath),
        content
      };
    })
  );
}

export function resolvePromptRoot() {
  return path.resolve(process.env.PROMPT_ROOT ?? path.join(process.cwd(), "../../prompts"));
}

function extractSectionPreview(content: string, heading: string): string {
  const escapedHeading = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = content.match(new RegExp(`##\\s*${escapedHeading}\\s*\\n+([\\s\\S]*?)(?:\\n##\\s+|$)`, "i"));
  const section = match?.[1] ?? "";
  return section
    .split("\n")
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean)[0] ?? "";
}
