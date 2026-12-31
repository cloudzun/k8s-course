# -*- coding: utf-8 -*-
"""构建 GitHub Pages 文档站点：把教材/实验手册/大纲/答案/网页课件同步到 docs/ 目录
生成现代云原生风视觉首页、自定义 CSS 设计系统与 Mermaid 深浅双模适配脚本。

用法: python3 scripts/build_docs.py   （本地与 CI 通用）
"""
import glob
import os
import re
import shutil

# 仓库根 = 本文件(scripts/build_docs.py)的上两级目录
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "docs")

# 清空重建 docs/
if os.path.isdir(DOCS):
    shutil.rmtree(DOCS)
os.makedirs(DOCS)
os.makedirs(os.path.join(DOCS, "textbook"))
os.makedirs(os.path.join(DOCS, "manual"))
os.makedirs(os.path.join(DOCS, "assets"))


def copy_md(src, dst_dir):
    os.makedirs(dst_dir, exist_ok=True)
    shutil.copy2(src, os.path.join(dst_dir, os.path.basename(src)))


# 1. 教材 19 章
for f in sorted(glob.glob(os.path.join(ROOT, "textbook", "ch*.md")),
                key=lambda p: int(re.search(r"ch(\d+)", os.path.basename(p)).group(1))):
    copy_md(f, os.path.join(DOCS, "textbook"))

# 2. 教材辅助文档
for name in ["COURSE-OUTLINE.md", "GLOSSARY.md", "思考题参考答案.md"]:
    src = os.path.join(ROOT, "textbook", name)
    if os.path.exists(src):
        copy_md(src, os.path.join(DOCS, "textbook"))

# 3. 实验手册（00 镜像清单放 manual 下，STYLE-GUIDE 不入站）
for f in sorted(glob.glob(os.path.join(ROOT, "manual", "*.md"))):
    base = os.path.basename(f)
    if base == "STYLE-GUIDE.md":
        continue
    copy_md(f, os.path.join(DOCS, "manual"))

# 4. 课程大纲（仅在 docs/ 产物顶部注入隐藏左侧空白导航栏的 frontmatter，不污染仓库根目录源文件）
def copy_with_frontmatter(src, dst_dir, frontmatter):
    os.makedirs(dst_dir, exist_ok=True)
    dst = os.path.join(dst_dir, os.path.basename(src))
    with open(src, "r", encoding="utf-8") as fh:
        content = fh.read().lstrip("\ufeff")
    if not re.match(r"\A---\r?\n", content):
        content = frontmatter.rstrip("\n") + "\n\n" + content
    with open(dst, "w", encoding="utf-8") as fh:
        fh.write(content)


copy_with_frontmatter(
    os.path.join(ROOT, "课程大纲.md"),
    DOCS,
    "---\nhide:\n  - navigation\n---",
)

# 5. 网页课件（scripts/render_slides.js 产物 → docs/slides/）
slides_src = os.path.join(ROOT, "build", "slides")
if os.path.isdir(slides_src):
    shutil.copytree(slides_src, os.path.join(DOCS, "slides"))
else:
    print("警告: build/slides 不存在，先运行 node scripts/render_slides.js")

# 6. reveal.js 静态资源 → docs/assets/reveal/
reveal_src = os.path.join(ROOT, "assets", "reveal")
if os.path.isdir(reveal_src):
    shutil.copytree(reveal_src, os.path.join(DOCS, "assets", "reveal"))

