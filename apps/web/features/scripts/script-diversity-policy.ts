import type {
  ContentAngle,
  ProductDetail,
  VideoScriptRecord,
  VideoScriptSectionRecord
} from "@content-growth/types";

export const SCRIPT_DIVERSITY_HISTORY_LIMIT = 30;
export const SCRIPT_DIVERSITY_MAX_ATTEMPTS = 3;
export const SCRIPT_SIMILARITY_LIMIT = 0.78;
export const HOOK_SIMILARITY_LIMIT = 0.72;

type ScriptCandidate = {
  title: string;
  hook: string;
  sections: VideoScriptSectionRecord[];
  cta: string;
};

export interface ScriptDiversityEvaluation {
  passed: boolean;
  maxScriptSimilarity: number;
  maxHookSimilarity: number;
  closestScriptId: string | null;
}

const hookPatterns = [
  "直接点名具体人群和问题",
  "先展示可验证结果，再解释过程",
  "用选择误区切入",
  "用真实使用动作切入",
  "用购买顾虑问答切入",
  "用三项检查清单切入",
  "用使用前后的状态差异切入",
  "用细节特写和判断标准切入"
];

const pacingProfiles = [
  "快开场，主体用三个短镜头连续证明",
  "结果先行，随后完整展示一次使用过程",
  "问答节奏，每个顾虑对应一个证据镜头",
  "清单节奏，逐项展示可验证细节"
];

const ctaPatterns = [
  "点击商品卡查看是否适合自己的场景",
  "评论一个与商品相关的关键词",
  "私信咨询自己的具体使用场景",
  "收藏这套选择或使用方法"
];

export function selectLeastUsedAngle(
  angles: ContentAngle[],
  history: Pick<VideoScriptRecord, "angleId">[]
): ContentAngle | null {
  if (angles.length === 0) return null;
  const counts = new Map<string, number>();
  for (const item of history) {
    if (item.angleId) counts.set(item.angleId, (counts.get(item.angleId) ?? 0) + 1);
  }
  return angles.reduce((selected, angle) => {
    const selectedCount = counts.get(selected.id) ?? 0;
    const angleCount = counts.get(angle.id) ?? 0;
    return angleCount < selectedCount ? angle : selected;
  });
}

export function buildVariationPlan(
  product: ProductDetail,
  historyCount: number,
  attempt: number,
  creativeDirection?: string
): Record<string, unknown> {
  const variantIndex = Math.max(0, historyCount) + Math.max(0, attempt - 1);
  const audience = product.audiences[variantIndex % Math.max(product.audiences.length, 1)] ?? null;
  const scenario = product.scenarios[variantIndex % Math.max(product.scenarios.length, 1)] ?? null;
  const sellingPoint = product.sellingPoints[variantIndex % Math.max(product.sellingPoints.length, 1)] ?? null;
  return {
    variant_index: variantIndex,
    creative_direction: creativeDirection?.trim() || null,
    target_audience: audience,
    shooting_scenario: scenario,
    primary_selling_point: sellingPoint,
    hook_pattern: hookPatterns[variantIndex % hookPatterns.length],
    pacing_profile: pacingProfiles[variantIndex % pacingProfiles.length],
    cta_pattern: ctaPatterns[variantIndex % ctaPatterns.length],
    required_difference:
      "必须同时改变开场表达、论证顺序和镜头提示，不能只替换同义词或标题。"
  };
}

export function buildDiversityContext(
  history: VideoScriptRecord[],
  previousEvaluation?: ScriptDiversityEvaluation
): Record<string, unknown> {
  const recent = history.slice(0, SCRIPT_DIVERSITY_HISTORY_LIMIT);
  return {
    hard_gate: true,
    recent_count: recent.length,
    recent_scripts: recent.map((script) => ({
      id: script.id,
      angle: script.angleTitle,
      title: script.title,
      hook: script.hook,
      section_order: script.sections.map((section) => section.name),
      cta: script.cta
    })),
    rejected_candidate: previousEvaluation?.passed === false
      ? {
          closest_script_id: previousEvaluation.closestScriptId,
          script_similarity: previousEvaluation.maxScriptSimilarity,
          hook_similarity: previousEvaluation.maxHookSimilarity,
          instruction: "上一候选未通过差异门槛，必须更换创作路径后重新生成。"
        }
      : null
  };
}

export function evaluateScriptDiversity(
  candidate: ScriptCandidate,
  history: VideoScriptRecord[]
): ScriptDiversityEvaluation {
  if (history.length === 0) {
    return {
      passed: true,
      maxScriptSimilarity: 0,
      maxHookSimilarity: 0,
      closestScriptId: null
    };
  }

  const candidateText = buildCandidateText(candidate);
  let maxScriptSimilarity = 0;
  let maxHookSimilarity = 0;
  let closestScriptId: string | null = null;

  for (const script of history.slice(0, SCRIPT_DIVERSITY_HISTORY_LIMIT)) {
    const scriptSimilarity = textSimilarity(candidateText, script.scriptText);
    const hookSimilarity = textSimilarity(candidate.hook, script.hook);
    if (scriptSimilarity > maxScriptSimilarity) {
      maxScriptSimilarity = scriptSimilarity;
      closestScriptId = script.id;
    }
    maxHookSimilarity = Math.max(maxHookSimilarity, hookSimilarity);
  }

  return {
    passed:
      maxScriptSimilarity < SCRIPT_SIMILARITY_LIMIT
      && maxHookSimilarity < HOOK_SIMILARITY_LIMIT,
    maxScriptSimilarity: roundScore(maxScriptSimilarity),
    maxHookSimilarity: roundScore(maxHookSimilarity),
    closestScriptId
  };
}

export function textSimilarity(left: string, right: string): number {
  const normalizedLeft = normalizeText(left);
  const normalizedRight = normalizeText(right);
  if (!normalizedLeft || !normalizedRight) return 0;
  if (normalizedLeft === normalizedRight) return 1;
  const shingleSize = Math.min(normalizedLeft.length, normalizedRight.length) < 12 ? 2 : 3;
  const leftShingles = buildShingleCounts(normalizedLeft, shingleSize);
  const rightShingles = buildShingleCounts(normalizedRight, shingleSize);
  let overlap = 0;
  let leftCount = 0;
  let rightCount = 0;
  for (const count of leftShingles.values()) leftCount += count;
  for (const count of rightShingles.values()) rightCount += count;
  for (const [shingle, count] of leftShingles) {
    overlap += Math.min(count, rightShingles.get(shingle) ?? 0);
  }
  return (2 * overlap) / Math.max(1, leftCount + rightCount);
}

function buildCandidateText(candidate: ScriptCandidate): string {
  return [
    candidate.title,
    candidate.hook,
    ...candidate.sections.flatMap((section) => [section.name, section.voiceover, section.visualHint]),
    candidate.cta
  ].join("\n");
}

function normalizeText(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function buildShingleCounts(value: string, size: number): Map<string, number> {
  const counts = new Map<string, number>();
  if (value.length <= size) {
    counts.set(value, 1);
    return counts;
  }
  for (let index = 0; index <= value.length - size; index += 1) {
    const shingle = value.slice(index, index + size);
    counts.set(shingle, (counts.get(shingle) ?? 0) + 1);
  }
  return counts;
}

function roundScore(value: number): number {
  return Math.round(value * 1_000) / 1_000;
}
