# agent.md — AI 协作代理工作约定

> 本文件是维护本课程包（教材 / 实验手册 / 课件 / 大纲 / 构建流水线）的 AI 代理或协作者的**工作契约**。动手前先读本文件与对应 STYLE-GUIDE；任何实质性修改完成后必须更新 `CHANGELOG.md` 并通过 `ci/ci_validate.py`。
> - **正在接手国内云（阿里云 / 华为云）实测任务？** → 直接跳到 **第 10 节 “国内云主机实测交接指南”**，按已测/待测边界、9 项国内必测清单与脱敏回填流程执行。
> - **正在查阅 v4.0 三证合一重构蓝图与后续演进？** → 先阅读仓库根目录的 [`ROADMAP-v4.0.md`](ROADMAP-v4.0.md)（26 章 8 大模块 1:1 架构与 Kubernetes v1.39/v1.40 追踪清单）。
> - **定期升级教材基线？** → 直接跳到 **第 7 节 “教材更新指南”**，按版本基线快照、易过时清单、数据源与验证流程执行。

## 1. 仓库定位

本仓库 `k8s-course/` 是一套完整的 Kubernetes **“一核三轨”三证合一（CKA + CKAD + CKS）** 授课课程包（**v4.0**），采用**一源多出**交付架构：**教材（`textbook/`，26 章 / 8 大模块）+ 实验手册（`manual/`，23 本 / 130 Lab，与教材 1:1 编号对齐）+ 授课课件（`ppt/`，`ch01`–`ch26` 540 页正文 + 4 页母版 = 544 页）+ 自动化站点与标准合集（`scripts/`）**。三件套关系：

- **教材**：讲 “是什么、为什么”（概念、原理、设计决策、生产基线、排障微案例）
- **实验手册**：讲 “怎么做”（六要素结构：目标 / 验证概念 / 配置要点 / 观察点 / 清理 / 本章小结）——**实验手册从属于教材，不是教材的扩展说明**（Ch02、Ch25、Ch26 无独立实验手册）
- **课件**：授课 PPTX 与 reveal.js 网页课件同源生成，内容忠实教材（保留术语与概念），由 `ppt/shared/` 共享设计系统 + 各章 `slide-NN.js` + 回归教材的讲师逐字口播备注 `notes.js` 驱动
- **课程大纲.md**：对外交付的标准模式大纲（概述 / 目标 / 受众 / 四级目录 / 教学安排 / 三证考核），章节结构或 Lab 数量变更时必须同步

## 2. 关键规范文件（修改前必读）

| 文件 | 约束内容 |
|---|---|
| `ROADMAP-v4.0.md` | **v4.0 三证合一重构蓝图**（一核三轨定位、4 项锁定决策、26 章 8 大模块 1:1 映射、v1.39/v1.40 追踪清单） |
| `SITE-STYLE-GUIDE.md` / `assets/extra.css` | **全站样式与排版规范**（对标 `kubernetes.io/docs/` Docsy 视觉 Token、独立 CSS 源文件、MkDocs `sane_lists`/`toc_depth=4` 配置与 8 条全站 Markdown 硬性排版规范） |
| `manual/STYLE-GUIDE.md` | 实验六要素、**实验分级标注体系 §2.2.1**（必做 / 推荐 / 可选·进阶，标注在分级表 + Lab 标题 + 小结级别列 三处）、语义化 Admonition、fence 偶数等 |
| `textbook/TEXTBOOK-STYLE-GUIDE.md` | 教材只写 what/why；章节 `k8s-chapter-meta` 导航卡（含认证标签）；术语统一查 `GLOSSARY.md`；折叠参考答案与站内链接规范 |
| `textbook/mermaid_specification.md` | 教材图表 Mermaid 规范（配色 / 模板 / 读图要点） |
| `课程大纲.md` / `textbook/COURSE-OUTLINE.md` | 章节 ↔ 实验 ↔ 课件 ↔ CKA/CKAD/CKS 映射（改章节结构或 Lab 数时同步更新） |

