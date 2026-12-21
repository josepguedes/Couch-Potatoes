// What the site may ask of the app: Christmas icon, and updating itself.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('couchDesktop', {
  setChristmas: (on) => ipcRenderer.send('couch:christmas', Boolean(on)),
  /** { status: 'idle' | 'downloading' | 'ready' | 'manual', version?, percent? } */
  getServer: () => ipcRenderer.invoke('couch:server'),
  getUpdate: () => ipcRenderer.invoke('couch:update-state'),
  onUpdate: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('couch:update', listener);
    return () => ipcRenderer.removeListener('couch:update', listener);
  },
  installUpdate: () => ipcRenderer.send('couch:update-install'),
});
