# 第 21 章 Helm v4 与 Kustomize（应用打包与交付）

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Helm v4.3.x</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">4 学时（理论 2h + 实验 2h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch20-troubleshooting-and-reliability/">第 20 章 故障排查与可靠性工程</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/21-helm-and-kustomize/">实验 21 Helm v4 与 Kustomize</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1 / CKAD 域 2（应用部署与交付）</span></div>
</div>

> 本章补齐企业级应用打包与多环境配置交付的核心工具链——**Helm v4（打包、参数化与版本回滚）**与 **Kustomize（无模板的声明式环境定制）**。**Helm v4** 已于 2025 年 11 月正式发布（当前安全维护线为 **v4.3.x**），而 **Helm v3 将于 2027 年 2 月 10 日彻底停止安全维护（EOL）**。本章所有命令、安全实践与迁移指南均已对齐 **Helm v4.3.x + Kubernetes v1.38** 基线；上层基于 Git 的持续交付闭环（**GitOps：Argo CD / Flux**）将在 [第 22 章](ch22-crd-operator-and-gitops.md) 系统展开。

## 学习目标

学完本章，你应该能够：

1. 说出裸 YAML 管理在生产中的三个核心痛点，以及 Helm 与 Kustomize 各自的设计哲学
2. 解释 Helm 核心模型（Chart / Release / Repository / OCI Registry）、Chart 目录结构与完整模板渲染流程
3. 熟练掌握 Helm v4 核心命令（`template` / `install` / `upgrade --install` / `rollback` / `push` / `pull`）、values 覆盖优先级与 OCI 摘要锁定安装
4. 说出 **Helm v4 相对于 v3 的关键演进与破坏性变更**（Server-Side Apply、`kstatus`、`--rollback-on-failure`、`registry login`、插件化 post-renderer），并能按清单完成迁移
5. 解释 Kustomize 的 `base` / `overlay` 定制机制，做出合理的 **Helm vs Kustomize 选型**并落地“Helm 打包 + Kustomize Overlay”组合架构
6. 说明 Helm / Kustomize 产物如何接入企业发布流水线与供应链安全防线，并理解其与第 22 章 GitOps 声明式闭环的衔接关系

---

## 21.1 为什么需要应用交付工具链

### 21.1.1 裸 YAML 管理的三大痛点

在 [第 23 章](ch23-comprehensive-practical-wordpress.md) 的综合实战中，WordPress 应用包含十余个 YAML 清单——教学演示非常清晰，但进入多环境生产后会立刻暴露出三个硬伤：

1. **大量重复（DRY 原则失守）**：每个环境（`dev` / `staging` / `prod`）都需要一份几乎相同的 YAML，差异仅在镜像 Tag、副本数、域名、资源配额或存储类。复制粘贴极易出现“改了一处、漏了三处”的配置漂移。
2. **无法参数化**：原生 YAML 只是静态数据结构，没有“变量”“条件判断”或“循环”，难以在不同环境间复用同一套应用定义，也无法把一套基础组件（如 Prometheus、Envoy Gateway）分发给外部团队。
3. **缺乏应用级版本与回滚**：散落在各处的 YAML 文件没有“应用包”边界，Deployment、Service、ConfigMap、HTTPRoute 之间缺乏原子升级、依赖管理与一键整体回滚的能力。

### 21.1.2 两大互补工具与上层闭环演进

| 工具 / 模式 | 核心定位 | 机制特点 | 工程类比 |
|:---|:---|:---|:---|
| **Helm v4** | **应用打包与发布** | 模板（Go Template）+ `values.yaml` 渲染；原生支持版本历史、回滚、依赖与 OCI 分发 | Linux 的 `apt` / `dnf` 包管理器 |
| **Kustomize** | **环境化配置定制** | 不引入模板语言，以 `base` + `overlay` 补丁叠加实现“原样 + 差异” | `git diff` 配置补丁层 |
| **GitOps（见第 22 章）** | **声明式持续交付闭环** | 以 Git 为唯一事实源（SSOT），集群内控制器（Argo CD / Flux）自动拉取并调和 Helm / Kustomize 产物 | 交付层的 Kubernetes 控制循环 |

