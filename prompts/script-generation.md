# Script Generation Prompt

Version: 0.3.0

## 用途
生成 30 秒 / 60 秒 / 90 秒原创短视频脚本。

## 输入字段
- product_profile
- selected_angle
- acquisition_template
- creative_direction
- creative_brief
- variation_plan
- diversity_context
- duration_seconds
- platform
- brand_voice
- compliance_notes

## 输出格式
返回 JSON：

```json
{
  "title": "string",
  "duration_seconds": 30,
  "hook": "string",
  "sections": [
    {
      "name": "string",
      "voiceover": "string",
      "visual_hint": "string"
    }
  ],
  "cta": "string",
  "risk_notes": ["string"]
}
```

## 风险提示
不得复制竞品文案；避免绝对化用语、虚假功效、贬低竞品和医疗化表达。

## 获客结构要求

- 严格按照 `acquisition_template.timeline` 安排 30 秒结构，但商品、人群、痛点、证据和镜头必须来自当前输入。
- 0–3 秒必须让目标人群立即知道“这条视频与我的问题有关”，不得使用空泛悬念。
- 每个卖点必须对应真实素材可展示的动作、细节或结果；素材无法证明时不得编造。
- 结尾只能保留一个低门槛行动指令，并遵守 `acquisition_template.ctaRule`。
- 模板用于提高信息匹配和转化清晰度，不得声称保证流量、销量或效果。

## 差异化硬门槛

- `creative_direction` 和 `creative_brief` 是本条内容的专属方向，必须体现在开场、论证顺序和镜头提示中。
- 严格执行 `variation_plan` 指定的人群、场景、主卖点、开场方式、节奏和行动指令；事实缺失时宁可收缩表达，不得编造。
- 查看 `diversity_context.recent_scripts`，不得复用历史脚本的开场句、段落顺序或同一组镜头提示。
- 不能只替换标题、同义词或语气词来制造差异，至少同时改变开场表达、论证顺序和镜头安排。
- 若 `diversity_context.rejected_candidate` 不为空，上一候选已被系统拒绝，必须更换创作路径后重新生成。
