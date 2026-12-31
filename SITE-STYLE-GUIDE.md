# Kubernetes 容器云原生实战课程 · 全站样式与排版规范（Site Style Guide · v3.1）

> 本规范固化本仓库在线课程站点（MkDocs Material + GitHub Pages）的 **Kubernetes 官方文档（`https://kubernetes.io/docs/home/`，Docsy / Bootstrap 5）工程文档视觉体系** 与 **全站 Markdown 硬性排版标准**。
>
> - **独立样式源文件（Single Source of Truth）**：[`assets/extra.css`](assets/extra.css)（由 `scripts/build_docs.py` 构建时自动同步至 `docs/assets/extra.css`，**改样式请直接编辑 `assets/extra.css`**，不要修改生成目录 `docs/` 或 `site/`）。
> - **配套规范**：教材内容规范见 [`textbook/TEXTBOOK-STYLE-GUIDE.md`](textbook/TEXTBOOK-STYLE-GUIDE.md)，实验手册规范见 [`manual/STYLE-GUIDE.md`](manual/STYLE-GUIDE.md)，Mermaid 绘图规范见 [`textbook/mermaid_specification.md`](textbook/mermaid_specification.md)。

---

## 1. 设计原则与视觉基准（对标 `kubernetes.io/docs/`）

1. **克制专业、工程优先**：摒弃重阴影、花哨渐变和四边高亮彩框，把视觉注意力留给正文、代码、命令输出和架构图。
2. **一源多出三端兼容**：所有源文档同时服务于 **MkDocs Material 在线站**、**GitHub 原生渲染** 与 **`scripts/export_standard_md.py` 飞书/离线合集**，不引入无法自动降级的自定义 HTML 组件。
3. **浅色 / 深色双模等质**：所有视觉 Token 均在 `assets/extra.css` 的 `:root`（`default` 浅色）与 `[data-md-color-scheme="slate"]`（深色）成对维护。

---

## 2. CSS 设计 Token 速查（定义于 `assets/extra.css`）

### 2.1 色彩系统

| 语义角色 | 浅色模式（`default`） | 深色模式（`slate`） | CSS 变量 | 用途说明 |
| :--- | :---: | :---: | :--- | :--- |
| **Kubernetes 品牌蓝** | `#326ce5` | `#58a6ff` | `--k8s-primary` | 品牌 Logo、链接、主按钮、激活态底线、蓝色 Callout 左条 |
| **品牌蓝 Hover** | `#2b5cc3` | `#79b8ff` | `--k8s-primary-hover` | 链接与主按钮悬停态 |
| **工程深炭灰顶栏** | `#1f2630` | `#0d1117` | `--k8s-header-bg` | 顶部导航栏 `.md-header` 与标签栏 `.md-tabs` |
| **正文画布背景** | `#ffffff` | `#0f1419` | `--k8s-surface` | 页面主背景与卡片背景 |
| **辅助表面背景** | `#f8f9fa` | `#161b22` | `--k8s-surface-alt` | 表头、代码块、章节信息条、课件工具栏底色 |
| **主边框 / 弱分割线** | `#dee2e6` / `#e9ecef` | `#2d3748` / `#21262d` | `--k8s-border` / `--k8s-border-subtle` | 表格线、Callout 细框、`h2` 极淡底边 |
| **主文字 / 次级文字** | `#212529` / `#495057` | `#e6edf3` / `#9fb0c3` | `--k8s-text` / `--k8s-text-secondary` | 正文、标题、引用与侧栏 TOC 文字 |
| **行内代码底 / 字** | `#f1f5f9` / `#1e293b` | `#1e293b` / `#e2e8f0` | `--k8s-code-inline-bg` / `-fg` | 行内反引号词元，防短中文路径断字 |

### 2.2 排版标尺与布局尺寸

