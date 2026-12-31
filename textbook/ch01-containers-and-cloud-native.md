# 第 1 章 容器与云原生基础

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">OCI v1.1 · cgroup v2 · containerd 2.4.x</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">4 学时（理论 2.5h + 镜像构建实验 1.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value">无（课程起点，建议熟悉 Linux 基础命令）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/01-container-image-build/">实验 01 容器镜像构建与 OCI 归档实战</a>（衔接 <a href="../../manual/03-cluster-installation/">实验 03</a>）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKAD 域 1（20%）/ CKS 域 5（最小化镜像）· CKA 前置底座</span></div>
</div>

> 本章是整门课程的技术地基：在进入 Kubernetes（第 2 章）之前，先把“容器到底是什么、它靠 Linux 内核哪些机制隔离与限额、OCI 运行时链路如何分层解耦、如何按生产与安全标准构建极简 OCI 镜像、为什么单机容器扛不住生产规模、以及云原生生态为何收敛到 Kubernetes”一次讲透。全文统一对齐现代 Linux **cgroup v2**、**containerd 2.4.x** 与 **Kubernetes v1.38** 基线。

## 学习目标

学完本章，你应该能够：

1. 准确说明虚拟机与容器的本质差异，并解释 Linux **Namespaces（隔离）** 与 **cgroups v2（限额）** 的底层协作原理
2. 解释镜像分层与 **OverlayFS（写时复制）** 机制，说清“容器为什么默认无持久化”及指令分层缓存优化原则
3. 完整画出 **OCI 运行时调用链路**（`kubelet` → CRI → `containerd` → `containerd-shim-runc-v2` → `runc` → Linux 内核），并说明每一层的解耦价值
4. 掌握 **独立守护进程构建路线**（`nerdctl` + `buildkitd` 为主线，`docker` / `dockerd` 等价对照），并能清晰区分 `docker` / `nerdctl` / `crictl` / `ctr` 的职责与命名空间边界
5. 按 **CKAD 域 1** 与 **CKS 域 5** 要求编写与优化 Dockerfile：利用指令缓存与 `.dockerignore`、实施**多阶段构建（Multi-stage Build）**、坚持**非 root 数字 UID 运行**与 **Distroless / Alpine 极简镜像**原则，并完成 OCI 镜像归档导出（tar）与导入 `containerd`（`k8s.io` 命名空间）
6. 分析容器化应用在**单机场景**下的七大生产痛点，说明“为什么必须引入编排器”
7. 阐述云原生定义、现代 CNCF 全景核心层次，并对比 Kubernetes / Docker Swarm / Apache Mesos / HashiCorp Nomad，给出编排器选型逻辑

---

## 1.1 容器技术原理

### 1.1.1 从物理机、虚拟机到容器

应用部署形态演进了三代：**物理机部署**（资源浪费、环境耦合）→ **虚拟机部署（VM）**（Hypervisor 虚拟整套硬件与 Guest OS，隔离强但沉重）→ **容器部署**（共享宿主机内核，轻量高效）。

| 维度 | 虚拟机（VM） | 容器（Container） |
| :--- | :--- | :--- |
| 隔离级别 | 硬件级（Hypervisor 虚拟 CPU/内存/网卡） | 操作系统级（共享宿主机 Linux 内核） |
| 每个实例体积 | 完整 Guest OS + 应用（GB 级） | 仅应用 + 运行时依赖（MB 级） |
| 启动速度 | 分钟级（需引导 OS 内核） | 毫秒至秒级（本质是启动一个进程） |
| 部署密度 | 低（单台物理机通常几十个） | 高（单台物理机可达数百个） |
| 性能损耗 | 存在虚拟化 I/O 与调度开销 | 接近宿主机原生性能 |
| 安全边界 | 强（独立的内核与硬件抽象） | 相对较弱（共享内核，需叠加加固） |

```mermaid
flowchart TB
    subgraph VM_ARCH["虚拟机架构（每实例一套 Guest OS）"]
        V_HW["物理硬件 Infrastructure"]
        V_HYP["Hypervisor（KVM / VMware）"]
        V_G1["Guest OS 1 + App A"]
        V_G2["Guest OS 2 + App B"]
        V_HW --> V_HYP
        V_HYP --> V_G1
        V_HYP --> V_G2
    end

    subgraph CT_ARCH["容器架构（共享宿主机 Linux 内核）"]
        C_HW["物理硬件 / 云主机"]
        C_OS["宿主机 Linux 内核（Namespaces + cgroups v2）"]
        C_RT["容器运行时（containerd + runc）"]
        C_A["容器 A\nApp A + 依赖"]
        C_B["容器 B\nApp B + 依赖"]
        C_HW --> C_OS --> C_RT
        C_RT --> C_A
        C_RT --> C_B
    end

    style VM_ARCH fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
    style CT_ARCH fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style C_A fill:#E8F8E8,stroke:#5BA85B
    style C_B fill:#E8F8E8,stroke:#5BA85B
    style V_G1 fill:#FFF3E0,stroke:#E08A3C
    style V_G2 fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：容器**没有自己的内核**，也不虚拟硬件——它只是宿主机上**一组受 Linux 内核严格约束与隔离的普通进程**。在宿主机上执行 `ps -ef`，你甚至能直接看到容器里正在运行的应用进程。

!!! abstract "核心认知"
    容器不是“迷你虚拟机”。它之所以又轻又快，是因为把隔离交给了内核的 **Namespaces**、把限额交给了内核的 **cgroups v2**、把打包交给了**镜像分层（OverlayFS）**——三者共同构成现代容器的“铁三角”。

### 1.1.2 命名空间（Namespaces）：隔离“看得见”

Linux **Namespaces（命名空间）** 决定了一个进程**能看到哪些系统资源**。创建容器时，内核为它建立独立的命名空间视图，使容器内的进程“误以为”自己独占了一台完整的 Linux 服务器：

| 命名空间 | 内核标志 | 隔离内容 | 容器内的视角 |
| :--- | :---: | :--- | :--- |
| **PID** | `CLONE_NEWPID` | 进程编号树 | 应用进程自己是 PID 1，看不到宿主机及其他容器进程 |
| **Mount** | `CLONE_NEWNS` | 文件系统挂载点 | 只看到镜像构造的独立根文件系统 `/`（配合 `pivot_root`） |
| **Network** | `CLONE_NEWNET` | 网络栈（网卡/IP/路由/端口） | 拥有独立的 `eth0`、IP 地址、iptables 规则与端口空间 |
| **UTS** | `CLONE_NEWUTS` | 主机名与域名 | 拥有独立的 `hostname`（K8s 中默认为 Pod 名） |
| **IPC** | `CLONE_NEWIPC` | 进程间通信 | 独立的共享内存、信号量与消息队列 |
| **User** | `CLONE_NEWUSER` | 用户与用户组 ID 映射 | 支持将容器内 UID 0（root）映射为宿主机普通非特权 UID |
| **Cgroup** | `CLONE_NEWCGROUP` | cgroup 根视图 | 进程看到的 `/proc/self/cgroup` 被限定在自身子树内 |
| **Time** | `CLONE_NEWTIME` | 单调时钟/启动时间（内核 5.6+） | 独立的系统运行时钟偏移 |

> **关键洞察**：第 2 章与第 4 章要讲的 **Pod**，本质上是让多个容器**共享**同一个 Network / IPC / UTS 命名空间（以及可选的 PID 命名空间），从而既保持独立镜像与文件系统（Mount NS），又能通过 `localhost` 零开销协同。

### 1.1.3 cgroups v2：限制“能用多少”

如果说 Namespaces 解决了“相互看不见”，**cgroups（Control Groups，控制组）** 则解决“相互不抢资源”。它把进程分组管理，精确限制每组进程对 CPU、内存、I/O 与进程数的消耗。

#### cgroups v1 的历史包袱与 v2 的统一革新

早期 Linux（如 CentOS 7）使用 **cgroups v1**，每种资源（cpu、memory、blkio 等）各建一棵独立的层级树。这导致一个进程可能同时位于多棵结构不一致的树中，不仅**跨资源协同极其困难**（例如写回脏页的磁盘 I/O 无法准确归账到对应的内存 cgroup），而且 `cpu` 与 `cpuacct` 等控制器职责重叠，运维排障痛点频出。

现代 Linux 发行版（Ubuntu 22.04/24.04、Debian 12、RHEL 9+）及 **Kubernetes v1.38** 已全面采用 **cgroups v2**（v1 在 K8s v1.35+ 逐步进入弃用/淘汰通道，生产新集群应统一强制 cgroups v2）：

```mermaid
flowchart TB
    subgraph V1["cgroups v1（多棵独立层级树 · 已过时）"]
        V1_CPU["cpu 树\n（独立分层）"]
        V1_MEM["memory 树\n（独立分层）"]
        V1_IO["blkio 树\n（难以与 memory 关联）"]
    end

    subgraph V2["cgroups v2（单一统一层级树 Unified Hierarchy）"]
        ROOT["/sys/fs/cgroup"]
        SYS["system.slice\n（kubelet / containerd）"]
        KUBE["kubepods.slice\n（统一管理 cpu / memory / io / pids）"]
        POD1["kubepods-burstable.slice\n└─ Pod A（cgroup 属性同目录声明）"]
        POD2["kubepods-guaranteed.slice\n└─ Pod B（独立 OOM 组与权重）"]
        ROOT --> SYS
        ROOT --> KUBE
        KUBE --> POD1
        KUBE --> POD2
    end

    style V1 fill:#FDECEA,stroke:#D94F4F
    style V2 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style ROOT fill:#E8F4FD,stroke:#4A90D9
    style KUBE fill:#E8F4FD,stroke:#4A90D9
