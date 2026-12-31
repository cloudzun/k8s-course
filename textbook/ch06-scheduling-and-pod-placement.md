# 第 6 章 调度器与调度策略

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA）· DRA 稳定增强</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2.5h + 实验 2.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch04-pod-and-containers/">第 4 章</a> · <a href="../ch05-workload-controllers/">第 5 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/04-resource-scheduling/">实验 04 集群资源调度</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">CKA 考核域</span><span class="k8s-meta-value">域 2 工作负载与调度（15%）· 域 5 排障</span></div>
</div>

> 本章把“新创建的 Pod 究竟落在哪台节点上”的全部决策机制一次讲透——从 `kube-scheduler` 的两阶段调度框架与抢占逻辑，到节点选择、亲和/反亲和、拓扑分布约束（`topologySpreadConstraints`）、污点与容忍、节点维护与 PDB 保护，再到面向 AI/GPU 硬件的 **DRA（Dynamic Resource Allocation，动态资源分配）** 演进。课程统一基于 **Kubernetes v1.38**，涉及版本演进处均显式标注版本号。

## 学习目标

学完本章，你应该能够：

1. 完整画出调度器的两阶段核心流程（过滤 → 打分）及 Scheduling Framework 扩展点（含 `PostFilter` 抢占路径）
2. 对比 `nodeName`、`nodeSelector`、`nodeAffinity` 三种节点选择手段，准确说出各自适用场景
3. 掌握节点亲和与反亲和的软硬约束（`required` / `preferred`）及 `matchExpressions` 全部操作符语义
4. 理解 Pod 亲和/反亲和与 `topologyKey`（拓扑域）概念，熟练配置 `topologySpreadConstraints` 实现跨节点/跨可用区均衡分布
5. 使用决策树在亲和性、拓扑分布约束与污点/容忍之间做出正确选型
6. 解释污点与容忍三种 `effect`（`NoSchedule` / `PreferNoSchedule` / `NoExecute`）及内置系统污点的作用机理
7. 掌握节点维护三步曲（`cordon` / `drain` / `uncordon`）与 `PodDisruptionBudget`（PDB）的驱逐保护边界
8. 说明传统 Device Plugin 的局限，并解释 **DRA（`resource.k8s.io/v1`）** 核心对象与 v1.38 分区切卡/共享容量/绑定条件等稳定特性
9. 根据 `FailedScheduling` 事件与 `drain` 卡住现象完成常见调度类生产故障定位

---

## 6.1 调度器：Pod 落点的决策者 ⭐

### 6.1.1 调度的本质

**调度（Scheduling）** 的核心任务是回答：“这个新创建的 Pod 应该运行在集群的哪一台节点上？”

调度只发生在新创建且未指定 `spec.nodeName` 的 Pod（`Pending` 状态）上：

```text
Pod 创建（未指定 spec.nodeName）→ 状态 Pending
   │
   ▼
kube-scheduler 决策 → 把目标节点名写入 Pod 的 spec.nodeName（Binding 绑定）
   │
   ▼
目标节点 kubelet 通过 Watch 发现 → 调用 CRI 拉起容器（第 2 章星型通信旅程）
```

!!! abstract "核心认知"
    调度器**从不直接通知** `kubelet`“这个 Pod 交给你了”——它只是调用 API Server 更新 Pod 的 `spec.nodeName`（写入 `Binding` 子对象），由目标节点的 `kubelet` 自己 Watch 到变化后拉起容器。这是 Kubernetes“所有组件只与 `kube-apiserver` 通信”设计原则的典型体现。

### 6.1.2 两阶段决策与调度框架（Scheduling Framework）

在现代 Kubernetes 中，`kube-scheduler` 基于插件化的 **Scheduling Framework** 运行。宏观上它包含两个核心决策阶段（以及无候选节点时的抢占回退与最终异步绑定）：

1. **阶段一：过滤（Filter）——“哪些节点不合格？”**（一票否决）
    - 逐节点检查硬性条件，任意一项不满足即刻排除：
        - **资源是否充足**：节点剩余可分配 CPU / 内存 / 临时存储 / 扩展资源（或 DRA 设备）≥ Pod 的 `requests`
        - **节点约束**：是否满足 `nodeSelector` 与硬性 `nodeAffinity`（§6.2）
        - **污点容忍**：Pod 的 `tolerations` 是否覆盖节点上所有 `NoSchedule` / `NoExecute` 污点（§6.4）
        - **Pod 拓扑与冲突**：`podAffinity` / `podAntiAffinity`、`topologySpreadConstraints`（§6.3）、`hostPort` 冲突、PVC 节点亲和性（如 `local-path`）及节点状态（`Ready`、未 `cordon`）
    - **结果**：得到“可行候选节点集”。若集合为空，则进入 `PostFilter` 尝试**抢占（Preemption）**——驱逐低优先级 Pod 腾出空间；若仍无解，Pod 保持 `Pending` 并记录 `FailedScheduling` 事件。

2. **阶段二：打分（Score）——“候选节点里选谁最优？”**（择优录取）
    - 对所有通过过滤的候选节点逐项打分（0–100 分，按插件权重加权求和），得分最高者胜出（同分时随机挑选避免热点）：
        - **资源均衡**：如 `NodeResourcesFit`（默认 `LeastAllocated` 偏好剩余资源比例更高的节点，避免单机挤爆；也可切换为 `MostAllocated` 装箱模式节省成本）
        - **分布偏好**：`InterPodAffinity` 与 `PodTopologySpread` 软约束，让同应用副本尽量跨节点/跨可用区分散
        - **节点亲和偏好**：`nodeAffinity` 中 `preferred` 规则的 `weight` 加分
        - **镜像本地性**：`ImageLocality` 优先选中本地已缓存目标镜像的节点，加快冷启动

