# 模块地图

| 模块 | 页面 | API | 数据表 | Prompt | 队列 |
|---|---|---|---|---|---|
| M00 基础结构 | `/dashboard` | `/api/health` | `system_settings`,`feature_flags` | 无 | 基础队列 |
| M01 用户组织权限 | `/login`,`/team` | `/api/auth/*`,`/api/organizations/*` | `users`,`organizations`,`roles` | 无 | 无 |
| M02 商品档案 | `/products` | `/api/products/*` | `products`,`product_*` | 无 | 无 |
| M04 竞品参考 | `/competitors` | `/api/competitors/*` | `competitor_*` | 无 | 无 |
| M05 商品分析 | `/analysis` | `/api/products/[id]/analysis` | `analysis_runs`,`product_analysis_results` | `product-analysis.md` | `ai-generation` |
| M08 脚本生成 | `/scripts` | `/api/products/[id]/scripts` | `video_scripts`,`script_versions` | `script-generation.md` | `ai-generation` |
| M10 素材包 | `/packages` | `/api/packages/*` | `asset_packages`,`export_jobs` | 无 | `export` |
| M11 合规相似度 | `/scripts` | `/api/scripts/[id]/compliance-check` | `compliance_findings`,`similarity_checks` | `compliance-check.md` | `compliance` |
| M18 管理后台 | `/admin` | `/api/admin/*` | `admin_logs`,`prompt_*`,`plans` | 全部 | 查询队列状态 |
| M23 桌面客户端 | Electron | `/api/desktop/version` | `desktop_client_versions` | 无 | 无 |

开发新模块前，先确认本表的页面、API、数据表、Prompt 和队列边界。
