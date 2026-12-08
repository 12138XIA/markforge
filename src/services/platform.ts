import type {
  DiskDocumentPayload,
  DocumentSnapshot,
  FileTreeNode,
  WorkspaceState,
} from '../types';

const LS_HISTORY_PREFIX = 'markforge:history:';
const LS_STATE_KEY = 'markforge:workspace-state';

export const isElectronEnv = (): boolean => Boolean(window.electronAPI?.isElectron);

export async function consumeLaunchFilesNative(): Promise<DiskDocumentPayload[]> {
  if (window.electronAPI?.consumeLaunchFiles) {
    return window.electronAPI.consumeLaunchFiles();
  }
  return [];
}

export function subscribeExternalOpenFilesNative(
  callback: (docs: DiskDocumentPayload[]) => void
): () => void {
  if (window.electronAPI?.onOpenExternalFiles) {
    return window.electronAPI.onOpenExternalFiles(callback);
  }
  return () => {};
}

export async function openFilesNative(): Promise<
  Array<{ filePath: string | null; name: string; content: string; lastModified: number }>
> {
  if (window.electronAPI) {
    return window.electronAPI.openFileDialog();
  }
  // Browser fallback via hidden file input
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.markdown,.mdown,.mkd,.mdx,.txt';
    input.multiple = true;
    input.onchange = async () => {
      const files = Array.from(input.files || []);
      const results = await Promise.all(
        files.map(async (f) => ({
          filePath: null,
          name: f.name,
          content: await f.text(),
          lastModified: f.lastModified,
        }))
      );
      resolve(results);
    };
    input.click();
  });
}

export async function openFolderNative(): Promise<{
  folderPath: string;
  name: string;
  tree: FileTreeNode[];
} | null> {
  if (window.electronAPI) {
    return window.electronAPI.openFolderDialog();
  }
  return null;
}

export async function readFolderNative(folderPath: string) {
  if (window.electronAPI) {
    return window.electronAPI.readFolder(folderPath);
  }
  return null;
}

export async function readFileNative(filePath: string) {
  if (window.electronAPI) {
    return window.electronAPI.readFile(filePath);
  }
  return { ok: false, error: '当前运行在浏览器预览模式，无法直接读取本地路径' };
}

export async function writeFileNative(filePath: string, content: string) {
  if (window.electronAPI) {
    return window.electronAPI.writeFile(filePath, content);
  }
  return { ok: true, filePath, lastModified: Date.now() };
}

export async function saveFileAsNative(defaultName: string, content: string) {
  if (window.electronAPI) {
    return window.electronAPI.saveFileAs(defaultName, content);
  }
  // Browser fallback download
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultName.endsWith('.md') ? defaultName : `${defaultName}.md`;
  a.click();
  URL.revokeObjectURL(url);
  return { canceled: false, ok: true, filePath: undefined, name: a.download, lastModified: Date.now() };
}

export async function createFileInFolderNative(
  folderPath: string,
  fileName: string,
  initialContent?: string
) {
  if (window.electronAPI) {
    return window.electronAPI.createFileInFolder(folderPath, fileName, initialContent);
  }
  return { ok: false, error: '请在 Electron 桌面端使用本地目录新建文件' };
}

export async function revealInExplorerNative(targetPath: string) {
  if (window.electronAPI) {
    return window.electronAPI.revealInExplorer(targetPath);
  }
  return false;
}

export async function exportHtmlNative(defaultName: string, htmlContent: string) {
  if (window.electronAPI) {
    return window.electronAPI.exportHtml(defaultName, htmlContent);
  }
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = (defaultName || 'document').replace(/\.[^.]+$/, '') + '.html';
  a.click();
  URL.revokeObjectURL(url);
  return { canceled: false, ok: true };
}

export async function exportPdfNative(defaultName: string) {
  if (window.electronAPI) {
    return window.electronAPI.exportPdf(defaultName);
  }
  window.print();
  return { canceled: false, ok: true };
}

export async function listHistoryNative(docKey: string): Promise<DocumentSnapshot[]> {
  if (window.electronAPI) {
    return window.electronAPI.listHistory(docKey);
  }
  try {
    const raw = localStorage.getItem(LS_HISTORY_PREFIX + docKey);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function saveHistoryNative(
  docKey: string,
  snapshots: DocumentSnapshot[]
): Promise<DocumentSnapshot[]> {
  if (window.electronAPI) {
    return window.electronAPI.saveHistory(docKey, snapshots);
  }
  try {
    const trimmed = snapshots.slice(0, 80);
    localStorage.setItem(LS_HISTORY_PREFIX + docKey, JSON.stringify(trimmed));
    return trimmed;
  } catch {
    return snapshots;
  }
}

export async function loadWorkspaceStateNative(): Promise<WorkspaceState> {
  const fallback: WorkspaceState = {
    recentFiles: [],
    lastFolder: null,
    theme: 'dark',
  };
  if (window.electronAPI) {
    return window.electronAPI.loadWorkspaceState();
  }
  try {
    const raw = localStorage.getItem(LS_STATE_KEY);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export async function saveWorkspaceStateNative(state: WorkspaceState): Promise<void> {
  if (window.electronAPI) {
    await window.electronAPI.saveWorkspaceState(state);
    return;
  }
  try {
    localStorage.setItem(LS_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}