```

> 读图要点：在 cgroups v2 中，一个进程**只属于统一树里的唯一节点**，该节点下同时通过 `cgroup.controllers` 开启 `cpu`、`memory`、`io`、`pids` 控制，并由 **`systemd`**（Kubernetes 推荐的 `SystemdCgroup = true` 驱动）统一编排整棵树，彻底消除双头管理冲突。

#### cgroups v2 核心控制文件速查（对照 K8s 资源模型）

| 控制文件（v2） | 对应 K8s 语义 | 机制与作用 |
| :--- | :--- | :--- |
| `cpu.weight`（1–10000，默认 100） | `resources.requests.cpu` | 按权重比例分配空闲 CPU（替代 v1 的 `cpu.shares`） |
| `cpu.max`（`<quota> <period>`） | `resources.limits.cpu` | 硬性限制时间窗内的 CPU 最大配额；超限会被**节流（throttling）** |
| `memory.min` / `memory.low` | `requests.memory` / QoS 保护 | 保护低水位内存不被回收或优先保护高优先级 Pod |
| `memory.high` | 软限流（v2 新增） | 触发温和内存回收与节流，减缓突增冲击 |
| `memory.max` | `resources.limits.memory` | 硬性内存上限；超限触发内核 **OOM Killer（SIGKILL，退出码 137）** |
| `io.max` | 存储 I/O 限速 | 准确限制缓冲写回与直接 I/O 的吞吐/IOPS |
| `pids.max` | 进程数上限 | 防止容器内 fork 炸弹耗尽宿主机 PID 表 |
| `*.pressure`（PSI） | 可观测性（压力失速信息） | 实时统计因 CPU/内存/I/O 争抢导致的阻塞百分比，支撑更精准的驱逐与调度 |

> **教学记忆法**：**Namespaces 管“看不见”（隔离视图），cgroups v2 管“用多少”（资源配额与 PSI 观测）**——在宿主机上查看 `/sys/fs/cgroup/`，执行 `stat -fc %T /sys/fs/cgroup/` 若输出 `cgroup2fs`，即确认系统已运行在 cgroups v2 模式下。

### 1.1.4 镜像分层与 OverlayFS（写时复制）

容器镜像不是一个臃肿的整包磁盘文件，而是由多层**只读文件系统层（Read-Only Layers）**叠加而成的增量栈。Linux 内核通过联合文件系统 **OverlayFS** 将这些只读层与顶部的**可写层（Container Layer）**合并为一个统一的根文件系统视图：

```mermaid
flowchart TB
    MERGED["merged（容器内看到的统一根目录 / ）"]
    UPPER["upperdir（容器可写层 · tmp/日志/运行写入）\n删除容器时随容器一并销毁！"]
    WORK["workdir（OverlayFS 内核原子操作目录）"]
    L3["lowerdir 层 3：应用二进制与配置（只读）"]
    L2["lowerdir 层 2：依赖库与运行环境（只读）"]
    L1["lowerdir 层 1：基础 OS 层（如 Debian / Alpine，只读）"]

    UPPER --> MERGED
    WORK -. "内核辅助" .-> MERGED
    L3 --> MERGED
    L2 --> L3
    L1 --> L2

    style MERGED fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style UPPER fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style WORK fill:#F5F5F5,stroke:#666666
    style L3 fill:#E8F8E8,stroke:#5BA85B
    style L2 fill:#E8F8E8,stroke:#5BA85B
    style L1 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**多个容器可零拷贝共享相同的只读 `lowerdir`**，大幅节省磁盘并加快启动速度；只有容器真正修改某个文件时，OverlayFS 才触发**写时复制（Copy-on-Write，CoW）**——先把该文件从只读层复制到 `upperdir` 可写层再修改。

**镜像分层的三大工程推论**：

1. **为什么容器“默认无持久化”**：运行期的所有新增/修改都落在最顶层的 `upperdir` 可写层；容器删除即可写层销毁，底层只读镜像层纹丝不动。因此数据库、日志等需要持久的数据必须挂载外部存储卷（第 4、10 章）。
2. **为什么推荐多阶段构建（Multi-stage Build）与极简基础镜像**：构建期编译器与源码留在构建阶段，最终产物只拷贝二进制到 `alpine` 或 `distroless` 运行镜像中——镜像从几百 MB 缩至十几 MB，既加快节点冷启动拉取速度，又大幅缩小安全漏洞攻击面。
3. **为什么避免在镜像层中写入大临时文件后又删除**：如果在 `RUN` 层 1 下载了 500MB 压缩包、在 `RUN` 层 2 执行 `rm` 删除，**总镜像体积依然包含层 1 的 500MB**（OverlayFS 只是在层 2 写入了一个 whiteout 标记遮蔽该文件）。正确做法是在同一条 `RUN` 指令内完成下载、解压与清理。

### 1.1.5 OCI 标准与完整运行时调用链路 ⭐

如果 Docker 定义了一套私有格式、其他厂商各搞一套，容器生态很快就会四分五裂。为此，Docker、CoreOS、Google 等公司于 2015 年共同发起 **OCI（Open Container Initiative，开放容器倡议）**，现由 Linux 基金会托管。它包含三大开放规范：

