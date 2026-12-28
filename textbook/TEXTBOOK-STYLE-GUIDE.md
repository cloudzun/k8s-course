# Kubernetes 教材编写规范（Textbook Style Guide · v3.0）

> 本规范是教材（`textbook/` 目录，`ch01~ch19`）编写与修订的统一对照基准。**以已升级完成的第 2 章（`ch02`）与第 9 章（`ch09`）为现代版式与深度样板**。
>
> **版本基准**：**Kubernetes v1.38 · containerd 2.2 · Ubuntu 24.04 · Calico v3.32+ · Envoy Gateway v1.10 · Helm v4.3**。涉及历史版本差异或特性演进处必须显式标注版本号（如 “v1.24+ 无长期静态 Token”、“v1.38 GA”、“Helm v3 将于 2027-02 EOL”）。

---

## 1. 教材定位与边界

| 原则 | 说明 |
|---|---|
| **教材讲 what / why** | 概念、原理、机制、设计决策、选型逻辑、真实排障微案例——“是什么、为什么” |
| **how 在实验手册** | 操作步骤、完整命令序列、手把手 YAML 创建属于 `manual/`；教材只保留**验证点**或**关键概念示例** |
| **教材 ≠ 实验手册说明书** | 教材可独立阅读；实验手册从属于教材（对教材知识点的实操验证） |
| **每章配套关系** | 顶部导航卡与章首引言标注对应实验；章末 “实验演练指引” 指向手册，不复制手册步骤 |

**判断标准**：某一段若删掉后只是 “少了操作步骤”，说明它是 how，应放到实验手册；若删掉后 “原理链条断了”，则保留在教材。

---

## 2. 每章统一现代骨架（v3.0）

```markdown
# 第 N 章 <中文章节名>

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">X 学时</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../chXX-xxx/">第 X 章 ...</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/XX-xxx/">实验 XX</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">CKA 考核域</span><span class="k8s-meta-value">域 X ...</span></div>
</div>

> 章首引言：本章定位 + 核心价值 + **版本基准声明**（Kubernetes v1.38）。

## 学习目标
（“学完本章，你应该能够：” + 编号列表，动词可测量）

## N.1 <一级小节>
### N.1.1 <二级小节>
（含核心机制 Mermaid 流程图、语义化 Admonition、设计指南、生产排障微案例）

## N.x 实验演练指引
（将本章知识点映射到实验手册对应 Lab）

## 本章小结
（要点回顾 + 衔接下一章）

## 思考题

1. <思考题题目>

    ??? success "查看参考答案"
        <要点式参考答案，8 空格缩进>
```

> **站内链接规则（关键）**：
> - `<div class="k8s-chapter-meta">` 内的 HTML `<a>` 标签必须使用 **MkDocs 目录 URL**（例如 `../ch02-kubernetes-overview-and-architecture/`、`../../manual/01-cluster-installation/`）。
> - 正文中的 **Markdown 链接**必须使用**相对 `.md` 路径**（例如 `../manual/01-cluster-installation.md`）。

---

## 3. 语义化 Admonition 与折叠答案规范

本课程基于 **MkDocs Material** 构建在线站点，并由 `scripts/export_standard_md.py` 一源多出自动降级为飞书/GitHub 兼容标准 Markdown。请严格使用以下标准语义类型：

| 语法 | 含义与用途 |
|---|---|
| `!!! abstract "核心认知"` | 本节/本章必须带走的核心心智模型与一句话结论 |
| `!!! warning "生产避坑"` | 线上高频踩坑点、配置陷阱、弃用/EOL 警告 |
| `!!! tip "CKA 考点"` | 2026/2027 新版 CKA 考场技巧、权重与必记参数 |
| `!!! info "排障关联"` | 与第 16 章排障流程、指标/日志/事件的联动提示 |
| `!!! failure "真实生产排障微案例"` | 现象 → 排查证据链 → 根因 → 修复与防复发 |
| `    ??? success "查看参考答案"` | 嵌入在每道思考题下方（4 空格缩进，内容 8 空格缩进） |