!!! abstract "核心认知（先分场景，再选工具）"
    **打包分发应用 / 安装第三方开源组件 → Helm**；**内部业务项目多环境差异化定制 → Kustomize**；**既想复用第三方 Chart、又想打私有安全补丁 → Helm + Kustomize 组合**；**生产级自动同步与防漂移 → 上层统一交由 [第 22 章](ch22-crd-operator-and-gitops.md) 的 GitOps（Argo CD / Flux）驱动**。

---

## 21.2 Helm v4：Kubernetes 的包管理器

### 21.2.1 核心模型与 OCI 仓库演进

```mermaid
flowchart LR
    CH["Chart\n（应用包：模板 + 默认值）"]
    RE["Release\n（部署实例：含 revision 历史）"]
    OCI["OCI Registry（现代首选）\nHarbor / GHCR / ECR\noci://registry/org/app:1.2.3"]
    HTTP["传统 HTTP Chart 仓库\nindex.yaml + .tgz 包"]

    CH -- "helm upgrade --install" --> RE
    CH -. "helm package + helm push" .-> OCI
    CH -. "旧式索引分发" .-> HTTP
    RE -- "按版本 / Digest 拉取" --> OCI
    RE -. "依赖拉取" .-> HTTP

    style CH fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style RE fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style OCI fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style HTTP fill:#F5F5F5,stroke:#666666
```

> 读图要点：**Chart 是静态安装包、Release 是集群中的运行实例、OCI Registry 是现代分发中心**。同一份 Chart 可以被反复安装为多个相互独立的 Release（如 `dev/web` 与 `prod/web`），每个 Release 拥有独立的 `revision` 版本历史（默认以 Secret 形态保存在目标 Namespace 中），支持独立升级、回滚与卸载。

- **Chart**：应用的标准打包单元（类比 `.deb` / `.rpm`），包含元数据、默认配置与资源模板。
- **Release**：Chart 在集群中的一次安装实例（有名称、有命名空间、有 revision 版本号）。
- **Repository / OCI Registry**：存放与分发 Chart 的中心仓库。**Helm v4 默认原生支持 OCI（Open Container Initiative）协议**，无需再维护单独的 `index.yaml` 文件，直接与现有容器镜像仓库（Harbor、GHCR、ACR、ECR、Artifact Registry）共用统一鉴权、扫描与签名体系。

### 21.2.2 Chart 目录结构解剖

```text
myapp/
├── Chart.yaml          # 元数据：name、version（Chart 版本）、appVersion（应用版本）、dependencies
├── Chart.lock          # 依赖锁定文件（执行 helm dependency update 生成）
├── values.yaml         # 默认配置值（镜像 tag、副本数、域名、资源配额等）
├── values-prod.yaml    # （可选）生产环境覆盖值
├── values.schema.json  # （可选）JSON Schema 校验，在渲染前拦截非法 values 输入
├── templates/          # 资源模板目录（Go Template + Sprig 函数库）
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── httproute.yaml  # 现代七层路由（Gateway API）
│   ├── _helpers.tpl    # 公共命名模板（名称截断、统一标签等，不直接生成 YAML）
│   ├── NOTES.txt       # 安装完成后打印的提示信息
│   └── tests/          # helm test 连通性自测 Pod 模板
└── charts/             # （可选）子 Chart 依赖（.tgz 或解包目录）
```

!!! tip "区分 `version` 与 `appVersion`"
    在 `Chart.yaml` 中，**`version`** 是 Chart 包自身的语义化版本号（如 `1.4.0`，改模板或默认 values 就要递增）；**`appVersion`** 是其内部部署的业务应用版本（如 `2.8.1`，仅作人类可读标识）。`helm push` 与 `--version` 指定的都是 Chart 的 `version`。

### 21.2.3 模板渲染完整流程

理解 Helm 最重要的一张图是“**渲染在客户端完成，应用在服务端发生**”——从输入配置到集群对象生效的完整流水线如下：

