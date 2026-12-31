# 第 7 章 自动扩缩与资源治理

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA）· 原地扩缩 &amp; Pod 级资源</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2.5h + 实验 2.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch04-pod-and-containers/">第 4 章</a> · <a href="../ch06-scheduling-and-pod-placement/">第 6 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/07-autoscaling-and-resources/">实验 07 自动扩缩与资源治理</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 2（15%）· 域 5（30%） / CKAD 域 4（25%）</span></div>
</div>

> 本章解决两个直接决定生产稳定与云账单成本的核心命题：**自动扩缩**（负载波动时，副本数、容器规格与节点池如何自动跟随）与**资源治理**（多团队共享集群时，如何防止“吵闹邻居”吃光整座集群）。课程统一基于 **Kubernetes v1.38**，重点新增已正式转正的 **In-Place Pod Vertical Scaling（Pod 资源原地垂直扩缩，v1.35 GA / v1.38 Pod 级原地扩缩 GA）** 与 **Pod-level resources（Pod 级共享资源预算，v1.38 GA）**。

## 学习目标

学完本章，你应该能够：

1. 完整画出指标链路（`kubelet` cAdvisor → `metrics-server` → `metrics.k8s.io` API → `kubectl top` / HPA），区分实时指标与历史监控
2. 解释 HPA v2 的控制循环、比例计算公式、`behavior` 稳定窗口与可配置容差（v1.37 GA）
3. 掌握 **In-Place Pod Vertical Scaling** 的核心原理、`resizePolicy` 与 cgroup v2 前提，并能编写原地调整配置
4. 掌握 **Pod-level resources（`spec.resources`，v1.38 GA）** 如何消除 Sidecar 资源碎片及升级准入校验注意点
5. 在 **HPA v2 / VPA / KEDA / Cluster Autoscaler / Karpenter** 选型矩阵中为业务选择正确的弹性组合
6. 解释资源治理三层防线（`requests`/`limits` → `LimitRange` → `ResourceQuota`）在准入控制链中的执行顺序
7. 设计多租户四层隔离架构（逻辑、资源、网络、节点）与合理的超卖比基线
8. 排查 HPA `<unknown>`、滚动更新 `exceeded quota` 及 v1.38 Pod-level 资源准入报错等典型生产故障

---

## 7.1 指标链路：扩缩容的数据基础

### 7.1.1 谁提供“实际用量数据”

第 4 章讲解的 `requests` 与 `limits` 属于**静态声明**；而自动扩缩容需要知道每个 Pod 此刻**真实用了多少 CPU 和内存**。这项职责由集群插件 **`metrics-server`** 承担：

- `metrics-server` 通常以 Deployment 形态运行在 `kube-system` 命名空间中。
- 它定期通过各节点的 `kubelet` Summary API（底层源自内置的 cAdvisor）抓取节点和容器的 CPU、内存实时用量，聚合后通过 **Aggregation Layer** 注册为标准的 `metrics.k8s.io` API 供人类和控制器消费。

### 7.1.2 指标链路全景

```mermaid
flowchart LR
    pod["节点上运行的容器\n（真实 CPU / 内存消耗）"] --> cad["kubelet 内置 cAdvisor\n采集 Summary API 指标"]
    cad --> ms["metrics-server\n（kube-system · 定时拉取与聚合）"]
    ms --> api["kube-apiserver\n暴露 metrics.k8s.io API"]
    api --> top["kubectl top node / pod\n（运维即时观测）"]
    api --> hpa["HPA / VPA 控制器\n（自动弹性决策 §7.2/7.3）"]

    style pod fill:#ECFDF5,stroke:#059669
    style cad fill:#ECFDF5,stroke:#059669
    style ms fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style api fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style top fill:#FFFBEB,stroke:#D97706
    style hpa fill:#E0E7FF,stroke:#4F46E5
```

> 读图要点：**`metrics-server` 是 `kubectl top` 与资源型 HPA/VPA 的共同底座**。没有它，`kubectl top` 会直接报错 `error: Metrics API not available`，HPA 也会长期显示 `<unknown>` 无法做出任何扩缩决策。

### 7.1.3 实时指标 vs 历史指标

| 对比项 | `metrics-server`（`metrics.k8s.io`） | Prometheus + Adapter（完整可观测栈） |
| :--- | :--- | :--- |
| 数据保留 | 仅保留最新瞬时窗口（**不存历史**） | 长期时序存储（天/月/年） |
| 指标维度 | 仅 CPU 与内存 | QPS、P99 延迟、队列深度、业务指标 |
| 主要用途 | `kubectl top`、基础 HPA / VPA | 告警、仪表盘、自定义指标 HPA（§7.2.2） |

> **排障关联**：当 `metrics-server` 在自建集群（如 `kubeadm` 自签节点证书）中无法就绪时，常见原因是启动参数缺少 `--kubelet-insecure-tls` 或 `kubelet` 未配置由集群 CA 签发的服务端证书，排查顺序为 `kubectl get apiservice v1beta1.metrics.k8s.io` → `kubectl logs -n kube-system -l k8s-app=metrics-server`。

