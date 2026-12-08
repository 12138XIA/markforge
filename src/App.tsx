import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Files,
  ListTree,
  History,
  Search,
  X,
  FileText,
  Upload,
} from 'lucide-react';
import type {
  DiskDocumentPayload,
  DocumentSnapshot,
  FileTreeNode,
  OpenDocument,
  RecentFileEntry,
  SidebarTab,
  ThemeMode,
  TocHeading,
  ViewMode,
} from './types';
import {
  BUILTIN_DOC_KEY,
  DEMO_DOCUMENT_CONTENT,
  createInitialDemoSnapshots,
} from './services/demoContent';
import {
  consumeLaunchFilesNative,
  subscribeExternalOpenFilesNative,
  openFilesNative,
  openFolderNative,
  readFolderNative,
  readFileNative,
  writeFileNative,
  saveFileAsNative,
  createFileInFolderNative,
  revealInExplorerNative,
  exportHtmlNative,
  exportPdfNative,
  listHistoryNative,
  saveHistoryNative,
  loadWorkspaceStateNative,
  saveWorkspaceStateNative,
} from './services/platform';
import { extractTocQuick, parseMarkdownDocument } from './services/markdownEngine';
import { renderMermaidSvg } from './services/mermaidRenderer';
import { computeLineStats } from './services/diffEngine';
import { SNIPPET_TEMPLATES } from './services/templates';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { StatusBar } from './components/StatusBar';
import { MarkdownPreview, type MarkdownPreviewHandle } from './components/MarkdownPreview';
import { CodeMirrorEditor, type CodeMirrorEditorHandle } from './components/CodeMirrorEditor';
import { EditorToolbar } from './components/EditorToolbar';
import { DiffViewer } from './components/DiffViewer';
import { CommandPalette, type CommandItem } from './components/CommandPalette';
import { SnapshotModal } from './components/SnapshotModal';

function makeId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createDemoDocument(): OpenDocument {
  return {
    id: 'doc-welcome',
    docKey: BUILTIN_DOC_KEY,
    name: 'MarkForge-使用指南与能力演示.md',
    filePath: null,
    content: DEMO_DOCUMENT_CONTENT,
    savedContent: DEMO_DOCUMENT_CONTENT,
    isDirty: false,
    isBuiltin: true,
    lastModified: Date.now(),
    cursorLine: 1,
    cursorCol: 1,
  };
}

