# K8s 实验手册编辑规范（Style Guide · v3.0）

> 本规范是实验手册各章节文件（`01` ~ `14`）编写与修订的统一对照基准（不含 `00-实验镜像清单.md` 与历史归档完整版）。**以已升级完成的 `manual/07-network-and-service.md` 为现代版式样板。**
>
> **版本基准**：**Kubernetes v1.38 · containerd 2.2 · Ubuntu 24.04 · Calico v3.32+ · Envoy Gateway v1.10 · Helm v4.3**。

---

## 1. 文件与命名

| 规则 | 说明 |
|---|---|
| 文件名保持 `NN-english-name.md` | 全小写英文、单词间用 `-` 连接，覆盖 `01-cluster-installation.md` ~ `14-observability-optional.md` |
| 目录结构不变 | 全部放在 `manual/` 下，与 `00-实验镜像清单.md` 共存 |
| 每个章节文件自包含 | 不依赖外部 Git 仓库即可完成全部核心实验（前置依赖写进 “实验准备”） |
| **实验手册不配图片** | 以清晰文字、YAML、可执行命令与终端参考输出为主（用户锁定红线） |

## 2. 章节文件标准结构（v3.0）

### 2.1 章节骨架

```markdown
# 实验 NN <章节名称>          ← 一级标题，全文件唯一

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/chXX-xxx/">第 X 章 ...</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · ...</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">M 个 Lab（X 必做 / Y 推荐 / Z 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">CKA 考核域</span><span class="k8s-meta-value">域 X ...</span></div>
</div>

## 实验准备

- **前置条件**：<依赖实验 01 部署的 3 节点集群等>
- **自包含说明**：<YAML 已内嵌，无需克隆外部仓库>
- **工作目录**：<如 ~/k8slab/xxx>

!!! info "参考输出说明"
    标明参考输出基于 `192.168.0.x` 约定；新增 v1.38 步骤未实测前显式标注 “待 GCP v1.38 集群实测回填”。

**实验分级**：（表：Lab / 主题 / 级别）

## Lab N <Lab 名称>[（推荐）|（可选·进阶）]   ← 从 1 连续递增

（Lab 内部结构见 §2.2）

## 本章小结

（表格总结各 Lab 级别/知识点 + 核心认知 + 衔接下一实验）
```

> **站内链接规则**：`<div class="k8s-chapter-meta">` 内 HTML `<a>` 用 MkDocs **目录 URL**（如 `../../textbook/ch09-services-load-balancing-networking/`）；正文 Markdown 链接用**相对 `.md` 路径**（如 `01-cluster-installation.md`）。

### 2.2 Lab 内部完整教学结构（六要素，强制）

````markdown
## Lab N <Lab 名称>[（推荐）|（可选·进阶）]

> **目标**：<本实验做什么操作>                    ← ① 目标
> **验证概念**：<验证什么概念>                     ← ② 验证概念

<步骤说明文字>

```bash
<可执行命令，纯命令不带提示符>
```

```yaml
<内嵌 YAML 清单，若有>
```

!!! note "配置要点"                                ← ③ 配置要点（有自建 YAML 时必填）
    逐字段解释 YAML 关键配置含义与为什么这样写。

```text
# 参考输出示例（实际 IP/AGE 因环境而异）
...
```

!!! info "观察点"                                  ← ④ 观察点（所有 get/describe/explain 输出必配）
    说明重点看哪些字段/属性，学员应观察到什么。

!!! tip "CKA 考点"                                 ← （按需补充）
    考试中对应的常见出题方式或速记命令。

!!! warning "生产避坑"                             ← （按需补充）
    常见错误、端口冲突、版本差异与排查提示。

**清理**
<每个 Lab 末尾必须给出清理命令，或注明 “本实验无残留”>  ← ⑤ 清理
````

*(⑥ 本章小结为章节级强制，放在文件末尾。)*

> **一源多出兼容**：上述 `!!! info` / `!!! note` / `!!! warning` / `!!! tip` 与 `<div class="k8s-chapter-meta">` 在 MkDocs Material 渲染为现代卡片；运行 `python3 scripts/export_standard_md.py` 时会自动无损降级为标准 Markdown 供飞书导入与 GitHub 原生浏览。

### 2.2.1 实验分级标注体系

| 级别 | Lab 标题后缀 | 含义 | 使用场景 |
|---|---|---|---|
| **必做** | 不加后缀 | 课程主线，必须完成 | 对应教材核心机制与 CKA 考点 |
| **推荐** | `（推荐）` | 建议完成，加深理解 | 与主线强相关的深化/对比实验 |
| **可选·进阶** | `（可选·进阶）` | 进阶学员选做 | 需装额外组件、资源占用高或传统方案迁移对照 |

**三处必须 100% 一致**：
1. **实验准备**的 “实验分级” 表
2. **Lab 标题**后缀
3. **本章小结**表格的 “级别” 列

*整章可选的实验（如 `14-observability-optional.md`）需在章首显式说明整体级别并在分级表与小结表统一标为 “可选·进阶”。*

### 2.3 结构硬性要求与自动校验