---

## 7.2 HPA（HorizontalPodAutoscaler）：水平自动扩缩 ⭐

### 7.2.1 原理：控制循环与计算公式

**HPA** 把第 2 章的控制循环直接应用在“副本数”上（默认同步周期 **15 秒**）：

```mermaid
flowchart LR
    spec["声明策略\n目标 CPU 60%\nmin: 2 / max: 10"] --> read["① 读取指标\n（metrics.k8s.io）"]
    read --> calc["② 计算期望副本数\n向上取整（含容差检查）"]
    calc --> cmp{"③ 期望 ≠ 当前？"}
    cmp -- "是（且过稳定窗口）" --> set["④ 修改 Deployment\nspec.replicas"]
    set --> rs["⑤ ReplicaSet 创建/删除 Pod"]
    rs --> read
    cmp -- "否" --> read

    style spec fill:#EFF6FF,stroke:#326CE5
    style calc fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px
    style set fill:#ECFDF5,stroke:#059669
    style rs fill:#E0E7FF,stroke:#4F46E5
```

**核心比例公式**：

```text
期望副本数 = ceil( 当前副本数 × ( 当前指标值 / 目标指标值 ) )

示例：当前 3 副本，目标 CPU 利用率 60%，当前平均利用率 90%
  期望副本数 = ceil( 3 × (90% / 60%) ) = ceil(4.5) = 5
  → HPA 将目标 Deployment 的 spec.replicas 从 3 调整为 5
```

- **默认容差（Tolerance）**：Kubernetes 默认设置 **10%** 的死区容差——只有当 `当前指标值 / 目标指标值` 偏离 `1.0` 超过 0.1 时（即利用率低于 54% 或高于 66%）才触发动作，避免微小抖动。**从 v1.37 起，可配置容差（`behavior.scaleUp/scaleDown.tolerance`）已正式 GA**，允许为关键业务设置更敏感的扩容阈值（如 5%）。
- **核心前提**：HPA 自己不直接创建 Pod，它只负责修改目标工作负载的 `spec.replicas`，真正负责拉起/销毁 Pod 的依然是 `ReplicaSet`（第 5 章）。
- **多指标并存规则**：若 `metrics` 列表同时配置了 CPU 利用率与 QPS，HPA 会分别计算各自期望副本数，并**取最大值（保守扩容策略）**以确保任何一项瓶颈都不会被忽视。

### 7.2.2 指标类型（`autoscaling/v2`）

| 指标来源（`type`） | 说明 | 计算方式（`target.type`） | 典型示例 |
| :--- | :--- | :--- | :--- |
| `Resource` | Pod 容器 CPU / 内存 | `Utilization`（占 `requests` 百分比）或 `AverageValue` | 平均 CPU 利用率 60%（最常用） |
| `ContainerResource` | 指定单一容器（排除 Sidecar 干扰） | `Utilization` / `AverageValue` | 只看 `app` 主容器 CPU |
| `Pods` | 每个 Pod 暴露的自定义指标 | `AverageValue` | 每 Pod 每秒处理请求数 `packets-per-second: 1k` |
| `Object` | 针对集群内某个对象（如 Gateway/Service） | `Value` / `AverageValue` | 网关每秒请求总量 |
| `External` | 集群外部系统指标（需 Adapter 或 KEDA） | `Value` / `AverageValue` | 消息队列积压消息数 |

!!! warning "关键细节：`Utilization` 的分母是 `requests`！"
    计算 `Utilization` 百分比时，公式为 **`实际用量 / Pod requests`**，绝不是节点总容量或容器 `limits`！因此：**① Pod 如果没配 `requests`，CPU 利用率指标直接不可用；② `requests` 写得过大，HPA 永远不扩容；`requests` 写得过小，HPA 会疯狂扩容**。

### 7.2.3 伸缩节奏与完整 `autoscaling/v2` 配置

真实流量充满尖峰和回落。HPA 通过 **`behavior` 稳定窗口与速率限制**实现“**扩容快准狠，缩容稳慎慢**”：

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: web-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: web-app
  minReplicas: 2                      # 保底副本数（防冷启动与单点故障）
  maxReplicas: 10                     # 封顶副本数（防异常流量导致账单失控）
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 60        # 目标 CPU 利用率 60%（分母为 requests）
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 60  # 扩容稳定窗口（默认 0s，此处设 60s 滤除瞬时毛刺）
      tolerance: 0.05                 # 可配置容差（v1.37 GA）：超目标 5% 即响应扩容
      policies:
      - type: Percent
        value: 100                    # 每 60s 最多翻倍
        periodSeconds: 60
      - type: Pods
        value: 4                      # 每 60s 最多增加 4 个 Pod
        periodSeconds: 60
      selectPolicy: Max               # 取两条策略中步幅较大者（快速应对洪峰）
    scaleDown:
      stabilizationWindowSeconds: 300 # 缩容稳定窗口（默认 5 分钟，防频繁震荡）
      policies:
      - type: Percent
        value: 25                     # 每 60s 最多缩减 25% 副本
        periodSeconds: 60
