# 第 18 章 集群运维、升级、API 弃用迁移与灾备

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKA · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">4.5 学时（理论 2h + 实验 2.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch06-scheduling-and-pod-placement/">第 6 章</a> · <a href="../ch14-cluster-security-hardening-and-cis/">第 14 章</a> · <a href="../ch17-runtime-security-and-forensics/">第 17 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/18-cluster-maintenance/">实验 18 集群维护、升级与 API 迁移</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1（25%）/ 域 5（30%）· CKAD 域 3（15%）· CKS 域 6</span></div>
</div>

> 前 17 章聚焦“集群怎么搭、应用怎么跑、安全怎么守”，本章转向“**集群怎么长期稳健地管**”——从“会敲单条命令”升级为“**掌握工程化运维流程**”。内容覆盖维护窗口、**`kubeadm` v1.37 → v1.38 升级路径与版本偏斜策略**、**Kubernetes API 弃用策略与旧清单迁移**、**etcd 快照备份与灾备恢复五步走查**、**控制面高可用拓扑对比（堆叠 etcd vs 外部 etcd）**、**Velero 应用级灾备**、**Cluster Autoscaler vs Karpenter 节点弹性选型**以及生产运维日历。课程统一基于 **Kubernetes v1.38**（CKA 当前考核 v1.37 → v1.38 过渡），底层证书与静态加密机制见第 14 章。

## 学习目标

学完本章，你应该能够：

1. 说出集群运维的四大对象（节点 / 控制面 / 数据 / 版本）与“先备份、先演练”工程铁律
2. 执行完整的节点维护窗口流程（`cordon` → `drain` → 维护 → `uncordon`），准确处理 `local storage` / PDB 阻塞 / 孤儿 Pod 等异常，并说明 PDB 在其中的保护边界
3. 完整走查 **`kubeadm` v1.37 → v1.38 升级路径**（控制面 → Worker 逐台 → Addons 核对），解释 Kubernetes **版本偏斜策略**（Version Skew Policy）与不能跳次要版本的底层原因
4. 说明 Kubernetes **API 弃用生命周期策略**（Alpha / Beta / GA），使用 `kubectl api-resources`、`kubectl explain`、`kubectl-convert` 与 `pluto` 检测并迁移已移除的旧版清单（CKAD 域 3 必考）
5. 设计 etcd 备份策略（频率 / 保留 / 异地 / 加密 / 演练闭环），并独立走查 `etcdctl snapshot save / status / restore` 灾备恢复五步流程，说清“恢复会丢失什么”
6. 对比**堆叠 etcd**（Stacked etcd）与**外部 etcd**（External etcd）两种控制面高可用拓扑，并解释 Raft 多数派为什么要求奇数节点（3 / 5 / 7）
7. 区分 etcd 快照与 **Velero** 应用级灾备的职责边界，依据 RTO / RPO 矩阵规划 L1–L4 灾备等级与固定运维日历
8. 对比 **Cluster Autoscaler vs Karpenter** 的扩缩容机制、适用场景与选型决策逻辑

---

## 18.1 运维思维：从“单条命令”到“受控流程”

前 17 章接触的 `drain`、证书续期、快照备份在生产中从来不是孤立动作，而是**可审计、可回滚、有前置检查与后置验证的变更流程**。日常集群运维围绕四个核心对象展开：

| 运维对象 | 例行动作 | 变更风险等级 | 关联章节 |
|:---|:---|:---|:---|
| **节点（Node）** | 维护窗口（`cordon` / `drain` / `uncordon`）、内核补丁、污点隔离、弹性扩缩 | 中（依赖多副本与 PDB） | 第 6 章、§18.2、§18.7 |
| **控制面（Control Plane）** | 证书续期、参数调优、控制面 HA 巡检、静态 Pod 变更 | 高（影响全集群管控面） | 第 14 章、§18.5 |
| **数据（Data）** | etcd 快照与异地归档、碎片整理、PV 快照、Velero 应用级灾备、恢复演练 | 极高（决定 RPO / RTO） | 第 11 章、§18.4、§18.5 |
| **版本（Version）** | `kubeadm` 小版本/次版本升级、Addons（CNI / CoreDNS / Gateway API）同步升级 | 高（涉及 API 废弃与数据面重启） | §18.3 |

!!! abstract "核心认知：两条运维铁律"

    1. **先备份，再动集群**：任何升级、迁移、内核变更或证书轮换前，必须先留一份刚校验通过的 etcd 快照。
    2. **先演练，再上生产**：升级必须在 staging 环境走完一轮并核对弃用 API；备份必须周期性在隔离环境真正做一次 `restore` 验证。**流程的价值在于“出事时有确定的退路”。**

---

## 18.2 节点管理与维护窗口流程

### 18.2.1 维护窗口四步曲

当某台 Worker 节点需要升级内核、更换磁盘或重启宿主机时，运维视角不是直接执行 `reboot`，而是严格执行四步维护窗口流程：

```mermaid
flowchart LR
    start(["维护窗口开始"]) --> cor["① cordon node2\n（隔离：打 unschedulable\n新 Pod 不再调度）"]
    cor --> dra["② drain node2\n（排空：驱逐存量 Pod\n受 PDB 与优雅终止约束）"]
    dra -->|"验证：无非 DaemonSet 业务 Pod"| mnt["③ 执行宿主机维护\n（升级 kubelet / 内核\n换硬件 / 重启）"]
    mnt --> unc["④ uncordon node2\n（恢复调度：允许新 Pod）"]
    unc -->|"验证：节点 Ready 且版本正常"| done(["维护窗口结束"])

    style start fill:#E8F4FD,stroke:#4A90D9
    style cor fill:#E8F4FD,stroke:#4A90D9
    style dra fill:#FFF3E0,stroke:#E08A3C
    style mnt fill:#F5F5F5,stroke:#666666
    style unc fill:#E8F8E8,stroke:#5BA85B
    style done fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**节奏是“先挡新、再腾空、执行维护、最后放行”**——`cordon` 与 `drain` 分离是为了平滑迁移，避免排空期间不断有新 Pod 被调度上来造成震荡。真正的“业务无感迁移”是第 4 章**优雅终止**（`preStop` + `SIGTERM` + `terminationGracePeriodSeconds`）与第 6 章 **PDB**（`PodDisruptionBudget`）两条机制的汇合点。

典型执行示例（具体操作步骤见 [实验 18 Lab 3](../manual/18-cluster-maintenance.md)）：

```bash
# ① 隔离节点：仅阻止新 Pod 调度，存量 Pod 不受影响
kubectl cordon node2

# ② 排空节点：忽略 DaemonSet，确认可丢弃 emptyDir 后安全驱逐
kubectl drain node2 --ignore-daemonsets --delete-emptydir-data

# ③ 执行维护完成后，解除不可调度标记
kubectl uncordon node2
```

> 注意：`kubectl drain` 内部会先自动给节点打上 `cordon`（`SchedulingDisabled`）再逐个调用 **Eviction API**（而非直接 `delete`），这样才能触发 PDB 校验。运维规范仍建议显式先 `cordon`、核对节点状态后再 `drain`，以便在复杂变更前留出观察窗口。

### 18.2.2 Drain 常见卡住场景与安全开关

`drain` 在生产中最常遇到四类报错，**切忌盲目加 `--force`**：

| 卡住报错 / 现象 | 底层原因 | 规范处理方式 |
|:---|:---|:---|
| `cannot delete DaemonSet-managed Pods` | 节点上运行着 `calico-node`、`kube-proxy`、日志采集等 DaemonSet | 加 `--ignore-daemonsets`（DaemonSet 本应保留在每台节点，直到节点关机） |
| `cannot delete Pods with local storage` | Pod 挂载了 `emptyDir` 等本地临时卷，驱逐后卷内数据会丢失 | 确认数据为缓存/可重建临时文件后，加 `--delete-emptydir-data` |
| `Cannot evict pod as it would violate the pod's disruption budget` | 该应用当前可用副本数已触及 PDB 下限（`ALLOWED DISRUPTIONS = 0`） | **优先排查原因**：等其他节点新 Pod 变为 `Ready` / 排查是否 `Pending`；仅在紧急止损且业务允许降级时临时调整 PDB 或使用 `--disable-eviction`（慎用） |
| `cannot delete Pods not managed by ReplicationController, ReplicaSet, Job, DaemonSet or StatefulSet` | 存在裸 Pod（无控制器托管），驱逐后**不会自动重建** | 确认该 Pod 可销毁或先手动迁移；确认后再加 `--force` |