- 一级标题 `#` 全文件唯一
- 每个 Lab 以 `## Lab N` 起头，**编号从 1 连续递增**，严禁跳号/重复（`ci/ci_validate.py` `[5/5]` 自动拦截）
- 所有代码围栏 `` ``` `` 必须成对闭合（`ci/ci_validate.py` `[1/5]` 自动拦截）
- 严禁出现 `$...$` LaTeX 语法或历史损坏字段如 `podeelector`、`namespaceeelector`、`PORT(e)`、`HOSTe`、`Ready/Ready`（`ci/ci_validate.py` `[4/5]` 自动拦截）
- 正文中文引号统一用 “ ”，禁用「」

## 3. 前置条件约定

1. **集群状态**：依赖实验 01 部署的 **3 节点集群**（`node1=192.168.0.11`、`node2=192.168.0.12`、`node3=192.168.0.13`，Ubuntu 24.04，containerd 2.2，`SystemdCgroup = true`，Calico v3.32+）。
2. **公共基础**：kubectl / yaml / 命名空间 / 标签基础统一引用 [01-cluster-installation.md](01-cluster-installation.md) 的 “Kubectl 基础与公共操作”。
3. **自包含**：YAML 内嵌在 Lab 中；第三方 manifest（如 Envoy Gateway、metrics-server、local-path）提供下载命令与国内网络提示。
4. **StorageClass 红线**：`local-path` StorageClass 统一在**实验 08 Lab 4** 安装（不在实验 01）。
5. **上下文与命名空间**：涉及切换上下文的实验（如实验 09）末尾必须切回 `kubernetes-admin@kubernetes`。

## 4. 镜像与外部依赖

- **默认基线版本**：**Kubernetes v1.38 · containerd 2.2 · Calico v3.32+ · Envoy Gateway v1.10 · Helm v4.3**（Helm v3 将于 2027-02 EOL）。
- **`ingress-nginx` 退役说明**：传统 Ingress 已不再作为主线，实验 07 Lab 5 与实验 11 统一采用 **Gateway API（Envoy Gateway）**；传统 Ingress 仅作迁移对照（实验 07 Lab 8）。
- **`katacoda/docker-http-server`**：保留原镜像引用不替换（教学与输出一致性红线）。
- **镜像汇总**：任何镜像新增/变更必须同步更新 `manual/00-实验镜像清单.md`。

## 5. 代码块与实测纪律规范

### 5.1 语言标注（全小写）
- 可执行命令：`` ```bash ``（纯命令，**不带** `root@node1:~#` 提示符）
- YAML 清单：`` ```yaml ``
- 终端参考输出 / 纯文本：`` ```text ``
- JSON：`` ```json ``
- 禁止 `Bash`、`Shell`、`Plaintext`、`YAML` 等大写或非标准标注。

### 5.2 命令与输出分离
- 命令块与参考输出块必须分开，便于学员一键复制执行。
- 参考输出保留真实结构与关键报错信息；不要用理想化文字概括替代终端输出。
- **实测纪律**：所有新特性与升级步骤（原生 Sidecar、In-Place Pod Vertical Scaling、Gateway API、Headlamp、ValidatingAdmissionPolicy CEL、v1.37→v1.38 升级、Helm v4）标准上游链路均已在 GCP 3 节点 Kubernetes v1.38.0 集群实测并回填真实回显；尚未实测的环境适配项（如国内云镜像加速站）须显式标注 `⏳ 国内镜像加速待阿里云/华为云实测`，**严禁伪造未实测的终端输出**。

## 6. 兼容性基线速查

- HPA 使用 `autoscaling/v2`（`v2beta2` 已移除）
- 控制面污点与标签使用 `node-role.kubernetes.io/control-plane`
- PSA 版本标签对齐 `v1.38`（如 `pod-security.kubernetes.io/enforce-version: v1.38`）
- ServiceAccount 令牌使用 `kubectl create token`（TokenRequest API，v1.24+ 无长期静态 Token）
- `kubectl autoscale` 等参数以 K8s v1.38.0 实测输出为准

## 7. 交付前格式自检清单

| # | 检查项 | 说明 |
|---|---|---|
| 1 | 唯一一级标题 | 全文件仅一个 `#` |
| 2 | 顶部导航卡齐全 | `<div class="k8s-chapter-meta">`，HTML `<a>` 用目录 URL |
| 3 | 六要素与分级一致 | 分级表 / Lab 标题后缀 / 本章小结级别列三处 100% 一致 |
| 4 | Lab 编号连续 | `## Lab 1` 起连续递增无跳号/重复 |
| 5 | 语义化 Admonition | `!!! info` / `note` / `warning` / `tip` |
| 6 | 代码块标注规范 | `bash` / `yaml` / `text` 全小写，命令与输出分离 |
| 7 | 中文标点与无 LaTeX | 正文用 “ ”，无「」，无 `$...$` |
| 8 | 围栏偶数与无损坏字符 | 通过 `python3 ci/ci_validate.py --skip-pptx` |
| 9 | 实测纪实标注 | 未实测环境适配项均显式标注 `⏳`，严禁伪造终端输出 |
| 10 | 站内链接正确 | 正文 Markdown 链接使用相对 `.md` 路径 |

---

*修订记录：*
- *v1.0 初稿（2026-08-15）：基于拆分后 `01~09` 制定。*
- *v3.0 升级（2026-12）：文件范围扩展至 `01~14`；基线升级为 **Kubernetes v1.38 / Calico v3.32+ / Envoy Gateway v1.10 / Helm v4.3**；引入 `k8s-chapter-meta` 导航卡、MkDocs Material 语义化 Admonition、一源多出自动降级、`ci_validate.py` 五重自动校验与未实测标注纪律。*
