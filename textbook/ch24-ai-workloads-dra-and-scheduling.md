# 第 24 章 【选修】云原生 AI 算力与异构调度（DRA / Gang Scheduling）

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA）· DRA 稳定增强</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">选修·AI（企业进阶，不占考证主线学时）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">4 学时（理论 2h + 实验 2h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch06-scheduling-and-pod-placement/">第 6 章 调度器与高级调度策略</a> · <a href="../ch07-autoscaling-and-resource-governance/">第 7 章 自动扩缩与资源治理</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/24-ai-dra-optional/">实验 24 云原生 AI 算力与异构调度（可选·进阶）</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">非考证必考（企业 AI 基础设施进阶）</span></div>
</div>

> 本章为 v4.0 独立选修专题，聚焦 **AI / 大模型（LLM）训练与推理场景**下 Kubernetes 调度与弹性体系的进阶演进。我们将第 6 章的基础调度框架与第 7 章的事件驱动扩缩延伸到异构算力世界，系统讲透 **DRA（Dynamic Resource Allocation，动态资源分配）**、**Gang Scheduling（全有或全无成组调度）**、基于队列/显存/TTFT 的 **KEDA 推理扩缩**，以及面向未来的 **Dynamic Pods** 趋势。本章统一基于 **Kubernetes v1.38** 基线。

## 学习目标

学完本章，你应该能够：

1. 说明传统整数计数型 Device Plugin 在 AI/LLM 场景下的三大结构性痛点（整卡浪费、拓扑盲区、分布式训练死锁）
2. 画出 **DRA（`resource.k8s.io/v1`）** 四大核心对象（`DeviceClass`、`ResourceSlice`、`ResourceClaim`、`ResourceClaimTemplate`）的协作链路，并解释 v1.38 三项 GA 特性
3. 掌握 **Gang Scheduling** 的全有或全无语义，能够在原生 `PodGroup`、Volcano 与 Kueue 之间做出合理选型
4. 设计面向大模型推理服务的弹性扩缩策略，理解为什么 CPU 指标失灵、以及队列长度 / GPU 显存 / TTFT 与 KEDA 的配合机制
5. 识别 GPU 碎片化、部分调度死锁与 v1.38 旧特性门控移除等高频生产陷阱

---

## 24.1 AI / LLM 时代为什么传统 Device Plugin 不够用

### 24.1.1 整数扩展资源的运作边界

在第 6 章我们看到，默认 `kube-scheduler` 对 CPU 与内存进行精确的毫核/字节级核算。而面对 GPU、FPGA、RDMA 高速网卡（InfiniBand / RoCE）等异构硬件，早期 Kubernetes 引入了 **Device Plugin（设备插件）** 框架：节点上的厂商插件通过 gRPC 向 `kubelet` 上报设备数量，`kubelet` 再将其写入 `Node.status.allocatable` 作为**整数型扩展资源（Extended Resources）**，例如 `nvidia.com/gpu: 8`。

这套模型在“一个 Pod 独占一两张同型号显卡”的早期深度学习时代运转良好，但在**多租户推理混部、百亿/千亿参数分布式训练**成为常态后，纯整数模型暴露出难以修补的基因局限。

### 24.1.2 三大结构性痛点

1. **整卡分配造成严重浪费（粒度过粗）**
   - 传统 `requests: { nvidia.com/gpu: 1 }` 仅支持正整数（无法填写 `0.5`）。一张 80GB H100 若只跑一个 7B 轻量推理或开发 Notebook（实际仅占 14GB 显存），剩余 66GB 显存将被彻底锁定闲置。
   - 虽然厂商衍生出 Time-Slicing（时间片轮转）、MPS 或静态 MIG 切分，但这些切分逻辑往往游离在调度器视野之外——调度器不知道节点上的卡被切成了哪几档、各自还剩多少可用份额。

2. **拓扑盲区与硬件属性缺失（只认数量，不认质量）**
   - 调度器看到 `nvidia.com/gpu: 4` 时，无法区分这 4 张卡的显存容量、架构代数、是否具备 **NVLink 全互联**、以及是否与 400Gbps RDMA 网卡挂在同一个 PCIe Switch / NUMA 节点下。
   - 异构混部集群（如同时存在 A10、L40S、H100）不得不靠维护大量手工节点标签（`gpu-model=h100`）和污点拼接，一旦单张卡发生 XID 硬件故障，往往连累整台 8 卡节点被迫打污点下线。

3. **逐个 Pod 调度引发分布式训练死锁**
   - 默认调度器以“**单个 Pod**”为原子调度单位。假设一项 8 机多卡训练任务需要 8 个 Worker Pod 全部就绪才能开始 NCCL AllReduce 通信，集群当前却只剩 4 个空闲槽位：默认调度器会欣然把前 4 个 Pod 调度上去并占住 4 张卡，另外 4 个卡在 `Pending`。
   - 更糟的是，如果此时有第二个同样需要 8 张卡的任务进入队列，两项任务各自抢走 4 张卡互相等待，整座昂贵的 GPU 集群就会陷入**“高占用、零算力产出”的死锁**。

### 24.1.3 传统 Device Plugin 与现代 AI 调度体系对照