# 7. Kubernetes 官方 Docsy 工程文档风格设计系统 CSS（浅色/深色双模 Token + 减噪 Callout + 全宽表 + 章节横条 + 首页卡片 + 课件容器）
extra_css = r"""/* ==========================================================================
   Kubernetes 容器云原生实战课程 · Docsy 工程文档设计系统 (v3.1)
   对标 https://kubernetes.io/docs/home/ (Docsy / Bootstrap 5)
   ========================================================================== */

:root {
  --k8s-primary: #326ce5;
  --k8s-primary-hover: #2b5cc3;
  --k8s-primary-dark: #1d4ed8;
  --k8s-primary-soft: #f2f7fd;
  --k8s-header-bg: #1f2630;
  --k8s-header-border: rgba(255, 255, 255, 0.10);
  --k8s-surface: #ffffff;
  --k8s-surface-alt: #f8f9fa;
  --k8s-code-inline-bg: #f1f5f9;
  --k8s-code-inline-fg: #1e293b;
  --k8s-code-block-bg: #f8f9fa;
  --k8s-border: #dee2e6;
  --k8s-border-subtle: #e9ecef;
  --k8s-text: #212529;
  --k8s-text-secondary: #495057;
  --k8s-text-muted: #6c757d;
  --k8s-table-stripe: rgba(33, 37, 41, 0.025);
  --k8s-table-hover: rgba(50, 108, 229, 0.055);
  --k8s-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
  --k8s-shadow-hover: 0 3px 10px rgba(50, 108, 229, 0.10);

  /* Docsy Callout 语义色（浅色） */
  --k8s-callout-blue-bar: #326ce5;
  --k8s-callout-blue-bg: #f2f7fd;
  --k8s-callout-blue-title: #1d4ed8;
  --k8s-callout-green-bar: #198754;
  --k8s-callout-green-bg: #f2faf6;
  --k8s-callout-green-title: #146c43;
  --k8s-callout-amber-bar: #e08e0b;
  --k8s-callout-amber-bg: #fffaf0;
  --k8s-callout-amber-title: #9a5b00;
  --k8s-callout-red-bar: #dc3545;
  --k8s-callout-red-bg: #fdf4f3;
  --k8s-callout-red-title: #b02a37;

  /* Material 主题变量映射 */
  --md-primary-fg-color: #1f2630;
  --md-primary-fg-color--light: #2d3748;
  --md-primary-fg-color--dark: #151b23;
  --md-primary-bg-color: #f8fafc;
  --md-accent-fg-color: #326ce5;
  --md-default-bg-color: #ffffff;
  --md-default-fg-color: #212529;
  --md-default-fg-color--light: #495057;
  --md-default-fg-color--lighter: #6c757d;
  --md-typeset-a-color: #2b5cc3;
  --md-code-bg-color: #f8f9fa;
  --md-code-fg-color: #1e293b;
  --md-text-font: "Open Sans", "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif;
  --md-code-font: "JetBrains Mono", "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace;
}

[data-md-color-scheme="slate"] {
  --k8s-primary: #58a6ff;
  --k8s-primary-hover: #79b8ff;
  --k8s-primary-dark: #3b82f6;
  --k8s-primary-soft: rgba(50, 108, 229, 0.12);
  --k8s-header-bg: #0d1117;
  --k8s-header-border: rgba(255, 255, 255, 0.08);
  --k8s-surface: #0f1419;
  --k8s-surface-alt: #161b22;
  --k8s-code-inline-bg: #1e293b;
  --k8s-code-inline-fg: #e2e8f0;
  --k8s-code-block-bg: #161b22;
  --k8s-border: #2d3748;
  --k8s-border-subtle: #212a36;
  --k8s-text: #e6edf3;
  --k8s-text-secondary: #9fb0c3;
  --k8s-text-muted: #7d8da1;
  --k8s-table-stripe: rgba(255, 255, 255, 0.025);
  --k8s-table-hover: rgba(88, 166, 255, 0.08);
  --k8s-shadow: 0 1px 4px rgba(0, 0, 0, 0.28);
  --k8s-shadow-hover: 0 4px 14px rgba(0, 0, 0, 0.36);

  /* Docsy Callout 语义色（深色） */
  --k8s-callout-blue-bar: #58a6ff;
  --k8s-callout-blue-bg: rgba(50, 108, 229, 0.10);
  --k8s-callout-blue-title: #79b8ff;
  --k8s-callout-green-bar: #3fb950;
  --k8s-callout-green-bg: rgba(25, 135, 84, 0.10);
  --k8s-callout-green-title: #56d364;
  --k8s-callout-amber-bar: #e3a008;
  --k8s-callout-amber-bg: rgba(224, 142, 11, 0.10);
  --k8s-callout-amber-title: #f0b429;
  --k8s-callout-red-bar: #f85149;
  --k8s-callout-red-bg: rgba(220, 53, 69, 0.10);
  --k8s-callout-red-title: #ff7b72;

  /* Material 主题变量映射（深色） */
  --md-default-bg-color: #0f1419;
  --md-default-fg-color: #e6edf3;
  --md-default-fg-color--light: #9fb0c3;
  --md-default-fg-color--lighter: #7d8da1;
  --md-primary-fg-color: #0d1117;
  --md-primary-fg-color--light: #161b22;
  --md-primary-fg-color--dark: #010409;
  --md-primary-bg-color: #e6edf3;
  --md-accent-fg-color: #58a6ff;
  --md-typeset-a-color: #58a6ff;
  --md-code-bg-color: #161b22;
  --md-code-fg-color: #e6edf3;
}

/* ---------- 全局宽幅与顶栏 / 导航栏（Kubernetes 深炭灰工程顶栏） ---------- */
.md-grid {
  max-width: 68rem;
}

.md-header {
  background-color: var(--k8s-header-bg);
  border-bottom: 1px solid var(--k8s-header-border);
  box-shadow: none;
}
.md-header--shadow {
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
}
.md-header__button.md-logo svg {
  color: #5c9bff;
}

/* 修复滚动越过 H1 时 .md-header__topic 标题横向滑入叠字问题 */
.md-header__title > .md-header__ellipsis {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
.md-header__topic {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
  transition: opacity 0.16s ease 0.06s, transform 0.18s ease 0.06s, visibility 0s linear 0.06s;
}
.md-header__topic + .md-header__topic {
  opacity: 0;
  visibility: hidden;
  transform: translateY(0.35rem);
  transition: opacity 0.10s ease, transform 0.14s ease, visibility 0s linear 0.10s;
}
.md-header__title--active .md-header__topic:first-child {
  opacity: 0;
  visibility: hidden;
  transform: translateY(-0.35rem);
  transition: opacity 0.10s ease, transform 0.14s ease, visibility 0s linear 0.10s;
}
.md-header__title--active .md-header__topic + .md-header__topic {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
  transition: opacity 0.16s ease 0.08s, transform 0.18s ease 0.08s, visibility 0s linear 0.08s;
}

/* 顶部标签栏：克制底色 + Kubernetes 蓝激活底线 */
.md-tabs {
  background-color: var(--k8s-header-bg);
  border-bottom: 1px solid var(--k8s-header-border);
}
.md-tabs__link {
  margin-top: 0.55rem;
  padding-bottom: 0.48rem;
  font-size: 0.72rem;
  font-weight: 500;
  color: rgba(248, 250, 252, 0.78);
  opacity: 1;
  border-bottom: 2px solid transparent;
  transition: color 0.15s ease, border-color 0.15s ease;
}
.md-tabs__link:hover,
.md-tabs__link:focus {
  color: #ffffff;
}
.md-tabs__item--active .md-tabs__link {
  color: #ffffff;
  font-weight: 600;
  border-bottom-color: #326ce5;
}
[data-md-color-scheme="slate"] .md-tabs__item--active .md-tabs__link {
  border-bottom-color: #58a6ff;
}

/* 搜索框在深炭灰顶栏下的可读性 */
.md-search__form {
  background-color: rgba(255, 255, 255, 0.10);
  border-radius: 6px;
}
.md-search__form:hover {
  background-color: rgba(255, 255, 255, 0.16);
}

/* 优化返回顶部按钮位置与外观：移至右下角，减少对正文/代码块遮挡 */
.md-top {
  top: auto !important;
  bottom: 1.4rem;
  right: 1.4rem;
  left: auto !important;
  margin: 0 !important;
  padding: 0.36rem 0.78rem;
  font-size: 0.66rem;
  font-weight: 600;
  color: var(--k8s-text-secondary);
  background-color: var(--k8s-surface);
  border: 1px solid var(--k8s-border);
  border-radius: 999px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.10);
  transform: translateY(0) !important;
  opacity: 0.92;
  transition: opacity 0.18s ease, transform 0.18s ease, color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
}
.md-top[hidden] {
  opacity: 0;
  transform: translateY(0.45rem) !important;
  pointer-events: none;
}
.md-top:hover,
.md-top:focus {
  opacity: 1;
  color: #ffffff;
  background-color: #326ce5;
  border-color: #326ce5;
}
[data-md-color-scheme="slate"] .md-top {
  background-color: var(--k8s-surface-alt);
  border-color: var(--k8s-border);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.42);
}
[data-md-color-scheme="slate"] .md-top:hover,
[data-md-color-scheme="slate"] .md-top:focus {
  background-color: var(--k8s-primary);
  border-color: var(--k8s-primary);
  color: #0d1117;
}

/* ---------- 左侧导航与右侧 TOC 优化 ---------- */
.md-nav__link--active {
  color: var(--k8s-primary);
  font-weight: 600;
}
.md-nav--secondary .md-nav__title {
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--k8s-text);
  padding-bottom: 0.35rem;
}
.md-nav--secondary .md-nav__link {
  font-size: 0.65rem;
  line-height: 1.48;
  padding-top: 0.16rem;
  padding-bottom: 0.16rem;
  color: var(--k8s-text-secondary);
  word-break: normal;
  overflow-wrap: break-word;
}
.md-nav--secondary .md-nav__link:hover {
  color: var(--k8s-primary);
}
.md-nav--secondary .md-nav__link--active {
  color: var(--k8s-primary);
  font-weight: 600;
}
.md-nav--secondary .md-nav__item {
  padding-top: 0.04rem;
  padding-bottom: 0.04rem;
}
.md-sidebar--secondary .md-sidebar__scrollwrap {
  padding-bottom: 3.5rem;
}

/* ---------- 正文排版标尺 ---------- */
.md-typeset {
  font-size: 0.81rem;
  line-height: 1.72;
  color: var(--k8s-text);
}
.md-typeset p {
  margin-top: 0;
  margin-bottom: 0.92em;
}
.md-typeset ul,
.md-typeset ol {
  margin-top: 0.45em;
  margin-bottom: 0.95em;
}
.md-typeset li {
  margin-top: 0.26em;
  margin-bottom: 0.26em;
}
.md-typeset h1 {
  font-size: 1.85rem;
  font-weight: 700;
  line-height: 1.32;
  letter-spacing: -0.015em;
  color: var(--k8s-text);
  margin: 0 0 1rem;
  border-bottom: none;
}
.md-typeset h2 {
  font-size: 1.38rem;
  font-weight: 650;
  line-height: 1.38;
  letter-spacing: -0.01em;
  color: var(--k8s-text);
  margin: 2.2rem 0 0.85rem;
  padding-bottom: 0.35rem;
  border-bottom: 1px solid var(--k8s-border-subtle);
}
.md-typeset h3 {
  font-size: 1.12rem;
  font-weight: 600;
  line-height: 1.42;
  color: var(--k8s-text);
  margin: 1.55rem 0 0.6rem;
}
.md-typeset h4 {
  font-size: 0.98rem;
  font-weight: 600;
  line-height: 1.45;
  color: var(--k8s-text);
  margin: 1.2rem 0 0.45rem;
}
.md-typeset hr {
  border-bottom: 1px solid var(--k8s-border-subtle);
  margin: 1.8rem 0;
}
.md-typeset a {
  color: var(--md-typeset-a-color);
  text-underline-offset: 2px;
}
.md-typeset a:hover {
  color: var(--k8s-primary-hover);
  text-decoration: underline;
}
.md-typeset blockquote {
  margin: 1.15em 0;
  padding: 0.2rem 0 0.2rem 1rem;
  border-left: 3px solid var(--k8s-border);
  color: var(--k8s-text-secondary);
}
.md-typeset .headerlink {
  transition: color 0.15s ease, opacity 0.15s ease;
}
.md-typeset .headerlink:hover,
.md-typeset .headerlink:focus {
  color: var(--k8s-primary);
}

/* ---------- 全宽 Kubernetes 官方极简水平线表格 ---------- */
.md-typeset__scrollwrap {
  margin: 1.25em 0;
  overflow-x: auto;
  touch-action: auto;
}
.md-typeset__table {
  display: block;
  width: 100%;
  padding: 0;
  margin-bottom: 0;
}
.md-typeset .admonition .md-typeset__scrollwrap,
.md-typeset details .md-typeset__scrollwrap {
  margin: 0.85em 0;
}
.md-typeset .admonition .md-typeset__table,
.md-typeset details .md-typeset__table {
  padding: 0;
}
html .md-typeset__table table,
.md-typeset table:not([class]) {
  display: table;
  width: 100%;
  margin: 0;
  border-collapse: collapse;
  border-spacing: 0;
  font-size: 0.86em;
  line-height: 1.58;
  background-color: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
}
.md-typeset table:not([class]) thead th {
  background-color: var(--k8s-surface-alt);
  color: var(--k8s-text);
  font-weight: 700;
  min-width: 3.5rem;
  padding: 0.62rem 0.82rem;
  vertical-align: bottom;
  border-top: 1px solid var(--k8s-border);
  border-bottom: 2px solid var(--k8s-border);
  border-left: none;
  border-right: none;
}
.md-typeset table:not([class]) tbody td {
  padding: 0.56rem 0.82rem;
  vertical-align: top;
  border-top: 1px solid var(--k8s-border-subtle);
  border-bottom: none;
  border-left: none;
  border-right: none;
}
.md-typeset table:not([class]) tbody tr:last-child td {
  border-bottom: 1px solid var(--k8s-border);
}
.md-typeset table:not([class]) tbody tr:nth-child(even) td {
  background-color: var(--k8s-table-stripe);
}
.md-typeset table:not([class]) tbody tr:hover td {
  background-color: var(--k8s-table-hover);
}
/* 修复表头内 th code 低对比度问题 */
.md-typeset table:not([class]) th code {
  background-color: rgba(30, 41, 59, 0.09);
  color: #0f172a;
  border: 1px solid rgba(30, 41, 59, 0.14);
  font-weight: 600;
}
[data-md-color-scheme="slate"] .md-typeset table:not([class]) th code {
  background-color: rgba(255, 255, 255, 0.13);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.18);
}
@media (max-width: 767px) {
  .md-typeset__scrollwrap .md-typeset__table {
    display: inline-block;
    min-width: 100%;
  }
  .md-typeset table:not([class]) {
    min-width: 30rem;
  }
  .md-typeset table:not([class]) thead th {
    white-space: nowrap;
  }
}

/* ---------- 行内代码与代码块 ---------- */
.md-typeset :not(pre) > code {
  background-color: var(--k8s-code-inline-bg);
  color: var(--k8s-code-inline-fg);
  border-radius: 0.3rem;
  padding: 0.14em 0.38em;
  font-size: 0.86em;
  word-break: normal;
  overflow-wrap: break-word;
  box-decoration-break: clone;
}
.md-typeset a > code {
  color: var(--md-typeset-a-color);
}
.md-typeset .highlight {
  margin: 1.15em 0;
  border-radius: 6px;
  border: 1px solid var(--k8s-border);
  background-color: var(--k8s-code-block-bg);
  overflow: hidden;
}
.md-typeset .highlight pre {
  margin: 0;
}
.md-typeset pre > code {
  max-height: 520px;
  overflow: auto;
  border-radius: 0;
  background-color: var(--k8s-code-block-bg);
  font-size: 0.82em;
  line-height: 1.56;
  padding-right: 2.6rem;
}
.md-typeset .highlight .linenos {
  background-color: var(--k8s-surface-alt);
  border-right: 1px solid var(--k8s-border-subtle);
}
.md-typeset > pre {
  margin: 1.15em 0;
  border-radius: 6px;
  border: 1px solid var(--k8s-border);
  background-color: var(--k8s-code-block-bg);
  overflow: hidden;
}
.md-typeset .admonition-title code,
.md-typeset summary code {
  box-shadow: none;
  background-color: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(15, 23, 42, 0.12);
  color: var(--k8s-text);
}
[data-md-color-scheme="slate"] .md-typeset .admonition-title code,
[data-md-color-scheme="slate"] .md-typeset summary code {
  background-color: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.16);
  color: var(--k8s-text);
}

/* ---------- Docsy 风格 Callout（Admonition / Details 减噪改造） ---------- */
.md-typeset .admonition,
.md-typeset details {
  --k8s-callout-bar: var(--k8s-callout-blue-bar);
  --k8s-callout-bg: var(--k8s-callout-blue-bg);
  --k8s-callout-title: var(--k8s-callout-blue-title);

  margin: 1.2em 0;
  padding: 0 1rem;
  font-size: 0.94em;
  line-height: 1.66;
  color: var(--k8s-text);
  background-color: var(--k8s-callout-bg);
  border: 1px solid var(--k8s-border-subtle);
  border-left: 4px solid var(--k8s-callout-bar);
  border-radius: 6px;
  box-shadow: none;
}
.md-typeset .admonition:focus-within,
.md-typeset details:focus-within {
  box-shadow: 0 0 0 2px rgba(50, 108, 229, 0.14);
}
.md-typeset .admonition > .admonition-title,
.md-typeset details > summary {
  margin: 0 -1rem;
  padding: 0.52rem 1rem 0.52rem 2.25rem;
  background-color: transparent !important;
  border: none;
  border-radius: 0;
  font-weight: 650;
  font-size: 0.96em;
  color: var(--k8s-callout-title);
}
.md-typeset .admonition > .admonition-title::before,
.md-typeset details > summary::before {
  left: 0.72rem;
  background-color: var(--k8s-callout-bar) !important;
}
.md-typeset details > summary::after {
  background-color: var(--k8s-callout-title) !important;
}
.md-typeset details[open] > summary {
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
  margin-bottom: 0.55rem;
}
[data-md-color-scheme="slate"] .md-typeset details[open] > summary {
  border-bottom-color: rgba(255, 255, 255, 0.07);
}
.md-typeset .admonition > p:last-child,
.md-typeset details > p:last-child {
  margin-bottom: 0.7rem;
}
/* 语义色映射（覆盖 Material 默认高亮四边框与彩色标题条） */
.md-typeset .admonition.note,
.md-typeset details.note,
.md-typeset .admonition.info,
.md-typeset details.info,
.md-typeset .admonition.abstract,
.md-typeset details.abstract {
  --k8s-callout-bar: var(--k8s-callout-blue-bar);
  --k8s-callout-bg: var(--k8s-callout-blue-bg);
  --k8s-callout-title: var(--k8s-callout-blue-title);
  border-color: var(--k8s-border-subtle);
  border-left-color: var(--k8s-callout-bar);
}
.md-typeset .admonition.tip,
.md-typeset details.tip,
.md-typeset .admonition.success,
.md-typeset details.success {
  --k8s-callout-bar: var(--k8s-callout-green-bar);
  --k8s-callout-bg: var(--k8s-callout-green-bg);
  --k8s-callout-title: var(--k8s-callout-green-title);
  border-color: var(--k8s-border-subtle);
  border-left-color: var(--k8s-callout-bar);
}
.md-typeset .admonition.warning,
.md-typeset details.warning,
.md-typeset .admonition.caution,
.md-typeset details.caution {
  --k8s-callout-bar: var(--k8s-callout-amber-bar);
  --k8s-callout-bg: var(--k8s-callout-amber-bg);
  --k8s-callout-title: var(--k8s-callout-amber-title);
  border-color: var(--k8s-border-subtle);
  border-left-color: var(--k8s-callout-bar);
}
.md-typeset .admonition.failure,
.md-typeset details.failure,
.md-typeset .admonition.danger,
.md-typeset details.danger {
  --k8s-callout-bar: var(--k8s-callout-red-bar);
  --k8s-callout-bg: var(--k8s-callout-red-bg);
  --k8s-callout-title: var(--k8s-callout-red-title);
  border-color: var(--k8s-border-subtle);
  border-left-color: var(--k8s-callout-bar);
}

/* ---------- Mermaid 图表容器与深色模式可读性兜底 ---------- */
.mermaid {
  background: var(--k8s-surface);
  border: 1px solid var(--k8s-border);
  border-radius: 6px;
  padding: 1rem 0.75rem;
  margin: 1.25rem 0;
  text-align: center;
  overflow-x: auto;
}
[data-md-color-scheme="slate"] .mermaid {
  background: #f8fafc;
  border-color: #334155;
}

/* ---------- 章节顶部学习信息横条 (.k8s-chapter-meta) ---------- */
.k8s-chapter-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.75rem 1.75rem;
  padding: 0.85rem 1.1rem;
  margin: 0.75rem 0 1.45rem;
  background-color: var(--k8s-surface-alt);
  border: 1px solid var(--k8s-border-subtle);
  border-left: 4px solid var(--k8s-primary);
  border-radius: 6px;
}
.k8s-meta-item {
  display: flex;
  flex-direction: column;
  gap: 0.14rem;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
}
.k8s-meta-label {
  font-size: 0.66rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--k8s-text-muted);
  white-space: nowrap;
}
.k8s-meta-value {
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.45;
  color: var(--k8s-text);
}
.k8s-meta-value a {
  text-decoration: none;
  color: var(--md-typeset-a-color);
  white-space: nowrap;
}
.k8s-meta-value a:hover {
  text-decoration: underline;
}

/* ---------- 首页 Hero & Docsy 阶段卡片 ---------- */
.k8s-hero {
  position: relative;
  padding: 2.3rem 2.1rem 2rem;
  margin: 0 0 1.5rem;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: radial-gradient(circle at 88% 18%, rgba(50, 108, 229, 0.22), transparent 52%),
              linear-gradient(135deg, #1a2029 0%, #1f2630 62%, #192434 100%);
  color: #f8fafc;
  overflow: hidden;
}
.k8s-hero h1 {
  color: #ffffff !important;
  font-size: 1.95rem;
  font-weight: 700;
  margin: 0.55rem 0 0.7rem;
  line-height: 1.28;
  border-bottom: none;
}
.k8s-hero p {
  color: rgba(226, 232, 240, 0.90);
  font-size: 0.85rem;
  line-height: 1.68;
  max-width: 720px;
  margin: 0 0 1.3rem;
}
.k8s-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-bottom: 0.55rem;
}
.k8s-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.16rem 0.6rem;
  border-radius: 4px;
  font-size: 0.66rem;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.09);
  color: rgba(241, 245, 249, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.16);
}
.k8s-pill--accent {
  background: rgba(50, 108, 229, 0.28);
  border-color: rgba(96, 165, 250, 0.55);
  color: #ffffff;
}
.k8s-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
}
.k8s-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.5rem 1.05rem;
  border-radius: 6px;
  font-weight: 600;
  font-size: 0.77rem;
  text-decoration: none !important;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.k8s-btn--primary {
  background: #326ce5;
  border: 1px solid #326ce5;
  color: #ffffff !important;
}
.k8s-btn--primary:hover {
  background: #2b5cc3;
  border-color: #2b5cc3;
}
.k8s-btn--ghost {
  background: rgba(255, 255, 255, 0.06);
  color: #f1f5f9 !important;
  border: 1px solid rgba(255, 255, 255, 0.26);
}
.k8s-btn--ghost:hover {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 255, 255, 0.42);
}

/* 指标统计条 */
.k8s-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.75rem;
  margin: 0 0 2rem;
}
@media (max-width: 900px) {
  .k8s-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 480px) {
  .k8s-stats { grid-template-columns: 1fr; }
}
.k8s-stat {
  background: var(--k8s-surface-alt);
  border: 1px solid var(--k8s-border);
  border-radius: 6px;
  padding: 0.85rem 1rem;
}
.k8s-stat-num {
  font-size: 1.28rem;
  font-weight: 700;
  color: var(--k8s-primary);
  line-height: 1.25;
}
.k8s-stat-desc {
  font-size: 0.71rem;
  color: var(--k8s-text-secondary);
  margin-top: 0.22rem;
}

/* 6 阶段学习路径卡片网格（桌面 3×2 对称排版，Docsy 扁平边框风） */
.k8s-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.9rem;
  margin: 1rem 0 2rem;
}
.k8s-grid--2col {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
@media (max-width: 1080px) {
  .k8s-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 680px) {
  .k8s-grid, .k8s-grid--2col { grid-template-columns: 1fr; }
}
.k8s-card {
  display: flex;
  flex-direction: column;
  background: var(--k8s-surface);
  border: 1px solid var(--k8s-border);
  border-radius: 8px;
  padding: 1.05rem 1.15rem;
  box-shadow: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.k8s-card:hover {
  border-color: var(--k8s-primary);
  box-shadow: var(--k8s-shadow-hover);
}
.k8s-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  margin-bottom: 0.5rem;
}
.k8s-card-stage {
  font-size: 0.66rem;
  font-weight: 700;
  color: var(--k8s-primary);
  background: var(--k8s-primary-soft);
  padding: 0.15rem 0.5rem;
  border-radius: 4px;
  white-space: nowrap;
}
.k8s-card-cka {
  font-size: 0.65rem;
  font-weight: 600;
  color: var(--k8s-text-muted);
  white-space: nowrap;
}
.k8s-card h3 {
  margin: 0.12rem 0 0.55rem !important;
  font-size: 0.94rem !important;
  font-weight: 650;
  color: var(--k8s-text);
  line-height: 1.4;
}
.k8s-card ul {
  margin: 0 0 0.8rem !important;
  padding-left: 1.1rem !important;
  font-size: 0.75rem;
  line-height: 1.58;
  flex: 1;
}
.k8s-card li {
  margin: 0.28rem 0 !important;
}
.k8s-card li a {
  text-decoration: none;
}
.k8s-card li a:hover {
  text-decoration: underline;
}
.k8s-card-foot {
  padding-top: 0.6rem;
  border-top: 1px solid var(--k8s-border-subtle);
  font-size: 0.71rem;
  line-height: 1.65;
  color: var(--k8s-text-muted);
}
.k8s-card-foot a {
  white-space: nowrap;
  text-decoration: none;
}
.k8s-card-foot a:hover {
  text-decoration: underline;
}
.k8s-tag-new {
  display: inline-block;
  font-size: 0.6rem;
  font-weight: 700;
  padding: 0.04rem 0.36rem;
  margin-left: 0.32rem;
  border-radius: 4px;
  background: #e8f0fe;
  color: #1d4ed8;
  vertical-align: middle;
  white-space: nowrap;
}
[data-md-color-scheme="slate"] .k8s-tag-new {
  background: rgba(88, 166, 255, 0.18);
  color: #79b8ff;
}

/* ---------- 网页课件响应式 16:9 播放容器 ---------- */
.slide-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0.65rem 0.9rem;
  margin-bottom: 0.75rem;
  background: var(--k8s-surface-alt);
  border: 1px solid var(--k8s-border);
  border-radius: 6px;
  font-size: 0.75rem;
}
.slide-toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.slide-toolbar a.slide-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.32rem 0.72rem;
  border-radius: 6px;
  font-weight: 600;
  text-decoration: none;
  border: 1px solid var(--k8s-border);
  background: var(--k8s-surface);
  color: var(--k8s-text);
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}
.slide-toolbar a.slide-action-btn--primary {
  background: #326ce5;
  border-color: #326ce5;
  color: #ffffff;
}
.slide-toolbar a.slide-action-btn:hover {
  border-color: var(--k8s-primary);
  color: var(--k8s-primary);
}
.slide-toolbar a.slide-action-btn--primary:hover {
  background: #2b5cc3;
  border-color: #2b5cc3;
  color: #ffffff;
}
.slide-frame-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  min-height: 420px;
  border: 1px solid var(--k8s-border);
  border-radius: 8px;
  overflow: hidden;
  box-shadow: var(--k8s-shadow);
  background: #0f172a;
}
.slide-frame-wrap iframe {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
}
"""
with open(os.path.join(DOCS, "assets", "extra.css"), "w", encoding="utf-8") as fh:
    fh.write(extra_css)

