const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sketchphoto', {
  /** Asks where to save: a file (one photo) or a folder (several). Resolves { ok, kind }. */
  chooseTarget: (opts) => ipcRenderer.invoke('export:choose', opts),
  /** Writes one rendered photo to the chosen target. Resolves { path, size }. */
  writeFile: (payload) => ipcRenderer.invoke('export:write', payload),
  revealFile: (p) => ipcRenderer.invoke('file:reveal', p),
});
