const { app, BrowserWindow, ipcMain, protocol, net, shell } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const CFG = require('./config.js');
const U = require('./updater.js');

protocol.registerSchemesAsPrivileged([
  { scheme: 'eden', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

const GAME = () => path.join(app.getPath('userData'), 'game');
let win = null, gameWin = null, busy = false, ctrl = null;

function send(ch, d) { if (win && !win.isDestroyed()) win.webContents.send(ch, d); }

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 720, resizable: false, maximizable: false, frame: false,
    backgroundColor: '#07060a', show: false, title: 'Eden 런처',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile(path.join(__dirname, 'launcher', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; if (ctrl) ctrl.abort(); });
}

function playGame() {
  if (gameWin) { gameWin.focus(); return; }
  gameWin = new BrowserWindow({
    width: 1280, height: 720, minWidth: 960, minHeight: 540, backgroundColor: '#000',
    title: 'Eden', autoHideMenuBar: true, icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  gameWin.setMenu(null);
  gameWin.loadURL('eden://game/index.html');
  gameWin.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && i.key === 'F11') { gameWin.setFullScreen(!gameWin.isFullScreen()); e.preventDefault(); }
  });
  gameWin.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  if (win) win.hide();
  gameWin.on('closed', () => { gameWin = null; if (win) { win.show(); win.focus(); } else app.quit(); });
}

app.whenReady().then(() => {
  protocol.handle('eden', req => {
    const u = new URL(req.url);
    let p = decodeURIComponent(u.pathname).replace(/^[\\/]+/, '') || 'index.html';
    const root = path.resolve(GAME());
    const fp = path.resolve(root, p);
    if (!fp.startsWith(root + path.sep)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(fp).toString());
  });

  ipcMain.handle('state', async () => {
    const l = await U.readLocal(GAME());
    return { installed: l ? l.version : null, launcher: app.getVersion(), news: l ? l.news || [] : [] };
  });

  ipcMain.handle('check', async () => {
    const remote = await U.fetchRemote(CFG.UPDATE_URL);
    const { need, bytes } = await U.plan(GAME(), remote, false);
    const lu = remote.launcher && remote.launcher.version && remote.launcher.version !== app.getVersion() ? remote.launcher : null;
    return { version: remote.version, news: remote.news || [], count: need.length, bytes, launcherUpdate: lu };
  });

  ipcMain.handle('update', async (e, full) => {
    if (busy) throw new Error('이미 진행 중이에요');
    busy = true; ctrl = new AbortController();
    try {
      const remote = await U.fetchRemote(CFG.UPDATE_URL);
      return await U.update(CFG.UPDATE_URL, GAME(), remote, { full: !!full, signal: ctrl.signal, onProgress: p => send('prog', p) });
    } finally { busy = false; ctrl = null; }
  });

  ipcMain.handle('cancel', () => { if (ctrl) ctrl.abort(); });
  ipcMain.handle('play', () => playGame());
  ipcMain.handle('min', () => win && win.minimize());
  ipcMain.handle('close', () => app.quit());
  ipcMain.handle('folder', () => shell.openPath(GAME()));
  ipcMain.handle('open', (e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });

  createWindow();
});

app.on('window-all-closed', () => app.quit());
