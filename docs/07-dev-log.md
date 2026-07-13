# Dev Log

## 2026-06-26

模块：M00 商业基础结构、M23 Electron 基础壳、M24 私有化部署文档

完成内容：
- 创建轻量 monorepo 结构。
- 创建 Web SaaS 主应用页面和基础 API。
- 创建 Prisma 商业数据模型和 seed。
- 创建 AI、Prompt、Storage、Compliance、Video Adapter 包。
- 创建 BullMQ Worker 骨架。
- 创建 Electron 桌面客户端壳应用。
- 创建 Prompt 文件和开发文档体系。

遗留问题：
- 真实认证、数据库 CRUD、额度扣减、队列任务写回数据库需分模块继续实现。
- Electron 需要安装依赖后验证启动和 Windows 打包。
- 需要接入真实 AI Provider、对象存储和支付配置。

## 2026-06-29

模块：M01 用户登录、组织空间与权限基础

完成内容：
- 新增 PBKDF2 密码哈希与 HMAC 签名 httpOnly Cookie 会话。
- 新增注册、登录、退出、当前会话、当前组织和组织成员 API。
- 注册会自动创建组织空间、Owner 角色和组织成员关系。
- 登录页、注册页、顶部导航和团队页接入真实会话。
- 商品写操作接入当前会话组织和 `products:write` 权限校验。

验证：
- `pnpm --filter @content-growth/web typecheck`
- 登录、当前会话、组织、成员、商品写入和未登录 401 联调通过。

## 2026-06-29

模块：M02 商品档案管理

完成内容：
- 新增商品数据访问层，统一封装 Prisma CRUD 与内存演示降级。
- 新增 `/api/products` 和 `/api/products/[id]`。
- 商品页面支持创建、编辑、删除、刷新和数据源提示。
- 商品档案支持基础信息、品牌语气、状态、卖点、人群和使用场景。

验证：
- `pnpm --filter @content-growth/web typecheck`

## 2026-07-07

模块：M03 商品图片上传与对象存储

完成内容：
- 商品详情类型加入 `images` 图片记录。
- 本地 Storage Adapter 支持安全路径解析、读取和删除。
- 新增 `/api/products/[id]/images`、`/api/products/[id]/images/[imageId]` 和 `/uploads/[...key]`。
- 商品页面支持主图展示、图片上传、缩略图预览和删除。

验证：
- `pnpm typecheck`
- 登录态创建商品、上传 1x1 PNG、读取 `/uploads/...`、删除图片、删除商品通过。
- 未登录上传商品图片返回 401。

## 2026-07-07

模块：M04 竞品参考内容录入

完成内容：
- 新增竞品参考、内容、互动指标和结构标签类型。
- 新增竞品参考数据访问层，支持 Prisma CRUD 和内存演示降级。
- 新增 `/api/competitors` 和 `/api/competitors/[id]`。
- 竞品页面支持关联商品、平台、公开链接、内容摘要、互动指标、结构标签、编辑和删除。
- 商品删除时同步清理数据库中的竞品参考子记录。

验证：
- `pnpm typecheck`
- 登录态创建商品、创建/更新/读取/删除竞品参考、删除商品通过。
- 未登录 `POST /api/competitors` 返回 401。

## 2026-07-07

模块：M05 商品分析与内容角度生成

完成内容：
- 新增商品分析结果和内容角度类型。
- Mock AI Provider 支持 `product_analysis` 和 `content_angle_generation`。
- 新增商品分析数据访问层，串联 Prompt、AI Provider、商品资料和竞品参考输入。
- 新增 `/api/products/[id]/analysis`。
- 数据库模式写入 `generation_runs`、`model_usage_logs`、`analysis_runs`、`product_analysis_results` 和 `content_angles`。
- 分析页面支持选择商品、触发生成并展示分析结果和内容角度。

