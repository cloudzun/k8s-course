# 第 3 章 集群安装与配置

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · containerd 2.4.x · Calico v3.32.4</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKA · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2h + 搭建实验 3h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch01-containers-and-cloud-native/">第 1 章</a> · <a href="../ch02-kubernetes-overview-and-architecture/">第 2 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/03-cluster-installation/">实验 03 集群安装</a> · <a href="../../manual/18-cluster-maintenance/">实验 18 维护</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1（25% · 最高权重） / CKS 域 1（二进制校验与安全基线）</span></div>
</div>

> 本章系统拆解 **Kubernetes v1.38** 集群从零落地的**原理、架构规划与选型决策**——第 2 章认识的每个组件（`kube-apiserver`、`etcd`、`kube-scheduler`、`kubelet`、`containerd`、CNI），都会在本章说清“为什么这么配、底层怎么初始化、踩坑根因是什么”。具体命令行步骤与国内镜像脚本统一收拢在实验手册 [实验 03“Kubernetes 集群安装与配置”](../manual/03-cluster-installation.md)。

## 学习目标

学完本章，你应该能够：

1. 对比三种集群部署形态（云托管 / 轻量单机 / `kubeadm`），给出学习与生产的选型逻辑
2. 完成安装前的四大规划（集群形态、版本锁齐、三网段不重叠、系统前置与内核调优）以及生产容量基线推演
3. 理解 **etcd 性能底线**与控制面高可用（Stacked vs External）拓扑架构
4. 解释为什么 Kubernetes v1.24+ 移除 `dockershim` 并全面采用 `containerd 2.2`，掌握 **cgroup v2 + `SystemdCgroup = true`** 在 containerd 2.x 中的强校验要求
5. 完整描述 `kubeadm init`（v1.38 / `v1beta4`）七步初始化原理、静态 Pod 引导与失败排查思路
6. 解释工作节点 `kubeadm join` 的 `token` + CA hash + TLS Bootstrap 互信机制
7. 对比主流 CNI 插件（Calico v3.32+ / Cilium / Flannel），说明“为什么装完 CNI 节点才 `Ready`”及 Pod 网段一致性铁律
8. 掌握国内环境镜像拉取受阻的三类根因解法（换仓库 / 本地注入 `pause` / 镜像加速）及装完后的四层验收标准
9. 掌握在安装与升级集群前校验平台二进制文件完整性（`sha512sum` / `sha256sum` 与 APT GPG 签名验证）的方法，防范软件供应链投毒

---

## 3.1 安装方式的抉择：为什么选择 kubeadm

搭建 Kubernetes 集群有三类主流途径，理解各自的工程定位与可见度差异，才能在学习与生产中做对选择：

| 部署方式 | 代表工具 / 服务 | 核心优势 | 主要局限 | 推荐定位 |
| :--- | :--- | :--- | :--- | :--- |
| **云托管集群** | EKS / GKE / AKS / ACK | 一键创建，控制面由云厂商托管、自动升级修复 | 控制面是黑盒，无法亲历底层组件与排障 | **企业生产上云首选**（非学习底层首选） |
| **轻量单机方案** | minikube / kind / k3s | 秒级启动，单机资源占用低，CI 测试极方便 | 与真实多节点生产拓扑、网络和存储差异明显 | **本地开发调试、快速验证** |
| **标准自建工具** | **`kubeadm`**（本课程） | 官方标准、过程透明、可扩展至 3 控制面 HA | 需自行规划主机、证书续期与 `etcd` 备份 | **系统学习 + 私有化生产 + CKA 必考** |

!!! abstract "决策逻辑"
    学习阶段必须选择“过程完全透明”的工具——**`kubeadm`** 用一条 `kubeadm init` 初始化完整控制面、一条 `kubeadm join` 加入工作节点，把第 2 章讲过的证书、静态 Pod、`etcd`、`kube-proxy`、CoreDNS 逐一呈现在你面前；云托管服务把这些全部隐藏了，遇到故障无从下手。

---

## 3.2 安装前必须规划的四大决策

动手执行任何安装命令前，先拍板以下四个基础决策，避免装到一半推倒重来。

### 3.2.1 集群形态与节点资源

- **单节点**：1 台机器身兼控制面与工作节点——入门体验够用，但无法演练跨节点调度、故障漂移与真实跨机 CNI 路由。
- **标准 3 节点（本课程）**：1 控制面 + 2 工作节点——完整覆盖跨节点调度、滚动更新、反亲和打散、CNI 互通与节点维护，是教学与实验的黄金形态。
- **生产高可用（HA）**：**3 个控制面节点**（满足 `etcd` Raft 多数派容错）+ 前端负载均衡（HAProxy + Keepalived / 云 LB）+ N 个工作节点（详见 §3.2.6）。

> **资源底线**：实验节点每台至少 **2 核 / 2GB 内存 / 20GB 磁盘**（推荐 **4 核 / 8GB / 40GB SSD** 跑实验 09–23 更从容）。**硬性前提：所有节点之间内网互通，且延迟稳定。**

### 3.2.2 版本策略与三件套对齐

- **统一基线**：本课程全面对齐 **Kubernetes v1.38**（配套 `containerd 2.2.x`、Calico `v3.32+`、Envoy Gateway `v1.10`）。
- **三件套同版本**：每台节点上的 `kubeadm`、`kubelet`、`kubectl` 必须严格锁定在同一版本（如 `1.38.x`），装完立即用 `apt-mark hold kubelet kubeadm kubectl` 锁死，防止系统自动 `apt upgrade` 悄悄拉跨集群。
- **版本偏斜窗口（Version Skew）**：控制面组件与 Worker `kubelet` 允许相差最多 **1 个次要版本**（例如 v1.38 控制面可纳管 v1.37 Worker），但新装集群强烈建议全员一致。

### 3.2.3 网络规划：三个网段绝对不能重叠

集群内部同时运行着三个独立的 IP 地址空间，规划时**必须两两互不重叠**：

| 网段类型 | 参数 / 来源 | 本课程规划 | 重叠后果 |
| :--- | :--- | :--- | :--- |
| **节点网段（物理/内网）** | 宿主机真实网卡 IP | `192.168.0.0/24` | 基础设施物理层，不可随意变动 |
| **Pod 网段** | `--pod-network-cidr` | `10.244.0.0/16` | 若与节点网段重叠，内核路由将把 Pod IP 误发往物理网关导致全网错乱 |
| **Service 网段** | `--service-cidr` | `10.96.0.0/12`（默认） | 若与前两者重叠，ClusterIP DNAT 会劫持真实主机或 Pod 流量 |

!!! warning "生产避坑：云主机内网常见冲突"
    不少私有云与办公网主机本身就在 `10.244.x.x` 或 `192.168.x.x` 网段。如果宿主机内网恰巧用了 `192.168.0.0/16`，**切忌**再把 Pod 网段配成 `192.168.0.0/16`（旧版 Calico 官方示例默认恰恰是 `192.168.0.0/16`！）。动手前务必先用 `ip addr` 看清宿主机网段，再挑一个彻底错开的 RFC 1918 私有网段（如 `10.244.0.0/16` 或 `172.16.0.0/16`）。