```

> **命令速记（v1.34+ 新语法）**：命令行快速创建 HPA 使用 `kubectl autoscale deployment web-app --cpu=60% --min=2 --max=10`（旧参数 `--cpu-percent` 已自 v1.34 起弃用）。

### 7.2.4 常见局限与生产避坑

- **指标采集与启动延迟**：`metrics-server` 默认拉取窗口叠加新 Pod 拉镜像、过探针时间，HPA 天然滞后流量数十秒。对于秒杀型突发流量，应降低目标利用率（如 50%–60%）留出缓冲，或配合定时扩容（Cron HPA）。
- **`minReplicas` 与 `maxReplicas` 边界**：`minReplicas` 保底应对冷启动，`maxReplicas` 封顶防失控；注意 `maxReplicas` 必须与命名空间 `ResourceQuota`（§7.4.3）和节点池上限匹配。
- **不要同时用手动 `scale` 或 GitOps 覆盖 `spec.replicas`**：一旦 HPA 托管了 Deployment，手动 `kubectl scale` 会被 HPA 在数秒内覆盖回目标值；同时 **GitOps / `kubectl apply` 若持续在 YAML 中保留硬编码 `replicas: 2`**，每次发布都会和 HPA 互殴引起副本震荡（正确做法是移除 Deployment YAML 中的 `spec.replicas` 并通过 Server-Side Apply 或 Argo CD `ignoreDifferences` 移交管理权）。

---

## 7.3 垂直扩缩与 Pod 资源原地革新 ⭐

HPA 解决的是“横向加减副本数”，但在有状态数据库、单体大内存服务或容器规格估不准的场景里，我们需要的是**纵向调整每个 Pod 分到的 CPU 与内存**。Kubernetes v1.35 → v1.38 在这一领域完成了里程碑式的底层升级。

### 7.3.1 VPA（Vertical Pod Autoscaler）：自动校准 `requests` / `limits`

VPA 是独立部署的官方生态控制器（最新 VPA 1.8.0 兼容 K8s v1.36–v1.38），包含三大核心组件：

1. **Recommender（推荐器）**：持续分析历史用量与 OOM 事件，给出 `LowerBound`、`Target`、`UpperBound` 三档资源建议。
2. **Updater（更新器）**：对比 Pod 当前资源与推荐值，按更新策略执行变更。
3. **Admission Controller（准入控制器）**：作为 Mutating Webhook，在新 Pod 创建时自动写入推荐的 `requests`/`limits`。

**五种更新模式（`updatePolicy.updateMode`）**：

- `Off`（推荐初期基线）：**只出建议不改 Pod**，方便平台团队评估压测水位。
- `Initial`：仅在 Pod 创建时注入推荐值，运行期不干预。
- `Recreate`（旧称 `Auto`）：通过驱逐旧 Pod 触发重建以应用新规格。
- `InPlaceOrRecreate`：优先尝试**原地无损扩缩**，无法原地完成（如更改 QoS 或节点无空间超时）时回退为驱逐重建。
- `InPlace`（VPA 1.7+ Alpha）：**绝不驱逐**，若节点当前容量不足则等待重试。

!!! warning "避坑：HPA 与 VPA 不要同管 CPU/内存"
    如果同一个 Deployment 同时把 CPU 交给 HPA 和 VPA，两者会互相干扰产生震荡（例如 VPA 调高了 CPU `requests` → 利用率百分比骤降 → HPA 误判负载低而疯狂缩容）。**黄金组合**：VPA 设为 `updateMode: Off` 用于离线调优建议，或仅用 VPA 管理内存/自定义建议、HPA 管 CPU/QPS 水平扩缩。

### 7.3.2 In-Place Pod Vertical Scaling（原地垂直扩缩，v1.35 GA）⭐

传统上修改运行中 Pod 的 CPU/内存必须重建 Pod，导致长连接断开、JVM 缓存预热丢失、有状态数据库主从切换。**In-Place Pod Vertical Scaling（v1.27 Alpha → v1.35 GA）** 彻底终结了这一痛点：支持**不重启 Pod、不改变 Pod IP、不触发驱逐**，直接在线更新容器的 `requests` 与 `limits`！

**前置条件**：

- 节点操作系统启用 **cgroup v2**（v1.37+ 默认收紧 cgroup v1 弃用策略）。
- 容器运行时支持原地更新 cgroup 配额（`containerd` 与 `CRI-O` 均已完整支持）。

**通过 `resizePolicy` 控制是否需要重启容器**：

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: java-service
spec:
  containers:
  - name: app
    image: my-app:1.5
    resources:
      requests:
        cpu: "500m"
        memory: "1Gi"
      limits:
        cpu: "1"
        memory: "2Gi"
    resizePolicy:
    - resourceName: cpu
      restartPolicy: NotRequired        # 默认值：调整 CPU 直接热生效，不重启容器
    - resourceName: memory
      restartPolicy: RestartContainer   # 若应用启动时固化堆内存，可要求仅重启该容器
```

**原地调整触发方式（直接 `patch` Pod 的 `resize` 子资源）**：