| 维度 | 传统 Device Plugin + 默认调度器 | 现代 AI 调度体系（DRA + Gang Scheduling + 事件扩缩） |
| :--- | :--- | :--- |
| **资源建模** | 纯整数计数（`nvidia.com/gpu: 2`） | 结构化属性字典 + CEL 条件筛选（显存、型号、互联拓扑） |
| **切分与共享** | 依赖厂商外部脚本，调度器感知弱 | 原生支持可分区设备与可消耗容量（v1.38 GA） |
| **多机原子性** | 逐 Pod 贪心调度，易部分占卡死锁 | 成组调度（All-or-Nothing）与多租户队列配额仲裁 |
| **初始化竞态** | 仅看数量盲调，动态切卡失败滞后至容器启动期 | Binding conditions 等待驱动就绪后再绑定 Pod |
| **推理弹性** | CPU 指标滞后且最小副本常为 1 | 基于队列深度、GPU 显存与 TTFT 的 KEDA 扩缩与缩容至 0 |

> **选型逻辑**：规模较小、模型单一且全部整卡独占的存量集群，继续沿用 Device Plugin 改造成本最低；一旦进入**多租户共享 GPU、异构卡池混部、或大规模分布式训练/推理**阶段，应逐步转向 DRA + 批处理调度器（Volcano/Kueue）+ 事件驱动弹性架构。

---

## 24.2 DRA（Dynamic Resource Allocation，v1.38 稳定增强）⭐

### 24.2.1 核心设计哲学与四对象协作

**DRA（Dynamic Resource Allocation，动态资源分配，`resource.k8s.io/v1`）** 的核心思想非常简单：把过去“只报整数数量”升级为“**描述设备能力 + 按需结构化申请 + 调度器精确匹配**”。如果你熟悉第 11 章的持久化存储模型，可以立刻建立心智映射：

- **`DeviceClass` 类比 `StorageClass`**：由平台团队定义的一类硬件模板（例如“高性能 GPU”、“带 NVLink 的训练卡”或“特定 RDMA 网卡”），包含默认驱动选择器与参数约束。
- **`ResourceSlice` 类比物理存储池上报**：由节点上的硬件厂商 DRA 驱动自动发布，详细列出该节点每张物理设备的型号、显存、架构、PCIe/NVLink 拓扑、健康状态以及可切分方案。
- **`ResourceClaim` 类比 `PVC`**：具体的一张“设备申领单”，声明需要几台设备、满足哪些 CEL（Common Expression Language）属性过滤条件、以及是否支持跨容器/跨 Pod 共享。
- **`ResourceClaimTemplate` 类比 `volumeClaimTemplates`**：申领单模板。当 Deployment / Job 创建多个 Pod 时，控制器会按模板为每个 Pod 自动生成独立的 `ResourceClaim` 实例，并在 Pod 销毁时自动回收。

```mermaid
flowchart LR
    subgraph ADMIN["平台团队与厂商 DRA 驱动"]
        DC["DeviceClass\n设备类别模板\n（如 gpu.example.com）"]
        RS["ResourceSlice\n上报节点物理设备\n属性 / 显存 / 分区 / 拓扑"]
    end

    subgraph APP["AI 业务工作负载"]
        RCT["ResourceClaimTemplate\n设备申领模板"]
        RC["ResourceClaim\nPod 具体设备申领单\n（CEL 显存与拓扑过滤）"]
        POD["Pod\nspec.resourceClaims 引用"]
    end

    subgraph CP["控制面 kube-scheduler"]
        SCHED["Filter / Score / Reserve\n匹配设备 + 无重叠分区校验\n等待 Binding conditions 就绪"]
    end

    RS -->|"发布节点设备清单"| SCHED
    DC -->|"定义默认约束"| RCT
    RCT -->|"按 Pod 自动实例化"| RC
    POD -->|"声明引用"| RC
    RC -->|"提交设备需求"| SCHED
    SCHED -->|"预留并等待硬件就绪后\n写入 spec.nodeName 绑定"| POD

    style ADMIN fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style APP fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style CP fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
```

> 读图要点：调度器现在不再只查一个整数计数器，而是把 `ResourceClaim` 中的 CEL 选择条件与 `ResourceSlice` 上报的设备属性列表做**精确匹配**；同时在“预留 → 等待驱动就绪 → 正式绑定”三步中消除设备初始化竞态。

| DRA 对象 | 作用域 | 维护方 | 类比概念 | 核心职责 |
| :--- | :---: | :--- | :--- | :--- |
| **`DeviceClass`** | 集群级 | 平台管理员 | `StorageClass` | 定义一类可用设备（驱动范围、默认选择器与约束） |
| **`ResourceSlice`** | 集群级 | 厂商 DRA 驱动 | 物理设备池清单 | 周期上报节点上每台物理设备的属性、显存、拓扑、健康状态与可切分组合 |
| **`ResourceClaim`** | 命名空间级 | 业务方 / 控制器自动生成 | `PVC` | 表达具体申请多少设备、满足哪些 CEL 过滤条件、及分配状态 |
| **`ResourceClaimTemplate`** | 命名空间级 | 业务方 | `volumeClaimTemplates` | 为 Deployment/Job 的每个 Pod 自动派生并随 Pod 销毁回收 `ResourceClaim` |

