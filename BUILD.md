# Rebuilding the Windows app

This app is built from source in this folder (`windows\`) into a Windows installer
with [electron-builder](https://www.electron.build/). You don't need to rebuild to use
it — you only rebuild when the code or version changes.

## Prerequisites

- **Node.js** (with npm) installed. Check with: `node --version`
- **Git** (only needed to publish releases)
- Nothing else. All build tools download automatically on first build.

## Build the installer

```powershell
cd C:\Users\Bo\Desktop\Coding\checklistApp\windows
npm install        # first time only (downloads Electron + electron-builder)
npm run dist       # builds the installer
```

When it finishes, your installer is here:

```
windows\dist\Checklists Setup <version>.exe
```

Install it by double-clicking. It replaces your previous install and keeps your lists
(data is stored at `%APPDATA%\checklist-windows`).

## Bumping the version

Run this from `windows\`:

```powershell
npm version patch    # or minor / major
```

That updates `"version"` in `package.json`, commits it and creates a matching
`v<version>` git tag. The new version appears in the installer filename and inside the
app (Help → About Checklists).

## Publishing a release (auto-updates)

Installed copies update themselves from GitHub Releases via `electron-updater`
(`updater.js`). To ship an update:

1. `npm version patch` (or minor/major) - bumps the version and tags it.
2. `git push --follow-tags`
3. The `Release` GitHub Actions workflow builds the installer (`npm run dist`,
   which never publishes) and then uploads the installer, its `.blockmap` and
   `latest.yml` to a new GitHub Release with the `gh` CLI, verifying afterwards that
   the release really contains them and that `latest.yml` points at the uploaded
   installer.

   (This explicit upload replaces electron-builder's own GitHub publisher, which
   silently uploaded only the `.blockmap` and left the release without an installer.)

The workflow needs `contents: write` (already set) and uses the built-in
`GITHUB_TOKEN` - no extra secrets to configure.

You can also publish from your machine instead (needs a GitHub token with `repo`
scope in `GH_TOKEN`):

```powershell
$env:GH_TOKEN = "<your token>"
npm run release
```

Notes:

- Updates are only checked by **installed** copies (`app.isPackaged`), not by
  `npm start`. Test the update flow by installing an older build, then publishing
  a newer one.
- The app is unsigned, so both the installer and updates are unsigned. SmartScreen
  warnings on first install are expected; auto-updates themselves run silently.
- `releaseType` is `release` in `package.json`, so the GitHub Release goes live
  immediately. Remove it (or set `draft`) if you want to review releases first.

## Quick dev preview (while editing code)

```powershell
cd C:\Users\Bo\Desktop\Coding\checklistApp\windows
npm start
```

This runs the app from source without building an installer. Only one instance can run
at a time — starting again automatically relaunches with the latest code.

## Regenerating the app icon

The icon is generated from code (`windows\scripts\make-icon.js`), not edited by hand:

```powershell
node scripts\make-icon.js
```

That writes `build\icon.ico` and `build\icon.png`. **Regenerate before running
`npm run dist` if you change it** — installers are built with whatever icon file is
current.

## Updating dependencies / Electron

```powershell
npm install electron@latest --save-dev
npm install electron-builder@latest --save-dev
```

Then rebuild with `npm run dist`. Check for breaking changes first at
https://www.electronjs.org/docs/latest/breaking-changes.

## Troubleshooting

- **Windows SmartScreen warning on install/launch** — expected; the app is unsigned.
  Click *More info* → *Run anyway*.
- **"No handler registered for ..." errors** — a stale app instance is running old code.
  Fully quit the app (or any open Checklist windows) and restart.
- **Build fails from an anti-virus** — exclude the `windows\dist` folder, then retry.
- **"Lock file can not be created"** — stray Checklist processes are holding the lock.
  In PowerShell: `taskkill /IM "Checklists.exe" /T /F`, then start fresh.

## Where your data lives

```
%APPDATA%\checklist-windows\checklists.json
```

Delete it to reset the app to a blank state (back it up first!). The dev preview and the
installed app share this file.