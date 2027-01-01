# -*- coding: utf-8 -*-
"""构建 GitHub Pages 文档站点：把教材/实验手册/大纲/答案/网页课件同步到 docs/ 目录
生成 Docsy 工程文档风首页、同步独立样式源文件 assets/extra.css 与 Mermaid 深浅双模适配脚本。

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


CERT_META_RE = re.compile(
    r'(<span\s+class="k8s-meta-label">认证标签</span>)'
    r'<span\s+class="k8s-meta-value">(.*?)</span>',
    re.DOTALL,
)


def render_cert_badges(match):
    label_html = match.group(1)
    raw = match.group(2).strip()
    note = ""
    m_note = re.match(r"^(.*?)[（(]([^）)]+)[）)]$", raw)
    if m_note:
        raw = m_note.group(1).strip()
        note = m_note.group(2).strip()

    tokens = [t.strip() for t in re.split(r"\s*[·•|/]\s*", raw) if t.strip()]
    # 合并被拆开的 "选修" + "AI"
    merged = []
    i = 0
    while i < len(tokens):
        if tokens[i] == "选修" and i + 1 < len(tokens) and tokens[i + 1].upper().startswith("AI"):
            merged.append(f"选修·{tokens[i + 1]}")
            i += 2
        else:
            merged.append(tokens[i])
            i += 1

    pills = []
    for tok in merged:
        low = tok.lower()
        if low == "core":
            cls = "k8s-cert-badge--core"
        elif low == "cka":
            cls = "k8s-cert-badge--cka"
        elif low == "ckad":
            cls = "k8s-cert-badge--ckad"
        elif low == "cks":
            cls = "k8s-cert-badge--cks"
        elif "ai" in low or "选修" in tok:
            cls = "k8s-cert-badge--ai"
        else:
            cls = "k8s-cert-badge--default"
        pills.append(f'<span class="k8s-cert-badge {cls}">{tok}</span>')

    if note:
        pills.append(f'<span class="k8s-cert-note">（{note}）</span>')

    return f'{label_html}<span class="k8s-meta-value k8s-meta-badges">{"".join(pills)}</span>'


def copy_md(src, dst_dir):
    os.makedirs(dst_dir, exist_ok=True)
    dst = os.path.join(dst_dir, os.path.basename(src))
    with open(src, "r", encoding="utf-8") as fh:
        content = fh.read()
    updated = CERT_META_RE.sub(render_cert_badges, content)
    with open(dst, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(updated)


# 1. 教材全部章节（按章节号排序）
tb_files = sorted(
    glob.glob(os.path.join(ROOT, "textbook", "ch*.md")),
    key=lambda p: int(re.search(r"ch(\d+)", os.path.basename(p)).group(1)),
)
for f in tb_files:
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

# 动态统计仓库实际规模（教材章节与行数 / 实验手册与 Lab 分级 / 课件总页数）
chapter_count = len(tb_files)
tb_lines = sum(
    len(open(p, "r", encoding="utf-8").read().splitlines()) for p in tb_files
)

mn_experiment_files = sorted(
    f for f in glob.glob(os.path.join(ROOT, "manual", "[0-9][0-9]-*.md"))
    if not os.path.basename(f).startswith("00-")
)
manual_count = len(mn_experiment_files)
lab_req = lab_rec = lab_opt = 0
lab_heading_re = re.compile(r"^##\s+Lab\s+\d+\b")
for p in mn_experiment_files:
    in_fence = False
    with open(p, "r", encoding="utf-8") as fh:
        for line in fh:
            if re.match(r"^```", line):
                in_fence = not in_fence
                continue
            if in_fence or not lab_heading_re.match(line):
                continue
            if "可选" in line or "进阶" in line:
                lab_opt += 1
            elif "推荐" in line:
                lab_rec += 1
            else:
                lab_req += 1
lab_total = lab_req + lab_rec + lab_opt

ch_slide_count = 0
for p in glob.glob(os.path.join(ROOT, "ppt", "ch*", "slide-*.js")):
    if re.match(r"^slide-\d+\.js$", os.path.basename(p)):
        ch_slide_count += 1
master_slide_count = 0
master_dir = os.path.join(ROOT, "ppt", "course-master")
if os.path.isdir(master_dir):
    master_slide_count = sum(
        1 for f in os.listdir(master_dir) if re.match(r"^slide-\d+\.js$", f)
    )
total_slide_count = ch_slide_count + master_slide_count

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

# 7. 同步独立样式源文件 assets/extra.css → docs/assets/extra.css（见 SITE-STYLE-GUIDE.md）
css_src = os.path.join(ROOT, "assets", "extra.css")
if not os.path.isfile(css_src):
    raise FileNotFoundError(f"缺少站点样式源文件: {css_src}")
shutil.copy2(css_src, os.path.join(DOCS, "assets", "extra.css"))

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

# 9. Kubernetes 官方 Docsy 风格首页（v4.0 · CKA + CKAD + CKS 三证合一 · 8 大模块路线图）
index = f"""---
hide:
  - navigation
  - toc