**`ResourceClaim` 的生命周期与共享模式**：
- **生命周期**：Pod 创建触发申领生成（`pending`）→ `kube-scheduler` 在过滤/打分阶段选中匹配设备并写入分配结果（`allocated`）→ 预留给目标 Pod，若配置了 Binding conditions 则等待驱动回报就绪 → Pod 启动消费设备 → Pod 销毁后自动解除预留并释放设备（`deallocating` → 删除）。
- **单 Pod 多容器共享**：同一个 `ResourceClaim` 名称可以同时写入多个容器（如模型加载 `initContainer` 与推理主容器）的 `resources.claims` 中，无需重复申领设备。
- **跨 Pod 共享**：若多个开发/调试 Pod 需要协作访问同一设备，业务方也可直接创建一个独立 `ResourceClaim` 并被多个 Pod 共同引用（按驱动是否允许共享而定）。

### 24.2.2 K8s v1.34 → v1.38 关键稳定里程碑

DRA 经过多个版本的迭代打磨，在 **Kubernetes v1.38** 中已成为生产可用的 AI 算力底座：

1. **Core DRA（v1.34 GA）**：`resource.k8s.io/v1` API 组及四大核心资源全面转正，结构化参数取代了早期繁琐的外部控制器模式。
2. **DRA Extended Resource 兼容（v1.37 GA）**：支持将传统扩展资源名（如 `example.com/gpu: 1`）映射至指定 `DeviceClass`。存量只写了 `resources.limits` 的老业务无需立刻改写成 `ResourceClaim`，即可平滑复用底层 DRA 驱动。
3. **v1.38 三项重磅特性正式转正（GA）**：
   - **Partitionable devices（可分区设备）**：驱动可将同一张物理 GPU 声明为“1 张整卡 / 2 张半卡 / 4 张四分之一卡”等互斥分区组合（如 NVIDIA MIG 分区）。调度器在分配时会检查底层共享的物理计数器（`sharedCounters`），**严格确保绝不把存在重叠的物理分区同时分给两个 Pod**。
   - **Consumable capacity（可消耗共享容量）**：允许多个 `ResourceClaim` 在不超过物理上限的前提下，按份额（如显存配额、带宽上限）共享同一台物理设备，适合大量轻量推理副本或开发容器高密混部。
   - **Binding conditions（绑定条件）**：当设备选中后仍需时间完成动态初始化（例如重配 MIG 分区、重置显卡状态或建立光纤互联）时，驱动可通过绑定条件告知调度器“先预留、暂缓绑定”。调度器确认硬件真正上报就绪后才将 Pod 绑定至目标节点，避免容器一启动就因驱动未就绪崩溃。

**`Partitionable devices` 防重叠示意**（1 张 80GB 物理卡在 `ResourceSlice` 中同时发布三种互斥视图）：

```text
物理卡 GPU-0（80GB，sharedCounter: mem_units = 4）
  ├── 整卡视图：gpu-0-full        消耗 mem_units = 4  （供 70B 训练独占）
  ├── 半卡视图：gpu-0-half-a/b    各消耗 mem_units = 2（供 14B 推理并行）
  └── 四分之一视图：gpu-0-q1..q4  各消耗 mem_units = 1（供 7B/Notebook 高密混部）

当 Pod-A 已申领 gpu-0-half-a（剩余 mem_units = 2）时：
  • Pod-B 申领整卡 gpu-0-full（需 4）→ 拒绝（counter 不足）
  • Pod-C 申领 gpu-0-half-b（需 2）  → 放行 ✓（物理分区严格互斥，零重叠）
```

!!! warning "生产避坑：升级 Kubernetes v1.38 必须清理已移除的特性门控"
    Kubernetes v1.38 移除了约 30 个早已转正锁定的历史 Feature Gates。如果你的老集群在 `kubelet` 或 `kube-apiserver` 配置中仍显式保留了 `featureGates: { DynamicResourceAllocation: true }`，升级后组件将**拒绝启动**。执行升级前务必先检查各节点配置并剔除已毕业移除的门控项。

### 24.2.3 声明式申请配置示例与 CEL 过滤

以下是一份面向推理服务的精简概念清单（基于 `resource.k8s.io/v1`，需集群已部署对应硬件厂商的 DRA 驱动才会完成真实硬件绑定）：

```yaml
apiVersion: resource.k8s.io/v1
kind: DeviceClass
metadata:
  name: gpu.example.com
spec:
  selectors:
  - cel:
      expression: "device.driver == 'gpu.example.com'"
---
apiVersion: resource.k8s.io/v1
kind: ResourceClaimTemplate
metadata:
  name: gpu-inference-template
  namespace: ai-serving
spec:
  spec:
    devices:
      requests:
      - name: gpu
        deviceClassName: gpu.example.com
        allocationMode: ExactCount
        count: 1
        selectors:
        - cel:
            expression: "device.attributes['gpu.example.com'].memory >= 40"
---
apiVersion: v1
kind: Pod
metadata:
  name: llm-inference
  namespace: ai-serving
spec:
  resourceClaims:
  - name: inference-gpu
    resourceClaimTemplateName: gpu-inference-template
  containers:
  - name: vllm
    image: vllm/vllm-openai:latest
    resources:
      claims:
      - name: inference-gpu
```

!!! abstract "核心认知"
    DRA 的真正威力在于把**“选设备”从临时标签拼接变为强类型契约**：平台团队通过 `DeviceClass` 统一约束驱动与准入范围，业务团队通过 `ResourceClaimTemplate` 中的 CEL 表达式精准声明所需显存、型号或互联能力，且 `spec.resourceClaims` 支持声明同一张卡被 Pod 内多个容器（如模型加载 initContainer 与推理主容器）共享。

### 24.2.4 Device Plugin vs DRA 选型对比与平滑迁移

