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
- 数据库可用时写入对应视频任务表；无数据库时使用内存演示降级。
- 当前 mock Video Provider 返回 `queued` 状态，保留外部 Provider 异步回调/轮询扩展边界。
- 创建任务会扣减对应额度，并在 Billing recentUsage 中出现。

## 验证

- `corepack pnpm exec tsx --test apps/web/features/video-tasks/video-task-policy.test.ts apps/web/features/billing/quota-policy.test.ts`
- `corepack pnpm typecheck`
- 登录态 API 联调通过：注册临时 Owner，生成脚本，创建素材包，分别提交 `video_generation`、`digital_human_generation`、`auto_editing`，三类任务均返回 `queued`，任务历史读取 3 条记录，Billing recentUsage 出现三类动作。