验证：
- `pnpm typecheck`
- 登录态创建商品、触发商品分析、读取最近分析、删除商品通过。
- 未登录 `POST /api/products/[id]/analysis` 返回 401。

## 2026-07-07

模块：M08 30/60/90 秒脚本生成

完成内容：
- 新增结构化脚本记录和脚本生成输入类型。
- Mock AI Provider 支持 `script_generation`。
- 新增脚本数据访问层，支持 Prisma 持久化和内存演示降级。
- 新增 `/api/products/[id]/scripts`。
- 数据库模式写入 `generation_runs`、`model_usage_logs`、`video_scripts` 和 `script_versions`。
- 脚本页面支持选择商品、内容角度、时长和平台，并展示生成脚本。

验证：
- `pnpm typecheck`
- 登录态创建商品、生成分析、选择角度生成 60 秒脚本、读取脚本列表、删除商品通过。
- 未登录 `POST /api/products/[id]/scripts` 返回 401。

## 2026-07-07

模块：M09/M10 分镜、字幕、封面文案和拍摄清单生成

完成内容：
- 新增分镜条目、字幕块、封面文案和脚本生产素材类型。
- Mock AI Provider 支持 `shot_plan_generation`。
- 新增脚本素材数据访问层，支持 Prisma 持久化和内存演示降级。
- 新增 `/api/scripts/[id]/assets`。
- 数据库模式写入 `generation_runs`、`model_usage_logs`、`shot_plans`、`subtitle_blocks`、`cover_copies` 和 `shooting_checklists`。
- 脚本页面支持对单条脚本生成并展示分镜、字幕、封面文案和拍摄清单。

验证：
- `pnpm typecheck`
- 登录态创建商品、生成分析、生成脚本、生成分镜素材、读取素材、删除商品通过。
- 未登录 `POST /api/scripts/[id]/assets` 返回 401。

## 2026-07-07

模块：M11 合规与相似度检查

完成内容：
- 新增相似度检查记录和脚本合规检查结果类型。
- 新增脚本合规数据访问层，复用 `@content-growth/compliance` 规则检查和轻量相似度估算。
- 新增 `/api/scripts/[id]/compliance-check`。
- 合规检查覆盖脚本文本、字幕和封面文案。
- 相似度检查对比当前商品下的竞品参考文本和生成脚本。
- 数据库模式写入 `compliance_findings` 和 `similarity_checks`。
- 脚本页面支持运行并展示合规/相似度结果。

验证：
- `pnpm typecheck`
- 登录态创建商品、创建竞品参考、生成分析、生成脚本、生成分镜素材、运行合规/相似度检查、读取检查结果、删除商品通过。
- 未登录 `POST /api/scripts/[id]/compliance-check` 返回 401。

## 2026-07-07

模块：M10 素材包保存与导出

完成内容：
- 新增素材包共享类型，包括 package、package item 和 export job。
- 新增素材包数据访问层，支持基于脚本创建交付包，并快照商品、分析、脚本、分镜、字幕、封面、拍摄清单和合规检查结果。
- 新增 `/api/packages`、`/api/packages/[id]` 和 `/api/packages/[id]/export`。
- 数据库模式写入 `asset_packages`、`asset_package_items` 和 `export_jobs`；无数据库时使用内存演示降级。
- Markdown 导出写入本地对象存储，并通过 `/uploads/...` 读取。
- `/packages` 页面从静态占位改为真实列表、创建、详情预览和导出交互。
- 商品删除时同步清理数据库中的素材包、素材项、导出任务和导出文件。

验证：
- `pnpm typecheck`
- HTTP 联调通过：未登录 `POST /api/packages` 返回 401。
- 登录态完整走通创建商品、生成分析、生成脚本、生成分镜素材、运行合规检查、创建 8 项素材包、导出 Markdown、读取导出文件。
- `/packages` 页面返回 200。

