# AI 短视频内容增长平台

商用交付版工程骨架：云端 Web SaaS 核心系统、Electron 桌面客户端、BullMQ Worker、Prisma 数据模型、Prompt 管理、部署与协作文档。

## 快速启动

```bash
pnpm install
cp .env.example .env
pnpm dev
```

本地 Web 默认运行在 `http://localhost:3000`。

## 常用命令

```bash
pnpm dev:web
pnpm dev:worker
pnpm dev:desktop
pnpm typecheck
pnpm db:generate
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
