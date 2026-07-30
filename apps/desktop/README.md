# 易捷售 Windows 激活码客户端

正式安装包只负责安全加载易捷售云端 Web App。客户购买软件后首次输入激活码，以后自动进入；智能创作次数用完后再按需购买。

安装包不会携带或启动本地 Next.js、数据库、FFmpeg、AI Provider、AI Key 或支付回调密钥。隐藏工作空间、商品、素材、创作记录、授权状态和次数余额由正式云端统一管理。

## 开发

```powershell
corepack pnpm --filter @content-growth/desktop dev
```

开发模式默认连接 `http://localhost:3000`，可使用 `DESKTOP_WEB_URL` 覆盖。正式打包不接受普通运行时环境变量覆盖，防止客户机器把客户端重定向到非官方站点。

## 正式打包

打包前必须提供正式 HTTPS 云端地址：

```powershell
$env:DESKTOP_WEB_URL="https://app.example.com"
corepack pnpm package:desktop:win
```

打包脚本会生成只包含 `distribution` 和 `webUrl` 的资源配置。缺少地址、地址无效或使用非 HTTPS 时，打包会立即失败。

输出：

- `apps/desktop/dist/易捷售短视频获客助手 Setup 0.2.0.exe`

如需在内网测试 HTTP 地址，可临时设置 `DESKTOP_ALLOW_INSECURE_BUILD=1`，但该选项不得用于客户交付。

## 安全边界

- 主窗口只允许在已绑定的云端同源内导航。
- 新窗口和 HTTPS 外链交给系统浏览器打开。
- 文件、脚本及非 HTTPS 外链不会由桌面客户端打开。
- 摄像头、麦克风、定位、通知等 Electron 权限默认全部拒绝。
- 正式云端关闭客户注册和邮箱登录；激活码只以摘要形式存储。
- 每个激活码默认绑定 1 台设备，销售方可在换机时释放旧设备。

## 发布前硬门槛

- 云端数据库迁移完成，授权、设备绑定和数据可跨重启持久化。
- 正式 AI Provider 与次数支付回调完成真实验证。
- 使用正式 HTTPS 域名生成安装包。
- 使用 Windows 代码签名证书签名；当前未签名构建只可内部测试。
- 在干净 Windows 用户环境完成安装、激活、自动进入、创作、扣次、换机解绑和卸载冒烟测试。
