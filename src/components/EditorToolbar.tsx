import React, { useState, useRef, useEffect } from 'react';
import {
  Bold,
  Italic,
  Code,
  Heading2,
  Quote,
  ListTodo,
  Table,
  Sigma,
  GitBranch,
  Link2,
  Camera,
  ChevronDown,
  Lock,
  Unlock,
} from 'lucide-react';
import { SNIPPET_TEMPLATES } from '../services/templates';

interface EditorToolbarProps {
  mode: 'inplace' | 'split';
  syncScroll: boolean;
  onToggleSyncScroll: () => void;
  onWrap: (prefix: string, suffix: string, placeholder?: string) => void;
  onLinePrefix: (prefix: string) => void;
  onInsertSnippet: (snippet: string) => void;
  onCreateSnapshot: () => void;
}

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  mode,
  syncScroll,
  onToggleSyncScroll,
  onWrap,
  onLinePrefix,
  onInsertSnippet,
  onCreateSnapshot,
}) => {
  const [openMenu, setOpenMenu] = useState<'mermaid' | 'math' | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!toolbarRef.current?.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const mermaidSnippets = SNIPPET_TEMPLATES.filter((t) => t.category === 'mermaid');
  const mathSnippets = SNIPPET_TEMPLATES.filter((t) => t.category === 'math');

  return (
    <div className="mf-editor-toolbar" ref={toolbarRef}>
      <div className="mf-toolbar-group">
        <button
          type="button"
          className="mf-tb-btn"
          onClick={() => onLinePrefix('## ')}
          title="二级标题"
        >
          <Heading2 size={14} />
        </button>
        <button
          type="button"
          className="mf-tb-btn"
          onClick={() => onWrap('**', '**', '加粗文本')}
          title="加粗 (Bold)"
        >
          <Bold size={14} />
        </button>
        <button
          type="button"
          className="mf-tb-btn"
          onClick={() => onWrap('*', '*', '斜体文本')}
          title="斜体 (Italic)"
        >
          <Italic size={14} />
        </button>
        <button
          type="button"
          className="mf-tb-btn"
          onClick={() => onWrap('`', '`', 'code')}
          title="行内代码"
        >
          <Code size={14} />
        </button>
        <button
          type="button"
          className="mf-tb-btn"
          onClick={() => onLinePrefix('> ')}
          title="引用块"
        >
          <Quote size={14} />
        </button>
        <button
          type="button"
          className="mf-tb-btn"
          onClick={() => onLinePrefix('- [ ] ')}
          title="任务清单"
        >
          <ListTodo size={14} />
        </button>
        <button
          type="button"
          className="mf-tb-btn"
          onClick={() => onWrap('[', '](https://)', '链接描述')}
          title="插入链接"
        >
          <Link2 size={14} />
        </button>
        <button
          type="button"
          className="mf-tb-btn"
          onClick={() =>
            onInsertSnippet(
              SNIPPET_TEMPLATES.find((t) => t.id === 'md-table')!.snippet
            )
          }
          title="插入 Markdown 表格"
        >
          <Table size={14} />
        </button>

        <span className="mf-tb-divider" />

        {/* KaTeX Math Dropdown */}
        <div className="mf-tb-dropdown">
          <button
            type="button"
            className={`mf-tb-btn mf-tb-btn-labeled ${openMenu === 'math' ? 'active' : ''}`}
            onClick={() => setOpenMenu((m) => (m === 'math' ? null : 'math'))}
            title="插入 KaTeX / LaTeX 数学公式"
          >
            <Sigma size={14} />
            <span>KaTeX 公式</span>
            <ChevronDown size={11} />
          </button>
          {openMenu === 'math' && (
            <div className="mf-tb-menu">
              <button
                type="button"
                className="mf-tb-menu-item"
                onClick={() => {
                  onWrap('$', '$', 'E = mc^2');
                  setOpenMenu(null);
                }}
              >
                <span className="mf-tb-menu-title">行内公式 ($...$)</span>
                <span className="mf-tb-menu-desc">嵌入正文段落中的 LaTeX 公式</span>
              </button>
              {mathSnippets.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="mf-tb-menu-item"
                  onClick={() => {
                    onInsertSnippet('\n' + item.snippet);
                    setOpenMenu(null);
                  }}
                >
                  <span className="mf-tb-menu-title">{item.label}</span>
                  <span className="mf-tb-menu-desc">{item.description}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Mermaid Dropdown */}
        <div className="mf-tb-dropdown">
          <button
            type="button"
            className={`mf-tb-btn mf-tb-btn-labeled ${openMenu === 'mermaid' ? 'active' : ''}`}
            onClick={() => setOpenMenu((m) => (m === 'mermaid' ? null : 'mermaid'))}
            title="插入 Mermaid 图表模板"
          >
            <GitBranch size={14} />
            <span>Mermaid 图表</span>
            <ChevronDown size={11} />
          </button>
          {openMenu === 'mermaid' && (
            <div className="mf-tb-menu">
              {mermaidSnippets.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="mf-tb-menu-item"
                  onClick={() => {
                    onInsertSnippet('\n' + item.snippet);
                    setOpenMenu(null);
                  }}
                >
                  <span className="mf-tb-menu-title">{item.label}</span>
                  <span className="mf-tb-menu-desc">{item.description}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mf-toolbar-group">
        {mode === 'inplace' && (
          <span className="mf-toolbar-tip">
            就地编辑：移入某行修改源码，移出即时渲染公式与图表
          </span>
        )}
        {mode === 'split' && (
          <button
            type="button"
            className={`mf-tb-btn mf-tb-btn-labeled ${syncScroll ? 'active' : ''}`}
            onClick={onToggleSyncScroll}
            title="开启/关闭左右双向同步滚动"
          >
            {syncScroll ? <Lock size={13} /> : <Unlock size={13} />}
            <span>同步滚动</span>
          </button>
        )}
        <button
          type="button"
          className="mf-tb-btn mf-tb-btn-labeled mf-tb-btn-snapshot"
          onClick={onCreateSnapshot}
          title="为当前文档创建历史快照 (Ctrl+Shift+H)"
        >
          <Camera size={13} />
          <span>创建快照</span>
        </button>
      </div>
    </div>
  );
};
