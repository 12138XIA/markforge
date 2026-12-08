import {
  Decoration,
  type DecorationSet,
  EditorView,
  WidgetType,
} from '@codemirror/view';
import { StateField, type EditorState, type Range } from '@codemirror/state';
import { renderKatexSafe } from './markdownEngine';
import { detectMermaidDiagramType, renderMermaidSvg } from './mermaidRenderer';
import type { ThemeMode } from '../types';

// ======================== Custom Widgets ========================

class InlineMathWidget extends WidgetType {
  constructor(
    readonly latex: string,
    readonly from: number
  ) {
    super();
  }

  eq(other: InlineMathWidget) {
    return other.latex === this.latex && other.from === this.from;
  }

  toDOM(view: EditorView) {
    const span = document.createElement('span');
    span.className = 'cm-lp-inline-math';
    span.title = '点击就地编辑 LaTeX 公式';
    span.innerHTML = renderKatexSafe(this.latex, false);
    span.addEventListener('mousedown', (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.from + 1 } });
      view.focus();
    });
    return span;
  }

  ignoreEvent() {
    return true;
  }
}

class BlockMathWidget extends WidgetType {
  constructor(
    readonly latex: string,
    readonly from: number,
    readonly editPos: number
  ) {
    super();
  }

  eq(other: BlockMathWidget) {
    return other.latex === this.latex && other.from === this.from;
  }

  toDOM(view: EditorView) {
    const wrap = document.createElement('div');
    wrap.className = 'cm-lp-block-math';
    wrap.title = '点击就地编辑块级 LaTeX 公式';

    const badge = document.createElement('span');
    badge.className = 'cm-lp-widget-hint';
    badge.textContent = 'KaTeX · 点击编辑';
    wrap.appendChild(badge);

    const content = document.createElement('div');
    content.innerHTML = renderKatexSafe(this.latex, true);
    wrap.appendChild(content);

    wrap.addEventListener('mousedown', (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.editPos } });
      view.focus();
    });
    return wrap;
  }

  ignoreEvent() {
    return true;
  }
}

class MermaidLiveWidget extends WidgetType {
  constructor(
    readonly code: string,
    readonly theme: ThemeMode,
    readonly editPos: number
  ) {
    super();
  }

  eq(other: MermaidLiveWidget) {
    return other.code === this.code && other.theme === this.theme && other.editPos === this.editPos;
  }

  toDOM(view: EditorView) {
    const card = document.createElement('div');
    card.className = 'cm-lp-mermaid-card';

    const header = document.createElement('div');
    header.className = 'cm-lp-mermaid-header';

    const title = document.createElement('span');
    title.className = 'cm-lp-mermaid-title';
    title.textContent = detectMermaidDiagramType(this.code);

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'cm-lp-mermaid-edit-btn';
    editBtn.textContent = '就地编辑源码';
    editBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      view.dispatch({ selection: { anchor: this.editPos } });
      view.focus();
    });

    header.appendChild(title);
    header.appendChild(editBtn);
    card.appendChild(header);

    const body = document.createElement('div');
    body.className = 'cm-lp-mermaid-body';
    body.textContent = '正在渲染 Mermaid 图表...';
    card.appendChild(body);

    body.addEventListener('dblclick', (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.editPos } });
      view.focus();
    });

    renderMermaidSvg(this.code, this.theme).then((res) => {
      if (!card.isConnected) return;
      if (res.error) {
        body.innerHTML = `<div class="cm-lp-mermaid-error">Mermaid 语法错误：${res.error
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</div>`;
      } else {
        body.innerHTML = res.svg;
      }
    });

    return card;
  }

  ignoreEvent() {
    return true;
  }
}

class TableLiveWidget extends WidgetType {
  constructor(
    readonly lines: string[],
    readonly editPos: number
  ) {
    super();
  }

  eq(other: TableLiveWidget) {
    return other.editPos === this.editPos && other.lines.join('\n') === this.lines.join('\n');
  }