```mermaid
flowchart TB
    subgraph INPUT["① 配置合并（优先级从低到高）"]
        V0["Chart 内置 values.yaml"]
        V1["-f values-prod.yaml\n（支持多文件/多文档 YAML）"]
        V2["--set / --set-string / --set-file\n（命令行最高优先级）"]
        V0 --> V1 --> V2
    end

    subgraph ENGINE["② Go Template 渲染引擎（客户端本地执行）"]
        SC["values.schema.json 校验"]
        TP["templates/*.yaml + _helpers.tpl\n（结合 .Values / .Release / .Chart）"]
        CHK["YAML 语法解析与清理空文档"]
        SC --> TP --> CHK
    end

    subgraph POST["③ 可选后处理（Post-Renderer）"]
        PR["Helm v4 插件化后处理\n（如 Kustomize Overlay 补丁）"]
    end

    subgraph APPLY["④ 下发集群与状态跟踪"]
        SSA["Server-Side Apply（v4 新装默认）\n向 kube-apiserver 提交清单"]
        KS["kstatus 等待就绪（--wait）\n含自定义资源 CRD 状态检测"]
        SEC["写入 Release Secret（revision + 1）\n供 diff / rollback 使用"]
        SSA --> KS --> SEC
    end

    INPUT --> ENGINE --> POST --> APPLY

    style INPUT fill:#FFF3E0,stroke:#E08A3C
    style ENGINE fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style POST fill:#F5F5F5,stroke:#666666
    style APPLY fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：配置合并遵循“**命令行参数 > 右侧 `-f` 文件 > 左侧 `-f` 文件 > 默认 `values.yaml`**”，校验与 Go Template 渲染全部在本地完成；只有进入步骤 ④ 时才会通过 **Server-Side Apply（SSA）** 提交给 `kube-apiserver`，并由 `kstatus` 监测包含 CRD 在内的资源健康状态。

**模板语法示例**：

```yaml
# templates/deployment.yaml（片段）
spec:
  replicas: {{ .Values.replicaCount }}
  template:
    spec:
      containers:
      - name: {{ .Chart.Name }}
        image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
        {{- if .Values.resources }}
        resources:
          {{- toYaml .Values.resources | nindent 10 }}
        {{- end }}
```

```yaml
# values.yaml
replicaCount: 3
image:
  repository: nginx
  tag: "1.27"
```

- **三种核心模板指令**：取值占位符 `{{ .Values.replicaCount }}`、条件分支 `{{- if .Values.enabled }}...{{- end }}`、列表循环 `{{- range .Values.hosts }}...{{- end }}`（开头的 `-` 用于吞掉多余空行与缩进）。
- **values 覆盖优先级（从高到低）**：`--set` / `--set-string` 命令行参数 > 右侧 `-f` 指定文件 > 左侧 `-f` 指定文件 > Chart 内置 `values.yaml` 默认值。
- **Helm v4 新特性：多文档 Values（Multi-Document Values）**：允许用 `---` 在同一份 YAML 文件中按条件或分段组织复杂配置，减少碎片文件。
- **渲染预检利器**：执行 `helm template my-release ./myapp -f values-prod.yaml --debug` 在本地直接输出最终 YAML，不触碰集群即可提前发现缩进、空值或逻辑错误。

### 21.2.4 Helm v4 高频命令与 OCI 实战

```bash
# ① 搜索与安装第三方 Chart（传统 HTTP 仓库）
helm repo add bitnami https://charts.bitnami.com/bitnami
helm repo update
helm search repo nginx --versions

# ② 本地打包、校验与预渲染（CI 必做）
helm lint ./myapp
helm template my-release ./myapp -f values-prod.yaml
helm package ./myapp                              # 生成 myapp-0.1.0.tgz

# ③ OCI 仓库登录、推送与摘要锁定安装（Helm v4 推荐）
# 注意：Helm v4 的 helm registry login 只接受纯域名，不要带 https:// 或路径！
helm registry login ghcr.io -u <用户名>
helm push myapp-0.1.0.tgz oci://ghcr.io/myorg/charts

# 按版本安装
helm upgrade --install my-release oci://ghcr.io/myorg/charts/myapp \
  --version 0.1.0 -n prod --create-namespace -f values-prod.yaml

