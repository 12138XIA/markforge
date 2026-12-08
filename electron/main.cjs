const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
let mainWindow = null;
let rendererReadyForExternalFiles = false;
const pendingExternalFilePaths = [];

const ALLOWED_EXTENSIONS = new Set([
  '.md',
  '.markdown',
  '.mdown',
  '.mkd',
  '.mdx',
  '.txt',
]);

// ======================== Single-Instance Lock ========================
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
  process.exit(0);
}

function stripUtf8Bom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function readDiskDocument(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const stat = fs.statSync(filePath);
    return {
      filePath,
      name: path.basename(filePath),
      content: stripUtf8Bom(raw),
      lastModified: stat.mtimeMs,
    };
  } catch (err) {
    console.error('Failed to read external file:', filePath, err);
    return null;
  }
}

function extractFilePathsFromArgv(argv, cwd) {
  if (!Array.isArray(argv)) return [];
  // Packaged exe: [exePath, ...args]; Dev mode: [electronPath, appDir, ...args]
  const startIdx = app.isPackaged ? 1 : 2;
  const baseDir =
    cwd ||
    process.env.INIT_CWD ||
    process.env.PORTABLE_EXECUTABLE_DIR ||
    process.cwd();

  const found = [];
  for (let i = startIdx; i < argv.length; i++) {
    const rawArg = argv[i];
    if (!rawArg || typeof rawArg !== 'string') continue;
    const cleaned = rawArg.trim().replace(/^"(.*)"$/, '$1');
    if (!cleaned || cleaned.startsWith('-')) continue;
    if (/^(https?|file|electron):\/\//i.test(cleaned)) continue;

    const resolved = path.isAbsolute(cleaned)
      ? path.normalize(cleaned)
      : path.resolve(baseDir, cleaned);

    try {
      if (!fs.existsSync(resolved)) continue;
      const stat = fs.statSync(resolved);
      if (!stat.isFile()) continue;

      const ext = path.extname(resolved).toLowerCase();
      // Ignore executables/scripts if accidentally forwarded
      if (['.exe', '.dll', '.asar', '.js', '.cjs', '.mjs'].includes(ext)) continue;
      if (ALLOWED_EXTENSIONS.has(ext) || ext === '') {
        if (!found.includes(resolved)) found.push(resolved);
      }
    } catch {
      // Ignore inaccessible path arguments
    }
  }
  return found;
}

function dispatchExternalFiles(filePaths) {
  if (!filePaths || filePaths.length === 0) return;

  if (rendererReadyForExternalFiles && mainWindow && !mainWindow.isDestroyed()) {
    const docs = filePaths.map(readDiskDocument).filter(Boolean);
    if (docs.length > 0) {
      mainWindow.webContents.send('fs:open-external-files', docs);
    }
  } else {
    for (const fp of filePaths) {
      if (!pendingExternalFilePaths.includes(fp)) {
        pendingExternalFilePaths.push(fp);
      }
    }
  }
}

// Capture files passed on initial cold launch ("Open With", double-click, CLI)
dispatchExternalFiles(extractFilePathsFromArgv(process.argv, process.cwd()));

// Capture files passed when user opens another .md while MarkForge is already running
app.on('second-instance', (_event, commandLine, workingDirectory) => {
  const incomingPaths = extractFilePathsFromArgv(commandLine, workingDirectory);
  dispatchExternalFiles(incomingPaths);

  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  }
});

// macOS open-file compatibility
app.on('open-file', (event, filePath) => {
  event.preventDefault();
  if (filePath && fs.existsSync(filePath)) {
    dispatchExternalFiles([filePath]);
  }
});