- **Image Spec（镜像规范）**：定义镜像的 tar 分层、配置文件 JSON 与 manifest 结构——**任何工具构建的镜像都能被任何运行时拉取**。
- **Runtime Spec（运行时规范）**：定义容器运行配置（`config.json`）、Namespaces / cgroups 设定及生命周期钩子——**规定了容器怎么在 Linux 上被创建和运行**。
- **Distribution Spec（分发规范）**：标准化镜像仓库（Registry）的 HTTP API（`pull` / `push` / 鉴权），让 Harbor、Docker Hub、GHCR、阿里云 ACR 等完全互通。

在 Kubernetes 集群中，从 `kubelet` 下达“启动一个容器”到 Linux 内核真正跑起进程，并非直接调用 `docker`，而是经过一条职责清晰、逐层解耦的 **CRI + OCI 调用链路**：

```mermaid
flowchart LR
    KL["kubelet\n（节点代理）"] -->|"CRI（gRPC）\nRunPodSandbox\nCreateContainer"| CTD["containerd 2.4.x\n（高层运行时\n管理镜像/存储/快照）"]
    CTD -->|"fork/exec\n每 Pod 一个"| SHIM["containerd-shim-runc-v2\n（垫片守护进程\n托管容器生命期）"]
    SHIM -->|"调用 OCI Runtime Spec\n（config.json）"| RUNC["runc\n（低层 OCI 运行时\n用完即退）"]
    RUNC -->|"clone / pivot_root\n写入 cgroup v2"| KERN["Linux 内核\n（容器进程 PID 1）"]

    style KL fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style CTD fill:#E8F4FD,stroke:#4A90D9
    style SHIM fill:#FFF3E0,stroke:#E08A3C
    style RUNC fill:#E8F8E8,stroke:#5BA85B
    style KERN fill:#F5F5F5,stroke:#666666
```

> 读图要点：**链路每一层只干一件事，故障域彼此隔离**——`kubelet` 只需讲标准的 CRI 协议，完全不绑定具体运行时实现。

**为什么链路中间必须有 `containerd-shim-runc-v2` 垫片进程？**

1. **避免“重启运行时 = 杀光业务容器”**：`runc` 是一个一次性 CLI 工具，把容器进程拉起来后自己就退出了；如果让 `containerd` 守护进程直接托管所有容器进程，一旦升级或重启 `containerd`，整台节点上的容器都会失去父进程或中断 I/O。有了 `shim` 作为每个 Pod 独立的轻量父进程，**升级/重启 `containerd` 时业务容器零中断继续运行**。
2. **托管 stdio 与退出码**：`shim` 始终保持打开容器的标准输入输出管道（支撑 `kubectl logs` / `exec`），并在容器退出时可靠收集 Exit Code 上报给 `containerd` 与 `kubelet`。
3. **无守护进程化切换**：因为 `shim` 遵循标准接口，替换低层运行时非常容易——例如多租户安全场景下，只需把 `runc` 替换为 `kata-runtime`（轻量 VM）或 `runsc`（gVisor 用户态内核），上层 `kubelet` 和 `containerd` 几乎无需改造（第 3 章 §3.3 展开运行时选型）。

!!! abstract "核心认知"
    **OCI 是“容器界的 USB 接口”**。无论你用 `docker build`、`buildah`、`podman` 还是 `nerdctl` 构建镜像，只要遵守 OCI 规范，Kubernetes 中的 `containerd` / `CRI-O` 都能无缝拉取并运行。这也是第 3 章 Kubernetes v1.24 移除 `dockershim`、全面转向 `containerd` 的技术根源。

!!! failure "真实生产排障微案例：容器疯狂写日志塞满可写层，触发整节点驱逐"
    **现象**：某在线订单服务刚上线新版本，3 小时后 `node-2` 上多个本来正常的无关 Pod 突然被标记为 `Evicted`，`kubectl describe node node-2` 显示 `DiskPressure: True`。
    **根因**：新版本将业务调试日志误输出到本地 `/var/log/app.log`（而非 `stdout`/`stderr`），文件持续写入容器 OverlayFS 的 `upperdir` 可写层，很快撑爆了宿主机 `/var/lib/containerd` 所在分区，触发 `kubelet` 磁盘压力驱逐机制。
    **修复**：① 清理异常 Pod 释放磁盘空间；② 按云原生规范将日志改为输出至 `stdout`/`stderr`（由节点级日志采集 Agent 统一收集并自动轮转）；③ 在 Pod 上配置 `ephemeral-storage` 的 `requests`/`limits`，限制单个容器滥用可写层容量。

---

## 1.2 OCI 镜像构建、优化与工具链

> 本节直接对应 **CKAD 域 1（Define, build and modify container images，权重 20%）** 与 **CKS 域 5（Minimize base image footprint，最小化镜像攻击面）**。本课程生产与实验环境统一使用 `containerd 2.4.x` 作为 Kubernetes 运行时；在镜像构建路线上，采用**“独立守护进程”模式**：以 **`nerdctl` + `buildkitd`** 为主线，并同步给出 **`docker`（`dockerd`）** 100% 等价命令对照。

### 1.2.1 三大核心概念

| 概念 | 形象类比 | 技术本质 |
| :--- | :--- | :--- |
| **镜像（Image）** | 只读安装包 / 软件模板 | 符合 OCI Image Spec 的只读分层产物（应用 + 依赖 + 启动配置） |
| **容器（Container）** | 运行中的应用程序实例 | 镜像叠加可写层 + Namespaces + cgroups v2 启动后的受控进程组 |
| **仓库（Registry）** | 企业应用商店 | 符合 OCI Distribution Spec 的镜像存储与分发服务（Docker Hub / Harbor / ACR 等） |

### 1.2.2 独立守护进程构建路线：`nerdctl + buildkitd` 与 `docker` 对照

在已经部署了 `containerd 2.4.x` 的 Kubernetes 节点上构建镜像，存在三种常见架构选型：

| 构建方案 | 守护进程与存储 | 特点与适用场景 | 选型决策 |
| :--- | :--- | :--- | :--- |
| **`nerdctl` + `buildkitd`（`containerd` worker）** | 独立 `buildkitd` 进程，直接复用节点 `containerd 2.4.x` 存储 | 无需再装第二套重型 `dockerd`，与 Docker CLI 高度兼容，支持完整 BuildKit 缓存与多阶段构建 | **本课程 K8s 节点主线推荐** |
| **`docker` + `dockerd`** | 独立 `dockerd` 守护进程（内置 BuildKit/Buildx），自管镜像存储 | 开发者笔记本/独立 CI 机体验最成熟，但与节点 `containerd` 镜像库互不可见 | **开发机 100% 等价对照** |
| **`buildkitd`（`oci` worker）** | 独立 `buildkitd` 进程，自管 OCI 快照与 `runc` | 不依赖 `containerd`，但无法复用节点本地已有 `containerd` 镜像作为 `FROM` 基础层 | 仅适用于无 `containerd` 的纯构建容器 |

**为什么选择“独立守护进程”而非把构建器塞进业务节点运行时？**

1. **职责解耦与安全边界**：`containerd` 只专注按 CRI 拉取镜像与托管 Pod；`buildkitd`（或独立构建机上的 `dockerd`）以独立 systemd 守护进程按需启停，构建阶段的高 CPU/磁盘 I/O 与临时缓存可通过 `gckeepstorage` 单独限额回收。
2. **命名空间隔离**：通过将 `buildkitd` 的 `containerd` worker 配置在 `default` 命名空间，构建过程产生的中间层与临时 tag 不会污染 Kubernetes 专用的 `k8s.io` 命名空间；只有显式导出/导入（§1.2.6）或推送仓库后，集群才会消费该镜像。

下表给出 **`nerdctl`（+ `buildkitd`）与 `docker`（`dockerd`）100% 等价命令速查**：