# 按不可变摘要（Digest）安装（防供应链篡改）
helm upgrade --install my-release \
  oci://ghcr.io/myorg/charts/myapp@sha256:0123456789abcdef... \
  -n prod --wait --rollback-on-failure

# ④ 升级、历史查看、回滚与卸载
helm list -A
helm upgrade my-release ./myapp --set-string image.tag=1.28 --wait --rollback-on-failure
helm history my-release -n prod
helm rollback my-release 1 -n prod
helm uninstall my-release -n prod
```

!!! warning "生产避坑：数字型 Tag 务必用 `--set-string`！"
    使用 `--set image.tag=1.20` 或 `--set image.tag=20260101` 时，Helm 解析器可能把它们误判为浮点数 `1.2` 或科学计数法 `2.0260101e+07`，导致 `ImagePullBackOff`！传递镜像 Tag 或纯数字字符串时，请始终使用 **`--set-string`** 或写入 `values-*.yaml` 并加引号（如 `tag: "1.20"`）。

### 21.2.5 版本历史与回滚机制

```text
helm upgrade --install（首次） → revision 1（STATUS: deployed）
helm upgrade（升级镜像）       → revision 2（STATUS: deployed；rev 1 → superseded）
helm upgrade（配置出错+回滚）  → revision 3（failed）→ 自动/手动 rollback → revision 4（内容同 rev 2）
```

> 每次 `install`、`upgrade` 或 `rollback` 都会新增一个递增的 `revision`（与 [第 5 章](ch05-workload-controllers.md) Deployment 的 revision 机制同源）。回滚到 `revision 1` 并不会删除历史，而是生成一个新的 `revision` 恢复到当时的期望状态——审计链路完整可追溯。

---

## 21.3 Helm v3 → v4 升级与迁移指南（必读）

**Helm v4** 是 Helm 六年来的首个大版本更新（2025 年 11 月发布，当前安全维护线 **v4.3.x**，如 2026 年 12 月发布的 `v4.3.3`）。

!!! warning "生产避坑：Helm v3 EOL 时间表（2027 年 2 月 10 日）"

    - **2026 年 9 月 9 日**：Helm v3 最后一个功能/客户端库小版本发布，此后不再接收常规 Bug 修复与新 K8s API 适配。
    - **2027 年 2 月 10 日**：**Helm v3 彻底停止安全补丁更新（EOL）**。所有生产 CI/CD 流水线、Argo CD / Flux 及运维工作站应在截止日前完成向 Helm v4 的迁移。

**好消息**：现有符合 `apiVersion: v2` 规范的 Helm v3 Chart 无需重写即可直接被 Helm v4 渲染和安装；Helm v4 也能直接接管已有 Helm v3 创建的 Release 历史。真正的兼容性断点集中在 **CLI 参数、应用策略、OCI 登录与插件机制**：

| 变更维度 | Helm v3 旧行为 | Helm v4 新行为（v4.3.x） | 迁移处理建议 |
|:---|:---|:---|:---|
| **资源更新策略** | 客户端三方合并（Client-Side Apply） | **新装 Release 默认 Server-Side Apply（SSA）**；升级存量 v3 Release 保持原策略 | 新装无需改动；存量可显式 `--server-side` 灰度切换，冲突时配合 `--force-conflicts` |
| **失败自动回滚参数** | `--atomic` | 重命名为 **`--rollback-on-failure`** | CI 脚本全量替换（旧参数暂报弃用告警） |
| **强制重建参数** | `--force` | 重命名为 **`--force-replace`** | CI 脚本全量替换，避免与 SSA `--force-conflicts` 混淆 |
| **等待就绪检测（`--wait`）** | 仅检测内置核心资源简单状态 | 集成 **`kstatus`**，同步检测 CRD 自定义资源健康状态 | 确保执行 Helm 的 ServiceAccount 拥有 **`watch`** RBAC 权限；临时兼容可用 `--wait=legacy` |
| **OCI 仓库登录** | 允许传完整 URL（如 `https://ghcr.io/org`） | **仅允许纯域名**（如 `ghcr.io`） | 排查所有 CI 脚本中的 `helm registry login`，去掉协议头与路径 |
| **OCI 开关环境变量** | 早期需 `HELM_EXPERIMENTAL_OCI=1` | OCI 默认内置稳定，**再设置该变量会报错** | 删除 CI 中残留的 `HELM_EXPERIMENTAL_OCI` |
| **Post-Renderer** | 可传任意本地可执行脚本路径 | **改为插件机制**，需传入插件名（并支持可选 Wasm 运行时） | 将自定义后处理脚本封装为 Helm 插件再引用 |
| **版本查询参数** | `helm version --client` | `--client` 参数已移除 | 直接使用 `helm version` |

