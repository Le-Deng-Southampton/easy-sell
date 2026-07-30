import assert from "node:assert/strict";
import { test } from "node:test";
import type { ContentAngle, VideoScriptRecord } from "@content-growth/types";
import {
  buildVariationPlan,
  evaluateScriptDiversity,
  selectLeastUsedAngle,
  textSimilarity
} from "./script-diversity-policy";

function script(patch: Partial<VideoScriptRecord> = {}): VideoScriptRecord {
  return {
    id: "script-1",
    productId: "product-1",
    productName: "桌面收纳盒",
    angleId: "angle-1",
    angleTitle: "痛点对比",
    durationSeconds: 30,
    title: "桌面收纳",
    hook: "桌面总是很乱的人，先看这个收纳动作。",
    sections: [{ name: "证明", voiceover: "把零散小物放进分区。", visualHint: "展示分区收纳过程" }],
    cta: "点击商品卡查看尺寸。",
    riskNotes: [],
    scriptText: "桌面总是很乱的人，先看这个收纳动作。把零散小物放进分区。点击商品卡查看尺寸。",
    status: "draft",
    generationRunId: null,
    model: "test",
    versionNo: 1,
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
    ...patch
  };
}

test("identical scripts fail the diversity hard gate", () => {
  const history = script();
  const evaluation = evaluateScriptDiversity({
    title: history.title,
    hook: history.hook,
    sections: history.sections,
    cta: history.cta
  }, [history]);

  assert.equal(evaluation.passed, false);
  assert.equal(evaluation.maxHookSimilarity, 1);
  assert.equal(evaluation.closestScriptId, history.id);
});

test("meaningfully different hooks and structures pass", () => {
  const evaluation = evaluateScriptDiversity({
    title: "买收纳盒先量三个位置",
    hook: "别急着选容量，先量抽屉深度、桌边宽度和常用物高度。",
    sections: [
      { name: "测量", voiceover: "用尺子依次记录三个尺寸。", visualHint: "俯拍尺子与桌面" },
      { name: "匹配", voiceover: "再按每天取用频率安排分区。", visualHint: "逐格摆放常用物" }
    ],
    cta: "收藏这套测量顺序。"
  }, [script()]);

  assert.equal(evaluation.passed, true);
});

test("automatic angle selection prefers the least used option", () => {
  const angles: ContentAngle[] = [
    { id: "angle-1", title: "痛点", reason: "", riskNote: "" },
    { id: "angle-2", title: "证据", reason: "", riskNote: "" },
    { id: "angle-3", title: "问答", reason: "", riskNote: "" }
  ];
  const history = [
    script({ id: "one", angleId: "angle-1" }),
    script({ id: "two", angleId: "angle-1" }),
    script({ id: "three", angleId: "angle-2" })
  ];

  assert.equal(selectLeastUsedAngle(angles, history)?.id, "angle-3");
});

test("variation plans rotate creative dimensions without user settings", () => {
  const product = {
    id: "product-1",
    name: "桌面收纳盒",
    category: "家居",
    price: "",
    audience: "",
    scenario: "",
    brandTone: "",
    status: "ready" as const,
    images: [],
    media: [],
    sellingPoints: [
      { id: "selling-1", title: "分区", description: "" },
      { id: "selling-2", title: "抽拉", description: "" }
    ],
    audiences: [
      { id: "audience-1", name: "学生", painPoints: [] },
      { id: "audience-2", name: "办公人群", painPoints: [] }
    ],
    scenarios: [
      { id: "scenario-1", name: "书桌", description: "" },
      { id: "scenario-2", name: "办公室", description: "" }
    ],
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString()
  };

  const first = buildVariationPlan(product, 0, 1);
  const second = buildVariationPlan(product, 1, 1);
  assert.notDeepEqual(first, second);
});

test("text similarity ignores punctuation-only differences", () => {
  assert.equal(textSimilarity("先看尺寸，再下单！", "先看尺寸再下单"), 1);
});
