// Lets the site tell the app that it is Christmas, so the app's own icon follows suit.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('couchDesktop', {
  setChristmas: (on) => ipcRenderer.send('couch:christmas', Boolean(on)),
});