```mermaid
flowchart TD
    q["调度队列 QueueSort\n按优先级 Priority 取出待调度 Pod"] --> pre["PreFilter 预处理\n提取 Pod 约束与状态"]
    pre --> filt{"Filter 过滤阶段\n（一票否决）\n资源 / 亲和 / 污点 / 端口 / 卷"}

    filt -- "node1 不足 ✗" --> drop["排除 node1"]
    filt -- "无任何候选节点" --> post["PostFilter 抢占评估\n能否驱逐低优先级 Pod 腾空间？"]
    post -- "无法抢占" --> pend(["保持 Pending\n输出 FailedScheduling 事件"])
    post -- "触发抢占" --> bind

    filt -- "node2 ✓  node3 ✓" --> score{"Score 打分阶段\n（加权择优）\n资源均衡 / 分散度 / 软偏好 / 镜像"}
    score -- "node2: 90 分\n> node3: 70 分" --> res["Reserve / Permit 预留\n（含 DRA 设备与卷预留）"]
    res --> bind["Bind 绑定\n回写 Pod.spec.nodeName"]
    bind --> kubelet(["目标节点 kubelet Watch\n拉起容器"])

    style q fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style filt fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px
    style drop fill:#FEF2F2,stroke:#DC2626
    style post fill:#FEF2F2,stroke:#DC2626
    style pend fill:#FEF2F2,stroke:#DC2626
    style score fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px
    style res fill:#E0E7FF,stroke:#4F46E5
    style bind fill:#EFF6FF,stroke:#326CE5
    style kubelet fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

> 读图要点：**Filter 保证“可行性”，Score 追求“最优解”**。排查 Pod 一直卡在 `Pending` 时，执行 `kubectl describe pod <pod名>` 查看底部的 `Events`——`FailedScheduling` 会直接告诉你过滤阶段死在哪一条规则上（例如 `0/3 nodes are available: 1 Insufficient cpu, 2 node(s) had untolerated taint`）。

### 6.1.3 调度器的可替换性与多调度配置文件

`kube-scheduler` 并不是硬编码的黑盒，支持两种扩展路径：

- **多调度器（`spec.schedulerName`）**：集群可以并行运行多个调度器（如批处理专用的 Volcano、Kueue）。Pod 通过 `spec.schedulerName: my-scheduler` 指定交由谁调度；未指定时默认走 `default-scheduler`。
- **调度配置文件（Scheduling Profiles）**：单个 `kube-scheduler` 进程内可配置多个 Profile（不同打分权重组合，例如一个偏“均衡打散”用于在线服务，一个偏“紧凑装箱”用于离线任务），既省运维成本又满足差异化策略。

### 6.1.4 Descheduler：调度生命周期的运行期闭环

调度器**只在 Pod 创建时决策一次**。当新节点扩容加入、旧节点资源碎片化或副本长期增减后，已运行的 Pod 不会自动搬家，容易造成“老节点挤爆、新节点空转”的贫富不均。

**Descheduler** 是一个独立的控制组件，定期扫描集群并按策略**主动驱逐**需要重平衡的 Pod（例如 `LowNodeUtilization` 合并低利用率节点、`RemoveDuplicates` 打散重复副本、`RemovePodsViolatingTopologySpreadConstraint` 修复拓扑失衡）。被驱逐的 Pod 走优雅终止流程后，由上层控制器重建并再次经过 `kube-scheduler` 落到更合适的节点（同时严格遵守 PDB 约束，§6.5.2）。

> **核心认知**：**`kube-scheduler` 管“初始放置”，`Descheduler` 管“运行期再平衡”**，配合 Cluster Autoscaler / Karpenter（第 7 章）构成完整的资源生命周期闭环。

---

## 6.2 节点选择：把 Pod 定向到节点

### 6.2.1 `nodeSelector`：最简等值匹配

先给节点打上标签，再在 Pod 中声明只调度到拥有该标签的节点：

```bash
# 为 node2 添加磁盘类型标签
kubectl label node node2 disktype=ssd
```

```yaml
spec:
  nodeSelector:
    disktype: ssd      # 必须精确匹配 disktype=ssd
```

**特点与局限**：语法极简、排查直观，但**只能做精确等值匹配（`=`）**，无法表达“SSD 或 NVMe”、“排除老旧机型”或“尽量落在 SSD 节点、没有也能跑”。

### 6.2.2 节点亲和 `nodeAffinity`：表达式与软硬约束

**节点亲和（`nodeAffinity`）** 是 `nodeSelector` 的全面升级，支持逻辑表达式与两级约束强度：

- **`requiredDuringSchedulingIgnoredDuringExecution`（硬约束）**：调度时**必须满足**，否则保持 `Pending`。
- **`preferredDuringSchedulingIgnoredDuringExecution`（软约束）**：调度时**尽量满足**，不满足也能调度（满足时在打分阶段按 `weight: 1–100` 加分）。
- **为什么后缀是 `IgnoredDuringExecution`？** 含义是“调度成功后，如果节点标签在运行期被修改了，不再符合条件，**不会驱逐已运行的 Pod**”——只影响新调度。

```yaml
spec:
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:   # 硬性条件：OR 关系写在多个 nodeSelectorTerms 之间
        nodeSelectorTerms:
        - matchExpressions:                             # 同一 term 内多个表达式是 AND 关系
          - key: disktype
            operator: In
            values: ["ssd", "nvme"]                     # 值在列表中：ssd 或 nvme
      preferredDuringSchedulingIgnoredDuringExecution:  # 软性偏好：打分加权
      - weight: 100
        preference:
          matchExpressions:
          - key: topology.kubernetes.io/zone
            operator: In
            values: ["az-a"]                            # 优先去 az-a，没有也能落到其他可用区