!!! warning "生产避坑：分清 `--delete-emptydir-data`、`--force` 与 `--disable-eviction`"
    这三个参数是“**显式确认后果**”的安全开关，绝不能当成默认习惯盲敲：

    - `--delete-emptydir-data`：确认节点上的 `emptyDir` 数据允许随 Pod 销毁；
    - `--force`：确认无控制器托管的**裸 Pod** 删了不需要自动重建（并不会跳过 PDB 校验！）；
    - `--disable-eviction`：改用普通 Delete API 直接删除 Pod，**完全绕过 PDB 保护**，仅在节点即将物理失联或 PDB 配置死锁时由值班负责人审批使用。

### 18.2.3 PDB 与运维保护边界

维护窗口前应先巡检全集群的 PDB 状态：

```bash
kubectl get pdb -A
```

重点关注 `ALLOWED DISRUPTIONS` 列：

- **值为 `≥ 1`**：允许 `drain` 立即驱逐对应数量的 Pod，驱逐后控制器会在其他节点补齐副本，待新 Pod `Ready` 后再驱逐下一个。
- **值为 `0`**：说明应用正处于降级临界点（例如 `replicas: 2`、`minAvailable: 2`，或已有 1 个副本不健康）。`drain` 会持续重试等待，直到 `ALLOWED DISRUPTIONS ≥ 1`。

!!! failure "真实生产排障微案例：单副本配置 `minAvailable: 1` 导致整夜 drain 死锁"
    **现象**：某业务团队给 `replicas: 1` 的后台定时同步服务配了 `PDB(minAvailable: 1)`（误以为“至少保 1 个活着”）。SRE 执行节点内核升级 `drain` 时，命令行卡死超 40 分钟，持续刷屏 `Cannot evict pod as it would violate the pod's disruption budget`。
    **根因**：`replicas = 1` 且 `minAvailable = 1` 时，`ALLOWED DISRUPTIONS = 1 - 1 = 0`，任何自愿驱逐都被永久阻止——这既保护不了单副本不中断（升级/宕机仍会断），又锁死了整个集群的自动化维护。
    **修复**：无状态服务至少扩到 `replicas: 2` 再配 `maxUnavailable: 1`；若业务确属单实例且可短时重启，不应配 `minAvailable: 1`，应改用 `maxUnavailable: 1` 或在维护窗口直接走停机切换。

### 18.2.4 污点隔离：节点级快速止损

结合第 6 章的污点机制，运维中常用三类节点污点：

- **故障应急隔离**：发现节点磁盘 IO 抖动或内核告警时，打上 `node-issue=true:NoExecute` 立即驱逐不带容忍的业务 Pod（快速止损），随后从容排查。
- **专用节点池**：GPU、高内存、本地 NVMe 等昂贵节点打上 `dedicated=gpu:NoSchedule`，仅让携带对应 `tolerations` 与 `nodeAffinity` 的负载落入。
- **灰度验证节点**：新购入或刚升级 OS / containerd 的节点先打上 `canary=true:NoSchedule`，只放灰度应用验证稳定性，确认无误后再移除污点全面投产。

---

## 18.3 集群升级：`kubeadm` v1.37 → v1.38 完整路径 ⭐

### 18.3.1 版本偏斜策略（Version Skew Policy）：为什么不能跳版本

Kubernetes 对集群各组件之间的版本差有严格上限，称为**版本偏斜策略**（假设 `kube-apiserver` 当前处于次要版本 `v1.38`）：

| 组件 | 相对 `kube-apiserver`（`v1.38`）允许的版本范围 | 核心约束说明 |
|:---|:---|:---|
| **`kube-apiserver`（HA 多控制面）** | `v1.37` ~ `v1.38`（最多差 1 个次版本） | 升级控制面期间允许短暂共存 1 个次版本差 |
| **`kube-controller-manager` / `kube-scheduler`** | `v1.37` ~ `v1.38`（**不得高于 apiserver**） | 必须与 apiserver 同版本或落后至多 1 个次版本 |
| **`kubelet`** | `v1.35` ~ `v1.38`（**不得高于 apiserver**，最多落后 3 个次版本） | 官方自 v1.28 起放宽至 `-3`，确保大规模节点池可平滑分批升级 |
| **`kube-proxy`** | `v1.35` ~ `v1.38`（最多与 apiserver 差 3 个次版本，与 kubelet 同理） | 仍建议与节点 `kubelet` 保持版本对齐 |
| **`kubectl`** | `v1.37` ~ `v1.39`（`±1` 个次版本） | 客户端工具可在 apiserver 的前 1 / 后 1 个次版本内使用 |

> **为什么 `kubeadm` 禁止跳次要版本升级？** 因为 API 转换（Storage Version Migration）、弃用/移除的 API 字段、以及组件间协议兼容性均只保证跨 **1 个次要版本**（`v1.36 → v1.37 → v1.38`）平滑演进。强行从 `v1.36` 直跳 `v1.38` 会跳过中间版本的配置迁移逻辑，极易导致静态 Pod 启动失败或存量资源序列化异常。

### 18.3.2 升级前检查清单（先做四件事）

在动手升级 `v1.37 → v1.38` 前，必须完成以下检查：

1. **留存 etcd 快照**：刚生成的快照文件已完成 `snapshot status` 校验并拷贝至集群外目录（§18.4）。
2. **排查已移除 / 弃用 API**：升级前阅读 Kubernetes v1.38 Release Notes 中的 *Urgent Upgrade Notes* 与 *Deprecations and Removals*，可使用 `pluto`（Fairwinds Pluto）或 `kubent`（kube-no-trouble）扫描集群与 Git 清单中是否仍在使用将被移除的 API 版本（详见 §18.3.7）。
3. **核对运行时与 Addons 兼容矩阵**：确认 `containerd`（本课程对齐 `2.2.x` + `cgroup v2`）、CNI（`Calico v3.32+`）、`CoreDNS`、网关控制器（`Envoy Gateway`）与 `v1.38` 兼容。
4. **验证节点与工作负载健康**：确认 `kubectl get nodes` 全为 `Ready`、`kubectl get pdb -A` 无异常死锁，且所有控制面证书剩余有效期充足。

### 18.3.3 `kubeadm` v1.37 → v1.38 升级全流程

```mermaid
flowchart TD
    p0(["前置检查 + etcd 快照备份"]) --> s1["① 主控制面节点\n升级 kubeadm 至 v1.38.x"]
    s1 --> s2["② 执行 kubeadm upgrade plan\n核对目标版本与 Addons 变更"]
    s2 --> s3["③ 执行 kubeadm upgrade apply v1.38.x\n（迁移静态 Pod + 更新配置 + 续期证书）"]
    s3 --> s4["④ 其余控制面节点（HA 集群）\n升级 kubeadm → kubeadm upgrade node"]
    s4 --> s5["⑤ 控制面节点逐台\ncordon/drain → 升 kubelet & kubectl → 重启 → uncordon"]
    s5 --> s6["⑥ Worker 节点逐台（按批次）\ndrain → 升 kubeadm/kubelet/kubectl → upgrade node → 重启 → uncordon"]
    s6 --> s7["⑦ Addons 核对与升级\nCoreDNS / CNI / Gateway / metrics-server"]
    s7 --> s8(["验证：全部节点 Ready 且 v1.38.x\n业务探针与告警全绿"])

    style p0 fill:#FFF3E0,stroke:#E08A3C
    style s1 fill:#E8F4FD,stroke:#4A90D9
    style s2 fill:#E8F4FD,stroke:#4A90D9
    style s3 fill:#E8F4FD,stroke:#4A90D9,stroke-width:2px
    style s4 fill:#E8F4FD,stroke:#4A90D9
    style s5 fill:#E8F4FD,stroke:#4A90D9
    style s6 fill:#FFF3E0,stroke:#E08A3C
    style s7 fill:#F5F5F5,stroke:#666666
    style s8 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**升级顺序铁律是“先工具 → 再首控制面 `apply` → 再其余控制面 `node` → 再 Worker 逐台”**。先升级 `kubeadm` 是因为旧版工具不认识新版本的配置模板与升级逻辑；控制面先行是为了满足“kubelet/controller 版本不得高于 apiserver”的偏斜策略；Worker 逐台升级确保任意时刻集群损失容量可控（通常仅少 1 台）。

核心命令脉络如下（完整实操与 Debian/Ubuntu 包锁 `apt-mark unhold/hold` 步骤见 [实验 18 Lab 2](../manual/18-cluster-maintenance.md)）：

```bash
# 【主控制面节点】
# 1. 升级 kubeadm 包至目标 patch 版本（示例 v1.38.x）后，查看升级计划
kubeadm upgrade plan

