import MarkdownIt from 'markdown-it';
import type StateInline from 'markdown-it/lib/rules_inline/state_inline.mjs';
import type StateBlock from 'markdown-it/lib/rules_block/state_block.mjs';
import hljs from 'highlight.js/lib/core';
import langBash from 'highlight.js/lib/languages/bash';
import langC from 'highlight.js/lib/languages/c';
import langCpp from 'highlight.js/lib/languages/cpp';
import langCsharp from 'highlight.js/lib/languages/csharp';
import langCss from 'highlight.js/lib/languages/css';
import langDiff from 'highlight.js/lib/languages/diff';
import langDockerfile from 'highlight.js/lib/languages/dockerfile';
import langGo from 'highlight.js/lib/languages/go';
import langIni from 'highlight.js/lib/languages/ini';
import langJava from 'highlight.js/lib/languages/java';
import langJavascript from 'highlight.js/lib/languages/javascript';
import langJson from 'highlight.js/lib/languages/json';
import langKotlin from 'highlight.js/lib/languages/kotlin';
import langLatex from 'highlight.js/lib/languages/latex';
import langMakefile from 'highlight.js/lib/languages/makefile';
import langMarkdown from 'highlight.js/lib/languages/markdown';
import langPhp from 'highlight.js/lib/languages/php';
import langPlaintext from 'highlight.js/lib/languages/plaintext';
import langPowershell from 'highlight.js/lib/languages/powershell';
import langPython from 'highlight.js/lib/languages/python';
import langRuby from 'highlight.js/lib/languages/ruby';
import langRust from 'highlight.js/lib/languages/rust';
import langScss from 'highlight.js/lib/languages/scss';
import langShell from 'highlight.js/lib/languages/shell';
import langSql from 'highlight.js/lib/languages/sql';
import langSwift from 'highlight.js/lib/languages/swift';
import langTypescript from 'highlight.js/lib/languages/typescript';
import langXml from 'highlight.js/lib/languages/xml';
import langYaml from 'highlight.js/lib/languages/yaml';
import katex from 'katex';
import type { TocHeading } from '../types';

hljs.registerLanguage('bash', langBash);
hljs.registerLanguage('sh', langBash);
hljs.registerLanguage('zsh', langBash);
hljs.registerLanguage('c', langC);
hljs.registerLanguage('cpp', langCpp);
hljs.registerLanguage('c++', langCpp);
hljs.registerLanguage('csharp', langCsharp);
hljs.registerLanguage('cs', langCsharp);
hljs.registerLanguage('css', langCss);
hljs.registerLanguage('diff', langDiff);
hljs.registerLanguage('dockerfile', langDockerfile);
hljs.registerLanguage('docker', langDockerfile);
hljs.registerLanguage('go', langGo);
hljs.registerLanguage('ini', langIni);
hljs.registerLanguage('toml', langIni);
hljs.registerLanguage('java', langJava);
hljs.registerLanguage('javascript', langJavascript);
hljs.registerLanguage('js', langJavascript);
hljs.registerLanguage('jsx', langJavascript);
hljs.registerLanguage('json', langJson);
hljs.registerLanguage('kotlin', langKotlin);
hljs.registerLanguage('kt', langKotlin);
hljs.registerLanguage('latex', langLatex);
hljs.registerLanguage('tex', langLatex);
hljs.registerLanguage('makefile', langMakefile);
hljs.registerLanguage('markdown', langMarkdown);
hljs.registerLanguage('md', langMarkdown);
hljs.registerLanguage('php', langPhp);
hljs.registerLanguage('plaintext', langPlaintext);
hljs.registerLanguage('text', langPlaintext);
hljs.registerLanguage('powershell', langPowershell);
hljs.registerLanguage('ps1', langPowershell);
hljs.registerLanguage('python', langPython);
hljs.registerLanguage('py', langPython);
hljs.registerLanguage('ruby', langRuby);
hljs.registerLanguage('rb', langRuby);
hljs.registerLanguage('rust', langRust);
hljs.registerLanguage('rs', langRust);
hljs.registerLanguage('scss', langScss);
hljs.registerLanguage('shell', langShell);
hljs.registerLanguage('sql', langSql);
hljs.registerLanguage('swift', langSwift);
hljs.registerLanguage('typescript', langTypescript);
hljs.registerLanguage('ts', langTypescript);
hljs.registerLanguage('tsx', langTypescript);
hljs.registerLanguage('xml', langXml);
hljs.registerLanguage('html', langXml);
hljs.registerLanguage('yaml', langYaml);
hljs.registerLanguage('yml', langYaml);

export interface MermaidBlockData {
  index: number;
  code: string;
  sourceLine: number;
}