| 对比维度 | 传统 Device Plugin | DRA（`resource.k8s.io/v1`） |
| :--- | :--- | :--- |
| **硬件属性表达** | 无，仅整数计数 | 完整属性字典 + CEL 表达式精确过滤 |
| **单卡切分/共享** | 需厂商独立插件且调度器盲视 | 原生 Partitionable devices & Consumable capacity |
| **动态初始化保护** | 无（启动期竞态易报错） | 原生 Binding conditions 就绪门控 |
| **生态与迁移成本** | 成熟度高，存量 YAML 零改动 | 需升级 K8s（建议 ≥ v1.34，完整特性 ≥ v1.38）并部署厂商 DRA 驱动 |
| **适用场景** | 整卡独占、小型固定卡池 | 大模型多租户推理池、异构混部、RDMA/NVLink 拓扑敏感训练 |

**平滑迁移策略**：新集群或新增 GPU 节点池可直接启用厂商 DRA 驱动（如 NVIDIA DRA Driver）；存量依赖 `nvidia.com/gpu` 的旧业务清单，可借助 v1.37 GA 的 Extended Resource 映射到 `DeviceClass`，先完成控制面统一纳管，再分批改写为声明式 `ResourceClaimTemplate`：

```yaml
# 在 DeviceClass 中声明兼容扩展资源名（v1.37 GA）
apiVersion: resource.k8s.io/v1
kind: DeviceClass
metadata:
  name: gpu.example.com
spec:
  extendedResourceName: example.com/gpu   # 旧业务继续写 resources.limits["example.com/gpu"] 即可复用 DRA
  selectors:
  - cel:
      expression: "device.driver == 'gpu.example.com'"
```

**`Binding conditions`（绑定条件）如何消除启动期竞态**：
1. 调度器在 `Filter`/`Score` 阶段选中设备并在 `Reserve` 阶段预留，但暂不写入 `Pod.spec.nodeName`；
2. 设备驱动检测到预留事件后，异步执行底层耗时操作（例如动态创建 MIG 分区、重配 NVLink/Fabric 或重置显存）；
3. 硬件完全就绪后，驱动回写设备就绪状态；调度器校验条件满足，立即完成最终 `Bind` 放行 `kubelet` 拉起容器；
4. 若初始化超时或硬件异常，调度器可自动释放预留并重新为 Pod 挑选健康节点，而不是让 Pod 反复陷入 `CrashLoopBackOff`。

---

## 24.3 分布式训练与批处理调度：Gang Scheduling

### 24.3.1 为什么逐个调度会导致多机训练死锁

单卡推理关注“**如何把一张卡用满**”；多机多卡分布式训练关注的是“**如何让 N 个 Pod 同一时刻全部就绪**”。

假设集群共有 8 张空闲 GPU，同时提交了两项 PyTorch DDP / DeepSpeed 训练任务（Job A 需要 6 卡、Job B 需要 6 卡）。若使用默认调度器逐个 Pod 贪心放置：

