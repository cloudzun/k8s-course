# 第 22 章 平台扩展（CRD / Operator）与 GitOps 持续交付

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Argo CD v3.6.x · Helm v4.3.x</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2.5h + 实验 2.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch21-helm-and-kustomize/">第 21 章 Helm v4 与 Kustomize</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/22-crd-operator-gitops/">实验 22 CRD/Operator 与 GitOps</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1/5 · CKAD 域 1/3（扩展与持续交付）</span></div>
</div>

> 上一章解决了“**如何把应用打包并按环境渲染**”（Helm v4 与 Kustomize）。本章把 Kubernetes 的核心哲学——**声明式 API + 持续调和循环（Reconciliation Loop）**——向上延伸至两个关键领域：**平台扩展（CRD 与 Operator）**让 Kubernetes 学会管理数据库、证书、网关等复杂领域对象；**GitOps（Argo CD / Flux）**把应用交付从一次性“推送（Push）”升级为集群内持续拉取、审计与自动纠偏的“闭环（Pull）”。这两者共同构成现代云原生平台工程的骨架。

## 学习目标

学完本章，你应该能够：

1. 说明为什么需要通过 CRD / Operator 扩展 Kubernetes，并区分手工脚本、Helm、Operator 与 GitOps 的职责边界
2. 掌握 `apiextensions.k8s.io/v1` CRD 的核心结构（`openAPIV3Schema`、多版本 `served`/`storage`、`shortNames`、`additionalPrinterColumns`、`subresources.status`）与校验排查方法
3. 画出并解释 **Operator 调和循环（Informer / Reflector / Event Handler / WorkQueue / 幂等 `Reconcile()`）**，说明 Operator 成熟度模型（Level 1–5）以及 Helm 与 Operator 的分工
4. 阐述 **GitOps（OpenGitOps）** 四大原则，对比传统 Push 式 CI/CD 与 Pull 式 GitOps，掌握 **Argo CD 架构、漂移自愈机制、`Application` CR、App-of-Apps** 及 **Argo CD vs Flux** 选型逻辑
5. 独立排查三类高频生产故障：CRD Schema 变更冲突、Finalizer 卡住 `Terminating` 状态、Argo CD `OutOfSync` 漂移循环

---

## 22.1 为什么需要扩展 Kubernetes：从内置对象到声明式平台工程

### 22.1.1 内置资源的表达边界

Kubernetes 原生内置了 Pod、Deployment、StatefulSet、Service、ConfigMap 等通用资源，足以描述“怎么运行一个容器进程”与“怎么转发网络流量”。但进入真实企业平台后，团队真正关心的往往是更高层的**业务与运维意图**：

- “给我一套高可用 MySQL 集群，每天凌晨 2 点自动全量备份，保留 7 天，主库挂了自动故障转移。”
- “给 `wp.example.com` 自动签发 TLS 证书，在到期前 30 天无感续期并更新 Secret。”
- “把生产环境的 40 个微服务严格保持与 Git `main` 分支一致，任何人手工改坏副本数必须在几秒内自动拉回。”

如果强行只用内置资源拼装，这些领域逻辑就会散落在外部 Shell 脚本、Jenkins 任务或 DBA 手工备忘录里——既没有统一 Schema 校验，也无法自我修复，更难以通过 RBAC 授权和 `kubectl` 观测。

### 22.1.2 演进脉络：四层抽象各司其职

| 抽象层级 | 代表手段 | 核心解决什么问题 | 运行形态 |
|:---|:---|:---|:---|
| **脚本 / 命令式** | `kubectl apply` / Shell / Ansible | 临时一次性执行操作 | 人或流水线触发，执行即退出 |
| **打包 / 参数化（第 21 章）** | Helm v4 / Kustomize | 应用资源集合的复用、参数化、版本升级与回滚 | 部署态渲染工具，无常驻大脑 |
| **平台扩展（本章 §22.2–§22.3）** | **CRD + Operator** | 把数据库/证书/网关等复杂领域运维固化为集群原生 API | 运行态自定义控制器，7×24h 调和 |
| **持续交付闭环（本章 §22.4）** | **GitOps（Argo CD / Flux）** | 以 Git 为唯一事实源，持续比对并消除集群配置漂移 | 交付层控制器，自动 Pull & 自愈 |

!!! abstract "核心认知：Kubernetes 的终极魅力在于“可扩展的控制平面”"
    从底层看，Deployment Controller 监听 `Deployment` CR 并调和 `ReplicaSet`；Envoy Gateway 监听 `HTTPRoute` CR 并调和 Envoy 代理配置；Argo CD 监听 `Application` CR 并调和目标业务清单。**Built-in 资源、Operator、GitOps 本质上是同一套声明式控制循环模式在不同抽象层的复用。**

---

## 22.2 CRD 深度解析

### 22.2.1 CRD：向 Kubernetes 注册“新名词”

**CRD（CustomResourceDefinition）** 允许你在不修改一行 Kubernetes 源码、不重启控制平面的前提下，把任意领域概念注册成 `kube-apiserver` 认识的一等公民资源。注册成功后，该自定义资源（CR，Custom Resource）天然享有与 Pod 相同的能力：

