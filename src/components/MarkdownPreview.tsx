import React, { useMemo, useRef, useImperativeHandle, forwardRef, useCallback } from 'react';
import { parseMarkdownDocument } from '../services/markdownEngine';
import { MermaidBlock } from './MermaidBlock';
import type { ThemeMode } from '../types';

export interface MarkdownPreviewHandle {
  scrollToLine: (line: number) => void;
  scrollToHeading: (headingId: string) => void;
  getContainerElement: () => HTMLDivElement | null;
}

interface MarkdownPreviewProps {
  content: string;
  theme: ThemeMode;
  className?: string;
  onScrollLine?: (line: number) => void;
  onToggleCheckbox?: (line: number) => void;
  onDoubleClickLine?: (line: number) => void;
}

export const MarkdownPreview = forwardRef<MarkdownPreviewHandle, MarkdownPreviewProps>(
  ({ content, theme, className = '', onScrollLine, onToggleCheckbox, onDoubleClickLine }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const ignoreNextScrollRef = useRef(false);
    const scrollTimeoutRef = useRef<number | null>(null);

    const parsed = useMemo(() => parseMarkdownDocument(content), [content]);

    useImperativeHandle(ref, () => ({
      scrollToLine(targetLine: number) {
        const container = containerRef.current;
        if (!container) return;

        const elements = Array.from(
          container.querySelectorAll<HTMLElement>('[data-source-line]')
        );
        if (elements.length === 0) return;

        let bestEl: HTMLElement = elements[0];
        let nextEl: HTMLElement | null = null;
        let bestLine = Number(bestEl.dataset.sourceLine) || 1;

        for (let i = 0; i < elements.length; i++) {
          const line = Number(elements[i].dataset.sourceLine) || 1;
          if (line <= targetLine) {
            bestEl = elements[i];
            bestLine = line;
            nextEl = elements[i + 1] || null;
          } else {
            break;
          }
        }

        const containerRect = container.getBoundingClientRect();
        const bestTop = bestEl.getBoundingClientRect().top - containerRect.top + container.scrollTop;

        let targetTop = bestTop;
        if (nextEl) {
          const nextLine = Number(nextEl.dataset.sourceLine) || bestLine + 1;
          const nextTop =
            nextEl.getBoundingClientRect().top - containerRect.top + container.scrollTop;
          if (nextLine > bestLine && targetLine > bestLine) {
            const ratio = Math.min(1, (targetLine - bestLine) / (nextLine - bestLine));
            targetTop = bestTop + (nextTop - bestTop) * ratio;
          }
        }

        ignoreNextScrollRef.current = true;
        container.scrollTo({ top: Math.max(0, targetTop - 24), behavior: 'auto' });
        if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = window.setTimeout(() => {
          ignoreNextScrollRef.current = false;
        }, 80);
      },

      scrollToHeading(headingId: string) {
        const container = containerRef.current;
        if (!container) return;
        const target = container.querySelector<HTMLElement>(`#${CSS.escape(headingId)}`);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      },

      getContainerElement() {
        return containerRef.current;
      },
    }));

    const handleScroll = useCallback(() => {
      if (ignoreNextScrollRef.current || !onScrollLine) return;
      const container = containerRef.current;
      if (!container) return;

      const elements = Array.from(container.querySelectorAll<HTMLElement>('[data-source-line]'));
      if (elements.length === 0) return;

      const containerTop = container.getBoundingClientRect().top + 32;
      let activeLine = 1;
      for (const el of elements) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= containerTop) {
          activeLine = Number(el.dataset.sourceLine) || activeLine;
        } else {
          break;
        }
      }
      onScrollLine(activeLine);
    }, [onScrollLine]);

    const handleClick = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        const target = e.target as HTMLElement;

        // Copy code button handler
        const copyBtn = target.closest<HTMLButtonElement>('.mf-copy-code-btn');
        if (copyBtn) {
          const encoded = copyBtn.dataset.copyCode || '';
          const decoded = decodeURIComponent(encoded);
          navigator.clipboard.writeText(decoded).then(() => {
            const orig = copyBtn.textContent;
            copyBtn.textContent = '已复制 ✓';
            copyBtn.classList.add('copied');
            setTimeout(() => {
              copyBtn.textContent = orig || '复制代码';
              copyBtn.classList.remove('copied');
            }, 1400);
          });
          return;
        }

        // Interactive task list checkbox
        const checkbox = target.closest<HTMLInputElement>('.mf-task-checkbox');
        if (checkbox && onToggleCheckbox) {
          const line = Number(checkbox.dataset.taskLine);
          if (line > 0) {
            onToggleCheckbox(line);
          }
          return;
        }

        // Internal hash anchor links
        const anchor = target.closest<HTMLAnchorElement>('a[href^="#"]');
        if (anchor) {
          e.preventDefault();
          const id = decodeURIComponent(anchor.getAttribute('href')!.slice(1));
          const container = containerRef.current;
          const el = container?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      },
      [onToggleCheckbox]
    );

    const handleDoubleClick = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        if (!onDoubleClickLine) return;
        const target = e.target as HTMLElement;
        const tracked = target.closest<HTMLElement>('[data-source-line]');
        if (tracked) {
          const line = Number(tracked.dataset.sourceLine);
          if (line > 0) onDoubleClickLine(line);
        }
      },
      [onDoubleClickLine]
    );

    return (
      <div
        ref={containerRef}
        className={`mf-preview-scroll ${className}`}
        onScroll={handleScroll}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
      >
        <article className="mf-prose">
          {parsed.chunks.map((chunk, idx) =>
            chunk.type === 'html' ? (
              <div
                key={`html-${idx}`}
                className="mf-prose-chunk"
                dangerouslySetInnerHTML={{ __html: chunk.html }}
              />
            ) : (
              <MermaidBlock
                key={`mermaid-${chunk.data.index}-${chunk.data.sourceLine}`}
                code={chunk.data.code}
                theme={theme}
                sourceLine={chunk.data.sourceLine}
              />
            )
          )}
        </article>
      </div>
    );
  }
);

MarkdownPreview.displayName = 'MarkdownPreview';
