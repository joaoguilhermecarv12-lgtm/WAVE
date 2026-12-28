const path = require('node:path');
const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const { isAppUrl, isAuthorizeUrl, isCallbackUrl } = require('./security');

const productionUrl = 'https://wave-nu-bay.vercel.app/login';
const localUrl = 'http://localhost:5173/login';
// O executável distribuído ignora WAVE_DEV_URL.
const url = (!app.isPackaged && process.env.WAVE_DEV_URL) || (process.argv.includes('--local') ? localUrl : productionUrl);
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    autoHideMenuBar: true,
    title: 'Wave.',
    backgroundColor: '#0a0a0c',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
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
    registerProtocol();
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    ipcMain.handle('wave:open-oauth', (event, target) => {
      if (!isAppUrl(event.senderFrame?.url, url) || !isAuthorizeUrl(target)) throw new Error('Endereço de login não permitido.');
      return shell.openExternal(target);
    });
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