---

<div class="k8s-hero">
  <div class="k8s-pills">
    <span class="k8s-pill k8s-pill--accent">v4.0 · CKA + CKAD + CKS 三证合一</span>
    <span class="k8s-pill">Kubernetes v1.38</span>
    <span class="k8s-pill">Gateway API · Envoy Gateway v1.10 · Traefik</span>
    <span class="k8s-pill">Istio mTLS · Calico WireGuard · Falco</span>
    <span class="k8s-pill">Helm v4.3 · nerdctl + buildkitd</span>
  </div>
  <h1>Kubernetes 容器云原生实战课程</h1>
  <p>面向运维工程师、应用开发者、平台工程师与安全专家的“一核三轨”生产级一体化课程：<strong>{chapter_count} 章原理教材 + {manual_count} 组实验手册（{lab_total} Lab）+ {total_slide_count} 页一源双出课件</strong>，以声明式思维与纵深防御为主线，全面覆盖 Kubernetes v1.38 现代特性与 CKA / CKAD / CKS 三大官方认证考纲。</p>
  <div class="k8s-actions">
    <a class="k8s-btn k8s-btn--primary" href="textbook/ch01-containers-and-cloud-native/">从第 1 章开始学习 →</a>
    <a class="k8s-btn k8s-btn--ghost" href="textbook/ch25-cka-ckad-exam-guide/">CKA &amp; CKAD 双证指南</a>
    <a class="k8s-btn k8s-btn--ghost" href="textbook/ch26-cks-exam-guide/">CKS 安全专家指南</a>
    <a class="k8s-btn k8s-btn--ghost" href="课程大纲/">完整课程大纲</a>
  </div>
</div>

<div class="k8s-stats">
  <div class="k8s-stat">
    <div class="k8s-stat-num">{chapter_count} 章</div>
    <div class="k8s-stat-desc">{tb_lines:,} 行高密度原理教材与设计指南</div>
  </div>
  <div class="k8s-stat">
    <div class="k8s-stat-num">{manual_count} 组 / {lab_total} Lab</div>
    <div class="k8s-stat-desc">分级实验（{lab_req} 必做 / {lab_rec} 推荐 / {lab_opt} 进阶）</div>
  </div>
  <div class="k8s-stat">
    <div class="k8s-stat-num">{total_slide_count} 页</div>
    <div class="k8s-stat-desc">{ch_slide_count} 页正文 + {master_slide_count} 页母版 · 一源双出</div>
  </div>
  <div class="k8s-stat">
    <div class="k8s-stat-num">三证合一</div>
    <div class="k8s-stat-desc">CKA + CKAD + CKS 全覆盖（含选修 AI 算力）</div>
  </div>
</div>

## 八大模块学习路线图

