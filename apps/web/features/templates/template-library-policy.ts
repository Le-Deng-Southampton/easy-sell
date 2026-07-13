export type TemplateLibraryKind = "category" | "selling-point" | "audience" | "scenario" | "brand-voice";

const TEMPLATE_KINDS: TemplateLibraryKind[] = ["category", "selling-point", "audience", "scenario", "brand-voice"];

export function assertTemplateKind(value: string): TemplateLibraryKind {
  if (TEMPLATE_KINDS.includes(value as TemplateLibraryKind)) {
    return value as TemplateLibraryKind;
  }
  throw new Error(`Unsupported template kind: ${value}`);
}

export function normalizeJsonObject(value: unknown, label: string): Record<string, unknown> {
  if (value === undefined || value === null || value === "") {
    return {};
  }
  if (typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  throw new Error(`${label} must be a JSON object.`);
}

export function parseStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(String).map((item) => item.trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/\r?\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}