| 操作意图 | 主线：`nerdctl` + `buildkitd` | 等价对照：`docker`（`dockerd`） |
| :--- | :--- | :--- |
| 构建镜像（指定文件/tag） | `nerdctl build -t myapp:v1.0 -f Dockerfile .` | `docker build -t myapp:v1.0 -f Dockerfile .` |
| 不走缓存强制重构建 | `nerdctl build --no-cache -t myapp:v1.0 .` | `docker build --no-cache -t myapp:v1.0 .` |
| 查看本地镜像列表 | `nerdctl images` | `docker images` |
| 重打版本标签 | `nerdctl tag myapp:v1.0 reg.local/myapp:v1.0` | `docker tag myapp:v1.0 reg.local/myapp:v1.0` |
| 审计镜像分层与构建指令 | `nerdctl history myapp:v1.0` | `docker history myapp:v1.0` |
| 检查镜像元数据（`User`/`Env`） | `nerdctl image inspect myapp:v1.0` | `docker image inspect myapp:v1.0` |
| 拉取 / 推送镜像 | `nerdctl pull nginx:1.27` / `nerdctl push ...` | `docker pull nginx:1.27` / `docker push ...` |
| 后台运行容器 | `nerdctl run -d -p 8080:80 nginx:1.27` | `docker run -d -p 8080:80 nginx:1.27` |
| 查看运行中容器 / 日志 | `nerdctl ps` / `nerdctl logs -f <容器>` | `docker ps` / `docker logs -f <容器>` |
| 进入容器交互调试 | `nerdctl exec -it <容器> /bin/sh` | `docker exec -it <容器> /bin/sh` |
| 强制删除容器 / 删除镜像 | `nerdctl rm -f <容器>` / `nerdctl rmi <镜像>` | `docker rm -f <容器>` / `docker rmi <镜像>` |
| 导出 OCI tar 归档 | `nerdctl save -o myapp.tar myapp:v1.0` | `docker save -o myapp.tar myapp:v1.0` |
| 从 tar 归档加载镜像 | `nerdctl load -i myapp.tar` | `docker load -i myapp.tar` |

> **命名空间提示**：在 Kubernetes 节点上，`nerdctl` 默认操作 `default` 命名空间；若要查看或加载到 Kubernetes 使用的镜像库，必须显式加上 `-n k8s.io`（例如 `nerdctl -n k8s.io images`）。

### 1.2.3 运行时 CLI 工具对照：`docker` / `nerdctl` / `crictl` / `ctr`

在 Kubernetes `containerd` 节点上，经常会遇到多个看似都能“管容器”的命令行工具，混淆它们的命名空间与定位是排障新手的头号误区：

| 工具 | 定位与协议 | 是否兼容 Docker 参数 | 可见 K8s 容器（`k8s.io` 命名空间） | 典型适用场景 |
| :--- | :--- | :---: | :---: | :--- |
| **`docker`** | Docker Engine 专属 CLI | 原生 | **否**（走 `dockerd` 独立管理） | 开发机/CI 构建机本地构建镜像与调试 |
| **`crictl`** | **Kubernetes CRI 官方调试 CLI** | 接近 Docker | **是**（原生面向 Pod/容器排障） | **K8s 节点排障首选**（控制面失联时查日志/沙箱） |
| **`nerdctl`** | `containerd` 社区全功能 CLI | 高度兼容 | 需加 `-n k8s.io` | 配合 `buildkitd` 在 `containerd` 节点构建/运行/导入镜像 |
| **`ctr`** | `containerd` 内置底层测试 CLI | 差异较大 | 需加 `-n k8s.io` | 底层镜像 `tag`、离线导入 `images import`（如注入 `pause` 或离线镜像包） |

!!! info "排障关联"
    当 `kube-apiserver` 宕机导致 `kubectl logs` 完全不可用时，登录问题节点执行 `crictl ps -a` 与 `crictl logs <容器ID>`，是定位控制面静态 Pod 启动失败的**保命命令**（第 3、16 章深化）。

### 1.2.4 Dockerfile 核心编写要点与指令缓存优化

Dockerfile 是构建 OCI 镜像的声明式蓝图。写好一份**快、小、稳、安全**的 Dockerfile，核心在于理解每条指令对镜像层、缓存与进程信号的影响：

**1. 关键指令设计要点**

| 指令 | 核心语义与最佳实践 |
| :--- | :--- |
| `FROM` | 选定基础镜像；**生产严禁裸用 `:latest`**，应锁定主/次版本甚至 `@sha256:...` 摘要，保证构建可复现 |
| `WORKDIR` | 声明工作目录（不存在会自动创建），替代易出错的 `RUN cd /app` |
| `COPY` vs `ADD` | **默认首选 `COPY`**（语义透明、仅做本地拷贝）；`ADD` 会自动解压 tar 甚至拉取远程 URL，易引入不可预期风险 |
| `RUN` | 在镜像层内执行命令；同一逻辑（如 `apt-get update && apt-get install -y ... && rm -rf /var/lib/apt/lists/*`）须**合并为单条 `RUN`**，防止删除文件却仍占体积 |
| `ENV` vs `ARG` | `ARG` 仅在**构建期**有效，`ENV` 会持久化进容器**运行期**环境变量；两者**均严禁存放密码/Token**（会被写入镜像元数据与 `history`） |
| `EXPOSE` | 仅是**文档化声明**容器预期监听的端口，并不会自动发布到宿主机，也不强制限制应用实际绑定端口 |
| `USER` | 切换构建或运行身份；生产最终镜像应显式指定**非 root 数字 UID/GID**（如 `USER 65532:65532`） |
| `ENTRYPOINT` / `CMD` | **强制使用 exec JSON 数组形式**（如 `ENTRYPOINT ["/app"]`），避免 shell 形式（`/bin/sh -c /app`）导致 PID 1 变成 Shell、吞掉 Kubernetes 的 `SIGTERM` 优雅停机信号 |

**2. 指令缓存与分层排序黄金法则**

BuildKit 自顶向下逐条计算指令缓存键：一旦某一层的文件内容或指令参数发生变化，**该层及其之后的所有层缓存全部失效**。因此应严格遵循“**变更频率从低到高**”的排序原则：

- **最底层（极少变）**：`FROM` 基础镜像、系统级依赖包安装。
- **中间层（偶尔变）**：仅拷贝依赖清单文件（如 `go.mod`/`go.sum`、`package.json`/`package-lock.json`、`requirements.txt`），随后执行依赖下载/安装。
- **最顶层（高频变）**：最后才执行 `COPY . .` 拷贝业务源码并编译打包——这样改一行代码时，耗时的依赖下载层会直接命中 **`CACHED`**。
- **`.dockerignore` 必备**：将 `.git`、测试产物、文档、本地 `.env` 与 `*.tar` 写入 `.dockerignore`，大幅减少发送给 `buildkitd` 的构建上下文体积，同时杜绝敏感凭据被误打入镜像层。

!!! warning "生产避坑"
    **三个高频 Dockerfile 踩坑点**：
    1. **凭据泄露**：通过 `ARG TOKEN=xxx` 或 `ENV API_KEY=xxx` 传入构建密钥，任何人都可用 `nerdctl image inspect` / `docker history --no-trunc` 一眼看穿；需要私有仓库鉴权时，应使用 BuildKit 的 **`RUN --mount=type=secret,id=token ...`**（密钥不会落入任何镜像层）。
    2. **Shell 形式吞信号**：写成 `CMD /app` 会由 `/bin/sh -c` 托管子进程，Pod 滚动更新时收不到 `SIGTERM`，被迫卡满 `terminationGracePeriodSeconds`（默认 30s）后被 `SIGKILL` 强杀。
    3. **单行 `COPY . .` 放太前**：只要改了一个 README 或注释，依赖下载缓存就会全盘失效，CI 构建耗时暴涨数倍。

