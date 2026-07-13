# AI Prompt 管理

所有 Prompt 位于根目录 `prompts`，每个 Prompt 一个独立文件，包含用途、输入字段、输出格式、风险提示和版本号。

Prompt 清单：

- `product-analysis.md`
- `competitor-breakdown.md`
- `content-angle.md`
- `script-generation.md`
- `shot-plan.md`
- `compliance-check.md`
- `similarity-check.md`
- `rewrite.md`
- `batch-generation.md`
- `platform-rewrite.md`

规则：

- Prompt 修改必须更新版本号。
- Prompt 输出结构变化必须同步更新 API、页面和数据库说明。
- 所有 AI 调用写入 `generation_runs`。
- 桌面端不保存 Prompt 原文或 AI Key。