```mermaid
flowchart TD
    subgraph BAD["默认调度器（逐个 Pod 贪心调度）"]
        A1["Job A：先抢到 4 卡\n（还差 2 卡，等待中）"]
        B1["Job B：同时抢到 4 卡\n（还差 2 卡，等待中）"]
        DEAD(["8 卡 100% 被占满\n双方永久互相等待 → 死锁！"])
        A1 --> DEAD
        B1 --> DEAD
    end

    subgraph GOOD["Gang Scheduling（All-or-Nothing 成组调度）"]
        G1["检查总需求：Job A 需 6 卡"]
        G2{"集群当前是否\n足够 6 卡？"}
        G3["是 → 一次性原子放行\nJob A 全部 6 个 Pod 启动训练"]
        G4["否 → Job B 整组排队\n不提前占用任何一张卡"]
        G1 --> G2
        G2 -- "满足 minMember=6" --> G3
        G2 -- "剩余仅 2 卡" --> G4
    end

    style BAD fill:#FDECEA,stroke:#D94F4F,stroke-width:1.5px
    style DEAD fill:#FDECEA,stroke:#D94F4F
    style GOOD fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style G3 fill:#E8F8E8,stroke:#5BA85B
    style G4 fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：在分布式集合通信（NCCL AllReduce）模型中，只起来一部分 Worker 不仅无法推进训练，还会锁死已分配的显存与节点。**Gang Scheduling 的本质是把“调度原子粒度”从单个 Pod 提升为整组 Pod（`minMember`）**。

### 24.3.2 核心机制：All-or-Nothing 与上游 `PodGroup`

**Gang Scheduling（成组调度）** 的核心规则是 **All-or-Nothing（全有或全无）**：调度器在真正绑定任何一个成员 Pod 之前，先在队列/预留阶段核验集群是否同时具备满足该组最低启动人数（`minMember` / `minCount`）的全部资源：

- **满足条件**：整组放行并批量绑定，所有 Worker 协同启动进入训练；
- **不满足条件**：整组暂留队列等待，**一张卡也不提前锁死**，同时避免高优先级的零散任务反复插队引发“大任务饿死（Starvation）”，通常配合 **Queue（队列）+ Fair-share（公平共享）+ Preemption（整组抢占）** 协同工作。

在 Kubernetes 上游演进中，**Workload-aware Scheduling 与 `PodGroup` API**（v1.37 Beta，v1.38 Job 集成进入 Beta，预计在 v1.40 进一步收敛成熟）正在把“成组调度”逐步标准化进核心调度框架，减少对第三方调度器彻底替换 `default-scheduler` 的依赖。

### 24.3.3 主流方案选型对照（`PodGroup` / Volcano / Kueue）

| 方案 | 架构定位 | 核心强项 | 局限与注意点 | 适用场景 |
| :--- | :--- | :--- | :--- | :--- |
| **原生 `PodGroup`（K8s v1.37+/v1.38 Beta）** | 上游 `kube-scheduler` 内置成组语义 | 零额外重型调度器，直接与 DRA 和核心调度框架协同 | 尚处于 Beta 演进期，多租户队列配额/借用策略不如专用批处理系统完善 | 跟随上游新版本、希望保持集群组件极简的团队 |
| **Volcano（CNCF）** | 专用批处理与 AI 调度器（替代或并行 `default-scheduler`） | 成熟度极高，内置 Gang、DRF 公平调度、Binpack、Task 拓扑感知与多种 AI Job（PyTorch/TF/MPI） | 需单独运维调度器并配置 `schedulerName: volcano`；升级需关注与上游 K8s 兼容矩阵 | 离线训练密集、大规模 HPC/AI 专用计算集群 |
| **Kueue（Kubernetes SIGs）** | **作业级队列管理器**（不替换 `kube-scheduler`） | 原生适配 `Job` / `JobSet` / `RayJob` / `PyTorchJob`；强于多租户配额（`ClusterQueue` / `LocalQueue`）、资源借用与抢占，可配合原生调度器与 Cluster Autoscaler | 主要负责“准入何时放行（Admission）”，细粒度单节点打分/拓扑绑定仍由底层调度器完成 | **多团队共享算力池、混合在线推理与离线训练的平台工程首选** |

> **一句话决策逻辑**：需要**多租户队列管理、配额借用与成本分账**选 **Kueue**（它还可以和 `PodGroup` 或 DRA 无缝协作）；需要**重度 HPC/分布式训练拓扑与自定义调度插件**选 **Volcano**；希望零外部依赖且只需基础成组语义时，密切关注并评估上游 **`PodGroup`** 的 GA 进程。

**深入理解 Kueue 多租户配额与借用模型**：

```mermaid
flowchart LR
    subgraph TEAM["业务团队命名空间"]
        J1["Job / PyTorchJob\n（挂起提交）"]
        LQ["LocalQueue\n团队本地队列"]
    end

    subgraph PLATFORM["平台全局调度治理"]
        CQ1["ClusterQueue: team-a\n名额 8 张 H100\n（可借用闲置配额）"]
        CQ2["ClusterQueue: team-b\n名额 8 张 H100\n（当前空闲）"]
        COHORT["Cohort: gpu-pool\n共享资源池与借用规则"]
        RF["ResourceFlavor\nh100-nvlink 节点标签/污点映射"]
    end

    SCHED["kube-scheduler\n（含 DRA / 拓扑打分）"]

    J1 -->|"提交至"| LQ
    LQ -->|"指向"| CQ1
    CQ1 <-->|"Cohort 配额借用/回收"| COHORT
    CQ2 <--> COHORT
    CQ1 -->|"绑定资源风味"| RF
    CQ1 -->|"配额充足 → 放行\n（unsuspend 整组放行）"| SCHED

    style TEAM fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style PLATFORM fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style COHORT fill:#FFF3E0,stroke:#E08A3C
    style SCHED fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
```

> 读图要点：Kueue 的巧妙之处在于**不接管单节点绑定**——当配额不足时，作业被标记为 `suspended` 静静排队，**完全不创建活跃 Pod、不抢占任何一张 GPU 卡**；一旦 `ClusterQueue` 核验本地配额（或经 `Cohort` 借用他队闲置算力）满足整项作业需求，Kueue 才解除挂起，再交由原生 `kube-scheduler` 结合 DRA 与亲和性完成最终节点落点。

---

## 24.4 AI 推理服务弹性扩缩：队列、显存、TTFT 与 Dynamic Pods

### 24.4.1 为什么 CPU 利用率对 LLM 推理弹性失灵

在第 7 章我们学习了 HPA v2 默认基于 CPU/内存利用率进行水平扩缩。但在大模型推理服务（如 vLLM、SGLang、Triton）上，这套指标几乎完全失灵：

1. **计算瓶颈在 GPU 而非 CPU**：GPU 打满（Compute/Memory Bandwidth 饱和）时，宿主容器的 CPU 利用率可能仍只有 15%–25%，HPA 完全“看不见”服务已经过载。
2. **显存与 KV Cache 决定并发上限**：随着输入上下文变长，显存中的 KV Cache 迅速膨胀并触发排队等待，此时哪怕 GPU 计算核心波动不大，请求延迟已呈指数级飙升。
3. **用户体验由 TTFT 衡量**：对于对话式 AI，业务核心 SLA 不是平均 QPS，而是 **TTFT（Time To First Token，首字延迟）** 和 **TPOT（Time Per Output Token）** 以及推理引擎内部的等待队列长度（`num_requests_waiting`）。
4. **昂贵的空闲成本与冷启动权衡**：夜间零流量时保留多台 GPU 副本浪费巨大，但权重动辄数十 GB 的模型冷启动需要数十秒到数分钟。弹性策略必须同时兼顾 **Scale-to-Zero（缩容到 0）** 省钱能力与防抖动的冷却窗口。

### 24.4.2 KEDA 事件驱动扩缩：从队列积压到 GPU/SLA 指标

**KEDA（Kubernetes Event-driven Autoscaling）** 通过 `ScaledObject` 把外部队列深度与 Prometheus 指标转化为 HPA 可消费的弹性信号，并补齐了原生 HPA 无法 `minReplicaCount: 0` 的短板。下面是一份将推理队列与 SLA 结合的生产概念配置（基于 Prometheus Scaler 监听 vLLM 导出指标，实验环境可使用 Redis 队列模拟同构流程）：

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: llm-inference-scaler
  namespace: ai-serving
spec:
  scaleTargetRef:
    name: vllm-qwen-deployment
  minReplicaCount: 0          # 无请求时缩容至 0，节省昂贵 GPU 费用（对低频/离线推理友好）
  maxReplicaCount: 8
  pollingInterval: 10         # 每 10 秒拉取一次指标
  cooldownPeriod: 300         # 流量归零后冷却 300 秒再缩容，避免频繁冷启动加载模型权重
  triggers:
  - type: prometheus
    metadata:
      serverAddress: http://prometheus-operated.monitoring.svc:9090
      query: sum(vllm:num_requests_waiting{service="vllm-qwen"})
      threshold: "5"          # 等待队列长度 > 5 即触发扩容
  - type: prometheus
    metadata:
      serverAddress: http://prometheus-operated.monitoring.svc:9090
      query: histogram_quantile(0.95, sum(rate(vllm:time_to_first_token_seconds_bucket[1m])) by (le))
      threshold: "1.5"        # P95 首字延迟超过 1.5s 主动扩容兜底
```