  private parseRow(line: string): string[] {
    let trimmed = line.trim();
    if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
    if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map((c) => c.trim());
  }

  private formatCell(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  }

  toDOM(view: EditorView) {
    const wrap = document.createElement('div');
    wrap.className = 'cm-lp-table-wrap';
    wrap.title = '点击就地编辑 Markdown 表格';

    const hint = document.createElement('span');
    hint.className = 'cm-lp-widget-hint';
    hint.textContent = '表格 · 点击编辑';
    wrap.appendChild(hint);

    const headers = this.parseRow(this.lines[0] || '');
    const aligns = this.parseRow(this.lines[1] || '').map((cell) => {
      if (cell.startsWith(':') && cell.endsWith(':')) return 'center';
      if (cell.endsWith(':')) return 'right';
      return 'left';
    });

    const table = document.createElement('table');
    table.className = 'cm-lp-table';

    const thead = document.createElement('thead');
    const trHead = document.createElement('tr');
    headers.forEach((h, i) => {
      const th = document.createElement('th');
      th.style.textAlign = aligns[i] || 'left';
      th.innerHTML = this.formatCell(h);
      trHead.appendChild(th);
    });
    thead.appendChild(trHead);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (let r = 2; r < this.lines.length; r++) {
      const cells = this.parseRow(this.lines[r]);
      const tr = document.createElement('tr');
      headers.forEach((_, i) => {
        const td = document.createElement('td');
        td.style.textAlign = aligns[i] || 'left';
        td.innerHTML = this.formatCell(cells[i] || '');
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);

    wrap.addEventListener('mousedown', (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.editPos } });
      view.focus();
    });

    return wrap;
  }

  ignoreEvent() {
    return true;
  }
}

class CheckboxLiveWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly bracketPos: number
  ) {
    super();
  }

  eq(other: CheckboxLiveWidget) {
    return other.checked === this.checked && other.bracketPos === this.bracketPos;
  }

  toDOM(view: EditorView) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = this.checked;
    input.className = 'cm-lp-checkbox';
    input.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const replacement = this.checked ? '[ ]' : '[x]';
      view.dispatch({
        changes: { from: this.bracketPos, to: this.bracketPos + 3, insert: replacement },
      });
    });
    return input;
  }

  ignoreEvent() {
    return true;
  }
}

class HorizontalRuleWidget extends WidgetType {
  toDOM() {
    const hr = document.createElement('div');
    hr.className = 'cm-lp-hr';
    return hr;
  }
}

class BlockquoteBarWidget extends WidgetType {
  toDOM() {
    const bar = document.createElement('span');
    bar.className = 'cm-lp-quote-bar';
    return bar;
  }
}

// ======================== Helpers ========================

function selectionTouchesRange(state: EditorState, from: number, to: number): boolean {
  for (const range of state.selection.ranges) {
    if (range.from <= to && range.to >= from) {
      return true;
    }
  }
  return false;
}

function isTableSeparatorLine(line: string): boolean {
  return /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(line);
}

function looksLikeTableRow(line: string): boolean {
  const t = line.trim();
  return t.includes('|') && t.length > 2;
}

// ======================== Main Live Preview Builder ========================

