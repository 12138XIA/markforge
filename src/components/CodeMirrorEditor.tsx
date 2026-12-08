import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  dropCursor,
  placeholder as cmPlaceholder,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import {
  syntaxHighlighting,
  HighlightStyle,
  bracketMatching,
  indentOnInput,
  foldGutter,
} from '@codemirror/language';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { tags } from '@lezer/highlight';
import { createLivePreviewExtension } from '../services/livePreviewPlugin';
import type { ThemeMode } from '../types';

export interface CodeMirrorEditorHandle {
  insertText: (text: string) => void;
  wrapSelection: (prefix: string, suffix: string, defaultText?: string) => void;
  toggleLinePrefix: (prefix: string) => void;
  scrollToLine: (line: number) => void;
  jumpToLine: (line: number) => void;
  focus: () => void;
}

interface CodeMirrorEditorProps {
  value: string;
  onChange: (value: string) => void;
  mode: 'source' | 'inplace';
  theme: ThemeMode;
  onCursorChange?: (line: number, col: number) => void;
  onScrollLine?: (line: number) => void;
}

const darkHighlightStyle = HighlightStyle.define([
  { tag: tags.heading1, color: '#79c0ff', fontWeight: '700', fontSize: '1.35em' },
  { tag: tags.heading2, color: '#79c0ff', fontWeight: '700', fontSize: '1.2em' },
  { tag: tags.heading3, color: '#a5d6ff', fontWeight: '600', fontSize: '1.08em' },
  { tag: [tags.heading4, tags.heading5, tags.heading6], color: '#a5d6ff', fontWeight: '600' },
  { tag: tags.strong, color: '#f0f6fc', fontWeight: '700' },
  { tag: tags.emphasis, color: '#d2a8ff', fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: '#8b949e' },
  { tag: tags.link, color: '#58a6ff', textDecoration: 'underline' },
  { tag: tags.url, color: '#7ee787' },
  { tag: tags.quote, color: '#8b949e', fontStyle: 'italic' },
  { tag: tags.monospace, color: '#ffa657' },
  { tag: tags.keyword, color: '#ff7b72' },
  { tag: tags.string, color: '#a5d6ff' },
  { tag: tags.number, color: '#79c0ff' },
  { tag: tags.comment, color: '#6e7681', fontStyle: 'italic' },
  { tag: tags.function(tags.variableName), color: '#d2a8ff' },
  { tag: tags.typeName, color: '#ffa657' },
  { tag: tags.operator, color: '#79c0ff' },
  { tag: tags.processingInstruction, color: '#6e7681' },
  { tag: tags.meta, color: '#6e7681' },
]);

const lightHighlightStyle = HighlightStyle.define([
  { tag: tags.heading1, color: '#0969da', fontWeight: '700', fontSize: '1.35em' },
  { tag: tags.heading2, color: '#0969da', fontWeight: '700', fontSize: '1.2em' },
  { tag: tags.heading3, color: '#0550ae', fontWeight: '600', fontSize: '1.08em' },
  { tag: [tags.heading4, tags.heading5, tags.heading6], color: '#0550ae', fontWeight: '600' },
  { tag: tags.strong, color: '#1f2328', fontWeight: '700' },
  { tag: tags.emphasis, color: '#8250df', fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: '#656d76' },
  { tag: tags.link, color: '#0969da', textDecoration: 'underline' },
  { tag: tags.url, color: '#116329' },
  { tag: tags.quote, color: '#57606a', fontStyle: 'italic' },
  { tag: tags.monospace, color: '#953800' },
  { tag: tags.keyword, color: '#cf222e' },
  { tag: tags.string, color: '#0a3069' },
  { tag: tags.number, color: '#0550ae' },
  { tag: tags.comment, color: '#6e7781', fontStyle: 'italic' },
  { tag: tags.function(tags.variableName), color: '#8250df' },
  { tag: tags.processingInstruction, color: '#8c959f' },
]);

