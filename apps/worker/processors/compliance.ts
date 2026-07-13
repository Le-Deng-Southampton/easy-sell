import { estimateSimilarity, runComplianceCheck } from "@content-growth/compliance";

export async function processCompliance(data: Record<string, unknown>) {
  const text = String(data.text ?? "");
  const source = String(data.source ?? "");
  return {
    findings: runComplianceCheck(text),
    similarityScore: source ? estimateSimilarity(source, text) : null
  };
}
