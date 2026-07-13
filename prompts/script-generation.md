# Script Generation Prompt

Version: 0.1.0

## 用途
生成 30 秒 / 60 秒 / 90 秒原创短视频脚本。

## 输入字段
- product_profile
- selected_angle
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
