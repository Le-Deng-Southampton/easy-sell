# M14 批量生成

## 范围

- Web 页面：`/batch`
- API：`GET /api/products/[id]/batch-generations`
- API：`POST /api/products/[id]/batch-generations`
- API：`GET /api/products/[id]/feedback`
- API：`POST /api/products/[id]/feedback`
- 额度动作：`batch_generation`
- 任务记录：`job_runs(type=batch_generation)`

## 当前能力

- 支持按商品选择批量生成数量、脚本时长和平台。
- 支持一次生成多个内容方向，并为每个方向创建脚本草稿。
- 支持批量任务历史列表和任务明细展示。
- 支持无数据库时的内存演示降级。
- 支持对每个内容方向标记“继续探索”或“减少这类”，并记录可选原因和原始方向快照。
- 同一方向反复反馈时保留完整追加历史，以最后一次反馈作为当前有效信号。
- 下一次批量生成会读取商品的有效反馈，注入 `user_feedback` 模型输入，并在任务记录显示实际吸收数量。
- 偏好反馈不能覆盖商品事实、合规规则和素材授权边界。
- 批量任务先写入运行记录，再执行生成，完成后更新为 `succeeded` 或 `failed`。
- 批量上下文内创建脚本不重复扣 `script_generation` 额度，只扣 `batch_generation`。
- 读取历史允许 `generation:read` 或 `generation:write`；运行批量生成要求 `generation:write`。

## 验证

- `corepack pnpm exec tsx --test apps/web/features/batch/batch-generation-policy.test.ts apps/web/features/billing/quota-policy.test.ts apps/web/features/scripts/script-revision-policy.test.ts`
- `corepack pnpm --filter @content-growth/web typecheck`
- `/batch` HTTP 返回 200。
- 登录态 API 联调通过：注册临时 Owner，读取演示商品，`POST /api/products/[id]/batch-generations` 返回 `succeeded`，生成 2 条脚本草稿，`GET /api/products/[id]/batch-generations` 可读取批量任务记录。

## 设计来源

反馈闭环参考 Daemonkey 的“任何 AI 输出都必须有用户反馈通道，并影响下一次模型调用”原则，采用独立实现。详见 [18-daemonkey-feedback-loop.md](./18-daemonkey-feedback-loop.md)。