### 3.2.4 环境前置条件（逐项讲清“为什么”）

- **关闭 Swap 交换分区**：`kubelet` 依赖 Linux cgroups 精确计算 Pod 内存用量并执行驱逐与 OOM 保护；启用 Swap 会使内存超限失真（数据被换出到慢速磁盘而非立即触发限制），因此 `kubeadm` 预检默认直接拒绝开启 Swap 的节点（需注释 `/etc/fstab` 并执行 `swapoff -a`）。
- **加载 `overlay` 内核模块**：第 1 章讲过的镜像分层文件系统 **OverlayFS** 依赖该模块，缺少它 `containerd` 无法挂载容器根文件系统。
- **加载 `br_netfilter` 内核模块**：让经过 Linux 网桥的二层流量同样经过 `iptables` / `nftables` 过滤链路——Service 转发与 CNI 的 `NetworkPolicy` 都依赖此参数。
- **开启 `net.ipv4.ip_forward = 1`**：允许 Linux 内核作为路由器转发数据包，是跨节点 Pod 通信与 ClusterIP DNAT 转发的前提。
- **确认启用 cgroup v2**：Kubernetes v1.38 已全面以 **cgroup v2** 为生产基线（cgroup v1 已处于弃用/移除阶段）。在所有节点执行 `stat -fc %T /sys/fs/cgroup/`，必须输出 `cgroup2fs`。
- **主机名唯一与 `/etc/hosts` 互通**：`kubeadm` 默认以节点主机名生成 Node 对象名并参与 TLS 证书主题校验，各节点必须主机名唯一且能相互解析。
- **时间同步（NTP / chrony）**：控制面组件依赖双向 TLS 证书有效期与 `etcd` Raft 租约，节点时钟漂移过大将直接引发证书校验失败或选主异常。

### 3.2.5 设计指南：集群容量规划与内核调优基线

从“业务规模”反推“集群规格”，是架构师与资深运维的基本功：

**节点规格选型建议**：

- **控制面节点**：小型（<50 节点）`4C / 8G / 50G SSD`；中型（50–200 节点）`8C / 16G / 100G SSD`；大型（200+ 节点）`16C / 32G / 200G SSD`（且 `etcd` 建议独立部署）。
- **Worker 节点**：通用微服务 `8C / 32G`；计算密集 `16C / 32G`；内存/JVM 密集 `8C / 64G`；AI 推理按 GPU 独立节点池规划。
- **三条黄金法则**：① 宁可多台小规格，不要少量巨无霸（降低单节点故障爆炸半径）；② 默认单节点上限 **110 个 Pod**；③ 预留 `kube-reserved` + `system-reserved` 约占节点总资源 15%–20%，防止业务挤垮 `kubelet` 与 `containerd`。

**CIDR 容量推演（Pod 网段 vs 集群规模）**：

| Pod 网段 | 每节点分配子网 | 理论最大节点数 | 理论最大 Pod 数 | 适用规模 |
| :--- | :---: | ---: | ---: | :--- |
| `/16`（如 `10.244.0.0/16`） | `/24`（254 可用 IP） | 256 | 65,536 | 中小型集群、教学与常规生产 |
| `/14` | `/24` | 1,024 | 262,144 | 中大型企业生产集群 |
| `/12` | `/24` | 4,096 | 1,048,576 | 超大规模多租户平台 |

> 决策要点：Service CIDR 用 `/12`（可承载百万级 IP，常规 `10.96.0.0/12` 或 `/16` 足够）；**Pod CIDR 必须按“峰值节点数 × 每节点预留子网”反推**——切忌小气给 `/24`，否则加到第 2 台节点就没 IP 可分了。

**生产节点内核调优基线（`sysctl`）**：

```text
fs.inotify.max_user_watches      = 524288    # 大量 ConfigMap/Secret 挂载与日志采集必备
fs.file-max                      = 1048576   # 支撑高并发连接与大量容器文件句柄
net.netfilter.nf_conntrack_max   = 1048576   # 防止海量短连接/Service 打满 conntrack 丢包
net.ipv4.tcp_keepalive_time      = 600       # 加速僵尸 TCP 连接回收
vm.max_map_count                 = 262144    # Elasticsearch / OpenSearch 等中间件前置要求
```

### 3.2.6 设计指南：etcd 性能基线与控制面高可用（HA）拓扑

`etcd` 是整个集群唯一的“记忆中枢”，它对**磁盘 `fsync` 延迟极度敏感**——生产必须使用 **NVMe / 高性能 SSD**（要求 `p99 fsync` 延迟 `< 10ms`，IOPS `≥ 3000`）。严禁把生产 `etcd` 放在普通机械盘或超卖严重的小盘上，否则高写入下会频繁触发 Raft 心跳超时与重新选主，导致整个 `kube-apiserver` 卡顿。

> **容量红线**：`etcd` 默认存储配额仅 **2GB**（最大建议不超过 **8GB**），超限会触发 `NOSPACE` 告警并切为只读模式。生产必须定期执行快照备份、压缩（`compact`）与碎片整理（`defrag`）（第 18 章详解）。

生产环境部署 **3 节点控制面高可用（HA）** 有两种经典拓扑：

