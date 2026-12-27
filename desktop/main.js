const { app, BrowserWindow } = require('electron');

const productionUrl = 'https://wave-nu-bay.vercel.app/login';
const localUrl = 'http://localhost:5173/login';
const url = process.env.WAVE_DEV_URL || (process.argv.includes('--local') ? localUrl : productionUrl);

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 820,
    autoHideMenuBar: true,
    title: 'Wave.',
    backgroundColor: '#0a0a0c',
  });
  window.loadURL(url).catch(error => console.error('Não foi possível abrir o Wave:', error.message));
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