### 1.2.5 多阶段构建与非 root 极简镜像原则（CKS 瘦身核心）

结合 §1.1.4 的 OverlayFS 分层原理，生产镜像必须严守“**构建环境与运行环境彻底分离**”的原则。下图展示典型多阶段构建如何把数百 MB 的构建工具链与源码留在中间阶段，仅将静态产物交付给极简运行镜像：

```mermaid
flowchart LR
    subgraph SRC["构建上下文（.dockerignore 过滤）"]
        CODE["业务源码 + go.mod\n（不含 .git / .env）"]
    end

    subgraph S1["阶段 1：builder 构建阶段（丢弃不入库）"]
        BASE1["golang:1.24-alpine\n（编译器 / 头文件 / 依赖缓存）"]
        BIN["静态编译产物 /out/server\n（CGO_ENABLED=0 -ldflags=-s -w）"]
        BASE1 --> BIN
    end

    subgraph S2["阶段 2：最终运行阶段（交付 K8s）"]
        BASE2["distroless/static:nonroot\n（无 sh / 无 apt / 无 curl）"]
        APP["/server（UID 65532:65532）\n约 8–15 MB · 极小攻击面"]
        BASE2 --> APP
    end

    CODE --> BASE1
    BIN -->|"COPY --from=builder\n--chown=65532:65532"| APP

    style SRC fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style S1 fill:#FDECEA,stroke:#D94F4F,stroke-width:1.5px
    style S2 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style BASE1 fill:#F5F5F5,stroke:#666666
    style BIN fill:#FFF3E0,stroke:#E08A3C
    style BASE2 fill:#E8F4FD,stroke:#4A90D9
    style APP fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：**虚线/阶段边界隔开了“编译期”与“运行期”**——红色的 `builder` 阶段虽然包含完整 Go 工具链（250–350 MB），但它**不会进入最终镜像**；真正交付到 Kubernetes 节点的只有右侧绿色阶段（仅保留静态二进制与 CA 证书/时区数据，体积缩至约 10 MB 级别），且强制以非 root 数字 UID `65532:65532` 启动。

以下 Go 应用多阶段 Dockerfile 是云原生生产的参考范式：

```dockerfile
# 第一阶段：构建阶段（含完整编译器与源码，仅用于产出静态二进制）
FROM golang:1.24-alpine AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/app ./cmd/server

