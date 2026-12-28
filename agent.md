# agent.md — AI 协作代理工作约定

> 本文件是维护本课程包（教材 / 实验手册 / 课件 / 大纲 / 构建流水线）的 AI 代理或协作者的**工作契约**。动手前先读本文件与对应 STYLE-GUIDE；任何实质性修改完成后必须更新 `CHANGELOG.md` 并通过 `ci/ci_validate.py`。
> **最重要的场景：定期升级教材基线**——直接跳到第 7 节 “教材更新指南”，按其中的版本基线快照、易过时清单、数据源与验证流程执行。

## 1. 仓库定位

本仓库 `k8s-course/` 是一套完整的 Kubernetes 授课课程包，采用**一源多出**交付架构：**教材（`textbook/`）+ 实验手册（`manual/`）+ 授课课件（`ppt/`）+ 自动化站点与标准合集（`scripts/`）**。三件套关系：

- **教材**：讲 “是什么、为什么”（概念、原理、设计决策、生产基线、排障微案例）
- **实验手册**：讲 “怎么做”（六要素结构：目标 / 验证概念 / 配置要点 / 观察点 / 清理 / 本章小结）——**实验手册从属于教材，不是教材的扩展说明**
- **课件**：授课 PPTX 与 reveal.js 网页课件同源生成，内容忠实教材（保留术语与概念），由 `ppt/shared/` 共享设计系统 + 各章 `slide-NN.js` 驱动
- **课程大纲.md**：对外交付的标准模式大纲（概述 / 目标 / 受众 / 四级目录 / 教学安排 / 考核），章节结构或 Lab 数量变更时必须同步

## 2. 关键规范文件（修改前必读）

| 文件 | 约束内容 |
|---|---|
| `manual/STYLE-GUIDE.md` | 实验六要素、**实验分级标注体系 §2.2.1**（必做 / 推荐 / 可选·进阶，标注在分级表 + Lab 标题 + 小结级别列 三处）、语义化 Admonition、fence 偶数等 |
| `textbook/TEXTBOOK-STYLE-GUIDE.md` | 教材只写 what/why；章节 `k8s-chapter-meta` 导航卡；术语统一查 `GLOSSARY.md`；折叠参考答案与站内链接规范 |
| `textbook/mermaid_specification.md` | 教材图表 Mermaid 规范（配色 / 模板 / 读图要点） |
| `课程大纲.md` / `textbook/COURSE-OUTLINE.md` | 章节 ↔ 实验 ↔ 课件 ↔ CKA 映射（改章节结构或 Lab 数时同步更新） |

## 3. 硬性约定

