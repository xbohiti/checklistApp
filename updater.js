const { app, BrowserWindow, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');

const FIRST_CHECK_DELAY_MS = 15 * 1000; // let the app settle after launch
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000; // re-check every 4 hours

let manualCheck = false;
let checking = false;
let downloading = false;
let offeredVersion = null; // don't nag about the same version twice per session

function showBox(options) {
  const win = BrowserWindow.getFocusedWindow();
  return win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options);
}

function initUpdater() {
  if (!app.isPackaged) return; // updates only apply to the installed app

  autoUpdater.autoDownload = false; // always ask before downloading
  autoUpdater.autoInstallOnAppQuit = true; // "Later" still installs on quit

  autoUpdater.on('update-available', async (info) => {
    checking = false;
    const wasManual = manualCheck;
    manualCheck = false;
    if (!wasManual && offeredVersion === info.version) return;
    offeredVersion = info.version;
    const { response } = await showBox({
      type: 'info',
      title: 'Update available',
      message: `Checklists ${info.version} is available.`,
      detail: `You have version ${app.getVersion()}. Download the update now?`,
      buttons: ['Download', 'Later'],
      defaultId: 0,
      cancelId: 1
    });
    if (response !== 0) return;
    downloading = true;
    autoUpdater.downloadUpdate().catch(() => {
      downloading = false;
    });
  });

  autoUpdater.on('update-not-available', async () => {
    checking = false;
    if (!manualCheck) return;
    manualCheck = false;
    await showBox({
      type: 'info',
      title: 'Check for Updates',
      message: "You're up to date",
      detail: `Checklists ${app.getVersion()} is the latest version.`,
      buttons: ['OK']
    });
  });

  autoUpdater.on('error', async (err) => {
    checking = false;
    downloading = false;
    if (!manualCheck) {
      console.error('Update check failed:', err);
      return;
    }
    manualCheck = false;
    await showBox({
      type: 'error',
      title: 'Update failed',
      message: 'Could not check for updates.',
      detail: String((err && err.message) || err),
      buttons: ['OK']
    });
  });

  autoUpdater.on('update-downloaded', async (info) => {
    downloading = false;
    const { response } = await showBox({
      type: 'info',
      title: 'Update ready',
      message: `Checklists ${info.version} has been downloaded.`,
      detail: 'Restart now to finish installing, or it will be applied the next time you quit the app.',
      buttons: ['Restart now', 'Later'],
      defaultId: 0,
      cancelId: 1
    });
    if (response === 0) autoUpdater.quitAndInstall();
  });

  setTimeout(() => checkForUpdates(false), FIRST_CHECK_DELAY_MS);
  setInterval(() => checkForUpdates(false), CHECK_INTERVAL_MS);
}

async function checkForUpdates(manual = true) {
  if (!app.isPackaged) {
    if (manual) {
      await showBox({
        type: 'info',
        title: 'Check for Updates',
        message: 'Updates are only available in the installed app.',
        detail: 'This copy is running from source (development mode).',
        buttons: ['OK']
      });
    }
    return;
  }
  if (checking || downloading) return;
  checking = true;
  manualCheck = manual;
  try {
    await autoUpdater.checkForUpdates();
  } catch (_) {
    // The 'error' event above reports the failure.
  }
}

module.exports = { initUpdater, checkForUpdates };
