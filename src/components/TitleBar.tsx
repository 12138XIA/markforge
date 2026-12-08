import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  FileEdit,
  Columns2,
  GitCompare,
  FolderOpen,
  FilePlus,
  Save,
  Download,
  Terminal,
  Sun,
  Moon,
  Minus,
  Square,
  Copy,
  X,
  FileCode2,
  PanelLeft,
} from 'lucide-react';
import type { ThemeMode, ViewMode } from '../types';
import { isElectronEnv } from '../services/platform';

interface TitleBarProps {
  viewMode: ViewMode;
  theme: ThemeMode;
  sidebarOpen: boolean;
  activeDocName: string;
  isDirty: boolean;
  snapshotCount: number;
  onChangeViewMode: (mode: ViewMode) => void;
  onToggleTheme: () => void;
  onToggleSidebar: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onNewFile: () => void;
  onSaveFile: () => void;
  onExportHtml: () => void;
  onOpenCommandPalette: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  viewMode,
  theme,
  sidebarOpen,
  activeDocName,
  isDirty,
  snapshotCount,
  onChangeViewMode,
  onToggleTheme,
  onToggleSidebar,
  onOpenFile,
  onOpenFolder,
  onNewFile,
  onSaveFile,
  onExportHtml,
  onOpenCommandPalette,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const inElectron = isElectronEnv();

  useEffect(() => {
    if (!window.electronAPI) return;
    window.electronAPI.isWindowMaximized().then(setIsMaximized);
    return window.electronAPI.onMaximizedChanged(setIsMaximized);
  }, []);

  return (
    <header className="mf-titlebar">
      {/* Left: Brand & File Quick Actions */}
      <div className="mf-titlebar-left">
        <div className="mf-brand">
          <span className="mf-brand-icon">
            <FileCode2 size={15} />
          </span>
          <span className="mf-brand-name">MarkForge</span>
        </div>

        <div className="mf-title-actions">
          <button
            type="button"
            className={`mf-icon-btn ${sidebarOpen ? 'active' : ''}`}
            onClick={onToggleSidebar}
            title="折叠/展开侧边栏 (Ctrl+\)"
          >
            <PanelLeft size={14} />
          </button>
          <button type="button" className="mf-icon-btn" onClick={onOpenFile} title="打开文件 (Ctrl+O)">
            <FilePlus size={14} />
          </button>
          <button
            type="button"
            className="mf-icon-btn"
            onClick={onOpenFolder}
            title="打开工作目录 (Ctrl+Shift+O)"
          >
            <FolderOpen size={14} />
          </button>
          <button type="button" className="mf-icon-btn" onClick={onNewFile} title="新建文档 (Ctrl+N)">
            <span className="mf-plus-badge">+</span>
          </button>
          <button
            type="button"
            className={`mf-icon-btn ${isDirty ? 'mf-icon-dirty' : ''}`}
            onClick={onSaveFile}
            title="保存文档并自动创建快照 (Ctrl+S)"
          >
            <Save size={14} />
          </button>
          <button
            type="button"
            className="mf-icon-btn"
            onClick={onExportHtml}
            title="导出为独立 HTML 文档"
          >
            <Download size={14} />
          </button>
        </div>

        <span className="mf-title-doc-pill" title={activeDocName}>
          {activeDocName}
          {isDirty && <span className="mf-dirty-dot" title="未保存修改" />}
        </span>
      </div>

      {/* Center: Mode Switcher */}
      <nav className="mf-mode-switcher" aria-label="视图模式切换">
        <button
          type="button"
          className={`mf-mode-btn ${viewMode === 'reader' ? 'active' : ''}`}
          onClick={() => onChangeViewMode('reader')}
          title="纯阅读模式 (Alt+1)"
        >
          <BookOpen size={13} />
          <span>阅读</span>
        </button>
        <button
          type="button"
          className={`mf-mode-btn ${viewMode === 'inplace' ? 'active' : ''}`}
          onClick={() => onChangeViewMode('inplace')}
          title="就地编辑 Live Preview (Alt+2)"
        >
          <FileEdit size={13} />
          <span>就地编辑</span>
        </button>
        <button
          type="button"
          className={`mf-mode-btn ${viewMode === 'split' ? 'active' : ''}`}
          onClick={() => onChangeViewMode('split')}
          title="左右分屏同步编辑 (Alt+3)"
        >
          <Columns2 size={13} />
          <span>分屏编辑</span>
        </button>
        <button
          type="button"
          className={`mf-mode-btn ${viewMode === 'diff' ? 'active' : ''}`}
          onClick={() => onChangeViewMode('diff')}
          title="历史版本与差异对比 (Alt+4)"
        >
          <GitCompare size={13} />
          <span>历史对比</span>
          {snapshotCount > 0 && <span className="mf-mode-badge">{snapshotCount}</span>}
        </button>
      </nav>

      {/* Right: Command Palette, Theme, Window Controls */}
      <div className="mf-titlebar-right">
        <button
          type="button"
          className="mf-cmd-trigger"
          onClick={onOpenCommandPalette}
          title="打开命令面板 (Ctrl+K)"
        >
          <Terminal size={12} />
          <span>命令面板</span>
          <kbd>Ctrl+K</kbd>
        </button>

        <button
          type="button"
          className="mf-icon-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? '切换浅色主题' : '切换极客暗色主题'}
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>

        {inElectron && (
          <div className="mf-win-controls">
            <button
              type="button"
              className="mf-win-btn"
              onClick={() => window.electronAPI?.minimizeWindow()}
              title="最小化"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              className="mf-win-btn"
              onClick={() => window.electronAPI?.maximizeWindow()}
              title={isMaximized ? '还原窗口' : '最大化'}
            >
              {isMaximized ? <Copy size={12} /> : <Square size={12} />}
            </button>
            <button
              type="button"
              className="mf-win-btn mf-win-close"
              onClick={() => window.electronAPI?.closeWindow()}
              title="关闭"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