**四步平滑迁移清单**：

1. **双版本并行验证**：在 CI 或本机保留旧版同时安装 `helm4`，先跑 `helm4 template` 检查全部现有 Chart 能否干净渲染。
2. **全局检索流水线脚本**：搜索并修正 `--atomic`、`--force`、`helm registry login http`、`--post-renderer`、`HELM_EXPERIMENTAL_OCI` 与 `helm version --client`。
3. **核对 RBAC `watch` 权限**：执行 `kubectl auth can-i watch pods --as=system:serviceaccount:<ns>:<helm-sa>`，确认 `kstatus` 检查不会因缺权限而超时。
4. **先非核心 Release 后全量**：先在一个测试环境 Release 验证升级保持原有 apply 策略，再逐步切换 SSA 与全集群工具链（含 Argo CD / Flux 版本同步升级）。

---

## 21.4 Kustomize：无模板的环境化定制

### 21.4.1 核心理念：原样声明 + 补丁叠加

Kustomize（已内置于 `kubectl`，通过 `-k` 参数直接调用）采取与 Helm 截然不同的设计哲学：**不引入任何模板语言**。所有资源文件始终是 100% 合法、可直接审阅的 Kubernetes YAML，通过 `base`（公共基线）与 `overlays`（环境差异层）叠加出最终清单：

```text
app-manifests/
├── base/
│   ├── deployment.yaml          # 标准 Deployment（replicas: 2, image: myapp:1.0.0）
│   ├── service.yaml
│   ├── httproute.yaml
│   └── kustomization.yaml       # 声明 base 包含哪些资源与通用标签
└── overlays/
    ├── dev/
    │   └── kustomization.yaml   # 命名空间 dev-、副本 1、镜像 tag dev-latest
    └── prod/
        ├── kustomization.yaml   # 命名空间 prod-、加前缀、引用补丁文件
        └── patch-scale.yaml     # Strategic Merge Patch：副本 5 + 提高内存 limits
```

```yaml
# overlays/prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

namespace: prod
namePrefix: prod-

resources:
  - ../../base

images:
  - name: registry.example.com/myapp
    newTag: v1.2.3                    # 直接重写镜像标签，无需改 base！

patches:                              # 新版统一使用 patches 字段（替代已弃用的 patchesStrategicMerge）
  - path: patch-scale.yaml
    target:
      kind: Deployment
      name: myapp

configMapGenerator:                   # 自动追加内容哈希后缀，实现配置变更滚动重启！
  - name: app-config
    literals:
      - LOG_LEVEL=info
      - FEATURE_CANARY=false
```

```bash
# 预览叠加后的最终 YAML（不应用）
kubectl kustomize overlays/prod

# 直接应用到集群（等效于先渲染再 apply）
kubectl apply -k overlays/prod
```

!!! tip "神技：`configMapGenerator` / `secretGenerator` 自动滚动重启"
    还记得 [第 8 章](ch08-configuration-management.md) 的痛点吗？修改 ConfigMap 后默认不会触发 Deployment 滚动更新。Kustomize 的 `configMapGenerator` 会自动给生成的 ConfigMap 名字加上**内容哈希后缀**（如 `app-config-8d4f9m2g6h`）并自动改写 Deployment 里的引用名——一旦配置变化，`kubectl apply -k` 会自动触发零停机滚动更新！

### 21.4.2 Helm vs Kustomize 深度选型对比