**端到端弹性联动要点**：
- **核心指标分层**：异步批处理推理（如文档摘要、向量化）优先看**消息队列深度**（Redis/Kafka/SQS）；在线流式对话优先看**等待请求数 + KV Cache 利用率 + P95 TTFT**；
- **配合节点层弹性**：当 KEDA 将推理副本从 2 扩到 6、多出的 4 个 Pod 因 GPU 不足卡在 `Pending` 时，必须配合节点级弹性组件（如 **Cluster Autoscaler** 或 **Karpenter**）自动拉起新的 GPU 实例（同时利用节点镜像预热/模型权重共享缓存缩短冷启动）。
- **缩容防抖**：将 `cooldownPeriod` 设置得明显高于模型冷启动时间，并在多副本高峰场景下配合第 6 章的 `PodDisruptionBudget` 与第 4 章的 `terminationGracePeriodSeconds`，保证正在吐字（Streaming）的请求不会中途断开。

| 扩缩信号 | 反映的瓶颈本质 | 优势 | 局限与建议搭配 |
| :--- | :--- | :--- | :--- |
| **CPU / 内存利用率** | 宿主进程通用算力 | 零额外采集组件 | **对 GPU 推理严重失真**，仅作辅助健康参考 |
| **等待队列深度（`num_requests_waiting`）** | 并发积压趋势 | 响应最快，天然支持 **Scale-to-Zero** | 需结合模型单卡吞吐标定阈值 `threshold` |
| **GPU 显存 / KV Cache 使用率** | 并发上下文容量水位 | 能提前预警 OOM 与排队雪崩 | 接近满载时再扩已略晚，建议设为 70%–80% 预警线 |
| **P95 TTFT（首字延迟）** | 终端用户真实体感 SLA | 直接对齐业务指标 | 受输入长度波动影响较大，宜与队列深度**双触发器并存** |

**大模型冷启动缓解工程清单**（配合 KEDA 弹性扩容使用）：
1. **权重与容器镜像解耦**：避免把数十 GB 模型权重直接打进业务镜像；优先挂载高速本地 NVMe 缓存、只读对象存储加速挂载或集群内统一分布式缓存。
2. **节点镜像预热**：借助 DaemonSet 或云厂商镜像流式拉取（Lazy Pulling）降低节点扩容后的镜像下载耗时。
3. **优雅缩容保护长连接**：推理服务常采用 SSE 流式返回，设置充足的 `terminationGracePeriodSeconds` 与 `preStop` 摘流等待，避免缩容瞬间截断用户输出。

### 24.4.3 面向未来的 Dynamic Pods 演进趋势

传统水平扩缩（HPA / KEDA）通常伴随着**完整 Pod 销毁与重建**，而在大模型场景下，每次扩缩都可能重新分配 DRA 显卡、重新拉取镜像和重新加载模型权重，耗时高昂。上游社区（如 `ROADMAP-v4.0` 中追踪的 v1.39/v1.40 方向）正在探索两个紧密互补的演进方向：

- **原地弹性（In-Place Resize）与工作负载感知**：第 7 章已介绍的 In-Place Pod Vertical Scaling（v1.38 GA）让 CPU/内存无需重启容器即可调整；未来结合 DRA **Consumable capacity**，同一节点上的推理实例有望更细粒度地动态伸缩显存/算力配额。
- **Dynamic Pods（动态 Pod 与快照恢复演进）**：探索通过运行态微调、更快的 Pod 级弹性生命周期管理（配合容器快照恢复与统一 `PodGroup` 调度语义），在不触发沉重冷启动的前提下动态增减任务副本或热替换故障 Worker——这仍是社区前沿演进方向，生产落地前需持续关注对应 KEP 的 Beta/GA 状态。

---