| 元素 | 样式约定 | 关键说明 |
| :--- | :--- | :--- |
| **全站内容最大宽** | `.md-grid { max-width: 68rem; }` | 释放桌面端阅读宽度，减少标题与表格折行 |
| **正文字体栈** | `"Open Sans", "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif` | 对齐 K8s 官方无衬线体系并兼顾中文显示 |
| **等宽代码字体** | `"JetBrains Mono", "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace` | 清晰区分 `0/O`、`1/l/I` |
| **正文字号 / 行高** | `0.81rem`（约 `16px`） / `1.72` | 兼顾长篇原理与中文阅读呼吸感 |
| **标题层级** | `h1: 1.85rem (700)` / `h2: 1.38rem (650)` / `h3: 1.12rem (600)` / `h4: 0.98rem (600)` | 仅 `h2` 保留 `1px` 极淡底边，`h1` 无多余底线 |
| **顶栏滚动防叠字** | `.md-header__topic` `visibility` + `opacity` 错峰切换 | 修复 Material 滚过 H1 时站点名与页名叠字 |
| **返回顶部 & TOC** | `.md-top` 固定右下角胶囊 + `.md-sidebar--secondary .md-sidebar__scrollwrap { padding-bottom: 3.5rem; }` | 不遮挡正文、代码块及长 TOC 末项 |

### 2.3 核心组件视觉规范

- **Docsy 轻噪 Callout（`.admonition` / `details`）**：
  - 结构：`1px solid var(--k8s-border-subtle)` 细边框 + **左侧 `4px` 实色强调条** + `6px` 圆角 + 无阴影 + **透明标题栏**（避免含 30–50 个提示框的长实验手册产生视觉噪音）。
  - 语义映射：
    - `note` / `info` / `abstract` → 蓝 `#326ce5`（浅底 `#f2f7fd`）
    - `tip` / `success` → 绿 `#198754`（浅底 `#f2faf6`）
    - `warning` / `caution` → 琥珀 `#e08e0b`（浅底 `#fffaf0`）
    - `failure` / `danger` → 红 `#dc3545`（浅底 `#fdf4f3`）
  - 标题内行内代码（`.admonition-title code` / `summary code`）使用半透明白底 + 细边框，确保在浅色/琥珀/深色底上均具备高对比度。
- **全宽极简水平线表格**：
  - 桌面端强制 `.md-typeset__table` 与 `table:not([class])` `width: 100%` 齐宽；无竖线、无厚外框阴影，采用 `2px` 表头底线 + `1px` 水平行线 + 极淡斑马纹 + 柔和 hover；
  - 提升表头 `th code` 背景与边框对比度；
  - 移动端（`max-width: 767px`）在 `.md-typeset__scrollwrap` 内设置 `min-width: 30rem` 与表头 `white-space: nowrap`，防止窄屏把短中文列挤成竖排。
- **代码块与行内代码**：
  - 行内代码 `border-radius: 0.3rem`、`word-break: normal; overflow-wrap: break-word;`，避免短中文路径（如 `` `合集/` ``）被拦腰劈断；
  - 代码块 `pre > code` 保留 `padding-right: 2.6rem`，防止移动端单行长命令被右上角复制图标遮挡。
- **章节元信息表（`.k8s-chapter-meta`）**：
  - 使用对齐两列键值规格表（`display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px;` + 内部 `4.5rem` 固定标签列 + `#326ce5` 左强调条），配合 `:last-child:nth-child(odd) { grid-column: 1 / -1; }` 自动通栏收尾，兼顾 4 / 5 / 6 项零空槽、齐整列线与更紧凑的纵深，窄屏自动折叠为单列键值表；
  - `认证标签` 在 `scripts/build_docs.py` 构建同步时自动渲染为彩色药丸徽章（`Core` 蓝 / `CKA` 绿 / `CKAD` 琥珀 / `CKS` 红 / `选修·AI` 紫，深浅双模适配），源 Markdown 保持纯文本兼容飞书导出。
- **首页（`index.md`）与单页布局**：
  - 首页由 `scripts/build_docs.py` 生成，采用深炭蓝工程 Hero + `#326ce5` 主按钮 + 扁平 Docsy 卡片网格（`.k8s-card-foot a` 加 `white-space: nowrap` 防止单字折行）；
  - `课程大纲.md` 独占顶层导航 tab，由 `scripts/build_docs.py` 同步到 `docs/课程大纲.md` 时自动注入 `hide: [navigation]` frontmatter 隐藏空白左侧栏，**仓库根目录源文档保持无 YAML 头**。

---

