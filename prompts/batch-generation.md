# Batch Generation Prompt

Version: 0.2.0

## 用途
为单商品批量生成多个内容方向、脚本和素材包任务。

## 输入字段
- product_profile
- generation_count
- duration_options
- category_templates
- user_feedback：此前对内容方向的“继续探索 / 减少这类”反馈及原因

## 反馈闭环

- 优先延展 `preferred_directions`，但必须使用新的原创表达，不能只改标题。
- 避免重复 `avoided_directions`；确需覆盖相同主题时，必须更换人群、场景或论证方式。
- 反馈只影响创作偏好，不能覆盖商品事实、合规要求或素材授权边界。
- 没有历史反馈时按常规多样化策略生成。

## 输出格式
返回 JSON：

```json
{
  "batch_items": [
    {
      "angle": "string",
      "duration_seconds": 30,
      "script_brief": "string"
    }
  ]
}
```

## 风险提示
批量生成同样需要执行合规和相似度检查。
