# 数据库设计

数据库使用 PostgreSQL + Prisma。完整 schema 位于 `prisma/schema.prisma`。

核心域：

- 用户与组织：`users`, `organizations`, `organization_members`, `roles`, `permissions`
- 商品：`products`, `product_images`, `product_selling_points`, `product_audiences`, `product_scenarios`
- 竞品：`competitor_references`, `competitor_contents`, `competitor_metrics`, `competitor_structure_tags`
- 分析与策略：`analysis_runs`, `product_analysis_results`, `positioning_matrices`, `content_angles`
- 脚本与素材：`video_scripts`, `script_versions`, `shot_plans`, `subtitle_blocks`, `cover_copies`, `shooting_checklists`, `asset_packages`, `asset_package_items`, `export_jobs`
- AI 与任务：`generation_runs`, `prompt_templates`, `prompt_versions`, `model_usage_logs`, `job_runs`
- 商业化：`plans`, `subscriptions`, `usage_ledger`, `payment_orders`, `invoices`
- 系统与交付：`feature_flags`, `system_settings`, `desktop_client_versions`, `private_deployment_configs`

规则：

- 数据库变更必须同步更新本文档。
- 迁移前说明原因和影响范围。
- AI 调用必须记录到 `generation_runs`。
- 后台队列任务必须记录到 `job_runs`。
