# Third-party notices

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
