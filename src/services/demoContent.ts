import type { DocumentSnapshot } from '../types';

export const BUILTIN_DOC_KEY = 'builtin://markforge-welcome.md';

const VERSION_1 = `# MarkForge — 极客风 Markdown 桌面阅读器

> **v1.0 草稿**：轻量、离线优先、开发者友好的 Markdown 写作与技术文档阅读工作台。

## 核心能力清单

- [x] 纯阅读视图与高对比度暗色主题
- [x] CodeMirror 6 内置编辑器（就地编辑 + 分屏编辑）
- [ ] Mermaid 图表支持（流程图 / 时序图 / 甘特图）
- [ ] KaTeX 数学公式渲染（行内与块级 LaTeX）
- [ ] 本地历史版本快照与差异对比

## 系统数据流（流程图）

\`\`\`mermaid
flowchart TD
    A[本地 .md 文件] --> B[Electron IPC 桥接]
    B --> C[Markdown-it 解析器]
    C --> D[预览视图]
\`\`\`

## 性能目标

解析延迟控制在 $t < 15\\text{ms}$，文档渲染复杂度保持在 $\\mathcal{O}(n)$。
`;

const VERSION_2 = `# MarkForge — 极客风 Markdown 桌面阅读器

> **v1.5 架构迭代**：新增就地实时预览（Live Preview）、分屏同步滚动、Mermaid 流程图与时序图、KaTeX 高级公式排版。

## 核心能力清单

- [x] 纯阅读视图与 VS Code / Obsidian 风格工作区
- [x] 内置编辑器：支持 **就地编辑 (Live Preview)** 与 **分屏同步滚动**
- [x] Mermaid 图表支持：流程图、时序图（甘特图待补充）
- [x] KaTeX 数学公式渲染：完整离线字库，支持行内 \`$...$\` 与块级 \`$$...$$\`
- [ ] 本地历史版本快照与 Side-by-Side / Unified 差异对比

## 1. 渲染管线架构（Mermaid 流程图）

\`\`\`mermaid
flowchart TD
    A[本地 Markdown 文件 / 拖拽导入] --> B{编辑模式选择}
    B -->|纯阅读| C[Markdown-it + Highlight.js]
    B -->|就地编辑| D[CodeMirror 6 Live Preview]
    B -->|分屏编辑| E[源码面板 + 同步滚动预览]
    C --> F[KaTeX 数学公式引擎]
    E --> F
    F --> G[Mermaid SVG 交互画布]
    G --> H[(本地磁盘快照历史)]
\`\`\`

## 2. 保存与版本快照协议（Mermaid 时序图）

\`\`\`mermaid
sequenceDiagram
    autonumber
    actor User as 开发者
    participant Editor as CodeMirror 6
    participant IPC as Electron IPC
    participant Disk as 本地磁盘 / History

    User->>Editor: 按下 Ctrl+S 保存文档
    Editor->>IPC: writeFile(filePath, content)
    IPC->>Disk: 写入 .md 源文件
    Disk-->>IPC: 返回 mtimeMs
    IPC->>Disk: 追加 SHA-256 索引历史快照
    Disk-->>Editor: 更新版本时间线 (+新增 / -删除)
\`\`\`

## 3. 数学公式渲染（KaTeX / LaTeX）

行内公式示例：质能方程 $E = mc^2$，时间复杂度 $\\mathcal{O}(n \\log n)$，欧拉恒等式 $e^{i\\pi} + 1 = 0$。

连续傅里叶变换定义：

$$
\\hat{f}(\\xi) = \\int_{-\\infty}^{\\infty} f(x)\\, e^{-2\\pi i x \\xi}\\, dx
$$
`;

