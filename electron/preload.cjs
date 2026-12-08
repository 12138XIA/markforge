const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  isElectron: true,

  // Window controls
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  isWindowMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onMaximizedChanged: (callback) => {
    const handler = (_event, isMax) => callback(isMax);
    ipcRenderer.on('window:maximized-changed', handler);
    return () => ipcRenderer.removeListener('window:maximized-changed', handler);
  },

  // Launch & external file open ("Open With" / double-click / second-instance)
  consumeLaunchFiles: () => ipcRenderer.invoke('fs:consume-launch-files'),
  onOpenExternalFiles: (callback) => {
    const handler = (_event, docs) => callback(docs);
    ipcRenderer.on('fs:open-external-files', handler);
    return () => ipcRenderer.removeListener('fs:open-external-files', handler);
  },

  // File system
  openFileDialog: () => ipcRenderer.invoke('fs:open-file-dialog'),
  openFolderDialog: () => ipcRenderer.invoke('fs:open-folder-dialog'),
  readFolder: (folderPath) => ipcRenderer.invoke('fs:read-folder', folderPath),
  readFile: (filePath) => ipcRenderer.invoke('fs:read-file', filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke('fs:write-file', { filePath, content }),
  saveFileAs: (defaultName, content) => ipcRenderer.invoke('fs:save-file-as', { defaultName, content }),
  createFileInFolder: (folderPath, fileName, initialContent) =>
    ipcRenderer.invoke('fs:create-file-in-folder', { folderPath, fileName, initialContent }),
  revealInExplorer: (targetPath) => ipcRenderer.invoke('fs:reveal-in-explorer', targetPath),

  // Drag & drop path resolution (Electron 32+ safe API)
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return file.path || '';
    }
  },

  // Export
  exportHtml: (defaultName, htmlContent) => ipcRenderer.invoke('export:html', { defaultName, htmlContent }),
  exportPdf: (defaultName) => ipcRenderer.invoke('export:pdf', { defaultName }),

  // History persistence
  listHistory: (docKey) => ipcRenderer.invoke('history:list', docKey),
  saveHistory: (docKey, snapshots) => ipcRenderer.invoke('history:save-all', { docKey, snapshots }),

  // Workspace state
  loadWorkspaceState: () => ipcRenderer.invoke('state:load'),
  saveWorkspaceState: (state) => ipcRenderer.invoke('state:save', state),
});
