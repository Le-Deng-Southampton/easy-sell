# rcedit build tool

`rcedit-x64.exe` is used only during Windows packaging to write the
application icon and version metadata into the packaged Electron executable.

- Upstream: https://github.com/electron/rcedit
- Distribution: electron-builder `winCodeSign-2.6.0`
- Architecture: x64
- SHA-256: `AB53500D556FD824636621BCA7DBECD8583BA181891C3E9EFDCF16B72A28B0CD`
- Licence: MIT; see `LICENSE-rcedit.txt`

Keeping this build-time binary in the repository avoids electron-builder's
symbolic-link extraction failure on Windows accounts without symlink
privileges.