## 24.5 真实生产避坑微案例

!!! failure "真实生产排障微案例 1：多租户推理池 GPU 碎片化与整卡浪费"
    **现象**：某企业 AI 平台拥有 16 张 80GB H100（2 台 8 卡节点），业务反馈新提交的 4 个 7B 轻量推理服务一直 `Pending` 报错 `Insufficient nvidia.com/gpu`，但监控面板显示整座集群的 GPU 显存总利用率还不到 **35%**。
    **排查**：逐 Pod 核对发现，之前 16 个开发/小模型测试 Pod 均通过传统 Device Plugin 申请了 `nvidia.com/gpu: 1`（整卡），每个 Pod 实际只占 10–18GB 显存，却把全部 16 张物理卡的整数配额占光。
    **根因**：纯整数扩展资源模型无法在调度层切分和共享显存容量，产生典型的“**配额已满、算力闲置**”碎片化浪费。
    **修复**：① 短期采用静态 MIG 切分 + 节点池分级标签隔离“开发小卡池”与“生产整卡池”；② 中长期迁移至 **Kubernetes v1.38 + DRA（Partitionable devices / Consumable capacity）**，用 CEL 精确按显存档位申领设备，把整体显存利用率提升至 70% 以上。

!!! failure "真实生产排障微案例 2：多机训练部分调度引发全集群 GPU 死锁"
    **现象**：晚间批处理高峰期，值班工程师发现 2 台 8 卡 GPU 节点显示 `16/16` 卡全部分配，但告警中心连续 2 小时提示两项分布式训练任务 `progress = 0`（无任何 Loss 输出）。
    **排查**：查看两项任务的 Pod 列表：`train-job-a` 有 8 个 Pod（其中 5 个 `Running`、3 个 `Pending`），`train-job-b` 同样有 8 个 Pod（其中 3 个 `Running`、5 个 `Pending`）。进入运行中的容器查看 NCCL 日志，发现均卡在等待其余 rank 建立通信连接（Timeout）。
    **根因**：两项任务同时提交给默认 `kube-scheduler`，缺少 **Gang Scheduling** 约束。调度器按单 Pod 维度贪心放置，导致双方各自锁住部分卡、互相卡死。
    **修复**：先手工暂停 `train-job-b` 释放 3 张卡让 `train-job-a` 先跑通；随后引入 **Kueue / Volcano** 并配置队列级 `minMember` 成组准入策略，确保“凑不齐整组卡数前，一张卡也不提前占用”。

!!! failure "真实生产排障微案例 3：升级 v1.38 后 GPU 节点 kubelet 拒绝启动"
    **现象**：平台将 Kubernetes 从 v1.37 滚动升级到 v1.38 时，预置 GPU 节点池的 `kubelet` 启动即崩溃退出，节点持续 `NotReady`。
    **排查**：执行 `journalctl -u kubelet -n 50` 看到核心报错：`unknown feature gate: DynamicResourceAllocation`。
    **根因**：该 GPU 节点模板是在 v1.32 时期制作的，配置里残留了手动开启的 `featureGates: { DynamicResourceAllocation: true }`。DRA 核心转正并在 **v1.38** 移除了该历史门控，显式声明未知门控会直接阻断启动。
    **修复**：更新节点启动模板与 `/var/lib/kubelet/config.yaml`，移除已转正清理的 `DynamicResourceAllocation` 门控并重启 `kubelet`，同时把 `kube-apiserver`、`kube-scheduler`、`kubelet` 的门控清理纳入升级前 CheckList。

**AI 算力调度高频排障速查**：

| 故障现象 / 报错关键字 | 首选排查命令 | 典型根因与处置方向 |
| :--- | :--- | :--- |
| `cannot allocate all claims` | `kubectl get resourceslices` + `kubectl describe resourceclaim` | 节点无 DRA 驱动上报、驱动版本不匹配，或 CEL 显存/属性条件过严 |
| `Insufficient nvidia.com/gpu` 但显存利用率低 | `kubectl describe nodes` + 统计单 Pod 申请量 | 传统整卡分配造成碎片化 → 分级节点池或迁移 DRA 切卡 |
| 训练作业 `Running` 部分 Pod 但 Loss 为 0 | `kubectl get pods` + 查看 NCCL Rank 日志 | 缺少 Gang Scheduling 造成部分占卡死锁 → 引入 Kueue/Volcano |
| `unknown feature gate: DynamicResourceAllocation` | `journalctl -u kubelet -n 50` | 升级 v1.38 后节点配置残留已移除门控 → 清理配置并重启组件 |
| KEDA `ScaledObject` 的 `READY=True` 但始终 `ACTIVE=False` | `kubectl describe scaledobject` + `kubectl get externalmetrics` | 指标查询地址/队列名拼写错误，或指标值未超过 `threshold` |

---

## 24.6 实验演练指引

本章机制对应可选实验手册 [实验 24“云原生 AI 算力与异构调度（可选·进阶）”](../manual/24-ai-dra-optional.md)（共 2 个 Lab，**整章均为可选·进阶**，无需物理 GPU 即可在 3 节点课程集群上理解核心对象与扩缩链路）：