export const App: React.FC = () => {
  // Documents & tabs
  const [docs, setDocs] = useState<OpenDocument[]>(() => [createDemoDocument()]);
  const [activeDocId, setActiveDocId] = useState<string>('doc-welcome');

  // Layout & UI state
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('outline');
  const [sidebarWidth, setSidebarWidth] = useState<number>(264);
  const [splitRatio, setSplitRatio] = useState<number>(0.5);
  const [syncScroll, setSyncScroll] = useState<boolean>(true);
  const [commandOpen, setCommandOpen] = useState<boolean>(false);
  const [snapshotModalOpen, setSnapshotModalOpen] = useState<boolean>(false);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  // Workspace explorer state
  const [folderPath, setFolderPath] = useState<string | null>(null);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [fileTree, setFileTree] = useState<FileTreeNode[]>([]);
  const [recentFiles, setRecentFiles] = useState<RecentFileEntry[]>([]);

  // Version history state (keyed by docKey)
  const [historyMap, setHistoryMap] = useState<Record<string, DocumentSnapshot[]>>({});
  const [diffBaseId, setDiffBaseId] = useState<string>('');
  const [diffTargetId, setDiffTargetId] = useState<string>('__current__');

  // Toast notification
  const [toast, setToast] = useState<{ id: number; text: string; tone?: 'info' | 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Refs for editors & preview
  const editorRef = useRef<CodeMirrorEditorHandle>(null);
  const previewRef = useRef<MarkdownPreviewHandle>(null);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const docsRef = useRef<OpenDocument[]>(docs);
  docsRef.current = docs;

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) ?? docs[0],
    [docs, activeDocId]
  );

  const activeSnapshots = useMemo(
    () => (activeDoc ? historyMap[activeDoc.docKey] ?? [] : []),
    [historyMap, activeDoc]
  );

  const toc = useMemo(
    () => extractTocQuick(activeDoc?.content ?? ''),
    [activeDoc?.content]
  );

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Apply theme attribute to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Load workspace state on boot
  useEffect(() => {
    loadWorkspaceStateNative().then(async (state) => {
      if (state.theme === 'light' || state.theme === 'dark') {
        setTheme(state.theme);
      }
      if (Array.isArray(state.recentFiles)) {
        setRecentFiles(state.recentFiles.slice(0, 12));
      }
      if (state.lastFolder) {
        const res = await readFolderNative(state.lastFolder);
        if (res) {
          setFolderPath(res.folderPath);
          setFolderName(res.name);
          setFileTree(res.tree);
        }
      }
    });
  }, []);

  // Persist workspace state changes
  const persistWorkspace = useCallback(
    (nextTheme: ThemeMode, nextRecent: RecentFileEntry[], nextFolder: string | null) => {
      saveWorkspaceStateNative({
        theme: nextTheme,
        recentFiles: nextRecent.slice(0, 12),
        lastFolder: nextFolder,
      });
    },
    []
  );

  // Load snapshots whenever activeDoc changes
  useEffect(() => {
    if (!activeDoc) return;
    const key = activeDoc.docKey;
    if (historyMap[key] !== undefined) return;

    listHistoryNative(key).then(async (loaded) => {
      let snaps = loaded;
      if (key === BUILTIN_DOC_KEY && snaps.length === 0) {
        snaps = createInitialDemoSnapshots();
        await saveHistoryNative(key, snaps);
      }
      setHistoryMap((prev) => ({ ...prev, [key]: snaps }));
    });
  }, [activeDoc, historyMap]);

  // Keep diffBaseId valid when switching docs or snapshots
  useEffect(() => {
    if (activeSnapshots.length === 0) {
      setDiffBaseId('');
      setDiffTargetId('__current__');
      return;
    }
    const baseValid =
      diffBaseId === '__current__' || activeSnapshots.some((s) => s.id === diffBaseId);
    if (!baseValid) {
      // Pick second snapshot (or latest) against current so user immediately sees meaningful diff
      const preferred =
        activeSnapshots.length >= 2 ? activeSnapshots[1].id : activeSnapshots[0].id;
      setDiffBaseId(preferred);
      setDiffTargetId('__current__');
    }
  }, [activeDoc?.docKey, activeSnapshots, diffBaseId]);

  // ======================== Document Mutations ========================

  const updateActiveContent = useCallback(
    (nextContent: string) => {
      setDocs((prev) =>
        prev.map((d) =>
          d.id === activeDocId
            ? { ...d, content: nextContent, isDirty: nextContent !== d.savedContent }
            : d
        )
      );
    },
    [activeDocId]
  );

  const updateActiveCursor = useCallback(
    (line: number, col: number) => {
      setDocs((prev) =>
        prev.map((d) =>
          d.id === activeDocId ? { ...d, cursorLine: line, cursorCol: col } : d
        )
      );
    },
    [activeDocId]
  );

  const addRecentFile = useCallback(
    (filePath: string, name: string) => {
      setRecentFiles((prev) => {
        const filtered = prev.filter((r) => r.filePath !== filePath);
        const next = [{ filePath, name, openedAt: Date.now() }, ...filtered].slice(0, 12);
        persistWorkspace(theme, next, folderPath);
        return next;
      });
    },
    [theme, folderPath, persistWorkspace]
  );

  const openOrActivateDoc = useCallback(
    (incoming: { filePath: string | null; name: string; content: string; lastModified?: number }) => {
      const existing = incoming.filePath
        ? docs.find((d) => d.filePath === incoming.filePath)
        : undefined;
      if (existing) {
        setActiveDocId(existing.id);
        return;
      }

      const id = makeId('doc');
      const docKey = incoming.filePath || `virtual://${id}/${incoming.name}`;
      const newDoc: OpenDocument = {
        id,
        docKey,
        name: incoming.name,
        filePath: incoming.filePath,
        content: incoming.content,
        savedContent: incoming.content,
        isDirty: false,
        lastModified: incoming.lastModified || Date.now(),
        cursorLine: 1,
        cursorCol: 1,
      };
      setDocs((prev) => [...prev, newDoc]);
      setActiveDocId(id);

      if (incoming.filePath) {
        addRecentFile(incoming.filePath, incoming.name);
      }

      // Ensure an initial snapshot exists for newly opened files
      listHistoryNative(docKey).then(async (existingSnaps) => {
        if (existingSnaps.length === 0) {
          const initialSnap: DocumentSnapshot = {
            id: makeId('snap'),
            timestamp: Date.now(),
            label: '初始打开基准版本',
            type: 'initial',
            content: incoming.content,
            charCount: incoming.content.length,
            lineCount: incoming.content.split('\n').length,
            addedLines: incoming.content.split('\n').length,
            removedLines: 0,
          };
          const saved = await saveHistoryNative(docKey, [initialSnap]);
          setHistoryMap((prev) => ({ ...prev, [docKey]: saved }));
        } else {
          setHistoryMap((prev) => ({ ...prev, [docKey]: existingSnaps }));
        }
      });
    },
    [docs, addRecentFile]
  );

  // Handle external OS file opens ("Open With", double-click, second-instance CLI)
  const openExternalDocuments = useCallback(
    (incomingList: DiskDocumentPayload[], isColdLaunch: boolean) => {
      if (!incomingList || incomingList.length === 0) return;

      const currentDocs = docsRef.current;
      const onlyUntouchedWelcome =
        currentDocs.length === 1 && currentDocs[0].isBuiltin && !currentDocs[0].isDirty;

      // Pre-compute deterministic IDs before updating React state
      const plannedNewIds = new Map<string, string>();
      let firstTargetId = '';

      for (const incoming of incomingList) {
        const existing = onlyUntouchedWelcome
          ? undefined
          : currentDocs.find((d) => d.filePath === incoming.filePath);
        if (existing) {
          if (!firstTargetId) firstTargetId = existing.id;
        } else {
          const newId = makeId('doc');
          plannedNewIds.set(incoming.filePath, newId);
          if (!firstTargetId) firstTargetId = newId;
        }
      }

      setDocs((prev) => {
        const replaceWelcome =
          prev.length === 1 && prev[0].isBuiltin && !prev[0].isDirty;
        const nextDocs: OpenDocument[] = replaceWelcome ? [] : [...prev];

        for (const incoming of incomingList) {
          const existingIdx = nextDocs.findIndex((d) => d.filePath === incoming.filePath);
          if (existingIdx !== -1) {
            const existing = nextDocs[existingIdx];
            if (!existing.isDirty) {
              nextDocs[existingIdx] = {
                ...existing,
                content: incoming.content,
                savedContent: incoming.content,
                lastModified: incoming.lastModified,
              };
            }
          } else {
            const id = plannedNewIds.get(incoming.filePath) || makeId('doc');
            nextDocs.push({
              id,
              docKey: incoming.filePath,
              name: incoming.name,
              filePath: incoming.filePath,
              content: incoming.content,
              savedContent: incoming.content,
              isDirty: false,
              lastModified: incoming.lastModified || Date.now(),
              cursorLine: 1,
              cursorCol: 1,
            });
          }
        }

        return nextDocs.length > 0 ? nextDocs : prev;
      });

      if (firstTargetId) {
        setActiveDocId(firstTargetId);
      }
      if (isColdLaunch) {
        setViewMode('reader');
      }

      // Record in recent files & initialize history baseline
      for (const incoming of incomingList) {
        addRecentFile(incoming.filePath, incoming.name);
        listHistoryNative(incoming.filePath).then(async (existingSnaps) => {
          if (existingSnaps.length === 0) {
            const initialSnap: DocumentSnapshot = {
              id: makeId('snap'),
              timestamp: Date.now(),
              label: '初始打开基准版本',
              type: 'initial',
              content: incoming.content,
              charCount: incoming.content.length,
              lineCount: incoming.content.split('\n').length,
              addedLines: incoming.content.split('\n').length,
              removedLines: 0,
            };
            const saved = await saveHistoryNative(incoming.filePath, [initialSnap]);
            setHistoryMap((prev) => ({ ...prev, [incoming.filePath]: saved }));
          } else {
            setHistoryMap((prev) => ({ ...prev, [incoming.filePath]: existingSnaps }));
          }
        });
      }

      if (incomingList.length === 1) {
        showToast(`已打开文档：${incomingList[0].name}`, 'success');
      } else {
        showToast(`已打开 ${incomingList.length} 个文档`, 'success');
      }
    },
    [addRecentFile, showToast]
  );

  const openExternalRef = useRef(openExternalDocuments);
  openExternalRef.current = openExternalDocuments;

  useEffect(() => {
    const unsubscribe = subscribeExternalOpenFilesNative((incoming) => {
      openExternalRef.current(incoming, false);
    });
    consumeLaunchFilesNative().then((launchDocs) => {
      if (launchDocs.length > 0) {
        openExternalRef.current(launchDocs, true);
      }
    });
    return unsubscribe;
  }, []);

  // ======================== Snapshot Operations ========================

  const createSnapshot = useCallback(
    async (
      doc: OpenDocument,
      label?: string,
      type: DocumentSnapshot['type'] = 'manual',
      skipIfUnchanged = false
    ) => {
      const currentList = historyMap[doc.docKey] ?? (await listHistoryNative(doc.docKey));
      const latest = currentList[0];
      if (skipIfUnchanged && latest && latest.content === doc.content) {
        return false;
      }

      const stats = latest
        ? computeLineStats(latest.content, doc.content)
        : { added: doc.content.split('\n').length, removed: 0 };

      const snap: DocumentSnapshot = {
        id: makeId('snap'),
        timestamp: Date.now(),
        label:
          label ||
          (type === 'auto'
            ? `保存自动快照 (${new Date().toLocaleTimeString()})`
            : type === 'restore-backup'
              ? '恢复前自动安全备份'
              : `手动快照 #${currentList.length + 1}`),
        type,
        content: doc.content,
        charCount: doc.content.length,
        lineCount: doc.content.split('\n').length,
        addedLines: stats.added,
        removedLines: stats.removed,
        pinned: false,
      };

      const saved = await saveHistoryNative(doc.docKey, [snap, ...currentList]);
      setHistoryMap((prev) => ({ ...prev, [doc.docKey]: saved }));
      return true;
    },
    [historyMap]
  );

  const handleManualSnapshot = useCallback(
    async (label?: string) => {
      if (!activeDoc) return;
      await createSnapshot(activeDoc, label, 'manual', false);
      showToast(`已创建历史快照：${label || '手动快照'}`, 'success');
    },
    [activeDoc, createSnapshot, showToast]
  );

  const handleRestoreSnapshot = useCallback(
    async (snap: DocumentSnapshot) => {
      if (!activeDoc) return;
      // Save safety backup of current content before restoring
      await createSnapshot(activeDoc, '恢复前自动安全备份', 'restore-backup', true);
      updateActiveContent(snap.content);
      setViewMode((m) => (m === 'diff' ? 'split' : m));
      showToast(`已恢复到版本「${snap.label}」（原内容已自动备份）`, 'success');
    },
    [activeDoc, createSnapshot, updateActiveContent, showToast]
  );

  const handleTogglePinSnapshot = useCallback(
    async (snapId: string) => {
      if (!activeDoc) return;
      const list = historyMap[activeDoc.docKey] ?? [];
      const updated = list.map((s) => (s.id === snapId ? { ...s, pinned: !s.pinned } : s));
      const saved = await saveHistoryNative(activeDoc.docKey, updated);
      setHistoryMap((prev) => ({ ...prev, [activeDoc.docKey]: saved }));
    },
    [activeDoc, historyMap]
  );

  const handleDeleteSnapshot = useCallback(
    async (snapId: string) => {
      if (!activeDoc) return;
      const list = historyMap[activeDoc.docKey] ?? [];
      const updated = list.filter((s) => s.id !== snapId);
      const saved = await saveHistoryNative(activeDoc.docKey, updated);
      setHistoryMap((prev) => ({ ...prev, [activeDoc.docKey]: saved }));
      showToast('已删除该历史快照', 'info');
    },
    [activeDoc, historyMap, showToast]
  );

  // ======================== File Operations ========================

  const handleOpenFile = useCallback(async () => {
    const files = await openFilesNative();
    if (files.length === 0) return;
    for (const f of files) {
      openOrActivateDoc(f);
    }
    showToast(`已打开 ${files.length} 个文档`, 'success');
  }, [openOrActivateDoc, showToast]);

  const handleOpenFolder = useCallback(async () => {
    const res = await openFolderNative();
    if (!res) return;
    setFolderPath(res.folderPath);
    setFolderName(res.name);
    setFileTree(res.tree);
    setSidebarOpen(true);
    setSidebarTab('explorer');
    persistWorkspace(theme, recentFiles, res.folderPath);
    showToast(`已加载目录：${res.name}`, 'success');
  }, [theme, recentFiles, persistWorkspace, showToast]);

  const handleRefreshFolder = useCallback(async () => {
    if (!folderPath) return;
    const res = await readFolderNative(folderPath);
    if (res) {
      setFileTree(res.tree);
      showToast('工作区目录已刷新', 'info');
    }
  }, [folderPath, showToast]);

  const handleCreateFileInFolder = useCallback(
    async (fileName: string) => {
      if (!folderPath) return;
      const res = await createFileInFolderNative(folderPath, fileName);
      if (res.ok && res.filePath && res.name) {
        openOrActivateDoc({
          filePath: res.filePath,
          name: res.name,
          content: res.content ?? '',
          lastModified: res.lastModified,
        });
        handleRefreshFolder();
        showToast(`已新建文件：${res.name}`, 'success');
      } else {
        showToast(res.error || '新建文件失败', 'error');
      }
    },
    [folderPath, openOrActivateDoc, handleRefreshFolder, showToast]
  );

  const handleOpenTreeFile = useCallback(
    async (filePath: string) => {
      const res = await readFileNative(filePath);
      if (res.ok && res.filePath && res.name) {
        openOrActivateDoc({
          filePath: res.filePath,
          name: res.name,
          content: res.content ?? '',
          lastModified: res.lastModified,
        });
      } else {
        showToast(res.error || '读取文件失败', 'error');
      }
    },
    [openOrActivateDoc, showToast]
  );

  const handleNewUntitledFile = useCallback(() => {
    const index = docs.filter((d) => !d.filePath && !d.isBuiltin).length + 1;
    const name = `未命名文档-${index}.md`;
    const initial = `# ${name.replace(/\.md$/, '')}\n\n开始编写你的 Markdown 文档，支持 **Mermaid 图表** 与 **KaTeX 数学公式**。\n\n`;
    openOrActivateDoc({ filePath: null, name, content: initial });
    setViewMode('split');
    showToast(`已新建 ${name}`, 'info');
  }, [docs, openOrActivateDoc, showToast]);

  const handleSaveAs = useCallback(async () => {
    if (!activeDoc) return;
    const res = await saveFileAsNative(activeDoc.name, activeDoc.content);
    if (res.canceled) return;
    if (res.ok) {
      const newFilePath = res.filePath ?? activeDoc.filePath;
      const newName = res.name ?? activeDoc.name;
      const newDocKey = newFilePath || activeDoc.docKey;
      const oldDocKey = activeDoc.docKey;

      setDocs((prev) =>
        prev.map((d) =>
          d.id === activeDoc.id
            ? {
                ...d,
                filePath: newFilePath,
                docKey: newDocKey,
                name: newName,
                savedContent: d.content,
                isDirty: false,
                isBuiltin: false,
                lastModified: res.lastModified || Date.now(),
              }
            : d
        )
      );

      // Migrate history snapshots to new disk docKey
      if (oldDocKey !== newDocKey && historyMap[oldDocKey]) {
        const migrated = await saveHistoryNative(newDocKey, historyMap[oldDocKey]);
        setHistoryMap((prev) => ({ ...prev, [newDocKey]: migrated }));
      }
      if (newFilePath) {
        addRecentFile(newFilePath, newName);
        if (folderPath && newFilePath.startsWith(folderPath)) {
          handleRefreshFolder();
        }
      }
      showToast(`已另存为：${newName}`, 'success');
    } else {
      showToast(res.error || '保存失败', 'error');
    }
  }, [activeDoc, historyMap, addRecentFile, folderPath, handleRefreshFolder, showToast]);

  const handleSaveFile = useCallback(async () => {
    if (!activeDoc) return;

    if (activeDoc.filePath) {
      const res = await writeFileNative(activeDoc.filePath, activeDoc.content);
      if (!res.ok) {
        showToast(res.error || '写入磁盘失败', 'error');
        return;
      }
      setDocs((prev) =>
        prev.map((d) =>
          d.id === activeDoc.id
            ? { ...d, savedContent: d.content, isDirty: false, lastModified: res.lastModified || Date.now() }
            : d
        )
      );
      const created = await createSnapshot(activeDoc, undefined, 'auto', true);
      showToast(created ? '已保存并自动记录历史快照' : '文档已保存', 'success');
    } else if (activeDoc.isBuiltin) {
      setDocs((prev) =>
        prev.map((d) =>
          d.id === activeDoc.id ? { ...d, savedContent: d.content, isDirty: false } : d
        )
      );
      const created = await createSnapshot(activeDoc, undefined, 'auto', true);
      showToast(created ? '已保存更改并追加版本快照' : '已保存', 'success');
    } else {
      await handleSaveAs();
    }
  }, [activeDoc, createSnapshot, handleSaveAs, showToast]);

  const handleCloseTab = useCallback(
    (docId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      setDocs((prev) => {
        if (prev.length === 1) {
          // Keep at least one welcome doc open
          const fresh = createDemoDocument();
          setActiveDocId(fresh.id);
          return [fresh];
        }
        const idx = prev.findIndex((d) => d.id === docId);
        const next = prev.filter((d) => d.id !== docId);
        if (docId === activeDocId) {
          const fallback = next[Math.max(0, idx - 1)] || next[0];
          setActiveDocId(fallback.id);
        }
        return next;
      });
    },
    [activeDocId]
  );

  // ======================== Export HTML / PDF ========================

  const handleExportHtml = useCallback(async () => {
    if (!activeDoc) return;
    const parsed = parseMarkdownDocument(activeDoc.content);
    const bodyParts: string[] = [];

    for (const chunk of parsed.chunks) {
      if (chunk.type === 'html') {
        bodyParts.push(chunk.html);
      } else {
        const rendered = await renderMermaidSvg(chunk.data.code, theme);
        bodyParts.push(
          `<div class="mermaid-export">${rendered.svg || `<pre>${chunk.data.code}</pre>`}</div>`
        );
      }
    }

    const isDark = theme === 'dark';
    const htmlDoc = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${activeDoc.name}</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
  <style>
    body { max-width: 920px; margin: 0 auto; padding: 40px 28px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif; line-height: 1.75; background: ${isDark ? '#0d1117' : '#ffffff'}; color: ${isDark ? '#e6edf3' : '#1f2328'}; }
    h1, h2, h3, h4 { color: ${isDark ? '#f0f6fc' : '#111827'}; border-bottom: 1px solid ${isDark ? '#21262d' : '#e5e7eb'}; padding-bottom: 0.3em; }
    code { font-family: "JetBrains Mono", Consolas, monospace; background: ${isDark ? '#161b22' : '#f3f4f6'}; padding: 2px 6px; border-radius: 4px; font-size: 0.9em; }
    pre { background: ${isDark ? '#161b22' : '#f6f8fa'}; padding: 14px 16px; border-radius: 8px; overflow-x: auto; border: 1px solid ${isDark ? '#30363d' : '#d0d7de'}; }
    pre code { background: none; padding: 0; }
    table { border-collapse: collapse; width: 100%; margin: 16px 0; }
    th, td { border: 1px solid ${isDark ? '#30363d' : '#d0d7de'}; padding: 8px 12px; }
    th { background: ${isDark ? '#161b22' : '#f6f8fa'}; }
    blockquote { border-left: 3px solid #58a6ff; margin: 16px 0; padding: 8px 16px; background: ${isDark ? '#161b22' : '#f6f8fa'}; color: ${isDark ? '#8b949e' : '#57606a'}; }
    .mermaid-export { background: ${isDark ? '#11161f' : '#f8fafc'}; border: 1px solid ${isDark ? '#263042' : '#e2e8f0'}; border-radius: 8px; padding: 20px; margin: 18px 0; text-align: center; overflow-x: auto; }
    .mf-code-header { display: none; }
  </style>
</head>
<body>
${bodyParts.join('\n')}
</body>
</html>`;

    const res = await exportHtmlNative(activeDoc.name, htmlDoc);
    if (!res.canceled && res.ok) {
      showToast('已成功导出独立 HTML 文档', 'success');
    }
  }, [activeDoc, theme, showToast]);

  const handleExportPdf = useCallback(async () => {
    if (!activeDoc) return;
    const res = await exportPdfNative(activeDoc.name);
    if (!res.canceled && res.ok) {
      showToast('已成功导出 PDF', 'success');
    }
  }, [activeDoc, showToast]);

  // ======================== Interactive Preview Helpers ========================

  const handleToggleCheckbox = useCallback(
    (lineNumber: number) => {
      if (!activeDoc) return;
      const lines = activeDoc.content.split('\n');
      const idx = lineNumber - 1;
      if (idx < 0 || idx >= lines.length) return;
      const line = lines[idx];
      if (/\[ \]/.test(line)) {
        lines[idx] = line.replace('[ ]', '[x]');
      } else if (/\[[xX]\]/.test(line)) {
        lines[idx] = line.replace(/\[[xX]\]/, '[ ]');
      } else {
        return;
      }
      updateActiveContent(lines.join('\n'));
    },
    [activeDoc, updateActiveContent]
  );

  const handleSelectHeading = useCallback(
    (heading: TocHeading) => {
      if (viewMode === 'diff') {
        setViewMode('reader');
        setTimeout(() => previewRef.current?.scrollToHeading(heading.id), 60);
        return;
      }
      if (viewMode === 'reader') {
        previewRef.current?.scrollToHeading(heading.id);
      } else if (viewMode === 'inplace') {
        editorRef.current?.jumpToLine(heading.line);
      } else if (viewMode === 'split') {
        editorRef.current?.jumpToLine(heading.line);
        previewRef.current?.scrollToHeading(heading.id);
      }
      updateActiveCursor(heading.line, 1);
    },
    [viewMode, updateActiveCursor]
  );

  const handleJumpToLine = useCallback(
    (line: number) => {
      if (viewMode === 'diff') {
        setViewMode('split');
        setTimeout(() => {
          editorRef.current?.jumpToLine(line);
          previewRef.current?.scrollToLine(line);
        }, 60);
        return;
      }
      if (viewMode === 'reader') {
        previewRef.current?.scrollToLine(line);
      } else {
        editorRef.current?.jumpToLine(line);
        if (viewMode === 'split') previewRef.current?.scrollToLine(line);
      }
      updateActiveCursor(line, 1);
    },
    [viewMode, updateActiveCursor]
  );

  const handleDoubleClickReaderLine = useCallback(
    (line: number) => {
      setViewMode('inplace');
      setTimeout(() => editorRef.current?.jumpToLine(line), 60);
      showToast(`已切换至第 ${line} 行就地编辑`, 'info');
    },
    [showToast]
  );

  const handleInsertSnippet = useCallback(
    (snippet: string) => {
      if (viewMode === 'reader' || viewMode === 'diff') {
        setViewMode('split');
        setTimeout(() => editorRef.current?.insertText(snippet), 80);
      } else {
        editorRef.current?.insertText(snippet);
      }
    },
    [viewMode]
  );

  // ======================== Resizers (Sidebar & Split) ========================

  const startSidebarResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(440, Math.max(190, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startSplitResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const host = splitContainerRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const onMove = (ev: MouseEvent) => {
      const ratio = (ev.clientX - rect.left) / rect.width;
      setSplitRatio(Math.min(0.8, Math.max(0.2, ratio)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // ======================== Drag & Drop Local Files ========================

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) setIsDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;

    let opened = 0;
    for (const file of files) {
      const diskPath = window.electronAPI?.getPathForFile(file) || '';
      if (diskPath) {
        const res = await readFileNative(diskPath);
        if (res.ok && res.filePath && res.name) {
          openOrActivateDoc({
            filePath: res.filePath,
            name: res.name,
            content: res.content ?? '',
            lastModified: res.lastModified,
          });
          opened++;
          continue;
        }
      }
      const text = await file.text();
      openOrActivateDoc({
        filePath: null,
        name: file.name,
        content: text,
        lastModified: file.lastModified,
      });
      opened++;
    }
    if (opened > 0) {
      showToast(`已通过拖拽打开 ${opened} 个文档`, 'success');
    }
  };

  // ======================== Global Keyboard Shortcuts ========================

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      } else if (ctrl && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setCommandOpen(true);
      } else if (ctrl && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveFile();
      } else if (ctrl && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveAs();
      } else if (ctrl && !e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenFile();
      } else if (ctrl && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenFolder();
      } else if (ctrl && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewUntitledFile();
      } else if (ctrl && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setSnapshotModalOpen(true);
      } else if (ctrl && e.key === '\\') {
        e.preventDefault();
        setSidebarOpen((o) => !o);
      } else if (e.altKey && e.key === '1') {
        e.preventDefault();
        setViewMode('reader');
      } else if (e.altKey && e.key === '2') {
        e.preventDefault();
        setViewMode('inplace');
      } else if (e.altKey && e.key === '3') {
        e.preventDefault();
        setViewMode('split');
      } else if (e.altKey && e.key === '4') {
        e.preventDefault();
        setViewMode('diff');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleSaveFile,
    handleSaveAs,
    handleOpenFile,
    handleOpenFolder,
    handleNewUntitledFile,
  ]);

  // ======================== Command Palette Items ========================

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      persistWorkspace(next, recentFiles, folderPath);
      return next;
    });
  }, [recentFiles, folderPath, persistWorkspace]);

  const commands = useMemo<CommandItem[]>(
    () => [
      { id: 'mode-reader', category: '视图', title: '切换到纯阅读模式', shortcut: 'Alt+1', action: () => setViewMode('reader') },
      { id: 'mode-inplace', category: '视图', title: '切换到就地编辑模式 (Live Preview)', shortcut: 'Alt+2', action: () => setViewMode('inplace') },
      { id: 'mode-split', category: '视图', title: '切换到左右分屏编辑模式', shortcut: 'Alt+3', action: () => setViewMode('split') },
      { id: 'mode-diff', category: '版本', title: '打开历史版本与差异对比 (Diff)', shortcut: 'Alt+4', action: () => setViewMode('diff') },
      { id: 'snap-create', category: '版本', title: '创建命名历史快照...', shortcut: 'Ctrl+Shift+H', action: () => setSnapshotModalOpen(true) },
      { id: 'file-open', category: '文件', title: '打开本地 Markdown 文件', shortcut: 'Ctrl+O', action: handleOpenFile },
      { id: 'folder-open', category: '文件', title: '打开本地工作目录', shortcut: 'Ctrl+Shift+O', action: handleOpenFolder },
      { id: 'file-new', category: '文件', title: '新建空白 Markdown 文档', shortcut: 'Ctrl+N', action: handleNewUntitledFile },
      { id: 'file-save', category: '文件', title: '保存文档并自动记录快照', shortcut: 'Ctrl+S', action: handleSaveFile },
      { id: 'file-saveas', category: '文件', title: '另存为本地文件...', shortcut: 'Ctrl+Shift+S', action: handleSaveAs },
      { id: 'export-html', category: '导出', title: '导出为独立 HTML 文档', action: handleExportHtml },
      { id: 'export-pdf', category: '导出', title: '导出为 PDF 文档', action: handleExportPdf },
      ...SNIPPET_TEMPLATES.map((tpl) => ({
        id: `tpl-${tpl.id}`,
        category: tpl.category === 'mermaid' ? 'Mermaid' : tpl.category === 'math' ? 'KaTeX' : '模板',
        title: `插入 ${tpl.label}`,
        action: () => handleInsertSnippet('\n' + tpl.snippet),
      })),
      { id: 'ui-sidebar', category: '界面', title: '显示/隐藏左侧边栏', shortcut: 'Ctrl+\\', action: () => setSidebarOpen((v) => !v) },
      { id: 'ui-sync', category: '界面', title: '开启/关闭分屏同步滚动', action: () => setSyncScroll((v) => !v) },
      { id: 'ui-theme', category: '界面', title: theme === 'dark' ? '切换浅色阅读主题' : '切换极客暗色主题', action: toggleTheme },
    ],
    [
      handleOpenFile,
      handleOpenFolder,
      handleNewUntitledFile,
      handleSaveFile,
      handleSaveAs,
      handleExportHtml,
      handleExportPdf,
      handleInsertSnippet,
      theme,
      toggleTheme,
    ]
  );

  const handleActivityClick = (tab: SidebarTab) => {
    if (sidebarOpen && sidebarTab === tab) {
      setSidebarOpen(false);
    } else {
      setSidebarTab(tab);
      setSidebarOpen(true);
    }
  };

  return (
    <div
      className="mf-app-shell"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Frameless Custom Titlebar */}
      <TitleBar
        viewMode={viewMode}
        theme={theme}
        sidebarOpen={sidebarOpen}
        activeDocName={activeDoc.name}
        isDirty={activeDoc.isDirty}
        snapshotCount={activeSnapshots.length}
        onChangeViewMode={setViewMode}
        onToggleTheme={toggleTheme}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onOpenFile={handleOpenFile}
        onOpenFolder={handleOpenFolder}
        onNewFile={handleNewUntitledFile}
        onSaveFile={handleSaveFile}
        onExportHtml={handleExportHtml}
        onOpenCommandPalette={() => setCommandOpen(true)}
      />

      {/* Workbench Middle Area */}
      <div className="mf-workbench">
        {/* Leftmost VS Code Activity Bar */}
        <nav className="mf-activity-bar" aria-label="侧边栏导航">
          <button
            type="button"
            className={`mf-activity-btn ${sidebarOpen && sidebarTab === 'explorer' ? 'active' : ''}`}
            onClick={() => handleActivityClick('explorer')}
            title="文件资源管理器"
          >
            <Files size={18} />
          </button>
          <button
            type="button"
            className={`mf-activity-btn ${sidebarOpen && sidebarTab === 'outline' ? 'active' : ''}`}
            onClick={() => handleActivityClick('outline')}
            title="文档大纲 (TOC)"
          >
            <ListTree size={18} />
          </button>
          <button
            type="button"
            className={`mf-activity-btn ${sidebarOpen && sidebarTab === 'history' ? 'active' : ''}`}
            onClick={() => handleActivityClick('history')}
            title="历史版本与快照"
          >
            <History size={18} />
            {activeSnapshots.length > 0 && (
              <span className="mf-activity-badge">{activeSnapshots.length}</span>
            )}
          </button>
          <button
            type="button"
            className={`mf-activity-btn ${sidebarOpen && sidebarTab === 'search' ? 'active' : ''}`}
            onClick={() => handleActivityClick('search')}
            title="文档内检索"
          >
            <Search size={18} />
          </button>
        </nav>

        {/* Collapsible Sidebar */}
        {sidebarOpen && (
          <>
            <Sidebar
              activeTab={sidebarTab}
              width={sidebarWidth}
              folderName={folderName}
              folderPath={folderPath}
              fileTree={fileTree}
              recentFiles={recentFiles}
              activeFilePath={activeDoc.filePath}
              toc={toc}
              activeLine={activeDoc.cursorLine}
              snapshots={activeSnapshots}
              activeDiffBaseId={diffBaseId}
              documentContent={activeDoc.content}
              onOpenFolder={handleOpenFolder}
              onRefreshFolder={handleRefreshFolder}
              onCreateFileInFolder={handleCreateFileInFolder}
              onOpenTreeFile={handleOpenTreeFile}
              onRevealFile={revealInExplorerNative}
              onOpenDemoDoc={() => {
                const exists = docs.find((d) => d.docKey === BUILTIN_DOC_KEY);
                if (exists) {
                  setActiveDocId(exists.id);
                } else {
                  const demo = createDemoDocument();
                  setDocs((prev) => [demo, ...prev]);
                  setActiveDocId(demo.id);
                }
              }}
              onSelectHeading={handleSelectHeading}
              onCreateSnapshot={handleManualSnapshot}
              onCompareSnapshot={(snapId) => {
                setDiffBaseId(snapId);
                setDiffTargetId('__current__');
                setViewMode('diff');
              }}
              onRestoreSnapshot={handleRestoreSnapshot}
              onTogglePinSnapshot={handleTogglePinSnapshot}
              onDeleteSnapshot={handleDeleteSnapshot}
              onJumpToLine={handleJumpToLine}
            />
            <div className="mf-resizer-v" onMouseDown={startSidebarResize} />
          </>
        )}

        {/* Main Editor / Reader Column */}
        <main className="mf-main-column">
          {/* Document Tab Bar */}
          <div className="mf-tab-bar">
            {docs.map((doc) => (
              <div
                key={doc.id}
                role="tab"
                tabIndex={0}
                className={`mf-tab-item ${doc.id === activeDoc.id ? 'active' : ''}`}
                onClick={() => setActiveDocId(doc.id)}
                onMouseDown={(e) => {
                  if (e.button === 1) handleCloseTab(doc.id, e);
                }}
                title={doc.filePath || doc.name}
              >
                <FileText size={13} className="mf-tab-icon" />
                <span className="mf-tab-name">{doc.name}</span>
                {doc.isDirty && <span className="mf-tab-dirty" />}
                <button
                  type="button"
                  className="mf-tab-close"
                  onClick={(e) => handleCloseTab(doc.id, e)}
                  title="关闭标签页"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>

          {/* Formatting Toolbar (In-place & Split Modes) */}
          {(viewMode === 'inplace' || viewMode === 'split') && (
            <EditorToolbar
              mode={viewMode}
              syncScroll={syncScroll}
              onToggleSyncScroll={() => setSyncScroll((s) => !s)}
              onWrap={(p, s, ph) => editorRef.current?.wrapSelection(p, s, ph)}
              onLinePrefix={(p) => editorRef.current?.toggleLinePrefix(p)}
              onInsertSnippet={(s) => editorRef.current?.insertText(s)}
              onCreateSnapshot={() => setSnapshotModalOpen(true)}
            />
          )}

          {/* Workspace Content Body */}
          <div className="mf-workspace-body">
            {viewMode === 'reader' && (
              <div className="mf-reader-stage">
                <MarkdownPreview
                  ref={previewRef}
                  content={activeDoc.content}
                  theme={theme}
                  className="mf-reader-centered"
                  onScrollLine={(line) => updateActiveCursor(line, 1)}
                  onToggleCheckbox={handleToggleCheckbox}
                  onDoubleClickLine={handleDoubleClickReaderLine}
                />
              </div>
            )}

            {viewMode === 'inplace' && (
              <div className="mf-inplace-stage">
                <CodeMirrorEditor
                  key={activeDoc.id}
                  ref={editorRef}
                  value={activeDoc.content}
                  onChange={updateActiveContent}
                  mode="inplace"
                  theme={theme}
                  onCursorChange={updateActiveCursor}
                />
              </div>
            )}

            {viewMode === 'split' && (
              <div className="mf-split-stage" ref={splitContainerRef}>
                <div className="mf-split-pane" style={{ width: `${splitRatio * 100}%` }}>
                  <div className="mf-pane-caption">
                    <span>MARKDOWN 源码</span>
                    <span className="mf-pane-hint">支持 CodeMirror 快捷键 / Ctrl+F 查找</span>
                  </div>
                  <CodeMirrorEditor
                    key={activeDoc.id}
                    ref={editorRef}
                    value={activeDoc.content}
                    onChange={updateActiveContent}
                    mode="source"
                    theme={theme}
                    onCursorChange={updateActiveCursor}
                    onScrollLine={(line) => {
                      if (syncScroll) previewRef.current?.scrollToLine(line);
                    }}
                  />
                </div>

                <div
                  className="mf-split-resizer"
                  onMouseDown={startSplitResize}
                  onDoubleClick={() => setSplitRatio(0.5)}
                  title="拖动调整分屏比例，双击重置为 50/50"
                />

                <div className="mf-split-pane" style={{ width: `${(1 - splitRatio) * 100}%` }}>
                  <div className="mf-pane-caption">
                    <span>实时渲染预览</span>
                    <span className="mf-pane-hint">GFM · KaTeX · Mermaid 交互图表</span>
                  </div>
                  <MarkdownPreview
                    ref={previewRef}
                    content={activeDoc.content}
                    theme={theme}
                    onScrollLine={(line) => {
                      if (syncScroll) editorRef.current?.scrollToLine(line);
                    }}
                    onToggleCheckbox={handleToggleCheckbox}
                  />
                </div>
              </div>
            )}

            {viewMode === 'diff' && (
              <DiffViewer
                currentContent={activeDoc.content}
                snapshots={activeSnapshots}
                baseId={diffBaseId}
                targetId={diffTargetId}
                theme={theme}
                onChangeBaseId={setDiffBaseId}
                onChangeTargetId={setDiffTargetId}
                onRestoreSnapshot={handleRestoreSnapshot}
                onCreateSnapshot={() => setSnapshotModalOpen(true)}
              />
            )}
          </div>
        </main>
      </div>

      {/* Bottom VS Code Status Bar */}
      <StatusBar
        viewMode={viewMode}
        filePath={activeDoc.filePath}
        isDirty={activeDoc.isDirty}
        cursorLine={activeDoc.cursorLine}
        cursorCol={activeDoc.cursorCol}
        content={activeDoc.content}
        snapshotCount={activeSnapshots.length}
        onOpenHistory={() => {
          setSidebarOpen(true);
          setSidebarTab('history');
        }}
        onOpenCommandPalette={() => setCommandOpen(true)}
      />

      {/* Command Palette & Snapshot Modal */}
      <CommandPalette
        open={commandOpen}
        commands={commands}
        onClose={() => setCommandOpen(false)}
      />

      <SnapshotModal
        open={snapshotModalOpen}
        docName={activeDoc.name}
        onConfirm={(label) => handleManualSnapshot(label)}
        onClose={() => setSnapshotModalOpen(false)}
      />

      {/* Drag & Drop Overlay */}
      {isDragOver && (
        <div className="mf-drop-overlay">
          <div className="mf-drop-box">
            <Upload size={36} />
            <h3>释放以打开本地 Markdown 文档</h3>
            <p>支持 .md / .markdown / .mdx / .txt</p>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div key={toast.id} className={`mf-toast tone-${toast.tone || 'info'}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
};
