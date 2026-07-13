# Batch Generation Prompt

Version: 0.1.0

## 用途
为单商品批量生成多个内容方向、脚本和素材包任务。

## 输入字段
- product_profile
- generation_count
- duration_options
- category_templates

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
