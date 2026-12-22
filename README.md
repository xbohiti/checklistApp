# Checklists

<img src="build/icon.png" width="96" alt="Checklists icon" />

A lightweight desktop checklist app for Windows with always-on-top floating overlays. Built with Electron and vanilla HTML/CSS/JS.

## Features

- Multiple named lists, each with its own color and opacity
- **Always-on-top overlay windows** for any list - keep it floating above other apps while you work
- Check, uncheck, reorder (drag & drop) and rename items inline
- Import / export checklists as plain text (`.txt`)
- Everything is stored locally - no account, no cloud

## Download

Get the latest installer from the [Releases page](https://github.com/xbohiti/checklistApp/releases/latest):

- `Checklists Setup <version>.exe` - Windows installer (NSIS)

The app is currently **unsigned**, so Windows SmartScreen may warn you the first time.
Click *More info* → *Run anyway*.

## Automatic updates

Once installed, Checklists checks for new releases on GitHub and asks before downloading
an update. After a download you can restart right away, or the update is applied the
next time you quit the app.

## Development

```powershell
npm install
npm start
```

Only one instance can run at a time - starting again automatically relaunches with the
latest code.

## Building the installer

```powershell
npm run dist
```

Output: `dist\Checklists Setup <version>.exe`

## Releasing an update

1. Bump the version (this also creates a matching `v<version>` git tag):

   ```powershell
   npm version patch   # or minor / major
   ```

2. Push the commit and the tag:

   ```powershell
   git push --follow-tags
   ```

3. The [Release workflow](.github/workflows/release.yml) builds the installer on a
   Windows runner and publishes it (plus the update metadata) to a new GitHub Release.

Installed copies pick the release up automatically within a few hours, or via
*File → Check for Updates…*.

## Where data lives

```
%APPDATA%\checklist-windows\checklists.json
```

Back it up (or delete it to reset) - the file is yours, nothing leaves your machine.
The only network traffic the app makes is the update check against GitHub.

## License

[MIT](LICENSE)