```

### 6.2.3 `matchExpressions` 操作符速查

| `operator` | 含义 | `values` 要求 | 示例 |
| :--- | :--- | :---: | :--- |
| `In` | 标签值在列表中 | 必填非空列表 | `values: ["ssd", "nvme"]` |
| `NotIn` | 标签值不在列表中 | 必填非空列表 | `values: ["hdd"]` |
| `Exists` | 标签键存在（不关心值） | 禁止填写 | 判断节点是否具备 `nvidia.com/gpu` 标签 |
| `DoesNotExist` | 标签键不存在 | 禁止填写 | 避开带 `spot=true` 的抢占式节点 |
| `Gt` / `Lt` | 标签值大于 / 小于（按整数解析） | 必填单元素整数字符串 | `values: ["16"]`（例如筛选内存 ≥ 16Gi 节点） |

!!! tip "逻辑组合口诀"
    在 `nodeSelectorTerms` 下：**不同 `-`（term）之间是“或（OR）”，同一个 term 内的多个 `matchExpressions` 之间是“且（AND）”**。这与 NetworkPolicy 的列表逻辑一致，排查调度失败时务必核对缩进层级。

### 6.2.4 三种节点选择手段的选型

| 手段 | 表达能力 | 节点故障影响 | 适用场景 |
| :--- | :--- | :--- | :--- |
| `spec.nodeName` | 绑定唯一节点名（**跳过调度器**） | 节点宕机后 Pod 永久无法漂移 | 仅用于临时调试或 DaemonSet 底层实现（**生产禁用**） |
| `spec.nodeSelector` | 精确等值匹配（`=`） | 可自动重调度到其他匹配节点 | 简单标签筛选（如 `env: prod`、`accelerator: gpu`） |
| `spec.affinity.nodeAffinity` | 表达式（`In/NotIn/Exists/Gt/Lt`）+ 软硬约束 | 可自动重调度并保留弹性回退 | 多值选择、排除特定节点、跨可用区软偏好等复杂场景 |

> **决策逻辑**：简单等值筛选用 `nodeSelector`；需要“或/非/存在性/软偏好”用 `nodeAffinity`；`spec.nodeName` 仅限应急调试，生产严禁写入业务模板。

---

## 6.3 Pod 亲和/反亲和与拓扑分布约束 ⭐

### 6.3.1 为什么需要“Pod 之间的位置关系”

节点选择解决的是“Pod 与节点的关系”，但生产中大量需求关乎“**Pod 与 Pod 的相对位置**”：

- **反亲和（打散）**：核心 Web 服务的 3 个副本不要落到同一台宿主机或同一个可用区，防止单点故障导致全量雪崩。
- **亲和（聚合）**：计算服务与本地缓存服务尽可能落在同一台节点，通过内网甚至本地回环减少跨机网络延迟。

### 6.3.2 拓扑域（`topologyKey`）：衡量“同一处”的维度

Pod 亲和/反亲和必须指定一个节点标签键作为**拓扑域（Topology Domain）**——标签值相同的节点被视为“同一处”：

- `kubernetes.io/hostname`：按**单台节点**分组（同一节点 = 同一拓扑域）
- `topology.kubernetes.io/zone`：按**可用区（机房）**分组（跨可用区容灾核心维度）
- `topology.kubernetes.io/region`：按**地域**分组

```text
topologyKey: kubernetes.io/hostname
  node1（web-1, web-2） │ node2（web-3） │ node3（空）
  ↑ web-1 与 web-2 处于同一拓扑域 → 反亲和规则会阻止两者挤在同一台节点
```

### 6.3.3 `podAffinity` / `podAntiAffinity` 配置机制

结构与节点亲和高度对称，只是匹配对象从“节点标签”切换为“**已运行 Pod 的标签**”：

```yaml
spec:
  affinity:
    podAntiAffinity:                         # 硬反亲和：同节点绝不放两个 app=web
      requiredDuringSchedulingIgnoredDuringExecution:
      - labelSelector:
          matchLabels:
            app: web
        topologyKey: kubernetes.io/hostname
    podAffinity:                             # 软亲和：尽量与 app=cache 同节点部署
      preferredDuringSchedulingIgnoredDuringExecution:
      - weight: 100
        podAffinityTerm:
          labelSelector:
            matchLabels:
              app: cache
          topologyKey: kubernetes.io/hostname
```

- **硬约束与软约束**：`required` 在副本数超过拓扑域数量时会导致多余副本永久 `Pending`（例如 5 个副本配 `required` 反亲和跑到 3 节点集群，第 4、5 个无法调度）；`preferred` 则在尽量分散的前提下允许同机兜底。
- **作用域说明**：默认仅匹配**当前 Namespace** 内的 Pod；如需跨命名空间匹配，可在 term 中配合 `namespaces` 或 `namespaceSelector` 字段指定范围。

### 6.3.4 Pod 拓扑分布约束（`topologySpreadConstraints`）⭐

`podAntiAffinity` 只能表达“**有同标签就避开**”的二元排斥，在 6 副本 3 可用区的集群里无法精准表达“每个可用区刚好放 2 个”。现代 Kubernetes 推荐的跨可用区/跨节点均匀打散方案是 **`topologySpreadConstraints`**：

```yaml
spec:
  topologySpreadConstraints:
  - maxSkew: 1                               # 任意两个拓扑域的 Pod 数差值不得超过 1
    topologyKey: topology.kubernetes.io/zone # 维度一：先按可用区均匀打散
    whenUnsatisfiable: DoNotSchedule         # 硬约束（软约束可填 ScheduleAnyway）
    labelSelector:
      matchLabels:
        app: web
  - maxSkew: 1
    topologyKey: kubernetes.io/hostname      # 维度二：再在可用区内按节点均匀打散
    whenUnsatisfiable: ScheduleAnyway        # 节点不够时优先尽量打散，避免卡死 Pending
    labelSelector:
      matchLabels:
        app: web
