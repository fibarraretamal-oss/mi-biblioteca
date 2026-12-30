const { contextBridge, ipcRenderer } = require('electron');

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('desktop', {
  dbOpen: call('db:open'),
  dbExec: call('db:exec'),
  dbRun: call('db:run'),
  dbAll: call('db:all'),
  coverWrite: call('cover:write'),
  coverRead: call('cover:read'),
  coverList: call('cover:list'),
  coverRemove: call('cover:remove'),
  saveZip: call('zip:save'),
  openZip: call('zip:open'),
});
