# Compliance Check Prompt

Version: 0.1.0

## 用途
检查脚本、字幕、封面文案中的广告合规和平台表达风险。

## 输入字段
- category
- script_text
- subtitles
- cover_copy

## 输出格式
返回 JSON：

```json
{
  "findings": [
    {
      "risk_type": "string",
      "severity": "low|medium|high",
      "matched_text": "string",
      "reason": "string",
      "suggestion": "string"
    }
  ]
}
```

## 风险提示
风险提示只作为辅助，不替代平台审核或法律意见。
