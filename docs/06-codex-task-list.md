# Codex Task List

| 模块 | 状态 | 说明 |
|---|---|---|
| M00 项目初始化与商业基础结构 | done | monorepo、Web、Worker、Desktop、packages、Prisma、docs、prompts 已创建 |
| M01 用户登录、组织空间与权限基础 | done | 登录、注册、退出、会话 Cookie、组织空间、成员角色和基础权限校验已接入 |
| M02 商品档案管理 | done | 商品页面已接入创建、编辑、删除和刷新；CRUD API 已接入 Prisma，并支持无数据库时内存演示降级 |
| M03 商品图片上传与对象存储 | done | 商品图片上传、预览、删除、本地对象存储和 `/uploads/*` 读取路由已实现 |
| M04 竞品参考内容录入 | done | 竞品参考页面已接入商品选择、手动录入、列表、编辑、删除和 CRUD API |
| M05-M11 AI 生成主链路 | done | 商品分析、内容角度、脚本生成、分镜/字幕/封面/拍摄清单、合规与相似度检查已接入同步主链路 |
| M10 素材包保存与导出 | done | `/packages` 已接入真实素材包创建、快照保存、列表详情、Markdown 导出和导出文件读取 |
| M12 Prompt 与 GenerationRun 管理 | done | Prompt 文件列表、版本创建/激活、GenerationRun 查询、模型用量汇总和后台页面已接入；生成主链路会记录 `promptVersionId` |
| M16 额度套餐 | done | 套餐列表、当前订阅、额度余额、用量流水、套餐切换和生成/导出入口扣减已接入 |
| M18 管理后台 | done | Prompt、GenerationRun、用户/组织状态、套餐入口、功能开关、系统设置和审计日志管理已接入 |
| M23 Electron 桌面端 | done | Electron 启动配置、smoke 验证、Windows win-unpacked 和 NSIS 安装包打包已验证 |
| M24 私有化部署文档 | done | 初始文档已创建 |

后续继续按模块推进，并在完成后更新本文件和 `docs/07-dev-log.md`。
## 2026-07-07 补充

| 模块 | 状态 | 说明 |
|---|---|---|
| M04/M05 竞品 AI 拆解 | done | `/api/competitors/[id]/breakdown` 已接入 Prompt、AI Provider、GenerationRun、ModelUsage、AnalysisRun、结构标签回填、额度扣减和页面按钮 |
## 2026-07-07 补充

| 模块 | 状态 | 说明 |
|---|---|---|
| M08 脚本历史版本、重新生成与局部改写 | done | `/api/scripts/[id]/versions`、`/regenerate`、`/rewrite` 已接入；重新生成和局部改写会推进 `script_versions`，改写写入 `rewrite_records` 并纳入 `rewrite_generation` 额度 |
## 2026-07-09 补充

| 模块 | 状态 | 说明 |
|---|---|---|
| M13 模板库 | done | `/templates` 已接入真实模板库；`/api/templates` 和 `/api/templates/[kind]/[id]` 支持类目结构、卖点库、人群库、场景库、品牌语气的读取、新增和删除，支持 Prisma 与内存演示降级 |