// ======================== App Data & Persistence ========================
function getAppDataDir() {
  const dir = path.join(app.getPath('userData'), 'markforge-data');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getHistoryRootDir() {
  const dir = path.join(getAppDataDir(), 'history');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getMetaFilePath() {
  return path.join(getAppDataDir(), 'workspace-state.json');
}

function hashDocKey(docKey) {
  return crypto.createHash('sha256').update(docKey).digest('hex').slice(0, 24);
}

function getDocHistoryFile(docKey) {
  const hashed = hashDocKey(docKey);
  return path.join(getHistoryRootDir(), `${hashed}.json`);
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function readDirectoryTree(dirPath, depth = 0, maxDepth = 6) {
  if (depth > maxDepth) return [];
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }

  const ignored = new Set([
    'node_modules',
    '.git',
    '.vscode',
    'dist',
    'release',
    '.DS_Store',
    '__pycache__',
  ]);

  const dirs = [];
  const files = [];

  for (const entry of entries) {
    if (ignored.has(entry.name)) continue;
    if (entry.name.startsWith('.') && entry.name !== '.github') continue;

    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const children = readDirectoryTree(fullPath, depth + 1, maxDepth);
      if (children.length > 0 || depth < 2) {
        dirs.push({
          name: entry.name,
          path: fullPath,
          type: 'directory',
          children,
        });
      }
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (ALLOWED_EXTENSIONS.has(ext)) {
        files.push({
          name: entry.name,
          path: fullPath,
          type: 'file',
        });
      }
    }
  }

  dirs.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  return [...dirs, ...files];
}

// ======================== Main Window ========================
function createWindow() {
  Menu.setApplicationMenu(null);
  rendererReadyForExternalFiles = false;

  const iconPath = path.join(__dirname, '..', 'build', 'icon.ico');

  mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#0d1117',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.control && input.shift && input.key.toLowerCase() === 'i') {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    } else if (input.key === 'F12') {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    rendererReadyForExternalFiles = false;
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// ======================== Window Controls ========================
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});
ipcMain.handle('window:close', () => mainWindow?.close());
ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false);

// ======================== Launch / External File Handoff ========================
ipcMain.handle('fs:consume-launch-files', async () => {
  rendererReadyForExternalFiles = true;
  if (pendingExternalFilePaths.length === 0) return [];
  const pathsToOpen = pendingExternalFilePaths.splice(0, pendingExternalFilePaths.length);
  return pathsToOpen.map(readDiskDocument).filter(Boolean);
});

// ======================== File Operations ========================
ipcMain.handle('fs:open-file-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '打开 Markdown 文档',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Markdown 文档', extensions: ['md', 'markdown', 'mdown', 'mkd', 'mdx', 'txt'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  });
  if (result.canceled || result.filePaths.length === 0) return [];

  return result.filePaths.map(readDiskDocument).filter(Boolean);
});

ipcMain.handle('fs:open-folder-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '打开文档目录',
    properties: ['openDirectory'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;

  const folderPath = result.filePaths[0];
  return {
    folderPath,
    name: path.basename(folderPath),
    tree: readDirectoryTree(folderPath),
  };
});

ipcMain.handle('fs:read-folder', async (_event, folderPath) => {
  if (!folderPath || !fs.existsSync(folderPath)) return null;
  return {
    folderPath,
    name: path.basename(folderPath),
    tree: readDirectoryTree(folderPath),
  };
});

ipcMain.handle('fs:read-file', async (_event, filePath) => {
  const doc = readDiskDocument(filePath);
  if (!doc) return { ok: false, error: '无法读取指定文件' };
  return { ok: true, ...doc };
});

ipcMain.handle('fs:write-file', async (_event, { filePath, content }) => {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, 'utf-8');
    const stat = fs.statSync(filePath);
    return { ok: true, filePath, lastModified: stat.mtimeMs };
  } catch (error) {
    return { ok: false, error: String(error) };
  }
});