export type RenderedChunk =
  | { type: 'html'; html: string }
  | { type: 'mermaid'; data: MermaidBlockData };

export interface ParsedMarkdownDocument {
  chunks: RenderedChunk[];
  toc: TocHeading[];
  fullHtmlForExport: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-') || 'section';
}

export function renderKatexSafe(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: true,
      output: 'html',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'LaTeX Error';
    return `<span class="mf-katex-error" title="${escapeHtml(msg)}">${escapeHtml(latex)}</span>`;
  }
}

// ======================== KaTeX Inline Plugin ========================
function isValidDollarDelim(state: StateInline, pos: number) {
  const max = state.posMax;
  const prevChar = pos > 0 ? state.src.charCodeAt(pos - 1) : -1;
  const nextChar = pos + 1 <= max ? state.src.charCodeAt(pos + 1) : -1;

  let canOpen = true;
  let canClose = true;

  if (
    prevChar === 0x20 /* space */ ||
    prevChar === 0x09 /* tab */ ||
    (nextChar >= 0x30 && nextChar <= 0x39) /* digit after closing $ */
  ) {
    canClose = false;
  }
  if (nextChar === 0x20 || nextChar === 0x09 || nextChar === 0x0a) {
    canOpen = false;
  }

  return { canOpen, canClose };
}

function mathInlineRule(state: StateInline, silent: boolean): boolean {
  const src = state.src;
  const pos = state.pos;

  // Support \( ... \)
  if (src.charCodeAt(pos) === 0x5c /* \ */ && src.charCodeAt(pos + 1) === 0x28 /* ( */) {
    let match = pos + 2;
    while (match < state.posMax) {
      if (src.charCodeAt(match) === 0x5c && src.charCodeAt(match + 1) === 0x29) {
        if (!silent) {
          const token = state.push('math_inline', 'math', 0);
          token.markup = '\\(';
          token.content = src.slice(pos + 2, match);
        }
        state.pos = match + 2;
        return true;
      }
      match++;
    }
    return false;
  }

  if (src.charCodeAt(pos) !== 0x24 /* $ */) return false;

  // Escaped \$
  if (pos > 0 && src.charCodeAt(pos - 1) === 0x5c) return false;

  // Inline display math $$ ... $$ inside a paragraph
  if (src.charCodeAt(pos + 1) === 0x24) {
    let end = pos + 2;
    while (end < state.posMax - 1) {
      if (src.charCodeAt(end) === 0x24 && src.charCodeAt(end + 1) === 0x24 && src.charCodeAt(end - 1) !== 0x5c) {
        const content = src.slice(pos + 2, end).trim();
        if (content.length > 0) {
          if (!silent) {
            const token = state.push('math_inline_block', 'math', 0);
            token.markup = '$$';
            token.content = content;
          }
          state.pos = end + 2;
          return true;
        }
      }
      end++;
    }
    return false;
  }

  const openDelim = isValidDollarDelim(state, pos);
  if (!openDelim.canOpen) {
    if (!silent) state.pending += '$';
    state.pos += 1;
    return true;
  }

  const start = pos + 1;
  let match = start;
  while ((match = src.indexOf('$', match)) !== -1) {
    if (match >= state.posMax) break;
    // Count preceding backslashes
    let backslashes = 0;
    let p = match - 1;
    while (p >= start && src.charCodeAt(p) === 0x5c) {
      backslashes++;
      p--;
    }
    if (backslashes % 2 === 1) {
      match++;
      continue;
    }
    const closeDelim = isValidDollarDelim(state, match);
    if (closeDelim.canClose) {
      const content = src.slice(start, match);
      if (content.trim().length > 0 && !content.includes('\n\n')) {
        if (!silent) {
          const token = state.push('math_inline', 'math', 0);
          token.markup = '$';
          token.content = content;
        }
        state.pos = match + 1;
        return true;
      }
    }
    match++;
  }

  if (!silent) state.pending += '$';
  state.pos += 1;
  return true;
}