<div class="k8s-grid">
  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">模块 01 · 基础与容器构建</span>
      <span class="k8s-card-cka">Core · CKAD · CKS</span>
    </div>
    <h3>容器镜像构建、架构与集群安装</h3>
    <ul>
      <li><a href="textbook/ch01-containers-and-cloud-native/">第 1 章 容器与云原生基础</a><span class="k8s-tag-new">nerdctl</span></li>
      <li><a href="textbook/ch02-kubernetes-overview-and-architecture/">第 2 章 Kubernetes 概述与架构</a></li>
      <li><a href="textbook/ch03-cluster-installation-and-configuration/">第 3 章 集群安装与配置</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/01-container-image-build/">实验 01 镜像构建</a> · <a href="manual/03-cluster-installation/">实验 03 集群安装</a> · <a href="slides/ch02/">第 2 章课件</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">模块 02 · 工作负载与配置</span>
      <span class="k8s-card-cka">Core · CKA · CKAD</span>
    </div>
    <h3>Pod、控制器、调度、扩缩与配置</h3>
    <ul>
      <li><a href="textbook/ch04-pod-and-containers/">第 4 章 Pod 与容器</a><span class="k8s-tag-new">Sidecar GA</span></li>
      <li><a href="textbook/ch05-workload-controllers/">第 5 章 工作负载控制器</a></li>
      <li><a href="textbook/ch06-scheduling-and-pod-placement/">第 6 章 调度器与高级调度策略</a></li>
      <li><a href="textbook/ch07-autoscaling-and-resource-governance/">第 7 章 自动扩缩与资源治理</a></li>
      <li><a href="textbook/ch08-configuration-management/">第 8 章 配置管理（ConfigMap / Secret / ESO）</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/04-pod/">04</a> · <a href="manual/05-workload-controllers/">05</a> · <a href="manual/06-resource-scheduling/">06</a> · <a href="manual/07-autoscaling-and-resources/">07</a> · <a href="manual/08-configmap-and-secret/">08</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">模块 03 · 网络与存储</span>
      <span class="k8s-card-cka">Core · 三证通用</span>
    </div>
    <h3>Service、Gateway API、Ingress TLS 与 CSI</h3>
    <ul>
      <li><a href="textbook/ch09-internal-networking-service-dns/">第 9 章 集群内部网络、Service 与 CoreDNS</a></li>
      <li><a href="textbook/ch10-gateway-ingress-and-networkpolicy/">第 10 章 南北向流量与 NetworkPolicy</a><span class="k8s-tag-new">Gateway + Traefik</span></li>
      <li><a href="textbook/ch11-storage/">第 11 章 持久化存储与 CSI</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/09-service-and-dns/">09 Service/DNS</a> · <a href="manual/10-gateway-ingress-networkpolicy/">10 Gateway/TLS/NP</a> · <a href="manual/11-storage/">11 存储</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">模块 04 · 安全基础</span>
      <span class="k8s-card-cka">Core · 三证通用</span>
    </div>
    <h3>RBAC、SA 最小权限与准入控制</h3>
    <ul>
      <li><a href="textbook/ch12-authentication-and-authorization/">第 12 章 认证、授权（RBAC）与 SA 最小权限</a></li>
      <li><a href="textbook/ch13-admission-and-container-security/">第 13 章 准入控制（PSA / CEL）与容器安全</a><span class="k8s-tag-new">CEL GA</span></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/12-authentication-and-authorization/">12 认证授权与 Headlamp</a> · <a href="manual/13-admission-and-container-security/">13 准入与容器安全</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">模块 05 · CKS 安全专家进阶</span>
      <span class="k8s-card-cka">CKS 核心域</span>
    </div>
    <h3>CIS 加固、内核沙箱、供应链与取证</h3>
    <ul>
      <li><a href="textbook/ch14-cluster-security-hardening-and-cis/">第 14 章 集群安全加固与 CIS 合规</a></li>
      <li><a href="textbook/ch15-os-kernel-sandbox-and-mtls/">第 15 章 OS、内核加固与微服务隔离</a><span class="k8s-tag-new">mTLS</span></li>
      <li><a href="textbook/ch16-supply-chain-security/">第 16 章 容器与软件供应链安全</a><span class="k8s-tag-new">Trivy/Cosign</span></li>
      <li><a href="textbook/ch17-runtime-security-and-forensics/">第 17 章 运行时威胁检测与应急取证</a><span class="k8s-tag-new">Falco</span></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/14-cluster-security-hardening/">14</a> · <a href="manual/15-os-kernel-sandbox-mtls/">15</a> · <a href="manual/16-supply-chain-security/">16</a> · <a href="manual/17-runtime-security-forensics/">17</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">模块 06 · 集群运维与排障</span>
      <span class="k8s-card-cka">CKA · CKAD · CKS</span>
    </div>
    <h3>升级迁移、可观测性与五层排障</h3>
    <ul>
      <li><a href="textbook/ch18-cluster-maintenance-and-api-migration/">第 18 章 集群运维、升级与 API 弃用迁移</a></li>
      <li><a href="textbook/ch19-observability-monitoring-logging-events/">第 19 章 可观测性（OTel / LGTM）</a></li>
      <li><a href="textbook/ch20-troubleshooting-and-reliability/">第 20 章 故障排查与可靠性工程</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/18-cluster-maintenance/">18 维护升级</a> · <a href="manual/19-observability-optional/">19 监控（可选）</a> · <a href="manual/20-troubleshooting/">20 排障</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">模块 07 · 交付与平台扩展</span>
      <span class="k8s-card-cka">Core · CKA · CKAD</span>
    </div>
    <h3>Helm v4、Kustomize、CRD 与 GitOps</h3>
    <ul>
      <li><a href="textbook/ch21-helm-and-kustomize/">第 21 章 Helm v4 与 Kustomize</a><span class="k8s-tag-new">Helm v4</span></li>
      <li><a href="textbook/ch22-crd-operator-and-gitops/">第 22 章 平台扩展（CRD / Operator）与 GitOps</a><span class="k8s-tag-new">Argo CD</span></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/21-helm-and-kustomize/">21 Helm v4/Kustomize</a> · <a href="manual/22-crd-operator-gitops/">22 CRD/Operator/GitOps</a></div>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">模块 08 · 综合、AI 与三证冲刺</span>
      <span class="k8s-card-cka">综合 + 选修 + 认证</span>
    </div>
    <h3>端到端合规发布、DRA 与三证备考</h3>
    <ul>
      <li><a href="textbook/ch23-comprehensive-practical-wordpress/">第 23 章 综合实战：安全合规企业级发布</a></li>
      <li><a href="textbook/ch24-ai-workloads-dra-and-scheduling/">第 24 章 【选修】AI 算力与异构调度</a><span class="k8s-tag-new">DRA</span></li>
      <li><a href="textbook/ch25-cka-ckad-exam-guide/">第 25 章 CKA &amp; CKAD 双证考试指南</a></li>
      <li><a href="textbook/ch26-cks-exam-guide/">第 26 章 CKS 安全专家考试指南</a></li>
    </ul>
    <div class="k8s-card-foot">配套实验：<a href="manual/23-wordpress-app/">23 WordPress</a> · <a href="manual/24-ai-dra-optional/">24 AI DRA（可选）</a> · <a href="slides/ch25/">Ch25 课件</a> · <a href="slides/ch26/">Ch26 课件</a></div>
  </div>
