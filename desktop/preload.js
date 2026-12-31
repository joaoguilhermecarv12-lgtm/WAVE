const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('waveDesktop', {
  openOAuth: url => ipcRenderer.invoke('wave:open-oauth', url),
  onOAuthCallback: listener => {
    const handler = (_event, url) => listener(url);
    ipcRenderer.on('wave:oauth-callback', handler);
    return () => ipcRenderer.removeListener('wave:oauth-callback', handler);
  },
  getVersion: () => ipcRenderer.invoke('wave:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('wave:check-update'),
  quitAndInstall: () => ipcRenderer.invoke('wave:quit-and-install'),
  setMinimizeToTray: enabled => ipcRenderer.invoke('wave:set-minimize-to-tray', Boolean(enabled)),
  onUpdateStatus: listener => {
    const handler = (_event, payload) => listener(payload);
    ipcRenderer.on('wave:update-status', handler);
    return () => ipcRenderer.removeListener('wave:update-status', handler);
  },
});
