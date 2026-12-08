import React, { useState, useMemo } from 'react';
import {
  Folder,
  FolderOpen,
  FileText,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  FilePlus2,
  Clock,
  Pin,
  Trash2,
  GitCompare,
  RotateCcw,
  Camera,
  Search,
  Sparkles,
  ExternalLink,
  ListTree,
} from 'lucide-react';
import type {
  DocumentSnapshot,
  FileTreeNode,
  RecentFileEntry,
  SidebarTab,
  TocHeading,
} from '../types';

interface SidebarProps {
  activeTab: SidebarTab;
  width: number;
  folderName: string | null;
  folderPath: string | null;
  fileTree: FileTreeNode[];
  recentFiles: RecentFileEntry[];
  activeFilePath: string | null;
  toc: TocHeading[];
  activeLine: number;
  snapshots: DocumentSnapshot[];
  activeDiffBaseId: string;
  documentContent: string;
  onOpenFolder: () => void;
  onRefreshFolder: () => void;
  onCreateFileInFolder: (fileName: string) => void;
  onOpenTreeFile: (filePath: string) => void;
  onRevealFile: (filePath: string) => void;
  onOpenDemoDoc: () => void;
  onSelectHeading: (heading: TocHeading) => void;
  onCreateSnapshot: (label?: string) => void;
  onCompareSnapshot: (snapshotId: string) => void;
  onRestoreSnapshot: (snapshot: DocumentSnapshot) => void;
  onTogglePinSnapshot: (snapshotId: string) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onJumpToLine: (line: number) => void;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const TreeNodeItem: React.FC<{
  node: FileTreeNode;
  depth: number;
  activeFilePath: string | null;
  onOpenFile: (filePath: string) => void;
}> = ({ node, depth, activeFilePath, onOpenFile }) => {
  const [expanded, setExpanded] = useState(depth < 1);
  const isActive = node.type === 'file' && node.path === activeFilePath;

  if (node.type === 'directory') {
    return (
      <div>
        <button
          type="button"
          className="mf-tree-row mf-tree-dir"
          style={{ paddingLeft: `${10 + depth * 14}px` }}
          onClick={() => setExpanded((e) => !e)}
        >
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          {expanded ? <FolderOpen size={14} className="mf-tree-icon-folder" /> : <Folder size={14} className="mf-tree-icon-folder" />}
          <span className="mf-tree-label">{node.name}</span>
        </button>
        {expanded &&
          node.children?.map((child) => (
            <TreeNodeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              activeFilePath={activeFilePath}
              onOpenFile={onOpenFile}
            />
          ))}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`mf-tree-row mf-tree-file ${isActive ? 'active' : ''}`}
      style={{ paddingLeft: `${24 + depth * 14}px` }}
      onClick={() => onOpenFile(node.path)}
      title={node.path}
    >
      <FileText size={13} className="mf-tree-icon-file" />
      <span className="mf-tree-label">{node.name}</span>
    </button>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  width,
  folderName,
  folderPath,
  fileTree,
  recentFiles,
  activeFilePath,
  toc,
  activeLine,
  snapshots,
  activeDiffBaseId,
  documentContent,
  onOpenFolder,
  onRefreshFolder,
  onCreateFileInFolder,
  onOpenTreeFile,
  onRevealFile,
  onOpenDemoDoc,
  onSelectHeading,
  onCreateSnapshot,
  onCompareSnapshot,
  onRestoreSnapshot,
  onTogglePinSnapshot,
  onDeleteSnapshot,
  onJumpToLine,
}) => {
  const [newFileMode, setNewFileMode] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [quickSnapLabel, setQuickSnapLabel] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);

  // Active TOC heading based on current line
  const activeHeadingId = useMemo(() => {
    let currentId = toc[0]?.id ?? '';
    for (const h of toc) {
      if (h.line <= activeLine) currentId = h.id;
      else break;
    }
    return currentId;
  }, [toc, activeLine]);

  // Live in-document search
  const searchResults = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    const lines = documentContent.split('\n');
    const hits: Array<{ line: number; text: string }> = [];
    let regex: RegExp | null = null;
    if (useRegex) {
      try {
        regex = new RegExp(q, caseSensitive ? '' : 'i');
      } catch {
        return [];
      }
    }
    const needle = caseSensitive ? q : q.toLowerCase();