</div>

## 快速入口

<div class="k8s-grid k8s-grid--2col">
  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">讲师授课</span>
      <span class="k8s-card-cka">CKA 56–96h · CKAD 52h · 全栈 136h</span>
    </div>
    <h3>直接开讲的三件套工作流</h3>
    <ul>
      <li>按 <a href="课程大纲/">课程大纲</a> 与 <a href="textbook/COURSE-OUTLINE/">教材↔实验映射</a> 规划课时，按 Lab 分级（{lab_req} 必做 / {lab_rec} 推荐 / {lab_opt} 进阶）灵活取舍</li>
      <li>直接使用顶部 <strong>网页课件</strong>（支持 <kbd>N</kbd> 讲师逐字备注 / <kbd>F</kbd> 全屏 / <kbd>O</kbd> 总览）或仓库 <code>ppt/</code> 下 {total_slide_count} 页完整版 PPTX 授课</li>
      <li>课前按 <a href="manual/00-实验镜像清单/">实验镜像清单</a> 预拉国内镜像，确保课堂零卡顿</li>
    </ul>
  </div>

  <div class="k8s-card">
    <div class="k8s-card-head">
      <span class="k8s-card-stage">学员自学 / 三证备考</span>
      <span class="k8s-card-cka">理论 → 实操 → 复盘</span>
    </div>
    <h3>高效通关路线</h3>
    <ul>
      <li><strong>先读原理</strong>：每章吃透“核心认知”“机制走查”与“生产避坑”，展开思考题原地折叠答案自测</li>
      <li><strong>再做实验</strong>：优先刷完所有“必做”Lab，关注每个命令后的“观察点”而非盲目复制</li>
      <li><strong>冲刺复习</strong>：善用 <a href="textbook/GLOSSARY/">术语表</a>、<a href="textbook/思考题参考答案/">思考题参考答案</a>、<a href="textbook/ch25-cka-ckad-exam-guide/">第 25 章 CKA/CKAD 指南</a> 与 <a href="textbook/ch26-cks-exam-guide/">第 26 章 CKS 指南</a></li>
    </ul>
  </div>