遗留问题：
- 当前导出格式为 Markdown；PDF/DOCX 可在后续导出模块扩展。
- 生成任务仍为同步 API 调用；异步队列、任务重试和进度轮询仍待 M12/MJobs 类模块实现。
- 额度扣减和套餐限制尚未接入生成与导出入口。

## 2026-07-07

模块：M12 Prompt 与 GenerationRun 管理

完成内容：
- 扩展 `@content-growth/prompts`，新增 Prompt 文件元数据解析、Prompt 根目录解析和 Markdown Prompt 列表读取。
- 新增 Prompt 管理共享类型，包括模板、版本、生成记录、模型用量和汇总结构。
- 新增 Prompt 管理仓储，支持从 `prompts/*.md` 读取模板，数据库可用时同步写入 `prompt_templates` 和 `prompt_versions`。
- 新增 Prompt 版本创建和激活能力，写操作要求 `admin:manage` 权限；无数据库时提供内存演示降级。
- 新增 GenerationRun 查询能力，读取最近生成记录、关联 Prompt 版本、用户、模型用量、token 和成本汇总。
- 新增 `/api/prompts`、`/api/prompts/[name]/versions`、`/api/prompts/[name]/versions/[versionId]` 和 `/api/generation-runs`。
- 改造 `/admin` 页面，展示真实 Prompt 模板/版本、版本创建/激活表单、GenerationRun 列表和用量摘要。
- 商品分析、脚本生成、分镜素材生成的数据库持久化路径会先确保 PromptVersion 记录存在，再写入 `generation_runs.promptVersionId`。

验证：
- `pnpm exec tsx --test packages/prompts/src/index.test.ts`
- `pnpm typecheck`
- HTTP 联调通过：未登录创建 Prompt 版本返回 401，未登录读取 GenerationRun 返回 401。
- 登录 Owner 后读取 10 个 Prompt 文件、创建并激活 `product-analysis` 新版本、读取 GenerationRun、打开 `/admin` 页面均通过。
- 回归生成链路通过：创建商品、生成分析、生成脚本、生成分镜素材、删除商品。

遗留问题：
- 当前运行时 AI Prompt 仍主要从文件读取；后台新建的数据库 Prompt 版本已经可管理和记录，但还未切换为运行时优先读取数据库激活版本。
- GenerationRun 在无数据库内存模式下不做集中历史记录；生产环境应配置 PostgreSQL。
- M18 后续仍需补用户/组织、套餐、功能开关、系统设置、审计日志等管理能力。

## 2026-07-07

模块：M16 额度套餐

完成内容：
- 新增额度策略纯函数，定义计费动作、默认额度、套餐额度合并、余额计算和超额判断。
- 新增 M16 共享类型，包括套餐、订阅、额度余额、用量流水和 BillingOverview。
- 新增 Billing 仓储，支持数据库模式下使用 `plans`、`subscriptions`、`usage_ledger`，无数据库时使用内存演示降级。
- 新增默认套餐：个人商家、团队套餐、企业套餐；没有订阅的组织会自动获得默认团队套餐。
- 新增 `/api/billing` 和 `/api/billing/subscription`，支持读取当前组织套餐额度和切换套餐。
- 商品分析、脚本生成、分镜素材生成、合规检查、素材包导出入口已接入额度检查和扣减。
- 额度不足会返回 402，并包含 actionType、limit、used、remaining。
- `/billing` 页面从静态占位改为真实套餐配置、额度余额、进度条、可选套餐和最近用量流水。

验证：
- `pnpm exec tsx --test apps/web/features/billing/quota-policy.test.ts`
- `pnpm typecheck`
- HTTP 联调通过：未登录读取 Billing 和切换套餐均返回 401。
- 登录 Owner 后读取套餐、切换到个人商家套餐、生成商品分析、脚本、分镜素材、合规检查、素材包导出，5 个计费动作均产生用量流水。
- `/billing` 页面返回 200。

