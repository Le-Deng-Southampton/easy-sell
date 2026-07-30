import type { GenerationType } from "@content-growth/types";
import {
  finalizeGovernedGeneration,
  prepareGovernedGeneration,
  type GovernanceMetadata
} from "@content-growth/governance";
import {
  AiProviderConfigurationError,
  OpenAiResponsesProvider,
  resolveAiProviderName
} from "./openai-responses";
import { DeepSeekChatProvider } from "./deepseek-chat";

export {
  AiProviderConfigurationError,
  AiProviderRequestError,
  OpenAiResponsesProvider,
  getAiProviderStatus,
  resolveAiProviderName,
  type AiProviderStatus,
  type OpenAiResponsesProviderOptions
} from "./openai-responses";
export {
  DeepSeekChatProvider,
  deepSeekModel,
  readDeepSeekApiKey,
  type DeepSeekChatProviderOptions
} from "./deepseek-chat";

export interface AiGenerateInput {
  type: GenerationType;
  promptName: string;
  promptVersion: string;
  systemPrompt?: string;
  input: Record<string, unknown>;
}

export interface AiGenerateResult {
  model: string;
  output: Record<string, unknown>;
  usage: {
    inputTokens: number;
    outputTokens: number;
    costCents: number;
  };
  governance?: GovernanceMetadata;
}

export interface AiProvider {
  name: string;
  generate(input: AiGenerateInput): Promise<AiGenerateResult>;
}

export class MockAiProvider implements AiProvider {
  name = "mock";

  async generate(input: AiGenerateInput): Promise<AiGenerateResult> {
    return {
      model: "mock-commercial-model",
      output: buildMockOutput(input),
      usage: {
        inputTokens: JSON.stringify(input.input).length,
        outputTokens: 900,
        costCents: 0
      }
    };
  }
}

export class GovernedAiProvider implements AiProvider {
  name: string;

  constructor(private readonly delegate: AiProvider) {
    this.name = `governed:${delegate.name}`;
  }

  async generate(input: AiGenerateInput): Promise<AiGenerateResult> {
    const prepared = prepareGovernedGeneration({
      generationType: input.type,
      promptName: input.promptName,
      promptVersion: input.promptVersion,
      systemPrompt: input.systemPrompt,
      input: input.input
    });
    const generated = await this.delegate.generate({
      ...input,
      systemPrompt: prepared.systemPrompt,
      input: prepared.input
    });
    const finalized = finalizeGovernedGeneration({
      generationType: input.type,
      systemPrompt: prepared.systemPrompt,
      output: generated.output,
      provenance: prepared.provenance
    });
    return {
      ...generated,
      output: finalized.output,
      governance: finalized.metadata
    };
  }
}

export function createAiProvider(provider?: string): AiProvider {
  const resolvedProvider = resolveAiProviderName(provider);
  switch (resolvedProvider) {
    case "mock":
      return new GovernedAiProvider(new MockAiProvider());
    case "openai":
    case "openai-responses":
      return new GovernedAiProvider(new OpenAiResponsesProvider());
    case "deepseek":
    case "deepseek-chat":
      return new GovernedAiProvider(new DeepSeekChatProvider());
    default:
      throw new AiProviderConfigurationError(`Unsupported AI_PROVIDER: ${resolvedProvider}`);
  }
}

