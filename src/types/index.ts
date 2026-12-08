export type ViewMode = 'reader' | 'inplace' | 'split' | 'diff';

export type SidebarTab = 'explorer' | 'outline' | 'history' | 'search';

export type ThemeMode = 'dark' | 'light';

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: FileTreeNode[];
}

export interface DocumentSnapshot {
  id: string;
  timestamp: number;
  label: string;
  type: 'auto' | 'manual' | 'restore-backup' | 'initial';
  content: string;
  charCount: number;
  lineCount: number;
  addedLines: number;
  removedLines: number;
  pinned?: boolean;
}

export interface OpenDocument {
  id: string;
  docKey: string; // filePath for disk files, or virtual key e.g. "builtin://welcome.md"
  name: string;
  filePath: string | null;
  content: string;
  savedContent: string;
  isDirty: boolean;
  isBuiltin?: boolean;
  lastModified: number;
  cursorLine: number;
  cursorCol: number;
}

export interface TocHeading {
  id: string;
  level: number;
  text: string;
  line: number;
}

export interface RecentFileEntry {
  filePath: string;
  name: string;
  openedAt: number;
}

export interface WorkspaceState {
  recentFiles: RecentFileEntry[];
  lastFolder: string | null;
  theme: ThemeMode;
}

export interface DiskDocumentPayload {
  filePath: string;
  name: string;
  content: string;
  lastModified: number;
}

export interface ElectronAPI {
  platform: string;
  isElectron: boolean;
  minimizeWindow: () => Promise<void>;
  maximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  onMaximizedChanged: (callback: (isMax: boolean) => void) => () => void;
  consumeLaunchFiles: () => Promise<DiskDocumentPayload[]>;
  onOpenExternalFiles: (callback: (docs: DiskDocumentPayload[]) => void) => () => void;
  openFileDialog: () => Promise<DiskDocumentPayload[]>;
  openFolderDialog: () => Promise<{ folderPath: string; name: string; tree: FileTreeNode[] } | null>;
  readFolder: (folderPath: string) => Promise<{ folderPath: string; name: string; tree: FileTreeNode[] } | null>;
  readFile: (filePath: string) => Promise<{ ok: boolean; filePath?: string; name?: string; content?: string; lastModified?: number; error?: string }>;
  writeFile: (filePath: string, content: string) => Promise<{ ok: boolean; filePath?: string; lastModified?: number; error?: string }>;
  saveFileAs: (defaultName: string, content: string) => Promise<{ canceled: boolean; ok?: boolean; filePath?: string; name?: string; lastModified?: number; error?: string }>;
  createFileInFolder: (folderPath: string, fileName: string, initialContent?: string) => Promise<{ ok: boolean; filePath?: string; name?: string; content?: string; lastModified?: number; error?: string }>;
  revealInExplorer: (targetPath: string) => Promise<boolean>;
  getPathForFile: (file: File) => string;
  exportHtml: (defaultName: string, htmlContent: string) => Promise<{ canceled: boolean; ok?: boolean; filePath?: string; error?: string }>;
  exportPdf: (defaultName: string) => Promise<{ canceled: boolean; ok?: boolean; filePath?: string; error?: string }>;
  listHistory: (docKey: string) => Promise<DocumentSnapshot[]>;
  saveHistory: (docKey: string, snapshots: DocumentSnapshot[]) => Promise<DocumentSnapshot[]>;
  loadWorkspaceState: () => Promise<WorkspaceState>;
  saveWorkspaceState: (state: WorkspaceState) => Promise<boolean>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