# 8. Mermaid 初始化脚本（兼容 Material navigation.instant 页面切换）
mermaid_init_js = """(function () {
  function initMermaid() {
    if (typeof mermaid === "undefined") return;
    mermaid.initialize({
      startOnLoad: false,
      theme: "default",
      securityLevel: "loose",
      flowchart: { useMaxWidth: true, htmlLabels: true, curve: "basis" },
      sequence: { useMaxWidth: true, mirrorActors: false },
      themeVariables: {
        fontFamily: '"Inter", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
        primaryColor: "#E8F4FD",
        primaryBorderColor: "#326CE5",
        primaryTextColor: "#0F172A",
        lineColor: "#475569",
        secondaryColor: "#E8F8E8",
        tertiaryColor: "#FFF3E0"
      }
    });
    const nodes = document.querySelectorAll("pre.mermaid, div.mermaid");
    if (nodes.length > 0) {
      mermaid.run({ nodes: nodes });
    }
  }
  if (typeof document$ !== "undefined") {
    document$.subscribe(initMermaid);
  } else {
    document.addEventListener("DOMContentLoaded", initMermaid);
  }
})();
"""
with open(os.path.join(DOCS, "assets", "mermaid-init.js"), "w", encoding="utf-8") as fh:
    fh.write(mermaid_init_js)