```bash
kubectl patch pod java-service --subresource resize --patch \
  '{"spec":{"containers":[{"name":"app","resources":{"requests":{"cpu":"1"},"limits":{"cpu":"2"}}}]}}'
```

**执行状态与流程解析**：

```mermaid
flowchart LR
    patch["提交 resize patch\n修改 requests / limits"] --> adm{"准入与边界校验\n未改变 QoS 等级？"}
    adm -- "非法 ✗" --> err["拒绝 422 / Forbidden"]
    adm -- "合法 ✓" --> kub{"kubelet 评估\n节点剩余容量"}
    kub -- "充足 ✓" --> prog["PodResizeInProgress\n更新 cgroup 配额\n（按 resizePolicy 决定是否重启容器）"]
    kub -- "暂时不足" --> def["PodResizePending\nreason: Deferred\n保持旧规格等待重试"]
    kub -- "超单机上限" --> inf["PodResizePending\nreason: Infeasible\n无法生效"]
    prog --> done(["allocatedResources ==\n期望规格，原地生效"])

    style patch fill:#EFF6FF,stroke:#326CE5
    style prog fill:#E0E7FF,stroke:#4F46E5
    style def fill:#FFFBEB,stroke:#D97706
    style inf fill:#FEF2F2,stroke:#DC2626
    style err fill:#FEF2F2,stroke:#DC2626
    style done fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

- **硬边界**：① 原地扩缩**不能改变 Pod 的 QoS 等级**（例如无法把 `Burstable` 改为 `Guaranteed`）；② 不支持 Windows Pod；③ 不支持绑定了静态 CPU/Memory Manager 的 Pod；④ v1.37 起引入 Alpha 特性 **Scheduler preemption for in-place resize**（KEP #5836），允许高优先级 Pod 在 `Deferred` 等待期间抢占同节点低优先级 Pod 以腾出扩容空间。

### 7.3.3 Pod-level Resources（Pod 级共享资源预算，v1.38 GA）⭐

在微服务与 Sidecar 普及后，一个 Pod 里常有“主业务容器 + Envoy 代理 + 日志采集器 + 监控边车”。过去必须给每个容器精算切分 `requests`/`limits`，极易出现“主容器 OOM、日志边车却闲置 300Mi”的资源碎片。

**Kubernetes v1.38 正式将 Pod-level resources（`spec.resources`）与 In-Place Pod-level resize（Pod 级原地扩缩）同步推进至 GA！**

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: order-api
spec:
  resources:                      # Pod 级总共享预算（Linux 支持 cpu / memory / hugepages）
    requests:
      cpu: "1"
      memory: "1Gi"
    limits:
      cpu: "2"
      memory: "2Gi"
  containers:
  - name: api
    image: order-api:2.1
    # 未单独写 limits，直接共享 Pod 级 2 CPU / 2Gi 预算池
  - name: log-shipper
    image: fluent-bit:3.2
    resources:
      requests:
        memory: "64Mi"            # 可仅保留关键保底，突发时借用主容器空闲的 Pod 共享额度
```

**底层机制与 v1.38 升级避坑**：

- 调度器与 QoS 等级直接依据 Pod 级 `spec.resources` 计算，`kubelet` 将总上限设置在该 Pod 共享的 cgroup 节点上。
- 未声明自身 `limits` 的容器直接继承并共享 Pod 级预算（注意：若该容器把 `resizePolicy` 设为了 `RestartContainer`，修改 Pod 级上限也会触发它重启）；此外运行中 Pod 已设置的 Pod 级资源字段不可直接删除置空。
- **v1.38 准入校验收紧**：① **Init 容器的 `limits` 高于 Pod 级 `limits` 时会被准入拒绝**（存量 Pod 不受影响，下次滚动更新或驱逐重建才会暴露！）；② `LimitRange` 现在会校验 Pod 级 `hugepages` 上下限；③ `ResourceQuota` 修复了部分 Pod 级字段缺失时跳过容器级检查的漏洞；④ 同样，**v1.38 已清理旧版 `InPlacePodVerticalScaling` 与 `PodLevelResources` 锁定门控**，升级前务必从 `kubelet` 配置中删掉废弃参数。

### 7.3.4 节点级扩缩：Cluster Autoscaler 与 Karpenter

当 HPA 加出大量新 Pod，而集群现有节点已全部挤满导致 `Pending` 时，需要**节点级弹性**：

- **Cluster Autoscaler（CA）**：监控因资源不足而 `Pending` 的 Pod，调用云厂商 API 扩容预定义的**节点组（ASG / VMSS / MIG）**；当某节点请求利用率连续 10 分钟低于 50% 且其上 Pod 可迁往他处时，安全 `drain` 并回收节点。
- **Karpenter**（云原生新一代节点自动扩缩器）：跳过固定节点组限制，直接读取 `Pending` Pod 的 `requests` 与亲和/污点约束，按需拉起**最匹配规格的单台机型**（启动更快、碎片更少、支持碎片整理 Consolidation）。

### 7.3.5 KEDA：事件驱动自动扩缩