遗留问题：
- 当前还未接入真实支付 Provider、发票抬头、订单状态回调和续费周期重置任务。
- 套餐周期按自然月统计；更复杂的订阅周期、赠送额度、超额付费可后续扩展。

## 2026-07-07

模块：M18 管理后台

完成内容：
- 新增后台管理策略函数，支持后台指标汇总和系统设置 JSON 对象校验。
- 新增后台管理共享类型，包括用户、组织、功能开关、系统设置、审计日志和 AdminOverview。
- 新增后台管理仓储，支持数据库模式读取 `users`、`organizations`、`feature_flags`、`system_settings`、`admin_logs`，并支持无数据库内存演示降级。
- 新增后台审计写入，用户状态、组织状态、功能开关和系统设置修改都会写入 `admin_logs`。
- 新增 `/api/admin/overview`、`/api/admin/users/[id]`、`/api/admin/organizations/[id]`、`/api/admin/feature-flags`、`/api/admin/system-settings` 和 `/api/admin/logs`。
- `/admin` 页面扩展为真实管理界面，保留 Prompt/GenerationRun 管理，同时加入用户/组织状态、功能开关、系统设置和审计日志。

验证：
- `pnpm exec tsx --test apps/web/features/admin/admin-management-policy.test.ts apps/web/features/billing/quota-policy.test.ts packages/prompts/src/index.test.ts`
- `pnpm typecheck`
- HTTP 联调通过：未登录读取后台概览和写功能开关均返回 401。
- 登录 Owner 后读取后台概览、写功能开关、写系统设置、更新用户状态、更新组织状态、读取审计日志均通过。
- `/admin` 页面返回 200。

遗留问题：
- 后台仍未接入更细粒度的分页、搜索、批量操作和角色编辑。
- 支付订单、发票和桌面版本发布后台可在后续模块继续扩展。

## 2026-07-07

模块：M23 Electron 桌面端

完成内容：
- 新增桌面端配置模块 `apps/desktop/main/desktop-config.js`，集中处理 Web URL 优先级、非法 URL 回退、窗口标题、preload 路径和 smoke 模式。
- 主进程改为复用配置模块，窗口标题恢复为可读中文 `AI 短视频内容增长平台 v版本号`。
- 新增 `ELECTRON_SMOKE_TEST=1` 启动验证模式，页面首次加载成功或失败后自动退出。
- 修正 desktop `package.json` 元数据，补 description、author 和可读 productName。
- 将 `electron` 移入 devDependencies，满足 electron-builder 打包要求。
- 新增 `package:win:dir` 目录包命令，并保留 `package:win` NSIS 安装包命令。
- Windows 打包配置关闭 `signAndEditExecutable`，用于当前无代码签名证书和无符号链接权限的本地环境生成未签名安装包；生产分发前仍需配置正式代码签名。
- 更新桌面端 README 和 `docs/10-desktop-client.md`。

验证：
- `pnpm exec tsx --test apps/desktop/main/desktop-config.test.js`
- `pnpm --filter @content-growth/desktop typecheck`
- `pnpm --filter @content-growth/desktop build`
- `ELECTRON_SMOKE_TEST=1 DESKTOP_WEB_URL=http://localhost:3000 pnpm --filter @content-growth/desktop dev`
- `pnpm --filter @content-growth/desktop package:win:dir`
- `pnpm --filter @content-growth/desktop package:win`
- 打包后运行 `apps/desktop/dist/win-unpacked/AI 短视频内容增长平台.exe` smoke 成功。

产物：
- `apps/desktop/dist/win-unpacked/AI 短视频内容增长平台.exe`
- `apps/desktop/dist/AI 短视频内容增长平台 Setup 0.1.0.exe`

遗留问题：
- 当前安装包未签名，公开分发前需要配置 Windows 代码签名证书。
- 当前使用 Electron 默认图标，正式发布前应补品牌图标。
## 2026-07-07

