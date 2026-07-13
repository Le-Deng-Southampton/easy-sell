# Electron 桌面客户端

桌面客户端是 Web SaaS 的 Electron 壳应用，不是离线主应用。

## 负责内容

- 加载 Web SaaS。
- 显示应用标题和版本号。
- 支持登录、上传、下载等 Web 功能。
- 保持桌面端安全边界：不保存 AI Key、支付密钥或数据库连接串。

## 不负责内容

- 不直接连接数据库。
- 不执行核心 AI 生成任务。
- 不绕过云端权限、额度和合规检查。
- 不提供未授权平台抓取或自动发布能力。

## 启动

```bash
pnpm --filter @content-growth/desktop dev
```

默认加载：

```text
http://localhost:3000
```

可通过 `DESKTOP_WEB_URL` 或 `APP_BASE_URL` 指定线上 Web SaaS 地址。

## Smoke 验证

```powershell
$env:ELECTRON_SMOKE_TEST="1"
$env:DESKTOP_WEB_URL="http://localhost:3000"
pnpm --filter @content-growth/desktop dev
```

Smoke 模式会在首次加载成功或失败后退出，适合用于本地和 CI 验证。

## Windows 打包

```bash
pnpm --filter @content-growth/desktop package:win
```

当前已验证产物：

- `apps/desktop/dist/win-unpacked/AI 短视频内容增长平台.exe`
- `apps/desktop/dist/AI 短视频内容增长平台 Setup 0.1.0.exe`

本地打包默认不签名。公开分发前应配置 Windows 代码签名证书。