function buildLivePreviewDecorations(state: EditorState, theme: ThemeMode): DecorationSet {
  const doc = state.doc;
  const decos: Range<Decoration>[] = [];
  const lineCount = doc.lines;
  const skipLines = new Set<number>();

  // Pass 1: Multi-line blocks (Mermaid, Block Math $$, Code Fences, Tables)
  let lineNum = 1;
  while (lineNum <= lineCount) {
    const line = doc.line(lineNum);
    const text = line.text;

    // 1A. Fenced code / Mermaid block
    const fenceOpen = text.match(/^(\s*)(`{3,}|~{3,})\s*([^\s]*)/);
    if (fenceOpen) {
      const fenceMarker = fenceOpen[2][0];
      const fenceLen = fenceOpen[2].length;
      const lang = (fenceOpen[3] || '').toLowerCase();
      let endLineNum = lineNum;

      for (let j = lineNum + 1; j <= lineCount; j++) {
        const candidate = doc.line(j).text.trim();
        if (
          candidate.startsWith(fenceMarker.repeat(fenceLen)) &&
          candidate.replace(new RegExp(`\\${fenceMarker}`, 'g'), '').trim() === ''
        ) {
          endLineNum = j;
          break;
        }
      }

      if (endLineNum > lineNum) {
        const endLine = doc.line(endLineNum);
        const blockFrom = line.from;
        const blockTo = endLine.to;

        for (let k = lineNum; k <= endLineNum; k++) {
          skipLines.add(k);
        }

        if (lang === 'mermaid') {
          if (!selectionTouchesRange(state, blockFrom, blockTo)) {
            const innerLines: string[] = [];
            for (let k = lineNum + 1; k < endLineNum; k++) {
              innerLines.push(doc.line(k).text);
            }
            const editPos = doc.line(Math.min(lineNum + 1, endLineNum)).from;
            decos.push(
              Decoration.replace({
                widget: new MermaidLiveWidget(innerLines.join('\n'), theme, editPos),
                block: true,
              }).range(blockFrom, blockTo)
            );
          } else {
            for (let k = lineNum; k <= endLineNum; k++) {
              decos.push(Decoration.line({ class: 'cm-lp-codeblock-line' }).range(doc.line(k).from));
            }
          }
        } else {
          for (let k = lineNum; k <= endLineNum; k++) {
            const cls =
              k === lineNum
                ? 'cm-lp-codeblock-line cm-lp-codeblock-start'
                : k === endLineNum
                  ? 'cm-lp-codeblock-line cm-lp-codeblock-end'
                  : 'cm-lp-codeblock-line';
            decos.push(Decoration.line({ class: cls }).range(doc.line(k).from));
          }
        }

        lineNum = endLineNum + 1;
        continue;
      }
    }

    // 1B. Block math $$ ... $$
    const trimmed = text.trim();
    if (trimmed.startsWith('$$')) {
      // Single-line $$ ... $$
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        skipLines.add(lineNum);
        if (!selectionTouchesRange(state, line.from, line.to)) {
          const latex = trimmed.slice(2, -2).trim();
          decos.push(
            Decoration.replace({
              widget: new BlockMathWidget(latex, line.from, line.from + 2),
              block: true,
            }).range(line.from, line.to)
          );
        }
        lineNum++;
        continue;
      }

      // Multi-line $$ ... $$
      let endLineNum = -1;
      for (let j = lineNum + 1; j <= lineCount; j++) {
        if (doc.line(j).text.trim().endsWith('$$')) {
          endLineNum = j;
          break;
        }
      }
      if (endLineNum > lineNum) {
        const endLine = doc.line(endLineNum);
        for (let k = lineNum; k <= endLineNum; k++) skipLines.add(k);

        if (!selectionTouchesRange(state, line.from, endLine.to)) {
          const parts: string[] = [];
          const firstRest = trimmed.slice(2).trim();
          if (firstRest) parts.push(firstRest);
          for (let k = lineNum + 1; k < endLineNum; k++) {
            parts.push(doc.line(k).text);
          }
          const lastText = endLine.text.trim();
          const lastRest = lastText.slice(0, lastText.lastIndexOf('$$')).trim();
          if (lastRest) parts.push(lastRest);

          const editPos = doc.line(Math.min(lineNum + 1, endLineNum)).from;
          decos.push(
            Decoration.replace({
              widget: new BlockMathWidget(parts.join('\n'), line.from, editPos),
              block: true,
            }).range(line.from, endLine.to)
          );
        } else {
          for (let k = lineNum; k <= endLineNum; k++) {
            decos.push(Decoration.line({ class: 'cm-lp-mathblock-editing' }).range(doc.line(k).from));
          }
        }
        lineNum = endLineNum + 1;
        continue;
      }
    }

    // 1C. Markdown Table block
    if (
      lineNum + 1 <= lineCount &&
      looksLikeTableRow(text) &&
      isTableSeparatorLine(doc.line(lineNum + 1).text)
    ) {
      let endLineNum = lineNum + 1;
      while (endLineNum + 1 <= lineCount && looksLikeTableRow(doc.line(endLineNum + 1).text)) {
        endLineNum++;
      }
      const endLine = doc.line(endLineNum);
      for (let k = lineNum; k <= endLineNum; k++) skipLines.add(k);

      if (!selectionTouchesRange(state, line.from, endLine.to)) {
        const tableLines: string[] = [];
        for (let k = lineNum; k <= endLineNum; k++) {
          tableLines.push(doc.line(k).text);
        }
        decos.push(
          Decoration.replace({
            widget: new TableLiveWidget(tableLines, line.from),
            block: true,
          }).range(line.from, endLine.to)
        );
      }
      lineNum = endLineNum + 1;
      continue;
    }

    lineNum++;
  }

  // Pass 2: Single-line formatting & inline live widgets
  for (let i = 1; i <= lineCount; i++) {
    if (skipLines.has(i)) continue;
    const line = doc.line(i);
    const text = line.text;
    if (!text) continue;

    const lineActive = selectionTouchesRange(state, line.from, line.to);

    // Horizontal rule
    if (!lineActive && /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(text)) {
      decos.push(
        Decoration.replace({
          widget: new HorizontalRuleWidget(),
        }).range(line.from, line.to)
      );
      continue;
    }

    // Headings
    const headingMatch = text.match(/^(#{1,6})(\s+)/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      decos.push(Decoration.line({ class: `cm-lp-heading cm-lp-h${level}` }).range(line.from));
      if (!lineActive) {
        decos.push(
          Decoration.replace({}).range(line.from, line.from + headingMatch[0].length)
        );
      }
    }

    // Blockquote
    const quoteMatch = text.match(/^(\s*)(>\s?)/);
    if (quoteMatch) {
      decos.push(Decoration.line({ class: 'cm-lp-blockquote-line' }).range(line.from));
      if (!lineActive) {
        const start = line.from + quoteMatch[1].length;
        decos.push(
          Decoration.replace({ widget: new BlockquoteBarWidget() }).range(
            start,
            start + quoteMatch[2].length
          )
        );
      }
    }

    // Task list checkbox (- [ ] or - [x])
    const taskMatch = text.match(/^(\s*[-*+]\s+)(\[([ xX])\])/);
    if (taskMatch) {
      const bracketFrom = line.from + taskMatch[1].length;
      const checked = taskMatch[3].toLowerCase() === 'x';
      if (checked) {
        decos.push(Decoration.line({ class: 'cm-lp-task-done' }).range(line.from));
      }
      if (!selectionTouchesRange(state, bracketFrom, bracketFrom + 3)) {
        decos.push(
          Decoration.replace({
            widget: new CheckboxLiveWidget(checked, bracketFrom),
          }).range(bracketFrom, bracketFrom + 3)
        );
      }
    }

    // Inline decorations: track replaced intervals on this line to guarantee zero overlap
    const occupied: Array<[number, number]> = [];
    const isFree = (a: number, b: number) =>
      occupied.every(([oa, ob]) => b <= oa || a >= ob);
    const claim = (a: number, b: number) => occupied.push([a, b]);

    // 2A. Inline Code `...` (claim first so math/bold inside backticks aren't rendered)
    const codeRegex = /`([^`\n]+)`/g;
    let m: RegExpExecArray | null;
    while ((m = codeRegex.exec(text)) !== null) {
      const from = line.from + m.index;
      const to = from + m[0].length;
      if (!isFree(from, to)) continue;
      claim(from, to);

      if (!selectionTouchesRange(state, from, to)) {
        decos.push(Decoration.replace({}).range(from, from + 1));
        decos.push(Decoration.mark({ class: 'cm-lp-inline-code' }).range(from + 1, to - 1));
        decos.push(Decoration.replace({}).range(to - 1, to));
      } else {
        decos.push(Decoration.mark({ class: 'cm-lp-inline-code-editing' }).range(from, to));
      }
    }

    // 2B. Inline KaTeX Math $...$
    const mathRegex = /(?<!\\)\$(?!\$)(?!\s)([^$\n]+?)(?<!\s)(?<!\\)\$(?!\d)/g;
    while ((m = mathRegex.exec(text)) !== null) {
      const from = line.from + m.index;
      const to = from + m[0].length;
      if (!isFree(from, to)) continue;
      claim(from, to);

      if (!selectionTouchesRange(state, from, to)) {
        decos.push(
          Decoration.replace({
            widget: new InlineMathWidget(m[1], from),
          }).range(from, to)
        );
      } else {
        decos.push(Decoration.mark({ class: 'cm-lp-inline-math-editing' }).range(from, to));
      }
    }

    // 2C. Bold **...**
    const boldRegex = /\*\*([^*\n]+?)\*\*/g;
    while ((m = boldRegex.exec(text)) !== null) {
      const from = line.from + m.index;
      const to = from + m[0].length;
      if (!isFree(from, to)) continue;
      claim(from, to);

      if (!lineActive) {
        decos.push(Decoration.replace({}).range(from, from + 2));
        decos.push(Decoration.mark({ class: 'cm-lp-bold' }).range(from + 2, to - 2));
        decos.push(Decoration.replace({}).range(to - 2, to));
      } else {
        decos.push(Decoration.mark({ class: 'cm-lp-bold' }).range(from + 2, to - 2));
      }
    }

    // 2D. Italic *...*
    const italicRegex = /(?<!\*)\*([^*\n]+?)\*(?!\*)/g;
    while ((m = italicRegex.exec(text)) !== null) {
      const from = line.from + m.index;
      const to = from + m[0].length;
      if (!isFree(from, to)) continue;
      claim(from, to);

      if (!lineActive) {
        decos.push(Decoration.replace({}).range(from, from + 1));
        decos.push(Decoration.mark({ class: 'cm-lp-italic' }).range(from + 1, to - 1));
        decos.push(Decoration.replace({}).range(to - 1, to));
      } else {
        decos.push(Decoration.mark({ class: 'cm-lp-italic' }).range(from + 1, to - 1));
      }
    }

    // 2E. Strikethrough ~~...~~
    const strikeRegex = /~~([^~\n]+?)~~/g;
    while ((m = strikeRegex.exec(text)) !== null) {
      const from = line.from + m.index;
      const to = from + m[0].length;
      if (!isFree(from, to)) continue;
      claim(from, to);

      if (!lineActive) {
        decos.push(Decoration.replace({}).range(from, from + 2));
        decos.push(Decoration.mark({ class: 'cm-lp-strike' }).range(from + 2, to - 2));
        decos.push(Decoration.replace({}).range(to - 2, to));
      }
    }

    // 2F. Links [text](url)
    const linkRegex = /\[([^\]\n]+)\]\(([^)\n]+)\)/g;
    while ((m = linkRegex.exec(text)) !== null) {
      const from = line.from + m.index;
      const to = from + m[0].length;
      const labelLen = m[1].length;
      if (!isFree(from, to)) continue;
      claim(from, to);

      if (!lineActive) {
        decos.push(Decoration.replace({}).range(from, from + 1));
        decos.push(
          Decoration.mark({ class: 'cm-lp-link', attributes: { title: m[2] } }).range(
            from + 1,
            from + 1 + labelLen
          )
        );
        decos.push(Decoration.replace({}).range(from + 1 + labelLen, to));
      }
    }
  }

  return Decoration.set(decos, true);
}

export function createLivePreviewExtension(theme: ThemeMode) {
  return StateField.define<DecorationSet>({
    create(state) {
      return buildLivePreviewDecorations(state, theme);
    },
    update(decos, tr) {
      if (tr.docChanged || tr.selection) {
        return buildLivePreviewDecorations(tr.state, theme);
      }
      return decos;
    },
    provide: (f) => EditorView.decorations.from(f),
  });
}
