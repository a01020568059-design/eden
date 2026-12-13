const { contextBridge, ipcRenderer } = require('electron');
// 게임 창에서 쓰는 PC 앱 기능 (전체화면 설정)
contextBridge.exposeInMainWorld('edenApp', {
  getFullscreen: () => ipcRenderer.invoke('fs-get'),
  setFullscreen: v => ipcRenderer.invoke('fs-set', v)
});
