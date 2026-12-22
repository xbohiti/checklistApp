const { app, BrowserWindow, ipcMain, screen, dialog, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { initUpdater, checkForUpdates } = require('./updater');

const REPO_URL = 'https://github.com/xbohiti/checklistApp';

const PRELOAD = path.join(__dirname, 'preload.js');
const MAIN_HTML = path.join(__dirname, 'app', 'mainWindow', 'index.html');
const OVERLAY_HTML = path.join(__dirname, 'app', 'overlayWindow', 'index.html');
const PALETTE = ['#4f8cff', '#2ecc71', '#ff6b6b', '#f39c12', '#9b59b6', '#00bcd4', '#e91e63', '#8d6e63'];

let state = { lists: [] };
let mainWindow = null;
const overlayWindows = new Map(); // listId -> BrowserWindow

function dataFile() {
  return path.join(app.getPath('userData'), 'checklists.json');
}

function loadState() {
  const file = dataFile();
  if (!fs.existsSync(file)) {
    try {
      const legacy = path.join(app.getPath('appData'), 'checklist-windows', 'checklists.json');
      if (fs.existsSync(legacy)) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.copyFileSync(legacy, file);
      }
    } catch (_) {}
  }
  try {
    state = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(state.lists)) state.lists = [];
  } catch (_) {
    state = { lists: [] };
  }
}

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(dataFile()), { recursive: true });
      fs.writeFileSync(dataFile(), JSON.stringify(state, null, 2));
    } catch (e) {
      console.error('save failed', e);
    }
  }, 150);
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function sanitizeFileName(name) {
  return (name || 'checklist').replace(/[<>:"/\\|?*]/g, '').trim().slice(0, 60) || 'checklist';
}

function parseChecklistTxt(raw) {
  const items = [];
  for (let line of String(raw).split(/\r?\n/)) {
    line = line.trim();
    if (!line) continue;
    const match = /^\[([ xX])\]\s?(.*)$/.exec(line);
    if (match) {
      items.push({ id: uid(), text: match[2].trim() || '…', checked: match[1] !== ' ' });
    } else {
      items.push({ id: uid(), text: line, checked: false });
    }
  }
  return items;
}

function findList(id) {
  return state.lists.find((l) => l.id === id) || null;
}

function broadcast() {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('state:changed', state);
  }
}

function afterChange() {
  persist();
  syncOverlays();
  broadcast();
}

function positionOverlay(win, listId) {
  const idx = state.lists.findIndex((l) => l.id === listId);
  const area = screen.getPrimaryDisplay().workArea;
  const [w] = win.getSize();
  win.setPosition(Math.round(area.x + area.width - w - 24), Math.round(area.y + 24 + idx * 48));
}

function createOverlay(list) {
  if (overlayWindows.has(list.id)) return;
  const win = new BrowserWindow({
    width: 300,
    height: 420,
    minWidth: 220,
    minHeight: 160,
    frame: false,
    transparent: true,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    fullscreenable: false,
    show: false,
    title: list.name,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  overlayWindows.set(list.id, win);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.loadFile(OVERLAY_HTML, { query: { id: list.id } });
  win.once('ready-to-show', () => {
    win.showInactive();
    positionOverlay(win, list.id);
  });
  win.on('closed', () => {
    overlayWindows.delete(list.id);
    const l = findList(list.id);
    if (l && l.visible) {
      l.visible = false;
      afterChange();
    }
  });
}

function syncOverlays() {
  for (const list of state.lists) {
    if (list.visible) createOverlay(list);
  }
  for (const [listId, win] of overlayWindows) {
    const list = findList(listId);
    if (!list || !list.visible) win.close();
  }
}

function showAbout() {
  dialog.showMessageBox({
    type: 'info',
    title: 'About Checklists',
    message: 'Checklists',
    detail: `Version ${app.getVersion()}\nA desktop checklist app with always-on-top overlays.\n\n${REPO_URL}`,
    buttons: ['OK']
  });
}

function createMenu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'File',
        submenu: [
          { label: 'Check for Updates…', click: () => checkForUpdates(true) },
          { type: 'separator' },
          { role: 'quit' }
        ]
      },
      { role: 'editMenu' },
      { role: 'viewMenu' },
      { role: 'windowMenu' },
      {
        label: 'Help',
        submenu: [
          { label: 'GitHub Repository', click: () => shell.openExternal(REPO_URL) },
          { label: 'About Checklists', click: showAbout }
        ]
      }
    ])
  );
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 920,
    height: 640,
    minWidth: 640,
    minHeight: 480,
    title: 'Checklists',
    show: false,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  mainWindow.loadFile(MAIN_HTML);
  mainWindow.once('ready-to-show', () => mainWindow.show());
}