- **统一的 REST 接口与 Discovery**：支持 `kubectl get/describe/apply/delete` 与 `kubectl explain`。
- **完整的 RBAC 鉴权与审计**：可为不同团队按资源组和 Verb 精确授权，所有变更自动进入 Audit Log。
- **Watch 事件流与 etcd 存储**：支持 Informer 长连接监听与 `resourceVersion` 乐观锁并发控制。

### 22.2.2 完整 CRD 结构解剖（`apiextensions.k8s.io/v1`）

以一个数据库定时备份资源 `Backup` 为例，逐行拆解生产级 CRD 的五大核心设计要素：

```yaml
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: backups.db.example.com          # ① 强制命名规范：<plural>.<group>
spec:
  group: db.example.com
  names:
    kind: Backup                        # YAML 中的 kind
    plural: backups                     # API 路径与 kubectl 复数名
    singular: backup
    shortNames: ["bk"]                  # ② 短名：支持 kubectl get bk
  scope: Namespaced                     # Namespaced 或 Cluster（全局唯一）
  versions:
  - name: v1alpha1
    served: true                        # 是否通过 REST API 对外提供读写服务
    storage: true                       # ③ 写入 etcd 的存储版本（全 CRD 仅允许 1 个 true！）
    subresources:
      status: {}                        # ④ 分离 spec 与 status 更新通道与权限
    additionalPrinterColumns:           # ⑤ 自定义 kubectl get 输出列
    - name: Target
      type: string
      jsonPath: .spec.targetService
    - name: Schedule
      type: string
      jsonPath: .spec.schedule
    - name: RetentionDays
      type: integer
      jsonPath: .spec.retentionDays
    - name: Phase
      type: string
      jsonPath: .status.phase
    - name: Age
      type: date
      jsonPath: .metadata.creationTimestamp
    schema:
      openAPIV3Schema:                  # API Server 端强类型校验契约！
        type: object
        properties:
          spec:
            type: object
            required: ["targetService", "schedule"]
            properties:
              targetService:
                type: string
                minLength: 1
              schedule:
                type: string
                minLength: 1
              retentionDays:
                type: integer
                minimum: 1
                maximum: 365
                default: 7              # 自动填充默认值
          status:
            type: object
            properties:
              phase:
                type: string
              lastBackupTime:
                type: string
```

逐项理解这些生产关键字段：

1. **`openAPIV3Schema`（强制）**：在 `apiextensions.k8s.io/v1` 中，所有对外暴露的版本必须声明结构化 Schema。非法字段类型、缺失 `required` 必填项、数值越界都会在写入 etcd 前被 `kube-apiserver` 直接拒绝；配合 `default` 可实现服务端自动补齐默认值。若需要“若字段 A 为 `true` 则字段 B 必填”这类跨字段规则，可进一步结合 **`x-kubernetes-validations`（CEL 表达式）**（详见 [第 13 章](ch13-admission-and-container-security.md)）。
2. **`shortNames`**：为高频资源定义简短别名（如 `gatewayclasses` → `gc`、`gateways` → `gtw`、`globalnetworkpolicies` → `gnp`），显著提升日常排障与考场操作效率。
3. **`additionalPrinterColumns`**：默认 `kubectl get <cr>` 只显示 `NAME` 和 `AGE`；配置该字段后即可在表格视图直观展示关键业务字段（如 `TARGET`、`SCHEDULE`、`PHASE`）。
4. **`subresources.status: {}`**：这是生产 CRD 的**黄金规范**。启用后，`spec`（用户期望状态）与 `status`（控制器观测状态）走独立的 `/status` 子资源端点——用户只更新 `spec` 不会覆盖控制器写入的 `status`，控制器只更新 `status` 也不会因 `spec` 并发冲突而失败，且 RBAC 可以精细控制“开发只写 `spec`，Operator 才写 `status`”。
5. **CRD 生命周期状态条件**：应用 CRD 后必须检查两个条件均为 `True`——`NamesAccepted: True`（无同名或短名冲突）和 `Established: True`（API Server 已完成路由与 Schema 注册，可正式接收 CR 读写）。

### 22.2.3 多版本演进：`served` 与 `storage` 的黄金法则

当自定义 API 从 `v1alpha1` 演进到 `v1beta1` 再到 `v1` 时，一个 CRD 往往需要同时保留多个版本，避免存量业务清单瞬间失效：

| 字段 | 含义 | 数量约束 | 升级演进用法 |
|:---|:---|:---|:---|
| **`served: true`** | 允许客户端通过该版本的 API 路径读写对象 | 允许多个版本同时为 `true` | 过渡期新旧版本均设为 `true`，平滑迁移老用户 |
| **`storage: true`** | 对象实际持久化落盘进 etcd 时采用的唯一版本 | **严格只允许 1 个版本为 `true`** | 迁移完成后将 `v1` 切为 `storage: true`，并对存量 CR 执行一次空写转换 |

> 若新旧版本的字段结构不兼容（例如 `spec.retention` 改名为 `spec.retentionDays`），仅靠静态 Schema 无法自动翻译，必须配置 **Conversion Webhook**（由 Operator 提供 HTTPS 转换端点）完成跨版本读写转换。

**进阶校验：CEL 跨字段规则（`x-kubernetes-validations`）**

静态 `openAPIV3Schema` 只能校验单字段类型与上下界；若要表达“跨字段约束”或“创建后不可变字段（Immutable）”，无需再编写厚重的 Validating Webhook，直接在 CRD Schema 内嵌入 **CEL（Common Expression Language）** 规则即可由 `kube-apiserver` 本地执行：

