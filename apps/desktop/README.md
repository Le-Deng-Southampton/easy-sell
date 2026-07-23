# Electron Desktop Client

The desktop client securely embeds the same Web product, including the inline reference-video import flow. It does not use or install a browser extension, and it does not store AI keys, payment secrets, or database credentials locally.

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

- `apps/desktop/dist/win-unpacked/易捷售短视频获客助手.exe`
- `apps/desktop/dist/易捷售短视频获客助手 Setup 0.1.0.exe`

The current local build is unsigned. Production signing should be added with a Windows code-signing certificate before public distribution.