# 9. Kubernetes 官方 Docsy 风格首页（工程感 Hero + 简洁指标条 + 6 阶段学习卡片 + 双角色入口）
index = """---
hide:
  - navigation
  - toc
---

<div class="k8s-hero">
  <div class="k8s-pills">
    <span class="k8s-pill k8s-pill--accent">v3.0 全量升级</span>
    <span class="k8s-pill">Kubernetes v1.38</span>
    <span class="k8s-pill">Gateway API · Envoy Gateway v1.10</span>
    <span class="k8s-pill">Helm v4.3</span>
    <span class="k8s-pill">CKA 2026/2027 全覆盖</span>
  </div>
  <h1>Kubernetes 容器云原生实战课程</h1>
  <p>面向运维工程师、平台工程师与开发者的生产级 Kubernetes 一体化课程：<strong>19 章原理教材 + 14 组实验手册（98 Lab）+ 439 页一源双出课件</strong>，以声明式思维为主线，全面覆盖 Kubernetes v1.38 现代特性与新版 CKA 五大考核域。</p>
  <div class="k8s-actions">
    <a class="k8s-btn k8s-btn--primary" href="textbook/ch01-containers-and-cloud-native/">从第 1 章开始学习 →</a>
    <a class="k8s-btn k8s-btn--ghost" href="textbook/ch09-services-load-balancing-networking/">Gateway API 专题（第 9 章）</a>
    <a class="k8s-btn k8s-btn--ghost" href="textbook/ch19-cka-exam-guide/">CKA 冲刺指南</a>
    <a class="k8s-btn k8s-btn--ghost" href="课程大纲/">完整课程大纲</a>
  </div>
</div>

<div class="k8s-stats">
  <div class="k8s-stat">
    <div class="k8s-stat-num">19 章</div>
    <div class="k8s-stat-desc">10,400+ 行高密度原理教材与设计指南</div>
  </div>
  <div class="k8s-stat">
    <div class="k8s-stat-num">14 组 / 98 Lab</div>
    <div class="k8s-stat-desc">分级实验（67 必做 / 23 推荐 / 8 进阶）</div>
  </div>
  <div class="k8s-stat">
    <div class="k8s-stat-num">439 页</div>
    <div class="k8s-stat-desc">同一源码生成 PPTX + 网页课件</div>
  </div>
  <div class="k8s-stat">
    <div class="k8s-stat-num">100% CKA</div>
    <div class="k8s-stat-desc">五大考核域 + Gateway API / Helm v4</div>
  </div>
</div>

## 六阶段学习路线图

<div class="k8s-grid">
  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">阶段 01 · 基础与入门</span>
      <span class="k8s-card-cka">CKA 域 1 · 25%</span>
    </div>
    <h3>容器原理、架构与集群安装</h3>
    <ul>
      <li><a href="textbook/ch01-containers-and-cloud-native/">第 1 章 容器与云原生基础</a></li>
      <li><a href="textbook/ch02-kubernetes-overview-and-architecture/">第 2 章 Kubernetes 概述与架构</a></li>
      <li><a href="textbook/ch03-cluster-installation-and-configuration/">第 3 章 集群安装与配置</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/01-cluster-installation/">实验 01 集群安装</a> · <a href="slides/ch02/">第 2 章课件</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">阶段 02 · 工作负载与调度</span>
      <span class="k8s-card-cka">CKA 域 2 · 15%</span>
    </div>
    <h3>Pod、控制器、调度与配置治理</h3>
    <ul>
      <li><a href="textbook/ch04-pod-and-containers/">第 4 章 Pod 与容器</a><span class="k8s-tag-new">Sidecar GA</span></li>
      <li><a href="textbook/ch05-workload-controllers/">第 5 章 工作负载控制器</a></li>
      <li><a href="textbook/ch06-scheduling-and-pod-placement/">第 6 章 调度与 DRA</a></li>
      <li><a href="textbook/ch07-autoscaling-and-resource-governance/">第 7 章 自动扩缩与资源治理</a></li>
      <li><a href="textbook/ch08-configuration-management/">第 8 章 配置管理（ConfigMap / Secret / ESO）</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/02-pod/">02</a> · <a href="manual/03-workload-scheduling/">03</a> · <a href="manual/04-resource-scheduling/">04</a> · <a href="manual/05-performance-and-monitoring/">05</a> · <a href="manual/06-configmap-and-secret/">06</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">阶段 03 · 网络与存储</span>
      <span class="k8s-card-cka">CKA 域 3/4 · 30%</span>
    </div>
    <h3>Service、Gateway API 与持久化</h3>
    <ul>
      <li><a href="textbook/ch09-services-load-balancing-networking/">第 9 章 服务、负载均衡与网络</a><span class="k8s-tag-new">Gateway API</span></li>
      <li><a href="textbook/ch10-storage/">第 10 章 存储（Volume / PV / PVC / CSI）</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/07-network-and-service/">实验 07 网络与 Gateway API</a> · <a href="manual/08-storage/">实验 08 存储</a> · <a href="slides/ch09/">第 9 章课件</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">阶段 04 · 集群安全</span>
      <span class="k8s-card-cka">纵深防御体系</span>
    </div>
    <h3>RBAC、CEL 准入与集群加固</h3>
    <ul>
      <li><a href="textbook/ch11-authentication-and-authorization/">第 11 章 认证与授权（RBAC / OIDC）</a></li>
      <li><a href="textbook/ch12-admission-and-container-security/">第 12 章 准入控制与容器安全</a><span class="k8s-tag-new">CEL GA</span></li>
      <li><a href="textbook/ch13-cluster-security-hardening/">第 13 章 集群安全加固（TLS / KMS v2 / 审计）</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/09-authentication-and-authorization/">实验 09 认证授权与安全加固（13 Lab）</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">阶段 05 · 集群运维与排障</span>
      <span class="k8s-card-cka">CKA 域 5 · 30%</span>
    </div>
    <h3>升级备份、可观测性与分层排障</h3>
    <ul>
      <li><a href="textbook/ch14-cluster-maintenance-and-operations/">第 14 章 集群维护与运维（v1.37→v1.38）</a></li>
      <li><a href="textbook/ch15-observability-monitoring-logging-events/">第 15 章 可观测性（OTel / LGTM）</a></li>
      <li><a href="textbook/ch16-troubleshooting-and-reliability/">第 16 章 故障排查与可靠性工程</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/12-cluster-maintenance/">实验 12 维护</a> · <a href="manual/10-troubleshooting/">实验 10 排障</a> · <a href="manual/14-observability-optional/">实验 14 监控</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">阶段 06 · 交付与 CKA 冲刺</span>
      <span class="k8s-card-cka">综合应用 + 认证</span>
    </div>
    <h3>Helm v4、GitOps、综合实战与备考</h3>
    <ul>
      <li><a href="textbook/ch17-helm-and-kustomize/">第 17 章 Helm v4 与 Kustomize</a><span class="k8s-tag-new">Helm v4</span></li>
      <li><a href="textbook/ch18-comprehensive-practical-wordpress/">第 18 章 综合实战：应用发布全流程</a></li>
      <li><a href="textbook/ch19-cka-exam-guide/">第 19 章 CKA 考试指南（2026/2027 新纲）</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/13-helm-delivery/">实验 13 Helm v4</a> · <a href="manual/11-wordpress-app/">实验 11 WordPress</a></div>
  </div>
</div>

## 快速入口

<div class="k8s-grid k8s-grid--2col">
  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">讲师授课</span>
      <span class="k8s-card-cka">紧凑班约 52h / 完整版约 98h</span>
    </div>
    <h3>直接开讲的三件套工作流</h3>
    <ul>
      <li>按 <a href="课程大纲/">课程大纲</a> 与 <a href="textbook/COURSE-OUTLINE/">教材↔实验映射</a> 规划课时，按 Lab 分级（67 必做 / 23 推荐 / 8 进阶）灵活取舍</li>
      <li>直接使用顶部 <strong>网页课件</strong>（支持 <kbd>F</kbd> 全屏 / <kbd>O</kbd> 缩略总览）或仓库 <code>ppt/</code> 下 439 页 PPTX 完整版授课</li>
      <li>课前按 <a href="manual/00-实验镜像清单/">实验镜像清单</a> 预拉国内镜像，确保课堂零卡顿</li>
    </ul>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">学员自学 / CKA 备考</span>
      <span class="k8s-card-cka">理论 → 实操 → 复盘</span>
    </div>
    <h3>高效通关路线</h3>
    <ul>
      <li><strong>先读原理</strong>：每章重点吃透“核心认知”“机制走查”与“生产避坑”，展开思考题原地折叠答案自测</li>
      <li><strong>再做实验</strong>：优先刷完所有“必做”Lab，关注每个命令后的“观察点”而非盲目复制</li>
      <li><strong>冲刺复习</strong>：善用 <a href="textbook/GLOSSARY/">术语表</a>、<a href="textbook/思考题参考答案/">思考题参考答案</a> 与 <a href="textbook/ch19-cka-exam-guide/">第 19 章 CKA 指南</a></li>
    </ul>
  </div>
</div>

---

> **版本与许可声明**：本课程 **v3.0** 已全量升级至 **Kubernetes v1.38 · containerd 2.2 · Calico v3.32+ · Gateway API（Envoy Gateway v1.10）· Helm v4.3** 基线并全面对齐 2026/2027 新版 CKA 考纲。本仓库采用 **CC BY-NC-ND 4.0**（署名-非商业-禁止演绎）许可协议。
"""
with open(os.path.join(DOCS, "index.md"), "w", encoding="utf-8") as fh:
    fh.write(index)

print("docs/ 已生成：",
      len(os.listdir(os.path.join(DOCS, "textbook"))), "教材文件 +",
      len(os.listdir(os.path.join(DOCS, "manual"))), "实验文件 + 现代云原生首页 + 设计系统样式")