```

**核心概念速记**：

- **`maxSkew`**：允许的**最大分布偏差**（拓扑域内匹配 Pod 的最大数量与最小数量之差）。`maxSkew: 1` 表示最理想均匀分布。
- **`whenUnsatisfiable`**：`DoNotSchedule`（硬阻塞）或 `ScheduleAnyway`（软打分，尽量均衡但不阻断扩容）。
- **`minDomains`**（v1.27+ GA）：配合 `DoNotSchedule` 使用，指定集群至少应存在多少个符合条件的拓扑域，防止因可用区尚未扩容而错误放宽均衡计算。
- **与 `podAntiAffinity` 对比**：

| 维度 | `podAntiAffinity` | `topologySpreadConstraints` |
| :--- | :--- | :--- |
| 核心语义 | “别把同标签 Pod 放同一域”（每域最多 1 个，硬性） | “让同标签 Pod 在各域间**均匀分布**”（偏差 ≤ `maxSkew`） |
| 副本数 > 域数 | `required` 直接卡死 `Pending` | 原生支持（如 6 副本均分 3 个 zone，每 zone 2 个） |
| 多维度叠加 | 配置冗长 | 原生列表支持“先跨 zone + 再跨 node”双层约束 |
| 典型场景 | 单机绝不共存（如数据库主备、监控 Agent） | **跨可用区高可用、大规模无状态集群均衡打散（生产首选）** |

### 6.3.5 选型决策树：亲和性、污点与拓扑分布约束怎么选？

面对一个真实的调度需求时，按下面这棵决策树逐层收敛即可快速锁定正确机制：

```mermaid
flowchart TD
    start(["有一个 Pod 调度诉求"]) --> q1{"核心目标是？"}

    q1 -- "隔离节点，禁止\n无关 Pod 挤进来" --> t1["污点与容忍\nTaint + Toleration\n（节点主动排斥）"]
    q1 -- "让 Pod 选特定\n硬件/标签的节点" --> q2{"需要 OR/NOT 或\n软偏好吗？"}
    q2 -- "否（简单等值）" --> n1["nodeSelector"]
    q2 -- "是（复杂表达）" --> n2["nodeAffinity\n（常与 GPU 污点组合）"]

    q1 -- "控制多副本 Pod\n之间的相对位置" --> q3{"目标形态是？"}
    q3 -- "紧耦合聚合\n同节点/同区降延迟" --> p1["podAffinity\n（按 topologyKey 聚合）"]
    q3 -- "分散部署保高可用" --> q4{"副本数是否可能\n超过节点/可用区数？"}
    q4 -- "否，要求绝对互斥" --> p2["podAntiAffinity\n（required/preferred）"]
    q4 -- "是，要求均匀打散" --> p3["topologySpreadConstraints\n（maxSkew + 双维度约束）"]

    style start fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style t1 fill:#FEF2F2,stroke:#DC2626
    style n1 fill:#ECFDF5,stroke:#059669
    style n2 fill:#ECFDF5,stroke:#059669
    style p1 fill:#E0E7FF,stroke:#4F46E5
    style p2 fill:#FFFBEB,stroke:#D97706
    style p3 fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

> 读图要点：**这三类手段并非互斥，生产上往往正交叠加**。例如 GPU 推理服务标准组合 = `nodeAffinity`（去 GPU 节点）+ `tolerations`（拿 GPU 节点污点通行证）+ `topologySpreadConstraints`（多副本跨节点均匀分布）。

---

## 6.4 污点与容忍：节点的“排斥力”与 Pod 的“通行证”

### 6.4.1 机制：两个方向的力量

亲和性是 **Pod 主动挑节点**；污点与容忍则是**节点主动排斥 Pod**：

- **污点（Taint）**：打在 **Node** 上的“排斥标记”，默认拒绝一切没有对应通行证的 Pod。
- **容忍（Toleration）**：声明在 **Pod** 上的“通行证”，声明允许被调度到（或继续停留在）带有对应污点的节点上。

```text
node2（污点: dedicated=gpu:NoSchedule）
   ──► 普通业务 Pod（无容忍）：拒绝调度 ✗
   ──► GPU 推理 Pod（有容忍）：放行 ✓（注意：容忍只代表“允许去”，不代表“必须去”！）
```

### 6.4.2 三种 `effect` 与 `tolerationSeconds`

| `effect` | 对新 Pod | 对已在运行 Pod | 典型用途 |
| :--- | :--- | :--- | :--- |
| `NoSchedule` | **禁止调度**（无容忍则过滤排除） | 不影响（继续运行） | 专用节点池（GPU/大数据）、维护前隔离 |
| `PreferNoSchedule` | **尽量不调度**（软排斥，打分扣分） | 不影响 | 保留应急弹性缓冲区的软隔离节点 |
| `NoExecute` | **禁止调度** | **立即驱逐**（无容忍直接赶走） | 节点失联、故障隔离或紧急清场 |

**常用命令与进阶语法**：

```bash
kubectl taint nodes node2 dedicated=gpu:NoSchedule     # 打污点
kubectl taint nodes node2 dedicated=gpu:NoSchedule-    # 移除污点（末尾加减号 -）
```

```yaml
spec:
  tolerations:
  - key: "node.kubernetes.io/unreachable"
    operator: "Exists"          # 也支持 Equal（需同时匹配 value）
    effect: "NoExecute"
    tolerationSeconds: 60       # 节点失联后容忍停留 60 秒再驱逐（仅 NoExecute 有效）
```

### 6.4.3 内置系统污点揭秘

集群日常运行依赖一组由控制面自动维护的内置污点：

- **控制面保护污点**：`node-role.kubernetes.io/control-plane:NoSchedule`——这就是控制面节点默认不运行业务 Pod 的实现机制。
- **节点健康污点**（由 `node-lifecycle` 控制器自动添加，`NoExecute`）：
    - `node.kubernetes.io/not-ready`（节点心跳中断）
    - `node.kubernetes.io/unreachable`（节点失联，默认为所有普通 Pod 自动注入 300 秒的 `tolerationSeconds` 缓冲，避免网络抖动引发雪崩迁移）
    - `node.kubernetes.io/disk-pressure` / `memory-pressure` / `pid-pressure` / `network-unavailable` / `unschedulable`

!!! info "DaemonSet 之谜彻底解开"
    为什么 `calico-node`、`kube-proxy` 等 DaemonSet 能运行在控制面节点甚至刚出现 `not-ready` 的异常节点上？① DaemonSet 控制器会自动为 Pod 注入对 `not-ready`、`unreachable`、`disk-pressure` 等**故障类污点**的容忍，保证守护进程永不缺位；② **控制面污点不会被自动容忍**，`calico-node` 能跑在控制面上，是因为它的 YAML 清单里**显式声明了对应 `tolerations`**。

### 6.4.4 污点 vs 亲和（两个独立正交维度）

| 维度 | 发起方 | 方向 | 核心作用 |
| :--- | :--- | :--- | :--- |
| **亲和（`nodeAffinity` / `podAffinity`）** | Pod 主动挑 | Pod → Node | 表达“我要去哪里” |
| **污点与容忍（`Taint` / `Toleration`）** | Node 主动拒 | Node → Pod | 表达“我拒绝谁进来” |