# 2. 执行控制面升级（会自动备份并更新静态 Pod、RBAC、CoreDNS 与证书）
kubeadm upgrade apply v1.38.x

# 3. 升级本节点 kubelet 与 kubectl（建议先 drain，多控制面可无感切换）
kubectl drain master1 --ignore-daemonsets
# （包管理器升级 kubelet、kubectl 后执行）
sudo systemctl daemon-reload && sudo systemctl restart kubelet
kubectl uncordon master1

# 【其余控制面节点 / 每台 Worker 节点】
# 1. 在管理端排空目标节点
kubectl drain node2 --ignore-daemonsets --delete-emptydir-data

# 2. 在目标节点升级 kubeadm → 更新节点本地配置 → 升级 kubelet/kubectl
sudo kubeadm upgrade node
# （包管理器升级 kubelet、kubectl 后执行）
sudo systemctl daemon-reload && sudo systemctl restart kubelet

# 3. 在管理端恢复调度并验证 VERSION 列
kubectl uncordon node2
kubectl get nodes -o wide
```

> **提示**：升级过程中 `kubeadm upgrade apply` 会顺带续期控制面默认证书（延长 1 年），而 `kubeadm upgrade node` 会升级该节点的 kubelet 配置与 `kube-proxy` 等相关同步状态。升级控制面时，**`etcd`、`kube-apiserver`、`kube-controller-manager`、`kube-scheduler` 的切换是毫秒/秒级滚动**，已运行的业务 Pod 在数据面上几乎无感知。

### 18.3.4 升级中的三层业务保障

升级 Worker 节点期间，业务持续可用依赖三层机制叠加：

```text
Worker 升级时的三层保障链：
  ① 多副本 + 反亲和 / 拓扑分布（第 5/6 章） → 其他节点有可用副本承接流量
  ② PDB 驱逐约束（第 6 章 / §18.2.3）       → 限制同时下线副本数，防止雪崩
  ③ 优雅终止（第 4 章）                     → 摘流量 → preStop → SIGTERM，在途请求零丢失
```

### 18.3.5 Addons 升级管理（最容易遗漏的环节）

`kubeadm upgrade` 只负责核心控制面、`CoreDNS`、`kube-proxy` 与 `kubelet` 配置，**不会自动升级第三方 Addons**：

| Addon 组件 | 升级方式与核对要点 | 风险提示 |
|:---|:---|:---|
| **CNI（Calico v3.32+）** | 查阅 Calico 与 K8s v1.38 官方兼容矩阵，按 Operator / Manifest 滚动升级 | 高风险操作：升级期间可能短暂影响新建 Pod IP 分配或策略下发，须选低峰期 |
| **CoreDNS** | `kubeadm upgrade plan` 会提示目标 CoreDNS 版本，升级后确认 `kube-system` 中副本 `Ready` 且 DNS 解析正常 | 若曾自定义过 Corefile，务必先备份 ConfigMap 防止参数冲突 |
| **七层网关（Envoy Gateway）** | 按 Gateway API CRD 版本与 Envoy Gateway 发行说明先升 CRD、再升控制器（注：原 `ingress-nginx` 已于 2026-03 归档退役，存量集群应规划迁移） | 跨次版本先用测试 `HTTPRoute` 验证路由与 TLS |
| **metrics-server / CSI / 监控栈** | 随各自 Helm Chart / Manifest 版本升级，确认 API 弃用告警清零 | 避免监控栈失联导致升级后“盲飞” |

### 18.3.6 升级失败与回滚预案

- **预检查失败或中途暂停**：先看 `kubeadm upgrade plan` 和 `journalctl -u kubelet -n 100` 的具体报错（常见于镜像拉取失败、包版本未锁定或旧配置字段不兼容）。**修复原因后可直接重跑 `kubeadm upgrade apply`，该命令设计为幂等**。
- **单个 Worker 异常**：单独隔离修复该节点（必要时重装 kubelet 或重建节点重新 `join`），**不要为了 1 台 Worker 回滚整个集群**。
- **控制面灾难性升级失败**：`kubeadm` **不支持直接 `downgrade` 降级命令**；唯一可靠的整体回滚路径是利用升级前留存的 etcd 快照恢复集群状态（§18.4），并将控制面组件静态 Pod 与二进制回退到原版本。

!!! tip "CKA 考点：升级题常见失分点"

    - 忘记先 `kubectl drain` 就直接升 Worker 的 `kubelet`（或升完忘记 `kubectl uncordon`）；
    - 在**其余控制面节点**或 **Worker 节点**误敲 `kubeadm upgrade apply`（除首个控制面外，其余节点一律敲 **`kubeadm upgrade node`**）；
    - 升级完 `kubelet` 包忘记执行 `systemctl daemon-reload && systemctl restart kubelet`；
    - 忘记用 `kubectl get nodes` 检查节点重新回到 `Ready` 且 `VERSION` 已变为目标版本。

    - **排障提醒**：升级前未排查旧版 API 清单会导致 CI/CD 部署报错 `no matches for kind ... in version ...`（详见下节 §18.3.7）。

### 18.3.7 Kubernetes API 弃用（API Deprecations）与清单迁移 ⭐

每次 Kubernetes 次要版本升级，最容易“悄悄咬伤”业务团队的不是控制面二进制，而是**仍在使用旧 `apiVersion` 的历史 YAML、Helm Chart 或内部脚本**。当某个 API 被**弃用（Deprecated）**时，API Server 仍能正常处理请求，但会在 HTTP 响应头（及 `kubectl` 输出）返回 `Warning: ... is deprecated`；一旦进入**移除（Removed）**版本，API Server 会直接拒绝该版本的 REST 路径并返回 `no matches for kind ... in version ...`。

#### 1. API 生命周期与弃用策略（Alpha → Beta → GA）

Kubernetes 官方《Deprecation Policy》按 API 稳定性级别严格规定了“**可运行多久、何时可弃用、何时可移除**”：

```mermaid
flowchart LR
    a["Alpha（v1alpha1 等）\n实验阶段 · 默认关闭\n可随时无预警移除"] -->|"验证可行并收窄接口"| b["Beta（v1beta1 等）\n预发布阶段 · 最多 9 个月/3 个次版本后弃用\n弃用后再保留 ≥9 个月或 3 个次版本"]
    b -->|"成熟稳定 · API 契约锁定"| g["GA / Stable（v1 / v2）\n正式发布阶段\n同一大版本（1.x）内严禁移除"]
    a -. "不满足预期\n直接撤回" .-> drop["Removed\nAPI Server 停止服务"]
    b -. "被新版 Beta/GA 取代\n超过宽限期后移除" .-> drop
    g -. "仅可标记 Deprecated\n（如 v1 Endpoints）\n替代方案须同级或更稳" .-> dep["Deprecated（GA）\n持续可用并告警"]

    style a fill:#F5F5F5,stroke:#666666
    style b fill:#FFF3E0,stroke:#E08A3C
    style g fill:#E8F8E8,stroke:#5BA85B
    style dep fill:#E8F4FD,stroke:#4A90D9
    style drop fill:#FDECEA,stroke:#D94F4F
