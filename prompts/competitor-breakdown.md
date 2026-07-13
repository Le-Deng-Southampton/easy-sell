# Competitor Breakdown Prompt

Version: 0.1.0

## 用途
拆解用户提供的公开竞品参考内容的表达结构，不复制原文。

## 输入字段
- reference_title
- reference_speech
- reference_subtitles
- reference_cover_copy
- user_provided_metrics

## 输出格式
返回 JSON：

```json
{
  "hook_type": "string",
  "structure_steps": ["string"],
  "selling_point_order": ["string"],
  "conversion_pattern": "string",
  "structure_tags": ["string"],
  "do_not_copy_notes": ["string"]
}
```

## 风险提示
只参考结构，不复制竞品标题、字幕、口播、画面和品牌表达。
