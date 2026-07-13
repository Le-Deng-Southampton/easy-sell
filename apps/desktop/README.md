# Electron Desktop Client

The desktop client is a secure Electron shell for the Web SaaS app. It does not store AI keys, payment secrets, database credentials, or run core generation tasks locally.

## Development

```bash
pnpm --filter @content-growth/desktop dev
```

By default it loads:

```text
http://localhost:3000
```

Override the target with `DESKTOP_WEB_URL` or `APP_BASE_URL`.

## Smoke Test

```bash
$env:ELECTRON_SMOKE_TEST="1"
$env:DESKTOP_WEB_URL="http://localhost:3000"
pnpm --filter @content-growth/desktop dev
```

In smoke mode the app exits after the first successful or failed page load, so it can be used in CI or local verification without leaving a window open.

## Packaging

```bash
pnpm --filter @content-growth/desktop package:win
```

Outputs:

- `apps/desktop/dist/win-unpacked/AI 短视频内容增长平台.exe`
- `apps/desktop/dist/AI 短视频内容增长平台 Setup 0.1.0.exe`

The current local build is unsigned. Production signing should be added with a Windows code-signing certificate before public distribution.
