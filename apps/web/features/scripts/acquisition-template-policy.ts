import type { ProductDetail } from "@content-growth/types";

export type AcquisitionTemplateId = "pain_stop" | "proof_first" | "three_proofs";

export interface AcquisitionTemplate {
  id: AcquisitionTemplateId;
  name: string;
  conversionGoal: string;
  timeline: string[];
  hookRule: string;
  ctaRule: string;
}

const templates: Record<AcquisitionTemplateId, AcquisitionTemplate> = {
  pain_stop: {
    id: "pain_stop",
    name: "痛点截停型",
    conversionGoal: "让明确遇到该问题的人继续观看并完成一个低门槛行动",
    timeline: ["0-3秒：点名人群和具体痛点", "3-8秒：展示真实问题场景", "8-20秒：商品解决动作与核心证据", "20-26秒：适用边界或购买顾虑", "26-30秒：一个行动指令"],
    hookRule: "直接说人群和具体问题，不使用空泛反问、夸张承诺或假装用户评价",
    ctaRule: "只选择点击商品卡、评论关键词或私信咨询中的一个，不同时索取多个动作"
  },
  proof_first: {
    id: "proof_first",
    name: "效果证明型",
    conversionGoal: "用真实可拍证据降低用户对效果的怀疑",
    timeline: ["0-3秒：真实结果先行", "3-8秒：交代使用前状态", "8-20秒：完整操作过程", "20-26秒：结果特写与适用边界", "26-30秒：一个行动指令"],
    hookRule: "首屏必须是用户素材能证明的结果，不虚构前后对比或数据",
    ctaRule: "引导用户查看商品详情或咨询是否适合自己的场景，只保留一个动作"
  },
  three_proofs: {
    id: "three_proofs",
    name: "三证据成交型",
    conversionGoal: "用三个可拍、可验证的卖点帮助已有兴趣的用户完成选择",
    timeline: ["0-3秒：点名适用人群和选择问题", "3-20秒：依次展示三个证据卖点", "20-26秒：消除一个主要购买顾虑", "26-30秒：一个行动指令"],
    hookRule: "开场提出选择标准，不说全网最好、必买或销量第一",
    ctaRule: "只引导一个可执行下一步，不使用虚假稀缺或倒计时"
  }
};

const comparisonCategories = /清洁|去污|收纳|整理|除尘|洗护|修复|打磨|园艺/;

export function selectAcquisitionTemplate(product: ProductDetail): AcquisitionTemplate {
  const authorizedEvidenceCount = product.media.filter(
    (item) => item.source === "user_upload" && item.authorizationConfirmed
  ).length;
  const searchableText = [
    product.name,
    product.category,
    ...product.sellingPoints.flatMap((item) => [item.title, item.description])
  ].join(" ");

  if (authorizedEvidenceCount >= 2 && comparisonCategories.test(searchableText)) {
    return templates.proof_first;
  }
  if (product.sellingPoints.length >= 3) {
    return templates.three_proofs;
  }
  return templates.pain_stop;
}