# 第二阶段：最终运行阶段（仅拷贝静态二进制 + 非 root 数字 UID 运行）
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder --chown=65532:65532 /out/app /app
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/app"]
```

**极简基础镜像选型对比与决策**：

| 基础镜像 | 典型体积 | Shell / 包管理器 | C 库 | 适用场景与主要取舍 |
| :--- | :---: | :---: | :---: | :--- |
| `ubuntu` / `debian` | 80–120 MB | 完整（`bash` / `apt`） | `glibc` | 兼容面最广，但漏洞多、体积大，**不推荐作为生产默认最终镜像** |
| `debian:bookworm-slim` | ~30 MB | 有（精简 `sh` / `apt`） | `glibc` | 需要 `glibc` 兼容性或 Python/Java 等运行时依赖时的折中选择 |
| `alpine` | ~5 MB | 有（`ash` / `apk`） | `musl` | 轻量通用，适合静态工具或简单 Web 服务；**注意 `musl` 与 `glibc` 差异**（DNS 解析、部分 C 扩展兼容性问题） |
| **`distroless/static:nonroot`** | ~2 MB | **无**（无 `sh`/`apk`/`curl`） | 无（纯静态） | **CKS 强推**：自带 CA 证书、tzdata 与 `nonroot`（65532）用户，漏洞与攻击面极小 |
| `scratch` | 0 B | **无** | 无 | 纯空镜像，仅适合纯静态二进制（需自行拷贝 CA 证书与 `/etc/passwd` 或仅用数字 UID） |

**选型理由与一句话决策逻辑**：如果应用可静态编译（如 Go / Rust），**默认优先选 `distroless/static:nonroot`**（离线/无外网环境可用 `scratch` 替代）；如果依赖 `glibc` 或动态解释器（Python / Node.js / JVM），选对应语言的 `distroless` 或 `slim`；若需要容器内排障命令或构建工具链，才选 `alpine`，并在生产侧配合 **Kubernetes 临时调试容器（`kubectl debug`，第 20 章）** 解决“无 Shell 怎么排障”的顾虑。

**非 root 数字 UID 原则**：最终镜像中必须显式使用 `USER 65532:65532` 等**数字 UID/GID**，而不是 `USER appuser` 字符串名。原因是当 Kubernetes Pod 开启 `securityContext.runAsNonRoot: true` 时，`kubelet` 会在启动前静态校验镜像元数据里的 `USER` 字段：若为用户名而非数字 UID，`kubelet` 无法直接判断其是否等于 `0`，会直接拒绝启动并报 **`CreateContainerConfigError: container has runAsNonRoot and image has non-numeric user`**。

!!! tip "CKAD / CKS 考点标注"
    - **CKAD 域 1（Define, build and modify container images · 20%）**：高频实操包括按要求修改既有 Dockerfile（切换基础镜像、新增 `ENV`、调整 `EXPOSE`、`USER`）、使用指定 tag 重新构建、导出归档（tar）或推送至目标仓库。
    - **CKS 域 5（Minimize base image footprint · 供应链与加固）**：核心要求是通过**多阶段构建**剥离构建工具、将基础镜像替换为 **`alpine` / `distroless` / `scratch`**、移除 `sh`/`curl`/`apt` 等高危工具，并以**非 root 数字 UID**配合 Pod 侧 `readOnlyRootFilesystem: true`、`allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]` 形成纵深防御（衔接第 4 章 `SecurityContext` 与第 16 章供应链安全）。

### 1.2.6 OCI 镜像归档导出（tar）与离线导入 `containerd`

在无外网环境（air-gapped）、考场本地节点或单节点快速验证场景下，构建好的镜像未必经过远程仓库，而是打包为 **OCI 归档文件（`.tar`）** 离线交付。标准链路如下：

1. **导出 OCI tar 归档**（从构建空间导出）：
   - 主线（`nerdctl`）：`nerdctl save -o demo-go-slim.tar demo-go:slim`
   - 等价（`docker`）：`docker save -o demo-go-slim.tar demo-go:slim`
   - 解包列表可见符合 OCI Image Spec 的 `oci-layout`、`index.json` 与 `blobs/sha256/...` 目录。
2. **导入目标节点 `containerd` 的 `k8s.io` 命名空间**（打通 Kubernetes 可见性）：
   - 方式 A（`ctr`）：`sudo ctr -n k8s.io images import demo-go-slim.tar`
   - 方式 B（`nerdctl` 等价）：`sudo nerdctl -n k8s.io load -i demo-go-slim.tar`
   - 导入完成后，通过 `crictl images | grep demo-go` 即可确认镜像已进入 Kubernetes 运行时视野。
3. **Pod 侧消费策略**：
   - 在 Pod 清单中配置 `imagePullPolicy: Never`（强制仅使用节点本地缓存，绝不联网拉取）或 `IfNotPresent`。
   - **重要边界**：离线导入的镜像**仅存在于执行导入的那一台节点**；在多节点生产集群中，必须对每个目标 Worker 节点分发导入，或统一推送至企业级 **Registry（如 Harbor）** —— 后者才是多节点持续交付的正道。

---

## 1.3 容器化的价值与单机痛点

### 1.3.1 为什么现代研发普遍采用容器化

- **极致的跨环境一致性**：连同运行库、环境变量与启动脚本一并打包进镜像，彻底终结“在我开发机上是好的，一上生产就报错”。
- **高资源利用率与秒级弹性**：相比虚拟机节省了完整 Guest OS 的内存与磁盘开销，毫秒/秒级启动使流量高峰扩容成为现实。
- **不可变基础设施（Immutable Infrastructure）**：新版本发布不是登录机器 `scp` 替换 jar 包，而是用全新镜像替换旧容器；出问题直接切回旧版本镜像，杜绝配置漂移。
- **标准化的 CI/CD 交付单元**：镜像成为开发、测试、运维之间唯一的“交付契约”，流水线无需关心内部是 Java、Go、Python 还是 Node.js。

### 1.3.2 单机容器的七大生产痛点（编排器为何诞生）

在笔记本上用 `docker run` 跑**一个**容器极度丝滑，但当业务需要在**几十上百台服务器**上长期稳定运行**成千上万个容器**时，单机工具立刻暴露出七大硬伤：

| 单机痛点 | 生产里的真实灾难 | Kubernetes 给出的原生解法（后续章节） |
| :--- | :--- | :--- |
| **单点故障与无人自愈** | 半夜进程崩溃或宿主机断电，容器不会自动迁移重启 | 控制器维持期望副本数，自动原地重建或跨节点迁徙（第 2、5 章） |
| **扩缩容全靠人工** | 大促流量翻 10 倍，人工 SSH 到每台机器 `docker run`？ | 一键 `scale` + HPA 基于 CPU/内存/自定义指标自动伸缩（第 7 章） |
| **服务发现失效** | 容器重建 IP 就会变，上游服务配置写死 IP 立刻报超时 | **Service** 固定虚拟 IP + **CoreDNS** 集群域名解析（第 9 章） |
| **缺少负载均衡** | 10 个后端副本之间如何按健康状态均匀分发流量？ | Service 四层内核转发（第 9 章）+ **Gateway API** 七层路由与权重切分（第 10 章） |
| **“活着”不等于“能用”** | Java 进程没挂但线程池死锁，用户请求全部 504 | `startupProbe` / `readinessProbe` / `livenessProbe` 三探针协同（第 4 章） |
| **有状态存储丢失** | 容器删除即丢可写层，数据库与文件怎么跨节点保留？ | PV / PVC / StorageClass / CSI 持久化存储抽象（第 11 章） |
| **配置、密钥与多租户混乱** | 上百个容器的密码、证书、资源限额散落各处 | ConfigMap / Secret + RBAC + ResourceQuota + NetworkPolicy（第 7/8/11 章） |

!!! abstract "核心认知"
    **单机 Docker 解决“如何把一个容器跑起来”，容器编排器（Kubernetes）解决“如何在集群规模下让一群容器长期、安全、弹性和自治地活着”。**

---

## 1.4 云原生（Cloud Native）与现代生态全景

### 1.4.1 云原生的定义与五大支柱

**CNCF（Cloud Native Computing Foundation，云原生计算基金会）** 对云原生的权威定义是：

> 云原生技术使组织能够在**现代动态环境**（公有云、私有云、混合云与边缘节点）中构建和运行可扩展的应用程序。容器、服务网格、微服务、不可变基础设施和声明式 API 是这一方法的典型特征。

现代云原生体系浓缩为五大核心思想：

1. **容器化封装**：应用及依赖打包为标准 OCI 镜像，消除环境差异。
2. **微服务架构**：将庞大单体拆解为松耦合、可独立迭代与弹性伸缩的小服务。
3. **动态编排与自愈**：由编排平台按声明状态自动调度、扩容、滚动更新与故障自愈。
4. **不可变基础设施与声明式 API**：运维不再手工登录服务器改配置（命令式），而是把期望状态写成 YAML 提交给 Git 与 API Server（声明式），由控制循环持续守护。
5. **自动化 DevOps / GitOps**：以 Git 为唯一事实来源，CI 构建不可变镜像、CD 自动同步集群状态。

### 1.4.2 现代 CNCF 云原生全景图（2026 课程对齐版）

CNCF 全景图包含上千个项目，初学者切忌“贪多求全”。下图按架构层级梳理出与生产和本课程强相关的代表项目：

```mermaid
flowchart TB
    L5["交付、GitOps 与平台工程\nHelm · Kustomize · Argo CD · Flux（第 21–22 章）"]
    L4["可观测性与安全治理\nPrometheus · Grafana · OpenTelemetry · Kyverno · Falco · Trivy（第 12/13/15 章）"]
    L3["流量入口、服务网格与发现\nCoreDNS（第 9 章）· Gateway API（第 10 章）· Istio mTLS（第 15 章）"]
    L2["容器编排核心层\nKubernetes v1.38（控制面 / 调度 / 控制器 / 声明式 API）（全书主线）"]
    L1["基础设施抽象接口层（可扩展插件）\nCRI：containerd / CRI-O  ｜  CNI：Calico / Cilium  ｜  CSI：Rook-Ceph / Longhorn（第 3/9/10 章）"]
    L0["操作系统与硬件基座\nLinux 内核（Namespaces / cgroups v2 / eBPF / OverlayFS）· 物理机 / 公有云 / 混合云"]

    L5 --> L4 --> L3 --> L2 --> L1 --> L0

    style L5 fill:#F5F5F5,stroke:#666666
    style L4 fill:#FFF3E0,stroke:#E08A3C
    style L3 fill:#E8F4FD,stroke:#4A90D9
    style L2 fill:#E8F4FD,stroke:#4A90D9,stroke-width:2px
    style L1 fill:#E8F8E8,stroke:#5BA85B
    style L0 fill:#F5F5F5,stroke:#666666