</div>

---

> **版本与许可声明**：本课程 **v4.0（一核三轨 · 三证合一）** 基于 **Kubernetes v1.38.0 · containerd 2.4.x · Ubuntu 24.04 LTS · Calico v3.32.4 · Envoy Gateway v1.10.0 · Traefik · Helm v4.3.3** 基线构建，全面对齐 CNCF 官方 CKA / CKAD / CKS 最新考纲。本仓库采用 **CC BY-NC-ND 4.0**（署名-非商业-禁止演绎）许可协议。
"""
with open(os.path.join(DOCS, "index.md"), "w", encoding="utf-8") as fh:
    fh.write(index)

llms_txt = f"""# Kubernetes 容器云原生实战课程（v4.0 · CKA + CKAD + CKS 三证合一）

> 面向运维工程师、应用开发者、平台工程师与安全专家的生产级一体化实战课程：{chapter_count} 章原理教材 + {manual_count} 组实验手册（{lab_total} Lab）+ {total_slide_count} 页一源双出课件，基于 Kubernetes v1.38 / Gateway API / Envoy Gateway / Traefik / Istio mTLS / Calico / Falco / Helm v4，全面覆盖 CKA / CKAD / CKS 三大官方认证考纲。

- 主站点：https://k8s.huaqloud.com/
- 站点地图：https://k8s.huaqloud.com/sitemap.xml
- 开源仓库：https://github.com/cloudzun/k8s-course
- 作者与讲师：程尊华（企业级 AI 与云原生实战讲师，常驻上海）
- 联系与内训合作：info@cloudzun.com · 微信 `flagzun`
- 讲师官网：https://www.huaqloud.com/ · https://www.cloudzun.com/
- 许可协议：CC BY-NC-ND 4.0

## 核心入口