## 3. 硬性约定

1. **CHANGELOG 留痕**：每次实质性修改在 `CHANGELOG.md` 追加记录（版本号递增）。格式：做了什么 + 为什么 + 验证结果。
2. **严禁 LaTeX 数学语法**：全仓库 Markdown 禁止使用 `$...$` 行内/块级公式，复杂度与公式一律使用反引号（如 `` `O(n)` ``）。
3. **中文引号统一**：正文与 PPT 一律使用 “ ”，禁用「」。
4. **fence 偶数与 UTF-8 无 BOM**：改任何 `.md` 后确认代码围栏 `` ``` `` 数量为偶数，写入 UTF-8 无 BOM。
5. **不改用户已锁定的决策**（红线，见第 8 节）。
6. **实测纪律**：标准上游链路（GCP 3 节点 Kubernetes `v1.38.0`）已于 `v3.0.1` 完成基础链路实测回填；未经真实环境验证的新增 CKAD/CKS 实验与国内镜像加速项必须显式保留 `⏳` 标注，**严禁伪造未实测的终端输出**。脱敏统一 `node1/node2/node3` 与 `192.168.0.11/12/13`。
7. **CI 门禁**：交付前执行 `python3 ci/ci_validate.py`（无 `python-pptx` 时可加 `--skip-pptx`），确保 5 项校验无阻断性错误。
8. **镜像改动**：涉及镜像（换 tag / 新增 / 移除）必须同步更新 `manual/00-实验镜像清单.md`。
9. **三件套联动**：改核心概念 → 教材 / 实验 / 课件（含 `notes.js`）/ 大纲对应内容联动更新，禁止割裂。

## 4. 课件与一源多出工程流水线

### 4.1 课件源码、共享设计系统与讲师备注（`ppt/`）

- **共享设计系统**：`ppt/shared/` 下包含 `tokens.js`（现代云原生配色与尺寸 Token）、`components.js`（通用组件库）、`common.js`（统一导出入口）、`notes.js`（统一讲师备注加载与注入器）。后续新增或重构页面优先复用共享设计系统。
- **讲师逐字口播备注**：`ppt/course-master/notes.js` 与 `ppt/ch01`–`ch26/notes.js`（共 27 份文件、544 页全覆盖），全部回归对应教材全文写成**可直接张口念给学生听的第一人称逐字稿**（严禁使用 `【讲解要点】` 等提纲标签或第三人称舞台说明）。编译分章 PPTX、完整版 PPTX 与网页课件时会自动注入。
- **单章编译 PPTX**：在对应 `ppt/chXX/` 目录运行 `node compile.js`（依赖 `pptxgenjs@4`）。
- **页面规范**：
  - 坐标系 10×5.625 英寸（LAYOUT_16x9），所有元素必须在画布内，0 越界
  - 标题**不带 “x.x / x.x.x” 章节编号前缀**（分隔页大节号为版式元素，保留）
  - 中文引号一律用 “ ”；底部金句条 `calloutBar` 克制使用（每章 ≤3 处）
  - 实验相关只标 “（实验 NN）”，不堆砌实验命令步骤

### 4.2 自动化脚本（`scripts/`）

| 脚本 | 职责 | 常用命令 |
|---|---|---|
| `scripts/merge_ppt.js` | 直接从 `ppt/course-master` 与 `ppt/ch01`–`ch26` 源码（含 `notes.js`）合成全课程 544 页完整版 PPTX | `node scripts/merge_ppt.js` |
| `scripts/render_slides.js` | 直接复用 `ppt/ch01`–`ch26/slide-NN.js` 与 `notes.js`，渲染为 reveal.js 网页课件 HTML（内置快捷键 `N` 讲师备注面板，输出至 `build/slides/`） | `node scripts/render_slides.js` |
| `scripts/build_docs.py` | 实时扫描教材/实验/课件统计规模，同步 `textbook/`、`manual/`、`课程大纲.md`（注入隐藏左侧导航栏 frontmatter）、`assets/extra.css`、`build/slides/` 与 `assets/reveal/` 到 `docs/`，生成 v4.0 8 大模块首页 | `python3 scripts/build_docs.py` |
| `scripts/export_standard_md.py` | **一源多出降级转译**：将 MkDocs Material 扩展语法（`!!!`、`???`、`===`、`<div class="k8s-chapter-meta">`）自动降级为飞书/GitHub 兼容标准 Markdown，动态标题输出到 `合集/` | `python3 scripts/export_standard_md.py` |
| `ci/ci_validate.py` | 五重校验：① fence 偶数 ② 敏感信息扫描 ③ PPTX 越界 ④ LaTeX/损坏字符巡检 ⑤ 实验 Lab 编号连续性 | `python3 ci/ci_validate.py [--skip-pptx]` |

> 注：`docs/`、`site/`、`build/` 为构建产物，改动时永远改源文件，不要直接手改生成目录。

## 5. 站内链接与 MkDocs Material 扩展约定

- **顶部学习导航卡**：每章教材与每个实验顶部放置统一结构的 `<div class="k8s-chapter-meta">...</div>` 卡片（含版本基线、认证标签、建议学时、前置章节、配套实验、考核域覆盖）。
- **HTML `<a>` 链接**：导航卡内 `<a>` 使用 MkDocs **目录 URL**（例如 `../ch02-kubernetes-overview-and-architecture/`、`../../manual/01-container-image-build/`）。
- **正文 Markdown 链接**：统一使用**相对 `.md` 路径**（例如 `../manual/01-container-image-build.md` 或 `03-cluster-installation.md`），以保证 GitHub 原生预览、MkDocs 构建与 `export_standard_md.py` 三端一致。
- **语义化 Admonition**：
  - 教材：`!!! abstract "核心认知"`、`!!! warning "生产避坑"`、`!!! tip "CKA / CKAD / CKS 考点标注"`、`!!! info "排障关联"`、`!!! failure "真实生产排障微案例"`
  - 思考题参考答案：`    ??? success "查看参考答案"`（4 空格缩进，答案体 8 空格缩进）
  - 实验手册：`!!! info "观察点"`、`!!! note "配置要点"`、`!!! warning "生产避坑"`、`!!! tip "CKA / CKAD / CKS 考点"`

## 6. 常见任务速查

| 任务 | 步骤 |
|---|---|
| 改教材一章 | 读 `TEXTBOOK-STYLE-GUIDE.md` → 改 `chXX` → 校核导航卡 / 认证标签 / Admonition / Mermaid / 折叠答案 / 术语 / fence → 跑 `ci_validate.py` → 同步合集/课件 → CHANGELOG |
| 改实验一个 Lab | 读 `manual/STYLE-GUIDE.md` §2.2 → 改 `manual/XX` → 六要素齐全 + 分级三处一致 + Lab 连续递增 + fence 偶数 → 实测或标 `⏳` → CHANGELOG |
| 新增实验 | 建 `manual/XX-xxx.md` → 三处分级标注 → 更新 `00-实验镜像清单.md` → 更新 `mkdocs.yml` / `render_slides.js` / `COURSE-OUTLINE.md` / `课程大纲.md` → CHANGELOG |
| 改课件样式/内容/备注 | 优先改 `ppt/shared/`、`slide-NN.js` 或 `notes.js` → 编译单章 PPTX + `scripts/merge_ppt.js` → 跑 `node scripts/render_slides.js` → 校验 0 越界 → CHANGELOG |
| 重新生成合集与站点 | `node scripts/render_slides.js && python3 scripts/export_standard_md.py && python3 scripts/build_docs.py && mkdocs build --strict` |
| **国内云主机实测** | 见 **第 10 节** 完整交接清单 |
| **升级教材版本** | 见 **第 7 节** 完整流程 |

## 7. 教材更新指南（定期对齐新 K8s 版本）

> 目标：将教材 / 实验 / 课件从当前基线（**v4.0 · K8s v1.38.0**）平滑对齐到后续稳定版本，保证**命令可复现、概念不过时、CKA/CKAD/CKS 三证考点准确**。

### 7.1 当前版本与技术决策基线快照（v4.0 · K8s v1.38.0）

| 项 | 当前值（v4.0 基线） |
|---|---|
| Kubernetes | **v1.38.0**（kubeadm 安装；实测 `v1.37.4 → v1.38.0` 滚动升级；Kustomize `v5.8.3`、`pause:3.10.2`） |
| 容器运行时 | **containerd v2.4.x**（cgroups v2 + `SystemdCgroup = true`，`version = 3` 配置架构） |
| 镜像构建工具链 | **`nerdctl` + `buildkitd` 独立守护进程**（复用 `containerd 2.4.x`）+ **Docker（`dockerd`）** 100% 等价命令对照 |
| CNI | **Calico v3.32.4**（`quay.io/calico/*:v3.32.4`；公有云 VPC 丢弃 IPIP 时切换 VXLAN） |
| 七层入口与 Ingress | **Envoy Gateway v1.10.0**（Gateway API，生产与 CKA 主线）+ **Traefik**（`networking.k8s.io/v1` `Ingress` + TLS 实操，覆盖 CKAD/CKS，规避已 EOL 的 `ingress-nginx`） |
| Pod-to-Pod 加密（CKS） | 保留 Calico 基础集群，叠加 **Istio `PeerAuthentication: STRICT`（L7 mTLS）+ Calico WireGuard（L3/L4 节点间加密）**（附 Cilium 透明加密架构对照） |
| 集群安全与供应链（CKS） | **`kube-bench`**（CIS）+ **AppArmor / Seccomp / gVisor (`runsc`)** + **Trivy / SBOM / Kubesec / KubeLinter / `ImagePolicyWebhook` / Cosign** + **Falco / `strace` / `lsof` / Audit `jq`** |
| 集群 Web UI | **Headlamp**（`https://kubernetes-sigs.github.io/headlamp/`；替代归档的 `kubernetes-dashboard`） |
| 应用打包与扩展 | **Helm v4.3.3**（默认 SSA + `kstatus`）+ Kustomize + CRD/Operator + **Argo CD**（GitOps） |
| 指标与可观测 | metrics-server（`--secure-port=10250` + `--kubelet-insecure-tls`）+ OpenTelemetry / Prometheus / Loki / Grafana |
| 集群 DNS / 存储组件 | CoreDNS **v1.15.0** / etcd **3.7.3-0** |
| 本地存储 | `rancher/local-path-provisioner:v0.0.35`（按教学红线延迟至 **实验 11 Lab 4** 安装） |
| 认证对接 | **CKA + CKAD + CKS 三证合一**（对齐 CNCF 官方 v1.37 最新考纲：CKA 5 域 / CKAD 5 域 24 项 / CKS 6 域 26 项） |
| 操作系统 | **Ubuntu 24.04 LTS** |
| 实验环境 | 3 节点集群（1 控制面 + 2 worker），内网脱敏约定 `192.168.0.11/12/13` |

### 7.2 已知 “易过时内容” 清单（按章核对）

| 章 | 易过时点 | 更新时检查什么 |
|---|---|---|
| 1 | OCI 运行时链路、`nerdctl` + `buildkitd`、cgroups v2 | 运行时与构建工具链版本 |
| 2 | `kuberc`、WebSockets 流式传输、对象模型 | 对照官方 kubectl 与架构文档 |
| 3 | K8s 版本号、kubeadm 参数、二进制 `sha512sum` 校验、Calico v3.32.4 | 以新版本实测输出为准更新 |
| 4 | 原生 Sidecar、多容器模式、Pod 级 `resources` | 对照官方 Pod API 参考 |
| 5 | Deployment/STS 默认值、蓝绿/金丝雀原生策略 | 对照官方 workloads 文档 |
| 6–7 | 调度策略、原地垂直扩缩、HPA v2、KEDA | 对照官方 scheduling/autoscaling |
| 8 | ESO / CSI Secrets Store Driver 生态 | 对照上游项目版本 |
| 9–10 | **Gateway API 版本**、Envoy Gateway v1.10、**Traefik Ingress**、kube-proxy `nftables`、IMDS 阻断 | 对照 Gateway API / Traefik / release notes |
| 11 | CSI、VolumeSnapshot、`local-path`（实验 11 Lab 4） | 对照官方存储文档 |
| 12 | Bound SA Token、OIDC、`automountServiceAccountToken`、**Headlamp** | 对照官方认证文档与 SIG UI Headlamp |
| 13 | **ValidatingAdmissionPolicy（CEL）**、**PSA 版本标签（`v1.38`）** | 对照官方准入与安全文档 |
| 14 | KMS v2、证书续期、`NodeRestriction`、**`kube-bench`** CIS | 实测 `kubeadm certs` 与 `kube-bench` |
| 15 | AppArmor / Seccomp 原生字段、**gVisor (`runsc`)**、**Istio mTLS / Calico WireGuard** | 对照内核字段与组件版本 |
| 16 | **Trivy / SBOM / Kubesec / KubeLinter / `ImagePolicyWebhook` / Cosign** | 对照供应链工具链最新参数 |
| 17 | **Falco** 规则语法、Audit API、`crictl`/`strace` 取证 | 对照 Falco 规则与审计策略 |
| 18 | `kubeadm upgrade` 路径、**API Deprecations 迁移清单**、Velero | 实测升级流程与废弃 API |
| 19–20 | OpenTelemetry / LGTM、`containerd` CRI 日志路径、`kubectl debug` | 对照各项目 release |
| 21–22 | **Helm v4.x**、Kustomize、CRD/Operator、**Argo CD** | 对照 Helm / Argo CD releases |
| 23–24 | WordPress 安全合规全链路、DRA / Gang Scheduling AI 算力专题 | 对照 DRA 上游演进（v1.39/v1.40） |
| 25–26 | **CKA / CKAD / CKS 考试版本、权重、CARE 续期政策与高频题型** | 必查 Linux Foundation / CNCF 官方大纲 |

### 7.3 官方数据源

1. **Kubernetes 官方文档**：`kubernetes.io/docs/`
2. **Release Notes**：`github.com/kubernetes/kubernetes/releases`
3. **CNCF 认证大纲（CKA / CKAD / CKS）**：`training.linuxfoundation.org` / `kubernetes.io`
4. **Gateway API / Envoy Gateway / Traefik**：`gateway-api.sigs.k8s.io`、`gateway.envoyproxy.io`、`doc.traefik.io`
5. **安全与供应链项目 Releases**：Istio、Calico、Falco、Trivy、Cosign、gVisor、`kube-bench`、Kubesec、KubeLinter
6. **平台与构建工具 Releases**：containerd、`nerdctl`/BuildKit、Helm、Argo CD、Headlamp、metrics-server、local-path、KEDA、OpenTelemetry

### 7.4 更新执行流程（六步）

1. **定基线**：锁定目标版本 → 梳理 Release Notes 变更清单（对照 §7.2）。
2. **实验先行**：在 3 节点集群验证受影响实验（01, 03–24），用真实输出替换 `⏳` 标记。
3. **改实验手册**：更新命令、参数、镜像清单与输出；保持六要素与三处分级一致。
4. **改教材**：更新概念、版本标注、Mermaid 图、示例清单与三证考点。
5. **改课件与重建**：同步 `ppt/ch01`–`ch26` 源码与 `notes.js` → 编译分章 PPTX 与 `merge_ppt.js` → 跑 `render_slides.js`、`export_standard_md.py`、`build_docs.py`。
6. **校验收尾**：跑 `ci/ci_validate.py` → 更新 `课程大纲.md` / `COURSE-OUTLINE.md` / `README.md` / `CHANGELOG.md`。

## 8. 决策红线（用户已锁定，不要擅自更改）

1. **版本基线策略**：一旦锁定某版本（当前 **v4.0 · Kubernetes v1.38.0**），教材 / 实验 / 课件 / 大纲四端统一，不留割裂。
2. **实验手册不配图片**（仅文字 + YAML + 纯命令 + 参考输出）。
3. **实验分级体系**（必做 / 推荐 / 可选·进阶）及三处标注（分级表 + Lab 标题 + 小结级别列）必须一致。
4. **命名与 1:1 编号对齐**：实验称 “实验 NN”，不称 “第 N 章”；`ch01`–`ch26` ↔ `manual/01`–`24` ↔ `ppt/ch01`–`ch26` 严格 1:1 对齐（Ch02/25/26 无独立手册）。
5. **StorageClass（`local-path`）教学红线**：延迟在 **实验 11 Lab 4** 安装（不在实验 03 集群安装阶段预装）。
6. **保留 `katacoda/docker-http-server` 镜像引用**。
7. **中文标点与公式**：正文与 PPT 用 “ ”；禁用「」；禁用 `$...$` LaTeX 语法。
8. **课件规范**：标题不带章节编号前缀；金句条克制（每章 ≤3 处）；课件 `notes.js` 必须是回归教材的**第一人称逐字口播稿**（禁元标签/舞台说明）。
9. **已锁定的三大技术选型**：
   - **Ingress 实操**：保留 Envoy Gateway（Gateway API）为主线，采用 **Traefik** 承载 `Ingress` + TLS（规避 EOL 的 `ingress-nginx`）。
   - **CKS Pod-to-Pod 加密**：保留 Calico v3.32.4 基线，叠加 **Istio `PeerAuthentication: STRICT` + Calico WireGuard**（附 Cilium 原理对照）。
   - **容器镜像构建**：以 **`nerdctl` + `buildkitd` 独立守护进程**为主，附 **Docker（`dockerd`）** 100% 等价命令对照。

## 9. 质量自检清单（交付前）

- [ ] 实验：23 本实验手册 130 Lab 六要素完整、分级三处一致、Lab 编号连续、fence 偶数、未实测处显式标 `⏳`
- [ ] 教材：26 章无 “后面会介绍” 指针、术语与 `GLOSSARY.md` 一致、导航卡/认证标签/Admonition/折叠答案规范齐全
- [ ] 课件：0 越界、无编号标题、复用 `ppt/shared/` Token、544/544 页逐字口播备注全覆盖、`merge_ppt.js` 与 `render_slides.js` 通过
- [ ] 构建与门禁：`ci/ci_validate.py` 5 项通过；`export_standard_md.py` / `build_docs.py` / `mkdocs build --strict` 运行正常
- [ ] 文档：`CHANGELOG.md` 已记录、大纲/README/首页统计数字与仓库实际完全一致

---

## 10. 国内云主机（阿里云 / 华为云）实测交接指南

> **给后续接手实测的 AI 代理**：请先通读本节，明确“什么已经在 GCP 测完、什么必须在国内云补测”，避免重复花钱或漏测关键国内网络链路。

### 10.1 背景与测试边界

- **已完成（基础链路无需重复复测功能本身）**：2026-12-28 已在 GCP 3 节点 `Ubuntu 24.04.5 LTS` 集群完成 v3.0 基础链路的端到端实测（详记录见 `CHANGELOG.md` `v3.0.1`），验证通过项包括（已按 v4.0 重新编号）：`kubeadm` `v1.37.4 → v1.38.0` 滚动升级、原生 Sidecar（实验 04 Lab 13）、`metrics-server` + 原地垂直扩缩 + Pod 级 `spec.resources`（实验 07 Lab 1/7）、Envoy Gateway v1.10.0（实验 10 Lab 1）、`local-path-provisioner v0.0.35`（实验 11 Lab 4）、Headlamp + PSA `restricted:v1.38` + `ValidatingAdmissionPolicy` CEL（实验 12 Lab 6 / 实验 13 Lab 2–4）、WordPress 全链路（实验 23）、Helm v4.3.3 全生命周期（实验 21）、`containerd 2.4.3` CRI 日志路径（实验 19 Lab 3）。
- **国内云实测聚焦目标**：验证 **中国大陆网络环境（阿里云 / 华为云 3 节点 Ubuntu 24.04 LTS）** 下的 apt 国内镜像源、containerd 2.4.x 多域镜像加速、控制面与新增 CKAD/CKS 组件（Traefik / Istio / Falco / Trivy / Argo CD / `nerdctl` + `buildkitd`）镜像可达性、Helm Chart/OCI 国内拉取与备选降级方案、以及国内云 VPC 对 Calico 网络模式的兼容性，消除仓库中剩余 `⏳` 标记（可用 `rg -n "⏳" manual/` 一键定位）。

### 10.2 国内云 9 项必测清单

| # | 测试项 | 具体验证内容与关注点 | 涉及待回填文件 |
|---|---|---|---|
| 1 | **apt 软件源（K8s & containerd）** | 实测 `mirrors.aliyun.com/kubernetes-new/core/stable/v1.38/deb/`（及 `v1.37` 用于实验 18 升级）与 Docker CE 国内源（阿里云/华为云镜像站）能否顺利安装 `kubeadm/kubelet/kubectl v1.38.0` 与 `containerd.io v2.4.x` | `manual/03` 步骤 2/4、附录 D；`manual/18` Lab 2 |
| 2 | **containerd 2.4.x 多域加速配置** | 核对 `containerd v2.4.x` 生成的 `/etc/containerd/config.toml`（`version = 3`）中 `SystemdCgroup = true`、`config_path = "/etc/containerd/certs.d"` 的实际键名与路径；实测 `docker.io`、`quay.io`、`ghcr.io` 三个 `hosts.toml` 是否真正走加速而非静默回退直连 | `manual/03` 步骤 2/3、附录 B/D |
| 3 | **阿里云控制面镜像源同步状态** | 实测 `kubeadm config images pull --image-repository registry.aliyuncs.com/google_containers` 对 `v1.38.0`（含 `etcd:3.7.3-0`、`coredns:v1.15.0`、`pause:3.10.2`）与 `v1.37.4` 的完整可用性；同步验证 `pause` 沙箱镜像多版本 `ctr tag` 注入流程 | `manual/00`、`manual/03` 步骤 5/7、附录 C |
| 4 | **Calico v3.32.4（`quay.io`）与 VPC 模式** | 实测 `quay.m.daocloud.io/calico/{cni,node,kube-controllers}:v3.32.4` 预拉 + `ctr tag` 为 `quay.io/calico/*:v3.32.4`；**实测阿里云/华为云默认 VPC 是否放行 Calico 默认 IPIP**（若跨节点 Pod 或 `metrics-server` 超时，确认切换 VXLAN 是否生效并写清云厂商差异） | `manual/00`、`manual/03` 步骤 8、附录 C |
| 5 | **Envoy Gateway v1.10.0 与 Traefik 国内拉取** | 实测 `helm install eg oci://docker.io/envoyproxy/gateway-helm --version v1.10.0` 及 Traefik Chart/镜像在国内的可达性；若 `oci://docker.io` 直连超时，沉淀可复现的国内镜像/本地 chart 替代命令 | `manual/00`、`manual/10` Lab 1/4 |
| 6 | **Headlamp（实验 12 Lab 6）国内拉取** | 实测 `helm repo add headlamp https://kubernetes-sigs.github.io/headlamp/` 与 `ghcr.io/headlamp-k8s/headlamp` 镜像在国内的可达性；测试 `ghcr.m.daocloud.io` 加速或 `--set image.registry=...` 覆写方案 | `manual/00`、`manual/12` Lab 6 |
| 7 | **Helm v4.3.3 与安全工具链国内安装** | 实测 `helm-v4.3.3-linux-amd64.tar.gz`、`nerdctl`/`buildkitd`、Trivy、Cosign、`kube-bench`、Falco、Istio 等二进制/镜像在国内的下载与连通性 | `manual/01`、`manual/12`、`manual/14`–`17`、`manual/21` |
| 8 | **常用业务与插件镜像抽测** | 在配置好 `hosts.toml` 后抽测 `metrics-server`、`rancher/local-path-provisioner:v0.0.35`、`katacoda/docker-http-server`、`nginx:1.27`、`busybox:1.36`、`wordpress:php8.2-apache`、`mysql:5.7`、`nicolaka/netshoot` | `manual/00`、`manual/07` Lab 1、`manual/11` Lab 4 |
| 9 | **附录 A 加速站存活巡检与附录 D 补全** | 逐一探测 `manual/03` 附录 A 列出的候选加速站（剔除已失效站、补充新实测可用站），并给附录 D 的 worker 一键脚本补齐 `quay.io` 与 `ghcr.io` 的 `hosts.toml` 模板 | `manual/03` 附录 A/D/F |

### 10.3 已知非国内网络问题（避免误判）

以下行为已在 GCP 实测确认是 **K8s / 组件本身特性**，在国内云遇到时请勿误当网络故障排查：
1. **Gateway 顶层 `PROGRAMMED` 显示 `False`（原因 `AddressNotAssigned`）**：自建 `kubeadm` 集群无云 LoadBalancer 控制器时的正常现象；以 `kubectl describe gateway` 中 Listener 与 `HTTPRoute` 的 `Accepted=True / ResolvedRefs=True` 为准，直接用代理 Service 的 `ClusterIP` 或 `NodePort` 测试即可。
2. **实验 18 `node1` 重启 kubelet 后立即 `uncordon` 报 `connection refused :6443`**：单控制面静态 Pod `kube-apiserver` 重载需 5–10 秒，等待后重试即可。
3. **实验 13 Lab 4 `ValidatingAdmissionPolicyBinding` 刚 apply 瞬间未拦截**：需等 1–2 秒缓存同步；且 `kubectl scale` 走 `deployments/scale` 子资源。
4. **实验 11 Lab 4 才装 StorageClass**：切勿在实验 03 阶段擅自预装 `local-path-provisioner`（见 §8 红线 #5）。

### 10.4 回填、脱敏与交付收尾契约

1. **严禁泄密与真实 IP 入库**：所有回填进手册的终端输出，节点名与内网 IP 统一脱敏为 `node1/node2/node3` 与 `192.168.0.11/12/13`，**严禁提交阿里云/华为云真实公网 IP、root 密码、SSH 私钥或云 AK/SK**。
2. **清理标记与留痕**：
   - 将已实测项的 `⏳` 替换为实测结论（仅对确实不可达或跳过的项保留真实标注）；
   - 在 `manual/03-cluster-installation.md` 附录 F 追加 2026 国内云 v1.38 实测踩坑表（保留 2026-08 v1.36.3 历史对照）；
   - 在 `CHANGELOG.md` 顶部新增实测记录。
3. **重建与 5 重门禁验证**：
   ```bash
   node scripts/render_slides.js
   python3 scripts/export_standard_md.py
   python3 scripts/build_docs.py
   NO_MKDOCS_2_WARNING=1 mkdocs build --strict
   python3 ci/ci_validate.py
   ```
4. **成本控制**：实测完成后立即提醒用户（并在获得明确确认后）销毁/释放测试用国内云主机与弹性公网 IP，清理本地临时密钥与测试日志。