CPU/内存并非总是流量的最佳代理指标（例如异步消费 Kafka/RabbitMQ 的 Worker，队列积压十万条时 CPU 可能仍不高）。**KEDA（Kubernetes Event-driven Autoscaling）** 弥补了原生 HPA 的两大空白：

- 内置 70+ **Scaler**（Kafka、RabbitMQ、Redis、Prometheus、HTTP 等），直接对接外部事件源并向 HPA 暴露自定义指标。
- 原生支持**缩容到 0（Scale-to-Zero）**——无消息时彻底释放资源（原生 HPA 最小只能缩到 1），有事件到达瞬间从 0 拉起。
- 工作模型：创建 `ScaledObject`（针对 Deployment/StatefulSet）或 `ScaledJob`（针对批处理），KEDA 自动维护底层的 HPA 对象。

### 7.3.6 五大弹性工具选型对比矩阵

| 工具 | 扩缩维度 | 触发指标 | 生效速度与影响 | 缩容至 0 | 典型适用场景 |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **HPA v2** | 水平（副本数） | CPU/内存、自定义/外部指标 | 秒级–分钟级，无损 | 否（最低 1） | 无状态 Web/API 微服务（**默认首选**） |
| **VPA（含 In-Place）** | 垂直（`requests`/`limits`） | 历史资源水位与 OOM 事件 | 秒级（原地 GA）或重建 | 否 | 有状态服务、难以水平拆分单体、规格基线校准 |
| **KEDA** | 水平（事件驱动） | 队列积压、外部数据库/HTTP 事件 | 秒级–分钟级 | **是** | 异步消息消费者、定时批处理、Serverless 化任务 |
| **Cluster Autoscaler** | 节点池（增减节点） | `Pending` 不可调度 Pod | 分钟级（调云 API） | 节点组可缩至 0 | 标准化多可用区固定节点组弹性 |
| **Karpenter** | 单节点（按需选型） | `Pending` Pod 精确约束 | 几十秒–1 分钟 | 是 | 异构算力、波峰波谷剧烈的云上集群 |

> **决策逻辑**：**常规无状态服务用 HPA v2；消息队列与冷启动任务用 KEDA；规格估不准或单实例服务用 VPA（配合原地扩缩降低中断）；底层算力池兜底配 CA / Karpenter**。生产黄金组合：**`HPA / KEDA`（应用层）+ `CA / Karpenter`（节点层）+ `VPA Off`（定期规格治理）**。

---

## 7.4 资源治理三层防线与多租户隔离 ⭐

自动扩缩回答“不够用怎么加”，资源治理回答“**怎么防止一个不守规矩的 Pod 或团队把全集群拖垮**”。

### 7.4.1 第一层：`requests` / `limits`（Pod 自己声明）

每个容器（或 Pod 级 `spec.resources`）声明保底需求 `requests`（调度与 HPA 依据）和上限 `limits`（CPU 节流 / 内存 OOM 防火墙）。但纯靠开发者自觉存在明显漏洞：忘写就会“裸奔”，写小了容易节点超卖雪崩，写大了导致巨额浪费。

### 7.4.2 第二层：`LimitRange`（约束命名空间内“单个对象”）

`LimitRange` 作用于单个 Namespace，强制规定**每个容器或每个 Pod** 的资源默认值与上下限：

```yaml
apiVersion: v1
kind: LimitRange
metadata:
  name: dev-limit-range
  namespace: dev
spec:
  limits:
  - type: Container
    default:                  # 未填 limits 时自动补齐（防止内存无上限拖垮节点）
      cpu: "500m"
      memory: "512Mi"
    defaultRequest:           # 未填 requests 时自动补齐（保证调度与 HPA 分母有效！）
      cpu: "100m"
      memory: "128Mi"
    min:
      cpu: "50m"
      memory: "64Mi"
    max:
      cpu: "2"
      memory: "4Gi"
```

- **核心动作**：① **自动填充（Mutating）**：没写 `requests`/`limits` 的 Pod 在创建瞬间自动补齐默认口径；② **超限拦截（Validating）**：声明超出 `min`/`max` 直接返回 `Forbidden` 拒绝。

### 7.4.3 第三层：`ResourceQuota`（约束命名空间“累计总量”）

`ResourceQuota` 为整个命名空间划定**总量天花板**——既限制计算资源累计总和，也限制对象数量（防 etcd 膨胀）：

```yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: dev-quota
  namespace: dev
spec:
  hard:
    requests.cpu: "10"
    requests.memory: 20Gi
    limits.cpu: "20"
    limits.memory: 40Gi
    pods: "100"
    services: "50"
    persistentvolumeclaims: "20"
```

- 超出总量 → 新对象创建被拒，报错含 `exceeded quota`（并列出 `requested`、`used`、`limited` 精确值）。
- **重要副作用**：一旦命名空间启用了 `requests.cpu` / `limits.memory` 配额，**所有新创建的 Pod 必须声明对应字段**，否则被直接拒绝——这正是 `LimitRange` 必须与 `ResourceQuota` 搭配使用的根本原因！

### 7.4.4 准入控制走查：三层防线如何协同生效