模块：M04/M05 竞品 AI 拆解

完成内容：
- 新增竞品拆解归一化策略和测试，兼容 Prompt 标准输出与现有 Mock AI 输出。
- 新增 `CompetitorBreakdownRecord` 类型和 `competitor_breakdown` 额度动作。
- 新增 `/api/competitors/[id]/breakdown`，支持读取最近拆解和触发生成。
- 生成时写入 `generation_runs`、`model_usage_logs` 和 `analysis_runs(type=competitor_breakdown)`；无数据库时使用内存演示降级。
- AI 拆解结果会回填竞品结构标签，并在竞品页面提供“AI 拆解”按钮和结果卡片。

验证：
- `pnpm exec tsx --test apps/web/features/competitors/competitor-breakdown-policy.test.ts apps/web/features/billing/quota-policy.test.ts`
- `pnpm typecheck`
- HTTP 联调通过：登录、创建商品、创建竞品参考、`POST /api/competitors/[id]/breakdown` 返回 201、结构标签回填、Billing recentUsage 出现 `competitor_breakdown`。
## 2026-07-07

模块：M08 脚本历史版本、重新生成与局部改写

完成内容：
- 新增脚本修订策略和测试，支持改写输出归一化、结构化字段替换和未命中文本校验。
- 新增 `VideoScriptVersionRecord`、`ScriptRewriteInput`、`ScriptRewriteRecord` 类型。
- 新增 `rewrite_generation` 额度动作，默认套餐和余额计算已覆盖。
- 新增 `/api/scripts/[id]/versions`、`/api/scripts/[id]/regenerate`、`/api/scripts/[id]/rewrite`。
- 重新生成会更新同一脚本并新增 `script_versions`；局部改写会新增版本并写入 `rewrite_records`。
- `/scripts` 页面新增查看版本、重新生成、改写开场和最近改写结果展示。
- 修复热更新/内存演示模式下旧 `scriptMemoryState` 缺少 `versions`、`rewrites` 字段导致脚本生成 500 的兼容问题。

验证：
- `pnpm exec tsx --test apps/web/features/scripts/script-revision-policy.test.ts apps/web/features/billing/quota-policy.test.ts`
- `pnpm typecheck`
- HTTP 联调通过：登录、创建商品、生成脚本 v1、重新生成 v2、改写开场 v3、读取 3 个版本、Billing recentUsage 出现 `rewrite_generation`。
## 2026-07-09

模块：M13 模板库

完成内容：
- 新增模板库策略函数和测试，覆盖模板类型校验、JSON 对象归一化和示例列表解析。
- 新增模板库共享类型，覆盖类目结构、卖点库、人群库、场景库和品牌语气模板。
- 新增模板库仓储，支持 Prisma 持久化和无数据库内存演示降级，并自动提供默认模板。
- 新增 `/api/templates` 和 `/api/templates/[kind]/[id]`，支持读取、新增、更新和删除模板项。
- `/templates` 页面从静态卡片改为真实模板库管理界面，支持新增、刷新、删除和五类模板统计。
- 修复未登录读取模板库时返回 500 的错误映射问题，现在返回 401。

验证：
- `pnpm exec tsx --test apps/web/features/templates/template-library-policy.test.ts`
- `pnpm typecheck`
- HTTP 联调通过：未登录 `GET /api/templates` 返回 401；登录后读取默认模板、新增五类模板、删除模板、打开 `/templates` 返回 200。
## 2026-07-10

模块：M16 视频 Provider 任务

