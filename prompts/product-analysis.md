# Product Analysis Prompt

Version: 0.1.0

## 用途
基于商品资料生成商品优劣势分析、购买理由、用户顾虑和短视频内容机会。

## 输入字段
- product_name
- category
- price
- selling_points
- audiences
- scenarios
- brand_tone

## 输出格式
返回 JSON：

```json
{
  "advantages": ["string"],
  "weaknesses": ["string"],
  "buying_reasons": ["string"],
  "customer_concerns": ["string"],
  "content_opportunities": ["string"],
  "risk_notes": ["string"]
}
```

## 风险提示
食品、美妆、母婴、保健品等类目避免绝对化、医疗化和未经证实数据表达。
