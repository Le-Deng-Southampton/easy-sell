# Future Integrations

第三方能力通过 Provider Adapter 接入，不自研底层模型。

## 视频相关

- 图文生视频：`video_generation_jobs`
- 数字人口播：`digital_human_jobs`
- 自动剪辑：`auto_editing_jobs`

## 内容相关

- 多平台改写：`platform_rewrite_jobs`
- 企业私有 Prompt：`prompt_versions` + org scope
- 私有商品知识库：`private_knowledge_bases`
- 数据复盘推荐：基础反馈闭环已通过 `data_review_reports` 接入批量生成；真实投放指标与自动推荐仍属后续集成

所有集成必须受 Feature Flag、套餐和额度控制。