!!! warning "常见误区：只写 `tolerations` 不写 `nodeAffinity`"
    如果只给 GPU Pod 配了容忍 `dedicated=gpu:NoSchedule`，却没配 `nodeSelector`/`nodeAffinity` 要求 `gpu=true`，调度器仍可能把这个昂贵的 GPU 任务放到**普通 CPU 节点**上（容忍只是通行证，不是目的地）。生产上必须成对配置：**污点挡住普通任务 + 亲和吸住目标任务**。

---

## 6.5 节点维护与驱逐保护

### 6.5.1 维护三步曲：`cordon` / `drain` / `uncordon`

对节点进行内核升级、硬件更换或运行时升级时，标准无损操作遵循“先挡新、再腾空、后恢复”三步曲：

```bash
kubectl cordon node2                                        # ① 标记不可调度（添加 unschedulable 污点）
kubectl drain node2 --ignore-daemonsets --delete-emptydir-data  # ② 安全排空业务 Pod
# ... 执行系统维护、升级、重启 ...
kubectl uncordon node2                                      # ③ 恢复为可调度状态
```

- **`cordon`**：只阻挡**新 Pod** 调度到该节点，存量业务不受影响。
- **`drain`**：逐个调用 Eviction API 触发优雅终止（摘除流量 → `preStop` → `SIGTERM`），使业务 Pod 平滑迁移到其他节点。常用参数：`--ignore-daemonsets`（跳过每节点守护进程，避免无意义驱逐）、`--delete-emptydir-data`（显式确认丢弃 `emptyDir` 临时数据）。
- **`uncordon`**：移除 `unschedulable` 标记，节点重新加入调度池。

### 6.5.2 `PodDisruptionBudget`（PDB）：主动驱逐的保险丝

**问题**：节点 `node2` 上如果恰好跑着某应用全部 3 个副本，直接 `drain` 会同时驱逐所有副本造成短暂中断。

**PDB（`policy/v1`）** 通过约束**主动/自愿中断（Voluntary Disruption）**时至少保住多少可用副本（或最多允许同时不可用几个），为节点维护装上保险丝：

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: web-pdb
spec:
  minAvailable: 2          # 保底模式：至少 2 个副本可用（也可用百分比，如 "67%"）
  # maxUnavailable: 1      # 上限模式：最多 1 个副本不可用（与 minAvailable 二选一！）
  selector:
    matchLabels:
      app: web
  # unhealthyPodEvictionPolicy: IfHealthyBudget  # v1.31+ 默认行为；AlwaysAllow 可避免死锁（谨慎使用）
```

**`ALLOWED DISRUPTIONS` 计算**：

```text
假设期望与当前健康副本均为 3，minAvailable = 2：
  ALLOWED DISRUPTIONS = 当前健康副本数 (3) - minAvailable (2) = 1

kubectl get pdb
NAME      MIN AVAILABLE   MAX UNAVAILABLE   ALLOWED DISRUPTIONS   AGE
web-pdb   2               N/A               1                     10m
```

!!! warning "PDB 的两条核心边界（必记）"

    1. **只防主动驱逐，不防硬件宕机**：PDB 只约束 `drain`、节点自动缩容、Descheduler 等走 Eviction API 的**自愿中断**；节点突然断电、内核崩溃、进程 OOM 等**非自愿中断**不受 PDB 限制。
    2. **防错锁死风险**：如果某单副本应用配了 `minAvailable: 1`（或 3 副本里已有 2 个处于 `CrashLoopBackOff`），`ALLOWED DISRUPTIONS` 会变成 **`0`**，`kubectl drain` 将一直等待重试直至超时卡死！`maxUnavailable`（允许不可用上限）与 `minAvailable`（必须可用保底）必须二选一。

---

## 6.6 面向 AI / GPU 硬件调度演进：DRA（Dynamic Resource Allocation）⭐

### 6.6.1 传统 Device Plugin 的四大痛点

过去很长时间里，Kubernetes 通过 **Device Plugin** 将 GPU、FPGA、RDMA 网卡等硬件以“整数扩展资源”上报给节点（如 `nvidia.com/gpu: 4`）。在 Web 微服务时代这足够好用，但在**大模型训练与推理时代**暴露了四大硬伤：

1. **只能按整数分配**：调度器只认数量 `4`，无法灵活地把一张 80GB 显卡切分为“半张卡”或“按 MIG 分区分配给两个推理 Pod”。
2. **无法描述硬件属性与拓扑**：Pod 不能表达“我要显存 ≥ 40GB、支持 NVLink 互联且与高速网卡同 NUMA 节点的两张卡”。
3. **跨 Pod 共享与参数化困难**：多容器/多 Pod 共享同一张卡或动态传入驱动初始化参数缺乏原生标准。
4. **调度粒度与故障隔离粗糙**：设备坏了一张往往需要给整台 8 卡节点打污点隔离，硬件利用率损失巨大。

### 6.6.2 DRA 核心架构与四个关键 API（`resource.k8s.io/v1`）

**DRA（Dynamic Resource Allocation，动态资源分配）** 将“报数量”彻底升级为“**描述设备能力 + 按需结构化申请 + 调度器精确匹配**”。其模型非常类似存储领域的 `StorageClass` / `PVC`：

```mermaid
flowchart LR
    subgraph ADMIN["平台 / 厂商 DRA 驱动"]
        DC["DeviceClass\n设备类别模板\n（如 gpu.example.com）"]
        RS["ResourceSlice\n上报节点上每张设备的\n详细属性/显存/分区/拓扑"]
    end

    subgraph APP["业务工作负载"]
        RCT["ResourceClaimTemplate\n设备申请模板"]
        RC["ResourceClaim\nPod 具体设备申领单\n（显存 ≥ 40Gi / CEL 过滤）"]
        POD["Pod\nspec.resourceClaims 引用"]
    end

    subgraph CP["控制面调度"]
        SCHED["kube-scheduler\nFilter / Score / Binding\n（零重叠分区 + 就绪检查）"]
    end

    RS -->|"发布设备清单"| SCHED
    DC --> RCT
    RCT -->|"按 Pod 自动创建"| RC
    POD -->|"引用"| RC
    RC -->|"匹配请求"| SCHED
    SCHED -->|"预留并等待驱动就绪\n绑定至目标节点"| POD

    style ADMIN fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style APP fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style CP fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px