| 维度 | Helm v4 | Kustomize |
|:---|:---|:---|
| **核心机制** | Go Template 模板 + `values.yaml` 渲染 | `base` + `overlay` 无模板补丁覆盖 |
| **学习与维护成本** | 需掌握模板语法、缩进函数与 `_helpers.tpl` | **平缓**（纯原生 YAML，CR/Diff 极清晰） |
| **打包分发与生态** | **极强**（OCI 仓库分发、Artifact Hub 海量现成 Chart） | 弱（主要依赖 Git 目录或远程 Git URL 引用） |
| **应用级版本回滚** | **原生支持**（Release `revision` 历史 + `rollback`） | 无内置回滚（依赖 Git Revert + 重新 apply） |
| **依赖管理** | 支持 `dependencies` 子 Chart | 无包依赖管理机制 |
| **适用场景** | **安装第三方基础设施组件、对外分发标准应用包** | **内部微服务跨 dev/staging/prod 环境定制** |

### 21.4.3 生产最佳实践：Helm 打包 + Kustomize Overlay 组合

真实企业里最常见、最优雅的用法不是二选一，而是**强强联合**：用 **Helm 复用官方标准 Chart**（如 Envoy Gateway、Prometheus、cert-manager），再用 **Kustomize Overlay 追加企业专属补丁**（如内部注解、Sidecar 注入、自定义 NetworkPolicy、特定污点容忍），而无需 Fork 并维护一份庞大的上游 Chart！

```yaml
# kustomization.yaml（组合用法：helmCharts 渲染上游 Chart + patches 叠加私有补丁）
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

helmCharts:
  - name: gateway-helm
    repo: oci://docker.io/envoyproxy
    version: 1.10.0
    releaseName: eg
    namespace: envoy-gateway-system
    valuesFile: values-corp.yaml

patches:
  - path: patch-node-selector.yaml
    target:
      kind: Deployment
      name: envoy-gateway
```

```bash
# 使用 --enable-helm 开启 Kustomize 内置 Helm 渲染支持（需本机安装 helm v4）
kubectl kustomize --enable-helm . | kubectl apply -f -
```

> 另一种常见组合方式是：**在 Helm v4 中通过插件化 `--post-renderer` 调用 Kustomize**，或者直接交给 [第 22 章](ch22-crd-operator-and-gitops.md) 的 **Argo CD / Flux** 在 GitOps 流水线中无缝编排。

---

## 21.5 企业发布流程与供应链安全

