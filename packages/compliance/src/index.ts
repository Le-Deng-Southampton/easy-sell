import type { ComplianceFinding } from "@content-growth/types";

const rules = [
  { riskType: "绝对化用语", pattern: /最(好|强|有效)|第一|顶级|全网最低/g, severity: "high" as const },
  { riskType: "虚假功效", pattern: /根治|永久|立刻见效|100%/g, severity: "high" as const },
  { riskType: "贬低竞品", pattern: /吊打|碾压|秒杀同行|比.*都差/g, severity: "medium" as const },
  { riskType: "医疗化表达", pattern: /治疗|药效|处方|临床治愈/g, severity: "high" as const }
];

export function runComplianceCheck(text: string): ComplianceFinding[] {
  const findings: ComplianceFinding[] = [];
  for (const rule of rules) {
    const matches = text.match(rule.pattern);
    if (!matches) continue;
    for (const match of matches) {
      findings.push({
        id: `${rule.riskType}-${findings.length}`,
        severity: rule.severity,
        riskType: rule.riskType,
        matchedText: match,
        suggestion: "建议改为可验证、克制、基于事实的表达，并避免直接贬低竞品。"
      });
    }
  }
  return findings;
}

export function estimateSimilarity(source: string, target: string) {
  const sourceWords = new Set(source.split(/\s+|，|。|、/).filter(Boolean));
  const targetWords = new Set(target.split(/\s+|，|。|、/).filter(Boolean));
  if (!sourceWords.size || !targetWords.size) return 0;
  let overlap = 0;
  for (const word of sourceWords) {
    if (targetWords.has(word)) overlap += 1;
  }
  return Math.round((overlap / Math.max(sourceWords.size, targetWords.size)) * 100);
}
