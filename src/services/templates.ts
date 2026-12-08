export interface SnippetTemplate {
  id: string;
  label: string;
  category: 'mermaid' | 'math' | 'markdown';
  description: string;
  snippet: string;
}

export const SNIPPET_TEMPLATES: SnippetTemplate[] = [
  {
    id: 'mermaid-flowchart',
    label: 'Mermaid 流程图 (Flowchart)',
    category: 'mermaid',
    description: '插入标准自顶向下流程图',
    snippet: `\`\`\`mermaid
flowchart TD
    Start([开始]) --> Check{条件判断?}
    Check -->|是| ProcessA[执行核心流程 A]
    Check -->|否| ProcessB[执行降级流程 B]
    ProcessA --> Done([完成])
    ProcessB --> Done
\`\`\`\n`,
  },
  {
    id: 'mermaid-sequence',
    label: 'Mermaid 时序图 (Sequence)',
    category: 'mermaid',
    description: '插入带编号的消息交互时序图',
    snippet: `\`\`\`mermaid
sequenceDiagram
    autonumber
    participant Client as 客户端
    participant API as 网关服务
    participant DB as 数据库

    Client->>API: POST /api/documents
    API->>DB: INSERT snapshot
    DB-->>API: 201 Created
    API-->>Client: 返回版本 ID
\`\`\`\n`,
  },
  {
    id: 'mermaid-gantt',
    label: 'Mermaid 甘特图 (Gantt)',
    category: 'mermaid',
    description: '插入项目排期甘特图',
    snippet: `\`\`\`mermaid
gantt
    title 项目迭代排期计划
    dateFormat YYYY-MM-DD
    axisFormat %m-%d
    section 设计阶段
    需求评审与原型      :done,    d1, 2026-12-01, 2d
    技术架构设计        :active,  d2, after d1, 3d
    section 开发与测试
    核心模块开发        :         dev1, after d2, 5d
    集成测试与发布      :         qa1,  after dev1, 2d
\`\`\`\n`,
  },
  {
    id: 'mermaid-state',
    label: 'Mermaid 状态图 (State)',
    category: 'mermaid',
    description: '插入有限状态机流转图',
    snippet: `\`\`\`mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Reviewing : 提交评审
    Reviewing --> Draft : 退回修改
    Reviewing --> Published : 审核通过
    Published --> [*]
\`\`\`\n`,
  },
  {
    id: 'math-block',
    label: 'KaTeX 块级公式 ($$)',
    category: 'math',
    description: '插入独立居中 LaTeX 数学公式',
    snippet: `$$
f(x) = \\int_{-\\infty}^{\\infty} \\hat{f}(\\xi)\\, e^{2\\pi i x \\xi}\\, d\\xi
$$\n`,
  },
  {
    id: 'math-aligned',
    label: 'KaTeX 多行对齐公式 (aligned)',
    category: 'math',
    description: '插入按等号对齐的多行推导公式',
    snippet: `$$
\\begin{aligned}
L(\\theta) &= -\\frac{1}{N} \\sum_{i=1}^{N} \\log p_\\theta(y_i \\mid x_i) \\\\
\\theta_{t+1} &= \\theta_t - \\eta \\nabla_\\theta L(\\theta_t)
\\end{aligned}
$$\n`,
  },
  {
    id: 'math-matrix',
    label: 'KaTeX 矩阵与分段函数',
    category: 'math',
    description: '插入 pmatrix 矩阵模板',
    snippet: `$$
\\mathbf{M} = \\begin{pmatrix}
a_{11} & a_{12} & a_{13} \\\\
a_{21} & a_{22} & a_{23} \\\\
a_{31} & a_{32} & a_{33}
\\end{pmatrix}
$$\n`,
  },
  {
    id: 'md-table',
    label: 'Markdown 表格 (GFM)',
    category: 'markdown',
    description: '插入 3 列表格',
    snippet: `| 字段 | 类型 | 说明 |
| :--- | :---: | :--- |
| \`id\` | \`string\` | 唯一标识 |
| \`status\` | \`boolean\` | 启用状态 |\n`,
  },
];
