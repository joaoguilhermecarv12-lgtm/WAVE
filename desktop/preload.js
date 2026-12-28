const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('waveDesktop', {
  openOAuth: url => ipcRenderer.invoke('wave:open-oauth', url),
  onOAuthCallback: listener => {
    const handler = (_event, url) => listener(url);
    ipcRenderer.on('wave:oauth-callback', handler);
    return () => ipcRenderer.removeListener('wave:oauth-callback', handler);
  },
});