```mermaid
flowchart LR
    A["① 构建业务镜像\n打固定 Tag + SBOM"] --> B["② 校验与打包 Chart\nhelm lint / template / package"]
    B --> C["③ 推送 OCI Registry\n记录不可变 Digest"]
    C --> D["④ 更新 Git 配置仓库\n修改目标环境 values / Overlay"]
    D --> E["⑤ GitOps 控制器调和\n（见第 22 章 Argo CD / Flux）"]

    style A fill:#E8F4FD,stroke:#4A90D9
    style B fill:#E8F4FD,stroke:#4A90D9
    style C fill:#FFF3E0,stroke:#E08A3C
    style D fill:#FFF3E0,stroke:#E08A3C
    style E fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：Helm 与 Kustomize 负责把“应用包与环境差异”收敛为可复现、可校验的声明式产物；进入步骤 ④ 之后，真正消除状态漂移与外部 CI 高权限风险的最后一公里，由 GitOps 控制器接手。

**生产供应链安全三道防线**（完整软件供应链加固、Trivy / SBOM / Cosign 实操详见 [第 16 章](ch16-supply-chain-security.md)）：

1. **镜像与 Chart 均使用固定版本或 Digest**：拒绝 `:latest`（“移动靶”导致回滚不可复现）；核心组件优先使用 `@sha256:...` 不可变摘要锁定（Helm v4 原生支持）。
2. **签名与来源验证**：启用 **Cosign / Sigstore** 对 OCI Chart 与镜像签名（兼容传统 GPG `--verify`），配合准入策略（[第 13 章](ch13-admission-and-container-security.md)）拒绝未经签名的产物入群。
3. **最小权限与只读制品库**：私有 OCI Registry 按项目划分 Pull/Push 权限；CI 只有推制品和提 PR 的权限，不直接持有生产集群写凭据。

!!! info "从“命令式交付”迈向“声明式闭环”"
    单纯执行 `helm upgrade --install` 或 `kubectl apply -k` 仍属于**一次性推送（Push）动作**——若线上被人工 `kubectl edit` 修改，Helm 或 Kustomize 不会主动察觉并自愈。下一章（[第 22 章 平台扩展与 GitOps](ch22-crd-operator-and-gitops.md)）将系统展开 **CRD / Operator 调和循环** 与 **GitOps（Argo CD / Flux）拉取式持续交付闭环**，补齐“装完之后怎么持续对齐与自治运维”的拼图。

---

## 21.6 实验演练指引

本章配套 [实验 21 “Helm v4 与 Kustomize 应用交付”](../manual/21-helm-and-kustomize.md)（3 个完整 Lab）：

- **Lab 1（必做）**：认识 Chart 目录结构、`helm lint` / `helm template` 渲染检查与 `helm package` 打包（§21.2.2–§21.2.3）
- **Lab 2（必做）**：完整演练 `helm upgrade --install`、`helm history`、`helm rollback` 与 Helm v4 默认 Server-Side Apply 行为（§21.2.4–§21.2.5）
- **Lab 3（推荐）**：多环境 `values-dev.yaml` / `values-prod.yaml` 切换 + Kustomize `base`/`overlay` 与 `kubectl apply -k` 对比实战（§21.4）

> 延伸练习：学完第 23 章后，试着把 WordPress 的裸 YAML 改造成一个包含 `Gateway`/`HTTPRoute`、MySQL StatefulSet 与 NetworkPolicy 的完整 Chart，并分别渲染出 `dev` 与 `prod` 两套配置。

---

## 本章小结

- **裸 YAML 痛点**：重复、无参数化、无应用级版本与回滚——应用交付工具链的出发点
- **Helm v4 核心模型**：Chart（包）→ Release（实例）→ OCI Registry（现代分发中心）；模板渲染在客户端完成，支持 `values.schema.json` 校验与 `helm template` 预检
- **Helm v3 → v4 关键迁移（v3 将于 2027-02-10 EOL）**：新装默认 Server-Side Apply、`--rollback-on-failure` 替代 `--atomic`、`--force-replace` 替代 `--force`、`kstatus` 增强等待、`helm registry login` 仅限纯域名、Post-Renderer 插件化
- **Kustomize**：无模板 `base` + `overlay` 补丁叠加、`patches` 规范字段、`configMapGenerator` 自动哈希触发滚动更新，`kubectl apply -k` 开箱即用
- **选型与组合**：分发/第三方组件选 Helm，内部多环境定制选 Kustomize，企业常用“Helm 渲染 + Kustomize 补丁”组合
- **衔接持续交付**：Helm 与 Kustomize 产出声明式清单后，配合不可变 Digest、Cosign 签名与第 22 章的 GitOps 控制器形成完整生产交付链路

**衔接下一章**：[第 22 章 平台扩展（CRD / Operator）与 GitOps 持续交付](ch22-crd-operator-and-gitops.md)——深入剖析 Kubernetes 的可扩展基石（CRD Schema 与 Operator 调和循环），并落地基于 Argo CD / Flux 的 Pull 式 GitOps 持续交付与漂移自愈闭环。

## 思考题

1. Chart、Release、Repository 分别是什么？两次 `helm install` 同一个 Chart 会产生什么？

    ??? success "查看参考答案"
        Chart 是应用包的模板集合（`Chart.yaml` + `values.yaml` + `templates/`），即“安装包”；Release 是 Chart 在集群中的一次部署实例，拥有独立的 `revision` 版本历史；Repository / OCI Registry 是存放与分发 Chart 的仓库（§21.2.1）。对同一个 Chart 执行两次 `helm install`（指定不同 release 名或不同命名空间）会产生**两个完全独立的 Release**，互不影响、各自拥有独立版本号，可分别升级、回滚和卸载。

2. values 的优先级顺序是什么？`--set` 和 `-f` 谁覆盖谁？传递纯数字镜像 Tag 时有什么坑？

    ??? success "查看参考答案"
        优先级从高到低：`--set` / `--set-string`（命令行）> 右侧 `-f` 指定文件 > 左侧 `-f` 指定文件 > Chart 内置 `values.yaml` 默认值，即 `--set` 覆盖 `-f` 文件（§21.2.3）。传递如 `1.20` 或 `20260101` 这类数字型 Tag 时，`--set` 可能将其误解析为浮点数或科学计数法，必须改用 **`--set-string`** 或在 YAML 中用引号显式声明字符串。

3. `helm template` 有什么用途？为什么建议在执行 `helm upgrade --install` 前先跑它？

    ??? success "查看参考答案"
        `helm template <release> <chart>` 在本地将模板与 values 合并渲染出最终 YAML 并输出到终端，**不会修改集群**（§21.2.3）。它相当于“先编译检查、再下发执行”，能提前发现 Go Template 语法错误、缩进错位、条件分支遗漏或错误的镜像版本/Namespace，也是 CI 流水线校验 Chart 质量的标准动作。

4. Helm 与 Kustomize 的核心机制差异是什么？什么场景选 Kustomize？两者如何组合使用？

    ??? success "查看参考答案"
        Helm 使用 **Go Template 模板 + `values.yaml` 参数化渲染**，擅长打包分发与版本回滚；Kustomize 使用 **`base` + `overlay` 无模板补丁覆盖**，直接维护原生 YAML，通过 `kubectl apply -k` 下发（§21.4.2）。仅需项目内多环境（dev/prod）少量差异定制、不想维护模板语法、希望 Git Diff 直观时首选 Kustomize；两者可通过 Kustomize 的 `helmCharts` 字段（配合 `--enable-helm`）或 Helm v4 插件化 `--post-renderer` 组合，实现“上游 Chart 复用 + 企业补丁叠加”。

5. 从 Helm v3 迁移到 Helm v4（v3 将于 2027-02-10 EOL）时，最容易导致 CI/CD 流水线失败的 4 个破坏性变更是什么？

    ??? success "查看参考答案"
        现有 `apiVersion: v2` Chart 本身兼容，断点集中在自动化脚本（§21.3）：① **`helm registry login` 仅接受纯域名**，传 `https://` 或路径会报错；② **`--post-renderer` 改为插件机制**，不能直接传本地脚本路径；③ **`--wait` 改用 `kstatus` 并检查 CRD**，若 CI 的 ServiceAccount 缺少 `watch` 权限会超时；④ **参数变更与环境变量移除**（`--atomic` → `--rollback-on-failure`、`--force` → `--force-replace`、`helm version --client` 移除、设置 `HELM_EXPERIMENTAL_OCI=1` 会报错）。

