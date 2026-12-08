# MarkForge — 极客风 Markdown 桌面阅读器与编辑器

基于 **Electron + React + TypeScript + CodeMirror 6 + Markdown-it + Mermaid + KaTeX** 构建的桌面端 Markdown 技术文档工作台。

## 核心功能

1. **内置编辑器（就地编辑 + 分屏编辑）**
   - **纯阅读模式 (`Alt+1`)**：高对比度暗色/浅色主题、代码语法高亮与一键复制、可点击任务复选框、双击段落直接跳入就地编辑。
   - **就地编辑模式 (`Alt+2`)**：类似 Obsidian Live Preview 的实时渲染体验——光标离开的行自动渲染标题、表格、任务复选框、KaTeX 数学公式与 Mermaid 图表；点击或光标移入即可原地编辑 Markdown 源码。
   - **分屏编辑模式 (`Alt+3`)**：左侧 CodeMirror 6 源码编辑器（行号、代码折叠、括号补全、搜索高亮），右侧实时渲染预览，支持拖动分屏比例（双击重置 50/50）与双向行映射同步滚动。

2. **历史版本与差异对比 (`Alt+4`)**
   - 按 `Ctrl+S` 保存时自动写入持久化历史快照（存储于 Electron `userData` 目录，重启不丢失）。
   - 支持手动命名快照（`Ctrl+Shift+H`）、置顶/星标、删除与一键回滚（恢复前自动备份当前内容）。
   - 支持 **分栏对比 (Side-by-Side)**、**行内合并 (Unified)** 与 **渲染对比 (Rendered Diff)**，内置词级/字符级高亮、差异块上下跳转与未变更行折叠。

3. **Mermaid 交互图表**
   - 完整支持 **流程图 (Flowchart)**、**时序图 (Sequence)**、**甘特图 (Gantt)** 以及状态图、类图、ER 图、思维导图等。
   - 每个图表自带独立工具栏：放大/缩小/重置、拖拽平移、全屏灯箱预览、查看源码、复制 SVG 与导出 `.svg` 文件。
   - 工具栏与命令面板内置流程图/时序图/甘特图快捷模板。

4. **KaTeX 数学公式渲染**
   - 完整离线字库打包，无需联网即可流畅渲染。
   - 支持行内公式 `$...$` / `\(...\)` 与块级公式 `$$...$$` / `\[...\]`，支持 `aligned`、矩阵、分段函数等复杂 LaTeX 语法。

## 常用快捷键

| 快捷键 | 功能 |
| :--- | :--- |
| `Alt+1` / `Alt+2` / `Alt+3` / `Alt+4` | 切换 阅读 / 就地编辑 / 分屏编辑 / 历史对比 |
| `Ctrl+K` / `Ctrl+Shift+P` | 打开命令面板 |
| `Ctrl+O` / `Ctrl+Shift+O` | 打开本地文件 / 打开工作区目录 |
| `Ctrl+N` | 新建文档 |
| `Ctrl+S` / `Ctrl+Shift+S` | 保存（并自动记录快照）/ 另存为 |
| `Ctrl+Shift+H` | 创建命名历史快照 |
| `Ctrl+\` | 折叠/展开左侧边栏 |

## 启动与打包命令

```powershell
# 开发模式（Vite 热更新 + Electron 窗口）
npm run dev

# 构建并以生产模式启动桌面应用
npm run start

# 打包为 Windows 免安装目录（release/win-unpacked）
npm run pack:win

# 打包为 Windows 便携版 + 安装版 .exe（release/）
npm run dist:win
```

## v1.1.0 体积精简与系统关联更新
- **体积精简**：剔除误打包进 `app.asar` 的冗余前端 `node_modules`（`app.asar` 从 ~170 MB 降至 ~5 MB）、裁切非中英 Chromium 多语言包（节省 ~39 MB）与 `LICENSES.chromium.html`（节省 ~8.8 MB），并精简 `highlight.js` 语言集、CodeMirror 语言分包及 KaTeX 重复字体（仅保留 Chromium 原生 `.woff2`），启用最高压缩率打包。
- **直接打开外部 Markdown 文档**：支持 Windows 右键「打开方式」、双击关联 `.md` 文件、将文件拖至 `.exe` 图标及命令行参数直开文档；启用单实例锁（Single Instance Lock），已打开软件时再次双击其他 `.md` 会直接在当前窗口新增标签页并前置聚焦。

