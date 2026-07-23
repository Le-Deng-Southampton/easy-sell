import { prisma } from "@content-growth/database";
import { collectTraceRefs } from "@content-growth/governance";

export async function persistGenerationSourceTraces(
  generationRunId: string,
  generationInput: Record<string, unknown>,
  extraRefs: Array<{ sourceType: string; sourceId: string; relation: string }> = []
): Promise<void> {
  const refs = [...collectTraceRefs(generationInput), ...extraRefs];
  const seen = new Set<string>();
  const unique = refs.filter((ref) => {
    const key = `${ref.sourceType}:${ref.sourceId}:${ref.relation}`;
    if (!ref.sourceId || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (unique.length === 0 || !process.env.DATABASE_URL) return;
  try {
    await prisma.sourceTrace.createMany({
      data: unique.map((ref) => ({
        sourceType: ref.sourceType,
        sourceId: ref.sourceId,
        targetType: "generation_run",
        targetId: generationRunId,
        relation: ref.relation
      }))
    });
  } catch (error) {
    console.warn("[governance] SourceTrace persistence failed without blocking generation.", error);
  }
}
