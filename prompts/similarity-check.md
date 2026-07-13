# Similarity Check Prompt

Version: 0.1.0

## 用途
检查生成脚本是否过度接近竞品参考文本。

## 输入字段
- competitor_text
- generated_script

## 输出格式
返回 JSON：

```json
{
  "similarity_score": 0,
  "risk_level": "low|medium|high",
  "overlapping_phrases": ["string"],
  "rewrite_suggestions": ["string"]
}
```

## 风险提示
不得输出竞品原文的长段复制结果。