1. **CHANGELOG 留痕**：每次实质性修改在 `CHANGELOG.md` 追加记录（版本号递增）。格式：做了什么 + 为什么 + 验证结果。
2. **严禁 LaTeX 数学语法**：全仓库 Markdown 禁止使用 `$...$` 行内/块级公式，复杂度与公式一律使用反引号（如 `` `O(n)` ``）。
3. **中文引号统一**：正文与 PPT 一律使用 “ ”，禁用「」。
4. **fence 偶数与 UTF-8 无 BOM**：改任何 `.md` 后确认代码围栏 `` ``` `` 数量为偶数，写入 UTF-8 无 BOM。
5. **不改用户已锁定的决策**（红线，见第 8 节）。
6. **实测纪律**：涉及新增或变更版本的集群输出，未经真实集群实测前必须显式标注 “待 GCP v1.38 集群实测回填”，禁止编造终端输出。
7. **CI 门禁**：交付前执行 `python3 ci/ci_validate.py`（无 `python-pptx` 时可加 `--skip-pptx`），确保 5 项校验无阻断性错误。
8. **镜像改动**：涉及镜像（换 tag / 新增 / 移除）必须同步更新 `manual/00-实验镜像清单.md`。
9. **三件套联动**：改核心概念 → 教材 / 实验 / 课件 / 大纲对应内容联动更新，禁止割裂。

## 4. 课件与一源多出工程流水线

### 4.1 课件源码与共享设计系统（`ppt/`）

- **共享设计系统**：`ppt/shared/` 下包含 `tokens.js`（现代云原生配色与尺寸 Token）、`components.js`（通用组件库）、`common.js`（统一导出入口）。后续新增或重构页面优先复用共享设计系统。
- **单章编译 PPTX**：在对应 `ppt/chXX/` 目录运行 `node compile.js`（依赖 `pptxgenjs`）。
- **页面规范**：
  - 坐标系 10×5.625 英寸（LAYOUT_16x9），所有元素必须在画布内，0 越界
  - 标题**不带 “x.x / x.x.x” 章节编号前缀**（分隔页大节号为版式元素，保留）
  - 中文引号一律用 “ ”；底部金句条 `calloutBar` 克制使用（每章 ≤3 处）
  - 实验相关只标 “（实验 NN）”，不堆砌实验命令步骤

### 4.2 自动化脚本（`scripts/`）

| 脚本 | 职责 | 常用命令 |
|---|---|---|
| `scripts/render_slides.js` | 直接复用 `ppt/chXX/slide-NN.js`，渲染为 reveal.js 网页课件 HTML（输出至 `build/slides/`） | `node scripts/render_slides.js` |
| `scripts/build_docs.py` | 同步 `textbook/`、`manual/`、`课程大纲.md`、`build/slides/` 与 `assets/reveal/` 到 `docs/`，生成首页、深浅双模 CSS Token 与 Mermaid 适配脚本 | `python3 scripts/build_docs.py` |
| `scripts/export_standard_md.py` | **一源多出降级转译**：将 MkDocs Material 扩展语法（`!!!`、`???`、`===`、`<div class="k8s-chapter-meta">`）自动降级为飞书/GitHub 兼容标准 Markdown，输出到 `合集/` | `python3 scripts/export_standard_md.py` |
| `ci/ci_validate.py` | 五重校验：① fence 偶数 ② 敏感信息扫描 ③ PPTX 越界 ④ LaTeX/损坏字符巡检 ⑤ 实验 Lab 编号连续性 | `python3 ci/ci_validate.py [--skip-pptx]` |

> 注：`docs/`、`site/`、`build/` 为构建产物，改动时永远改源文件，不要直接手改生成目录。

## 5. 站内链接与 MkDocs Material 扩展约定

- **顶部学习导航卡**：每章教材与每个实验顶部放置统一结构的 `<div class="k8s-chapter-meta">...</div>` 卡片。
- **HTML `<a>` 链接**：导航卡内 `<a>` 使用 MkDocs **目录 URL**（例如 `../ch02-kubernetes-overview-and-architecture/`、`../../manual/01-cluster-installation/`）。
- **正文 Markdown 链接**：统一使用**相对 `.md` 路径**（例如 `../manual/01-cluster-installation.md` 或 `01-cluster-installation.md`），以保证 GitHub 原生预览、MkDocs 构建与 `export_standard_md.py` 三端一致。
- **语义化 Admonition**：
  - 教材：`!!! abstract "核心认知"`、`!!! warning "生产避坑"`、`!!! tip "CKA 考点"`、`!!! info "排障关联"`、`!!! failure "真实生产排障微案例"`
  - 思考题参考答案：`    ??? success "查看参考答案"`（4 空格缩进，答案体 8 空格缩进）
  - 实验手册：`!!! info "观察点"`、`!!! note "配置要点"`、`!!! warning "生产避坑"`、`!!! tip "CKA 考点"`

## 6. 常见任务速查

| 任务 | 步骤 |
|---|---|
| 改教材一章 | 读 `TEXTBOOK-STYLE-GUIDE.md` → 改 `chXX` → 校核导航卡 / Admonition / Mermaid / 折叠答案 / 术语 / fence → 跑 `ci_validate.py` → 同步合集/课件 → CHANGELOG |
| 改实验一个 Lab | 读 `manual/STYLE-GUIDE.md` §2.2 → 改 `manual/XX` → 六要素齐全 + 分级三处一致 + Lab 连续递增 + fence 偶数 → 实测或标 “待实测回填” → CHANGELOG |
| 新增实验 | 建 `manual/XX-xxx.md` → 三处分级标注 → 更新 `00-实验镜像清单.md` → 更新 `COURSE-OUTLINE.md` / `课程大纲.md` 统计 → CHANGELOG |
| 改课件样式/内容 | 优先改 `ppt/shared/` 或对应 `slide-NN.js` → 编译 PPTX → 跑 `node scripts/render_slides.js` → 校验 0 越界 → CHANGELOG |
| 重新生成合集与站点 | `node scripts/render_slides.js && python3 scripts/build_docs.py && python3 scripts/export_standard_md.py` |
| **升级教材版本** | 见第 7 节完整流程 |

## 7. 教材更新指南（定期对齐新 K8s 版本）

> 目标：将教材 / 实验 / 课件从当前基线（**K8s v1.38**）平滑对齐到后续稳定版本，保证**命令可复现、概念不过时、CKA 考点准确**。

### 7.1 当前版本基线快照（v3.0 / K8s v1.38）

| 项 | 当前值（v3.0 基线） |
|---|---|
| Kubernetes | **v1.38**（kubeadm 安装；升级路径演练 v1.37 → v1.38） |
| 容器运行时 | **containerd 2.2**（cgroups v2 + `SystemdCgroup = true`） |
| CNI | **Calico v3.32+** |
| 七层入口 | **Gateway API — Envoy Gateway v1.10**（主线；传统 `ingress-nginx` 已退役替代） |
| 应用打包 | **Helm v4.3**（Helm v3 将于 2027-02 EOL）+ Kustomize |
| 指标与可观测 | metrics-server v0.9 + OpenTelemetry / Prometheus / Loki / Grafana |
| 集群 DNS | CoreDNS |
| 本地存储 | `local-path-provisioner`（实验 08 Lab 4 安装） |
| 考试对接 | 2026/2027 新版 CKA（架构 25% / 工作负载 15% / 网络 20% / 存储 10% / 排障 30%） |
| 操作系统 | **Ubuntu 24.04 LTS** |
| 实验环境 | 3 节点集群（1 控制面 + 2 worker），内网约定 `192.168.0.x` |

### 7.2 已知 “易过时内容” 清单（按章核对）

| 章 | 易过时点 | 更新时检查什么 |
|---|---|---|
| 1 | OCI 运行时链路、cgroups v2 | 运行时生态与 Docker Hub 策略 |
| 2 | `kuberc`、WebSockets 流式传输、CKA 权重 | 对照官方 kubectl 与 CKA 官网 |
| 3 | K8s 版本号、kubeadm 参数、containerd 2.2、Calico v3.32+ | 以新版本实测输出为准更新 |
| 4 | 原生 Sidecar、Pod 级 `resources`、Downward API | 对照官方 Pod API 参考 |
| 5 | Deployment/STS 策略默认值 | 对照官方 workloads 文档 |
| 6 | DRA（Dynamic Resource Allocation）API 版本与增强 | 对照官方 DRA 文档 |
| 7 | In-Place Pod Vertical Scaling、HPA v2、`kubectl autoscale` 参数、KEDA | 对照官方 autoscaling 与实测 |
| 8 | ESO / CSI Secrets Store Driver 生态 | 对照上游项目版本 |
| 9 | **Gateway API 版本**、Envoy Gateway v1.10、kube-proxy **nftables** 模式 | 对照 Gateway API 与 release notes |
| 10 | CSI、VolumeSnapshot API 版本、local-path | 对照官方存储文档 |
| 11 | Bound SA Token、OIDC 参数 | 对照官方认证文档 |
| 12 | **ValidatingAdmissionPolicy（CEL）**、**PSA 版本标签（`v1.38`）**、Cosign | 对照官方准入与安全文档 |
| 13 | KMS v2 配置格式、证书续期、审计日志 API | 实测 `kubeadm certs check-expiration` |
| 14 | `kubeadm upgrade` 升级路径（不能跳版本）、Velero、Karpenter | 实测升级流程 |
| 15 | OpenTelemetry、Prometheus / Loki / Grafana 版本 | 对照各项目 release |
| 16 | `kubectl debug` 参数与排障命令 | 验证输出格式 |
| 17 | **Helm v4.x**（注意 v3 EOL 节点）、OCI Chart 规范、GitOps 工具 | 对照 Helm / Argo CD releases |
| 18 | WordPress Gateway API 全链路 | 重跑实验 11 验证 |
| 19 | **CKA 考试版本、高频题型与规则**（允许查文档、多集群） | 必查 CKA 官网最新大纲 |

### 7.3 官方数据源

1. **Kubernetes 官方文档**：`kubernetes.io/docs/`
2. **Release Notes**：`github.com/kubernetes/kubernetes/releases`
3. **CKA 考试大纲**：`training.linuxfoundation.org` / `kubernetes.io`
4. **Gateway API 与 Envoy Gateway**：`gateway-api.sigs.k8s.io`、`gateway.envoyproxy.io`
5. **第三方项目 Releases**：Calico、containerd、Helm、metrics-server、local-path、KEDA、OpenTelemetry

### 7.4 更新执行流程（六步）

1. **定基线**：锁定目标版本 → 梳理 Release Notes 变更清单（对照 §7.2）。
2. **实验先行**：在 3 节点集群验证受影响实验（01–14），用真实输出替换 “待实测回填” 标记。
3. **改实验手册**：更新命令、参数、镜像清单与输出；保持六要素与三处分级一致。
4. **改教材**：更新概念、版本标注、Mermaid 图、示例清单与新版 CKA 考点。
5. **改课件与重建**：同步课件源码 → 编译 PPTX → 跑 `render_slides.js`、`build_docs.py`、`export_standard_md.py`。
6. **校验收尾**：跑 `ci/ci_validate.py` → 更新 `课程大纲.md` / `COURSE-OUTLINE.md` / `README.md` / `CHANGELOG.md`。

## 8. 决策红线（用户已锁定，不要擅自更改）

1. 版本基线策略：一旦锁定某版本（当前 **v1.38**），教材 / 实验 / 课件 / 大纲四端统一，不留割裂。
2. 实验手册**不配图片**（文字 + 终端输出）。
3. 实验分级体系（必做 / 推荐 / 可选·进阶）及三处标注一致。
4. 实验称 “实验 NN”，不称 “第 N 章”；课程 ↔ 实验清晰映射。
5. StorageClass（local-path）教学安排在**实验 08 Lab 4** 安装（不在实验 01）。
6. 保留 `katacoda/docker-http-server` 镜像引用。
7. 中文标点：正文与 PPT 用 “ ”；禁用「」；禁用 `$...$` LaTeX 语法。
8. 课件标题不带章节编号前缀；金句条克制。

## 9. 质量自检清单（交付前）

- [ ] 实验：六要素完整、分级三处一致、Lab 编号连续、fence 偶数、未实测处已标注
- [ ] 教材：无 “后面会介绍” 指针、术语与 `GLOSSARY.md` 一致、导航卡/Admonition/折叠答案规范齐全
- [ ] 课件：0 越界、无编号标题、复用 `ppt/shared/` Token、编译通过
- [ ] 构建与门禁：`ci/ci_validate.py` 5 项通过；`export_standard_md.py` / `build_docs.py` 运行正常
- [ ] 文档：`CHANGELOG.md` 已记录、大纲/README 中数字与仓库实际一致
