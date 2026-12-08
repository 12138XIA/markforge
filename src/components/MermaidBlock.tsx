import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Minimize2,
  Code2,
  Copy,
  Check,
  Download,
  AlertTriangle,
  GitBranch,
} from 'lucide-react';
import type { ThemeMode } from '../types';
import { detectMermaidDiagramType, renderMermaidSvg } from '../services/mermaidRenderer';

interface MermaidBlockProps {
  code: string;
  theme: ThemeMode;
  sourceLine?: number;
  compact?: boolean;
  onEditSource?: () => void;
}

export const MermaidBlock: React.FC<MermaidBlockProps> = ({
  code,
  theme,
  sourceLine,
  compact = false,
  onEditSource,
}) => {
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [showSource, setShowSource] = useState<boolean>(false);
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [copied, setCopied] = useState<'svg' | 'code' | null>(null);

  const draggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const diagramType = detectMermaidDiagramType(code);

  useEffect(() => {
    let active = true;
    setLoading(true);
    renderMermaidSvg(code, theme).then((res) => {
      if (!active) return;
      setLoading(false);
      if (res.error) {
        setError(res.error);
      } else {
        setSvg(res.svg);
        setError(null);
      }
    });
    return () => {
      active = false;
    };
  }, [code, theme]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen]);

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleZoomIn = () => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(2)));
  const handleZoomOut = () => setZoom((z) => Math.max(0.4, +(z - 0.2).toFixed(2)));

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || fullscreen) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      setZoom((z) => Math.min(3.5, Math.max(0.35, +(z + delta).toFixed(2))));
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1 && !fullscreen) return;
    draggingRef.current = true;
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
  };

  const handleMouseUp = () => {
    draggingRef.current = false;
  };

  const handleCopySvg = async () => {
    if (!svg) return;
    await navigator.clipboard.writeText(svg);
    setCopied('svg');
    setTimeout(() => setCopied(null), 1600);
  };

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(code);
    setCopied('code');
    setTimeout(() => setCopied(null), 1600);
  };

  const handleDownloadSvg = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diagram-${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderToolbar = (inModal: boolean) => (
    <div className="mf-mermaid-toolbar">
      <div className="mf-mermaid-badge">
        <GitBranch size={13} />
        <span>{diagramType}</span>
      </div>
      <div className="mf-mermaid-actions">
        {onEditSource && !inModal && (
          <button
            type="button"
            className="mf-mermaid-btn mf-mermaid-btn-accent"
            onClick={onEditSource}
            title="就地编辑 Mermaid 源码"
          >
            <Code2 size={13} />
            <span>编辑源码</span>
          </button>
        )}
        <button type="button" className="mf-mermaid-btn" onClick={handleZoomOut} title="缩小">
          <ZoomOut size={13} />
        </button>
        <span className="mf-mermaid-zoom-val">{Math.round(zoom * 100)}%</span>
        <button type="button" className="mf-mermaid-btn" onClick={handleZoomIn} title="放大">
          <ZoomIn size={13} />
        </button>
        <button type="button" className="mf-mermaid-btn" onClick={handleResetView} title="重置缩放">
          <RotateCcw size={13} />
        </button>
        <span className="mf-mermaid-sep" />
        <button
          type="button"
          className={`mf-mermaid-btn ${showSource ? 'active' : ''}`}
          onClick={() => setShowSource((s) => !s)}
          title="查看/隐藏 Mermaid 源码"
        >
          <Code2 size={13} />
        </button>
        <button
          type="button"
          className="mf-mermaid-btn"
          onClick={showSource ? handleCopyCode : handleCopySvg}
          title={showSource ? '复制源码' : '复制 SVG'}
        >
          {copied ? <Check size={13} className="text-green" /> : <Copy size={13} />}
        </button>
        <button
          type="button"
          className="mf-mermaid-btn"
          onClick={handleDownloadSvg}
          title="导出 SVG 文件"
          disabled={!svg}
        >
          <Download size={13} />
        </button>
        <button
          type="button"
          className="mf-mermaid-btn"
          onClick={() => setFullscreen((f) => !f)}
          title={inModal ? '退出全屏 (Esc)' : '全屏查看'}
        >
          {inModal ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </button>
      </div>
    </div>
  );

  const renderCanvas = (inModal: boolean) => (
    <div
      className={`mf-mermaid-canvas ${zoom > 1 || inModal ? 'pannable' : ''} ${inModal ? 'in-modal' : ''}`}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {error && (
        <div className="mf-mermaid-error">
          <AlertTriangle size={14} />
          <div>
            <div className="mf-mermaid-error-title">Mermaid 语法解析错误</div>
            <pre>{error}</pre>
          </div>
        </div>
      )}

      {showSource ? (
        <pre className="mf-mermaid-source">
          <code>{code}</code>
        </pre>
      ) : svg ? (
        <div
          className="mf-mermaid-svg-wrap"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : loading ? (
        <div className="mf-mermaid-loading">正在渲染 Mermaid 图表...</div>
      ) : null}
    </div>
  );

  return (
    <>
      <div
        className={`mf-mermaid-card ${compact ? 'compact' : ''}`}
        data-source-line={sourceLine}
      >
        {renderToolbar(false)}
        {renderCanvas(false)}
      </div>

      {fullscreen && (
        <div className="mf-mermaid-modal-backdrop" onClick={() => setFullscreen(false)}>
          <div className="mf-mermaid-modal" onClick={(e) => e.stopPropagation()}>
            {renderToolbar(true)}
            {renderCanvas(true)}
          </div>
        </div>
      )}
    </>
  );
};
