import React, { useMemo, useState, useRef } from 'react';
import {
  ArrowLeftRight,
  Columns2,
  AlignJustify,
  Eye,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  FoldVertical,
  UnfoldVertical,
  Camera,
  CheckCircle2,
} from 'lucide-react';
import type { DocumentSnapshot, ThemeMode } from '../types';
import {
  computeFullDiff,
  type InlineSegment,
  type SplitDiffRow,
  type UnifiedDiffRow,
} from '../services/diffEngine';
import { MarkdownPreview } from './MarkdownPreview';

type DiffDisplayStyle = 'split' | 'unified' | 'rendered';

interface DiffViewerProps {
  currentContent: string;
  snapshots: DocumentSnapshot[];
  baseId: string;
  targetId: string; // '__current__' or snapshot.id
  theme: ThemeMode;
  onChangeBaseId: (id: string) => void;
  onChangeTargetId: (id: string) => void;
  onRestoreSnapshot: (snapshot: DocumentSnapshot) => void;
  onCreateSnapshot: () => void;
}

const CURRENT_ID = '__current__';
const CONTEXT_RADIUS = 3;

function formatShortTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function renderSegments(segments: InlineSegment[] | undefined, fallback: string, side: 'left' | 'right') {
  if (!segments || segments.length === 0) {
    return <span>{fallback || ' '}</span>;
  }
  return (
    <>
      {segments.map((seg, i) =>
        seg.changed ? (
          <mark
            key={i}
            className={side === 'left' ? 'mf-diff-mark-del' : 'mf-diff-mark-add'}
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
}

type CollapsibleItem<T> =
  | { type: 'row'; row: T; originalIndex: number }
  | { type: 'collapsed'; count: number; startIndex: number };

function collapseEqualRows<T extends { kind: string }>(
  rows: T[],
  collapse: boolean,
  expandedBlocks: Set<number>
): CollapsibleItem<T>[] {
  if (!collapse) {
    return rows.map((row, originalIndex) => ({ type: 'row', row, originalIndex }));
  }

  const visible = new Array<boolean>(rows.length).fill(false);
  rows.forEach((r, idx) => {
    if (r.kind !== 'equal') {
      const start = Math.max(0, idx - CONTEXT_RADIUS);
      const end = Math.min(rows.length - 1, idx + CONTEXT_RADIUS);
      for (let k = start; k <= end; k++) visible[k] = true;
    }
  });

  const result: CollapsibleItem<T>[] = [];
  let i = 0;
  while (i < rows.length) {
    if (visible[i]) {
      result.push({ type: 'row', row: rows[i], originalIndex: i });
      i++;
    } else {
      const start = i;
      while (i < rows.length && !visible[i]) i++;
      const count = i - start;
      if (count <= 2 || expandedBlocks.has(start)) {
        for (let k = start; k < i; k++) {
          result.push({ type: 'row', row: rows[k], originalIndex: k });
        }
      } else {
        result.push({ type: 'collapsed', count, startIndex: start });
      }
    }
  }
  return result;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  currentContent,
  snapshots,
  baseId,
  targetId,
  theme,
  onChangeBaseId,
  onChangeTargetId,
  onRestoreSnapshot,
  onCreateSnapshot,
}) => {
  const [style, setStyle] = useState<DiffDisplayStyle>('split');
  const [collapseUnchanged, setCollapseUnchanged] = useState<boolean>(false);
  const [expandedBlocks, setExpandedBlocks] = useState<Set<number>>(new Set());
  const [activeHunk, setActiveHunk] = useState<number>(0);

  const tableHostRef = useRef<HTMLDivElement>(null);

  const resolveVersion = (id: string): { label: string; content: string; snapshot?: DocumentSnapshot } => {
    if (id === CURRENT_ID) {
      return { label: '当前工作区（实时内容）', content: currentContent };
    }
    const found = snapshots.find((s) => s.id === id);
    if (found) {
      return {
        label: `${found.label} (${formatShortTime(found.timestamp)})`,
        content: found.content,
        snapshot: found,
      };
    }
    if (snapshots.length > 0) {
      const fallback = snapshots[0];
      return {
        label: `${fallback.label} (${formatShortTime(fallback.timestamp)})`,
        content: fallback.content,
        snapshot: fallback,
      };
    }
    return { label: '当前工作区（实时内容）', content: currentContent };
  };

  const baseVersion = resolveVersion(baseId);
  const targetVersion = resolveVersion(targetId);

  const diffResult = useMemo(
    () => computeFullDiff(baseVersion.content, targetVersion.content),
    [baseVersion.content, targetVersion.content]
  );

  const splitDisplayItems = useMemo(
    () => collapseEqualRows<SplitDiffRow>(diffResult.splitRows, collapseUnchanged, expandedBlocks),
    [diffResult.splitRows, collapseUnchanged, expandedBlocks]
  );

  const unifiedDisplayItems = useMemo(
    () =>
      collapseEqualRows<UnifiedDiffRow>(diffResult.unifiedRows, collapseUnchanged, expandedBlocks),
    [diffResult.unifiedRows, collapseUnchanged, expandedBlocks]
  );

  const handleSwap = () => {
    onChangeBaseId(targetId);
    onChangeTargetId(baseId);
    setExpandedBlocks(new Set());
  };

  const jumpToHunk = (direction: -1 | 1) => {
    const count = diffResult.changeIndices.length;
    if (count === 0) return;
    const nextIdx = (activeHunk + direction + count) % count;
    setActiveHunk(nextIdx);
    const rowIdx = diffResult.changeIndices[nextIdx];
    const el = tableHostRef.current?.querySelector<HTMLElement>(`[data-diff-idx="${rowIdx}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const expandBlock = (startIdx: number) => {
    setExpandedBlocks((prev) => {
      const next = new Set(prev);
      next.add(startIdx);
      return next;
    });
  };

  const versionOptions = [
    { id: CURRENT_ID, label: '● 当前工作区（实时编辑内容）' },
    ...snapshots.map((s) => ({
      id: s.id,
      label: `${s.pinned ? '★ ' : ''}${s.label} · ${formatShortTime(s.timestamp)}`,
    })),
  ];

  const isIdentical =
    diffResult.addedLines === 0 && diffResult.removedLines === 0;

  return (
    <div className="mf-diff-root">
      {/* Top Diff Control Header */}
      <div className="mf-diff-header">
        <div className="mf-diff-selectors">
          <div className="mf-diff-select-box">
            <span className="mf-diff-pill mf-diff-pill-base">基准 (旧)</span>
            <select
              value={baseId}
              onChange={(e) => {
                onChangeBaseId(e.target.value);
                setExpandedBlocks(new Set());
              }}
              className="mf-diff-select"
            >
              {versionOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="mf-diff-swap-btn"
            onClick={handleSwap}
            title="交换左右对比版本"
          >
            <ArrowLeftRight size={14} />
          </button>

          <div className="mf-diff-select-box">
            <span className="mf-diff-pill mf-diff-pill-target">对比 (新)</span>
            <select
              value={targetId}
              onChange={(e) => {
                onChangeTargetId(e.target.value);
                setExpandedBlocks(new Set());
              }}
              className="mf-diff-select"
            >
              {versionOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mf-diff-controls">
          <div className="mf-diff-stats">
            <span className="mf-stat-add">+{diffResult.addedLines}</span>
            <span className="mf-stat-del">-{diffResult.removedLines}</span>
            <span className="mf-stat-hunks">{diffResult.changeIndices.length} 处变更</span>
          </div>

          {diffResult.changeIndices.length > 0 && style !== 'rendered' && (
            <div className="mf-diff-nav">
              <button
                type="button"
                className="mf-tb-btn"
                onClick={() => jumpToHunk(-1)}
                title="上一处差异"
              >
                <ChevronUp size={14} />
              </button>
              <button
                type="button"
                className="mf-tb-btn"
                onClick={() => jumpToHunk(1)}
                title="下一处差异"
              >
                <ChevronDown size={14} />
              </button>
            </div>
          )}

          {style !== 'rendered' && (
            <button
              type="button"
              className={`mf-tb-btn mf-tb-btn-labeled ${collapseUnchanged ? 'active' : ''}`}
              onClick={() => {
                setCollapseUnchanged((c) => !c);
                setExpandedBlocks(new Set());
              }}
              title="折叠/展开未变更上下文"
            >
              {collapseUnchanged ? <UnfoldVertical size={13} /> : <FoldVertical size={13} />}
              <span>{collapseUnchanged ? '展开全文' : '仅看差异'}</span>
            </button>
          )}

          <div className="mf-diff-mode-group">
            <button
              type="button"
              className={`mf-diff-mode-btn ${style === 'split' ? 'active' : ''}`}
              onClick={() => setStyle('split')}
              title="左右分栏差异对比"
            >
              <Columns2 size={13} />
              <span>分栏</span>
            </button>
            <button
              type="button"
              className={`mf-diff-mode-btn ${style === 'unified' ? 'active' : ''}`}
              onClick={() => setStyle('unified')}
              title="行内合并差异对比"
            >
              <AlignJustify size={13} />
              <span>行内</span>
            </button>
            <button
              type="button"
              className={`mf-diff-mode-btn ${style === 'rendered' ? 'active' : ''}`}
              onClick={() => setStyle('rendered')}
              title="Markdown / KaTeX / Mermaid 渲染态双屏对比"
            >
              <Eye size={13} />
              <span>渲染对比</span>
            </button>
          </div>

          {baseVersion.snapshot && (
            <button
              type="button"
              className="mf-diff-restore-btn"
              onClick={() => onRestoreSnapshot(baseVersion.snapshot!)}
              title="将当前文档恢复为基准版本（恢复前会自动备份当前内容）"
            >
              <RotateCcw size={13} />
              <span>恢复基准版本</span>
            </button>
          )}

          <button
            type="button"
            className="mf-tb-btn mf-tb-btn-labeled"
            onClick={onCreateSnapshot}
            title="创建当前状态的历史快照"
          >
            <Camera size={13} />
            <span>打快照</span>
          </button>
        </div>
      </div>

      {/* Main Diff Content Area */}
      {snapshots.length === 0 ? (
        <div className="mf-diff-empty">
          <p>当前文档尚未创建历史快照。</p>
          <p className="mf-diff-empty-sub">
            按下 <code>Ctrl+S</code> 保存时会自动记录快照，或点击右上角“打快照”手动保存里程碑版本。
          </p>
          <button type="button" className="mf-primary-btn" onClick={onCreateSnapshot}>
            <Camera size={14} /> 立即创建首个快照
          </button>
        </div>
      ) : isIdentical && style !== 'rendered' ? (
        <div className="mf-diff-empty">
          <CheckCircle2 size={32} className="text-green" />
          <p>所选的两个版本内容完全一致，没有差异。</p>
          <p className="mf-diff-empty-sub">请在上方下拉框中选择不同的历史快照进行差异比对。</p>
        </div>
      ) : style === 'rendered' ? (
        <div className="mf-diff-rendered-grid">
          <div className="mf-diff-rendered-pane">
            <div className="mf-diff-pane-banner mf-diff-banner-base">
              基准版本：{baseVersion.label}
            </div>
            <MarkdownPreview content={baseVersion.content} theme={theme} />
          </div>
          <div className="mf-diff-rendered-pane">
            <div className="mf-diff-pane-banner mf-diff-banner-target">
              对比版本：{targetVersion.label}
            </div>
            <MarkdownPreview content={targetVersion.content} theme={theme} />
          </div>
        </div>
      ) : style === 'split' ? (
        <div className="mf-diff-table-wrap" ref={tableHostRef}>
          <table className="mf-diff-table mf-diff-split-table">
            <colgroup>
              <col style={{ width: '48px' }} />
              <col style={{ width: 'calc(50% - 48px)' }} />
              <col style={{ width: '48px' }} />
              <col style={{ width: 'calc(50% - 48px)' }} />
            </colgroup>
            <tbody>
              {splitDisplayItems.map((item) => {
                if (item.type === 'collapsed') {
                  return (
                    <tr key={`col-${item.startIndex}`} className="mf-diff-collapsed-row">
                      <td colSpan={4}>
                        <button
                          type="button"
                          className="mf-diff-expand-btn"
                          onClick={() => expandBlock(item.startIndex)}
                        >
                          ⋯ 展开隐藏的 {item.count} 行未变更内容 ⋯
                        </button>
                      </td>
                    </tr>
                  );
                }
                const r = item.row;
                const leftCls =
                  r.kind === 'removed' || r.kind === 'modified'
                    ? 'mf-cell-del'
                    : r.kind === 'added'
                      ? 'mf-cell-empty'
                      : '';
                const rightCls =
                  r.kind === 'added' || r.kind === 'modified'
                    ? 'mf-cell-add'
                    : r.kind === 'removed'
                      ? 'mf-cell-empty'
                      : '';

                return (
                  <tr key={r.id} data-diff-idx={item.originalIndex} className={`mf-diff-row-${r.kind}`}>
                    <td className={`mf-diff-ln ${leftCls}`}>{r.leftLine ?? ''}</td>
                    <td className={`mf-diff-code ${leftCls}`}>
                      <span className="mf-diff-sign">
                        {r.kind === 'removed' || r.kind === 'modified' ? '-' : ' '}
                      </span>
                      <span className="mf-diff-line-text">
                        {r.kind === 'modified'
                          ? renderSegments(r.leftSegments, r.leftText, 'left')
                          : r.leftText || ' '}
                      </span>
                    </td>
                    <td className={`mf-diff-ln ${rightCls}`}>{r.rightLine ?? ''}</td>
                    <td className={`mf-diff-code ${rightCls}`}>
                      <span className="mf-diff-sign">
                        {r.kind === 'added' || r.kind === 'modified' ? '+' : ' '}
                      </span>
                      <span className="mf-diff-line-text">
                        {r.kind === 'modified'
                          ? renderSegments(r.rightSegments, r.rightText, 'right')
                          : r.rightText || ' '}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mf-diff-table-wrap" ref={tableHostRef}>
          <table className="mf-diff-table mf-diff-unified-table">
            <colgroup>
              <col style={{ width: '48px' }} />
              <col style={{ width: '48px' }} />
              <col />
            </colgroup>
            <tbody>
              {unifiedDisplayItems.map((item) => {
                if (item.type === 'collapsed') {
                  return (
                    <tr key={`ucol-${item.startIndex}`} className="mf-diff-collapsed-row">
                      <td colSpan={3}>
                        <button
                          type="button"
                          className="mf-diff-expand-btn"
                          onClick={() => expandBlock(item.startIndex)}
                        >
                          ⋯ 展开隐藏的 {item.count} 行未变更内容 ⋯
                        </button>
                      </td>
                    </tr>
                  );
                }
                const r = item.row;
                const cls =
                  r.kind === 'removed'
                    ? 'mf-cell-del'
                    : r.kind === 'added'
                      ? 'mf-cell-add'
                      : '';
                return (
                  <tr key={r.id} data-diff-idx={item.originalIndex}>
                    <td className={`mf-diff-ln ${cls}`}>{r.oldLine ?? ''}</td>
                    <td className={`mf-diff-ln ${cls}`}>{r.newLine ?? ''}</td>
                    <td className={`mf-diff-code ${cls}`}>
                      <span className="mf-diff-sign">
                        {r.kind === 'removed' ? '-' : r.kind === 'added' ? '+' : ' '}
                      </span>
                      <span className="mf-diff-line-text">
                        {r.segments
                          ? renderSegments(r.segments, r.text, r.kind === 'removed' ? 'left' : 'right')
                          : r.text || ' '}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
