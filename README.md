# Kubernetes 容器云原生实战课程

![License: CC BY-NC-ND 4.0](https://img.shields.io/badge/License-CC%20BY--NC--ND%204.0-lightgrey.svg)
![CI](https://github.com/cloudzun/k8s-course/actions/workflows/validate.yml/badge.svg)

一套可直接授课、可在线阅读、可持续演进的 Kubernetes 实战课程（**v4.0 · 一核三轨 · 三证合一**）：**教材（26 章 / 8 大模块 / 14,852 行）+ 实验手册（23 本 / 130 个 Lab）+ 一源双出授课课件（540 页正文 + 4 页母版 = 544 页，PPTX + reveal.js 网页版）**一体化交付，全面对齐 **Kubernetes v1.38.0 · containerd 2.4.x · Ubuntu 24.04 LTS · Calico v3.32.4 · Envoy Gateway v1.10.0 · Traefik · Helm v4.3.3** 与 **CNCF 官方 CKA + CKAD + CKS 三大认证**。

> **许可**：本仓库采用 [CC BY-NC-ND 4.0](LICENSE)（署名-非商业-禁止演绎）。引用/分享请注明出处；禁止商用与修改后分发。

## “一核三轨”课程定位

| 授课/备考场景 | 建议学时 | 核心覆盖 |
|---|---|---|
| **CKA 管理员标准课** | 紧凑 ≈ 56h / 完整 ≈ 96h | 集群搭建、升级灾备、Gateway API、网络存储与五层排障（Ch25 冲刺） |
| **CKAD 应用开发者速通课** | ≈ 52h | `nerdctl` + `buildkitd` 镜像构建、多容器模式、原生蓝绿/金丝雀、API 弃用迁移与 CRD/Operator（Ch25 冲刺） |
| **CKS 安全专家进阶课** | ≈ 34h 增量（前置 CKA） | `kube-bench` CIS 合规、OS/AppArmor/Seccomp/gVisor、Istio mTLS + Calico WireGuard、Trivy/SBOM/Cosign/`ImagePolicyWebhook`、Falco 取证（Ch26 冲刺） |
| **全栈三证大师班 & AI 内训** | ≈ 136h | 含选修第 24 章云原生 AI 算力与异构调度（DRA / Gang Scheduling / KEDA） |

## 目录结构

```text
k8s-course/
├── 课程大纲.md                  # 标准模式课程大纲（概述/目标/受众/四级目录/学时/三证考核）
├── ROADMAP-v4.0.md              # v4.0 三证合一重构路线图与 v1.39/v1.40 追踪清单
├── README.md                    # 本文档
├── agent.md                     # AI 协作代理工作约定（含版本基线、红线与更新指南）
├── CHANGELOG.md                 # 全部修订历史
├── mkdocs.yml                   # MkDocs Material 在线课程站点配置（26 章 / 23 实验 / 26 课件）
│
├── textbook/                    # 教材（26 章 + 大纲 + 术语表 + 规范 + 参考答案）
│   ├── ch01~ch26-*.md           # 8 大模块、认证徽章、导航卡、Admonition、Mermaid 图、折叠答案
│   ├── COURSE-OUTLINE.md        # 教材章 ↔ 实验 Lab ↔ CKA/CKAD/CKS 映射
│   ├── GLOSSARY.md              # 统一术语对照表（字母序）
│   ├── 思考题参考答案.md         # 讲师版参考答案汇总
│   ├── TEXTBOOK-STYLE-GUIDE.md  # 教材编写规范
│   └── mermaid_specification.md # Mermaid 图表规范
│
├── manual/                      # 实验手册（23 本，与教材 1:1 编号对齐 + 镜像清单 + 规范）
│   ├── 00-实验镜像清单.md        # 全部镜像 + 国内加速指引
│   ├── 01-container-image-build.md ～ 24-ai-dra-optional.md（Ch02/25/26 无独立手册）
│   └── STYLE-GUIDE.md           # 实验编写规范（含六要素与分级体系 §2.2.1）
│
├── ppt/                         # 授课课件（pptxgenjs 源码 + 共享设计系统 + 逐字口播稿 + PPTX）
│   ├── shared/                  # 统一现代云原生设计系统（tokens.js / components.js / common.js / notes.js）
│   ├── course-master/           # 总封面 + 目录 + 结尾母版（4 页）
│   ├── ch01~ch26/               # 每章：slide-NN.js + notes.js + compile.js（540 页正文）
│   └── Kubernetes-容器云原生实战课程-完整版.pptx   # 544 页完整版（由 merge_ppt.js 合成）
│
├── scripts/                     # 一源多出自动化工程脚本
│   ├── merge_ppt.js             # 从 ch01..ch26 与 course-master 合成完整版 PPTX
│   ├── render_slides.js         # slide-NN.js → reveal.js 网页课件 HTML（build/slides/，26 章 540 页）
│   ├── build_docs.py            # 实时统计规模、同步源码与网页课件生成 MkDocs docs/ 与首页
│   └── export_standard_md.py    # 自动降级转译生成飞书/GitHub 兼容标准 Markdown 合集
│
├── ci/                          # 自动化质量门禁
│   └── ci_validate.py           # 五重校验：fence / 敏感信息 / PPTX 越界 / LaTeX与损坏字符 / Lab 连续性
│
├── 合集/                        # 由 export_standard_md.py 自动生成的标准 Markdown 合集
├── assets/reveal/               # 自包含 reveal.js 静态资源
└── misc/                        # 历史存档与评审记录（备查）
```

## 快速开始

**讲师**：
1. 课堂演示：使用 `ppt/Kubernetes-容器云原生实战课程-完整版.pptx`，或直接打开在线站点中的 **reveal.js 网页课件**（同源生成、按 `N` 显示第一人称逐字口播稿、无需安装 Office）
2. 按 [课程大纲.md](课程大纲.md) 规划学时；23 本实验手册共 **130 个 Lab**，按分级（必做 **84** / 推荐 **36** / 可选·进阶 **10**）灵活取舍
3. 授课环境：3 台云主机按实验 03 安装集群；镜像预拉见 [manual/00-实验镜像清单.md](manual/00-实验镜像清单.md)

**学员**：
1. 读教材对应章节（含 Mermaid 架构图与折叠思考题答案）→ 做对应实验（先必做，关注观察点）→ 用网页课件或 PPTX 复习
2. 排障与三证冲刺：实验 20（五层排障）+ [第 25 章 CKA & CKAD 双证指南](textbook/ch25-cka-ckad-exam-guide.md) + [第 26 章 CKS 安全专家指南](textbook/ch26-cks-exam-guide.md)

## 关键约定

| 约定 | 位置 |
|---|---|
| v4.0 重构蓝图与四项锁定决策 | [ROADMAP-v4.0.md](ROADMAP-v4.0.md) |
| 实验六要素与分级标注体系（必做 / 推荐 / 可选·进阶） | [manual/STYLE-GUIDE.md](manual/STYLE-GUIDE.md) §2.2.1 |
| 教材 “是什么 / 为什么” 定位与 MkDocs 版式规范 | [textbook/TEXTBOOK-STYLE-GUIDE.md](textbook/TEXTBOOK-STYLE-GUIDE.md) |
| 统一术语表（含 Gateway API / Traefik / DRA / CEL / Istio mTLS / Falco / Trivy 等） | [textbook/GLOSSARY.md](textbook/GLOSSARY.md) |
| 章节 ↔ 实验 ↔ CKA/CKAD/CKS 映射 | [课程大纲.md](课程大纲.md) + [textbook/COURSE-OUTLINE.md](textbook/COURSE-OUTLINE.md) |
| 所有修订留痕 | [CHANGELOG.md](CHANGELOG.md) |

## 环境与技术基线（v4.0）

- **Kubernetes v1.38.0 · containerd 2.4.x · Ubuntu 24.04 LTS · Calico v3.32.4 · Envoy Gateway v1.10.0 · Traefik · Helm v4.3.3**
- **镜像构建**：`nerdctl` + `buildkitd` 独立守护进程为主（复用 `containerd 2.4.x`），附 `docker`（`dockerd`）100% 等价命令对照
- **网络与安全**：Envoy Gateway（Gateway API）承载生产与 CKA 主线，Traefik 承载 `Ingress` + TLS 实操；CKS 在 Calico 基线上叠加 **Istio `PeerAuthentication: STRICT`（L7 mTLS）+ Calico WireGuard（L3/L4 加密）**，覆盖 AppArmor / Seccomp / gVisor / Trivy / SBOM / Cosign / `ImagePolicyWebhook` / Falco
- **存储与集群**：3 节点（1 控制面 + 2 工作节点）；cgroups v2 + `SystemdCgroup = true`；`local-path` 默认 StorageClass 严格在 **实验 11 Lab 4** 安装（红线 #5）
- **实测纪律**：标准上游链路（GCP 3 节点 K8s v1.38.0）未实测的新增输出显式标注 `⏳ 待 GCP v1.38 集群实测回填`，严禁伪造输出；脱敏统一 `node1/node2/node3` 与 `192.168.0.11/12/13`

## 工程工作流与一源多出

本课程采用 **一源多出（Single Source of Truth）** 自动化流水线：

```bash
# 1. 同一套 slide 源码渲染 reveal.js 网页课件（输出至 build/slides/，26 章 540 页）
node scripts/render_slides.js

# 2. 同步教材、实验手册、大纲与网页课件，生成现代云原生 MkDocs 站点源码（docs/）
python3 scripts/build_docs.py
mkdocs build --strict

# 3. 将 MkDocs Material 扩展语法（!!! / ??? / === / k8s-chapter-meta）自动降级为标准 Markdown 合集
python3 scripts/export_standard_md.py

# 4. 运行五重 CI 质量门禁（本地无 python-pptx 时可加 --skip-pptx）
python3 ci/ci_validate.py --skip-pptx
```

- **改课件设计系统**：统一维护 `ppt/shared/`（`tokens.js` / `components.js` / `common.js` / `notes.js`），完整版 PPTX 通过 `node scripts/merge_ppt.js` 合成（覆盖 `course-master` 与 `ch01`–`ch26`）。
- **定期升级 K8s 版本**：完整六步流程见 [agent.md](agent.md) 第 7 节 “教材更新指南”。

## 分发与在线阅读

- **GitHub Pages 在线课程站**：推送 `main` 分支后由 `.github/workflows/pages.yml` 自动执行 `render_slides.js` → `build_docs.py` → `mkdocs build` 部署（集成 26 章教材、23 本实验手册、Mermaid 深浅双模图与 26 章 reveal.js 网页课件）
- **本地标准 Markdown 合集**：`合集/Kubernetes-教材合集.md`（26 章）、`合集/Kubernetes-实验手册合集.md`（23 本实验手册 + 镜像清单），重新生成命令：`python3 scripts/export_standard_md.py`

## 版本一致性原则

教材 / 实验手册 / 课件 / 大纲必须保持**同一版本基线**：升级 K8s 版本时，先更新实验手册并集群实测（命令与输出为准），再同步教材概念与课件页面，最后运行 `render_slides.js`、`export_standard_md.py`、`build_docs.py` 与 `ci/ci_validate.py`，并更新 `课程大纲.md` / `00-实验镜像清单.md` / `CHANGELOG.md`。