// ======================== KaTeX Block Plugin ========================
function mathBlockRule(
  state: StateBlock,
  startLine: number,
  endLine: number,
  silent: boolean
): boolean {
  let pos = state.bMarks[startLine] + state.tShift[startLine];
  let max = state.eMarks[startLine];

  const firstTwo = state.src.slice(pos, pos + 2);
  let openTag = '';
  let closeTag = '';

  if (firstTwo === '$$') {
    openTag = '$$';
    closeTag = '$$';
  } else if (firstTwo === '\\[') {
    openTag = '\\[';
    closeTag = '\\]';
  } else {
    return false;
  }

  pos += 2;
  let firstLine = state.src.slice(pos, max);

  if (silent) return true;

  // Single-line block math: $$ ... $$
  if (firstLine.trim().endsWith(closeTag) && firstLine.trim().length >= closeTag.length) {
    const trimmed = firstLine.trim();
    const content = trimmed.slice(0, trimmed.length - closeTag.length).trim();
    const token = state.push('math_block', 'math', 0);
    token.block = true;
    token.content = content;
    token.map = [startLine, startLine + 1];
    token.markup = openTag;
    state.line = startLine + 1;
    return true;
  }

  let nextLine = startLine;
  let found = false;
  let lastLine = '';

  while (nextLine + 1 < endLine) {
    nextLine++;
    const linePos = state.bMarks[nextLine] + state.tShift[nextLine];
    const lineMax = state.eMarks[nextLine];

    if (linePos < lineMax && state.tShift[nextLine] < state.blkIndent) {
      break;
    }

    const lineText = state.src.slice(linePos, lineMax);
    if (lineText.trim().endsWith(closeTag)) {
      const idx = lineText.lastIndexOf(closeTag);
      lastLine = lineText.slice(0, idx);
      found = true;
      break;
    }
  }

  if (!found) return false;

  const middleLines = state.getLines(startLine + 1, nextLine, state.tShift[startLine], true);
  const fullContent = [firstLine, middleLines, lastLine]
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n');

  const token = state.push('math_block', 'math', 0);
  token.block = true;
  token.content = fullContent;
  token.map = [startLine, nextLine + 1];
  token.markup = openTag;
  state.line = nextLine + 1;
  return true;
}

// ======================== Markdown-it Instance Factory ========================
const MERMAID_SENTINEL_PREFIX = '<!--MF_MERMAID_SLOT:';
const MERMAID_SENTINEL_SUFFIX = '-->';

function createMarkdownEngine(
  mermaidBlocks: MermaidBlockData[],
  toc: TocHeading[],
  slugCounts: Map<string, number>
): MarkdownIt {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
    breaks: false,
  });

  // Register KaTeX rules
  md.inline.ruler.after('escape', 'math_inline', mathInlineRule);
  md.block.ruler.after('blockquote', 'math_block', mathBlockRule, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });

  md.renderer.rules.math_inline = (tokens, idx) => {
    return `<span class="mf-math-inline">${renderKatexSafe(tokens[idx].content, false)}</span>`;
  };

  md.renderer.rules.math_inline_block = (tokens, idx) => {
    return `<span class="mf-math-display-inline">${renderKatexSafe(tokens[idx].content, true)}</span>`;
  };

  md.renderer.rules.math_block = (tokens, idx) => {
    const token = tokens[idx];
    const lineAttr = token.map ? ` data-source-line="${token.map[0] + 1}"` : '';
    return `<div class="mf-math-block"${lineAttr}>${renderKatexSafe(token.content, true)}</div>\n`;
  };

  // Source-line mapping on block tokens + heading TOC extraction
  const lineTrackedRules = [
    'paragraph_open',
    'blockquote_open',
    'bullet_list_open',
    'ordered_list_open',
    'table_open',
    'hr',
  ] as const;

  for (const ruleName of lineTrackedRules) {
    const defaultRule =
      md.renderer.rules[ruleName] ||
      ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

    md.renderer.rules[ruleName] = (tokens, idx, options, env, self) => {
      const token = tokens[idx];
      if (token.map && token.map.length >= 1) {
        token.attrSet('data-source-line', String(token.map[0] + 1));
      }
      return defaultRule(tokens, idx, options, env, self);
    };
  }

  // Headings with unique IDs and TOC collection
  md.renderer.rules.heading_open = (tokens, idx, options, _env, self) => {
    const token = tokens[idx];
    const inlineToken = tokens[idx + 1];
    const rawText = inlineToken ? inlineToken.content : '';
    const level = Number(token.tag.slice(1)) || 1;
    const line = token.map ? token.map[0] + 1 : 1;

    const baseSlug = slugifyHeading(rawText);
    const count = slugCounts.get(baseSlug) || 0;
    slugCounts.set(baseSlug, count + 1);
    const finalId = count === 0 ? baseSlug : `${baseSlug}-${count}`;

    toc.push({
      id: finalId,
      level,
      text: rawText.replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1'),
      line,
    });

    token.attrSet('id', finalId);
    token.attrSet('data-source-line', String(line));
    return self.renderToken(tokens, idx, options);
  };

  // Task list interactive checkboxes
  md.core.ruler.after('inline', 'mf_task_lists', (state) => {
    const tokens = state.tokens;
    for (let i = 2; i < tokens.length; i++) {
      if (
        tokens[i].type === 'inline' &&
        tokens[i - 1].type === 'paragraph_open' &&
        tokens[i - 2].type === 'list_item_open'
      ) {
        const inlineToken = tokens[i];
        const firstChild = inlineToken.children?.[0];
        if (firstChild && firstChild.type === 'text') {
          const match = firstChild.content.match(/^\[([ xX])\]\s+/);
          if (match) {
            const checked = match[1].toLowerCase() === 'x';
            const itemMap = tokens[i - 2].map;
            const line = itemMap ? itemMap[0] + 1 : 1;
            firstChild.content = firstChild.content.slice(match[0].length);

            const checkboxToken = new state.Token('html_inline', '', 0);
            checkboxToken.content = `<input type="checkbox" class="mf-task-checkbox" data-task-line="${line}" ${checked ? 'checked' : ''} />`;
            if (inlineToken.children) {
              inlineToken.children.unshift(checkboxToken);
            }

            tokens[i - 2].attrJoin('class', 'mf-task-item');
            if (checked) {
              tokens[i - 2].attrJoin('class', 'mf-task-done');
            }
          }
        }
      }
    }
  });

  // External links open safely
  const defaultLinkOpen =
    md.renderer.rules.link_open ||
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const href = tokens[idx].attrGet('href') || '';
    if (href.startsWith('http://') || href.startsWith('https://')) {
      tokens[idx].attrSet('target', '_blank');
      tokens[idx].attrSet('rel', 'noopener noreferrer');
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  // Custom fenced code block renderer (Mermaid + Syntax Highlighting + Copy header)
  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const info = (token.info || '').trim();
    const lang = info.split(/\s+/)[0].toLowerCase();
    const code = token.content;
    const sourceLine = token.map ? token.map[0] + 1 : 1;

    if (lang === 'mermaid') {
      const blockIdx = mermaidBlocks.length;
      mermaidBlocks.push({
        index: blockIdx,
        code,
        sourceLine,
      });
      return `\n${MERMAID_SENTINEL_PREFIX}${blockIdx}${MERMAID_SENTINEL_SUFFIX}\n`;
    }

    // Highlight code with highlight.js
    let highlighted = '';
    const displayLang = lang || 'text';
    if (lang && hljs.getLanguage(lang)) {
      try {
        highlighted = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
      } catch {
        highlighted = escapeHtml(code);
      }
    } else {
      highlighted = escapeHtml(code);
    }

    const encodedCode = encodeURIComponent(code);
    return `
<div class="mf-code-block" data-source-line="${sourceLine}">
  <div class="mf-code-header">
    <span class="mf-code-lang">${escapeHtml(displayLang)}</span>
    <button type="button" class="mf-copy-code-btn" data-copy-code="${encodedCode}">复制代码</button>
  </div>
  <pre class="hljs"><code class="language-${escapeHtml(displayLang)}">${highlighted}</code></pre>
</div>\n`;
  };

  return md;
}

