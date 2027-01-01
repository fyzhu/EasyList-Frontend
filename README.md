# Easylist (frontend)

Easylist is based on [OpenList](https://github.com/OpenListTeam/OpenList).

![License MIT](https://img.shields.io/badge/license-MIT-green)
[![GitHub package.json version](https://img.shields.io/github/package-json/v/fyzhu/EasyList-Frontend)](./package.json)

The cloud-drive QR login dialogs require the corresponding Easylist backend
endpoints (`/api/admin/quark/qrcode` and `/api/admin/aliyun/qrcode`).
123 Cloud Drive uses the backend's `123Pan` driver and requires the backend's
`/api/admin/123pan/qrcode` endpoints for QR login. Credentials are stored on
the server; use HTTPS. Scan and imported tokens require renewal after expiry.
Baidu Netdisk uses the existing `BaiduNetdisk` driver. Obtain a refresh token
from the [OpenList authorization service](https://api.oplist.org/) and paste it
into the mount dialog.
115 Cloud uses the `115 Cloud` driver and the backend's
`/api/admin/115/qrcode` endpoints for QR login, or a manually supplied Cookie.
QR login signs in as a 115 TV device and may sign out another TV session.
Account and password login is in development.
`pnpm build` uses the translations in this repository; the translation steps in
`build.sh` download upstream translations and may overwrite local changes.

## BUILD

You can use [the build script](./build.sh).

```plaintext
Usage: ./build.sh [--dev|--release] [--compress|--no-compress] [--enforce-tag] [--skip-i18n]

Options (will overwrite environment setting):
  --dev         Build development version
  --release     Build release version (will check if git tag match package.json version)
  --compress    Create compressed archive
  --no-compress Skip compression
  --enforce-tag Force git tag requirement for both dev and release builds
  --skip-i18n   Skip i18n build step

Environment variables:
  OPENLIST_FRONTEND_BUILD_MODE=dev|release (default: dev)
  OPENLIST_FRONTEND_BUILD_COMPRESS=true|false (default: false)
  OPENLIST_FRONTEND_BUILD_ENFORCE_TAG=true|false (default: false)
  OPENLIST_FRONTEND_BUILD_SKIP_I18N=true|false (default: false)
```

## LICENSE

MIT

## CREDITS

[OpenList](https://github.com/OpenListTeam/OpenList) is a resilient, community-driven fork of [AList](https://github.com/AlistGo/alist) — built to defend open source against trust-based attacks.