```

> 读图要点：Kubernetes 之所以能成为云原生“操作系统”，关键在于 **L1 层的三大开放插件接口（CRI 运行时 / CNI 网络 / CSI 存储）** 与 **CRD/Operator 扩展机制**——它自己不造轮子，而是定义统一标准，让全球最优秀的网络、存储、安全与 AI 推理项目像插拔外设一样接入集群。

| 层次 | 典型 CNCF / 行业代表项目 | 核心职责 | 本课程对应章节 |
| :--- | :--- | :--- | :---: |
| **容器运行时（CRI）** | `containerd` 2.4.x、`CRI-O`、Kata Containers | 拉取镜像、创建沙箱并驱动 `runc`/轻量 VM | 第 1、3 章 |
| **编排核心** | **Kubernetes v1.38** | 调度、自愈、扩缩容、声明式控制循环 | 全书主线 |
| **网络与网关（CNI / L7）** | Calico v3.32+、Cilium、**Envoy Gateway**（Gateway API） | Pod 扁平网络、微隔离策略、七层路由与灰度 | 第 3、9 章 |
| **持久化存储（CSI）** | local-path、NFS、Rook-Ceph、Longhorn | 动态卷供应、快照与多副本共享 | 第 11 章 |
| **可观测性** | Prometheus、Grafana、OpenTelemetry、Loki | 指标（Metrics）、日志（Logs）、链路（Traces） | 第 19 章 |
| **交付与 GitOps** | Helm、Kustomize、Argo CD | 应用模板化打包、多环境配置复用与声明式发布 | 第 21–22 章 |
| **安全与供应链** | Trivy、Cosign、Falco、Kyverno | 镜像漏洞扫描、签名校验、运行时异常检测与策略治理 | 第 12、13 章 |

---

## 1.5 容器编排器选型对比：为什么 Kubernetes 胜出

历史上并非只有 Kubernetes 一个编排器。了解几大竞品的兴衰，能更深刻地看清 Kubernetes 的设计优势与适用边界：

| 对比维度 | Docker Swarm | Apache Mesos | HashiCorp Nomad | **Kubernetes** |
| :--- | :--- | :--- | :--- | :--- |
| **定位** | Docker 内置轻量集群 | 早期大数据与容器混合资源调度 | 极简单一二进制多工作负载调度器 | **云原生容器编排与平台底座事实标准** |
| **运维复杂度** | 极低（几条命令建集群） | 很高（强依赖 ZooKeeper + 框架） | 低（单二进制，运维极轻） | 中等（组件多但 `kubeadm`/托管已高度成熟） |
| **服务发现与流量** | 基础内置 DNS/轮询 | 需 Marathon-LB 等外挂 | 需配合 Consul / Fabio | **原生 Service + CoreDNS + Gateway API** |
| **扩展能力** | 封闭、插件极少 | 写专用 Framework 成本高 | 模块化但生态远小于 K8s | **CRD + Operator + CRI/CNI/CSI 繁荣生态** |
| **自愈与伸缩** | 基础副本重启 | 依赖上层框架实现 | 支持基础调度与弹性 | **Deployment/StatefulSet/HPA/VPA/PDB 完备体系** |
| **生态与行业现状** | 社区基本停滞（仅边缘/小测试） | 已退役进入 Apache Attic（2021） | 仍有小众忠实生产用户 | **CNCF 最大毕业项目，全公有云托管标配** |

**为什么 Kubernetes 最终赢下了行业战争（四大核心理由）**：

1. **极其优雅的架构哲学——声明式 API + 控制循环**：相比把“怎么部署”写成命令式脚本，Kubernetes 只保存“期望状态”并由独立控制器持续调和，天然具备幂等、自愈与高容错性（第 2 章核心）。
2. **面向未来十年的可扩展性**：通过 CRI、CNI、CSI、CRD 与 Operator 机制，Kubernetes 不仅能编排 Web 微服务，还能优雅管理数据库（MySQL/Postgres Operator）、消息队列（Kafka）以及现代 GPU / AI 大模型训练与推理负载。
3. **全球云厂商的一致背书**：AWS（EKS）、GCP（GKE）、Azure（AKS）、阿里云（ACK）、腾讯云（TKE）、华为云（CCE）全部将其作为核心基础设施产品，实现了真正意义的“跨云可移植”。
4. **成熟的人才与认证标准**：围绕 CKA（管理员）、CKAD（开发者）、CKS（安全专家）构建的全球认证体系，使技能与组织流程高度标准化。

> **编排器选型决策逻辑**：如果你只需要在 1–2 台小机器上跑几个内部小工具，**Docker Compose**（甚至单二进制 Nomad）更轻量划算；一旦业务涉及**多节点高可用、微服务治理、自动化弹性、有状态编排或跨云部署**，**Kubernetes 是唯一且最具长期投资价值的默认答案**。

---

## 实验演练指引

本章配套完整专项实验 **[实验 01“容器镜像构建与 OCI 归档实战”](../manual/01-container-image-build.md)**（覆盖 CKAD 域 1 与 CKS 域 5 核心实操）：

| 实验 | 对应本章节 | 级别 | 核心验证点 |
| :--- | :---: | :---: | :--- |
| Lab 1 安装并启动独立 buildkitd 守护进程与 nerdctl | §1.2.2 | 必做 | 复用 `containerd 2.4.x` 搭建独立构建引擎，附 `dockerd` 等价对照 |
| Lab 2 编写 Dockerfile 构建并修改自定义应用镜像 | §1.2.4 | 必做 | `.dockerignore`、升级基础镜像/`ENV`/`EXPOSE`、缓存命中与打 tag |
| Lab 3 多阶段构建与非 root 极简镜像瘦身 | §1.2.5 | 必做 | 单阶段 vs `distroless:nonroot` 体积、数字 UID `65532` 与 Shell 攻击面对比 |
| Lab 4 导出 OCI 镜像归档并导入 containerd 运行 Pod（推荐） | §1.2.6 | 推荐 | `save` → `k8s.io` 导入 + `imagePullPolicy: Never` 与加固 `securityContext` |

**快速热身（3 分钟直观体验）**：若只想在搭建集群之前快速感受“容器 = 受控隔离进程”，可在装有 `nerdctl` 或 `docker` 的 Linux 机器上执行以下最小验证（下面以 `docker` 为例，将 `docker` 替换为 `sudo nerdctl` 即可 100% 等价执行）：

```bash
# 1. 启动一个隔离的 nginx 容器（使用明确版本 tag）
docker run -d --name demo -p 8080:80 nginx:1.27

# 2. 进入容器内部观察隔离视图（PID 命名空间与 UTS 命名空间）
docker exec -it demo sh -c "hostname && ps -ef | head -5"

