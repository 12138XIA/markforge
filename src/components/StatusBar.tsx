import React from 'react';
import { History, CheckCircle2, CircleDot } from 'lucide-react';
import type { ViewMode } from '../types';

interface StatusBarProps {
  viewMode: ViewMode;
  filePath: string | null;
  isDirty: boolean;
  cursorLine: number;
  cursorCol: number;
  content: string;
  snapshotCount: number;
  onOpenHistory: () => void;
  onOpenCommandPalette: () => void;
}

const MODE_LABELS: Record<ViewMode, string> = {
  reader: 'READER',
  inplace: 'LIVE PREVIEW',
  split: 'SPLIT EDIT',
  diff: 'VERSION DIFF',
};

export const StatusBar: React.FC<StatusBarProps> = ({
  viewMode,
  filePath,
  isDirty,
  cursorLine,
  cursorCol,
  content,
  snapshotCount,
  onOpenHistory,
  onOpenCommandPalette,
}) => {
  const lineCount = content ? content.split('\n').length : 0;
  const charCount = content.length;
  const cjkCount = (content.match(/[\u4e00-\u9fff]/g) || []).length;
  const latinWords = (content.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length;
  const totalWords = cjkCount + latinWords;
  const readMins = Math.max(1, Math.ceil(totalWords / 300));

  return (
    <footer className="mf-statusbar">
      <div className="mf-status-left">
        <span className={`mf-status-mode mode-${viewMode}`}>{MODE_LABELS[viewMode]}</span>

        <button
          type="button"
          className="mf-status-item mf-status-clickable"
          onClick={onOpenHistory}
          title="查看历史版本与差异对比"
        >
          <History size={12} />
          <span>{snapshotCount} 个历史版本</span>
        </button>

        <span className="mf-status-item">
          {isDirty ? (
            <>
              <CircleDot size={11} className="text-amber" />
              <span>未保存</span>
            </>
          ) : (
            <>
              <CheckCircle2 size={11} className="text-green" />
              <span>已同步</span>
            </>
          )}
        </span>

        {filePath && (
          <span className="mf-status-path" title={filePath}>
            {filePath}
          </span>
        )}
      </div>

      <div className="mf-status-right">
        <span className="mf-status-item">
          Ln {cursorLine}, Col {cursorCol}
        </span>
        <span className="mf-status-item">
          {lineCount} 行 · {totalWords} 词 · {charCount} 字符 · ~{readMins} min
        </span>
        <span className="mf-status-item mf-status-engine">KaTeX</span>
        <span className="mf-status-item mf-status-engine">Mermaid</span>
        <span className="mf-status-item">UTF-8</span>
        <button
          type="button"
          className="mf-status-item mf-status-clickable"
          onClick={onOpenCommandPalette}
        >
          Ctrl+K
        </button>
      </div>
    </footer>
  );
};
