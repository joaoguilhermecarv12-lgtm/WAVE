const path = require('node:path');
const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const { isAppUrl, isAuthorizeUrl, isCallbackUrl } = require('./security');
let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch { /* dev sem electron-updater */ }

const productionUrl = 'https://wave-nu-bay.vercel.app/login';
const localUrl = 'http://localhost:5173/login';
// O executável distribuído ignora WAVE_DEV_URL.
const url = (!app.isPackaged && process.env.WAVE_DEV_URL) || (process.argv.includes('--local') ? localUrl : productionUrl);
let mainWindow = null;
let minimizeToTray = false;
let isQuitting = false;

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('wave:update-status', payload);
  }
}

function setupAutoUpdater() {
  if (!autoUpdater || !app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpdateStatus({ status: 'checking' }));
  autoUpdater.on('update-available', info => sendUpdateStatus({ status: 'available', version: info?.version }));
  autoUpdater.on('update-not-available', info => sendUpdateStatus({ status: 'up-to-date', version: info?.version || app.getVersion() }));
  autoUpdater.on('download-progress', progress => sendUpdateStatus({ status: 'downloading', percent: Math.round(progress?.percent || 0) }));
  autoUpdater.on('update-downloaded', info => sendUpdateStatus({ status: 'downloaded', version: info?.version }));
  autoUpdater.on('error', err => sendUpdateStatus({ status: 'error', message: err?.message || 'Erro ao verificar atualizações.' }));
  void autoUpdater.checkForUpdates().catch(() => {});
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    autoHideMenuBar: true,
    title: 'Wave.',
    icon: path.join(__dirname, 'icon.ico'),
    backgroundColor: '#0a0a0c',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      partition: 'persist:wave-app',
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  const contents = mainWindow.webContents;
  const guard = (event, target) => { if (!isAppUrl(target, url)) event.preventDefault(); };
  contents.on('will-navigate', guard);
  contents.on('will-redirect', guard);
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.setWindowOpenHandler(({ url: target }) => {
    if (target.startsWith('https://')) void shell.openExternal(target);
    return { action: 'deny' };
  });
  mainWindow.on('close', event => {
    if (minimizeToTray && !isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadURL(url).catch(error => console.error('Não foi possível abrir o Wave:', error.message));
}

function handleCallback(target) {
  if (!target || !isCallbackUrl(target) || !mainWindow) return;
  if (isAppUrl(mainWindow.webContents.getURL(), url)) mainWindow.webContents.send('wave:oauth-callback', target);
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
}

function registerProtocol() {
  // No executável portátil, execPath aponta para uma pasta temporária.
  const executable = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  const args = process.defaultApp ? [path.resolve(process.argv[1]), ...(process.argv.includes('--local') ? ['--local'] : [])] : [];
  app.setAsDefaultProtocolClient('wave', executable, args);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Windows e Linux entregam o link por uma segunda instância; macOS usa open-url.
  app.on('second-instance', (_event, argv) => {
    handleCallback(argv.find(isCallbackUrl));
    mainWindow?.focus();
  });
  app.on('open-url', (event, target) => { event.preventDefault(); handleCallback(target); });

  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('app.wave.desktop');
    registerProtocol();
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.fromPartition('persist:wave-app').setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    ipcMain.handle('wave:open-oauth', (event, target) => {
      if (!isAppUrl(event.senderFrame?.url, url) || !isAuthorizeUrl(target)) throw new Error('Endereço de login não permitido.');
      return shell.openExternal(target);
    });
    ipcMain.handle('wave:get-version', () => app.getVersion());
    ipcMain.handle('wave:check-update', async () => {
      if (!autoUpdater || !app.isPackaged) {
        return { status: 'dev', version: app.getVersion(), message: 'Auto-update ativo apenas no instalador .exe.' };
      }
      try {
        await autoUpdater.checkForUpdates();
        return { status: 'checking', version: app.getVersion() };
      } catch (err) {
        return { status: 'error', message: err?.message || 'Não foi possível verificar atualizações.' };
      }
    });
    ipcMain.handle('wave:quit-and-install', () => {
      if (autoUpdater && app.isPackaged) { isQuitting = true; autoUpdater.quitAndInstall(); }
    });
    ipcMain.handle('wave:set-minimize-to-tray', (_event, enabled) => {
      minimizeToTray = Boolean(enabled);
    });
    app.on('before-quit', () => { isQuitting = true; });
    createWindow();
    setupAutoUpdater();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
