# Platform Rewrite Prompt

Version: 0.1.0

## 用途
将脚本改写为不同平台的表达风格，例如抖音、小红书、视频号。

## 输入字段
- script_text
- target_platform
- brand_voice
- compliance_notes

## 输出格式
返回 JSON：

```json
{
  "platform": "string",
  "rewritten_script": "string",
  "style_notes": ["string"],
  "risk_notes": ["string"]
}
```

## 风险提示
平台改写不能改变商品事实，不能增加未经证实的功效或数据。