```

> 读图要点：**“弃用 ≠ 立刻报错，移除 = 直接拒绝”**。Beta API 从弃用到停止服务至少有 **9 个月或 3 个次要版本**（取较长者）的缓冲期；GA API 在同一主版本（Kubernetes `1.x`）内**只允许标记弃用、不允许删除**（例如 `v1` `Endpoints` 在 `v1.33` 标记弃用并推荐迁移至 `discovery.k8s.io/v1` `EndpointSlice`，但仍持续提供服务）。此外，**严禁用稳定性更低的 API 取代更稳定的 API**（如不能用 Beta 取代 GA）。

| 稳定性级别 | 版本命名特征 | 弃用与移除规则 | 典型含义与生产建议 |
|:---|:---|:---|:---|
| **Alpha** | `v1alpha1`、`v1alpha2` | **无需提前弃用通知，可在任意次版本直接移除** | 仅适合测试集群评估新特性，严禁写入生产核心流水线 |
| **Beta** | `v1beta1`、`v2beta2` | 引入后最多 9 个月/3 个次版本进入弃用；**弃用后再支持至少 9 个月或 3 个次版本**（取较长者） | 可谨慎试用，但必须纳入季度 API 弃用巡检并在 GA 后及时迁移 |
| **GA（Stable）** | `v1`、`v2` | **可标记 Deprecated，但同一主版本（`1.x`）内不得移除**；只能被更新的 GA 版本取代 | 生产清单唯一推荐基线 |

> **关键机制补充（Round-trip 往返无损）**：在同一个版本内，Kubernetes 存储的对象会在新旧 API 版本间自动双向转换（Round-trip）且不丢信息——因此**升级前已存入 etcd 的存量对象，升级后通常可以直接用新 `apiVersion` 读写**；真正会报错失效的是**外部 Git 仓库里写死旧 `apiVersion` 的 YAML 清单、旧版 Helm Chart 以及第三方客户端工具**。

#### 2. 常见已移除 / 弃用 GVK 速查迁移表

| 资源对象（Kind） | 已弃用 / 已移除 GVK（`apiVersion`） | 目标现代 GVK | 关键变更 / 移除版本说明 |
|:---|:---|:---|:---|
| **Ingress** | `extensions/v1beta1`、`networking.k8s.io/v1beta1` | `networking.k8s.io/v1` | **v1.22 移除**；`paths[].pathType` 变为必填，`serviceName/servicePort` 改为 `service.name` / `service.port.number`；另注意 `ingress-nginx` 已于 2026-03 归档 EOL，新项目主推 Gateway API（第 10 章） |
| **IngressClass** | `networking.k8s.io/v1beta1` | `networking.k8s.io/v1` | **v1.22 移除**；字段结构基本一致 |
| **CronJob** | `batch/v1beta1` | `batch/v1` | **v1.25 移除**；核心 `spec.schedule` 与 `jobTemplate` 兼容，主要调整 `apiVersion` |
| **PodDisruptionBudget** | `policy/v1beta1` | `policy/v1` | **v1.25 移除**；空 `selector: {}` 在 `v1` 中匹配全部 Pod（与 `v1beta1` 语义不同，务必核对） |
| **PodSecurityPolicy** | `policy/v1beta1` | **已彻底废除**（改用 PSA / VAP） | **v1.25 移除**；无同 Kind 替代，统一迁移至内置 **Pod Security Admission** 或 **ValidatingAdmissionPolicy**（第 13 章） |
| **HorizontalPodAutoscaler** | `autoscaling/v2beta1`、`autoscaling/v2beta2` | `autoscaling/v2` | **`v2beta1` v1.25 移除、`v2beta2` v1.26 移除**；迁移后核对 `metrics[].resource.target` 与 `behavior` 字段 |
| **Deployment / DaemonSet / StatefulSet / ReplicaSet** | `extensions/v1beta1`、`apps/v1beta1`、`apps/v1beta2` | `apps/v1` | **v1.16 移除**；`spec.selector` 变为必填且创建后不可变 |
| **CustomResourceDefinition** | `apiextensions.k8s.io/v1beta1` | `apiextensions.k8s.io/v1` | **v1.22 移除**；必须提供结构化 `versions[].schema.openAPIV3Schema`（见第 22 章） |
| **Role / ClusterRole / Binding** | `rbac.authorization.k8s.io/v1beta1` | `rbac.authorization.k8s.io/v1` | **v1.22 移除**；直接更新 `apiVersion` |
| **Mutating / ValidatingWebhookConfiguration** | `admissionregistration.k8s.io/v1beta1` | `admissionregistration.k8s.io/v1` | **v1.22 移除**；`sideEffects` 与 `admissionReviewVersions` 成为必填 |
| **FlowSchema / PriorityLevelConfiguration** | `flowcontrol.apiserver.k8s.io/v1beta3` | `flowcontrol.apiserver.k8s.io/v1` | **v1.32 移除**；`spec.limited.assuredConcurrencyShares` 更名为 `nominalConcurrencyShares` |
| **Endpoints** | `v1`（`Endpoints`） | `discovery.k8s.io/v1`（`EndpointSlice`） | **v1.33 标记弃用**（GA 资源暂仍提供服务）；新控制器与排障脚本统一改用 `EndpointSlice` |

**典型字段变更对照示例（Ingress `v1beta1` → `v1`）**：

```yaml
# 旧版（v1.22+ 直接报错拒绝）
apiVersion: networking.k8s.io/v1beta1
kind: Ingress
metadata:
  name: web-ingress
spec:
  rules:
  - host: app.example.com
    http:
      paths:
      - path: /
        backend:
          serviceName: web-svc
          servicePort: 80
---
# 现代版（v1.38 标准写法）
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: web-ingress
spec:
  ingressClassName: traefik          # 替代旧版 kubernetes.io/ingress.class 注解
  rules:
  - host: app.example.com
    http:
      paths:
      - path: /
        pathType: Prefix             # v1 必填：Prefix / Exact / ImplementationSpecific
        backend:
          service:
            name: web-svc            # 由 serviceName 改为 service.name
            port:
              number: 80             # 由 servicePort 改为 service.port.number