```mermaid
flowchart TB
    LB["外部/虚拟负载均衡 VIP\n（HAProxy + Keepalived / 云 LB :6443）"]

    subgraph STACKED["方案 A：堆叠式拓扑 Stacked etcd（kubeadm 默认 · 省机器）"]
        direction LR
        S1["Control Plane 1\napiserver + etcd-1\nscheduler + cm"]
        S2["Control Plane 2\napiserver + etcd-2\nscheduler + cm"]
        S3["Control Plane 3\napiserver + etcd-3\nscheduler + cm"]
        S1 <-->|"Raft 2380"| S2
        S2 <-->|"Raft 2380"| S3
        S1 <-->|"Raft 2380"| S3
    end

    subgraph EXTERNAL["方案 B：外部独立式拓扑 External etcd（故障域隔离 · 超大规模首选）"]
        direction LR
        C1["CP-1\napiserver"]
        C2["CP-2\napiserver"]
        C3["CP-3\napiserver"]
        E1[("etcd-1")]
        E2[("etcd-2")]
        E3[("etcd-3")]
        C1 & C2 & C3 -->|"2379"| E1 & E2 & E3
        E1 <-->|"Raft 2380"| E2 <-->|"Raft 2380"| E3
    end

    LB --> S1 & S2 & S3
    LB -. "或指向" .-> C1 & C2 & C3

    style LB fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style STACKED fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style EXTERNAL fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style E1 fill:#FFF3E0,stroke:#E08A3C
    style E2 fill:#FFF3E0,stroke:#E08A3C
    style E3 fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：**无论哪种拓扑，`etcd` 都必须部署奇数个节点（3 或 5）**，确保多数派 Quorum（`⌊N/2⌋ + 1`）存活（3 节点容忍挂 1 台，5 节点容忍挂 2 台）。中小规模生产首选**方案 A（Stacked）**，部署与维护成本最低；节点数超过 200 或 I/O 压力极大时再拆分至**方案 B（External）**。

### 3.2.7 部署前校验平台二进制文件完整性（CKS 核心考点）

集群安全的第一道防线始于**第一条安装命令之前**。`kubeadm`、`kubelet`、`kubectl` 与 `containerd` 均运行在宿主机最高权限层（`kubelet` 与 `containerd` 直接以 `root` 管理整机容器与挂载命名空间）。如果在安装或升级前拉取到了被篡改的发行包、遭劫持的镜像站文件，或本地磁盘上的可执行文件被恶意替换，后续所有的 RBAC、NetworkPolicy、PSA 准入控制都将瞬间失守——因为攻击者已站在控制面与运行时的底座之上。

**1. 两种互补的校验机制：APT GPG 签名 vs 官方校验和（`sha512sum` / `sha256sum`）**

很多工程师误以为“用了 `apt-get install` 就绝对安全，不需要再算哈希”，或者相反“有 `sha512sum` 就不用管 GPG 签名”。事实上，二者防护的威胁阶段与信任锚点不同，生产与 CKS 考纲要求理解并组合使用：

| 校验维度 | APT GPG 签名校验（`pkgs.k8s.io`） | 独立哈希校验（`dl.k8s.io` / GitHub Releases） |
| :--- | :--- | :--- |
| **信任锚点** | 官方仓库公钥（`Release.key` → `signed-by` keyring） | 通过 HTTPS 从官方发布源获取的 `.sha512` / `.sha256sum` 文件 |
| **验证对象** | 仓库元数据（`InRelease` / `Packages`）与 `.deb` 安装包来源真实性 | 单个二进制文件或压缩包的精确字节流（抗传输损坏与替换） |
| **典型适用场景** | 使用 `apt` 批量安装/升级 `kubeadm`/`kubelet`/`kubectl` | 直接下载裸二进制、离线气隙包分发、**安装/升级前与巡检期复核已落盘文件** |
| **主要盲区** | 若绕过 `apt` 直接 `curl` 下载或被人为替换 `/usr/bin/*`，APT 不会实时告警 | 若攻击者同时篡改了下载源与同源 `.sha512` 页面（需搭配 HTTPS 证书/多渠道交叉核对与 Sigstore 签名） |

> **关键认知**：APT 的 `signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg` 保证“**你装进来的 `.deb` 包确实来自 Kubernetes 官方发布密钥签发**”（且把该密钥作用域严格限制在 `kubernetes.list` 这一软件源，避免污染全局 APT 信任链）；而 `sha512sum` / `sha256sum` 校验则保证“**即将执行的二进制字节流与官方 `dl.k8s.io` 发行物逐位一致**”。

**2. 官方 `dl.k8s.io` 与 `containerd` 校验方法**

- **Kubernetes 核心二进制（`kubeadm`、`kubelet`、`kubectl`）**：官方在 `https://dl.k8s.io/release/<版本>/bin/linux/amd64/` 下为每个二进制提供配套的 `.sha512` 校验和文件（内容为 128 位十六进制纯摘要，**不含文件名**）。比对时既可将 `sha512sum <二进制>` 的首列输出与 `.sha512` 文本直接 `diff`，也可拼装成 `<摘要>  <路径>`（注意**两个空格**）交给 `sha512sum --check` 自动判定 `OK` 或 `FAILED`。
- **容器运行时（`containerd`）**：官方在 GitHub Releases（`containerd/containerd`）为每个发行压缩包提供同名 `.sha256sum` 文件（如 `containerd-2.4.3-linux-amd64.tar.gz.sha256sum`），使用 `sha256sum --check` 即可验证。
- **安装后核验**：对于通过 `apt` 安装的三件套，除与官方 `.sha512` 交叉比对外，还可用 `dpkg --verify kubeadm kubelet kubectl` 核对本地文件摘要与 APT 安装清单是否一致，防止部署后遭到提权篡改。

```mermaid
flowchart LR
    A["官方发布源\n(pkgs.k8s.io / dl.k8s.io)"] -->|"1. 获取 Release.key\n或 .sha512 / .sha256sum"| B["本地可信校验锚点\n(apt keyring / 摘要文件)"]
    A -->|"2. 下载安装包或裸二进制"| C["待部署产物\n(.deb / tarball / binary)"]
    B --> D{"3. 签名与哈希比对\nGPG / sha512sum / sha256sum"}
    C --> D
    D -->|"通过 (OK)"| E["允许安装或替换\n(/usr/bin/kubeadm 等)"]
    D -->|"不匹配 (FAILED)"| F["立即终止部署\n丢弃文件并审计下载源"]

    style A fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style B fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style C fill:#F5F5F5,stroke:#666666
    style D fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style E fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style F fill:#FDECEA,stroke:#D94F4F,stroke-width:1.5px
```

> 读图要点：**校验必须发生在“执行或覆盖系统路径之前”**。一旦哈希比对返回 `FAILED`，切勿抱侥幸心理重试覆盖，而应立即删除问题文件、核查镜像源/代理/DNS 是否异常，并确认下载渠道的 HTTPS 证书链完好。

!!! warning "生产避坑：哈希不一致的三种常见原因"
    校验 `sha512sum` 出现 `FAILED` 时，不一定都是恶意投毒，应按顺序排查：① **版本或架构不匹配**（例如本机是 `v1.38.0` `arm64`，却拉了 `amd64` 或 `v1.38.1` 的 `.sha512`）；② **国内镜像缓存截断或下载不完整**（检查文件大小与 `curl -fsSL` 退出码，防止把 HTTP 404/502 HTML 错误页存成了 `.sha512`）；③ **发行版二次打包差异**（极少数 OS 维护者或私有镜像会重新编译二进制导致字节流与 `dl.k8s.io` 不同——此时必须回到所属仓库的 GPG 签名与 `dpkg --verify` 链路核实，不可跳过验证）。

---

## 3.3 容器运行时：containerd 2.2 与 cgroup v2 强校验

### 3.3.1 从 `dockershim` 到 `containerd` 的历史演进

第 1 章已剖析 OCI 调用链路。早期 Kubernetes 通过名为 **`dockershim`** 的内置适配层对接 Docker（`kubelet → dockershim → dockerd → containerd → runc`），多出来的 `dockerd` 守护进程既臃肿又增加了故障面。

**转折点（Kubernetes v1.24）**：社区正式**移除 `dockershim`**，不再直接驱动 `dockerd`。而 `containerd` 本身就是 Docker 的底层引擎，由 CNCF 托管并直接实现标准的 CRI（gRPC）接口——少一层抽象就少一个故障点，更轻、更快、更贴近内核。

> **常见误解澄清**：移除 `dockershim` **并不意味着不能用 Docker**。开发机和 CI 流水线依然可以继续用 `docker build` 构建镜像（镜像符合 OCI 标准），集群节点只是把“运行容器”的职责交给了 **`containerd 2.2`**。

### 3.3.2 主流运行时横向对比

| 容器运行时 | 底层隔离机制 | 核心特点 | 适用场景 |
| :--- | :--- | :--- | :--- |
| **`containerd 2.2`（本课程）** | Linux 进程（`runc`） | 轻量、原生 CRI、CNCF 毕业项目、生态最广 | **绝大多数自建与公有云集群默认首选** |
| **`CRI-O`** | Linux 进程（`runc`/`crun`） | 专为 Kubernetes 而生，与 K8s 次版本严格对齐 | Red Hat / OpenShift 生态 |
| **Kata Containers** | 轻量级虚拟机（微内核 VM） | 硬件级强隔离，独立 Guest 内核（开销略增） | 多租户 SaaS、不可信第三方代码沙箱 |
| **gVisor（`runsc`）** | 用户态内核拦截系统调用 | 比 VM 轻量、比纯容器安全隔离强 | 无服务器计算、安全敏感 Web 负载 |

> **决策逻辑**：常规生产无脑选 **`containerd`**；有强合规隔离需求时，可在 `containerd` 之上通过 Kubernetes `RuntimeClass` 局部引入 Kata 或 gVisor（无需整集群替换运行时）。

### 3.3.3 关键配置强校验：`SystemdCgroup = true` 与 containerd 2.x Schema

安装完 `containerd 2.2` 后，最致命、最隐蔽的一处配置坑就是 **cgroup 驱动对齐与配置文件版本差异**：

1. **为什么必须开启 `SystemdCgroup = true`**：Ubuntu 22.04/24.04 等现代 Linux 默认运行在 **cgroup v2** 下并由 `systemd` 统一管理 cgroup 树，而 **`kubelet` 在 v1.22+（尤其 v1.38）默认采用 `systemd` 驱动**。如果 `containerd` 保留默认的 `cgroupfs` 驱动，两边各管一棵树，会导致容器资源 `limits` 失灵，甚至节点在高负载下发生不可预测的 OOM 与 `kubelet` 失稳。
2. **containerd 2.2 的配置文件变化（重要升级坑！）**：`containerd 2.x` 生成的默认配置 `/etc/containerd/config.toml` 已升级为 **`version = 3`**，其插件路径从旧版 1.x 的 `io.containerd.grpc.v1.cri` 更名为 **`io.containerd.cri.v1.runtime`** 和 **`io.containerd.cri.v1.images`**：

```toml
# containerd 2.2 默认配置（version = 3）核心校验片段
version = 3

[plugins.'io.containerd.cri.v1.images'.pinned_images]
  sandbox = "registry.k8s.io/pause:3.10.1"   # 沙箱 pause 镜像（需与 kubeadm/kubelet 期望对齐）

[plugins.'io.containerd.cri.v1.runtime'.containerd.runtimes.runc.options]
  SystemdCgroup = true                       # 必须为 true，与 kubelet 统一使用 systemd cgroup v2 驱动
```

!!! warning "生产避坑：切忌把 containerd 1.x 的旧配置直接贴进 2.2！"
    很多网络老教程仍让你用 `sed` 修改 `config.toml` 中旧版的 `io.containerd.grpc.v1.cri` 路径，在 **containerd 2.2** 里该字段已被废弃或迁移！正确做法是先执行 `containerd config default > /etc/containerd/config.toml`，核对 `version = 3` 结构后再精准开启 `SystemdCgroup = true`，并重启 `containerd` 与校验 `kubelet` 日志无 cgroup driver mismatch 告警。

---

## 3.4 kubeadm 安装流程总览

整个搭建过程是一条严密的三阶段流水线：

```mermaid
flowchart LR
    P1["阶段一：全节点准备\n关闭 swap · 内核模块与 sysctl\ncgroup v2 校验 · containerd 2.2\nkubeadm / kubelet / kubectl（v1.38）"] --> P2["阶段二：初始化控制面\n在 master 执行 kubeadm init\n生成 PKI / 静态 Pod / admin.conf\n输出 worker join 命令"]
    P2 --> P3["阶段三：加入与联网\nWorker 执行 kubeadm join\n控制面部署 Calico v3.32+ CNI\n全节点 Ready → 四层验收"]

    style P1 fill:#F5F5F5,stroke:#666666
    style P2 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style P3 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：**顺序不可颠倒**——必须先在每台节点装好 `containerd` 与三件套，再 `init` 初始化控制面（才有 `apiserver` 可供注册），然后 `join` 加入工作节点，最后统一部署集群级 CNI 插件（装完所有节点才会从 `NotReady` 变为 `Ready`）。

---

## 3.5 控制面初始化：`kubeadm init` v1.38 七步全解析 ⭐

在控制面节点敲下 `kubeadm init`（底层使用 `kubeadm.k8s.io/v1beta4` 配置规范），背后按顺序执行七个核心阶段，每一步都直接呼应第 2 章架构：

```mermaid
flowchart TD
    s1["① preflight 预检\nswap / 内核模块 / cgroup v2\nCRI socket / 端口占用检查"] --> s2["② certs 生成 PKI 证书\n根 CA + apiserver / etcd / kubelet 等\n客户端与服务端证书（默认 1 年）"]
    s2 --> s3["③ kubeconfig 生成凭证\nadmin.conf / kubelet.conf\ncontroller-manager.conf / scheduler.conf"]
    s3 --> s4["④ control-plane 生成静态 Pod 清单\n写入 /etc/kubernetes/manifests/\napiserver · etcd · scheduler · cm"]
    s4 --> s5["⑤ wait-control-plane 启动并等待健康\nkubelet 直接拉起静态 Pod\n轮询 https://localhost:6443/livez"]
    s5 --> s6["⑥ addons 与节点标记\n打上 control-plane 保护污点\n部署 CoreDNS + kube-proxy + bootstrap token"]
    s6 --> s7["⑦ 输出 join 命令\n打印含 token 与 CA hash 的\nkubeadm join 指令"]

    style s1 fill:#F5F5F5,stroke:#666666
    style s2 fill:#FFF3E0,stroke:#E08A3C
    style s4 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style s5 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style s7 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**第 ② 步（PKI 证书）与第 ④ 步（静态 Pod 清单）是整个控制面能“自己把自己拉起来”的关键**。之所以控制面组件用**静态 Pod** 而非 Deployment，是为了破解“先有鸡还是先有蛋”悖论——Deployment 必须依赖 `apiserver` 才能创建，而 `apiserver` 本身尚未启动；静态 Pod 由 `kubelet` 直接监控本地目录 `/etc/kubernetes/manifests/` 拉起，完全不依赖 `apiserver`！

**`kubeadm init` 四个核心参数与选型逻辑**：

- `--pod-network-cidr=10.244.0.0/16`：声明集群 Pod 网段（§3.2.3），**必须与后续 CNI IP 池配置一字不差**。
- `--apiserver-advertise-address=<内网IP>`：指定 `kube-apiserver` 对集群内部宣告的监听 IP——**务必填写节点内网 IP**（填公网或错网卡会导致 Worker 与内部 Pod 无法连通 `6443`）。
- `--image-repository=<仓库地址>`：控制面镜像仓库源（默认 `registry.k8s.io`，国内网络受限时可替换为可达镜像仓库，§3.9）。
- `--cri-socket=unix:///run/containerd/containerd.sock`：显式声明容器运行时 Unix Socket，避免主机并存多种 CRI 工具时误判。

**进阶提示（`v1beta4` 配置文件模式）**：在生产自动化安装（Ansible / Terraform）以及需要开启 `kube-proxy` `nftables` 模式或定制 `kube-apiserver` 参数时，推荐用 **`kubeadm init --config kubeadm-config.yaml`** 替代冗长命令行标志，便于纳入 Git 评审与版本留痕：

```yaml
apiVersion: kubeadm.k8s.io/v1beta4
kind: InitConfiguration
localAPIEndpoint:
  advertiseAddress: 192.168.0.11                # 控制面内网 IP（严禁填公网 IP）
  bindPort: 6443
nodeRegistration:
  criSocket: unix:///run/containerd/containerd.sock
  imagePullPolicy: IfNotPresent
---
apiVersion: kubeadm.k8s.io/v1beta4
kind: ClusterConfiguration
kubernetesVersion: v1.38.0
imageRepository: registry.k8s.io                # 国内受限环境可换为可达镜像仓库
networking:
  podSubnet: 10.244.0.0/16                        # 必须与 Calico IPPool CIDR 严格一致
  serviceSubnet: 10.96.0.0/12
---
apiVersion: kubeproxy.config.k8s.io/v1alpha1
kind: KubeProxyConfiguration
mode: nftables                                    # K8s v1.33+ GA，现代 Linux 推荐替代 iptables
```

### 3.5.1 `/etc/kubernetes/` 核心目录与 PKI 证书速查

`kubeadm init` 执行完毕后，控制面最重要的“命脉资产”全部落在 `/etc/kubernetes/` 下，这也是第 14 章证书加固与第 18 章备份升级的核心现场：

| 路径 | 存放内容 | 默认有效期 / 备注 |
| :--- | :--- | :--- |
| `/etc/kubernetes/pki/ca.{crt,key}` | 集群根 CA（签发所有组件与管理员证书） | **10 年**（绝对核心机密，严禁泄露） |
| `/etc/kubernetes/pki/apiserver.{crt,key}` | `kube-apiserver` 服务端 TLS 证书（含 SAN 列表） | **1 年**（到期前需 `kubeadm certs renew`） |
| `/etc/kubernetes/pki/etcd/` | 独立的 `etcd` CA 与服务端/对等同步证书 | `etcd` CA 10 年，节点证书 **1 年** |
| `/etc/kubernetes/manifests/*.yaml` | 控制面静态 Pod 清单（`apiserver`/`etcd`/`scheduler`/`cm`） | `kubelet` 直接监控此目录，改文件即自动重建 |
| `/etc/kubernetes/admin.conf` | 集群超级管理员 `kubeconfig`（`cluster-admin` 权限） | 拷贝至 `~/.kube/config` 供 `kubectl` 使用 |

> **关键认知**：排查控制面组件异常时，修改 `/etc/kubernetes/manifests/kube-apiserver.yaml` 会触发 `kubelet` **原地重建**静态 Pod；但若参数写错导致 `apiserver` 崩溃，`kubectl` 会立刻失联——此时必须回到节点上用 `crictl ps -a` 和 `/var/log/pods/` 定位并修复文件。

!!! info "排障关联：初始化失败别急着 `kubeadm reset`！"
    很多学员一看到 `wait-control-plane` 超时就立刻执行 `kubeadm reset` 推倒重来，白白清掉已生成的 PKI 证书。正确动作是按顺序做三步定位：① 执行 `journalctl -u kubelet -n 80 --no-pager` 找到**第一个** `ERROR`；② 执行 `crictl ps -a` 与 `crictl images` 确认控制面镜像及 `pause` 沙箱镜像是否拉取成功；③ 确认 `/etc/containerd/config.toml`（`version = 3`）中 `SystemdCgroup = true` 已生效。补齐根因后重启 `kubelet`，控制面往往几十秒内即恢复健康！

---

## 3.6 工作节点加入：token、CA hash 与 TLS Bootstrap

`kubeadm join` 并不是简单地把 Worker 登记进数据库，而是一次防中间人劫持的**双向信任引导流程（TLS Bootstrap）**：

```mermaid
sequenceDiagram
    participant W as Worker 节点（kubelet）
    participant API as 控制面 kube-apiserver
    participant CA as 集群根 CA

    Note over W: 管理员执行 kubeadm join ... --token xxx --discovery-token-ca-cert-hash sha256:...
    W->>API: ① 凭 token 拉取 cluster-info 公共信息
    W->>W: ② 用 --discovery-token-ca-cert-hash 校验 CA 公钥指纹（防假 apiserver）
    W->>API: ③ 持 Bootstrap Token 提交 CSR 证书签名请求
    API->>CA: 校验 Token 合法后由根 CA 签发 kubelet 专属客户端证书
    CA-->>W: ④ 返回签名后的 kubelet 客户端证书（落盘 /var/lib/kubelet/pki/）
    Note over W,API: 引导完成：丢弃短期 token，后续永久改用 mTLS 证书通信
    W->>API: ⑤ 定期上报 Node Lease 心跳（暂标 NotReady，等待 CNI）
```

> 读图要点：**`token` 与 `CA hash` 缺一不可**——`token`（默认 24 小时有效）向集群证明“我是受邀加入的合法节点”；`CA hash` 向节点证明“对面确实是真正的控制面 `apiserver`”，杜绝中间人伪造控制面骗取 Worker 身份。

- **token 过期怎么办**：不影响任何已加入节点。若需扩容新节点，只需在控制面重新签发：`kubeadm token create --print-join-command`。
- **为什么 join 完成后节点状态是 `NotReady`**：这完全是**正常的中间态**——Worker 已完成注册和心跳上报，但此时还没有安装 CNI 网络插件，`kubelet` 检测到底层网络尚未就绪（`NetworkPluginNotReady`），所以暂时拒绝调度业务 Pod。装完 CNI 后几十秒内自动转变为 `Ready`。

---

## 3.7 网络插件（CNI）选型：为什么本课程用 Calico v3.32+

### 3.7.1 CNI 与 IPAM 的核心职责

**CNI（Container Network Interface）** 插件落地了第 9 章将深入讨论的 Pod 网络模型：为每个新创建的 Pod 沙箱配置虚拟网卡、建立跨节点路由或叠加隧道，并通过内置的 **IPAM（IP 地址管理）** 子系统从 `--pod-network-cidr` 地址池中动态分配与回收 Pod IP。**没有 CNI，Pod 拿不到 IP、节点持续 `NotReady`。**

### 3.7.2 主流 CNI 插件对比

| CNI 插件 | 数据面模型 | NetworkPolicy | 性能与特色 | 典型适用场景 |
| :--- | :--- | :---: | :--- | :--- |
| **Flannel** | VXLAN 叠加隧道 | **不支持** | 架构极简、开箱即用、排查门槛最低 | 个人学习、临时测试集群（无隔离诉求） |
| **Calico（本课程 v3.32+）** | BGP 三层路由 / IPIP / VXLAN / 可选 eBPF | **原生完整支持** | 性能优异、运维文档成熟、BGP 路由直观易排障 | **通用自建生产集群、混合云首选** |
| **Cilium** | 纯 **eBPF** 内核态编程 | L3/L4 + L7 应用层策略 | 极高性能，可替代 `kube-proxy`、集成 Hubble 可观测与 Gateway API | 超大规模集群、零信任安全与高性能网络一体化 |
| 云厂商 VPC 插件 | ENI / Alias IP 直通 | 视实现或叠加 Calico | 与云网络零损耗打通，直接分配 VPC 内网 IP | 公有云托管集群（EKS / GKE / ACK） |

> 注：历史上的 **Weave Net** 社区已归档停止维护，新建生产集群不应再选用。

### 3.7.3 本课程选择 Calico v3.32+ 的三条理由

1. **完整教学闭环**：第 10 章需要实战演练标准 `NetworkPolicy` 微隔离——Flannel 不支持策略隔离，Calico 原生支持且语义精准。
2. **数据面清晰可观测**：BGP / VXLAN 模式下，学员可以直接用 `ip route`、`ip addr`、`tcpdump` 看清跨节点报文走向，打牢网络底层功底。
3. **版本对齐与生产通用**：Calico v3.32+ 与 Kubernetes v1.38 兼容稳健，依然是国内企业自建集群装机量最大的方案之一。

> **决策逻辑**：**极简测试只要通网选 Flannel；通用生产与稳健排障选 Calico；追求极限 eBPF 性能、L7 策略与可观测融合选 Cilium**。

### 3.7.4 最常见致命失误：Pod 网段必须前后一致

在 Calico 的安装清单（`custom-resources.yaml` 或 `calico.yaml`）中，IPPool 的 CIDR（如 `CALICO_IPV4POOL_CIDR` 或 `ipPools[].cidr`）**必须与 `kubeadm init --pod-network-cidr` 的值完全一致**（本课程统一为 `10.244.0.0/16`）。若一边写 `10.244.0.0/16`、另一边留默认 `192.168.0.0/16`，Calico 分出的 Pod IP 将落在集群约定之外，引发跨节点丢包与路由黑洞。

**Calico v3.32+ Operator 关键配置参考（`custom-resources.yaml`）**：

```yaml
apiVersion: operator.tigera.io/v1
kind: Installation
metadata:
  name: default
spec:
  calicoNetwork:
    ipPools:
    - name: default-ipv4-ippool
      blockSize: 26                          # 每个 IP 块分配 64 个地址（按节点动态划拨）
      cidr: 10.244.0.0/16                    # 必须与 kubeadm init --pod-network-cidr 完全一致！
      encapsulation: VXLANCrossSubnet        # 同子网走直连路由，跨子网/公有云自动走 VXLAN
      natOutgoing: Enabled                   # 允许集群内 Pod 访问集群外部网络
      nodeSelector: all()
```

- **封装模式选型**：同机房二层直连物理网可用 `None`（纯 BGP，零隧道损耗）；云主机/跨子网 VPC 环境推荐使用 **`VXLANCrossSubnet`** 或 **`IPIPCrossSubnet`**，兼顾底层安全组放行与同网段高性能。

---

## 3.8 装完验收：对照第 2 章架构做四层确认

集群初始化完成绝不是看到 `Your Kubernetes control-plane has initialized successfully` 就万事大吉，必须逐层验收四个关键面：

| 验收层 | 检查对象 / 指标 | 核心验收命令 | 通过标志与底层印证 |
| :--- | :--- | :--- | :--- |
| **1. 节点层** | 所有控制面与 Worker 节点 | `kubectl get nodes -o wide` | 3 节点全 `Ready`，版本均 `v1.38.x`，运行 `containerd://2.2.x` |
| **2. 组件层** | `kube-system` 核心系统 Pod | `kubectl get pods -n kube-system` | `apiserver` / `etcd` / `scheduler` / `cm` / `kube-proxy` / `coredns` / `calico` 全 `Running` |
| **3. 调度层** | 临时业务 Pod 调度落点 | `kubectl run test --image=nginx:1.27` | Pod 成功落到 **Worker** 而非控制面（验证调度器与控制面污点正常） |
| **4. 网络与镜像层** | 镜像拉取、Pod 互通与 DNS | 跨节点 `ping` Pod IP + `nslookup kubernetes` | 镜像拉取无报错、跨机直通且 CoreDNS 解析 `10.96.0.1` 正常 |

> 教学提示：测试 Pod 没有被调度到控制面节点，是因为控制面默认带有 `node-role.kubernetes.io/control-plane:NoSchedule` 污点（第 6 章详解）——这是**保护控制面免受业务挤占的正常设计**，千万别误以为是调度故障。

### 3.8.1 安装高频故障速查表（定位“第一现场”）

| 报错现象 | 高概率根因 | 第一排查命令 | 修复方向 |
| :--- | :--- | :--- | :--- |
| `preflight` 报错 swap 开启 | 未永久关闭交换分区 | `swapon --show` / `free -h` | 执行 `swapoff -a` 并注释 `/etc/fstab` |
| `preflight` 报 `cgroup` / CRI 错误 | `containerd` 未启动或 socket 不符 | `systemctl status containerd` | 启动服务并确认 `unix:///run/containerd/containerd.sock` |
| `wait-control-plane` 超时 | 控制面镜像 / `pause` 镜像拉取失败 | `journalctl -u kubelet -n 80` + `crictl ps -a` | 补齐国内源镜像或对齐 `pinned_images.sandbox` |
| `kubeadm join` 超时或证书校验错 | 防火墙拦 `6443` 或 `token` / `CA hash` 过期 | `curl -k https://<CP-IP>:6443/livez` | 放行安全组并在控制面重生成 join 命令 |
| 节点长期停在 `NotReady` | CNI 未部署、`calico-node` 报错或 CIDR 冲突 | `kubectl describe node <名>` + `kubectl get pods -n kube-system` | 排查 `calico-node` 日志与 `pod-network-cidr` 一致性 |
| CoreDNS 持续 `Pending` / `CrashLoop` | CNI 未通或 `br_netfilter` / `ip_forward` 未开 | `kubectl logs -n kube-system -l k8s-app=kube-dns` | 补齐内核参数与网络插件后观察自动恢复 |

---

## 3.9 国内环境镜像获取策略（本质与三类解法）

> 海外或直连网络通畅环境可跳过本节。本节只讲**问题根因与分类思路**，具体预测试脚本、加速站清单与实测踩坑记录见 [实验 03 附录 A–F](../manual/03-cluster-installation.md)。

**问题本质**：Kubernetes 控制面组件镜像默认托管在 `registry.k8s.io`，大量开源业务与 CNI 镜像托管在 `docker.io`（Docker Hub），国内直连极易超时或被限流。**实测统计：国内自建安装失败九成以上卡在镜像拉取环节。**

**按作用对象拆解为三类变通思路**：

1. **控制面核心镜像 → 替换 `--image-repository`**：`kubeadm init` 时将 `--image-repository` 指向国内可达镜像源（如 `--image-repository registry.aliyuncs.com/google_containers`）。**边界提醒**：它只接管 `apiserver`、`etcd`、`scheduler`、`controller-manager`、`kube-proxy`、`coredns`，**不管 `kubelet` 启动沙箱时拉取的 `pause` 镜像，也不管后续 `docker.io` 业务镜像**。
2. **`kubelet` 沙箱 `pause` 镜像 → 本地拉取并对齐 Tag**：在 `containerd 2.2` 的 `pinned_images.sandbox` 配置中指定国内可达镜像，或提前从国内源拉取后用 `ctr -n k8s.io images tag` 重命名成 `kubelet` 期望的精确版本（如 `registry.k8s.io/pause:3.10.1`）。
3. **业务与 CNI 镜像（`docker.io`） → `hosts.toml` 多源镜像加速**：为 `containerd` 配置按 Registry 生效的 `/etc/containerd/certs.d/docker.io/hosts.toml` 镜像加速目录。由于公共加速站可用性随时间动态波动，原则永远是“**先探活实测，再批量配置，多站兜底**”。

```toml
# /etc/containerd/certs.d/docker.io/hosts.toml（containerd 2.x 推荐写法）
server = "https://registry-1.docker.io"

[host."https://mirror-a.example.com"]         # 替换为前置脚本实测可用的加速站
  capabilities = ["pull", "resolve"]

[host."https://mirror-b.example.com"]         # 备用加速站自动兜底
  capabilities = ["pull", "resolve"]
```

!!! info "提示"
    记得在 `/etc/containerd/config.toml` 的 `[plugins.'io.containerd.cri.v1.images'.registry]` 中设置 `config_path = "/etc/containerd/certs.d"`，否则 `hosts.toml` 不会被加载（实测脚本与完整参数见 [实验 03 附录 B](../manual/03-cluster-installation.md)）。

!!! failure "真实生产排障微案例：containerd 2.2 升级后控制面卡死在 wait-control-plane"
    **现象**：某运维团队在新装的 Ubuntu 24.04 + Kubernetes v1.38 集群上沿用旧脚本安装 `containerd 2.2` 并修改 `config.toml`，执行 `kubeadm init` 后持续卡在 `[wait-control-plane] Waiting for the kubelet to boot up the control plane...`，最终超时报错。
    **根因**：`journalctl -u kubelet` 中出现两条关键错误——① `failed to pull sandbox image "registry.k8s.io/pause:3.10.1": deadline exceeded`；② 旧脚本用 `sed` 匹配的是 containerd 1.x 的 `io.containerd.grpc.v1.cri`，导致 `containerd 2.2`（`version = 3`）中 `SystemdCgroup = true` 根本未生效！
    **修复**：重新生成 `version = 3` 配置，按新路径 `[plugins.'io.containerd.cri.v1.runtime'.containerd.runtimes.runc.options]` 正确设置 `SystemdCgroup = true`，在 `pinned_images` 对齐可达 `pause` 镜像并重启 `containerd` 与 `kubelet`，无需 `kubeadm reset`，控制面 40 秒内全绿通过。

---

## 3.10 安装完成之后：立刻衔接日常维护

集群刚刚装好、还没有跑重要业务时，就是建立运维安全网的最佳时刻（动手实操见 [实验 18“集群维护、升级与 API 迁移”](../manual/18-cluster-maintenance.md)，原理见第 18 章）：

- **第一件事：演练一次 `etcd` 快照备份与状态检查**——`etcd` 丢了等于集群失忆，先确认 `etcdctl snapshot save` 与 `snapshot status` 链路打通并纳入定时任务。
- **第二件事：记录证书到期时间**——`kubeadm certs check-expiration` 确认默认 1 年有效期，提前规划自动续期或日历提醒（第 14 章）。

---

## 3.11 实验演练指引

本章配套实验手册 [实验 03“Kubernetes 集群安装与配置”](../manual/03-cluster-installation.md) 与 [实验 18“集群维护、升级与 API 迁移”](../manual/18-cluster-maintenance.md)：

- **实验 03（必做 · 10 步标准安装 + 二进制校验）**：节点初始化与 cgroup v2 校验 → `containerd 2.2` 配置 → 安装三件套并 `hold` → `kubeadm init` → Worker `join` → 部署 Calico v3.32+ → 四层验收 → **平台二进制完整性校验（`sha512sum` / `sha256sum` / `dpkg --verify`）**。
- **实验 03 附录 A–F（按需）**：国内加速站实测脚本、containerd `version = 3` 配置原理、版本兼容组合、一键 Worker 脚本与典型踩坑复盘。
- **实验 18（后续衔接）**：`etcd` 快照备份恢复演练、`kubeadm upgrade` 滚动升级与节点 `cordon`/`drain` 维护。

---

## 本章小结

- **部署方式选型**：`kubeadm` 过程透明、可扩展且 CKA 必考；云托管适合生产省心，minikube/kind/k3s 适合本地体验。
- **四大前置规划**：3 节点教学最优；`kubeadm`/`kubelet`/`kubectl` 三件套锁齐 v1.38；**节点 / Pod / Service 三个网段绝不能重叠**；关闭 swap、加载 `overlay`/`br_netfilter`、开启 `ip_forward` 并确认 **cgroup v2**。
- **etcd 与 HA**：生产必须高性能 SSD（fsync `< 10ms`），严格采用 **3/5 奇数节点**；中小规模用 Stacked 堆叠式，超大规模拆分 External 外部独立式。
- **平台二进制完整性校验（CKS）**：部署与升级前对照 `dl.k8s.io` 校验 `.sha512`（`sha512sum --check`）、对照 `containerd` 官方校验 `.sha256sum`，并结合 APT `signed-by` GPG 签名链与 `dpkg --verify` 防止供应链投毒与本地篡改。
- **containerd 2.2 关键点**：移除 `dockershim` 后 `containerd` 为默认 CRI 运行时；务必基于 **`version = 3`** 新配置路径开启 **`SystemdCgroup = true`**，与 `kubelet` 对齐 `systemd` 驱动。
- **init 与 join 原理**：`init` 通过 PKI 证书与 `/etc/kubernetes/manifests/` 静态 Pod 自举控制面；`join` 凭 `token` + `CA hash` 完成 TLS Bootstrap 换取长期 mTLS 证书；未装 CNI 前 `NotReady` 属正常状态。
- **CNI 与验收**：Calico v3.32+ 原生支持 `NetworkPolicy` 且 Pod 网段必须与 `init` 一致；装完对照节点 / 组件 / 调度 / 网络四层验收，国内镜像按“换仓库 / 对齐 pause / 多站加速”三类治理。

**衔接下一章**：集群已经稳稳就绪！第 4 章正式迈入“在集群上运行应用”，深度剖析最小调度单元 **Pod 与容器**——包含多容器协作、**原生 Sidecar（`initContainers[].restartPolicy: Always`）**、三探针与优雅终止、以及 **v1.38 GA 的 Pod 级 `resources`**。

## 思考题

1. 为什么 Kubernetes v1.24 要移除 `dockershim`？用 `containerd` 和直接用 Docker 的本质区别是什么？

    ??? success "查看参考答案"
        Docker 是“全家桶”架构（`dockerd` + `containerd` + CLI/网络/存储抽象），而 Kubernetes 只需要“按 CRI 标准跑容器”这一层。`containerd` 本身就是 Docker 的底层引擎且原生实现 CRI 接口，去掉 `dockershim` 少了一层抽象与故障点，更轻、更快、更稳定（§3.3.1）。本质区别是 K8s 直接通过 gRPC 驱动 `containerd` 而非绕道 `dockerd`；镜像仍遵守 OCI 标准，开发机照样可以用 Docker 构建镜像。

2. 节点、Pod、Service 三个网段为什么必须互不重叠？如果 Pod 网段也配成和节点相同的 `192.168.0.0/16` 会发生什么？

    ??? success "查看参考答案"
        三者用途完全不同：节点网段是宿主机真实网卡 IP，Pod 网段是 CNI 分配的容器虚拟 IP，Service 网段是 ClusterIP 虚拟地址（§3.2.3）。若 Pod 网段与节点网段重叠，宿主机内核路由表无法区分目标 IP 属于物理主机还是集群 Pod，数据包会被错误转发或直接丢弃，集群网络立刻陷入混乱。正确做法是选明显错开的网段，如节点 `192.168.0.0/24`、Pod `10.244.0.0/16`、Service `10.96.0.0/12`。

3. `kubeadm init` 的七个步骤中，哪一步对应第 2 章的“静态 Pod”？控制面组件为什么必须用静态 Pod 而非 Deployment 来管理？

    ??? success "查看参考答案"
        对应第 ④ 步（生成静态 Pod 清单至 `/etc/kubernetes/manifests/`），第 ⑤ 步由 `kubelet` 直接监听该目录拉起 `kube-apiserver`、`etcd` 等组件（§3.5）。必须用静态 Pod 是为了打破“先有鸡还是先有蛋”悖论：Deployment 等控制器对象必须写入 `kube-apiserver` 才能调和，而此时 `apiserver` 本身还未启动；静态 Pod 由 `kubelet` 独立管理、不依赖 `apiserver`，适合作为集群自举引擎。

4. 工作节点执行 `kubeadm join` 时，为什么同时需要 `--token` 和 `--discovery-token-ca-cert-hash`？缺一个有什么风险？

    ??? success "查看参考答案"
        `token` 是控制面签发的一次性入场券（默认 24 小时有效），用来证明“节点是被邀请加入的”；`CA hash` 是控制面根 CA 证书的指纹，用来验证“对方确实是真正的 `kube-apiserver`”（§3.6）。缺 `token` 认证失败无法入群；缺 `CA hash` 则无法防范中间人攻击，可能被伪造的假 `apiserver` 欺骗并窃取节点证书。`token` 过期不影响已加入节点，用 `kubeadm token create --print-join-command` 重新生成即可。

5. 为什么刚 `join` 完、还没安装 CNI 插件时，所有节点状态都一直停留在 `NotReady`？

    ??? success "查看参考答案"
        `join` 成功仅说明节点已完成 TLS Bootstrap 并向控制面注册了身份，但此时还没有安装 CNI 网络插件，Pod 无法获得 IP、跨节点网络也不通。`kubelet` 会持续检测本机网络插件就绪状态，发现缺失即上报 `NetworkPluginNotReady`，因此 `NotReady` 是正常中间态；部署完 Calico/Cilium/Flannel 后节点会自动转为 `Ready`（§3.6、§3.7.1）。

6. 如果在 `containerd 2.2` 节点上漏改了 `SystemdCgroup = true`（或改错了旧版 1.x 配置路径），会带来什么隐患？为什么控制面初始化失败后不要动辄执行 `kubeadm reset`？

    ??? success "查看参考答案"
        在 cgroup v2 系统中 `kubelet` 默认使用 `systemd` 驱动；若 `containerd 2.2` 未在 `version = 3` 的新路径 `[plugins.'io.containerd.cri.v1.runtime'.containerd.runtimes.runc.options]` 下开启 `SystemdCgroup = true`，两者会争夺不同的 cgroup 驱动树，导致 Pod 资源限额失灵甚至组件异常重启（§3.3.3）。而初始化失败后先别 `kubeadm reset`，是因为多数故障（如 `pause` 镜像超时或 `config.toml` 写错）只需修复根因并重启 `containerd`/`kubelet` 即可自愈；盲目 `reset` 会删掉已生成的证书与配置，徒增排障与重装成本（§3.5）。

7. 给一个“只求测试环境 Pod 能互通、完全不需要 NetworkPolicy”的小型实验集群选 CNI，你选什么？生产通用集群呢？

    ??? success "查看参考答案"
        小型极简实验集群选 **Flannel**——基于 VXLAN、架构最轻最简单，满足“只要能通”的诉求（§3.7.2）。通用生产集群优先选 **Calico v3.32+**（BGP/VXLAN 高性能 + 原生 `NetworkPolicy` + 排障直观）；若追求超大规模极限性能、L7 策略与替代 `kube-proxy` 的 eBPF 一体化能力，则选 **Cilium**。

8. 已经使用 `apt-get` 和官方 `Release.key` 安装了 `kubeadm`/`kubelet`/`kubectl`，为什么 CKS 仍要求掌握用 `sha512sum` 校验官方发行二进制？如果哈希比对返回 `FAILED` 该怎么排查？

    ??? success "查看参考答案"
        二者信任锚点与防护阶段互补（§3.2.7）：APT 的 `signed-by` GPG 签名验证仓库元数据与 `.deb` 包来源真实性；但若升级/气隙分发时直接下载裸二进制、绕过 APT，或部署后怀疑 `/usr/bin/*` 被提权篡改，APT 不会实时告警，必须借助官方 `dl.k8s.io/*.sha512` 执行 `sha512sum --check` 验证字节流逐位一致。返回 `FAILED` 时应立即中止部署并依次排查：① 版本号与 CPU 架构是否与目标二进制完全匹配；② 是否因下载截断或返回 HTTP 错误页导致 `.sha512` 内容损坏（应使用 `curl -fsSL`）；③ 是否存在 OS 发行版二次打包差异（此时需结合 `dpkg --verify` 与 APT GPG 签名链核实，切忌跳过验证）。

!!! tip "CKA / CKS 考点标注（CKA 域 1 · 25% / CKS 域 1 · 15%）"

    - **CKA 必考命令**：`kubeadm init`（核心参数与 `v1beta4` 配置文件）、`kubeadm join`、`kubeadm token create --print-join-command`、`kubeadm config images pull`、`kubeadm reset`
    - **CKA 必考机制**：`init` 七步流程与静态 Pod 目录（`/etc/kubernetes/manifests/`）、TLS Bootstrap、`SystemdCgroup = true` 与 cgroup v2、CNI 与 `Ready` 关系、Pod 网段一致性、`etcd` 奇数节点与 HA 拓扑
    - **CKA 必考排障（联动域 5，30%）**：`wait-control-plane` 卡死（镜像/`pause`/cgroup 驱动）、节点持续 `NotReady`（`kubelet` 与 CNI）、网段冲突导致跨节点不通
    - **CKS 域 1 必考（Cluster Setup · 15%）**：**部署前校验平台二进制文件完整性（Verify platform binaries before deploying）**——从 `dl.k8s.io` 获取对应版本/架构的 `.sha512` 用 `sha512sum --check` 核验 `kubeadm`/`kubelet`/`kubectl`（以及 `containerd` 发行包 `sha256sum`），理解与 APT `signed-by` GPG 签名链及 `dpkg --verify` 的互补关系。
    - **考试环境提示**：CKA / CKS 考场网络可直连官方发布源，掌握标准流程与校验命令即可，国内镜像加速属于本地自建加成。