# 3. 观察可写层特性：写入临时文件后删除容器，文件随可写层销毁
docker exec demo sh -c "echo temp > /tmp/test.txt && ls -l /tmp/test.txt"
docker rm -f demo
```

> **观察点**：容器内 `nginx` 的 PID 是 `1`、`hostname` 是容器 ID，但在宿主机执行 `ps -ef | grep nginx` 能看到它的真实宿主机 PID；删除容器后 `/tmp/test.txt` 消失，但本地 `nginx:1.27` 只读镜像仍在。正式集群搭建与 `crictl` 实操衔接 [实验 03“集群安装与配置”](../manual/03-cluster-installation.md)。

---

## 本章小结

- **容器本质**：共享宿主机 Linux 内核的一组受控进程；**Namespaces** 负责“隔离视图”，**cgroups v2**（统一层级树 + PSI 观测）负责“资源限额与防争抢”。
- **镜像分层与 OverlayFS**：只读层（`lowerdir`）共享复用 + 顶部可写层（`upperdir`）写时复制；删除容器即可写层销毁，这是容器默认无状态的底层根源。
- **OCI 三规范与运行时链路**：Image / Runtime / Distribution 三规范打通生态；Kubernetes 沿 `kubelet → CRI → containerd → shim → runc → 内核` 分层解耦，其中 `shim` 保障了升级运行时不中断业务容器。
- **镜像构建、优化与安全瘦身（CKAD / CKS）**：节点侧推荐采用独立守护进程 **`nerdctl` + `buildkitd`**（复用 `containerd 2.4.x`，与 `docker`/`dockerd` 命令 100% 等价）；通过 `.dockerignore`、按变更频率分层缓存、`COPY` 优先、exec 形式 `ENTRYPOINT`/`CMD`、**多阶段构建**及 **`distroless` + 非 root 数字 UID（`65532:65532`）** 最小化攻击面；离线场景通过 `save` 导出 OCI tar 并导入 `k8s.io` 命名空间。
- **编排需求来源**：单机容器难以解决自愈、扩缩容、服务发现、负载均衡、健康探测、持久化存储与安全隔离等七大生产痛点。
- **云原生与编排选型**：云原生以容器、微服务、声明式 API 与自动化交付为核心；Kubernetes 凭声明式控制循环、CRI/CNI/CSI 可扩展架构与完整云厂商生态成为绝对事实标准。

**衔接下一章**：第 2 章正式走进 **Kubernetes 概述与架构**——把本章引出的“声明式 API 与控制循环”彻底拆解开，看清控制面与数据面组件如何以 `kube-apiserver` 为中心协同运转。

## 思考题

1. 容器与虚拟机不同，它共享宿主机内核——那在普通非特权容器内执行 `reboot` 会发生什么？为什么不会重启宿主机？

    ??? success "查看参考答案"
        不会重启宿主机，通常直接报错 `Operation not permitted`（缺乏 `CAP_SYS_BOOT` 能力），至多导致容器内 PID 1 进程终止、容器退出。因为容器共享宿主机内核，只是宿主机上的一组受约束进程（§1.1.1），没有独立内核可供重启；PID 命名空间里的“PID 1”只是容器视图下的第一个进程，宿主机和其他容器均不受影响。

2. 为什么说“容器没有持久化”？结合 OverlayFS 的分层结构说明数据丢失发生在哪一层，以及为什么在 Dockerfile 中拆成两个 `RUN`（先下载后 `rm`）无法减小镜像体积？

    ??? success "查看参考答案"
        因为容器运行期的所有写入都落在最顶层的**可写层（`upperdir`）**（§1.1.4）；容器被删除时，`upperdir` 随容器一并销毁，而底层只读镜像层（`lowerdir`）保持不变，数据因此丢失。至于两个 `RUN`：镜像每条指令生成一个新的只读增量层，第二层执行 `rm` 只是在该层写入一个 whiteout 遮蔽标记，第一层下载的文件依然完整保留在镜像历史层里，总拉取体积丝毫不会减小。

3. 在 Kubernetes 节点上，`containerd` 与 `runc` 之间为什么要专门插入一个 `containerd-shim-runc-v2` 垫片进程？

    ??? success "查看参考答案"
        `runc` 是一次性工具，按 OCI Runtime Spec 创建并启动容器进程后自身即退出；若让 `containerd` 守护进程直接作为容器父进程，重启或升级 `containerd` 会中断甚至杀死整台节点上的所有容器。`shim` 作为每个 Pod 独立的轻量托管进程，实现了“**运行时守护进程重启与业务容器生命周期解耦**”，同时长期维护容器 stdio 流（支撑 `logs`/`exec`）并可靠上报退出码（§1.1.5）。

4. 相比 cgroups v1，现代 Kubernetes（v1.38）全面拥抱的 cgroups v2 解决了哪些核心痛点？为什么要求容器运行时与 `kubelet` 对齐使用 `systemd` 驱动？

    ??? success "查看参考答案"
        cgroups v1 为 cpu、memory、blkio 等资源分别维护多棵独立层级树，导致同一进程归属混乱、写回 I/O 难以精准归账到对应内存组；cgroups v2 改为**单一统一层级树（Unified Hierarchy）**，在同一节点下协同管控 `cpu`/`memory`/`io`/`pids` 并提供 PSI 压力失速观测指标（§1.1.3）。对齐 `systemd` 驱动是因为 Ubuntu 等现代 Linux 由 `systemd` 接管整棵 cgroup v2 树，若 `containerd` 与 `kubelet` 使用不同驱动，会造成双头冲突导致 Pod 资源限制失准（第 3 章深化）。

5. 单机 Docker 的七大痛点中，你认为哪一个对生产可用性影响最大？Kubernetes 用什么核心机制解决它？

    ??? success "查看参考答案"
        开放题，示例：**单点故障与无人自愈**影响最大——进程崩溃无人重启、节点宕机无人迁移，直接导致服务中断。Kubernetes 通过“**声明式 API + 控制循环**”解决：Deployment 经由 ReplicaSet 持续维持期望副本数，任何 Pod 异常或节点失联均自动重建补齐；配合探针、HPA 扩缩容与 Service/Gateway API 实现高可用（第 2、4、5、7、9 章）。

6. 云原生的“声明式”与传统“命令式”运维有什么本质区别？请举一个生活中的类比。

    ??? success "查看参考答案"
        **命令式**是逐条下达“做什么、怎么一步步做”的操作指令，系统不记忆最终意图；**声明式**只向系统提交一份“期望状态（Desired State）”，由控制循环持续对比当前状态并自动消除偏差（§1.4.1）。类比：命令式如同手动按遥控器“开机、制冷、调到 26℃、开中风”；声明式如同对恒温空调设定“室内保持 26℃”，不管开关窗还是昼夜温差，系统都会自动调节维持目标。

7. 在 Dockerfile 中，如果把 `COPY . .` 写在 `RUN go mod download`（或 `npm ci`）之前，会带来什么后果？另外为什么 `ENTRYPOINT` / `CMD` 推荐使用 exec JSON 数组形式而不是 shell 形式？

    ??? success "查看参考答案"
        BuildKit 按顺序逐层校验缓存键：只要工作目录里任意一个源码文件（甚至 README）发生改动，`COPY . .` 这一层的缓存就会失效，连带导致其后的依赖下载层每次都必须重新联网拉取，大幅拖慢构建速度（§1.2.4）。正确做法是先单独 `COPY` 依赖清单并执行下载，最后再 `COPY . .` 编译。至于 `ENTRYPOINT` / `CMD`：shell 形式（如 `CMD /app`）实际以 `/bin/sh -c /app` 启动容器，PID 1 变成 Shell 而非应用进程，无法将 Kubernetes 的 `SIGTERM` 信号正确转发给业务进程，容易引发滚动更新超时并被 `SIGKILL` 强杀。

8. 从 CKS 域 5（最小化基础镜像）与 Kubernetes `runAsNonRoot: true` 的角度看，为什么多阶段 `distroless` 镜像中应该写 `USER 65532:65532`（数字 UID）而不是 `USER appuser`？同时，离线 `nerdctl save` 导出后，为什么必须导入 `k8s.io` 命名空间而不是直接放在 `default`？

    ??? success "查看参考答案"
        第一，当 Pod 配置 `securityContext.runAsNonRoot: true` 时，`kubelet` 会在启动前直接校验镜像的 `USER` 元数据；如果写的是用户名（非数字），`kubelet` 无法直接判断该用户对应的 UID 是否为 `0`，会直接拒绝启动并报错 `container has runAsNonRoot and image has non-numeric user`（§1.2.5）。写数字 UID `65532:65532` 既免去解析 `/etc/passwd`，也天然适配极简 `distroless` / `scratch` 镜像。第二，`containerd` 通过命名空间隔离不同租户的镜像与容器：构建工具 `nerdctl` / `buildkitd` 默认操作 `default` 命名空间，而 Kubernetes（`kubelet` 与 `crictl`）仅消费 `k8s.io` 命名空间（§1.2.6），因此必须通过 `ctr -n k8s.io images import` 或 `nerdctl -n k8s.io load` 显式导入目标命名空间。

!!! tip "CKA / CKAD / CKS 考点标注"

    - **CKAD 域 1（Application Design and Build · 20%）**：直接考核 **Define, build and modify container images**——编写或修改 Dockerfile（基础镜像、`ENV`、`EXPOSE`、`USER`）、构建打 tag、导出 OCI tar 归档或推送仓库（配套 [实验 01](../manual/01-container-image-build.md)）。
    - **CKS 域 5（Supply Chain Security · Minimize base image footprint）**：直接考核**多阶段构建瘦身**、移除 Shell/包管理器（`distroless` / `alpine` / `scratch`）、非 root 数字 UID 运行与纵深防御。
    - **CKA 前置底座**：虽无直接独立考题，但 cgroup v2 与 `SystemdCgroup` 对齐、OverlayFS 可写层撑爆触发 `DiskPressure` 驱逐、内存超 `memory.max` 触发 OOM（退出码 `137`）与 `crictl` 节点排障是**域 1（25%）**与**域 5（30%）**的底层钥匙。