6. `helm upgrade --install` 的幂等语义是什么？为什么企业通常还要在 Helm/Kustomize 之上引入 GitOps 控制器？

    ??? success "查看参考答案"
        `helm upgrade --install` 的语义是“Release 不存在则执行首次 `install`，已存在则执行 `upgrade`”，同一条流水线脚本可重复执行而无需区分首装与更新（§21.2.4）。但它仍是一次性推送（Push）执行，无法主动感知线上人工误改导致的状态漂移，且会让外部 CI 持有集群写凭据；因此在生产中常在 Helm/Kustomize 之上引入第 22 章的 **GitOps 控制器（Argo CD / Flux）**，实现自动拉取与持续调和自愈。

!!! tip "CKA / CKAD 考点标注（2026/2027 新版考纲已将 Helm & Kustomize 纳入实操）"

    - **CKA（新版大纲 · 域 1 / 交付实操）**：已明确要求使用 **Helm 与 Kustomize** 安装/升级集群组件与管理配置（如 `helm repo add`、`helm upgrade --install`、`helm template`、`helm uninstall`、`kubectl apply -k`）
    - **CKAD（域 2 / 应用部署）**：Helm 与 Kustomize 均为核心高频考点，重点考核 values 定制、升级、回滚与多环境 Overlay
    - **考试速查**：考场浏览器允许访问 `https://helm.sh/docs`，考前把本章 §21.2.4 与 §21.4.1 的命令练到肌肉记忆即可轻松拿分