function registerIpc() {
  ipcMain.handle('state:get', () => state);

  ipcMain.handle('list:create', (_e, name) => {
    const list = {
      id: uid(),
      name: (name || '').trim() || 'New list',
      visible: false,
      opacity: 0.92,
      color: PALETTE[state.lists.length % PALETTE.length],
      items: []
    };
    state.lists.push(list);
    afterChange();
    return state;
  });

  ipcMain.handle('list:rename', (_e, id, name) => {
    const list = findList(id);
    if (!list) return state;
    const trimmed = (name || '').trim();
    if (trimmed) list.name = trimmed;
    afterChange();
    return state;
  });

  ipcMain.handle('list:delete', (_e, id) => {
    state.lists = state.lists.filter((l) => l.id !== id);
    afterChange();
    return state;
  });

  ipcMain.handle('list:setVisible', (_e, id, visible) => {
    const list = findList(id);
    if (!list) return state;
    list.visible = !!visible;
    afterChange();
    return state;
  });

  ipcMain.handle('list:exportTxt', async (_e, id) => {
    const list = findList(id);
    if (!list) return { ok: false };
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Export checklist',
      defaultPath: sanitizeFileName(list.name) + '.txt',
      filters: [{ name: 'Text files', extensions: ['txt'] }]
    });
    if (canceled || !filePath) return { ok: false };
    const content = list.items.map((i) => (i.checked ? '[x] ' : '[ ] ') + i.text).join('\n') + (list.items.length ? '\n' : '');
    try {
      fs.writeFileSync(filePath, content, 'utf8');
      return { ok: true, filePath };
    } catch (e) {
      return { ok: false };
    }
  });

  ipcMain.handle('list:importTxt', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Import checklist from text file',
      filters: [{ name: 'Text files', extensions: ['txt'] }],
      properties: ['openFile']
    });
    if (canceled || !filePaths.length) return { ok: false };
    try {
      const filePath = filePaths[0];
      const items = parseChecklistTxt(fs.readFileSync(filePath, 'utf8'));
      const baseName = filePath.replace(/\.txt$/i, '').split(/[\\/]/).pop() || 'Imported';
      const list = {
        id: uid(),
        name: (baseName || 'Imported').slice(0, 60),
        visible: false,
        opacity: 0.92,
        color: PALETTE[state.lists.length % PALETTE.length],
        items
      };
      state.lists.push(list);
      afterChange();
      return { ok: true, importedId: list.id, name: list.name };
    } catch (e) {
      return { ok: false };
    }
  });

  ipcMain.handle('overlay:setOpacity', (_e, id, opacity) => {
    const list = findList(id);
    if (!list) return state;
    list.opacity = Math.min(1, Math.max(0.3, Number(opacity)));
    persist();
    return state;
  });

  ipcMain.handle('overlay:close', (_e, id) => {
    const list = findList(id);
    if (list) {
      list.visible = false;
      afterChange();
    }
    return state;
  });

  ipcMain.handle('item:add', (_e, listId, text) => {
    const list = findList(listId);
    if (!list) return state;
    const trimmed = (text || '').trim();
    if (!trimmed) return state;
    list.items.push({ id: uid(), text: trimmed, checked: false });
    afterChange();
    return state;
  });

  ipcMain.handle('item:delete', (_e, listId, itemId) => {
    const list = findList(listId);
    if (!list) return state;
    list.items = list.items.filter((i) => i.id !== itemId);
    afterChange();
    return state;
  });

  ipcMain.handle('item:rename', (_e, listId, itemId, text) => {
    const list = findList(listId);
    if (!list) return state;
    const item = list.items.find((i) => i.id === itemId);
    const trimmed = (text || '').trim();
    if (item && trimmed) item.text = trimmed;
    afterChange();
    return state;
  });

  ipcMain.handle('item:moveTo', (_e, listId, itemId, beforeItemId) => {
    const list = findList(listId);
    if (!list) return state;
    const fromIdx = list.items.findIndex((i) => i.id === itemId);
    if (fromIdx === -1) return state;
    const [item] = list.items.splice(fromIdx, 1);
    if (!beforeItemId) {
      list.items.push(item);
    } else {
      const toIdx = list.items.findIndex((i) => i.id === beforeItemId);
      if (toIdx === -1) list.items.push(item);
      else list.items.splice(toIdx, 0, item);
    }
    afterChange();
    return state;
  });

  ipcMain.handle('item:setChecked', (_e, listId, itemId, checked) => {
    const list = findList(listId);
    if (!list) return state;
    const item = list.items.find((i) => i.id === itemId);
    if (item) item.checked = !!checked;
    afterChange();
    return state;
  });

  ipcMain.handle('item:uncheckAll', (_e, listId) => {
    const list = findList(listId);
    if (!list) return state;
    for (const item of list.items) item.checked = false;
    afterChange();
    return state;
  });
}

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    app.relaunch();
    app.exit(0);
  });

  app.whenReady().then(() => {
    loadState();
    registerIpc();
    createMenu();
    createMainWindow();
    syncOverlays();
    initUpdater();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}