# M16 视频 Provider 任务

## 范围

- 页面：`/video-tasks`
- API：`GET /api/video-tasks`
- API：`POST /api/video-tasks`
- 数据表：`video_generation_jobs`、`digital_human_jobs`、`auto_editing_jobs`
- Provider Adapter：`@content-growth/video`
- 额度动作：`video_generation`、`digital_human_generation`、`auto_editing`

## 当前能力

- 支持提交图文/脚本转视频任务，绑定 `scriptId`。
- 支持提交数字人口播任务，绑定 `scriptId` 和 `avatarId`。
- 支持提交自动剪辑任务，绑定 `packageId`。
- 支持统一读取视频任务历史。
- 提交前必须由用户确认脚本/素材包、版权来源和生产规格，后端也会拒绝未确认的任务。
- 任务会持久化画幅、字幕、语言和生成档位，并将同一份规格传递给 Video Provider Adapter。
- 任务历史支持按状态筛选，并展示排队、执行、完成、失败数量和每条任务的生产规格。
- Provider 使用显式目录；当前只开放 `mock-video-provider`，不再接受界面任意填写但实际未生效的 Provider 名称。
- 数据库可用时写入对应视频任务表；无数据库时使用内存演示降级。
- 当前 mock Video Provider 返回 `queued` 状态，保留外部 Provider 异步回调/轮询扩展边界。
- 创建任务会扣减对应额度，并在 Billing recentUsage 中出现。

## 验证

- `corepack pnpm exec tsx --test apps/web/features/video-tasks/video-task-policy.test.ts apps/web/features/billing/quota-policy.test.ts`
- `corepack pnpm db:generate`
- `$env:DATABASE_URL="postgresql://..."; corepack pnpm exec prisma validate`（PowerShell）
- `corepack pnpm typecheck`
- 登录态 API 联调通过：注册临时 Owner，生成脚本，创建素材包，分别提交 `video_generation`、`digital_human_generation`、`auto_editing`，三类任务均返回 `queued`，任务历史读取 3 条记录，Billing recentUsage 出现三类动作。

## 数据库变更

三个视频任务表新增 `config_json` 字段，用于保存生产规格。已有记录读取时会使用保守默认值，并明确显示“历史任务未记录确认”，不会伪造人工审核状态。

## 设计来源

调研清单和本地适配结论见 [17-github-similar-projects-review.md](./17-github-similar-projects-review.md)。仅借鉴产品与架构模式，没有复制外部项目代码。
