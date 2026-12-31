# 第 11 章 持久化存储与 CSI

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（CSI v1 · Snapshot v1）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2h + 实验 3h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch04-pod-and-containers/">第 4 章</a> · <a href="../ch05-workload-controllers/">第 5 章</a> · <a href="../ch09-internal-networking-service-dns/">第 9 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/11-storage/">实验 11 持久化存储</a>（Lab 1–7，核心 Lab 1–4）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 4 存储（10%） / CKAD 域 4（25% · 含 PVC）</span></div>
</div>

> 本章系统回答“有状态应用的数据放在哪里、如何跨 Pod 生命周期持久化、如何在大规模集群里自动交付与安全扩容”。配套 [实验 11“持久化存储”](../manual/11-storage.md)（4 个 Lab：卷基础 / hostPath 应用 / PV 静态绑定 / StorageClass 动态交付——**本课程坚持 `local-path` 在实验 11 Lab 4 才安装**，先学透静态绑定再体会动态供应）。全章基于 **Kubernetes v1.38**。

## 学习目标

学完本章，你应该能够：

1. 解释容器存储的根本痛点（可写层临时性）与 Pod 级卷（`emptyDir` / `hostPath` / 配置卷）的适用边界
2. 说清 PV/PVC 两层解耦设计的价值，准确区分四大访问模式（`RWO` / `ROX` / `RWX` / `RWOP`）与回收策略
3. 借助状态图与时序图走查 PV/PVC 完整生命周期，准确辨析静态绑定与 StorageClass 动态供应
4. 深入解释 `WaitForFirstConsumer` 与 `Immediate` 绑定模式的差异，说明为什么节点本地存储必须延迟绑定
5. 掌握 **CSI（Container Storage Interface）** 控制面/节点面插件架构、**VolumeSnapshot** 快照与恢复流程及 **PVC 在线扩容**机制
6. 独立避开 StatefulSet `volumeClaimTemplates` 扩容报错与 `RWO` 多节点挂载冲突等生产高频陷阱
7. 为不同形态的有状态业务做出严谨的存储选型决策（本地盘 / NFS / 云盘 / Rook-Ceph 分布式存储）

---

## 11.1 存储问题全景

### 11.1.1 容器文件系统为什么“靠不住”

第 1 章讲过容器镜像的 UnionFS 分层结构：底层镜像是只读的，容器运行时的所有文件写入都发生在最顶层的**可写层（Container Layer）**。这种设计对无状态 Web 服务极其轻便，但对数据库和文件上传业务却是致命的：

- **Pod 删除或重建**：可写层随容器实例一并销毁，业务写入的数据**全部丢失**
- **Pod 跨节点漂移**：即使数据落在宿主机普通目录，Pod 被调度到另一台节点后也**无法访问原节点磁盘**
- **容器内进程共享困难**：主容器与日志采集 Sidecar 默认拥有各自独立的挂载命名空间，无法直接互读文件

因此，凡是需要留存数据的应用（MySQL、PostgreSQL、Redis AOF、Kafka、WordPress 上传目录等），都必须把数据目录显式挂载到独立于容器可写层的存储卷上。

### 11.1.2 三个核心诉求与三层抽象

Kubernetes 通过**逐层抽象**回应生产环境的三大存储诉求：

1. **共享（Sharing）**：同一 Pod 内多个容器协同读写同一份文件（如 Sidecar 实时收集主容器日志）→ **Pod 级 Volume**
2. **持久化与解耦（Persistence & Decoupling）**：数据跨越 Pod 生命周期存活，且应用清单不硬编码底层存储细节（盘在哪、是 NFS 还是云盘）→ **PV + PVC**
3. **自动化交付（Dynamic Provisioning）**：无需管理员逐个手工预建 PV，应用按需声明即自动创建底层存储 → **StorageClass + CSI**

!!! abstract "核心认知"
    Kubernetes 存储体系的演进脉络是：**Volume（单机挂载抽象） → PV/PVC（集群级供需解耦） → StorageClass + CSI（云原生自动化与生态标准）**。每一层都在屏蔽下一层的复杂性。

---

## 11.2 卷（Volume）：Pod 内的存储抽象

**Volume（卷）** 是声明在 Pod 模板（`spec.volumes`）中、再由容器通过 `volumeMounts` 挂载进内部路径的存储对象，其生命周期与 **Pod** 绑定。常用内置卷类型如下：

### 11.2.1 `emptyDir`：Pod 内的临时共享盘

- **生命周期**：Pod 调度到节点时创建为一个空目录（支持 `medium: Memory` 挂载为 tmpfs 内存盘，但占用容器内存配额）。**同一 Pod 内某容器崩溃重启时数据不丢；一旦整个 Pod 被删除或驱逐，目录彻底清空**。
- **典型用途**：主容器与 Sidecar 共享临时文件或日志、只读根文件系统（`readOnlyRootFilesystem: true`）下的 `/tmp` 写入目录、本地缓存加速。
- **容量保护**：建议设置 `sizeLimit`（例如 `500Mi`），防止失控写入打爆节点本地磁盘引发 `DiskPressure` 驱逐。

### 11.2.2 `hostPath`：宿主机目录直挂（单节点绑定）

