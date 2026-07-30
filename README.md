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

最小可用版默认使用 DeepSeek Chat Completions。启动前只在服务端环境中设置 `DEEPSEEK_API_KEY`，
并保持 `AI_PROVIDER=deepseek`；默认模型为 `deepseek-v4-flash`。浏览器和 Electron 客户端不会读取或
回显密钥。如果只需要无网络演示，可显式设置 `AI_PROVIDER=mock`。

网页端主闭环：首次激活 → 录入商品与图片/实拍视频 → 在创作页粘贴公开参考视频信息并确认导入 →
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

### 正式激活码与安装包

正式安装包是云端激活码客户端，不携带本地 Mock 服务、数据库、AI Key 或支付回调密钥。打包前必须绑定正式 HTTPS 地址：

```powershell
$env:DESKTOP_WEB_URL="https://app.example.com"
corepack pnpm package:desktop:win
```

正式环境使用 `ACCOUNT_ACCESS_MODE=licensed`、`ALLOW_PUBLIC_REGISTRATION=0`、
`ALLOW_SELF_SERVICE_PLAN_CHANGES=0`，并设置独立的 `LICENSE_CODE_SECRET`。客户付款后由销售方生成一次性展示的软件激活码：

```powershell
$env:DATABASE_URL="<production-postgresql-url>"
$env:LICENSE_CODE_SECRET="<independent-long-random-secret>"
corepack pnpm license:provision -- --organization 店铺名 --devices 1 --amount-cents 29900
```

客户首次启动只输入激活码，成功后自动进入；邮箱、密码和组织账号不会出现在客户界面。需要更换设备时，销售方执行：

```powershell
corepack pnpm license:release-device -- --code YJS-XXXX-XXXX-XXXX-XXXX-XXXX
```

授权开通命令拒绝本机数据库地址，避免误把测试授权当成正式交付。管理员仍通过独立的 `/admin/login` 入口登录。

## 交付入口

- Web SaaS：`apps/web`
- Electron 桌面客户端：`apps/desktop`
- 后台任务 Worker：`apps/worker`
- Prisma schema：`prisma/schema.prisma`
- Prompt：`prompts`
- 当前部署、桌面端、Provider 与产品收紧说明：`docs`

## 永久版与智能创作次数

面向个人商户的正式版本采用“永久软件授权 + 智能创作次数”：

- 首次开通赠送 30 次智能创作；
- 100 次售价 ¥29.9，500 次售价 ¥99；
- 一次完整的获客文案、拍摄指导、字幕内容和合规检查成功后扣 1 次；
- 生成失败会释放预留次数，本地配音、剪辑、重新导出和下载不扣次数；
- 客户端只能创建待支付订单，次数必须由带 `CREDIT_WEBHOOK_SECRET` 的服务端支付回调确认后到账。

`DEEPSEEK_API_KEY` 和 `CREDIT_WEBHOOK_SECRET` 只能配置在正式云端服务，禁止写入桌面安装包或任何客户端资源。桌面安装包只绑定正式 HTTPS 云端地址。

## 安全边界

Electron 只加载云端 Web App，不保存 AI Key，不连接数据库，不执行核心 AI 任务。所有业务数据、额度、套餐、Prompt 和生成记录由云端统一管理。

## 开源许可与来源

本项目的自有代码采用 MIT License。生成策略、来源追踪和反馈闭环为独立实现，不包含限制性许可项目的派生代码。

- 完整许可：`LICENSE`
- 第三方组件说明：`THIRD_PARTY_NOTICES.md`
- DeepSeek 与内嵌导入说明：`docs/22-deepseek-embedded-import.md`
