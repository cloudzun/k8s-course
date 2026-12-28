# Kubernetes 容器云原生实战课程

![License: CC BY-NC-ND 4.0](https://img.shields.io/badge/License-CC%20BY--NC--ND%204.0-lightgrey.svg)
![CI](https://github.com/cloudzun/k8s-course/actions/workflows/validate.yml/badge.svg)

一套可直接授课、可在线阅读、可持续演进的 Kubernetes 实战课程（**v3.0**）：**教材（19 章）+ 实验手册（14 个实验 / 98 个 Lab）+ 一源双出授课课件（PPTX + reveal.js 网页版）**一体化交付，全面对齐 **Kubernetes v1.38 · containerd 2.2 · Ubuntu 24.04 · Calico v3.32+ · Envoy Gateway v1.10 · Helm v4.3** 与 **2026/2027 新版 CKA 认证**。

> **许可**：本仓库采用 [CC BY-NC-ND 4.0](LICENSE)（署名-非商业-禁止演绎）。引用/分享请注明出处；禁止商用与修改后分发。

## 目录结构

```text
k8s-course/
├── 课程大纲.md                 # 标准模式课程大纲（v3.0：概述/目标/受众/四级目录/学时/考核）
├── README.md                   # 本文档
├── agent.md                    # AI 协作代理工作约定（含版本基线与更新指南）
├── CHANGELOG.md                # 全部修订历史
├── mkdocs.yml                  # MkDocs Material 在线课程站点配置
│
├── textbook/                   # 教材（19 章 + 大纲 + 术语表 + 规范 + 参考答案）
│   ├── ch01~ch19-*.md          # 统一含导航卡、语义化 Admonition、Mermaid 图、折叠答案
│   ├── COURSE-OUTLINE.md       # 教材章 ↔ 实验 Lab 逐条映射
│   ├── GLOSSARY.md             # 统一术语对照表（字母序）
│   ├── 思考题参考答案.md        # 讲师版参考答案汇总
│   ├── TEXTBOOK-STYLE-GUIDE.md # 教材编写规范
│   └── mermaid_specification.md# Mermaid 图表规范
│
├── manual/                     # 实验手册（14 个实验 + 镜像清单 + 规范）
│   ├── 00-实验镜像清单.md       # 全部镜像 + 国内加速指引
│   ├── 01-cluster-installation.md ～ 14-observability-optional.md
│   └── STYLE-GUIDE.md          # 实验编写规范（含六要素与分级体系 §2.2.1）
│
├── ppt/                        # 授课课件（pptxgenjs 源码 + 共享设计系统 + PPTX）
│   ├── shared/                 # 统一现代云原生设计系统（tokens.js / components.js / common.js）
│   ├── course-master/          # 总封面 + 目录 + 结尾母版
│   ├── ch01~ch19/              # 每章：common.js + compile.js + slide-NN.js + output/*.pptx
│   └── Kubernetes-容器云原生实战课程-完整版.pptx   # 439 页完整版
│
├── scripts/                    # 一源多出自动化工程脚本
│   ├── render_slides.js        # slide-NN.js → reveal.js 网页课件 HTML（build/slides/）
│   ├── build_docs.py           # 同步源码与网页课件生成 MkDocs docs/ 目录与首页
│   └── export_standard_md.py   # 自动降级转译生成飞书/GitHub 兼容标准 Markdown 合集
│
├── ci/                         # 自动化质量门禁
│   └── ci_validate.py          # 五重校验：fence / 敏感信息 / PPTX 越界 / 损坏字符 / Lab 连续性
│
├── 合集/                       # 由 export_standard_md.py 自动生成的标准 Markdown 合集
├── assets/reveal/              # 自包含 reveal.js 静态资源
└── misc/                       # 历史存档与评审记录（备查）
```

## 快速开始

**讲师**：
1. 课堂演示：使用 `ppt/Kubernetes-容器云原生实战课程-完整版.pptx`，或直接打开在线站点中的 **reveal.js 网页课件**（同源生成、无需安装 Office）
2. 按 [课程大纲.md](课程大纲.md) 规划学时；实验按分级（必做 67 / 推荐 23 / 可选·进阶 8）取舍
3. 授课环境：3 台云主机按实验 01 安装集群；镜像预拉见 [manual/00-实验镜像清单.md](manual/00-实验镜像清单.md)

**学员**：
1. 读教材对应章节（含 Mermaid 架构图与折叠思考题答案）→ 做对应实验（先必做）→ 用网页课件或 PPTX 复习
2. 排障与考试冲刺：实验 10 + 第 19 章新版 CKA 备考指南（含 Gateway API 高频题型）

## 关键约定

| 约定 | 位置 |
|---|---|
| 实验六要素与分级标注体系（必做 / 推荐 / 可选·进阶） | [manual/STYLE-GUIDE.md](manual/STYLE-GUIDE.md) §2.2.1 |
| 教材 “是什么 / 为什么” 定位与 MkDocs 版式规范 | [textbook/TEXTBOOK-STYLE-GUIDE.md](textbook/TEXTBOOK-STYLE-GUIDE.md) |
| 统一术语表（含 Gateway API / DRA / CEL / Helm v4 等） | [textbook/GLOSSARY.md](textbook/GLOSSARY.md) |
| 章节 ↔ 实验 ↔ CKA 映射 | [课程大纲.md](课程大纲.md) + [textbook/COURSE-OUTLINE.md](textbook/COURSE-OUTLINE.md) |
| 所有修订留痕 | [CHANGELOG.md](CHANGELOG.md) |

## 环境基线（v3.0）

- **Kubernetes v1.38 · containerd 2.2 · Ubuntu 24.04 · Calico v3.32+ · Envoy Gateway v1.10 · Helm v4.3**
- 3 节点（1 控制面 + 2 工作节点）；cgroups v2 + `SystemdCgroup = true`；etcd 静态加密；local-path 默认 StorageClass（实验 08 Lab 4 安装）
- 实测纪律：v3.0 新增特性的终端输出在未上 GCP v1.38 3 节点集群复核前显式标注 “待集群实测回填”，绝不伪造输出
- 国内网络：`docker.io`、`registry.k8s.io`、`quay.io` 加速策略详见实验 01 与镜像清单

## 工程工作流与一源多出

本课程采用 **一源多出（Single Source of Truth）** 自动化流水线：

```bash
# 1. 同一套 slide 源码渲染 reveal.js 网页课件（输出至 build/slides/）
node scripts/render_slides.js

# 2. 同步教材、实验手册、大纲与网页课件，生成现代云原生 MkDocs 站点源码（docs/）
python3 scripts/build_docs.py
mkdocs build

# 3. 将 MkDocs Material 扩展语法（!!! / ??? / === / k8s-chapter-meta）自动降级为标准 Markdown 合集
python3 scripts/export_standard_md.py

# 4. 运行五重 CI 质量门禁（本地无 python-pptx 时可加 --skip-pptx）
python3 ci/ci_validate.py --skip-pptx
```

- **改课件设计系统**：统一维护 `ppt/shared/`（`tokens.js` / `components.js` / `common.js`），避免多处样式漂移；单章编译仍在 `ppt/chXX/` 运行 `node compile.js`。
- **定期升级 K8s 版本**：完整六步流程见 [agent.md](agent.md) 第 7 节 “教材更新指南”。

## 分发与在线阅读

- **GitHub Pages 在线课程站**：推送 `main` 分支后由 `.github/workflows/pages.yml` 自动执行 `render_slides.js` → `build_docs.py` → `mkdocs build` 部署（集成教材、实验手册、Mermaid 深浅双模图与 reveal.js 网页课件）
- **飞书在线文档**（云空间 “Kubernetes 实战课程” 文件夹，由 `合集/` 下自动降级产物导入）：
  - [教材合集（19 章）](https://zsyhjtnsa5.feishu.cn/docx/Ye0BdZfuGo5tsExLOAucRrxjn58)
  - [实验手册合集（14 实验）](https://zsyhjtnsa5.feishu.cn/docx/Fp6odXRKmof6CHxkKy8cu4Zunpf)
- **本地标准 Markdown 合集**：`合集/Kubernetes-教材合集.md`、`合集/Kubernetes-实验手册合集.md`（重新生成：`python3 scripts/export_standard_md.py`）

## 版本一致性原则

教材 / 实验手册 / 课件 / 大纲必须保持**同一版本基线**：升级 K8s 版本时，先更新实验手册并集群实测（命令与输出为准），再同步教材概念与课件页面，最后运行 `scripts/export_standard_md.py`、`scripts/build_docs.py` 与 `ci/ci_validate.py`，并更新 `课程大纲.md` / `00-实验镜像清单.md` / `CHANGELOG.md`。