```

> 读图要点：**`DeviceClass` 类比 `StorageClass`**（平台定义设备类型），**`ResourceSlice` 是硬件清单**（驱动自动上报每张卡的物理属性、可切分方式与健康状态），**`ResourceClaim` / `ResourceClaimTemplate` 类比 `PVC`**（应用声明要什么样的设备）。

### 6.6.3 K8s v1.34 → v1.38 的关键稳定里程碑

DRA 已成为现代 AI 集群的官方调度基座，在 **Kubernetes v1.38** 中迎来三大重磅特性正式转正（GA）：

- **Core DRA（v1.34 GA）**：核心 API `resource.k8s.io/v1`（`ResourceSlice`、`DeviceClass`、`ResourceClaim`、`ResourceClaimTemplate`）全面稳定。
- **DRA Extended Resource 兼容（v1.37 GA）**：可将传统扩展资源名（如 `example.com/gpu: 1`）直接映射到某个 `DeviceClass`，让老工作负载无需改写成 `ResourceClaim` 即可享受 DRA 驱动调度。
- **v1.38 三项重磅 GA**：
    1. **Partitionable devices（可分区设备）**：驱动可将同一张物理 GPU 声明为“整卡 / 2 张半卡 / 4 张四分之一卡”等互斥分区组合，调度器保证**绝不把重叠的物理分区同时分配给两个 Pod**。
    2. **Consumable capacity（可消耗共享容量）**：允许多个 `ResourceClaim` 按容量份额（如显存带宽/配额）共享同一物理设备。
    3. **Binding conditions（绑定条件）**：允许调度器在完成设备匹配后，**等待设备驱动上报硬件就绪（例如完成动态 MIG 切分或拓扑重配）再真正绑定 Pod**，大幅降低启动竞态失败。
- **协同演进——Gang Scheduling（`PodGroup` API，v1.37 Beta / v1.38 Job Beta）**：面向多机多卡分布式训练，支持“一组 Pod **全有或全无（All-or-Nothing）** 原子调度”，防止 8 个训练 Pod 中只调度成功 4 个而死锁占用昂贵 GPU 集群。

### 6.6.4 Device Plugin vs DRA 选型对比与配置示例

| 对比维度 | 传统 Device Plugin | DRA（`resource.k8s.io/v1`，v1.38） |
| :--- | :--- | :--- |
| 资源表达 | 纯整数计数（如 `nvidia.com/gpu: 2`） | 结构化属性字典 + CEL 表达式过滤（显存、型号、互联拓扑） |
| 切分与共享 | 需依赖厂商外部方案且调度器不可见 | 原生 **Partitionable devices** 与 **Consumable capacity**（v1.38 GA） |
| 绑定与初始化 | 仅凭数量盲调，失败多发生在启动期 | 原生 **Binding conditions**（v1.38 GA），设备就绪后再绑定 |
| 适用场景 | 存量简单整卡调度、驱动尚未迁移 DRA 的老集群 | **多租户 GPU 池、大模型推理混部、RDMA/NVLink 拓扑敏感训练** |

以下是一份标准的 DRA 声明概念示例（简化自官方 `resource.k8s.io/v1` 规范）：

```yaml
apiVersion: resource.k8s.io/v1
kind: ResourceClaimTemplate
metadata:
  name: gpu-half-template
spec:
  spec:
    devices:
      requests:
      - name: gpu
        deviceClassName: gpu.example.com
        selectors:
        - cel:
            expression: "device.attributes['gpu.example.com'].memory >= 40"
---
apiVersion: v1
kind: Pod
metadata:
  name: llm-inference
spec:
  resourceClaims:
  - name: inference-gpu
    resourceClaimTemplateName: gpu-half-template
  containers:
  - name: server
    image: vllm/vllm-openai:latest
    resources:
      claims:
      - name: inference-gpu
```

!!! warning "升级 Kubernetes v1.38 注意事项"
    v1.38 移除了 30 个早已转正锁定的旧特性门控。如果你的老集群在 `kubelet` 配置中仍显式写着 `featureGates: { DynamicResourceAllocation: true }`，升级后 **`kubelet` 将拒绝启动**！升级前务必清理已转正并被移除的历史特性门控。

---

## 6.7 综合走查与生产排障微案例

### 6.7.1 完整落点决策走查

将一个高可用 GPU 推理服务（3 副本、要 GPU 节点、跨节点分散、维护期无损）从创建到维护串成闭环：

```text
kubectl apply -f llm-inference.yaml
   │
   ▼ 阶段一：Filter 过滤（一票否决）
   ① 资源过滤：节点剩余 CPU/内存 ≥ requests；DRA 设备满足显存 ≥ 40Gi 且无重叠
   ② 节点亲和：节点带有 gpu-generation=hopper 标签（nodeAffinity required）
   ③ 污点容忍：节点带 dedicated=gpu:NoSchedule，Pod 携带对应 tolerations 放行
   ④ 拓扑分布：校验 topologySpreadConstraints（跨 node maxSkew=1）
   │
   ▼ 阶段二：Score 打分（择优录取）
   资源均衡度 + 软性可用区偏好（preferred az-a）+ 镜像本地性 → 选中 node2
   │
   ▼ 绑定与启动
   DRA 等待 Binding conditions 就绪 → 写入 spec.nodeName=node2 → kubelet 拉起容器
   │
   ▼ 运行期保护
   节点计划维护 drain → PDB（minAvailable: 2）限制一次仅驱逐 1 个 → 优雅终止并无损迁移
