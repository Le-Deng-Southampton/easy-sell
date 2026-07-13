import type { CompetitorReferenceInput } from "@content-growth/types";

export interface NormalizedCompetitorBreakdown {
  hookType: string;
  structureSteps: string[];
  sellingPointOrder: string[];
  conversionPattern: string;
  structureTags: string[];
  doNotCopyNotes: string[];
}

export function normalizeCompetitorBreakdownOutput(output: Record<string, unknown>): NormalizedCompetitorBreakdown {
  const hookType = readString(output.hook_type ?? output.hookType ?? output.hook);
  const structureSteps = readStringArray(output.structure_steps ?? output.structureSteps ?? output.structure);
  const sellingPointOrder = readStringArray(output.selling_point_order ?? output.sellingPointOrder);
  const conversionPattern = readString(output.conversion_pattern ?? output.conversionPattern ?? output.reusablePattern);
  const structureTags = readStringArray(output.structure_tags ?? output.structureTags);

  return {
    hookType,
    structureSteps,
    sellingPointOrder,
    conversionPattern,
    structureTags: structureTags.length > 0 ? structureTags : deriveStructureTags(hookType, structureSteps),
    doNotCopyNotes: readStringArray(output.do_not_copy_notes ?? output.doNotCopyNotes)
  };
}

export function buildCompetitorStructureTags(
  breakdown: NormalizedCompetitorBreakdown
): NonNullable<CompetitorReferenceInput["tags"]> {
  const explicitTags = breakdown.structureTags.map(parseStructureTag).filter((tag): tag is TagInput => Boolean(tag));
  const stepTags = breakdown.structureSteps.map((step) => ({ type: "step", value: step, confidence: 0.75 }));
  return dedupeTags([...explicitTags, ...stepTags]).slice(0, 12);
}

type TagInput = NonNullable<CompetitorReferenceInput["tags"]>[number];

function parseStructureTag(value: string): TagInput | null {
  const [rawType, ...rest] = value.split(":");
  const type = rawType.trim();
  const tagValue = rest.join(":").trim();
  if (!type || !tagValue) {
    return null;
  }
  return { type, value: tagValue, confidence: 0.85 };
}

function deriveStructureTags(hookType: string, structureSteps: string[]): string[] {
  return [
    hookType ? `hook:${hookType}` : "",
    ...structureSteps.map((step) => `step:${step}`)
  ].filter(Boolean);
}

function dedupeTags(tags: TagInput[]): TagInput[] {
  const seen = new Set<string>();
  const result: TagInput[] = [];
  for (const tag of tags) {
    const key = `${tag.type}:${tag.value}`.toLowerCase();
    if (!tag.type || !tag.value || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(tag);
  }
  return result;
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map(String).map((item) => item.trim()).filter(Boolean);
}