当一个用户执行 `kubectl apply -f pod.yaml` 时，请求在写入 `etcd` 之前依次经过准入控制链的**修改型（Mutating）**与**校验型（Validating）**关卡：

```mermaid
flowchart TD
    req[/"用户提交 Pod\nkubectl apply -f pod.yaml"/] --> auth["认证（AuthN）与授权（AuthZ）\n（第 12 章）"]
    auth --> mut{"Mutating 准入控制\nLimitRange 自动填充\n（未写 requests/limits？）"}
    mut -- "缺省" --> fill["注入 defaultRequest /\ndefault 默认值"]
    mut -- "已声明" --> val1
    fill --> val1{"Validating 准入 1\nLimitRange 范围校验\n（在 min ~ max 内？）"}
    val1 -- "超限 ✗" --> rej1(["拒绝 403 Forbidden\nmaximum cpu usage per Container"])
    val1 -- "通过 ✓" --> val2{"Validating 准入 2\nResourceQuota 总量校验\n（used + requested ≤ hard？）"}
    val2 -- "超配 ✗" --> rej2(["拒绝 403 Forbidden\nexceeded quota: dev-quota"])
    val2 -- "通过 ✓" --> etcd[("持久化写入 etcd\n进入调度队列")]

    style req fill:#FFFBEB,stroke:#D97706
    style auth fill:#F1F5F9,stroke:#64748B
    style mut fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style val1 fill:#E0E7FF,stroke:#4F46E5
    style val2 fill:#E0E7FF,stroke:#4F46E5
    style rej1 fill:#FEF2F2,stroke:#DC2626
    style rej2 fill:#FEF2F2,stroke:#DC2626
    style etcd fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

> 读图要点：**Mutating（补默认）永远先于 Validating（查合规）**。排查创建失败时看到 `Forbidden: maximum cpu` 找 **`LimitRange`**，看到 `exceeded quota` 找 **`ResourceQuota`**（执行 `kubectl describe resourcequota -n <ns>` 对照 `Used` 与 `Hard`）。

### 7.4.5 设计指南：多租户四层隔离与超卖策略

多团队共享同一座集群时，单靠命名空间远不足以保障安全与资源公平，应按风险等级逐层加固：

```mermaid
flowchart TB
    subgraph L4["L4 节点物理隔离（最高强度）"]
        N4["Taint/Toleration + 专用节点池（第 6 章）\n合规 / 金融 / GPU 独享负载"]
        subgraph L3["L3 网络边界隔离"]
            N3["NetworkPolicy 白名单（第 10 章）\n默认拒绝跨命名空间互访"]
            subgraph L2["L2 资源配额隔离（本章）"]
                N2["ResourceQuota + LimitRange\n杜绝 Noisy Neighbor 吵闹邻居"]
                subgraph L1["L1 逻辑与权限隔离"]
                    N1["Namespace + RBAC（第 12 章）\n按团队 × 环境划分最小权限边界"]
                end
            end
        end
    end

    style L4 fill:#FEF2F2,stroke:#DC2626,stroke-width:1.5px
    style L3 fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px
    style L2 fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style L1 fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

**命名空间规划与超卖比基线**：

- **规划模型**：小团队按环境（`dev` / `staging` / `prod`）；中型组织按“团队 × 环境”（`order-dev` / `payment-prod`）；大型组织按业务域隔离。
- **超卖策略（`limits` 总和 / `requests` 总和）**：
    - **测试/开发环境**：超卖比 **200%–300%**（低 `requests` 高 `limits`，允许闲时争抢降本）。
    - **通用生产环境**：超卖比 **120%–150%**（`requests` 贴近 P95 实际消耗，保留突发余量）。
    - **核心数据库/网关**：超卖比 **100%**（`Guaranteed` QoS，`requests = limits`，零资源争抢风险）。
- **容量告警红线**：持续监控 `节点实际利用率 / requests 总和`，当整体水位长期超过 **80%–85%** 时主动扩容节点池。

---

## 7.5 真实生产避坑微案例

!!! failure "真实生产排障微案例 1：大流量来袭，HPA 却始终显示 `<unknown>/60%`"
    **现象**：活动页面 QPS 暴涨，Pod CPU 已经跑满，但 `kubectl get hpa` 输出长期停留在 `TARGETS: <unknown>/60%`、`REPLICAS: 2` 纹丝不动。
    **排查**：执行 `kubectl describe hpa web-hpa` 查看 `Conditions` 与 `Events`，常见两条原因之一：① `failed to get cpu utilization: missing request for cpu`；② `unable to get metrics for resource cpu: no metrics returned from resource metrics API`。
    **修复**：前者补齐容器 `resources.requests.cpu`（或配置命名空间 `LimitRange` 的 `defaultRequest`）；后者排查 `metrics-server` Pod 状态与 `kubectl top nodes` 是否正常连通 `kubelet`。

