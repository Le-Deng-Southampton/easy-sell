# Third-party notices

## Daemonkey Agent

- Project: `Vaan21th/daemonkey-agent`
- Repository: https://github.com/Vaan21th/daemonkey-agent
- Source commit reviewed and adapted: `806ebe98ecb46a57dc383ba97cbb96de5a61bcb5`
- Upstream license: GNU Affero General Public License v3.0 (`AGPL-3.0-only`)
- Adaptation date: 2026-07-19

The following implementation areas contain TypeScript adaptations of Daemonkey concepts and code structure:

- `packages/governance/src/index.ts`
  - `product_constitution.py`
  - `daemon_provenance.py`
  - closure reporting from `workers/closure_check.py`
- `apps/web/features/feedback/*`
  - append-only history, clearing without deleting history and negative-first prompt ranking from `workers/radar_feedback.py`
- `apps/web/features/governance/source-trace-repository.ts`
  - traceable source-to-output relationships and closure persistence patterns
- `apps/web/app/governance/*`
  - governance visibility and closure diagnostics adapted to this application's existing UI system

The adaptation is modified for a TypeScript/Next.js/Prisma short-video SaaS and is not an unmodified copy. The full AGPL-3.0 text is included in `LICENSE`. Source notices must remain intact in redistributed or network-deployed versions.

No Daemonkey trademarks or branding assets are included. No warranty is provided by the upstream authors or the adapter.

## Phosphor Icons

- Project: `phosphor-icons/react`
- Repository: https://github.com/phosphor-icons/react
- Version: `2.1.10`
- License: MIT

Phosphor Icons is used for the navigation and creation-flow interface icons. Its license is included with the installed package.

## FFmpeg

- Project: FFmpeg
- Website: https://ffmpeg.org/
- Windows build source: https://www.gyan.dev/ffmpeg/builds/
- License: GPLv3 for the selected essentials build

`scripts/setup-ffmpeg.ps1` downloads the Windows essentials build, verifies its published SHA-256 checksum and
installs it under the ignored local `.tools/ffmpeg` directory. FFmpeg binaries are not committed to this repository.