> 注意：不要在 `!!!` 语法外手写无法自动降级的自定义 CSS 组件；新加 Admonition 须确保 `scripts/export_standard_md.py` 可正常转译。

---

## 4. 内容规范

### 4.1 概念讲透，不留指针
- 禁止 “详见第 X 章 / 后面会介绍” 这类推脱写法；允许 “第 X 章展开实操 / 第 X 章深化”。
- 重要概念允许前后呼应、多角度加深。

### 4.2 重要概念不用表格带过
- 组件、机制、原理、哲学必须用段落 + 列表 + Mermaid 图展开。
- 表格仅用于两类：**速查类**（命令/端口/字段）与**对比决策类**（选型对比，表后必跟 “选型理由” 段落）。

### 4.3 多选项必讲 “为什么选它”
凡出现多个选项（如 CNI、Gateway 控制器、扩缩方案、外部密钥管理、存储方案），必须讲清：① 特点；② 适用场景；③ 本课程/本场景选择理由；④ 一句话决策逻辑。

### 4.4 重点机制必须展开与画图
- 核心机制（如控制循环、请求旅程、调度两阶段、热更新 `..data` 符号链接、Gateway API 角色分离、准入链、TLS 信任链）必须讲清内部工作过程并给出**完整走查实例**。
- **优先使用 Mermaid 图**（` ```mermaid `，低饱和蓝灰绿配色，中文节点标签用双引号包裹，遵循 `textbook/mermaid_specification.md`），**每张图后必须配读图文字说明**。

### 4.5 命令使用纪律
- 仅作验证点/概念示例，禁止大段操作步骤（归实验手册）。
- 代码块语言标注全小写（`bash`、`yaml`、`text`、`mermaid`、`json`）。

---

## 5. 硬性排版与红线

| 检查项 | 规范要求 |
|---|---|
| **严禁 LaTeX** | 严禁使用 `$...$` 数学语法；复杂度/公式请用反引号（如 `` `O(n)` ``） |
| **中文引号** | 一律使用 “ ”，禁用「」 |
| **代码围栏** | 所有 `` ``` `` 必须成对闭合（偶数） |
| **损坏字符** | 严禁出现重复反引号或历史替换遗留字符（`ci/ci_validate.py` 自动拦截） |
| **术语统一** | 首次出现给中文对照并查阅 `textbook/GLOSSARY.md`（核心资源/组件保留英文） |
| **篇幅参考** | 450–900 行/章（宁深勿浅，不凑字数） |
| **一源多出兼容** | 交付前通过 `python3 ci/ci_validate.py --skip-pptx` 与 `python3 scripts/export_standard_md.py` 检查 |

---

## 6. 质量检查清单（每章交付前自查）

- [ ] 顶部含标准 `<div class="k8s-chapter-meta">` 导航卡（HTML 链接为目录 URL）
- [ ] 章首声明版本基线 **Kubernetes v1.38**，正文 Markdown 链接为相对 `.md`
- [ ] 已升级语义化 Admonition（`abstract` / `warning` / `tip` / `info` / `failure`）
- [ ] 核心架构/流程使用清晰 Mermaid 图（中文标签双引号），图后有文字讲解
- [ ] 每道思考题下方嵌入 `    ??? success "查看参考答案"`（缩进正确）
- [ ] 无 “后面会介绍” 指针、无重要概念表格敷衍、术语与 `GLOSSARY.md` 一致
- [ ] 无 `$...$` LaTeX、无「」、代码围栏偶数、无重复/损坏反引号

---

> 版本记录：
> - v1.0：基于第 1–3 章编写实践固化（2026-08）
> - v1.1：扩展 ch01~ch19，新增 GLOSSARY 与设计指南（2026-08）
> - v3.0：对齐 **Kubernetes v1.38** 基线；新增 `k8s-chapter-meta` 导航卡、MkDocs Material 语义化 Admonition、折叠参考答案、Mermaid 优先、禁用 LaTeX 与一源多出降级兼容规范（2026-12）