function createEditorTheme(theme: ThemeMode, mode: 'source' | 'inplace') {
  const isDark = theme === 'dark';
  const isInplace = mode === 'inplace';

  return EditorView.theme(
    {
      '&': {
        height: '100%',
        backgroundColor: isDark ? '#0d1117' : '#ffffff',
        color: isDark ? '#e6edf3' : '#1f2328',
        fontSize: isInplace ? '15px' : '13.5px',
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: isInplace
          ? '"Segoe UI", "PingFang SC", "Microsoft YaHei", -apple-system, sans-serif'
          : '"JetBrains Mono", "Cascadia Code", "Fira Code", Consolas, monospace',
        lineHeight: isInplace ? '1.8' : '1.65',
      },
      '.cm-content': {
        padding: isInplace ? '28px max(36px, calc((100% - 860px) / 2)) 120px' : '16px 20px 120px',
        caretColor: '#58a6ff',
      },
      '.cm-gutters': {
        backgroundColor: isDark ? '#0d1117' : '#f6f8fa',
        color: isDark ? '#484f58' : '#8c959f',
        borderRight: isDark ? '1px solid #1e2430' : '1px solid #d8dee4',
        fontSize: '12px',
        fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
      },
      '.cm-activeLineGutter': {
        backgroundColor: isDark ? '#161b22' : '#eaeef2',
        color: isDark ? '#c9d1d9' : '#24292f',
      },
      '.cm-activeLine': {
        backgroundColor: isDark
          ? isInplace
            ? 'rgba(88, 166, 255, 0.05)'
            : 'rgba(56, 139, 253, 0.08)'
          : 'rgba(9, 105, 218, 0.05)',
      },
      '.cm-selectionBackground, ::selection': {
        backgroundColor: isDark
          ? 'rgba(56, 139, 253, 0.30) !important'
          : 'rgba(9, 105, 218, 0.22) !important',
      },
      '.cm-cursor': {
        borderLeftColor: '#58a6ff',
        borderLeftWidth: '2px',
      },
      '.cm-panels': {
        backgroundColor: isDark ? '#161b22' : '#f6f8fa',
        color: isDark ? '#e6edf3' : '#1f2328',
        borderBottom: isDark ? '1px solid #262d3d' : '1px solid #d0d7de',
      },
      '.cm-searchMatch': {
        backgroundColor: 'rgba(210, 153, 34, 0.3)',
        outline: '1px solid rgba(210, 153, 34, 0.6)',
      },
    },
    { dark: isDark }
  );
}

