import mermaid from 'mermaid';
import type { ThemeMode } from '../types';

let initializedTheme: ThemeMode | null = null;
let renderCounter = 0;
let renderQueue: Promise<void> = Promise.resolve();

const svgCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 120;

function ensureMermaidInitialized(theme: ThemeMode) {
  if (initializedTheme === theme) return;
  initializedTheme = theme;

  const isDark = theme === 'dark';

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'loose',
    suppressErrorRendering: true,
    theme: isDark ? 'dark' : 'default',
    fontFamily:
      '"JetBrains Mono", "Cascadia Code", "Segoe UI", "Microsoft YaHei", sans-serif',
    flowchart: {
      htmlLabels: true,
      curve: 'basis',
      padding: 14,
    },
    sequence: {
      diagramMarginX: 28,
      diagramMarginY: 16,
      actorMargin: 50,
      width: 150,
      height: 46,
      boxMargin: 10,
      mirrorActors: false,
      useMaxWidth: true,
    },
    gantt: {
      titleTopMargin: 20,
      barHeight: 24,
      barGap: 6,
      topPadding: 48,
      leftPadding: 90,
      gridLineStartPadding: 35,
      fontSize: 12,
      numberSectionStyles: 4,
      useMaxWidth: true,
    },
    themeVariables: isDark
      ? {
          background: '#11161f',
          primaryColor: '#1a2436',
          primaryTextColor: '#e6edf3',
          primaryBorderColor: '#58a6ff',
          lineColor: '#79c0ff',
          secondaryColor: '#16202e',
          tertiaryColor: '#1f2937',
          mainBkg: '#1a2436',
          nodeBorder: '#58a6ff',
          clusterBkg: '#131a24',
          clusterBorder: '#303b4f',
          titleColor: '#e6edf3',
          edgeLabelBackground: '#131a24',
          actorBkg: '#1a2436',
          actorBorder: '#58a6ff',
          actorTextColor: '#e6edf3',
          actorLineColor: '#48566d',
          signalColor: '#79c0ff',
          signalTextColor: '#e6edf3',
          labelBoxBkgColor: '#1a2436',
          labelBoxBorderColor: '#388bfd',
          labelTextColor: '#e6edf3',
          noteBkgColor: '#24291a',
          noteBorderColor: '#d29922',
          noteTextColor: '#f0e6c8',
          sectionBkgColor: '#141c28',
          altSectionBkgColor: '#182130',
          sectionBkgColor2: '#1a2436',
          taskBorderColor: '#58a6ff',
          taskBkgColor: '#1f4b82',
          taskTextColor: '#f0f6fc',
          taskTextOutsideColor: '#c9d1d9',
          activeTaskBorderColor: '#3fb950',
          activeTaskBkgColor: '#1f5a38',
          doneTaskBkgColor: '#2b3446',
          doneTaskBorderColor: '#6e7681',
          critBorderColor: '#f85149',
          critBkgColor: '#6e2124',
          todayLineColor: '#f0883e',
          gridColor: '#263042',
        }
      : {
          background: '#ffffff',
          primaryColor: '#eff6ff',
          primaryTextColor: '#1f2937',
          primaryBorderColor: '#2563eb',
          lineColor: '#3b82f6',
          secondaryColor: '#f3f4f6',
          tertiaryColor: '#f9fafb',
        },
  });
}

export function detectMermaidDiagramType(code: string): string {
  const firstLine = code
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !l.startsWith('%%'));

  if (!firstLine) return 'Mermaid';
  const lower = firstLine.toLowerCase();
  if (lower.startsWith('flowchart') || lower.startsWith('graph')) return '流程图 · Flowchart';
  if (lower.startsWith('sequencediagram')) return '时序图 · Sequence';
  if (lower.startsWith('gantt')) return '甘特图 · Gantt';
  if (lower.startsWith('classdiagram')) return '类图 · Class';
  if (lower.startsWith('statediagram')) return '状态图 · State';
  if (lower.startsWith('erdiagram')) return 'ER图 · Entity';
  if (lower.startsWith('pie')) return '饼图 · Pie';
  if (lower.startsWith('mindmap')) return '思维导图 · Mindmap';
  if (lower.startsWith('gitgraph')) return 'GitGraph';
  if (lower.startsWith('timeline')) return '时间线 · Timeline';
  if (lower.startsWith('xychart')) return 'XY 图表';
  return 'Mermaid 图表';
}

export interface MermaidRenderResult {
  svg: string;
  error?: string;
}

export function renderMermaidSvg(
  code: string,
  theme: ThemeMode
): Promise<MermaidRenderResult> {
  const trimmed = code.trim();
  if (!trimmed) {
    return Promise.resolve({ svg: '', error: '空的 Mermaid 代码块' });
  }

  const cacheKey = `${theme}::${trimmed}`;
  const cached = svgCache.get(cacheKey);
  if (cached) {
    return Promise.resolve({ svg: cached });
  }

  return new Promise((resolve) => {
    renderQueue = renderQueue.then(async () => {
      try {
        ensureMermaidInitialized(theme);
        const id = `mf-mermaid-${++renderCounter}-${Date.now().toString(36)}`;
        // Create offscreen container so Mermaid measures text correctly
        const container = document.createElement('div');
        container.style.position = 'fixed';
        container.style.left = '-99999px';
        container.style.top = '-99999px';
        container.style.width = '1200px';
        container.style.visibility = 'hidden';
        document.body.appendChild(container);

        try {
          const { svg } = await mermaid.render(id, trimmed, container);
          if (svgCache.size >= MAX_CACHE_ENTRIES) {
            const firstKey = svgCache.keys().next().value;
            if (firstKey) svgCache.delete(firstKey);
          }
          svgCache.set(cacheKey, svg);
          resolve({ svg });
        } finally {
          container.remove();
          // Clean up any stray mermaid error element
          const stray = document.getElementById(`d${id}`);
          if (stray) stray.remove();
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : typeof err === 'string'
              ? err
              : 'Mermaid 语法解析失败';
        resolve({ svg: '', error: message });
      }
    });
  });
}

export function clearMermaidCache() {
  svgCache.clear();
}