```

#### 3. 排查与自动化迁移工具链

| 工具 | 定位与核心用途 | 典型命令示例 |
|:---|:---|:---|
| **`kubectl api-resources`** | 实时查询当前集群**支持的所有资源 Kind、所属 `APIVERSION`、短名与作用域** | `kubectl api-resources \| grep -i cronjob` |
| **`kubectl api-versions`** | 列出 API Server 当前**对外提供服务的全部 `group/version`** | `kubectl api-versions \| grep -E "batch\|networking\|autoscaling"` |
| **`kubectl explain`** | 读取 API Server OpenAPI Schema，**逐字段核对新版必填项与类型**（考试离线救急神器） | `kubectl explain ingress.spec.rules.http.paths --api-version=networking.k8s.io/v1` |
| **`kubectl-convert` 插件** | 官方清单版本转换插件，将旧 `apiVersion` YAML 自动转换为指定目标版本 | `kubectl convert -f old.yaml --output-version batch/v1` |
| **`pluto`（Fairwinds Pluto）** | 开源 API 弃用扫描器：同时支持**静态扫描本地 YAML/Helm 目录**与**在线扫描集群存量资源 / Helm Release** | `pluto detect-files -d ./manifests --target-versions k8s=v1.38.0` / `pluto detect-api-resources` |

> **选型建议**：**日常 CI/CD 门禁与升级前预检用 `pluto`**（零侵入、输出表格清晰标注 `DEPRECATED IN` 与 `REMOVED IN` 版本，并支持 Helm 历史 Release 扫描；也可搭配 `kubent` 互相印证）；**考场或无外网环境改写单份 YAML 时，优先靠 `kubectl api-resources` + `kubectl explain` + `kubectl-convert`**。

!!! warning "生产避坑：不要无脑依赖 `kubectl-convert` 直接上线"
    `kubectl-convert` 能自动完成字段重命名与 `apiVersion` 升级，但它**不会替你修正语义变化**（例如 `policy/v1` PDB 的空 `selector: {}` 行为差异、`Ingress` 的 `ingressClassName` 选择、以及 `PodSecurityPolicy` 被彻底废除等），转换后**务必执行 `kubectl apply --dry-run=server -f new.yaml`**，并逐项用 `kubectl diff` 核对变更。

!!! tip "CKAD 考点标注（域 3 应用可观测与维护 15%）"
    - 考场高频题型：给你一份含 `batch/v1beta1` CronJob 或 `networking.k8s.io/v1beta1` Ingress 的旧 YAML，`kubectl apply` 报错后要求**修复为当前集群支持的 `apiVersion` 并成功创建资源**。
    - 三步解题法：① `kubectl api-resources | grep <kind>` 查现代 `APIVERSION` → ② `kubectl explain <kind>.spec...` 核对改名或新增必填字段（尤其是 Ingress 的 `pathType` 和 `service.name`/`service.port.number`）→ ③ 用 `kubectl apply --dry-run=server` 校验通过后再正式 `apply`。

---

## 18.4 etcd 快照备份与灾备恢复完整走查 ⭐

第 14 章讲透了 etcd 的静态加密与 TLS 认证，本节从运维与灾备角度把“**怎么备份、怎么恢复、怎么验证**”走查到底。

### 18.4.1 备份策略四要素

| 决策维度 | 生产建议 | 设计依据 |
|:---|:---|:---|
| **频率** | 每小时~每日定时快照 + **每次重大变更（升级/迁移/大批量改动）前**手动快照 | 控制 RPO（允许丢失的最大时间窗口） |
| **保留** | 本地滚动保留最近 7 天 + 对象存储保留 30 天 / 月度归档 | 防磁盘打满，同时应对“潜伏数日才发现的误删/脏变更” |
| **存放位置** | **异地独立存储**（独立于集群的 S3/OSS/MinIO 对象存储或灾备主机） | 防止控制面主机磁盘损坏或整个可用区故障导致快照陪葬 |
| **安全加密** | 快照文件启用 KMS / AES 加密并收紧访问权限 | 若集群未启用 etcd 静态加密，快照中将包含所有明文 Secret（base64 只是编码） |

### 18.4.2 快照备份、校验与恢复五步走查

```mermaid
flowchart LR
    b1["① snapshot save\n（经 TLS 连接 2379\n生成一致性快照）"] --> b2["② snapshot status\n（校验 Hash / Revision\n/ Total Keys / Size）"]
    b2 --> b3["③ 异地加密归档\n（上传至独立对象存储）"]
    b3 -. "定期演练 / 灾难触发" .-> r1["④ 移走控制面静态清单\n（停止 apiserver 与 etcd）"]
    r1 --> r2["⑤ snapshot restore\n（恢复到新目录\n如 /var/lib/etcd-restore）"]
    r2 --> r3["⑥ 替换数据目录并还原清单\n（kubelet 自动拉起组件）"]
    r3 --> r4(["⑦ 验证节点、对象与业务\n确认恢复成功"])

    style b1 fill:#E8F4FD,stroke:#4A90D9
    style b2 fill:#E8F4FD,stroke:#4A90D9
    style b3 fill:#E8F4FD,stroke:#4A90D9
    style r1 fill:#FFF3E0,stroke:#E08A3C
    style r2 fill:#FFF3E0,stroke:#E08A3C
    style r3 fill:#FFF3E0,stroke:#E08A3C
    style r4 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**`snapshot restore` 必须恢复到一个全新的空目录，绝不要直接覆盖正在运行的 `/var/lib/etcd`！** 在生产中通常保留原数据目录的备份（如 `/var/lib/etcd.bak`），然后修改 `/etc/kubernetes/manifests/etcd.yaml` 中的 `hostPath` 指向新目录，或将新目录安全替换到原路径后还原静态 Pod 清单。

关键命令速查（`etcdctl` 需显式携带 TLS 三件套，路径可在 `/etc/kubernetes/manifests/etcd.yaml` 中直接核对；完整实操见 [实验 18 Lab 1](../manual/18-cluster-maintenance.md)）：

```bash
# ① 备份快照（v3 API）
ETCDCTL_API=3 etcdctl \
  --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  snapshot save /backup/etcd-snapshot.db

# ② 校验快照完整性（必做！使用 etcdutl 或 etcdctl 均可）
ETCDCTL_API=3 etcdctl --write-out=table snapshot status /backup/etcd-snapshot.db

# ③ 恢复到全新的数据目录（以单节点 etcd 为例；注意 etcdutl v3.5+ 推荐用法）
ETCDCTL_API=3 etcdctl snapshot restore /backup/etcd-snapshot.db \
  --data-dir=/var/lib/etcd-restore
```

> **版本提示（`etcdctl` vs `etcdutl`）**：在较新版本的 etcd（v3.5/v3.6+）发行包中，离线快照操作（`snapshot restore`、`snapshot status`）已逐步迁移至专用工具 **`etcdutl`**，而在线 `snapshot save` 仍由 `etcdctl` 执行；两者在恢复时也支持通过 `--data-dir` 指定新目录，若环境同时存在两个工具，可先用 `etcdutl --help` / `etcdctl snapshot --help` 确认参数。

**完整恢复五步核对清单**（对应 CKA 高频实操题）：

1. **停写控制面**：将 `/etc/kubernetes/manifests/kube-apiserver.yaml`（以及单节点场景下视情况移走 `etcd.yaml`）临时移出 manifests 目录，等待 `crictl ps` 确认旧组件停止。
2. **执行离线恢复**：运行 `snapshot restore` 将快照解包至新目录（如 `/var/lib/etcd-restore`），确保目录权限归属正确。
3. **切换数据目录**：保留旧 `/var/lib/etcd` 备份（如重命名为 `/var/lib/etcd.old`），将新目录移至 `/var/lib/etcd` 或同步更新 `etcd.yaml` 中 `volumes.hostPath.path`。
4. **恢复控制面清单**：把移走的静态 Pod 清单放回 `/etc/kubernetes/manifests/`，kubelet 会自动拉起 `etcd` 与 `kube-apiserver`。
5. **端到端验证**：等待 30–60 秒后执行 `kubectl get nodes`、`kubectl get pods -A`，确认快照时刻存在的资源全部回归且状态健康。

### 18.4.3 “恢复会丢失什么”与验证闭环

**恢复的本质是“时间倒流到快照时刻”**：快照之后创建/修改的 Deployment、ConfigMap、Secret、PVC 元数据等**全部会丢失**。此外，**etcd 只存集群元数据，不存 PV 中的业务文件或数据库行数据**。

- 因此，恢复前必须权衡：**丢几分钟~几小时的集群配置变更** vs **整个集群控制面不可用**；同时应确认是否有配合的 PV 快照/Velero 备份来对齐应用数据。
- **验证闭环三件套**：`snapshot save`（生成）→ `snapshot status`（校验）→ **定期在隔离环境 `restore` 演练**（验证真正可用）。

!!! abstract "核心认知：没有验证过的备份 = 没有备份"
    每年都有团队在事故发生后才发现 cron 定时备份脚本早已因证书过期静默失败，或者导出的快照文件为 0 字节。**不仅要对备份任务本身配置 Prometheus 告警（如距离上次成功备份 > 24h 告警），更要每季度/每半年真刀真枪演练一次恢复。**

---

## 18.5 控制面高可用与灾备架构（HA / DR）

### 18.5.1 堆叠 etcd vs 外部 etcd 拓扑对比

单控制面集群适合学习测试，但存在明显单点故障：控制面宕机后 `kubectl` 失联、调度停摆、故障节点上的 Pod 无法自愈。生产环境必须部署**多控制面 + 前端负载均衡器（VIP / SLB / HAProxy + Keepalived）**，并按 etcd 部署位置分为两种官方推荐拓扑：