ipcMain.handle('fs:save-file-as', async (_event, { defaultName, content }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '另存为 Markdown 文档',
    defaultPath: defaultName || 'untitled.md',
    filters: [
      { name: 'Markdown 文档', extensions: ['md', 'markdown'] },
      { name: '纯文本', extensions: ['txt'] },
    ],
  });
  if (result.canceled || !result.filePath) return { canceled: true };

  try {
    fs.writeFileSync(result.filePath, content, 'utf-8');
    const stat = fs.statSync(result.filePath);
    return {
      canceled: false,
      ok: true,
      filePath: result.filePath,
      name: path.basename(result.filePath),
      lastModified: stat.mtimeMs,
    };
  } catch (error) {
    return { canceled: false, ok: false, error: String(error) };
  }
});

ipcMain.handle('fs:create-file-in-folder', async (_event, { folderPath, fileName, initialContent }) => {
  try {
    const cleanName = fileName.endsWith('.md') ? fileName : `${fileName}.md`;
    const fullPath = path.join(folderPath, cleanName);
    if (fs.existsSync(fullPath)) {
      return { ok: false, error: '文件已存在' };
    }
    fs.writeFileSync(fullPath, initialContent ?? `# ${cleanName.replace(/\.md$/i, '')}\n\n`, 'utf-8');
    const stat = fs.statSync(fullPath);
    return {
      ok: true,
      filePath: fullPath,
      name: cleanName,
      content: fs.readFileSync(fullPath, 'utf-8'),
      lastModified: stat.mtimeMs,
    };
  } catch (error) {
    return { ok: false, error: String(error) };
  }
});

ipcMain.handle('fs:reveal-in-explorer', async (_event, targetPath) => {
  if (targetPath && fs.existsSync(targetPath)) {
    shell.showItemInFolder(targetPath);
    return true;
  }
  return false;
});

// ======================== Export HTML / PDF ========================
ipcMain.handle('export:html', async (_event, { defaultName, htmlContent }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '导出为独立 HTML',
    defaultPath: (defaultName || 'document').replace(/\.[^.]+$/, '') + '.html',
    filters: [{ name: 'HTML 文档', extensions: ['html'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  try {
    fs.writeFileSync(result.filePath, htmlContent, 'utf-8');
    return { canceled: false, ok: true, filePath: result.filePath };
  } catch (error) {
    return { canceled: false, ok: false, error: String(error) };
  }
});

ipcMain.handle('export:pdf', async (_event, { defaultName }) => {
  if (!mainWindow) return { canceled: true };
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '导出为 PDF',
    defaultPath: (defaultName || 'document').replace(/\.[^.]+$/, '') + '.pdf',
    filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  try {
    const pdfBuffer = await mainWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
    });
    fs.writeFileSync(result.filePath, pdfBuffer);
    return { canceled: false, ok: true, filePath: result.filePath };
  } catch (error) {
    return { canceled: false, ok: false, error: String(error) };
  }
});

// ======================== Version History Persistence ========================
ipcMain.handle('history:list', async (_event, docKey) => {
  const historyFile = getDocHistoryFile(docKey);
  const data = readJsonSafe(historyFile, { docKey, snapshots: [] });
  return Array.isArray(data.snapshots) ? data.snapshots : [];
});

ipcMain.handle('history:save-all', async (_event, { docKey, snapshots }) => {
  const historyFile = getDocHistoryFile(docKey);
  const pinned = snapshots.filter((s) => s.pinned);
  const regular = snapshots.filter((s) => !s.pinned).slice(0, 80);
  const merged = [...pinned, ...regular]
    .filter((v, idx, arr) => arr.findIndex((x) => x.id === v.id) === idx)
    .sort((a, b) => b.timestamp - a.timestamp);
  writeJsonSafe(historyFile, { docKey, updatedAt: Date.now(), snapshots: merged });
  return merged;
});

// ======================== Workspace State Persistence ========================
ipcMain.handle('state:load', async () => {
  return readJsonSafe(getMetaFilePath(), {
    recentFiles: [],
    lastFolder: null,
    theme: 'dark',
  });
});

ipcMain.handle('state:save', async (_event, state) => {
  writeJsonSafe(getMetaFilePath(), state);
  return true;
});