export const CodeMirrorEditor = forwardRef<CodeMirrorEditorHandle, CodeMirrorEditorProps>(
  ({ value, onChange, mode, theme, onCursorChange, onScrollLine }, ref) => {
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const themeCompartmentRef = useRef(new Compartment());
    const modeCompartmentRef = useRef(new Compartment());
    const onChangeRef = useRef(onChange);
    const onCursorRef = useRef(onCursorChange);
    const onScrollLineRef = useRef(onScrollLine);
    const ignoreNextScrollRef = useRef(false);
    const scrollResetTimerRef = useRef<number | null>(null);

    onChangeRef.current = onChange;
    onCursorRef.current = onCursorChange;
    onScrollLineRef.current = onScrollLine;

    const getModeExtensions = (m: 'source' | 'inplace', t: ThemeMode) => {
      if (m === 'inplace') {
        return [createLivePreviewExtension(t)];
      }
      return [lineNumbers(), foldGutter(), highlightActiveLineGutter()];
    };

    const getThemeExtensions = (t: ThemeMode, m: 'source' | 'inplace') => [
      createEditorTheme(t, m),
      syntaxHighlighting(t === 'dark' ? darkHighlightStyle : lightHighlightStyle),
    ];

    useEffect(() => {
      if (!hostRef.current) return;

      const state = EditorState.create({
        doc: value,
        extensions: [
          history(),
          drawSelection(),
          dropCursor(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          EditorView.lineWrapping,
          cmPlaceholder('开始编写 Markdown、Mermaid 图表或 KaTeX 数学公式...'),
          markdown({ base: markdownLanguage }),
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            indentWithTab,
          ]),
          themeCompartmentRef.current.of(getThemeExtensions(theme, mode)),
          modeCompartmentRef.current.of(getModeExtensions(mode, theme)),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              onChangeRef.current(update.state.doc.toString());
            }
            if (update.selectionSet || update.docChanged) {
              const head = update.state.selection.main.head;
              const lineObj = update.state.doc.lineAt(head);
              onCursorRef.current?.(lineObj.number, head - lineObj.from + 1);
            }
          }),
          EditorView.domEventHandlers({
            scroll: (_event, view) => {
              if (ignoreNextScrollRef.current || !onScrollLineRef.current) return;
              const topBlock = view.lineBlockAtHeight(view.scrollDOM.scrollTop + 12);
              const line = view.state.doc.lineAt(topBlock.from).number;
              onScrollLineRef.current(line);
            },
          }),
        ],
      });

      const view = new EditorView({
        state,
        parent: hostRef.current,
      });
      viewRef.current = view;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // Recreate cleanly only on mount; dynamic updates handled via compartments below
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Reconfigure theme & mode dynamically without losing undo history
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: [
          themeCompartmentRef.current.reconfigure(getThemeExtensions(theme, mode)),
          modeCompartmentRef.current.reconfigure(getModeExtensions(mode, theme)),
        ],
      });
    }, [theme, mode]);

    // Sync external value updates (tab switch, restore snapshot, toggle checkbox)
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      if (current !== value) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      }
    }, [value]);

    useImperativeHandle(ref, () => ({
      insertText(text: string) {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: text },
          selection: { anchor: from + text.length },
          scrollIntoView: true,
        });
        view.focus();
      },

      wrapSelection(prefix: string, suffix: string, defaultText = '文本') {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        const selected = view.state.sliceDoc(from, to) || defaultText;
        const inserted = `${prefix}${selected}${suffix}`;
        view.dispatch({
          changes: { from, to, insert: inserted },
          selection: {
            anchor: from + prefix.length,
            head: from + prefix.length + selected.length,
          },
          scrollIntoView: true,
        });
        view.focus();
      },

      toggleLinePrefix(prefix: string) {
        const view = viewRef.current;
        if (!view) return;
        const { from } = view.state.selection.main;
        const line = view.state.doc.lineAt(from);
        if (line.text.startsWith(prefix)) {
          view.dispatch({
            changes: { from: line.from, to: line.from + prefix.length, insert: '' },
          });
        } else {
          view.dispatch({
            changes: { from: line.from, to: line.from, insert: prefix },
          });
        }
        view.focus();
      },

      scrollToLine(targetLine: number) {
        const view = viewRef.current;
        if (!view) return;
        const clamped = Math.max(1, Math.min(targetLine, view.state.doc.lines));
        const pos = view.state.doc.line(clamped).from;
        const block = view.lineBlockAt(pos);
        ignoreNextScrollRef.current = true;
        view.scrollDOM.scrollTo({ top: Math.max(0, block.top - 12), behavior: 'auto' });
        if (scrollResetTimerRef.current) window.clearTimeout(scrollResetTimerRef.current);
        scrollResetTimerRef.current = window.setTimeout(() => {
          ignoreNextScrollRef.current = false;
        }, 80);
      },

      jumpToLine(targetLine: number) {
        const view = viewRef.current;
        if (!view) return;
        const clamped = Math.max(1, Math.min(targetLine, view.state.doc.lines));
        const pos = view.state.doc.line(clamped).from;
        view.dispatch({
          selection: { anchor: pos },
          effects: EditorView.scrollIntoView(pos, { y: 'center' }),
        });
        view.focus();
      },

      focus() {
        viewRef.current?.focus();
      },
    }));

    return (
      <div
        ref={hostRef}
        className={`mf-cm-host ${mode === 'inplace' ? 'mf-cm-inplace' : 'mf-cm-source'}`}
      />
    );
  }
);

CodeMirrorEditor.displayName = 'CodeMirrorEditor';