```mermaid
flowchart TB
    subgraph STACKED["方案 A：堆叠 etcd（Stacked etcd · 推荐默认）"]
        LB1["负载均衡 VIP :6443"]
        subgraph CP1["控制面 ×3（控制面与 etcd 同机）"]
            M1["master1\napiserver + cm + sched\n+ etcd-1"]
            M2["master2\napiserver + cm + sched\n+ etcd-2"]
            M3["master3\napiserver + cm + sched\n+ etcd-3"]
        end
        LB1 --> M1
        LB1 --> M2
        LB1 --> M3
        M1 <-->|"Raft"| M2
        M2 <-->|"Raft"| M3
        M1 <-->|"Raft"| M3
    end

    subgraph EXTERNAL["方案 B：外部 etcd（External etcd · 大规模/高隔离）"]
        LB2["负载均衡 VIP :6443"]
        subgraph CP2["无状态控制面 ×3"]
            A1["master1\napiserver + cm + sched"]
            A2["master2\napiserver + cm + sched"]
            A3["master3\napiserver + cm + sched"]
        end
        subgraph ET["独立 etcd 集群 ×3/5（专用 SSD 节点）"]
            E1[("etcd-1")]
            E2[("etcd-2")]
            E3[("etcd-3")]
        end
        LB2 --> A1
        LB2 --> A2
        LB2 --> A3
        A1 & A2 & A3 -->|"TLS :2379"| E1 & E2 & E3
        E1 <-->|"Raft"| E2
        E2 <-->|"Raft"| E3
        E1 <-->|"Raft"| E3
    end

    style STACKED fill:#F8FAFC,stroke:#94A3B8,stroke-width:1.5px
    style EXTERNAL fill:#F8FAFC,stroke:#94A3B8,stroke-width:1.5px
    style LB1 fill:#FFF3E0,stroke:#E08A3C
    style LB2 fill:#FFF3E0,stroke:#E08A3C
    style CP1 fill:#E8F4FD,stroke:#4A90D9
    style CP2 fill:#E8F4FD,stroke:#4A90D9
    style ET fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：无论采用哪种拓扑，**所有 `kubectl` 与 Worker 节点都只连接统一的 `--control-plane-endpoint`（VIP:6443）**。`kube-controller-manager` 与 `kube-scheduler` 内置 **Leader 选举**（同一时刻仅 1 个 Active，其余 Standby，主节点挂掉秒级切换），而 `kube-apiserver` 本身是无状态的，可全部 Active 并发承载请求。

| 对比维度 | 堆叠 etcd（Stacked etcd） | 外部 etcd（External etcd） |
|:---|:---|:---|
| **所需机器数** | 至少 **3 台**（控制面与 etcd 共用） | 至少 **6 台**（3 台控制面 + 3 台独立 etcd） |
| **部署与运维复杂度** | 低（`kubeadm init --control-plane-endpoint` 原生一键集成） | 高（需单独规划、安装、升级与监控 etcd 集群） |
| **故障耦合度** | 中：损失 1 台控制面节点，同时损失 1 个 etcd 成员 | 低：控制面节点与数据存储完全隔离，apiserver 负载波动不抢占 etcd 磁盘 IO |
| **典型适用场景** | **绝大多数中大型生产自建集群** | 超大规模集群（数千节点/高 QPS 写入）、对存储 IO 与故障域隔离有极致要求 |

> **决策逻辑**：**常规生产集群优先选“堆叠 etcd”**（省一半机器、运维路径最短，配独立 NVMe 数据盘给 `/var/lib/etcd` 即可）；只有集群规模与写入压力大到控制面 CPU/内存明显干扰 etcd fsync 延迟时，才拆分为“**外部 etcd**”。

### 18.5.2 etcd Raft 共识：为什么必须是奇数节点

etcd 底层使用 **Raft 共识算法**：每次写操作必须获得集群中**多数派**（超过一半，即 `floor(N/2) + 1`）节点持久化确认后才算提交。因此 `N` 节点集群最多只能容忍 `(N - 1) / 2` 台节点同时故障（向下取整）：

| etcd 节点数 `N` | 多数派要求（Quorum） | 可容忍故障节点数 | 工程评估 |
|:---:|:---:|:---:|:---|
| **1 节点** | 1 | **0** | 仅适合单机实验/教学 |
| **3 节点** | 2 | **1** | **生产默认甜点值** |
| **4 节点** | 3 | **1**（挂 2 台即失 majority） | **最差选择**：花 4 台成本，容错数与 3 节点完全一样，且写确认还更慢 |
| **5 节点** | 3 | **2** | 超大规模/跨 3–5 故障域核心集群 |
| **7 节点** | 4 | **3** | 极端高可用场景（写延迟增大，通常不推荐超过 5） |

> 记住这个结论：**4 节点 etcd 不会比 3 节点更可靠**。因为 3 节点容忍 1 台挂、4 节点同样只容忍 1 台挂（剩 2 台不构成超过一半），多加那 1 台不仅白花钱，还增加 Raft 日志复制开销。

### 18.5.3 灾备等级（RTO / RPO）与故障域设计

**故障域**（Failure Domain）从小到大分为：容器 → Pod → 节点 → 机架 → 可用区（AZ）→ 区域（Region）。高可用设计的基本原则是：**任何一个单一故障域失效，都不应导致核心业务完全不可用**（控制面跨 2–3 个 AZ，核心业务 Pod 配合第 6 章 `topologySpreadConstraints` 跨 AZ 打散）。

| 灾备等级 | RTO（恢复时间目标） | RPO（数据丢失目标） | 典型实现方案 |
|:---|:---:|:---:|:---|
| **L1 基础级** | `< 4h` | `< 24h` | 每日 etcd 快照 + 异地对象存储归档（§18.4） |
| **L2 标准级** | `< 1h` | `< 1h` | 高频 etcd 快照 + CSI `VolumeSnapshot`（第 11 章）+ **Velero** 应用级灾备 |
| **L3 高级** | `< 15min` | `≈ 0` | 多集群主备架构 + 数据库主从/异步复制 + 全局 DNS / GSLB 切换 |
| **L4 同城双活** | `≈ 0` | `0` | 跨 AZ 多活集群 + 多活存储/数据库 + 实时流量调度 |

### 18.5.4 Velero 应用级灾备（补齐 etcd 快照盲区）

**etcd 快照只保护“集群定义本身”**，无法满足“只恢复某个被误删的业务命名空间”或“把一整套带数据的应用迁移到另一个新集群”。**Velero** 正是为此而生的云原生应用级灾备工具：

```mermaid
flowchart LR
    subgraph SRC["源集群（prod）"]
        OBJ["Kubernetes 资源对象\nDeployment / Service /\nConfigMap / Secret / PVC"]
        PV["业务持久卷数据\n（PV / 云盘 / 本地卷）"]
    end
    VEL["Velero 控制器\n（定时 Schedule / 钩子）"]
    OBJ --> VEL
    PV -->|"CSI VolumeSnapshot\n或内置文件系统备份"| VEL
    VEL -->|"加密归档"| S3[("异地对象存储\nS3 / OSS / MinIO")]
    S3 -->|"按 Namespace / Label\n精准恢复或跨集群迁移"| DST["目标集群（灾备 / 新集群）"]

    style SRC fill:#E8F4FD,stroke:#4A90D9
    style VEL fill:#FFF3E0,stroke:#E08A3C
    style S3 fill:#F5F5F5,stroke:#666666
    style DST fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**etcd 快照保“集群底座”，Velero 保“业务应用”**。当某个团队误删了 `payment` 命名空间里的全套对象和数据时，你不可能把整个集群的 etcd 回滚回去（那会连累其他所有团队）——此时用 Velero 执行命名空间级 `velero restore` 即可精准还原。L2 及以上生产集群通常同时部署 **etcd 快照 + Velero**。

---

## 18.6 生产运维日历（SRE 例行动作）

把“该做的事”固定为制度化的运维日历，是避免故障累积的关键（与第 20 章 SRE 规范联动）：