!!! failure "真实生产排障微案例 2：发版滚动更新中途卡死，报 `exceeded quota`"
    **现象**：`prod` 命名空间平时运行 10 个订单 Pod，配额 `requests.cpu` 恰好设成 `10`，每个 Pod `request=1`。发版更新时旧副本未停、新副本创建失败，ReplicaSet 一直报 `Error creating: pods ... is forbidden: exceeded quota: prod-quota`。
    **根因**：Deployment 默认滚动策略 `maxSurge: 25%` 要求先拉起最多 3 个新 Pod 再停旧 Pod，临时峰值需求飙升至 `13` 核，突破了 `hard: 10` 的配额天花板。
    **修复**：规划 `ResourceQuota` 时必须为滚动更新（`maxSurge`）与节点故障漂移预留**至少 20%–30% 的余量**，或临时将策略调整为 `maxUnavailable: 1, maxSurge: 0`（会略微降低更新期间容量，须谨慎）。

!!! failure "真实生产排障微案例 3：升级 Kubernetes v1.38 后替换 Pod 被准入拒绝"
    **现象**：集群从 v1.37 升级至 v1.38 当天一切正常，但一周后某次发版滚动更新时，使用 Pod-level `spec.resources` 的服务突然报准入拒绝错误，旧 Pod 仍正常运行但新 Pod 无法创建。
    **根因**：v1.38 正式收紧了 Pod-level 资源的准入校验——该服务的 `initContainer` 中声明了高于 Pod 级 `limits` 的内存上限，此前旧版本未拦截，v1.38 新创建对象时被直接拒绝。
    **修复**：升级前使用验证脚本扫描所有含 `spec.resources` 的工作负载，确保所有 `initContainers` 的 `limits` 均 ≤ Pod 级 `limits`，同时清理 `kubelet` 配置中残留的旧版 `InPlacePodVerticalScaling` 与 `PodLevelResources` 等已移除特性门控。

---

## 7.6 实验演练指引

本章机制对应 [实验 07“自动扩缩与资源治理”](../manual/07-autoscaling-and-resources.md)（4 个 Lab）：

- **Lab 1 安装 `metrics-server`**：打通指标链路数据源，验证 `kubectl top node/pod` 正常返回实时数据
- **Lab 2 启用 HPA**：使用 `autoscaling/v2` 配置 CPU/内存目标指标，压测观察副本自动扩张与稳定窗口回缩
- **Lab 3 `LimitRange`**：配置 `min`/`max`/`default`/`defaultRequest`，实测超限被拒（`Forbidden`）与缺省自动填充
- **Lab 4 `ResourceQuota`**：设置 `hard` 配额并通过 `kubectl describe resourcequota` 观察 `used/hard` 变化、超额拦截与释放恢复

> 教学建议：Lab 1 是 Lab 2 的硬前提；Lab 3 与 Lab 4 务必对照演练——牢记 **`LimitRange` 管单个对象，`ResourceQuota` 管命名空间总量**。

---

## 本章小结

- **指标链路**：`kubelet`（cAdvisor）→ `metrics-server` → `metrics.k8s.io` API → `kubectl top` / HPA；无 `metrics-server` 则资源型扩缩全面失效。
- **HPA v2**：默认 15 秒控制循环，公式 `ceil(当前 × 当前利用率 / 目标利用率)`，`Utilization` 分母是 **`requests`**；默认缩容稳定窗口 5 分钟防震荡，v1.37 起容差支持自定义配置；勿与 GitOps 硬编码 `spec.replicas` 打架。
- **原地垂直扩缩与 Pod 级资源**：`InPlacePodVerticalScaling`（v1.35 GA，需 cgroup v2）让容器规格调整无需重建 Pod；**`Pod-level resources` 与 Pod 级原地扩缩在 v1.38 正式 GA**，大幅消除 Sidecar 资源碎片。
- **多维度弹性选型**：无状态用 HPA v2、事件/队列与缩容至 0 用 KEDA、规格调优与有状态用 VPA、底层节点扩容用 Cluster Autoscaler 或 Karpenter。
- **三层防线与多租户隔离**：`requests`/`limits`（自觉）→ `LimitRange`（Mutating 补默认 + Validating 控单对象上下限）→ `ResourceQuota`（Validating 控命名空间总量）；配合 Namespace/RBAC、NetworkPolicy、Taint/节点池构建四层纵深隔离。

**衔接下一章**：第 8 章《配置管理：ConfigMap 与 Secret》转向应用的“运行参数外部化”——剖析卷挂载热更新底层的 `..data` 原子符号链接机制、`subPath` 坑点、Secret 安全防线与外部密钥管理（ESO / CSI Driver）。

## 思考题

1. 没有 `metrics-server` 时，HPA 会怎样？`kubectl top` 会怎样？

    ??? success "查看参考答案"
        指标链路（`kubelet` → `metrics-server` → `metrics.k8s.io` API）断裂，两者都失去数据来源。`kubectl top node/pod` 会报错 `Metrics API not available`；HPA 控制器也无法读取利用率指标（`TARGETS` 显示 `<unknown>`），无法计算期望副本数，自动扩缩容完全失效（§7.1）。