```yaml
spec:
  type: object
  x-kubernetes-validations:
    - rule: "self.retentionDays <= 30 || self.storageClass != 'local-path'"
      message: "保留超过 30 天的备份不得存放在节点本地 local-path 存储类"
  properties:
    targetService:
      type: string
      x-kubernetes-validations:
        - rule: "self == oldSelf"
          message: "targetService 创建后不允许原地修改，请新建 Backup 对象"
```

**扩展机制选型：CRD vs Aggregated API Server**

除了最常见的 CRD，Kubernetes 还支持通过 **Aggregated API Server** 注册自定义 API（最典型的内置例子是 `metrics.k8s.io` / `metrics-server`）：

| 维度 | CRD（推荐，覆盖 95% 场景） | Aggregated API Server（高级扩展） |
|:---|:---|:---|
| **实现成本** | 只需提交一份 YAML，无需额外服务端进程 | 需自行开发、部署并维护独立 API Server 与 TLS 证书 |
| **存储方式** | 自动托管于集群 etcd | 可自定义后端存储（内存、时序库、外部数据库） |
| **适用场景** | 配置声明、数据库/证书/网关/应用交付控制对象 | 高频瞬态指标流、需要自定义子资源流式接口的场景 |

!!! warning "生产避坑：严禁随意 `kubectl delete crd`！"
    删除一个 CRD 会立即触发 `kube-apiserver` **级联销毁全集群所有命名空间下的同类型 CR 实例**（例如误删 `applications.argoproj.io` 会清空全部 Argo CD 应用声明，误删 `certificates.cert-manager.io` 会销毁全部证书声明）。生产升级 CRD 时应先备份存量 CR 清单，且遵循“**先升级 CRD，再升级控制器**”的顺序。

**CRD 日常与考场高频排查命令**：

```bash
kubectl get crd                                    # 盘点集群全部 CRD
kubectl get crd | grep -E "NAME|gateway|argoproj"  # 按组件筛选 CRD
kubectl api-resources --api-group=db.example.com   # 查看短名、API 版本与作用域
kubectl explain httproute.spec.rules.backendRefs   # 查询 CRD 字段层级（依赖 OpenAPI Schema）
kubectl describe crd backups.db.example.com        # 排查 NamesAccepted / Established 状态
```

---

## 22.3 Operator 调和循环与成熟度模型

### 22.3.1 Operator = CRD + 自定义控制器

**CRD 本身只是一张存进 etcd 的表结构**。创建 `Backup` CR 后，如果没有任何进程监听它，etcd 里只是多了一段静态 JSON，永远不会发生一次真实备份。

**Operator** 把人类资深 DBA / SRE 的运维手册（建主从、滚动升级、失败重试、证书签发续期、备份恢复）编写成一段常驻集群的控制器程序（通常使用 Go + `controller-runtime` / Kubebuilder 开发），持续把“集群与外部世界实际状态”调和至 CR `spec` 描述的“期望状态”。

```mermaid
flowchart TB
    USER["平台 / 业务人员\nkubectl apply Backup / HTTPRoute CR"] --> API["kube-apiserver\nOpenAPI Schema 校验 → 写入 etcd"]

    subgraph OP["Operator 控制器 Pod（如 Envoy Gateway / cert-manager / MySQL Operator）"]
        INF["① Informer / Reflector\nList+Watch API Server 的 CR 与子资源"]
        EH["② Event Handler\n过滤 Add / Update / Delete 事件"]
        WQ["③ WorkQueue（限速去重队列）\n仅入队 namespace/name Key"]
        REC["④ Reconcile() 调和函数（必须幂等）\n1. 读取 CR 最新 spec（期望状态）\n2. 查询集群子资源或外部 API（实际状态）\n3. 计算差异并创建 / 更新 / 修复\n4. 回写 CR 的 status.conditions"]
        INF --> EH --> WQ --> REC
    end

    API -. "Watch 长连接事件流" .-> INF
    REC -- "创建/更新子资源 & 更新 /status" --> API
    REC -. "失败则指数退避重试\n（RequeueAfter）" .-> WQ

    style USER fill:#FFF3E0,stroke:#E08A3C
    style API fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style OP fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style REC fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
```

> 读图要点：**Informer 负责“高效感知 + 本地缓存”，WorkQueue 负责“去重 + 限速重试”，`Reconcile()` 负责“对比差异并收敛状态”**。控制器不会每次收到事件就全量轮询 `kube-apiserver`，而是通过 List+Watch 建立本地缓存，大幅减轻 API Server 压力；队列里只存 `namespace/name` 字符串 Key，确保每次真正执行 `Reconcile()` 时都读到**最新**对象快照。

### 22.3.2 `Reconcile()` 三大黄金法则与 Finalizer

编写或排查任何 Operator 时，都要记住这三条核心契约：