- **Lab 1 DRA 对象模型与无卡环境模拟演练（可选·进阶）**：检查集群 `resource.k8s.io/v1` API 与字段结构，创建 `DeviceClass` 和含 CEL 过滤表达式的 `ResourceClaimTemplate`，观察 Pod 引用后在无卡环境下的控制面调度等待行为（并对照真实 NVIDIA DRA Driver 接入步骤）。
- **Lab 2 面向 AI 推理队列的事件驱动扩缩演练（KEDA）（可选·进阶）**：基于 Redis 队列深度与 `minReplicaCount: 0`（Scale-to-Zero）验证推理请求积压时 `0 → N` 自动扩容与空闲回收，并对照生产级 Prometheus（队列 / TTFT）触发器配置。

> 学习建议：若你的目标仅是快速备考 CKA / CKAD / CKS 认证，可先跳过本实验直奔第 25–26 章冲刺指南；若正在规划企业 AI / 大模型算力平台，建议完整跟做这两个 Lab 并结合 Kueue 官方文档做多租户队列验证。

---

## 本章小结

- **为什么升级传统方案**：Device Plugin 纯整数模型在多租户 AI 场景暴露整卡浪费、拓扑盲区与逐 Pod 调度死锁三大硬伤。
- **DRA（`resource.k8s.io/v1`）**：通过 `DeviceClass`（类别模板）、`ResourceSlice`（节点设备清单）、`ResourceClaim`/`ResourceClaimTemplate`（CEL 结构化申领）实现精确调度；v1.38 实现 **Partitionable devices**、**Consumable capacity** 与 **Binding conditions** 三项 GA（注意清理已移除的旧 Feature Gates）。
- **Gang Scheduling**：通过 All-or-Nothing 原子放行彻底根治分布式训练部分占卡死锁；上游 `PodGroup` 持续演进，企业现阶段常在 **Kueue**（多租户队列配额）与 **Volcano**（重型批处理/HPC 调度）间选型。
- **AI 推理弹性**：CPU 失灵，改用 **KEDA** 基于队列长度、GPU 显存/KV Cache 与 TTFT 实现事件驱动扩缩（含 `minReplicaCount: 0` 与合理 `cooldownPeriod`），并关注 **Dynamic Pods** 等降低冷启动开销的前沿趋势。

**课程衔接**：本章是选修进阶专题；返回考证主线可前往 [第 25 章《CKA & CKAD 双证考试指南与高频速查》](ch25-cka-ckad-exam-guide.md) 或规划 CKS 安全进阶路线。

## 思考题

1. 对比第 11 章的持久化存储模型，`DeviceClass`、`ResourceSlice`、`ResourceClaim`、`ResourceClaimTemplate` 各自扮演什么角色？

    ??? success "查看参考答案"
        `DeviceClass` 类比 `StorageClass`（平台定义的设备类别与默认约束）；`ResourceSlice` 相当于厂商驱动上报到集群的节点硬件清单（描述每张物理设备的显存、型号、拓扑与可切分方案）；`ResourceClaim` 类比 `PVC`（某个 Pod 对具体硬件能力与 CEL 过滤条件的申领单）；`ResourceClaimTemplate` 类比 `StatefulSet` 的 `volumeClaimTemplates`（控制器按模板为每个 Pod 自动实例化并回收独立的 `ResourceClaim`）（§24.2.1）。

2. 简述 Kubernetes v1.38 中 DRA 正式转正的三项关键能力分别解决了什么痛点？

    ??? success "查看参考答案"
        ① **Partitionable devices（可分区设备）**：将一张物理 GPU 声明为互斥分区组合（如整卡 / 半卡 / 四分之一卡），调度器保证绝不把重叠物理分区同时分给两个 Pod，解决整卡浪费；② **Consumable capacity（可消耗共享容量）**：允许多个申领按显存/带宽份额共享同一设备，提升轻量推理混部密度；③ **Binding conditions（绑定条件）**：匹配设备后等待厂商驱动完成动态切分/初始化并上报就绪再正式绑定 Pod，消除启动期竞态失败（§24.2.2）。

3. 同样是“缓解分布式训练资源争夺”，Kueue 和 Volcano 的核心架构差异是什么？什么场景选 Kueue？

    ??? success "查看参考答案"
        **Volcano** 是独立的批处理调度器（通常替代或并行于 `default-scheduler`，通过 `schedulerName: volcano` 接管 Pod），内置 Gang、DRF 与深度 HPC 拓扑插件；**Kueue** 是**作业级队列管理器**（不替换 `kube-scheduler`），负责多租户配额（`ClusterQueue`/`LocalQueue`）、资源借用与作业准入时机仲裁，底层单节点打分仍交回 `kube-scheduler`（§24.3.3）。**多团队共享算力池、混合在线服务与离线训练且希望保留原生调度器**时优先选 Kueue。

4. 为什么大模型在线推理服务不宜只用原生 CPU HPA 做扩缩？若引入 KEDA 并启用 `minReplicaCount: 0`，必须重点权衡什么风险？

    ??? success "查看参考答案"
        因为 LLM 推理瓶颈在 **GPU 算力与显存/KV Cache**，过载时 CPU 利用率可能依然很低，且原生 HPA 无法直接连接等待队列或 TTFT 指标，也不支持缩容到 0（§24.4.1）。启用 KEDA `minReplicaCount: 0` 可在零流量期显著省钱，但必须权衡**大模型数十 GB 权重冷启动耗时**与频繁扩缩抖动风险：需将 `cooldownPeriod` 设得明显高于冷启动时长，配合权重共享缓存/镜像预热及 `terminationGracePeriodSeconds` 保护流式响应不被强杀（§24.4.2）。