- **生命周期**：直接把宿主机上的文件或目录（如 `/var/log` 或 `/data/mysql`）挂载进容器。Pod 删除后宿主机上的数据依然存在，但**数据被死死绑定在该台节点上**——一旦 Pod 漂移到其他节点，面对的就是另一个空目录或旧数据。
- **安全风险**：`hostPath` 可逃逸容器文件系统边界，在生产 Pod Security Admission（PSA）`baseline` 与 `restricted` 级别中均被**默认禁止**（第 13 章详解）。
- **典型用途**：单节点实验演示、必须读取宿主机信息的系统级 DaemonSet（如 `kube-proxy`、日志采集 Agent Fluent Bit / Promtail）。

### 11.2.3 配置卷（`configMap` / `secret` / `downwardAPI` / `projected`）

第 8 章已详述：将配置项、密钥或 Pod 元数据以只读文件形式挂载进容器；第 12 章的 ServiceAccount Bound Token 同样通过 `projected` 卷注入。它们的本质都是由 `kubelet` 在节点本地维护的特殊临时卷。

!!! warning "生产避坑：Volume 仍是“单机思维”"
    `emptyDir` 与 `hostPath` 都无法让数据“跟着 Pod 跨节点迁移”。在多节点生产集群中，业务应用几乎从不直接写 `hostPath`，而是统一通过 **PVC** 申请集群级持久化存储。

---

## 11.3 PV 与 PVC：存储供需解耦 ⭐

### 11.3.1 为什么需要两层对象

如果让每个开发团队在 Deployment YAML 中直接填存储路径或云盘 ID，会带来两大灾难：① **强耦合**——从开发环境的本地盘迁移到生产环境的 AWS EBS 或阿里云 ESSD 时，必须重写所有应用清单；② **失控**——运维团队无法统一管控存储容量配额、回收策略与底层盘池。

Kubernetes 采用与 RBAC 相同的“供需解耦”思想，把存储拆成集群级与命名空间级两个对象：

- **PV（PersistentVolume，持久卷）——集群级资源**：“运维提供的货架”。由管理员手工创建，或由 StorageClass 动态自动生成；完整描述底层实现（NFS、iSCSI、云盘 CSI、local）、总容量、访问模式与回收策略。
- **PVC（PersistentVolumeClaim，持久卷声明）——命名空间级资源**：“应用提交的需求单”。由业务团队声明“我要多大空间、什么访问模式、哪个存储类”；应用 Pod 只通过 `persistentVolumeClaim.claimName` 引用 PVC，对底层盘类型完全无感。

### 11.3.2 PV 清单与四大访问模式、回收策略

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: mysqldata-pv
spec:
  capacity:
    storage: 5Gi
  volumeMode: Filesystem                   # 默认 Filesystem；也可选 Block（裸块设备）
  accessModes:
  - ReadWriteOnce                          # 单节点读写
  persistentVolumeReclaimPolicy: Retain    # 回收策略：保留数据
  storageClassName: ""                     # 显式设空字符串，仅参与静态绑定
  hostPath:                                # 底层实现（生产中多为 nfs 或 csi 字段）
    path: /data/mysql
    type: DirectoryOrCreate