    for (let i = 0; i < lines.length; i++) {
      const text = lines[i];
      const matched = regex
        ? regex.test(text)
        : (caseSensitive ? text : text.toLowerCase()).includes(needle);
      if (matched) {
        hits.push({ line: i + 1, text: text.trim() || '(空行)' });
        if (hits.length >= 200) break;
      }
    }
    return hits;
  }, [searchQuery, caseSensitive, useRegex, documentContent]);

  const handleCreateFileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFileName.trim();
    if (!trimmed) return;
    onCreateFileInFolder(trimmed);
    setNewFileName('');
    setNewFileMode(false);
  };

  const handleQuickSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateSnapshot(quickSnapLabel.trim() || undefined);
    setQuickSnapLabel('');
  };

  return (
    <aside className="mf-sidebar" style={{ width: `${width}px` }}>
      {/* Explorer Tab */}
      {activeTab === 'explorer' && (
        <div className="mf-sidebar-pane">
          <div className="mf-sidebar-header">
            <span className="mf-sidebar-title">工作区资源管理器</span>
            <div className="mf-sidebar-actions">
              {folderPath && (
                <>
                  <button
                    type="button"
                    className="mf-mini-btn"
                    onClick={() => setNewFileMode((v) => !v)}
                    title="在当前目录新建 Markdown 文件"
                  >
                    <FilePlus2 size={13} />
                  </button>
                  <button
                    type="button"
                    className="mf-mini-btn"
                    onClick={onRefreshFolder}
                    title="刷新目录"
                  >
                    <RefreshCw size={13} />
                  </button>
                </>
              )}
              <button
                type="button"
                className="mf-mini-btn"
                onClick={onOpenFolder}
                title="打开本地目录"
              >
                <FolderOpen size={13} />
              </button>
            </div>
          </div>

          <div className="mf-sidebar-scroll">
            {folderPath ? (
              <div className="mf-sidebar-section">
                <div className="mf-section-label">
                  <span>{folderName}</span>
                  <button
                    type="button"
                    className="mf-mini-btn"
                    onClick={() => onRevealFile(folderPath)}
                    title="在文件资源管理器中显示"
                  >
                    <ExternalLink size={11} />
                  </button>
                </div>

                {newFileMode && (
                  <form onSubmit={handleCreateFileSubmit} className="mf-inline-form">
                    <input
                      autoFocus
                      type="text"
                      value={newFileName}
                      onChange={(e) => setNewFileName(e.target.value)}
                      placeholder="输入文件名，如 notes.md"
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setNewFileMode(false);
                      }}
                    />
                  </form>
                )}

                {fileTree.length === 0 ? (
                  <div className="mf-sidebar-empty">目录下暂无 .md 文档</div>
                ) : (
                  <div className="mf-tree-list">
                    {fileTree.map((node) => (
                      <TreeNodeItem
                        key={node.path}
                        node={node}
                        depth={0}
                        activeFilePath={activeFilePath}
                        onOpenFile={onOpenTreeFile}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="mf-folder-prompt">
                <p>打开本地文件夹以浏览文档树，或直接将 .md 文件拖拽到窗口。</p>
                <button type="button" className="mf-outline-btn" onClick={onOpenFolder}>
                  <FolderOpen size={13} />
                  <span>打开本地目录</span>
                </button>
              </div>
            )}

            {recentFiles.length > 0 && (
              <div className="mf-sidebar-section">
                <div className="mf-section-label">
                  <span>最近打开</span>
                </div>
                <div className="mf-recent-list">
                  {recentFiles.map((item) => (
                    <button
                      key={item.filePath}
                      type="button"
                      className={`mf-tree-row mf-tree-file ${activeFilePath === item.filePath ? 'active' : ''}`}
                      onClick={() => onOpenTreeFile(item.filePath)}
                      title={item.filePath}
                    >
                      <FileText size={13} className="mf-tree-icon-file" />
                      <span className="mf-tree-label">{item.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mf-sidebar-section">
              <div className="mf-section-label">
                <span>内置指南</span>
              </div>
              <button
                type="button"
                className="mf-tree-row mf-tree-file"
                onClick={onOpenDemoDoc}
              >
                <Sparkles size={13} className="mf-tree-icon-accent" />
                <span className="mf-tree-label">MarkForge 功能演示.md</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Outline / TOC Tab */}
      {activeTab === 'outline' && (
        <div className="mf-sidebar-pane">
          <div className="mf-sidebar-header">
            <span className="mf-sidebar-title">文档大纲 (OUTLINE)</span>
            <span className="mf-count-pill">{toc.length}</span>
          </div>
          <div className="mf-sidebar-scroll">
            {toc.length === 0 ? (
              <div className="mf-sidebar-empty">
                <ListTree size={24} className="mf-muted-icon" />
                <p>当前文档未检测到 Markdown 标题</p>
              </div>
            ) : (
              <div className="mf-toc-list">
                {toc.map((h) => (
                  <button
                    key={`${h.id}-${h.line}`}
                    type="button"
                    className={`mf-toc-item level-${h.level} ${activeHeadingId === h.id ? 'active' : ''}`}
                    style={{ paddingLeft: `${10 + (h.level - 1) * 12}px` }}
                    onClick={() => onSelectHeading(h)}
                    title={`跳转到第 ${h.line} 行`}
                  >
                    <span className="mf-toc-text">{h.text}</span>
                    <span className="mf-toc-line">L{h.line}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* History Timeline Tab */}
      {activeTab === 'history' && (
        <div className="mf-sidebar-pane">
          <div className="mf-sidebar-header">
            <span className="mf-sidebar-title">历史版本时间线</span>
            <span className="mf-count-pill">{snapshots.length}</span>
          </div>

          <form onSubmit={handleQuickSnapshot} className="mf-snap-quick-bar">
            <input
              type="text"
              value={quickSnapLabel}
              onChange={(e) => setQuickSnapLabel(e.target.value)}
              placeholder="输入快照备注，回车保存..."
            />
            <button type="submit" className="mf-snap-add-btn" title="保存手动快照">
              <Camera size={13} />
            </button>
          </form>

          <div className="mf-sidebar-scroll">
            {snapshots.length === 0 ? (
              <div className="mf-sidebar-empty">
                <Clock size={24} className="mf-muted-icon" />
                <p>暂无历史快照</p>
                <span>按 Ctrl+S 保存会自动记录版本，或在上方输入备注创建快照。</span>
              </div>
            ) : (
              <div className="mf-history-list">
                {snapshots.map((snap, idx) => (
                  <div
                    key={snap.id}
                    className={`mf-history-card ${activeDiffBaseId === snap.id ? 'selected' : ''}`}
                  >
                    <div className="mf-history-card-top">
                      <span className="mf-history-ver">v{snapshots.length - idx}</span>
                      <span className={`mf-history-type type-${snap.type}`}>
                        {snap.type === 'manual'
                          ? '手动'
                          : snap.type === 'auto'
                            ? '自动保存'
                            : snap.type === 'restore-backup'
                              ? '恢复前备份'
                              : '初始'}
                      </span>
                      <span className="mf-history-time" title={new Date(snap.timestamp).toLocaleString()}>
                        {formatRelativeTime(snap.timestamp)}
                      </span>
                    </div>

                    <div className="mf-history-label">{snap.label}</div>

                    <div className="mf-history-meta">
                      <span className="mf-stat-add">+{snap.addedLines}</span>
                      <span className="mf-stat-del">-{snap.removedLines}</span>
                      <span className="mf-history-lines">{snap.lineCount} 行</span>
                    </div>

                    <div className="mf-history-actions">
                      <button
                        type="button"
                        className="mf-history-btn mf-history-btn-primary"
                        onClick={() => onCompareSnapshot(snap.id)}
                        title="与当前工作区进行差异对比"
                      >
                        <GitCompare size={12} />
                        <span>对比差异</span>
                      </button>
                      <button
                        type="button"
                        className="mf-history-btn"
                        onClick={() => onRestoreSnapshot(snap)}
                        title="恢复到此版本"
                      >
                        <RotateCcw size={12} />
                      </button>
                      <button
                        type="button"
                        className={`mf-history-btn ${snap.pinned ? 'pinned' : ''}`}
                        onClick={() => onTogglePinSnapshot(snap.id)}
                        title={snap.pinned ? '取消置顶' : '置顶此快照'}
                      >
                        <Pin size={12} />
                      </button>
                      <button
                        type="button"
                        className="mf-history-btn danger"
                        onClick={() => onDeleteSnapshot(snap.id)}
                        title="删除此快照"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* In-Document Search Tab */}
      {activeTab === 'search' && (
        <div className="mf-sidebar-pane">
          <div className="mf-sidebar-header">
            <span className="mf-sidebar-title">文档内检索</span>
            {searchQuery && <span className="mf-count-pill">{searchResults.length}</span>}
          </div>
          <div className="mf-search-box">
            <div className="mf-search-input-wrap">
              <Search size={13} className="mf-search-icon" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索关键词、公式或 Mermaid..."
              />
            </div>
            <div className="mf-search-flags">
              <button
                type="button"
                className={`mf-flag-btn ${caseSensitive ? 'active' : ''}`}
                onClick={() => setCaseSensitive((v) => !v)}
                title="区分大小写"
              >
                Aa
              </button>
              <button
                type="button"
                className={`mf-flag-btn ${useRegex ? 'active' : ''}`}
                onClick={() => setUseRegex((v) => !v)}
                title="使用正则表达式"
              >
                .*
              </button>
            </div>
          </div>

          <div className="mf-sidebar-scroll">
            {!searchQuery.trim() ? (
              <div className="mf-sidebar-empty">输入关键词以检索当前文档</div>
            ) : searchResults.length === 0 ? (
              <div className="mf-sidebar-empty">未找到匹配结果</div>
            ) : (
              <div className="mf-search-results">
                {searchResults.map((hit, idx) => (
                  <button
                    key={`${hit.line}-${idx}`}
                    type="button"
                    className="mf-search-hit"
                    onClick={() => onJumpToLine(hit.line)}
                  >
                    <span className="mf-search-hit-ln">L{hit.line}</span>
                    <span className="mf-search-hit-text">{hit.text}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