- [课程首页](https://k8s.huaqloud.com/): v4.0 三证合一全景路线图与版本基线
- [完整课程大纲](https://k8s.huaqloud.com/%E8%AF%BE%E7%A8%8B%E5%A4%A7%E7%BA%B2/): 课程目标、受众、三层目录与教学考核安排
- [教材与实验映射](https://k8s.huaqloud.com/textbook/COURSE-OUTLINE/): 26 章教材与 23 组实验对应关系
- [术语表](https://k8s.huaqloud.com/textbook/GLOSSARY/): Kubernetes 与云原生核心术语索引
- [实验镜像清单](https://k8s.huaqloud.com/manual/00-%E5%AE%9E%E9%AA%8C%E9%95%9C%E5%83%8F%E6%B8%85%E5%8D%95/): 实验环境所需容器镜像清单

## 26 章教材核心目录

- [第 1 章 容器与云原生基础](https://k8s.huaqloud.com/textbook/ch01-containers-and-cloud-native/)
- [第 2 章 Kubernetes 概述与架构](https://k8s.huaqloud.com/textbook/ch02-kubernetes-overview-and-architecture/)
- [第 3 章 集群安装与配置](https://k8s.huaqloud.com/textbook/ch03-cluster-installation-and-configuration/)
- [第 4 章 Pod 与容器](https://k8s.huaqloud.com/textbook/ch04-pod-and-containers/)
- [第 5 章 工作负载控制器](https://k8s.huaqloud.com/textbook/ch05-workload-controllers/)
- [第 6 章 调度与 Pod 放置](https://k8s.huaqloud.com/textbook/ch06-scheduling-and-pod-placement/)
- [第 7 章 自动扩缩与资源治理](https://k8s.huaqloud.com/textbook/ch07-autoscaling-and-resource-governance/)
- [第 8 章 配置管理](https://k8s.huaqloud.com/textbook/ch08-configuration-management/)
- [第 9 章 集群内网络 Service 与 DNS](https://k8s.huaqloud.com/textbook/ch09-internal-networking-service-dns/)
- [第 10 章 Gateway API、Ingress 与 NetworkPolicy](https://k8s.huaqloud.com/textbook/ch10-gateway-ingress-and-networkpolicy/)
- [第 11 章 存储](https://k8s.huaqloud.com/textbook/ch11-storage/)
- [第 12 章 认证与授权](https://k8s.huaqloud.com/textbook/ch12-authentication-and-authorization/)
- [第 13 章 准入与容器安全](https://k8s.huaqloud.com/textbook/ch13-admission-and-container-security/)
- [第 14 章 集群安全加固与 CIS](https://k8s.huaqloud.com/textbook/ch14-cluster-security-hardening-and-cis/)
- [第 15 章 OS 内核隔离、沙箱与 mTLS](https://k8s.huaqloud.com/textbook/ch15-os-kernel-sandbox-and-mtls/)
- [第 16 章 供应链安全](https://k8s.huaqloud.com/textbook/ch16-supply-chain-security/)
- [第 17 章 运行时安全与取证](https://k8s.huaqloud.com/textbook/ch17-runtime-security-and-forensics/)
- [第 18 章 集群维护与 API 迁移](https://k8s.huaqloud.com/textbook/ch18-cluster-maintenance-and-api-migration/)
- [第 19 章 可观测性（监控、日志与事件）](https://k8s.huaqloud.com/textbook/ch19-observability-monitoring-logging-events/)
- [第 20 章 故障排查与可靠性](https://k8s.huaqloud.com/textbook/ch20-troubleshooting-and-reliability/)
- [第 21 章 Helm 与 Kustomize](https://k8s.huaqloud.com/textbook/ch21-helm-and-kustomize/)
- [第 22 章 CRD、Operator 与 GitOps](https://k8s.huaqloud.com/textbook/ch22-crd-operator-and-gitops/)
- [第 23 章 综合实战 WordPress](https://k8s.huaqloud.com/textbook/ch23-comprehensive-practical-wordpress/)
- [第 24 章 AI 工作负载、DRA 与调度](https://k8s.huaqloud.com/textbook/ch24-ai-workloads-dra-and-scheduling/)
- [第 25 章 CKA & CKAD 双证备考指南](https://k8s.huaqloud.com/textbook/ch25-cka-ckad-exam-guide/)
- [第 26 章 CKS 安全专家备考指南](https://k8s.huaqloud.com/textbook/ch26-cks-exam-guide/)
"""
with open(os.path.join(DOCS, "llms.txt"), "w", encoding="utf-8") as fh:
    fh.write(llms_txt)

robots_txt = "User-agent: *\nAllow: /\nSitemap: https://k8s.huaqloud.com/sitemap.xml\n"
with open(os.path.join(DOCS, "robots.txt"), "w", encoding="utf-8") as fh:
    fh.write(robots_txt)

print(
    "docs/ 已生成：",
    len(os.listdir(os.path.join(DOCS, "textbook"))), "教材文件 +",
    len(os.listdir(os.path.join(DOCS, "manual"))), "实验文件 |",
    f"{chapter_count} 章 ({tb_lines} 行) / {manual_count} 组实验 ({lab_total} Lab: 必做{lab_req}/推荐{lab_rec}/进阶{lab_opt}) / {total_slide_count} 页课件",
)