| 周期 | 运维巡检 / 执行项 | 达标标准与关联工具 |
|:---:|:---|:---|
| **每日** | 告警收敛巡检、CrashLoop / Pending 异常 Pod 扫描、备份任务成功状态核对 | Prometheus / Alertmanager + 自动化巡检，确认无静默失败的备份 |
| **每周** | 节点 CPU/内存利用率与 `requests` 水位复盘、磁盘/inode 与容器镜像垃圾清理趋势 | `kubectl top` + Grafana 容量大盘；防止触发 `DiskPressure` 驱逐 |
| **每月** | **控制面证书有效期检查**、etcd DB 大小监控与必要时的碎片整理（defrag） | 剩余 `< 90 天` 启动续期（`kubeadm certs check-expiration`，见第 14 章与实验 18 Lab 4）；etcd DB 默认配额 2 GiB，接近上限及时告警清理历史 revision |
| **每季度** | 容器镜像漏洞扫描、RBAC 权限审计、弃用 API 清单扫描 | Trivy + `kubectl auth can-i` + `kubent` / `pluto` |
| **每半年** | **灾备恢复演练**（etcd 快照恢复 + Velero 跨命名空间/跨集群恢复） | 记录真实耗时，验证 RTO / RPO 满足业务承诺 |
| **按需（半年~1 年）** | Kubernetes 次版本升级（`v1.37 → v1.38`，绝不跳版本）+ Addons 同步 | 必须先走完 staging 集群验证，再进入生产分批维护窗口 |

!!! info "排障关联：etcd 数据库写满告警（`mvcc: database space exceeded`）"
    etcd 是 MVCC 键值库，每一次对象变更都会留下历史版本；默认空间上限通常为 `2 GiB`。若集群内存在频繁更新的大对象或死循环控制器，etcd 空间耗尽后会**进入只读告警状态（NOSPACE alarm）**，全集群无法创建/修改任何资源！标准恢复思路是：定位并止住高频写入源 → 执行 `compact`（压缩旧 revision）→ 逐节点执行 `defrag`（整理磁盘碎片释放空间）→ `alarm disarm` 解除只读锁。

---

## 18.7 节点弹性与资源治理（运维视角）

### 18.7.1 节点自动扩缩：Cluster Autoscaler vs Karpenter

第 7 章讲解了 **Pod 级**扩缩容（HPA / VPA / In-Place Vertical Scaling）；当集群所有节点都塞满、新 Pod 因 `Insufficient cpu/memory` 卡在 `Pending` 时，就需要**节点级**自动扩缩器按需拉起或回收云主机节点。目前主流方案有 **Cluster Autoscaler（CA）** 与 **Karpenter**：

| 对比维度 | Cluster Autoscaler（CA） | Karpenter |
|:---|:---|:---|
| **底层调度抽象** | 绑定云厂商预定义的**节点组（NodeGroup / ASG / MIG）** | **无节点组（Group-less）**：直接监听 Pending Pod 需求，按需实时挑选最优机型 |
| **机型与 Spot 混部灵活性** | 较低：通常需为不同 CPU/内存/GPU/架构维护多个独立节点组 | 极高：通过 `NodePool` + `EC2NodeClass` 等声明约束，自动匹配最便宜且刚好的实例规格（含 Spot/按量混部） |
| **扩容速度** | 较慢（需经过云厂商 ASG 扩组 → 节点注册链路，常需 2–4 分钟） | 快（直调云实例 API，通常 40–60 秒拉起并就绪，适合突发大流量与 AI 批处理） |
| **缩容与碎片整合** | 支持空闲节点回收与简单缩容 | 内置 **Consolidation（碎片整合）**：自动将低利用率节点上的 Pod 迁移合并，或把大机型原地替换为更便宜的小机型，显著降本 |
| **多云与自建支持** | 成熟覆盖 AWS / GCP / Azure / 阿里云 / 华为云等几乎所有云平台 | 原生源自 AWS EKS，已逐步拓展支持 Azure AKS / OCI 等多云生态 |

> **决策逻辑**：**多云通用托管集群或对节点规格高度规整的场景，选 Cluster Autoscaler**（心智简单、生态覆盖最全）；**AWS / 大规模弹性波动 / 重度依赖 Spot 降本或 GPU 异构混部的集群，优先评估 Karpenter**（扩容更快、碎片整合省钱显著）。自建裸机集群则依赖提前预留物理冗余 + 完善的维护窗口管理。

### 18.7.2 命名空间配额巡检与僵尸对象清理

运维日常资源治理同样依赖例行动作（机制详见第 7 章）：

- **配额水位巡检**：定期检查 `kubectl get resourcequota -A`，提前识别 `used` 接近 `hard` 上限的业务命名空间，避免发版时突然撞到 `exceeded quota`。
- **历史垃圾清理**：定期检查并清理已完成或失败残留的 Pod（尤其是未配置 `successfulJobsHistoryLimit` / `failedJobsHistoryLimit` / `ttlSecondsAfterFinished` 的 Job 与 CronJob），防止 etcd 对象膨胀。
- **成本与容量分账**：按命名空间聚合 `requests` 与实际用量（`kubectl top` + Prometheus 趋势），识别长期“申请 4 核只用 0.1 核”的资源浪费团队，推动合理收紧配额或开启 VPA / 原地垂直扩缩。

---

## 18.8 实验演练指引

本章配套 [实验 18“集群维护、升级与 API 迁移”](../manual/18-cluster-maintenance.md)（共 5 个 Lab）：

- **Lab 1 etcd 备份与恢复（必做）**：完整实操 `snapshot save` / `status` / `restore` 五步流程与恢复后验证（§18.4）
- **Lab 2 `kubeadm` 集群升级（必做）**：先升 `kubeadm` → 控制面 `upgrade apply` → Worker 逐台 `drain` / `upgrade node` / `uncordon`（§18.3）
- **Lab 3 节点维护综合演练（必做）**：完整执行 `cordon` → `drain` → 维护 → `uncordon`，验证 PDB 保护效果（§18.2）
- **Lab 4 证书续期演练（可选·进阶）**：`kubeadm certs check-expiration` 体检、`renew all` 续期、重启控制面静态容器加载新证书与更新 `admin.conf`（§18.6）
- **Lab 5 Kubernetes API 弃用检测与旧清单迁移（推荐）**：复现 `batch/v1beta1` CronJob 与 `networking.k8s.io/v1beta1` Ingress 在 v1.38 下的拒绝报错，使用 `kubectl api-resources` / `explain` / `pluto` / `kubectl-convert` 完成检测、迁移与 `v1` 应用验证（§18.3.7）

> 教学建议：Lab 1–3 直接对应 CKA 高频实操题（备份恢复、集群升级、节点排空），Lab 5 直接对应 CKAD 域 3 必考题（废弃 API 识别与清单迁移），建议按需全部亲手敲通。

---

## 本章小结

- **运维 = 受控流程**：牢记“先备份再动集群、先演练再上生产”两条铁律，把维护、升级、备份与治理固定进制度化流程。
- **节点维护**：`cordon`（挡新）→ `drain`（Eviction 排空，PDB 保护 + 优雅终止）→ 维护 → `uncordon`；理解 `--ignore-daemonsets`、`--delete-emptydir-data`、`--force` 与 `--disable-eviction` 的精确语义，避免误操作。
- **集群升级（`v1.37 → v1.38`）**：严格遵守“升级前备份 → `kubeadm` 先升 → 首控制面 `apply` → 其余控制面/Worker `upgrade node` → Addons 同步核对”顺序；严守版本偏斜策略，**绝不跳次要版本升级**。
- **API 弃用与清单迁移**：区分 Alpha / Beta / GA 的生命周期边界，掌握常见移除 GVK 对照表（Ingress / CronJob / PDB / HPA / CRD / FlowControl），升级前常态化用 `pluto` 扫描并结合 `kubectl api-resources` / `explain` / `kubectl-convert` 安全迁移。
- **etcd 灾备与 HA**：落实“备份 + `status` 校验 + 定期 `restore` 演练”三件套；掌握**堆叠 etcd vs 外部 etcd** 拓扑选型与 Raft 奇数节点原理（`3 / 5 / 7`，容错 `(N-1)/2`）；**etcd 保集群状态，Velero 保业务应用**。
- **弹性与治理**：结合 Cluster Autoscaler / Karpenter 选型、运维日历与配额巡检，形成长期稳健运营闭环。