function buildMockOutput(input: AiGenerateInput): Record<string, unknown> {
  const productName = String(input.input.productName ?? "示例商品");
  switch (input.type) {
    case "product_analysis":
      return {
        advantages: ["卖点清晰", "适合短视频场景演示", "可形成差异化表达"],
        weaknesses: ["需要补充真实用户反馈", "功效类表达需谨慎"],
        buyingReasons: ["解决明确痛点", "价格信息透明", "可通过场景增强信任"],
        customerConcerns: ["是否适合自身情况", "效果是否被夸大", "使用步骤是否复杂"],
        opportunities: [`围绕 ${productName} 的使用场景做前后对比`],
        contentOpportunities: [`围绕 ${productName} 的使用场景做前后对比`, "用真实步骤解释卖点", "以风险提醒增强可信度"],
        riskNotes: ["避免绝对化承诺", "避免医疗化或未经证实功效表达"]
      };
    case "content_angle_generation":
      return {
        angles: [
          {
            title: "痛点对比：从使用困扰到明确解决步骤",
            reason: `${productName} 的卖点适合用短视频场景呈现，开场痛点明确。`,
            target_audience: "对该类目有明确需求但担心踩坑的人群",
            shooting_scene: "真实使用环境、近景质地或步骤演示",
            risk_note: "避免夸大前后变化，强调个人体验和使用建议。"
          },
          {
            title: "流程演示：三步讲清为什么适合这个场景",
            reason: "把功能点拆成动作步骤，便于拍摄和复用。",
            target_audience: "需要快速理解产品使用方法的新用户",
            shooting_scene: "桌面开箱、手部操作、结果特写",
            risk_note: "只描述可验证信息，不使用绝对化表达。"
          },
          {
            title: "避坑解释：同类选择时先看这几个细节",
            reason: "从购买顾虑出发，适合建立专业感和信任。",
            target_audience: "对同类商品有比较需求的用户",
            shooting_scene: "对比清单、局部细节、口播解释",
            risk_note: "不攻击竞品，不复用竞品原文和画面。"
          }
        ]
      };
    case "competitor_breakdown":
      return {
        hook: "用痛点开场并快速给出场景",
        structure: ["痛点提示", "商品出现", "核心卖点", "使用证明", "行动引导"],
        reusablePattern: "参考结构，不复用竞品原文"
      };
    case "script_generation": {
      const durationSeconds = Number(input.input.durationSeconds ?? input.input.duration_seconds ?? 30);
      const variationPlan = readRecord(input.input.variation_plan);
      const rawVariantIndex = Number(variationPlan.variant_index ?? input.input.diversity_attempt ?? 0);
      const variantIndex = Number.isFinite(rawVariantIndex) ? Math.max(0, Math.floor(rawVariantIndex)) : 0;
      const direction = String(
        input.input.creative_direction
        ?? variationPlan.creative_direction
        ?? readRecord(input.input.selected_angle).title
        ?? "真实场景"
      ).trim();
      const audience = String(readRecord(variationPlan.target_audience).name ?? "正在比较同类商品的人").trim();
      const scenario = String(readRecord(variationPlan.shooting_scenario).name ?? "日常使用场景").trim();
      const sellingPoint = String(readRecord(variationPlan.primary_selling_point).title ?? "核心卖点").trim();
      const hookVariants = [
        `${audience}先别急着下单，看看 ${scenario} 里最容易忽略的这个细节。`,
        `先看结果：在 ${scenario} 里，这一步能不能做好，关键看 ${sellingPoint}。`,
        `选 ${productName} 容易踩什么坑？先用一个真实动作验证 ${sellingPoint}。`,
        `把镜头拉近，${productName} 是否适合你，先检查 ${sellingPoint} 这一处。`
      ];
      const sectionVariants = [
        [
          {
            name: "问题现场",
            voiceover: `先还原 ${audience} 在 ${scenario} 中遇到的具体问题。`,
            visual_hint: `近景展示 ${scenario} 的真实状态，不使用空泛情绪镜头。`
          },
          {
            name: "动作证明",
            voiceover: `用一次完整操作说明 ${productName} 的 ${sellingPoint} 如何作用于这个问题。`,
            visual_hint: `连续展示商品细节、手部动作和可验证结果。`
          },
          {
            name: "适用边界",
            voiceover: "说明适合与不适合的情况，让用户按自己的条件判断。",
            visual_hint: "用简短清单收束，不制造稀缺或夸张效果。"
          }
        ],
        [
          {
            name: "结果先行",
            voiceover: `先展示 ${scenario} 中可以被素材证明的结果，再交代使用前状态。`,
            visual_hint: "结果特写开场，随后切回完整环境。"
          },
          {
            name: "过程拆解",
            voiceover: `分步骤展示 ${productName}，重点验证 ${sellingPoint}，不省略关键动作。`,
            visual_hint: "俯拍、侧面和细节近景依次说明过程。"
          },
          {
            name: "购买判断",
            voiceover: `给 ${audience} 一个可以自行核对的选择标准。`,
            visual_hint: "商品与判断清单同屏收束。"
          }
        ],
        [
          {
            name: "误区提醒",
            voiceover: `先指出在 ${scenario} 中只看表面参数容易忽略的问题。`,
            visual_hint: "错误示范一闪而过，立即切换到正确检查动作。"
          },
          {
            name: "细节核对",
            voiceover: `围绕 ${sellingPoint} 展示两个可观察细节，再说明 ${productName} 的适用条件。`,
            visual_hint: "两个局部特写配合刻度、动作或真实物品参照。"
          },
          {
            name: "克制结论",
            voiceover: "不替用户做决定，只给出适用场景和下一步核对方法。",
            visual_hint: "回到完整使用场景并停留在关键细节。"
          }
        ],
        [
          {
            name: "人群问答",
            voiceover: `${audience}最常问的问题是：${productName} 在 ${scenario} 中是否真的方便？`,
            visual_hint: "问题字幕配真实场景全景。"
          },
          {
            name: "三项验证",
            voiceover: `依次看操作、细节和结果，第二项重点检查 ${sellingPoint}。`,
            visual_hint: "三个短镜头按一、二、三编号展示。"
          },
          {
            name: "行动建议",
            voiceover: "根据自己的尺寸、频率或使用条件再做选择。",
            visual_hint: "最终检查清单与商品同框。"
          }
        ]
      ];
      return {
        title: `${productName}｜${direction}｜${durationSeconds} 秒`,
        duration_seconds: durationSeconds,
        hook: hookVariants[variantIndex % hookVariants.length],
        sections: sectionVariants[variantIndex % sectionVariants.length],
        cta: String(variationPlan.cta_pattern ?? "收藏这套判断方法，下次选择时直接对照。"),
        risk_notes: ["不要复制竞品原文", "避免绝对化和医疗化表达", "效果描述需基于真实可验证信息"]
      };
    }
    case "shot_plan_generation":
      return {
        shots: [
          {
            index: 1,
            duration: "0-3s",
            visual: "真实使用场景近景开场",
            action: "展示用户遇到的问题或使用前状态",
            voiceover: "你是不是也遇到这个使用场景？"
          },
          {
            index: 2,
            duration: "3-12s",
            visual: `${productName} 产品细节和一次完整使用动作`,
            action: "用手部操作展示关键步骤，不夸大效果",
            voiceover: `这一步重点看 ${productName} 的核心卖点。`
          },
          {
            index: 3,
            duration: "12-25s",
            visual: "使用过程、细节特写和场景结果",
            action: "结合口播解释适合的人群和场景",
            voiceover: "根据自己的情况选择，不需要盲目跟风。"
          },
          {
            index: 4,
            duration: "25-30s",
            visual: "商品和场景收束画面",
            action: "给出收藏或评论引导",
            voiceover: "收藏这套选择思路，下次可以直接对照。"
          }
        ],
        subtitles: ["你是不是也遇到这个使用场景？", `重点看 ${productName} 的核心卖点`, "根据自己的情况选择", "收藏这套选择思路"],
        cover_copies: [`${productName} 怎么选`, "先看这几个细节", "真实场景使用思路"],
        shooting_checklist: ["商品主体与包装", "真实使用场景", "手部操作特写", "补光或自然光", "干净背景", "合规风险复核"]
      };
    case "rewrite_generation":
      return {
        rewritten_text: `改写：${String(input.input.source_text ?? "").trim() || `${productName} 原创表达`}`,
        changes: ["保留原意", "降低相似表达风险", "强化品牌语气"],
        risk_reduction_notes: ["避免复制竞品原文", "避免绝对化承诺"]
      };
    case "platform_rewrite": {
      const platforms = Array.isArray(input.input.target_platforms)
        ? (input.input.target_platforms as unknown[]).map(String)
        : ["douyin", "xhs", "kuaishou"];
      return {
        variants: platforms.map((platform) => ({
          platform,
          title: `${productName} ${platform} 改写版`,
          hook: `${platform} 开场：先用真实场景提出需求，再引出 ${productName}。`,
          body: [
            `围绕 ${productName} 的核心卖点重写为 ${platform} 的内容节奏。`,
            "保留合规边界，不使用绝对化、医疗化或贬低竞品表达。",
            "结尾给出自然行动引导。"
          ],
          cta: "按自己的需求理性选择，先收藏这版脚本。",
          hashtags: [`#${productName}`, "#短视频脚本", "#内容改写"],
          notes: [`适配 ${platform} 的内容节奏和互动语气。`]
        }))
      };
    }
    case "batch_generation": {
      const count = Math.max(1, Math.min(Number(input.input.generation_count ?? input.input.generationCount ?? 3), 8));
      const durations = Array.isArray(input.input.duration_options ?? input.input.durationOptions)
        ? ((input.input.duration_options ?? input.input.durationOptions) as unknown[]).map(Number).filter((duration) => duration === 30 || duration === 60 || duration === 90)
        : [30, 60, 90];
      const feedback = readRecord(input.input.user_feedback);
      const preferredAngles = readFeedbackAngles(feedback.preferred_directions);
      const avoidedAngles = readFeedbackAngles(feedback.avoided_directions);
      const rawFeedbackSignalsUsed = Number(feedback.signals_used ?? 0);
      const feedbackSignalsUsed = Number.isFinite(rawFeedbackSignalsUsed) ? Math.max(0, rawFeedbackSignalsUsed) : 0;
      const baseAngles = ["痛点对比", "流程演示", "避坑清单", "场景种草", "细节证明", "人群问答", "使用前后", "清单收藏"];
      const availableBaseAngles = baseAngles.filter(
        (angle) => !avoidedAngles.some((avoided) => angle.includes(avoided) || avoided.includes(angle))
      );
      const candidateAngles = dedupeStrings([
        ...preferredAngles.map((angle) => `延展方向：${angle}`),
        ...availableBaseAngles
      ]);
      return {
        batch_items: Array.from({ length: count }, (_, index) => ({
          angle: candidateAngles[index] ?? `批量方向 ${index + 1}`,
          duration_seconds: durations[index % durations.length] ?? 30,
          script_brief: `围绕 ${productName} 的第 ${index + 1} 个差异化方向生成原创脚本。${feedbackSignalsUsed > 0 ? `本轮已吸收 ${feedbackSignalsUsed} 条用户反馈。` : ""}`
        }))
      };
    }
    default:
      return {
        summary: `${input.promptName} 已生成模拟结构化结果`,
        items: ["可用于页面联调", "可替换为真实模型供应商"]
      };
  }
}

function readRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function readFeedbackAngles(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => readRecord(item))
    .map((item) => String(item.angle ?? "").trim())
    .filter(Boolean)
    .slice(0, 8);
}

function dedupeStrings(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.toLowerCase();
    if (!key || seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
