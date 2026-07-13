# 部署说明

## 本地依赖

- Node.js 24+
- pnpm
- PostgreSQL
- Redis

## 本地启动

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres redis
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev:web
```

Worker：

```bash
pnpm dev:worker
```

Desktop：

```bash
pnpm dev:desktop
```

## 关键环境变量

见 `.env.example`。

## 部署边界

Web、Worker、PostgreSQL、Redis 和对象存储需要在生产环境中分别配置。Electron 只加载 `DESKTOP_WEB_URL` 指向的 Web SaaS。