```

> **三层设计顺序建议**：① 先定工作负载类型与副本数（第 5 章）→ ② 再定落点约束（本章：节点亲和/DRA + 污点容忍 + 拓扑分布）→ ③ 最后补运行期保护（PDB + `readinessProbe` + 优雅终止）。

### 6.7.2 生产排障微案例

!!! failure "真实生产排障微案例 1：大促扩容时 2 个副本永久卡死 Pending"
    **现象**：某核心订单服务原有 3 副本，运行在 3 台工作节点上。大促前夕工程师手动扩容到 5 副本，结果 3 个 `Running`，新扩的 2 个始终 `Pending`。
    **排查**：执行 `kubectl describe pod <pending-pod>` 查看 `Events`，发现报错：`0/3 nodes are available: 3 node(s) didn't match pod anti-affinity rules`。
    **根因**：Deployment 配置了硬性反亲和 `podAntiAffinity.requiredDuringSchedulingIgnoredDuringExecution`（`topologyKey: kubernetes.io/hostname`），强制“每台节点最多 1 个副本”。集群只有 3 个节点，第 4、5 个副本永远找不到空节点。
    **修复**：将 `podAntiAffinity` 替换为 **`topologySpreadConstraints`**（`maxSkew: 1`，`whenUnsatisfiable: ScheduleAnyway`）或将节点维度改为 `preferred` 软反亲和、可用区维度保持均衡；同时在压测前确保总节点容量充足。

!!! failure "真实生产排障微案例 2：夜间节点维护 `kubectl drain` 无限卡死重试"
    **现象**：SRE 升级 `worker-02` 内核时执行 `kubectl drain worker-02 --ignore-daemonsets`，终端持续刷屏 `evicting pod "payment-api-xxx"... error when evicting pods: Cannot evict pod as it would violate the pod's disruption budget`，持续 10 分钟无法完成。
    **排查**：执行 `kubectl get pdb -A` 发现 `payment-pdb` 的 `MIN AVAILABLE=2`、`ALLOWED DISRUPTIONS=0`；再查 `kubectl get pods -l app=payment-api` 发现 3 个副本中有 1 个昨晚就处于 `ImagePullBackOff` 未就绪状态，健康副本只剩 2 个。
    **根因**：PDB 为防止可用数跌破 `minAvailable: 2`，直接阻止了任何主动驱逐。
    **修复**：**严禁图省事直接 `--disable-eviction` 强杀**！先修复那个 `ImagePullBackOff` 的故障副本，让健康副本恢复到 `3/3`（此时 `ALLOWED DISRUPTIONS` 自动恢复为 `1`），`drain` 随即平滑完成。

---

## 6.8 实验演练指引

本章机制对应 [实验 04“集群资源调度”](../manual/04-resource-scheduling.md)（7 个 Lab）：

- **Lab 1 labels 和 `nodeSelector`**：给节点打标签 + `nodeSelector` 定向调度
- **Lab 2 亲和性**：`nodeAffinity`（`matchExpressions`）+ `podAntiAffinity` 跨节点打散副本
- **Lab 3 taint 和 tolerations**：节点打污点 + Pod 加容忍，亲手验证“排斥力与通行证”
- **Lab 4 `drain` 和 `uncordon`**：节点安全排空与恢复维护流程
- **Lab 5 PDB**：创建 `PodDisruptionBudget`，实测观察 `drain` 被 PDB 保护拦截
- **Lab 6 使控制面承载工作负载**：移除 `control-plane` 内置污点观察业务落点
- **Lab 7 部署在控制面节点上的 DaemonSet**：显式容忍控制面污点后 DaemonSet 上控制面运行

> 教学建议：建议按顺序推进，Lab 1–2 理解“Pod 主动挑”，Lab 3/6/7 理解“节点主动拒”，Lab 4–5 理解“维护与运行期保护”。

---

## 本章小结

- **调度框架两阶段**：`kube-scheduler` 依次执行 Filter（硬条件一票否决，无解则进 `PostFilter` 抢占）→ Score（软偏好加权择优）→ Reserve/Bind（回写 `spec.nodeName`），`kubelet` 自行 Watch 拉起容器；`Descheduler` 负责运行期再平衡。
- **节点选择**：`nodeSelector`（简单等值）→ `nodeAffinity`（表达式 `In/NotIn/Exists/DoesNotExist/Gt/Lt` + 软硬约束）；生产禁用硬编码 `nodeName`。
- **Pod 位置关系与拓扑分布**：`podAffinity`/`podAntiAffinity` 控制聚合与绝对互斥；`topologySpreadConstraints`（`maxSkew`）是跨可用区与跨节点均匀打散的现代首选。
- **污点与容忍**：节点主动排斥（`NoSchedule` / `PreferNoSchedule` / `NoExecute` + `tolerationSeconds`）；生产专用节点常采用“污点 + 亲和”正交组合；DaemonSet 自动容忍故障污点，但不自动容忍控制面污点。
- **维护与 PDB**：遵循 `cordon` → `drain` → `uncordon`；PDB 只保护**自愿中断**的可用副本数（`ALLOWED = 当前健康数 - minAvailable`），`minAvailable` 与 `maxUnavailable` 二选一。
- **AI/GPU 硬件调度演进**：**DRA（`resource.k8s.io/v1`）** 取代整数计数型 Device Plugin；v1.38 实现可分区设备、可消耗容量与绑定条件三项 GA，并与 `PodGroup` Gang Scheduling 协同支撑分布式训练。

**衔接下一章**：第 7 章《自动扩缩与资源治理》深入调度器资源过滤背后的核心数据模型——从 `metrics-server`、HPA v2、**In-Place Pod 原地垂直扩缩与 Pod-level resources（v1.38 GA）**，到 `LimitRange` / `ResourceQuota` 与多租户四层隔离。

## 思考题

1. 调度器过滤阶段和打分阶段各回答什么问题？举一个“过滤通过但打分靠后”的例子。

    ??? success "查看参考答案"
        过滤阶段（Filter）回答“哪些节点不合格”：逐节点检查资源是否满足 `requests`、`nodeSelector`/`nodeAffinity`、污点容忍、端口冲突等硬条件，不满足直接排除（一票否决）；打分阶段（Score）回答“候选里选谁最优”：对候选节点按资源均衡、Pod 分散、节点亲和偏好、镜像本地性等策略加权打分，最高分胜出（择优录取，见 §6.1.2）。例子：`node2` 与 `node3` 都满足资源与亲和条件（过滤通过），但 `node2` 上已有多个同应用副本且剩余资源偏低，而 `node3` 空闲，Pod 分散度与资源均衡打分使 `node2` 靠后、`node3` 胜出。

