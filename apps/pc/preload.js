const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('eden', {
  state: () => ipcRenderer.invoke('state'),
  check: () => ipcRenderer.invoke('check'),
  update: full => ipcRenderer.invoke('update', full),
  cancel: () => ipcRenderer.invoke('cancel'),
  play: () => ipcRenderer.invoke('play'),
  min: () => ipcRenderer.invoke('min'),
  close: () => ipcRenderer.invoke('close'),
  folder: () => ipcRenderer.invoke('folder'),
  open: url => ipcRenderer.invoke('open', url),
  onProgress: cb => ipcRenderer.on('prog', (e, d) => cb(d))
});