完成内容：
- 新增视频任务策略函数和测试，支持 `video_generation`、`digital_human_generation`、`auto_editing` 输入归一化和任务记录构造。
- 新增三类额度动作：`video_generation`、`digital_human_generation`、`auto_editing`。
- 新增共享类型 `VideoTaskKind`、`VideoTaskInput` 和 `VideoTaskRecord`。
- 新增视频任务仓储，数据库模式写入 `video_generation_jobs`、`digital_human_jobs`、`auto_editing_jobs`；无数据库时内存演示降级。
- 新增 `/api/video-tasks`，支持统一读取视频任务历史和创建三类任务。
- 新增 `/video-tasks` 页面，支持选择脚本或素材包提交任务，并展示任务统计和历史。
- 左侧导航新增“视频任务”入口。

验证：
- `corepack pnpm exec tsx --test apps/web/features/video-tasks/video-task-policy.test.ts apps/web/features/billing/quota-policy.test.ts`
- `corepack pnpm typecheck`
- HTTP 登录态联调通过：注册临时 Owner，生成脚本，创建素材包，分别提交 `video_generation`、`digital_human_generation`、`auto_editing`，三类任务均返回 `queued`，任务历史读取 3 条记录，Billing recentUsage 出现三类动作。

## 2026-07-10

模块：M15 多平台改写

完成内容：
- 新增平台改写策略函数和测试，支持目标平台归一化、默认平台、改写目标和 AI 输出变体归一化。
- 新增 `platform_rewrite` 额度动作，纳入默认套餐额度、余额计算和用量流水。
- 新增平台改写共享类型，包括目标平台、平台变体和平台改写任务记录。
- Mock AI Provider 新增 `platform_rewrite` 输出，便于本地联调和演示。
- 新增 `/api/scripts/[id]/platform-rewrite`，支持读取脚本平台改写历史和创建平台改写任务。
- 新增平台改写仓储，数据库模式写入 `platform_rewrite_jobs`、`generation_runs` 和 `model_usage_logs`；无数据库时内存演示降级。
- `/scripts` 页面新增“平台改写”和“查看平台版本”操作，并展示各平台标题、开场、正文、CTA、标签和注意事项。

验证：
- `corepack pnpm exec tsx --test apps/web/features/scripts/platform-rewrite-policy.test.ts apps/web/features/billing/quota-policy.test.ts apps/web/features/scripts/script-revision-policy.test.ts`
- `corepack pnpm typecheck`
- HTTP 登录态联调通过：注册临时 Owner，生成脚本，`POST /api/scripts/[id]/platform-rewrite` 返回 `succeeded`，生成 3 个平台变体，`GET /api/scripts/[id]/platform-rewrite` 可读取 1 条记录，Billing recentUsage 出现 `platform_rewrite`。

## 2026-07-10

模块：M14 批量生成

完成内容：
- 新增 `/batch` 批量脚本生成页面，支持选择商品、生成数量、30/60/90 秒时长、平台，并展示批量任务统计和任务明细。
- 新增左侧导航“批量生成”入口。
- 新增 `/api/products/[id]/batch-generations`，支持读取商品批量任务历史和触发批量生成。
- 新增批量任务策略函数和测试，统一构造成功/失败任务记录。
- 批量生成会先创建 `job_runs(type=batch_generation)` 运行记录，再执行 AI 批量方向和脚本生成，最后更新为 `succeeded` 或 `failed`。
- 批量上下文内调用脚本生成时不再重复扣 `script_generation` 额度，只扣 `batch_generation` 额度。
- 批量历史读取支持 `generation:read` 或 `generation:write` 权限，运行批量生成仍要求 `generation:write`。

验证：
- `corepack pnpm exec tsx --test apps/web/features/batch/batch-generation-policy.test.ts apps/web/features/billing/quota-policy.test.ts apps/web/features/scripts/script-revision-policy.test.ts`
- `corepack pnpm --filter @content-growth/web typecheck`
- HTTP 验证：`/batch` 返回 200。
- HTTP 登录态联调通过：注册临时 Owner，读取演示商品，`POST /api/products/[id]/batch-generations` 返回 `succeeded`，生成 2 条脚本草稿，随后 `GET /api/products/[id]/batch-generations` 可读取 1 条批量任务记录。