2. HPA 计算期望副本数时，为什么“当前利用率 / 目标利用率”用乘法？（提示：比例关系）

    ??? success "查看参考答案"
        因为在请求总量恒定的近似假设下，单副本平均利用率与副本数成反比：副本数变为原来的 N 倍，每副本负载降为 1/N。要让平均利用率回到目标值，副本数需乘以“当前利用率 / 目标利用率”的比例因子并向上取整，即 `ceil(当前副本 × 当前利用率 / 目标利用率)`（如 `3 × (90% / 60%) = 4.5 → 5`，§7.2.1）。

3. 为什么缩容稳定窗口默认比扩容长？极端情况下把两个窗口都设 0 会怎样？

    ??? success "查看参考答案"
        因为扩缩容风险极不对称：扩错了最多暂时多花云资源费用，缩错了则可能瞬间压垮剩余副本造成业务中断（雪崩），所以默认 `scaleDown` 稳定窗口为 5 分钟、`scaleUp` 为 0 秒（§7.2.3）。若两者都设为 0，指标在目标值附近轻微波动就会立刻触发反复增减副本（抖动/震荡），叠加指标采集延迟与冷启动时间会导致业务极度不稳定。

4. 某 Pod 没配 `requests`，HPA 的 CPU 利用率指标为什么不可用？

    ??? success "查看参考答案"
        因为 HPA 的 `Utilization` 百分比指标分母是容器声明的 **`requests`**（`实际用量 / requests`），而不是节点总容量或 `limits`。没有 `requests` 就没有分母，无法算出百分比，HPA 会报 `missing request for cpu` 拒绝工作（§7.2.2）。

5. `LimitRange` 与 `ResourceQuota` 的管辖范围分别是什么？`exceeded quota` 和 `Forbidden: maximum cpu` 分别来自哪层？

    ??? success "查看参考答案"
        `LimitRange` 管辖命名空间内的**单个对象**（Pod 或 Container 的 `min`/`max` 上下限及 `default`/`defaultRequest` 自动填充）；`ResourceQuota` 管辖命名空间的**累计总量**（所有 Pod 资源之和以及对象数量上限）。`Forbidden: maximum cpu` 来自第二层 **`LimitRange`**，`exceeded quota` 来自第三层 **`ResourceQuota`**（§7.4.2–§7.4.4）。

6. 为什么生产建议给每个命名空间配 `LimitRange` 的 `default` / `defaultRequest`？

    ??? success "查看参考答案"
        因为 `requests` 是调度器过滤、HPA 计算分母与 `ResourceQuota` 统计的共同地基。配置 `LimitRange` 的默认值后，即使业务遗漏填写也能由 Mutating 准入控制器自动补全，彻底杜绝“裸奔 Pod”，同时避免启用了 `ResourceQuota` 的命名空间因 Pod 缺省字段而被直接拒绝创建（§7.4.2、§7.4.4）。

7. 开启 In-Place Pod Vertical Scaling（v1.35 GA）和 Pod-level resources（v1.38 GA）分别解决了什么老痛点？升级 v1.38 时有哪些典型坑？

    ??? success "查看参考答案"
        **原地垂直扩缩**解决了调整 CPU/内存必须驱逐重建 Pod 的痛点（对有状态和长连接服务无损生效，需 cgroup v2）；**Pod-level resources** 允许为整个 Pod 设置共享资源池，解决了多 Sidecar 场景下精细切分导致的资源碎片（§7.3.2–§7.3.3）。v1.38 升级典型坑：Init 容器 `limits` 高于 Pod 级 `limits` 会在新创建/滚动更新时被拒绝；此外 `kubelet` 若残留已移除的 `InPlacePodVerticalScaling` 等旧特性门控会启动失败。

8. 面对“Kafka 队列积压时动态扩消费者、无消息时降到 0 省钱”的需求，应选 HPA、VPA 还是 KEDA？为什么？

    ??? success "查看参考答案"
        应选 **KEDA**。因为消息积压量属于外部事件指标，原生 HPA 不直接连接 Kafka 且最小副本数只能为 1；VPA 调整的是单副本规格而非副本数。KEDA 内置 70+ Scaler 直接拉取队列深度并驱动底层 HPA 实现弹性扩缩，且原生支持 **Scale-to-Zero（缩容到 0）**（§7.3.5、§7.3.6）。

!!! tip "CKA 考点标注（域 2：工作负载与调度 · 域 5：排障）"

    - **必考操作**：`kubectl autoscale deployment xxx --cpu=50% --min=2 --max=10`（v1.34+ 新语法，旧 `--cpu-percent` 已弃用）、`kubectl top node/pod`、`kubectl describe hpa/resourcequota/limitrange`
    - **必考机制**：HPA 比例公式与稳定窗口、`LimitRange`（`default`/`defaultRequest`/`min`/`max`/`Forbidden`）、`ResourceQuota`（`hard`/`used`/`exceeded quota`）、In-Place 原地扩缩基本概念
    - **高频场景题**：给定资源配额/默认限制/弹性伸缩需求 → 编写 `LimitRange`、`ResourceQuota`、`HPA v2` 清单
    - **排障联动（域 5，30%）**：`exceeded quota`、`Forbidden: maximum cpu`、HPA `<unknown>` 或副本不动排查
