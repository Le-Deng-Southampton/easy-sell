# Content Angle Prompt

Version: 0.1.0

## 用途
结合商品分析和竞品结构拆解，生成差异化内容角度。

## 输入字段
- product_analysis
- competitor_breakdowns
- category_templates
- brand_voice

## 输出格式
返回 JSON：

```json
{
  "angles": [
    {
      "title": "string",
      "reason": "string",
      "target_audience": "string",
      "shooting_scene": "string",
      "risk_note": "string"
    }
  ]
}
```

## 风险提示
使用“差异化机会点”或“竞品未覆盖点”，不要使用“可攻击点”。
