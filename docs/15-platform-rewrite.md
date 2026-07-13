# M15 多平台改写

## 范围

- API：`GET /api/scripts/[id]/platform-rewrite`
- API：`POST /api/scripts/[id]/platform-rewrite`
- 数据表：`platform_rewrite_jobs`
- 额度动作：`platform_rewrite`
- 页面入口：`/scripts` 单条脚本操作区

## 当前能力

- 支持将同一条脚本改写为抖音、小红书、快手等平台版本。
- 每个平台版本包含标题、开场、正文、CTA、话题标签和改写注意事项。
- 改写结果写入 `platform_rewrite_jobs`；无数据库时使用内存演示降级。
- 运行平台改写会记录 `generation_runs` 和 `model_usage_logs`。
- 运行平台改写会扣减 `platform_rewrite` 额度。
- 读取记录允许 `generation:read` 或 `generation:write`；创建改写要求 `generation:write`。

## 验证

- `corepack pnpm exec tsx --test apps/web/features/scripts/platform-rewrite-policy.test.ts apps/web/features/billing/quota-policy.test.ts apps/web/features/scripts/script-revision-policy.test.ts`
- `corepack pnpm typecheck`
- 登录态 API 联调通过：注册临时 Owner，生成脚本，`POST /api/scripts/[id]/platform-rewrite` 返回 `succeeded`，生成 3 个平台变体，`GET /api/scripts/[id]/platform-rewrite` 可读取记录，Billing recentUsage 出现 `platform_rewrite`。