2. `nodeSelector` 与 `nodeAffinity` 的本质区别是什么？什么场景必须用亲和？

    ??? success "查看参考答案"
        `nodeSelector` 只能做等值匹配（`=`），不能表达“或”、“非”或软性偏好；`nodeAffinity` 是升级版，支持 `matchExpressions` 表达式（`In`/`NotIn`/`Exists`/`DoesNotExist`/`Gt`/`Lt`）与软硬约束（`requiredDuringScheduling` 硬性、`preferredDuringScheduling` 软性，见 §6.2.2/§6.2.3）。需要“或/非/存在性/软偏好”的场景必须用亲和，例如“SSD 或 NVMe 节点都行”、“排除竞价实例节点”、“最好在 `az-a`，没有也无妨”。

3. 5 个副本配 `podAntiAffinity(required, hostname)` 在 3 节点集群会发生什么？为什么？应如何改进？

    ??? success "查看参考答案"
        只有 3 个副本能调度成功，另外 2 个会一直 `Pending`（§6.3.3）。因为 `required` 反亲和是硬约束：以 `kubernetes.io/hostname` 为拓扑域，每个节点最多只能放 1 个该应用副本，3 个节点只有 3 个拓扑域，副本数（5）超过拓扑域数（3）时过滤阶段无可用节点。改进方法是改用 `topologySpreadConstraints`（`maxSkew: 1`）或软性 `preferred` 反亲和，让副本在节点间尽量均匀分布而不阻断扩容。

4. `taint` 的 `NoExecute` 与 `NoSchedule` 有什么区别？容忍里 `tolerationSeconds: 60` 是什么意思？

    ??? success "查看参考答案"
        `NoSchedule` 只拒绝新 Pod 的调度，已在跑的 Pod 不受影响；`NoExecute` 除了不调度新 Pod，还会**驱逐已在跑的**且没有相应容忍的 Pod（节点故障/隔离的强手段，见 §6.4.2）。`tolerationSeconds: 60` 表示“容忍停留 60 秒”：带该容忍的 Pod 在节点打上对应 `NoExecute` 污点后，可继续停留 60 秒才被驱逐，常用于让故障节点上的业务完成收尾或避免短暂网络抖动引起误迁移。

5. 为什么 DaemonSet 的 Pod 能跑到带 `control-plane` 污点的控制面节点上？

    ??? success "查看参考答案"
        DaemonSet 的 Pod 会由 DaemonSet 控制器自动注入对节点故障类污点（`not-ready`/`unreachable`/`disk-pressure` 等）的容忍，保证节点异常时守护组件不被驱逐；但 **`control-plane` 污点不会被自动容忍**。`calico-node` 等 DaemonSet 能上控制面节点，是因为它的清单里**显式写了针对 `node-role.kubernetes.io/control-plane` 的 `tolerations`**（§6.4.3）。

6. PDB 能防止节点宕机导致的业务中断吗？为什么？（提示：自愿 vs 非自愿中断）

    ??? success "查看参考答案"
        不能。PDB 只约束**主动（自愿）中断**，即 `drain`、自动缩容、Descheduler 等通过 Eviction API 发起的驱逐，限制“同时最多干掉几个副本”；节点断电宕机、Pod 崩溃或 OOM 属于**非自愿中断**，不在 PDB 管辖范围内（§6.5.2）。防止宕机中断要靠多副本 + 跨可用区/跨节点分散 + 健康探针，PDB 保障的是计划内维护期间的业务连续性。

7. 设计一个“GPU 推理服务”的落点方案：要 GPU 节点、副本分散、节点维护时业务无损——需要哪几层配置？

    ??? success "查看参考答案"
        按三层设计（§6.7.1）：① **落点约束**：`nodeAffinity(required, gpu-generation=hopper)` 确保只去 GPU 节点，配合 GPU 节点污点 `dedicated=gpu:NoSchedule` + Pod 对应 `tolerations`，防普通任务挤占（若为多租户切卡场景则升级为 DRA `ResourceClaimTemplate`）；② **副本分散**：`topologySpreadConstraints`（跨 `zone` 和 `hostname` `maxSkew: 1`）或 `podAntiAffinity` 让副本分散（硬反亲和时副本数 ≤ 节点数）；③ **运行期保护**：配置 `PodDisruptionBudget`（如 `minAvailable: 2`）+ `readinessProbe` + `preStop`/优雅终止，使节点 `drain` 时逐副本无损迁移。

8. 为什么传统 Device Plugin 难以满足大模型 AI 集群的切卡与拓扑感知调度？DRA v1.38 新增了哪三项关键 GA 能力？

    ??? success "查看参考答案"
        传统 Device Plugin 只上报整数计数（如 `nvidia.com/gpu: 4`），无法切分单卡、无法描述显存/NVLink/NUMA 等细粒度属性，也难以在设备初始化完成前避免竞态（§6.6.1）。DRA（`resource.k8s.io/v1`）通过 `ResourceSlice` + `DeviceClass` + `ResourceClaim` 实现结构化声明与匹配；v1.38 正式转正的三项关键能力是：**Partitionable devices**（可分区设备，零重叠切卡）、**Consumable capacity**（可消耗容量，多申领共享同一设备）和 **Binding conditions**（等待驱动上报设备就绪后再绑定 Pod）（§6.6.3）。

!!! tip "CKA 考点标注（域 2：工作负载与调度 · 权重 15%）"

    - **必考命令**：`kubectl label node`、`kubectl taint nodes`、`kubectl cordon` / `drain` / `uncordon`、`kubectl get pdb`
    - **必考机制**：两阶段调度（Filter + Score）、`nodeAffinity`（`required`/`preferred` + `matchExpressions`）、`podAntiAffinity` + `topologyKey`、`topologySpreadConstraints`（`maxSkew`）、污点三种 `effect`、PDB 计算（`minAvailable` / `maxUnavailable`）
    - **高频场景题**：给定需求（专用节点 / 跨可用区打散 / 安全维护窗口）→ 组合配置亲和性 + 污点容忍 + PDB
    - **排障联动（域 5，30%）**：`FailedScheduling`（`describe pod` 看 Events）、`drain` 被 PDB 拦截（`ALLOWED DISRUPTIONS=0`）