1. **面向状态（Level-triggered），而非面向事件（Edge-triggered）**：哪怕控制器宕机重启错过了中间 10 次变更，只要重新读取当前实际状态并与 `spec` 比较，依然能准确收敛到目标结果。
2. **严格幂等（Idempotent）**：同一份 CR 的 `Reconcile()` 被连续执行 1 次和 100 次，最终集群状态必须完全一致，绝不会重复建出多个冲突的 Job、Secret 或云盘。
3. **快速失败与指数退避重试（Requeue）**：外部云 API 抖动或后端 Service 尚未创建时，切忌死循环阻塞 Worker 线程；应立即把真实原因写入 `status.conditions`（如 `ResolvedRefs=False / BackendNotFound`），返回错误或 `RequeueAfter` 交给 WorkQueue 按退避间隔自动重试。

此外，当 CR 关联了**集群外部资源**（如云负载均衡器、DNS 解析记录、对象存储桶）时，Kubernetes 的内置垃圾回收（`ownerReferences`）无法替你销毁外部对象。此时 Operator 会给 CR 加上 **`metadata.finalizers`** 标记：用户执行 `kubectl delete` 后，对象先进入 `Terminating` 状态并记录 `deletionTimestamp`；Operator 捕获删除意图、先完成外部资源清理，最后移除 Finalizer，API Server 才真正从 etcd 抹除该记录。

### 22.3.3 Operator 成熟度模型（Level 1–5）与 Helm 的分工

社区将 Operator 的自动化运维深度划分为 5 个成熟度等级：

| 等级 | 名称 | 核心能力 | 典型示例 |
|:---:|:---|:---|:---|
| **Level 1** | 基础安装（Basic Install） | 自动化部署应用资源清单 | Helm 也能轻松胜任 |
| **Level 2** | 无缝升级（Seamless Upgrades） | 自动编排补丁与小版本升级 | Helm + Hook 或简单 Operator |
| **Level 3** | 全生命周期（Full Lifecycle） | **应用级备份、故障恢复与主从切换** | MySQL / PostgreSQL Operator |
| **Level 4** | 深度洞察（Deep Insights） | 自动暴露指标、告警规则、日志与健康诊断 | Prometheus Operator |
| **Level 5** | 自动驾驶（Auto Pilot） | 按负载自动扩缩、参数调优、自愈与异常修复 | 云厂商托管级数据库 / 平台 Operator |

!!! tip "一句话区分 Helm 与 Operator（生产黄金搭档）"
    **Helm 解决“怎么把应用装上去和升级版本”**（部署态包管理，执行完毕即退出）；**Operator 解决“装上去之后怎么 7×24 小时自我运维”**（运行态自治大脑，常驻控制循环）。生产最常见的实践是：**先用 Helm 安装 Operator 控制器本身**（例如用 Helm 安装 Envoy Gateway、cert-manager 或 Argo CD），**再通过声明 CR 对象**（`Gateway` / `Certificate` / `Application`）驱动它们持续自动化工作。

**读懂 Operator 的健康信号：`status.conditions` 标准结构**

现代规范的 Operator 都会遵循 Kubernetes API Conventions 在 CR 的 `.status.conditions` 中上报结构化状态——排查任何 CR 故障时，第一步就是核对 `status`、`reason`、`message` 和 `observedGeneration`（是否已处理到最新 `metadata.generation`）：

```yaml
status:
  observedGeneration: 3               # 若小于 metadata.generation，说明控制器还没调和到最新版本！
  conditions:
    - type: Accepted
      status: "True"
      reason: Accepted
      message: "Route is accepted"
      lastTransitionTime: "2026-12-30T10:12:05Z"
    - type: ResolvedRefs
      status: "False"
      reason: BackendNotFound
      message: "Service crd-demo/missing-backend-svc not found"
      lastTransitionTime: "2026-12-30T10:12:05Z"
```

**生产常见生态 Operator 速查表**

| Operator | 核心 CRD / CR | 安装方式（部署态） | 自治运维价值（运行态） |
|:---|:---|:---|:---|
| **Envoy Gateway** | `GatewayClass`、`Gateway`、`HTTPRoute` | Helm v4 OCI Chart | 将标准路由 CR 实时翻译并下发给 Envoy 数据面 |
| **cert-manager** | `ClusterIssuer`、`Certificate` | Helm v4 Chart | 自动完成 ACME 域名验证、签发 TLS Secret 与到期续期 |
| **Prometheus Operator** | `Prometheus`、`ServiceMonitor`、`PrometheusRule` | `kube-prometheus-stack` Chart | 动态发现监控目标与告警规则并热加载配置 |
| **External Secrets Operator** | `SecretStore`、`ExternalSecret` | Helm v4 Chart | 从 KMS / Vault 动态同步密钥至原生 Secret，避免明文入 Git |
| **CloudNativePG / MySQL Operator** | `Cluster`、`Backup` | Helm v4 Chart | 主从拓扑编排、自动故障转移、定时备份与点位恢复 |

---

## 22.4 GitOps 声明式持续交付闭环

### 22.4.1 传统 Push 式 CI/CD vs 拉取式（Pull）GitOps

在传统 Jenkins / GitLab CI 流水线中，应用部署通常采用“**推送式（Push）**”：外部 CI 构建完镜像后，直接拿着高权限的集群 `kubeconfig` 执行 `kubectl apply` 或 `helm upgrade`。这在生产环境中有三大隐患：

