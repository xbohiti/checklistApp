const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('checklistApi', {
  getState: () => ipcRenderer.invoke('state:get'),
  createList: (name) => ipcRenderer.invoke('list:create', name),
  renameList: (id, name) => ipcRenderer.invoke('list:rename', id, name),
  deleteList: (id) => ipcRenderer.invoke('list:delete', id),
  setListVisible: (id, visible) => ipcRenderer.invoke('list:setVisible', id, visible),
  exportTxt: (id) => ipcRenderer.invoke('list:exportTxt', id),
  importTxt: () => ipcRenderer.invoke('list:importTxt'),
  addItem: (listId, text) => ipcRenderer.invoke('item:add', listId, text),
  deleteItem: (listId, itemId) => ipcRenderer.invoke('item:delete', listId, itemId),
  renameItem: (listId, itemId, text) => ipcRenderer.invoke('item:rename', listId, itemId, text),
  moveItemTo: (listId, itemId, beforeItemId) => ipcRenderer.invoke('item:moveTo', listId, itemId, beforeItemId),
  setItemChecked: (listId, itemId, checked) => ipcRenderer.invoke('item:setChecked', listId, itemId, checked),
  uncheckAll: (listId) => ipcRenderer.invoke('item:uncheckAll', listId),
  setOpacity: (listId, opacity) => ipcRenderer.invoke('overlay:setOpacity', listId, opacity),
  closeOverlay: (listId) => ipcRenderer.invoke('overlay:close', listId),
  onState: (cb) => ipcRenderer.on('state:changed', (_e, s) => cb(s))
});