export const DEMO_DOCUMENT_CONTENT = `# MarkForge — 极客风 Markdown 桌面阅读器

> **专为工程师打造的 Markdown 阅读与写作工作台**：集成 **就地编辑 (Live Preview)**、**分屏同步编辑**、**本地历史版本与 Diff 差异对比**、**Mermaid 交互式图表** 与 **KaTeX 离线数学公式渲染**。

---

## 核心特性总览

| 功能模块 | 实现方案 | 快捷键 / 操作 | 状态 |
| :--- | :--- | :--- | :---: |
| **纯阅读模式** | Markdown-it + Highlight.js + 目录大纲 | \`Alt+1\` | ✅ 就绪 |
| **就地编辑模式** | CodeMirror 6 Obsidian 风格所见即所得 | \`Alt+2\` | ✅ 就绪 |
| **分屏编辑模式** | 左源码 + 右渲染 + 双向同步滚动 | \`Alt+3\` | ✅ 就绪 |
| **历史版本与对比** | 磁盘持久化快照 + 分栏 / 行内词级 Diff | \`Alt+4\` / \`Ctrl+Shift+S\` | ✅ 就绪 |
| **Mermaid 图表** | 流程图 / 时序图 / 甘特图 + 缩放全屏导出 | 悬停图表右上角 | ✅ 就绪 |
| **KaTeX 数学公式** | 离线本地字体 + 行内/块级 LaTeX 容错渲染 | \`$\` / \`$$\` | ✅ 就绪 |

- [x] 支持 \`Ctrl+O\` 打开本地文档、\`Ctrl+Shift+O\` 打开工作目录或直接拖拽 \`.md\` 文件进窗口
- [x] 点击左侧 **时钟图标（历史版本）** 或按 \`Alt+4\` 即可体验预置的 3 个历史版本差异对比
- [x] 按 \`Ctrl+K\` 唤起 **命令面板**，快速插入 Mermaid 模板、LaTeX 公式或切换视图

---

## 1. Mermaid 图表（支持缩放、平移、全屏与 SVG 导出）

### 1.1 系统架构流程图 (Flowchart)

\`\`\`mermaid
flowchart TD
    A[本地 .md 文件 / 目录树] --> B{MarkForge 工作区}
    B -->|Alt+1 阅读| C[高密度极客阅读视图]
    B -->|Alt+2 就地| D[CodeMirror 6 Live Preview]
    B -->|Alt+3 分屏| E[源码编辑 + 行映射同步预览]
    B -->|Alt+4 对比| F[Side-by-Side / Unified Diff]
    C --> G[KaTeX 离线公式渲染]
    D --> G
    E --> G
    G --> H[Mermaid 交互图表引擎]
    E -->|Ctrl+S 自动快照| I[(UserData 历史版本库)]
    I --> F
\`\`\`

### 1.2 快照持久化交互（Sequence Diagram 时序图）

\`\`\`mermaid
sequenceDiagram
    autonumber
    actor Dev as 开发者
    participant UI as MarkForge 编辑器
    participant Main as Electron 主进程
    participant Store as 本地文件系统 & History

    Dev->>UI: 编辑文档并按下 Ctrl+S
    UI->>Main: ipcRenderer.invoke('fs:write-file')
    Main->>Store: 原子写入目标 .md 文件
    Store-->>Main: 返回最新 mtime
    Main->>Store: 计算变更行数并写入历史快照 JSON
    Store-->>UI: 刷新版本时间线 (+Δ / -Δ)
    Note over UI,Store: 恢复任意历史版本前会自动备份当前草稿
\`\`\`

### 1.3 版本研发里程碑（Gantt 甘特图）

\`\`\`mermaid
gantt
    title MarkForge v1.0 核心模块研发排期
    dateFormat YYYY-MM-DD
    axisFormat %m-%d
    section 基础架构
    Electron 窗口与 IPC 桥接    :done,    arch1, 2026-11-20, 3d
    本地文件系统与工作区树      :done,    arch2, after arch1, 2d
    section 渲染与编辑引擎
    Markdown + KaTeX 离线管线   :done,    eng1,  2026-11-24, 3d
    Mermaid 交互画布与导出      :done,    eng2,  after eng1, 2d
    CodeMirror 6 就地/分屏编辑  :active,  eng3,  2026-11-28, 4d
    section 版本控制与发布
    历史快照与词级 Diff 对比    :done,    ver1,  2026-12-01, 3d
    Windows 安装包打包与验收    :         ver2,  after ver1, 2d
\`\`\`

---

## 2. KaTeX 数学公式渲染（完整 LaTeX 支持）

### 2.1 行内公式 (Inline LaTeX)

经典物理与算法公式：质能等价 $E = mc^2$，欧拉恒等式 $e^{i\\pi} + 1 = 0$，麦克斯韦电磁感应定律 $\\nabla \\times \\mathbf{E} = -\\frac{\\partial \\mathbf{B}}{\\partial t}$，快速排序平均时间复杂度 $\\mathcal{O}(n \\log n)$。

### 2.2 块级公式 (Display LaTeX)

**连续傅里叶变换与逆变换**：

$$
\\hat{f}(\\xi) = \\int_{-\\infty}^{\\infty} f(x)\\, e^{-2\\pi i x \\xi}\\, dx, \\qquad
f(x) = \\int_{-\\infty}^{\\infty} \\hat{f}(\\xi)\\, e^{2\\pi i x \\xi}\\, d\\xi
$$

**Transformer Scaled Dot-Product Attention 与多行对齐矩阵**：

$$
\\begin{aligned}
\\text{Attention}(Q, K, V) &= \\operatorname{softmax}\\!\\left(\\frac{Q K^{\\top}}{\\sqrt{d_k}}\\right) V \\\\
\\mathbf{A} &= \\begin{pmatrix}
\\lambda_1 & 0 & \\cdots & 0 \\\\
0 & \\lambda_2 & \\cdots & 0 \\\\
\\vdots & \\vdots & \\ddots & \\vdots \\\\
0 & 0 & \\cdots & \\lambda_n
\\end{pmatrix}, \\quad
\\operatorname{GELU}(x) = x \\cdot \\Phi(x) = \\begin{cases}
\\approx x, & x \\gg 0 \\\\
0, & x = 0 \\\\
\\approx 0, & x \\ll 0
\\end{cases}
\\end{aligned}
$$

---

## 3. 代码语法高亮示例

\`\`\`typescript
interface DiffStats {
  added: number;
  removed: number;
  hunks: number;
}

export function computeLineSummary(prev: string, next: string): DiffStats {
  const prevLines = prev.split('\\n');
  const nextLines = next.split('\\n');
  const added = Math.max(0, nextLines.length - prevLines.length);
  const removed = Math.max(0, prevLines.length - nextLines.length);
  return { added, removed, hunks: added + removed > 0 ? 1 : 0 };
}
\`\`\`

> 💡 **快速上手提示**：
> 1. 点击顶部模式栏切换到 **就地编辑**（光标离开某行时自动渲染公式、图表与排版，移入即可原地修改源码）。
> 2. 切换到 **分屏编辑**，拖动中间分割线，体验左右精准同步滚动。
> 3. 点击左侧 **版本历史** 或顶部 **历史对比**，查看本指南从 \`v1.0 草稿\` → \`v1.5 架构迭代\` → \`v2.0 完整演示\` 的逐行与词级差异！
`;