1. **安全攻击面过大**：外部 CI 服务器持有生产集群 `cluster-admin` 级别凭据，一旦 CI 被入侵即等同全集群失守。
2. **状态漂移无人察觉**：如果有人紧急登录跳板机手工 `kubectl edit` 修改了副本数或环境变量，只要不重新跑 CI，集群实际状态就会与 Git 悄悄脱节，下一次正常发布还可能意外覆盖热修。
3. **审计与回滚割裂**：线上到底运行着哪份配置，需要翻查 CI 日志拼凑真相，缺少单一可信来源。

**GitOps（OpenGitOps）** 将控制循环理念推向应用交付层，确立了四大原则：

1. **声明式（Declarative）**：应用、路由、配额、网络策略乃至集群组件全部用声明式清单描述。
2. **版本化且不可变（Versioned and Immutable）**：期望状态托管于 Git，每次变更经过 Pull Request Review、审批留痕，回滚只需一次 `git revert`。
3. **自动拉取（Pulled Automatically）**：由集群**内部**的 GitOps 控制器主动从 Git / OCI 仓库拉取期望状态，外部 CI **完全不需要持有生产集群写凭据**。
4. **持续调和（Continuously Reconciled）**：控制器不断比对“Git 期望状态”与“集群实际状态”；一旦检测到漂移（`OutOfSync`），立即告警或自动修复（`selfHeal`）。

### 22.4.2 Argo CD 核心架构与漂移自愈闭环

```mermaid
flowchart LR
    DEV["开发者提交 PR\n（代码 / values / Overlay）"] --> CI["CI 流水线\n单测 → 构建镜像 → 推送 OCI\n（无生产集群写凭据）"]
    CI -->|"更新镜像 Tag / Digest"| GIT[("Git 配置仓库\n（唯一事实源 SSOT）")]

    subgraph K8S["Kubernetes 生产集群（内网安全边界）"]
        subgraph ARGO["Argo CD 控制平面（argocd 命名空间）"]
            REPO["Repo Server\n克隆 Git / 渲染 Helm & Kustomize"]
            CTRL["Application Controller\n持续比对 Diff & 执行 Sync / selfHeal"]
            SRV["API Server & Web UI\nRBAC / SSO / 可视化拓扑"]
            REDIS[("Redis 缓存\n加速清单与状态比对")]
            REPO --> CTRL
            REPO -. "缓存" .-> REDIS
            SRV -. "管理" .-> CTRL
        end
        APP["运行中工作负载\nDeployment / Service / HTTPRoute"]
    end

    REPO -- "定时 Pull / Webhook" --> GIT
    CTRL -- "自动 Sync / 漂移自愈" --> APP
    APP -. "状态上报与健康检查" .-> CTRL

    style DEV fill:#F5F5F5,stroke:#666666
    style CI fill:#FFF3E0,stroke:#E08A3C
    style GIT fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style K8S fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style ARGO fill:#E8F4FD,stroke:#4A90D9
    style REDIS fill:#F5F5F5,stroke:#666666
```

> 读图要点：外部 CI 的权限止步于“推镜像到 OCI + 提 PR 到 Git 仓库”；集群内 **`Repo Server`** 负责把 Git 目录或 Helm Chart 渲染为纯 YAML，**`Application Controller`** 负责计算期望与实际的差异（Argo CD v3.6 起默认启用 **Server-Side Diff**，准确度更高且与 Helm v4 SSA 天然契合），一旦发现 `OutOfSync` 即按策略执行同步拉回。

Argo CD 核心组件职责速查：

| 组件 | 职责 | 故障排查关注点 |
|:---|:---|:---|
| **`argocd-application-controller`** | 核心调和控制器，监听 `Application` CR、计算 Diff、执行 Sync 与健康检查 | 同步卡住、漂移未拉回、RBAC 权限不足时首选查它的日志 |
| **`argocd-repo-server`** | 拉取 Git / OCI 仓库并调用 Helm / Kustomize 生成最终清单 | 仓库鉴权失败、Helm 模板渲染报错、Git 超时时查它的日志 |
| **`argocd-server`** | 提供 Web UI、gRPC/REST API、`argocd` CLI 入口与 SSO 鉴权 | 登录异常、UI 不可访问时排查 |
| **`argocd-redis`** | 缓存仓库清单渲染结果与集群资源状态 | 大规模集群高内存占用或 Repo Server 通信超时时排查 |
| **`argocd-applicationset-controller`** | 按 Git 目录、集群标签、PR 等生成器批量生成 `Application` CR | 多集群 / 多租户模板展开异常时排查 |

### 22.4.3 Argo CD vs Flux 选型指南

Argo CD 与 Flux 均为 CNCF 毕业级 GitOps 引擎，核心设计理念高度一致，选型应结合团队规模与平台偏好：

| 对比维度 | Argo CD（CNCF 毕业） | Flux（CNCF 毕业） |
|:---|:---|:---|
| **交互体验** | **内置功能完善的 Web UI**（拓扑关系图、实时 Diff 对比、一键同步与回滚） | 无官方重 UI（纯 CLI + CRD，极轻量，常搭配 Headlamp / Grafana） |
| **资源模型** | `Application` / `AppProject` / `ApplicationSet`（以应用为中心） | `GitRepository` / `OCIRepository` + `Kustomization` / `HelmRelease`（高度模块化组合） |
| **渲染工具支持** | 原生支持 **Helm**、Kustomize、Jsonnet、纯 YAML 与多源混合（Multi-Source） | 原生支持 **Helm Controller**、Kustomize Controller 与镜像自动更新器 |
| **多集群编排** | **极强**（单一控制面 + `ApplicationSet` 统管数十上百集群） | 偏好“每集群自自治”（轻量化拉取，避免中心控制面单点） |
| **推荐选型** | **需要直观可视化看板、多团队自助发布平台的企业**（本课程实操主线） | **追求极简资源占用、纯声明式基础设施与 K8s 原生极客风格团队** |

