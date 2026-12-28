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

# 4. 课程大纲
copy_md(os.path.join(ROOT, "课程大纲.md"), DOCS)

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

# 7. 现代云原生设计系统 CSS（浅色/深色双模 Token + 首页卡片 + 章节速览卡 + 语义提示块 + 课件容器）
extra_css = r"""/* ==========================================================================
   Kubernetes 容器云原生实战课程 · 现代云原生设计系统 (v3.0)
   ========================================================================== */

:root {
  --k8s-primary: #326ce5;
  --k8s-primary-dark: #1d4ed8;
  --k8s-primary-soft: #eef4ff;
  --k8s-accent: #0ea5e9;
  --k8s-success: #059669;
  --k8s-warn: #d97706;
  --k8s-danger: #dc2626;
  --k8s-surface: #ffffff;
  --k8s-surface-alt: #f8fafc;
  --k8s-border: #e2e8f0;
  --k8s-text: #0f172a;
  --k8s-text-muted: #475569;
  --k8s-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 6px 18px rgba(15, 23, 42, 0.04);
  --k8s-shadow-hover: 0 6px 24px rgba(50, 108, 229, 0.14);

  --md-primary-fg-color: #326ce5;
  --md-primary-fg-color--light: #5b8ef0;
  --md-primary-fg-color--dark: #1e40af;
  --md-accent-fg-color: #2563eb;
  --md-text-font: "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif;
  --md-code-font: "JetBrains Mono", "Fira Code", "SFMono-Regular", Consolas, "Liberation Mono", monospace;
}

[data-md-color-scheme="slate"] {
  --k8s-primary: #60a5fa;
  --k8s-primary-dark: #3b82f6;
  --k8s-primary-soft: rgba(50, 108, 229, 0.16);
  --k8s-surface: #111827;
  --k8s-surface-alt: #1e293b;
  --k8s-border: #334155;
  --k8s-text: #f1f5f9;
  --k8s-text-muted: #94a3b8;
  --k8s-shadow: 0 2px 12px rgba(0, 0, 0, 0.32);
  --k8s-shadow-hover: 0 8px 28px rgba(96, 165, 250, 0.18);

  --md-default-bg-color: #0b1120;
  --md-primary-fg-color: #1e3a8a;
  --md-accent-fg-color: #60a5fa;
}

/* 顶部导航微磨砂质感 */
.md-header {
  box-shadow: 0 1px 0 var(--k8s-border);
}
.md-tabs {
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}

/* 正文排版精细化 */
.md-typeset {
  font-size: 0.78rem;
  line-height: 1.78;
}
.md-typeset h1 {
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--k8s-text);
  margin-bottom: 0.9rem;
}
.md-typeset h2 {
  font-weight: 700;
  letter-spacing: -0.015em;
  padding-bottom: 0.35rem;
  border-bottom: 1px solid var(--k8s-border);
  margin-top: 2rem;
}
.md-typeset h3 {
  font-weight: 650;
  margin-top: 1.4rem;
}

/* 表格升级 */
.md-typeset table:not([class]) {
  font-size: 0.84em;
  border: 1px solid var(--k8s-border);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}
.md-typeset table:not([class]) th {
  background: var(--k8s-surface-alt);
  color: var(--k8s-text);
  font-weight: 700;
  border-bottom: 1px solid var(--k8s-border);
}
.md-typeset table:not([class]) tr:hover td {
  background: var(--k8s-primary-soft);
}

/* 代码块升级 */
.md-typeset pre > code {
  max-height: 520px;
  overflow: auto;
  border-radius: 10px;
  font-size: 0.82em;
  line-height: 1.55;
}
.md-typeset .highlight {
  border-radius: 10px;
  border: 1px solid var(--k8s-border);
  overflow: hidden;
}

/* Admonition / 折叠答案升级 */
.md-typeset .admonition,
.md-typeset details {
  border-radius: 10px;
  border-width: 1px;
  border-left-width: 4px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
  font-size: 0.92em;
}
.md-typeset .admonition-title,
.md-typeset summary {
  font-weight: 700;
}

/* Mermaid 图表容器与深色模式文字可读性兜底 */
.mermaid {
  background: var(--k8s-surface);
  border: 1px solid var(--k8s-border);
  border-radius: 12px;
  padding: 1rem 0.75rem;
  margin: 1.2rem 0;
  text-align: center;
  overflow-x: auto;
}
[data-md-color-scheme="slate"] .mermaid {
  background: #f8fafc;
  border-color: #334155;
}

/* ---------- 章节顶部学习导航卡 (.k8s-chapter-meta) ---------- */
.k8s-chapter-meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.7rem;
  padding: 0.95rem 1.1rem;
  margin: 0.8rem 0 1.4rem;
  background: linear-gradient(135deg, var(--k8s-primary-soft), var(--k8s-surface-alt));
  border: 1px solid var(--k8s-border);
  border-left: 4px solid var(--k8s-primary);
  border-radius: 12px;
}
.k8s-meta-item {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}
.k8s-meta-label {
  font-size: 0.68rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--k8s-text-muted);
}
.k8s-meta-value {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--k8s-text);
}
.k8s-meta-value a {
  text-decoration: none;
  color: var(--k8s-primary);
}
.k8s-meta-value a:hover {
  text-decoration: underline;
}

/* ---------- 首页 Hero & 卡片网格 ---------- */
.k8s-hero {
  position: relative;
  padding: 2.2rem 2rem 2rem;
  margin: 0 0 1.8rem;
  border-radius: 18px;
  background: radial-gradient(circle at top right, rgba(50, 108, 229, 0.22), transparent 55%),
              linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #2563eb 100%);
  color: #ffffff;
  overflow: hidden;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
}
.k8s-hero h1 {
  color: #ffffff !important;
  font-size: 1.9rem;
  margin: 0.5rem 0 0.75rem;
  line-height: 1.25;
}
.k8s-hero p {
  color: rgba(241, 245, 249, 0.92);
  font-size: 0.86rem;
  max-width: 720px;
  margin: 0 0 1.25rem;
}
.k8s-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-bottom: 0.6rem;
}
.k8s-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem 0.65rem;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.24);
  backdrop-filter: blur(4px);
}
.k8s-pill--accent {
  background: rgba(16, 185, 129, 0.25);
  border-color: rgba(52, 211, 153, 0.5);
}
.k8s-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
}
.k8s-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.55rem 1.15rem;
  border-radius: 10px;
  font-weight: 700;
  font-size: 0.78rem;
  text-decoration: none !important;
  transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}
.k8s-btn--primary {
  background: #ffffff;
  color: #1e3a8a !important;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.16);
}
.k8s-btn--primary:hover {
  transform: translateY(-1px);
  background: #eff6ff;
}
.k8s-btn--ghost {
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff !important;
  border: 1px solid rgba(255, 255, 255, 0.3);
}
.k8s-btn--ghost:hover {
  background: rgba(255, 255, 255, 0.22);
  transform: translateY(-1px);
}

/* 指标统计条 */
.k8s-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.85rem;
  margin: 0 0 2rem;
}
.k8s-stat {
  background: var(--k8s-surface);
  border: 1px solid var(--k8s-border);
  border-radius: 12px;
  padding: 0.9rem 1rem;
  box-shadow: var(--k8s-shadow);
}
.k8s-stat-num {
  font-size: 1.35rem;
  font-weight: 800;
  color: var(--k8s-primary);
  line-height: 1.2;
}
.k8s-stat-desc {
  font-size: 0.72rem;
  color: var(--k8s-text-muted);
  margin-top: 0.25rem;
}

/* 6 阶段学习路径卡片网格（桌面严格 3×2 对称排版） */
.k8s-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem;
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
  border-radius: 14px;
  padding: 1.1rem 1.2rem;
  box-shadow: var(--k8s-shadow);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}
.k8s-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--k8s-shadow-hover);
  border-color: var(--k8s-primary);
}
.k8s-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  margin-bottom: 0.55rem;
}
.k8s-card-stage {
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--k8s-primary);
  background: var(--k8s-primary-soft);
  padding: 0.16rem 0.55rem;
  border-radius: 6px;
  white-space: nowrap;
}
.k8s-card-cka {
  font-size: 0.66rem;
  font-weight: 600;
  color: var(--k8s-text-muted);
  white-space: nowrap;
}
.k8s-card h3 {
  margin: 0.1rem 0 0.5rem !important;
  font-size: 0.95rem !important;
  color: var(--k8s-text);
}
.k8s-card ul {
  margin: 0 0 0.75rem !important;
  padding-left: 1.05rem !important;
  font-size: 0.76rem;
  flex: 1;
}
.k8s-card li {
  margin: 0.22rem 0 !important;
}
.k8s-card-foot {
  padding-top: 0.6rem;
  border-top: 1px dashed var(--k8s-border);
  font-size: 0.72rem;
  color: var(--k8s-text-muted);
}
.k8s-tag-new {
  display: inline-block;
  font-size: 0.62rem;
  font-weight: 700;
  padding: 0.05rem 0.4rem;
  margin-left: 0.35rem;
  border-radius: 4px;
  background: #dbeafe;
  color: #1d4ed8;
  vertical-align: middle;
}
[data-md-color-scheme="slate"] .k8s-tag-new {
  background: rgba(59, 130, 246, 0.28);
  color: #93c5fd;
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
  border-radius: 10px;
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
  border-radius: 7px;
  font-weight: 600;
  text-decoration: none;
  border: 1px solid var(--k8s-border);
  background: var(--k8s-surface);
  color: var(--k8s-text);
  transition: border-color 0.15s ease, color 0.15s ease;
}
.slide-toolbar a.slide-action-btn--primary {
  background: var(--k8s-primary);
  border-color: var(--k8s-primary);
  color: #ffffff;
}
.slide-toolbar a.slide-action-btn:hover {
  border-color: var(--k8s-primary);
  color: var(--k8s-primary);
}
.slide-toolbar a.slide-action-btn--primary:hover {
  color: #ffffff;
  opacity: 0.92;
}
.slide-frame-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  min-height: 420px;
  border: 1px solid var(--k8s-border);
  border-radius: 12px;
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

# 9. 现代云原生风格首页（Hero + 统计条 + 6 阶段学习路径卡片 + 双角色入口）
index = """---
hide:
  - navigation
  - toc
---

<div class="k8s-hero">
  <div class="k8s-pills">
    <span class="k8s-pill k8s-pill--accent">v3.0 全量升级完成</span>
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

## 🗺️ 六阶段学习路线图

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
      <li><a href="textbook/ch04-pod-and-containers/">第 4 章 Pod 与容器</a><span class="k8s-tag-new">Sidecar GA</span> · <a href="textbook/ch05-workload-controllers/">第 5 章 控制器</a></li>
      <li><a href="textbook/ch06-scheduling-and-pod-placement/">第 6 章 调度与 DRA</a> · <a href="textbook/ch07-autoscaling-and-resource-governance/">第 7 章 原地扩缩</a></li>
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

## 🚀 快速入口

<div class="k8s-grid k8s-grid--2col">
  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">讲师授课</span>
      <span class="k8s-card-cka">约 52 学时</span>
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
      <li><strong>先读原理</strong>：每章重点吃透「核心认知」「机制走查」与「生产避坑」，展开思考题原地折叠答案自测</li>
      <li><strong>再做实验</strong>：优先刷完所有「必做」Lab，关注每个命令后的「观察点」而非盲目复制</li>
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