export function createInitialDemoSnapshots(): DocumentSnapshot[] {
  const now = Date.now();
  return [
    {
      id: 'demo-v3',
      timestamp: now - 1000 * 60 * 5,
      label: 'v2.0 完整版：新增甘特图、矩阵公式与快捷键说明',
      type: 'manual',
      content: DEMO_DOCUMENT_CONTENT,
      charCount: DEMO_DOCUMENT_CONTENT.length,
      lineCount: DEMO_DOCUMENT_CONTENT.split('\n').length,
      addedLines: 86,
      removedLines: 14,
      pinned: true,
    },
    {
      id: 'demo-v2',
      timestamp: now - 1000 * 60 * 48,
      label: 'v1.5 架构迭代：补充时序图与傅里叶变换公式',
      type: 'manual',
      content: VERSION_2,
      charCount: VERSION_2.length,
      lineCount: VERSION_2.split('\n').length,
      addedLines: 44,
      removedLines: 9,
      pinned: false,
    },
    {
      id: 'demo-v1',
      timestamp: now - 1000 * 60 * 145,
      label: 'v1.0 初始草稿',
      type: 'initial',
      content: VERSION_1,
      charCount: VERSION_1.length,
      lineCount: VERSION_1.split('\n').length,
      addedLines: VERSION_1.split('\n').length,
      removedLines: 0,
      pinned: false,
    },
  ];
}
