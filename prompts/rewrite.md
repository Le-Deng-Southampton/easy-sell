# Rewrite Prompt

Version: 0.1.0

## 用途
对局部脚本、风险表达或品牌语气进行改写。

## 输入字段
- source_text
- rewrite_goal
- brand_voice
- compliance_findings

## 输出格式
返回 JSON：

```json
{
  "rewritten_text": "string",
  "changes": ["string"],
  "risk_reduction_notes": ["string"]
}
```

## 风险提示
改写后仍需保持原创，不做竞品内容近似改写。