## 3. MkDocs 构建配置约定（`mkdocs.yml`）

以下扩展与参数为全站排版正确渲染的必要前提，升级或改配置时须保留：

```yaml
markdown_extensions:
  - admonition
  - attr_list
  - def_list
  - footnotes
  - md_in_html
  - sane_lists          # 必需：支持非 1 起始有序列表（如课程大纲 1–3 / 4–8 / 9）与标准列表切换
  - tables
  - toc:
      permalink: true
      toc_depth: 4      # 必需：使课程大纲 19 个 #### 章节完整显示在右侧 TOC
  - pymdownx.details
  - pymdownx.superfences: ...

extra_css:
  - assets/extra.css    # 源文件位于仓库根目录 assets/extra.css
```

---

## 4. 全站 Markdown 源码硬性排版规范（8 条）

MkDocs 使用 **Python-Markdown** 引擎（语法比 GitHub CommonMark 更严格）。新增或修改任何源文档（`课程大纲.md`、`textbook/*.md`、`manual/*.md`）必须严格遵守以下 8 条规范：

| # | 规范条目 | 原因与典型避坑 |
| :---: | :--- | :--- |
| 1 | **所有列表前必须空一行** | 涵盖顶层列表、Admonition（`!!!`/`???`）内部列表及引用块（`>`）内部列表；缺空行会导致 Python-Markdown 把整组列表坍缩成一段内联 `- ` 文本 |
| 2 | **所有表格前后必须空一行** | 表格末行后缺空行会把下一行的 `## 标题` 直接吞进表格最后一行并使其从 TOC 消失 |
| 3 | **所有代码围栏前后必须空一行** | 闭合 ```` ``` ```` 后无空行紧跟 `---` 会触发 Setext `<h2>`，把整段代码块渲染成巨型标题并污染 TOC |
| 4 | **所有标题（`#`–`####`）后必须空一行** | 遵循 Markdown Lint（MD022），保证源码与多端渲染清晰一致 |
| 5 | **嵌套子列表必须使用 4 空格缩进** | Python-Markdown 默认 `tab_length=4`（二级 4 空格、三级 8 空格），2 空格子列表会被拍平为同级列表 |
| 6 | **表格列对齐显式规范** | 文本说明列 `:---` 左对齐；纯数值/学时/端口/大小 `---:` 右对齐；短标识/编号/等级/布尔/章节 `:---:` 居中 |
| 7 | **中文标点与加粗边界统一** | 全站统一中文双引号 `“”`（禁用 `「」`）；严禁使用 `$...$` LaTeX；范围连接符统一 `–`（如 `01–14`）；加粗包裹引号内容时将引号移至加粗外侧（如 `以“**理论 + 动手 + 认证**”三位一体`），消除多余空格并同时兼容 Python-Markdown 与 GitHub CommonMark |
| 8 | **站内链接路径分工明确** | `<div class="k8s-chapter-meta">` 内 HTML `<a>` 用 MkDocs **目录 URL**（如 `../ch02-xxx/`、`../../manual/01-xxx/`）；正文 Markdown 链接统一用**相对 `.md` 路径**（如 `textbook/ch01-xxx.md`、`08-storage.md`） |

---

## 5. 修改样式或文档后的标准验证流程

每次改动 `assets/extra.css`、`mkdocs.yml`、`scripts/build_docs.py` 或源 Markdown 文档后，按顺序执行以下校验与重建命令：

```bash
# 1. CI 五重门禁（代码围栏偶数 / 敏感信息 / PPTX / LaTeX 与损坏字符 / Lab 编号连续）
python3 ci/ci_validate.py --skip-pptx

# 2. 重新导出飞书/GitHub 标准 Markdown 合集（改动教材或实验手册时必跑）
python3 scripts/export_standard_md.py

# 3. 同步 docs/ 并构建 MkDocs 站点（若有 node 环境可先跑 node scripts/render_slides.js 再加 --strict）
python3 scripts/build_docs.py
NO_MKDOCS_2_WARNING=1 mkdocs build
```

> 本地视觉预览：执行 `python3 -m http.server 8765 --bind 127.0.0.1 --directory site` 即可在浏览器中验收浅色/深色双模与移动端（390px）排版效果。