### 22.4.4 `Application` CR 与 App-of-Apps 模式

在 Argo CD 中，一个受管应用就是一份 **`Application` 自定义资源（CR）**——再次印证本章“万物皆 CRD + Operator”的主题：

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: shop-prod
  namespace: argocd
  finalizers:
    - resources-finalizer.argoproj.io   # 删除 Application 时级联清理目标集群业务资源
spec:
  project: default
  source:
    repoURL: https://github.com/myorg/gitops-config.git
    targetRevision: main
    path: apps/shop/overlays/prod       # 也可用 chart + helm 块直接对接 OCI Helm Chart
  destination:
    server: https://kubernetes.default.svc
    namespace: prod
  syncPolicy:
    automated:
      prune: true                       # Git 中删除清单时，自动清理集群中对应的孤儿资源
      selfHeal: true                    # 检测到人工篡改引发 OutOfSync 时，自动拉回 Git 状态
    syncOptions:
      - CreateNamespace=true            # 目标命名空间不存在时自动创建
      - ServerSideApply=true            # 与 Helm v4 / K8s v1.38 SSA 保持一致
```

**规模化编排：App-of-Apps 与 ApplicationSet**

当集群中有 50 个微服务时，逐个手工 `kubectl apply` `Application` CR 显然违背 GitOps 精神。常见进阶模式有两种：

1. **App-of-Apps（根应用模式）**：创建一个“根 `Application`”，它的 `spec.source.path` 指向 Git 仓库的 `apps/` 目录；而 `apps/` 目录里存放着其他所有业务 `Application` 的 YAML。只要部署这 **1 个根应用**，整套集群工作负载与平台插件（Envoy Gateway、cert-manager、监控栈）就能从零一键拉起！
2. **ApplicationSet（生成器模式）**：通过 `list`、`git` 目录、`clusters` 标签等生成器，用一份模板自动派生出跨多环境（`dev/staging/prod`）或多集群的 `Application` 集合，显著减少重复 YAML。

```yaml
# 最小 App-of-Apps 根应用示例（只部署这 1 个文件即可拉起整套集群组件）
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: root-cluster-apps
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/myorg/gitops-config.git
    targetRevision: main
    path: bootstrap/apps              # 目录下存放 envoy-gateway.yaml、cert-manager.yaml、shop.yaml 等子 Application
  destination:
    server: https://kubernetes.default.svc
    namespace: argocd
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
```

推荐的 **GitOps 配置仓库目录结构**（与业务代码仓库分离，便于独立设置 PR 审批与安全审计）：

```text
gitops-config/
├── bootstrap/
│   ├── root-app.yaml                 # 根 Application（App-of-Apps 入口）
│   └── apps/                         # 各平台组件与业务的子 Application 清单
├── platform/                         # 集群级基础设施（Envoy Gateway / cert-manager / 监控）
└── apps/
    └── shop/
        ├── base/                     # Kustomize 公共基线或 Helm values-common.yaml
        └── overlays/
            ├── dev/
            ├── staging/
            └── prod/