export function parseMarkdownDocument(markdown: string): ParsedMarkdownDocument {
  const mermaidBlocks: MermaidBlockData[] = [];
  const toc: TocHeading[] = [];
  const slugCounts = new Map<string, number>();

  const md = createMarkdownEngine(mermaidBlocks, toc, slugCounts);
  const rawHtml = md.render(markdown || '');

  const chunks: RenderedChunk[] = [];
  const regex = /<!--MF_MERMAID_SLOT:(\d+)-->/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(rawHtml)) !== null) {
    if (match.index > lastIndex) {
      chunks.push({ type: 'html', html: rawHtml.slice(lastIndex, match.index) });
    }
    const blockIdx = Number(match[1]);
    const block = mermaidBlocks[blockIdx];
    if (block) {
      chunks.push({ type: 'mermaid', data: block });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < rawHtml.length) {
    chunks.push({ type: 'html', html: rawHtml.slice(lastIndex) });
  }

  return {
    chunks,
    toc,
    fullHtmlForExport: rawHtml,
  };
}

export function extractTocQuick(markdown: string): TocHeading[] {
  const lines = markdown.split('\n');
  const toc: TocHeading[] = [];
  const slugCounts = new Map<string, number>();
  let inFence = false;
  let fenceChar = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceChar = fenceMatch[1][0];
      } else if (fenceMatch[1][0] === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (inFence) continue;

    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const rawText = headingMatch[2].trim();
      const baseSlug = slugifyHeading(rawText);
      const count = slugCounts.get(baseSlug) || 0;
      slugCounts.set(baseSlug, count + 1);
      const finalId = count === 0 ? baseSlug : `${baseSlug}-${count}`;
      toc.push({
        id: finalId,
        level,
        text: rawText.replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1'),
        line: i + 1,
      });
    }
  }
  return toc;
}
