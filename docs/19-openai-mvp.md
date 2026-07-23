# OpenAI 最小可用版（历史兼容）

> 本文记录旧版 OpenAI Provider 接入。自 2026-07-23 起，内容生成默认改为 DeepSeek；
> 当前配置和内嵌参考导入边界见 `docs/22-deepseek-embedded-import.md`。

## 可交付闭环

本版本将已有商品、Prompt、生成记录与反馈能力接入真实 OpenAI Responses API，形成以下最小闭环：

1. 用户登录并录入商品资料。
2. 系统生成商品分析和内容方向。
3. 用户选择方向并生成原创短视频脚本。
4. 用户对结果提交偏好或规避反馈。
5. 后续批量生成读取反馈上下文，形成可追踪的再生成版本。

竞品数据仅接受用户授权、页面可见且合规录入的数据；MVP 不包含登录态绕过、反爬绕过或未经授权的抓取。

## 服务端配置

```dotenv
AI_PROVIDER="openai"
OPENAI_API_KEY="你的服务端密钥"
OPENAI_MODEL="gpt-5.6-sol"
OPENAI_BASE_URL="https://api.openai.com/v1"
OPENAI_TIMEOUT_MS="90000"
```

`OPENAI_API_KEY` 为首选变量名，同时兼容已有 `AI_API_KEY`。密钥只能存在于服务端环境，设置页和系统配置 API
只返回 Provider、模型名与就绪状态。未知 Provider 或缺少密钥会明确失败，不再静默回退到 Mock。

若需要完全离线的产品演示，将 `AI_PROVIDER` 显式设置为 `mock`。

## 结构化输出

真实 Provider 使用 Responses API 的严格 JSON Schema 输出，覆盖当前业务已使用的生成类型：商品分析、内容方向、
竞品结构拆解、脚本、分镜素材、局部改写、多平台改写与批量方向。生成结果仍经过既有治理层，附带来源和闭环元数据。

## 验收命令

```bash
pnpm --filter @content-growth/ai typecheck
pnpm exec tsx --test packages/ai/src/index.test.ts
pnpm typecheck
```

真实调用验收应确认：模型返回结构化 JSON、使用量字段可读取、生成记录保存成功，且日志中不出现 API Key。

## 本次不包含

- 视频渲染、数字人和自动剪辑的真实 Provider。
- 自动发布到第三方平台。
- 将同步业务路径迁移到 BullMQ 分布式队列。
- 未经授权的竞品或平台数据抓取。