```

> **提示**：业务代码仓库只负责单测、构建容器镜像并推送到 OCI Registry；配置仓库（`gitops-config`）只存放声明式清单与环境差异，两者解耦后，回滚生产配置只需在配置仓库执行 `git revert` 而不必重跑应用构建流水线。

!!! warning "生产避坑：GitOps 严禁明文密码入库！"
    Git 是整个平台的共享事实源，任何具有只读权限的成员甚至备份仓库都能看到历史 Commit。**绝不能把数据库密码、TLS 私钥或 API Token 以明文 `Secret` 提交进 Git！** 正确方案是结合 **External Secrets Operator（ESO）**（详见 [第 8 章](ch08-configuration-management.md)，从云 KMS / Vault 动态同步 Secret）、**Sealed Secrets** 或 **Mozilla SOPS**（加密入库、集群内解密）。

---

## 22.5 真实生产排障微案例

!!! failure "真实生产排障微案例 1：CRD 升级失败，报错 Schema 变更冲突"
    **现象**：升级某开源 Operator 时，先执行 `kubectl apply -f new-crds.yaml`，API Server 报错 `Invalid value: ... may not be removed` 或 `metadata.annotations: Too long: must have at most 262144 bytes`。

    **根因**：① 旧版 `kubectl apply`（客户端三方合并）把整份庞大的 CRD YAML 写入 `last-applied-configuration` 注解，超过了 Kubernetes `262144` 字节上限；② 新 CRD 直接删除了当前仍标记为 `storage: true` 的旧版本，或把某字段类型从 `string` 强改为 `integer` 导致存量 CR 校验失效。

    **排查与解法**：
    - 大体积 CRD 一律改用 **Server-Side Apply**：`kubectl apply --server-side --force-conflicts -f new-crds.yaml`（Helm v4 新装已默认启用 SSA）；
    - 多版本切换时先保留旧版本（`served: true, storage: false`），确认所有存量 CR 已转换至新版本后再退役旧版本；
    - 用 `kubectl get crd <name> -o jsonpath='{.status.storedVersions}'` 检查历史存储版本残留。

!!! failure "真实生产排障微案例 2：删除 CR / Namespace 长时间卡在 `Terminating`"
    **现象**：清理测试环境时执行 `kubectl delete ns demo`，十分钟后仍停留在 `Terminating`，定位发现命名空间内一个自定义 `Backup` CR 删不掉。

    **根因**：该 CR 带有 `metadata.finalizers`（例如 `backup.db.example.com/cleanup`），而负责监听该 CR 并清理外部对象存储的 Operator Pod **已经被提前删除或处于 `CrashLoopBackOff`**——没人执行清理逻辑，也没人摘除 Finalizer，API Server 会一直忠实地等待它。

    **排查与解法**：
    1. 查卡住的资源：`kubectl api-resources --verbs=list --namespaced -o name | xargs -n 1 kubectl get --show-kind --ignore-not-found -n demo`；
    2. 查它的 `metadata.finalizers`：`kubectl get <cr> <name> -n demo -o yaml | grep -A 5 finalizers`；
    3. **正确顺序**：优先恢复对应的 Operator 控制器让其完成外部资源清理并自动摘除 Finalizer；
    4. **最后兜底（仅限确认外部资源已人工清理干净）**：`kubectl patch <cr> <name> -n demo -p '{"metadata":{"finalizers":null}}' --type=merge`。

!!! failure "真实生产排障微案例 3：Argo CD 开启 `selfHeal` 后仍反复 `OutOfSync`"
    **现象**：某个生产 Deployment 已开启 Argo CD `automated.selfHeal: true`，但看板上持续闪烁 `OutOfSync`，手动 Sync 后几秒又变回 `OutOfSync`，事件里满屏调和记录。

    **根因**：Git 仓库的 YAML 声明了 `spec.replicas: 2`，同时集群里的 **HPA** 在高峰期把副本扩到了 `5`——Argo CD 看到 `5 != 2` 立即按 `selfHeal` 压回 `2`，HPA 随即又扩到 `5`，形成“**双控制器打架**”（类似原因还包括 Mutating Webhook 自动注入了 Git 中未写的注解或默认值）。

    **排查与解法**：
    - 确认真正冲突的字段（`argocd app diff <app>` 或对比 `live` 与 `target` manifest）；
    - **根治 HPA 冲突**：直接从 Git 的 Deployment YAML 中移除 `spec.replicas` 字段，将副本控制权唯一交给 HPA；
    - 对由 Webhook / 集群自动管理的字段，在 `Application` CR 中配置 `spec.ignoreDifferences` 并配合 `syncOptions: ["RespectIgnoreDifferences=true"]`，避免控制器反复覆盖。

---

## 22.6 实验演练指引

本章配套 [实验 22 “平台扩展（CRD / Operator）与 GitOps 持续交付”](../manual/22-crd-operator-gitops.md)（4 个完整 Lab）：

- **Lab 1（必做）**：发现与解析集群内置 CRD（Calico 与 Envoy Gateway），熟练运用 `get crd` / `api-resources` / `explain`（§22.2）
- **Lab 2（必做）**：编写并注册自定义 `Backup` CRD（含 `openAPIV3Schema`、短名 `bk`、`additionalPrinterColumns`、`subresources.status`），反向验证 API Server 拦截非法 CR（§22.2.2）
- **Lab 3（推荐）**：观察 Envoy Gateway Operator 调和循环与日志，制造 `BackendNotFound` 故障注入并验证水平触发自动收敛（§22.3）
- **Lab 4（推荐）**：轻量安装 Argo CD、创建声明式 `Application`、手工修改线上 Deployment 副本触发 `OutOfSync`，再开启 `selfHeal` 验证配置漂移自动拉回与完整清理（§22.4）

---

## 本章小结

- **为什么扩展 Kubernetes**：内置资源难以表达数据库备份、证书续期、声明式交付等复杂领域意图；CRD + Operator + GitOps 把“人工运维手册”升级为可扩展的声明式控制平面。
- **CRD 深度要素**：命名遵循 `<plural>.<group>`；`openAPIV3Schema` 在入库前强校验；`subresources.status: {}` 隔离用户与控制器写入；多版本共存时只允许 **1 个** `storage: true`；严禁随意删除 CRD（会级联销毁全集群同类型 CR）。
- **Operator 调和循环**：`Informer → Event Handler → WorkQueue → 幂等 Reconcile()` 遵循面向状态、严格幂等、退避重试三大原则；Helm 负责部署态装包，Operator 负责运行态自治。
- **GitOps 闭环**：遵循 OpenGitOps 四大原则（声明式、版本化不可变、自动拉取、持续调和）；Argo CD（可视化与多集群编排强）与 Flux（轻量极简、原生组件化）按团队需求选型；严禁明文密码入 Git。
- **高频排障三板斧**：大 CRD 升级用 Server-Side Apply 规避注解超限；`Terminating` 卡住先查 `finalizers` 与控制器健康；Argo CD 反复 `OutOfSync` 优先排查双控制器字段冲突并配置 `ignoreDifferences`。

**衔接下一章**：[第 23 章 综合实战：安全合规的企业级应用发布全流程](ch23-comprehensive-practical-wordpress.md)——将前 22 章的全部核心机制（Gateway API、Deployment、MySQL StatefulSet、NetworkPolicy、Secret、HPA/PDB 与平台扩展视角）总装为一个完整的生产级 WordPress 站点。

## 思考题

1. 为什么说“只有 CRD、没有 Operator 控制器时，创建 CR 不会触发任何实际运维动作”？两者各自的职责是什么？

    ??? success "查看参考答案"
        **CRD** 本质上是注册到 `kube-apiserver` 与 etcd 的数据结构定义（Schema），它只负责让 API Server 认识新资源、执行 RBAC 与 OpenAPI Schema 校验并持久化对象，本身不包含任何业务逻辑（§22.2.1）。**Operator** 才是常驻运行的自定义控制器，它监听 CR 变更并运行 `Informer → WorkQueue → Reconcile()` 调和循环，负责真正创建子资源、调用外部云 API 并回写 `status.conditions`（§22.3.1）。

2. 为什么生产级 CRD 强烈建议开启 `subresources.status: {}`？多版本并存时 `served` 和 `storage` 分别有什么约束？

    ??? success "查看参考答案"
        开启 `subresources.status: {}` 会分离 `spec` 与 `status` 的更新端点，避免用户更新 `spec` 时误覆盖控制器写入的 `status`，也避免控制器频繁刷新状态触发与用户更新的乐观锁冲突，同时支持更精细的 RBAC 授权（§22.2.2）。多版本并存时，**多个版本可以同时 `served: true`** 以兼容过渡期旧客户端，但 **`storage: true` 在整个 CRD 中严格只能有 1 个**（§22.2.3）。

3. Operator 的 `Reconcile()` 函数为什么必须满足“面向状态（Level-triggered）”和“幂等性（Idempotent）”？

    ??? success "查看参考答案"
        因为分布式环境中控制器可能随时重启、漏掉中间事件，或者因外部依赖暂时失败而被 WorkQueue 反复重试（§22.3.2）。面向状态保证每次都以“当前最新实际状态 vs `spec` 期望状态”的差值驱动动作，不依赖历史事件序列；幂等性保证同一个 CR 被连续调和 1 次和 100 次结果完全一致，避免重复创建资源或造成状态震荡。

4. 为什么说“Helm 解决怎么装，Operator 解决装完怎么自我管理”？请举一个真实生态组件为例。

    ??? success "查看参考答案"
        Helm 是**部署态包管理器**，负责模板渲染、安装、升级与回滚，命令结束即退出，不常驻感知运行状态；Operator 是**运行态自治控制器**，常驻集群持续调和 CR（§22.3.3）。例如生产中常用 **Helm 安装 cert-manager 或 Envoy Gateway**（部署态），此后业务团队只需提交 `Certificate` 或 `HTTPRoute` CR，由对应的 **Operator 控制器**持续完成证书签发续期或代理路由动态下发（运行态）。

5. 对比传统 Push 式 CI/CD，Pull 式 GitOps（Argo CD / Flux）解决了哪三个核心痛点？在什么场景下你会优先选择 Argo CD 而不是 Flux？

    ??? success "查看参考答案"
        GitOps 由集群内控制器主动拉取并持续调和 Git 期望状态，解决了三大痛点（§22.4.1）：① 外部 CI 不再持有高权限集群写凭据，大幅缩小攻击面；② 人工误改引发的配置漂移会被及时发现并可由 `selfHeal` 自动修复；③ Git 成为唯一事实源，审计、评审与 `git revert` 回滚统一收敛。当团队**需要功能完善的 Web UI（可视化拓扑、实时 Diff、一键同步）以及跨多集群/多团队的集中自助发布平台**时，优先选 Argo CD（§22.4.3）。

6. 当一个开启了 `selfHeal: true` 的 Argo CD 应用同时被 HPA 管理副本数时，会发生什么故障？应该如何根治？

    ??? success "查看参考答案"
        会发生“**双控制器打架**”导致的反复 `OutOfSync`（§22.5 微案例 3）：HPA 在高负载时调大 Deployment `replicas`，Argo CD 检测到集群副本数与 Git 仓库不一致便立即按 `selfHeal` 拉回原值，引发持续震荡。根治方法是从 Git 的 Deployment 清单中移除 `spec.replicas` 字段（将副本数控制权唯一交给 HPA），或者在 `Application` CR 中配置 `ignoreDifferences` 并启用 `RespectIgnoreDifferences=true`。

!!! tip "CKA / CKAD 考点标注（平台扩展与 GitOps 核心高频）"

    - **CKA（域 1 / 域 5）**：重点考核 **CRD 与 Operator 发现及排障**（`kubectl get crd`、`kubectl api-resources --api-group=...`、`kubectl explain`、检查 Operator 控制器 Pod 日志与 CR `status.conditions`）以及 `Finalizer` 卡住排查。
    - **CKAD（域 1 / 域 3）**：要求能识别、查询并编写自定义资源（CR）清单，理解 Helm / Kustomize 产物接入持续交付的基本工作流与 `openAPIV3Schema` 字段约束。
    - **考试速查**：考场遇到不熟悉的第三方 CR，**切勿盲猜字段**——第一时间执行 `kubectl api-resources | grep -i <关键词>` 和 `kubectl explain <kind>.spec --recursive` 即可秒查结构。
