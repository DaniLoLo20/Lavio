const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lavioTime', {
  pair: (payload) => ipcRenderer.invoke('time:pair', payload),
  getState: () => ipcRenderer.invoke('time:get-state'),
  onState: (cb) => ipcRenderer.on('time:state', (_e, data) => cb(data)),
  onWarning: (cb) => ipcRenderer.on('time:warning', (_e, data) => cb(data)),
  onConnection: (cb) => ipcRenderer.on('time:connection', (_e, ok) => cb(ok)),
  onMessage: (cb) => ipcRenderer.on('time:message', (_e, msg) => cb(msg)),
});