**衔接下一章**：第 19 章进入可观测性体系（指标、日志、事件与分布式追踪）——集群运行得好不好、资源水位够不够、变更有没有引发异常，全靠数据说话；第 20 章将汇总为完整的分层排障与 SRE 可靠性工程。

## 思考题

1. 为什么维护节点要“先 `cordon` 再 `drain`”而不是直接 `drain`？遇到 `cannot delete Pods with local storage` 和 PDB 拦截分别应如何处理？

    ??? success "查看参考答案"
        `cordon` 先“挡新”（打上 `SchedulingDisabled`，阻止新 Pod 调度进来且不影响存量业务），`drain` 再“排空”（通过 Eviction API 逐个优雅迁移存量 Pod）。分开执行能避免排空期间新 Pod 不断调度上来导致震荡，并给运维留出观察窗口（§18.2.1）。遇到 `cannot delete Pods with local storage`，须先确认该 Pod 的 `emptyDir` 数据属于临时可重建数据，再加 `--delete-emptydir-data`；遇到 PDB 拦截（`ALLOWED DISRUPTIONS = 0`），应优先排查原因（等新副本 `Ready` 或检查是否单副本误配了 `minAvailable: 1`），不要随意使用 `--disable-eviction` 绕开保护（§18.2.2–18.2.3）。

2. 升级 Worker 节点时为什么要逐台（或小批次）而不是全部一起升？

    ??? success "查看参考答案"
        逐台升级保证任何时刻集群只损失 1 台节点的计算容量，业务无感迁移（§18.3.3）。每台按 `drain` → 升级 `kubeadm/kubelet/kubectl` → `kubeadm upgrade node` → 重启 `kubelet` → `uncordon` 执行，叠加多副本、PDB 驱逐保护与优雅终止三层保障；若全部同时升级，将瞬间丢失全部 Worker 容量，导致业务全量中断。

3. 为什么 `kubeadm` 不能跨次要版本升级？从 `v1.36` 升到 `v1.38` 应该怎么规划？

    ??? success "查看参考答案"
        因为 Kubernetes 版本偏斜策略限制控制面与节点间、以及控制面组件之间的兼容性窗口，API 存储版本迁移和弃用字段处理只保证跨 1 个次要版本平滑过渡（§18.3.1）。从 `v1.36` 升到 `v1.38` 必须分两步走：`v1.36 → v1.37 → v1.38`，每次升级前备份 etcd、执行 `kubeadm upgrade plan` 并核对 Addons 与弃用 API 清单。

4. etcd 快照恢复后，“丢失”的是什么？为什么说“etcd 快照保集群底座，Velero 保业务应用”？

    ??? success "查看参考答案"
        恢复意味着把集群状态回滚到快照时刻，**丢失的是快照之后的所有集群对象变更**（如新建/修改的 Pod、ConfigMap、Secret 等）（§18.4.3）。升级失败回滚时可以接受，因为“丢几分钟配置变更”远优于“集群控制面瘫痪”。etcd 只保存集群元数据，不保存 PV 里的业务数据，也无法单独无损回滚某一个命名空间；**Velero** 同时备份资源对象与 PV 数据，支持按命名空间精细恢复与跨集群迁移（§18.5.4）。

5. 4 节点 etcd 比 3 节点更可靠吗？为什么？

    ??? success "查看参考答案"
        **不是**，4 节点与 3 节点容错能力完全相同，反而多花成本并增加 Raft 写延迟（§18.5.2）。etcd 的 Raft 共识要求写操作获得多数派确认（超过一半）：3 节点允许挂 1 台（剩 2/3 仍为多数派）；4 节点挂 2 台后仅剩 2/4，不再构成多数派，集群变为只读/不可用。`N` 节点可容忍 `(N-1)/2` 台故障（向下取整），因此生产只选 3 / 5 / 7 奇数节点。

6. “没有验证过的备份 = 没有备份”——怎么才算真正“验证过”？

    ??? success "查看参考答案"
        必须形成“**生成 + 校验 + 演练**”闭环（§18.4.3）：① `snapshot save` 定时生成并异地加密存储（同时监控备份任务成功指标）；② `snapshot status` 校验快照完整性（Hash / Revision / Total Keys / Size）；③ 定期在隔离环境实际执行一次 `snapshot restore` 演练（对应实验 18 Lab 1 五步走查），确认 RTO / RPO 真实达标。

7. Cluster Autoscaler 与 Karpenter 在扩缩容机制上最核心的区别是什么？分别适合什么场景？

    ??? success "查看参考答案"
        Cluster Autoscaler 绑定云厂商预定义的**节点组**（ASG/MIG）进行扩缩，多云兼容性最成熟，适合节点规格规整的通用托管集群；Karpenter 采用**无节点组**（Group-less）设计，直接根据 Pending Pod 需求实时挑选最优机型与 Spot 实例，扩容更快且内置碎片整合（Consolidation）降本能力，适合流量剧烈波动、重度使用 Spot 或异构 GPU 混部的集群（§18.7.1）。

8. 某业务升级至 Kubernetes v1.38 后，原本存放在集群里的旧版 Ingress 对象仍能正常转发流量，但 CI/CD 流水线执行 `kubectl apply -f ingress.yaml` 却报错 `no matches for kind "Ingress" in version "networking.k8s.io/v1beta1"`。原因是什么？该如何安全排查与迁移？

    ??? success "查看参考答案"
        原因在于 Kubernetes 的 **Round-trip 往返转换机制**与 API 移除规则（§18.3.7）：存量对象在升级前已写入 etcd，升级后集群会通过存储版本转换继续对外提供 `networking.k8s.io/v1` 视图，因此业务流量不受影响；而外部 Git 仓库中的 YAML 写死了已在 `v1.22` 移除的 `networking.k8s.io/v1beta1`，API Server 不再提供该 REST 路径，所以直接拒绝写入。排查与迁移步骤：① 用 `pluto detect-files` 扫描全部待发布清单与 Helm Chart，定位所有废弃/已移除 GVK；② 用 `kubectl api-resources | grep ingress` 与 `kubectl explain ingress.spec.rules.http.paths --api-version=networking.k8s.io/v1` 核对目标版本及必填字段变更（如新增 `pathType`、`serviceName/servicePort` 改为 `service.name`/`service.port.number`、`ingressClassName` 替代旧注解）；③ 可先用 `kubectl-convert` 辅助转换，再逐项人工复核语义差异，最后执行 `kubectl apply --dry-run=server` 与 `kubectl diff` 验证无误后再正式上线。

!!! tip "CKA / CKAD / CKS 考点标注"

    - **CKA（域 1 架构与配置 25% · 域 5 排障 30%）**：`etcdctl snapshot save / status / restore`、`kubeadm upgrade plan / apply / node`（**只有首控制面用 `apply`，其余一律用 `node`**）、`kubectl cordon / drain / uncordon`、`kubectl get pdb -A`、版本偏斜策略、堆叠 vs 外部 etcd、Raft 奇数节点与 `drain` 阻塞排障
    - **CKAD（域 3 应用可观测与维护 15%）**：识别并修复废弃/已移除 `apiVersion` 的旧清单（`batch/v1beta1` CronJob、`networking.k8s.io/v1beta1` Ingress、`policy/v1beta1` PDB、`autoscaling/v2beta2` HPA 等），熟练组合 `kubectl api-resources`、`kubectl api-versions`、`kubectl explain`、`kubectl-convert` 与 `pluto`
    - **CKS（域 6 监控、日志与运行时安全）**：定期执行集群升级（及时修补控制面 CVE 漏洞）与 API 弃用清零，将 `pluto` 等静态检测纳入 CI/CD 安全门禁
