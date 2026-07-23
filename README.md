# 易捷售｜短视频获客内容助手

商用交付版工程骨架：云端 Web SaaS 核心系统、Electron 桌面客户端、BullMQ Worker、Prisma 数据模型、Prompt 管理、部署与协作文档。

## 快速启动

```bash
pnpm install
cp .env.example .env
pnpm dev
```

本地 Web 默认运行在 `http://localhost:3000`。

Windows 本地开发建议使用下列命令，它会安全加载仓库根目录的 `.env.local`，且不会输出密钥：

```powershell
corepack pnpm dev:local
```

### 免费套餐版

免费版继续通过 Web SaaS 访问云端数据与 AI Provider。易捷售 MVP 的主导航只保留“开始创作、我的商品、
内容记录、设置”四项；批量生成、计费、模板和管理后台等旧模块保留代码，但不进入首版主流程。

```powershell
corepack pnpm dev:free
```

云端部署时设置 `APP_EDITION=free`，并把 `APP_BASE_URL`、`DESKTOP_WEB_URL` 配置为实际 HTTPS 域名。
新注册组织默认获得“免费套餐”；免费版运行模式下不能直接切换到付费套餐，避免绕过免费额度。

最小可用版默认使用 DeepSeek Chat Completions。启动前只在服务端环境中设置 `DEEPSEEK_API_KEY`，
并保持 `AI_PROVIDER=deepseek`；默认模型为 `deepseek-v4-flash`。浏览器和 Electron 客户端不会读取或
回显密钥。如果只需要无网络演示，可显式设置 `AI_PROVIDER=mock`。

网页端主闭环：登录 → 录入商品与图片/实拍视频 → 在创作页粘贴公开参考视频信息并确认导入 →
原创脚本/拍摄包 → 纯用户素材 30 秒 1080×1920 MP4 → 门禁检查与下载。AI 补镜在供应商
质量基准通过前保持关闭。参考导入已内嵌在网页和桌面端共用界面中，不安装浏览器扩展，也不读取
Cookie、网页源码或本地文件。

首次在 Windows 本地生成 MP4 前安装仓库隔离的 FFmpeg 工具：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-ffmpeg.ps1
```

脚本会从 FFmpeg 官方下载页列出的 Windows 构建源下载并校验 SHA-256，文件只保存在忽略提交的
`.tools/ffmpeg`。如另行配置可用的 `OPENAI_API_KEY`，当前可选语音模块会生成中文配音；未配置
语音服务时仍可回退为
静音字幕版，避免丢失用户素材成片。

## 常用命令

```bash
pnpm dev:web
pnpm dev:worker
pnpm dev:desktop
pnpm typecheck
pnpm db:generate
pnpm --filter @content-growth/ai typecheck
pnpm exec tsx --test packages/ai/src/index.test.ts
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/start-local.ps1 -AiProvider mock
```

## 交付入口

- Web SaaS：`apps/web`
- Electron 桌面客户端：`apps/desktop`
- 后台任务 Worker：`apps/worker`
- Prisma schema：`prisma/schema.prisma`
- Prompt：`prompts`
- 长期开发文档：`docs`

## 安全边界

Electron 只加载云端 Web App，不保存 AI Key，不连接数据库，不执行核心 AI 任务。所有业务数据、额度、套餐、Prompt 和生成记录由云端统一管理。

## 开源许可与来源

本项目包含从 `Vaan21th/daemonkey-agent` 修改、翻译和适配的 AGPL-3.0 代码，因此组合工程按 GNU Affero General Public License v3.0 提供。通过网络向用户提供修改后的服务时，需要按 AGPL-3.0 向该服务用户提供对应源代码。

- 完整许可：`LICENSE`
- 上游来源与文件映射：`THIRD_PARTY_NOTICES.md`
- Daemonkey 适配说明：`docs/18-daemonkey-feedback-loop.md`
- DeepSeek 与内嵌导入说明：`docs/22-deepseek-embedded-import.md`