```

**访问模式（Access Modes）速查**——这是**底层存储硬件/协议的能力约束**，而非权限开关：

| 模式 | 缩写 | 语义与约束 | 典型底层存储 |
| :--- | :---: | :--- | :--- |
| `ReadWriteOnce` | **RWO** | 允许被**单个节点**以读写模式挂载（同一节点上的多个 Pod 可同时挂载） | 云盘（EBS/ESSD）、`local-path`、`hostPath` |
| `ReadOnlyMany` | **ROX** | 允许被**多个节点**以只读模式同时挂载 | NFS、CephFS、只读快照云盘 |
| `ReadWriteMany` | **RWX** | 允许被**多个节点**以读写模式同时挂载 | NFS、CephFS、Azure Files、EFS |
| `ReadWriteOncePod` | **RWOP** | **v1.29+ GA**：严格限制全集群仅**单个 Pod**可读写挂载（CSI 专属） | 支持 CSI 的云盘/块存储（防同节点多副本争写数据库） |

> **说明**：`RWOP` 是为数据库等单实例强独占场景设计的安全护栏——普通 `RWO` 允许同节点两个 Pod 同时挂同一块盘写数据（可能导致文件损坏），而 `RWOP` 在调度与挂载阶段就严禁第二个 Pod 接入。

**回收策略（Reclaim Policy）速查**——决定 PVC 被删除后 PV 与底层数据的命运：

| 策略 | 行为 | 适用场景 |
| :--- | :--- | :--- |
| **`Retain`（保留）** | PVC 删除后 PV 变为 `Released`，底层盘与数据**原样保留**；需管理员核查并手动清理 `spec.claimRef` 后才可复用或销毁 | **核心数据库与生产重要数据首选**（防止误删 `kubectl delete pvc` 酿成事故） |
| **`Delete`（删除）** | PVC 删除后，控制器自动删除 PV 并调用存储插件**物理销毁底层盘或目录** | 动态供应的临时数据、可重建缓存、无状态 CI 工作空间 |
| `Recycle`（已废弃） | 旧版执行 `rm -rf /volume/*` 后重置为 `Available` | 已淘汰，生产禁用，应由动态供应替代 |

### 11.3.3 PVC 清单与静态绑定匹配规则

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: mysqldata
  namespace: default
spec:
  accessModes:
  - ReadWriteOnce
  storageClassName: ""          # 禁用默认 StorageClass 动态供应，强制匹配手工 PV
  resources:
    requests:
      storage: 5Gi
```

静态绑定时，控制面按照**一对一独占**原则匹配可用 PV，必须同时满足四项条件：

1. **PV 状态**：必须处于 `Available`
2. **存储类一致**：`PV.spec.storageClassName` 与 `PVC.spec.storageClassName` 完全相等（含同为空字符串 `""`）
3. **访问模式兼容**：PV 声明的 `accessModes` 必须覆盖 PVC 请求的模式
4. **容量满足**：`PV.capacity.storage >= PVC.requests.storage`（在所有合格 PV 中优选容量最接近者，避免浪费）

!!! warning "生产避坑：不写 `storageClassName` vs 写成 `\"\"`"
    这是实验 11 Lab 3 最经典的实测坑：**当集群存在默认 StorageClass 时**，PVC 若**省略** `storageClassName` 字段，准入控制器会自动填入默认存储类名称并触发**动态供应**，根本不会去绑定管理员手工创建的 PV！若想强制走静态绑定，**必须显式写上 `storageClassName: ""`**（空字符串）。

### 11.3.4 生命周期状态机

```mermaid
stateDiagram-v2
    direction LR
    state "PV 状态流转" as PV {
        [*] --> Available : 管理员创建 / 动态供应
        Available --> Bound : 与 PVC 一对一绑定
        Bound --> Released : 绑定它的 PVC 被删除
        Released --> Available : Retain 策略下人工清理 claimRef
        Released --> Deleted : Delete 策略自动销毁底层盘
        Deleted --> [*]
    }

    state "PVC 状态流转" as PVC {
        [*] --> Pending : 应用提交 PVC
        Pending --> PVCBound : 找到匹配 PV / 触发动态创建
        PVCBound --> Terminating : 删 PVC（若 Pod 仍在挂载则受保护）
        Terminating --> [*]
    }
```

> 读图要点：PV 与 PVC 存在**存储保护机制（Storage Object in Use Protection）**——当仍有 Pod 在挂载该 PVC 时，执行 `kubectl delete pvc` 会使 PVC 卡在 `Terminating` 状态而不会立即删除数据，直到引用它的所有 Pod 终止后才真正进入回收流程。

!!! info "排障关联：PVC 一直处于 `Pending`"
    第一时间执行 `kubectl describe pvc <name>` 查看底部 `Events`：常见提示包括 `no persistent volumes available for this claim and no storage class is set`（静态无匹配 PV）或 `waiting for first consumer to be created before binding`（注意：如果是 `WaitForFirstConsumer`，**没有 Pod 引用时 PVC 处于 Pending 属于完全正常现象！**）。若看到容量/模式不符，逐项核对上述四项匹配条件。

### 11.3.5 静态绑定 vs 动态供应

| 维度 | 静态绑定（Static） | 动态供应（Dynamic） |
| :--- | :--- | :--- |
| 谁创建 PV | 管理员预先手工创建 | `StorageClass` 指定的 Provisioner 自动创建 |
| 容量灵活性 | 固定死板（易浪费或不够匹配） | 按 PVC 请求精确创建（如要 `8Gi` 就建 `8Gi`） |
| 运维成本 | 高，每新增服务都要提工单建盘 | 极低，声明 `storageClassName` 即用 |
| 典型场景 | 存量 SAN/NFS 目录管控、严格审计 | 云原生微服务、StatefulSet 自动扩缩容、公有云环境 |

---

## 11.4 StorageClass、动态供应与高级能力 ⭐

### 11.4.1 StorageClass 核心字段

**StorageClass（存储类）** 本质上是“动态生产 PV 的配方模板”，它定义了由谁来建盘、建什么规格的盘、什么时候绑、删了怎么办：

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: local-path
  annotations:
    storageclass.kubernetes.io/is-default-class: "true"   # 设为集群默认存储类
provisioner: rancher.io/local-path                        # 供应商插件（生产多为 CSI 驱动名）
volumeBindingMode: WaitForFirstConsumer                   # 绑定时机：等首个 Pod 调度后再绑定
reclaimPolicy: Delete                                     # 动态创建 PV 的默认回收策略
allowVolumeExpansion: true                                # 是否允许 PVC 在线扩容
```

> **教学顺序说明（本课程设计）**：StorageClass 是“先懂原理、再动手安装”的典型——**本课程坚持在实验 11 Lab 4 才安装 `local-path-provisioner`**（安装阶段第 3 章 §3.8 验收清单将其列为延迟项）。先做完 Lab 3 的手工静态绑定，再在 Lab 4 亲眼看到 `local-path` 自动建 PV 和目录，体会最深刻。

### 11.4.2 绑定模式：`Immediate` vs `WaitForFirstConsumer`

这是多节点集群与多可用区（AZ）公有云上**极易踩坑的关键参数**：

- **`Immediate`（立即绑定）**：PVC 创建的瞬间就立即创建并绑定 PV。问题在于——**此时调度器还没决定 Pod 要落到哪台节点或哪个可用区**！例如云盘被建在 `az-a`，而 Pod 因 GPU 资源只在 `az-b` 可用，结果 Pod 永久卡死在 `Pending`（`volume node affinity conflict`）。
- **`WaitForFirstConsumer`（延迟绑定）**：PVC 创建后暂时保持 `Pending`，**直到第一个使用它的 Pod 进入调度阶段**。调度器综合考虑 Pod 的 CPU/内存、`nodeAffinity`、反亲和性等约束选出最佳节点（如 `node2` / `az-b`）后，再通知 Provisioner 精准在该节点或可用区创建 PV 并绑定。

```mermaid
sequenceDiagram
    actor Dev as 应用/用户
    participant API as API Server
    participant SC as StorageClass\n(WaitForFirstConsumer)
    participant Sched as kube-scheduler
    participant Prov as Provisioner\n(local-path / CSI)
    participant KL as kubelet (node2)

    Dev->>API: 1. 创建 PVC（storageClassName: local-path）
    API->>API: 保持 Pending（暂不建 PV）
    Dev->>API: 2. 创建挂载该 PVC 的 Pod
    API->>Sched: 监听到未调度 Pod
    Sched->>Sched: 综合评估资源/亲和/拓扑\n选定最优节点 node2
    Sched->>API: 3. 给 PVC 写入 selected-node: node2 注解
    API->>Prov: 触发动态供应
    Prov->>Prov: 在 node2 本地（或对应可用区）\n创建真实存储卷与 PV
    Prov->>API: 创建带 nodeAffinity 的 PV 并绑定 PVC
    API-->>Sched: PVC 状态变为 Bound
    Sched->>API: 4. 正式将 Pod 绑定到 node2
    API->>KL: 通知拉起 Pod 并挂载存储卷
```

> 读图要点：**`WaitForFirstConsumer` 把“选存储位置”的控制权交给调度器**。不仅 `local-path` 这类单节点本地盘必须使用 `WaitForFirstConsumer`，生产公有云多可用区云盘（AWS EBS、GCP PD、阿里云 ESSD）同样强烈建议将其设为默认绑定模式。

### 11.4.3 CSI（Container Storage Interface）插件架构

早期 Kubernetes 把 NFS、Ceph、AWS EBS 的驱动代码全塞进核心源码树（in-tree），导致每次存储驱动修 bug 都要发版整个 Kubernetes。如今 **CSI** 已彻底取代 in-tree 驱动（类似 CRI 之于容器运行时、CNI 之于网络），通过标准的 **gRPC 接口 + sidecar 容器解耦**，任何存储厂商只需独立打包 CSI 插件即可接入集群：

```mermaid
flowchart TB
    subgraph CP["控制面 / CSI Controller（通常为 Deployment）"]
        EP["external-provisioner\n创建/删除卷"]
        EA["external-attacher\n挂载/卸载云盘到节点"]
        ER["external-resizer\n底层卷扩容"]
        ES["external-snapshotter\n创建/恢复快照"]
        CD1["CSI Driver 控制器插件"]
        EP & EA & ER & ES <-->|"gRPC\n(Unix Socket)"| CD1
    end

    subgraph NODE["每个工作节点 / CSI Node（DaemonSet）"]
        KL["kubelet"]
        REG["node-driver-registrar\n向 kubelet 注册驱动"]
        CD2["CSI Driver 节点插件\n格式化/mount/本地扩容"]
        KL <-->|"CSI gRPC\n(csi.sock)"| CD2
        REG --> KL
    end

    API["kube-apiserver"]
    ST[("外部存储后端\n云盘 / Ceph / NFS")]

    EP & EA & ER & ES <-->|"Watch / Update"| API
    CD1 -->|"调用厂商 OpenAPI"| ST
    CD2 -->|"挂载设备到 Pod 目录"| ST

    style CP fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style NODE fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style API fill:#FFF3E0,stroke:#E08A3C
    style ST fill:#F5F5F5,stroke:#666666
```

> 读图要点：CSI 将存储动作彻底拆分为两半——**控制器侧**通过 Watch API Server 调用厂商 API 完成“造盘、绑机、扩盘、快照”；**节点侧**通过 DaemonSet 与 `kubelet` 经 Unix Socket 协作，完成“分区格式化、文件系统 resize 与 bind mount 到容器”。

### 11.4.4 PVC 在线扩容（Volume Expansion）

生产业务数据持续增长，磁盘打满是高频事故。Kubernetes 提供**两阶段在线扩容机制**（前提：StorageClass 显式开启 `allowVolumeExpansion: true`，且底层 CSI 驱动支持 `EXPAND_VOLUME`）：

1. **控制面阶段（Controller Expand）**：用户将 PVC 的 `spec.resources.requests.storage` 调大（如 `5Gi` → `10Gi`）。`external-resizer` 监听到变更，调用存储后端 API 将底层块设备/云盘扩至 `10Gi`。完成后，PVC `status.conditions` 会出现 `FileSystemResizePending`。
2. **节点面阶段（Node FileSystem Resize）**：目标节点上的 `kubelet` 检测到 `FileSystemResizePending`，自动调用 CSI Node 插件在线执行 `resize2fs` / `xfs_growfs` 扩展操作系统文件系统（绝大多数现代云盘支持 Pod **无需重启、业务零中断**；少数老存储插件仍需重建 Pod 后触发）。

```bash
# 第一步：调大 PVC 容量请求（只能扩，不能缩！）
kubectl patch pvc mysqldata -p '{"spec":{"resources":{"requests":{"storage":"10Gi"}}}}'

# 第二步：观察条件变化（等待 FileSystemResizePending 消失且 capacity 变为 10Gi）
kubectl get pvc mysqldata -w
```

!!! warning "重要边界：PVC 只能扩容、严禁缩容"
    Kubernetes 原生**不支持缩小 PVC 容量**（缩减块设备极易破坏文件系统索引导致静默丢数据）。如果误把 `5Gi` 改成了 `500Gi`，唯一安全回退路径是新建小容量 PVC，将业务数据同步过去后再切换挂载。此外，v1.34+ 已转正的 **`VolumeAttributesClass`** 进一步支持在线变更卷的 IOPS/吞吐量性能档位（如 gp2 → gp3），而无需重建卷。

### 11.4.5 VolumeSnapshot：存储快照与克隆恢复

**VolumeSnapshot（`snapshot.storage.k8s.io/v1`）** 为有状态应用提供时间点一致快照能力，对象关系与 PV/PVC 高度对称：

| 快照对象 | 级别 | 类比对象 | 职责 |
| :--- | :---: | :--- | :--- |
| `VolumeSnapshotClass` | 集群级 | `StorageClass` | 声明快照驱动（`driver`）与删除策略（`deletionPolicy: Retain/Delete`） |
| `VolumeSnapshot` | 命名空间级 | `PVC` | 用户提交的快照请求，指向源 PVC |
| `VolumeSnapshotContent` | 集群级 | `PV` | 实际对应底层存储系统里的物理快照元数据 |

```yaml
# 1. 为现有 PVC 创建快照
apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshot
metadata:
  name: mysqldata-snap-20261228
spec:
  volumeSnapshotClassName: csi-hostpath-snapclass
  source:
    persistentVolumeClaimName: mysqldata
---
# 2. 从快照恢复出一个全新 PVC（测试克隆或数据回滚）
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: mysqldata-restored
spec:
  storageClassName: csi-hostpath-sc
  dataSource:
    name: mysqldata-snap-20261228
    kind: VolumeSnapshot
    apiGroup: snapshot.storage.k8s.io
  accessModes:
  - ReadWriteOnce
  resources:
    requests:
      storage: 10Gi                      # 恢复容量必须 ≥ 快照源容量
```

> **提示**：① `local-path` 默认不支持 `VolumeSnapshot`（需云盘、Rook-Ceph 或 CSI HostPath 驱动支持）；② **etcd 快照保的是“集群资源状态（YAML）”，VolumeSnapshot 保的是“应用业务数据”**——生产灾备工具 Velero 正是将两者结合（第 18 章展开）。

### 11.4.6 真实生产排障微案例

!!! failure "真实生产排障微案例：StatefulSet `volumeClaimTemplates` 扩容报错拒绝更新"
    **现象**：某核心订单库的 MySQL `StatefulSet`（3 副本，`data-mysql-0/1/2`）磁盘使用率达 88%。值班工程师直接修改 YAML 中的 `spec.volumeClaimTemplates[0].spec.resources.requests.storage` 从 `50Gi` 改为 `100Gi` 并执行 `kubectl apply`，API Server 立刻报错拒绝：
    `The StatefulSet "mysql" is invalid: spec: Forbidden: updates to statefulset spec for fields other than 'replicas', 'ordinals', 'template', 'updateStrategy', 'persistentVolumeClaimRetentionPolicy' and 'minReadySeconds' are forbidden`

    **根因**：`StatefulSet` 的 `volumeClaimTemplates` 字段属于**不可变字段（Immutable）**——直接 `apply` 修改模板会被 API Server 校验拦下；同时，单纯手动扩大现有 3 个 PVC 虽能救急，却会导致以后扩容 `replicas: 4` 时新建出来的 `data-mysql-3` 依然只有 `50Gi`！

    **生产标准无损修复三步法**（零业务中断、不删 Pod）：

    1. **先扩现有全部 PVC**：逐个对 `data-mysql-0`、`data-mysql-1`、`data-mysql-2` 执行 `kubectl patch pvc ...` 扩容至 `100Gi`，确认状态全部完成扩容。
    2. **仅删除 StatefulSet 控制器壳子（保留运行中 Pod！）**：
       `kubectl delete statefulset mysql --cascade=orphan`
       （关键参数 `--cascade=orphan` 让 Pod 变为孤儿继续在线提供数据库服务，绝不中断连接！）
    3. **用新模板重建 StatefulSet**：修改 YAML 的 `volumeClaimTemplates` 为 `100Gi` 后重新 `kubectl apply -f mysql-sts.yaml`。新 StatefulSet 会立即重新认领已有的 3 个 Pod 和 3 个 `100Gi` PVC，未来新增副本也统一为 `100Gi`。

    > **衍生避坑**：遇到 `RWO` 云盘的 Deployment 滚动更新（`RollingUpdate`）时，新 Pod 若调度到另一台节点会报 `Multi-Attach error for volume`，因为旧 Pod 仍占着云盘！单副本 `RWO` 应用务必将更新策略设为 `strategy.type: Recreate`（先卸旧盘再挂新盘）。

#### StatefulSet 模板与 PVC 保留策略（`persistentVolumeClaimRetentionPolicy`）

在编写 StatefulSet 时，建议显式声明 **`persistentVolumeClaimRetentionPolicy`**（v1.32+ GA），精细控制“删除 StatefulSet”或“缩容副本数”时是否保留对应 PVC（默认均为 `Retain`）：

```yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: mysql
  namespace: prod
spec:
  serviceName: mysql-hl
  replicas: 3
  persistentVolumeClaimRetentionPolicy:
    whenDeleted: Retain      # 删除整个 StatefulSet 时保留所有 PVC（防误删库）
    whenScaled: Retain       # 缩容（如 3→2）时保留 data-mysql-2（若为无状态缓存可设 Delete）
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      securityContext:
        fsGroup: 999
        fsGroupChangePolicy: "OnRootMismatch"   # 大卷挂载优化：仅根目录属组不匹配时才递归 chown，避免启动卡死数分钟！
      containers:
      - name: mysql
        image: mysql:8.0
        volumeMounts:
        - name: data
          mountPath: /var/lib/mysql
  volumeClaimTemplates:
  - metadata:
      name: data
    spec:
      accessModes: ["ReadWriteOnce"]
      storageClassName: fast-ssd
      resources:
        requests:
          storage: 100Gi
```

> **性能细节**：挂载海量小文件（如 TB 级数据目录）时，若不配置 `fsGroupChangePolicy: "OnRootMismatch"`，`kubelet` 默认每次启动 Pod 都会递归遍历修改全部文件的属组，可能导致容器卡在 `ContainerCreating` 长达几十分钟。此外，对于本地盘动态供应，CSI 驱动通常开启 `CSIStorageCapacity` 上报节点剩余可用容量，让 `kube-scheduler` 在过滤阶段就直接避开空间不足的节点。

### 11.4.7 存储常见故障速查表

| 现象 / 报错关键词 | 高概率根因 | 第一时间定位与修复 |
| :--- | :--- | :--- |
| PVC 长期 `Pending`（无匹配 PV） | 静态绑定容量/访问模式/SC 不匹配，或漏写 `storageClassName: ""` | `kubectl describe pvc <名>` 看 `Events`，逐项核对四项匹配规则 |
| PVC `Pending`（`waiting for first consumer`） | `WaitForFirstConsumer` 模式下尚未创建挂载该 PVC 的 Pod | **属正常等待状态**，部署引用它的 Pod 后会自动绑定 |
| PVC 卡在 `Terminating` 删不掉 | 仍有运行中或未清理的 Pod 正在引用该 PVC（存储保护 finalizer） | `kubectl get pod -o json` 查引用者并先删除该 Pod |
| Pod `FailedMount` / `volume node affinity conflict` | PV 所在节点/可用区与 Pod `nodeSelector`/亲和性冲突 | 动态 SC 改用 `WaitForFirstConsumer`；静态盘对齐调度约束 |
| Pod `Multi-Attach error for volume` | 单节点独占盘（`RWO`）正被旧节点上的旧 Pod 挂载 | 单副本 Deployment 更新策略改 `Recreate`，或确认旧节点失联后强制释放 |
| PVC 扩完容但容器内 `df -h` 未变 | 仅完成控制面扩盘，节点侧 `FileSystemResizePending` 尚未触发或需重启 | 查 `kubectl describe pvc` `Conditions`；不支持在线 resize 的老插件需重建 Pod |

---

## 11.5 存储方案选型：本地 vs 共享 vs 云盘

### 11.5.1 `local-path`：本地方案的本质与局限

本课程在实验 11 Lab 4 安装的 `rancher/local-path-provisioner` 本质极其透明：动态在目标节点的 `/opt/local-path-provisioner/<pvc-uuid>_<ns>_<name>` 下创建本地文件夹，并生成带 `nodeAffinity` 的 `local` 类型 PV。

- **优点**：零外部依赖、部署极快、直写本地 SSD 延迟极低，是学习动态供应与单机试验的绝佳方案。
- **三大局限（生产必须清醒认知）**：
    1. **强绑定单节点**：节点宕机或 Pod 漂移时，其他节点访问不到该目录，Pod 永久卡在 `Pending`
    2. **不支持 `RWX` 共享**：无法让多副本 Deployment 同时挂载同一个 PVC 读写（这正是实验 23 WordPress 水平扩展受限的根本原因）
    3. **无副本冗余、无原生快照/硬配额**：底层盘损坏即数据丢失，且目录写入可能超出 PVC 声明容量

### 11.5.2 主流存储方案对比

| 方案 | 访问模式 | 冗余与容灾 | 性能与延迟 | 运维复杂度 | 典型适用场景 |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **`local-path` / Local PV** | RWO | 无（依赖应用自身主从复制） | 极高（本地 NVMe） | 低 | 教学实验、自带多副本的数据库/MQ（Kafka/ES/Cassandra） |
| **NFS** | RWO / ROX / **RWX** | 视服务端而定（常单点） | 中（网络协议开销） | 低 | 自建集群多副本共享静态文件、WordPress 媒体库、低频归档 |
| **公有云盘 CSI**（EBS/ESSD/PD） | RWO / RWOP | 高（云端三副本） | 高 | 极低（托管） | 公有云生产有状态服务、核心单实例数据库首选 |
| **对象存储**（S3/OSS/MinIO） | API 共享 | 极高（多 AZ） | 吞吐高、延迟中 | 极低 | 海量非结构化文件、备份归档、静态资源、日志冷存 |
| **Rook-Ceph 分布式存储** | RWO / RWX / 对象 | 高（集群内多副本自愈） | 高（受网络带宽制约） | 高 | 自建/裸机大规模生产集群的统一存储底座 |

**选型决策树**：

```mermaid
flowchart TD
    Q1{"应用需要\n持久化数据吗？"}
    Q1 -- "否（临时缓存/日志中转）" --> EMP["emptyDir\n（建议设 sizeLimit）"]
    Q1 -- "是" --> Q2{"多个 Pod 需要跨节点\n同时读写同一份数据？"}
    Q2 -- "是（共享文件系统）" --> Q2B{"非结构化文件/图片？"}
    Q2B -- "是" --> OSS["对象存储 S3/OSS/MinIO\n（应用改走 HTTP API）"]
    Q2B -- "否（必须 POSIX 挂载）" --> RWX["NFS / CephFS / 云文件存储\n（RWX 共享）"]
    Q2 -- "否（每副本独占盘）" --> Q3{"生产环境吗？"}
    Q3 -- "否（学习/单节点测试）" --> LP["local-path / hostPath"]
    Q3 -- "是" --> Q4{"公有云环境？"}
    Q4 -- "是" --> CLOUD["云盘 CSI\n（WaitForFirstConsumer + 快照）"]
    Q4 -- "否（自建裸机）" --> CEPH["Rook-Ceph / 企业 SAN CSI\n或本地 NVMe + 应用多副本"]

    style EMP fill:#F5F5F5,stroke:#666666
    style OSS fill:#E8F8E8,stroke:#5BA85B
    style RWX fill:#E8F8E8,stroke:#5BA85B
    style LP fill:#E8F4FD,stroke:#4A90D9
    style CLOUD fill:#E8F4FD,stroke:#4A90D9
    style CEPH fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：**决策顺序永远是“是否持久 → 是否跨节点共享 → 是否生产 → 公有云还是自建”**。记住：能把上传图片/附件改造成对象存储（S3/OSS），就远比强行维护分布式 POSIX `RWX` 文件系统更稳定、更易水平扩展！

### 11.5.3 设计指南：生产存储规划核查要点

1. **按业务等级划分多级 StorageClass**：例如 `fast-ssd`（核心数据库，`reclaimPolicy: Retain`、`allowVolumeExpansion: true`、`volumeBindingMode: WaitForFirstConsumer`）与 `standard-temp`（临时分析，`Delete`）。
2. **禁止在生产直接使用默认 `Delete` 存放核心账本数据**：即使使用动态供应，数据库也应使用 `Retain` 回收策略的 StorageClass。
3. **存储与节点故障域对齐**：StatefulSet + `local-path` / 云盘时，务必结合 `topologySpreadConstraints` 或 `podAntiAffinity` 将副本打散到不同节点和可用区。
4. **监控 PVC 容量水位**：结合 Prometheus `kubelet_volume_stats_used_bytes`（第 19 章）在 75%/85% 阈值触发告警，在写满前完成在线扩容。

---

## 11.6 实验演练指引

本章对应 [实验 11“持久化存储”](../manual/11-storage.md)（4 个 Lab，顺序与本章讲解完全一致）：

- **Lab 1（卷基础）**：亲手验证 `emptyDir`（容器重启保留、Pod 删除清空）与 `hostPath`（跨重建留存但绑节点）
- **Lab 2（hostPath 应用）**：为 MySQL 容器挂载宿主机目录，体会应用级数据持久化
- **Lab 3（PV 与 PVC 静态绑定）**：手工建 PV 与 PVC，实测验证 `storageClassName: ""` 与容量/访问模式匹配规则
- **Lab 4（StorageClass 动态交付）**：**现场安装 `local-path-provisioner`**，体验声明即自动建 PV、`WaitForFirstConsumer` 延迟绑定以及删除 PVC 后数据目录的回收行为

> **教学建议**：将 Lab 3 与 Lab 4 放在一起对照观察——Lab 3 是“管理员手工备货”，Lab 4 是“自动化按需生产”。

---

## 本章小结

- **容器无持久性**：写入落在可写层，删容器即丢；需通过 Volume / PV / PVC / StorageClass 逐层解决共享、解耦与自动化问题。
- **Volume（Pod 级）**：`emptyDir` 适合临时共享与只读根 `/tmp`；`hostPath` 绑单节点且有安全风险（PSA `baseline` 禁止）。
- **PV/PVC（集群级解耦）**：PV 是管理员/SC 提供的资源，PVC 是应用提交的请求；静态绑定须显式写 `storageClassName: ""`；访问模式区分 `RWO`/`ROX`/`RWX`/`RWOP`（v1.29+ GA）；生产重要数据优先用 `Retain`。
- **StorageClass 与 CSI**：`WaitForFirstConsumer` 确保动态创建的盘落在调度器选中的节点/可用区；CSI 以控制面（provision/attach/resize/snapshot）+ 节点面（kubelet gRPC 挂载）双插件架构成为存储标准。
- **高级能力**：PVC 在线扩容要求 `allowVolumeExpansion: true` 且**只能扩不能缩**；StatefulSet 扩 `volumeClaimTemplates` 必须走“扩 PVC → `--cascade=orphan` 删壳 → 重建 STS”；`VolumeSnapshot` 保护应用数据，与 etcd 快照互补。
- **选型原则**：**水平扩展的前提是存储可共享**；`local-path` 仅适合教学或自带多副本的中间件；共享文件优先对象存储，必须 POSIX 挂载则用 NFS/CephFS；**本课程 `local-path` 在实验 11 Lab 4 才安装**。

**衔接下一章**：数据能安全持久化之后，第 12 章进入 Kubernetes 安全三道门的前两道——**认证（Authentication）与授权（Authorization / RBAC）**，解决“谁能访问集群、谁能读取你的 PVC 与 Secret”。

## 思考题

1. 容器内写的文件，Pod 删除后还在吗？`emptyDir` 和 `hostPath` 的数据分别在什么情况下会丢？

    ??? success "查看参考答案"
        不在。容器运行时写入发生在镜像最顶层的可写层，Pod 删除即可写层一起消失，文件全部丢失（§11.1.1）。`emptyDir`：Pod 存在期间数据都在（内部容器重启不丢），但 **Pod 删除即清空**，调度到别的节点也是全新的空目录；`hostPath`：数据保存在节点宿主机磁盘上，Pod 删了数据还在，但**只在该节点**——Pod 漂移到其他节点就找不到原数据了（§11.2）。

2. PV 与 PVC 各自是谁创建的？为什么应用只写 PVC 不写 PV？

    ??? success "查看参考答案"
        PV 由管理员手工创建，或由 StorageClass 动态自动创建；PVC 由应用团队声明（§11.3.1）。这是典型的供需解耦设计：应用只声明“需要多大空间、什么访问模式”，完全不用关心底层是本地盘、NFS 还是云盘；换环境或换存储时无需修改应用 YAML，同时管理员还能统一管控存储池、容量与回收策略。

3. PVC 一直 `Pending`，可能的原因有哪些（至少三个）？怎么排查？

    ??? success "查看参考答案"
        常见原因至少有四个：① 静态绑定时没有满足容量或存在状态的 `Available` PV；② 访问模式不匹配（如 PVC 要 `RWX` 而 PV 只有 `RWO`）；③ `storageClassName` 不一致（集群有默认 StorageClass 时，PVC 省略该字段会走动态供应而不匹配手工 PV，静态绑定必须写 `storageClassName: ""`）；④ 使用了 `WaitForFirstConsumer` 模式且尚未创建引用该 PVC 的 Pod（此时属于正常等待）。排查方法：执行 `kubectl describe pvc <name>` 查看底部 `Events` 信息，并逐项核对 PV 与 SC 配置（§11.3.3、§11.3.4）。

4. `local-path` 的 PV 为什么必须是 `WaitForFirstConsumer` 绑定模式？

    ??? success "查看参考答案"
        因为 `local-path` 的 PV 本质是某一台节点上的本地目录，属于节点本地存储（§11.4.2）。若采用 `Immediate` 立即绑定，PVC 创建瞬间就可能在任意节点创建了 PV，等后续 Pod 调度时因资源/亲和性落到其他节点，就会导致 Pod 与数据不在同一台机器上而无法启动；`WaitForFirstConsumer` 会等第一个引用它的 Pod 完成调度选点后，再在该节点精准创建 PV 并绑定。

5. 一个 3 副本应用要共享同一个 PVC，`local-path` 行吗？应该用什么方案？

    ??? success "查看参考答案"
        不行。`local-path` 只支持 `RWO`（单节点读写），且数据仅在创建它的单台节点上，无法满足跨节点多副本共享同一 PVC（§11.5.1）。应改用支持 `RWX` 的共享存储方案：自建环境常用 NFS 或 Rook-Ceph（CephFS），公有云可使用云文件存储（如 EFS/NAS/Azure Files）；如果共享的是图片、附件等非结构化文件，最佳实践是改造为对象存储（S3/OSS/MinIO）（§11.5.2）。

6. 为什么说“水平扩展的前提是存储可共享”？StatefulSet 遇到需要扩容 `volumeClaimTemplates` 时应该如何无损处理？

    ??? success "查看参考答案"
        无状态/共享型应用水平扩展时，新增副本往往被调度到不同节点；如果存储绑定在单节点（如 `local-path`），新节点上的副本就读不到共享数据，扩展便失去意义（§11.5.1）。对于每副本独占盘的 StatefulSet，直接修改 `volumeClaimTemplates` 会被 API Server 以不可变字段拒绝；正确无损步骤是：① 逐个 `patch` 现有 PVC 扩容（依赖 `allowVolumeExpansion: true`）；② `kubectl delete sts <name> --cascade=orphan` 仅删控制器保留运行中 Pod；③ 更新 YAML 的 `volumeClaimTemplates` 后重新 `apply` 接管现有 Pod（§11.4.6）。

!!! tip "CKA 考点标注（域 4：存储 · 权重 10%）"

    - **必考操作**：`kubectl apply -f pv.yaml / pvc.yaml`、`kubectl get pv,pvc,sc`、`kubectl describe pvc <name>` 查看绑定事件、`kubectl patch pvc` 在线扩容、通过 `VolumeSnapshot` 创建/恢复 PVC
    - **必考机制**：PV/PVC 一对一绑定条件（容量/模式/`storageClassName: ""`）、四大访问模式（`RWO`/`ROX`/`RWX`/`RWOP`）、回收策略（`Retain` vs `Delete`）、StorageClass（`provisioner`/默认类/`WaitForFirstConsumer`/`allowVolumeExpansion`）
    - **高频场景题**：为应用配置持久化（静态 vs 动态）、将 PVC 挂入 Pod 特定路径、扩容现有 PVC 与 StatefulSet 模板、多副本共享存储选型
    - **排障联动（域 5，30%）**：PVC `Pending`（查 Events 匹配条件）、Pod `FailedMount`、`Multi-Attach error`（单副本 RWO 改 `Recreate` 策略）
