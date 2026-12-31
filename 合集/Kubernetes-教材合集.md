# Kubernetes 容器云原生实战课程 · 教材合集（26 章）

> 一源多出标准 Markdown 合集 · v4.0 CKA + CKAD + CKS 三证合一版（Kubernetes v1.38）

> 本文件由 `scripts/export_standard_md.py` 自动从源码转译合并，已将网页版交互组件降级为标准 Markdown，可直接导入飞书或离线阅读。


---

# 第 1 章 容器与云原生基础

> **版本基线**：OCI v1.1 · cgroup v2 · containerd 2.4.x ｜ **认证标签**：Core · CKAD · CKS ｜ **建议学时**：4 学时（理论 2.5h + 镜像构建实验 1.5h） ｜ **前置章节**：无（课程起点，建议熟悉 Linux 基础命令） ｜ **配套实验**：实验 01 容器镜像构建与 OCI 归档实战（衔接 实验 03） ｜ **考核域覆盖**：CKAD 域 1（20%）/ CKS 域 5（最小化镜像）· CKA 前置底座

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

> 💡 **核心认知**
> 容器不是“迷你虚拟机”。它之所以又轻又快，是因为把隔离交给了内核的 **Namespaces**、把限额交给了内核的 **cgroups v2**、把打包交给了**镜像分层（OverlayFS）**——三者共同构成现代容器的“铁三角”。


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

> 💡 **核心认知**
> **OCI 是“容器界的 USB 接口”**。无论你用 `docker build`、`buildah`、`podman` 还是 `nerdctl` 构建镜像，只要遵守 OCI 规范，Kubernetes 中的 `containerd` / `CRI-O` 都能无缝拉取并运行。这也是第 3 章 Kubernetes v1.24 移除 `dockershim`、全面转向 `containerd` 的技术根源。


> 🔧 **真实生产排障微案例：容器疯狂写日志塞满可写层，触发整节点驱逐**
> **现象**：某在线订单服务刚上线新版本，3 小时后 `node-2` 上多个本来正常的无关 Pod 突然被标记为 `Evicted`，`kubectl describe node node-2` 显示 `DiskPressure: True`。
> **根因**：新版本将业务调试日志误输出到本地 `/var/log/app.log`（而非 `stdout`/`stderr`），文件持续写入容器 OverlayFS 的 `upperdir` 可写层，很快撑爆了宿主机 `/var/lib/containerd` 所在分区，触发 `kubelet` 磁盘压力驱逐机制。
> **修复**：① 清理异常 Pod 释放磁盘空间；② 按云原生规范将日志改为输出至 `stdout`/`stderr`（由节点级日志采集 Agent 统一收集并自动轮转）；③ 在 Pod 上配置 `ephemeral-storage` 的 `requests`/`limits`，限制单个容器滥用可写层容量。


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

> ℹ️ **排障关联**
> 当 `kube-apiserver` 宕机导致 `kubectl logs` 完全不可用时，登录问题节点执行 `crictl ps -a` 与 `crictl logs <容器ID>`，是定位控制面静态 Pod 启动失败的**保命命令**（第 3、16 章深化）。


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

> ⚠️ **生产避坑**
> **三个高频 Dockerfile 踩坑点**：
> 1. **凭据泄露**：通过 `ARG TOKEN=xxx` 或 `ENV API_KEY=xxx` 传入构建密钥，任何人都可用 `nerdctl image inspect` / `docker history --no-trunc` 一眼看穿；需要私有仓库鉴权时，应使用 BuildKit 的 **`RUN --mount=type=secret,id=token ...`**（密钥不会落入任何镜像层）。
> 2. **Shell 形式吞信号**：写成 `CMD /app` 会由 `/bin/sh -c` 托管子进程，Pod 滚动更新时收不到 `SIGTERM`，被迫卡满 `terminationGracePeriodSeconds`（默认 30s）后被 `SIGKILL` 强杀。
> 3. **单行 `COPY . .` 放太前**：只要改了一个 README 或注释，依赖下载缓存就会全盘失效，CI 构建耗时暴涨数倍。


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

> 🎯 **CKAD / CKS 考点标注**
> - **CKAD 域 1（Define, build and modify container images · 20%）**：高频实操包括按要求修改既有 Dockerfile（切换基础镜像、新增 `ENV`、调整 `EXPOSE`、`USER`）、使用指定 tag 重新构建、导出归档（tar）或推送至目标仓库。
> - **CKS 域 5（Minimize base image footprint · 供应链与加固）**：核心要求是通过**多阶段构建**剥离构建工具、将基础镜像替换为 **`alpine` / `distroless` / `scratch`**、移除 `sh`/`curl`/`apt` 等高危工具，并以**非 root 数字 UID**配合 Pod 侧 `readOnlyRootFilesystem: true`、`allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]` 形成纵深防御（衔接第 4 章 `SecurityContext` 与第 16 章供应链安全）。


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

> 💡 **核心认知**
> **单机 Docker 解决“如何把一个容器跑起来”，容器编排器（Kubernetes）解决“如何在集群规模下让一群容器长期、安全、弹性和自治地活着”。**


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

    > ✅ **查看参考答案**
    > 不会重启宿主机，通常直接报错 `Operation not permitted`（缺乏 `CAP_SYS_BOOT` 能力），至多导致容器内 PID 1 进程终止、容器退出。因为容器共享宿主机内核，只是宿主机上的一组受约束进程（§1.1.1），没有独立内核可供重启；PID 命名空间里的“PID 1”只是容器视图下的第一个进程，宿主机和其他容器均不受影响。


2. 为什么说“容器没有持久化”？结合 OverlayFS 的分层结构说明数据丢失发生在哪一层，以及为什么在 Dockerfile 中拆成两个 `RUN`（先下载后 `rm`）无法减小镜像体积？

    > ✅ **查看参考答案**
    > 因为容器运行期的所有写入都落在最顶层的**可写层（`upperdir`）**（§1.1.4）；容器被删除时，`upperdir` 随容器一并销毁，而底层只读镜像层（`lowerdir`）保持不变，数据因此丢失。至于两个 `RUN`：镜像每条指令生成一个新的只读增量层，第二层执行 `rm` 只是在该层写入一个 whiteout 遮蔽标记，第一层下载的文件依然完整保留在镜像历史层里，总拉取体积丝毫不会减小。


3. 在 Kubernetes 节点上，`containerd` 与 `runc` 之间为什么要专门插入一个 `containerd-shim-runc-v2` 垫片进程？

    > ✅ **查看参考答案**
    > `runc` 是一次性工具，按 OCI Runtime Spec 创建并启动容器进程后自身即退出；若让 `containerd` 守护进程直接作为容器父进程，重启或升级 `containerd` 会中断甚至杀死整台节点上的所有容器。`shim` 作为每个 Pod 独立的轻量托管进程，实现了“**运行时守护进程重启与业务容器生命周期解耦**”，同时长期维护容器 stdio 流（支撑 `logs`/`exec`）并可靠上报退出码（§1.1.5）。


4. 相比 cgroups v1，现代 Kubernetes（v1.38）全面拥抱的 cgroups v2 解决了哪些核心痛点？为什么要求容器运行时与 `kubelet` 对齐使用 `systemd` 驱动？

    > ✅ **查看参考答案**
    > cgroups v1 为 cpu、memory、blkio 等资源分别维护多棵独立层级树，导致同一进程归属混乱、写回 I/O 难以精准归账到对应内存组；cgroups v2 改为**单一统一层级树（Unified Hierarchy）**，在同一节点下协同管控 `cpu`/`memory`/`io`/`pids` 并提供 PSI 压力失速观测指标（§1.1.3）。对齐 `systemd` 驱动是因为 Ubuntu 等现代 Linux 由 `systemd` 接管整棵 cgroup v2 树，若 `containerd` 与 `kubelet` 使用不同驱动，会造成双头冲突导致 Pod 资源限制失准（第 3 章深化）。


5. 单机 Docker 的七大痛点中，你认为哪一个对生产可用性影响最大？Kubernetes 用什么核心机制解决它？

    > ✅ **查看参考答案**
    > 开放题，示例：**单点故障与无人自愈**影响最大——进程崩溃无人重启、节点宕机无人迁移，直接导致服务中断。Kubernetes 通过“**声明式 API + 控制循环**”解决：Deployment 经由 ReplicaSet 持续维持期望副本数，任何 Pod 异常或节点失联均自动重建补齐；配合探针、HPA 扩缩容与 Service/Gateway API 实现高可用（第 2、4、5、7、9 章）。


6. 云原生的“声明式”与传统“命令式”运维有什么本质区别？请举一个生活中的类比。

    > ✅ **查看参考答案**
    > **命令式**是逐条下达“做什么、怎么一步步做”的操作指令，系统不记忆最终意图；**声明式**只向系统提交一份“期望状态（Desired State）”，由控制循环持续对比当前状态并自动消除偏差（§1.4.1）。类比：命令式如同手动按遥控器“开机、制冷、调到 26℃、开中风”；声明式如同对恒温空调设定“室内保持 26℃”，不管开关窗还是昼夜温差，系统都会自动调节维持目标。


7. 在 Dockerfile 中，如果把 `COPY . .` 写在 `RUN go mod download`（或 `npm ci`）之前，会带来什么后果？另外为什么 `ENTRYPOINT` / `CMD` 推荐使用 exec JSON 数组形式而不是 shell 形式？

    > ✅ **查看参考答案**
    > BuildKit 按顺序逐层校验缓存键：只要工作目录里任意一个源码文件（甚至 README）发生改动，`COPY . .` 这一层的缓存就会失效，连带导致其后的依赖下载层每次都必须重新联网拉取，大幅拖慢构建速度（§1.2.4）。正确做法是先单独 `COPY` 依赖清单并执行下载，最后再 `COPY . .` 编译。至于 `ENTRYPOINT` / `CMD`：shell 形式（如 `CMD /app`）实际以 `/bin/sh -c /app` 启动容器，PID 1 变成 Shell 而非应用进程，无法将 Kubernetes 的 `SIGTERM` 信号正确转发给业务进程，容易引发滚动更新超时并被 `SIGKILL` 强杀。


8. 从 CKS 域 5（最小化基础镜像）与 Kubernetes `runAsNonRoot: true` 的角度看，为什么多阶段 `distroless` 镜像中应该写 `USER 65532:65532`（数字 UID）而不是 `USER appuser`？同时，离线 `nerdctl save` 导出后，为什么必须导入 `k8s.io` 命名空间而不是直接放在 `default`？

    > ✅ **查看参考答案**
    > 第一，当 Pod 配置 `securityContext.runAsNonRoot: true` 时，`kubelet` 会在启动前直接校验镜像的 `USER` 元数据；如果写的是用户名（非数字），`kubelet` 无法直接判断该用户对应的 UID 是否为 `0`，会直接拒绝启动并报错 `container has runAsNonRoot and image has non-numeric user`（§1.2.5）。写数字 UID `65532:65532` 既免去解析 `/etc/passwd`，也天然适配极简 `distroless` / `scratch` 镜像。第二，`containerd` 通过命名空间隔离不同租户的镜像与容器：构建工具 `nerdctl` / `buildkitd` 默认操作 `default` 命名空间，而 Kubernetes（`kubelet` 与 `crictl`）仅消费 `k8s.io` 命名空间（§1.2.6），因此必须通过 `ctr -n k8s.io images import` 或 `nerdctl -n k8s.io load` 显式导入目标命名空间。


> 🎯 **CKA / CKAD / CKS 考点标注**
>
> - **CKAD 域 1（Application Design and Build · 20%）**：直接考核 **Define, build and modify container images**——编写或修改 Dockerfile（基础镜像、`ENV`、`EXPOSE`、`USER`）、构建打 tag、导出 OCI tar 归档或推送仓库（配套 [实验 01](../manual/01-container-image-build.md)）。
> - **CKS 域 5（Supply Chain Security · Minimize base image footprint）**：直接考核**多阶段构建瘦身**、移除 Shell/包管理器（`distroless` / `alpine` / `scratch`）、非 root 数字 UID 运行与纵深防御。
> - **CKA 前置底座**：虽无直接独立考题，但 cgroup v2 与 `SystemdCgroup` 对齐、OverlayFS 可写层撑爆触发 `DiskPressure` 驱逐、内存超 `memory.max` 触发 OOM（退出码 `137`）与 `crictl` 节点排障是**域 1（25%）**与**域 5（30%）**的底层钥匙。


---

# 第 2 章 Kubernetes 概述与架构

> **版本基线**：Kubernetes v1.38（GA） ｜ **认证标签**：Core ｜ **建议学时**：4 学时（含 30min 沙盒） ｜ **前置章节**：第 1 章 容器与云原生 ｜ **配套实验**：章内 Killercoda 沙盒（衔接 实验 03） ｜ **考核域覆盖**：CKA 域 1 架构（25%）· 全证排障底座

> 本章把 Kubernetes 的核心概念、声明式控制循环与组件通信机制一次讲透——这是整门课的知识起点；动手实验安排在第 3 章起的各章及实验手册中，本章 §2.9 提供 Killercoda 在线沙盒演练，让概念在搭建集群前先落地为直观体验。课程统一基于 **Kubernetes v1.38**（CKA 当前考核 v1.37→v1.38 过渡），涉及版本演进处均显式标注版本号。

## 学习目标

学完本章，你应该能够：

1. 用一段话说明 Kubernetes 是什么、解决什么痛点、给出哪些核心承诺
2. 完整解释 6 个核心概念（集群/节点、Pod、工作负载控制器、Service、命名空间、标签选择器）及它们之间的层级边界
3. 深刻理解**命令式 vs 声明式**两种操作哲学的本质区别与适用场景
4. 解释**控制循环（Control Loop）**：期望状态与当前状态如何被持续调和（自愈与弹性的共同引擎）
5. 详细讲解控制面四组件（`kube-apiserver`、`etcd`、`kube-scheduler`、`kube-controller-manager`）各自做什么、怎么做、为什么这样设计
6. 详细讲解数据面三组件（`kubelet`、`kube-proxy`、容器运行时 CRI）各自职责与工作机制
7. 说清组件间**星型通信的全流程**（读/写请求的完整旅程、双向 TLS 与关键端口）
8. 完整理解对象模型：Group/Version/Kind（GVK）与 `metadata`/`spec`/`status` 各字段含义
9. 熟练使用 `kubectl` 高频命令、kubeconfig 多上下文切换，并了解 v1.38 转正的 `kuberc` 偏好配置
10. 在 Killercoda 沙盒独立完成集群观察、Pod 创建、自愈验证、Service 暴露与扩缩容演练

---

## 2.1 Kubernetes 是什么

### 2.1.1 定义与来历

**Kubernetes（简称 K8s）** 是一个开源的**容器编排平台**，用于自动化容器化应用的**部署、调度、扩缩容、网络、存储与自愈**。

- **名称由来**：源自希腊语“舵手 / 领航员”；“K8s”是首字母 `K` + 中间 8 个字母 + 尾字母 `s` 的缩写
- **技术出身**：由 Google 于 2014 年发起开源，设计思想脱胎于 Google 内部运行十余年的大规模集群管理系统 **Borg**（常被称为“开源版 Borg”）
- **社区地位**：2015 年捐赠给 **CNCF（云原生计算基金会）**，于 2018 年 3 月成为 CNCF 首个**毕业项目（Graduated）**；同为 CNCF 毕业项目的还有 Prometheus、containerd、Envoy 等
- **行业事实标准**：AWS（EKS）、GCP（GKE）、Azure（AKS）、阿里云（ACK）、华为云（CCE）等所有主流公有云均提供托管 Kubernetes 服务

### 2.1.2 它解决什么（承接第 1 章痛点）

第 1 章讲过：Docker 擅长“在单机上跑起一个容器”，但**在多台机器上长期运维成百上千个容器**时痛点频出。Kubernetes 针对每个痛点给出了原生机制：

| 单机容器痛点 | Kubernetes 原生机制 | 本章 / 后续深化位置 |
| :--- | :--- | :--- |
| 容器崩溃、节点宕机无人接管 | **自愈（Self-healing）**：控制器自动重建、节点故障驱逐 | §2.3 控制循环、第 5 章 |
| 流量波动需要快速扩缩容 | **弹性伸缩**：手动 `scale` + 自动 HPA / 原地垂直扩缩 | §2.9 演练、第 7 章 |
| 容器 IP 每次重启都会变化 | **Service**：稳定虚拟 IP（ClusterIP）+ 集群 DNS 名称 | §2.2.4、第 9 章 |
| 多副本流量如何均衡分发 | **四层/七层流量治理**：Service + Gateway API / Ingress | §2.5.2、第 9–10 章 |
| “进程活着”不等于“服务可用” | **健康探针**：`startup` / `readiness` / `liveness` 探针 | 第 4 章 |
| 容器删除即丢失本地数据 | **持久化存储抽象**：Volume / PV / PVC / StorageClass / CSI | 第 11 章 |
| 配置与密钥散落、难以热更新 | **外部化配置**：ConfigMap / Secret + 静态加密 | 第 8 章、第 14 章 |
| 多团队、多环境混用互相干扰 | **多租户隔离**：Namespace + RBAC + ResourceQuota + NetworkPolicy | §2.2.5、第 7/9/11 章 |

### 2.1.3 核心承诺（设计宣言）

- **声明式，而非命令式**：你只需描述“最终期望状态”，Kubernetes 负责“如何达成并持续维持”
- **自愈**：系统永不停止地将当前状态向期望状态调和——进程崩溃、节点宕机、副本不足均自动修复
- **可移植**：同一套 YAML 清单与容器镜像，可以跑在裸机、私有云虚拟机或任意公有云托管集群上
- **可扩展**：通过 CRD（自定义资源）、Operator、CNI（网络）、CSI（存储）、CRI（运行时）插件机制无限演进——Kubernetes 不只是容器编排器，更是一个**可编程的云原生平台底座**

---

## 2.2 六个核心概念详解

> 本节每个概念都讲透底层设计逻辑；“怎么创建、怎么排障”的实操分布在第 3 章及实验手册中，重要概念会在全书反复呼应、逐层加深。

### 2.2.1 集群与节点

**集群（Cluster）** 是一组计算节点的集合，Kubernetes 在这组机器上统一调度与编排工作负载，对外呈现为一台“超级计算机”。

**节点（Node）** 是集群中的一台物理机或虚拟机，按职责分为两类：

- **控制面节点（Control Plane，旧称 Master）**：运行集群的管理大脑组件（§2.4）。默认带有保护污点，不运行普通业务容器（第 6 章详解污点与容忍）。生产环境通常部署 **3 个控制面节点**（奇数个，满足 etcd Raft 多数派共识）实现高可用。
- **工作节点（Worker Node）**：承载业务容器的计算节点，可按业务负载水平扩展。

每个节点上都运行着固定的数据面三件套：**`kubelet`**（节点代理）、**`kube-proxy`**（Service 转发规则同步）、**容器运行时**（如 `containerd`）。节点通过 `kubelet` 定期向控制面上报心跳，控制面据此判定节点是否健康（`Ready` / `NotReady`）。

> ℹ️ **排障关联**
> 排查任何集群级问题，第一步往往是 `kubectl get nodes -o wide`，确认所有节点状态均为 `Ready`（第 20 章展开分层排障）。


### 2.2.2 Pod：最小调度单元

**Pod 是 Kubernetes 调度与管理的最小单元**——而不是单个容器。理解这一点是学习全书的基石。

**Pod 的组成**：一个 Pod 封装了**一个或多个紧密协作的容器**，这些容器被整体调度到同一台节点上，共享：

- **同一个网络命名空间（Net NS）**：共享唯一的 **Pod IP** 和端口空间，内部容器之间直接通过 `localhost:<端口>` 通信
- **同一个 UTS 命名空间**：共享主机名（默认为 Pod 名）
- **共享存储卷（Volume）**：Pod 级别声明的卷可同时挂载给内部多个容器，实现零网络开销的文件共享
- **同一个生命周期**：一起被调度、一起终止（Pod 相当于一台“轻量级逻辑主机”）

**为什么需要 Pod 而不是直接调度容器**：生产中经常需要“主业务容器 + 辅助边车（Sidecar）容器”紧密协作（例如主应用 + 日志采集器、主应用 + 流量代理 Envoy）。把它们打包进同一个 Pod，共享网络和存储目录，既保持单一容器职责清晰，又避免了跨机协调的复杂度（K8s v1.33+ 已支持原生 Sidecar，第 4 章详解）。

**Pod IP**：每个 Pod 会获得一个集群内唯一的可路由 IP（本课程约定网段 `10.244.0.0/16`，由 CNI 网络插件分配，第 9 章详解）。**Pod IP 是临时的**——Pod 一旦重建就会获得新 IP，这正是 Service 存在的直接原因。

**Pod 生命周期概览**（第 4 章深度展开）：

```text
Pending（已创建/等待调度或拉镜像） → Running（容器运行中） → Succeeded / Failed（正常/异常退出）
                                                  └→ Terminating（优雅终止中）
```

> 💡 **核心认知**
> Kubernetes 中所有的**调度、扩缩容、健康检查、自愈重建**都以 **Pod** 为基本单位。Pod 本身是无状态、可随时销毁替换的“牲口（Cattle）”，而非精心呵护的“宠物（Pet）”。


### 2.2.3 工作负载控制器（Workload Controllers）

生产中几乎从不直接创建裸 Pod（裸 Pod 删除或节点宕机后不会重建），而是使用**工作负载控制器**声明“需要什么形态的 Pod、保持多少个副本、如何更新”：

- **Deployment（最常用）——无状态多副本应用**：
    - 通过下层 **ReplicaSet** 维持固定副本数（如 `replicas: 3` 始终保持 3 个健康副本）
    - 原生支持**滚动更新（Rolling Update）**与一键**回滚（Rollback）**
    - 支持手动 `kubectl scale` 与基于指标的 HPA 自动扩缩容
- **StatefulSet——有状态、有序应用**（如 MySQL 主从、etcd、Kafka）：
    - 为每个 Pod 提供**稳定且有序的编号**（`web-0`、`web-1`、`web-2`）
    - 配合 Headless Service 提供稳定 DNS 标识与独立持久化存储（每个 Pod 绑定独立 PVC）
    - 部署与缩容严格按序执行（先 0 后 1，缩容则逆序）
- **DaemonSet——每节点守护进程**：
    - 确保集群中**每个符合条件的节点恰好运行 1 个副本**
    - 典型用途：CNI 网络代理（`calico-node`）、节点监控采集（`node-exporter`）、日志采集（Fluent Bit）
    - 新节点加入集群时自动补齐副本
- **Job——一次性批处理任务**：
    - 保证任务执行到成功退出（`Completed`）为止，通过 `backoffLimit` 控制失败重试上限
- **CronJob——周期性定时任务**：
    - 按标准 Cron 表达式（如 `"0 2 * * *"` 每日凌晨 2 点）定期创建 Job 执行数据备份、报表计算等

> 🎯 **选型口诀（第 5 章实操深化）**
> **无状态用 Deployment、有状态用 StatefulSet、每节点守护用 DaemonSet、一次性批处理用 Job、周期定时用 CronJob**。完整实操见实验手册（实验 05）。


### 2.2.4 Service：稳定入口

**痛点**：Pod IP 随时可能因重建而变化，且多副本并存时调用方不可能硬编码多个 Pod IP。

**Service 的解法**：为一组后端 Pod 提供一个**生命周期独立、固定不变的虚拟 IP（ClusterIP）+ 集群 DNS 名称**，自动完成四层负载均衡。

**工作机制**：

1. Service 通过 `selector`（标签选择器，§2.2.6）动态匹配后端健康 Pod，将其 IP 与端口维护到 Endpoints / EndpointSlice 对象中
2. Kubernetes 为 Service 分配固定虚拟 IP（默认网段 `10.96.0.0/12`）
3. 每个节点上的 `kube-proxy`（§2.5.2）把转发规则同步进 Linux 内核：发往 ClusterIP 的流量由内核自动 DNAT 分发至后端 Pod
4. 集群 DNS（CoreDNS）把 Service 名称解析为该 ClusterIP，业务代码只需按服务名互访

**Service 类型速查**（第 9 章深入机制与选型）：

| 类型 | 作用域 | 核心机制 | 典型适用场景 |
| :--- | :---: | :--- | :--- |
| **ClusterIP（默认）** | 集群内部 | 分配集群内虚拟 IP，仅集群内可达 | 微服务间内部调用（默认首选） |
| **NodePort** | 集群外部 | 在所有节点开放同一端口（30000–32767）转发到 ClusterIP | 测试环境或自建裸机临时暴露 |
| **LoadBalancer** | 集群外部 | 对接云厂商创建外部负载均衡器，指向集群节点 | 公有云生产四层暴露 |
| **ExternalName** | 外部别名 | 返回 DNS `CNAME` 指向集群外域名（无虚拟 IP、无转发） | 统一封装集群外云数据库或第三方 API |
| **Headless（`clusterIP: None`）** | 集群内部 | 不分配虚拟 IP，DNS 直接返回所有后端 Pod IP 列表 | 配合 StatefulSet 或客户端自控负载均衡 |

> 💡 **核心认知**
> Pod 生生灭灭，IP 随时变化；**Service 是稳定锚点**——集群内微服务的调用边界与七层网关的后端目标永远指向 Service，而非裸 Pod IP。


### 2.2.5 命名空间（Namespace）

**命名空间（Namespace）** 将一个物理 Kubernetes 集群**逻辑切分**为多个相互隔离的虚拟工作空间：

- **命名唯一性隔离**：Pod、Deployment、Service、ConfigMap 等命名空间级资源在同一 Namespace 内重名会冲突，跨 Namespace 可同名共存
- **权限边界隔离**：RBAC 权限（Role / RoleBinding）可精准限制在单个 Namespace 内（第 12 章）
- **资源配额隔离**：配合 `ResourceQuota` 与 `LimitRange` 控制各团队/环境的 CPU、内存与对象数量上限（第 7 章）
- **典型划分**：按环境（`dev` / `staging` / `prod`）或按业务域（`order-prod` / `payment-prod`）划分

**内置命名空间**：

| 命名空间 | 用途 |
| :--- | :--- |
| `default` | 默认命名空间，命令未指定 `-n` 时资源默认落在这里 |
| `kube-system` | **系统核心组件**（`kube-apiserver`、`etcd`、`coredns`、CNI 插件等均在此运行） |
| `kube-public` | 公开只读命名空间，存放集群公共引导信息（如 `cluster-info` ConfigMap） |
| `kube-node-lease` | 存放各节点心跳租约（`Lease`）对象，降低高频节点心跳对控制面的开销 |

常用命令：`kubectl get ns` 查看所有命名空间；`-n <ns>` 指定命名空间；`-A`（`--all-namespaces`）查看全集群所有命名空间。

> ⚠️ **生产避坑：命名空间不隔离网络！**
> Namespace 隔离的是**对象名称、RBAC 权限和资源配额**，**默认并不隔离网络流量**——`dev` 命名空间的 Pod 默认可以直接 `curl` 到 `prod` 命名空间的数据库 Pod！实现网络隔离必须配置 **NetworkPolicy**（第 10 章详解）。


### 2.2.6 标签与选择器（Label & Selector）

**标签（Label）** 是附加在 Kubernetes 对象上的**结构化键值对**，例如：

```text
app=web    env=prod    tier=frontend    version=v1.2
```

Kubernetes 中几乎所有“松耦合关联”都依靠标签实现：控制器用标签认领 Pod、Service 用标签筛选流量后端、调度器用标签挑选节点、NetworkPolicy 用标签划定防火墙边界。

**选择器（Selector）** 用于按标签筛选对象，支持两种语法：

- **等值选择器**：`kubectl get pods -l app=web,env!=dev`（支持 `=`、`==`、`!=`）
- **集合选择器**：`kubectl get pods -l 'app in (web,api),tier notin (legacy)'`（支持 `in`、`notin`、`exists`）

```yaml
# Deployment 中通过 matchLabels 绑定受管 Pod
selector:
  matchLabels:
    app: web
---
# Service 中通过 selector 筛选流量后端 Pod
selector:
  app: web
```

**标签（Label） vs 注解（Annotation）**：

- **Label**：面向机器筛选的结构化键值对（长度和字符集受限），**可以被 Selector 匹配**
- **Annotation**：面向人与工具的非结构化附加信息（可存长文本、JSON、告警联系人、构建提交号），**不能被 Selector 匹配**

> 💡 **记忆法**
> **Label 是“索引标签 / 身份证号”**（用来查和关联），**Annotation 是“备注栏”**（只用来读和附加元信息）。


### 2.2.7 六个核心概念关系图

理解六个核心概念时，最容易混淆的是**物理层（集群与节点）**和**逻辑层（命名空间与 API 对象）**的边界：**Node 是集群级（Cluster-scoped）资源，不属于任何 Namespace**；Deployment、Pod、Service 才是 Namespace 内的逻辑对象，最终由调度器把 Pod 落到具体的 Worker Node 上运行。

```mermaid
flowchart TB
    subgraph CLUSTER["Kubernetes 集群（Cluster · 物理/集群边界）"]
        subgraph CP["控制面节点 Control Plane（集群级）"]
            CP_COMP["kube-apiserver / etcd / kube-scheduler / controller-manager"]
        end

        subgraph LOGICAL["逻辑边界：命名空间 Namespace（如 prod / dev）"]
            DEP["工作负载控制器\nDeployment / StatefulSet"]
            SVC["Service\n稳定虚拟 IP + DNS"]
            SEL["标签选择器\nLabel Selector"]
            POD["Pod × N\n最小调度单元"]
            DEP -. "管理期望副本" .-> POD
            SVC -. "路由流量" .-> POD
            SEL -. "按 app=web 关联" .-> POD
        end

        subgraph WN["工作节点 Worker Node × N（集群级）"]
            WN_COMP["kubelet / kube-proxy / containerd（承载 Pod 运行）"]
        end

        CP -. "控制循环调度与管理" .-> LOGICAL
        POD == "调度运行在" ==> WN
    end

    style CLUSTER fill:#F8FAFC,stroke:#326CE5,stroke-width:2px
    style CP fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style LOGICAL fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px
    style WN fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style POD fill:#DBEAFE,stroke:#2563EB
    style SVC fill:#FEF3C7,stroke:#D97706
    style DEP fill:#E0E7FF,stroke:#4F46E5
    style SEL fill:#F1F5F9,stroke:#64748B
```

> 读图要点：牢记三组核心关系——**集群包含物理节点**（Node 不在 Namespace 里）；**Namespace 组织逻辑对象**（控制器/Service/Pod）；**Label Selector 负责松耦合关联**，而 **Pod 最终被调度到 Worker Node 上由 containerd 运行**。

### 2.2.8 设计指南：企业级命名与标签规范

小团队临时测试可以随手起名；但在多人、多团队协作的生产集群中，缺少统一命名和标签规范很快就会把集群变成难以检索、无法分账的“资源垃圾场”。以下为可直接落地的企业生产基线：

**Kubernetes 官方推荐标准标签**（Helm、Prometheus、Argo CD、云厂商成本中心均原生识别）：

```yaml
metadata:
  labels:
    app.kubernetes.io/name: order-service      # 应用名
    app.kubernetes.io/version: "1.2.3"         # 应用版本号
    app.kubernetes.io/component: api           # 组件角色（api / worker / ui / db）
    app.kubernetes.io/part-of: e-commerce      # 所属业务系统
    app.kubernetes.io/managed-by: helm         # 部署管理工具
  annotations:
    owner-team: trade-team                     # 负责团队（告警路由）
    oncall: oncall-trade@example.com           # 值班联系人
    cost-center: "BU-001"                      # 成本分摊中心
```

**命名空间命名规范**：

```text
格式：{业务域或团队}-{环境}
示例：order-dev / order-prod / infra-monitoring / shared-middleware
禁止：纯数字、无意义缩写、超过 63 字符（RFC 1123 限制）、下划线（DNS 不兼容）
```

**核心对象命名规范**：

| 对象类型 | 推荐格式 | 生产示例 |
| :--- | :--- | :--- |
| Deployment | `{app}-{component}` | `order-api`、`payment-worker` |
| Service | `{app}-{component}-svc` | `order-api-svc` |
| ConfigMap | `{app}-{用途}-config` | `order-app-config` |
| Secret | `{app}-{用途}-secret` | `order-db-secret` |
| HTTPRoute / Ingress | `{app}-{component}-route` | `order-api-route` |
| PVC | `{app}-{component}-data` | `mysql-primary-data` |

> **决策逻辑**：**命名是给人看的（一眼辨识归属与用途），标签是给机器用的（自动筛选、路由、监控与计费）**。

---

## 2.3 命令式 vs 声明式，与控制循环 ⭐

> 本节阐述全书最重要的两个架构思想：**声明式 API** 与**控制循环（Control Loop）**。吃透本节，你就真正理解了 Kubernetes 与传统脚本自动化工具的本质代差。

### 2.3.1 命令式 vs 声明式：两种操作哲学

- **命令式（Imperative）——“告诉我每一步怎么做”**：
    - 操作者逐条下达具体指令，系统**只管当下执行，不记忆最终意图**
    - 典型例子：`docker run -d nginx`、`docker restart web`、`docker stop web`
    - 特点：临时调试极快，但缺乏状态追踪与自愈保证
- **声明式（Declarative）——“告诉我最终要什么状态”**：
    - 操作者提交一份描述**期望状态（Desired State）**的 YAML 清单，系统自动规划达成路径并**持续守护**
    - 典型例子：`kubectl apply -f web.yaml`（声明“需要 3 个 `nginx:1.27` 副本”）
    - 特点：配置即代码（可进 Git、可 Review、可回滚）、天然幂等、支持持续自愈

**`kubectl` 的三种操作模式对比**：

| 操作模式 | 典型命令 | 核心特点 | 典型示例 |
| :--- | :--- | :--- | :--- |
| 命令式命令 | `kubectl run` / `scale` / `expose` | 最快，适合临时排障或 CKA 快速生成模板 | `kubectl run tmp --image=busybox -- sleep 3600` |
| 命令式对象配置 | `kubectl create -f` / `replace -f` | 把 YAML 当作一次性指令，资源已存在时 `create` 直接报错 | `kubectl create -f pod.yaml` |
| **声明式对象配置** | **`kubectl apply -f`** | **生产标准**：以声明文件为事实来源，幂等创建或局部补丁更新 | `kubectl apply -f deploy.yaml` |

**为什么生产环境和 CI/CD 必须用 `kubectl apply`**：

1. **配置即代码（IaC）**：YAML 清单存入 Git 仓库，所有变更留痕、可 Code Review、可随时回滚
2. **幂等性（Idempotency）**：同一份 YAML 重复执行 `apply` 100 次结果完全一致，是自动化流水线的基础
3. **持续自愈**：期望状态写入 `etcd` 后，控制面会无限次修补任何偏离
4. **`create` vs `apply` 的关键差异**：`create -f` 遇到同名资源直接报错（`AlreadyExists`），只能建一次；`apply -f` 不存在则创建、已存在则增量更新，因此**生产发布标准一定是 `apply`**

> 💡 **核心认知**
> 命令式是“手把手教系统做事”，声明式是“给系统一张目标蓝图，让它自己达成并 7×24 小时守住底线”。


### 2.3.2 期望状态与当前状态

- **期望状态（Desired State）**：用户写在 YAML `spec` 里的目标（例如 `replicas: 3`、`image: nginx:1.27`）
- **当前状态（Current State）**：集群里此刻真实发生的客观情况（例如“当前只有 2 个 Pod 在跑，另 1 个节点失联了”），由系统写入 `status`

Kubernetes 把期望状态持久化在 `etcd` 中，然后通过控制器永不停止地消除“当前状态”与“期望状态”之间的偏差。

### 2.3.3 控制循环（Control Loop）：自愈与弹性的根源

Kubernetes 中每一个内置控制器（以及第三方 Operator）内部都运行着同一个无限循环（Reconcile Loop）：

```mermaid
flowchart LR
    obs["① 观察当前状态\n通过 Informer / Watch\n从 API Server 获取事件"] --> cmp{"② 对比差异\nDesired (spec)\nvs Current (status)"}
    cmp -- "一致：无需操作" --> obs
    cmp -- "有差异：触发调和" --> act["③ 执行调和动作\n创建 / 删除 / 更新对象\n推动趋近期望状态"]
    act --> obs

    style obs fill:#EFF6FF,stroke:#326CE5
    style cmp fill:#FFFBEB,stroke:#D97706
    style act fill:#ECFDF5,stroke:#059669
```

> 读图要点：**循环永不停止**——状态一致不是终点，而是继续观察；一旦出现偏离（Pod 崩溃、节点掉线、或者你改了 `replicas`），控制器立刻执行调和。**自愈（删了补）与弹性（改期望即扩缩）本质上是同一套引擎。**

**控制器内部三件套**：

- **Informer / Reflector**：通过 `kube-apiserver` 的 Watch 长连接监听资源变更事件并维护本地只读缓存（避免频繁直打 apiserver）
- **WorkQueue**：将发生变化的对象的 Key（如 `default/web`）放入去重限速工作队列
- **Worker（Reconciler）**：从队列取出 Key，读取 `spec` 与 `status`，执行幂等调和动作并回写最新状态

### 2.3.4 实例走查：Deployment 如何保证“3 个副本”

```mermaid
sequenceDiagram
    actor U as 用户
    participant API as API Server
    participant DEP as Deployment 控制器
    participant RS as ReplicaSet 控制器
    participant SCH as Scheduler
    participant KL as kubelet

    U->>API: kubectl apply（期望 replicas=3）
    API->>DEP: Watch 通知：新 Deployment
    DEP->>API: 调和：创建 ReplicaSet（replicas=3）
    API->>RS: Watch 通知：新 ReplicaSet
    RS->>API: 调和：创建 3 个 Pod 对象（未绑定节点）
    API->>SCH: Watch 通知：3 个 Pending Pod
    SCH->>API: 过滤+打分，将 Pod 绑定到具体 Worker 节点
    API->>KL: Watch 通知：本节点分配到新 Pod
    KL->>API: 通过 CRI 拉起容器并上报 Running
    Note over RS: 当前 3/3 Running，期望达成
    RS->>API: Watch 观察：1 个 Pod 被删除（仅剩 2 个）
    RS->>API: 立刻补建 1 个新 Pod → 恢复 3/3（自愈）
```

> 读图要点：**职责清晰分层**（Deployment 管版本/RS → RS 管副本数 → Scheduler 管节点落点 → kubelet 管容器运行），且**全程通过 API Server 异步接力，没有任何两个组件直接点对点调用**。

---

## 2.4 控制面组件详解

> 控制面（Control Plane）是集群的大脑。四个核心组件各司其职，全部围绕 `kube-apiserver` 形成星型协作拓扑。

### 2.4.1 kube-apiserver：集群的唯一入口

**地位**：整个集群唯一的 REST API 网关与管控大门——无论是 `kubectl`、各控制面/数据面组件还是集群内 Pod 调用 Kubernetes API，都必须经过它。

**一次写请求在 `kube-apiserver` 内部的五步管道**：

```mermaid
flowchart TD
    req[/"客户端请求\nkubectl / 组件 / Pod"/] --> authn["① 认证 Authentication\n你是谁？校验 X.509 证书 / Token / OIDC"]
    authn --> authz["② 授权 Authorization\n你能干什么？RBAC 权限规则匹配"]
    authz --> adm["③ 准入控制 Admission\n请求合规吗？Mutating 修改 + Validating / CEL 校验"]
    adm --> etcd[("④ 持久化写入 etcd\n保存集群期望状态")]
    etcd --> watch["⑤ 返回响应 & Watch 广播\n通知所有订阅该资源的控制器"]

    style req fill:#FFFBEB,stroke:#D97706
    style authn fill:#EFF6FF,stroke:#326CE5
    style authz fill:#EFF6FF,stroke:#326CE5
    style adm fill:#EFF6FF,stroke:#326CE5
    style etcd fill:#ECFDF5,stroke:#059669
    style watch fill:#F1F5F9,stroke:#475569
```

> 读图要点：**前三个关口（认证 → 授权 → 准入）缺一不可**，任一关口失败请求立即被拒（`401` / `403`），绝不会污染 `etcd`。

**`kube-apiserver` 的另外两大核心能力**：

- **Watch（监听）机制**：为各类控制器提供低延迟事件流，是控制循环的“眼睛”
- **API 发现（Discovery）**：支撑 `kubectl api-resources`、`kubectl api-versions` 与 `kubectl explain`，让客户端动态感知集群支持的所有内置与 CRD 资源

### 2.4.2 etcd：集群的状态存储

**地位**：集群唯一的状态数据库——所有对象的定义与状态（Pod、Deployment、Service、ConfigMap、Secret、RBAC 等）均以键值对形式存储在 `etcd` 中。

```text
/registry/pods/default/nginx
/registry/deployments/default/web
/registry/secrets/default/mysql-pass
```

**关键技术特性**：

- **Raft 分布式共识**：生产环境通常部署 **3 或 5 个奇数节点**；Raft 要求超过半数节点（Quorum = `⌊N/2⌋ + 1`）存活才能写入（3 节点容忍挂 1 台，5 节点容忍挂 2 台；4 节点与 3 节点容错能力相同反而增加投票开销，因此绝不部署偶数节点）
- **数据安全**：`Secret` 在 `etcd` 中默认以未加密的明文（protobuf/base64）落盘，生产必须开启静态加密（`EncryptionConfiguration` / KMS v2，第 14 章详解）
- **端口**：`2379`（客户端读写端口，仅 `kube-apiserver` 访问）、`2380`（etcd 集群节点间 Raft 同步端口）
- **职责边界**：`etcd` 只存**集群元数据与期望状态**，绝不存储业务应用数据（业务数据放在 PV 存储卷中，第 11 章）

> ⚠️ **生产避坑（CKA 必考）**
> **丢了 `etcd` 就等于丢了整个集群的记忆！** 控制面其他组件都是无状态的，崩溃重启后可以从 `etcd` 瞬间恢复；但 `etcd` 一旦损坏且无备份，集群无法从节点反推重建。因此定时快照与恢复演练（第 3/14 章）是管理员最高优先级的保底能力。


### 2.4.3 kube-scheduler：调度器

**职责**：监听尚未绑定节点（`spec.nodeName` 为空、状态 `Pending`）的新 Pod，通过两阶段算法选出最优节点并完成绑定（Binding）。

```mermaid
flowchart TD
    pending(["新 Pod 进入调度队列\n状态：Pending"]) --> filter["阶段一：过滤 Filtering（硬约束）\n资源 requests 够不够？\nnodeSelector / 亲和性 / 污点容忍 / 端口冲突？"]
    filter --> check{"候选节点\n数量 > 0？"}
    check -- "否（0 个可用）" --> fail["保持 Pending\n写入 FailedScheduling 事件"]
    check -- "是（≥1 个候选）" --> score["阶段二：打分 Scoring（软偏好）\n资源均衡度、Pod 反亲和打散\n镜像本地命中、拓扑分布偏好"]
    score --> bind["选最高分节点\n调用 API Server 写入 Pod.spec.nodeName"]

    style pending fill:#FFFBEB,stroke:#D97706
    style filter fill:#EFF6FF,stroke:#326CE5
    style score fill:#ECFDF5,stroke:#059669
    style fail fill:#FEF2F2,stroke:#DC2626
    style bind fill:#DBEAFE,stroke:#2563EB
```

> 读图要点：调度器只做“决策并写回 `nodeName`”，并不直接联系节点启动容器——真正拉起容器的是目标节点上的 `kubelet`。

> ℹ️ **排障关联**
> Pod 长期处于 `Pending` 状态，十有八九卡在过滤阶段——立即执行 `kubectl describe pod <pod名>` 查看 `Events` 中的 `FailedScheduling` 原因（常见：CPU/内存不足、污点未容忍、PVC 未绑定，第 20 章详解）。


### 2.4.4 kube-controller-manager：控制器集合

**职责**：将数十个内置控制器打包在同一个二进制进程中运行，各自通过独立控制循环调和对应的资源类型：

| 内置控制器 | 负责调和的对象与职责 |
| :--- | :--- |
| Deployment 控制器 | 管理滚动更新、版本回滚与下层 ReplicaSet |
| ReplicaSet 控制器 | 维持 Pod 期望副本数（自愈与扩缩容核心） |
| DaemonSet 控制器 | 确保每个匹配节点运行 1 个守护 Pod |
| Job / CronJob 控制器 | 驱动一次性任务完成与按计划周期触发 |
| EndpointSlice 控制器 | 根据 Service `selector` 实时同步健康后端 Pod IP |
| Node Lifecycle 控制器 | 监控节点心跳超时，标记 `NotReady` 并触发 Pod 驱逐 |
| Namespace / GC 控制器 | 清理被删除命名空间内的残余对象与级联垃圾回收 |

### 2.4.5 cloud-controller-manager（云环境适配器）

在公有云集群（EKS/GKE/ACK 等）中负责对接云厂商 API：自动创建 `LoadBalancer` 云负载均衡、同步云节点生命周期与云路由表。本课程自建 3 节点 kubeadm 裸机集群不运行该组件。

---

## 2.5 数据面组件详解

> 数据面（Worker Node 侧）是集群的“执行手臂”：负责真正拉起容器、配置网络转发规则并上报健康状态。

### 2.5.1 kubelet：节点上的“Kubernetes 代理”

**地位**：每个节点上唯一直接与 `kube-apiserver` 对话的系统代理进程（以 Linux systemd 服务运行，而非普通 Pod）。

**`kubelet` 的四步工作循环**：

1. **监听任务**：Watch `kube-apiserver`，发现 `spec.nodeName` 指向本节点的新 Pod（或读取本地 `/etc/kubernetes/manifests/` 目录下的静态 Pod 清单）
2. **驱动运行时（CRI）**：通过 gRPC 调用 `containerd` 创建 Pod 沙箱（`pause` 容器）、拉取镜像、挂载存储卷、配置 CNI 网络并启动业务容器
3. **持续巡检与采集**：按周期执行 `startup`/`liveness`/`readiness` 探针，并通过内置 cAdvisor 采集容器 CPU/内存指标供 `metrics-server` 与 HPA 消费
4. **心跳上报**：默认每 10 秒通过 `Lease` 对象向控制面续约；若超过 40 秒（`node-monitor-grace-period`）失联，控制面将节点标记为 `NotReady`

- **监听端口**：`10250`（HTTPS），供 `kube-apiserver` 发起 `kubectl logs` / `kubectl exec` / 指标拉取请求。

### 2.5.2 kube-proxy：Service 的“交通规则同步器”

**职责**：在每个节点上 Watch `kube-apiserver` 的 Service 与 EndpointSlice 变化，将四层负载均衡规则写入节点 Linux 内核。

- **iptables 模式**（经典默认）：按规则链线性遍历匹配（`O(n)`），后端采用概率随机分发
- **IPVS 模式**：基于内核 LVS 哈希表查表（`O(1)`），支持轮询（`rr`）、最少连接（`lc`）等算法，在数千 Service 规模下性能远超 iptables
- **nftables 模式**（现代演进，K8s v1.33+ GA）：新一代 Linux 内核包过滤框架，旨在逐步替代老旧 iptables 后端，兼顾高性能与更简洁的规则维护（第 9 章深入对比）

> 💡 **核心认知（高频面试与考试误区）**
> `kube-proxy` **不是用户态代理进程**！业务流量**完全不经过** `kube-proxy` 进程，而是直接在 Linux 内核态命中转发规则完成 DNAT；它也不做域名解析（服务发现由 CoreDNS 负责）。


### 2.5.3 容器运行时与 CRI

**CRI（Container Runtime Interface）** 是 `kubelet` 与底层容器运行时（如 `containerd`、CRI-O）之间的标准 gRPC 接口，彻底解耦了编排层与容器执行层：

```mermaid
flowchart LR
    KL["kubelet\n节点代理"] -- "CRI（gRPC 标准接口）" --> CR["容器运行时\ncontainerd 2.2"]
    CR --> SB["沙箱管理\nPod 级 pause 容器"]
    CR --> CM["容器生命周期\ncreate / start / stop / remove"]
    CR --> IM["镜像管理\npull / list / remove"]
    CR --> ST["运行时统计\nstats / cgroup v2"]

    style KL fill:#EFF6FF,stroke:#326CE5
    style CR fill:#ECFDF5,stroke:#059669
    style SB fill:#F8FAFC,stroke:#64748B
    style CM fill:#F8FAFC,stroke:#64748B
    style IM fill:#F8FAFC,stroke:#64748B
    style ST fill:#F8FAFC,stroke:#64748B
```

> 读图要点：`kubelet` 不关心底层是 `containerd` 还是 `CRI-O`，只要实现 CRI 接口即可无缝接入；底层镜像与容器执行遵循 **OCI 标准**，因此 Docker 构建的镜像可直接被 `containerd` 拉取运行。

**`pause` 容器（Pod 沙箱）**：每个 Pod 启动时最先拉起的极简基础设施容器——它牢牢占住 Pod 的网络命名空间（持有 Pod IP）与 IPC 命名空间，业务容器随后加入它的命名空间。即使主应用容器崩溃重启，只要 `pause` 容器还在，Pod IP 就保持不变。

---

## 2.6 组件通信全流程

> 整个集群采用**以 `kube-apiserver` 为中心的星型拓扑**，组件之间**零直连**，全链路默认启用 **HTTPS + 双向 TLS（mTLS）** 认证加密。

### 2.6.1 旅程一：`kubectl get pods` 读请求

```mermaid
sequenceDiagram
    actor U as 用户
    participant KC as kubectl
    participant API as API Server
    participant ETCD as etcd

    U->>KC: kubectl get pods
    KC->>KC: 读取 kubeconfig（集群地址 + 客户端证书）
    KC->>API: HTTPS GET /api/v1/namespaces/default/pods
    API->>API: 认证 → RBAC 授权
    API->>ETCD: 读取状态（高频读优先命中 apiserver Watch 缓存）
    ETCD-->>API: 返回 Pod 列表
    API-->>KC: 返回 JSON 响应
    KC-->>U: 格式化为终端表格输出
```

> 读图要点：读请求路径极短，且 `kube-apiserver` 内存维护了 Watch 缓存，常规 `list`/`get` 不会每次穿透打满 `etcd`。

### 2.6.2 旅程二：`kubectl apply -f web.yaml` 写请求

```mermaid
sequenceDiagram
    actor U as 用户
    participant KC as kubectl
    participant API as API Server
    participant ETCD as etcd
    participant DEP as Deployment 控制器
    participant RS as ReplicaSet 控制器
    participant SCH as Scheduler
    participant KL as kubelet
    participant CRI as containerd

    U->>KC: kubectl apply -f web.yaml
    KC->>API: 提交 Deployment 期望状态
    API->>API: 认证 → 授权 → 准入控制
    API->>ETCD: 持久化 Deployment
    API->>DEP: Watch 推送：新增 Deployment
    DEP->>API: 创建 ReplicaSet
    API->>RS: Watch 推送：新增 ReplicaSet
    RS->>API: 创建 3 个 Pod
    API->>SCH: Watch 推送：Pending Pod
    SCH->>API: 过滤+打分 → 绑定至 node2
    API->>KL: Watch 推送：node2 新分配 Pod
    KL->>CRI: 拉镜像、建 pause 沙箱、启业务容器
    KL->>API: 回写 Pod status=Running & Pod IP
    API->>ETCD: 更新状态落盘
```

> 读图要点：从 `kubectl apply` 到容器跑起来，本质是一场**基于 `etcd` 对象状态与 Watch 通知的异步接力**——每个组件只盯自己的上游状态、只改自己负责的字段，极大提升了系统解耦度与容错性。

### 2.6.3 通信安全：双向 TLS 与核心端口速查

集群初始化时由 `kubeadm` 生成根 CA（Certificate Authority），为 `apiserver`、`etcd`、`kubelet` 以及管理员 `kubeconfig` 签发独立证书对，双方通信互相校验身份（mTLS）。

| 组件 | 端口 | 协议 | 访问方 / 用途 |
| :--- | ---: | :---: | :--- |
| `kube-apiserver` | **6443** | HTTPS | 所有控制面/数据面组件 + `kubectl` 唯一入口 |
| `etcd` 客户端接口 | **2379** | HTTPS | 仅 `kube-apiserver`（与 `etcdctl` 备份恢复） |
| `etcd` 集群节点间 | **2380** | HTTPS | 仅 etcd 多节点间 Raft 共识复制 |
| `kubelet` API | **10250** | HTTPS | `kube-apiserver`（`logs`/`exec`/探针指标） |
| `kube-scheduler` | **10259** | HTTPS | 本地健康检查与指标采集 |
| `kube-controller-manager` | **10257** | HTTPS | 本地健康检查与指标采集 |

> ℹ️ **排障速查**
> 看到 `The connection to the server ...:6443 was refused`，直接排查控制面 `kube-apiserver`（及它依赖的 `etcd`）；节点报 `NotReady` 或 `kubectl logs` 超时，优先排查目标节点 `kubelet` 与 `10250` 端口连通性。


---

## 2.7 对象模型详解

> “一切皆 API 对象”——掌握统一的对象骨架，看懂一种 YAML 就能触类旁通所有 Kubernetes 资源。

### 2.7.1 Group / Version / Kind（GVK）：精准定位资源

```yaml
apiVersion: <group>/<version>   # 如 apps/v1、networking.k8s.io/v1、gateway.networking.k8s.io/v1
kind: <Kind>                    # 如 Deployment、Service、Pod、HTTPRoute
```

- **Group（API 组）**：按领域归类资源。**核心组（core）**没有组名，`apiVersion` 直接写 `v1`（包含 Pod、Service、ConfigMap、Secret、Node、Namespace）。常见扩展组包括：`apps/v1`（Deployment/StatefulSet/DaemonSet）、`batch/v1`（Job/CronJob）、`networking.k8s.io/v1`（Ingress/NetworkPolicy）、`gateway.networking.k8s.io/v1`（Gateway/HTTPRoute）、`rbac.authorization.k8s.io/v1`（Role/ClusterRole）、`autoscaling/v2`（HPA）。
- **Version（成熟度版本）**：`v1`（GA 稳定版，生产可用）、`v1beta1`（测试版，字段趋于稳定）、`v1alpha1`（实验版，默认关闭、可能不兼容变更）。
- **Kind（资源类型）**：大驼峰命名的对象类别。

```bash
kubectl api-resources            # 列出集群所有资源及其 API 组、短名与命名空间属性
kubectl explain pod              # 查看 Pod 顶层字段文档（写 YAML 的离线权威字典）
kubectl explain deployment.spec  # 逐层深入查看子字段类型与说明
```

### 2.7.2 metadata：对象的“身份档案”

| 字段 | 作用与约束 |
| :--- | :--- |
| `name` | 对象名称（同命名空间内唯一；须符合 DNS 子域名规范：小写字母、数字、连字符 `-`） |
| `namespace` | 所属命名空间（集群级对象如 `Node`、`PV`、`ClusterRole` 无此字段） |
| `labels` | 结构化标签键值对（§2.2.6，可被 Selector 匹配） |
| `annotations` | 非结构化注解（给人类/外部工具读的附加说明） |
| `uid` | 系统生成的全局唯一 UUID（删掉重建同名对象也会获得全新 `uid`） |
| `resourceVersion` | 并发乐观锁版本号（用于 Watch 续传与防写覆盖，无需手写） |
| `creationTimestamp` | 对象创建时间戳（系统自动填充） |

### 2.7.3 spec 与 status：期望 vs 现实

- **`spec`（Specification）**：由**用户声明**，描述“我期望系统达到的状态”
- **`status`**：由**集群控制器持续回写**，描述“系统此刻的真实状态”，用户不手写它

> 💡 **记忆法**
> `spec` 是你递交的“**心愿单**”，`status` 是系统实时更新的“**体检报告**”——控制循环不断对比这两份清单并抹平差异。


```bash
kubectl get pod nginx -o yaml
# 上半部分 spec：你声明的容器镜像、端口、探针等期望配置
# 下半部分 status：系统回写的 phase、podIP、hostIP、conditions 等实时状态
```

### 2.7.4 完整示例：Deployment 对象逐字段剖析

```yaml
apiVersion: apps/v1                 # GVK 定位：apps 组的 v1 稳定版
kind: Deployment                    # 资源类型：无状态部署控制器
metadata:                           # 身份档案
  name: web                         # 名称（default 命名空间内唯一）
  namespace: default                # 命名空间
  labels:                           # Deployment 自身标签
    app: web
spec:                               # 期望状态（用户编写）
  replicas: 3                       # 期望维持 3 个副本
  selector:                         # 选择器：认领哪些 Pod 归我管
    matchLabels:
      app: web
  template:                         # Pod 模板：定义每个副本 Pod 的长相
    metadata:
      labels:
        app: web                    # 必须与上方 selector.matchLabels 完全匹配
    spec:
      containers:
      - name: nginx
        image: nginx:1.27
        ports:
        - containerPort: 80
# status 由系统自动维护：replicas、readyReplicas、availableReplicas、conditions...
```

---

## 2.8 kubectl、kubeconfig 与 v1.38 新特性

### 2.8.1 kubectl 命令体系

`kubectl` 是操作 Kubernetes 的官方命令行客户端，统一语法为：`kubectl <动词> <资源类型> [名称] [选项]`。

| 高频动词 | 作用 | 常用示例 |
| :--- | :--- | :--- |
| `get` | 列出资源摘要（`-o wide` 看节点/IP，`-o yaml` 看完整定义） | `kubectl get pods -A -o wide` |
| `describe` | 查看对象详细配置与底部 **Events 事件**（排障第一命令） | `kubectl describe pod nginx` |
| `apply` | **声明式**创建或增量更新（幂等，生产标准） | `kubectl apply -f web.yaml` |
| `create` | 命令式对象创建（常配合 `--dry-run=client -o yaml` 生成模板） | `kubectl create deploy web --image=nginx --dry-run=client -o yaml` |
| `run` / `expose` | 快速创建裸 Pod 或为工作负载创建 Service | `kubectl expose deploy web --port=80` |
| `delete` | 删除指定对象或清单内全部对象 | `kubectl delete -f web.yaml` |
| `explain` | 离线查询 API 字段文档 | `kubectl explain pod.spec.containers` |
| `logs` | 查看容器标准输出日志（`-f` 实时跟踪，`-p` 看上次崩溃日志） | `kubectl logs -f web-xxx` |
| `exec` | 进入容器执行交互或诊断命令（须用 `--` 分隔容器内命令） | `kubectl exec -it web-xxx -- sh` |
| `scale` | 手动调整副本数 | `kubectl scale deploy web --replicas=5` |
| `label` / `annotate` | 动态增删改对象标签或注解 | `kubectl label node node2 disk=ssd` |
| `config` | 管理 kubeconfig 与多集群上下文 | `kubectl config use-context prod` |

**高频全局选项**：`-n <ns>` 指定命名空间、`-A` 查看所有命名空间、`-l k=v` 按标签筛选、`-f <file>` 指定 YAML 文件、`-w` 持续 Watch 变化、`-o wide|yaml|json|jsonpath=...` 定制输出格式。

### 2.8.2 kubeconfig 与多上下文切换

**kubeconfig**（默认 `~/.kube/config`）是 `kubectl` 的“集群通讯录 + 身份凭证”，由三段核心配置组成：

```yaml
clusters:      # 集群列表：API Server 地址 + CA 证书
- cluster:
    server: https://192.168.0.11:6443
    certificate-authority-data: <CA base64>
  name: kubernetes
users:         # 用户身份：客户端证书或 Token
- name: kubernetes-admin
  user:
    client-certificate-data: <证书 base64>
    client-key-data: <私钥 base64>
contexts:      # 上下文：把“集群 + 用户 + 默认命名空间”绑定成一个快捷配置
- context:
    cluster: kubernetes
    user: kubernetes-admin
    namespace: default
  name: kubernetes-admin@kubernetes
current-context: kubernetes-admin@kubernetes
```

```bash
kubectl config get-contexts         # 列出所有上下文（* 号标记当前生效）
kubectl config use-context <名称>    # 一键切换目标集群/身份（CKA 每题必用）
kubectl config current-context      # 确认当前上下文，防止误操作生产集群
```

### 2.8.3 Kubernetes v1.38 新特性：`kuberc` 与 WebSockets 流式传输

Kubernetes **v1.38** 在 `kubectl` 体验与通信可靠性上迎来两项正式转正（GA）的实用改进：

1. **`kuberc` 用户偏好配置文件（v1.38 GA）**：支持通过 `~/.kube/kuberc`（与集群凭证 `kubeconfig` 分离）统一定义个人命令别名与默认参数（例如默认开启服务端应用 Server-Side Apply 或交互式删除确认），不再把个人习惯硬塞进 shell alias 或污染团队共享的 `kubeconfig`。
2. **WebSockets 流式传输（v1.38 GA）**：`kubectl exec`、`attach`、`port-forward` 与 `cp` 等流式交互操作全面采用标准 WebSockets 替代历史遗留的 SPDY 协议，显著提升了穿越企业反向代理、CDN 与 API 网关时的连接稳定性。

---

## 2.9 【沙盒演练】Killercoda：零成本接触真实集群

> **设计意图**：从零安装 3 节点集群需要 60–90 分钟（第 3 章）。本节先借助免费在线沙盒 **Killercoda** 在 30 分钟内把本章抽象概念（系统组件、Pod、`spec` vs `status`、控制循环自愈、Service、弹性扩缩）变成亲手可见的真实反馈。

### 2.9.1 环境准备（5 分钟）

1. 打开浏览器访问 **https://killercoda.com/playgrounds/scenario/kubernetes**
2. 使用 GitHub 账号或邮箱登录并点击 **Start**，约 1 分钟后右侧终端自动就绪
3. 沙盒单次运行时长 **1 小时**，到期自动销毁；若单节点控制面存在污点导致业务 Pod 处于 `Pending`，先执行：`kubectl taint nodes --all node-role.kubernetes.io/control-plane-`

### 2.9.2 演练 1：认识集群与核心组件（3 分钟）

```bash
kubectl get nodes -o wide          # 观察节点名称、Ready 状态、角色与 K8s 版本
kubectl get pods -A                # 浏览全集群所有命名空间的 Pod
kubectl get pods -n kube-system    # 聚焦核心系统组件
```

> ℹ️ **观察点**
> 在 `kube-system` 中逐一对照 §2.4/§2.5 的架构组件：`kube-apiserver`、`etcd`、`kube-scheduler`、`kube-controller-manager`（控制面四大组件）、`kube-proxy`（节点转发同步）、`coredns`（集群 DNS）以及 `calico-node` / `flannel`（CNI 网络插件）。架构图里的每个方块，此刻都是真实运行着的 Pod。


### 2.9.3 演练 2：describe 解剖核心组件（5 分钟）

```bash
kubectl describe pod -n kube-system kube-apiserver-<控制面节点名>
```

> ℹ️ **观察点**
> 重点查看两处：一是 `Containers` 段的启动参数（如 `--authorization-mode`、`--etcd-servers`、`--service-cluster-ip-range`，直接印证 §2.4.1）；二是底部的 `Events` 事件时间线，这是全书排障最核心的标准动作。


### 2.9.4 演练 3：创建第一个 Pod，对照 spec 与 status（5 分钟）

```bash
kubectl run nginx --image=nginx:1.27
kubectl get pods -o wide
kubectl describe pod nginx
kubectl get pod nginx -o yaml
```

> ℹ️ **观察点**
> 在 `get pods -o wide` 中确认 `READY 1/1`、`STATUS Running`、分配到的 Pod IP（如 `10.244.x.x`）与落点节点；在 `-o yaml` 输出中亲眼对照上半部 `spec`（心愿单）与下半部 `status`（系统回写的体检报告）。


### 2.9.5 演练 4：亲眼见证控制循环自愈（5 分钟）⭐

```bash
# ① 裸 Pod：没有控制器守护，删除后彻底消失
kubectl delete pod nginx
kubectl get pods

# ② Deployment 托管的 Pod：删掉 1 个，控制循环数秒内自动补齐
kubectl create deployment web --image=nginx:1.27 --replicas=2
kubectl get pods -o wide
kubectl delete pod web-<随机后缀>
kubectl get pods
```

> 💡 **核心认知（全书第一个“顿悟时刻”）**
> 裸 Pod 删了就没了；Deployment 管理的 Pod 删了瞬间自动重建且名字后缀焕然一新——因为 ReplicaSet 控制器的控制循环持续对比 `spec.replicas: 2` 与实际数量，发现偏差立刻调和。


### 2.9.6 演练 5：Service 稳定入口与一键扩缩容（5 分钟）

```bash
kubectl expose deployment web --port=80 --target-port=80 --type=ClusterIP --name=web-svc
kubectl get svc

# 从集群内发起访问（验证域名解析 + Service 转发）
kubectl run curl-test --image=curlimages/curl -it --rm -- sh -c "curl -s http://web-svc | head -5"

# 修改期望副本数：2 → 5，控制器自动补齐
kubectl scale deployment web --replicas=5
kubectl get pods

# 清理演练资源
kubectl delete deployment web
kubectl delete svc web-svc
```

### 2.9.7 演练对照自查

| 演练环节 | 印证的核心概念 | 对应小节 |
| :--- | :--- | :---: |
| 查看 `kube-system` | 控制面与数据面组件均以标准 Pod/进程形态运行 | §2.4、§2.5 |
| `describe` 组件 | 对象结构、启动参数与 `Events` 证据链 | §2.4.1、§2.7 |
| 建 Pod 读 YAML | 命令式操作、`spec` 与 `status` 分离 | §2.3.1、§2.7.3 |
| 删 Pod 观自愈 | 控制循环（Watch + Reconcile） | §2.3 |
| Service + `scale` | 稳定虚拟 IP 入口、声明式弹性伸缩 | §2.2.4、§2.3.4 |

> **衔接实验手册**：上述基础命令的完整训练见 [实验 03“Kubectl 基础与公共操作”](../manual/03-cluster-installation.md)；第 3 章搭建完自有 3 节点集群后，欢迎重新跑一遍深化手感。

---

## 本章小结

- **Kubernetes 定位**：CNCF 首个毕业的容器编排与可编程云原生平台底座，核心承诺是声明式、自愈、可移植、可扩展
- **六大核心概念与边界**：集群包含物理节点（集群级）；Namespace 逻辑隔离工作负载、Pod、Service；Label Selector 实现松耦合关联；Pod 是最小调度单元，最终调度至 Worker Node 运行
- **核心设计哲学**：生产坚持声明式（`kubectl apply`）；控制循环（Informer + WorkQueue + Worker）持续调和 `spec` 与 `status`，是自愈与弹性的统一引擎
- **控制面与数据面**：`apiserver` 是唯一星型入口（认证→授权→准入→持久化 + Watch）；`etcd` 是 Raft 分布式状态记忆（奇数节点、必做备份）；`scheduler` 两阶段过滤+打分；`controller-manager` 承载内置控制器；节点侧 `kubelet` + `kube-proxy`（内核规则转发）+ `containerd`（CRI）协同执行
- **对象与客户端**：GVK + `metadata`/`spec`/`status` 构成所有资源统一骨架；掌握 `kubectl` 高频命令、`kubeconfig` 上下文切换及 v1.38 转正的 `kuberc` 与 WebSockets 流式传输

**衔接下一章**：第 3 章将使用 `kubeadm` 从零搭建你自己的 3 节点生产风格集群——你会亲手把本章讲过的每一个组件逐一装起来、配好证书与网络插件，真正迈入实战阶段。

## 思考题

1. 为什么“Pod 是调度的最小单元”而不是容器？Pod 内多个容器共享什么？这给 Sidecar 模式带来什么好处？

    > ✅ **查看参考答案**
    > 因为 Kubernetes 把“一个或多个紧密协作的容器 + 共享资源 + 统一生命周期”打包为一个逻辑主机来调度（§2.2.2）。Pod 内容器共享同一网络命名空间（同一 Pod IP，可通过 `localhost` 互通）、同一 UTS 主机名、共享存储卷并同生共死。这使得主容器与日志采集、流量代理等 Sidecar 容器能够零网络损耗共享本地文件与端口，同时又各自保持独立的镜像与构建节奏。


2. 控制循环中，“观察”依靠 `kube-apiserver` 的什么机制？“调和”具体由谁执行？

    > ✅ **查看参考答案**
    > “观察”依靠控制器内部的 Informer / Reflector 通过 `kube-apiserver` 的 **Watch 长连接机制**订阅资源变更事件（§2.4.1）；“调和”由 `kube-controller-manager` 中对应的控制器（如 Deployment、ReplicaSet 控制器）的 Worker 执行：取出队列对象，对比 `spec`（期望）与 `status`（当前），并调用 API Server 发起创建、更新或删除动作（§2.3.3）。


3. 如果 `etcd` 数据完全丢失且没有备份，集群会发生什么？为什么说其他控制面组件无法重建它？

    > ✅ **查看参考答案**
    > `etcd` 存储了集群所有对象的期望状态与元数据（Pod、Deployment、Service、ConfigMap、Secret、RBAC 等），是集群唯一的“记忆”（§2.4.2）。`kube-apiserver`、`kube-scheduler`、`kube-controller-manager` 都是无状态的，只能读取 `etcd` 工作；一旦 `etcd` 彻底丢失，集群等于失忆，无法从工作节点反向重建完整的控制器意图与配置，因此定期快照与恢复演练是生产底线与 CKA 必考点。


4. `kubectl create -f` 与 `kubectl apply -f` 的根本区别是什么？为什么生产 CI/CD 流水线必须用 `apply`？

    > ✅ **查看参考答案**
    > `kubectl create -f` 是命令式对象配置，把 YAML 当作一次性创建指令，资源已存在时直接报错（`AlreadyExists`）；`kubectl apply -f` 是声明式对象配置，天然**幂等**——资源不存在则创建、已存在则计算差异做补丁更新（§2.3.1）。CI/CD 必须用 `apply`，因为流水线需要支持重复执行、YAML 进 Git 审查与版本回滚，并让控制面持续守护期望状态。


5. 在 Killercoda 演练 4 中，裸 Pod 删除后不会重建，而 Deployment 托管的 Pod 会自动重建——请用控制循环完整解释。

    > ✅ **查看参考答案**
    > 裸 Pod 没有上层控制器为其维护期望副本数，删除后没有任何控制器认为“当前状态偏离期望”，因此不会重建。而 Deployment 托管的 Pod 由下层 ReplicaSet 控制器持续监控（期望 `replicas: 2`）：删除 1 个 Pod 后，ReplicaSet 通过 Watch 立刻观察到实际副本降为 1，触发控制循环调和动作补建 1 个全新 Pod（后缀变化即为重建证明），直至恢复 `2/2`（§2.3.4、§2.9.5）。


6. 一条 `kubectl apply -f deploy.yaml` 命令从敲下回车到容器真正启动，依次经过哪 5 个核心组件的接力？

    > ✅ **查看参考答案**
    > ① **`kube-apiserver`**：完成认证 → 授权 → 准入后把 Deployment 持久化到 `etcd` 并广播 Watch 事件；② **Deployment 控制器**：Watch 到新 Deployment，调和创建子对象 ReplicaSet；③ **ReplicaSet 控制器**：Watch 到新 RS，按 `replicas` 创建 Pod 对象；④ **`kube-scheduler`**：Watch 到未调度 Pod，经 Filtering + Scoring 选出最优节点并回写 `spec.nodeName`；⑤ **`kubelet`**：Watch 到本节点新 Pod，通过 CRI 调用 `containerd` 建 `pause` 沙箱、拉镜像、起容器并回写 `Running` 状态（§2.6.2）。


7. `kube-proxy` 是“代理进程”吗？业务流量真的会流经它吗？

    > ✅ **查看参考答案**
    > **不是代理进程，业务流量完全不经过它**。`kube-proxy` 只负责监听 API Server 的 Service 与 EndpointSlice 变化，将四层转发规则（iptables / IPVS / nftables）提前同步到节点 Linux 内核中；真实流量进入节点后直接在内核态命中规则完成 DNAT 转发至后端 Pod，从而获得极高转发性能（§2.5.2）。


> 🎯 **CKA 考点标注（域 1：集群架构、安装与配置 · 权重 25%）**
>
> - **架构必考**：控制面/数据面各组件职责、`apiserver` 唯一星型入口、`etcd` 状态存储与 Raft 奇数节点原则、`kubelet` 心跳决定节点健康、核心端口（`6443` / `10250` / `2379`）
> - **命令必考**：`kubectl get` / `describe` / `apply` / `explain`、多集群上下文切换（`kubectl config use-context`）、`-o yaml` 区分 `spec` 与 `status`
> - **机制必考**：声明式（`apply`）vs 命令式（`create`/`run`）、控制循环自愈、调度器两阶段（Filtering + Scoring）
> - **排障联动（域 5，30%）**：本章是全部故障排查的底层地图——看到报错第一反应定位到对应组件，均源自本章


---

# 第 3 章 集群安装与配置

> **版本基线**：Kubernetes v1.38 · containerd 2.4.x · Calico v3.32.4 ｜ **认证标签**：CKA · CKS ｜ **建议学时**：5 学时（理论 2h + 搭建实验 3h） ｜ **前置章节**：第 1 章 · 第 2 章 ｜ **配套实验**：实验 03 集群安装 · 实验 18 维护 ｜ **考核域覆盖**：CKA 域 1（25% · 最高权重） / CKS 域 1（二进制校验与安全基线）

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

> 💡 **决策逻辑**
> 学习阶段必须选择“过程完全透明”的工具——**`kubeadm`** 用一条 `kubeadm init` 初始化完整控制面、一条 `kubeadm join` 加入工作节点，把第 2 章讲过的证书、静态 Pod、`etcd`、`kube-proxy`、CoreDNS 逐一呈现在你面前；云托管服务把这些全部隐藏了，遇到故障无从下手。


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

> ⚠️ **生产避坑：云主机内网常见冲突**
> 不少私有云与办公网主机本身就在 `10.244.x.x` 或 `192.168.x.x` 网段。如果宿主机内网恰巧用了 `192.168.0.0/16`，**切忌**再把 Pod 网段配成 `192.168.0.0/16`（旧版 Calico 官方示例默认恰恰是 `192.168.0.0/16`！）。动手前务必先用 `ip addr` 看清宿主机网段，再挑一个彻底错开的 RFC 1918 私有网段（如 `10.244.0.0/16` 或 `172.16.0.0/16`）。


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

> ⚠️ **生产避坑：哈希不一致的三种常见原因**
> 校验 `sha512sum` 出现 `FAILED` 时，不一定都是恶意投毒，应按顺序排查：① **版本或架构不匹配**（例如本机是 `v1.38.0` `arm64`，却拉了 `amd64` 或 `v1.38.1` 的 `.sha512`）；② **国内镜像缓存截断或下载不完整**（检查文件大小与 `curl -fsSL` 退出码，防止把 HTTP 404/502 HTML 错误页存成了 `.sha512`）；③ **发行版二次打包差异**（极少数 OS 维护者或私有镜像会重新编译二进制导致字节流与 `dl.k8s.io` 不同——此时必须回到所属仓库的 GPG 签名与 `dpkg --verify` 链路核实，不可跳过验证）。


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

> ⚠️ **生产避坑：切忌把 containerd 1.x 的旧配置直接贴进 2.2！**
> 很多网络老教程仍让你用 `sed` 修改 `config.toml` 中旧版的 `io.containerd.grpc.v1.cri` 路径，在 **containerd 2.2** 里该字段已被废弃或迁移！正确做法是先执行 `containerd config default > /etc/containerd/config.toml`，核对 `version = 3` 结构后再精准开启 `SystemdCgroup = true`，并重启 `containerd` 与校验 `kubelet` 日志无 cgroup driver mismatch 告警。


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

> ℹ️ **排障关联：初始化失败别急着 `kubeadm reset`！**
> 很多学员一看到 `wait-control-plane` 超时就立刻执行 `kubeadm reset` 推倒重来，白白清掉已生成的 PKI 证书。正确动作是按顺序做三步定位：① 执行 `journalctl -u kubelet -n 80 --no-pager` 找到**第一个** `ERROR`；② 执行 `crictl ps -a` 与 `crictl images` 确认控制面镜像及 `pause` 沙箱镜像是否拉取成功；③ 确认 `/etc/containerd/config.toml`（`version = 3`）中 `SystemdCgroup = true` 已生效。补齐根因后重启 `kubelet`，控制面往往几十秒内即恢复健康！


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

> ℹ️ **提示**
> 记得在 `/etc/containerd/config.toml` 的 `[plugins.'io.containerd.cri.v1.images'.registry]` 中设置 `config_path = "/etc/containerd/certs.d"`，否则 `hosts.toml` 不会被加载（实测脚本与完整参数见 [实验 03 附录 B](../manual/03-cluster-installation.md)）。


> 🔧 **真实生产排障微案例：containerd 2.2 升级后控制面卡死在 wait-control-plane**
> **现象**：某运维团队在新装的 Ubuntu 24.04 + Kubernetes v1.38 集群上沿用旧脚本安装 `containerd 2.2` 并修改 `config.toml`，执行 `kubeadm init` 后持续卡在 `[wait-control-plane] Waiting for the kubelet to boot up the control plane...`，最终超时报错。
> **根因**：`journalctl -u kubelet` 中出现两条关键错误——① `failed to pull sandbox image "registry.k8s.io/pause:3.10.1": deadline exceeded`；② 旧脚本用 `sed` 匹配的是 containerd 1.x 的 `io.containerd.grpc.v1.cri`，导致 `containerd 2.2`（`version = 3`）中 `SystemdCgroup = true` 根本未生效！
> **修复**：重新生成 `version = 3` 配置，按新路径 `[plugins.'io.containerd.cri.v1.runtime'.containerd.runtimes.runc.options]` 正确设置 `SystemdCgroup = true`，在 `pinned_images` 对齐可达 `pause` 镜像并重启 `containerd` 与 `kubelet`，无需 `kubeadm reset`，控制面 40 秒内全绿通过。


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

    > ✅ **查看参考答案**
    > Docker 是“全家桶”架构（`dockerd` + `containerd` + CLI/网络/存储抽象），而 Kubernetes 只需要“按 CRI 标准跑容器”这一层。`containerd` 本身就是 Docker 的底层引擎且原生实现 CRI 接口，去掉 `dockershim` 少了一层抽象与故障点，更轻、更快、更稳定（§3.3.1）。本质区别是 K8s 直接通过 gRPC 驱动 `containerd` 而非绕道 `dockerd`；镜像仍遵守 OCI 标准，开发机照样可以用 Docker 构建镜像。


2. 节点、Pod、Service 三个网段为什么必须互不重叠？如果 Pod 网段也配成和节点相同的 `192.168.0.0/16` 会发生什么？

    > ✅ **查看参考答案**
    > 三者用途完全不同：节点网段是宿主机真实网卡 IP，Pod 网段是 CNI 分配的容器虚拟 IP，Service 网段是 ClusterIP 虚拟地址（§3.2.3）。若 Pod 网段与节点网段重叠，宿主机内核路由表无法区分目标 IP 属于物理主机还是集群 Pod，数据包会被错误转发或直接丢弃，集群网络立刻陷入混乱。正确做法是选明显错开的网段，如节点 `192.168.0.0/24`、Pod `10.244.0.0/16`、Service `10.96.0.0/12`。


3. `kubeadm init` 的七个步骤中，哪一步对应第 2 章的“静态 Pod”？控制面组件为什么必须用静态 Pod 而非 Deployment 来管理？

    > ✅ **查看参考答案**
    > 对应第 ④ 步（生成静态 Pod 清单至 `/etc/kubernetes/manifests/`），第 ⑤ 步由 `kubelet` 直接监听该目录拉起 `kube-apiserver`、`etcd` 等组件（§3.5）。必须用静态 Pod 是为了打破“先有鸡还是先有蛋”悖论：Deployment 等控制器对象必须写入 `kube-apiserver` 才能调和，而此时 `apiserver` 本身还未启动；静态 Pod 由 `kubelet` 独立管理、不依赖 `apiserver`，适合作为集群自举引擎。


4. 工作节点执行 `kubeadm join` 时，为什么同时需要 `--token` 和 `--discovery-token-ca-cert-hash`？缺一个有什么风险？

    > ✅ **查看参考答案**
    > `token` 是控制面签发的一次性入场券（默认 24 小时有效），用来证明“节点是被邀请加入的”；`CA hash` 是控制面根 CA 证书的指纹，用来验证“对方确实是真正的 `kube-apiserver`”（§3.6）。缺 `token` 认证失败无法入群；缺 `CA hash` 则无法防范中间人攻击，可能被伪造的假 `apiserver` 欺骗并窃取节点证书。`token` 过期不影响已加入节点，用 `kubeadm token create --print-join-command` 重新生成即可。


5. 为什么刚 `join` 完、还没安装 CNI 插件时，所有节点状态都一直停留在 `NotReady`？

    > ✅ **查看参考答案**
    > `join` 成功仅说明节点已完成 TLS Bootstrap 并向控制面注册了身份，但此时还没有安装 CNI 网络插件，Pod 无法获得 IP、跨节点网络也不通。`kubelet` 会持续检测本机网络插件就绪状态，发现缺失即上报 `NetworkPluginNotReady`，因此 `NotReady` 是正常中间态；部署完 Calico/Cilium/Flannel 后节点会自动转为 `Ready`（§3.6、§3.7.1）。


6. 如果在 `containerd 2.2` 节点上漏改了 `SystemdCgroup = true`（或改错了旧版 1.x 配置路径），会带来什么隐患？为什么控制面初始化失败后不要动辄执行 `kubeadm reset`？

    > ✅ **查看参考答案**
    > 在 cgroup v2 系统中 `kubelet` 默认使用 `systemd` 驱动；若 `containerd 2.2` 未在 `version = 3` 的新路径 `[plugins.'io.containerd.cri.v1.runtime'.containerd.runtimes.runc.options]` 下开启 `SystemdCgroup = true`，两者会争夺不同的 cgroup 驱动树，导致 Pod 资源限额失灵甚至组件异常重启（§3.3.3）。而初始化失败后先别 `kubeadm reset`，是因为多数故障（如 `pause` 镜像超时或 `config.toml` 写错）只需修复根因并重启 `containerd`/`kubelet` 即可自愈；盲目 `reset` 会删掉已生成的证书与配置，徒增排障与重装成本（§3.5）。


7. 给一个“只求测试环境 Pod 能互通、完全不需要 NetworkPolicy”的小型实验集群选 CNI，你选什么？生产通用集群呢？

    > ✅ **查看参考答案**
    > 小型极简实验集群选 **Flannel**——基于 VXLAN、架构最轻最简单，满足“只要能通”的诉求（§3.7.2）。通用生产集群优先选 **Calico v3.32+**（BGP/VXLAN 高性能 + 原生 `NetworkPolicy` + 排障直观）；若追求超大规模极限性能、L7 策略与替代 `kube-proxy` 的 eBPF 一体化能力，则选 **Cilium**。


8. 已经使用 `apt-get` 和官方 `Release.key` 安装了 `kubeadm`/`kubelet`/`kubectl`，为什么 CKS 仍要求掌握用 `sha512sum` 校验官方发行二进制？如果哈希比对返回 `FAILED` 该怎么排查？

    > ✅ **查看参考答案**
    > 二者信任锚点与防护阶段互补（§3.2.7）：APT 的 `signed-by` GPG 签名验证仓库元数据与 `.deb` 包来源真实性；但若升级/气隙分发时直接下载裸二进制、绕过 APT，或部署后怀疑 `/usr/bin/*` 被提权篡改，APT 不会实时告警，必须借助官方 `dl.k8s.io/*.sha512` 执行 `sha512sum --check` 验证字节流逐位一致。返回 `FAILED` 时应立即中止部署并依次排查：① 版本号与 CPU 架构是否与目标二进制完全匹配；② 是否因下载截断或返回 HTTP 错误页导致 `.sha512` 内容损坏（应使用 `curl -fsSL`）；③ 是否存在 OS 发行版二次打包差异（此时需结合 `dpkg --verify` 与 APT GPG 签名链核实，切忌跳过验证）。


> 🎯 **CKA / CKS 考点标注（CKA 域 1 · 25% / CKS 域 1 · 15%）**
>
> - **CKA 必考命令**：`kubeadm init`（核心参数与 `v1beta4` 配置文件）、`kubeadm join`、`kubeadm token create --print-join-command`、`kubeadm config images pull`、`kubeadm reset`
> - **CKA 必考机制**：`init` 七步流程与静态 Pod 目录（`/etc/kubernetes/manifests/`）、TLS Bootstrap、`SystemdCgroup = true` 与 cgroup v2、CNI 与 `Ready` 关系、Pod 网段一致性、`etcd` 奇数节点与 HA 拓扑
> - **CKA 必考排障（联动域 5，30%）**：`wait-control-plane` 卡死（镜像/`pause`/cgroup 驱动）、节点持续 `NotReady`（`kubelet` 与 CNI）、网段冲突导致跨节点不通
> - **CKS 域 1 必考（Cluster Setup · 15%）**：**部署前校验平台二进制文件完整性（Verify platform binaries before deploying）**——从 `dl.k8s.io` 获取对应版本/架构的 `.sha512` 用 `sha512sum --check` 核验 `kubeadm`/`kubelet`/`kubectl`（以及 `containerd` 发行包 `sha256sum`），理解与 APT `signed-by` GPG 签名链及 `dpkg --verify` 的互补关系。
> - **考试环境提示**：CKA / CKS 考场网络可直连官方发布源，掌握标准流程与校验命令即可，国内镜像加速属于本地自建加成。


---

# 第 4 章 Pod 与容器

> **版本基线**：Kubernetes v1.38（原生 Sidecar GA · Pod 级 resources GA） ｜ **认证标签**：Core · CKAD ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 2 章 · 第 3 章 ｜ **配套实验**：实验 04 解析 Pod 与多容器协作（14 个 Lab） ｜ **考核域覆盖**：CKA 域 2（15%）· 域 5（30%） / CKAD 域 1（20%）· 域 3（15%）

> 本章是“在集群上跑应用”的第一课，也是后续控制器（第 5 章）、调度（第 6 章）、资源治理（第 7 章）、配置与存储（第 8、11 章）的共同基石。在全面修复与补强传统核心机制之外，本章已对齐 **Kubernetes v1.38** 最新生产能力：完整讲透**原生 Sidecar 容器（`initContainers[].restartPolicy: Always`）** 与 **Pod 级 `resources`（v1.38 GA）**，并系统覆盖 CKAD 高频考察的 **Sidecar / 原生 Sidecar / Adapter / Ambassador 四大多容器协作模式**。

## 学习目标

学完本章，你应该能够：

1. 解释“Pod 为什么是调度的最小单元”，说清 Pod 内多个容器共享与隔离的内核边界
2. 掌握多容器 Pod 的四大协作形态（传统 Sidecar / 原生 Sidecar / Adapter / Ambassador），说清各自架构边界、共享机制与典型场景
3. 解释 `imagePullPolicy` 三种取值行为，以及默认策略如何由镜像 tag 决定
4. 准确掌握 `command` / `args` 与 Dockerfile `ENTRYPOINT` / `CMD` 的覆盖规则
5. 完整说明 **Init 容器**与**原生 Sidecar 容器（`initContainers[].restartPolicy: Always`）** 的生命周期差异，以及原生 Sidecar 如何终结传统 Sidecar 的四大痛点
6. 掌握三种探针（`startupProbe` / `readinessProbe` / `livenessProbe`）的协作时序、探测方式选型（`httpGet` / `tcpSocket` / `exec` / `grpc`）及核心参数
7. 完整描述优雅终止全链路（异步摘流 → `preStop` → `SIGTERM` → 宽限期 → `SIGKILL`），并避开“零停机发布丢请求”的竞态陷阱
8. 区分 `requests` 与 `limits`、CPU 节流 vs 内存 OOM（Exit Code `137`）、QoS 三等级，并掌握 **Pod 级 `resources`（v1.38 GA）** 的共享预算机制
9. 解释 Downward API 的用途与局限，并能走查一个 Pod 从提交到终止的完整状态机

---

## 4.1 Pod 的本质：为什么是“最小调度单元”

### 4.1.1 Pod 是一台“轻量级逻辑主机”

第 2 章建立过直观认识：**Pod 是 Kubernetes 调度与管理的最小单元**，而非单个容器。生产中常有多个进程必须**紧密耦合、同机共存**：

- **主业务 + 日志/指标采集器**：采集器必须与主应用处于同一“主机”才能直接读取共享卷中的本地日志文件。
- **Web 应用 + 本地流量代理（如 Envoy / Istio Proxy）**：代理必须寄生在主应用旁拦截其入站/出站流量。
- **主应用 + 配置/证书热刷新器**：辅助进程定期从 Vault / 控制面拉取最新密钥写入共享内存卷。

如果把它们强行拆成两个独立 Pod，调度器可能把它们散落到两台不同的机器上，不仅无法通过 `localhost` 互通、无法共享本地磁盘目录，生命周期也各自漂移。**Pod 正是用一个显式的边界，把“必须同生共死、紧密协作”的进程绑定在一起。**

### 4.1.2 Pod 内部的共享与隔离边界

每个 Pod 启动时，`kubelet` 会先创建一个极简基础设施容器 **`pause`（Pod 沙箱）**，由它牢牢占住共享命名空间，随后 Init 容器与业务容器依次加入该沙箱：

| 维度 | 是否共享 | 底层机制与工程含义 |
| :--- | :---: | :--- |
| **Network 命名空间** | **共享** | 同一个 Pod IP 与端口空间；内部容器直接通过 `localhost:<port>` 通信（但两个容器不能同时监听相同端口） |
| **UTS 命名空间** | **共享** | 共享同一个主机名（默认为 Pod 名称） |
| **IPC 命名空间** | **共享** | 支持进程间共享内存（`/dev/shm`）、信号量与消息队列 |
| **存储卷（Volume）** | **共享** | Pod 级声明的 `emptyDir` / `ConfigMap` / `PVC` 可同时挂载给多个容器，零网络开销共享文件 |
| **生命周期** | **共享** | 一起调度到同一节点、一起迁徙与销毁 |
| **Mount 命名空间** | **不共享** | 每个容器拥有各自独立的镜像根文件系统 `/`（按需单独挂载卷） |
| **PID 命名空间** | **默认不共享** | 默认各自隔离（如需故障排查或进程互通，可显式设 `shareProcessNamespace: true`） |
| **cgroups v2 限制** | **默认独立** | 默认按容器分别限额；v1.38 支持叠加 **Pod 级 `resources`** 统一预算（§4.5.3） |

> 💡 **核心认知**
> 因为 **Pod IP 属于 `pause` 沙箱容器**，所以只要 `pause` 沙箱还在，即使主业务容器崩溃重启十次，**Pod IP 也纹丝不动**；反过来，一旦删除整个 Pod，沙箱销毁，所有内部容器一并消亡。


### 4.1.3 多容器协作的四大模式：Sidecar、原生 Sidecar、Adapter 与 Ambassador

大多数情况下，**一个 Pod 只放一个容器**（运维最简单、扩缩容粒度最清晰）。仅当进程必须共享本地网络（`localhost`）或共享卷（如 `emptyDir`）且同生共死时，才采用多容器协作设计。围绕 **CKAD 多容器设计模式**与 **Kubernetes v1.38 原生能力**，常见形态分为四类：

```mermaid
flowchart TB
    subgraph P1["模式一/二：Sidecar / 原生 Sidecar"]
        direction LR
        A1["主容器\nweb-app"] -->|"写原始日志 / 共享卷"| S1["边车容器\nFluent Bit / Envoy"]
        S1 -->|"采集转发 / 流量拦截"| E1(["外部日志/网格平台"])
    end

    subgraph P2["模式三：Adapter（适配器）"]
        direction LR
        A2["主容器\n旧应用（私有格式）"] -->|"写私有文本日志"| V2[("emptyDir\n共享卷")]
        V2 -->|"读取并转换格式"| S2["Adapter 容器\n转 JSON / Prometheus 指标"]
        S2 -->|"标准输出 / 统一接口"| E2(["平台采集器"])
    end

    subgraph P3["模式四：Ambassador（大使/代理）"]
        direction LR
        A3["主容器\napp（只连 localhost:8080）"] -->|"127.0.0.1:8080"| S3["Ambassador 容器\n本地代理 / TLS / 分片"]
        S3 -->|"屏蔽拓扑/鉴权/主从"| E3(["后端 DB / 外部服务"])
    end

    style A1 fill:#E8F8E8,stroke:#5BA85B
    style A2 fill:#E8F8E8,stroke:#5BA85B
    style A3 fill:#E8F8E8,stroke:#5BA85B
    style S1 fill:#E8F4FD,stroke:#4A90D9
    style S2 fill:#FFF3E0,stroke:#E08A3C
    style S3 fill:#E8F4FD,stroke:#4A90D9
    style V2 fill:#F5F5F5,stroke:#666666
    style E1 fill:#F5F5F5,stroke:#666666
    style E2 fill:#F5F5F5,stroke:#666666
    style E3 fill:#F5F5F5,stroke:#666666
```

> 读图要点：三类经典辅助容器都与主容器共处于同一个 Pod 沙箱内——**Sidecar 侧重“能力增强”，Adapter 侧重“向外输出标准化”，Ambassador 侧重“对外连接透明代理”**；而在 Kubernetes v1.38 中，上述三类常驻辅助容器都可以进一步声明为**原生 Sidecar**（`initContainers[].restartPolicy: Always`，见 §4.3.3），以获得确定的“先启后退”生命周期保障。

- **Sidecar（传统边车）**：辅助主容器并增强其能力，如日志转发（Fluent Bit）、配置热刷新器、文件同步代理。通常写在 `spec.containers[]` 中，与主容器并发启停。
- **原生 Sidecar（Native Sidecar，v1.33+ GA）**：将辅助容器移至 `spec.initContainers[]` 并显式声明 `restartPolicy: Always`。确保先于主容器启动并就绪、在 Job 场景主容器完成后自动退出、在 Pod 终止时最后关闭（§4.3.3 详述）。

#### Adapter（适配器模式）：异构输出标准化

- **架构原理**：平台监控/日志系统通常要求统一接口（如 JSON 结构化日志或 Prometheus `/metrics` 格式），但遗留业务应用可能输出私有文本格式。Adapter 容器挂载同一个 `emptyDir` 共享卷（或访问 `localhost`），负责**在 Pod 内部完成“格式翻译”**，避免为了迎合平台规范而侵入式改造主业务代码。
- **典型场景**：① 将旧应用管道符/空格分隔的原始日志实时转换为标准 JSON 写入 `stdout` 或新文件；② 读取业务内部私有状态接口并暴露标准 Prometheus exporter 端口（如 `mysqld-exporter`、`redis-exporter`）。
- **精简核心 YAML 片段**：

```yaml
spec:
  containers:
  - name: legacy-app                         # 主容器：仅输出原始非结构化日志
    image: busybox
    command: ["sh", "-c", "while true; do echo 'INFO|order-api|ok' >> /var/log/app/raw.log; sleep 5; done"]
    volumeMounts:
    - name: shared-logs
      mountPath: /var/log/app
  - name: log-adapter                        # Adapter 容器：实时将私有日志转为 JSON
    image: busybox
    command:
    - sh
    - -c
    - |
      tail -n +1 -F /var/log/app/raw.log 2>/dev/null | while IFS='|' read -r lvl svc msg; do
        printf '{"level":"%s","service":"%s","msg":"%s"}\n' "$lvl" "$svc" "$msg"
      done
    volumeMounts:
    - name: shared-logs
      mountPath: /var/log/app
  volumes:
  - name: shared-logs
    emptyDir: {}
```

#### Ambassador（大使/代理转发模式）：外部连接解耦

- **架构原理**：主容器**永远只连接固定的 `127.0.0.1:<本地端口>`**，把复杂的外部拓扑感知、连接池复用、TLS/mTLS 终止、云厂商鉴权、主从读写分离或后端分片路由全部下沉给同 Pod 内的 Ambassador 代理容器处理。环境从开发（直连单机）切到生产（高可用集群/加密隧道）时，**主应用镜像与代码零改动**。
- **典型场景**：① Cloud SQL Auth Proxy / Vault Agent（自动处理 mTLS 与短期凭据续期）；② PgBouncer / Twemproxy（本地数据库连接池与分片代理）；③ 轻量 Nginx/HAProxy/Envoy 作为本地反向代理，将 `127.0.0.1:8080` 转发至真实后端 Service。
- **精简核心 YAML 片段**：

```yaml
spec:
  initContainers:
  - name: ambassador-proxy                   # 推荐以原生 Sidecar 部署，确保先于主容器监听端口
    image: nginx
    restartPolicy: Always
    ports:
    - containerPort: 8080
    startupProbe:
      tcpSocket: { port: 8080 }
      periodSeconds: 2
    volumeMounts:
    - name: proxy-conf
      mountPath: /etc/nginx/conf.d           # 将 127.0.0.1:8080 代理转发至真实后端 Service
  containers:
  - name: web-app                            # 主容器：仅需访问 http://127.0.0.1:8080
    image: busybox
    command: ["sh", "-c", "sleep 3600"]
  volumes:
  - name: proxy-conf
    configMap:
      name: ambassador-nginx-conf
```

#### 四大多容器协作模式速查与选型

| 模式 | 协作方向与共享介质 | 核心职责 | 典型代表 |
| :--- | :--- | :--- | :--- |
| **传统 Sidecar** | 伴随主容器（共享卷/网络，`containers[]`） | 增强主容器能力（历史写法，无启停顺序保证） | Fluent Bit 日志收集、配置同步脚本 |
| **原生 Sidecar** | 伴随主容器（`initContainers[].restartPolicy: Always`） | **先启后退、支持探针、兼容 Job 自动退出** | Envoy 代理、Cloud SQL Proxy、日志采集器 |
| **Adapter** | **主 → 辅 → 平台**（`emptyDir` 或 `localhost`） | 将异构日志/指标翻译为平台统一标准格式 | 日志转 JSON 适配器、`mysqld-exporter` |
| **Ambassador** | **主 → 辅 → 外部**（共享 Network，`127.0.0.1`） | 代表主容器连接外部服务，屏蔽拓扑/TLS/分片 | PgBouncer、Cloud SQL Auth Proxy、Nginx 本地代理 |

> **选型逻辑**：“**能一个容器搞定绝不拆两个**”；确实需要辅助容器时，按**职责边界**区分 Sidecar（增强）/ Adapter（格式转换）/ Ambassador（外部代理），并在 Kubernetes v1.38 上优先使用**原生 Sidecar 写法（§4.3.3）** 落地，彻底避开启动竞态与 Job 卡死问题。

---

## 4.2 容器的核心配置要素

### 4.2.1 镜像与拉取策略（`imagePullPolicy`）

`imagePullPolicy` 决定 `kubelet` 启动容器前是否需要访问镜像仓库校验或拉取镜像：

| 取值 | 行为逻辑 | 典型适用场景 |
| :--- | :--- | :--- |
| **`IfNotPresent`** | 节点本地已有该镜像则直接复用，没有才远程拉取 | **生产环境默认推荐**（配合不可变版本 tag） |
| **`Always`** | 每次启动容器都向仓库发起 HEAD 校验（digest 变了就拉新层，没变则复用本地缓存） | 开发调试快速迭代同名 tag、或安全合规强制校验 |
| **`Never`** | 仅使用节点本地预加载镜像，绝不发起任何网络拉取 | 完全断网的离线机房 / 气隙环境 |

**默认策略隐藏规则（高频面试与排障点）**：

- 镜像带有明确版本号（如 `nginx:1.27.3`）→ Kubernetes 默认 **`IfNotPresent`**。
- 镜像使用 `:latest` **或未写 tag** → Kubernetes 默认 **`Always`**（因为 `:latest` 被视作随时可能覆盖的“移动靶”）。

> ⚠️ **生产避坑：严禁在生产环境使用 `:latest`**
> 使用 `:latest` + 默认 `Always` 会带来两大灾难：① 不同时间扩容出来的 Pod 可能跑着不同代码版本，故障无法复现；② 若外部镜像仓库抖动或凭据临时过期，即便节点本地已有缓存，新重启的 Pod 也会直接卡死在 `ImagePullBackOff`。**生产铁律：使用不可变语义化版本号（甚至 `@sha256:...` digest）+ `IfNotPresent`。**


### 4.2.2 启动命令与参数（`command` / `args`）

容器镜像的 Dockerfile 中定义了默认启动行为（`ENTRYPOINT` 与 `CMD`）。在 Kubernetes Pod 清单中可以通过 `command` 和 `args` 精准覆盖它们：

| Kubernetes 字段 | 对应并覆盖 Dockerfile 的 | 作用 |
| :--- | :--- | :--- |
| **`command`** | **`ENTRYPOINT`** | 替换启动可执行程序 |
| **`args`** | **`CMD`** | 替换传递给启动程序的参数 |

**四象限覆盖规则速查（切记不是追加，而是替换）**：

| Pod YAML 写法 | Dockerfile 既有 `ENTRYPOINT` + `CMD` | 实际执行的命令 |
| :--- | :--- | :--- |
| 都不写 | 有 `ENTRYPOINT` / `CMD` | 镜像默认 `ENTRYPOINT CMD` |
| 只写 `args` | 有 `ENTRYPOINT` | 沿用镜像 **`ENTRYPOINT`** + 新的 **`args`** |
| 只写 `command` | 有 `ENTRYPOINT` + `CMD` | 仅执行新的 **`command`**（镜像原有 `ENTRYPOINT` 和 `CMD` **全部被丢弃**！） |
| `command` + `args` 都写 | 有 `ENTRYPOINT` + `CMD` | 完整替换为新的 **`command args`** |

> **CKA 命令提示**：使用 `kubectl run` 命令式覆盖启动命令时，**必须带上 `--command --` 分隔符**（在 Kubernetes v1.38 下同样适用），例如：
> `kubectl run debug --image=busybox:1.36 --command -- sh -c "sleep 3600"`。

### 4.2.3 环境变量与外部配置边界

- **静态直写**：`env: [{name: LOG_LEVEL, value: info}]`——适合极少数固定参数。
- **动态引用**：来自 `ConfigMap` / `Secret`（第 8 章）或 Pod 自身元数据 `Downward API`（§4.5.5）。
- **边界提醒**：环境变量只在进程启动时注入一次，运行时无法热更新；多行配置文件或需要热加载的配置，应改用 `ConfigMap` / `Secret` **卷挂载**。

### 4.2.4 Pod 标签与注解

- **标签（Label）**：控制器与 Service 认领 Pod 的唯一凭据——改错一个标签，Pod 会立刻被 Service 摘除流量，甚至变成无人认领的“孤儿 Pod”（同时控制器会补建新 Pod！）。
- **注解（Annotation）**：供工具与人类读取的扩展元信息（如 `kubernetes.io/change-cause`、监控采集开关 `prometheus.io/scrape: "true"`），不参与 Selector 筛选。

### 4.2.5 安全基线：`SecurityContext` 概览

容器默认以 `root`（UID 0）运行，一旦应用存在远程代码执行漏洞，攻击者更容易结合内核漏洞实现容器逃逸。生产推荐从第 4 章起就养成最小权限习惯（第 13 章配合 Pod Security Admission 强制落地）：

```yaml
spec:
  securityContext:                        # Pod 级：对 Pod 内所有容器默认生效
    runAsNonRoot: true                    # 强制禁止以 UID 0（root）启动
    runAsUser: 1000                       # 指定非特权运行 UID
    seccompProfile:
      type: RuntimeDefault                # 启用容器运行时默认系统调用白名单
  containers:
  - name: app
    image: myapp:1.2.0
    securityContext:                      # 容器级：精细覆盖本容器设置
      allowPrivilegeEscalation: false     # 禁止子进程通过 setuid 等提权
      readOnlyRootFilesystem: true        # 根文件系统只读（仅允许写入显式挂载的卷）
      capabilities:
        drop: ["ALL"]                     # 丢弃全部 Linux Capabilities
```

| 安全字段 | 防御的核心风险 |
| :--- | :--- |
| `runAsNonRoot` + `runAsUser` | 禁止 root 启动并锁定低权限 UID，大幅降低逃逸后破坏力 |
| `readOnlyRootFilesystem: true` | 阻止攻击者篡改二进制或向根分区写入木马（临时目录单独挂 `emptyDir`） |
| `capabilities.drop: ["ALL"]` | 剥离 `CAP_SYS_ADMIN`、`CAP_NET_RAW` 等危险内核能力 |
| `allowPrivilegeEscalation: false` | 防止进程运行期提升权限 |

---

## 4.3 Init 容器与原生 Sidecar 容器 ⭐

### 4.3.1 普通 Init 容器：启动前的“先决条件执行器”

主应用启动前，常有一些**做完就撤**的一次性准备工作：

- **等待上游依赖就绪**：如轮询数据库或注册中心端口，避免主程序一启动就因连不上库而 `CrashLoopBackOff`。
- **预置文件与权限**：从对象存储下载配置/模型权重至共享卷，或 `chown` 修复持久化卷目录权限。
- **执行轻量初始化脚本**：校验配置合法性、生成本地证书或预热缓存。

**普通 Init 容器的四大铁律**：

1. **严格串行**：按 YAML 中 `initContainers` 的声明顺序逐个执行，前一个必须以 **`exit 0` 成功退出**，下一个才会启动。
2. **失败重来**：任一 Init 容器失败，若 Pod `restartPolicy: Always`，`kubelet` 会从**第一个 Init 容器**开始全部重跑（保证共享卷状态的幂等确定性）。
3. **镜像独立且更安全**：主容器可以使用不含 shell/`curl`/`nc` 的极简 `distroless` 镜像，而把初始化工具隔离在 Init 容器镜像里，缩小主容器攻击面。
4. **不参与探针**：普通 Init 容器没有持续健康探针（`startup`/`readiness`/`liveness`）。

### 4.3.2 传统 Sidecar 的四大痛点

过去没有原生 Sidecar 特性时，工程师只能把日志采集器、Envoy 代理、数据库连接池代理等辅助容器直接塞进 `spec.containers[]` 里，与主容器平起平坐。这种做法在生产中暴露了**四个致命痛点**：

1. **启动顺序无法保证**：代理容器与主容器并发启动，主应用启动极快时，第一批业务请求打向本地代理却因代理还没准备好而直接报 `Connection Refused`。
2. **Job / 批处理永远卡死**：在 `Job` 场景中，主任务容器明明已经 `exit 0` 跑完了，但放在 `containers[]` 里的日志/数据库代理 Sidecar 依然在 `Running`——**Job 控制器认为 Pod 还没结束，永远无法标记 `Completed`**，开发者不得不写各种脏脚本发信号强杀 Sidecar！
3. **终止顺序不可控**：Pod 优雅终止时，`kubelet` 会**同时**向所有 `containers[]` 发送 `SIGTERM`——如果网络代理比主应用早退出 1 秒，主应用最后那批收尾请求（或上报指标/日志）就会全部丢失。
4. **普通 Init 容器无法使用 Sidecar**：如果一个普通 Init 容器（如数据库 Schema 迁移）需要通过本地 Cloud SQL Proxy 访问数据库，它无法等到 `containers[]` 里的代理启动。

### 4.3.3 原生 Sidecar 容器（`initContainers[].restartPolicy: Always` · GA）⭐

为了彻底解决上述痛点，Kubernetes 引入了**原生 Sidecar 容器**（v1.28 Alpha → v1.29 Beta → **v1.33 正式 GA**，在 **v1.38** 中完全成熟且默认开启）。

**它的语法极简**：把辅助容器放进 `spec.initContainers`，并显式为该容器加上 **`restartPolicy: Always`**！

```mermaid
sequenceDiagram
    participant KL as kubelet
    participant INIT1 as 普通 Init 容器\n（迁移/准备）
    participant SC as 原生 Sidecar 容器\n（initContainers + restartPolicy: Always）
    participant APP as 主业务容器\n（containers）

    Note over KL,APP: 阶段一：确定性顺序启动
    KL->>INIT1: ① 启动普通 Init
    INIT1-->>KL: 执行完成（exit 0）
    KL->>SC: ② 启动原生 Sidecar
    SC-->>KL: startupProbe / readinessProbe 就绪！
    Note over SC: Sidecar 保持长期 Running（崩溃会被自动重启）
    KL->>APP: ③ 确认 Sidecar 就绪后，才启动主容器！

    Note over KL,APP: 阶段二：运行期并行伴随（Job 场景下 APP 完结即自动终止 SC）
    APP->>SC: 主容器持续通过 localhost 访问代理 / 共享卷

    Note over KL,APP: 阶段三：严格逆序优雅终止
    KL->>APP: ④ 先终止主业务容器（SIGTERM + 排空）
    APP-->>KL: 主容器安全退出
    KL->>SC: ⑤ 最后终止原生 Sidecar（保障收尾流量与日志不丢！）
    SC-->>KL: Sidecar 安全退出
```

> 读图要点：**原生 Sidecar 的生命线“先起、后死、全程护航”**——它启动在主容器之前（且支持用 `startupProbe` 卡住门禁），在 Job 场景下主容器完成后会被 `kubelet` 自动优雅终止（Job 正常 `Completed`！），在 Pod 删除时又排在主容器**之后**才关闭，确保主容器收尾时网络代理和日志收集依然在线。

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: order-report-job
spec:
  template:
    spec:
      restartPolicy: OnFailure               # Pod 级重启策略（Job 场景）
      initContainers:
      - name: wait-schema
        image: busybox:1.36
        command: ["sh", "-c", "echo 'prep done'"]
      - name: proxy-sidecar                  # 原生 Sidecar 容器！
        image: envoyproxy/envoy:v1.31-latest
        restartPolicy: Always                # 关键字段：声明为原生 Sidecar（GA）
        startupProbe:                        # 支持全部探针，未就绪前不会启动主容器！
          tcpSocket:
            port: 15001
          periodSeconds: 2
          failureThreshold: 30
      containers:
      - name: report-worker
        image: myapp/report-worker:1.4.0
        command: ["sh", "-c", "echo 'running report' && sleep 5"]
```

**普通 Init vs 传统 Sidecar vs 原生 Sidecar 全维度对比**：

| 维度 | 普通 Init 容器 | 传统 Sidecar（`containers[]`） | **原生 Sidecar（`initContainers` + `restartPolicy: Always`）** |
| :--- | :--- | :--- | :--- |
| **启动时机** | 主容器之前，串行执行 | 与主容器并发（顺序无保证） | **主容器之前，待其 `startupProbe` 通过后才放行后续容器** |
| **运行生命周期** | 一次性，跑完即 `exit 0` | 与主容器并行长期运行 | 与主容器并行长期运行（独立重启，不拖累整个 Pod） |
| **Job 退出兼容性** | 兼容 | **不兼容**（永不退出导致 Job 卡死） | **原生完美兼容**（主容器全部结束后自动终止 Sidecar） |
| **终止顺序** | 启动期已退出 | 与主容器同时收到 `SIGTERM` | **严格逆序：主容器先停，原生 Sidecar 后停** |
| **是否支持探针** | 不支持 | 支持 | **完整支持 `startup`/`readiness`/`liveness`** |
| **对普通 Init 可见性** | 仅前序 Init | 不可见 | **后续普通 Init 可直接复用先启动的原生 Sidecar！** |

> **决策逻辑**：**“做完就撤”用普通 Init 容器；“长期伴随主容器”的新项目一律优先用原生 Sidecar（`initContainers[].restartPolicy: Always`）**——传统 `containers[]` Sidecar 仅在兼容极老集群（< v1.29）时保留。

---

## 4.4 容器生命周期管理、三探针与优雅终止

### 4.4.1 容器的三种状态与高频退出码

在 `kubectl get pod <名> -o yaml` 的 `status.containerStatuses[].state` 中，容器永远处于三种状态之一：

- **`Waiting`**：正在等待前置条件（常见 `reason`：`ContainerCreating`、`PodInitializing`、`ImagePullBackOff`、`CrashLoopBackOff`）。
- **`Running`**：容器进程正在运行中。
- **`Terminated`**：容器已退出（含 `exitCode` 与 `reason`，如 `Completed`、`OOMKilled`）。

**高频退出码排障速查（第 20 章展开）**：

| 退出码 | 信号 / 含义 | 第一怀疑方向 |
| ---: | :--- | :--- |
| **`0`** | 正常退出 | Job 完成，或主进程意外自行结束 |
| **`1` / `2`** | 通用应用错误 / Shell 命令误用 | 查 `kubectl logs -p` 看程序报错或 `command`/`args` 写错 |
| **`126` / `127`** | 权限不足无法执行 / 命令不存在 | 检查可执行位 `chmod +x` 与镜像内二进制路径 |
| **`137`** | **`SIGKILL`（128 + 9）强制杀死** | **头号嫌疑：内存超限 `OOMKilled`**；其次是 `livenessProbe`/优雅终止超时强杀 |
| **`143`** | **`SIGTERM`（128 + 15）正常终止** | 滚动更新、删除 Pod、节点驱逐发出的标准退出信号 |

### 4.4.2 三种探针：各司其职的协作流

Kubernetes 通过三类探针（Probe）精准回答关于容器健康的三个不同问题：

- **`startupProbe`（启动探针）——“启动完成了吗？”**：专门保护慢启动应用（如 JVM 预热、大模型加载）。在 `startupProbe` 成功之前，`liveness` 与 `readiness` **完全不介入检查**；如果超过 `failureThreshold × periodSeconds` 仍未通过，才重启容器。
- **`readinessProbe`（就绪探针）——“能接流量了吗？”**：控制该 Pod 是否加入后端 Service 的 `EndpointSlice`。失败时**只摘除流量，绝不重启容器**——避免瞬时下游抖动引发全集群连锁重启雪崩！
- **`livenessProbe`（存活探针）——“是不是假死了？”**：捕获“进程仍在但已死锁/无响应”的僵死状态。连续失败达到阈值后，`kubelet` 杀死容器并按 `restartPolicy` 尝试自愈。

```mermaid
flowchart TD
    start(["容器启动"]) --> hasSP{"配置了\nstartupProbe？"}
    hasSP -- "是" --> sp{"startupProbe\n通过？"}
    sp -- "否（未超阈值）" --> wait["继续等待\n不执行 liveness/readiness"]
    wait --> sp
    sp -- "是" --> loop
    hasSP -- "否" --> loop

    subgraph loop["运行期持续循环巡检"]
        direction LR
        rp{"readinessProbe\n通过？"} -- "否" --> rm["从 EndpointSlice 摘除\n停止导入新流量（不重启）"]
        rp -- "是" --> add["加入 Service 后端\n正常接收业务流量"]
        lp{"livenessProbe\n通过？"} -- "否" --> rst["杀掉容器并重建\n（触发重启计数 +1）"]
    end

    rst --> start

    style start fill:#E8F4FD,stroke:#4A90D9
    style add fill:#E8F8E8,stroke:#5BA85B
    style rm fill:#FFF3E0,stroke:#E08A3C
    style rst fill:#FDECEA,stroke:#D94F4F
    style loop fill:#F5F5F5,stroke:#666666
```

> 读图要点：切忌把 **`readinessProbe` 和 `livenessProbe` 写成查同一个重依赖接口**！例如如果 `livenessProbe` 去查外部数据库，数据库抖动 10 秒会导致**所有业务 Pod 被同时重启**，把小抖动放大成全站雪崩。铁律：**`liveness` 只查进程本身轻量存活（如 `/livez`），`readiness` 才反映能否正常对外服务（如 `/readyz`）**。

**核心参数速查**：`initialDelaySeconds`（首次探测前延迟，默认 0）、`periodSeconds`（探测周期，默认 10s）、`timeoutSeconds`（单次超时，默认 1s）、`failureThreshold`（连续失败几次判定失败，默认 3）、`successThreshold`（失败后连续成功几次恢复，`liveness`/`startup` 必须为 1）。

### 4.4.3 四种探测方式选型

| 方式 | 判定成功标准 | 典型适用场景 |
| :--- | :--- | :--- |
| **`httpGet`** | HTTP 状态码 `200–399` | Web / REST API 微服务（最贴近业务可用性） |
| **`tcpSocket`** | 成功完成 TCP 三次握手 | 数据库、Redis、Kafka 等非 HTTP TCP 协议 |
| **`exec`** | 容器内执行命令退出码为 `0` | 检查本地状态文件、队列积压等定制逻辑（开销略高，避免过频） |
| **`grpc`** | 实现 `grpc.health.v1.Health` 并返回 `SERVING` | 原生 gRPC 微服务（无需额外开 HTTP 健康端口） |

### 4.4.4 生命周期钩子与优雅终止（零停机发布的命脉）

- **`postStart` 钩子**：容器创建后立即触发，与主进程**异步并发执行**（主进程不会等它），若 `postStart` 失败会导致容器终止重启。
- **`preStop` 钩子**：终止流程中在发送 `SIGTERM` **之前**触发，属于**阻塞式执行**（消耗 `terminationGracePeriodSeconds` 宽限期预算），是排空存量连接的黄金窗口。

**注意一个生产极易踩坑的“异步并发竞态”**：当发起 `kubectl delete pod` 或滚动更新时，**控制面从 `EndpointSlice` 摘除该 Pod** 与 **`kubelet` 发起终止容器**是**两条并行异步的路径**！因为 `kube-proxy` 同步内核规则需要几百毫秒到数秒，如果容器收到 `SIGTERM` 瞬间就关闭监听端口，仍然在途的新请求就会打到已关闭端口上，直接返回 **502 / Connection Refused**！

```mermaid
flowchart TD
    del(["触发终止\nkubectl delete / 滚动更新 / drain"]) --> split{"两条异步链路并行触发"}

    split --> net["链路 A（网络面）：标记 Terminating\nEndpointSlice 控制器摘除该 Pod IP\n各节点 kube-proxy 更新内核转发规则"]
    split --> pod["链路 B（容器面）：kubelet 执行终止\n① 阻塞执行 preStop 钩子\n（常见：sleep 5~10 秒等链路 A 收敛）"]

    pod --> sig["② 向主进程发送 SIGTERM\n（同时原生 Sidecar 仍在运行护航）"]
    sig --> grace{"③ 宽限期内退出？\n默认 terminationGracePeriodSeconds=30s"}
    grace -- "是" --> sc["④ 按逆序终止原生 Sidecar\nPod 优雅销毁完成"]
    grace -- "否（超时）" --> kill["⑤ 发送 SIGKILL 强杀进程（退出码 137）"]
    kill --> sc

    net -. "必须先于容器关端口完成！" .-> sig

    style del fill:#E8F4FD,stroke:#4A90D9
    style net fill:#FFF3E0,stroke:#E08A3C
    style pod fill:#E8F4FD,stroke:#4A90D9
    style sig fill:#E8F4FD,stroke:#4A90D9
    style sc fill:#E8F8E8,stroke:#5BA85B
    style kill fill:#FDECEA,stroke:#D94F4F
```

> 读图要点：**`preStop: sleep 5~10` 的真正作用不是“发呆”，而是用阻塞时间窗口确保链路 A（内核规则摘流）赶在链路 B（应用收到 `SIGTERM` 关端口）之前收敛！** 若应用本身需要 60 秒排空长连接，则必须同步将 `terminationGracePeriodSeconds` 调大到 `preStop耗时 + 应用排空耗时 + 余量`（例如 `80` 秒）。

> 🔧 **真实生产排障微案例：滚动更新高峰期稳定爆出一小撮 502 错误**
> **现象**：某电商 API 服务每次执行滚动更新（即便已经配了 `maxUnavailable: 0` + `readinessProbe`），监控面板都在更新瞬间出现数十个 HTTP `502 Bad Gateway` 尖刺，持续约 2–3 秒。
> **根因**：该服务未配置 `preStop` 钩子，且业务代码捕获 `SIGTERM` 后立刻调用 `server.Close()` 关停监听端口。旧 Pod 被标记 `Terminating` 的同时，部分节点的 `kube-proxy` 与网关尚未同步完最新的 `EndpointSlice`，在途新请求依然被转发到了已经关端口的旧 Pod。
> **修复**：为容器补充 `lifecycle.preStop.exec.command: ["/bin/sh", "-c", "sleep 8"]`，并将 `terminationGracePeriodSeconds` 设为 `45`，应用端配合平滑 Drain（停止接受新连接但处理完存量请求）。再次高峰期滚动更新，502 错误归零。


### 4.4.5 重启策略（`restartPolicy`）

`spec.restartPolicy` 定义在 **Pod 级**（原生 Sidecar 例外，可单独设为 `Always`）：

- **`Always`（默认）**：无论退出码为何都重启（Deployment / StatefulSet / DaemonSet 唯一允许值）。
- **`OnFailure`**：仅在非 0 异常退出时重启（Job / CronJob 常用）。
- **`Never`**：绝不重启容器，失败直接创建新 Pod 或记录失败（Job 排障保留现场常用）。

---

## 4.5 资源模型：`requests`、`limits` 与 Pod 级 `resources`（v1.38 GA）

### 4.5.1 `requests` vs `limits`：调度承诺 vs 运行时上限

| 字段 | 作用阶段 | 执行组件 | 语义 |
| :--- | :---: | :---: | :--- |
| **`requests`（请求量）** | **调度阶段** | `kube-scheduler` | “我最少需要这么多”——寻找剩余可用资源 ≥ `requests` 的节点；同时也是 HPA 利用率计算分母 |
| **`limits`（上限值）** | **运行阶段** | `kubelet` + cgroups v2 | “我最多只能用这么多”——写入 `cpu.max` 与 `memory.max` 硬约束 |

**CPU 与内存超限的本质差异（牢记！）**：

- **CPU 是可压缩资源**：超出 `limits.cpu` 时，内核触发 **CFS/cgroup v2 节流（throttling）**——进程变慢、响应延迟上升，但**不会被杀死**。
- **内存是不可压缩资源**：超出 `limits.memory` 时，内核触发 **OOM Killer（`SIGKILL`，退出码 `137`）**——没有“慢一点”的选项，直接杀死进程！

> **生产铁律**：内存 `limits` 是防单个泄漏容器拖垮整台节点的最后底线，**必须设置**；CPU `limits` 则视场景权衡（高延迟敏感服务有时故意放宽或不设 CPU `limits`，以防不必要的内核节流尖刺，但必须配合合理的 `requests` 与监控）。

### 4.5.2 QoS 服务质量等级（资源紧张时谁先被杀）

当节点发生内存压力时，`kubelet` 依据 Pod 的 QoS 等级决定驱逐顺序（从低到高依次驱逐）：

1. **`BestEffort`（最先被杀）**：Pod 内所有容器既未设 `requests` 也未设 `limits`。
2. **`Burstable`（居中）**：不满足 Guaranteed 条件，但至少有一个容器设了 CPU 或内存的 `requests`/`limits`。
3. **`Guaranteed`（最后被杀，最受保护）**：Pod 内每个容器均同时设置了 CPU 和内存的 `requests` 与 `limits`，且 **`requests == limits`**。

### 4.5.3 Pod 级 `resources`（Kubernetes v1.38 GA）⭐

**历史痛点**：在传统容器级资源模型下，如果一个 Pod 里有“主应用 + 日志 Sidecar + 代理 Sidecar”，运维必须给每个容器**单独死板切分** `requests` 与 `limits`：

- 平时 Sidecar 只用 30Mi，但偶尔日志突发需要 250Mi——不给够就被 OOM，给够了又长期白白占着调度额度（“资源碎片化”）。
- 同样地，启动期/高峰期主应用与辅助容器往往**错峰**消耗 CPU 和内存，却无法共享同一份资源预算。

**Kubernetes v1.38 正式将 Pod 级资源管理（`spec.resources`）推进为 GA！** 它允许直接为**整个 Pod 定义一个共享资源池**（支持 CPU 与内存）：

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: web-with-sidecar
spec:
  # Pod 级共享资源预算（v1.38 GA）：由 Pod 内所有容器共同消费！
  resources:
    requests:
      cpu: "500m"
      memory: "512Mi"
    limits:
      cpu: "1500m"
      memory: "1Gi"
  initContainers:
  - name: envoy-proxy
    image: envoyproxy/envoy:v1.31-latest
    restartPolicy: Always        # 原生 Sidecar：无需再给它单独拍脑袋切小块内存 limits！
  containers:
  - name: web-app
    image: myapp/web:2.0.0
    # 仍可按需为特定容器叠加更细的容器级上限，受限于 Pod 级总预算
    resources:
      requests:
        memory: "256Mi"
      limits:
        memory: "768Mi"
```

**核心语义与工程价值**：

1. **调度与总量护栏**：`kube-scheduler` 直接以 Pod 级 `spec.resources.requests` 计算节点容量；运行时 cgroups v2 将整个 Pod 放进一个统一的父控制组施加 Pod 级 `limits`，**内部容器可弹性错峰借用彼此空闲的 CPU 和内存，但绝不会突破整个 Pod 的总预算**。
2. **与容器级资源的关系**：未设置容器级 `resources` 的容器直接共享 Pod 预算；若同时设置了容器级 `requests`/`limits`，调度器按规则取较大有效约束，且所有容器总和不能超出 Pod 级上限。
3. **配合原地垂直扩缩容（In-Place Pod Vertical Scaling · v1.35 GA）**：现代 Kubernetes 已支持不重启 Pod 动态调整资源配额，与 Pod 级 `resources` 结合大幅提升了 Java/AI 等有状态与多容器服务的资源利用效率。

> **选型建议**：单容器 Pod 继续使用传统容器级 `resources` 即可；**多容器 Pod（主业务 + 原生 Sidecar / 代理）优先采用 Pod 级 `resources`**，彻底告别给 Sidecar“拍脑袋估内存、估小了 OOM、估大了浪费钱”的窘境。

### 4.5.4 Downward API：让 Pod “认识自己”

当容器内应用需要在日志、指标标签或注册中心里带上“我是哪个 Pod、运行在哪台节点、我的 IP 是什么”时，可以通过 **Downward API** 将 Pod 自身元数据注入容器（注意：外部业务配置用 `ConfigMap`/`Secret`，自身元信息才用 Downward API）：

- **环境变量注入（`fieldRef` / `resourceFieldRef`）**：支持 Pod 名、命名空间、Pod IP、节点名、ServiceAccount 名、CPU/内存限额等。
- **文件卷挂载（`downwardAPI` Volume）**：额外支持把 `labels` 与 `annotations` 挂载成文件，且支持标签变更后自动热更新（**env 不支持热更新，也不支持直接注入所有 labels**）。

---

## 4.6 完整走查：一个 Pod 从诞生到消亡的状态机

```mermaid
stateDiagram-v2
    [*] --> Pending : kubectl apply 创建\n（未调度 / 拉镜像 / 跑 Init）
    Pending --> Running : 调度绑定节点 +\n原生 Sidecar 与主容器启动
    Pending --> Failed : 镜像持续失败或\n非 Always 策略下 Init 失败

    Running --> Succeeded : 所有主容器 exit 0\n（Job 场景，自动停原生 Sidecar）
    Running --> Failed : 容器异常退出\n（restartPolicy=Never）
    Running --> Running : 探针失败 / OOMKilled\n按策略原地重启容器

    Running --> Terminating : 删除 / 滚动更新 / drain
    Terminating --> [*] : preStop → SIGTERM →\n逆序停原生 Sidecar（超时则 SIGKILL）

    Succeeded --> [*]
    Failed --> [*]

    note right of Pending : kubectl describe pod\n必查 Events 定位调度/拉镜像
    note right of Running : Ready=True 才会加入\nService EndpointSlice
```

> 读图要点：排障时记住**两个字段看清全局**——宏观阶段看 `status.phase`（`Pending` / `Running` / `Succeeded` / `Failed`），微观卡点看 `status.conditions`（尤其是 **`Ready`**）与 `kubectl describe pod` 底部的 **`Events`** 时间线。

---

## 4.7 实验演练指引

本章全部机制均在 [实验 04“解析 Pod 与多容器协作”](../manual/04-pod.md)（共 14 个 Lab：10 必做 / 4 推荐）中配有对应实操：

- **Lab 1–7（必做 · 基础与配置）**：极简 Pod → 多容器共享网络/卷 → Init 容器顺序执行 → `imagePullPolicy` 验证 → 环境变量 → `command`/`args` 覆盖规则 → 标签与注解。
- **Lab 8（必做 · 探针）**：验证 `readinessProbe` 失败只摘流不重启、`livenessProbe` 失败触发容器重启。
- **Lab 9（必做 · 钩子与优雅终止）**：实测 `preStop` 阻塞排空、`SIGTERM` 退出与宽限期控制。
- **Lab 10（必做 · 资源限制）**：压测 CPU 节流与内存超限触发 `OOMKilled`（Exit Code `137`）。
- **Lab 11（推荐 · 传统 Sidecar）**：主容器与日志采集边车共享 `emptyDir` 卷透传日志。
- **Lab 12（推荐 · QoS 等级观察）**：对比 `Guaranteed` / `Burstable` / `BestEffort` 判定与驱逐优先级。
- **Lab 13（推荐 · 原生 Sidecar）**：实测 `initContainers[].restartPolicy: Always` 的先启后退顺序与 Job 自动完成。
- **Lab 14（推荐 · Ambassador 与 Adapter）**：通过 `emptyDir` 共享卷演示 Adapter 容器转换日志格式为 JSON，并演示 Ambassador 容器作为本地代理转发至后端 Service。

> 拓展建议：在 v1.38 集群上，可亲手把 Lab 14 的 Adapter 也改写为原生 Sidecar，并为多容器 Pod 叠加 **`spec.resources`**（Pod 级资源池），直观验证启动顺序与共享内存配额效果。

---

## 本章小结

- **Pod 共享边界**：`pause` 沙箱持有 Net/UTS/IPC 命名空间与 Pod IP，内部容器共享卷与生命周期、默认隔离 Mount 与 PID；多容器常用 **Sidecar / 原生 Sidecar / Adapter / Ambassador** 四大模式。
- **容器关键配置**：生产用固定版本号 + `IfNotPresent`（避免 `:latest`）；`command` 覆盖 `ENTRYPOINT`、`args` 覆盖 `CMD`；养成非 root、只读根分区、`drop ALL` 安全基线。
- **Init 与原生 Sidecar**：普通 Init 串行执行、做完即退、失败重跑；**原生 Sidecar（`initContainers[].restartPolicy: Always`）** 保障“先于主容器启动并过探针、Job 结束自动退出、终止时逆序最后关闭”，全面替代传统 Sidecar。
- **探针与优雅终止**：`startup` 护慢启动、`readiness` 摘流量、`liveness` 触发重启；`preStop: sleep` 为异步摘除 `EndpointSlice` 赢得收敛窗口，根治滚动更新 502 竞态。
- **资源模型升级**：`requests` 管调度、`limits` 管运行时；CPU 可压缩节流、内存不可压缩 OOM（`137`）；**v1.38 GA 的 Pod 级 `resources`** 让多容器 Pod 共享资源预算，彻底消除资源碎片。

**衔接下一章**：裸 Pod 既不会自愈，也不会滚动更新。第 5 章深入**工作负载控制器**——看 Deployment、StatefulSet、DaemonSet、Job、CronJob 如何接管本章的 Pod，完成高可用部署、灰度发布与有序运维。

## 思考题

1. 为什么“内存超限”比“CPU 超限”危险得多？分别会触发什么内核行为？

    > ✅ **查看参考答案**
    > CPU 属于**可压缩资源**，超出 `limits.cpu` 时 cgroups v2 只会进行节流（throttling），容器运行变慢但不会死亡；内存属于**不可压缩资源**，超出 `limits.memory` 会立即触发内核 **OOM Killer（`SIGKILL`，退出码 `137`）**直接杀掉进程，没有任何“慢一点”的缓冲（§4.5.1）。更严重的是，若不设内存 `limits`，单个内存泄漏容器甚至可能耗尽整台节点内存并波及同节点所有正常 Pod，因此内存 `limits` 是生产底线。


2. 一个 Java/AI 应用冷启动需要 90 秒，直接配默认参数 `livenessProbe` 会发生什么灾难？`startupProbe` 怎么解决？

    > ✅ **查看参考答案**
    > `livenessProbe` 默认 `initialDelaySeconds: 0`、`periodSeconds: 10`、`failureThreshold: 3`，也就是大约 30 秒没响应就会被判定失败，于是 90 秒才能启动的应用会被反复误杀重启，陷入无限 `CrashLoopBackOff`。加上 **`startupProbe`**（例如 `periodSeconds: 10`、`failureThreshold: 12`，最多宽限 120 秒）后，启动阶段仅检查 `startupProbe`，通过之后才激活 `liveness` 与 `readiness`，彻底终结慢启动误杀（§4.4.2）。


3. 在 `preStop` 钩子里写 `sleep 5~10` 的真正目的何在？如果业务本身还需要 60 秒排空长连接，要同步修改哪个字段？

    > ✅ **查看参考答案**
    > Pod 删除时，“网络面异步更新 `EndpointSlice` / 内核转发规则”与“容器面执行终止流程”是**并行发生**的。`preStop` 是阻塞式钩子，`sleep 5~10` 用来留出时间窗口让网络规则先摘除旧 Pod IP、停止接收新请求，再发 `SIGTERM` 让应用处理存量连接，避免出现 502（§4.4.4）。若业务收尾需要 60 秒，必须把 **`terminationGracePeriodSeconds`**（默认 30s）调大到至少 `75~80` 秒（覆盖 `preStop` + 应用排空时间），否则超时后会被 `SIGKILL` 强杀。


4. 普通 Init 容器与**原生 Sidecar 容器（`initContainers[].restartPolicy: Always`）** 有什么本质区别？后者解决了传统 Sidecar 的哪些痛点？

    > ✅ **查看参考答案**
    > 普通 Init 容器在主容器前串行运行、**跑完即 `exit 0` 退出**；原生 Sidecar 虽然同样写在 `initContainers` 中，但声明了 `restartPolicy: Always`，它会在后续 Init 与主容器之前启动并等待探针就绪，随后**长期伴随主容器并行运行**（§4.3.3）。它一举解决了传统 `containers[]` Sidecar 的三大硬伤：① 无法保证代理先于主容器启动；② Job 场景下主容器已 `Completed` 但 Sidecar 永不退出导致 Job 卡死；③ 优雅终止时主容器与 Sidecar 同时退出导致收尾丢流/丢日志。


5. 在多容器 Pod 中，为什么 Kubernetes v1.38 转正（GA）的 **Pod 级 `resources`** 比逐容器硬切配额更合理？

    > ✅ **查看参考答案**
    > 传统逐容器配额迫使运维为每个 Sidecar 单独预估并锁死 `requests`/`limits`——估小了容易在日志/流量尖峰时被 OOMKilled，估大了又长期闲置形成资源碎片。Pod 级 `spec.resources` 在调度与 cgroups v2 层面建立了一个**Pod 共享预算池**，主容器与原生 Sidecar 可在总量护栏内错峰借用彼此空闲的 CPU 与内存，显著提升资源利用率并降低 OOM 误杀率（§4.5.3）。


6. 只设内存 `requests` 不设 `limits` 在生产环境有什么风险？QoS 三个等级决定什么？

    > ✅ **查看参考答案**
    > `requests` 只参与调度选节点，**运行时没有任何硬上限限制**；一旦发生内存泄漏，容器会无限蚕食节点剩余内存直到拖垮宿主机或触发节点级驱逐，连累同节点健康服务。QoS（`Guaranteed` / `Burstable` / `BestEffort`）则决定当节点资源告急时 `kubelet` **按什么先后顺序驱逐 Pod**——`BestEffort` 最先被杀，`Guaranteed`（`requests == limits`）最后被杀（§4.5.2）。


7. 镜像使用 `:latest`（或省略 tag）时，Kubernetes 默认使用什么拉取策略？带来什么生产风险？

    > ✅ **查看参考答案**
    > 默认使用 **`Always`**（每次启动都连接镜像仓库校验 digest）（§4.2.1）。风险有二：① `:latest` 是移动靶，不同时间重启或扩出的 Pod 可能跑着不同代码版本，难以复现与回滚；② 仓库抖动或凭据失效会导致新 Pod 即使本地有缓存也卡在 `ImagePullBackOff`。规避原则：生产永远使用不可变明确版本号 tag + `IfNotPresent`。


8. 业务容器只输出自定义格式的文本日志，同时需要连接后端多地加密数据库，在不修改主应用代码的前提下，应该分别引入哪种多容器模式？为什么？

    > ✅ **查看参考答案**
    > ① 转换自定义文本日志为平台统一 JSON/指标格式 → **Adapter（适配器模式）**，通过共享 `emptyDir` 读取主容器输出并完成格式标准化（§4.1.3）；② 代理后端加密数据库 → **Ambassador（大使模式）**，主容器仅连接 `127.0.0.1:<本地端口>`，由代理容器屏蔽拓扑、TLS/mTLS 与鉴权细节。两者在 Kubernetes v1.38 中均可声明为**原生 Sidecar（`initContainers[].restartPolicy: Always`）** 以保障先启后退。


> 🎯 **CKA / CKAD 考点标注（CKA 域 2 15% · 域 5 30% / CKAD 域 1 20% · 域 3 15%）**
>
> - **必考配置**：三探针（`startup`/`readiness`/`liveness`）参数与区别、`requests`/`limits` 与 **Pod 级 `resources`（v1.38 GA）**、**原生 Sidecar（`initContainers[].restartPolicy: Always`）**、`imagePullPolicy`、`command`/`args` 覆盖、`restartPolicy`
> - **CKAD 多容器设计模式**：**Sidecar / 原生 Sidecar / Adapter / Ambassador** 选型与实现（共享 `emptyDir` 卷做日志收集与格式转换、`localhost` 本地端口代理、`kubectl logs <pod> -c <container>`）
> - **必考命令**：`kubectl run --command -- <cmd>`、`kubectl logs <pod> -c <container> -p`（查看上次崩溃日志）、`kubectl describe pod`（查 `Events` / `Exit Code` / `OOMKilled`）
> - **高频排障**：`CrashLoopBackOff`（退出码 `137` OOM vs 探针误杀）、`ImagePullBackOff`（镜像名/tag/`imagePullSecrets`）、`PodInitializing`（Init 容器失败或原生 Sidecar 探针未过）、滚动更新瞬间 502（缺 `preStop`）。


---

# 第 5 章 工作负载控制器

> **版本基线**：Kubernetes v1.38 · Gateway API v1 ｜ **认证标签**：Core · CKAD ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 2 章 · 第 4 章 ｜ **配套实验**：实验 05 工作负载（9 个 Lab） · 实验 20 排障 ｜ **考核域覆盖**：CKA 域 2（15%） / CKAD 域 2（20%）

> 第 4 章把单个 Pod 的机制彻底拆解开了，本章回答下一个生产必答题：**如何让一群 Pod 自动维持数量、零中断更新、一键回滚、有序持久化，或按计划跑批？** 我们将完整剖析 Deployment / ReplicaSet、StatefulSet、DaemonSet、Job 与 CronJob 五大内置控制器，并同时讲透 **纯 K8s 原语（Service `selector` / 副本比）** 与现代 **Gateway API（Envoy Gateway v1.10）** 两种蓝绿与金丝雀发布实践，配套真实生产排障微案例。

## 学习目标

学完本章，你应该能够：

1. 说出裸 Pod 的三大致命局限，解释工作负载控制器的共同骨架与控制循环职责边界
2. 使用**控制器选型决策树**为无状态、有状态、守护进程、一次性/定时任务做出准确选型
3. 完整走查 **Deployment → ReplicaSet → Pod** 三层架构、滚动更新节奏（`maxUnavailable` / `maxSurge` 取整规则）与一键回滚原理
4. 掌握纯 K8s 原语（`Service` `selector` 原子切换蓝绿 + 共享标签副本比例金丝雀）与 **Gateway API（`HTTPRoute`）** 精准权重分流的实现及选型取舍，替代已退役的 `ingress-nginx` 注解方案
5. 解释 **StatefulSet** 如何通过稳定标识、Headless DNS、独立 PVC（`volumeClaimTemplates`）及有序启停/`partition` 更新管理有状态集群
6. 区分 **DaemonSet** 与 Deployment 的本质差异，理解节点污点与守护进程部署规则
7. 掌握 **Job / CronJob** 的成功语义、`backoffLimit`、并发策略（`Allow`/`Forbid`/`Replace`）与防 `etcd` 膨胀清理基线
8. 结合真实排障案例定位滚动更新卡死（`ProgressDeadlineExceeded`）与 StatefulSet `Terminating` 阻塞问题

---

## 5.1 控制器：管理 Pod 的“自动化管家”

### 5.1.1 为什么生产上绝不直接创建裸 Pod

裸 Pod（直接 `kind: Pod` 创建）虽然简单，但存在三个无法接受的生产硬伤：

1. **不会自愈**：所在节点宕机或 Pod 被误删，它就彻底消失了，没有任何组件会补建。
2. **无法弹性扩缩**：流量暴涨只能手工逐个建新 Pod，流量回落又得手工删。
3. **没有平滑更新能力**：升级镜像只能“先删后建”，直接造成业务停机中断。

**工作负载控制器（Workload Controller）** 正是为解决这三个问题而生：它持续运行第 2 章讲过的**控制循环（Watch → Compare → Reconcile）**，只负责创建/更新/删除 Pod 对象，真正拉起容器仍由目标节点上的 `kubelet` 执行。

### 5.1.2 所有控制器的共同骨架

无论是 Deployment、StatefulSet、DaemonSet 还是 Job，其 YAML `spec` 几乎都由四个共同部件构成：

1. **`selector`（标签选择器）**：宣告“哪些 Pod 归我管辖”，必须与 `template.metadata.labels` 精准匹配（注意：Deployment/StatefulSet 创建后 **`selector` 不可变**）。
2. **`template`（Pod 模板）**：描述要创建出来的每个 Pod 长什么样（镜像、端口、探针、卷、资源与安全上下文）。
3. **`replicas`（期望副本数）**：期望维持的实例数（DaemonSet 按节点自动决定、Job 按 `completions` 决定）。
4. **调和逻辑（Reconcile Loop）**：持续对比“当前集群中匹配的 Pod 状态”与“期望声明”，自动补齐缺失或清理多余副本。

### 5.1.3 控制器选型决策树

面对任何新上线的业务或平台组件，按以下三个问题依次判定，就能选对控制器：

```mermaid
flowchart TD
    Q1{"任务会正常结束\n（跑完退出）？"} -- "是" --> Q4{"需要按时间表\n周期性触发？"}
    Q4 -- "是" --> CJ["CronJob\n定时备份 / 清理 / 报表"]
    Q4 -- "否" --> JOB["Job\n数据迁移 / 批处理 / 初始化"]

    Q1 -- "否（长期运行服务）" --> Q2{"每个符合条件的节点\n都要恰好跑 1 个？"}
    Q2 -- "是" --> DS["DaemonSet\ncalico-node / node-exporter / 日志采集"]
    Q2 -- "否" --> Q3{"需要稳定身份、固定 DNS\n或每副本独立持久化盘？"}
    Q3 -- "是" --> SS["StatefulSet\nMySQL / Redis 集群 / Kafka / etcd"]
    Q3 -- "否" --> DEP["Deployment（默认首选）\nWeb / REST API / 微服务 / 网关"]

    style DEP fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style SS fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style DS fill:#E8F4FD,stroke:#4A90D9
    style JOB fill:#FFF3E0,stroke:#E08A3C
    style CJ fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：**判断顺序是“先问生命周期（长期还是跑批）→ 再问分布模式（每节点一个？）→ 最后问有无身份状态”**。把数据库误用 Deployment 跑，是最常见也最危险的选型事故。

---

## 5.2 Deployment 与 ReplicaSet：无状态应用标准答案 ⭐

### 5.2.1 三层解耦架构：为什么中间要多一层 ReplicaSet？

Deployment 并不直接创建或管理 Pod，而是通过下层的 **ReplicaSet（RS）** 间接管理 Pod：

```mermaid
flowchart TB
    DEP["Deployment：web\n管版本、滚动更新策略与回滚历史"]
    RS1["ReplicaSet：web-6f8b9c（Revision 1 · 旧版本 v1.27）\nreplicas: 0（保留模板用于一键回滚！）"]
    RS2["ReplicaSet：web-7d4a2e（Revision 2 · 当前版本 v1.28）\nreplicas: 3（副本管家，持续自愈）"]
    P1["Pod: web-7d4a2e-x1"]
    P2["Pod: web-7d4a2e-y2"]
    P3["Pod: web-7d4a2e-z3"]

    DEP -->|"旧快照保留"| RS1
    DEP -->|"当前期望"| RS2
    RS2 --> P1 & P2 & P3

    style DEP fill:#E8F4FD,stroke:#4A90D9,stroke-width:2px
    style RS1 fill:#F5F5F5,stroke:#666666
    style RS2 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style P1 fill:#E8F8E8,stroke:#5BA85B
    style P2 fill:#E8F8E8,stroke:#5BA85B
    style P3 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**ReplicaSet 是为了“版本快照与秒级回滚”而存在的！** 每次修改 `spec.template`（例如换镜像、改环境变量），Deployment 都会生成一个全新的 ReplicaSet（Revision 递增），旧 RS 缩容到 `0` 但模板原封保留；回滚就是把期望切回旧 RS。

**职责边界速记**：Deployment 只管“版本编排与滚动策略”，ReplicaSet 只管“副本数量达标与崩溃自愈”，`kube-scheduler` 只管“决定落点”，`kubelet` 只管“跑起容器”。

### 5.2.2 滚动更新机制深度走查（`maxUnavailable` / `maxSurge`）

Deployment 默认采用 **`RollingUpdate`** 策略（另一种是全停全建的 `Recreate`，仅用于无法新旧并存的老旧单实例应用）。滚动更新通过两个参数精准掌控“可用性下限”与“额外资源上限”：

- **`maxUnavailable`（默认 `25%`）**：更新期间**最多允许多少个副本不可用**（百分比计算时**向下取整**，保证保守可用）。
- **`maxSurge`（默认 `25%`）**：更新期间**最多允许比期望 `replicas` 多起多少个临时副本**（百分比计算时**向上取整**，加快更新速度）。

> **计算示例**：当 `replicas: 4` 且设为 `maxUnavailable: 0, maxSurge: 1`（核心生产零中断标配）时，更新全程可用副本**永远 ≥ 4**，总 Pod 数上限为 **5**（每拉起并就绪 1 个新 Pod，才摘除并终止 1 个旧 Pod）。

```mermaid
flowchart LR
    s1["阶段 1\n[旧][旧][旧]"] --> s2["阶段 2（先扩容 +1）\n[新✓][旧][旧][旧]"]
    s2 --> s3["阶段 3（摘 1 旧）\n[新✓][旧][旧]"]
    s3 --> s4["阶段 4（再扩 +1）\n[新✓][新✓][旧][旧]"]
    s4 --> s5["阶段 5（摘 1 旧）\n[新✓][新✓][旧]"]
    s5 --> s6["阶段 6（完成 3/3）\n[新✓][新✓][新✓]"]

    style s1 fill:#E8F8E8,stroke:#5BA85B
    style s2 fill:#FFF3E0,stroke:#E08A3C
    style s3 fill:#FFF3E0,stroke:#E08A3C
    style s4 fill:#FFF3E0,stroke:#E08A3C
    style s5 fill:#FFF3E0,stroke:#E08A3C
    style s6 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点（示例：`replicas: 3, maxUnavailable: 1, maxSurge: 1`）：**新 Pod 必须通过 `readinessProbe`（图中 `✓`）并度过 `minReadySeconds` 缓冲后，控制器才会开始缩容旧 Pod！** 如果新 Pod 没有配置 `readinessProbe`，容器刚一 `Running` 就被当作“已就绪”，流量立刻灌入尚未完成初始化的进程，造成发布闪断。

### 5.2.3 版本回滚、历史控制与变更走查

```bash
kubectl set image deployment/web nginx=nginx:1.28       # 触发滚动更新（生成 Revision 2 新 RS）
kubectl rollout status deployment/web                   # 实时等待更新达标（超时看 progressDeadlineSeconds）
kubectl rollout history deployment/web                  # 查看历史版本及 CHANGE-CAUSE
kubectl rollout undo deployment/web                     # 一键回滚至上一个 Revision
kubectl rollout undo deployment/web --to-revision=1     # 精确回滚至指定 Revision
```

**三个生产必知细节**：

1. **`revisionHistoryLimit`（默认 `10`）**：最多保留多少个旧 ReplicaSet。设太大增加 `etcd` 体积，设 `0` 则彻底失去回滚能力。
2. **`progressDeadlineSeconds`（默认 `600s`）**：滚动更新若超过 10 分钟毫无进展（如新镜像拉不动或探针持续失败），Deployment 会在 `Conditions` 中标记 `ProgressDeadlineExceeded`（提醒你触发告警或回滚，**但默认不会自动回滚！**）。
3. **暂停与批量合并**：连续修改镜像、环境变量和资源配额时，先 `kubectl rollout pause deployment/web`，全部改完再执行 **`kubectl rollout resume deployment/web`**，只触发**一次**滚动更新，避免反复抖动。

> ⚠️ **生产避坑：rollout undo 不会回滚 ConfigMap 与 Secret 的内容！**
> Deployment 回滚还原的是 **Pod Template 的快照**（镜像 tag、环境变量字面量、引用的配置名）。如果你把 `app-config` ConfigMap 原地改坏了，直接执行 `kubectl rollout undo deployment/web` 后，Pod 依然挂载着改坏后的同一个 ConfigMap！生产最佳实践是**配置版本化**（如 `app-config-v1` / `app-config-v2`，或借助 Kustomize hash / Helm 版本号一起切回）。


**生产级零中断 Deployment 核心模板参考**：

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: order-api
  annotations:
    kubernetes.io/change-cause: "upgrade to v2.3.0"  # 记录至 rollout history
spec:
  replicas: 4
  revisionHistoryLimit: 10                           # 最多保留 10 个旧 RS 快照
  progressDeadlineSeconds: 600                       # 10 分钟无进展标记超时
  minReadySeconds: 10                                # 就绪后再观察 10 秒才继续滚动
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0                              # 任何时刻不可用副本数 = 0
      maxSurge: 1                                    # 最多额外多起 1 个新副本
  selector:
    matchLabels:
      app: order-api
  template:
    metadata:
      labels:
        app: order-api
    spec:
      terminationGracePeriodSeconds: 45
      containers:
      - name: api
        image: myapp/order-api:2.3.0
        readinessProbe:                              # 零中断发布的前提
          httpGet: { path: /readyz, port: 8080 }
          periodSeconds: 5
        lifecycle:
          preStop:                                   # 消除异步摘流 502 竞态
            exec: { command: ["/bin/sh", "-c", "sleep 8"] }
```

### 5.2.4 设计指南：蓝绿部署、金丝雀发布（纯 K8s 原语与 Gateway API）

内置的 `RollingUpdate` 足以覆盖大多数常规迭代，但在面对**大版本重构、核心支付链路或高风险变更**时，需要更精细的流量切分策略。在工程与 CKAD 认证中，蓝绿与金丝雀发布有两类常见落地路径：**零依赖的纯 Kubernetes 原语（Service `selector` + 副本比例）**，以及面向生产的 **Gateway API（`HTTPRoute`，第 10 章详解）**（注：社区 `ingress-nginx` 已于 **2026 年 3 月正式归档退役（EOL）**，不应再用于新建生产集群）：

| 发布策略 | 核心机制 | 回滚速度 | 资源成本 | 常见实现方案 |
| :--- | :--- | :---: | :---: | :--- |
| **滚动更新** | 分批新旧交替（§5.2.2） | 中（需反向滚动） | 低（仅多 `+maxSurge`） | Deployment 原生 `RollingUpdate` |
| **蓝绿部署（Blue/Green）** | 同时部署两套完整环境，瞬间全量切流 | **极快（毫秒级改指向）** | 高（`2×` 集群资源） | 同命名空间双 Deployment + **切换 Service `selector`**（纯 K8s）或切换 `HTTPRoute` 后端 |
| **金丝雀发布（Canary）** | 小比例真实流量先验证，稳妥后逐步放量至 100% | **极快（缩容或权重归 0）** | 中（主版本 + 少量灰度副本） | 共享 `app` 标签 + **双 Deployment 副本比例**（纯 K8s）或 **Gateway API `HTTPRoute` `weight`** |
| **A/B 测试 / 影子灰度** | 按特定 HTTP Header / Cookie / Path 精准导流 | 极快 | 中 | **Gateway API `HTTPRoute` `matches.headers`** |

#### 一、纯 K8s 原语实现（CKAD 高频考点 · 零额外组件）

在未安装服务网格或 Gateway 控制器的轻量集群及 CKAD 考场中，仅凭 `Deployment` + `Service` 的标签匹配机制即可完成蓝绿与金丝雀发布：

```mermaid
flowchart TB
    subgraph BG["纯 K8s 蓝绿部署（Service selector 原子切换）"]
        direction LR
        SVC1["Service: bg-svc\nselector: app=web, version=blue\n（一键改为 version=green）"] -->|"100% 流量"| B1["Deployment: web-blue\nversion=blue"]
        SVC1 -. "切换前无流量 / 随时热备" .-> G1["Deployment: web-green\nversion=green"]
    end

    subgraph CN["纯 K8s 金丝雀发布（共享标签 + 4:1 副本比例）"]
        direction LR
        SVC2["Service: canary-svc\nselector: app=web\n（不区分 track 标签）"] -->|"4/5 ≈ 80%"| ST["Deployment: web-stable\nreplicas: 4（app=web, track=stable）"]
        SVC2 -->|"1/5 ≈ 20%"| CA["Deployment: web-canary\nreplicas: 1（app=web, track=canary）"]
    end

    style SVC1 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style B1 fill:#E8F8E8,stroke:#5BA85B
    style G1 fill:#F5F5F5,stroke:#666666
    style SVC2 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style ST fill:#E8F8E8,stroke:#5BA85B
    style CA fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：**蓝绿靠 `Service` 选择器“改标签值”做 0/100 原子切换；金丝雀靠 `Service` 选择器“忽略版本标签”将两套 Deployment 的就绪 Pod 放进同一个 `EndpointSlice`，按副本数比例近似分流**。

1. **蓝绿部署（双 Deployment + `Service` `selector` 切换）**：
    - 在同一命名空间下维护 `web-blue`（标签 `app: web, version: blue`）与 `web-green`（标签 `app: web, version: green`）。
    - `Service` 最初指向 `selector: { app: web, version: blue }`；待 `web-green` 所有副本通过 `readinessProbe` 并完成冒烟测试后，执行一次原子 Patch 完成 100% 切流（出错时将 `version` 改回 `blue` 即可秒级回滚）：

    ```bash
    # 切换至绿环境（回滚只需把 green 改回 blue）
    kubectl patch svc bg-svc -p '{"spec":{"selector":{"app":"web","version":"green"}}}'
    ```

2. **金丝雀发布（共享 `app` 标签 + 副本比例控制）**：
    - `web-stable`（`replicas: 4`，标签 `app: web, track: stable`）与 `web-canary`（`replicas: 1`，标签 `app: web, track: canary`）共享同一个 **`app: web`** 标签。
    - `Service` 的 `selector` **仅写 `app: web`**（不写 `track`），因此 `EndpointSlice` 会同时收录 5 个就绪 Pod——`kube-proxy` 按近似均匀负载均衡转发请求，流量自然呈 **4:1 = 80% / 20%** 分布：

    ```yaml
    # 精简示例：共享 app 标签，靠 replicas 4:1 实现约 80% / 20% 分流
    apiVersion: v1
    kind: Service
    metadata:
      name: canary-svc
    spec:
      selector:
        app: web                    # 关键：不写 track 标签，同时选中 stable 与 canary
      ports:
      - port: 80
    ```

    - 灰度验证通过后，逐步调大 `web-canary` 并缩容 `web-stable`（或将 `web-stable` 镜像升级至新版本后删除 `web-canary`）完成平滑晋升。

#### 二、生产级精准分流：Gateway API `HTTPRoute`

当业务需要**精细百分比权重（如 1%–5% 金丝雀而不想为此启动 99 个稳定版副本）**或**按 HTTP Header / Cookie 精准匹配**时，应切换至 **Gateway API（`HTTPRoute`）**：

```mermaid
flowchart LR
    user[/"外部请求\napi.example.com"/] --> gw["Envoy Gateway\nGateway API"]
    gw --> route["HTTPRoute：order-route\n① Header X-Canary: true → 100% 进 v2\n② 普通流量：90% v1 / 10% v2"]
    route -->|"90%"| v1["Service: order-v1-svc\nDeployment: order-v1（稳定）"]
    route -->|"10% / 金丝雀"| v2["Service: order-v2-svc\nDeployment: order-v2（新版本）"]

    style user fill:#FFF3E0,stroke:#E08A3C
    style gw fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style route fill:#E8F4FD,stroke:#4A90D9
    style v1 fill:#E8F8E8,stroke:#5BA85B
    style v2 fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：相比过去依赖各种非标 `nginx.ingress.kubernetes.io/canary-weight` 注解，**Gateway API 的 `HTTPRoute` 将权重分流与 Header 匹配直接写进标准 API 字段**（第 10 章给出完整清单），跨 Envoy Gateway / Cilium / NGINX Gateway Fabric 完全可移植。

```yaml
# 精简概念示例：HTTPRoute 原生 90% / 10% 金丝雀切流（无需任何厂商注解）
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: order-route
spec:
  parentRefs:
  - name: prod-gateway
  rules:
  - matches:
    - headers:
      - name: X-Canary
        value: "true"               # 内部测试流量 100% 走新版本验证
    backendRefs:
    - name: order-v2-svc
      port: 80
  - backendRefs:
    - name: order-v1-svc
      port: 80
      weight: 90                    # 稳定版承接 90% 真实流量
    - name: order-v2-svc
      port: 80
      weight: 10                    # 金丝雀承接 10% 观察错误率与延迟
```

#### 三、选型取舍：原生副本比金丝雀 vs Gateway API 权重分流

| 对比维度 | 纯 K8s 原语（副本比例 + Service） | Gateway API（`HTTPRoute` `weight`） |
| :--- | :--- | :--- |
| **流量控制精度** | 粗粒度（受整数副本数限制，如 4:1 = 80%/20%） | **细粒度（任意整数权重，如 99:1、95:5）** |
| **小比例灰度成本** | 高（切 5% 流量需 19 稳定 + 1 金丝雀 = 20 副本） | **低（只需 1 稳定 + 1 金丝雀即可实现 95%/5%）** |
| **七层匹配能力** | 不支持（仅 L4 近似均衡，受长连接粘性影响） | **原生支持 Header / Cookie / Path / Method** |
| **额外组件依赖** | **零依赖**（任何 K8s 集群开箱即用） | 需部署 Gateway 控制器（如 Envoy Gateway） |
| **适用场景** | 内部服务、轻量集群、**CKAD 无网关考试环境** | **生产公网入口、核心微服务精细灰度与 A/B 测试** |

> **选型逻辑**：**“无网关依赖、快速切换、粗粒度灰度”用纯 K8s 原语（Service `selector` + 副本比例）；“低副本成本切 1%–5% 流量、或按 Header/Cookie 灰度”一律选 Gateway API `HTTPRoute`**。

> 🔧 **真实生产排障微案例：滚动更新配了 maxUnavailable: 0，新版本探针写错导致发布永久卡死**
> **现象**：某核心订单服务执行 `kubectl set image` 发布 v2.3 后，执行 `kubectl rollout status` 提示 `Waiting for deployment rollout to finish: 1 out of 3 new replicas have been updated...`，10 分钟后直接报错 **`error: deployment "order" exceeded its progress deadline`**，好在线上用户流量没有报错。
> **根因**：该 Deployment 配了生产零中断参数 `maxUnavailable: 0, maxSurge: 1`，但研发把 v2.3 的健康检查路径从 `/health` 改成了 `/healthz` 却没同步改 YAML 里的 `readinessProbe`。唯一的 surge 新 Pod 一直 `0/1 NotReady`，控制器严格遵守“新不就绪绝不杀旧”，死锁等满 600 秒触发 `ProgressDeadlineExceeded`。
> **修复**：好在 `maxUnavailable: 0` 保护了线上 3 个旧副本完好无损！运维立刻执行 `kubectl rollout undo deployment/order` 秒级清除坏 RS；修正 `readinessProbe.httpGet.path` 后重新发布即顺利完成。


---

## 5.3 StatefulSet：有状态应用的标准解法 ⭐

### 5.3.1 有状态应用必须解决的三大难题

MySQL 主从、etcd、Kafka、ZooKeeper、Redis 集群这类有状态系统，要求三个 Deployment 根本给不了的特性：

1. **稳定的网络身份**：节点 `mysql-0` 挂掉重建后，名字和域名**必须还是 `mysql-0`**，这样从库和客户端才能准确认主。
2. **稳定的持久化绑定**：`mysql-1` 的磁盘数据必须永远跟着 `mysql-1` 走，重建或漂移到新节点后**绝不能挂到 `mysql-2` 的盘上**。
3. **严格的启停与更新次序**：主节点先就绪、从节点再加入；缩容与更新则从高序号逆序执行，尽量保全主节点。

### 5.3.2 拓扑全景：稳定标识 + Headless DNS + 独立 PVC

StatefulSet 必须搭配两项关键设计：**Headless Service（`clusterIP: None`，第 9 章）** 与 **`volumeClaimTemplates`（卷声明模板，第 11 章）**。

```mermaid
flowchart TB
    HL["Headless Service：mysql-hl\n（clusterIP: None · 仅提供 DNS 记录）"]
    STS["StatefulSet：mysql（replicas: 3）\n有序创建：0 → 1 → 2  ｜  有序缩容/更新：2 → 1 → 0"]

    subgraph POD0["Pod：mysql-0（主节点 · 序号 0）"]
        DNS0["稳定 DNS：\nmysql-0.mysql-hl.prod.svc"]
        PVC0[("独立 PVC：\ndata-mysql-0")]
    end

    subgraph POD1["Pod：mysql-1（从节点 · 序号 1）"]
        DNS1["稳定 DNS：\nmysql-1.mysql-hl.prod.svc"]
        PVC1[("独立 PVC：\ndata-mysql-1")]
    end

    subgraph POD2["Pod：mysql-2（从节点 · 序号 2）"]
        DNS2["稳定 DNS：\nmysql-2.mysql-hl.prod.svc"]
        PVC2[("独立 PVC：\ndata-mysql-2")]
    end

    STS --> POD0 & POD1 & POD2
    HL -. "自动注册独立 A 记录" .-> POD0 & POD1 & POD2
    POD0 -->|"① 先 Running & Ready"| POD1
    POD1 -->|"② 再 Running & Ready"| POD2

    style STS fill:#E8F4FD,stroke:#4A90D9,stroke-width:2px
    style HL fill:#FFF3E0,stroke:#E08A3C
    style POD0 fill:#E8F8E8,stroke:#5BA85B
    style POD1 fill:#E8F8E8,stroke:#5BA85B
    style POD2 fill:#E8F8E8,stroke:#5BA85B
    style PVC0 fill:#FFF3E0,stroke:#E08A3C
    style PVC1 fill:#FFF3E0,stroke:#E08A3C
    style PVC2 fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：删除 `mysql-1` 后，新拉起的 Pod 依然叫 **`mysql-1`**，依然拥有域名 **`mysql-1.mysql-hl.prod.svc`**，并且控制器自动为它**重新挂回原先的 `data-mysql-1` PVC**——数据不丢、身份不变、绝对不串盘！

### 5.3.3 有序策略、`Parallel` 并发与 `partition` 灰度更新

- **`podManagementPolicy`**：
    - **`OrderedReady`（默认）**：部署严格 `0 → 1 → 2`（前一个 `Ready` 才建下一个）；缩容与更新严格逆序 `2 → 1 → 0`。
    - **`Parallel`**：当有状态集群内部无主从启动依赖（如对等分布的缓存/计算分片）时，改为 `Parallel` 可并行创建与扩缩全部副本，大幅缩短大集群启停耗时。
- **分段灰度更新（`updateStrategy.rollingUpdate.partition`）**：例如 5 副本（`web-0`～`web-4`）设置 **`partition: 3`** 后，只有**序号 ≥ 3** 的 Pod（`web-3`、`web-4`）会被升级到新版本，其余 `0–2` 保持旧版本观察验证；确认无误后将 `partition` 改为 `0` 完成全量升级！
- **PVC 保留防误删保护**：默认情况下，缩容或删除 StatefulSet **不会自动删除对应的 PVC**（防止一次误操作毁掉全部数据库数据）。如需自动回收，可按需配置 `persistentVolumeClaimRetentionPolicy`（K8s v1.32 GA，支持 `whenDeleted` / `whenScaled` 设为 `Delete` 或 `Retain`）。

**StatefulSet + Headless Service 核心清单参考**：

```yaml
apiVersion: v1
kind: Service
metadata:
  name: mysql-hl
spec:
  clusterIP: None                                   # 关键：声明为 Headless Service
  selector: { app: mysql }
  ports: [{ name: mysql, port: 3306 }]
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: mysql
spec:
  serviceName: mysql-hl                             # 必须匹配上方 Headless Service 名
  replicas: 3
  podManagementPolicy: OrderedReady                 # 严格按 0→1→2 创建、2→1→0 缩容
  persistentVolumeClaimRetentionPolicy:
    whenDeleted: Retain                             # 删除 STS 时保留数据盘防误删
    whenScaled: Retain
  updateStrategy:
    type: RollingUpdate
    rollingUpdate:
      partition: 0                                  # 改为 2 可仅灰度升级 mysql-2
  selector:
    matchLabels: { app: mysql }
  template:
    metadata:
      labels: { app: mysql }
    spec:
      containers:
      - name: mysql
        image: mysql:8.4
        volumeMounts:
        - name: data
          mountPath: /var/lib/mysql
  volumeClaimTemplates:                             # 为每个副本自动生成独立 PVC data-mysql-N
  - metadata:
      name: data
    spec:
      accessModes: ["ReadWriteOnce"]
      resources:
        requests: { storage: 20Gi }
```

### 5.3.4 StatefulSet vs Deployment 选型对照

| 对比维度 | Deployment | StatefulSet |
| :--- | :--- | :--- |
| Pod 命名规则 | 随机哈希后缀（`web-7d4a2e-x1`） | **稳定递增序号（`web-0`、`web-1`、`web-2`）** |
| 网络域名标识 | 共享 Service 虚拟 IP | **Headless Service + 每副本固定 DNS FQDN** |
| 存储挂载关系 | 多副本共享同一 PVC 或临时卷 | **`volumeClaimTemplates` 为每副本分配专属 PVC** |
| 启停与更新顺序 | 并发无序 | **默认严格有序（可切 `Parallel`），支持 `partition` 灰度** |
| 典型适用场景 | Web、API、网关等无状态微服务 | MySQL 主从、PostgreSQL、Kafka、etcd、ZooKeeper |

> 🔧 **真实生产排障微案例：单节点失联后，StatefulSet 副本卡死在 Terminating 阻断重建**
> **现象**：`worker-2` 机房断电失联标记 `NotReady`，其上运行的 `mysql-1` 处于 **`Terminating`** 状态长达数十分钟，StatefulSet 控制器迟迟不在健康节点 `worker-3` 上重建新的 `mysql-1`，业务从库少了一个副本！
> **根因**：StatefulSet 拥有极强的 **At-most-one（最多一个）语义保证**——为了防止脑裂（两个同名 `mysql-1` 同时读写同一块存储卷把数据库写坏），只要旧 `mysql-1` 还没确认彻底终止，控制器绝不会提前创建新 `mysql-1`！
> **修复**：**严禁在不确定旧节点是否真宕机时盲目强删！** 正确的安全动作是先人工确认 `worker-2` 已彻底断电或隔离存储挂载（Fencing），确认旧进程绝对不可能再写盘后，再执行 `kubectl delete pod mysql-1 --force --grace-period=0` 释放身份锁，StatefulSet 会在数秒内安全地在 `worker-3` 上接管 PVC 并拉起新 `mysql-1`。


---

## 5.4 DaemonSet：每个节点恰好运行一个

### 5.4.1 工作机制与适用场景

**DaemonSet** 不声明 `replicas`，而是严格遵循“**符合条件的每个节点恰好跑 1 个副本**”：

- 新 Worker 节点 `join` 入群 → 自动调度并补齐 1 个守护 Pod。
- 节点被移除 → 对应守护 Pod 自动清理。
- **典型四大类场景**：① CNI 网络代理（`calico-node`、`cilium`）；② 主机监控采集（`node-exporter`）；③ 节点级日志收集（Fluent Bit / Filebeat）；④ 存储 CSI 节点插件。

### 5.4.2 与 Deployment 的本质区别及控制面污点

| 维度 | Deployment | DaemonSet |
| :--- | :--- | :--- |
| 分布基准 | 按固定 `replicas` 数量由调度器均衡放置 | **按节点拓扑，每符合条件节点恰好 1 个** |
| 扩容新节点行为 | 现有 Pod 不一定迁往新节点 | **立即自动在新节点拉起副本** |
| `replicas` 字段 | 必填/默认 1 | **无此字段**（等于匹配节点数） |

> **关键补充**：默认情况下，控制面节点带有 `node-role.kubernetes.io/control-plane:NoSchedule` 污点（第 6 章详解）。因此普通 DaemonSet 默认仅部署在 Worker 节点上；像 `calico-node`、`kube-proxy` 等连控制面也必须运行的系统组件，均在清单中显式配置了对应的 `tolerations` 容忍。

---

## 5.5 Job 与 CronJob：批处理与定时任务

### 5.5.1 Job：一次性任务必须“成功退出”

Job 的语义与 Deployment 截然相反——容器**跑完并正常退出（`exit 0`）** 才算成功，标记 **`Completed`**：

| 关键字段 | 作用与默认值 | 工程提示 |
| :--- | :--- | :--- |
| `completions` | 需要累计成功完成的 Pod 数量（默认 `1`） | 批处理分片任务可设为总分片数 |
| `parallelism` | 允许同时并发运行的 Pod 上限（默认 `1`） | 例如 `completions: 10, parallelism: 3` 控制并发度 |
| `completionMode` | `NonIndexed`（默认）或 **`Indexed`** | `Indexed` 模式自动给每个 Pod 注入 `JOB_COMPLETION_INDEX` 序号，适合分布式分片计算 |
| **`backoffLimit`** | 失败最大重试次数（默认 **`6`**） | 超限后 Job 状态标记 **`Failed`**，不再无限死循环重试 |
| `activeDeadlineSeconds` | Job 全局最长运行超时时间 | 到时无论是否完成强制终止，防僵死任务霸占资源 |
| **`ttlSecondsAfterFinished`** | **完成后自动销毁延时（秒）** | **生产必配！** 例如 `3600`（1 小时后连同历史 Pod 一并回收） |

> **为什么 Job 的 `restartPolicy` 绝不能设为 `Always`？** 因为 `Always` 意味“退出就重启”，任务明明已经 `exit 0` 完成了，还会被反复拉起来执行，Job 永远无法变为 `Completed`。因此 Job 模板里只能填 **`OnFailure`**（原地重试容器，省节点开销）或 **`Never`**（失败后建新 Pod，保留旧 Pod 现场便于排障）。

### 5.5.2 CronJob：按时间表周期创建 Job

CronJob 按标准 5 段 Cron 表达式（`分 时 日 月 周`）定时派发 Job（如 `"0 2 * * *"` 每日凌晨 2 点备份、`"*/5 * * * *"` 每 5 分钟巡检）。

**生产必配的四个控制字段**：

1. **`concurrencyPolicy`（并发策略）**：当上一轮任务超时还没跑完、下一轮触发时间又到了时怎么办？
    - **`Allow`（默认）**：允许多个 Job 并发重叠运行。
    - **`Forbid`**：**生产推荐**（如备份/结账）——上一轮没结束就跳过本轮，避免并发写库打崩业务。
    - **`Replace`**：强行取消上一轮未完任务，替换为新一轮。
2. **`successfulJobsHistoryLimit`（默认 `3`） / `failedJobsHistoryLimit`（默认 `1`）**：限制保留的历史 Job 记录数——**防止一年 365 个残留 Job 与 Pod 把 `etcd` 撑爆！**
3. **`timeZone`（K8s v1.27+ GA）**：显式指定业务时区（如 `"Asia/Shanghai"`），不再盲目依赖宿主机默认 UTC 时区导致“凌晨 2 点备份跑成了上午 10 点”。
4. **`startingDeadlineSeconds`**：如果错过触发窗口超过指定秒数（如控制面短暂故障），是否放弃补跑，防止恢复瞬间并发补发海量历史任务。

```yaml
# 生产级定时备份 CronJob 核心参考模板
apiVersion: batch/v1
kind: CronJob
metadata:
  name: mysql-nightly-backup
spec:
  schedule: "0 2 * * *"
  timeZone: "Asia/Shanghai"                         # 显式锁定业务时区
  concurrencyPolicy: Forbid                         # 上一轮未完则跳过本轮，防并发写冲突
  startingDeadlineSeconds: 300                      # 错过窗口超过 5 分钟不再补跑
  successfulJobsHistoryLimit: 3
  failedJobsHistoryLimit: 2
  jobTemplate:
    spec:
      backoffLimit: 2
      ttlSecondsAfterFinished: 86400                # 完成 24 小时后自动清理 Job 与 Pod
      template:
        spec:
          restartPolicy: OnFailure                  # 严禁设置为 Always
          containers:
          - name: backup
            image: mysql:8.4
            command: ["sh", "-c", "echo 'running backup...'"]
```

> ℹ️ **排障关联**
> 当生产上出现 `kubectl rollout status` 迟迟不前进、或 CronJob 连续几天没有生成新 Job 时，优先检查 `kubectl describe deploy/cronjob <名>` 底部的 **`Events`**（如 `ProgressDeadlineExceeded`、`FailedCreate` 或 `MissedSchedule`），再查看最近一次 Pod 日志与资源配额限制。


---

## 5.6 综合走查：典型系统如何组合五大控制器

以一个真实生产级**电商 / 博客平台与运维底座**为例，逐一映射选型决策：

- **Web 前端 & 核心订单 API** → **Deployment**（无状态、多副本、`maxUnavailable: 0` 滚动更新，高风险变更接入 Gateway API 金丝雀分流）。
- **MySQL 主从数据库 & Redis 集群** → **StatefulSet**（稳定标识 `mysql-0/1`、Headless DNS、每副本专属 PVC、严格有序启停）。
- **节点监控 `node-exporter` 与日志 Agent** → **DaemonSet**（每个节点恰好 1 个，新节点扩容自动覆盖）。
- **版本上线前的一次性 DB Schema 迁移** → **Job**（`backoffLimit: 3`、`restartPolicy: OnFailure`、`ttlSecondsAfterFinished: 3600`）。
- **每日凌晨 2 点数据库全量逻辑备份** → **CronJob**（`schedule: "0 2 * * *"`、`timeZone: "Asia/Shanghai"`、`concurrencyPolicy: Forbid`）。

> 记住这个“组合拳”：**一个成熟的生产系统从不是只用 Deployment，而是让五种控制器各守其职！**

---

## 5.7 实验演练指引

本章配套实验手册 [实验 05“工作负载控制器与原生发布策略”](../manual/05-workload-controllers.md)（共 9 个 Lab：6 必做 / 3 推荐）及故障演练 [实验 20“故障排查与可靠性演练”](../manual/20-troubleshooting.md)：

- **Lab 1（必做 · Deployment 副本与自愈）**：`kubectl scale` 调整期望副本数，删除 Pod 亲眼见证控制循环秒级补齐。
- **Lab 2（必做 · 滚动更新与回滚）**：`kubectl set image` 触发更新 → `kubectl rollout status` / `history` → `kubectl rollout undo` 秒级回滚。
- **Lab 3（必做 · StatefulSet）**：验证 `webserver-0/1/2` 有序启停与逆序更新。
- **Lab 4（推荐 · StatefulSet 独立 PVC）**：验证 `volumeClaimTemplates` 为每副本分配专属 PVC，删 Pod 重建数据不丢。
- **Lab 5（必做 · Job）**：观察 `Completed` 状态、失败重试与 `kubectl logs` 查看批处理输出。
- **Lab 6（必做 · CronJob）**：配置 `*/1 * * * *` 每分钟触发，用 `kubectl get jobs` 观察并发与历史保留策略。
- **Lab 7（必做 · DaemonSet）**：`kubectl get pods -o wide` 验证“每个 Worker 节点恰好 1 个”分布特性。
- **Lab 8（推荐 · rollout 暂停与恢复）**：使用 `pause`/`resume` 将多次修改合并为一次发布。
- **Lab 9（推荐 · 原生蓝绿部署与金丝雀发布）**：完整演练 `Service` `selector` 原子切换蓝绿部署，以及共享 `app` 标签的 4:1 副本比金丝雀流量分流与平滑晋升。
- **拓展进阶**：配合 [实验 10“南北向流量（Gateway API & Ingress TLS）与微隔离”](../manual/10-gateway-ingress-networkpolicy.md) 实战演练 `HTTPRoute` 原生 90/10 精准权重分流。

---

## 本章小结

- **控制器共性**：弥补裸 Pod 不自愈、不扩缩、不平滑更新的致命缺陷；统一由 `selector` + `template` + 控制循环驱动。
- **Deployment / ReplicaSet**：中间层 RS 保存版本模板以支持一键 `rollout undo`；零中断标配 `maxUnavailable: 0, maxSurge: 1` + **`readinessProbe`**；牢记 `rollout undo` 不会自动回滚原地修改的 ConfigMap/Secret。
- **发布策略双轨**：无额外网关时用 **纯 K8s 原语**（蓝绿：双 Deployment + `Service` `selector` 原子切换；金丝雀：共享 `app` 标签 + 副本比例分流如 4:1 = 80%/20%）；需低副本成本精准权重或按 Header/Cookie 灰度时衔接 **Gateway API（`HTTPRoute`）**，告别已退役 `ingress-nginx` 注解地狱。
- **StatefulSet**：通过稳定编号、Headless DNS、独立 `volumeClaimTemplates` PVC 与默认有序启停守护有状态系统；支持 `Parallel` 提速与 `partition` 分段灰度；**严禁盲目强删失联节点上的有状态 Pod**。
- **DaemonSet / Job / CronJob**：DaemonSet 按节点覆盖（注意控制面污点）；Job 要求 `exit 0` 完成并禁止 `restartPolicy: Always`；CronJob 必配 `concurrencyPolicy`、`timeZone`、历史限制与 `ttlSecondsAfterFinished` 防止 `etcd` 膨胀。

**衔接下一章**：控制器已经决定了“要跑哪些 Pod、跑多少个”，但**每个 Pod 究竟会被放到哪台节点上？** 第 6 章全面拆解 Kubernetes 调度器（`kube-scheduler`）、节点亲和/反亲和、污点容忍（Taints & Tolerations）以及维护保护盾 PDB。

## 思考题

1. 为什么 Deployment 中间要多隔一层 ReplicaSet？如果没有这一层，版本回滚怎么实现？

    > ✅ **查看参考答案**
    > 核心原因正是为了**保留历史模板快照以实现一键回滚**（§5.2.1）。每次更新 Pod 模板时，Deployment 会创建一个全新的 ReplicaSet（Revision 递增），旧 RS 副本数缩至 `0` 但模板仍保留在集群中；执行 `kubectl rollout undo` 时，Deployment 只需把旧模板反向切回活跃状态即可。若无 RS 这一层，旧模板无处留存，也就无法支持历史版本回退。


2. 滚动更新时设置 `maxUnavailable: 0, maxSurge: 1` 带来什么保护与代价？如果新版本没配 `readinessProbe` 会发生什么？

    > ✅ **查看参考答案**
    > `maxUnavailable: 0` 保证更新全程可用副本数**绝不低于期望值**（零中断底线），代价是需要额外预留至少 `+1` 个 Pod 的集群计算资源来“腾挪空间”。但这一切高度依赖 **`readinessProbe`**（§5.2.2）：控制器靠它判断新 Pod 是否真正可接流量；如果漏配，新 Pod 一进入 `Running` 就被当作就绪，旧 Pod 被立刻摘除，用户请求会打到尚未初始化完成的进程上导致闪断。


3. 为什么线上把 ConfigMap 内容改坏了，直接执行 `kubectl rollout undo deployment/web` 却**无法**恢复业务？

    > ✅ **查看参考答案**
    > 因为 `rollout undo` 回滚的只是 Deployment 记录的 **Pod Template 快照**（如镜像 tag、资源、引用的 ConfigMap 名称），并**不会**追踪或回滚被原地修改的 ConfigMap / Secret 对象本身（§5.2.3）。正确实践是采用“不可变/版本化配置”（如创建 `config-v2` 并改 Deployment 引用，或用 Helm / Kustomize 生成带 Hash 后缀的新对象）。


4. StatefulSet 的 `mysql-1` 被删除重建后，为什么名字依然是 `mysql-1`、数据还在？如果 `worker-2` 突然断电失联，为什么控制器迟迟不肯在其他节点新建 `mysql-1`？

    > ✅ **查看参考答案**
    > 因为 StatefulSet 赋予副本固定递增序号与绑定 **Headless Service** 的稳定 DNS 名（`mysql-1.mysql-hl.prod.svc`），并通过 **`volumeClaimTemplates`** 为每个序号绑定专属 PVC，重建时自动挂回原 PVC，数据不丢不串（§5.3.2）。至于断电节点上卡 `Terminating` 不重建，是为了遵守 **At-most-one（最多一个实例）铁律**，防止出现脑裂双写破坏数据库；必须先确认旧节点已彻底隔离断电（Fencing），才能安全 `--force` 强制删除释放身份锁（§5.3.4）。


5. 为什么 Job 的 Pod 模板里禁止设置 `restartPolicy: Always`？生产环境运行 CronJob 必须配置哪几个防止 `etcd` 膨胀的字段？

    > ✅ **查看参考答案**
    > `restartPolicy: Always` 意味着“无论退出码为何都重启”，任务成功 `exit 0` 后仍会被反复拉起，永远无法变为 `Completed`，因此 Job 只能用 `OnFailure` 或 `Never`（§5.5.1）。防 `etcd` 膨胀必配字段：`ttlSecondsAfterFinished`（Job 完成后自动回收），以及 CronJob 的 `successfulJobsHistoryLimit` 和 `failedJobsHistoryLimit`（限制历史对象残留数），并建议显式配 `concurrencyPolicy: Forbid` 与 `timeZone`（§5.5.2）。


6. 用决策树判断：① 每台节点采集内核/磁盘指标的组件；② 每天凌晨 2 点执行的日志归档任务；③ 需主从固定域名与独立数据盘的 PostgreSQL——分别应选用哪种控制器？

    > ✅ **查看参考答案**
    > ① 每节点采集指标 → **DaemonSet**（按节点分布，新节点自动补齐，如 `node-exporter`）；② 每天凌晨定时归档 → **CronJob**（周期一次性任务，`schedule: "0 2 * * *"`）；③ 主从 PostgreSQL → **StatefulSet**（稳定身份 + Headless DNS + 专属 PVC + 有序启停）（§5.1.3、§5.6）。


7. 想把 **5%** 的真实流量切给金丝雀新版本，分别用“纯 K8s 副本比例”和“Gateway API `HTTPRoute`”各需要最少几个 Pod？该如何选型？

    > ✅ **查看参考答案**
    > 纯 K8s 副本比例受整数副本数制约，要实现 95%/5% 至少需要 **19 个稳定版 + 1 个金丝雀 = 20 个 Pod**，且受 L4 连接粘性影响无法做到绝对精准；而 **Gateway API `HTTPRoute`** 只需 **1 个稳定版 + 1 个金丝雀 = 2 个 Pod** 配合 `weight: 95` / `weight: 5` 即可完成精准切流（§5.2.4）。选型原则：无网关依赖、快速粗粒度灰度或 CKAD 考场场景用纯 K8s 原语（Service `selector` + 副本比例）；生产小比例灰度或 Header/Cookie A/B 测试一律选 Gateway API。


> 🎯 **CKA / CKAD 考点标注（CKA 域 2 15% / CKAD 域 2 20%）**
>
> - **必考操作**：`kubectl scale`、`kubectl set image`、`kubectl rollout status / history / undo / pause / resume`、`kubectl create job` / `cronjob`、`kubectl patch svc`
> - **必考机制**：Deployment 三层结构与 `maxUnavailable`/`maxSurge`、`revisionHistoryLimit`、StatefulSet 稳定标识 + Headless DNS + `volumeClaimTemplates` + `partition` 更新、Job `Completed`/`backoffLimit`/`ttlSecondsAfterFinished`、CronJob `concurrencyPolicy`/`timeZone`
> - **CKAD 发布策略高频考点**：① **蓝绿部署**（双 Deployment + `Service` `selector` 原子切换 `version: blue/green`）；② **金丝雀发布**（共享 `app` 标签 + 双 Deployment 副本比例分流如 `4:1 = 80%/20%`）；③ 生产精细切流衔接 **Gateway API `HTTPRoute` `weight`**（替代退役 `ingress-nginx`）
> - **排障联动（CKA 域 5，30%）**：更新后 `CrashLoopBackOff` 首要动作 `rollout undo`；卡在 `ProgressDeadlineExceeded` 查新 RS 探针/镜像；StatefulSet 节点失联卡 `Terminating` 理解脑裂防护与 Fencing。


---

# 第 6 章 调度器与高级调度策略

> **版本基线**：Kubernetes v1.38（GA） ｜ **认证标签**：Core · CKA ｜ **建议学时**：4.5 学时（理论 2h + 实验 2.5h） ｜ **前置章节**：第 4 章 · 第 5 章 ｜ **配套实验**：实验 06 集群资源调度 ｜ **考核域覆盖**：CKA 域 2 工作负载与调度（15%）· 域 5 排障

> 本章把“新创建的 Pod 究竟落在哪台节点上”的核心调度机制一次讲透——从 `kube-scheduler` 的两阶段调度框架与抢占逻辑，到节点选择、亲和/反亲和、拓扑分布约束（`topologySpreadConstraints`）、污点与容忍、节点维护与 PDB 保护，并简要概述面向 AI/GPU 硬件的 **DRA（Dynamic Resource Allocation，动态资源分配）** 定位与选修延伸。课程统一基于 **Kubernetes v1.38**，涉及版本演进处均显式标注版本号。

## 学习目标

学完本章，你应该能够：

1. 完整画出调度器的两阶段核心流程（过滤 → 打分）及 Scheduling Framework 扩展点（含 `PostFilter` 抢占路径）
2. 对比 `nodeName`、`nodeSelector`、`nodeAffinity` 三种节点选择手段，准确说出各自适用场景
3. 掌握节点亲和与反亲和的软硬约束（`required` / `preferred`）及 `matchExpressions` 全部操作符语义
4. 理解 Pod 亲和/反亲和与 `topologyKey`（拓扑域）概念，熟练配置 `topologySpreadConstraints` 实现跨节点/跨可用区均衡分布
5. 使用决策树在亲和性、拓扑分布约束与污点/容忍之间做出正确选型
6. 解释污点与容忍三种 `effect`（`NoSchedule` / `PreferNoSchedule` / `NoExecute`）及内置系统污点的作用机理
7. 掌握节点维护三步曲（`cordon` / `drain` / `uncordon`）与 `PodDisruptionBudget`（PDB）的驱逐保护边界
8. 说明传统 Device Plugin 的局限与 **DRA（`resource.k8s.io/v1`）** 的核心定位，并知道可在第 24 章选修专题深入 AI 算力调度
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

> 💡 **核心认知**
> 调度器**从不直接通知** `kubelet`“这个 Pod 交给你了”——它只是调用 API Server 更新 Pod 的 `spec.nodeName`（写入 `Binding` 子对象），由目标节点的 `kubelet` 自己 Watch 到变化后拉起容器。这是 Kubernetes“所有组件只与 `kube-apiserver` 通信”设计原则的典型体现。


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

> 🎯 **逻辑组合口诀**
> 在 `nodeSelectorTerms` 下：**不同 `-`（term）之间是“或（OR）”，同一个 term 内的多个 `matchExpressions` 之间是“且（AND）”**。这与 NetworkPolicy 的列表逻辑一致，排查调度失败时务必核对缩进层级。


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

> ℹ️ **DaemonSet 之谜彻底解开**
> 为什么 `calico-node`、`kube-proxy` 等 DaemonSet 能运行在控制面节点甚至刚出现 `not-ready` 的异常节点上？① DaemonSet 控制器会自动为 Pod 注入对 `not-ready`、`unreachable`、`disk-pressure` 等**故障类污点**的容忍，保证守护进程永不缺位；② **控制面污点不会被自动容忍**，`calico-node` 能跑在控制面上，是因为它的 YAML 清单里**显式声明了对应 `tolerations`**。


### 6.4.4 污点 vs 亲和（两个独立正交维度）

| 维度 | 发起方 | 方向 | 核心作用 |
| :--- | :--- | :--- | :--- |
| **亲和（`nodeAffinity` / `podAffinity`）** | Pod 主动挑 | Pod → Node | 表达“我要去哪里” |
| **污点与容忍（`Taint` / `Toleration`）** | Node 主动拒 | Node → Pod | 表达“我拒绝谁进来” |

> ⚠️ **常见误区：只写 `tolerations` 不写 `nodeAffinity`**
> 如果只给 GPU Pod 配了容忍 `dedicated=gpu:NoSchedule`，却没配 `nodeSelector`/`nodeAffinity` 要求 `gpu=true`，调度器仍可能把这个昂贵的 GPU 任务放到**普通 CPU 节点**上（容忍只是通行证，不是目的地）。生产上必须成对配置：**污点挡住普通任务 + 亲和吸住目标任务**。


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

> ⚠️ **PDB 的两条核心边界（必记）**
>
> 1. **只防主动驱逐，不防硬件宕机**：PDB 只约束 `drain`、节点自动缩容、Descheduler 等走 Eviction API 的**自愿中断**；节点突然断电、内核崩溃、进程 OOM 等**非自愿中断**不受 PDB 限制。
> 2. **防错锁死风险**：如果某单副本应用配了 `minAvailable: 1`（或 3 副本里已有 2 个处于 `CrashLoopBackOff`），`ALLOWED DISRUPTIONS` 会变成 **`0`**，`kubectl drain` 将一直等待重试直至超时卡死！`maxUnavailable`（允许不可用上限）与 `minAvailable`（必须可用保底）必须二选一。


---

## 6.6 异构硬件调度延伸概览（AI / GPU 与 DRA）

在标准微服务之外，越来越多的集群需要调度 GPU、FPGA 与 RDMA 高速网卡等异构硬件。过去 Kubernetes 依赖 **Device Plugin** 将硬件以“整数扩展资源”上报（如 `nvidia.com/gpu: 4`），但面对大模型训练与多租户推理时暴露出三大硬伤：① **只能整卡分配**，难以切分单卡或按显存份额共享；② **拓扑与属性盲区**，调度器无法识别显存容量、NVLink 互联或同 NUMA 亲和；③ **逐 Pod 贪心调度易死锁**，多机训练任务部分占卡后互相等待。

为此，Kubernetes 引入 **DRA（Dynamic Resource Allocation，动态资源分配，`resource.k8s.io/v1`）**，将“报数量”升级为“**描述设备能力 + 按需结构化申请 + 调度器精确匹配**”：

| 机制层级 | 核心手段 | 核心定位与适用场景 |
| :--- | :--- | :--- |
| **基础节点定向** | `nodeAffinity` + `Taint/Toleration` | 专用 GPU 节点池隔离，防止普通 CPU 任务挤占（§6.2–§6.4） |
| **传统扩展资源** | Device Plugin（整数计数） | 存量整卡独占、小型单一型号卡池，零改造兼容老工作负载 |
| **现代异构调度** | **DRA（`resource.k8s.io/v1`）+ Gang Scheduling** | 结构化 CEL 过滤、单卡切分/共享容量、等待驱动就绪绑定、多机成组防死锁 |

**v1.38 关键里程碑**：继 Core DRA（v1.34 GA）与 Extended Resource 映射兼容（v1.37 GA）之后，**Kubernetes v1.38** 将 **Partitionable devices**（可分区设备，零重叠切卡）、**Consumable capacity**（可消耗共享容量）与 **Binding conditions**（等待驱动就绪后再绑定 Pod）三项能力正式转正（GA）。

> ⚠️ **升级 Kubernetes v1.38 注意事项**
> v1.38 移除了约 30 个早已转正锁定的旧特性门控。如果你的老集群在 `kubelet` 配置中仍显式保留了 `featureGates: { DynamicResourceAllocation: true }`，升级后 **`kubelet` 将拒绝启动**！升级前务必清理已转正移除的历史门控。


> 🎯 **选修进阶延伸（不占考证主线学时）**
> 关于 DRA 四大核心对象（`DeviceClass` / `ResourceSlice` / `ResourceClaim` / `ResourceClaimTemplate`）完整架构图与 YAML 示例、**Gang Scheduling**（原生 `PodGroup` / Volcano / Kueue 选型对照）、面向 LLM 推理的 **KEDA 队列/显存/TTFT 弹性扩缩** 及真实生产避坑案例，已独立整合为选修专题：**[第 24 章【选修】云原生 AI 算力与异构调度](ch24-ai-workloads-dra-and-scheduling.md)** 与配套无卡可跑手册 **[实验 24（可选·进阶）](../manual/24-ai-dra-optional.md)**。备考 CKA/CKAD 主线时可先掌握本节定位与升级门控红线，需要规划 AI 算力平台时再按需深入。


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

> 🔧 **真实生产排障微案例 1：大促扩容时 2 个副本永久卡死 Pending**
> **现象**：某核心订单服务原有 3 副本，运行在 3 台工作节点上。大促前夕工程师手动扩容到 5 副本，结果 3 个 `Running`，新扩的 2 个始终 `Pending`。
> **排查**：执行 `kubectl describe pod <pending-pod>` 查看 `Events`，发现报错：`0/3 nodes are available: 3 node(s) didn't match pod anti-affinity rules`。
> **根因**：Deployment 配置了硬性反亲和 `podAntiAffinity.requiredDuringSchedulingIgnoredDuringExecution`（`topologyKey: kubernetes.io/hostname`），强制“每台节点最多 1 个副本”。集群只有 3 个节点，第 4、5 个副本永远找不到空节点。
> **修复**：将 `podAntiAffinity` 替换为 **`topologySpreadConstraints`**（`maxSkew: 1`，`whenUnsatisfiable: ScheduleAnyway`）或将节点维度改为 `preferred` 软反亲和、可用区维度保持均衡；同时在压测前确保总节点容量充足。


> 🔧 **真实生产排障微案例 2：夜间节点维护 `kubectl drain` 无限卡死重试**
> **现象**：SRE 升级 `worker-02` 内核时执行 `kubectl drain worker-02 --ignore-daemonsets`，终端持续刷屏 `evicting pod "payment-api-xxx"... error when evicting pods: Cannot evict pod as it would violate the pod's disruption budget`，持续 10 分钟无法完成。
> **排查**：执行 `kubectl get pdb -A` 发现 `payment-pdb` 的 `MIN AVAILABLE=2`、`ALLOWED DISRUPTIONS=0`；再查 `kubectl get pods -l app=payment-api` 发现 3 个副本中有 1 个昨晚就处于 `ImagePullBackOff` 未就绪状态，健康副本只剩 2 个。
> **根因**：PDB 为防止可用数跌破 `minAvailable: 2`，直接阻止了任何主动驱逐。
> **修复**：**严禁图省事直接 `--disable-eviction` 强杀**！先修复那个 `ImagePullBackOff` 的故障副本，让健康副本恢复到 `3/3`（此时 `ALLOWED DISRUPTIONS` 自动恢复为 `1`），`drain` 随即平滑完成。


---

## 6.8 实验演练指引

本章机制对应 [实验 06“集群资源调度”](../manual/06-resource-scheduling.md)（共 9 个 Lab：7 必做 / 2 推荐）：

- **Lab 1 labels 和 `nodeSelector`**：给节点打标签 + `nodeSelector` 定向调度
- **Lab 2 亲和性**：`nodeAffinity`（`matchExpressions`）+ `podAntiAffinity` 跨节点打散副本
- **Lab 3 taint 和 tolerations**：节点打污点 + Pod 加容忍，亲手验证“排斥力与通行证”
- **Lab 4 `drain` 和 `uncordon`**：节点安全排空与恢复维护流程
- **Lab 5 PDB**：创建 `PodDisruptionBudget`，实测观察 `drain` 被 PDB 保护拦截
- **Lab 6 使控制面承载工作负载**：移除 `control-plane` 内置污点观察业务落点
- **Lab 7 部署在控制面节点上的 DaemonSet**：显式容忍控制面污点后 DaemonSet 上控制面运行
- **Lab 8 Pod 拓扑分布约束（推荐）**：`topologySpreadConstraints` 跨节点均衡打散（`maxSkew`）
- **Lab 9 Pod 亲和聚合（推荐）**：`podAffinity` 让计算 Pod 与缓存 Pod 同节点部署

> 教学建议：建议按顺序推进，Lab 1–2/8–9 理解“Pod 主动挑与均匀分布”，Lab 3/6/7 理解“节点主动拒”，Lab 4–5 理解“维护与运行期保护”。如需 AI/GPU 异构调度演练，可另行选修 [实验 24（可选·进阶）](../manual/24-ai-dra-optional.md)。

---

## 本章小结

- **调度框架两阶段**：`kube-scheduler` 依次执行 Filter（硬条件一票否决，无解则进 `PostFilter` 抢占）→ Score（软偏好加权择优）→ Reserve/Bind（回写 `spec.nodeName`），`kubelet` 自行 Watch 拉起容器；`Descheduler` 负责运行期再平衡。
- **节点选择**：`nodeSelector`（简单等值）→ `nodeAffinity`（表达式 `In/NotIn/Exists/DoesNotExist/Gt/Lt` + 软硬约束）；生产禁用硬编码 `nodeName`。
- **Pod 位置关系与拓扑分布**：`podAffinity`/`podAntiAffinity` 控制聚合与绝对互斥；`topologySpreadConstraints`（`maxSkew`）是跨可用区与跨节点均匀打散的现代首选。
- **污点与容忍**：节点主动排斥（`NoSchedule` / `PreferNoSchedule` / `NoExecute` + `tolerationSeconds`）；生产专用节点常采用“污点 + 亲和”正交组合；DaemonSet 自动容忍故障污点，但不自动容忍控制面污点。
- **维护与 PDB**：遵循 `cordon` → `drain` → `uncordon`；PDB 只保护**自愿中断**的可用副本数（`ALLOWED = 当前健康数 - minAvailable`），`minAvailable` 与 `maxUnavailable` 二选一。
- **异构硬件延伸概览**：**DRA（`resource.k8s.io/v1`）** 取代整数计数型 Device Plugin，v1.38 实现可分区设备、可消耗容量与绑定条件三项 GA（升级须清理旧门控）；完整原理、Gang Scheduling 与 KEDA 推理扩缩见选修专题 [第 24 章](ch24-ai-workloads-dra-and-scheduling.md)。

**衔接下一章**：第 7 章《自动扩缩与资源治理》深入调度器资源过滤背后的核心数据模型——从 `metrics-server`、HPA v2、**In-Place Pod 原地垂直扩缩与 Pod-level resources（v1.38 GA）**，到 `LimitRange` / `ResourceQuota` 与多租户四层隔离。

## 思考题

1. 调度器过滤阶段和打分阶段各回答什么问题？举一个“过滤通过但打分靠后”的例子。

    > ✅ **查看参考答案**
    > 过滤阶段（Filter）回答“哪些节点不合格”：逐节点检查资源是否满足 `requests`、`nodeSelector`/`nodeAffinity`、污点容忍、端口冲突等硬条件，不满足直接排除（一票否决）；打分阶段（Score）回答“候选里选谁最优”：对候选节点按资源均衡、Pod 分散、节点亲和偏好、镜像本地性等策略加权打分，最高分胜出（择优录取，见 §6.1.2）。例子：`node2` 与 `node3` 都满足资源与亲和条件（过滤通过），但 `node2` 上已有多个同应用副本且剩余资源偏低，而 `node3` 空闲，Pod 分散度与资源均衡打分使 `node2` 靠后、`node3` 胜出。


2. `nodeSelector` 与 `nodeAffinity` 的本质区别是什么？什么场景必须用亲和？

    > ✅ **查看参考答案**
    > `nodeSelector` 只能做等值匹配（`=`），不能表达“或”、“非”或软性偏好；`nodeAffinity` 是升级版，支持 `matchExpressions` 表达式（`In`/`NotIn`/`Exists`/`DoesNotExist`/`Gt`/`Lt`）与软硬约束（`requiredDuringScheduling` 硬性、`preferredDuringScheduling` 软性，见 §6.2.2/§6.2.3）。需要“或/非/存在性/软偏好”的场景必须用亲和，例如“SSD 或 NVMe 节点都行”、“排除竞价实例节点”、“最好在 `az-a`，没有也无妨”。


3. 5 个副本配 `podAntiAffinity(required, hostname)` 在 3 节点集群会发生什么？为什么？应如何改进？

    > ✅ **查看参考答案**
    > 只有 3 个副本能调度成功，另外 2 个会一直 `Pending`（§6.3.3）。因为 `required` 反亲和是硬约束：以 `kubernetes.io/hostname` 为拓扑域，每个节点最多只能放 1 个该应用副本，3 个节点只有 3 个拓扑域，副本数（5）超过拓扑域数（3）时过滤阶段无可用节点。改进方法是改用 `topologySpreadConstraints`（`maxSkew: 1`）或软性 `preferred` 反亲和，让副本在节点间尽量均匀分布而不阻断扩容。


4. `taint` 的 `NoExecute` 与 `NoSchedule` 有什么区别？容忍里 `tolerationSeconds: 60` 是什么意思？

    > ✅ **查看参考答案**
    > `NoSchedule` 只拒绝新 Pod 的调度，已在跑的 Pod 不受影响；`NoExecute` 除了不调度新 Pod，还会**驱逐已在跑的**且没有相应容忍的 Pod（节点故障/隔离的强手段，见 §6.4.2）。`tolerationSeconds: 60` 表示“容忍停留 60 秒”：带该容忍的 Pod 在节点打上对应 `NoExecute` 污点后，可继续停留 60 秒才被驱逐，常用于让故障节点上的业务完成收尾或避免短暂网络抖动引起误迁移。


5. 为什么 DaemonSet 的 Pod 能跑到带 `control-plane` 污点的控制面节点上？

    > ✅ **查看参考答案**
    > DaemonSet 的 Pod 会由 DaemonSet 控制器自动注入对节点故障类污点（`not-ready`/`unreachable`/`disk-pressure` 等）的容忍，保证节点异常时守护组件不被驱逐；但 **`control-plane` 污点不会被自动容忍**。`calico-node` 等 DaemonSet 能上控制面节点，是因为它的清单里**显式写了针对 `node-role.kubernetes.io/control-plane` 的 `tolerations`**（§6.4.3）。


6. PDB 能防止节点宕机导致的业务中断吗？为什么？（提示：自愿 vs 非自愿中断）

    > ✅ **查看参考答案**
    > 不能。PDB 只约束**主动（自愿）中断**，即 `drain`、自动缩容、Descheduler 等通过 Eviction API 发起的驱逐，限制“同时最多干掉几个副本”；节点断电宕机、Pod 崩溃或 OOM 属于**非自愿中断**，不在 PDB 管辖范围内（§6.5.2）。防止宕机中断要靠多副本 + 跨可用区/跨节点分散 + 健康探针，PDB 保障的是计划内维护期间的业务连续性。


7. 设计一个“GPU 推理服务”的落点方案：要 GPU 节点、副本分散、节点维护时业务无损——需要哪几层配置？

    > ✅ **查看参考答案**
    > 按三层设计（§6.7.1）：① **落点约束**：`nodeAffinity(required, gpu-generation=hopper)` 确保只去 GPU 节点，配合 GPU 节点污点 `dedicated=gpu:NoSchedule` + Pod 对应 `tolerations`，防普通任务挤占（若为多租户切卡场景则升级为 DRA `ResourceClaimTemplate`）；② **副本分散**：`topologySpreadConstraints`（跨 `zone` 和 `hostname` `maxSkew: 1`）或 `podAntiAffinity` 让副本分散（硬反亲和时副本数 ≤ 节点数）；③ **运行期保护**：配置 `PodDisruptionBudget`（如 `minAvailable: 2`）+ `readinessProbe` + `preStop`/优雅终止，使节点 `drain` 时逐副本无损迁移。


8. 与传统 Device Plugin 相比，DRA（`resource.k8s.io/v1`）解决了什么核心问题？升级至 Kubernetes v1.38 时需特别留意哪项历史配置？

    > ✅ **查看参考答案**
    > 传统 Device Plugin 只上报整数计数（如 `nvidia.com/gpu: 4`），难以切分单卡、无法感知显存/NVLink/NUMA 等拓扑属性，也易在动态初始化期产生竞态。DRA 通过结构化设备能力上报与声明式申领，在 v1.38 实现可分区设备、可消耗容量与绑定条件三项 GA，成为现代 AI 异构调度底座（完整架构见选修第 24 章）。升级到 v1.38 时，务必先清理 `kubelet` 等组件配置中残留的 `featureGates: { DynamicResourceAllocation: true }` 等已移除门控，否则组件会拒绝启动（§6.6）。


> 🎯 **CKA 考点标注（域 2：工作负载与调度 · 权重 15%）**
>
> - **必考命令**：`kubectl label node`、`kubectl taint nodes`、`kubectl cordon` / `drain` / `uncordon`、`kubectl get pdb`
> - **必考机制**：两阶段调度（Filter + Score）、`nodeAffinity`（`required`/`preferred` + `matchExpressions`）、`podAntiAffinity` + `topologyKey`、`topologySpreadConstraints`（`maxSkew`）、污点三种 `effect`、PDB 计算（`minAvailable` / `maxUnavailable`）
> - **高频场景题**：给定需求（专用节点 / 跨可用区打散 / 安全维护窗口）→ 组合配置亲和性 + 污点容忍 + PDB
> - **排障联动（域 5，30%）**：`FailedScheduling`（`describe pod` 看 Events）、`drain` 被 PDB 拦截（`ALLOWED DISRUPTIONS=0`）


---

# 第 7 章 自动扩缩与资源治理

> **版本基线**：Kubernetes v1.38（GA）· 原地扩缩 &amp; Pod 级资源 ｜ **认证标签**：Core · CKA · CKAD ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 4 章 · 第 6 章 ｜ **配套实验**：实验 07 自动扩缩与资源治理 ｜ **考核域覆盖**：CKA 域 2（15%）· 域 5（30%） / CKAD 域 4（25%）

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

> ⚠️ **关键细节：`Utilization` 的分母是 `requests`！**
> 计算 `Utilization` 百分比时，公式为 **`实际用量 / Pod requests`**，绝不是节点总容量或容器 `limits`！因此：**① Pod 如果没配 `requests`，CPU 利用率指标直接不可用；② `requests` 写得过大，HPA 永远不扩容；`requests` 写得过小，HPA 会疯狂扩容**。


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

> ⚠️ **避坑：HPA 与 VPA 不要同管 CPU/内存**
> 如果同一个 Deployment 同时把 CPU 交给 HPA 和 VPA，两者会互相干扰产生震荡（例如 VPA 调高了 CPU `requests` → 利用率百分比骤降 → HPA 误判负载低而疯狂缩容）。**黄金组合**：VPA 设为 `updateMode: Off` 用于离线调优建议，或仅用 VPA 管理内存/自定义建议、HPA 管 CPU/QPS 水平扩缩。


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

> 🔧 **真实生产排障微案例 1：大流量来袭，HPA 却始终显示 `<unknown>/60%`**
> **现象**：活动页面 QPS 暴涨，Pod CPU 已经跑满，但 `kubectl get hpa` 输出长期停留在 `TARGETS: <unknown>/60%`、`REPLICAS: 2` 纹丝不动。
> **排查**：执行 `kubectl describe hpa web-hpa` 查看 `Conditions` 与 `Events`，常见两条原因之一：① `failed to get cpu utilization: missing request for cpu`；② `unable to get metrics for resource cpu: no metrics returned from resource metrics API`。
> **修复**：前者补齐容器 `resources.requests.cpu`（或配置命名空间 `LimitRange` 的 `defaultRequest`）；后者排查 `metrics-server` Pod 状态与 `kubectl top nodes` 是否正常连通 `kubelet`。


> 🔧 **真实生产排障微案例 2：发版滚动更新中途卡死，报 `exceeded quota`**
> **现象**：`prod` 命名空间平时运行 10 个订单 Pod，配额 `requests.cpu` 恰好设成 `10`，每个 Pod `request=1`。发版更新时旧副本未停、新副本创建失败，ReplicaSet 一直报 `Error creating: pods ... is forbidden: exceeded quota: prod-quota`。
> **根因**：Deployment 默认滚动策略 `maxSurge: 25%` 要求先拉起最多 3 个新 Pod 再停旧 Pod，临时峰值需求飙升至 `13` 核，突破了 `hard: 10` 的配额天花板。
> **修复**：规划 `ResourceQuota` 时必须为滚动更新（`maxSurge`）与节点故障漂移预留**至少 20%–30% 的余量**，或临时将策略调整为 `maxUnavailable: 1, maxSurge: 0`（会略微降低更新期间容量，须谨慎）。


> 🔧 **真实生产排障微案例 3：升级 Kubernetes v1.38 后替换 Pod 被准入拒绝**
> **现象**：集群从 v1.37 升级至 v1.38 当天一切正常，但一周后某次发版滚动更新时，使用 Pod-level `spec.resources` 的服务突然报准入拒绝错误，旧 Pod 仍正常运行但新 Pod 无法创建。
> **根因**：v1.38 正式收紧了 Pod-level 资源的准入校验——该服务的 `initContainer` 中声明了高于 Pod 级 `limits` 的内存上限，此前旧版本未拦截，v1.38 新创建对象时被直接拒绝。
> **修复**：升级前使用验证脚本扫描所有含 `spec.resources` 的工作负载，确保所有 `initContainers` 的 `limits` 均 ≤ Pod 级 `limits`，同时清理 `kubelet` 配置中残留的旧版 `InPlacePodVerticalScaling` 与 `PodLevelResources` 等已移除特性门控。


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

    > ✅ **查看参考答案**
    > 指标链路（`kubelet` → `metrics-server` → `metrics.k8s.io` API）断裂，两者都失去数据来源。`kubectl top node/pod` 会报错 `Metrics API not available`；HPA 控制器也无法读取利用率指标（`TARGETS` 显示 `<unknown>`），无法计算期望副本数，自动扩缩容完全失效（§7.1）。


2. HPA 计算期望副本数时，为什么“当前利用率 / 目标利用率”用乘法？（提示：比例关系）

    > ✅ **查看参考答案**
    > 因为在请求总量恒定的近似假设下，单副本平均利用率与副本数成反比：副本数变为原来的 N 倍，每副本负载降为 1/N。要让平均利用率回到目标值，副本数需乘以“当前利用率 / 目标利用率”的比例因子并向上取整，即 `ceil(当前副本 × 当前利用率 / 目标利用率)`（如 `3 × (90% / 60%) = 4.5 → 5`，§7.2.1）。


3. 为什么缩容稳定窗口默认比扩容长？极端情况下把两个窗口都设 0 会怎样？

    > ✅ **查看参考答案**
    > 因为扩缩容风险极不对称：扩错了最多暂时多花云资源费用，缩错了则可能瞬间压垮剩余副本造成业务中断（雪崩），所以默认 `scaleDown` 稳定窗口为 5 分钟、`scaleUp` 为 0 秒（§7.2.3）。若两者都设为 0，指标在目标值附近轻微波动就会立刻触发反复增减副本（抖动/震荡），叠加指标采集延迟与冷启动时间会导致业务极度不稳定。


4. 某 Pod 没配 `requests`，HPA 的 CPU 利用率指标为什么不可用？

    > ✅ **查看参考答案**
    > 因为 HPA 的 `Utilization` 百分比指标分母是容器声明的 **`requests`**（`实际用量 / requests`），而不是节点总容量或 `limits`。没有 `requests` 就没有分母，无法算出百分比，HPA 会报 `missing request for cpu` 拒绝工作（§7.2.2）。


5. `LimitRange` 与 `ResourceQuota` 的管辖范围分别是什么？`exceeded quota` 和 `Forbidden: maximum cpu` 分别来自哪层？

    > ✅ **查看参考答案**
    > `LimitRange` 管辖命名空间内的**单个对象**（Pod 或 Container 的 `min`/`max` 上下限及 `default`/`defaultRequest` 自动填充）；`ResourceQuota` 管辖命名空间的**累计总量**（所有 Pod 资源之和以及对象数量上限）。`Forbidden: maximum cpu` 来自第二层 **`LimitRange`**，`exceeded quota` 来自第三层 **`ResourceQuota`**（§7.4.2–§7.4.4）。


6. 为什么生产建议给每个命名空间配 `LimitRange` 的 `default` / `defaultRequest`？

    > ✅ **查看参考答案**
    > 因为 `requests` 是调度器过滤、HPA 计算分母与 `ResourceQuota` 统计的共同地基。配置 `LimitRange` 的默认值后，即使业务遗漏填写也能由 Mutating 准入控制器自动补全，彻底杜绝“裸奔 Pod”，同时避免启用了 `ResourceQuota` 的命名空间因 Pod 缺省字段而被直接拒绝创建（§7.4.2、§7.4.4）。


7. 开启 In-Place Pod Vertical Scaling（v1.35 GA）和 Pod-level resources（v1.38 GA）分别解决了什么老痛点？升级 v1.38 时有哪些典型坑？

    > ✅ **查看参考答案**
    > **原地垂直扩缩**解决了调整 CPU/内存必须驱逐重建 Pod 的痛点（对有状态和长连接服务无损生效，需 cgroup v2）；**Pod-level resources** 允许为整个 Pod 设置共享资源池，解决了多 Sidecar 场景下精细切分导致的资源碎片（§7.3.2–§7.3.3）。v1.38 升级典型坑：Init 容器 `limits` 高于 Pod 级 `limits` 会在新创建/滚动更新时被拒绝；此外 `kubelet` 若残留已移除的 `InPlacePodVerticalScaling` 等旧特性门控会启动失败。


8. 面对“Kafka 队列积压时动态扩消费者、无消息时降到 0 省钱”的需求，应选 HPA、VPA 还是 KEDA？为什么？

    > ✅ **查看参考答案**
    > 应选 **KEDA**。因为消息积压量属于外部事件指标，原生 HPA 不直接连接 Kafka 且最小副本数只能为 1；VPA 调整的是单副本规格而非副本数。KEDA 内置 70+ Scaler 直接拉取队列深度并驱动底层 HPA 实现弹性扩缩，且原生支持 **Scale-to-Zero（缩容到 0）**（§7.3.5、§7.3.6）。


> 🎯 **CKA 考点标注（域 2：工作负载与调度 · 域 5：排障）**
>
> - **必考操作**：`kubectl autoscale deployment xxx --cpu=50% --min=2 --max=10`（v1.34+ 新语法，旧 `--cpu-percent` 已弃用）、`kubectl top node/pod`、`kubectl describe hpa/resourcequota/limitrange`
> - **必考机制**：HPA 比例公式与稳定窗口、`LimitRange`（`default`/`defaultRequest`/`min`/`max`/`Forbidden`）、`ResourceQuota`（`hard`/`used`/`exceeded quota`）、In-Place 原地扩缩基本概念
> - **高频场景题**：给定资源配额/默认限制/弹性伸缩需求 → 编写 `LimitRange`、`ResourceQuota`、`HPA v2` 清单
> - **排障联动（域 5，30%）**：`exceeded quota`、`Forbidden: maximum cpu`、HPA `<unknown>` 或副本不动排查


---

# 第 8 章 配置管理：ConfigMap 与 Secret

> **版本基线**：Kubernetes v1.38（GA） ｜ **认证标签**：Core · CKAD · CKS ｜ **建议学时**：4 学时（理论 2h + 实验 2h） ｜ **前置章节**：第 4 章 Pod 与容器 ｜ **配套实验**：实验 08 配置管理：ConfigMap 与 Secret ｜ **考核域覆盖**：CKAD 域 4（25%） / CKS 域 1·4（Secret 安全） / CKA 域 5（30%）

> 本章承接第 4 章“容器怎么传参”，系统讲解**配置与敏感信息的外部化治理**——把环境差异参数和密钥从镜像与 YAML 中彻底剥离出来。重点讲透 ConfigMap 卷挂载热更新底层的 **`..data` 原子符号链接机制**、`subPath` 丧失热更新的根本原因、Secret 的四层安全防线，以及企业级外部密钥方案 **External Secrets Operator（ESO）** 与 **Secrets Store CSI Driver** 的架构选型。

## 学习目标

学完本章，你应该能够：

1. 解释配置外部化的必要性（镜像不可变、多环境复用、敏感信息零泄露三痛点）
2. 掌握 ConfigMap 的创建方式（`data` / `binaryData`）与两种消费模式（卷挂载 vs 环境变量）
3. 深度画清 `kubelet` 卷挂载热更新的 **`..data` 原子符号链接机制**，并解释 **`subPath` 彻底丧失热更新**的底层原因
4. 掌握 `immutable: true` 优化与自动滚动重启工具（Reloader）的适用场景
5. 深刻理解“**base64 是编码，不是加密**”，掌握 Secret 四种核心类型及系统级引用方式（`tls` / `dockerconfigjson`）
6. 设计 Secret 的四层纵深安全防线（Git 零明文、RBAC 最小权限、`etcd` 静态加密、轮换与审计）
7. 对比 **External Secrets Operator（ESO）** 与 **Secrets Store CSI Driver**，能为不同安全等级的集群做出选型
8. 清晰区分 ConfigMap、Secret 与 Downward API 三种注入通道的边界并排查常见配置故障

---

## 8.1 为什么需要“配置外部化”

### 8.1.1 把配置写死在镜像或 YAML 里的三个痛点

如果在 Dockerfile 或 Deployment YAML 中直接硬编码数据库地址、功能开关和密码，会立刻遇到三大工程危机：

1. **破坏镜像不可变原则**：容器镜像一旦构建签名就应当跨环境一致；如果改一行超时时间就要重新打包推送镜像，CI/CD 可信链条彻底断裂。
2. **多环境无法复用**：`dev` / `staging` / `prod` 的数据库连接串、日志级别、限流阈值各不相同，写死配置会导致每个环境被迫维护一份独立镜像。
3. **敏感信息大规模泄露**：明文密码写进 YAML 会永久留在 Git 提交历史里；打进镜像层则会暴露给所有能 `docker pull` 该镜像的人员与流水线节点。

### 8.1.2 十二要素（12-Factor）外部化原则

> 云原生应用设计铁律：**代码/镜像与配置严格分离**——用同一份不可变镜像，通过运行时动态注入不同配置驱动所有环境。

Kubernetes 提供两个同构但安全等级不同的原生对象：

- **ConfigMap**：承载**非敏感配置**（地址、端口、开关、日志级别、完整配置文件）。
- **Secret**：承载**敏感凭据**（数据库密码、API Token、TLS 私钥、镜像仓库凭据）。

---

## 8.2 ConfigMap：非敏感配置与热更新底层机制 ⭐

### 8.2.1 本质、数据结构与创建

ConfigMap 是命名空间级别的键值对仓库，支持明文文本区 `data` 与二进制区 `binaryData`：

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  LOG_LEVEL: info            # 短键值对
  APP_PORT: "8080"           # 注意：所有 value 必须是字符串，数字须加引号
  app.conf: |                # 键 = 文件名，值 = 完整多行配置文件
    server.port=8080
    server.timeout=30
```

常见创建方式：

- 字面量：`kubectl create configmap app-config --from-literal=LOG_LEVEL=info`
- 单文件：`kubectl create configmap app-config --from-file=app.conf`
- 整目录：`kubectl create configmap app-config --from-file=conf.d/`（目录下每个文件名作为一个键）
- 声明式 YAML：`kubectl apply -f app-config.yaml`（生产 GitOps 推荐）

### 8.2.2 消费方式一：卷挂载（键变文件）

把 ConfigMap 作为 Volume 挂载进容器目录，默认每个键变成该目录下的一个同名文件：

```yaml
spec:
  containers:
  - name: app
    image: my-app:1.0
    volumeMounts:
    - name: config-vol
      mountPath: /etc/app      # 挂载目录
      readOnly: true
  volumes:
  - name: config-vol
    configMap:
      name: app-config
      # 可选：通过 items 仅投影指定键并重命名文件
```

```text
/etc/app/
├── LOG_LEVEL     # 内容为 "info"
├── APP_PORT      # 内容为 "8080"
└── app.conf      # 内容为完整配置文本
```

### 8.2.3 消费方式二：环境变量（键变变量）

逐键映射（`configMapKeyRef`）或整包导入（`envFrom`）：

```yaml
spec:
  containers:
  - name: app
    image: my-app:1.0
    env:
    - name: LOG_LEVEL
      valueFrom:
        configMapKeyRef:
          name: app-config
          key: LOG_LEVEL
          optional: false      # 若设为 true，键缺失时 Pod 仍可启动
    envFrom:
    - configMapRef:
        name: app-config       # 批量导入所有键作为环境变量
```

### 8.2.4 两种消费方式对比与选型

| 对比维度 | 卷挂载（Volume） | 环境变量（`env` / `envFrom`） |
| :--- | :--- | :--- |
| 呈现形态 | 键 → 目录内文件 | 键 → 进程环境变量 |
| 适用配置 | 多行配置文件（Nginx/Prometheus/YAML） | 少量键值开关、端口、简单连接串 |
| **热更新能力** | **支持（`subPath` 除外）** | **不支持（必须重启 Pod）** |
| 大小限制 | 适合较大配置文本（仍受 ConfigMap 1MiB 总上限约束） | 不适合超大文本或含特殊字符的键名 |
| 安全暴露面 | 仅对有文件系统权限的进程可见 | 易被调试端点、崩溃转储或日志打印带出 |

```mermaid
flowchart TD
    q{"配置形态与\n更新需求？"}
    q -- "完整配置文件\n或需要运行时热更新" --> v["卷挂载 Volume\n（键变文件，..data 原子切换）"]
    q -- "少量启动参数\n且应用仅读环境变量" --> e["env 注入\n（进程启动快照，变更需重启）"]
    v --> sub{"是否打算使用\nsubPath 挂单文件？"}
    sub -- "是，且需热更新" --> warn["禁止！subPath 会丧失热更新\n改用挂载独立子目录"]
    sub -- "否，或配置永不变" --> ok(["合理使用"])

    style v fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style e fill:#EFF6FF,stroke:#326CE5
    style warn fill:#FEF2F2,stroke:#DC2626
    style ok fill:#ECFDF5,stroke:#059669
```

> 读图要点：**需要热更新就直接排除 `env` 和 `subPath`**。对于无法热更新的场景，可借助自动滚动重启控制器（§8.2.7）弥补。

### 8.2.5 热更新的底层原理：`..data` 原子符号链接机制 ⭐

很多人知道“卷挂载能热更新，但 `env` 不能”，却不知道 **`kubelet` 如何保证多文件更新时不出现“一半新配置、一半旧配置”的撕裂状态**。秘密就在容器挂载目录里的**隐藏时间戳目录与 `..data` 符号链接**：

```text
/etc/app/  （容器内实际看到的挂载目录）
├── ..2026_12_28_04_10_01.123456789/   ← 旧版本目录（存放旧文件）
│   ├── LOG_LEVEL  ("info")
│   └── app.conf   (old)
├── ..2026_12_28_04_15_00.987654321/   ← kubelet 刚拉下来的新版本目录
│   ├── LOG_LEVEL  ("debug")
│   └── app.conf   (new)
├── ..data -> ..2026_12_28_04_15_00.987654321   ← 关键！原子切换的符号链接
├── LOG_LEVEL -> ..data/LOG_LEVEL               ← 真实键名均指向 ..data/<key>
└── app.conf  -> ..data/app.conf
```

```mermaid
sequenceDiagram
    participant User as 管理员
    participant API as kube-apiserver / etcd
    participant Kubelet as 目标节点 kubelet
    participant FS as 容器卷目录 /etc/app
    participant App as 业务进程

    User->>API: 更新 ConfigMap（info → debug）
    Kubelet->>API: 周期同步 / Watch 检测版本变化
    Kubelet->>FS: ① 新建时间戳目录 ..2026_12_28_04_15_00<br/>一次性写入全部新文件
    Kubelet->>FS: ② 创建临时软链 ..data_tmp → 新目录
    Kubelet->>FS: ③ 调用 Linux rename(2) 原子替换<br/>..data → ..data_tmp（零撕裂！）
    Kubelet->>FS: ④ 清理旧时间戳目录
    App->>FS: 重新读取 /etc/app/app.conf<br/>（依赖应用自身监听 inotify 或 SIGHUP 重载）
```

> 读图要点：
>
> 1. **零撕裂原子切换**：因为所有业务文件都软链到 `..data/<key>`，而 Linux 的 `rename(2)` 系统调用是**原子操作**，应用任何时刻读取到的要么全是旧配置、要么全是新配置。
> 2. **存在同步延迟**：热更新并非瞬间完成，最大延迟约等于 `kubelet` 的同步周期（`--sync-frequency`，默认 1 分钟）叠加 ConfigMap 缓存 TTL（默认约 1 分钟），通常需要几十秒到 1–2 分钟生效。
> 3. **应用侧责任**：Kubernetes 只负责把磁盘上的文件内容替换掉；**进程是否重新加载新内容，取决于应用代码本身**（如使用 `fsnotify`/`inotify` 监听或响应 `SIGHUP`）。
> 4. **为什么 `env` 永远不能热更新**：环境变量是 Linux `execve(2)` 启动进程时写入进程地址空间栈帧的只读快照，容器跑起来后外部无法安全改写，只能销毁重建 Pod。

### 8.2.6 `subPath` 挂载丧失热更新的底层原因（经典头号坑）

当你希望只挂载 ConfigMap 中的**某一个文件**而不覆盖宿主机原目录里的其他文件时，常会写出 `subPath`：

```yaml
volumeMounts:
- name: config-vol
  mountPath: /etc/nginx/nginx.conf
  subPath: nginx.conf          # 仅挂单个文件到目标路径
```

**为什么 `subPath` 会彻底丧失热更新？**
底层容器运行时执行 `subPath` 挂载时，会在启动瞬间把当时 **`..data/nginx.conf` 解析后的具体文件 inode（即旧时间戳目录里的文件）做一次性 bind-mount**！之后即使 `kubelet` 把 `..data` 原子切换到了新时间戳目录，容器里 `/etc/nginx/nginx.conf` 的挂载点**依然死死绑在旧 inode 上**——文件内容永远不会更新（哪怕等一天也没用），直到重启 Pod 才会重新解析新文件。

> 🎯 **规避方案**
> 需要热更新的单文件配置，**绝不要用 `subPath`**：
>
> - 方案 A：挂载整个独立子目录（如 `/etc/nginx/conf.d/`），让应用程序加载该目录；
> - 方案 B：若应用必须保留原目录其他文件，使用 `ConfigMap` + `subPath` 但搭配 **Reloader**（§8.2.7）在配置变更时自动滚动重启 Pod。


### 8.2.7 `immutable: true` 优化与自动滚动工具

- **不可变配置（`immutable: true`）**：给稳定不变的 ConfigMap 或 Secret 加上 `immutable: true` 后，API Server 会禁止任何修改（只能删除重建）。**重大收益**：`kubelet` 不再定期向 API Server 轮询 Watch 这些对象的变更，在数千节点的大型集群中能**大幅降低 `kube-apiserver` 的 CPU 与网络压力**（注意：一旦设为 `true` 不可改回 `false`）。
- **Stakater Reloader（生态标配工具）**：在 Deployment 上添加注解 `reloader.stakater.com/auto: "true"` 后，Reloader 会自动 Watch 关联的 ConfigMap/Secret；一旦哈希值改变，立刻触发 Deployment 的**零中断滚动更新**——彻底补齐 `env` 与 `subPath` 无法热更新的短板。

---

## 8.3 Secret：敏感配置与安全防线 ⭐

### 8.3.1 与 ConfigMap 的同构关系

Secret 在 API 结构与消费方式上与 ConfigMap 几乎完全一致，主要差异在于：

- `data` 区的值必须是 **base64 编码字符串**（Kubernetes 也贴心提供了 **`stringData`** 字段，允许你在 YAML 中写明文，提交时由 API Server 自动转为 base64 存进 `data`）。
- `kubectl describe secret` 与 `kubectl get secret` 默认**不直接打印键值明文**（仅显示键名与字节长度）。
- 拥有显式的 `type` 字段以适配不同系统组件（§8.3.3）。
- 挂载为卷时，`kubelet` 使用内存文件系统 **`tmpfs`** 挂载（**不落节点磁盘**），并自动将 base64 还原为明文。

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: mysql-pass
type: Opaque
data:
  password: d29yZHByZXNzMTIz     # "wordpress123" 的 base64 编码
# stringData:                    # 等价明文写法（API Server 接收后自动编码入 data）
#   password: wordpress123
```

### 8.3.2 核心认知：base64 是编码，不是加密！

这是 Kubernetes 新手最危险的误解。base64 只是“任意字节 → 可打印 ASCII 字符”的**可逆编码格式**（便于在 YAML/JSON 中安全承载二进制证书与密钥），**没有任何保密性**！

```bash
# 只要有该 Secret 的 get 权限，1 秒即可还原明文：
kubectl get secret mysql-pass -o jsonpath='{.data.password}' | base64 -d
# 输出：wordpress123
```

> **核心认知**：**Secret 名字叫“秘密”，但默认机制一点都不秘密！** 真正保护敏感信息的是 §8.3.5 的四层安全防线。

### 8.3.3 Secret 的四种核心类型

| `type` 类型 | 典型用途 | 必须包含的键名 | 系统消费方式 |
| :--- | :--- | :--- | :--- |
| `Opaque`（默认） | 通用敏感信息（密码、Token、API Key） | 任意自定义键 | `secret` 卷挂载 / `secretKeyRef` 环境变量 |
| `kubernetes.io/tls` | HTTPS TLS 证书与私钥 | 固定 **`tls.crt`** + **`tls.key`** | `Gateway.spec.listeners[].tls.certificateRefs` / 存量 Ingress `spec.tls[].secretName` |
| `kubernetes.io/dockerconfigjson` | 私有镜像仓库认证凭据 | 固定 **`.dockerconfigjson`** | Pod 的 `spec.imagePullSecrets` |
| `kubernetes.io/service-account-token` | ServiceAccount 令牌（历史长期令牌，v1.24+ 不再默认自动创建） | 自动管理（`token`/`ca.crt`/`namespace`） | 现推荐 Bound ServiceAccount 短期令牌（第 12 章） |

```bash
# 创建 TLS 证书 Secret（供 Gateway API / Ingress HTTPS 终止使用）
kubectl create secret tls my-tls --cert=cert.crt --key=key.key

# 创建私有仓库凭据 Secret（供 Pod.spec.imagePullSecrets 引用）
kubectl create secret docker-registry regcred \
  --docker-server=registry.example.com \
  --docker-username=ci-bot \
  --docker-password=strong-password
```

### 8.3.4 Secret 消费与 `optional` 容错

通用型 Secret（`Opaque`）的消费语法与 ConfigMap 完全对应（卷使用 `secret.secretName`，环境变量使用 `secretKeyRef`）。对于非关键凭据或灰度特性开关，可显式声明 `optional: true`，防止 Secret 暂未同步时阻塞整个 Pod 启动。

### 8.3.5 Secret 的四层纵深安全防线

```mermaid
flowchart LR
    l1["第 1 层：Git 零明文\n严禁提交明文 YAML\n采用外部密钥 / SOPS / Sealed"] --> l2["第 2 层：RBAC 最小权限\n收紧 secrets get/list/watch\n杜绝跨命名空间通配读取"]
    l2 --> l3["第 3 层：etcd 静态加密\nEncryptionConfiguration\naescbc 或 KMS v2 落盘加密"]
    l3 --> l4["第 4 层：运行时与审计\ntmpfs 挂载不落盘\n审计日志 + 定期自动轮换"]

    style l1 fill:#EFF6FF,stroke:#326CE5
    style l2 fill:#E0E7FF,stroke:#4F46E5
    style l3 fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px
    style l4 fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

> 读图要点：**四层防线缺一不可**——① Git 仓库泄露即全盘沦陷；② 宽泛 RBAC（如误授 `get secrets`）会让攻击者绕过加密直接读到明文；③ 未配 `EncryptionConfiguration` 时 `etcd` 快照备份里全是可读的 base64 密码（第 14 章展开加固实操）；④ 优先用 `tmpfs` 卷挂载代替 `env`，防止密码泄露至进程调试界面或日志。

---

## 8.4 外部密钥管理架构：ESO vs Secrets Store CSI Driver ⭐

### 8.4.1 为什么原生 Secret 无法满足企业合规？

在生产环境中，企业通常已有统一的外部密钥保险库（HashiCorp Vault / OpenBao、AWS Secrets Manager、GCP Secret Manager、Azure Key Vault 或阿里云 KMS）。直接把密钥复制进原生 Kubernetes Secret 会产生三大顽疾：**多集群密钥漂移、缺乏集中轮换与细粒度审计、以及明文数据多一份落盘在 `etcd` 中的攻击面**。

目前云原生社区最主流的两套集成方案是 **External Secrets Operator（ESO）** 与 **Secrets Store CSI Driver**。

### 8.4.2 两大方案工作原理对比

```mermaid
flowchart TB
    EXT[("外部密钥库\nVault / AWS SM / GCP SM / Azure KV")]

    subgraph ESO_BOX["方案 A：External Secrets Operator（ESO v3）"]
        ES["ExternalSecret CR\n（external-secrets.io/v1）"] --> CTRL["ESO 控制器\n（定时拉取 & 刷新）"]
        CTRL --> KSEC["原生 K8s Secret\n（写入 etcd，需静态加密）"]
        KSEC --> POD1["Pod\nenv / 卷 / Ingress / 任何控制器"]
    end

    subgraph CSI_BOX["方案 B：Secrets Store CSI Driver"]
        SPC["SecretProviderClass CR"] --> DS["CSI Driver DaemonSet\n（宿主机节点级挂载）"]
        DS --> TMP["Pod 内 tmpfs 内存盘\n（默认不创建 Secret、不落 etcd）"]
        TMP --> POD2["Pod\n以文件形式直接读取"]
    end

    EXT -. "ClusterSecretStore\n统一 API 同步" .-> CTRL
    EXT -. "Pod 启动时\n节点直连拉取" .-> DS

    style EXT fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px
    style ESO_BOX fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style CSI_BOX fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

- **External Secrets Operator（ESO，CNCF 生态主流）**：通过 `SecretStore` / `ClusterSecretStore` 连接外部密钥库，再由 `ExternalSecret`（注：ESO v3.0.0 起已全面采用 `external-secrets.io/v1` 并移除 `v1beta1`）把远程密钥**同步为标准的 Kubernetes Secret**。几乎零改造成本兼容所有现有应用、Gateway/Ingress TLS、Helm Chart 与环境变量注入。
- **Secrets Store CSI Driver**：通过标准的 CSI 存储插件接口（`SecretProviderClass`）在 Pod 启动时由节点 `DaemonSet` 直接向外部保险库拉取密钥，挂载进容器内存盘 `tmpfs`。**核心安全优势**：默认**完全不创建原生 Secret 对象、密钥不经过也不落盘 `etcd`**（虽然也提供可选的 `secretObjects` 同步回写能力，但安全最佳实践建议仅在必须兼容时开启）。

```yaml
# 方案 A 概念示例：External Secrets Operator（ESO v3）
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata:
  name: db-credentials
spec:
  refreshInterval: 1h                    # 自动轮换同步周期
  secretStoreRef:
    name: vault-backend
    kind: ClusterSecretStore
  target:
    name: mysql-pass                     # 自动生成并维护的原生 K8s Secret
    creationPolicy: Owner
  data:
  - secretKey: password
    remoteRef:
      key: prod/mysql
      property: root_password
---
# 方案 B 概念示例：Secrets Store CSI Driver
apiVersion: secrets-store.csi.x-k8s.io/v1
kind: SecretProviderClass
metadata:
  name: vault-db-provider
spec:
  provider: vault                        # 亦可为 aws / azure / gcp
  parameters:
    vaultAddress: "https://vault.internal:8200"
    roleName: "order-api-role"
    objects: |
      - objectName: "db-password"
        secretPath: "secret/data/prod/mysql"
        secretKey: "root_password"
```

> ℹ️ **选型落地小贴士：云原生工作负载身份免密对接**
> 无论采用 ESO 还是 CSI Driver，**都不要再把“访问密钥库的静态 Token”又塞回另一个 K8s Secret 里（鸡生蛋问题）**。生产上应结合云厂商的 Workload Identity / AWS IRSA 或 Vault Kubernetes Auth，让 Pod / 控制器凭短期 ServiceAccount OIDC 令牌直接完成无密码鉴权。


### 8.4.3 外部密钥方案选型对比矩阵

| 对比维度 | External Secrets Operator（ESO） | Secrets Store CSI Driver | Sealed Secrets / SOPS |
| :--- | :--- | :--- | :--- |
| **核心形态** | 同步生成原生 K8s Secret | CSI 卷直挂 `tmpfs` 内存盘 | Git 内保存加密密文，集群内解密 |
| **是否落盘 `etcd`** | 是（必须配 `etcd` 静态加密） | **否**（默认不建 K8s Secret） | 是（解密后仍生成 K8s Secret） |
| **支持 `env` 注入** | 原生支持 | 默认不支持（须开可选同步） | 原生支持 |
| **支持 Gateway/TLS** | 原生支持（生成 `tls` Secret） | 默认不支持 | 原生支持 |
| **模板转换/多源融合** | **极强**（支持复杂模板与跨云） | 较弱 | 弱 |
| **外部库短暂故障容错** | **高**（集群内保留 Secret 缓存，不影响扩容） | 依赖外部连通性（新 Pod 启动可能失败） | 无外部依赖 |
| **适用场景** | **绝大多数云上/多集群生产平台默认首选** | **高合规金融/政企、严禁密钥落 `etcd` 且应用读文件** | **无外部 KMS 的轻量单集群 GitOps 团队** |

> **决策逻辑**：**已有云密钥库且希望兼容所有 K8s 原生用法（`env`/TLS/各种 Operator）→ 选 ESO；严禁密钥写入 `etcd` 且应用能直接读内存文件 → 选 Secrets Store CSI Driver；纯小团队 GitOps 无外部密钥系统 → 选 Sealed Secrets / SOPS**。

---

## 8.5 Downward API：注入“自己是谁”

学习完 ConfigMap 与 Secret 后，需要把它们与第 4 章的 **Downward API** 放在一张图里彻底分清边界：

| 注入来源 | 数据归属 | 典型内容 | 回答的问题 |
| :--- | :--- | :--- | :--- |
| **ConfigMap** | 外部非敏感配置 | 数据库地址、超时阈值、开关、配置文件 | 应用“要什么环境配置” |
| **Secret** | 外部敏感凭据 | 密码、API Token、TLS 证书、仓库凭据 | 应用“凭什么认证授权” |
| **Downward API** | **Pod 自身元数据** | Pod 名、Namespace、Pod IP、节点名、Labels/Annotations、资源配额 | 应用“**我自己是谁**” |

```mermaid
flowchart LR
    cm["ConfigMap\n外部非敏感配置"] --> ch["env 注入 / 卷挂载"]
    sec["Secret\n外部敏感凭据"] --> ch
    dw["Downward API\nfieldRef / resourceFieldRef"] --> ch
    ch --> app["业务容器进程"]

    style cm fill:#EFF6FF,stroke:#326CE5
    style sec fill:#FEF2F2,stroke:#DC2626
    style dw fill:#E0E7FF,stroke:#4F46E5
    style app fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

> 读图要点：**判断标准永远是一句话**——数据是“外部环境给的”（ConfigMap / Secret），还是“天生写在 Pod 自己身份证上的”（Downward API）？

---

## 8.6 生产配置最佳实践与排障微案例

### 8.6.1 生产六条铁律

1. **配置全外部化，代码与模板零硬编码**：镜像和 Deployment 模板不包含任何环境相关的 IP、域名与密码。
2. **敏感与非敏感严格分流**：绝不图省事把数据库密码塞进 ConfigMap。
3. **热更新选目录挂载，拒用 `subPath`**：配置文件走完整目录挂载，配合应用 `inotify` 或 SIGHUP 平滑重载。
4. **稳定配置加 `immutable: true`**：减轻大规模集群控制面 Watch/轮询负担；需要自动触发重启的 `env` 场景配 Reloader。
5. **落实 Secret 四层防线**：Git 零明文 + RBAC 最小权限 + `etcd` 静态加密 + 企业级接入 ESO / CSI Driver。
6. **版本化命名与无损回滚**：对于重大配置变更，可在 ConfigMap 名后带哈希后缀（如 Helm/Kustomize 默认机制），让配置与镜像一起享受回滚能力。

### 8.6.2 真实生产排障微案例

> 🔧 **真实生产排障微案例 1：修改 ConfigMap 半小时，Nginx 仍返回旧路由**
> **现象**：运维修改了 `nginx-config` ConfigMap 新增一条限流规则，等了 30 分钟后 `curl` 验证仍走旧规则，进入容器 `cat /etc/nginx/nginx.conf` 发现内容压根没变。
> **根因**：Deployment 挂载时为了只覆盖主配置文件，使用了 **`subPath: nginx.conf`**，导致容器启动时将挂载点死锁在了旧时间戳目录的 inode 上，完全丧失了 `..data` 原子软链热更新能力；此外即便文件变了，Nginx 也需要 `nginx -s reload`（SIGHUP）才会重载内存配置。
> **修复**：改为将独立配置文件挂载到 `/etc/nginx/conf.d/`（去掉 `subPath`），或在 Deployment 上启用 Reloader 实现变更后自动无损滚动更新。


> 🔧 **真实生产排障微案例 2：Pod 启动卡死在 `CreateContainerConfigError`**
> **现象**：发版后新 Pod 一直停留在 `CreateContainerConfigError`，甚至没有真正拉起容器进程。
> **排查**：`kubectl describe pod <pod名>` 的 Events 报错：`Error: secret "db-cred" not found` 或 `couldn't find key DB_PASS in Secret prod/db-cred`。
> **根因**：ConfigMap 与 Secret 均为**命名空间级资源**——常见错误是把 Secret 建在了 `default` 而 Deployment 在 `prod`，或者键名大小写拼写不一致（如 `db_pass` vs `DB_PASS`）。
> **修复**：在目标 Namespace 创建或补齐对应 Secret/键名后，`kubelet` 会在几秒内自动重试拉起（无需删除重建 Pod）。


> 🔧 **真实生产排障微案例 3：调试接口 `/env` 意外暴露数据库密码**
> **现象**：某服务上线后被安全扫描告警高危漏洞：公网暴露的诊断端点或异常日志直接打印出了明文 `DATABASE_PASSWORD`。
> **根因**：应用通过 `secretKeyRef` 将密码注入进程环境变量，而部分框架或崩溃转储机制会默认输出全部环境变量。
> **修复**：对于高敏感凭据（数据库密码、签名私钥），优先改用 **`tmpfs` 卷挂载（或 Secrets Store CSI Driver）** 以受限权限文件（`defaultMode: 0400`）注入，并彻底下线公网调试端点。


---

## 8.7 实验演练指引

本章机制对应 [实验 08“配置管理：ConfigMap 与 Secret”](../manual/08-configmap-and-secret.md)（5 个 Lab + 2 个补充）：

- **Lab 1 文件型 ConfigMap**：`--from-file` 创建、卷挂载进 MySQL（配置外部化实战）
- **Lab 2 键值对 ConfigMap**：`--from-literal` 创建、观察键变成目录内文件与热更新行为
- **Lab 3 `env` 映射 ConfigMap**：`configMapKeyRef` 注入环境变量并对比更新生效机制
- **Lab 4 Secret 保存敏感信息**：`secretKeyRef` 注入密码，亲手验证“base64 编码 ≠ 加密”
- **Lab 5 文件型 Secret**：整份敏感配置文件封装进 Secret，验证挂载至 `tmpfs` 后自动还原明文
- **补充 1 Secret 特殊类型**：`kubernetes.io/tls` 与 `kubernetes.io/dockerconfigjson` 创建与系统级引用
- **补充 2 Downward API**：`fieldRef` 环境变量注入 + `downwardAPI` 卷投影元数据

> 教学建议：建议亲手在容器内执行 `ls -la /etc/app` 观察 `..data` 符号链接与时间戳目录，一次看懂后终身不会再踩 `subPath` 的坑。

---

## 本章小结

- **配置外部化**：坚持 12-Factor 原则，同一份不可变镜像通过不同命名空间的 ConfigMap / Secret 驱动多环境。
- **ConfigMap 两种通道与热更新原理**：`env` 是进程启动快照，变更必重启；卷挂载通过 `kubelet` **`..data` 原子符号链接 + `rename(2)`** 实现无撕裂热更新（有 1–2 分钟同步延迟，需应用自行重载）；**`subPath` 会锁定旧 inode 彻底丧失热更新**。
- **优化与自动化**：不变配置设为 `immutable: true` 减轻控制面压力；需要重启生效的场景搭配 Stakater Reloader。
- **Secret 本质与安全防线**：**base64 只是编码不是加密**；安全依靠 Git 零明文、RBAC 最小权限、`etcd` 静态加密、`tmpfs` 挂载与定期轮换四层防线；四种类型中 `tls`（固定 `tls.crt`/`tls.key`）和 `dockerconfigjson`（固定 `.dockerconfigjson`）直接由系统组件消费。
- **企业级外部密钥管理**：**ESO** 同步生成原生 Secret 兼容全生态；**Secrets Store CSI Driver** 直挂 `tmpfs` 默认不落盘 `etcd`；无外部密钥库的小团队可用 Sealed Secrets / SOPS。

**衔接下一章**：第 9 章《集群内部网络、Service 与 CoreDNS》正式开启集群流量体系，紧接着第 10 章会将本章创建的 `kubernetes.io/tls` Secret 直接用于 **Gateway API（Envoy Gateway）** 与 **Traefik Ingress** 的 HTTPS TLS 终止；第 12 章 RBAC 与第 14 章 `etcd` 静态加密则会为 Secret 的访问安全落地实操。

## 思考题

1. 为什么“改 `env` 注入的配置”必须重启 Pod，而“改卷挂载的配置”不用？

    > ✅ **查看参考答案**
    > 环境变量是在容器进程启动时通过 `execve(2)` 写入进程地址空间的只读快照，进程运行后外部修改不会传入已运行进程，必须重启 Pod 才能加载新值；而卷挂载由 `kubelet` 定期把最新内容同步进本地目录并通过 `..data` 原子符号链接切换，容器内文件随之更新，应用只需重新读取文件即可热生效（§8.2.5）。


2. 详细说明 `kubelet` 更新 ConfigMap 挂载卷时，为什么要设计 `..data` 符号链接？为什么使用 `subPath` 会彻底丧失热更新？

    > ✅ **查看参考答案**
    > 如果 `kubelet` 逐个覆盖配置文件，应用可能刚好读到“一半新文件、一半旧文件”的撕裂状态。因此 `kubelet` 先把全量新文件写入新时间戳目录，再通过 Linux 原子系统调用 `rename(2)` 一次性切换 `..data` 软链指向新目录，保证多文件切换瞬时原子完成（§8.2.5）。而 `subPath` 启动时会把当时 `..data/<file>` 解析出的具体文件 inode 直接做一次性 bind-mount，后续 `..data` 切换不影响已绑定的旧 inode，因此彻底丧失热更新（§8.2.6）。


3. 执行 `kubectl get secret mysql-pass -o yaml` 能看到密码吗？真正的安全防护靠什么？

    > ✅ **查看参考答案**
    > **能看到**。Secret 的 `data` 值只是 base64 编码，任何具备该 Secret `get` 权限的人都能通过 `base64 -d` 一秒还原明文（§8.3.2）。真正的安全防护依靠四层纵深防御：① Git 零明文（不提交敏感 YAML）；② RBAC 严控 `secrets` 的读取权限；③ 配置 `EncryptionConfiguration` 实现 `etcd` 落盘静态加密；④ `tmpfs` 挂载、审计与定期轮换（§8.3.5）。


4. 私有镜像仓库的凭据用什么 Secret 类型？固定键名是什么？Pod 怎么引用它？

    > ✅ **查看参考答案**
    > 使用 **`kubernetes.io/dockerconfigjson`** 类型，内部固定键名为 **`.dockerconfigjson`**（通常由 `kubectl create secret docker-registry` 自动生成）。Pod 通过 **`spec.imagePullSecrets`** 引用该 Secret（属于系统直接消费特例，不走 `env` 或普通挂载卷，§8.3.3）。


5. 数据库密码、日志级别、Pod 所在节点名，分别应该用 ConfigMap、Secret 还是 Downward API？

    > ✅ **查看参考答案**
    > 数据库密码属于外部敏感凭据 → **Secret**；日志级别属于外部非敏感配置 → **ConfigMap**；Pod 所在节点名属于 Pod 自身元数据 → **Downward API**（`fieldRef: spec.nodeName`）（§8.5）。


6. 为什么 Secret 的值要进行 base64 编码？ConfigMap 为什么不用？

    > ✅ **查看参考答案**
    > Secret 常用于保存二进制证书、私钥或包含不可打印字节的凭据，base64 将任意字节编码为安全的可打印 ASCII 字符，确保在 YAML/JSON 与 API 传输中不损坏数据；挂载到容器后 `kubelet` 自动还原为原始明文。ConfigMap 的 `data` 主要面向纯文本配置（若需存二进制可用 `binaryData` 字段）（§8.2.1、§8.3.1）。


7. 某金融平台要求“敏感密钥绝不能写入 `etcd`”且应用支持从文件读取；另一通用微服务平台大量依赖 `env` 注入和 Gateway TLS Secret。它们应分别选 ESO 还是 Secrets Store CSI Driver？

    > ✅ **查看参考答案**
    > 金融平台应选 **Secrets Store CSI Driver**：它直接由节点 `DaemonSet` 从外部保险库拉取密钥挂载进 Pod 内存盘 `tmpfs`，默认完全不创建 Kubernetes Secret、不落盘 `etcd`。通用微服务平台应选 **External Secrets Operator（ESO）**：它将外部密钥同步为标准 K8s Secret，零改造成本兼容 `env`、Gateway/Ingress `tls` Secret 与现有 Helm 生态，且在外部密钥库短暂抖动时仍保留集群内缓存（§8.4.3）。


> 🎯 **CKA 考点标注（域 1/2 配置管理 · 域 5 排障）**
>
> - **必考操作**：`kubectl create configmap` / `secret`（`--from-literal` / `--from-file`）、`kubectl create secret tls` / `docker-registry`、`kubectl get secret -o jsonpath='{.data.xxx}' | base64 -d`
> - **必考配置**：`configMapKeyRef` / `secretKeyRef`（`env`）、`envFrom`、`configMap` / `secret` 卷挂载、`spec.imagePullSecrets`、`fieldRef`（Downward API）
> - **必考认知**：卷挂载热更新（`..data` 原子切换）vs `env` / `subPath` 需重启、base64 是编码不是加密
> - **排障联动（域 5，30%）**：`CreateContainerConfigError`（`secret "xxx" not found` / 命名空间错 / 键名错）、改了 `env` 或 `subPath` 没重启不生效


---

# 第 9 章 集群内部网络、Service 与 CoreDNS

> **版本基线**：Kubernetes v1.38 · Calico v3.32.4 ｜ **认证标签**：Core · CKA · CKAD ｜ **建议学时**：3 学时（理论 1.5h + 实验 1.5h） ｜ **前置章节**：第 8 章 配置管理 ｜ **配套实验**：实验 09 集群内部网络、Service 与 CoreDNS ｜ **考核域覆盖**：CKA 域 3（20%）· CKAD 域 5（20%）

> 本章聚焦 **Kubernetes 集群内部的东西向网络基石**，是 **CKA（域 3，20%）与 CKAD（域 5，20%）** 的核心必学内容。你将彻底掌握四层网络平面划分与 CNI 选型、Service 与 `EndpointSlice` / `kube-proxy` 的内核态转发原理、四种 Service 类型与 Headless Service，以及 CoreDNS 服务发现与 `ndots:5` 调优要点；在此基础上，第 10 章将进一步展开南北向流量治理（Gateway API & Ingress TLS）与 `NetworkPolicy` 微隔离。

## 学习目标

学完本章，你应该能够：

1. 准确画出集群的四层网络模型（节点 / Pod / Service / 集群外部）并说明各层网段与 CNI 选型依据
2. 解释 Service 的底层机制：`EndpointSlice` 动态维护后端 + `kube-proxy` 同步内核转发规则（对比 `iptables` / `IPVS` / `nftables`）
3. 对比 Service 四种类型与 Headless Service，并能根据业务场景与源 IP 保留需求做出合理选型
4. 掌握 CoreDNS 的集群内/跨命名空间解析规则、`ndots:5` 放大效应与 DNS 排障方法

---

## 9.1 网络全景：四层模型与 CNI 选型

### 9.1.1 四个网络层次

Kubernetes 集群中同时存在四个职责分明、网段互不重叠的网络平面（第 3 章已规划网段）：

```text
① 节点网络（物理/内网）   192.168.0.0/24   宿主机真实网卡 IP，节点之间直接互通
② Pod 网络（虚拟扁平）    10.244.0.0/16    每个 Pod 独占一个 IP（由 CNI 插件分配）
③ Service 网络（虚拟）    10.96.0.0/12     Service 固定虚拟 IP（ClusterIP，仅存在于内核规则中）
④ 集群外访问（南北向）     域名 / 公网 LB → Gateway API（Envoy Gateway）或 NodePort（详见第 10 章）
```

> **IPv4 / IPv6 双栈说明**：现代 Kubernetes 原生支持双栈（Dual-Stack）集群，节点与 Pod 可同时持有 IPv4 与 IPv6 地址，Service 通过 `spec.ipFamilyPolicy`（如 `PreferDualStack` / `RequireDualStack`）与 `spec.ipFamilies` 控制协议栈暴露。默认教学与多数企业内网仍以 IPv4 单栈为主。

**Kubernetes Pod 网络的三条基本公理**：

1. **所有 Pod 拥有独立 IP**（属于 Pod 的 `pause` 沙箱网络命名空间）
2. **所有 Pod 无需 NAT 即可直接互通**（无论是否在同一个节点）
3. **节点与本机/跨机 Pod 可直接通信**（Pod 看到的自身 IP 与其他节点看到的完全一致）

这三条公理由 **CNI（Container Network Interface）** 网络插件在集群初始化后落地。没有安装 CNI，节点会持续处于 `NotReady`，Pod 也无法获得 IP。

### 9.1.2 主流 CNI 插件选型对比

| CNI 插件 | 底层数据面 | NetworkPolicy | 性能与扩展能力 | 典型适用场景 |
| :--- | :--- | :---: | :--- | :--- |
| **Calico（本课程 v3.32.4）** | BGP 三层路由 / IPIP / VXLAN / 可选 eBPF | 原生完整支持（含全局策略） | 性能优异、运维文档成熟、排障直观 | 生产通用首选（自建/混合云） |
| **Cilium** | 纯 **eBPF** 内核态编程 | L3/L4 + L7 应用层策略 | 极高性能，可完全替代 `kube-proxy`、内置 Hubble 可观测性与 Gateway API | 大规模集群、高安全、零信任与可观测性一体化 |
| **Flannel** | VXLAN 叠加网络 | **不支持** | 架构极简、开箱即用 | 个人学习、轻量测试集群 |

**本课程选择 Calico v3.32.4 的理由**：① 原生支持标准 `NetworkPolicy`，直接满足 CKA/CKS 与生产隔离教学；② BGP/VXLAN 模式网络路径清晰，学员可用 `ip route` / `tcpdump` 直观验证原理；③ 社区生态稳定且镜像易于同步。

> **决策逻辑**：**轻量测试选 Flannel；通用生产与稳健运维选 Calico；超大规模性能极致/需要 eBPF L7 观测与替代 `kube-proxy` 选 Cilium**。

---

## 9.2 Service：稳定入口与四层负载均衡 ⭐

### 9.2.1 为什么需要 Service

Pod 是短暂的——滚动更新、节点故障、HPA 扩缩都会导致 Pod 被销毁并获得全新 IP。**Service** 为一组动态变化的 Pod 提供一个**固定不变的虚拟 IP（ClusterIP）+ 稳定 DNS 名称**，把调用方与后端 Pod 的生命周期彻底解耦。

### 9.2.2 底层机制：EndpointSlice + kube-proxy

Service 的四层负载均衡由控制面与数据面两个部件异步协作完成：

1. **EndpointSlice 控制器（“谁在提供服务”）**：持续 Watch Service 的 `selector` 与集群内 Pod 状态，只把**标签匹配且 `Readiness` 探针就绪**的 Pod `IP:Port` 写入 `EndpointSlice` 对象（K8s v1.21+ 已全面替代旧版单一 `Endpoints` 对象，通过分片大幅降低大规模 Service 的广播开销）。
2. **`kube-proxy`（“流量怎么转发”）**：在每个节点上 Watch `Service` 和 `EndpointSlice` 变化，将转发规则实时写入节点 Linux 内核。

```mermaid
flowchart LR
    app["业务 Pod 发起请求\nhttp://web-svc:80\n（DNS → 10.96.0.10）"] --> kernel["节点 Linux 内核\n（iptables / IPVS / nftables 规则）"]
    kernel -->|"规则匹配 ClusterIP:80\n选定一个 Ready 后端"| dnat["DNAT 改写目标 IP\n→ 10.244.2.8:80"]
    dnat --> pod["目标后端 Pod"]

    kp["kube-proxy 进程\n（仅负责同步规则）"] -. "Watch API Server\n提前写入内核规则" .-> kernel

    style app fill:#FFF3E0,stroke:#E08A3C
    style kernel fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style dnat fill:#E8F4FD,stroke:#4A90D9
    style pod fill:#E8F8E8,stroke:#5BA85B
    style kp fill:#F5F5F5,stroke:#666666
```

> 读图要点：**业务数据包全程在 Linux 内核态完成 DNAT 转发，完全不经过用户态的 `kube-proxy` 进程！** `kube-proxy` 只是“规则同步器”。

**`kube-proxy` 三种内核后端对比（K8s v1.38 演进全景）**：

| 模式 | 底层数据结构 | 查表复杂度 | 负载均衡算法 | 状态与适用场景 |
| :--- | :--- | :---: | :--- | :--- |
| **iptables** | 顺序规则链表 | `O(n)` | 概率随机分发 | 经典默认，小规模集群（<1,000 Service）够用 |
| **IPVS** | 内核 LVS 哈希表 | `O(1)` | 支持 `rr` / `lc` / `sh` 等多种算法 | 大规模生产集群成熟方案（上游计划在 v1.40 移除） |
| **nftables（v1.33+ GA）** | Linux 新一代内核规则引擎 | 集合映射近似 `O(1)` | 高效规则集 + 无全量重写开销 | **新一代官方推荐默认方向**，全面接替 iptables 与 IPVS |

> **决策逻辑**：**中小规模集群沿用默认或切换 `nftables`；新建大规模生产集群优先选择 `nftables`（规避 IPVS 长期弃用风险）；若 CNI 已采用 Cilium，可直接开启 `kube-proxy replacement` 由 eBPF 接管**。

> 💡 **核心认知（高频排障点）**
> Service 访问不通时，第一步检查 `kubectl get endpointslice -l kubernetes.io/service-name=<svc名>`（或 `kubectl get ep <svc名>`）：**如果后端 IP 列表为空，90% 是 Service 的 `selector` 标签写错，或后端 Pod 的 `readinessProbe` 未通过！**


### 9.2.3 Service 的四种类型与流量路径

| 类型 | 作用域 | 核心机制 | 适用场景 |
| :--- | :---: | :--- | :--- |
| **ClusterIP（默认）** | 集群内部 | 分配集群内虚拟 IP（`10.96.x.x`），仅集群内可达 | 集群内部微服务互访（默认首选） |
| **NodePort** | 集群外部 | 在 ClusterIP 基础上，于**所有节点**开放同一端口（`30000–32767`）转发至后端 | 开发测试、裸机集群接入外部硬件 LB |
| **LoadBalancer** | 集群外部 | 自动调用云厂商 API 创建公网/内网 LB，后端指向各节点 NodePort | 公有云生产四层服务或 Gateway 入口暴露 |
| **ExternalName** | 集群外部别名 | 返回 DNS `CNAME` 指向外部域名（无 ClusterIP、不做流量代理） | 统一封装集群外云数据库或第三方域名 |

```text
NodePort 流量链：    外部客户端 → 任意节点 IP:30080 → 内核 kube-proxy 规则 → 目标 Pod IP:80
LoadBalancer 流量链：外部客户端 → 云厂商 LB 公网 IP → 节点 IP:NodePort → 内核规则 → 目标 Pod IP:80
```

> **提示**：当客户端访问 NodePort 时，即便目标 Pod 不在当前接收流量的节点上，该节点内核仍会跨节点转发给目标 Pod（多一跳网络开销且发生 SNAT）；若需保留客户端真实源 IP 并避免跨节点转发，可设置 `externalTrafficPolicy: Local`（仅路由至本机就绪 Pod，注意可能导致未部署目标 Pod 的节点不响应）。

### 9.2.4 Headless Service（无头服务）

将 `spec.clusterIP: None` 设为 `None` 即创建 **Headless Service**——Kubernetes 不分配虚拟 IP，也无需 `kube-proxy` 写转发规则，**CoreDNS 直接返回所有健康后端 Pod 的 A 记录 IP 列表**：

```text
普通 Service：DNS 查询 web-svc → 返回 1 个固定虚拟 IP（10.96.12.8） → 由内核转发负载均衡
Headless：   DNS 查询 web-svc → 返回 N 个后端 Pod IP（10.244.x.1, .2, .3）→ 调用方自行挑选节点
```

**两大核心用途**：

1. **配合 StatefulSet（第 5 章）**：为有状态集群（如 MySQL 主从、Kafka Broker）的每个 Pod 生成永久稳定的独立 DNS 域名：`web-0.web-svc.<ns>.svc.cluster.local`。
2. **客户端自控负载均衡**：如 gRPC 长连接或数据库驱动需要感知全部后端实例并自行维护连接池。

### 9.2.5 多端口 Service 与端口命名

当后端 Pod 同时提供多个端口（如 HTTP 8080 与 Prometheus 指标 9090）时，Service 必须在 `spec.ports` 中为**每个端口显式指定 `name`**（否则 API Server 拒绝创建）：

```yaml
apiVersion: v1
kind: Service
metadata:
  name: order-api-svc
spec:
  selector:
    app: order-api
  ports:
  - name: http            # 多端口时 name 为必填项
    port: 80              # Service 暴露端口
    targetPort: http-web  # 可直接引用容器 ports[].name，解耦端口号变更
  - name: metrics
    port: 9090
    targetPort: 9090
```

---

## 9.3 集群 DNS（CoreDNS）与服务发现

### 9.3.1 CoreDNS 工作机制

每个 Pod 启动时，`kubelet` 会自动将其 `/etc/resolv.conf` 的 `nameserver` 指向 `kube-system` 中 CoreDNS 的 Service IP（通常为 `10.96.0.10`），并写入默认 `search` 搜索域：

```text
nameserver 10.96.0.10
search default.svc.cluster.local svc.cluster.local cluster.local
options ndots:5
```

### 9.3.2 域名解析层级与命名空间作用域

| 写法 | 解析范围 | 示例 |
| :--- | :--- | :--- |
| `<svc名>` | **仅当前命名空间** | `mysql`（同 ns 下自动补全 `default.svc.cluster.local`） |
| `<svc名>.<命名空间>` | 跨命名空间简写 | `mysql.prod` |
| `<svc名>.<命名空间>.svc` | 跨命名空间推荐写法 | `mysql.prod.svc` |
| `<svc名>.<命名空间>.svc.cluster.local` | 完整 FQDN（少走 search 链） | `mysql.prod.svc.cluster.local` |

> ⚠️ **生产避坑：命名空间作用域 & `ndots:5` 放大效应**
>
> 1. **跨命名空间陷阱**：在 `app` 命名空间的 Pod 里只写 `mysql`，CoreDNS 只会查 `mysql.app.svc.cluster.local`；访问 `db` 命名空间的数据库**必须写 `mysql.db.svc`**！
> 2. **外部域名解析延迟**：因默认 `ndots:5`，访问 `api.github.com`（仅 2 个点 < 5）会先按 `search` 列表试探 3 次集群内部域名再查外网；高并发调用外部 API 时，可在域名末尾加点（`api.github.com.`）、按需在 Pod `dnsConfig` 中调低 `ndots`，或部署 **NodeLocal DNSCache** 优化延迟。


> ℹ️ **排障关联**
> 在测试 Pod 内执行 `nslookup <svc>.<ns>.svc`；若超时先查 `kubectl get pods -n kube-system -l k8s-app=kube-dns` 确认 CoreDNS 运行正常，再查是否被 `NetworkPolicy` Egress 策略误拦了 `53/UDP`（第 10 章 §10.3）。


---

## 9.4 实验演练指引

本章配套 [实验 09 集群内部网络、Service 与 CoreDNS](../manual/09-service-and-dns.md)（4 个 Lab：4 必做 / 0 推荐）：

- **Lab 1（必做）**：创建 3 副本 `katacoda` Deployment，直连 Pod IP 体会 Pod IP 临时性
- **Lab 2（必做）**：创建 `ClusterIP` Service，检查 `EndpointSlice` 并验证固定虚拟 IP 四层负载均衡
- **Lab 3（必做）**：创建 `NodePort` Service，练习通过节点端口从外部访问并固定端口为 `30080`
- **Lab 4（必做）**：创建 Headless Service（`clusterIP: None`），使用 `nslookup` 对比普通 Service 与无头服务的 CoreDNS 解析差异

---

## 本章小结

- **四层网络与 CNI**：节点/Pod/Service/外部四网段互不重叠；Calico 提供成熟 BGP/VXLAN 与标准 `NetworkPolicy`，Cilium 以 eBPF 引领超大规模与可观测融合。
- **Service 底层原理**：`EndpointSlice` 追踪 Ready Pod + `kube-proxy` 把规则同步进 Linux 内核（`iptables` / `IPVS` / `nftables`），业务流量全程在内核态完成 DNAT，不经过 `kube-proxy` 进程；`externalTrafficPolicy: Local` 可避免跨节点转发并保留客户端真实源 IP。
- **Service 四种类型与 Headless**：`ClusterIP` 用于内部互访，`NodePort`/`LoadBalancer` 用于外部接入，`ExternalName` 返回外部 `CNAME` 别名；Headless Service（`clusterIP: None`）返回全部健康 Pod IP 列表，是 StatefulSet 稳定 DNS 的基石。
- **CoreDNS**：同命名空间可简写服务名，跨命名空间须写 `<svc>.<ns>.svc`；留意 `ndots:5` 对外网域名查询造成的额外解析开销。

**衔接下一章**：[第 10 章 南北向流量（Gateway API & Ingress TLS）与 NetworkPolicy](ch10-gateway-ingress-and-networkpolicy.md) 将继续打通集群边界七层流量路由（Envoy Gateway 与 Traefik Ingress TLS）及基于 `NetworkPolicy` 的东西向微隔离。

## 思考题

1. 业务流量真的经过 `kube-proxy` 进程吗？`iptables`、`IPVS` 和 `nftables` 三种模式的本质差异是什么？

    > ✅ **查看参考答案**
    > **完全不经过 `kube-proxy` 进程**。`kube-proxy` 只是规则同步器，负责监听 API Server 的 `Service` / `EndpointSlice` 变更并把规则写入 Linux 内核；真实流量在内核态直接完成 DNAT 转发（§9.2.2）。三种后端的差异：`iptables` 是顺序链表（`O(n)`），服务多了匹配慢且随机分发；`IPVS` 基于 LVS 哈希表（`O(1)`），支持多种调度算法（上游计划在 v1.40 移除）；`nftables`（K8s v1.33+ GA）是新一代 Linux 内核规则引擎，兼顾高性能与增量更新，是官方推荐的新一代默认方向。


2. Headless Service 的 DNS 查询返回什么？为什么 StatefulSet 必须依赖 Headless Service？

    > ✅ **查看参考答案**
    > Headless Service（`clusterIP: None`）不分配虚拟 IP，CoreDNS 直接返回所有健康后端 Pod 的 IP 列表（A 记录），由客户端自行选择连接（§9.2.4）。StatefulSet 需要它是因为有状态集群（如主从数据库、分布式协调节点）要求每个副本拥有固定可寻址的独立域名（如 `mysql-0.mysql-hl.prod.svc`），只有绑定 Headless Service 时控制面才会为每个有序 Pod 自动注册该 DNS 记录。


3. 跨命名空间访问 `prod` 里的 `mysql` Service，DNS 名称应该怎么写？只写 `mysql` 会发生什么？

    > ✅ **查看参考答案**
    > 应写为 `mysql.prod.svc`（或完整 FQDN `mysql.prod.svc.cluster.local`，简写 `mysql.prod` 也可）（§9.3.2）。因为集群 DNS 解析具有命名空间作用域，在 `app` 命名空间只写 `mysql` 时，CoreDNS 按 `search` 域只会查找 `mysql.app.svc.cluster.local`，找不到 `prod` 里的服务而直接返回 `NXDOMAIN`。


4. 某 Service 创建后访问一直超时，而直连 Pod IP 正常；同时一个 `NodePort` 服务希望后端看到客户端真实源 IP，分别应该怎么做？

    > ✅ **查看参考答案**
    > 第一步执行 `kubectl get endpointslice -l kubernetes.io/service-name=<svc名>` 检查后端列表：若为空，通常是 `spec.selector` 标签写错或后端 Pod 的 `readinessProbe` 未通过（§9.2.2）。若要让 `NodePort` / `LoadBalancer` 后端看到客户端真实源 IP 并避免跨节点转发，在 Service 中设置 `spec.externalTrafficPolicy: Local`（同时确保前端负载均衡或访问节点上确实运行了就绪的后端 Pod）（§9.2.3）。


> 🎯 **CKA / CKAD 考点标注**
>
> - **CKA 域 3（服务与网络 · 20%）**：`kubectl expose` 快速创建 `ClusterIP` / `NodePort`、理解 `EndpointSlice` 与 `kube-proxy`（`iptables`/`IPVS`/`nftables`）原理、CoreDNS 跨命名空间解析与 `ndots:5` 排障
> - **CKAD 域 5（服务与网络 · 20%）**：熟练选型四种 Service 类型与 Headless Service、编写多端口命名 Service（`ports[].name` 必填 + `targetPort` 引用容器端口名）、利用 `nslookup` 与 Pod/Service/EndpointSlice 逐层定位网络问题
> - **排障联动（CKA 域 5，30%）**：EndpointSlice 为空（`selector` 不匹配或 `readinessProbe` 失败）、CoreDNS Pod 异常或跨命名空间漏写 `<svc>.<ns>.svc`


---

# 第 10 章 南北向流量（Gateway API & Ingress TLS）与 NetworkPolicy

> **版本基线**：Kubernetes v1.38 · Gateway API v1 · Envoy Gateway v1.10 · Traefik v3.8 ｜ **认证标签**：Core · CKA · CKAD · CKS ｜ **建议学时**：5 学时（理论 2.2h + 实验 2.8h） ｜ **前置章节**：第 9 章 集群内部网络、Service 与 CoreDNS ｜ **配套实验**：实验 10 南北向流量（Gateway API & Ingress TLS）与微隔离 ｜ **考核域覆盖**：CKA 域 3（20%）· CKAD 域 5（20%）· CKS 域 1 / Ingress+TLS（15%）

> 本章承接第 9 章的集群内部网络与四层 Service，打通 **“外部流量如何安全进入集群（南北向）+ Pod 之间如何精细隔离（微隔离）+ 如何阻断节点元数据窃取”** 的完整防线，直接覆盖 **CKA（20%）、CKAD（20%）与 CKS（15%，Ingress + TLS、网络策略与保护元数据端点）** 三证核心考点。随着社区 `ingress-nginx` 于 **2026 年 3 月正式归档退役（EOL）**，本章生产与 CKA 主线全面升级为 **Gateway API（Envoy Gateway v1.10）**；同时针对 CKAD 与 CKS 仍实考 `networking.k8s.io/v1` `Ingress` 资源的现实，课程实验选用仍在积极维护的轻量 **Traefik（v3.8）** 承载真机 TLS 终止与多路径路由实操，兼顾安全基线与三证考纲覆盖。

## 学习目标

学完本章，你应该能够：

1. 掌握 **Gateway API** 三层角色分离模型（`GatewayClass` / `Gateway` / `HTTPRoute`），完成域名/路径路由、TLS 终止与原生金丝雀权重分流
2. 掌握标准 **`networking.k8s.io/v1` Ingress** 的 `ingressClassName`、`pathType`（`Exact` / `Prefix` / `ImplementationSpecific`）与 TLS 终止机制，以及从已退役 `ingress-nginx` 平滑迁移的路径
3. 设计基于 **`NetworkPolicy`** 的生产白名单隔离策略，准确区分 `podSelector` / `namespaceSelector` 的 AND 与 OR 组合语义，避开 Egress DNS 放行陷阱
4. 理解公有云 **IMDS（`169.254.169.254/32`）SSRF 凭据窃取原理**，能结合 IMDSv2 与 `Egress` `NetworkPolicy` 精准阻断业务 Pod 访问节点元数据与敏感端点
5. 端到端走查“外部用户 → Gateway / Ingress → Service → Pod → 数据库”全链路，并能逐层二分定位网络故障

---

## 10.1 Gateway API：现代七层流量管理标准 ⭐

### 10.1.1 历史转折：为什么从 Ingress 全面迈向 Gateway API？

四层 `NodePort` / `LoadBalancer` 只能按“IP + 端口”暴露服务，无法让多个业务共享 80/443 端口并按域名/路径路由。过去多年，Kubernetes 社区广泛使用 **Ingress + `ingress-nginx`** 解决七层入口问题，但生产实践暴露出三大硬伤：

1. **注解地狱（Annotation Hell）**：Ingress 标准字段极其简陋，超时、重写、限流、金丝雀权重全靠各厂商私自定义海量 Annotation，跨控制器零可移植性。
2. **职责耦合与越权风险**：基础设施的 TLS 证书/监听端口与业务团队的路由规则全混在同一份 `Ingress` YAML 里，运维与开发互相覆盖配置。
3. **社区 `ingress-nginx` 正式退役（EOL）**：Kubernetes SIG Network 与安全响应委员会已于 **2026 年 3 月 24 日正式归档退役 `kubernetes/ingress-nginx`**，此后**不再提供任何新版本与安全补丁**（此前 CVE-2025-1974 IngressNightmare 等高危漏洞已充分暴露其架构维护瓶颈）。

因此，**Kubernetes 官方与新版 CKA 考纲（明确纳入 3–5 道实操题）全面转向新一代标准——Gateway API（`gateway.networking.k8s.io/v1`）**。

### 10.1.2 核心模型：三层角色分离架构

Gateway API 最大的设计突破是**面向角色（Role-oriented）**将流量管理拆分为三个独立资源，每个角色各管各的权限边界：

```mermaid
flowchart TB
    subgraph INFRA["基础设施团队（集群级）"]
        GC["GatewayClass\n声明底层网关实现\n如 envoy-gateway"]
    end

    subgraph OPS["集群运维 / 平台团队（入口治理）"]
        GW["Gateway\n监听端口 80/443、TLS 证书\n允许哪些 Namespace 挂载路由"]
    end

    subgraph DEV["应用开发团队（业务路由）"]
        R1["HTTPRoute（shop）\nshop.example.com / → shop-svc"]
        R2["HTTPRoute（canary）\napi.example.com /v2\n权重 90% v1 / 10% v2"]
    end

    SVC1["Service: shop-svc"]
    SVC2["Service: api-v1 / api-v2"]

    GC -- "实例化" --> GW
    R1 -- "parentRefs 绑定" --> GW
    R2 -- "parentRefs 绑定" --> GW
    R1 --> SVC1
    R2 --> SVC2

    style INFRA fill:#F5F5F5,stroke:#666666
    style OPS fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style DEV fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style SVC1 fill:#FFF3E0,stroke:#E08A3C
    style SVC2 fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：**`GatewayClass` 类比 `StorageClass`**（声明用谁实现）；**`Gateway` 类比入口大门**（运维管端口和 HTTPS 证书）；**`HTTPRoute` 是独立路由规则**（开发通过 `parentRefs` 挂载到网关，可精细控制路径、Header、权重与跨命名空间授权 `ReferenceGrant`）。

### 10.1.3 实战配置：Gateway + TLS + 金丝雀权重分流

以下是一套符合 `gateway.networking.k8s.io/v1` 标准的完整配置（可直接用于 CKA 备考模板与实验 10 Lab 1）：

```yaml
# 1. GatewayClass（由 Envoy Gateway 自动或管理员声明）
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata:
  name: eg
spec:
  controllerName: gateway.envoyproxy.io/gatewayclass-controller
---
# 2. Gateway（平台运维定义监听端口与 TLS 终止）
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: prod-gateway
  namespace: default
spec:
  gatewayClassName: eg
  listeners:
  - name: http
    protocol: HTTP
    port: 80
    allowedRoutes:
      namespaces:
        from: Same             # 仅允许同命名空间路由挂载（也可选 All / Selector）
  - name: https
    protocol: HTTPS
    port: 443
    hostname: "shop.example.com"
    tls:
      mode: Terminate
      certificateRefs:
      - kind: Secret
        name: shop-tls         # 引用第 8 章创建的 kubernetes.io/tls Secret
---
# 3. HTTPRoute（业务开发定义路由 + 原生 90%/10% 金丝雀分流，无需任何厂商注解！）
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shop-route
  namespace: default
spec:
  parentRefs:
  - name: prod-gateway
  hostnames:
  - "shop.example.com"
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /api
      headers:
      - name: X-Env
        value: canary          # 命中特定 Header 直接走新版本
    backendRefs:
    - name: shop-v2-svc
      port: 80
  - matches:
    - path:
        type: PathPrefix
        value: /
    backendRefs:
    - name: shop-v1-svc
      port: 80
      weight: 90               # 原生权重流量切分（90% 老版本 / 10% 金丝雀）
    - name: shop-v2-svc
      port: 80
      weight: 10
```

> 🎯 **CKA 考点：Gateway API 排障看什么？**
> 创建完 `Gateway` 与 `HTTPRoute` 后，务必执行 `kubectl describe gateway <名>` 和 `kubectl describe httproute <名>` 检查 `Status.Conditions`：**`Accepted: True`**（语法与策略通过）与 **`Programmed: True` / `ResolvedRefs: True`**（数据面已下发、后端 Service 引用有效）。若 `ResolvedRefs` 为 `False`，常见原因是后端 Service 名字拼错或跨命名空间缺少 `ReferenceGrant`。


### 10.1.4 Gateway API 与 Ingress 控制器选型指南

Gateway API 与传统 `Ingress` 本身都只是标准的 Kubernetes API 规范，必须配合具体控制器实现才能真正转发七层流量：

| 控制器实现 | 数据面引擎 | 特点与优势 | 适用场景 |
| :--- | :--- | :--- | :--- |
| **Envoy Gateway（本课程 v1.10）** | Envoy Proxy | CNCF 官方子项目，Gateway API 原生一等公民，配置简洁、金丝雀/限流/OIDC 丰富 | **新建集群与替换 `ingress-nginx` 的 Gateway API 通用首选** |
| **NGINX Gateway Fabric** | NGINX（F5 维护） | 沿用 NGINX 运维心智，轻量高效（注意：与已退役社区 `ingress-nginx` 是不同项目） | 强依赖 NGINX 生态的团队平滑迁移 |
| **Cilium Gateway API** | eBPF + 内置 Envoy | 若已使用 Cilium CNI，无需额外装独立控制器即可一体化启用 | 已采用 Cilium 的云原生平台 |
| **Traefik（本课程 Ingress 实验 v3.8）** | Traefik Proxy | 积极维护、部署轻量、原生支持 `networking.k8s.io/v1` `Ingress`（`ingressClassName: traefik`）与 Gateway API | **替代已退役 `ingress-nginx` 承载 Ingress + TLS 实操与轻量集群入口** |

**本课程采用“双轨分工、各司其职”的选型理由**：

1. **生产与 CKA 主线选用 Envoy Gateway v1.10**：① 依托 CNCF Envoy 社区，完全中立、无商业绑定；② 完整实现 Gateway API v1 一致性测试；③ 在自建裸机 3 节点集群下部署轻量，支持 NodePort 直接暴露验证。
2. **CKAD / CKS Ingress 实验选用 Traefik（v3.8）**：社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日归档退役（EOL）**，不再发布安全补丁，生产与教学均不应继续新装；但现行 **CKAD（域 5，20%）与 CKS（15%，Ingress + TLS 加固）考纲仍直接实考标准 `networking.k8s.io/v1` `Ingress` 资源**。选用仍在积极维护、单二进制轻量的 Traefik 作为 Ingress Controller 载体，既严守安全基线，又保证学员能在真实集群上完整演练 `ingressClassName`、`pathType` 与 TLS 终止。

> **决策逻辑**：**新建生产集群与 CKA 主线统一直接采用 Gateway API（首选 Envoy Gateway；已用 Cilium 可直接复用其内置实现）；存量维护与 CKAD/CKS 的 `Ingress` + TLS 实操选用 Traefik 等积极维护的控制器；严禁在生产环境新装已退役的社区 `ingress-nginx`**。

---

## 10.2 标准 Ingress 核心机制、TLS 终止与平滑迁移

虽然新项目首选 Gateway API，但大量企业存量集群以及现行 **CKAD（20%）与 CKS（15%，Ingress + TLS）** 考纲仍直接使用标准 **`networking.k8s.io/v1` Ingress** 资源。下面从核心机制、TLS 终止与迁移路径三层彻底拆解。

### 10.2.1 `ingressClassName` 与 `IngressClass` 绑定机制

集群内可能同时运行多个入口控制器（例如实验 10 同时演示 Envoy Gateway 与按需启停的 Traefik）。`Ingress` 通过 **`spec.ingressClassName`** 显式声明“由哪个控制器接管我”：

- **`IngressClass`（集群级资源）**：通过 `spec.controller` 绑定到具体控制器实现（如 `traefik.io/ingress-controller`）。
- **淘汰旧注解**：早期 v1beta1 时代使用的 `metadata.annotations["kubernetes.io/ingress.class"]` 已弃用；现代清单统一使用 **`spec.ingressClassName`**。
- **默认类语义**：若管理员为某个 `IngressClass` 添加注解 `ingressclass.kubernetes.io/is-default-class: "true"`，则未填写 `ingressClassName` 的 `Ingress` 会被该默认控制器接管；生产多控制器并存环境建议始终显式指定 `ingressClassName`，避免路由误接管。

### 10.2.2 `pathType` 三种路径匹配语义

`networking.k8s.io/v1` 要求每条 HTTP 路径规则**必填 `pathType`**，三种枚举语义如下：

| `pathType` | 匹配规则 | 典型边界示例（规则 `path: /v1`） | 适用场景 |
| :--- | :--- | :--- | :--- |
| **`Exact`** | 大小写敏感、**逐字符完全相等** | 仅匹配 `/v1`；不匹配 `/v1/`、`/v1/orders`、`/v10` | 健康检查端点（`/healthz`）、精确回调接口 |
| **`Prefix`** | 基于路径分段 `/` 的**前缀匹配** | 匹配 `/v1`、`/v1/`、`/v1/orders`；**不匹配 `/v10`** | API 版本分组、微服务子路径（最常用） |
| **`ImplementationSpecific`** | 由具体 Ingress Controller 自行定义解释规则 | 行为随控制器而异，跨控制器不可移植 | 仅在依赖特定控制器正则/专有语法时使用 |

> **关键细节**：`Prefix` 不是简单的字符串前缀！规则 `/v1` 命中 `/v1/orders`（以 `/` 分段），但不会误命中 `/v10`；当同一个 `host` 下多条路径同时命中时，控制器按**最长路径匹配优先**，若长度相同则 `Exact` 优先于 `Prefix`。

### 10.2.3 TLS 终止与 `kubernetes.io/tls` Secret

Ingress 通过引用类型为 **`kubernetes.io/tls`** 的 Secret 完成 HTTPS 接入与 **TLS 终止（TLS Termination）**：

1. **Secret 数据结构固定**：必须包含 `tls.crt`（PEM 公钥证书，可含中间证书链）与 `tls.key`（对应私钥），通常由 `kubectl create secret tls <名> --cert=... --key=...` 创建，或生产环境由 `cert-manager` 自动签发续期。
2. **`spec.tls` 与 SNI 匹配**：`spec.tls[].hosts` 列出要启用 HTTPS 的域名，并与 `rules[].host` 一一对应。TLS 握手阶段，控制器读取客户端 **SNI（Server Name Indication）** 域名选择对应的 Secret 证书返回给客户端；若客户端域名未在 `spec.tls[].hosts` 命中，控制器会退回默认自签证书，触发浏览器或 `curl` 校验失败。
3. **证书 SAN 扩展要求**：现代 TLS 客户端（如 Ubuntu 24.04 的 OpenSSL 3 / `curl` 8.x 及 Go 运行时）要求证书包含 **`subjectAltName`（SAN）** 扩展（如 `DNS:ingress.example.com`），仅填写旧式 `CN` 会被拒绝校验证书。
4. **三种 TLS 模式区分**：标准 `Ingress` 原生面向 **TLS 终止**（外部到控制器为 HTTPS，控制器解密后以 HTTP 转发给后端 Service，降低后端 Pod 证书管理开销）；若需端到端加密（TLS Re-encryption）或 L4 透传（TLS Passthrough），往往需要厂商专有注解，或直接升级到原生支持 `tls.mode` 的 **Gateway API**（§10.1.3）。

### 10.2.4 HTTPS 路由与 TLS 终止工作流

```mermaid
flowchart LR
    client["外部客户端\nHTTPS 请求 + SNI 域名"] -->|"① TLS 握手\n校验 SAN 与 CA 信任链"| ic["Ingress Controller\n（Traefik · 443）"]
    secret["Secret\n（kubernetes.io/tls）\ntls.crt / tls.key"] -. "挂载/热加载证书" .-> ic
    ic -->|"② TLS 终止（解密 HTTP）\n按 Host + pathType 匹配"| match["路由决策\n/v1 Prefix → api-v1\n/healthz Exact → api-v1\n/ Prefix → web-default"]
    match -->|"③ 转发内部 HTTP"| svc["Service（ClusterIP）\n四层稳定入口"]
    svc --> pod["业务 Pod 容器\nHTTP :80"]

    style client fill:#FFF3E0,stroke:#E08A3C
    style ic fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style secret fill:#FDECEA,stroke:#D94F4F
    style match fill:#F5F5F5,stroke:#666666
    style svc fill:#E8F4FD,stroke:#4A90D9
    style pod fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**TLS 终止发生在七层 Ingress Controller 边界**——控制器从同命名空间的 `kubernetes.io/tls` Secret 加载 `tls.crt` 与 `tls.key` 完成 HTTPS 解密，再按 `rules[].host` 与 `pathType` 将明文 HTTP 请求转发给对应四层 `Service`（而非直接连 Pod IP）。

### 10.2.5 多路径 + TLS 的标准 `Ingress` 示例

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: demo-ingress
spec:
  ingressClassName: traefik      # 必填：指定由 Traefik 控制器接管（非已退役 nginx）
  tls:
  - hosts:
    - ingress.example.com        # 须与 rules[].host 及证书 SAN 一致
    secretName: ingress-tls      # 同命名空间 kubernetes.io/tls Secret（tls.crt + tls.key）
  rules:
  - host: ingress.example.com
    http:
      paths:
      - path: /healthz
        pathType: Exact          # 精确匹配：仅命中 /healthz，不命中 /healthz/extra
        backend:
          service:
            name: api-v1
            port:
              number: 80
      - path: /v1
        pathType: Prefix         # 分段前缀匹配：命中 /v1 与 /v1/orders，不命中 /v10
        backend:
          service:
            name: api-v1
            port:
              number: 80
      - path: /
        pathType: Prefix         # 兜底前缀匹配
        backend:
          service:
            name: web-default
            port:
              number: 80
```

**Ingress 与 Service 的分工**：**七层入口（Gateway API / Ingress）负责域名路径路由与 TLS 终止；四层 Service 负责稳定虚拟 IP 与后端 Pod 负载均衡**。

> 🎯 **CKAD / CKS 考点：Ingress 命令式速写与 TLS 校验**
>
> - **考场速写**：用 `kubectl create ingress demo --class=traefik --rule="ingress.example.com/v1=api-v1:80,tls=ingress-tls" --dry-run=client -o yaml > ing.yaml` 快速生成骨架，再按题目补充 `pathType: Exact` 或多路径，可大幅节省手写缩进时间。
> - **TLS 校验三板斧**：`kubectl create secret tls` 建证 → `curl -k` 快速通断验证 → `curl --cacert <cert> --resolve "<host>:443:<ip>"`（无 `-k`）验证严格信任链与 SAN 匹配，辅以 `openssl s_client` 核对证书 `Subject`/`Issuer`。
> - **CKS 安全视角**：确保私钥 `tls.key` 仅存在于 Secret 且通过 RBAC 限制读取范围（第 12 章），并避免在集群内继续部署已停止安全修复的社区 `ingress-nginx`。


### 10.2.6 从已退役 `ingress-nginx` 迁移至 Gateway API 的四步法

1. **清点存量规则与注解**：盘点集群中所有 `Ingress` 对象及依赖的 `nginx.ingress.kubernetes.io/*` 注解（重定向、重写、超时、CORS）。
2. **并行部署新网关**：在集群中安装 Envoy Gateway 并创建 `Gateway` 实例，与旧 `ingress-nginx` 并行运行（零停机前提）。
3. **翻译与灰度验证**：借助官方开源工具 **`ingress2gateway`** 自动生成 `HTTPRoute` 草案，人工核对过滤规则后用 `curl -H "Host: ..."` 验证新网关行为一致。
4. **切流与下线**：通过 DNS 权重或外部 LB 将流量逐步切至新 `Gateway`，观察 24–72 小时无报错后下线旧 `ingress-nginx`。

---

## 10.3 NetworkPolicy：集群内微隔离

### 10.3.1 默认全通与白名单语义

Kubernetes 默认网络是完全扁平的——**任何命名空间的任何 Pod 都可以随意访问集群内其他 Pod**。一旦前端 Web 容器存在漏洞被入侵，攻击者即可直接横向扫描并连接生产数据库。

**NetworkPolicy** 为 Pod 提供 L3/L4 层**白名单防火墙**，必须牢记三条铁律：

1. **无策略 = 全通**：只要 Pod 没有被任何 NetworkPolicy 的 `podSelector` 选中，其入站与出站全部放行。
2. **一旦选中 = 默认拒绝（白名单制）**：只要某个 NetworkPolicy 选中了目标 Pod 并声明了 `policyTypes: [Ingress]`，则**仅放行 `ingress` 列表里显式允许的来源，其余入站流量全部静默丢弃（超时）**；未声明的方向不受影响。
3. **多策略叠加取并集**：多个 NetworkPolicy 同时作用于同一 Pod 时，允许规则按“逻辑或（OR）”叠加，不存在“显式拒绝（Deny）”规则。

### 10.3.2 核心语法与 AND / OR 高频易错点

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: db-allow-app
  namespace: prod
spec:
  podSelector:                    # 策略作用对象：prod 命名空间下 app=mysql 的 Pod
    matchLabels:
      app: mysql
  policyTypes:
  - Ingress
  - Egress
  ingress:                        # 入站白名单
  - from:
    - namespaceSelector:          # 注意：同一列表项下同时写 ns + pod 是【AND 关系】！
        matchLabels:
          kubernetes.io/metadata.name: prod
      podSelector:
        matchLabels:
          app: order-api
    - ipBlock:                    # 独立列表项（带短横线 -）之间是【OR 关系】！
        cidr: 10.20.0.0/16
        except:
        - 10.20.99.0/24
    ports:
    - protocol: TCP
      port: 3306
  egress:                         # 出站白名单：务必显式放行 DNS（53/UDP + TCP）
  - to:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: kube-system
      podSelector:
        matchLabels:
          k8s-app: kube-dns
    ports:
    - protocol: UDP
      port: 53
    - protocol: TCP
      port: 53
```

> ⚠️ **CKA 与生产头号陷阱：短横线 `-` 决定 AND 还是 OR！**
> 在 `ingress.from` 中，**一个 `-` 下面同时写 `namespaceSelector` 和 `podSelector` 表示“且（AND）”**（只允许 `prod` 命名空间里带 `app=order-api` 的 Pod）；如果多加了一个 `-` 拆成两项，就变成了“**或（OR）**”（放行 `prod` 整个命名空间**或者**本命名空间带 `app=order-api` 的 Pod），会导致严重越权！写完务必用 `kubectl describe networkpolicy` 核对规则逻辑。


### 10.3.3 设计指南：生产三层微隔离基线

1. **命名空间级默认拒绝兜底**：为生产敏感命名空间（如 `prod`）部署一条 `podSelector: {}` 且 `ingress: []` 的默认拒绝入站策略，迫使每项服务显式声明访问依赖。
2. **数据层严格白名单**：数据库（MySQL / Redis）仅放行业务后端 Pod 标签的 3306/6379 端口与监控采集器网段。
3. **出站（Egress）必留 DNS 出口并警惕云元数据接口（CKS 考点）**：凡声明 `policyTypes: [Egress]`，必须同步放行 `kube-system` 中 `k8s-app: kube-dns` 的 `53/UDP` 与 `53/TCP`；在公有云环境（AWS/GCP/Azure）中，可通过 `ipBlock`（`cidr: 0.0.0.0/0`、`except: [169.254.169.254/32]`）显式阻断业务 Pod 访问节点元数据服务（IMDS），防止 SSRF 漏洞窃取宿主机云凭据。

> 🔧 **真实生产排障微案例：上线 Egress 策略后微服务全线报 UnknownHost**
> **现象**：某支付团队给 `payment` 命名空间配置了严格的 Egress NetworkPolicy，只放行目标支付网关 IP 段与内部 DB Pod IP；策略 `kubectl apply` 10 秒后，业务日志瞬间刷屏 `java.net.UnknownHostException: order-svc`，连白名单内的服务都调不通！
> **根因**：策略声明了 `policyTypes: [Egress]`，白名单里放行了业务目标却**漏了 CoreDNS（53/UDP）**，导致 Pod 发往 `10.96.0.10:53` 的 DNS 查询包被 Calico 静默丢弃，所有基于 Service 名和外部域名的访问全部失效。
> **修复**：补齐放行 `kube-system` 的 `kube-dns` 53/UDP & 53/TCP 规则，并用 `kubectl get networkpolicy` 与 `nslookup` 即刻验证恢复。


### 10.3.4 保护节点元数据与敏感端点：IMDS SSRF 与 Egress 精准阻断（CKS 域 1）

在 AWS、GCP、Azure 等公有云环境中，每台工作节点（Cloud VM）都能通过固定的**链路本地地址 `169.254.169.254/32`**（HTTP 明文，GCP 同时提供内网域名 `metadata.google.internal`）访问 **实例元数据服务（IMDS，Instance Metadata Service）**，以获取节点身份、网络配置、启动脚本（`user-data`）以及**临时云凭据（IAM Role / Service Account Token）**。

#### 1. 为什么业务 Pod 能通过 SSRF 窃取整台节点的云权限？

默认情况下，Pod 可以通过节点网络转发直连 `169.254.169.254`。一旦业务 Web 应用存在 **SSRF（服务端请求伪造）**漏洞（例如“图片 URL 抓取”“Webhook 回调测试”接口未校验目标地址），攻击者即可诱使容器向元数据接口发起请求：

```mermaid
flowchart LR
    atk[/"外部攻击者\n构造恶意 URL 参数"/] -->|"① 利用 SSRF 漏洞\n请求 169.254.169.254"| pod["业务 Pod 容器\n（默认无 Egress 限制）"]
    pod -. "② 被 NetworkPolicy\n精准丢弃（阻断！）" .-> np["Egress NetworkPolicy\ncidr: 0.0.0.0/0\nexcept: 169.254.169.254/32"]
    np -. "若无防护将直连" .-> imds["云节点元数据服务\n169.254.169.254/32\n（IAM 凭据 / 启动脚本）"]
    imds -. "③ 泄露节点云凭据" .-> cloud["公有云 API 接管\n（对象存储 / 数据库 / 集群）"]

    style atk fill:#FDECEA,stroke:#D94F4F
    style pod fill:#FFF3E0,stroke:#E08A3C
    style np fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style imds fill:#FDECEA,stroke:#D94F4F
    style cloud fill:#F5F5F5,stroke:#666666
```

> 读图要点：**`169.254.169.254/32` 是云上 Pod 横向提权到云平台控制面的“高速通道”**。即使业务 Pod 本身没有任何 K8s RBAC 权限，只要窃取到宿主机 VM 的云临时凭据，攻击者依然可能读写云端对象存储、秘钥库甚至控制整套集群。

#### 2. 主流云厂商元数据接口风险与加固对比

| 防护层 | 代表机制 | 核心原理与拦截效果 | 局限与注意点 |
|:---|:---|:---|:---|
| **云侧协议加固（IMDSv2 / Header）** | **AWS IMDSv2**（会话令牌）、**GCP 元数据 v1** | AWS IMDSv2 强制先发 **`PUT /latest/api/token`** 获取短期会话令牌并在后续 GET 携带 **`X-aws-ec2-metadata-token`**，同时设 **`http-put-response-hop-limit=1`**（限制 IP TTL 为 1，防止从宿主机转发给容器网桥）；GCP 强制要求 **`Metadata-Flavor: Google`** 请求头并禁用旧版 v0.1 | 若业务仍走允许自定义 Header 的 SSRF 或宿主机共享网络（`hostNetwork: true`），单靠协议头仍不够 |
| **Kubernetes 网络层（Egress 阻断）** | **`NetworkPolicy` `ipBlock.except`** | 在业务命名空间部署 `policyTypes: [Egress]`，允许其他地址但通过 **`except: [169.254.169.254/32]`** 在 CNI 层静默丢弃所有去往元数据的流量（**域名 `metadata.google.internal` 解析后同样命中该 IP，一并拦截**） | **无法拦截 `hostNetwork: true` 的 Pod**；依赖支持 `NetworkPolicy` 的 CNI（如 Calico / Cilium） |
| **工作负载身份与托管隔离** | **Workload Identity / IRSA / GKE Metadata Server** | 为每个 Pod 签发独立的最小权限云身份，由节点级安全代理拦截并替代直接访问宿主机 VM 元数据 | 需云平台支持与前期改造，但属于最彻底的生产终局方案 |

#### 3. 命名空间级精准阻断 IMDS 的 `NetworkPolicy` 模板

以下策略作用于指定业务命名空间下的**全部 Pod**（`podSelector: {}`），在保留常规业务与 DNS 通信的同时精准阻断 `169.254.169.254/32`：

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: deny-cloud-metadata
  namespace: prod                 # 仅套用在业务命名空间；切勿盲目套用在 kube-system！
spec:
  podSelector: {}                 # 选中本命名空间所有 Pod
  policyTypes:
  - Egress
  egress:
  - to:
    - ipBlock:
        cidr: 0.0.0.0/0           # 放行其他常规 IPv4 出站流量（业务零中断起步策略）
        except:
        - 169.254.169.254/32      # 精准剔除节点元数据服务 IPv4 地址
  - to:                           # 若后续收紧为白名单（删去上方 0.0.0.0/0），仍须保留 DNS 出口
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: kube-system
      podSelector:
        matchLabels:
          k8s-app: kube-dns
    ports:
    - protocol: UDP
      port: 53
    - protocol: TCP
      port: 53
```

> ⚠️ **生产避坑：哪些 Pod 不能套用 IMDS 阻断？**
> 1. **云控制面与节点代理**：切勿无差别给 `kube-system` 命名空间套用 `podSelector: {}` 阻断策略，以免误伤需要读取节点元数据的 `cloud-controller-manager`、CSI 存储驱动或节点监控 Agent。
> 2. **多策略叠加陷阱（并集语义）**：牢记 §10.3.1 铁律——`NetworkPolicy` **只做并集（OR）放行，没有显式 `Deny`**！如果同一命名空间里另有一条策略写了 `to: [ipBlock: {cidr: 0.0.0.0/0}]`（未加 `except`），它会把 `deny-cloud-metadata` 的阻断效果彻底“覆盖放通”！因此生产环境中必须检查该命名空间所有作用于同一 Pod 的 Egress 策略是否都排除了 `169.254.169.254/32`。
> 3. **敏感内网管理端点一并保护**：除 `169.254.169.254/32` 外，企业还可按需在 `except` 中追加内网管理网段、其他云元数据地址（如 IPv6 `fd00:ec2::254/128`）或未授权访问的内部管理接口。


---

## 10.4 综合走查：外部用户访问应用的完整链路

把第 9 章与本章所有机制串联起来，走查一次典型的生产请求（外部用户访问 `https://shop.example.com`）：

```mermaid
flowchart TD
    user[/"① 用户浏览器\nhttps://shop.example.com"/] --> dns["② 外部 DNS 解析\n域名 → 集群 LB / 节点 IP"]
    dns --> gw["③ Gateway API 网关\n（Envoy Gateway · 80/443）\nTLS 终止 + HTTPRoute 匹配与权重分流"]
    gw -->|"按 HTTPRoute 选定后端"| svc["④ Service（ClusterIP）\nEndpointSlice 维护健康 Pod 列表"]
    svc -->|"⑤ 节点内核 DNAT\n（kube-proxy 规则）"| pod["⑥ 业务 Pod 容器\n（受 NetworkPolicy 白名单保护）"]
    pod -->|"⑦ CoreDNS 解析\nmysql.prod.svc"| db[("⑧ MySQL StatefulSet\nHeadless Service + PVC")]
    pod --> resp["⑨ 响应沿原路返回用户"]

    style user fill:#FFF3E0,stroke:#E08A3C
    style gw fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style svc fill:#E8F4FD,stroke:#4A90D9
    style pod fill:#E8F8E8,stroke:#5BA85B
    style db fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：**排障永远坚持“由外向内”或“由内向外”逐层二分定位**——先在集群内 `curl <Pod IP>`（验证应用本身）→ `curl <Service ClusterIP>`（验证 `EndpointSlice` 与内核转发）→ `nslookup <svc>`（验证 CoreDNS）→ `curl -H "Host:..." <Gateway / Ingress 入口>`（验证 `HTTPRoute` / `Ingress` 与 TLS）。

---

## 10.5 实验演练指引

本章配套 [实验 10 南北向流量（Gateway API & Ingress TLS）与微隔离](../manual/10-gateway-ingress-networkpolicy.md)（5 个 Lab：2 必做 / 3 推荐）：

- **Lab 1（必做）**：部署 **Envoy Gateway v1.10**，实践 Gateway API（`GatewayClass` + `Gateway` + `HTTPRoute` 路由、`URLRewrite`、80/20 金丝雀权重分流与 TLS 终止）
- **Lab 2（必做）**：`NetworkPolicy` 入站（Ingress）白名单隔离，验证未授权 Pod 被静默丢弃（超时）
- **Lab 3（推荐）**：`NetworkPolicy` 出站（Egress）隔离与 CoreDNS `53/UDP+TCP` 精准放行踩坑复现
- **Lab 4（推荐）**：用 Helm v4 安装轻量 **Traefik（v3.8）**，真机实操 `networking.k8s.io/v1` `Ingress` 多路径路由（`Prefix` / `Exact`）、自签 SAN 证书 + `kubernetes.io/tls` Secret 终止 TLS，并对照 Lab 1 Gateway API 完成 `ingress2gateway` 迁移分析
- **Lab 5（推荐）**：使用 `Egress` `NetworkPolicy` 的 `ipBlock.except` 精准阻断节点元数据服务 **`169.254.169.254/32`**（含内网域名 `metadata.google.internal` 绕过拦截与并集覆盖审计）

---

## 本章小结

- **Gateway API 为现代主线**：随着社区 `ingress-nginx` 于 2026-03 归档退役，生产与新版 CKA 全面主推 Gateway API 三层角色分离模型（`GatewayClass` / `Gateway` / `HTTPRoute`，Envoy Gateway v1.10），原生支持 `URLRewrite`、权重分流与 TLS 终止。
- **Traefik 承载 Ingress + TLS 实操**：针对仍实考 `Ingress` 的 CKAD（20%）与 CKS（15%），本章以积极维护的轻量 **Traefik** 完成 `ingressClassName`、`pathType`（`Exact` / `Prefix` / `ImplementationSpecific`）与 `kubernetes.io/tls` TLS 终止全链路演练，并掌握 `ingress2gateway` 迁移路径。
- **NetworkPolicy 微隔离与 IMDS 阻断**：默认全通，一旦选中即白名单制；紧盯 `from` / `to` 中短横线 `-` 引发的 AND vs OR 语义，配置 Egress 时绝不可漏放行 DNS（`53/UDP+TCP`）；云上业务命名空间通过 `ipBlock.except: [169.254.169.254/32]` 叠加 IMDSv2/Metadata Header 与工作负载身份，防止 SSRF 窃取节点云凭据。
- **全链路排障**：坚持逐层二分定位（Pod IP → Service/EndpointSlice → CoreDNS → Gateway/Ingress & TLS → NetworkPolicy）。

**衔接下一章**：[第 11 章 持久化存储与 CSI](ch11-storage.md) 将深入 Kubernetes 存储体系（Volume / PV / PVC / StorageClass / CSI），解决“网络通了之后，有状态应用的数据怎么安全落盘与动态供应”。

## 思考题

1. 为什么社区推动从传统 Ingress 迁移到 Gateway API？Gateway API 的三个核心对象分别对应什么团队职责？

    > ✅ **查看参考答案**
    > 传统 Ingress 标准字段过于简单导致“注解地狱”、运维与开发配置混杂耦合，且社区 `ingress-nginx` 已于 2026 年 3 月归档退役（不再修复安全漏洞）（§10.1.1）。Gateway API 采用面向角色的三层解耦：① `GatewayClass`（基础设施团队声明底层控制器实现如 Envoy Gateway）；② `Gateway`（平台运维管理监听端口、TLS 证书与路由准入）；③ `HTTPRoute`（业务开发声明域名/路径/Header/权重分流并绑定 Service）（§10.1.2）。


2. 为什么本课程实验选用 Traefik 而不是社区 `ingress-nginx` 来实操 `networking.k8s.io/v1` `Ingress`？当一条规则配置 `path: /v1` 时，`pathType: Prefix` 与 `pathType: Exact` 对 `/v1/orders` 和 `/v10` 的匹配结果分别是什么？

    > ✅ **查看参考答案**
    > 社区 `kubernetes/ingress-nginx` 已于 2026-03-24 归档退役（EOL），不再提供安全补丁，生产与教学均不应继续新装；但 CKAD（20%）与 CKS（15%）现行考纲仍直接考查 `Ingress` 资源与 TLS 终止，因此实验改用积极维护的轻量 **Traefik** 兼顾安全与考纲覆盖（§10.1.4、§10.2）。路径匹配结果：`pathType: Prefix` 按 `/` 分段匹配，**命中 `/v1` 与 `/v1/orders`，但不命中 `/v10`**；`pathType: Exact` 要求逐字符完全相等，**仅命中 `/v1`，既不命中 `/v1/orders` 也不命中 `/v10`**（§10.2.2）。


3. 在 NetworkPolicy 的 `ingress.from` 里，把 `namespaceSelector` 和 `podSelector` 写在同一个 `-` 下，与拆成两个 `-` 写，效果有什么天壤之别？

    > ✅ **查看参考答案**
    > 写在**同一个 `-` 下是逻辑“且（AND）”**：只允许“同时满足该命名空间标签**且**带有该 Pod 标签”的精准流量；拆成**两个 `-` 是逻辑“或（OR）”**：放行“匹配该命名空间的所有 Pod **或者** 本命名空间匹配该标签的所有 Pod”，往往会造成远超预期的安全放行范围（§10.3.2）。


4. 给数据库配置了只放行业务 Pod 的 Egress NetworkPolicy 后，为什么数据库 Pod 突然连 DNS 域名都解析不了了？

    > ✅ **查看参考答案**
    > 因为 NetworkPolicy 是白名单机制：一旦声明 `policyTypes: [Egress]`，除白名单外所有出站流量均被丢弃；若未显式放行发往 `kube-system` 命名空间 CoreDNS（`k8s-app: kube-dns`）的 `53/UDP`（及 `53/TCP`）端口，Pod 的 DNS 查询请求会被 CNI 直接丢弃，导致域名解析超时失败（§10.3.3）。


5. 外部用户访问 `https://shop.example.com` 返回 503/超时，按照全链路走查，你应该按什么顺序定位问题？

    > ✅ **查看参考答案**
    > 按“由内向外”或“由外向内”逐层二分定位（§10.4）：① 在集群内直接 `curl <Pod IP>` 确认业务进程本身正常；② `curl <Service ClusterIP>` 并查 `kubectl get endpointslice` 确认 `selector` 与 `readinessProbe` 正常；③ 用测试 Pod `nslookup` 确认 CoreDNS 正常；④ 查 `kubectl describe gateway/httproute`（或 `describe ingress`）确认 `Accepted=True`、`ResolvedRefs=True` 且 TLS Secret 有效；⑤ 确认未被 NetworkPolicy 误拦。


6. 如果同一命名空间已经部署了 `except: [169.254.169.254/32]` 的阻断策略，为什么业务 Pod 仍有可能访问到云节点元数据服务？AWS IMDSv2 与 `NetworkPolicy` 各自能挡住哪类风险？

    > ✅ **查看参考答案**
    > 至少存在两种绕过场景：① **多条 Egress 策略并集覆盖**：`NetworkPolicy` 只有白名单并集（OR）语义而无显式 `Deny`，若同命名空间存在另一条未排除 `169.254.169.254/32` 的 `cidr: 0.0.0.0/0` 策略，会直接把元数据地址重新放通；② **`hostNetwork: true` Pod** 绕过 CNI Pod 网桥，不受 `NetworkPolicy` 约束（§10.3.4）。纵深分工：**AWS IMDSv2** 通过强制 `PUT` 会话令牌与 `http-put-response-hop-limit=1` 挡住普通 GET 型 SSRF 和容器转发；**`Egress` `NetworkPolicy`** 在 CNI 网络层直接丢弃普通 Pod 发往 `169.254.169.254/32` 的所有流量（包括通过 `metadata.google.internal` 域名解析后的流量）。


> 🎯 **CKA / CKAD / CKS 考点标注**
>
> - **CKA 域 3（服务与网络 · 20%）**：编写 **`GatewayClass` / `Gateway` / `HTTPRoute`**（新版 CKA 高频 3–5 题：路径/域名路由、URLRewrite、TLS、流量迁移）、编写 `NetworkPolicy`（区分 AND vs OR、放行 DNS）
> - **CKAD 域 5（服务与网络 · 20%）**：快速编写 `networking.k8s.io/v1` `Ingress`（`kubectl create ingress` 速写、`ingressClassName`、`pathType: Exact/Prefix` 多路径路由）与 `NetworkPolicy` 隔离
> - **CKS 考点联动（域 1 + Ingress/TLS 15%）**：用 `openssl` / `kubectl create secret tls` 创建 `kubernetes.io/tls` Secret（注意 SAN 扩展），配置 `Ingress` `spec.tls` 实现 HTTPS TLS 终止并用 `curl --cacert` / `openssl s_client` 核对证书；避免新装已 EOL 的 `ingress-nginx`；掌握通过 `NetworkPolicy` Egress `ipBlock.except` 阻断 `169.254.169.254/32` 云元数据端点并配合 IMDSv2 / `Metadata-Flavor` 纵深防护
> - **排障联动（CKA 域 5，30%）**：Gateway/HTTPRoute 404/502（`ResolvedRefs=False`）、Ingress `ingressClassName` 不匹配或 TLS 证书 SAN/域名不匹配、NetworkPolicy 误拦超时、漏放行 DNS 或并集覆盖 IMDS 阻断


---

# 第 11 章 持久化存储与 CSI

> **版本基线**：Kubernetes v1.38（CSI v1 · Snapshot v1） ｜ **认证标签**：Core · CKA · CKAD ｜ **建议学时**：5 学时（理论 2h + 实验 3h） ｜ **前置章节**：第 4 章 · 第 5 章 · 第 9 章 ｜ **配套实验**：实验 11 持久化存储（Lab 1–7，核心 Lab 1–4） ｜ **考核域覆盖**：CKA 域 4 存储（10%） / CKAD 域 4（25% · 含 PVC）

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

> 💡 **核心认知**
> Kubernetes 存储体系的演进脉络是：**Volume（单机挂载抽象） → PV/PVC（集群级供需解耦） → StorageClass + CSI（云原生自动化与生态标准）**。每一层都在屏蔽下一层的复杂性。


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

> ⚠️ **生产避坑：Volume 仍是“单机思维”**
> `emptyDir` 与 `hostPath` 都无法让数据“跟着 Pod 跨节点迁移”。在多节点生产集群中，业务应用几乎从不直接写 `hostPath`，而是统一通过 **PVC** 申请集群级持久化存储。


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

> ⚠️ **生产避坑：不写 `storageClassName` vs 写成 `\"\"`**
> 这是实验 11 Lab 3 最经典的实测坑：**当集群存在默认 StorageClass 时**，PVC 若**省略** `storageClassName` 字段，准入控制器会自动填入默认存储类名称并触发**动态供应**，根本不会去绑定管理员手工创建的 PV！若想强制走静态绑定，**必须显式写上 `storageClassName: ""`**（空字符串）。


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

> ℹ️ **排障关联：PVC 一直处于 `Pending`**
> 第一时间执行 `kubectl describe pvc <name>` 查看底部 `Events`：常见提示包括 `no persistent volumes available for this claim and no storage class is set`（静态无匹配 PV）或 `waiting for first consumer to be created before binding`（注意：如果是 `WaitForFirstConsumer`，**没有 Pod 引用时 PVC 处于 Pending 属于完全正常现象！**）。若看到容量/模式不符，逐项核对上述四项匹配条件。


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

> ⚠️ **重要边界：PVC 只能扩容、严禁缩容**
> Kubernetes 原生**不支持缩小 PVC 容量**（缩减块设备极易破坏文件系统索引导致静默丢数据）。如果误把 `5Gi` 改成了 `500Gi`，唯一安全回退路径是新建小容量 PVC，将业务数据同步过去后再切换挂载。此外，v1.34+ 已转正的 **`VolumeAttributesClass`** 进一步支持在线变更卷的 IOPS/吞吐量性能档位（如 gp2 → gp3），而无需重建卷。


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

> 🔧 **真实生产排障微案例：StatefulSet `volumeClaimTemplates` 扩容报错拒绝更新**
> **现象**：某核心订单库的 MySQL `StatefulSet`（3 副本，`data-mysql-0/1/2`）磁盘使用率达 88%。值班工程师直接修改 YAML 中的 `spec.volumeClaimTemplates[0].spec.resources.requests.storage` 从 `50Gi` 改为 `100Gi` 并执行 `kubectl apply`，API Server 立刻报错拒绝：
> `The StatefulSet "mysql" is invalid: spec: Forbidden: updates to statefulset spec for fields other than 'replicas', 'ordinals', 'template', 'updateStrategy', 'persistentVolumeClaimRetentionPolicy' and 'minReadySeconds' are forbidden`
>
> **根因**：`StatefulSet` 的 `volumeClaimTemplates` 字段属于**不可变字段（Immutable）**——直接 `apply` 修改模板会被 API Server 校验拦下；同时，单纯手动扩大现有 3 个 PVC 虽能救急，却会导致以后扩容 `replicas: 4` 时新建出来的 `data-mysql-3` 依然只有 `50Gi`！
>
> **生产标准无损修复三步法**（零业务中断、不删 Pod）：
>
> 1. **先扩现有全部 PVC**：逐个对 `data-mysql-0`、`data-mysql-1`、`data-mysql-2` 执行 `kubectl patch pvc ...` 扩容至 `100Gi`，确认状态全部完成扩容。
> 2. **仅删除 StatefulSet 控制器壳子（保留运行中 Pod！）**：
>    `kubectl delete statefulset mysql --cascade=orphan`
>    （关键参数 `--cascade=orphan` 让 Pod 变为孤儿继续在线提供数据库服务，绝不中断连接！）
> 3. **用新模板重建 StatefulSet**：修改 YAML 的 `volumeClaimTemplates` 为 `100Gi` 后重新 `kubectl apply -f mysql-sts.yaml`。新 StatefulSet 会立即重新认领已有的 3 个 Pod 和 3 个 `100Gi` PVC，未来新增副本也统一为 `100Gi`。
>
> > **衍生避坑**：遇到 `RWO` 云盘的 Deployment 滚动更新（`RollingUpdate`）时，新 Pod 若调度到另一台节点会报 `Multi-Attach error for volume`，因为旧 Pod 仍占着云盘！单副本 `RWO` 应用务必将更新策略设为 `strategy.type: Recreate`（先卸旧盘再挂新盘）。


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

    > ✅ **查看参考答案**
    > 不在。容器运行时写入发生在镜像最顶层的可写层，Pod 删除即可写层一起消失，文件全部丢失（§11.1.1）。`emptyDir`：Pod 存在期间数据都在（内部容器重启不丢），但 **Pod 删除即清空**，调度到别的节点也是全新的空目录；`hostPath`：数据保存在节点宿主机磁盘上，Pod 删了数据还在，但**只在该节点**——Pod 漂移到其他节点就找不到原数据了（§11.2）。


2. PV 与 PVC 各自是谁创建的？为什么应用只写 PVC 不写 PV？

    > ✅ **查看参考答案**
    > PV 由管理员手工创建，或由 StorageClass 动态自动创建；PVC 由应用团队声明（§11.3.1）。这是典型的供需解耦设计：应用只声明“需要多大空间、什么访问模式”，完全不用关心底层是本地盘、NFS 还是云盘；换环境或换存储时无需修改应用 YAML，同时管理员还能统一管控存储池、容量与回收策略。


3. PVC 一直 `Pending`，可能的原因有哪些（至少三个）？怎么排查？

    > ✅ **查看参考答案**
    > 常见原因至少有四个：① 静态绑定时没有满足容量或存在状态的 `Available` PV；② 访问模式不匹配（如 PVC 要 `RWX` 而 PV 只有 `RWO`）；③ `storageClassName` 不一致（集群有默认 StorageClass 时，PVC 省略该字段会走动态供应而不匹配手工 PV，静态绑定必须写 `storageClassName: ""`）；④ 使用了 `WaitForFirstConsumer` 模式且尚未创建引用该 PVC 的 Pod（此时属于正常等待）。排查方法：执行 `kubectl describe pvc <name>` 查看底部 `Events` 信息，并逐项核对 PV 与 SC 配置（§11.3.3、§11.3.4）。


4. `local-path` 的 PV 为什么必须是 `WaitForFirstConsumer` 绑定模式？

    > ✅ **查看参考答案**
    > 因为 `local-path` 的 PV 本质是某一台节点上的本地目录，属于节点本地存储（§11.4.2）。若采用 `Immediate` 立即绑定，PVC 创建瞬间就可能在任意节点创建了 PV，等后续 Pod 调度时因资源/亲和性落到其他节点，就会导致 Pod 与数据不在同一台机器上而无法启动；`WaitForFirstConsumer` 会等第一个引用它的 Pod 完成调度选点后，再在该节点精准创建 PV 并绑定。


5. 一个 3 副本应用要共享同一个 PVC，`local-path` 行吗？应该用什么方案？

    > ✅ **查看参考答案**
    > 不行。`local-path` 只支持 `RWO`（单节点读写），且数据仅在创建它的单台节点上，无法满足跨节点多副本共享同一 PVC（§11.5.1）。应改用支持 `RWX` 的共享存储方案：自建环境常用 NFS 或 Rook-Ceph（CephFS），公有云可使用云文件存储（如 EFS/NAS/Azure Files）；如果共享的是图片、附件等非结构化文件，最佳实践是改造为对象存储（S3/OSS/MinIO）（§11.5.2）。


6. 为什么说“水平扩展的前提是存储可共享”？StatefulSet 遇到需要扩容 `volumeClaimTemplates` 时应该如何无损处理？

    > ✅ **查看参考答案**
    > 无状态/共享型应用水平扩展时，新增副本往往被调度到不同节点；如果存储绑定在单节点（如 `local-path`），新节点上的副本就读不到共享数据，扩展便失去意义（§11.5.1）。对于每副本独占盘的 StatefulSet，直接修改 `volumeClaimTemplates` 会被 API Server 以不可变字段拒绝；正确无损步骤是：① 逐个 `patch` 现有 PVC 扩容（依赖 `allowVolumeExpansion: true`）；② `kubectl delete sts <name> --cascade=orphan` 仅删控制器保留运行中 Pod；③ 更新 YAML 的 `volumeClaimTemplates` 后重新 `apply` 接管现有 Pod（§11.4.6）。


> 🎯 **CKA 考点标注（域 4：存储 · 权重 10%）**
>
> - **必考操作**：`kubectl apply -f pv.yaml / pvc.yaml`、`kubectl get pv,pvc,sc`、`kubectl describe pvc <name>` 查看绑定事件、`kubectl patch pvc` 在线扩容、通过 `VolumeSnapshot` 创建/恢复 PVC
> - **必考机制**：PV/PVC 一对一绑定条件（容量/模式/`storageClassName: ""`）、四大访问模式（`RWO`/`ROX`/`RWX`/`RWOP`）、回收策略（`Retain` vs `Delete`）、StorageClass（`provisioner`/默认类/`WaitForFirstConsumer`/`allowVolumeExpansion`）
> - **高频场景题**：为应用配置持久化（静态 vs 动态）、将 PVC 挂入 Pod 特定路径、扩容现有 PVC 与 StatefulSet 模板、多副本共享存储选型
> - **排障联动（域 5，30%）**：PVC `Pending`（查 Events 匹配条件）、Pod `FailedMount`、`Multi-Attach error`（单副本 RWO 改 `Recreate` 策略）


---

# 第 12 章 认证、授权（RBAC）与 ServiceAccount 最小权限

> **版本基线**：Kubernetes v1.38（RBAC v1 · TokenRequest） ｜ **认证标签**：Core · CKA · CKAD · CKS ｜ **建议学时**：5 学时（理论 2h + 实验 3h） ｜ **前置章节**：第 11 章 持久化存储与 CSI ｜ **配套实验**：实验 12 认证、授权与 Headlamp 可视化（Lab 1–8） ｜ **考核域覆盖**：CKA 域 1 / CKAD 域 4 / CKS 域 1–2（认证、RBAC 与最小权限）

> 本章讲解 Kubernetes 安全模型的**前两道门**：**认证（你是谁）** 与 **授权（你能干什么）**——打通它们，就彻底理解了“为什么证书有效、能连上集群，却被提示 `Forbidden` 不让操作”这一核心现象。配套 [实验 12“认证、授权与 Headlamp 可视化”](../manual/12-authentication-and-authorization.md)（Lab 1–8）；第三道门（准入控制与容器加固）将在第 13 章展开。全章基于 **Kubernetes v1.38**。

## 学习目标

学完本章，你应该能够：

1. 准确画出 API Server 的“三道门”请求安全链路（认证 → 授权 → 准入），辨析 `401` 与 `403` 的根因差异
2. 区分两种身份主体（`User` 面向人、`ServiceAccount` 面向程序）以及三种主流认证链路（X.509 双向认证、OIDC 企业 SSO、Bound SA Token）
3. 解释为什么 v1.24+ 取消自动生成长期静态 Secret Token，掌握 `TokenRequest` API（`kubectl create token` 与 `projected` 卷）机制
4. 完整掌握 RBAC 四对象（`Role` / `ClusterRole` / `RoleBinding` / `ClusterRoleBinding`）及其交叉组合的生效范围规则
5. 熟练编写自定义 `rules`（`apiGroups` / `resources` / `verbs`），熟练规避核心组误写 `core`/`v1` 等常见错误
6. 基于最小权限原则（Least Privilege）为开发、运维、CI/CD 与应用 Pod 设计 RBAC 授权矩阵
7. 熟练使用 `kubectl auth can-i` 进行权限预演、审计与生产 `403 Forbidden` 排障
8. 掌握 **CKS 域 2 ServiceAccount 最小化加固**（禁用 `default` SA、关闭 `automountServiceAccountToken: false`）与 **RBAC 逆向权限审计收紧流程**

---

## 12.1 安全模型总览：API Server 的三道门

第 2 章 §2.4.1 讲过 `kube-apiserver` 是集群唯一的星型入口，所有 `kubectl` 命令、控制器调和与 Pod 内部调用都必须穿过它的安全关卡，展开后即为**三道门**：

<!-- 原 ASCII 图已转为 Mermaid -->

```mermaid
flowchart LR
    req[/"客户端请求\n(kubectl / Pod / 控制器)"/] --> auth["① 认证\nAuthentication\n你是谁？"]
    auth --> authz["② 授权\nAuthorization (RBAC)\n你能干什么？"]
    authz --> admit["③ 准入控制\nAdmission (第 13 章)\n请求内容合法吗？"]
    admit --> etcd[("持久化写入 etcd")]

    auth -. "身份无效" .-> d1["401 Unauthorized"]
    authz -. "权限不足" .-> d2["403 Forbidden"]
    admit -. "策略拦截" .-> d3["Forbidden / 策略不符"]

    style auth fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style authz fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style admit fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style etcd fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style d1 fill:#FDECEA,stroke:#D94F4F
    style d2 fill:#FDECEA,stroke:#D94F4F
    style d3 fill:#FDECEA,stroke:#D94F4F
```

> 读图要点：**三道门严格串行、各有独立拒绝出口**。请求只有连过三关才能落盘到 `etcd`。“能连上集群但报错不让操作”，就是第一道门（认证）通过了，但被第二道门（授权）或第三道门（准入）拦了下来。

| 关卡 | 核心问题 | 失败状态码 | 代表机制 | 对应实验 |
|:---:|:---|:---:|:---|:---|
| ① 认证 | 你是谁？ | `401 Unauthorized` | X.509 证书 / OIDC / SA Token | 实验 12 Lab 1–2 |
| ② 授权 | 你能干什么？ | `403 Forbidden` | RBAC / Node / Webhook | 实验 12 Lab 3–7 |
| ③ 准入 | 请求本身合法吗？ | `Forbidden` / 校验错误 | LimitRange / ResourceQuota / PSA / CEL 策略 | 实验 13 Lab 1–4（第 13 章） |

> 💡 **核心认知**
> Kubernetes 权限排障的第一步，永远是先看错误发生在哪一道门：`Unauthorized` 查凭据与证书（认证）；`is forbidden: User ... cannot ...` 查 RBAC 绑定（授权）；`violates PodSecurity` / `exceeded quota` 查策略与配额（准入）。


---

## 12.2 认证：你是谁（Authentication）

### 12.2.1 两种身份主体与用户组

Kubernetes 将访问者清晰划分为两类主体：

| 身份类型 | 面向对象 | 是否存在 K8s 资源对象 | 典型凭据 | 内部用户名格式 |
|:---|:---|:---:|:---|:---|
| **`User`（普通用户）** | 人类（管理员、开发者） | **否**（无 `User` 对象，属外部概念） | X.509 客户端证书 / OIDC JWT | 证书 `CN` 或 Token `sub`（如 `train`、`alice`） |
| **`ServiceAccount`（SA）** | 程序（Pod 内进程、CI/CD） | **是**（命名空间级对象） | 短期签发 Bearer JWT Token | `system:serviceaccount:<ns>:<sa名>` |

> **关键认知**：不要试图去执行 `kubectl get users`——Kubernetes 压根不维护内部用户数据库！集群只认“可信签发方颁发的凭据”。

### 12.2.2 三大主流认证链路全景

生产集群中最常协同工作的三条认证路径（X.509 双向认证、OIDC 企业 SSO、Bound SA Token）汇总如下：

```mermaid
flowchart TB
    subgraph P1["路径 A：X.509 双向 TLS（管理员 / 系统组件）"]
        u1[/"kubectl / kubelet"/] --> c1["出示客户端证书\nCN=用户名, O=用户组"]
        c1 --> v1["API Server 用集群 CA 校验签名"]
    end

    subgraph P2["路径 B：OIDC 企业单点登录（生产大量人员首选）"]
        u2[/"企业员工"/] --> sso["Keycloak / Dex / Okta\nMFA 登录换 ID Token (JWT)"]
        sso --> v2["API Server OIDC 认证器\nJWKS 验签 + 提取 username/groups"]
    end

    subgraph P3["路径 C：Bound SA Token（Pod 内程序 / v1.24+ 标准）"]
        pod[/"业务 Pod"/] --> tr["kubelet 调 TokenRequest API\n按 audience 与有效期动态签发 JWT"]
        tr --> v3["API Server 用 sa.pub 验签\n绑定 Pod UID 生命周期"]
    end

    v1 & v2 & v3 --> out(["统一输出 UserInfo:\nusername + groups\n移交 RBAC 授权模块"])

    style P1 fill:#E8F4FD,stroke:#4A90D9
    style P2 fill:#FFF3E0,stroke:#E08A3C
    style P3 fill:#E8F8E8,stroke:#5BA85B
    style out fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
```

> 读图要点：**无论走哪条认证路径，终点都是提取出统一的 `UserInfo`（用户名 + 用户组 + 扩展属性）**，然后无缝交给下一关（RBAC 授权模块）。RBAC 根本不关心你是用证书登录还是用 OIDC 登录的。

### 12.2.3 路径 A：X.509 客户端证书认证与 CSR API

第 3 章 `kubeadm init` 时生成了集群根 CA（`/etc/kubernetes/pki/ca.crt` 与 `ca.key`）。管理员签发用户证书的核心逻辑：

1. **生成私钥与签名请求（CSR）**：将证书主题中的 **`CN`（Common Name）设为用户名**（如 `CN=train`），**`O`（Organization）设为用户组**（如 `O=devs`，可多个）。
2. **用集群 CA 签发**：签发方式有两种——离线直接用 `openssl` 调 `ca.key`（实验 12 Lab 2），或生产推荐的 **Kubernetes `CertificateSigningRequest`（CSR）API**（实验 12 Lab 2 补充：由管理员执行 `kubectl certificate approve` 在控制面安全签发，无需到处拷贝高危的 `ca.key`）。
3. **写入 kubeconfig**：将客户端证书/私钥与 CA 公钥、API Server 地址组装为 `cluster` + `user` + `context`。
4. **认证生效**：`kubectl` 发起 HTTPS 双向 TLS 连接，`kube-apiserver` 用 `ca.crt` 验证签名合法且未过期后，即直接将 `CN` 视为当前用户名、`O` 视为所属组。

> ⚠️ **生产避坑：证书无法“单张吊销”**
> Kubernetes 默认**不检查证书吊销列表（CRL / OCSP）**！一旦用 `ca.key` 给员工签发了一张 1 年有效期的个人证书（尤其是挂了 `O=system:masters` 的证书），员工离职时你几乎无法单独让这张证书失效，除非轮换整个集群根 CA。因此：**X.509 证书只适合极少数系统组件与应急 Break-Glass 管理员，绝不要给日常大批员工签发长期证书！**


**标准 `CertificateSigningRequest`（CSR API）审批示例（实验 12 Lab 2 补充）**：

```yaml
apiVersion: certificates.k8s.io/v1
kind: CertificateSigningRequest
metadata:
  name: train-csr
spec:
  request: <base64 编码的 .csr 文件内容>
  signerName: kubernetes.io/kube-apiserver-client   # 签发供 API Server 客户端认证的证书
  expirationSeconds: 86400                          # 可控短期有效期（例如 1 天）
  usages:
  - client auth
```

提交后由具备权限的管理员审批：`kubectl certificate approve train-csr`，再从 `.status.certificate` 解码提取已签发证书。这种方式全程**无需接触高危的 `ca.key` 私钥文件**。

### 12.2.4 路径 B：OIDC 企业单点登录（生产人员认证事实标准）

在真实企业中，人员认证几乎 100% 对接 **OIDC（OpenID Connect）**（如 Keycloak、Dex、Okta、Azure AD / Entra ID）：

- **传统配置参数**：在 `kube-apiserver` 上配置 `--oidc-issuer-url`、`--oidc-client-id`、`--oidc-username-claim`（如 `email` 或 `preferred_username`）与 `--oidc-groups-claim`（如 `groups`）。
- **现代增强：结构化认证配置（`StructuredAuthenticationConfiguration`，v1.34+ GA）**：通过 `--authentication-config` 加载 YAML 文件，原生支持**同时对接多个 OIDC 身份源**，还能使用 **CEL 表达式**对 Token 声明做校验、过滤与用户名映射（支持热加载变更，无需重启 API Server）：

```yaml
apiVersion: apiserver.config.k8s.io/v1
kind: AuthenticationConfiguration
jwt:
- issuer:
    url: https://sso.company.internal/realms/k8s
    audiences:
    - kubernetes-prod
  claimMappings:
    username:
      expression: "'oidc:' + claims.email"          # 统一加前缀，防止与系统内置账号重名冲突
    groups:
      expression: "claims.groups.map(g, 'corp:' + g)"
  claimValidationRules:
  - expression: "claims.email_verified == true"     # 拒绝未验证邮箱的账号登录集群
    message: "SSO 邮箱必须完成验证"
```

- **核心优势**：员工入职/离职/转岗只需在企业 SSO 中心修改组归属，**零接触 K8s 证书与 RBAC**，天然支持 MFA 双因素认证与短期 Token 自动刷新（客户端配合 `kubectl oidc-login` / `kubelogin` 插件）。

### 12.2.5 路径 C：Bound ServiceAccount Token（TokenRequest API，v1.24+ 标准）

**ServiceAccount（SA）** 是运行在集群内的 Pod 与 CI/CD 流水线的专属身份。自 **Kubernetes v1.24 起**，SA Token 机制发生了里程碑式的安全升级（在 **v1.38** 中已是绝对默认）：

| 对比维度 | 旧机制（v1.24 之前，已淘汰） | 新机制（TokenRequest API / Bound Token，v1.24+） |
|:---|:---|:---|
| 是否自动建 Secret | 自动创建一个 `kubernetes.io/service-account-token` Secret | **不再自动创建长期静态 Secret** |
| Token 有效期 | **永不过期**（泄露即永久沦陷） | **有时限**（`kubectl create token` 默认 **1 小时**；Pod 挂卷默认 1 小时并自动轮换） |
| 绑定范围（Binding） | 仅绑定 SA，可被拿到任意环境重放 | **绑定目标 Pod 对象与 UID + 指定 `audience`**（Pod 一删，Token 立即失效！） |
| 获取/挂载方式 | `kubectl describe secret` 拷贝明文 Token | 命令行用 `kubectl create token <sa>`；Pod 内通过 `projected` 卷自动注入 |

```bash
# 动态签发一个有效期为 1 小时的短期 JWT Token（v1.38 标准用法）
kubectl create token chengzh --namespace=default --duration=1h
```

在 Pod 清单中显式配置 **Bound Projected Token**（最小化权限暴露）：

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: api-client
spec:
  serviceAccountName: order-sa
  automountServiceAccountToken: false   # 安全最佳实践：关闭默认自动挂载，改为按需显式声明
  containers:
  - name: app
    image: registry.company.internal/order:v1.2
    volumeMounts:
    - name: kube-token
      mountPath: /var/run/secrets/tokens
      readOnly: true
  volumes:
  - name: kube-token
    projected:
      sources:
      - serviceAccountToken:
          path: token
          expirationSeconds: 3600       # 1 小时过期，kubelet 会自动无感轮换
          audience: https://kubernetes.default.svc.cluster.local
```

> 🎯 **安全基线提醒**
> 绝大多数普通业务 Pod（如 Nginx、前端、纯数据库）**根本不需要调用 `kube-apiserver`**！建议在 `ServiceAccount` 上设置 `automountServiceAccountToken: false`（实验与生产安全扫描常查此项），避免容器被入侵后攻击者顺手偷走 SA Token 发起横向探测。


### 12.2.6 `kubeconfig` 多上下文切换

同一个 `~/.kube/config` 文件可同时保管多个集群（`clusters`）、多个身份（`users`）与组合视角（`contexts`）：

```bash
kubectl config get-contexts                     # 列出全部上下文（带 * 为当前生效）
kubectl config use-context train@kubernetes     # 切换为普通用户 train 的视角
kubectl config set-context --current --namespace=prod   # 快速固定当前默认命名空间
```

---

## 12.3 授权：你能干什么（RBAC） ⭐

### 12.3.1 RBAC 四对象关系与核心原则

**RBAC（Role-Based Access Control，基于角色的访问控制）** 是 Kubernetes 默认且唯一的生产标准授权模型。其核心由“权限定义 + 绑定关系 + 主体对象”组成：

```mermaid
flowchart LR
    subgraph SUB["Subject（谁？）"]
        U["User\n例如 train"]
        G["Group\n例如 devs"]
        SA["ServiceAccount\nsystem:serviceaccount:dev:ci"]
    end

    subgraph BIND["Binding（怎么绑？决定生效范围！）"]
        RB["RoleBinding\n（仅在所属 Namespace 生效）"]
        CRB["ClusterRoleBinding\n（全集群生效）"]
    end

    subgraph ROLE["Role（能干什么？定义 rules）"]
        R["Role\n（命名空间级资源）"]
        CR["ClusterRole\n（全集群 / 集群级资源\n如 Node / PV / Namespace）"]
    end

    U & G & SA --> RB & CRB
    RB -->|"允许绑定"| R
    RB -->|"允许绑定\n（权限被收窄到本 ns！）"| CR
    CRB -->|"允许绑定"| CR
    CRB -. "❌ 禁止绑定（报错）" .-> R

    style SUB fill:#FFF3E0,stroke:#E08A3C
    style BIND fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style ROLE fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：**`Role` / `ClusterRole` 定义“权限清单”，`RoleBinding` / `ClusterRoleBinding` 决定“生效范围”**。最常考也最实用的技巧是 **`RoleBinding` 引用 `ClusterRole`**——例如全公司共用一个内置的只读 `ClusterRole: view`，但分别在 `team-a` 命名空间用 `RoleBinding` 绑给 A 团队，权限就只落在 `team-a` 内！

### 12.3.2 交叉组合生效范围矩阵（必背）

| 角色类型 \ 绑定类型 | `RoleBinding`（命名空间级） | `ClusterRoleBinding`（集群级） |
|:---|:---|:---|
| **`Role`**（命名空间级） | ✅ 仅在该 `RoleBinding` 所在命名空间生效 | ❌ **非法组合**（API Server 直接拒绝创建） |
| **`ClusterRole`**（集群级） | ✅ **被收窄到该 `RoleBinding` 所在命名空间生效**（不含集群级资源） | ✅ **全集群生效**（全部命名空间 + `Node`/`PV`/`Namespace` 等） |

**实战模板：`RoleBinding` 引用 `ClusterRole`（跨团队隔离与复用最佳实践）**：

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: prod-readonly-and-ci-ref
  namespace: prod                              # 权限仅在本命名空间生效（关键！）
subjects:
- kind: Group
  name: corp:devs                              # OIDC 映射的企业研发组
  apiGroup: rbac.authorization.k8s.io
- kind: ServiceAccount
  name: deployer                               # 跨命名空间引用 ci 命名空间的 SA
  namespace: ci
roleRef:
  kind: ClusterRole                            # 复用集群级只读角色，但范围被 RoleBinding 锁死在 prod
  name: view
  apiGroup: rbac.authorization.k8s.io
```

> **易错提示**：给 `ServiceAccount` 授权时，`subjects[].namespace` 指的是 **SA 所在的命名空间**（如 `ci`），而 `metadata.namespace` 指的是**权限生效的目标命名空间**（如 `prod`）——实验 12 与真实 CI/CD 排障中最常搞混的就是这两个 `namespace`！

### 12.3.3 `Group` 用户组与内置特殊组

生产中很少把权限逐个绑给个人，而是绑定给 **Group（组）**：

- **来源**：X.509 证书中的 `O` 字段（如 `CN=train, O=devs`），或 OIDC JWT 中的 `groups` 声明。
- **高频内置特殊组**：
    - `system:masters`：无条件拥有 `cluster-admin` 超级权限的最高组（`kubeadm` 生成的 `admin.conf` 即属此组；**注意：该组直接绕过 RBAC 鉴权，绝不滥用！**）。
    - `system:serviceaccounts:<ns>`：代表某个命名空间里的所有 `ServiceAccount`。
    - `system:authenticated`：所有通过认证的合法用户。
    - `system:unauthenticated`：未认证匿名用户。

### 12.3.4 `rules` 三要素写法与 `ClusterRole` 聚合

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: dev-pod-reader
  namespace: dev
rules:
- apiGroups: [""]                           # 核心组（Pod / Service / ConfigMap / Secret 等）必须写空字符串 ""！
  resources: ["pods", "pods/log"]           # 资源名一律复数；子资源用斜杠（如 pods/log、pods/exec）
  verbs: ["get", "list", "watch"]           # 动作动词（仅读）
- apiGroups: ["apps"]                       # Deployment / StatefulSet / DaemonSet 所在组
  resources: ["deployments", "deployments/scale"]
  verbs: ["get", "list", "watch", "patch", "update"]
- apiGroups: ["batch"]                      # Job / CronJob 所在组
  resources: ["jobs"]
  verbs: ["get", "list", "watch", "create", "delete"]
  resourceNames: ["nightly-report"]         # 可选：进一步精细限定到某个具体对象名
```

- **`apiGroups`（最易错）**：核心 API 组用 **`""`（空字符串）**，其他常用组有 `"apps"`、`"batch"`、`"networking.k8s.io"`、`"storage.k8s.io"`、`"gateway.networking.k8s.io"`。不确定时**永远先查 `kubectl api-resources` 的 `APIGROUP` 列**！
- **`resources`**：必须用**复数小写**，常见子资源有 `pods/log`（查日志）、`pods/exec`（进容器）、`pods/portforward`（端口转发）。
- **`verbs`**：常见动词为 `get`、`list`、`watch`、`create`、`update`、`patch`、`delete`、`deletecollection`（慎用 `*` 通配符）。

> **进阶机制：`ClusterRole` 聚合（AggregationRule）**：内置的 `admin`、`edit`、`view` 角色本身使用了 `aggregationRule` 标签选择器。当你安装新 CRD（如 Envoy Gateway 的 `HTTPRoute`）时，控制器自带的子 `ClusterRole` 只要打上 `rbac.authorization.k8s.io/aggregate-to-view: "true"` 标签，其权限就会自动汇总进集群 `view` 角色，无需人工改内置角色！

### 12.3.5 内置高频角色速查

| 内置 ClusterRole | 典型能力 | 生产使用建议 |
|:---|:---|:---|
| `cluster-admin` | 全集群无限制超级权限（含 RBAC 与 CRD） | **严格限制**：仅限集群平台管理员或应急运维 |
| `admin` | 某命名空间内几乎全权（含创建 `Role`/`RoleBinding`） | 配合 `RoleBinding` 授予业务团队 Namespace 负责人 |
| `edit` | 命名空间内读写业务资源（含 **Secrets**，但不可改 RBAC） | 配合 `RoleBinding` 授予受信任开发者（注意 Secret 读取风险） |
| `view` | 命名空间内只读（**默认不含 Secrets** 读取权限） | 配合 `RoleBinding` 授予日常开发者/只读排查账号首选 |

### 12.3.6 认证 ≠ 授权（核心辨析）

```text
证书合法 / Token 有效（认证通过） ≠ 允许执行操作（授权通过）

典型场景（实验 12 Lab 2 / Lab 3）：
  ① 为 train 签发合法证书并切好 context → 能连通 kube-apiserver（401 已消除）
  ② 执行 kubectl get pods → 报错：
     Error from server (Forbidden): pods is forbidden: User "train" cannot list resource "pods" in API group "" in the namespace "default"
     （原因：train 身上没有任何 Role/ClusterRole 绑定）
  ③ 创建 RoleBinding 或 ClusterRoleBinding → 权限毫秒级即时生效，无需重启任何组件！
```

---

## 12.4 最小权限设计矩阵与 `kubectl auth can-i` 排障

### 12.4.1 最小权限设计矩阵（Least Privilege）

RBAC 遵循**纯白名单、无显式 Deny（拒绝）规则**的哲学——你赋予的每一条 `rules` 都会做并集叠加，无法用“另一条规则收回”。生产推荐设计矩阵如下：

| 角色 / 场景 | 绑定方式 | 推荐角色 / 核心权限 | 明确禁止的高危权限 |
|:---|:---|:---|:---|
| 普通研发（日常排查） | `RoleBinding`（业务 ns） | 内置 `view` + 必要时追加 `pods/log` | 禁读 `secrets`、禁 `pods/exec`、禁改生产配置 |
| 值班 SRE（应急排障） | `RoleBinding`（按需） | `edit`（剔除或审计 `secrets`）+ `pods/exec` | 避免长期常驻 `cluster-admin` |
| 业务团队 Namespace 管理员 | `RoleBinding`（团队 ns） | 内置 `admin` | 无权修改 `ClusterRole`、`Node`、`PV`、`Namespace` |
| CI/CD 流水线 SA | `RoleBinding`（目标 ns） | 自定义 `Deployer`（仅 `deployments`/`services`/`httproutes` 的 CRUD） | 禁 `cluster-admin`、禁操作 `kube-system`、禁 `impersonate` |
| 监控采集 SA（Prometheus） | `ClusterRoleBinding` | 自定义只读（`nodes`/`services`/`endpointslices`/`pods` 的 `get/list/watch`） | 禁一切写操作、禁读 `secrets` |
| 普通业务 Pod SA | 不绑定任何角色 | **`automountServiceAccountToken: false`** | 默认零 API 权限 |

> ⚠️ **隐藏提权风险（CKA / 安全审计必看）**
> 授出以下任意权限都等价于间接交出集群超级控制权，生产务必严审：① `bind` / `escalate` 权限（可给自己绑 `cluster-admin`）；② `impersonate` 权限（可冒充任何用户）；③ 写 `secrets` / `pods` 的权限（若能建特权 Pod 挂宿主机根路径或 `kube-system` 命名空间，即可夺取控制面）；④ `certificatesigningrequests/approval`（可自签 `system:masters` 证书）。


### 12.4.2 权限验证利器：`kubectl auth can-i`

不用切换 kubeconfig、也不必真的冒险执行危险删除，即可直接向 `SubjectAccessReview` 接口询问权限：

```bash
# 1. 检查当前身份能否在 prod 命名空间创建 Deployment
kubectl auth can-i create deployments -n prod

# 2. 模拟普通用户或用户组（--as / --as-group）
kubectl auth can-i get pods/log -n dev --as=train --as-group=devs

# 3. 模拟某个 ServiceAccount（必须写全 system:serviceaccount:<ns>:<name>）
kubectl auth can-i list secrets -n prod --as=system:serviceaccount:ci:deployer

# 4. 一次性列出某个身份在指定命名空间的完整权限清单
kubectl auth can-i --list -n dev --as=train
```

### 12.4.3 ServiceAccount 最小化与 RBAC 逆向权限审计收紧（CKS 域 2）

在 CKS 实战与真实安全巡检中，除了“从零配对权限”，更常见的是**治理存量过度授权**：随手使用 `default` SA、默认自动挂载 Token、以及图省事给应用绑了 `cluster-admin` 或通配符 `*` 权限。

#### 1. 谨慎使用 ServiceAccount 的三条硬基线

1. **禁用 `default` SA 承载业务**：每个命名空间都会自动生成一个 `default` SA，任何未显式指定 `serviceAccountName` 的 Pod 都会默认挂上它。**严禁**给 `default` SA 或 `system:serviceaccounts` 组绑定任何角色；否则该命名空间里任意一个被入侵的普通 Pod 都能借 `default` Token 发起提权。
2. **关闭 `automountServiceAccountToken: false`**：绝大部分 Web/DB Pod 根本不需要调用 `kube-apiserver`。应在 `ServiceAccount` 级别默认设为 `false`（或在 Pod 级别显式覆盖）：
   - **生效时机提示**：修改 SA 的 `automountServiceAccountToken: false` **仅对后续新建的 Pod 生效**，已运行的老 Pod 会继续保留原挂载目录 `/var/run/secrets/kubernetes.io/serviceaccount/`，直到重建滚动。
   - **优先级规则**：若 SA 设为 `false`，而某个确实需要调 API 的 Pod 在 `spec.automountServiceAccountToken` 显式设为 `true`，则以 **Pod 级别为准**。
3. **最小化新建专用 SA**：每个需要访问 API Server 的工作负载独立创建一个语义清晰的 SA（如 `order-metrics-sa`），并按需配合 `projected` 卷（§12.2.5）签发短期、限定 `audience` 的 Token。

#### 2. RBAC 逆向权限审计与收紧闭环

面对历史遗留集群，应遵循“**盘点高危绑定 → 核实真实权限 → 建最小新角色 → 验收后删旧绑定**”四步闭环：

```mermaid
flowchart LR
    s1["① 逆向排查高危绑定\ncluster-admin / 通配符 *\nsecrets / impersonate / bind"] --> s2["② 核验实际有效权限\nkubectl auth can-i --list\n--as=system:serviceaccount:ns:sa"]
    s2 --> s3["③ 新建最小权限 Role/Binding\n精确 apiGroups / resources / verbs"]
    s3 --> s4["④ 删除旧高危绑定并复验\n（切记 roleRef 不可变\n且 RBAC 按并集生效！）"]

    style s1 fill:#FDECEA,stroke:#D94F4F
    style s2 fill:#FFF3E0,stroke:#E08A3C
    style s3 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style s4 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：**RBAC 是纯并集（OR）授权，只要旧的高危 `ClusterRoleBinding` / `RoleBinding` 还留着一天，新建的最小权限角色就毫无收紧效果**；同时 `roleRef` 为不可变字段，无法通过 `kubectl apply` 原地改成新角色，必须先建新绑定、确认可用后**显式删除旧高危绑定**。

常用逆向审计排查命令（排除正常 `system:*` 控制面绑定后，重点审查业务 User 与 SA）：

```bash
# 1. 查找所有绑定了 cluster-admin 的高危 ClusterRoleBinding 与 RoleBinding
kubectl get clusterrolebindings -o json | jq -r '
  .items[] | select(.roleRef.name=="cluster-admin")
  | "\(.metadata.name)\t->\t\(.subjects // [] | map("\(.kind):\(.namespace // "-"):\(.name)") | join(","))"'

# 2. 查找包含通配符 "*"（apiGroups / resources / verbs 任一为 "*"）的自定义 Role
kubectl get roles -A -o json | jq -r '
  .items[] | select(.rules[]? | ((.apiGroups // []) + (.resources // []) + (.verbs // [])) | index("*"))
  | "\(.metadata.namespace)/\(.metadata.name)"'
```

### 12.4.4 真实生产排障微案例

> 🔧 **真实生产排障微案例：CI/CD 流水线部署 `prod` 突然全线报 `403 Forbidden`**
> **现象**：新接入 GitLab CI 的发布流水线使用 `ci` 命名空间的 `ServiceAccount: deployer`，执行 `kubectl apply -n prod -f deploy.yaml` 时报错：
> `Error from server (Forbidden): error when retrieving current configuration: deployments.apps "order-api" is forbidden: User "system:serviceaccount:ci:deployer" cannot get resource "deployments" in API group "apps" in the namespace "prod"`
>
> **逐层排查流程**（耗时 2 分钟）：
>
> 1. **确认在哪道门**：报错含 `Forbidden` 且精准打印了用户名 `system:serviceaccount:ci:deployer` → 认证已通过，问题锁定在 **RBAC 授权**。
> 2. **精准复现验证**：
>    `kubectl auth can-i get deployments.apps -n prod --as=system:serviceaccount:ci:deployer` → 输出 `no`。
> 3. **核查绑定与规则**：检查 `kubectl get rolebinding -n prod -o wide` 发现管理员误将 `RoleBinding` 创建在了 `ci` 命名空间而非 `prod` 命名空间；且自定义 `Role` 中把 `apiGroups` 错写成了 `["core"]`（未写 `["apps"]`）！
> 4. **修复与复核**：将 `RoleBinding` 建在目标 **`prod` 命名空间**，`subjects` 中指定 `namespace: ci` + `name: deployer`；将 `Role` 里的 `deployments` 正确归入 `apiGroups: ["apps"]`。再次执行 `kubectl auth can-i` 返回 `yes`，CI 流水线立即恢复，**全程无需重启任何 Pod 或组件**。


#### 常见权限故障速查表

| 报错现象 / 提示 | 所属关卡 | 高概率根因 | 修复方向 |
|:---|:---:|:---|:---|
| `error: You must be logged in to the server (Unauthorized)` | ① 认证（`401`） | 证书/Token 过期、CA 不匹配、kubeconfig 指错用户 | 检查 `kubeadm certs check-expiration`、重新签发或更新 OIDC Token |
| `pods is forbidden: User "system:anonymous" cannot ...` | ① 认证未通过 | 请求未携带任何有效凭据，落入匿名身份 | 检查 kubeconfig `current-context` 或 `kubectl` 是否指定了错误配置文件 |
| `deployments.apps is forbidden: User "..." cannot get ...` | ② 授权（`403`） | 未绑定角色、绑定建错命名空间或 `apiGroups` 漏写 `"apps"` | 跑 `kubectl auth can-i --list --as=...` 核对绑定位置与 `rules` |
| `cannot create resource "pods/exec" in API group ""` | ② 授权（`403`） | 只给了 `pods` 权限，漏配子资源 `pods/exec` 或 `pods/log` | 在 `resources` 中显式补充子资源（如 `"pods/log"`、`"pods/exec"`） |
| `RoleBinding` 创建报错 `roleRef cannot be changed` | 对象约束 | `roleRef` 为不可变字段，无法通过 `apply` 直接切换绑定角色 | 删除旧 `RoleBinding` 后重新创建 |
| `ClusterRoleBinding` 引用 `Role` 被拒 | 对象约束 | 集群级绑定禁止引用命名空间级 `Role` | 改用 `RoleBinding`，或将角色升级为 `ClusterRole` |

> ℹ️ **延伸认知：`--authorization-mode=Node,RBAC` 中的 `Node` 授权器**
> 在 `kubeadm` 集群里，`kube-apiserver` 默认同时启用了 `Node` 与 `RBAC` 两种授权模式。**`Node` 授权器**是专门服务于各工作节点 `kubelet` 的隔离防线：它只允许某台节点上的 `kubelet` 读取/更新**调度到自己节点上的 Pod 所关联的 Secret、ConfigMap 与 PV**——即使某一台工作节点被攻击者彻底攻破，他也无法借此 `kubelet` 证书偷窥集群中其他节点上的生产 Secret！


---

## 12.5 实验演练指引

本章对应 [实验 12“认证、授权与 Headlamp 可视化”](../manual/12-authentication-and-authorization.md) Lab 1–8：

- **Lab 1（查看 Kubernetes 证书目录）**：观察 `/etc/kubernetes/pki/` 根 CA、etcd 独立 PKI 与 `admin.conf` 信任结构
- **Lab 2（生成用户证书及配置文件）**：签发 `train` 客户端证书并构建 kubeconfig，亲眼见证“认证通过但 `403 Forbidden`”（内附 CSR API 签发补充）
- **Lab 3（创建 ServiceAccount）**：验证 v1.24+/v1.38 下无自动长期 Secret，掌握 `kubectl create token` 签发短期 JWT
- **Lab 4（给用户授权）**：实践 `ClusterRoleBinding` 与自定义 `Role` 的 `rules` 三要素写法
- **Lab 5（给 ServiceAccount 授权）**：对比 `RoleBinding` 跨命名空间拒绝与命名空间内作用域隔离
- **Lab 6（综合演练：安装 Headlamp 并用 SA/Token 登录）**：用 Helm v4 部署 Headlamp，将 SA + RBAC + Token 串成完整登录鉴权闭环
- **Lab 7（`kubectl auth can-i` 权限验证，推荐）**：授权前后无风险查询权限状态，巩固排障标准动作
- **Lab 8（ServiceAccount 最小化与 RBAC 过度权限审计收紧，推荐）**：为 `default` SA 关闭 `automountServiceAccountToken: false` 并验证新建 Pod 挂载目录消失，再逆向排查并收紧误绑 `cluster-admin` 与通配符 `*` 的高危 SA

> **教学建议**：务必亲手执行 Lab 2 的 `Forbidden` 报错与 Lab 5 的跨命名空间拒绝，并在每一步授权前后都敲一次 `kubectl auth can-i`（Lab 7）对照变化；备考 CKS 的学员务必重点演练 Lab 8。

---

## 本章小结

- **三道门模型**：认证（`401` 你是谁） → 授权（`403` 你能干啥） → 准入（策略是否合法），严格依次放行。
- **认证三链路**：X.509 双向 TLS（适合少量管理员/组件，注意无 CRL 吊销）；OIDC 企业 SSO（生产人员认证事实标准，支持 `StructuredAuthenticationConfiguration`）；Bound SA Token（v1.24+ 默认短期 JWT、绑定 Pod UID，`kubectl create token` 动态签发）。
- **RBAC 四对象规则**：`Role`/`ClusterRole` 定权限内容，`RoleBinding`/`ClusterRoleBinding` 定生效范围；`RoleBinding` 绑 `ClusterRole` 会被收窄到本命名空间；`ClusterRoleBinding` **不能**绑 `Role`。
- **`rules` 三要素**：核心组 **`apiGroups: [""]`**（非 `core`/`v1`）、复数 `resources`（支持子资源如 `pods/log`）、精确 `verbs`；编写前先查 `kubectl api-resources`。
- **最小权限与逆向收紧**：白名单无 Deny；禁用 `default` SA 并关闭 `automountServiceAccountToken: false`（仅对新建 Pod 生效）；定期审计 `cluster-admin` 与通配符 `*` 绑定，新建最小角色并**显式删除旧高危绑定**。

**衔接下一章**：当一个用户通过了认证与授权，他提交的 YAML 就真的安全了吗？第 13 章走进安全模型的第三道门——**准入控制（含 PSA v1.38 与原生 CEL `ValidatingAdmissionPolicy`）** 与 **容器安全上下文**。

## 思考题

1. “签发一张用户证书”在 Kubernetes 里相当于“创建一个用户”——为什么？它给生产人员离职管理带来什么挑战？

    > ✅ **查看参考答案**
    > 因为 Kubernetes 没有内部“用户注册表”或 `User` 对象，身份完全通过客户端证书的 `CN`（用户名）和 `O`（用户组）识别，信任链就是集群 CA 签名（§12.2.1、§12.2.3）。因此用 CA 签发一张证书就等于建立了该身份。但由于默认没有 CRL/OCSP 吊销机制，证书一旦签发就难以单独作废（除非轮换根 CA），所以企业生产给大量员工管理身份应优先对接 **OIDC 企业 SSO**，而非手工签发长期证书（§12.2.4）。


2. v1.24 之前 ServiceAccount 会自动创建长期静态 Token Secret，为什么被官方改掉？新机制有哪些安全优势？

    > ✅ **查看参考答案**
    > 旧机制自动生成的 Secret Token 永不过期，且不绑定具体 Pod，一旦泄露就永远有效，危害极大（§12.2.5）。v1.24+（含 v1.38）改用 **TokenRequest API / Bound Token**：不再自动建长期 Secret，改由 `kubectl create token` 或 `projected` 卷动态签发短期 JWT（默认 1 小时并自动轮换），且 Token 绑定目标 Pod 对象/UID 与 `audience`——Pod 一旦销毁该 Token 立即失效，极大压缩了泄露窗口。


3. `Role` 与 `ClusterRole`、`RoleBinding` 与 `ClusterRoleBinding` 的四种交叉组合，生效范围分别是什么？

    > ✅ **查看参考答案**
    > ① `Role` + `RoleBinding`：仅在 `RoleBinding` 所在命名空间内生效；② `ClusterRole` + `RoleBinding`：权限范围**被限制在该 `RoleBinding` 所在命名空间内**（非常适合全公司共用 `view`/`edit` 模板分 ns 授权）；③ `ClusterRole` + `ClusterRoleBinding`：全集群生效（覆盖所有命名空间及 `Node`/`PV`/`Namespace` 等集群级资源）；④ `Role` + `ClusterRoleBinding`：**非法组合**，API Server 直接报错拒绝（§12.3.2）。


4. 自定义 `Role` 里 `apiGroups: [""]` 是什么意思？如果误写成 `apiGroups: ["core"]` 或 `apiGroups: ["v1"]` 会怎样？

    > ✅ **查看参考答案**
    > `apiGroups: [""]` 表示**核心 API 组**（Core Group），涵盖 `pods`、`services`、`configmaps`、`secrets`、`persistentvolumeclaims` 等最基础的资源（§12.3.4）。如果误写成 `"core"` 或 `"v1"`，RBAC 引擎匹配不到任何实际 API 组，规则形同虚设，请求依然返回 `403 Forbidden`。编写前养成好习惯：先运行 `kubectl api-resources` 核对 `APIGROUP` 列。


5. 用户 `train` 证书有效但执行 `kubectl get pods` 报 `Forbidden`——问题出在哪道门？怎么修复？

    > ✅ **查看参考答案**
    > 问题出在第二道门——**授权（RBAC）**（§12.3.6）。证书有效说明第一道门（认证）已通过，但 `train` 尚未绑定任何 `Role`/`ClusterRole`，因此被拒绝。修复方法：按最小权限创建对应绑定（如 `kubectl create rolebinding train-view -n default --clusterrole=view --user=train`，或按需授予自定义 `Role`），权限即时生效无需重启任何组件，随后用 `kubectl auth can-i get pods --as=train -n default` 验证返回 `yes`。


6. 给一个“只能看 `default` 命名空间 Pod 和日志”的账号，写出完整的 RBAC 方案（Role + Binding + 验证命令）。

    > ✅ **查看参考答案**
    > 使用命名空间级的 `Role` + `RoleBinding` 即可实现最小权限：
    >
    > 1. 创建角色：`kubectl create role pod-reader -n default --verb=get,list,watch --resource=pods,pods/log`（`pods/log` 是查看日志必需的子资源）；
    > 2. 创建绑定：`kubectl create rolebinding pod-reader-binding -n default --role=pod-reader --user=train`（若对象是 SA，则换为 `--serviceaccount=default:my-sa`）；
    > 3. 三向验证：`kubectl auth can-i get pods -n default --as=train`（应返回 `yes`）、`kubectl auth can-i get pods/log -n default --as=train`（`yes`）、`kubectl auth can-i get pods -n kube-system --as=train`（应返回 `no`，确认跨命名空间已隔离）。


7. 执行 `kubectl patch sa default -p '{"automountServiceAccountToken": false}'` 后，为什么已经运行着的 Pod 里依然能看到 `/var/run/secrets/kubernetes.io/serviceaccount/token`？另外，为什么收紧一个误绑 `cluster-admin` 的 SA 时不能只新建一个最小 `RoleBinding`？

    > ✅ **查看参考答案**
    > ① **SA 自动挂载只影响新建 Pod**：已运行的老 Pod 在启动阶段已完成 `projected` 卷挂载，必须滚动重建后 Token 目录才会消失（§12.4.3）；② **RBAC 按纯并集（OR）授权且 `roleRef` 不可变**：如果只新建最小 `RoleBinding` 而没有显式删除旧的 `cluster-admin` `ClusterRoleBinding`，该 SA 依然拥有全集群最高权限，收紧完全无效（§12.4.3）。


> 🎯 **CKA / CKAD / CKS 考点标注（认证、授权与 RBAC 高频必考）**
>
> - **必考操作**：`kubectl create role / clusterrole / rolebinding / clusterrolebinding`、`kubectl create token <sa>`、`kubectl auth can-i`（含 `--as` 与 `--as-group` 与 `--list`）、`kubectl config use-context`
> - **必考机制**：三道门（`401` vs `403` vs 准入）、RBAC 四对象交叉生效规则、`rules` 三要素（核心组 `""`、子资源如 `pods/log`）、v1.24+ Bound SA Token 机制与 `automountServiceAccountToken: false`
> - **CKS 域 2 专项**：禁用 `default` SA、关闭自动挂载 Token、逆向审计并删除 `cluster-admin` / 通配符 `*` / `impersonate` / `bind` / `escalate` 等过度授权绑定，按最小权限重建专用 SA 与 `Role`
> - **排障联动（域 5，30%）**：看到 `is forbidden: User ... cannot ...` 第一时间跑 `kubectl auth can-i --list --as=...` 定位是绑定缺失、命名空间建错还是 `apiGroups` 拼错


---

# 第 13 章 准入控制（PSA / CEL）与容器安全上下文

> **版本基线**：Kubernetes v1.38（PSA v1.38 · CEL GA） ｜ **认证标签**：Core · CKA · CKAD · CKS ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 12 章 认证、授权（RBAC）与 ServiceAccount 最小权限 ｜ **配套实验**：实验 13 准入控制（PSA / CEL）与容器安全（Lab 1–4） ｜ **考核域覆盖**：CKA 域 1 / CKAD 域 4 / CKS 域 1–2（准入策略与容器安全）

> 本章讲解安全模型的**第三道门**（准入控制）与**容器安全上下文加固**——第 12 章管“谁能访问集群”（认证与授权），本章管“提交的 YAML 合不合规、容器进程跑得安不安全”。全章基于 **Kubernetes v1.38**，涵盖 **Pod Security Admission（`v1.38` 版本锁定）**、原生 **ValidatingAdmissionPolicy（CEL 表达式准入策略，GA）**、`securityContext` 与私有仓库凭据 `imagePullSecrets`（软件供应链安全实操将在 **第 16 章《容器与软件供应链安全》** 深度展开）。配套 [实验 13“准入控制（PSA / CEL）与容器安全”](../manual/13-admission-and-container-security.md) Lab 1–4。

## 学习目标

学完本章，你应该能够：

1. 准确画出 `kube-apiserver` 准入控制完整流水线（Mutating → Schema 校验 → Validating → etcd），说清进程内准入与外部 Webhook 的本质差异
2. 掌握 **Pod Security Admission（PSA）** 三个安全级别（`privileged` / `baseline` / `restricted`）、三种动作与 **`v1.38` 版本标签锁定**的渐进落地策略
3. 掌握 **ValidatingAdmissionPolicy（CEL 表达式，GA）** 的核心原理，能独立编写可运行的策略清单与 `ValidatingAdmissionPolicyBinding`
4. 全面对比内置 PSA、原生 `ValidatingAdmissionPolicy`（CEL）与第三方策略引擎（Kyverno / OPA Gatekeeper），做出合理选型
5. 熟练配置 `securityContext` 核心加固字段（`runAsNonRoot` / `runAsUser` / `readOnlyRootFilesystem` / `capabilities` / `seccompProfile` / `appArmorProfile` / `hostUsers`），区分 Pod 级与容器级作用域
6. 解释 `imagePullSecrets` 私有仓库拉取凭据与 **Cosign / Sigstore 供应链镜像签名校验**闭环
7. 独立排查 PSA `violates PodSecurity`、Webhook 故障拦截与 `CreateContainerConfigError` 等生产高频安全问题

---

## 13.1 准入控制：API Server 的第三道门

### 13.1.1 完整准入流水线

第 12 章的三道门中，**准入控制（Admission Control）发生在认证和授权之后、对象写入 `etcd` 之前**——它是资源落盘前的最后一道技术闸门。更细粒度地看，准入阶段本身分为两个严格有序的阶段：**先修改（Mutating），再做对象 Schema 校验，最后做合规校验（Validating）**。

<!-- 原 ASCII 图已转为 Mermaid -->

```mermaid
flowchart LR
    auth["认证 + 授权\n（第 12 章）"] --> mut["阶段 1：Mutating\n· 内置修改控制器\n· MutatingWebhook\n（如注入默认值/Sidecar）"]
    mut --> schema["Object Schema\n格式校验"]
    schema --> val["阶段 2：Validating\n· 内置校验（PSA / Quota）\n· ValidatingAdmissionPolicy (CEL)\n· ValidatingWebhook"]
    val -->|"全部通过"| etcd[("写入 etcd")]
    val -. "任一拒绝" .-> deny["403 Forbidden\n返回明确违规原因"]

    style auth fill:#E8F4FD,stroke:#4A90D9
    style mut fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style schema fill:#F5F5F5,stroke:#666666
    style val fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style etcd fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style deny fill:#FDECEA,stroke:#D94F4F
```

> 读图要点：**为什么必须“先 Mutating、再 Validating”？** 因为 Mutating 阶段会修改请求内容（例如 `LimitRange` 补默认 `requests`、`ServiceAccount` 自动挂载配置、Istio 注入 Sidecar 容器）。Validating 必须等所有“改完的结果”定型后，才能做最终合法性判决，避免出现“补默认值之前校验不通过”或“注入的 Sidecar 绕过安全检查”。

### 13.1.2 内置准入控制器（前后知识点的汇聚点）

| 准入控制器 | 类型 | 核心职责 | 关联章节 |
|:---|:---:|:---|:---|
| `LimitRange` | Mutating + Validating | 给未写资源的容器自动填默认值 + 拦截单 Pod 资源超限 | 第 7 章 |
| `ResourceQuota` | Validating | 拦截命名空间累计资源/对象数量超配（`exceeded quota`） | 第 7 章 |
| `ServiceAccount` | Mutating | 校验 SA 存在性并按需注入 Bound Token 投影卷 | 第 12 章 |
| `NamespaceLifecycle` | Validating | 阻止在正在删除（`Terminating`）的命名空间里创建新对象 | — |
| **`PodSecurity`** | Validating | 按命名空间标签强制校验 Pod 安全标准（§13.2） | 本章 |
| **`ValidatingAdmissionPolicy`** | Validating | 在 `kube-apiserver` **进程内**直接执行 CEL 表达式校验（§13.3） | 本章 |
| `Mutating / ValidatingAdmissionWebhook` | 外部 HTTP 回调 | 将请求转发给集群外或业务命名空间的策略服务（如 Kyverno / OPA） | 本章 |

> 💡 **核心认知**
> 你在第 7 章遇到的 `exceeded quota`、第 12 章之后遇到的 `violates PodSecurity`，以及企业里拦截 `:latest` 镜像标签的报错，**全部发生在准入控制这一关**——此时用户的身份（认证）与操作权限（授权）都已经通过，拦住它的是“对象内容本身不合规”。


---

## 13.2 Pod Security Admission（PSA）：内置 Pod 安全基线

> **版本提示**：PSA 的前身 **PodSecurityPolicy（PSP）** 已于 **K8s v1.21 弃用、v1.25 彻底移除**。在 **Kubernetes v1.38** 中，任何依赖旧版 `PodSecurityPolicy` 的教程或 Helm Chart 均已失效，统一使用内置的 **PSA**。

### 13.2.1 三个安全级别（由松到严）

PSA 将官方《Pod Security Standards（PSS）》固化为三个标准安全级别：

| 级别 | 安全定位 | 核心限制与要求（逐级叠加） | 适用场景 |
|:---|:---|:---|:---|
| **`privileged`** | 完全放开 | 无任何限制，等同于不启用 PSA | 极少数系统组件命名空间（如 `kube-system`、CNI/CSI 驱动） |
| **`baseline`** | **最小安全底线（默认推荐）** | 禁止 `privileged: true`、`hostNetwork`/`hostPID`/`hostIPC`、`hostPath`、特权端口（非标准）、危险 `capabilities`（如 `SYS_ADMIN`）等 | **大多数常规业务命名空间的起步标准** |
| **`restricted`** | **纵深加固（核心/多租户）** | 包含 `baseline` 全部限制 **+** 强制 `runAsNonRoot: true`、`allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]`（仅允许 `add: ["NET_BIND_SERVICE"]`）、`seccompProfile.type: RuntimeDefault`（或 `Localhost`）及受限卷类型 | **生产核心业务、金融、多租户共享集群与新上线微服务** |

> **关键细节**：`restricted` 级别允许的卷类型是白名单（如 `configMap`、`downwardAPI`、`emptyDir`、`persistentVolumeClaim`、`projected`、`secret`、`csi`），严禁 `hostPath`。

**PSS 核心控制项对照速查**：

| 检查维度 | `privileged` | `baseline` | `restricted` |
|:---|:---|:---|:---|
| `hostNetwork` / `hostPID` / `hostIPC` | 允许 | **禁止** | **禁止** |
| `securityContext.privileged: true` | 允许 | **禁止** | **禁止** |
| `capabilities` | 无限制 | 仅允许默认安全子集（禁 `SYS_ADMIN`/`NET_ADMIN` 等） | **必须 `drop: ["ALL"]`**，仅允许 `add: ["NET_BIND_SERVICE"]` |
| `hostPath` 卷 | 允许 | **禁止** | **禁止**（且限制为标准安全卷白名单） |
| `hostPorts` | 允许 | **禁止**（除明确 `0`/未设） | **禁止** |
| `allowPrivilegeEscalation` | 允许 | 允许 | **必须显式设为 `false`** |
| `runAsNonRoot` | 不限制 | 不限制 | **必须设为 `true`**（Pod 级或所有容器级） |
| `seccompProfile.type` | 不限制 | 仅限 `RuntimeDefault`/`Localhost`（若显式设置） | **必须显式设为 `RuntimeDefault` 或 `Localhost`** |
| `appArmorProfile.type` | 不限制 | 若设置则仅限 `RuntimeDefault`/`Localhost` | 若设置则仅限 `RuntimeDefault`/`Localhost` |
| `procMount` | 允许 | 仅限 `Default` | 仅限 `Default` |

### 13.2.2 实施方式：命名空间标签与 `v1.38` 版本锁定

PSA 通过给 **Namespace 打标签**生效，包含三个**动作**（可同时叠加使用）：

| 动作标签 | 违规行为 | 典型用途 |
|:---|:---|:---|
| `pod-security.kubernetes.io/enforce` | **直接拒绝创建**（返回 `403 Forbidden`） | 已经改造合规的命名空间强卡红线 |
| `pod-security.kubernetes.io/audit` | 允许创建，但写入 **API Server 审计日志** | 存量业务盘点与长期安全合规追踪 |
| `pod-security.kubernetes.io/warn` | 允许创建，但向客户端终端返回 **Warning 警告** | 开发者联调提示与上线前灰度观察 |

**生产强烈建议显式锁定版本标签（例如 `v1.38`）**：

```bash
# 生产推荐写法：enforce=baseline 锁定 v1.38，同时对 restricted 做 audit + warn 提前预警！
kubectl label namespace app-prod \
  pod-security.kubernetes.io/enforce=baseline \
  pod-security.kubernetes.io/enforce-version=v1.38 \
  pod-security.kubernetes.io/audit=restricted \
  pod-security.kubernetes.io/audit-version=v1.38 \
  pod-security.kubernetes.io/warn=restricted \
  pod-security.kubernetes.io/warn-version=v1.38
```

> ⚠️ **生产避坑：为什么不要在生产写 `enforce-version=latest`？**
> 如果不写 `*-version` 标签，默认值是 `latest`。一旦集群未来从 `v1.38` 升级到 `v1.39`，而新版 PSS 恰巧收紧了某条 `restricted` 校验规则，原本稳定运行的 Deployment 在滚动重启时就可能**瞬间无法创建新 Pod**！正确做法是：**先用 `audit`/`warn` 观察有哪些应用违规 → 逐步改造修复 → 再切 `enforce` 并显式锁定 `v1.38`**，每次升级集群后再有计划地演进安全标签版本。


### 13.2.3 违规报错三要素解读

```bash
kubectl -n app-prod run bad --image=busybox --privileged
```

```text
Error from server (Forbidden): pods "bad" is forbidden: violates PodSecurity "baseline:v1.38":
privileged (container "bad" must not set securityContext.privileged=true)
```

报错永远清晰给出三要素：① **违反的级别与版本**（`baseline:v1.38`）；② **违反的规则名**（`privileged`）；③ **直接修复提示**（`must not set securityContext.privileged=true`）。

---

## 13.3 ValidatingAdmissionPolicy：CEL 原生准入策略（GA） ⭐

### 13.3.1 为什么 Kubernetes 要把策略引擎做进内核？

过去多年，PSA 只能管“Pod 安全”这一件事；如果想强制实施“**所有业务镜像必须来自公司内网 Harbor**”“**禁止使用 `:latest` 标签**”“**所有 Deployment 至少 2 副本**”这类组织级策略，唯一办法是部署外部 `ValidatingAdmissionWebhook`（例如 Kyverno 或 OPA Gatekeeper）。

但外部 Webhook 有三个绕不开的工程痛点：

1. **网络延迟与可用性放大**：每次 API 写请求都要跨网络调一次外部策略 Pod；一旦 Webhook Pod 崩溃且配置了 `failurePolicy: Fail`，**整个集群控制面都可能锁死**（甚至连修复 Webhook 自己的更新都被拦住！）。
2. **TLS 证书运维负担**：Webhook Server 必须持续维护与轮换自签 TLS 证书及 `caBundle`。
3. **资源开销**：为了保证控制面高可用，策略控制器本身往往需要多副本 HA 部署与监控。

因此，Kubernetes 推出了 **`ValidatingAdmissionPolicy`（`admissionregistration.k8s.io/v1`，v1.30+ GA，v1.38 成熟标配）**：使用轻量、确定性、无副作用的 **CEL（Common Expression Language）** 表达式，**直接在 `kube-apiserver` 进程内存中毫秒级完成校验**，零外部网络调用、零证书运维、零额外组件！

### 13.3.2 双对象分离架构

与 RBAC“定义与绑定分离”一脉相承，`ValidatingAdmissionPolicy` 也拆分为两个集群级对象：

- **`ValidatingAdmissionPolicy`**：定义**规则逻辑本身**（匹配什么资源 `matchConstraints`、可选 `variables` 变量、CEL `validations` 校验表达式、可选 `paramKind` 参数化 CRD）。
- **`ValidatingAdmissionPolicyBinding`**：定义**规则生效范围与动作**（绑定哪个 `policyName`、作用于哪些 `namespaceSelector`、以及触发违规时的 `validationActions`——`Deny` / `Warn` / `Audit`，支持像 PSA 一样渐进式灰度！）。

### 13.3.3 可直接运行的实战 YAML 示例

下面这套清单实现三条典型生产红线：① 禁止使用 `:latest` 或未指定标签的镜像；② 生产命名空间镜像必须来自受信任私有仓库 `registry.company.internal/`；③ 所有业务容器必须显式声明 `resources.limits.memory`。

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: prod-workload-guardrails
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
    - apiGroups: ["apps"]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["deployments", "statefulsets"]
  variables:
  - name: containers
    expression: "object.spec.template.spec.containers"
  validations:
  - expression: "variables.containers.all(c, !c.image.endsWith(':latest') && c.image.contains(':'))"
    message: "禁止使用 :latest 或无标签镜像，请指定明确版本标签或 @sha256 摘要"
    reason: Invalid
  - expression: "variables.containers.all(c, c.image.startsWith('registry.company.internal/'))"
    message: "生产镜像必须来自受信任的内部仓库 registry.company.internal/"
    reason: Forbidden
  - expression: "variables.containers.all(c, has(c.resources.limits) && has(c.resources.limits.memory))"
    message: "所有容器必须显式设置 resources.limits.memory 防止 OOM 拖垮节点"
    reason: Invalid
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: prod-workload-guardrails-binding
spec:
  policyName: prod-workload-guardrails
  validationActions: ["Deny", "Audit"]     # 可先设 ["Warn", "Audit"] 灰度观察，再切 ["Deny", "Audit"]
  matchResources:
    namespaceSelector:
      matchLabels:
        env: prod                          # 仅对带 env=prod 标签的命名空间生效，不影响 kube-system
```

> 🎯 **进阶提示：CEL 变更能力（MutatingAdmissionPolicy）**
> 如果你需要“校验之前自动给对象**打默认标签或注入字段**”（修改型能力），社区也在推进与 `ValidatingAdmissionPolicy` 对应的原生 **`MutatingAdmissionPolicy`**（CEL 修改型策略，Beta 演进阶段）。在现阶段生产环境中，纯校验场景首选已 GA 的 `ValidatingAdmissionPolicy`；复杂修改、自动生成资源或校验镜像签名则仍搭配 Kyverno 等策略引擎。


### 13.3.4 全景对比：PSA vs CEL 原生策略 vs Webhook（Kyverno / OPA）

| 对比维度 | 内置 PSA | `ValidatingAdmissionPolicy`（CEL） | Kyverno / OPA Gatekeeper |
|:---|:---|:---|:---|
| **执行位置** | `kube-apiserver` 进程内 | `kube-apiserver` 进程内 | 外部 Webhook Pod（HTTP 回调） |
| **延迟与故障域** | 极低，无外部依赖 | **极低（微秒/毫秒级），零控制面锁死风险** | 相对较高，需保障 Webhook HA 与证书 |
| **策略语言** | 预置 3 级别（不可自定义） | **CEL 表达式**（简洁强类型，非图灵完备） | Kyverno：YAML 声明式；OPA：Rego（表达力极强） |
| **管辖资源** | 仅 Pod 安全标准 | **任意 K8s 资源与 CRD** | 任意 K8s 资源与 CRD |
| **Mutate（修改）** | ❌ 不支持 | 仅校验（修改型 `MutatingAdmissionPolicy` 演进中） | ✅ **完整支持**（改字段/自动生成配套资源） |
| **镜像签名校验** | ❌ 不支持 | ❌ 不支持（无法发起外部网络查签名） | ✅ **原生支持**（Kyverno 直验 Cosign/Notary） |
| **策略报告/CLI** | 靠 `audit`/`warn` | 轻量原生 | 生态完善（`PolicyReport` CRD、CI 离线测试） |

> **选型决策逻辑**：
>
> - **第一层（必开）**：用内置 **PSA** 定死 Pod 安全底线（`baseline` / `restricted` + 锁定 `v1.38`）。
> - **第二层（优先）**：纯资源校验规则（镜像仓库白名单、禁 `:latest`、必带 `limits`、命名规范）优先用**原生 `ValidatingAdmissionPolicy`**（CEL），性能最优、运维零负担。
> - **第三层（按需）**：需要自动注入/生成资源（Mutate/Generate）、跨资源查外部数据、校验 Cosign 镜像签名或统一合规大盘报告时，再引入 **Kyverno**（YAML 友好，上手快）或 **OPA Gatekeeper**（跨云/微服务统一 Rego 策略复用）。

#### 进阶技巧：`matchConditions` 豁免与 Kyverno 对照示例

在 `ValidatingAdmissionPolicy` 中，可利用 `matchConditions` 在执行主校验前精准豁免特定对象（例如跳过带有特定运维注解的应急修复任务，或排除 `kube-system` 关键系统组件）；也可以配合 `paramKind` 引用 `ConfigMap` 或自定义 CRD 实现**一份策略模板、多命名空间不同阈值参数**。

以下为实现同样“要求所有容器声明 `resources.limits`”需求的 **Kyverno `ClusterPolicy`** 声明式写法，供与 §13.3.3 的 CEL 策略直观对照：

```yaml
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: require-resources
spec:
  validationFailureAction: Enforce         # 也支持 Audit 先观察后阻断
  rules:
  - name: require-limits
    match:
      any:
      - resources:
          kinds: ["Pod"]
          namespaces: ["prod"]
    validate:
      message: "所有生产 Pod 必须显式声明 resources.limits"
      pattern:
        spec:
          containers:
          - resources:
              limits:
                memory: "?*"
```

#### 参数化策略示例（`paramKind`）与本地验证输出

当不同命名空间需要共用同一套 CEL 规则、但阈值各不相同时（例如测试环境允许 `replicas: 1`，核心生产环境要求 `replicas >= 2`），只需通过 `paramKind` 引用一个 `ConfigMap` 即可动态传参，避免复制粘贴多份策略：

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: min-replicas-prod
  namespace: platform-policies
data:
  minReplicas: "2"
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: require-min-replicas
spec:
  failurePolicy: Fail
  paramKind:
    apiVersion: v1
    kind: ConfigMap
  matchConstraints:
    resourceRules:
    - apiGroups: ["apps"]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["deployments"]
  validations:
  - expression: "object.spec.replicas >= int(params.data.minReplicas)"
    messageExpression: "'Deployment 副本数 (' + string(object.spec.replicas) + ') 不得低于策略要求: ' + params.data.minReplicas"
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: require-min-replicas-prod
spec:
  policyName: require-min-replicas
  paramRef:
    name: min-replicas-prod
    namespace: platform-policies
    parameterNotFoundAction: Deny
  validationActions: ["Deny", "Audit"]
  matchResources:
    namespaceSelector:
      matchLabels:
        env: prod
```

部署上述策略后，在 `env=prod` 命名空间创建单副本 Deployment 时，API Server 在进程内即刻拦截并返回动态报错：

```text
The deployments "demo-api" is invalid: : ValidatingAdmissionPolicy 'require-min-replicas'
with binding 'require-min-replicas-prod' denied request:
Deployment 副本数 (1) 不得低于策略要求: 2
```

> ⚠️ **生产避坑：外部 Webhook 的 `failurePolicy: Fail` 死锁风险**
> 如果给第三方 `ValidatingWebhookConfiguration` 或 `MutatingWebhookConfiguration` 配置了 **`failurePolicy: Fail`**，一旦策略服务 Pod 故障崩溃或网络分区，且 `namespaceSelector` **忘记排除 `kube-system`**，就可能连重建策略 Pod 自身或核心 DNS/CNI 的请求也被自己拦截，造成整个集群陷入“死锁”！生产配置 Webhook 务必做到三点：① `namespaceSelector` 排除 `kube-system` 及 Webhook 自身命名空间；② 合理设置 `timeoutSeconds`（如 5–10 秒，避免拖垮 API Server 请求池）；③ 纯校验规则能迁往进程内 `ValidatingAdmissionPolicy`（CEL）就优先迁移。


---

## 13.4 SecurityContext：容器与 Pod 加固

### 13.4.1 默认风险与核心字段

第 1 章演示过：许多官方镜像默认以 **root（UID 0）** 身份运行。容器内 root 与宿主机共享同一个 Linux 内核——一旦应用漏洞被利用且容器配置不当（如赋予了过宽的 Capabilities 或挂载了 `hostPath`），攻击者就可能发生**容器逃逸**，接管整台工作节点。

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: hardened-web
spec:
  hostUsers: false                        # v1.33+ GA：启用 Linux User Namespace 隔离，映射容器 root 为宿主机非特权 UID
  automountServiceAccountToken: false     # 无需调 API Server 时禁用自动挂 Token
  securityContext:                        # 【Pod 级】对 Pod 内全部容器生效
    runAsNonRoot: true                    # 强制非 root（UID 0 直接拒绝启动）
    runAsUser: 1000                       # 指定运行用户 UID
    runAsGroup: 1000                      # 指定运行用户组 GID
    fsGroup: 1000                         # 挂载卷的文件属组自动设为 1000
    seccompProfile:
      type: RuntimeDefault                # 使用 containerd 内置默认 seccomp 系统调用白名单
  containers:
  - name: app
    image: registry.company.internal/web:1.8.2
    securityContext:                      # 【容器级】仅对本容器生效，可覆盖 Pod 级同名字段
      allowPrivilegeEscalation: false     # 禁止子进程通过 setuid 等机制提权
      readOnlyRootFilesystem: true        # 根文件系统只读（防止攻击者落盘木马或改代码）
      capabilities:
        drop: ["ALL"]                     # 先丢弃全部 Linux 内核能力（最小能力原则）
        add: ["NET_BIND_SERVICE"]         # 按需仅加回绑定 80/443 低端口能力
      appArmorProfile:                    # v1.30+ GA：原生支持 AppArmor 强制访问控制策略
        type: RuntimeDefault
    volumeMounts:
    - name: tmp-dir
      mountPath: /tmp                     # 只读根下为应用显式挂载可写临时 emptyDir
  volumes:
  - name: tmp-dir
    emptyDir:
      sizeLimit: 100Mi
```

**关键字段速查表**：

| 字段 | 作用与防什么 | 生产标准建议 |
|:---|:---|:---|
| `runAsNonRoot: true` + `runAsUser: 1000` | 禁止 UID 0 启动并明确固定非特权 UID，防 root 权限滥用 | **必填组合**（单写 `runAsUser` 易被改回 0；单写 `runAsNonRoot` 对默认 root 镜像会启动失败） |
| `readOnlyRootFilesystem: true` | 容器镜像层只读，防恶意写入/篡改二进制 | 搭配 `emptyDir`（挂载 `/tmp`、`/var/cache`）使用 |
| `capabilities.drop: ["ALL"]` | 剥离 `SYS_ADMIN`、`NET_RAW` 等高危内核能力 | 搭配 `add: ["NET_BIND_SERVICE"]`（若非必要，端口改用 8080 连 add 都不需要） |
| `allowPrivilegeEscalation: false` | 内核态置位 `no_new_privs`，禁止 `setuid` 子进程提权 | `restricted` 级别强制要求 |
| `seccompProfile: RuntimeDefault` | 拦截 `mount`、`ptrace` 等危险 Linux 系统调用，收敛内核攻击面 | `restricted` 级别强制要求（未设则为 `Unconfined`） |
| `appArmorProfile`（v1.30+ GA） | 原生字段替代旧注解，限制容器对特定文件/网络的内核级操作 | 宿主机内核启用 AppArmor 时推荐设为 `RuntimeDefault` |
| `hostUsers: false`（v1.33+ GA） | 启用 User Namespace：即使容器内确实是 root，映射到宿主机上也是无权普通 UID | 极适合难以改造为非 root 的老旧镜像（需运行时支持） |

### 13.4.2 “自觉”与“强制”的协同关系

- **`SecurityContext`** 是 Pod **自己声明**的安全加固细节（“我自觉遵守安全规范”）；
- **PSA / `ValidatingAdmissionPolicy`** 是集群/命名空间下发的**强制红线**（“你不达标就不让你创建”）。

二者绝非二选一，而是上下游配合：`restricted` 级别强制检查的，正是 `runAsNonRoot`、`allowPrivilegeEscalation: false`、`drop: ["ALL"]` 与 `seccompProfile: RuntimeDefault` 这套字段。

---

## 13.5 供应链镜像安全概览与运行时防御基线

> **章节衔接说明**：本节建立 `imagePullSecrets` 与供应链安全闭环的核心概念基线；完整的容器镜像瘦身、Trivy 漏洞扫描、SBOM、静态清单分析（Kubesec / KubeLinter）、`ImagePolicyWebhook` 与 Cosign 验签实操将在 CKS 进阶篇 **第 16 章《容器与软件供应链安全》** 深度展开。

### 13.5.1 私有仓库凭据：`imagePullSecrets`

拉取私有镜像仓库（Harbor / ECR / ACR）时，`kubelet` 需要使用 `kubernetes.io/dockerconfigjson` 类型的 Secret 认证：

```bash
# ① 在目标命名空间创建仓库凭据 Secret（每个命名空间需独立创建）
kubectl create secret docker-registry regcred -n app-prod \
  --docker-server=registry.company.internal \
  --docker-username=<user> \
  --docker-password=<token>
```

在 Pod 中通过 `spec.imagePullSecrets` 显式引用（或在 `ServiceAccount` 上配置 `imagePullSecrets` 实现同 SA 自动继承，减少重复配置）。

### 13.5.2 软件供应链安全闭环（Cosign / Sigstore）

仅靠 `imagePullSecrets` 和“禁 `:latest`”仍无法防止构建流水线被投毒或仓库镜像标签被篡改。现代云原生供应链推崇基于 **Sigstore / Cosign** 的“签名 + 摘要锁定 + 准入验签 + 运行时监测”闭环：

```mermaid
flowchart LR
    ci["1. CI 构建\n精简镜像 (Distroless)\n生成 SBOM 物料清单"] --> scan["2. 漏洞扫描\nTrivy / Grype\n阻断 Critical CVE"]
    scan --> sign["3. Cosign 签名\nOIDC 无密钥或 KMS 签名\n推送至 OCI 仓库"]
    sign --> admit["4. 准入验签\nKyverno verifyImages\n校验签名 + 锁定 @sha256"]
    admit --> rt["5. 运行时基线\nseccomp + 只读根\nFalco (eBPF) 异常行为告警"]

    style ci fill:#E8F4FD,stroke:#4A90D9
    style scan fill:#FFF3E0,stroke:#E08A3C
    style sign fill:#E8F4FD,stroke:#4A90D9
    style admit fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style rt fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：**生产高敏业务建议使用镜像摘要（`image@sha256:...`）替代可变标签**，并借助 Cosign 把签名作为 OCI Artifact 一并存储在仓库中。准入阶段验证签名通过后才放行部署，运行阶段再用基于 eBPF 的 **Falco** 实时捕获“容器内意外拉起 `/bin/sh`”“读取 `/etc/shadow`”等入侵特征。

### 13.5.3 真实生产排障微案例

> 🔧 **真实生产排障微案例：开启 `restricted` 后 Nginx 镜像报错 `CreateContainerConfigError`**
> **现象**：安全团队将某新建命名空间打上了 `enforce=restricted`、`enforce-version=v1.38`。研发在 Pod YAML 中加上了 `runAsNonRoot: true`，但启动后 Pod 一直卡在 `CreateContainerConfigError`，`kubectl describe pod` 显示：
> `Error: container has runAsNonRoot and image will run as root (pod: "web", container: nginx)`
>
> **根因**：官方基础镜像 `nginx:1.27` 的 `Dockerfile` 默认 `USER root`（因为需要写 `/var/cache/nginx`、`/var/run/nginx.pid` 并绑定 80 端口）。只写 `runAsNonRoot: true` 而不更换镜像或设置非特权 `runAsUser`，`kubelet` 在启动容器时会直接拦截。
>
> **修复方案（按推荐优先级）**：
>
> 1. **首选**：改用非 root 官方镜像（如 `nginxinc/nginx-unprivileged:1.27`，默认以 UID `101` 监听 `8080` 端口），同时为 `/var/cache/nginx` 与 `/var/run` 挂载可写 `emptyDir`。
> 2. **备选**：若为短期难以改造的遗留 root 镜像，优先评估是否可启用 `hostUsers: false`（User Namespace 隔离）；否则将该老应用临时放入独立命名空间并设置为 `enforce=baseline` + `warn=restricted`，制定限期改造计划，**绝不为单个老应用把整个生产命名空间降级成 `privileged`**！


#### 准入与容器安全故障速查表

| 报错关键词 / 现象 | 高概率根因 | 第一时间定位与修复 |
|:---|:---|:---|
| `violates PodSecurity "baseline:v1.38"` | 命名空间开启了 `enforce=baseline`，清单含 `privileged`/`hostPath`/`hostNetwork` 等 | 按报错提示逐项移除高危字段，确需特权的系统组件迁移至专属 ns |
| `violates PodSecurity "restricted:v1.38"` | 缺少 `runAsNonRoot`/`allowPrivilegeEscalation: false`/`drop: ["ALL"]`/`seccompProfile` | 对照 §13.4.1 模板补齐 Pod/容器级 `securityContext` |
| `CreateContainerConfigError`（runAsNonRoot） | 设了 `runAsNonRoot: true`，但基础镜像默认 `USER root` 且未指定非零 UID | 更换 unprivileged 镜像或显式设非零 `runAsUser` 并挂载可写 `emptyDir` |
| 容器启动报 `Read-only file system` | 开启 `readOnlyRootFilesystem: true` 后应用尝试写入 `/tmp` 或日志目录 | 精准挂载 `emptyDir` 到应用必需的可写子目录，勿直接关掉只读根 |
| 挂载卷报 `Permission denied` | 非 root `runAsUser` 对新挂载卷目录无写权限 | 在 Pod 级补充 `fsGroup`（与 `runAsGroup` 对齐）自动赋权 |
| `ImagePullBackOff` / `ErrImagePull` | 命名空间缺 `imagePullSecrets`、仓库地址/凭据错误或摘要拼写有误 | 核对目标 ns 内的 `dockerconfigjson` Secret 与 Pod/SA 的 `imagePullSecrets` |
| 创建任何资源超时报错 `failed calling webhook` | 外部策略 Webhook Pod 故障/网络不通且 `failurePolicy: Fail` | 先 `kubectl get validatingwebhookconfigurations` 排查，紧急恢复时剔除或修正 `namespaceSelector` |

---

## 13.6 实验演练指引

本章对应 [实验 13“准入控制（PSA / CEL）与容器安全”](../manual/13-admission-and-container-security.md) Lab 1–4：

- **Lab 1（SecurityContext 安全上下文，必做）**：先观察默认容器 `whoami` 为 `root` 的基线，再叠加 `runAsNonRoot`、`runAsUser: 1000`、`readOnlyRootFilesystem` 与 `capabilities.drop: ["ALL"]` 对比验证
- **Lab 2（Pod Security Admission，必做）**：为测试命名空间打上 `enforce=baseline`（锁定 `v1.38`）标签，亲手触发 `privileged` 与 `hostPath` 违规拒绝，再部署合规 Pod 验证通过
- **Lab 3（PSA 三动作对比，推荐）**：在同一集群对照 `enforce` / `audit` / `warn` 三个命名空间标签的行为差异，体会渐进式落地路径
- **Lab 4（`ValidatingAdmissionPolicy` CEL 原生准入校验，推荐）**：零外部 Webhook 部署原生 CEL 策略拦截超额副本 Deployment，并观察 `deployments/scale` 子资源绕过风险

> **教学建议**：建议学员完成 Lab 4 后，尝试把本章 §13.3.3 的多规则 `prod-workload-guardrails` 清单改造后测试镜像仓库前缀与 `resources.limits.memory` 校验。

---

## 本章小结

- **准入控制流水线**：认证/授权之后、写入 `etcd` 之前，严格执行 **Mutating（修改/补默认） → Schema 校验 → Validating（拦截拒绝）**；`LimitRange`、`ResourceQuota`、PSA、CEL 策略与 Webhook 全在这一关生效。
- **PSA（v1.38 标配，取代已移除的 PSP）**：三级别（`privileged` / `baseline` / `restricted`）+ 三动作（`enforce` / `audit` / `warn`）；生产务必**锁定版本号标签**（如 `enforce-version=v1.38`），坚持 `audit`/`warn` 先行、逐步收紧至 `enforce`。
- **ValidatingAdmissionPolicy（CEL，GA）**：直接在 `kube-apiserver` 进程内执行确定性校验，零网络延迟、零证书运维、零控制面死锁风险；与 `ValidatingAdmissionPolicyBinding` 解耦，支持 `Deny`/`Warn`/`Audit` 灰度；需 Mutate/Generate 或验 Cosign 签名时再搭配 Kyverno/OPA。
- **SecurityContext 与运行时基线**：生产黄金组合为 `runAsNonRoot: true` + `runAsUser` + `allowPrivilegeEscalation: false` + `readOnlyRootFilesystem: true` + `capabilities.drop: ["ALL"]` + `seccompProfile: RuntimeDefault`（进阶叠加 `appArmorProfile` 与 `hostUsers: false`）。
- **供应链安全**：`imagePullSecrets` 管理私有仓库凭据；构建期用精简镜像 + SBOM + 漏洞扫描 + Cosign 签名，部署期锁定 `@sha256` 摘要并验签，运行期由 Falco 等监测异常行为。

**衔接下一章**：至此“谁能用集群”（第 12 章）与“Pod/容器安不安全”（第 13 章）都已闭环。第 14 章进入 CKS 安全专家进阶篇，上升到集群基础设施本身——**TLS 证书信任链与续期、etcd 静态加密与 KMS v2 信封加密、API Server 审计日志四阶段与 CIS 加固基线**。

## 思考题

1. 准入控制在请求处理流程的哪个位置？“补默认值”和“拒绝请求”分别是哪类控制器？为什么 Mutating 必须排在 Validating 之前？

    > ✅ **查看参考答案**
    > 准入控制位于认证和授权之后、对象持久化写入 `etcd` 之前（§13.1.1）。“补默认值”是 **Mutating**（修改型）控制器（如 `LimitRange` 填默认 `requests`、`ServiceAccount` 挂 Token）；“拒绝请求”是 **Validating**（校验型）控制器（如 `ResourceQuota` 超限、PSA 违规、CEL 策略拦截）。Mutating 必须排在 Validating 之前，因为校验需要针对“已经修改定型的最终对象”执行，既防止未补默认值前误拒，也防止 Mutating 注入的内容（如 Sidecar 容器）绕过安全检查。


2. 第 7 章的 `exceeded quota` 报错，是哪道门拦下的？为什么不是授权问题？

    > ✅ **查看参考答案**
    > 是第三道门——**准入控制**（Admission）拦下的（§13.1.2）。用户已经通过了身份验证（认证）并拥有创建 Pod 的 RBAC 权限（授权），但在写入 `etcd` 前被 `ResourceQuota`（Validating 准入控制器）检查出命名空间累计资源超出上限，因此以 `Forbidden / exceeded quota` 拒绝。


3. `baseline` 和 `restricted` 的核心区别是什么？生产默认推荐哪个？为什么要给 PSA 标签加 `enforce-version=v1.38`？

    > ✅ **查看参考答案**
    > `restricted` 在 `baseline` 全部禁令（禁止特权容器、`hostPath`、`hostNetwork`/`hostPID`/`hostIPC` 等）基础上，额外强制要求非 root 运行（`runAsNonRoot: true`）、禁止提权（`allowPrivilegeEscalation: false`）、丢弃全部 Linux 能力（`drop: ["ALL"]`）、`seccompProfile: RuntimeDefault` 及限制卷类型（§13.2.1）。存量业务起步默认推荐 `baseline`，新服务/核心多租户推荐 `restricted`。显式锁定 `enforce-version=v1.38` 是为了防止未来集群升级时 `latest` 自动收紧规则而突然阻断现有业务 Pod 的滚动重建（§13.2.2）。


4. 一个老应用镜像必须以 root 运行，如果所在命名空间开启了 `enforce=restricted` 会发生什么？应该怎么稳妥处理？

    > ✅ **查看参考答案**
    > 该 Pod 在创建或启动时会被直接拒绝（准入报错 `violates PodSecurity "restricted:v1.38"`，或运行期报 `CreateContainerConfigError: container has runAsNonRoot and image will run as root`）（§13.2.3、§13.5.3）。稳妥做法：① 首选推动升级为非 root 镜像或评估使用 `hostUsers: false`（User Namespace）；② 临时过渡期把老应用隔离到专门命名空间，只打 `enforce=baseline` + `audit/warn=restricted` 标签，绝不为个别老应用将整个生产命名空间降级到 `privileged`。


5. `SecurityContext` 的 `runAsNonRoot: true` 与 `runAsUser: 1000` 各自防什么？只写其中一个够吗？

    > ✅ **查看参考答案**
    > `runAsNonRoot: true` 是一道**安全防线**——只要检测到容器以 UID 0（root）运行就拒绝启动，防止误用 root 镜像带来逃逸风险；`runAsUser: 1000` 则是**明确指定运行 UID**。只写其中一个不够：只写 `runAsNonRoot: true` 时若镜像默认 `USER root` 会启动失败；只写 `runAsUser: 1000` 时后续变更若意外覆盖或去掉 UID 则失去拦截兜底。生产上应两者配合使用（§13.4.1）。


6. 私有仓库的 Pod 拉镜像报 `ImagePullBackOff`（`ErrImagePull`），可能是什么原因？怎样从供应链层面进一步防篡改？

    > ✅ **查看参考答案**
    > 最常见原因是目标命名空间缺少 `kubernetes.io/dockerconfigjson` 类型的凭据 Secret，或 Pod/ServiceAccount 未通过 `imagePullSecrets` 显式引用（凭据按命名空间隔离，不自动跨 ns 生效）；也可能是镜像地址/标签拼写错误或密码过期（§13.5.1）。防篡改层面：构建期用 Trivy 扫描并生成 SBOM、使用 **Cosign / Sigstore** 对镜像签名；部署期锁定不可变的 **`@sha256` 摘要**，并由准入策略（如 Kyverno `verifyImages`）校验签名通过后才放行（§13.5.2）。


7. 相比传统的 Kyverno / OPA Webhook，Kubernetes 原生 `ValidatingAdmissionPolicy`（CEL）最大的三个优势是什么？什么场景下仍需要外部策略引擎？

    > ✅ **查看参考答案**
    > 三大优势：① **进程内执行，极低延迟**（无需跨网络调 HTTP Webhook）；② **高可用与零死锁风险**（不依赖外部策略 Pod 存活，避免 `failurePolicy: Fail` 锁死控制面）；③ **零证书运维与零额外组件**（无需维护 TLS 轮换与 `caBundle`）（§13.3.1）。当需要 **Mutate（自动注入/改写字段）**、**Generate（自动派生配套资源）**、**外部网络校验**（如验证 Cosign 镜像签名）或完整 `PolicyReport` 合规报告时，仍需引入 Kyverno 或 OPA Gatekeeper（§13.3.4）。


> 🎯 **CKA / CKAD / CKS 考点标注（准入控制与容器安全）**
>
> - **必考操作**：`kubectl label ns <ns> pod-security.kubernetes.io/enforce=baseline`（含 `enforce-version=v1.38`）、编写 `SecurityContext` 加固组合、创建 `docker-registry` Secret 并挂载 `imagePullSecrets`、阅读/应用 `ValidatingAdmissionPolicy`（CEL）与 Binding
> - **必考机制**：Mutating → Validating 顺序、PSA 三级别三动作与版本锁定、CEL 原生策略 vs Webhook 选型、`runAsNonRoot` + `runAsUser` + `drop: ["ALL"]` + `seccompProfile: RuntimeDefault`
> - **高频场景题**：按 `restricted` 标准加固 Pod、排查老镜像在 PSA 命名空间下启动失败、用 CEL 禁止 `:latest` 镜像或强制指定仓库前缀
> - **排障联动（域 5，30%）**：`violates PodSecurity`（PSA 拦截）、`ImagePullBackOff` / `ErrImagePull`（私有仓库凭据或镜像名错误）、`CreateContainerConfigError`（`runAsNonRoot` 与 root 镜像冲突）


---

# 第 14 章 集群安全加固与 CIS 合规

> **版本基线**：Kubernetes v1.38（KMS v2 GA · CIS Benchmark） ｜ **认证标签**：CKA · CKS ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 13 章 准入控制（PSA / CEL）与容器安全上下文 ｜ **配套实验**：实验 14 集群安全加固、静态加密与审计日志（Lab 1–4） ｜ **考核域覆盖**：CKA 域 1（25%）/ CKS 域 1–2（集群加固、CIS、加密与审计）

> 第 12 章管“谁能访问集群”，第 13 章管“Pod 和容器安不安全”，本章上升到**集群基础设施与信任根本身**：**TLS 证书信任链与续期、etcd 静态加密与 KMS v2 信封加密、kubelet 入口安全、API Server 审计日志四阶段、API 暴露面收敛与 `NodeRestriction` 准入防线，以及基于 `kube-bench` 的 CIS Kubernetes Benchmark 扫描修复闭环**。配套 [实验 14“集群安全加固、静态加密与审计日志”](../manual/14-cluster-security-hardening.md) Lab 1–4（原证书目录观察对应 [实验 12](../manual/12-authentication-and-authorization.md) Lab 1）；全章基于 **Kubernetes v1.38**。

## 学习目标

学完本章，你应该能够：

1. 画出集群完整 TLS 证书信任链（三大 CA 与各组件叶子证书），解释证书有效期、过期影响与续期/kubeconfig 重建流程
2. 掌握 `etcd` 静态加密机制（`EncryptionConfiguration`、`aescbc` 与 `identity` 兜底），深入理解生产级 **KMS v2 信封加密（DEK / KEK）** 与密钥无损轮换
3. 解释 `kubelet` `10250` 端口的认证授权安全基线（禁用匿名 + Webhook 委托 `TokenReview` / `SubjectAccessReview`）
4. 区分 **API Server 审计日志的 4 个级别（Level）与 4 个阶段（Stage）**，设计可直接落地的生产合规 `audit-policy.yaml`
5. 掌握 **CIS Kubernetes Benchmark** 核心加固核查清单，并能使用 `kube-bench` 完成“扫描 → 解读 → 修复 → 复扫转 PASS”闭环
6. 理解 **`NodeRestriction` 准入插件** 与 `kube-apiserver` 访问面收敛（`--anonymous-auth=false` / `AuthenticationConfiguration`、`--authorization-mode=Node,RBAC`、`--profiling=false`）
7. 将第 9–14 章串联为完整的**四层纵深防御全景**，并能独立排查证书过期与 `EncryptionConfiguration` 误配导致的故障

---

## 14.1 集群信任链与纵深防御总览

第 2 章讲过“控制面与数据面全链路围绕 `kube-apiserver` 进行双向 TLS 通信”。在集群底座安全视角下，整套防线由“三大安全线”共同托底：

- **① 证书线（通信可信）**：根 CA 签发全部组件证书；一旦核心证书过期，集群控制面即瘫痪（§14.2）。
- **② 数据线（落盘安全）**：`etcd` 默认以明文（仅 base64 格式）存储 Secret；必须通过静态加密或 **KMS v2 信封加密**防备份/磁盘泄露（§14.3）。
- **③ 节点线与天眼（入口收紧 + 全量留痕）**：`kubelet` 禁用匿名并全部 Webhook 委托鉴权（§14.4），`kube-apiserver` 开启审计日志全程记录谁做了什么（§14.5）。

**一句话总览**：**网络隔离让攻击者够不着、RBAC 让越权者拿不到、证书与加密让偷走也解不开、审计让出事一定查得到。**

---

## 14.2 集群 TLS 证书信任链与续期 ⭐

### 14.2.1 三大独立 CA 与组件证书全景

第 3 章执行 `kubeadm init` 时，控制面在 `/etc/kubernetes/pki/` 下生成了一套**按职责隔离的 PKI 体系**（默认根 CA 有效期 **10 年**，叶子组件证书有效期 **1 年**）：

```mermaid
flowchart TB
    subgraph KCA["集群主 CA（10 年）\nca.crt / ca.key"]
        API_S["apiserver.crt\n（对外 HTTPS 服务端 · 1 年）"]
        API_K["apiserver-kubelet-client.crt\n（调 kubelet 10250 · 1 年）"]
        ADM["admin.conf / kubelet.conf\n（客户端身份 · 1 年）"]
        CM["controller-manager.conf / scheduler.conf"]
    end

    subgraph ECA["etcd 专属 CA（10 年）\netcd/ca.crt / ca.key"]
        ES["etcd/server.crt & peer.crt\n（2379 / 2380 双向 TLS）"]
        AEC["apiserver-etcd-client.crt\n（apiserver 连 etcd）"]
    end

    subgraph FCA["聚合代理 CA（10 年）\nfront-proxy-ca.crt / key"]
        FP["front-proxy-client.crt\n（Metrics/聚合 API 代理）"]
    end

    SA["sa.pub / sa.key\n（非证书 · 签发/验证 SA JWT Token）"]

    KCA --> R1["续期方式：\nkubeadm certs renew all\n（+ 重启控制面静态 Pod\n+ 重新生成 admin.conf）"]
    ADM -. "Worker 节点 kubelet" .-> R2["kubelet 证书默认自动轮换\n（rotateCertificates: true）"]

    style KCA fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style ECA fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style FCA fill:#F5F5F5,stroke:#666666
    style SA fill:#E8F8E8,stroke:#5BA85B
    style R1 fill:#E8F4FD,stroke:#4A90D9
    style R2 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**`ca.key`、`etcd/ca.key` 与 `sa.key` 是整座集群最核心的“印章”**——一旦泄露，攻击者可任意伪造超级管理员身份或签发任意 ServiceAccount Token；必须加密异地备份，且严禁放到工作节点或 Git 仓库中。

### 14.2.2 证书过期为什么等于集群瘫痪？

因为 Kubernetes 组件之间采用**双向 TLS（mTLS）**：任何一方证书过期，对端校验都会立刻报错 `x509: certificate has expired or is not yet valid` 并中断连接。

- **`apiserver.crt` 过期**：`kubectl`、调度器、控制器、`kubelet` 全部断连 → **整个集群完全失联瘫痪**。
- **`etcd/server.crt` 或 `peer.crt` 过期**：`apiserver` 无法读写状态、`etcd` 节点间 Raft 心跳断开 → **集群只读或不可用**。
- **`kubelet` 证书过期**：仅影响该台节点的上报与 `exec`/`logs` 代理（现代 `kubeadm` 集群默认已开启 `kubelet` 客户端证书自动轮换）。

### 14.2.3 证书检查、续期与 TLS 套件加固

```bash
# 1. 例行检查各组件证书与 kubeconfig 的到期时间和剩余天数（建议 < 90 天即安排续期）
kubeadm certs check-expiration

# 2. 在控制面节点一键续期全部叶子证书（有效期顺延 1 年）
kubeadm certs renew all

# 3. 关键补漏：admin.conf 等 kubeconfig 不会随静态 Pod 自动刷新，需检查并重新生成/覆盖！
kubeadm init phase kubeconfig admin
cp -i /etc/kubernetes/admin.conf $HOME/.kube/config

# 4. 确认静态 Pod 已重载新证书并验证集群恢复健康
kubectl get nodes
kubeadm certs check-expiration
```

> **提示**：高可用多控制面集群（3 台 Master）必须在**每一台控制面节点**上分别执行 `kubeadm certs renew all` 并重启对应控制面静态 Pod（在 `kubeadm` 较新版本中，移动或重建 `/etc/kubernetes/manifests/*.yaml` 或使用 `crictl` 重启相应容器均可触发加载新证书）。此外，在等保/金融场景下，需为 `kube-apiserver` 显式限制强 TLS 协议与密码套件：
> `--tls-min-version=VersionTLS12`（或 `VersionTLS13`）及 `--tls-cipher-suites=TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256,TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384`。

#### 排障必备：用 `openssl` 核验有效期与 SAN（备用名称）

当排查 `x509: certificate is valid for ..., not ...` 报错时（常见于给控制面新增了负载均衡 VIP 或外网域名却忘了重签 `apiserver.crt`），可直接用 `openssl` 核验：

```bash
# 查看证书生效时间、过期时间与 SAN（Subject Alternative Name）域名/IP 列表
openssl x509 -in /etc/kubernetes/pki/apiserver.crt -noout -dates -ext subjectAltName

# 确认当前 kubeconfig 中嵌入的客户端证书过期时间
kubectl config view --raw -o jsonpath='{.users[0].user.client-certificate-data}' \
  | base64 -d | openssl x509 -noout -dates -subject
```

---

## 14.3 etcd 安全：静态加密与 KMS v2 信封加密 ⭐

### 14.3.1 传输加密 vs 静态加密

第 3 章安装时已为 `etcd` 开启全链路 mTLS（客户端 `2379` 与集群节点间 `2380` 端口无明文传输）。但**传输加密解决不了“落盘明文”风险**：默认情况下，Kubernetes 写入 `etcd` 的 **Secret 依然是明文**（第 8 章强调过 base64 只是编码不是加密！）。任何窃取到 `etcd` 快照备份文件或底层磁盘数据的人，都能直接读出集群里的全部数据库密码与云厂商 AK/SK。

### 14.3.2 静态加密基础：`EncryptionConfiguration`（`aescbc`）

通过给 `kube-apiserver` 挂载 `--encryption-provider-config=/etc/kubernetes/enc/enc.yaml`，即可让 `apiserver` 在**写入 `etcd` 前自动加密、读取时自动解密**（对业务应用完全透明）：

```yaml
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
- resources:
  - secrets
  # 生产还可按需加入 configmaps 或敏感 CRD
  providers:
  - aescbc:
      keys:
      - name: key1
        secret: <32字节随机密钥的 base64 编码>   # 生成：head -c 32 /dev/urandom | base64
  - identity: {}                                 # 兜底读取存量未加密数据，必须放在最后！
```

**四个核心运行机制**：

1. **`providers` 顺序决定读写语义**：永远使用**列表第一项**加密新写入的数据；读取时按列表顺序逐个尝试解密。因此 `aescbc` 加密写入，`identity` 兜底解密存量明文。
2. **只加密新写入的数据**：启用后存量旧 Secret 仍为明文，必须执行一次全量重写触发加密：
   `kubectl get secrets --all-namespaces -o json | kubectl replace -f -`
3. **验证密文落盘（实验 14 Lab 1 实测）**：由于 `kubeadm` 宿主机通常未安装 `etcdctl`，可进入 `etcd` 静态 Pod 容器内直查：

```bash
kubectl -n kube-system exec etcd-node1 -- etcdctl \
  --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  get /registry/secrets/default/my-secret
# 若输出以 k8s:enc:aescbc:v1:key1: 开头，证明已密文落盘！
# 而执行 kubectl get secret my-secret -o yaml 仍正常返回明文（base64）
```

### 14.3.3 生产级标准：KMS v2 信封加密（Envelope Encryption，GA）

本地 `aescbc` 方案虽适合教学与小集群，但存在明显生产短板：**密钥明文躺在控制面磁盘文件里**，且轮换密钥操作繁琐、极易出错。因此 Kubernetes 生产环境强烈推荐 **KMS v2 信封加密（`apiVersion: v2`，v1.29+ GA，v1.38 标准）**——对接外部硬件安全模块/密钥管理服务（AWS KMS、GCP Cloud KMS、Azure Key Vault、HashiCorp Vault）：

```mermaid
sequenceDiagram
    participant API as kube-apiserver\n（内存缓存 DEK）
    participant Plugin as KMS v2 插件\n（本地 Unix Socket gRPC）
    participant KMS as 外部 KMS / HSM\n（托管主密钥 KEK）
    participant ETCD as etcd 存储

    Note over API,ETCD: 写入加密流程（信封加密）
    API->>API: 1. 本地生成随机 DEK（数据加密密钥）\n用 DEK 加密 Secret 数据
    API->>Plugin: 2. 仅发送 DEK 请求加密
    Plugin->>KMS: 3. 调用 KMS 用 KEK（主密钥）加密 DEK
    KMS-->>Plugin: 返回密文 DEK + key_id
    Plugin-->>API: 返回加密后的 DEK
    API->>ETCD: 4. 落盘：[密文数据 + 密文 DEK + key_id]\n（KEK 永不离开 KMS！）

    Note over API,ETCD: 读取解密流程（高并发缓存优化）
    API->>ETCD: 读取密文对象
    API->>API: 查本地内存缓存是否命中该密文 DEK？
    alt 未命中缓存
        API->>Plugin: 请求用 KMS 解密 DEK
        Plugin->>KMS: 调 KMS 解密（按 key_id 精准定位版本）
        KMS-->>API: 返回明文 DEK 并缓存
    end
    API->>API: 用 DEK 在内存瞬时解密 Secret 返回客户端
```

> 读图要点：**DEK（数据加密密钥）在本地加密大体积数据，KEK（密钥加密密钥）在云端 HSM 里只负责加密那把小小的 DEK**。这样既保证主密钥 KEK 永不出硬件边界、支持无感零停机密钥轮换（依靠 `key_id`），又避免了每次读写 Secret 都调外部 KMS API 造成控制面延迟飙升。

```yaml
# KMS v2 EncryptionConfiguration 生产配置示例
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
- resources:
  - secrets
  providers:
  - kms:
      apiVersion: v2                             # 务必使用 v2（旧版 v1 已弃用移除）
      name: corp-vault-kms
      endpoint: unix:///var/run/kmsplugin/socket.sock
      timeout: 3s
  - identity: {}
```

**加密 Provider 选型对比**：

| Provider | 安全性 | 性能 | 密钥轮换复杂度 | 适用场景 |
|:---|:---|:---:|:---|:---|
| `identity` | 无（明文落盘） | 最高 | — | 仅作存量兜底放在 `providers` 最末尾 |
| `aescbc` | 中（密钥在本地文件） | 高 | 高（手动改文件 + 全量重写） | 教学实验（实验 14 Lab 1）、隔离内网小集群 |
| `secretbox` | 中（XSalsa20-Poly1305） | 极高 | 高（同样是本地静态密钥） | 比 `aescbc` 更现代的本地静态加密算法 |
| **`kms` v2（GA）** | **最高（KEK 托管 HSM）** | 高（DEK 复用与缓存） | **极低（`key_id` 无损轮换）** | **所有公有云与合规企业生产集群首选** |

#### 静态加密密钥零停机轮换四步法（`aescbc`）

如果仍使用本地 `aescbc` 密钥，务必严格按以下四步轮换，**切忌直接替换原有密钥行**：

1. **追加新密钥并置顶**：在 `keys` 列表首位插入 `key2`，**保留原 `key1` 在第二位**（`key2` 加密新写，`key1` 仍可解旧读）。
2. **重启控制面加载**：多控制面集群逐台同步 `/etc/kubernetes/enc/enc.yaml` 并确认所有 `kube-apiserver` 已重载新配置。
3. **全量重写触发重新加密**：执行 `kubectl get secrets --all-namespaces -o json | kubectl replace -f -`（所有 Secret 都会自动用 `key2` 重写落盘）。
4. **验证无旧前缀后下线旧密钥**：通过 `etcdctl` 确认已无 `k8s:enc:aescbc:v1:key1:` 存量对象，再安全移除 `key1`。

---

## 14.4 kubelet 安全：`10250` 端口防裸奔

工作节点上的 `kubelet` 暴露 `10250/TCP` HTTPS API——`kube-apiserver` 通过它拉取容器日志、执行 `kubectl exec`、采集监控指标。如果配置失误，攻击者能直连节点 `10250` 端口接管整台机器的所有容器！

`kubeadm` 默认写入 `/var/lib/kubelet/config.yaml` 的安全基线如下：

```yaml
authentication:
  anonymous:
    enabled: false      # 严禁匿名访问！默认拒绝一切未携带凭据的请求
  webhook:
    enabled: true       # 通过 TokenReview 把令牌交给 apiserver 统一验真
authorization:
  mode: Webhook         # 通过 SubjectAccessReview 委托 apiserver 执行 RBAC 校验
readOnlyPort: 0         # 关闭不安全的只读 10255 端口（防未认证信息泄露）
```

> **核心认知**：**`kubelet` 自己不存用户表也不维护独立权限表**——它通过 Webhook 把认证与授权 100% 委托给 `kube-apiserver`，与集群共用同一套 RBAC 体系。**严禁在任何生产节点将 `anonymous.enabled` 改为 `true` 或将 `authorization.mode` 改为 `AlwaysAllow`！**

---

## 14.5 API Server 审计日志：四阶段与合规策略设计 ⭐

### 14.5.1 审计（Audit）与事件（Events）的本质区别

- **Events（第 19 章）**：描述“Pod 调度失败/探针挂了”等对象状态变化，默认仅保留 **1 小时**，供日常排障用。
- **Audit Logs（审计日志）**：按时间顺序不可篡改地记录**每一条访问 `kube-apiserver` 的 API 请求**（谁、源 IP、何时、操作了什么资源、返回码多少），供安全合规（等保/SOC2/PCI-DSS）、取证溯源与入侵检测使用。

### 14.5.2 四个审计阶段（Stage）与四个记录级别（Level）

一条请求进入 `kube-apiserver` 会依次经历 **4 个审计阶段（Stage）**；而审计策略决定为每个请求记录到哪一个**详细级别（Level）**：

```mermaid
flowchart LR
    s1["阶段 1：RequestReceived\n刚收到请求尚未处理\n（常被 omitStages 跳过）"] --> s2["阶段 2：ResponseStarted\n响应头已发出、正文流式发送\n（仅 Watch/Logs/Exec 等长连接）"]
    s2 --> s3["阶段 3：ResponseComplete\n响应全部发送完毕\n（包含最终 HTTP 状态码）"]
    s1 -. "发生内部 panic 崩溃" .-> s4["阶段 4：Panic\n记录严重异常现场"]

    subgraph LVL["四个审计级别（Level，成本由低到高）"]
        l0["None（不记录）"] --> l1["Metadata（元数据·推荐基线）"] --> l2["Request（+请求体）"] --> l3["RequestResponse（+响应体·最贵）"]
    end

    style s1 fill:#F5F5F5,stroke:#666666
    style s2 fill:#FFF3E0,stroke:#E08A3C
    style s3 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style s4 fill:#FDECEA,stroke:#D94F4F
    style LVL fill:#E8F4FD,stroke:#4A90D9
```

> 读图要点：**生产黄金优化技巧**：在 `audit-policy.yaml` 顶层加上 **`omitStages: ["RequestReceived"]`**，只等请求处理完毕的 `ResponseComplete`（与异常 `Panic`）再写一条完整记录，**可直接砍掉近 50% 的冗余审计日志量，而关键取证信息（谁/何时/状态码）零丢失！**

### 14.5.3 生产合规 `audit-policy.yaml` 策略示例

规则按**从上到下、首次命中即生效**（First-Match）执行——因此高优降噪与敏感规则要放上面，兜底放最下面：

```yaml
apiVersion: audit.k8s.io/v1
kind: Policy
omitStages:
  - "RequestReceived"                   # 砍半日志量：跳过中间态，仅保留完成态与 Panic
rules:
  # 1. 降噪：丢弃高频无安全价值的健康检查与只读 watch/system 心跳
  - level: None
    nonResourceURLs: ["/healthz*", "/readyz*", "/livez*", "/version", "/metrics"]
  - level: None
    users: ["system:kube-proxy"]
    verbs: ["watch"]
  - level: None
    userGroups: ["system:nodes"]
    verbs: ["get", "list", "watch"]

  # 2. 【极关键】Secret 与 ConfigMap 仅记 Metadata！绝不记录 Request/Response 体（防日志泄漏密码！）
  - level: Metadata
    resources:
    - group: ""
      resources: ["secrets", "configmaps"]

  # 3. 高危入侵监控：谁进容器执行命令、端口转发、挂载特权资源
  - level: Request
    resources:
    - group: ""
      resources: ["pods/exec", "pods/attach", "pods/portforward"]

  # 4. 权限变更全量取证：记录 RBAC / 准入策略修改的完整请求与响应体
  - level: RequestResponse
    verbs: ["create", "update", "patch", "delete"]
    resources:
    - group: "rbac.authorization.k8s.io"
      resources: ["roles", "clusterroles", "rolebindings", "clusterrolebindings"]
    - group: "admissionregistration.k8s.io"
      resources: ["validatingadmissionpolicies", "validatingwebhookconfigurations"]

  # 5. 兜底基线：其他所有认证请求统一记录元数据
  - level: Metadata
```

在 `kube-apiserver` 静态 Pod 清单中启用审计（改后静态 Pod 自动重启生效，务必同时配日志轮转防打爆磁盘）：

```text
--audit-policy-file=/etc/kubernetes/audit-policy.yaml
--audit-log-path=/var/log/kubernetes/audit/audit.log
--audit-log-maxage=30          # 日志保留 30 天
--audit-log-maxbackup=10       # 最多保留 10 个归档文件
--audit-log-maxsize=100        # 单个文件上限 100 MB
```

> ⚠️ **生产避坑：审计日志绝对不要对 `secrets` 开 `Request` / `RequestResponse`！**
> 新手常犯的灾难性错误是为了“查得细”把 `secrets` 设为 `RequestResponse`——结果所有明文密码和证书私钥都被原封不动打进 `/var/log/kubernetes/audit/audit.log` 并同步进了 ELK/Loki 日志平台，彻底击穿了 etcd 静态加密的防线！**`secrets` 永远最高只记到 `Metadata` 级别**（知道谁在何时读了哪个 Secret 即可）。


---

## 14.6 CIS Kubernetes Benchmark 生产加固核查清单与纵深防御

### 14.6.1 四层纵深防御全景（串联第 9–14 章）

```mermaid
flowchart TB
    L1["第 1 层 · 网络隔离（第 9–10 章）\nNetworkPolicy 默认拒绝 + 白名单 + TLS"] --> L2["第 2 层 · 身份与权限（第 12 章）\nOIDC SSO + Bound SA Token + 最小权限 RBAC"]
    L2 --> L3["第 3 层 · 准入与容器加固（第 13 章）\nPSA v1.38 + CEL 策略 + 非 root/只读/seccomp"]
    L3 --> L4["第 4 层 · 基础设施与审计（本章）\nmTLS 轮换 + KMS v2 静态加密 + kubelet Webhook + Audit 日志"]

    style L1 fill:#E8F4FD,stroke:#4A90D9
    style L2 fill:#E8F4FD,stroke:#4A90D9
    style L3 fill:#FFF3E0,stroke:#E08A3C
    style L4 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

### 14.6.2 CIS Kubernetes Benchmark 核心核查清单

**CIS（Center for Internet Security）Kubernetes Benchmark** 是业界公认的集群加固合规标准，运维团队通常使用开源扫描器 **`kube-bench`** 一键自动化核对数百项配置：

| 检查域 | 关键核查项（生产必须通过项） | 核查目标 |
|:---|:---|:---|
| **Control Plane 文件权限** | `/etc/kubernetes/manifests/*.yaml`、`admin.conf`、`scheduler.conf` 权限为 `600`（仅 root 可读写）；`/etc/kubernetes/pki/*.key` 为 `600` | 防止普通宿主机用户窃取核心凭据 |
| **`kube-apiserver`** | `--anonymous-auth=false`；`--authorization-mode=Node,RBAC`；禁用 `AlwaysAllow`；开启 `--encryption-provider-config`；开启审计日志与日志轮转 | 杜绝未认证入口、保障静态加密与留痕 |
| **`etcd`** | `--client-cert-auth=true`、`--peer-client-cert-auth=true`、`--auto-tls=false`、数据目录 `/var/lib/etcd` 权限 `700` 且属主 `etcd` | 强制双向 TLS，保护核心状态文件 |
| **`controller-manager` / `scheduler`** | `--bind-address=127.0.0.1`、`--use-service-account-credentials=true`、`--profiling=false` | 关闭不必要的外网监听与调试接口 |
| **Worker `kubelet`** | `anonymous.enabled: false`、`authorization.mode: Webhook`、`readOnlyPort: 0`、`protectKernelDefaults: true` | 防止 `10250`/`10255` 成为节点突破口 |
| **工作负载与策略** | 禁用默认 SA 自动挂 Token；敏感命名空间启用 PSA `baseline`/`restricted`（锁定 `v1.38`）及默认拒绝 `NetworkPolicy` | 收敛业务容器爆炸半径 |

### 14.6.3 收敛 `kube-apiserver` 访问面与 `NodeRestriction` 准入防线（CKS 域 1–2）

`kube-apiserver` 是整座集群的控制中枢，在 CIS Benchmark 与 CKS 考纲中，收紧其暴露面并保护节点边界是最核心的两条防线。

#### 1. `kube-apiserver` 三大必检加固参数

| 加固参数 | 安全作用与推荐值 | 生产避坑与 v1.38 演进说明 |
|:---|:---|:---|
| **`--anonymous-auth=false`** | 彻底关闭全局匿名认证：未携带合法凭据的请求不再落入 `system:anonymous` / `system:unauthenticated`，而是在认证门直接返回 **`401 Unauthorized`** | **kubeadm 探针陷阱（必看）**：默认 `kube-apiserver.yaml` 的 `livenessProbe`/`readinessProbe` 直接请求 `https://127.0.0.1:6443/livez` 且**不带客户端证书**，全局设 `--anonymous-auth=false` 会导致探针收 `401` 并引发反复重启！v1.34+/v1.38 生产推荐改用 **`AuthenticationConfiguration`**（KEP-4633 GA）仅对 `/livez`、`/readyz`、`/healthz` 放行匿名探测 |
| **`--authorization-mode=Node,RBAC`** | 强制启用节点隔离授权与 RBAC；**严禁包含 `AlwaysAllow`** | 多个模式按顺序求值；`Node` 授权器限制某台 Worker 的 `kubelet` 只能读取调度到**本节点**的 Pod 所关联的 Secret/ConfigMap/PV |
| **`--profiling=false`** | 关闭 Go pprof 性能分析接口（`/debug/pprof`），降低运行时堆栈/内存信息泄露与 DoS 风险 | 同步适用于 `kube-controller-manager` 与 `kube-scheduler`（`kube-bench` 必查高危项） |

**v1.38 生产最佳实践：`AuthenticationConfiguration` 细粒度收敛匿名路径（与 `--anonymous-auth` 互斥！）**

```yaml
# /etc/kubernetes/auth/auth-config.yaml（通过 --authentication-config 挂载）
apiVersion: apiserver.config.k8s.io/v1
kind: AuthenticationConfiguration
anonymous:
  enabled: true
  conditions:
  - path: /livez       # 仅放行存活/就绪探针端点；其他一切路径未认证一律返回 401！
  - path: /readyz
  - path: /healthz
```

> **关键约束**：一旦在 `AuthenticationConfiguration` 中声明了 `anonymous` 字段，就**必须删除** `kube-apiserver` 启动参数里的 `--anonymous-auth`，否则 API Server 会因配置冲突拒绝启动。

#### 2. `NodeRestriction` 准入插件：防止被攻陷 Worker 横向篡改

即使某台工作节点被黑客彻底取得 root 并偷走 `kubelet.conf` 证书，**`NodeRestriction`** 准入插件（通过 `--enable-admission-plugins=NodeRestriction` 启用，`kubeadm` 默认开启）也能死死锁住它的破坏半径：

| 防线组件 | 所在关卡 | 核心约束对象 | 典型拦截能力 |
|:---|:---:|:---|:---|
| **`Node` 授权器**（§12.4） | ② 授权（读/写边界） | **读范围隔离** | Worker `kubelet` 只能读取**调度到本节点** Pod 的 Secret、ConfigMap 与 PV，偷不到其他节点上的机密 |
| **`NodeRestriction` 准入插件** | ③ 准入（修改内容校验） | **写字段隔离** | ① 只能修改**自身** `Node` 对象，禁改其他节点；② **禁改/禁增 `node-restriction.kubernetes.io/*` 前缀标签**与控制面敏感标签；③ 只能增删改绑定到本节点的 `Pod` |

> **为什么敏感标签要加 `node-restriction.kubernetes.io/` 前缀？** 在生产调度中，若运维用普通自定义标签标识“高密 GPU 节点”或“核心支付节点”，被攻陷的 Worker `kubelet` 仍可能篡改自身标签诱骗敏感 Pod 调度过来；为调度标签加上 `node-restriction.kubernetes.io/` 前缀（如 `node-restriction.kubernetes.io/tier=payment`）后，`kubelet` 将彻底失去修改权，必须由集群管理员操作。

### 14.6.4 真实生产排障微案例

> 🔧 **真实生产排障微案例：修改 `EncryptionConfiguration` 遗漏 `identity: {}` 导致 `kube-apiserver` 启动失败**
> **现象**：某工程师为存量集群上线 etcd 静态加密时，直接把新生成的 `enc.yaml`（只写了 `aescbc` 却**删掉了末尾的 `identity: {}`**）挂进 `kube-apiserver.yaml`。几秒后 `kubectl get nodes` 全部断连，控制面节点 `crictl logs` 疯狂输出：
> `error reading secrets: unable to transform key "/registry/secrets/kube-system/...": no matching key was found for the provided AES transformer`
>
> **根因**：存量 `etcd` 中的 Secret 仍是未加密的明文格式；删掉 `identity: {}` 兜底项后，`kube-apiserver` 强行尝试用 `aescbc` 去解密明文数据导致直接解析失败，进而引发核心控制器全线异常。更严重的是，**若后续误删了密钥文件，哪怕是已经加密过的 Secret 也永远无法解密！**
>
> **安全恢复与防坑铁律**：
>
> 1. 在控制面宿主机立即编辑 `/etc/kubernetes/enc/enc.yaml`，**补回 `- identity: {}` 到 `providers` 列表最末尾**（切勿改动原有 `aescbc` 密钥值！）。
> 2. 保存后静态 Pod 若未立即重载，用 `crictl ps` 找到并重建 `kube-apiserver` 容器（或临时移出/移回 manifest）。
> 3. 恢复后再执行全量重写让存量 Secret 逐个平滑转为密文；**密钥轮换必须“先加新密钥放首位 → 全量重写 → 确认无旧前缀后再淘汰旧密钥”**。


#### 使用 `kube-bench` 完成 CIS 扫描与修复闭环

在生产集群与 CKS 考场中，通常以一次性 Kubernetes Job（推荐镜像 `docker.io/aquasec/kube-bench:v0.17.0`）或宿主机命令行运行开源工具 **`kube-bench`**，形成四步闭环：**① 扫描（`master`/`etcd`/`node`/`policies`）→ ② 解读结果与 `Remediations`（`[PASS]` 合规 / `[FAIL]` 高危待修 / `[WARN]` 人工复核 / `[INFO]` 提示）→ ③ 备份清单并精准修复（如 `--profiling=false`、文件权限 `600`/`700`、`kubelet` 安全项）→ ④ 复扫目标编号确认翻转为 `[PASS]`**：

```bash
# 在控制面节点运行 CIS 检查（常见输出标记：[PASS] 合规、[FAIL] 高危待修、[WARN] 人工复核）
kube-bench run --targets=master,etcd,policies

# 仅复扫指定已修复的检查项（验证从 [FAIL] 变为 [PASS]）
kube-bench run --targets=master --check 1.2.1,1.3.2,1.4.1
```

> **落地建议**：不要盲目追求一次性“100% 全绿 PASS”——部分 CIS 检查项（如极严格的文件属主、`protectKernelDefaults` 依赖宿主机 sysctl 或托管控制面不可见）可能与现有发行版冲突。正确做法是结合业务安全等级（等保三级 / SOC2）固化**团队豁免基线**，并在每次集群升级或节点扩容后纳入 CI/CD 定期巡检。

#### 常见集群安全与加密故障速查表

| 报错关键词 / 现象 | 高概率根因 | 第一时间定位与修复 |
|:---|:---|:---|
| `x509: certificate has expired or is not yet valid` | 组件证书或 `kubeconfig` 客户端证书已过 1 年有效期 | `kubeadm certs check-expiration`；逐台控制面 `renew all` 并更新 `~/.kube/config` |
| `x509: certificate signed by unknown authority` | 客户端信任了错误的 CA（如重装集群后复用旧 kubeconfig） | 核对 `~/.kube/config` 的 `certificate-authority-data` 与 `/etc/kubernetes/pki/ca.crt` |
| `x509: certificate is valid for ..., not ...` | 新增了 LB VIP / 域名，但 `apiserver.crt` 的 SAN 未包含 | `openssl x509 -noout -ext subjectAltName` 检查，补充 `certSANs` 后重签 |
| `unable to transform key "/registry/secrets/..."` | `EncryptionConfiguration` 删掉了 `identity: {}` 或丢失旧密钥 | 补回末尾 `- identity: {}`（切勿改现有密钥），用 `crictl` 重载 apiserver |
| `HTTP probe failed with statuscode: 401`（`kube-apiserver`） | 开了 `--anonymous-auth=false` 但健康探针未带凭据 | 改用 `AuthenticationConfiguration` 仅放行 `/livez`、`/readyz`、`/healthz`，或为探针配认证 |
| 审计日志暴涨打爆控制面根分区 | 未设 `omitStages`、`--audit-log-maxage/maxsize` 或误对高频资源开 `RequestResponse` | 补齐 `omitStages: ["RequestReceived"]` 与轮转参数，将高频只读设为 `None` |
| `Secret` 明文意外出现在日志或 Git 历史中 | 对 `secrets` 开了 `RequestResponse` 审计，或将明文 YAML 提交代码库 | 审计立即降级为 `Metadata`；**轮换全部泄露凭据**并接入 External Secrets/Vault |

> ⚠️ **Secret 管理三大反模式（生产严禁）**
>
> 1. **把明文 Secret YAML 提交进 Git**：即使删掉最新提交，历史 commit 中依然留存（应结合 SOPS / Sealed Secrets / External Secrets Operator，见第 8 章）。
> 2. **执行 `kubectl apply` 写入含密码的对象**：`kubectl.kubernetes.io/last-applied-configuration` 注解会额外保存一份明文副本。
> 3. **在 `audit-policy.yaml` 中记录 `secrets` 请求体**：直接把密码同步进了集中式日志平台，彻底击穿静态加密防线。


---

## 14.7 实验演练指引

本章对应 [实验 14“集群安全加固、静态加密与审计日志”](../manual/14-cluster-security-hardening.md) Lab 1–4（原证书目录观察对应 [实验 12](../manual/12-authentication-and-authorization.md) Lab 1）：

- **证书目录观察（实验 12 Lab 1）**：登录控制面节点逐一对照 `/etc/kubernetes/pki/` 下的三大 CA 与叶子证书，建立实物感知
- **Lab 1（集群安全加固：证书续期与 etcd 静态加密，必做）**：
    1. 执行 `kubeadm certs check-expiration` 查看证书有效期并演示续期；
    2. 动手配置 `EncryptionConfiguration`（`aescbc` + `identity: {}`），修改 `kube-apiserver` 清单启用加密；
    3. **进入 `etcd` 容器内运行 `etcdctl get`**，亲眼见证 `k8s:enc:aescbc:v1:key1:` 密文前缀；
    4. 核对 `/var/lib/kubelet/config.yaml` 的 `anonymous.enabled: false` 与 Webhook 模式。
- **Lab 2（API Server 审计日志，推荐）**：配置 `audit-policy.yaml` 仅对 `secrets` 记录 `Metadata` 级别并验证 JSON 审计日志落盘与清理还原。
- **Lab 3（使用 `kube-bench` 执行 CIS Benchmark 扫描与组件加固，必做）**：以自包含 Job 运行 `kube-bench` 扫描 `master`/`etcd`/`node`/`policies`，解读 `[FAIL]`/`[WARN]`，实战修复 `--profiling=false`、控制面文件权限与 `kubelet` 配置后复扫验证变为 `[PASS]`。
- **Lab 4（收敛 API Server 暴露面与验证 `NodeRestriction` 准入加固，推荐）**：核查 `--authorization-mode=Node,RBAC` 与 `--enable-admission-plugins=NodeRestriction`，验证未认证请求被 `401` 拒绝（含 `AuthenticationConfiguration` 探针放行对比），并使用 `--as=system:node:node2` `--dry-run=server` 验证越权改标签被拦截。

> **教学建议**：实操 Lab 1、Lab 2、Lab 3 与 Lab 4 前务必先备份 `/etc/kubernetes/manifests/*.yaml` 到 `/tmp/`——修改静态 Pod 清单一旦写错缩进或探针受阻，`kubectl` 会瞬间失联，必须靠宿主机文件备份与 `crictl logs` 排障。

---

## 本章小结

- **证书信任链**：`/etc/kubernetes/pki/` 由主 CA、etcd CA、聚合代理 CA（默认 10 年）签发 1 年期叶子证书；`ca.key` 必须加密保管。`kubeadm certs check-expiration` 例行检查（< 90 天续期），`kubeadm certs renew all` 后务必同步刷新 `admin.conf` 等 kubeconfig 并重载控制面静态 Pod。
- **etcd 静态加密与 KMS v2**：base64 不是加密，`etcd` 默认明文存 Secret。教学用 `aescbc` + 末尾 `identity: {}` 兜底（验证看 `k8s:enc:aescbc:v1:key1:` 前缀）；**生产推荐 KMS v2 信封加密**（本地 DEK + 云端 HSM KEK），安全且支持零停机密钥轮换。
- **`kubelet` 安全与 `NodeRestriction`**：关闭匿名（`anonymous.enabled: false`）与只读端口（`readOnlyPort: 0`），认证授权全走 Webhook 委托 `kube-apiserver`；`Node` 授权器限制读边界，**`NodeRestriction` 准入插件**限制 Worker 只能改自身非敏感属性（锁死 `node-restriction.kubernetes.io/*`）。
- **API Server 收敛与审计日志**：启用 `--authorization-mode=Node,RBAC`、`--profiling=false`，收敛匿名访问（注意 `--anonymous-auth=false` 与 kubeadm 探针的 `401` 冲突，v1.34+ 推荐 `AuthenticationConfiguration`）；审计跳过 `RequestReceived` 且 **`secrets` 最高只记 `Metadata`**。
- **纵深防御与 CIS 闭环**：用 `kube-bench` 执行“扫描 → 解读 → 修复 → 复扫转 `[PASS]`”；将网络隔离（第 9–10 章）→ RBAC（第 12 章）→ 准入与容器加固（第 13 章）→ 加密、收敛与审计（本章）叠成完整的四层防御体系。

**衔接后续章节**：在 CKS 安全专家进阶篇中，后续第 15–17 章将依次展开 **OS / 内核加固 / 沙箱 / mTLS**、**软件供应链安全** 与 **运行时威胁检测与应急取证**；而集群升级、API 弃用迁移与 etcd 快照灾备则在第 18 章《集群运维、升级、API 弃用迁移与灾备》系统展开。

## 思考题

1. 为什么说“证书过期 = 集群瘫痪”？`apiserver` 证书过期和 `kubelet` 证书过期，影响面分别是什么？

    > ✅ **查看参考答案**
    > Kubernetes 组件之间全部采用双向 TLS（mTLS）通信，证书默认有效期为 1 年，过期后对端校验直接失败（`x509: certificate has expired`）并断开连接（§14.2.2）。`apiserver` 证书过期会导致 `kubectl` 和所有控制面/节点组件集体失联，整个集群瘫痪；`kubelet` 证书过期只影响该台节点与控制面之间的通信（如状态上报、`logs`、`exec`），且现代 `kubeadm` 集群默认已开启 `kubelet` 证书自动轮换。


2. 静态加密只对新写入的数据生效，存量旧 Secret 怎么办？`identity: {}` 放在最前面会怎样？

    > ✅ **查看参考答案**
    > 必须在 `EncryptionConfiguration` 的 `providers` 列表**最末尾**保留 `- identity: {}` 作为兜底，用于正常读取存量未加密的明文 Secret；随后执行一次全量重写（`kubectl get secrets -A -o json | kubectl replace -f -`）即可把旧数据平滑转为密文（§14.3.2）。如果把 `identity: {}` 错放到了**最前面**，新写入的 Secret 将继续以明文落盘，静态加密彻底失效！


3. 拿到 `etcd` 备份文件能直接看到 Secret 密码吗？分别讨论“未配加密”“配了加密且密钥安全”“配了加密但密钥泄露”三种情况。

    > ✅ **查看参考答案**
    > ① **未配静态加密**：能直接看到全部明文密码（Secret 的 base64 只是格式编码，秒解码还原）；② **配了加密且密钥安全**：不能，备份文件里是带前缀（如 `k8s:enc:aescbc:v1:key1:` 或 `k8s:enc:kms:v2:...`）的密文，无密钥无法解开；③ **配了加密但密钥泄露**：同样可被解密。因此生产上密钥必须托管于外部 KMS/HSM，同时备份文件本身也必须按高度敏感数据加密异地存放（§14.3）。


4. `kubelet` 的 `anonymous.enabled` 改成 `true` 会有什么风险？Webhook 模式的意义是什么？

    > ✅ **查看参考答案**
    > `kubelet` 的 `10250` 端口暴露了执行命令（`exec`）、取日志（`logs`）、读指标等高危能力；如果开启匿名访问，任何网络可达的攻击者无需凭据即可直接控制节点上的所有容器，相当于节点彻底“裸奔”（§14.4）。Webhook 模式的意义是让 `kubelet` 把认证（`TokenReview`）与授权（`SubjectAccessReview`）全部委托给 `kube-apiserver`，确保节点与集群共用同一套统一身份和 RBAC 体系，避免权限割裂。


5. 在设计 `audit-policy.yaml` 时，为什么建议加 `omitStages: ["RequestReceived"]`？为什么 `secrets` 资源绝不能设为 `RequestResponse` 级别？

    > ✅ **查看参考答案**
    > 加入 `omitStages: ["RequestReceived"]` 后，系统跳过请求刚到达时的中间态记录，仅在请求结束（`ResponseComplete`）或异常崩溃（`Panic`）时记录一条含最终状态码的完整日志，可将审计日志体量直接减少近 50% 而不丢失取证关键信息。而 **`secrets` 绝不能设为 `Request` 或 `RequestResponse`**，因为那样会把 Secret 的明文/base64 密码原样写入审计日志文件及下游日志平台，导致二次泄露，彻底破坏静态加密的价值——`secrets` 最高只记 `Metadata` 级别（§14.5.2、§14.5.3）。


6. 证书续期（`kubeadm certs renew all`）后为什么 `kubeconfig`（如 `admin.conf`）可能需要重新生成？

    > ✅ **查看参考答案**
    > `kubeadm certs renew all` 会顺延 `/etc/kubernetes/pki/` 下的服务端/客户端证书以及控制面 kubeconfig 文件，但**不会自动更新用户已拷贝到 `~/.kube/config` 中的旧客户端证书副本**；在某些版本或特定文件缺失/过期场景下，还需执行 `kubeadm init phase kubeconfig admin` 重新生成并覆盖 `$HOME/.kube/config`，否则 `kubectl` 仍会拿着旧证书报过期错误（§14.2.3）。


7. 生产环境下，**KMS v2 信封加密**相比本地静态 `aescbc` 有哪些核心优势？DEK 和 KEK 各自扮演什么角色？

    > ✅ **查看参考答案**
    > 核心优势：① 主密钥不落在控制面节点本地磁盘上，攻破节点文件也拿不到根密钥；② 支持依靠 `key_id` 实现零停机无缝轮换密钥；③ 结合内存缓存兼顾高安全与低延迟（§14.3.3）。角色分工：**DEK（数据加密密钥）** 由 `kube-apiserver` 本地生成并缓存，负责真正加密 Secret 数据本体；**KEK（密钥加密密钥）** 永久驻留在外部 KMS/HSM 中永不出境，仅负责加密保护那把小小的 DEK。


8. 已经有 `--authorization-mode=Node,RBAC` 了，为什么控制面还必须启用 `NodeRestriction` 准入插件？

    > ✅ **查看参考答案**
    > `Node` 授权器主要解决**读/访问范围隔离**（限制某台 `kubelet` 只能读取调度到本节点的 Pod 关联的 Secret/ConfigMap/PV），而 **`NodeRestriction` 准入插件**解决**写字段与标签边界**——阻止被攻陷的 Worker `kubelet` 修改其他节点对象、修改或伪造 `node-restriction.kubernetes.io/*` 等敏感标签以及操作非本节点的 Pod，两者共同组成节点防横向移动的双保险（§14.6.3）。


9. 为什么在 `kubeadm` 默认集群中直接给 `kube-apiserver` 添加 `--anonymous-auth=false` 可能导致控制面反复重启？v1.34+/v1.38 推荐怎么优雅解决？

    > ✅ **查看参考答案**
    > 因为 `kubeadm` 默认生成的 `livenessProbe` / `readinessProbe` / `startupProbe` 通过无证书的 HTTPS 请求探测 `127.0.0.1:6443/livez`（或 `/readyz`），全局关闭匿名认证后这些探针会收到 `401 Unauthorized` 并被 `kubelet` 判定为失败进而重启容器（§14.6.3）。v1.34+/v1.38 推荐改用 `StructuredAuthenticationConfiguration`（`apiVersion: apiserver.config.k8s.io/v1`、`kind: AuthenticationConfiguration`），通过 `anonymous.conditions` **仅对 `/livez`、`/readyz`、`/healthz` 放行匿名探测**，同时移除 `--anonymous-auth` CLI 参数（二者互斥），其余一切 API 端点未认证一律返回 `401`。


> 🎯 **CKA / CKS 考点标注（集群加固、加密、审计与 CIS 合规）**
>
> - **必考命令**：`kubeadm certs check-expiration`、`kubeadm certs renew all`、`kubeadm init phase kubeconfig admin`、`kube-bench run`、`etcdctl snapshot save / restore`（第 18 章深化）、`crictl ps / logs`（apiserver 挂掉时绕过 kubectl 排障）
> - **必考机制**：三大 CA 信任链与过期影响、`EncryptionConfiguration`（`aescbc` / `kms` v2 / `identity: {}` 兜底）、`kubelet` 安全基线（禁匿名 + Webhook）、审计日志四阶段与四级别、`NodeRestriction` 与 `kube-apiserver` 参数收敛（`--anonymous-auth=false` / `AuthenticationConfiguration`、`--authorization-mode=Node,RBAC`、`--profiling=false`）
> - **高频场景题**：控制面证书即将过期执行全量续期、为集群启用 `etcd` 静态加密并进容器用 `etcdctl` 验证密文前缀、使用 `kube-bench` 扫描并修复 `[FAIL]` 项后复扫转 `[PASS]`、检查与加固 `kube-apiserver`/`kubelet` 配置
> - **排障联动（域 5）**：`x509: certificate has expired`（证书过期）、`x509: certificate signed by unknown authority`（CA 不匹配）、`unable to transform key`（静态加密漏 `identity: {}` 或密钥丢失）、`HTTP probe failed with statuscode: 401`（全局禁匿名误伤探针）


---

# 第 15 章 操作系统、内核加固与微服务隔离

> **版本基线**：Kubernetes v1.38（GA） · containerd 2.4.x · Ubuntu 24.04 ｜ **认证标签**：CKS ｜ **建议学时**：6 学时（理论 3h + 实验 3h） ｜ **前置章节**：第 14 章 集群安全加固与 CIS 合规 ｜ **配套实验**：实验 15 操作系统、内核加固与微服务隔离（Lab 1–5） ｜ **考核域覆盖**：CKS 域 3（System Hardening 10%）· CKS 域 4（Minimize Microservice Vulnerabilities 20%）

> 第 14 章把 Kubernetes 控制面、etcd 与 `kubelet` 的配置防线收紧了，但容器归根结底是运行在宿主机 Linux 内核上的进程。只要宿主机多开了一个危险端口、容器逃逸后摸到共享内核，或者东西向流量在节点之间明文裸奔，上层 RBAC 与准入控制就会被“绕后突破”。本章下沉到**操作系统减面、端口与防火墙收敛、Linux 内核强制访问控制（AppArmor / Seccomp）、强隔离沙箱运行时（`gVisor` / `Kata Containers`）与 Pod-to-Pod 东西向加密（Calico WireGuard + Istio `STRICT` mTLS）**，建立从宿主机底座到微服务通信的全栈隔离边界。配套 [实验 15“操作系统、内核加固与微服务隔离”](../manual/15-os-kernel-sandbox-mtls.md) Lab 1–5；全章基于 **Kubernetes v1.38.0 · containerd 2.4.x · Ubuntu 24.04 LTS · Calico v3.32.4**。

## 学习目标

学完本章，你应该能够：

1. 制定宿主机操作系统减面清单，完成非必要 `systemd` 服务停用、软件包清理、Linux 用户/组与 `sudoers` 最小化、SSH 安全加固及内核 `sysctl` 基线收敛
2. 使用 `ss -tulnp` 审计控制面与 Worker 节点监听端口，区分合法 Kubernetes 端口与多余暴露面，并基于 `ufw` / `iptables` 设计不误锁业务与 SSH 的主机防火墙基线
3. 解释 Linux 内核安全模块 **AppArmor** 与系统调用过滤器 **Seccomp** 的拦截机制，熟练使用 Kubernetes v1.30+ 原生 GA 字段 `securityContext.appArmorProfile` 与 `seccompProfile`（`RuntimeDefault` / `Localhost`）绑定自定义策略
4. 阐述共享内核容器在不可信多租户场景下的逃逸风险，完成 `gVisor`（`runsc`）与 `Kata Containers` 的架构选型，并掌握 `containerd` 2.x 与 `RuntimeClass` `handler` 配置链路
5. 在保留 **Calico v3.32.4** 基础集群的前提下，理解 **Calico WireGuard**（L3/L4 节点间加密）与 **Istio `PeerAuthentication: STRICT`**（L7 mTLS 双向认证）的原理、边界与部署取舍，并能与 **Cilium Transparent Encryption** 进行架构对照
6. 独立排查 AppArmor/Seccomp 误杀系统调用以及 `RuntimeClass` 未注册导致的 `CreateContainerError` 等生产故障

---

## 15.1 宿主机操作系统减面与最小权限 IAM

纵深防御的第一条原则是**缩小攻击面（Minimize Attack Surface）**。一台承载 Kubernetes 节点的 Ubuntu 24.04 服务器，其唯一职责是稳定运行容器运行时、`kubelet`、CNI 插件及经审批的系统守护进程。任何与容器承载无关的软件、服务、特权账户或远程登录入口，都是在替攻击者准备“立足点（Foothold）”与“提权跳板（Privilege Escalation Path）”。

### 15.1.1 停用多余 `systemd` 服务与卸载多余软件包

传统通用 Linux 镜像往往预装了面向桌面或传统运维的服务与工具，例如：

- **非必要网络监听服务**：`apache2`、`nginx`（宿主机层）、`smbd`（Samba）、`avahi-daemon`（mDNS 广播）、`cups`（打印服务）、`rpcbind` / `nfs-server`（无 NFS 需求时）、`bluetooth`；
- **非必要排查与编译工具**：生产节点上长期保留 `gcc`、`make`、多版本 `curl`/`wget`/`nc`（netcat）、`tcpdump`、`telnet` 会显著降低攻击者在宿主机上编译内核提权漏洞（Exploit）或横向渗透的成本；
- **容器镜像与运行时职责混淆**：不要在同一台生产节点同时长期运行 `dockerd` 与 `containerd` 双套守护进程，除非经过明确评估（例如专用构建机）；否则 `docker.sock` 暴露面等同于宿主机 root 权限。

清理遵循**先停用观察、再彻底卸载或屏蔽（mask）**的安全顺序：

```bash
# 仅作验证概念示例：查看当前运行中且开机自启的系统服务
systemctl list-units --type=service --state=running
systemctl list-unit-files --type=service --state=enabled

# 对确认无依赖的非必要服务执行停用 + 屏蔽（prevent dbus/socket 意外拉起）
systemctl disable --now <service-name>
systemctl mask <service-name>
```

> ⚠️ **生产避坑**
> 不要盲目批量卸载系统基础包或停用 `sshd`、`systemd-journald`、`systemd-resolved`、`containerd`、`kubelet`、`chrony`/`systemd-timesyncd`（时间同步失漂移会直接触发 TLS 证书校验失败与 etcd 选举抖动）。变更前应先确认云厂商 Agent（如云监控、元数据服务客户端）依赖关系，并在单台 Worker 节点上 `cordon` 后灰度验证。


### 15.1.2 Linux 用户、组与 `sudoers` 最小化

宿主机身份与访问管理（IAM）的目标是：**日常运维用个人低权账号，提权行为留痕且受限，彻底消除共享 root 与僵尸账号**。

核心核查维度如下：

1. **审计 `/etc/passwd` 与 `/etc/group`**：
   - 检查是否存在除 `root` 以外 `UID=0` 的隐藏超管账号（`awk -F: '$3 == 0 {print $1}' /etc/passwd`）；
   - 将无需交互登录的系统服务账号 Shell 设为 `/usr/sbin/nologin` 或 `/bin/false`；
   - 清理离职人员账号或已废弃项目测试账号（`userdel -r <user>`，先备份必要文件）；
   - 确认 `docker`、`lxd`、`sudo`、`wheel` 等高危用户组中没有多余成员——加入 `docker` 或 `lxd` 组等同于免密获取宿主机 root。
2. **收紧 `/etc/sudoers` 与 `/etc/sudoers.d/`**：
   - 禁止滥用 `NOPASSWD: ALL`（自动化运维若确需免密，应精确限制到绝对路径命令白名单，且避免授权 `vi`、`less`、`find`、`python3` 等可轻易 Shell 逃逸的程序）；
   - 任何修改务必使用 `visudo` 或 `visudo -c -f /etc/sudoers.d/<file>` 做语法校验，防止语法错误导致所有 `sudo` 会话失效。
3. **保护关键权限文件**：
   - `/etc/passwd` 为 `644`、`/etc/shadow` 为 `640`（或 `000`/`600`，属主 `root:shadow`）、`/etc/ssh/sshd_config` 为 `600`。

### 15.1.3 SSH 安全加固（`/etc/ssh/sshd_config`）

SSH 是生产节点最常暴露在扫描器面前的远程管理入口。生产基线（对齐 Ubuntu 24.04 OpenSSH 9.x）建议在 `/etc/ssh/sshd_config.d/99-hardening.conf` 中集中覆盖以下配置：

| 参数 | 加固推荐值 | 安全目的 |
|---|---|---|
| `PermitRootLogin` | `no` | 禁止 root 直接远程登录，强制经由个人低权账号登录后再 `sudo`，确保操作可审计溯源 |
| `PasswordAuthentication` | `no` | 关闭密码认证，杜绝暴力破解与弱口令风险 |
| `KbdInteractiveAuthentication` | `no` | 关闭键盘交互认证（旧版为 `ChallengeResponseAuthentication`），堵住 PAM 旁路密码认证 |
| `PubkeyAuthentication` | `yes` | 仅允许 SSH 公钥（优先 `ed25519` 或 ≥3072 位 `rsa`）登录 |
| `PermitEmptyPasswords` | `no` | 显式禁止空密码账户登录 |
| `AllowUsers` / `AllowGroups` | `opsadmin`（按需） | 严格限定允许 SSH 登录的用户或组白名单 |
| `MaxAuthTries` | `3` | 限制单次连接最大认证尝试次数 |
| `ClientAliveInterval` / `ClientAliveCountMax` | `300` / `2` | 空闲 10 分钟自动断开僵尸会话，减少会话劫持窗口 |
| `X11Forwarding` / `AllowTcpForwarding` | `no` / `no` | 关闭不必要的图形与端口转发隧道（若运维需经跳板机 `-L` 转发，仅在跳板机受控放行） |

> 💡 **核心认知**
> 加固 SSH 的黄金铁律是**“保留现有会话、新建终端验证、通过后再断开”**。修改配置后必须先运行 `sshd -t` 校验语法，再 `systemctl reload ssh`（使用 `reload` 而非直接 `restart`，避免切断当前排障连接），并另开终端确认公钥 + `sudo` 登录后才能关闭原会话。


### 15.1.4 内核 `sysctl` 安全基线

在满足 Kubernetes 网络前提（`net.ipv4.ip_forward = 1`、`net.bridge.bridge-nf-call-iptables = 1`）的基础上，可以通过 `/etc/sysctl.d/99-k8s-hardening.conf` 收紧一组高性价比的 Linux 内核防探测与防提权参数：

```text
# 限制非特权用户读取内核日志（避免泄露内核地址与敏感信息）
kernel.dmesg_restrict = 1
# 隐藏 /proc/kallsyms 中的内核符号地址，增加内核漏洞利用（KASLR 绕过）难度
kernel.kptr_restrict = 2
# 限制进程 ptrace 调试关系（1=仅允许父子进程 ptrace，防同用户恶意进程附加注入）
kernel.yama.ptrace_scope = 1
# 禁止非特权用户使用 eBPF，防止恶意容器/进程加载探测或篡改 BPF 程序
kernel.unprivileged_bpf_disabled = 1
# 开启 SYN Cookie 防御 TCP SYN Flood
net.ipv4.tcp_syncookies = 1
# 禁止接受与发送 ICMP 重定向报文，防范中间人路由劫持
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.default.accept_redirects = 0
# 开启源路由禁用
net.ipv4.conf.all.accept_source_route = 0
# 注意：Calico 等 CNI 环境下 rp_filter 通常设为 2（宽松模式）或按 CNI 文档要求，切勿盲目设为 1
net.ipv4.conf.all.rp_filter = 2
```

> ⚠️ **生产避坑**
> 不要照搬传统单机基线去修改 `net.ipv4.ip_forward = 0` 或强行设 `net.ipv4.conf.all.rp_filter = 1`。前者会瞬间阻断所有跨 Pod 转发；后者在非对称路由或多网卡叠加网络（如 Calico IPIP/VXLAN/WireGuard）下会直接丢弃合法回包。此外，Kubernetes 在 [第 14 章](ch14-cluster-security-hardening-and-cis.md) 中 `kubelet` 若开启 `protectKernelDefaults: true`，会强校验若干 `vm.*` 与 `kernel.*` 参数，变更前需一并核对。


---

## 15.2 节点网络暴露面收敛与端口审计

宿主机减面完成后，下一步是摸清节点正在对外监听哪些端口：**“你看不见的监听端口，就是你防御盲区里的后门。”**

### 15.2.1 使用 `ss -tulnp` 核对合法端口

相较于已过时的 `netstat`，现代 Linux 推荐使用基于 Netlink 的 `ss -tulnp`（`-t` TCP、`-u` UDP、`-l` 仅监听、`-n` 数字端口不反解、`-p` 显示进程名与 PID）：

- 若发现绑定在 `0.0.0.0` 或 `[::]` 上的陌生进程（例如临时启动的 HTTP 测试服务、未授权的 `redis`/`node_exporter`、历史遗留代理），立即溯源所属 `systemd` unit 或容器并下线；
- 若属于内部控制面指标端口（如 `kube-controller-manager` 的 `10257`、`kube-scheduler` 的 `10259`、`etcd` 指标 `2381`），务必确认其绑定地址为 `127.0.0.1` 而非全网卡（对齐第 14 章 CIS 加固要求）。

下表列出 Kubernetes v1.38 + Calico v3.32.4（VXLAN/BGP/WireGuard）标准节点的合法端口基线，用于审计对照：

| 节点角色 | 协议/端口 | 所属组件 | 放行范围建议 |
|---|---|---|---|
| 控制面 | TCP `6443` | `kube-apiserver` | 管理员堡垒机、集群所有节点及 LB |
| 控制面 | TCP `2379–2380` | `etcd` 客户端与对等节点 | **仅控制面节点间**及 `kube-apiserver`（严禁对 Worker/公网放行） |
| 控制面 | TCP `10257` / `10259` | `controller-manager` / `scheduler` | `127.0.0.1` 本地（若跨节点抓指标需 TLS + 防火墙限源） |
| 全节点 | TCP `10250` | `kubelet` API | 控制面与监控系统（禁止公网访问） |
| 全节点 | TCP `22` | `sshd` | 仅管理跳板机/内网运维网段 |
| Worker | TCP `30000–32767` | NodePort 服务范围 | 按业务需要放行（走 LB/Gateway 时可仅放行 LB 网段） |
| 全节点（Calico） | TCP `179` | BGP（Calico BIRD） | 仅集群节点间（纯 VXLAN 模式下无需放行） |
| 全节点（Calico） | UDP `4789` | VXLAN（如 GCP 推荐模式） | 仅集群节点间 |
| 全节点（Calico） | UDP `51820` / `51821` | WireGuard IPv4 / IPv6 | 开启 §15.5.2 节点间加密时仅集群节点间放行 |

### 15.2.2 主机防火墙基线（`ufw` / `iptables`）

在云安全组（Security Group / VPC Firewall）之外，宿主机本地防火墙提供了第二道网络边界（即使安全组被误改为全通，本地策略仍能守住节点核心端口）。Ubuntu 24.04 默认集成 `ufw`（底层操作 `iptables`/`nftables`）。

配置主机防火墙时必须牢记两条工程红线：

1. **先放行 SSH 与控制面关键端口，再执行 `ufw enable`**：否则启用默认拒绝入站（`default deny incoming`）的瞬间就会锁死远程管理会话；
2. **明确放行 CNI 隧道与 Pod 网段路由流量**：Calico VXLAN（UDP `4789`）、BGP（TCP `179`）以及 WireGuard（UDP `51820`）若被 `ufw` 拦截，会导致跨节点 Pod 流量全部超时、CoreDNS 失联。

```bash
# 仅作关键顺序示意（完整实验见实验 15 Lab 1）
ufw default deny incoming
ufw default allow outgoing
ufw allow from 192.168.0.0/24 to any port 22 proto tcp comment "SSH internal only"
ufw allow from 192.168.0.0/24 to any port 10250 proto tcp comment "kubelet API"
ufw allow from 192.168.0.0/24 to any port 4789 proto udp comment "Calico VXLAN"
# 核对规则无误后再启用（生产环境建议提前在控制台保留带外 VNC/Serial Console）
ufw --dry-run status
```

> ℹ️ **排障关联**
> 第 20 章排障方法论中，当新节点刚加入集群就出现 `kubectl logs`/`exec` 超时（TCP `10250`）或跨节点 `curl` 不通（UDP `4789` / TCP `179` / UDP `51820`），除检查 Calico Pod 状态外，**第一优先级就应核对 `ufw status numbered` 或 `iptables -L INPUT -n -v` 的丢包计数**。


---

## 15.3 Linux 内核强制访问控制与系统调用过滤：AppArmor 与 Seccomp

当攻击者已经通过业务漏洞（如 RCE、反序列化）在容器内拿到执行权限，宿主机减面与防火墙无法阻止他访问容器内部资源。此时必须依靠 Linux 内核提供的**纵深拦截双闸门**：**AppArmor**（管“能碰哪些文件、网络和能力”）与 **Seccomp**（管“能调用哪些内核系统调用”）。

### 15.3.1 内核防线请求拦截全景

```mermaid
flowchart TD
    app["容器内进程发起操作\n（如 open /etc/shadow 或 mkdir）"] --> sc{"Seccomp-BPF\n系统调用白名单/黑名单"}
    sc -- "命中 ERRNO / KILL" --> block1["直接拒绝系统调用\n（返回 EPERM 或终止进程）"]
    sc -- "命中 LOG" --> audit1["允许执行并写内核审计日志\n（用于基线采集与灰度）"]
    audit1 --> cap{"Linux Capabilities &\nDAC 权限检查"}
    sc -- "命中 ALLOW" --> cap
    cap -- "越权" --> block2["返回 EACCES / EPERM"]
    cap -- "通过" --> aa{"AppArmor LSM\n路径与资源强制访问控制"}
    aa -- "Enforce 模式拒绝" --> block3["内核拦截并写 DENIED 日志\n（Permission denied）"]
    aa -- "Complain 模式" --> audit2["放行但记录 ALLOWED 日志\n（策略调优期）"]
    aa -- "匹配允许规则" --> kern(["Linux 内核执行目标操作"])
    audit2 --> kern

    style app fill:#FFF3E0,stroke:#E08A3C
    style sc fill:#E8F4FD,stroke:#4A90D9
    style cap fill:#F5F5F5,stroke:#666666
    style aa fill:#E8F4FD,stroke:#4A90D9
    style kern fill:#E8F8E8,stroke:#5BA85B
    style block1 fill:#FDECEA,stroke:#D94F4F
    style block2 fill:#FDECEA,stroke:#D94F4F
    style block3 fill:#FDECEA,stroke:#D94F4F
```

> 读图要点：容器进程发起系统调用时，会**依次经过 Seccomp（系统调用入口过滤）→ DAC 与 Linux Capabilities（传统属主与特权位检查）→ AppArmor（LSM 钩子上的路径级强制访问控制）**。任一层拒绝即终止操作，只有全部放行才会真正进入内核执行逻辑；这种多层过滤使“哪怕漏过单一策略”也不会瞬间直达内核关键代码。

### 15.3.2 AppArmor 深度实战与 Kubernetes 原生字段（v1.30+ GA）

**AppArmor** 是 Ubuntu / Debian 系列默认内置的 Linux 安全模块（LSM），它通过**基于文件路径（Path-based）**的配置文件（Profile）限定进程可以读写执行哪些路径、能否发起特定网络操作或使用哪些 Capability（对比之下，RHEL/CentOS 体系默认使用基于安全标签的 SELinux）。

AppArmor 配置文件有三种核心运行模式：

- **`enforce`（强制模式）**：严格执行规则，违规操作直接被内核拒绝（返回 `Permission denied`）并记录 `apparmor="DENIED"` 审计日志；
- **`complain`（抱怨/学习模式）**：不拦截操作，仅将本该被拒绝的行为记为 `apparmor="ALLOWED"` 日志，专门用于上线新策略前的行为采集；
- **`unconfined` / `disabled`**：完全不受 AppArmor 限制。

节点侧核心运维工具：

- `aa-status`：查看内核是否启用 AppArmor，以及当前已加载的 `enforce` / `complain` Profile 列表；
- `apparmor_parser -q <profile>`：编译并加载自定义 Profile 到内核（`-r` 替换重载，`-R` 从内核卸载）。

下面是一个最小化的“禁止容器写入任意文件”自定义 AppArmor Profile 示例（位于 `/etc/apparmor.d/k8s-deny-write`）：

```text
#include <tunables/global>

profile k8s-deny-write flags=(attach_disconnected) {
  #include <abstractions/base>

  file,
  # 拒绝所有写入权限（w）
  deny /** w,
}
```

> 关键语法细节：`flags=(attach_disconnected)` 在容器环境下至关重要，因为挂载命名空间隔离后的路径可能相对于宿主机处于 disconnected 状态；缺少该标记时，AppArmor 可能对合法路径也产生误判。

**Kubernetes v1.30+ 原生字段演进（重要）**：

在早期版本（v1.29 及以前），Kubernetes 只能通过 **Beta 注解**为容器指定 AppArmor Profile；从 **v1.30 起，`securityContext.appArmorProfile` 正式晋升为 GA 原生字段**（v1.38 基线已全面采用），既可写在 **Pod 级**（`spec.securityContext`）也可写在**容器级**（`spec.containers[].securityContext`，容器级优先级更高）：

| 维度 | 旧版 Beta 注解（已弃用，仅作兼容了解） | v1.30+ GA 原生字段（推荐/考纲要求） |
|---|---|---|
| 配置位置 | `metadata.annotations` | `spec.securityContext.appArmorProfile` 或容器级 `securityContext.appArmorProfile` |
| 写法示例 | `container.apparmor.security.beta.kubernetes.io/<容器名>: localhost/k8s-deny-write` | `type: Localhost` + `localhostProfile: k8s-deny-write` |
| 准入与 Schema 校验 | 自由字符串注解，易拼写错误静默失效 | 强类型 OpenAPI Schema 校验，Pod Security Admission（PSA）原生识别 |
| 支持的 `type` 取值 | `runtime/default`、`localhost/<name>`、`unconfined` | `RuntimeDefault`、`Localhost`、`Unconfined` |

原生字段标准 YAML 片段如下：

```yaml
securityContext:
  appArmorProfile:
    type: Localhost
    localhostProfile: k8s-deny-write
```

> ⚠️ **生产避坑**
> 1. **Profile 必须在目标调度节点提前加载**：Kubernetes 不会自动将 AppArmor Profile 下发到各 Worker 节点。若 Pod 被调度到未加载 `k8s-deny-write` 的节点，Pod 会卡在 `Blocked` / `CreateContainerError` 状态（配合 `nodeSelector` 或 DaemonSet/安全控制器分发是生产标配）。
> 2. **命名一致**：`localhostProfile` 的值必须严格等于 Profile 文件内部 `profile <名称>` 声明的名称，**不是**磁盘上的文件名（尽管生产惯例建议二者保持同名）。


### 15.3.3 Seccomp 系统调用过滤与 `Localhost` 自定义 Profile

Linux 内核提供超过 350 个系统调用（syscall），而绝大多数业务微服务运行时实际用到的不足 70–100 个。像 `kexec_load`、`pivot_root`、`mount`、`bpf`、`ptrace`、`unshare` 等高危系统调用一旦被漏洞利用，往往直接导致容器逃逸。**Seccomp（Secure Computing Mode）**基于内核 BPF 字节码，在用户态进入内核态的入口处高效过滤系统调用。

Kubernetes 支持三种 `seccompProfile.type`（在 Pod 或容器级 `securityContext` 中配置）：

- **`Unconfined`**：不启用 Seccomp 过滤（默认旧行为，生产严禁用于业务负载）；
- **`RuntimeDefault`**：启用容器运行时（containerd）内置的默认安全基线，拦截约 40 余个高危系统调用，是 PSA `restricted` 级别的最低要求（详见 [第 13 章](ch13-admission-and-container-security.md)）；
- **`Localhost`**：使用节点上提前放置的自定义 JSON 策略文件，实现应用级**最小系统调用白名单**。

**自定义 Seccomp 文件路径硬规则**：

`kubelet` 规定所有 `Localhost` Seccomp 策略必须存放在 `/var/lib/kubelet/seccomp/` 目录（默认根目录）之下，Pod 清单中的 `localhostProfile` 填写**相对于 `/var/lib/kubelet/seccomp/` 的路径**（严禁写绝对路径或使用 `..` 目录穿越）。例如文件放在 `/var/lib/kubelet/seccomp/profiles/audit.json`，则 YAML 中应写为：

```yaml
securityContext:
  seccompProfile:
    type: Localhost
    localhostProfile: profiles/audit.json
```

一个自定义 Seccomp JSON Profile 的核心动作（`defaultAction` 与 `syscalls[].action`）包括：

| 动作值 | 内核行为 | 典型用途 |
|---|---|---|
| `SCMP_ACT_ALLOW` | 允许该系统调用正常执行 | 白名单放行业务必需系统调用 |
| `SCMP_ACT_LOG` | 允许执行，但写入审计日志（`auditd`/`journalctl`） | **审计模式**：用于采集应用真实系统调用画像，不中断业务 |
| `SCMP_ACT_ERRNO` | 拦截并返回错误码（如 `EPERM`，进程不崩溃） | 生产推荐的拦截动作，让应用优雅捕获权限拒绝 |
| `SCMP_ACT_KILL` / `SCMP_ACT_KILL_PROCESS` | 拦截并立即发送 `SIGSYS` 杀死违规进程 | 极高安全等级负载，发现异常系统调用立即止损 |

典型“最小黑名单拦截 `mkdir` 与 `chmod`”示例（`/var/lib/kubelet/seccomp/profiles/violation.json`）：

```json
{
  "defaultAction": "SCMP_ACT_ALLOW",
  "architectures": ["SCMP_ARCH_X86_64", "SCMP_ARCH_AARCH64"],
  "syscalls": [
    {
      "names": ["mkdir", "mkdirat", "chmod", "fchmod", "fchmodat"],
      "action": "SCMP_ACT_ERRNO"
    }
  ]
}
```

> 细节提示：在现代 Linux（glibc / musl / Go）中，命令 `mkdir foo` 在底层往往调用的是 `mkdirat` 而非传统的 `mkdir`，`chmod` 则常调用 `fchmodat`。因此在编写拦截规则时将 `mkdir` + `mkdirat`、`chmod` + `fchmod` + `fchmodat` 成组列出，可以避免“以为拦住了其实漏了新变体”的常见误区。

### 15.3.4 AppArmor 与 Seccomp 对比及选型

| 对比维度 | AppArmor | Seccomp |
|---|---|---|
| 拦截粒度 | 文件路径、网络协议族、Linux Capabilities、挂载等资源语义 | 系统调用号（syscall）及部分参数 |
| 策略格式 | 类 DSL 文本（编译加载进内核） | JSON（转换为 BPF 过滤程序） |
| 发行版依赖 | Ubuntu/Debian 默认；RHEL 系通常用 SELinux | Linux 内核通用机制，主流发行版均支持 |
| 部署方式 | 需 `apparmor_parser` 显式加载进内核 | 仅需将 JSON 文件放置于 `/var/lib/kubelet/seccomp/` |
| K8s 原生字段 | `securityContext.appArmorProfile`（v1.30+ GA） | `securityContext.seccompProfile`（v1.25+ GA） |

**选型理由**：二者**不是二选一，而是互补组合**。Seccomp 无法表达“允许 `openat` 读取 `/app/conf`，但禁止 `openat` 写入 `/etc`”这类路径语义（因为 `openat` 的路径参数是用户态指针，BPF 无法安全解引用）；反过来，AppArmor 也无法精细裁剪 `bpf`、`io_uring_setup` 等纯内核行为 syscall。生产高敏负载的最佳实践是：**`seccompProfile`（收敛 syscall 面）+ `appArmorProfile`（收敛路径与资源面）叠加启用**。

---

## 15.4 强隔离沙箱容器与 `RuntimeClass`

### 15.4.1 为什么共享内核容器不适合不可信多租户？

第 1 章讲过，标准容器（基于 `runc`）本质上是**共用同一个宿主机 Linux 内核**的普通进程组，仅通过 `namespace`（视图隔离）、`cgroup`（资源限额）以及上节的 AppArmor/Seccomp（访问收敛）划定边界。

这种架构启动极快、开销极低，但面对**不可信多租户场景**（例如：公有云 Serverless 函数平台、AI Agent 在线代码执行沙箱、CI/CD 任意第三方构建任务、直接面向公网的解析型服务）时，存在根本性短板：

- 宿主机内核一旦存在提权或容器逃逸漏洞（例如历史上的 Dirty COW、Dirty Pipe、runc 逃逸漏洞），攻击者突破单个容器即可直接控制宿主机上的**所有**邻近 Pod 及节点凭据；
- Linux 内核代码体量庞大（数千万行 C 代码），即使叠加 Seccomp，仍需暴露上百个系统调用，内核攻击面依然巨大。

解决之道是在容器进程与宿主机内核之间插入一道**强隔离沙箱层（Sandboxed Runtime）**。

### 15.4.2 沙箱运行时选型：`gVisor` vs `Kata Containers` vs `runc`

| 对比维度 | 标准 `runc` | `gVisor`（`runsc`） | `Kata Containers` |
|---|---|---|---|
| 核心隔离技术 | 共享宿主机内核（Namespace + Cgroup + LSM） | **用户态应用内核**（Go 编写的 `Sentry` 拦截 syscall + `Gofer` 代理文件系统） | **轻量微虚拟机（MicroVM）**（独立精简 Guest 内核，基于 QEMU/Cloud Hypervisor/Firecracker） |
| 隔离强度 | 低–中（内核漏洞可直接逃逸） | **高**（容器仅与用户态 Sentry 交互，Sentry 自身受严苛 seccomp 限制，宿主机仅见约 50–70 个 syscall） | **极高**（硬件虚拟化 VT-x/AMD-V 边界，每 Pod 独享内核） |
| 宿主机内核漏洞暴露面 | 大 | 极小 | 极小（经 Hypervisor 设备模拟层隔离） |
| 硬件嵌套虚拟化要求 | 无 | **无**（云虚机可直接运行，无需开启 Nested Virtualization） | **有**（需 `/dev/kvm`，裸金属或支持嵌套虚拟化的云机型） |
| 启动延迟与内存开销 | 毫秒级 / 几乎零额外开销 | 数十毫秒 / 约 15–50 MB/沙箱 | 百毫秒–秒级 / 约 50–150 MB/Pod |
| 系统调用兼容性与性能 | 100% 原生 | 对绝大多数 Web/微服务良好，极重磁盘 I/O 或冷门 syscall 有损耗 | 接近 100% 原生内核语义（强于 gVisor） |
| 典型适用场景 | 内部可信微服务、高性能计算/数据库 | **公有云/无 KVM 云主机上的不可信代码、AI 沙箱、CI 构建** | 金融强监管、需要完整内核兼容性/自定义内核模块的强隔离租户 |

**选型理由**：本课程实验环境与大量公有云节点默认是无嵌套虚拟化（无 `/dev/kvm`）的通用虚机。**`gVisor`（`runsc`）无需硬件虚拟化支持即可在任意 Ubuntu 24.04 Worker 节点部署**，与 `containerd 2.x` 集成轻巧，且 Go 编写的 Sentry 架构天然易于通过 `dmesg` 验证沙箱已接管容器内核；因此本课程选择 `gVisor` 作为实操主线，同时保留 `Kata Containers` 作为有 `/dev/kvm` 条件的金融/多租户集群选型参考。

**一句话决策逻辑**：可信内部高频服务选 `runc`；无 `/dev/kvm` 云主机上的不可信多租户选 `gVisor`；有硬件虚拟化且强依赖完整 Linux 内核兼容性的高监管场景选 `Kata Containers`。

### 15.4.3 `containerd` 2.x 与 `RuntimeClass` `handler` 配置链路

Kubernetes 通过 `node.k8s.io/v1` API 对象 **`RuntimeClass`** 将 Pod 调度意图与节点侧的底层运行时 handler 解耦。完整调用链路如下：

```mermaid
flowchart LR
    pod["Pod 清单\nruntimeClassName: gvisor"] --> rc["RuntimeClass: gvisor\nhandler: runsc\nscheduling.nodeSelector"]
    rc --> sched["kube-scheduler\n调度到带 gvisor 标签节点"]
    sched --> kl["kubelet\nCRI RunPodSandbox"]
    kl --> cd["containerd 2.x\nio.containerd.cri.v1.runtime\nruntimes.runsc"]
    cd --> shim["containerd-shim-runsc-v1\nTypeUrl: io.containerd.runsc.v1.options"]
    shim --> runsc["gVisor runsc\n启动 Sentry 用户态内核"]
    runsc --> host(["宿主机 Linux 内核\n（极小 syscall 攻击面）"])

    style pod fill:#FFF3E0,stroke:#E08A3C
    style rc fill:#E8F4FD,stroke:#4A90D9
    style sched fill:#E8F4FD,stroke:#4A90D9
    style kl fill:#E8F8E8,stroke:#5BA85B
    style cd fill:#E8F8E8,stroke:#5BA85B
    style shim fill:#E8F8E8,stroke:#5BA85B
    style runsc fill:#E8F8E8,stroke:#5BA85B
    style host fill:#F5F5F5,stroke:#666666
```

> 读图要点：Pod 清单只引用抽象名字 `runtimeClassName`（如 `gvisor`），并不感知底层路径；`RuntimeClass` 将其映射为 CRI 层的 `handler` 名（如 `runsc`），并可附带 `scheduling.nodeSelector` 确保 Pod 只落到真正安装了沙箱的节点。进入节点后，`containerd` 根据 `runtimes.<handler>` 查找对应的 shim 二进制（`containerd-shim-runsc-v1`），最终由 `runsc` 拉起独立的 Sentry 沙箱。

**containerd 2.x 配置关键差异提醒**：

从 **containerd 2.0**（配置 `version = 3`，本课程基线为 `containerd 2.4.x`）开始，CRI 插件 ID 从旧版的 `io.containerd.grpc.v1.cri` 重命名为 **`io.containerd.cri.v1.runtime`**。注册 `runsc` 时务必先检查 `/etc/containerd/config.toml` 顶部的 `version` 行：

- 若为 `version = 3`（containerd 2.x 原生配置），写入 `[plugins."io.containerd.cri.v1.runtime".containerd.runtimes.runsc]`；
- 同时通过 `ConfigPath = "/etc/containerd/runsc.toml"` 指向 `systemd-cgroup = "true"` 的 runsc 配置文件，与 Ubuntu 24.04 默认的 **cgroup v2 + systemd 驱动**保持一致。

`RuntimeClass` 资源核心字段示意：

```yaml
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata:
  name: gvisor
handler: runsc
overhead:
  podFixed:
    memory: "64Mi"
    cpu: "100m"
scheduling:
  nodeSelector:
    sandbox: gvisor
```

> `overhead.podFixed` 用于告知 `kube-scheduler` 与资源配额系统：“每个 gVisor 沙箱本身会额外消耗 64Mi 内存和 100m CPU”，避免节点因未计入沙箱开销而在高密度部署时发生 OOM。

---

## 15.5 Pod-to-Pod 东西向通信加密

### 15.5.1 为什么必须加密东西向流量？

在默认 Kubernetes 集群中，尽管控制面（API Server ↔ etcd ↔ kubelet）全部受双向 TLS 保护，但**业务 Pod 之间的东西向流量（East-West Traffic）默认是明文传输的**（例如 HTTP、Redis、内部 gRPC、数据库明文协议）。

一旦出现以下任一威胁，明文东西向流量会直接泄露令牌、Session 与业务数据：

- **节点底层网络被窃听**：跨机房、跨可用区或同一二层交换机被 ARP 欺骗/镜像抓包（`tcpdump` 直接还原请求体与 `Authorization` 头）；
- **横向渗透与身份伪造**：某边缘 Pod 失陷后，攻击者可以伪造来源 IP 或嗅探同节点/同子网未加密的内部接口；
- **合规强要求**：PCI-DSS、等保 2.0 三级以上、HIPAA 与零信任（Zero Trust）架构均明确要求“**传输中数据（Data in Transit）全程加密，且工作负载身份可强验证**”。

### 15.5.2 节点间 L3/L4 加密：Calico WireGuard

在保留本课程 **Calico v3.32.4** 基础集群的前提下，启用跨节点传输加密最轻量的方案是开启 **Calico WireGuard**。

其核心工作机制如下：

- **自动密钥分发与隧道构建**：无需运维手工维护 VPN 证书。启用 `wireguardEnabled: true` 后，每个节点上的 `calico-node`（Felix）自动生成 WireGuard 公私钥对，将公钥写入 Kubernetes `Node` 注解，并与其他节点自动建立全互联加密隧道（默认使用 UDP `51820` 端口，接口名为 `wireguard.cali`）；
- **现代密码学与低开销**：WireGuard 基于 Noise 协议框架（ChaCha20-Poly1305 加密 + Curve25519 密钥协商），直接运行在 Linux 内核空间，性能显著优于传统用户态 IPSec 方案；
- **应用零改造、零 Sidecar 内存开销**：对业务容器完全透明，不注入任何代理容器，也不修改应用程序代码。

核心配置声明示意（Kubernetes API datastore 模式下 CRD 为 `felixconfigurations.crd.projectcalico.org`）：

```yaml
apiVersion: crd.projectcalico.org/v1
kind: FelixConfiguration
metadata:
  name: default
spec:
  wireguardEnabled: true
```

**安全边界（务必看清）**：Calico WireGuard 仅加密**跨节点的宿主机到宿主机（Node-to-Node）路段**。在**同一台节点内部**的两个 Pod 之间，流量直接通过宿主机虚拟网卡（`veth pair`）与路由表交换，**不会经过 WireGuard 加密**；同时它也不提供 L7 应用层身份（SPIFFE）或 HTTP 级授权控制。

### 15.5.3 工作负载级 L7 双向认证：Istio `PeerAuthentication: STRICT`

如果需要实现**端到端 Pod-to-Pod 全程加密（包括同节点 Pod 之间）+ 强双向身份认证（mTLS）+ 零信任细粒度授权**，则应引入服务网格（Service Mesh），代表方案是 **Istio**。

核心机制：

- **SPIFFE 强身份**：Istio 控制面 `istiod` 内置 CA，基于每个 Pod 的 `ServiceAccount` 自动签发短期 X.509 证书（SPIFFE ID 格式为 `spiffe://cluster.local/ns/<namespace>/sa/<service-account>`），并自动轮换，彻底摆脱“靠 IP 判断是谁”的脆弱信任模型；
- **代理透明劫持与 mTLS 握手**：在 Sidecar 模式下，注入 Pod 的 Envoy Sidecar（`istio-proxy`）透明接管进出流量，自动完成客户端与服务端的双向 TLS 校验与加密（注：Istio 新兴的 Ambient 模式则通过节点级 `ztunnel` 代理承载 HBONE mTLS，进一步降低 Sidecar 内存开销）；
- **`PeerAuthentication` 三种策略模式**（API 版本 `security.istio.io/v1`，自 Istio 1.22 起 GA）：
  - **`PERMISSIVE`（默认宽松模式）**：同时接受 mTLS 加密与明文流量，适合存量业务平滑迁移；
  - **`STRICT`（严格模式）**：**强制拒绝一切非 mTLS 的明文入站连接**，确保未加入网格的恶意 Pod 无法绕过代理直接明文调用受保护服务；
  - **`DISABLE`**：关闭 mTLS（一般仅用于遗留特殊端口例外）。

命名空间级强制 mTLS 策略示意：

```yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata:
  name: default
  namespace: mtls-demo
spec:
  mtls:
    mode: STRICT
```

> 优先级规则：Istio `PeerAuthentication` 支持**网格级（`istio-system` 根命名空间）→ 命名空间级 → 工作负载级（`selector`）→ 端口级（`portLevelMtls`）**四级覆盖，更细粒度的策略覆盖更粗粒度策略。

### 15.5.4 三大东西向加密方案架构对比与课程选型

```mermaid
flowchart TB
    subgraph WG["L3/L4 节点间加密（Calico WireGuard / Cilium Transparent Encryption）"]
        pa1["Pod A"] -- "明文 veth" --> n1["Node 1 内核\nwireguard.cali"]
        n1 == "WireGuard 加密隧道\n（UDP 51820）" ==> n2["Node 2 内核\nwireguard.cali"]
        n2 -- "明文 veth" --> pa2["Pod B"]
    end

    subgraph MTLS["L7 端到端加密（Istio PeerAuthentication: STRICT）"]
        pb1["Pod A 应用"] -- "localhost" --> ep1["Envoy Sidecar A\nSPIFFE 证书 A"]
        ep1 == "全程 mTLS 双向认证\n（跨节点/同节点均加密）" ==> ep2["Envoy Sidecar B\nSPIFFE 证书 B"]
        ep2 -- "localhost" --> pb2["Pod B 应用"]
    end

    style pa1 fill:#FFF3E0,stroke:#E08A3C
    style pa2 fill:#FFF3E0,stroke:#E08A3C
    style n1 fill:#E8F4FD,stroke:#4A90D9
    style n2 fill:#E8F4FD,stroke:#4A90D9
    style pb1 fill:#FFF3E0,stroke:#E08A3C
    style pb2 fill:#FFF3E0,stroke:#E08A3C
    style ep1 fill:#E8F8E8,stroke:#5BA85B
    style ep2 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：Calico WireGuard 与 Cilium 透明加密作用在**宿主机内核网络层**，保护跨节点传输链路免遭窃听，但同一节点上的 `Pod → Host` veth 段落仍是明文，且无应用层身份认证；Istio mTLS 将加密与双向证书校验终结在 **Pod 级代理**（Sidecar），实现了跨节点与同节点的真正端到端加密，并把“我是哪个 ServiceAccount”加密绑定在证书里。

| 对比维度 | Calico WireGuard（实操） | Istio `STRICT` mTLS（实操） | Cilium Transparent Encryption（架构对照） |
|---|---|---|---|
| 加密层次 | L3/L4（节点间 IP 包） | L7/传输层（端到端工作负载 mTLS） | L3/L4（支持 WireGuard 或 IPsec 节点间） |
| 同节点 Pod 间加密 | 否 | **是** | 否（node-to-node 加密） |
| 双向工作负载身份（SPIFFE） | 否 | **是**（基于 SA 自动签发与轮换） | 否（需配合 Cilium Mutual Auth / SPIRE 扩展） |
| 附加资源开销 | 极低（内核态 WireGuard，无 Sidecar） | 中等（每个注入 Pod 增加 Envoy Sidecar 内存与延迟） | 极低（eBPF + 内核态 WireGuard/IPsec） |
| 对现有集群侵入性 | **极低**（现有 Calico 一条 `patch` 开启） | 低（按命名空间打标签增量启用，可随时卸载） | **高**（需替换现有 Calico CNI 底座） |
| CKS 考试与生产定位 | 满足低开销合规节点间加密 | **CKS 高频重点**：零信任 mTLS 与 `AuthorizationPolicy` | 新建 eBPF 云原生集群强有力替代方案 |

**本课程选型理由**：本课程集群自第 3 章起以 **Calico v3.32.4** 为网络基线。为了避免推翻前序 CNI 教学体系，我们在安全进阶篇采用**叠加双实操方案**：先用 Calico WireGuard 体验“零 Sidecar 开销开启跨节点 L3/L4 加密”，再在独立命名空间安装轻量 **Istio**（`profile=minimal`）验证 `PeerAuthentication: STRICT` 对明文请求的真实拦截。同时掌握 **Cilium Transparent Encryption** 的架构定位，确保在新建集群选型评审中能够给出清晰判断。

**一句话决策逻辑**：只求零改造防跨节点抓包选 Calico WireGuard（或新建集群选 Cilium 透明加密）；要求零信任双向工作负载身份、同节点也加密或 L7 鉴权，选 Istio `STRICT` mTLS（或二者叠加）。

---

## 15.6 真实生产排障微案例

> 🔧 **真实生产排障微案例 1：自定义 AppArmor / Seccomp 误杀应用系统调用导致启动崩溃**
> **现象**：某财务微服务在升级安全基线、绑定自定义 `Localhost` Seccomp Profile 与 `k8s-deny-write` AppArmor Profile 后，Pod 持续处于 `CrashLoopBackOff`，业务日志仅输出一句模糊的 `Operation not permitted` 或直接退出（exit code `1` / `159`）。
>
> **排查证据链**：
> 1. 区分退出码：若容器因 `SIGSYS` 被杀（exit code `159`，即 `128 + 31`），基本锁定为 **Seccomp `SCMP_ACT_KILL`** 拦截；若返回 `Permission denied` / `EPERM` 则是 Seccomp `SCMP_ACT_ERRNO` 或 AppArmor `enforce` 拒绝；
> 2. 登录该 Pod 所在 Worker 节点，检查内核审计日志：
>    - AppArmor 拒绝记录：`dmesg -T | grep "apparmor=\"DENIED\""`（重点看 `profile=`、`operation=`、`name=` 与 `denied_mask=`）；
>    - Seccomp 审计记录：`journalctl -k | grep "seccomp"` 或 `/var/log/audit/audit.log`（重点看 `syscall=<编号>`）；
> 3. 将 syscall 编号反查为名称（如 `scmp_sys_resolver <编号>` 或对照 Linux syscall 表），确认是应用启动时调用了被误封的 `fchmodat`、`futex` 或试图向未挂载 `emptyDir` 的 `/tmp` 写入临时锁文件。
>
> **根因**：策略编写时直接启用了“拒绝一切”，未经过学习/审计阶段，漏放行了运行库必需的文件写入路径与系统调用。
>
> **修复与防复发**：上线新策略坚持“**灰度采集 → 强制执行**”两步走：AppArmor 先用 `complain` 模式跑完完整压测再切 `enforce`；Seccomp 先用 `SCMP_ACT_LOG` 采集真实 syscall 画像再收紧为 `SCMP_ACT_ERRNO`，同时将应用合法临时写目录显式挂为 `emptyDir`。


> 🔧 **真实生产排障微案例 2：`RuntimeClass` 未在目标节点注册导致 `CreateContainerError`**
> **现象**：运维为某 AI 代码执行沙箱设置了 `spec.runtimeClassName: gvisor`，创建 Pod 后长期卡在 `ContainerCreating` / `CreateContainerError`，`kubectl describe pod` 事件报：`Failed to create pod sandbox: rpc error: code = Unknown desc = failed to get sandbox runtime: no runtime for "runsc" is configured`。
>
> **排查证据链**：
> 1. 检查 `RuntimeClass` 定义：`kubectl get runtimeclass gvisor -o yaml`，确认 `handler: runsc` 且**未配置 `scheduling.nodeSelector`**，导致调度器把 Pod 放到了未安装 `gVisor` 的 `node3`；
> 2. 登录 `node3` 检查二进制与配置：`which runsc containerd-shim-runsc-v1` 及 `grep -n "runtimes.runsc" /etc/containerd/config.toml`；
> 3. 若 `node2` 已配置但仍报错，检查 `config.toml` 顶部 `version` 行：常见踩坑是在 containerd 2.x（`version = 3`）里照抄了旧版文档的 `[plugins."io.containerd.grpc.v1.cri"...]`，导致 containerd 解析不到 `io.containerd.cri.v1.runtime` 下的 `runsc` handler。
>
> **根因**：一是对 `RuntimeClass` 缺少 `nodeSelector` 调度约束；二是混用 containerd 1.x 与 2.x 的配置插件 ID。
>
> **修复与防复发**：统一使用集群自动化脚本给已安装且验证 `runsc` 的节点打标签（`sandbox=gvisor`），在 `RuntimeClass` 中强制声明 `scheduling.nodeSelector: {sandbox: gvisor}`；每次修改 `/etc/containerd/config.toml` 后用 `containerd config dump | grep -A5 runsc` 确认配置已被正确加载生效。


---

## 15.7 实验演练指引

本章全部核心机制均已在 [实验 15“操作系统、内核加固与微服务隔离”](../manual/15-os-kernel-sandbox-mtls.md) 中提供可自包含执行的实操验证，请按顺序推进：

| 实验编号 | 对应本章知识点 | 核心验证动作 |
|---|---|---|
| **Lab 1** | §15.1–§15.2 宿主机 OS 减面、SSH 与端口审计 | 用 `ss -tulnp` 核对节点监听端口、审查 `/etc/ssh/sshd_config` 与 `sudoers`、检查非必要 `systemd` 服务并验证防火墙规划（不锁死 SSH） |
| **Lab 2** | §15.3.2 AppArmor 强制访问控制 | 在 Worker 节点加载自定义 `k8s-deny-write` Profile，通过 Kubernetes v1.30+ 原生 `appArmorProfile` 绑定 Pod 并验证写入被 `Permission denied` 拦截 |
| **Lab 3** | §15.3.3 Seccomp 系统调用过滤 | 在 `/var/lib/kubelet/seccomp/profiles/` 放置 `audit.json` 与 `violation.json`，分别验证 `SCMP_ACT_LOG` 审计留痕与 `SCMP_ACT_ERRNO` 拦截 `mkdir`/`chmod` |
| **Lab 4** | §15.4 `gVisor`（`runsc`）与 `RuntimeClass` | 在 Worker 节点安装 `runsc` 与 `containerd-shim-runsc-v1`、按 containerd 2.x `version = 3` 注册 handler、创建 `RuntimeClass` 并在 Pod 内通过 `dmesg` 确认 gVisor 横幅 |
| **Lab 5（推荐）** | §15.5 Pod-to-Pod 东西向通信加密 | 在保留 Calico v3.32.4 前提下，先开启 Calico WireGuard 验证加密隧道，再部署轻量 Istio 配置 `PeerAuthentication: STRICT` 验证拦截明文访问 |

---

## 本章小结

本章补齐了 Kubernetes 安全防御中“从宿主机底座到微服务东西向流量”的关键一环：

- **底座减面（域 3）**：停用无关 `systemd` 服务、卸载多余软件、收紧 Linux 用户/组与 `sudoers`、加固 SSH（禁 root/禁密码/公钥登录），并配合 `sysctl` 基线消除无谓风险；
- **网络收敛（域 3）**：通过 `ss -tulnp` 识别异常监听，结合节点角色端口基线与主机防火墙（`ufw`/`iptables`）守住控制面与 `kubelet` 入口；
- **内核双闸门（域 3 & 域 4）**：**AppArmor**（v1.30+ 原生 `appArmorProfile` GA）管控路径与资源访问，**Seccomp**（`/var/lib/kubelet/seccomp/` + `seccompProfile`）收敛系统调用，二者互补叠加以压缩容器逃逸路径；
- **强隔离沙箱（域 4）**：针对不可信多租户负载，通过 `RuntimeClass` 将 Pod 调度至 `gVisor`（用户态内核 `runsc`）或 `Kata Containers`（轻量 MicroVM），彻底告别无防护共享内核；
- **东西向加密（域 4）**：在保留 Calico v3.32.4 集群基线之上，理解 **Calico WireGuard**（低开销跨节点 L3/L4 加密）、**Istio `PeerAuthentication: STRICT`**（端到端 L7 mTLS + SPIFFE 身份）以及 **Cilium Transparent Encryption** 的边界与选型逻辑。

在接下来的第 16 章“容器与软件供应链安全”中，我们将把安全视角前移到镜像构建、漏洞扫描（Trivy）、静态检查与签名验签（Cosign）阶段，进一步落实“左移安全（Shift Left）”。

---

## 思考题

1. 为什么在生产 Worker 节点上完成了 RBAC、NetworkPolicy 与 PSA `restricted` 加固后，仍需要停用多余 `systemd` 服务、收紧 SSH 与清理 `gcc`/`nc` 等宿主机工具？

    > ✅ **查看参考答案**
    > - RBAC/NetworkPolicy/PSA 主要约束的是集群 API 与 Pod 工作负载层，一旦攻击者通过节点管理面（SSH 弱口令）、暴露的宿主机多余服务或容器逃逸漏洞触达宿主机，这些 Kubernetes 对象无法直接阻止其在 OS 层横向移动；
    > - 清理多余服务直接减少了监听暴露面与潜在漏洞入口；移除 `gcc`/`nc`/多余网络工具增加了攻击者本地编译提权程序和建立反弹 Shell 的成本；收紧 SSH 与 `sudoers` 则堵死了管理凭据爆破与未授权提权路径。


2. Kubernetes v1.30+ 之后推荐使用 `securityContext.appArmorProfile` 原生字段，它相比旧版 `container.apparmor.security.beta.kubernetes.io/*` 注解有哪些实质性改进？

    > ✅ **查看参考答案**
    > - **强类型 Schema 校验**：原生字段受 API Server OpenAPI 校验约束，拼写错误会在创建时直接报错，而旧注解为自由字符串，拼错可能静默失效；
    > - **与 PSA 深度集成**：Pod Security Admission（`baseline`/`restricted`）可直接校验 `appArmorProfile.type`（仅允许 `RuntimeDefault` 或 `Localhost`）；
    > - **作用域更清晰**：同时支持 Pod 级默认与容器级覆盖，语义与 `seccompProfile` 完全统一，便于策略管理与合规审计。


3. 在配置 `Localhost` 类型的 Seccomp Profile 时，为什么 YAML 中 `localhostProfile` 不能写成 `/var/lib/kubelet/seccomp/profiles/audit.json`？如果想为上线中的关键业务编写自定义白名单，应先使用哪个 `action`？

    > ✅ **查看参考答案**
    > - **相对路径安全约束**：`kubelet` 规定 `localhostProfile` 必须是相对于默认目录 `/var/lib/kubelet/seccomp/` 的相对路径（即 `profiles/audit.json`），且禁止 `..` 目录穿越，目的是防止 Pod 任意引用宿主机文件系统上的其他路径；
    > - **灰度审计动作**：应先将默认或待观察系统调用的 `action` 设为 `SCMP_ACT_LOG`（放行但记录到内核审计日志），在完整业务流程/压测后基于真实调用清单收敛为 `SCMP_ACT_ALLOW` 白名单 + `SCMP_ACT_ERRNO` 兜底拦截，避免误杀线上流量。


4. 对比 `gVisor`（`runsc`）与 `Kata Containers`，为什么本课程在无硬件嵌套虚拟化的云主机实验环境优先选用 `gVisor`？什么场景下又应该改选 `Kata Containers`？

    > ✅ **查看参考答案**
    > - **优先 `gVisor` 的原因**：`gVisor` 通过 Go 编写的用户态应用内核（Sentry）拦截系统调用，**不依赖 `/dev/kvm` 硬件虚拟化**，可直接运行在绝大多数通用公有云虚机上；启动延迟与内存开销也更低，非常适合无 KVM 环境下的不可信代码沙箱与 AI Agent 运行隔离；
    > - **改选 `Kata Containers` 的场景**：节点具备裸金属或嵌套虚拟化（`/dev/kvm`）条件，且业务强依赖 100% 完整 Linux 内核兼容性（如特殊文件系统、冷门内核特性或严格监管要求每个 Pod 独占物理虚拟化隔离的 Guest 内核）。


5. 启用了 Calico WireGuard（`wireguardEnabled: true`）后，是否就可以宣称“集群内所有 Pod-to-Pod 流量都已加密且实现零信任身份认证”？为什么？

    > ✅ **查看参考答案**
    > - **不可以**，存在两个明确边界：
    > - ① **同节点路段未加密**：Calico WireGuard 仅在宿主机间建立加密隧道，保护跨节点传输（Node-to-Node）；同一节点内两个 Pod 通过本地 `veth pair` 互通，流量不经过 WireGuard；
    > - ② **缺乏 L7 身份与授权**：WireGuard 仅完成节点层加密，无法向应用证明对端 Pod 的 Kubernetes ServiceAccount 身份（SPIFFE ID），也不能按 HTTP 方法/路径做鉴权；要同时满足这两点需要叠加 Istio `PeerAuthentication: STRICT`（mTLS）与 `AuthorizationPolicy`。


6. 在 `containerd 2.4.x` 节点上新增 `gVisor` 运行时后，创建指定 `runtimeClassName: gvisor` 的 Pod 却报 `no runtime for "runsc" is configured`。请列出至少 3 个最应优先核查的配置点。

    > ✅ **查看参考答案**
    > 1. **plugin ID 版本错配**：确认 `/etc/containerd/config.toml` 顶部的 `version`；containerd 2.x（`version = 3`）必须使用 `io.containerd.cri.v1.runtime` 而非旧版 `io.containerd.grpc.v1.cri`；
    > 2. **服务重载与实际生效配置**：是否已执行 `systemctl restart containerd`，并用 `containerd config dump | grep -A5 runsc` 校验 handler 确实被加载且无 TOML 语法报错；
    > 3. **调度节点与 `handler` 拼写**：核对 `RuntimeClass.handler` 是否与 containerd 的 `runtimes.<name>` 完全一致、目标节点是否安装了 `runsc` 与 `containerd-shim-runsc-v1`（位于 `PATH` 内），以及是否通过 `scheduling.nodeSelector` 防止 Pod 调度到未安装 gVisor 的节点。


---

> 🎯 **CKS 考点标注**
> **CKS 域 3（System Hardening · 10%）与域 4（Minimize Microservice Vulnerabilities · 20%）高频必考清单**：
> 1. **OS 减面与内核安全**：`ss -tulnp` 查找多余监听端口并关闭对应 `systemd` 服务；按规范修改 `/etc/ssh/sshd_config` 与清理异常 `sudoers`/用户；
> 2. **AppArmor / Seccomp 实战**：考场极高频要求将自定义 AppArmor Profile 用 `apparmor_parser -q` 加载到目标 Worker 节点并绑定到指定 Pod（熟练掌握 v1.30+ 原生 `securityContext.appArmorProfile` 与 `Localhost`），或把 Seccomp JSON 放到 `/var/lib/kubelet/seccomp/profiles/` 并设置 `seccompProfile.type: Localhost`；
> 3. **沙箱运行时 `RuntimeClass`**：创建指定 `handler: runsc` 的 `RuntimeClass` 并修改 Deployment/Pod 添加 `runtimeClassName`（注意观察题目要求是否指定特定节点标签）；
> 4. **Pod-to-Pod mTLS**：在服务网格场景中熟练使用 `security.istio.io/v1` `PeerAuthentication` 将命名空间或工作负载切换为 `mode: STRICT` 强制 mTLS 加密。


---

# 第 16 章 容器与软件供应链安全

> **版本基线**：Kubernetes v1.38（GA） ｜ **认证标签**：CKS · CKAD ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 15 章 操作系统、内核加固与微服务隔离 ｜ **配套实验**：实验 16 容器与软件供应链安全实战 ｜ **考核域覆盖**：CKS 域 5（Supply Chain Security 20%）· CKAD 域 1（20%）

> 前面三章把集群底座（第 14 章）与操作系统/内核/网络加密（第 15 章）牢牢锁死，但**再坚固的堡垒也挡不住被“主动搬进门”的木马镜像**。本章聚焦 **CKS 域 5“供应链安全（Supply Chain Security，权重 20%）”**，从**SLSA 软件供应链威胁全景、基础镜像瘦身与 Dockerfile 反模式、SBOM 物料清单与漏洞治理、静态安全分析（Trivy / Kubesec / KubeLinter），一路贯通到镜像准入白名单（`ImagePolicyWebhook` 与现代 CEL 对照）和 Sigstore / Cosign 签名验签闭环**。全章基于 **Kubernetes v1.38**，配套 [实验 16“容器与软件供应链安全实战”](../manual/16-supply-chain-security.md) Lab 1–5。

## 学习目标

学完本章，你应该能够：

1. 使用 **SLSA 框架**识别从代码提交、CI 构建、镜像仓库到集群运行全链路中的关键供应链威胁点
2. 识别并消除 Dockerfile 中常见安全反模式，解释为何应采用多阶段构建、极简基础镜像（Distroless / Scratch）、数字非 root UID 与 `@sha256` 摘要锁定
3. 对比 **SPDX** 与 **CycloneDX** 两大 SBOM 开放标准，说清生成物料清单并进行 CVE 溯源与误报/未修复漏洞（VEX）治理的流程
4. 横向选型并协同使用 **Trivy**、**Kubesec** 与 **KubeLinter**，覆盖容器镜像、Dockerfile 与 Kubernetes 工作负载清单的静态安全分析
5. 掌握 **`ImagePolicyWebhook`** 准入插件的完整工作机制与三大配置文件（`admission_config.yaml`、`kubeconfig`、`kube-apiserver.yaml`），并能理性对比现代 **CEL `ValidatingAdmissionPolicy`** 与 **Kyverno `verifyImages`**
6. 解释 **Sigstore / Cosign** 密钥对签名与无密钥 OIDC 签名的信任模型，独立排查 `ImagePolicyWebhook` 不可达导致的控制面故障与 Trivy 告警风暴

---

## 16.1 软件供应链威胁全景

### 16.1.1 为什么集群加固后仍会被攻破？

传统安全运维往往把重心放在“运行期守门”——防火墙、RBAC、PSA、Seccomp、mTLS 全部到位。然而近年的标志性安全事件（如 SolarWinds 构建链路投毒、Codecov CI 脚本被篡改、XZ Utils 上游源码后门、Docker Hub 仿冒基础镜像挖矿等）反复证明：**攻击者不再费力敲正门，而是直接污染软件制品的上游生产环节。**

只要一个带有后门二进制、硬编码密钥或高危 CVE 漏洞的镜像通过合法的 CI/CD 流水线被推送进生产仓库，集群内的每一道传统防线都会认为它“身份合法、配置合规”，最终将其顺畅调度到生产节点上。这就是**容器与软件供应链安全（Supply Chain Security）**的本质矛盾：**你需要证明的不仅是“谁部署了它”，更是“它由谁构建、包含了什么、是否被篡改过”。**

### 16.1.2 SLSA 框架与全链路防线

为了把“供应链安全”从口号变成可度量的工程标准，OpenSSF 与 Google 等机构提出了 **SLSA（Supply-chain Levels for Software Artifacts，软件制品供应链安全等级）** 框架。它把供应链风险按**源码、构建、依赖**三大面拆解，并用渐进式等级衡量构建过程的可信度：

- **Build L0**：没有任何自动化保证，制品可能直接来自开发者笔记本手工打包。
- **Build L1**：构建过程完整脚本化、自动化，并生成**来源证明（Provenance）**——记录“哪个仓库、哪个 commit、由什么构建命令生成了这份制品”。
- **Build L2**：构建在受托管的 CI 平台上完成，来源证明由构建平台**数字签名**，防止事后伪造。
- **Build L3**：构建环境具备**强隔离与防篡改能力**（每次构建使用临时隔离环境、签名密钥与用户代码严格隔离），即便构建脚本本身包含恶意逻辑也无法偷窃签名密钥或篡改其他构建任务。

把 SLSA 思想落地到 Kubernetes 生产体系，就形成了“**构建 → 扫描 → 物料 → 签名 → 准入 → 运行**”六段闭环：

```mermaid
flowchart LR
    subgraph BUILD["① 构建与瘦身"]
        src["源码与 Dockerfile\n（安全基线审查）"] --> img["最小化 OCI 镜像\n（多阶段 / Distroless）"]
    end

    subgraph AUDIT["② 扫描与物料"]
        img --> sbom["生成 SBOM\n（SPDX / CycloneDX）"]
        img --> scan["漏洞与配置扫描\n（Trivy / Kubesec / KubeLinter）"]
    end

    subgraph TRUST["③ 签名与存储"]
        scan --> sign["Cosign 签名\n（绑定 @sha256 摘要）"]
        sbom --> reg[("私有 OCI 仓库\n（镜像 + 签名 + SBOM）")]
        sign --> reg
    end

    subgraph ENFORCE["④ 准入与运行"]
        reg --> admit{"准入闸门\nImagePolicyWebhook\nCEL / Kyverno"}
        admit -- "校验通过" --> run(["Pod 安全运行\n（衔接第 17 章 Falco）"])
        admit -. "违规/未签名" .-> block["拒绝创建\n返回明确原因"]
    end

    style BUILD fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style AUDIT fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style TRUST fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style ENFORCE fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
    style block fill:#FDECEA,stroke:#D94F4F
    style run fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**每一段都以前一段产出的不可变摘要（`@sha256:...`）为锚点**。扫描和签名如果绑在可变标签（如 `:latest` 或 `:v1.2`）上，攻击者在扫描通过后把标签悄悄指向恶意镜像，整条供应链就会在“最后一公里”瞬间失效。

> 💡 **核心认知**
> 供应链安全不是单一工具的堆砌，而是回答四个递进问题：**镜像里装得够不够少**（最小化攻击面）、**里面到底有什么**（SBOM 与漏洞扫描）、**仓库里的是不是正品**（摘要锁定与 Cosign 签名）、**集群放不放它进来**（准入白名单与验签）。


---

## 16.2 最小化基础镜像体积与攻击面

### 16.2.1 从“体积瘦身”到“攻击面减面”

在 [第 1 章](ch01-containers-and-cloud-native.md) §1.2.5 与 [实验 01](../manual/01-container-image-build.md) Lab 3 中，你已经亲手实践过**多阶段构建（Multi-stage Build）**和 **Distroless** 镜像打包。在 CKS 安全视角下，瘦身的目的远不止“节省磁盘和拉取更快”，更重要的是**剥离“就地取材（Living off the Land）”工具与缩减 CVE 爆炸半径**。

一台完整的 `ubuntu:24.04` 镜像包含数百个 Debian 软件包（`apt`、`bash`、`curl`、`tar`、`perl`、`openssl` 命令行工具等）。即便你的业务代码一行漏洞都没有，一旦应用存在远程代码执行（RCE），攻击者只要拉起 `/bin/sh` 再执行 `curl` 就能下载木马、扫描内网、回连 C2。如果把基底换成 `distroless/static:nonroot` 或 `scratch`，容器里甚至**没有 Shell 和包管理器**，RCE 攻击的落脚空间被直接压缩到接近零。

| 基础镜像类别 | 典型体积量级 | 含 Shell / 包管理器 | CVE 暴露面 | 适用场景与选型判断 |
|:---|:---:|:---:|:---:|:---|
| **通用发行版**（`ubuntu` / `debian`） | 75–120 MB | ✅ 有（`bash` / `apt`） | 高（上百个系统包） | 仅适合构建阶段（`builder`）或本地调试，**严禁直接用于高敏生产终态镜像** |
| **精简发行版**（`debian:bookworm-slim`） | 50–80 MB | ✅ 有（精简 `sh` / `apt`） | 中 | 强依赖 `glibc`、C 扩展或动态库的 Python / Node / JVM 传统应用过渡方案 |
| **轻量级 Linux**（`alpine`） | 5–8 MB | ✅ 有（`ash` / `apk`） | 较低 | 体积敏感且需轻量容器内脚本的通用服务；注意 `musl libc` 与 `glibc` 的 DNS/性能兼容性 |
| **Distroless**（`gcr.io/distroless/*`） | 2–25 MB | ❌ **无** | 极低 | **生产默认首选**：静态二进制选 `static:nonroot`，动态语言选对应 `python3` / `nodejs` / `java` 变体 |
| **Scratch**（空镜像） | 0 B（仅业务二进制） | ❌ **无** | 最小 | 纯静态编译（如 `CGO_ENABLED=0` Go / Rust），需自行按需拷贝 CA 根证书与时区数据 |

**选型理由与一句话决策逻辑**：可静态编译的服务优先选 **`distroless/static:nonroot`**（或极简 `scratch`）；依赖动态库的服务优先选语言专属 `distroless` 或 `slim`；排障需求不再是保留 `bash`/`curl` 的理由——Kubernetes **临时调试容器（`kubectl debug`，见 [第 20 章](ch20-troubleshooting-and-reliability.md)）** 已能在不污染生产镜像的前提下附加排障工具。

### 16.2.2 Dockerfile 安全反模式清单

CKS 考场与企业代码评审中最常被抓出的 Dockerfile 安全问题高度集中。下面逐条拆解反模式、底层风险与修正方案：

| # | 反模式写法（❌） | 真实安全风险 | 安全加固写法（✅） |
|:---:|:---|:---|:---|
| 1 | 省略 `USER` 或写 `USER root` / `USER app` | 默认以 UID `0` 运行，一旦逃逸即宿主机 root；写用户名会触发 `kubelet` `runAsNonRoot` 启动报错 | 使用**非 root 数字 UID**：`USER 65532:65532`（配合 `COPY --chown=65532:65532`） |
| 2 | `ADD https://example.com/app.tar.gz /app/` | `ADD` 会隐式解压本地归档、无法校验远端 URL 完整性，容易引入中间人篡改或压缩炸弹 | 用 `COPY` 拷本地文件；远端下载放 `builder` 阶段显式执行 `curl` + `sha256sum -c` 校验 |
| 3 | `ENV API_KEY=xxx` 或 `ARG TOKEN=xxx` 后再 `RUN rm` | OCI 镜像分层存储，**任何历史层写进去的凭据都会永久留在镜像元数据或下层快照里**，一条 `history` 或解包即可窃取 | 使用 BuildKit Secret 挂载（`RUN --mount=type=secret,id=token ...`），运行期由 Secret / ESO 注入（见 [第 8 章](ch08-configuration-management.md)） |
| 4 | 终态镜像保留 `curl` / `wget` / `apt` / `sh` | 为攻击者提供“下载器 + 交互壳”，且大幅增加 OS 软件包 CVE 数量 | 采用多阶段构建，仅把编译产物拷入 `distroless` / `scratch` |
| 5 | `FROM nginx:latest` 或 `RUN apt-get install -y foo` | 标签漂移导致“昨天构建正常、今天线上炸裂”，且无法复现历史镜像、易受标签劫持 | 基础镜像锁定 `@sha256:...` 摘要，包管理器固定版本号并清理缓存 |
| 6 | 缺少 `.dockerignore` 直接 `COPY . .` | 不慎把 `.git`、`.env`、`id_rsa`、本地 kubeconfig 全部打进镜像层 | 编写严格 `.dockerignore`，排除 `.git`、凭据文件、测试数据与构建缓存 |

> **多构建器对照提示**：无论你使用本课程主线的 **`nerdctl` + `buildkitd` 独立守护进程**（直接复用节点 `containerd 2.4.x`），还是等价的 **`docker build`（`dockerd`）**，上述安全原则与 BuildKit `--secret` 语法完全一致；`--mount=type=secret` 要求启用 BuildKit（`nerdctl` 原生自带，现代 Docker 默认启用）。

下面用一份典型 Go 服务的改造对照，把上述反模式一次性清零：

```dockerfile
# ❌ 反模式 Dockerfile（单阶段、root、ADD、明文密钥、保留调试工具、可变标签）
FROM ubuntu:latest
ARG NPM_TOKEN=demo-secret-never-do-this
ENV API_KEY=hardcoded-plaintext-key
ADD https://example.com/tool.tar.gz /usr/local/bin/
RUN apt-get update && apt-get install -y golang curl wget
COPY . /app
WORKDIR /app
RUN go build -o server . && rm -f /app/.env
CMD ["./server"]

# ✅ 安全多阶段 Dockerfile（BuildKit secret、静态编译、distroless、数字非 root）
FROM golang:1.24-bookworm AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN --mount=type=secret,id=netrc,target=/root/.netrc go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/server .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder --chown=65532:65532 /out/server /server
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/server"]
```

> ⚠️ **生产避坑：删除层永远抹不掉已落盘的秘密**
> 很多新手以为在同一条 Dockerfile 里先 `COPY .env /app/.env`，构建结束后再加一行 `RUN rm -f /app/.env` 就安全了。实际上 OCI 镜像采用 UnionFS 分层叠加，`rm` 只是在**新层**写了一个 whiteout 标记文件，旧层里的 `.env` 明文依然完好无损地躺在仓库 Blob 中。一旦镜像被拉取，用 `tar` 解开对应层就能完整还原。正确做法是**从根源不进层**（`.dockerignore` + BuildKit secret 挂载），若已泄露则**必须立即吊销轮换该凭据**，仅重推镜像无济于事。


### 16.2.3 可变标签 `:latest` 与不可变摘要 `@sha256`

镜像标签（Tag）本质上是仓库里的一个**可变指针**，同一仓库里的 `app:1.2.0` 或 `app:latest` 今天可以指向构建 A，明天就能被 CI 或攻击者静默覆盖为构建 B。而 **镜像摘要（Digest）** 是对 OCI Manifest（含所有层哈希与配置哈希）计算出的 SHA-256 指纹，具备内容寻址（Content-Addressable）的不可变特性。

```yaml
# ❌ 可变标签：无法防漂移与标签覆盖，且配合 imagePullPolicy: IfNotPresent 易造成各节点运行不同版本
image: registry.corp.internal/payments/api:latest

# ✅ 摘要锁定（可保留人类可读 tag 作注释提示，containerd/kubelet 实际按 digest 校验拉取）
image: registry.corp.internal/payments/api:1.4.2@sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
```

当 `image` 包含 `@sha256:...` 时，即使仓库管理员或攻击者改写了 `:1.4.2` 标签，节点上的 `containerd` 仍会严格按 SHA-256 摘要拉取并校验哈希值——**内容哪怕变动 1 比特，镜像拉取就会直接失败**。

| 镜像引用形式 | 默认 `imagePullPolicy` | 安全风险与运行行为 |
|:---|:---|:---|
| `app:latest`（或省略标签） | `Always` | 每次启动强依赖仓库在线；仓库标签被覆盖即瞬间扩散全集群 |
| `app:1.4.2`（可变语义标签） | `IfNotPresent` | 节点 A 与节点 B 可能缓存到同名但内容不同的两个镜像，引发“幽灵差异” |
| `app:1.4.2@sha256:<hex>` | `IfNotPresent` | **推荐**：内容寻址不可变，既兼顾本地缓存速度又彻底消除标签漂移与覆盖 |

> 🎯 **CKS / CKAD 考点标注**
> - **CKS 域 5（Minimize base image footprint）**：考题常给出一份臃肿且不安全的 Dockerfile（含 `ubuntu`、`USER root`、`ADD`、`apt-get install curl`、`ENV` 密钥等），要求识别并改造为多阶段、非 root 数字 UID、无多余工具且锁定版本/摘要的安全构建文件。
> - **CKAD 域 1（Application Design and Build）**：考核编写精简多阶段 Dockerfile 与正确选择镜像标签/摘要及 `imagePullPolicy` 语义。


---

## 16.3 软件物料清单 SBOM 与漏洞治理

### 16.3.1 为什么必须维护 SBOM？

当 Log4j（CVE-2021-44228）或 XZ Utils（CVE-2024-3094）这类核弹级漏洞爆发时，安全团队面对的第一个问题往往不是“怎么修”，而是：**“我们几百个微服务、上千个容器镜像里，到底哪些包含了受影响的组件版本？”**

如果每次都要临时拉镜像、拆层、跑正则搜文件名，动辄耗时数天。**软件物料清单（SBOM，Software Bill of Materials）** 就像是食品包装上的“配料表”——它以机器可读的 JSON/XML 格式，完整列出镜像内每个 OS 软件包、语言依赖库（Go modules、npm、pip、Maven 等）、精确版本号、开源许可证与依赖树关系。把 SBOM 集中索引后，排查全公司漏洞爆炸半径从“数天”缩短到**一次秒级查询**。

### 16.3.2 SPDX vs CycloneDX 两大开放标准对比

目前云原生与 Kubernetes 社区通行两大 SBOM 国际标准，二者均被 Trivy、Syft 与主流合规平台原生支持：

| 对比维度 | SPDX（Software Package Data Exchange） | CycloneDX |
|:---|:---|:---|
| **主导组织** | Linux Foundation（ISO/IEC 5962 国际标准） | OWASP 基金会 |
| **起源侧重** | **开源许可证合规与法律审计**（早期核心诉求） | **应用安全与漏洞分析**（从诞生即面向 AppSec） |
| **典型格式** | `spdx-json`、`spdx-tag-value`、`spdx-xml` | `cyclonedx-json`、`cyclonedx-xml` |
| **扩展能力** | 强于许可证表达式、文件级归属校验与包关系描述 | 原生内嵌 **VEX**、依赖图谱、加密物料（CBOM）、服务/ML 模型清单（ML-BOM） |
| **Kubernetes 官方生态** | Kubernetes 官方发版 SBOM 采用 SPDX（`sigs.k8s.io/bom`） | CI 安全扫描与依赖治理平台（如 Dependency-Track）首选 |

**选型理由与一句话决策逻辑**：若企业首要目标是**满足政府采购/法务开源许可证合规与 Kubernetes 上游发版对齐**，选 **SPDX**；若核心诉求是**CI 安全扫描、组件依赖风险追踪与 VEX 漏洞可达性分析**，选 **CycloneDX**。在实际工程中，因为生成成本极低，很多团队会在流水线同时归档 `spdx-json` 与 `cyclonedx-json`（均作为 OCI Artifact 随镜像一起存进仓库）。

### 16.3.3 主流 SBOM 生成与 CVE 溯源流程

Kubernetes 与云原生安全常用三款工具生成 SBOM：

- **`bom`（`sigs.k8s.io/bom`）**：Kubernetes SIG Release 维护的官方工具，专注于生成符合 SPDX 规范的镜像或源码目录物料清单。
- **`syft`（Anchore）**：专注于高准确度的多语言生态依赖识别（支持 Go、Java、Python、Node.js、Rust、Alpine/Debian/RPM 等），同时支持导出 SPDX 与 CycloneDX，常与漏洞扫描器 `grype` 搭档。
- **`trivy`（Aqua Security）**：一把瑞士军刀，直接通过 `--format spdx-json` 或 `--format cyclonedx` 导出 SBOM，并且还能执行 `trivy sbom <file.json>`——**无需再次拉取或接触原始镜像**即可在离线/新 CVE 公布时瞬间重新评估漏洞。

```mermaid
flowchart LR
    img["OCI 镜像\n（锁定 @sha256）"] --> gen["SBOM 生成器\n（Syft / Trivy / bom）"]
    gen --> doc["SBOM 文件\n（SPDX / CycloneDX JSON）"]
    doc --> store[("OCI 仓库 / 资产库\n（随制品长期留存）")]
    cve[("新 CVE 漏洞库\n（NVD / OSV / 发行版）")] --> match["离线二次扫描\ntrivy sbom"]
    store --> match
    match --> vex["VEX 可利用性研判\n（是否真受影响？）"]
    vex --> act["升级重建 / 豁免跟踪"]

    style img fill:#E8F4FD,stroke:#4A90D9
    style doc fill:#FFF3E0,stroke:#E08A3C
    style store fill:#E8F8E8,stroke:#5BA85B
    style match fill:#E8F4FD,stroke:#4A90D9
    style vex fill:#F5F5F5,stroke:#666666
    style act fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**SBOM 与漏洞扫描必须解耦**。今天的镜像扫出来“零高危 CVE”，不代表明天不会爆出新的零日漏洞。保存静态 SBOM 后，每当漏洞库更新，安全平台只需拿新漏洞库去碰撞已存的 SBOM（`trivy sbom`），即可毫秒级定位受影响的线上服务，而无需重拉成百上千个历史镜像。

两种格式的典型核心字段对照如下（便于配合 `jq` 快速定位受影响组件）：

```json
// SPDX JSON 核心字段片段（packages 数组）
{
  "spdxVersion": "SPDX-2.3",
  "packages": [
    {
      "name": "openssl",
      "versionInfo": "3.0.15-1~deb12u1",
      "licenseConcluded": "Apache-2.0"
    }
  ]
}
```

```json
// CycloneDX JSON 核心字段片段（components 数组 + 可选 vulnerabilities/VEX）
{
  "bomFormat": "CycloneDX",
  "specVersion": "1.5",
  "components": [
    {
      "type": "library",
      "name": "openssl",
      "version": "3.0.15-1~deb12u1",
      "purl": "pkg:deb/debian/openssl@3.0.15-1~deb12u1"
    }
  ]
}
```

### 16.3.4 认识 VEX：告别无效噪音

单纯的 CVE 列表往往制造大量“狼来了”噪音：例如镜像依赖的某个底层库确实包含一个 `HIGH` 级别漏洞，但你的应用**根本没有调用那个受影响的函数**，或者发行版维护者已经通过 **Backport（安全补丁回移）** 修复了代码而版本号看似未变。**VEX（Vulnerability Exploitability eXchange）** 是一份与 SBOM 配套的轻量声明文档，明确记录某个 CVE 对当前制品的状态：`affected`（受影响需修复）、`not_affected`（不受影响及原因，如“易受攻击代码不在运行路径”）、`fixed`（已修复）或 `under_investigation`（排查中）。

---

## 16.4 静态安全分析：工作负载 YAML、Dockerfile 与容器镜像扫描

在“左移（Shift-Left）”理念下，把问题拦截在开发者本地和 CI 阶段，修复成本远远低于线上应急止损。CKS 域 5 重点要求对**容器镜像、Dockerfile 与 Kubernetes 工作负载清单**三类制品做静态安全分析。

> 💡 **核心认知：CVE 漏洞扫描 vs IaC 错误配置审计**
> 初学者常把两类扫描混为一谈：**漏洞扫描（Vulnerability Scanning）**检查“软件二进制/依赖包里有没有**已知缺陷（CVE）**”；**静态配置审计（IaC / Manifest Linting）**检查“你写的 Dockerfile 或 YAML **声明本身危不危险**”（例如 `privileged: true`、`USER root`、缺内存限制）。二者缺一不可——一个零 CVE 的纯净镜像，只要以 `privileged: true` 跑起来，照样能瞬间打穿宿主机。


### 16.4.1 三款核心工具精解

1. **Trivy（全能扫描器）**：由 Aqua Security 开源，覆盖面最广。同一条命令行可以完成：
   - **`trivy image`**：扫描容器镜像中的 OS 软件包 CVE、语言依赖库 CVE 以及意外打进镜像的硬编码密钥；
   - **`trivy config`**：扫描 Dockerfile、Kubernetes YAML、Helm Chart、Kustomize 与 Terraform 中的安全错误配置（IaC）；
   - **`trivy sbom`**：基于既有 SPDX / CycloneDX 物料清单做极速漏洞复查。
   生产 CI 常用参数组合：`--severity CRITICAL,HIGH`（只卡高危/严重）、`--ignore-unfixed`（过滤上游尚无修复补丁的噪音，避免流水线瘫痪）与 `--exit-code 1`（发现命中项即返回非零退出码阻断流水线）。在离线内网环境，可预先拉取漏洞库包并用 `--skip-db-update` 离线扫描。

2. **Kubesec（风险定量评分器）**：专门面向 Kubernetes Pod / Deployment / StatefulSet 等工作负载清单做**定量风险打分**。它的心智模型非常直观：
   - **高危扣分项（Critical，直接置为负分并失败）**：如 `hostPID: true`、`hostNetwork: true`、`privileged: true`、`CAP_SYS_ADMIN`、`volume` 挂载敏感宿主机路径（如 `/var/run/docker.sock`）；
   - **正向加分项（Advise）**：如 `readOnlyRootFilesystem: true`、`runAsNonRoot: true`、`runAsUser > 10000`、`capabilities.drop: ["ALL"]`、`seccompProfile` 与资源 `limits`。
   Kubesec 支持输出机器可读 JSON（含 `score` 与 `scoring.critical` / `scoring.advise`），非常适合在 CI 门禁中设定“得分必须大于 0”的硬门槛：

```json
{
  "object": "Deployment/bad-web.default",
  "valid": true,
  "score": -30,
  "message": "Failed with a score of -30 points",
  "scoring": {
    "critical": [
      { "id": "Privileged", "selector": "containers[] .securityContext .privileged == true", "points": -30 }
    ],
    "advise": [
      { "id": "ReadOnlyRootFilesystem", "selector": "...", "points": 1 }
    ]
  }
}
```

3. **KubeLinter（可定制策略审查器）**：由 StackRox（现 Red Hat）开源，聚焦 Kubernetes YAML（包括 Helm 渲染结果与部分 Dockerfile）的**安全与生产最佳实践规则检查**。相比 Kubesec 偏向安全打分，KubeLinter 内置规则更贴近日常可靠性与安全基线——例如检查缺失 `livenessProbe`/`readinessProbe`、未设 CPU/内存 `requests`/`limits`、可写根文件系统、非必要 `env` 暴露、敏感 `hostPath`、Service 选择器悬空等，并支持通过 `.kube-linter.yaml` 灵活开启或豁免规则，误报可控性极高：

```yaml
# .kube-linter.yaml 示例：按团队基线显式启停检查项
checks:
  doNotAutoAddDefaults: false
  include:
    - "run-as-non-root"
    - "no-read-only-root-fs"
    - "drop-net-raw-capability"
  exclude:
    - "unset-memory-requirements"   # 仅示例：若某测试命名空间暂不强制，需评审后记录原因
```

### 16.4.2 横向对比与 CI 组合拳选型指南

| 工具 | 镜像 CVE | 密钥泄露 | Dockerfile 审计 | K8s YAML 审计 | 输出形态 / 核心定位 |
|:---|:---:|:---:|:---:|:---:|:---|
| **Trivy** | ✅ 强 | ✅ 支持 | ✅ 支持（`config`） | ✅ 支持（`config`） | 漏洞列表 + SBOM + IaC 统一扫描，**综合首选** |
| **Kubesec** | ❌ | ❌ | ❌ | ✅ 专精 | **定量安全风险评分**（负分/正分）与加固建议 |
| **KubeLinter** | ❌ | ❌ | ✅ 支持 | ✅ 专精 | 可扩展最佳实践规则检查，适合**团队统一规范** |
| **OPA / Checkov**（延伸） | ❌ | 部分支持 | ✅ 支持 | ✅ 支持 | 企业多云统一策略即代码（Terraform/K8s/CI 跨平台） |

**选型理由与一句话决策逻辑**：如果只能装一个工具，**无脑选 Trivy**（覆盖面最全，同时解决镜像 CVE、SBOM、秘密泄露与配置缺陷）；在 CKS 备考与企业落地时，建议组合出**“静态分析三件套”**：CI 阶段用 **KubeLinter** 把关可靠性与团队 YAML 规范，用 **Kubesec** 做工作负载安全风险定量准出，用 **Trivy** 负责镜像漏洞扫描、密钥检查与 SBOM 生成——对应实验演练见 [实验 16](../manual/16-supply-chain-security.md) Lab 1 与 Lab 3。

---

## 16.5 保护制品准入与镜像签名验证

静态扫描管的是 CI 流水线里的“应该”，但如果某个运维人员跳过 CI 直接在终端执行 `kubectl run test --image=docker.io/evil/miner:latest`，前面所有扫描都会被彻底绕过。因此必须回到 `kube-apiserver` 的准入控制层（衔接 [第 13 章](ch13-admission-and-container-security.md)），把**“仅允许受信任仓库、禁止可变标签、验证数字签名”**写成硬性准入门禁。

### 16.5.1 经典 CKS 必考：`ImagePolicyWebhook` 架构与完整机制

`ImagePolicyWebhook` 是 `kube-apiserver` 内置的一个特殊准入插件。与完全在进程内执行的 `PodSecurity` 不同，它自身不写任何业务校验逻辑，而是把每个待创建/更新 Pod 中的容器镜像列表打包成一个 **`ImageReview`（`imagepolicy.k8s.io/v1alpha1`）** JSON 请求，通过 **HTTPS（推荐双向 TLS mTLS）** 发送给外部的策略校验服务（Webhook 后端），再依据返回结果决定放行还是拒绝。

```mermaid
sequenceDiagram
    actor User as 开发者 / CI
    participant API as kube-apiserver\n（ImagePolicyWebhook）
    participant WH as 外部策略 Webhook\n（HTTPS mTLS）
    participant ETCD as etcd

    User->>API: kubectl apply -f pod.yaml
    API->>API: 认证 → 授权 → Mutating 准入
    API->>WH: POST ImageReview (spec.containers[].image)
    alt Webhook 正常可达
        WH-->>API: 200 OK (status.allowed: true/false, reason)
        alt allowed == true
            API->>ETCD: 持久化 Pod 对象
            API-->>User: 201 Created
        else allowed == false
            API-->>User: 403 Forbidden (附带 reason)
        end
    else Webhook 超时 / 不可达
        Note over API: 依据 defaultAllow 策略兜底
        API-->>User: defaultAllow: false → 拒绝请求（Fail-Closed）
    end
```

> 读图要点：**`defaultAllow: false` 是 CKS 考场与高敏生产的核心安全开关（Fail-Closed，故障闭锁）**。它表示“一旦外部 Webhook 失联或返回异常，宁可拒绝创建新 Pod，也绝不盲目放行未知镜像”；相反，`defaultAllow: true`（Fail-Open）在后端宕机时会放行一切镜像，虽然保住了业务可用性，但相当于直接拆掉了安全门。

要让 `ImagePolicyWebhook` 在 `kubeadm` 集群中正确生效，**缺一不可地依赖三处联动配置**：

1. **`admission_config.yaml`（准入插件总配置文件）**：声明 `ImagePolicyWebhook` 插件指向哪个 `kubeconfig`，并设定缓存时长与故障兜底策略：

```yaml
apiVersion: apiserver.config.k8s.io/v1
kind: AdmissionConfiguration
plugins:
  - name: ImagePolicyWebhook
    configuration:
      imagePolicy:
        kubeConfigFile: /etc/kubernetes/admission/webhook-kubeconfig.yaml
        allowTTL: 50         # 放行结果缓存秒数（降低 Webhook 压力）
        denyTTL: 50          # 拒绝结果缓存秒数
        retryBackoff: 500    # 请求失败重试退避时间（毫秒）
        defaultAllow: false  # Fail-Closed：后端不可达时拒绝创建 Pod
```

2. **`webhook-kubeconfig.yaml`（连接外部 Webhook 的 mTLS 配置）**：以标准 `kubeconfig` 格式描述后端 HTTPS 地址、服务端 CA 根证书与 `kube-apiserver` 访问后端时出示的客户端证书：

```yaml
apiVersion: v1
kind: Config
clusters:
  - name: image-policy-backend
    cluster:
      server: https://127.0.0.1:8443/review
      certificate-authority: /etc/kubernetes/admission/ca.crt
contexts:
  - name: webhook
    context:
      cluster: image-policy-backend
      user: api-server
current-context: webhook
users:
  - name: api-server
    user:
      client-certificate: /etc/kubernetes/admission/apiserver-client.crt
      client-key: /etc/kubernetes/admission/apiserver-client.key
```

3. **`/etc/kubernetes/manifests/kube-apiserver.yaml`（控制面静态 Pod 清单）**：
   - 在 `--enable-admission-plugins=` 参数列表中追加 **`ImagePolicyWebhook`**（保留原有 `NodeRestriction` 等默认插件！）；
   - 新增 `--admission-control-config-file=/etc/kubernetes/admission/admission_config.yaml`；
   - 在 `volumeMounts` 和 `volumes` 中以 **`readOnly: true`** 挂载宿主机 `/etc/kubernetes/admission` 目录，确保静态 Pod 容器内能读到全部配置与证书文件。

> **关键细节**：`kube-apiserver` 会对 `ImageReview` 返回的 `status.allowed` 做判断。哪怕只是配置了 `defaultAllow: false` 且故意指向一个不存在的或返回拒绝的后端，整个集群所有**新建或更新的 Pod**都会立刻被拦截。因此修改静态 Pod 清单前**务必备份原文件**！

`kube-apiserver` 发出的 `ImageReview` 请求与后端应答结构极为精简：

```json
// 请求（kube-apiserver → 外部 Webhook）
{
  "apiVersion": "imagepolicy.k8s.io/v1alpha1",
  "kind": "ImageReview",
  "spec": {
    "containers": [{ "image": "docker.io/library/nginx:latest" }],
    "namespace": "default"
  }
}
```

```json
// 响应（外部 Webhook → kube-apiserver）
{
  "apiVersion": "imagepolicy.k8s.io/v1alpha1",
  "kind": "ImageReview",
  "status": {
    "allowed": false,
    "reason": "禁止使用 :latest 可变标签，请改用受信任仓库与固定版本/摘要"
  }
}
```

### 16.5.2 现代替代方案对比：`ImagePolicyWebhook` vs CEL vs Kyverno

在 Kubernetes v1.38 时代，如果你只想实现“允许镜像仓库白名单 + 禁用 `:latest` 标签”，**不再强烈建议生产新建集群去维护一套沉重且单点风险极高的外部 `ImagePolicyWebhook`**。三种准入机制的清晰对比如下：

| 对比维度 | `ImagePolicyWebhook` | `ValidatingAdmissionPolicy`（CEL，GA） | Kyverno `verifyImages`（外部策略引擎） |
|:---|:---|:---|:---|
| **执行位置** | 外部 HTTPS Webhook | **`kube-apiserver` 进程内** | 集群内独立 Webhook 控制器 |
| **配置侵入性** | 需改控制面启动参数 + 挂载证书 | **零侵入**（纯声明式 K8s API 资源） | 部署 Helm Chart，无需改 `kube-apiserver` |
| **镜像仓库白名单 / 禁 `:latest`** | ✅ 支持 | ✅ **原生支持、极低延迟、零死锁风险** | ✅ 支持 |
| **Cosign 加密签名验签** | ✅（需自行编写后端） | ❌ 不支持（CEL 无法发起外部网络/验签） | ✅ **开箱即用**（含自动把 tag 改写为 `@sha256`） |
| **粒度与灰度** | 全局生效（无内置 namespace 选择器） | 灵活 `matchConstraints` + `Warn`/`Audit`/`Deny` | 灵活命名空间/标签排除 + `PolicyReport` |
| **定位建议** | **CKS 考场必会经典考点**；存量老系统维护 | **生产纯白名单/禁 `:latest` 规则首选** | **生产全链路 Cosign 验签与供应链治理首选** |

**选型理由与一句话决策逻辑**：备考 CKS 必须亲手配通 `ImagePolicyWebhook`；在真实 v1.38 生产集群中，**仓库白名单与标签校验优先交给进程内零故障面的 CEL `ValidatingAdmissionPolicy`**，而**密码学级别的 Cosign 签名与 SBOM/Provenance 证明核验则交给 Kyverno `verifyImages`**。两者各司其职，且在 [实验 16](../manual/16-supply-chain-security.md) Lab 4 中都有对照实操。

下面分别展示 CEL 原生白名单与 Kyverno `verifyImages` 验签的核心结构：

```yaml
# 现代方案 A：CEL ValidatingAdmissionPolicy（仅需 K8s 原生资源，零外部依赖）
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: restrict-image-registry-and-tag
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - apiGroups: [""]
        apiVersions: ["v1"]
        operations: ["CREATE", "UPDATE"]
        resources: ["pods"]
  validations:
    - expression: >
        object.spec.containers.all(c,
          c.image.startsWith('registry.corp.internal/') &&
          !c.image.endsWith(':latest'))
      message: "仅允许拉取 registry.corp.internal/ 仓库镜像，且禁止使用 :latest 标签"
```

```yaml
# 现代方案 B：Kyverno ClusterPolicy（verifyImages 验证 Cosign 公钥签名并强制解析摘要）
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: verify-cosign-signature
spec:
  validationFailureAction: Enforce
  rules:
    - name: check-image-signature
      match:
        any:
          - resources:
              kinds: ["Pod"]
              namespaces: ["prod"]
      verifyImages:
        - imageReferences: ["registry.corp.internal/*"]
          mutateDigest: true
          attestors:
            - entries:
                - keys:
                    publicKeys: |-
                      -----BEGIN PUBLIC KEY-----
                      <此处填入 cosign.pub 公钥内容>
                      -----END PUBLIC KEY-----
```

### 16.5.3 Sigstore / Cosign 签名与验签原理

白名单只能确保“镜像来自我们的私有仓库”，却挡不住“仓库账号被盗或 CI 被篡改后推上来的伪造镜像”。**Sigstore** 社区的 **Cosign** 工具已成云原生镜像签名的事实标准，它最大的工程突破是把签名本身作为 **OCI Artifact** 存在镜像仓库旁边（无需另建签名数据库），并且支持两种信任模型：

1. **密钥对模式（Key-pair Signing）**：
   - 使用 `cosign generate-key-pair` 生成私钥（`cosign.key`）和公钥（`cosign.pub`），或直接引用云端 KMS / Vault 托管密钥（如 `awskms://`、`gcpkms://`）；
   - CI 流水线用私钥对镜像**不可变摘要（`@sha256:...`）**签名并推送签名附件；
   - 验签侧（`cosign verify --key cosign.pub` 或 Kyverno 策略）只需持有公钥即可验证完整性与来源。适合**离线内网、私有集群与 CKS 实验环境**。
2. **无密钥模式（Keyless OIDC Signing）**：
   - 传统密钥对的最大痛点是“**长期私钥怎么保管、泄露了怎么办、谁负责轮换**”。无密钥模式彻底消灭了长期静态私钥：

```mermaid
flowchart LR
    ci["CI 构建任务\n（如 GitHub Actions）"] -->|"1. 申请 OIDC Identity Token"| oidc["身份提供方 IdP\n（GitHub / GitLab / Google）"]
    ci -->|"2. Token 换取 10 分钟短期证书"| fulcio["Fulcio\n（Sigstore 短期 CA）"]
    fulcio -->|"3. 用内存临时密钥签镜像摘要"| reg[("OCI 仓库\n（镜像 + 签名附件）")]
    ci -->|"4. 写入不可篡改存证"| rekor[("Rekor\n（透明审计日志）")]
    verify["准入验签器\n（Cosign / Kyverno）"] -. "核对证书身份\n与 Rekor 时间戳" .-> reg
    verify -. "确认签名发生于\n证书有效期内" .-> rekor

    style ci fill:#E8F4FD,stroke:#4A90D9
    style fulcio fill:#FFF3E0,stroke:#E08A3C
    style rekor fill:#FFF3E0,stroke:#E08A3C
    style reg fill:#E8F8E8,stroke:#5BA85B
    style verify fill:#F5F5F5,stroke:#666666
```

> 读图要点：**短期证书过期后为什么签名依然长期有效？** 关键就在 **Rekor 透明日志**：签名发生的那一刻，Fulcio 签发的短期证书尚未过期，而签名事件和时间戳被写入了只追加、密码学防篡改的 Rekor 日志中。后续验签只需同时确认“签发者 OIDC 身份匹配预期仓库/工作流”且“Rekor 日志证明签名发生在该短期证书有效期内”。

> **关键细节**：无论是密钥对还是无密钥模式，**务必对 `image@sha256:...` 摘要执行签名，而非对 `:tag` 签名**；否则签名后标签若发生偏移，验签语义就会失真。

---

## 16.6 真实生产排障微案例

> 🔧 **真实生产排障微案例 1：`ImagePolicyWebhook` 后端不可达且 `defaultAllow: false` 引发全集群 Pod 无法创建**
> - **现象**：某团队在控制面启用 `ImagePolicyWebhook` 并严格配置 `defaultAllow: false` 两天后，凌晨后端校验服务因证书续期失败崩溃，值班告警瞬间爆发：所有业务 Deployment 滚动更新与节点扩容的新 Pod 全部卡在创建失败，报错 `Internal error occurred: failed calling webhook ... connection refused`（或 `x509: certificate has expired`），甚至 `kube-system` 中重启的 CoreDNS Pod 也无法重新创建。
> - **排查证据链**：
>   1. 在控制面查看 `kube-apiserver` 日志（`crictl logs <apiserver-cid>`），发现高频 `imagepolicywebhook` 超时/连接拒绝/TLS 校验失败记录；
>   2. 检查 `/etc/kubernetes/admission/admission_config.yaml` 确认 `defaultAllow: false` 生效（处于 Fail-Closed 锁死态）；
>   3. 访问后端 Webhook 地址并执行 `openssl x509 -noout -dates` 检查证书，确认服务端证书过期且后端服务未部署多副本高可用。
> - **根因**：① 外部 Webhook 单点部署且缺少证书到期监控；② 将非核心策略检查放在了**没有故障豁免且影响全集群系统组件**的 `ImagePolicyWebhook` 路径上。
> - **修复与防复发**：① 应急恢复后端服务与有效证书（若需立刻止损，可在控制面备份后暂时移除或修正 `admission_config.yaml` 触发 `kube-apiserver` 重载，但需在变更记录中明确安全风险并在修复后立刻恢复）；② 后端至少 2 副本跨节点部署并接入 `cert-manager` 自动轮换 + Prometheus 监控；③ **架构演进**：纯仓库白名单与禁 `:latest` 策略迁移至进程内零外部依赖的 **CEL `ValidatingAdmissionPolicy`**，从根源消除 Webhook 锁死控制面的隐患。


> 🔧 **真实生产排障微案例 2：Trivy 全量阻断 CI 引发的“告警风暴”与误报处置**
> - **现象**：安全团队为全公司流水线统一加上 `trivy image --severity HIGH,CRITICAL --exit-code 1`，上线第一天超过 70% 的业务微服务构建全部失败，甚至连刚从官方拉取的最新基础镜像也报出数十个 `HIGH` 漏洞，开发团队群情激愤要求“直接关掉扫描”。
> - **排查证据链**：
>   1. 抽检其中一个阻断项，发现漏洞位于基础镜像 Debian 的某个底层工具库，且 `Status` 字段明确标记为 `will_not_fix` / `affected`（上游尚无修复版本）；
>   2. 另一批报警来自 Go 二进制镜像，但业务代码中实际并未引入受影响的调用路径；
>   3. 查看构建日志，发现基础镜像半年未重建，且 CI 缓存了陈旧的基础镜像层。
> - **根因**：**缺乏分级治理流程**——把“尚无补丁的漏洞”“业务不可达的库漏洞”和“有现成补丁的严重漏洞”混为一谈，用一刀切 CI 阻断替代了风险管理。
> - **修复与防复发**：① CI 硬阻断先收敛为 `--severity CRITICAL --ignore-unfixed`（只卡有现成补丁的严重漏洞），`HIGH` 与未修复项推送至安全大盘按 SLA 跟踪；② 定期自动触发基础镜像周度 Rebuild 并切换 Distroless 砍掉无用 OS 包；③ 建立带**负责人、理由与过期时间（TTL）**的 `.trivyignore` / VEX 评审机制，禁止永久静默忽略。


> ℹ️ **排障关联**
> 遇到镜像拉取失败（`ImagePullBackOff` / `ErrImagePull`）、私有仓库 `imagePullSecrets` 缺失、准入策略拒绝或控制面静态 Pod 修改后 `kubectl` 失联等故障时，请结合 [第 20 章《故障排查与可靠性工程》](ch20-troubleshooting-and-reliability.md) 的五层排障方法论逐层定位。


---

## 16.7 实验演练指引

本章所有核心工具与准入机制均在 [实验 16“容器与软件供应链安全实战”](../manual/16-supply-chain-security.md) 中提供完整自包含实操：

| 实验编号 | 主题 | 级别 | 对应本章知识点 |
|:---:|:---|:---:|:---|
| Lab 1 | 使用 Trivy 扫描容器镜像漏洞与 K8s 清单配置缺陷 | 必做 | §16.4 Trivy `image` / `config` 与替换含高危 CVE 镜像 |
| Lab 2 | 生成与检索软件物料清单 SBOM（Syft 与 Trivy） | 必做 | §16.3 SPDX / CycloneDX 生成、`jq` 组件检索与 `trivy sbom` |
| Lab 3 | 使用 Kubesec 与 KubeLinter 执行静态安全审计与修复 | 必做 | §16.2 Dockerfile 反模式、§16.4 Kubesec 评分与 KubeLinter 整改 |
| Lab 4 | 配置 ImagePolicyWebhook 准入插件与镜像仓库白名单 | 必做 | §16.5.1 三文件联动、`defaultAllow: false` 验证 + CEL 现代对照 |
| Lab 5 | 使用 Cosign 进行镜像签名、验签与 `@sha256` 摘要锁定（推荐） | 推荐 | §16.2.3 摘要锁定、§16.5.3 Cosign 密钥对签名验签与 `registry:2` |

---

## 本章小结

- **供应链全景（SLSA）**：容器安全不止于运行期隔离，必须覆盖“构建 → 扫描 → SBOM → 签名 → 准入 → 运行”全链路，且每一环均以**不可变 `@sha256` 摘要**作为信任锚点。
- **最小化镜像攻击面**：采用多阶段构建 + `distroless`/`scratch`、移除 Shell 与下载器、使用非 root 数字 UID（如 `65532:65532`）、用 `COPY` 与 BuildKit Secret 挂载取代 `ADD` 远端 URL 和 `ENV`/`ARG` 硬编码密钥。
- **SBOM 与漏洞治理**：SPDX 偏许可证合规与 K8s 发版生态，CycloneDX 偏 AppSec 与 VEX；将 SBOM 与扫描解耦（`trivy sbom`），可在新 CVE 爆发时秒级溯源爆炸半径。
- **静态分析三件套**：`Trivy`（镜像 CVE + 密钥 + SBOM + IaC 综合扫描）、`Kubesec`（K8s 清单定量风险打分）、`KubeLinter`（可扩展安全与可靠性规范检查）。
- **制品准入与签名验签**：CKS 必会 `ImagePolicyWebhook` 三文件联动与 `defaultAllow: false`（Fail-Closed）行为；生产中纯白名单/禁 `:latest` 优先用进程内 **CEL `ValidatingAdmissionPolicy`**，全链路密码学验签用 **Cosign / Sigstore**（密钥对或无密钥 OIDC）配合 **Kyverno `verifyImages`**。

> **衔接下一章**：镜像干净、签过名、合法通过准入，并不代表零日漏洞不会在运行期被利用——[第 17 章《运行时威胁检测、审计溯源与应急取证》](ch17-runtime-security-and-forensics.md) 将带你部署 Falco（eBPF 内核监控）、容器不可变性加固、宿主机应急取证工具箱与 API Server 审计日志 `jq` 溯源，完成 CKS 安全纵深防御的最后一块拼图。

---

## 思考题

1. 为什么在 Dockerfile 中先执行 `COPY .env /app/.env`，构建完成后再执行 `RUN rm -f /app/.env` 依然会导致密钥泄露？应当如何正确处理构建期敏感凭据？

    > ✅ **查看参考答案**
    > OCI 镜像采用分层文件系统（UnionFS）存储，后续 `RUN rm` 只是在**新镜像层**写入删除标记（whiteout），并不会从前序层中擦除 `.env` 文件内容；任何拉取该镜像的人都可以解包底层 Blob 完整还原秘密。正确做法：① 将 `.env` 等敏感文件加入 `.dockerignore`；② 若构建期间确实需要临时认证（如拉取私有依赖），使用 BuildKit Secret 挂载（`RUN --mount=type=secret,id=...`），确保凭据绝不落盘进镜像层；③ 运行期凭据通过 Kubernetes Secret 或 External Secrets Operator（ESO）注入。


2. 从安全角度看，使用 `distroless/static:nonroot` 作为生产终态镜像比 `ubuntu:24.04` 有哪些核心优势？如果线上容器没有 Shell，排查问题怎么办？

    > ✅ **查看参考答案**
    > 核心优势有三点：① **极小攻击面与更少 CVE**——剥离了上百个无关操作系统包，大幅降低扫描噪音与暴露风险；② **断绝攻击者“就地取材”**——容器内没有 `/bin/sh`、`curl`、`wget`、`apt` 等工具，即便业务出现 RCE 也难以拉起交互壳或下载外源木马；③ **默认非 root 数字 UID（`65532`）**，天然满足 `runAsNonRoot: true` 与 PSA `restricted` 基线。无 Shell 排障可通过 Kubernetes 原生 **临时调试容器（`kubectl debug`）** 附加独立排障镜像进入目标进程命名空间，既保住生产镜像纯净又满足排障需要。


3. 同样是生成软件物料清单（SBOM），SPDX 与 CycloneDX 在定位上有什么核心差异？为什么生产上强调“保存静态 SBOM 后再做 `trivy sbom` 复查”，而不是只保存一次镜像扫描报告？

    > ✅ **查看参考答案**
    > SPDX（Linux Foundation / ISO 5962）早期侧重**开源许可证合规与法务审计**（Kubernetes 上游发版采用 SPDX）；CycloneDX（OWASP）从设计之初面向**应用安全（AppSec）**，原生支持 **VEX**、依赖关系图谱、CBOM/ML-BOM 等扩展。只保存某天的扫描报告在次日新 CVE 披露时即刻过期；保存静态 SBOM 则把“成分清单”与“漏洞情报”彻底解耦，新 CVE 爆发时只需拿最新漏洞库匹配已存 SBOM（如 `trivy sbom`），无需重新拉取和解包成百上千个镜像即可秒级定位受影响服务。


4. `Trivy`、`Kubesec` 与 `KubeLinter` 三者各自解决什么问题？为什么只跑 `Trivy` 镜像漏洞扫描不足以保障工作负载安全？

    > ✅ **查看参考答案**
    > `Trivy` 是全能扫描器，强于容器镜像 OS/语言依赖 CVE、硬编码密钥、SBOM 与 IaC（Dockerfile/YAML）扫描；`Kubesec` 专注为 Kubernetes 工作负载清单做**定量安全风险评分**（负分高危项与正分加固建议）；`KubeLinter` 专注 YAML/Dockerfile 的**可定制最佳实践规则检查**（兼顾安全性与可靠性，如探针、资源限制、只读根）。只扫镜像 CVE 无法阻止危险部署配置——哪怕镜像本身零漏洞，只要清单里开了 `privileged: true`、`hostPID: true` 或挂载宿主机敏感路径，容器依然能危及整台节点。


5. 启用 `ImagePolicyWebhook` 且设置 `defaultAllow: false` 时，如果外部校验服务崩溃，集群会出现什么现象？如果今天让你在 Kubernetes v1.38 新集群里只实现“允许仓库白名单 + 禁用 `:latest`”，你会怎么选型？

    > ✅ **查看参考答案**
    > 当 `defaultAllow: false`（Fail-Closed）且 Webhook 后端不可达或 TLS 证书失效时，`kube-apiserver` 会拒绝集群内**所有新建或更新的 Pod 请求**（包括业务扩容滚动更新与重启重建的系统组件 Pod，如 CoreDNS），造成严重可用性故障。在 Kubernetes v1.38 新集群中，若仅需实现“仓库白名单 + 禁 `:latest`”，应优先选择进程内原生 **CEL `ValidatingAdmissionPolicy`**（零网络依赖、零证书运维、零外部锁死风险、按命名空间灵活灰度）；只有需要密码学验签（Cosign/Notary）或自动修改摘要时，才引入高可用部署的 **Kyverno `verifyImages`**。


6. 为什么说 Sigstore / Cosign 签名必须绑定**镜像不可变摘要（`@sha256:...`）**而不是可变标签（`:v1.0`）？无密钥 OIDC 模式下，Fulcio 短期证书很快过期，为什么几个月后验签依然能通过？

    > ✅ **查看参考答案**
    > 标签（Tag）是仓库里可被随时改写覆盖的指针；若仅签在 `:v1.0` 上，仓库内容变更或恶意替换后签名语义将失去唯一约束，而 `@sha256:...` 是内容寻址的密码学指纹，任何 1 比特篡改都会使摘要失效。无密钥 OIDC 模式依赖 **Rekor 不可篡改透明审计日志**：CI 在构建瞬间用短期 OIDC 身份向 Fulcio 申请约 10 分钟有效的短期证书完成签名，并把签名与时间戳写入只追加的 Rekor 日志；日后验签时只要确认“身份符合预期”且“Rekor 证明签名发生在该短期证书有效期内”，即便证书早已过期，签名依旧长期可信。


> 🎯 **CKS / CKAD 考点标注**
> - **CKS 域 5（Supply Chain Security，权重 20% —— 全部 4 项考点 100% 覆盖）**：
>   1. **Minimize base image footprint**：多阶段构建、Distroless / Scratch、移除 Shell/包管理器、数字非 root UID、消除 Dockerfile 安全反模式；
>   2. **Secure your supply chain**：允许镜像仓库白名单（`ImagePolicyWebhook` 三文件配置与 `defaultAllow: false` + 现代 CEL 对照）、Cosign 镜像签名与 `@sha256` 摘要校验；
>   3. **Minimize external vulnerabilities / Static analysis of user workloads**：`Kubesec`、`KubeLinter` 与 `Trivy config` 审查工作负载 YAML 和 Dockerfile；
>   4. **Scan images for known vulnerabilities**：`Trivy image` 扫描高危/严重 CVE、定位并升级运行含漏洞镜像的 Pod，以及使用 `bom` / `syft` / `trivy` 生成 SBOM。
> - **CKAD 域 1（Application Design and Build，权重 20%）**：安全精简的 Dockerfile 构建、不可变镜像标签/摘要选择与 `imagePullPolicy` 协同。


---

# 第 17 章 运行时威胁检测、审计溯源与应急取证

> **版本基线**：Kubernetes v1.38（GA） · Falco 0.44 · containerd 2.4.x ｜ **认证标签**：CKS ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 16 章 容器与软件供应链安全 ｜ **配套实验**：实验 17 运行时威胁检测、不可变性与应急取证 ｜ **考核域覆盖**：CKS 域 6（Monitoring, Logging and Runtime Security 20%）

> 前面三章把“构建与准入前”的防线筑得越来越严：第 14 章加固集群底座与审计策略，第 15 章锁定内核边界与东西向加密，第 16 章净化容器供应链。但安全工程的第一铁律是**假设突破总会发生（Assume Breach）**——未知零日漏洞、失窃的合法凭据、运维误操作都会绕过静态检查。本章聚焦 CKS 权重高达 **20%** 的最后一道防线：**运行时行为检测（Falco modern eBPF）、节点级应急取证（`crictl` / `/proc` / `lsof` / `strace` / `ss`）、容器不可变性加固，以及基于 API Server 审计日志的 `jq` 溯源**。配套 [实验 17“运行时威胁检测、不可变性与应急取证”](../manual/17-runtime-security-forensics.md)；全章基于 **Kubernetes v1.38** 与 **Ubuntu 24.04（Linux 6.8 内核）**。

## 学习目标

学完本章，你应该能够：

1. 解释为什么静态扫描与准入控制无法替代运行时行为检测，画出 **Falco modern eBPF** 从内核系统调用到告警输出的完整架构链路，并说明 Falco 与 Tetragon 的选型逻辑
2. 熟练拆解与编写 Falco 规则三要素（`list`、`macro`、`rule`），正确使用常用过滤字段、`output` 格式化、`priority` 分级以及 `/etc/falco/falco_rules.local.yaml` 覆盖调优
3. 掌握容器攻击链的高层阶段识别，遵循“**隔离 → 保留证据 → 溯源 → 根除**”四步应急响应流程，在宿主机上独立完成 `crictl` → PID → `/proc` / `lsof` / `strace` / `ss` 取证闭环
4. 运用 `readOnlyRootFilesystem: true`、最小可写 `emptyDir`、精简镜像与启动完整性校验确保容器**运行时不可变性（Immutability）**
5. 衔接第 14 章 Audit Policy，使用 `jq` 从 JSON 格式的 API Server 审计日志中快速还原入侵时间线
6. 独立分析并处置“容器内异常拉起 Shell 读取敏感文件并发起可疑外连”的生产应急事件

---

## 17.1 运行时行为分析与 Falco 架构原理

### 17.1.1 为什么静态扫描与准入控制挡不住所有威胁？

在容器生命周期里，安全控制可以分为**部署前（Shift-Left）**与**运行期（Runtime）**两大阶段：

- **部署前控制（第 13、16 章）**：Trivy 镜像扫描、Cosign 签名验证、PSA/CEL 准入校验回答的都是同一个静态问题——“**这个工作负载是否被允许启动？**”
- **运行期盲区**：一旦业务 Pod 成功运行在节点上，三类风险对静态防线完全透明：
    1. **零日漏洞（0-Day）**：刚披露甚至尚未公开的框架反序列化或远程代码执行漏洞，在 CVE 漏洞库更新前，所有镜像扫描器都会给出“0 个高危漏洞”的绿灯；
    2. **合法凭据滥用**：攻击者拿到某位开发者的 kubeconfig 或业务应用里的数据库密码，通过合法的 `kubectl exec` 或正常 API 通道横向移动；
    3. **运行期状态漂移**：容器启动时镜像是干净的，但运行期间被植入未知脚本、动态拉取二进制或修改了配置与二进制文件。

> 💡 **核心认知**
> 静态扫描抓的是“已知的坏东西”，运行时行为分析抓的是“**正在发生的异常动作**”。无论漏洞多隐蔽，只要进程想要读 `/etc/shadow`、拉起交互式 Shell、修改系统目录或发起异常外连，最终都必须向 Linux 内核发起**系统调用（Syscall）**——而内核永远无法被用户态进程绕过。


### 17.1.2 Falco 架构与 modern eBPF 驱动全景

**Falco**（CNCF 毕业项目）是 Kubernetes 事实标准的开源运行时威胁检测引擎。从 0.38+ 开始直至 **Falco 0.44** 基线，**modern eBPF 探针（`modern_ebpf`）**已成为官方默认引擎（传统遗留 `ebpf` 探针、`gVisor` 引擎与 gRPC 服务已于 0.43–0.44 正式移除）。`modern_ebpf` 基于 **CO-RE（Compile Once – Run Everywhere）** 技术直接内嵌在 Falco 二进制中，在 **Linux 5.8+ 内核**（Ubuntu 24.04 默认 6.8 内核完全原生支持）上无需编译内核模块、无需下载内核头文件、也无需 `falco-driver-loader` init 容器即可开箱即用。

```mermaid
flowchart TB
    subgraph Pod["用户态容器与业务 Pod"]
        P1["业务进程 / 异常进程\n（execve / openat / connect）"]
    end

    subgraph Kernel["Linux 内核态（Ubuntu 24.04 / Kernel 5.8+）"]
        SC["系统调用入口\n（Syscall Tracepoints）"]
        EBPF["Falco modern_ebpf 探针\n（CO-RE 内置，只读安全挂载）"]
        RB["Ring Buffer 环形缓冲区\n（高效低开销共享内存）"]
    end

    subgraph FalcoAgent["Falco DaemonSet / 宿主机进程（用户态）"]
        LIB["libscap / libsinsp 事件与元数据引擎\n（解析 syscall + 关联 containerd / K8s 标签）"]
        ENG["规则匹配引擎\n（falco_rules.yaml + falco_rules.local.yaml）"]
        OUT["多路告警输出\n（stdout / journald / file / HTTP）"]
    end

    subgraph Down["上游元数据与下游响应"]
        CRI["containerd 2.4.x Socket & K8s API\n（k8s.ns.name / k8s.pod.name）"]
        SIEM["Falcosidekick → SIEM / Slack / Loki / 自动化响应"]
    end

    P1 -->|"触发系统调用"| SC
    SC --> EBPF
    EBPF -->|"写入事件"| RB
    RB -->|"批量拉取"| LIB
    CRI -.->|"补齐容器与 Pod 上下文"| LIB
    LIB --> ENG
    ENG -->|"命中告警条件"| OUT
    OUT --> SIEM

    style Pod fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style Kernel fill:#FDECEA,stroke:#D94F4F,stroke-width:1.5px
    style FalcoAgent fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style Down fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：Falco 的核心设计原则是**观测而非拦截**（内核态只做轻量采集写入 Ring Buffer，规则计算全在用户态完成）。这保证了即使规则写得复杂或高并发触发告警，也绝不会拖死或崩溃业务进程与 Linux 内核。为了在告警里直接看到命名空间和 Pod 名称，现代 Falco Helm 部署通过 `collectors.kubernetes.enabled=true`（或连接 `containerd` unix socket）为每条内核事件补齐 K8s 元数据。

### 17.1.3 Falco 两大驱动模式与选型对比：Falco vs Tetragon

先理清驱动层面：Falco 0.44 仅保留两种受支持驱动——**`modern_ebpf`**（CO-RE 内置，Linux >= 5.8 首选）与 **`kmod`**（传统内核模块，仅用于无法运行现代 eBPF 的老旧内核或特殊受限环境）。在云原生运行时安全选型上，运维团队最常对比 **Falco** 与 Cilium 生态的 **Tetragon**：

| 对比维度 | Falco（modern eBPF） | Tetragon（Cilium eBPF） |
|:---|:---|:---|
| **核心定位** | **检测与告警（Detect & Alert）**，规则生态最成熟 | **检测 + 内核态实时阻断（Detect & Enforce）** |
| **策略语言** | 人类可读的 YAML 规则（`list`/`macro`/`rule`），CKS 必考 | Kubernetes CRD（`TracingPolicy`） |
| **拦截能力** | 默认不阻断，需配合 Falcosidekick / 外部响应器异步隔离 | 可直接在内核态发送 `SIGKILL` 终止异常进程 |
| **多数据源支持** | 强（Syscall + K8s Audit + CloudTrail 等插件体系） | 聚焦内核进程、文件与网络生命周期事件 |
| **规则误报风险** | 低（只告警不杀进程，可先观察再收紧） | 较高（阻断策略写错可能直接杀掉核心业务） |
| **适用场景** | 通用合规审计、SOC 告警联动、CKS 认证标准 | 已部署 Cilium 且需要内核级主动防御的高敏集群 |

**选型理由与一句话决策逻辑**：本课程的基础网络层保留 Calico v3.32.4，且 CKS 域 6 明确考察 Falco 规则编写与告警调优；更重要的是，生产落地遵循“**先可见、再可控、最后阻断**”原则——新上线阶段贸然开启内核态自动 `SIGKILL` 极易因规则误报引发业务雪崩。**一句话决策：要成熟跨平台检测、多源审计联动与 CKS 备考选 Falco；已在 Cilium 生态内且具备严格策略灰度能力并需内核级主动阻断时叠加 Tetragon。**

### 17.1.4 告警输出渠道与 `Falcosidekick` 生态联动

Falco 本身聚焦高质量事件检测与本地输出（支持 `stdout`、`syslog`/`journald`、本地文件与 `http_output`；注意原 gRPC 输出与服务端已于 Falco 0.43–0.44 正式移除）。在多节点生产集群中，逐台登录节点翻 `journalctl` 无法规模化运维，标准架构是通过 **`Falcosidekick`**（官方伴生转发器，Helm 安装时加 `--set falcosidekick.enabled=true`）接收 Falco 的 HTTP JSON 事件流，再按严重级别分流到：

- **通知渠道**：Slack、飞书、钉钉、PagerDuty（`CRITICAL` 以上实时触达值班人员）；
- **日志与 SIEM**：Elasticsearch、Loki、Splunk（留存与跨源关联检索）；
- **自动化响应（谨慎启用）**：将高置信度告警推送至无状态响应函数或工作流，自动为受感染 Pod 打隔离标签（先隔离、不直接删除）。

---

## 17.2 Falco 规则引擎精解

Falco 的所有检测能力都由 YAML 规则驱动。默认规则位于 `/etc/falco/falco_rules.yaml`（Helm 部署时由 `falcoctl` 以 OCI 制品方式拉取并热更新），**严禁直接修改默认规则文件**——任何升级都会直接覆盖你的改动。所有自定义规则、白名单例外与告警覆盖都必须写在 `/etc/falco/falco_rules.local.yaml` 中（或在 Helm 中通过 `customRules` 字段注入），该文件在默认规则之后加载。

### 17.2.1 `list`、`macro`、`rule` 三要素

Falco 规则语言由三个可复用的积木块组成：

1. **`list`（列表）**：定义一组静态值（如敏感文件名、常见 Shell 二进制、允许执行维护命令的镜像名），方便多处引用和统一维护。
2. **`macro`（宏）**：定义可复用的条件布尔表达式片段（如“事件发生在容器内”“进程执行了打开读操作”），避免在每条规则里重复粘贴冗长的逻辑。
3. **`rule`（规则）**：真正的检测单元，必须包含五个核心字段：`rule`（唯一名称）、`desc`（说明）、`condition`（触发条件表达式）、`output`（告警文本模板）、`priority`（严重级别），并可附带 `enabled`、`tags`（用于分类过滤）等可选字段。

下面是一段覆盖“容器内读取敏感文件”的最小完整示例：

```yaml
# /etc/falco/falco_rules.local.yaml
- list: sensitive_auth_files
  items: [/etc/shadow, /etc/gshadow, /etc/sudoers]

- macro: open_read
  condition: (evt.type in (open, openat, openat2) and evt.is_open_read=true)

- macro: in_container
  condition: (container.id != host)

- rule: Read Sensitive Auth File in Container
  desc: 检测容器内进程读取认证敏感文件
  condition: >
    in_container and open_read and fd.name in (sensitive_auth_files)
    and not proc.name in (passwd, sshd)
  output: >
    %evt.time,%user.uid,%proc.name,%k8s.ns.name,%k8s.pod.name,%fd.name
  priority: WARNING
  tags: [container, filesystem, credential_access]
```

### 17.2.2 `condition` 常用字段速查

在 CKS 考试与日常排障中，以下字段覆盖了 90% 的规则编写与排查需求：

| 字段 | 含义 | 典型判断写法 |
|:---|:---|:---|
| `container.id` | 容器短 ID；宿主机本身固定为 `host` | `container.id != host`（过滤仅容器内事件） |
| `container.image.repository` | 容器镜像仓库名（不含 tag） | `container.image.repository = "docker.io/library/nginx"` |
| `proc.name` | 触发系统调用的进程名 | `proc.name in (sh, bash, dash)` |
| `proc.pname` | 父进程名称（常用于识别异常派生链） | `proc.pname = "nginx" and proc.name = "sh"` |
| `proc.cmdline` | 进程完整命令行与参数 | `proc.cmdline contains "shadow"` |
| `fd.name` | 打开的文件路径或网络套接字四元组 | `fd.name = "/etc/shadow"` 或 `fd.name startswith "/etc/"` |
| `user.name` / `user.uid` | 执行进程的用户名称 / UID | `user.uid = 0` 或 `user.name = root` |
| `k8s.ns.name` | Kubernetes 命名空间名 | `k8s.ns.name = "prod"` |
| `k8s.pod.name` | Kubernetes Pod 名称 | `k8s.pod.name startswith "payment-"` |
| `evt.type` | 系统调用类型（如 `execve`、`openat`） | `evt.type = execve` |

> **关键细节**：`container` 是布尔判定宏，而 `container.id != host` 是最严谨的“位于容器内”过滤写法；判断文件读取时应同时限定 `evt.is_open_read=true` 或使用 `open_read` 宏，避免把正常只写/探测事件混入。

编写 `condition` 时还有三类高频运算符与防绕过技巧值得牢记：

- **匹配运算符**：精确比对用 `=` / `!=`，集合归属用 `in (...)`（可配合 `list`），前缀/子串用 `startswith` / `endswith` / `contains`，路径前缀集合匹配推荐 `pmatch`（比拼写一串 `or` 更简洁且性能更好）。
- **防进程名伪造**：`proc.name` 只是短进程名，攻击者可能把自定义二进制重命名为 `curl` 或 `nginx`；高敏感规则建议结合可执行文件绝对路径 `proc.exepath` 与父进程 `proc.pname` 联合判定。
- **区分文件与网络描述符**：文件读写看 `fd.name` 与 `evt.is_open_read` / `evt.is_open_write`；而网络连接类事件（如 `evt.type = connect`）更适合结合 `fd.sip`（目标 IP）、`fd.sport`（目标端口）与 `fd.l4proto`（协议 `tcp`/`udp`）做精确筛选。

### 17.2.3 `output` 自定义格式化与 `priority` 级别

`output` 决定告警最终呈现什么字段——无论你把日志写到 `stdout`、本地文件还是转发到 SIEM，**结构化、字段齐全的 `output` 能把应急排查耗时从小时缩短到分钟**。CKS 考题经常要求“严格按指定格式输出，例如 `%evt.time,%user.uid,%proc.name,%k8s.pod.name`”，此时务必核对逗号分隔、空格与字段名大小写完全一致，不要擅自漏掉或改写占位符。

Falco 提供 8 个标准 `priority` 级别（按严重程度从高到低，对应 Syslog 语义）：

- **`EMERGENCY` / `ALERT` / `CRITICAL`**：集群级或节点级失陷信号（例如疑似容器逃逸、篡改宿主机敏感目录、核心特权越界）。
- **`ERROR` / `WARNING`**：明确的高危异常行为（例如业务容器内读取 `/etc/shadow`、向系统可执行目录写入文件）。
- **`NOTICE` / `INFO` / `DEBUG`**：需要结合上下文判断的可疑或审计级事件（例如容器内拉起交互式 Shell、执行常规包管理检查）。

在生产中，通常按 `priority` 路由告警渠道：`CRITICAL` 以上直推值班电话/即时通讯，`WARNING` 进工单队列，`NOTICE` 以下沉淀到日志平台用于溯源关联。

### 17.2.4 规则覆盖与降噪最佳实践（`override:` 机制）

默认规则在真实集群中一定会遇到误报（例如 CI Runner、监控 Agent 或初始化脚本合法读取某些系统文件）。**正确调优方式是在 `falco_rules.local.yaml` 中使用 `override:`（替代早期已弃用的 `append: true` 写法）**，只对特定规则做窄范围字段追加或禁用：

```yaml
# 示例 1：仅调整某条默认规则的输出格式与优先级（不重写整个 condition）
- rule: Terminal shell in container
  override:
    output: replace
    priority: replace
  output: "%evt.time,%user.uid,%proc.name,%k8s.ns.name,%k8s.pod.name,%container.id"
  priority: WARNING

# 示例 2：在现有条件上追加精准白名单例外（不要直接 disabled 整条规则）
- rule: Read sensitive file untrusted
  override:
    condition: append
  condition: and not (k8s.ns.name = "monitoring" and proc.name = "node_exporter")
```

> ⚠️ **生产避坑**
> 1. 每次修改 `/etc/falco/falco_rules.local.yaml` 后，**先执行校验命令再重启服务**：`falco -V /etc/falco/falco_rules.yaml -V /etc/falco/falco_rules.local.yaml`（新版亦支持 `falco --validate`），否则一个缩进错误就能让 Falco 静默启动失败、留下监控真空。
> 2. 降噪时**切忌粗暴把整条规则设成 `enabled: false`**——正确的收敛维度是“特定命名空间 + 特定进程/镜像”，保留对其他全部业务 Pod 的监控覆盖。
> 3. 警惕告警风暴中的“假阴性”：如果每天有 5,000 条未调优的 `NOTICE` 告警淹没群消息，值班人员很快会选择静音，真正的 `CRITICAL` 告警就会被彻底无视。


---

## 17.3 攻击阶段识别与节点级应急取证方法论

### 17.3.1 容器攻击链高层视角（MITRE ATT&CK for Containers）

理解攻击者进入容器后的典型意图，有助于把孤立的系统调用告警串联成完整的判断。参考 MITRE ATT&CK for Containers 的高层战术阶段，一次典型容器入侵通常沿着以下三类核心阶段演进：

1. **执行阶段（Execution）**：攻击者借助 Web/应用漏洞、错误暴露的管理接口或被滥用的 `kubectl exec`，在原本只跑单一服务的容器内拉起交互式 Shell 或意外子进程（如 Web 服务进程派生出 `/bin/sh`）。
2. **凭据访问阶段（Credential Access）**：立足容器后，攻击者往往立刻搜索敏感凭据——读取 `/etc/shadow`、环境变量中的密钥、挂载的 ServiceAccount Token（`/var/run/secrets/kubernetes.io/serviceaccount/token`），或尝试探测云厂商元数据服务（第 10 章已讲解用 Egress NetworkPolicy 阻断 `169.254.169.254/32`）。
3. **命令与控制 / 持久化阶段（Command and Control）**：在获取凭据或信息后，进程尝试建立异常出站连接（非业务白名单的外部 IP/端口）、写入定时任务或篡改磁盘可执行文件，以便维持长期控制权并向集群内横向扩散。

> **防线联动**：第 13/15/16 章解决的是“缩小攻击面”，而 Falco 监控的是上述每个阶段必经的系统调用信号；一旦捕获跨阶段连续信号（例如“Web 进程派生 Shell → 读取敏感文件 → 发起陌生外连”），基本可以判定为高置信度入侵事件。

### 17.3.2 应急响应四步法：隔离 → 保留证据 → 溯源 → 根除

新手工程师看到可疑 Pod 的第一反应往往是立刻执行 `kubectl delete pod`——这是**最糟糕的应急动作**：一旦直接删除 Pod，容器内易失的进程内存、打开的文件描述符、网络连接现场和临时写入文件会瞬间灰飞烟灭，你既无法确认攻击者偷走了什么，也无法堵住入口，几分钟后攻击者就会通过同一个漏洞再打进新 Pod。

标准生产应急响应必须严格遵守四步顺序：

```mermaid
flowchart LR
    S1["1. 隔离（Contain）\n打隔离标签切断流量\n用 NetworkPolicy 阻断出入站\n必要时 cordon 节点"] --> S2["2. 保留证据（Preserve）\n宿主机保留日志与 /proc 现场\n记录 PID/fd/cmdline/socket\n保留镜像摘要与容器层信息"]
    S2 --> S3["3. 溯源（Investigate）\n关联 Falco 告警与 Audit 日志\n定位初始入口、受影响凭据\n与横向波及范围"]
    S3 --> S4["4. 根除与恢复（Eradicate）\n缩容或删除恶意工作负载\n轮换全部可能泄露的 Secret/Token\n修复漏洞并重建不可变镜像"]

    style S1 fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style S2 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style S3 fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
    style S4 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：**先切断网络（止血），再留存现场（保命），最后才杀进程/删 Pod（根除）**。通过修改 Pod 标签使其脱离 `Service` 的 `selector` 并立即命中预设的“全阻断（Quarantine）”`NetworkPolicy`，可以在不销毁取证现场的前提下把受感染 Pod 关进“网络玻璃房”。

### 17.3.3 节点级取证工具箱（从 Pod 到宿主机内核现场）

当 Falco 告警指出某个节点上的 Pod 出现异常时，登录该 Worker 节点，按以下**由外向内**的五步工具链定位并剖析恶意进程：

1. **用 `crictl` 定位容器与宿主机 PID**
   Kubernetes Pod 运行在 **containerd 2.4.x** 之上，先通过 `crictl ps` 按 Pod 名或容器名找到 `CONTAINER` ID，再用 `crictl inspect` 读取容器在宿主机命名空间中的真实 PID（`info.pid`）：
   - `crictl ps --name <container-name>` 或 `crictl ps --pod <pod-id>`
   - `crictl inspect <container-id> | jq '.info.pid, .info.config.image, .info.runtimeSpec.process.args'`
2. **用 `/proc/<pid>` 检查进程只读快照（零侵入，首选）**
   Linux 的 `/proc` 伪文件系统暴露了进程最真实的运行状态，且**不会干扰或终止目标进程**。重点核查四个条目（注意 `cmdline` 与 `environ` 以空字节 `\0` 分隔，可用 `tr '\0' ' '` 格式化阅读）：
   - `/proc/<pid>/cmdline`：真实启动命令与参数（注意进程名可伪造，但 `cmdline` 与可执行链接更难隐瞒）
   - `/proc/<pid>/exe`（符号链接）：进程对应二进制文件的真实路径；若显示 `(deleted)`，极可能是“启动后删除磁盘文件”的无文件/隐蔽持久化手法
   - `/proc/<pid>/environ`：继承的环境变量（检查是否被注入 `LD_PRELOAD` 或泄露敏感变量）
   - `/proc/<pid>/cwd` 与 `/proc/<pid>/fd/`：当前工作目录及所有已打开文件描述符指向的文件/管道/Socket
3. **用 `lsof -p <pid>` 汇总打开文件与网络套接字**
   相比逐个查看 `/proc/<pid>/fd/`，`lsof -p <pid>` 能一口气列出该进程打开的普通文件、共享库、标准流以及所有 TCP/UDP 连接状态。加上 `-nP` 参数可禁用耗时的 DNS 和端口名反查，避免在断网/被隔离节点上卡死。
4. **用 `ss -tupn` 核查活跃网络连接**
   在节点或容器网络命名空间内运行 `ss -tupn`（若要精准查看容器内部网络视角，可用 `nsenter -t <pid> -n ss -tupn`），确认是否存在连向未知外部地址、非常规端口的 `ESTABLISHED` 或 `SYN-SENT` 连接。
5. **用 `strace -p <pid>` 追踪实时系统调用（谨慎短时使用）**
   对于行为隐蔽的循环进程或驻留脚本，可执行短时采样：
   `strace -p <pid> -f -e trace=openat,read,write,execve,connect -s 128`
   （`-f` 同时跟踪子进程，`-e trace=...` 只筛选关键系统调用控制开销）。**注意**：`strace` 通过 `ptrace` 附加会带来一定性能开销，仅限应急取证时短时采样，取证完立即 `Ctrl+C` 退出；同时某些严格 Seccomp 配置或不可信沙箱可能限制 `ptrace`。

#### 节点级取证工具速查表

| 取证目标 | 推荐命令 | 重点关注输出 |
|:---|:---|:---|
| Pod → 容器 ID | `crictl ps --name <name>` | 容器 ID、镜像与状态 |
| 容器 ID → 宿主机 PID | `crictl inspect <cid> \| jq '.info.pid'` | 宿主机命名空间真实 PID |
| 进程真实启动参数与环境 | `tr '\0' ' ' < /proc/<pid>/cmdline`、`environ` | 异常脚本参数、注入环境变量 |
| 可执行文件是否被删除 | `ls -l /proc/<pid>/exe` | 是否出现 `(deleted)` 标记 |
| 打开文件与网络套接字 | `lsof -nP -p <pid>` | 敏感文件描述符、外部 Socket |
| 容器网络视角连接状态 | `nsenter -t <pid> -n ss -tupn` | 异常 `ESTABLISHED` / `SYN-SENT` 外连 |
| 短时系统调用采样 | `strace -p <pid> -f -e trace=openat,connect` | 实际读写路径与外连目标 IP |

> **取证常见陷阱**：容器内部看到的“PID 1”只是容器 PID Namespace 里的虚拟编号，**绝不能直接拿它去宿主机查 `/proc/1`**（宿主机 `/proc/1` 是 `systemd`！）。必须先经由 `crictl inspect` 拿到宿主机视角 PID；对于已经退出的短命进程，`/proc/<pid>` 会瞬间消失，需回到 Falco 事件流与审计日志追溯。

> ℹ️ **排障关联**
> 第 20 章排障排查的是“业务为什么挂了”，本章取证排查的是“业务为什么干了不该干的事”。二者共享 `crictl`、`nsenter`、`ss`、`jq` 这同一套工具底座，区别仅在于安全取证多了一条铁律：**先留证据快照，再做销毁止损**。


---

## 17.4 确保容器运行时不可变性（Immutability）

运行时检测负责“**事中发现**”，而**容器不可变性（Container Immutability）**负责“**事中让攻击者无从下手**”。如果容器启动后根文件系统不可写、内部没有 Shell 也没有包管理器，即便应用程序存在代码执行漏洞，攻击者也无法轻易落盘恶意二进制、篡改配置文件或下载额外工具包。

```mermaid
flowchart TB
    L1["1. 镜像裁剪层（无工具箱）\n移除 Shell / apt / apk / curl / nc\n优选 Distroless / scratch + @sha256 摘要锁定"]
    L2["2. 文件系统只读层（不可篡改）\nreadOnlyRootFilesystem: true\n仅对 /tmp 等最小路径挂带 sizeLimit 的 emptyDir"]
    L3["3. 最小权限运行层（防提权）\nrunAsNonRoot: true / privileged: false\nallowPrivilegeEscalation: false / drop ALL Caps"]
    L4["4. 运维与变更闭环层（零热修补）\n禁止 exec 改线上代码，修复必走重构建滚动更新\n诊断改用临时容器 kubectl debug"]

    L1 --> L2 --> L3 --> L4

    style L1 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style L2 fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style L3 fill:#FDECEA,stroke:#D94F4F,stroke-width:1.5px
    style L4 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：四层约束彼此互补——只开只读根却保留特权与 `root` 身份，攻击者仍可能尝试重新挂载；只移除 Shell 却保留可写目录与 `curl`，仍难以阻止外部载荷落盘。将四层同时落地，才构成完整的运行时不可变基线。

### 17.4.1 `readOnlyRootFilesystem: true` 与最小可写目录

不可变容器最核心的 Kubernetes 原语是在容器级 `securityContext` 中开启 **`readOnlyRootFilesystem: true`**：

```yaml
securityContext:
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true          # 根文件系统只读：阻止篡改 /etc、/usr、/bin
  runAsNonRoot: true
  runAsUser: 10001
  capabilities:
    drop: ["ALL"]
  seccompProfile:
    type: RuntimeDefault
volumeMounts:
  - name: tmp-dir
    mountPath: /tmp                     # 仅对业务确实需要的临时目录开放可写
volumes:
  - name: tmp-dir
    emptyDir:
      sizeLimit: 64Mi                   # 限制配额，防恶意写满节点临时磁盘
```

真实业务组件（如 Nginx、Java/Spring Boot、Python）启动时通常需要向 `/tmp`、`/var/cache`、`/var/run` 写临时文件或 PID 文件。正确做法不是为了省事关掉 `readOnlyRootFilesystem`，而是**按最小必要清单逐一挂载独立的 `emptyDir`（并设 `sizeLimit`）**。同时注意，切勿将 `emptyDir` 直接挂到可执行目录（如 `/usr/local/bin`），否则不可变防线会被绕过。

### 17.4.2 镜像瘦身：移除 Shell、包管理器与调试工具

在第 16 章镜像瘦身基础上，运行期不可变性要求进一步消除“**自带攻击工具箱（Living off the Land）**”：

- **移除 `curl`/`wget`/`nc`/`ssh`**：不给攻击者提供便捷的下载与外连客户端；
- **移除 `apt`/`apk`/`dnf`**：阻止运行期动态安装工具或替换系统库；
- **移除 `/bin/sh`、`/bin/bash`（生产终极形态：Distroless / Scratch）**：静态编译的 Go/Rust 应用直接打包进 `scratch` 或 Distroless 镜像，即使出现注入漏洞也难以直接生成交互式 Shell。

> **运维如何排障没有 Shell 的容器？** 答案是 Kubernetes 原生 **Ephemeral Containers（`kubectl debug`）**——平时生产镜像干干净净，真正故障排查时临时挂载一个带诊断工具的调试容器共享目标进程命名空间，排查结束即销毁，不污染生产镜像基线。

### 17.4.3 阻止运行期二进制篡改与完整性验证

即使镜像精简且只读，仍需防范内存篡改、配置覆盖与镜像漂移：

- **挂载与权限分离**：应用二进制与静态配置属主设为 `root`（`0:0`），权限设为 `0555` / `0444`，而进程以低权限非 root 用户（如 UID `10001`）运行——即便部分目录可写，进程也无权修改自身二进制。
- **结合 `startupProbe` 与摘要锁定**：生产部署镜像引用固定为 `@sha256:...` 摘要（而非易被覆写的 `:latest`）；必要时可在启动探针或 CI/准入策略中校验核心二进制哈希一致性。
- **禁用动态热修补**：生产事故处理严禁“先 `kubectl exec` 进去改一行代码扛过去”——所有修复必须经代码仓库 → 不可变镜像重构建 → 滚动替换 Pod 完成，并利用 Kubernetes 的 `Deployment` 声明式收敛保持镜像与线上一致。

### 17.4.4 识别并清除特权与可变高危容器

在存量集群或接手遗留环境时，第一步是用 `kubectl` + `jq` 快速扫出所有违反不可变性与最小权限基线的高危 Pod：

```bash
# 一键筛出启用了 privileged、未开启 readOnlyRootFilesystem 或以 root 运行的业务 Pod
kubectl get pods -A -o json | jq -r '
  .items[] | .metadata.namespace as $ns | .metadata.name as $pod |
  .spec.containers[] |
  select(
    (.securityContext.privileged == true) or
    (.securityContext.readOnlyRootFilesystem != true) or
    (.securityContext.runAsNonRoot != true)
  ) |
  [$ns, $pod, .name,
   "priv=\(.securityContext.privileged // false)",
   "ro=\(.securityContext.readOnlyRootFilesystem // false)",
   "nonRoot=\(.securityContext.runAsNonRoot // false)"] | @tsv'
```

> **审计技巧**：结合命名空间分级处理——先豁免少数确需宿主机权限的系统组件（如 CNI DaemonSet、CSI 驱动、Falco 自身），然后强制全部业务命名空间启用 **PSA `restricted`（锁定 `v1.38`，见第 13 章）**，从准入入口杜绝特权与可变容器回流。

---

## 17.5 API Server 审计日志安全溯源

如果说 Falco 盯住了“**容器与节点内部发生了什么**”，那么 **API Server 审计日志（Audit Log）**盯住的就是“**是谁通过 Kubernetes 控制面发动或配合了这次操作**”。第 14 章 §14.5 已完整讲解了审计日志的四阶段（`RequestReceived` / `ResponseStarted` / `ResponseComplete` / `Panic`）、四级别（`None` / `Metadata` / `Request` / `RequestResponse`）与 `audit-policy.yaml` 生产模板（并着重强调：`secrets` 最高只记 `Metadata`，严禁记正文！）。本节聚焦**事后安全溯源实战**：如何用 `jq` 从海量 JSON 行日志中精准还原入侵时间线。

```mermaid
flowchart LR
    subgraph SrcA["节点侧数据源：Falco"]
        F1["系统调用事件\nexecve / openat / connect"]
        F2["补充上下文\ncontainer.id / proc.name / k8s.pod.name"]
        F1 --> F2
    end

    subgraph SrcB["控制面数据源：API Server Audit Log"]
        A1["API 请求 JSON 行\nrequestReceivedTimestamp / verb"]
        A2["身份与结果\nuser.username / sourceIPs / code"]
        A1 --> A2
    end

    CORR["统一入侵时间线（5W1H 关联）\n按 UTC 时间 + Pod / SA 交叉印证：\n是否为合法 pods/exec 还是外部漏洞 RCE？"]

    F2 -->|"回答：容器里干了什么"| CORR
    A2 -->|"回答：谁通过 API 进来的"| CORR

    style SrcA fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style SrcB fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style CORR fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：**单靠某一份日志往往只能看到半边真相**——仅有 Falco 告警时无法区分是运维人员合法 `kubectl exec` 排查还是外部 RCE；仅有审计日志时又看不到攻击者在容器内部具体读了什么文件、连了哪个外部 IP。将两条线索按 UTC 时间戳与命名空间/Pod 名称对齐，才能给出高置信度的入侵定性。

### 17.5.1 关键取证字段速查

开启 `--audit-log-path=/var/log/kubernetes/audit.log`（对应 [实验 14](../manual/14-cluster-security-hardening.md) Lab 2 默认路径）后，每行都是一条独立的 JSON 事件对象，溯源重点关注以下字段：

| JSON 字段路径 | 溯源含义（5W1H） |
|:---|:---|
| `.requestReceivedTimestamp` | **When（何时）**：请求到达 API Server 的精确 UTC 时间 |
| `.user.username` / `.user.groups` | **Who（谁）**：用户证书 CN、OIDC 用户名或 ServiceAccount 身份 |
| `.sourceIPs` | **From Where（源 IP）**：请求发起端 IP 列表（区分正常内网节点 vs 外部异常 IP） |
| `.verb` | **Action（动作）**：`get`、`list`、`create`、`patch`、`delete` 等 |
| `.objectRef.namespace` / `.resource` / `.subresource` / `.name` | **What（目标对象）**：精准锁定命名空间、资源类型及子资源（如 `pods/exec`） |
| `.responseStatus.code` | **Result（结果）**：`200`/`201` 表示执行成功；`401`/`403` 表示未认证或越权探测被拒！ |

> ⚠️ **审计溯源三大常见陷阱**
> 1. **`pods/exec` 成功返回码是 `101` 而非 `200`**：`kubectl exec` / `attach` / `port-forward` 会将连接升级为 WebSocket/SPDY 双向流，HTTP 状态码为 `101 Switching Protocols`；如果只筛选 `code == 200`，会完美漏掉全部容器入侵会话！
> 2. **忽略轮转归档文件**：配置 `--audit-log-maxbackup` 后，早期入侵记录可能已滚动到 `audit-2026-xx-xx.log` 甚至 `.gz` 压缩归档中，排查跨天时间线需结合通配符或 `zcat` 联合检索。
> 3. **未配 `omitStages` 导致双倍记录**：若历史集群未设置 `omitStages: ["RequestReceived"]`，同一请求会同时出现 `RequestReceived`（无状态码）和 `ResponseComplete` 两条记录，可在 `jq` 条件里追加 `.stage == "ResponseComplete"` 去重。


### 17.5.2 用 `jq` 还原入侵时间线的四条经典检索模式

在紧急溯源中，按以下四个问题依次过滤 `/var/log/kubernetes/audit.log`：

1. **查“谁进入了容器执行命令（`pods/exec`）”**：
   ```bash
   jq -c 'select(.objectRef.subresource == "exec") |
     {time: .requestReceivedTimestamp, user: .user.username, ips: .sourceIPs,
      ns: .objectRef.namespace, pod: .objectRef.name, code: .responseStatus.code}' \
     /var/log/kubernetes/audit.log
   ```
2. **查“谁读取或列举了 Secret（且操作成功或探测被拒）”**：
   ```bash
   jq -c 'select(.objectRef.resource == "secrets" and (.verb == "get" or .verb == "list")) |
     {time: .requestReceivedTimestamp, user: .user.username, verb: .verb,
      ns: .objectRef.namespace, name: .objectRef.name, code: .responseStatus.code}' \
     /var/log/kubernetes/audit.log
   ```
3. **查“高危越权探测（大量 `403 Forbidden`）”**：
   攻击者立足某个低权限 ServiceAccount 后通常会疯狂枚举权限（类似跑 `can-i` 或批量尝试读 Secret/创建 Pod），这会在审计日志里留下密集的 `403`：
   ```bash
   jq -r 'select(.responseStatus.code == 403) |
     "\(.requestReceivedTimestamp)\t\(.user.username)\t\(.verb)\t\(.objectRef.resource)\t\(.objectRef.namespace // "-")"' \
     /var/log/kubernetes/audit.log | head -n 30
   ```
4. **按特定可疑身份串联完整时间线**：
   一旦锁定可疑账户（如 `system:serviceaccount:dev:ci-bot`），立即拉出它的全部操作序列并按时间排查横向动作：
   ```bash
   jq -c 'select(.user.username == "system:serviceaccount:dev:ci-bot") |
     {time: .requestReceivedTimestamp, verb: .verb, res: .objectRef.resource,
      sub: .objectRef.subresource, name: .objectRef.name, code: .responseStatus.code, ips: .sourceIPs}' \
     /var/log/kubernetes/audit.log
   ```

> 🎯 **生产溯源建议**
> 生产集群切勿仅把审计日志留在单台控制面节点的本地磁盘上——攻击者若拿到控制面宿主机权限可能直接清空本地文件。应通过采集代理将 JSON 审计流**实时异步外发**至独立只读权限的 SIEM 或对象存储归档（同时保持 `--audit-log-maxage`、`--audit-log-maxbackup`、`--audit-log-maxsize` 本地轮转防爆盘）。此外，别忘了利用 **`stage == "ResponseComplete"`** 过滤条件消除重复条目（如未配置 `omitStages: ["RequestReceived"]` 的老集群）。


---

## 17.6 真实生产应急演练微案例

> 🔧 **真实生产排障微案例：业务容器内意外拉起 Shell 读取 `/etc/shadow` 并发起可疑公网外连**
> **现象**：凌晨 02:14，某电商核心命名空间 `prod` 连续触发 3 条 Falco 告警（间隔不到 8 秒）：
>
> 1. `WARNING`：`Terminal shell in container` —— Pod `checkout-web-7d9c6` 内的 `nginx` 进程意外派生出 `/bin/sh`；
> 2. `WARNING`：`Read Sensitive Auth File in Container` —— 同一容器内进程以 `uid=0` 尝试读取 `/etc/shadow`；
> 3. `CRITICAL`：`Unexpected Outbound Connection` —— 同一容器向一个非业务白名单的公网 IP 非常规高位端口发起出站 TCP 连接。
>
> **排查与取证证据链（严格执行“隔离 → 保留证据 → 溯源 → 根除”）**：
>
> 1. **立即隔离止血（不删 Pod）**：确认该 Pod 位于 `node2` 后，值班工程师先为其追加隔离标签 `security.example.com/quarantine=true`（使其立即脱离 `Service` 负载均衡并命中预先下发的“全阻断”`NetworkPolicy`），阻断其继续向公网外传数据或横向探测集群内部组件，同时保留容器现场。
> 2. **节点级现场取证**：SSH 登录 `node2`，通过 `crictl ps` 找到该容器 ID 并用 `crictl inspect` 提取宿主机 PID（例如 `48219`）；查看 `/proc/48219/cmdline` 与 `ps -ef` 子进程树，确认存在异常后台子进程；执行 `lsof -nP -p <pid>` 与 `nsenter -t 48219 -n ss -tupn` 核实其已建立的异常外连目标 IP 与打开的临时文件；检查 `/proc/48219/environ` 与挂载目录确认容器是否挂载了高危自动 Token。
> 3. **跨层溯源（联动 API Server 审计日志）**：在控制面使用 `jq` 检索 `/var/log/kubernetes/audit.log` 中 `02:00–02:20` 针对 `prod/checkout-web-7d9c6` 的 `pods/exec`、`secrets` 读取与 `403` 记录。结果显示：**无任何 `pods/exec` 记录**（排除内部账号误操作/凭据盗用），而同一时间段该容器因 `automountServiceAccountToken` 未关闭，挂载的默认 SA 凭据虽存在但未能越权读到其他命名空间 Secret（审计日志出现多条 `403` 记录）。结合应用访问日志，定位初始入口为某公开接口暴露了未打补丁的依赖组件漏洞。
> 4. **根除与防复发**：
>     - 对受影响工作负载执行镜像重建与安全补丁升级，并确认所有可能出现在该容器环境变量或挂载卷中的数据库密码、API Key 全部完成轮换；
>     - 按第 17.4 节基线改造该 Deployment：启用 `readOnlyRootFilesystem: true` + 最小 `emptyDir`（`/var/cache/nginx`、`/tmp`）、`runAsNonRoot: true`、`allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]`、`automountServiceAccountToken: false`；
>     - 将基础镜像替换为无 Shell、无包管理器的精简镜像，并在 `prod` 命名空间补齐默认拒绝的 Egress `NetworkPolicy`（仅放行 DNS 与必需内网数据库/第三方域名），同时在 CI 中新增 Trivy 漏洞扫描与每日定时基线审计。


> **复盘关键点**：这次事件之所以能在 15 分钟内止损且拿到完整根因，全靠三层协作——**Falco 毫秒级捕获异常系统调用 → 隔离保现场配合 `crictl`/`/proc`/`lsof`/`ss` 取证 → Audit 日志排除内部越权并锁定外部入口**。如果第一反应直接 `kubectl delete pod`，既查不清是不是有人用 `exec` 潜入，也会错失确认外连 IP 与受波及范围的最佳窗口。

---

## 17.7 实验演练指引

本章配套 [实验 17“运行时威胁检测、不可变性与应急取证”](../manual/17-runtime-security-forensics.md)，共 4 个连续递增 Lab（3 必做 + 1 推荐）：

- **Lab 1（安装 Falco 并编写自定义运行时威胁检测规则，必做）**：使用 `modern_ebpf` 引擎部署 Falco（提供宿主机安装包与 Helm v4 DaemonSet 两条路径），在 `falco_rules.local.yaml` 中编写自定义 `list`、`macro`、`rule`，按 `%evt.time,%user.uid,%proc.name,%k8s.pod.name` 格式捕获容器内敏感文件读取与 Shell 拉起事件并验证告警日志。
- **Lab 2（入侵应急取证：定位并隔离异常进程与恶意容器，必做）**：部署一个安全无害的异常行为模拟 Pod，登录对应 Worker 节点用 `crictl ps` / `crictl inspect` 找出宿主机 PID，结合 `/proc/<pid>`、`lsof`、`strace -p` 与 `ss -tupn` 还原其行为，并通过隔离标签 + NetworkPolicy 阻断后安全缩容/清理。
- **Lab 3（确保容器运行时不可变性：只读根与去特权加固，必做）**：使用 `jq` 审计识别集群内的特权与可变 Pod，将其改造为 `readOnlyRootFilesystem: true` + 最小 `emptyDir`（`/tmp`）+ 非 root + 去特权 + 丢弃全部 Linux Capabilities，实测验证篡改 `/etc` 被 `Read-only file system` 拦截。
- **Lab 4（基于 API Server 审计日志的 jq 入侵溯源演练，推荐）**：承接 [实验 14](../manual/14-cluster-security-hardening.md) Lab 2 的审计日志基线，补充 `pods/exec` 审计规则，模拟测试 ServiceAccount 执行 `pods/exec` 与读取 Secret，最后用 `jq` 精准还原“谁、何时、从哪个源 IP、操作了什么资源、返回码是多少”。

---

## 本章小结

- **运行时检测不可替代**：静态扫描与准入策略防的是“已知坏镜像”，**Falco（`modern_ebpf` 引擎）**在 Linux 5.8+ 内核态无侵入监听系统调用并结合 K8s 元数据做行为分析，补齐零日漏洞、凭据滥用与状态漂移盲区；默认不阻断以防误杀业务，需内核态主动阻断时再评估叠加 Tetragon。
- **Falco 规则精髓**：`list` + `macro` + `rule` 三要素构成可复用检测体系；自定义规则与 `override:` 降噪调优统一放入 `/etc/falco/falco_rules.local.yaml`，修改后必先 `falco -V` / `--validate` 校验语法；牢记 `container.id != host`、`proc.name`、`fd.name`、`user.name`、`k8s.ns.name`、`k8s.pod.name` 与精确的 `output` 格式要求。
- **应急取证与四步法**：面对入侵信号严禁上来就 `kubectl delete pod`，必须遵循 **隔离（标签/NetworkPolicy）→ 保留证据 → 溯源 → 根除**；在节点上掌握 `crictl ps/inspect` → 宿主机 PID → `/proc/<pid>`（`cmdline`/`environ`/`cwd`/`fd`/`exe`）→ `lsof -nP` → `ss -tupn` → `strace -p` 完整证据链。
- **不可变容器加固**：用 `readOnlyRootFilesystem: true` + 最小配额 `emptyDir`、非 root、丢弃 `ALL` Capabilities、移除 Shell 与包管理器以及镜像摘要锁定，让容器启动后无法被轻易篡改；并用 `kubectl get pods -o json | jq` 持续清除存量高危容器。
- **审计溯源闭环**：与第 14 章 `audit-policy.yaml` 紧密联动（牢记 `secrets` 最高只记 `Metadata`、`omitStages: ["RequestReceived"]` 控量），利用 `jq` 从 `audit.log` 中按 `user.username`、`verb`、`objectRef.resource`/`subresource`、`sourceIPs`、`responseStatus.code` 还原完整攻击时间线。

**衔接后续章节**：至此，**CKS 安全专家进阶核心篇（第 14–17 章）**已完成“底座加固与 CIS → 内核隔离与 mTLS → 供应链安全 → 运行时检测与取证”四维全覆盖。下一章（[第 18 章 集群运维、升级、API 弃用迁移与灾备](ch18-cluster-maintenance-and-api-migration.md)）将转向集群生命周期维护、无停机升级、API 弃用迁移与 etcd 灾备实战。

## 思考题

1. 既然已经做了 Trivy 镜像扫描、Cosign 签名验证和 PSA `restricted` 准入控制，为什么生产环境仍然必须部署 Falco 等运行时检测工具？

    > ✅ **查看参考答案**
    > 静态扫描与准入控制解决的都是“启动前是否允许部署”的问题，无法覆盖三类运行期风险：① **零日漏洞**（CVE 尚未公开收录时扫描器报零漏洞，但运行期仍会被利用）；② **合法凭据滥用**（攻击者盗用合法 kubeconfig 或 `pods/exec` 权限操作，准入校验会正常放行）；③ **运行期状态漂移**（启动后通过漏洞写入脚本或拉取未知工具）。Falco 在内核态直接观察真实系统调用，能够及时捕获这些异常行为（§17.1.1）。


2. Falco 0.44 为什么默认推荐 `modern_ebpf` 引擎而不是传统的内核模块（`kmod`）？在什么场景下你会考虑叠加或改用 Tetragon？

    > ✅ **查看参考答案**
    > `modern_ebpf` 基于 CO-RE 技术直接内嵌在 Falco 二进制中，在 Linux 5.8+ 内核（如 Ubuntu 24.04 默认 6.8 内核）上**无需编译内核模块、无需内核头文件、无需 init 容器即可运行**，升级与运维复杂度极低且对内核稳定性更友好（§17.1.2）。如果集群已经部署了 Cilium 作为 CNI，且安全团队具备成熟的策略灰度测试流程，需要**在内核态直接阻断/终止异常进程（如实时 `SIGKILL`）**而不仅仅是事后告警时，可以考虑叠加或引入 Tetragon（§17.1.3）。


3. 为什么绝对不能直接修改 `/etc/falco/falco_rules.yaml`？如果想给一条噪声很高的默认规则增加白名单例外，推荐的做法是什么？

    > ✅ **查看参考答案**
    > `/etc/falco/falco_rules.yaml` 属于官方默认规则文件，在软件包升级或 `falcoctl` 规则制品自动更新时会被整体覆盖，导致自定义改动丢失（§17.2）。推荐做法是在 `/etc/falco/falco_rules.local.yaml`（或 Helm `customRules`）中使用 **`override:`** 语法（例如 `condition: append`）对目标规则追加精准的白名单例外（如限定特定 `k8s.ns.name` 与 `proc.name`），切勿直接把整条规则 `enabled: false`，且重启前务必先用 `falco -V` / `--validate` 校验语法（§17.2.4）。


4. 收到“某业务 Pod 疑似被入侵并发起异常外连”的告警后，为什么不能第一时间执行 `kubectl delete pod`？正确的四步响应顺序及节点级取证工具链路是什么？

    > ✅ **查看参考答案**
    > 直接删除 Pod 会瞬间销毁容器进程内存、打开的文件描述符、网络连接现场和临时落盘文件，导致无法确认攻击入口、失窃数据与横向波及范围，攻击者随后仍会通过相同漏洞再次入侵新 Pod（§17.3.2）。正确顺序是 **隔离 → 保留证据 → 溯源 → 根除**（先打隔离标签 + 全阻断 NetworkPolicy 止血）。节点级取证链路为：`crictl ps` / `crictl inspect` 映射宿主机 PID → `/proc/<pid>/cmdline`、`exe`、`environ`、`cwd`、`fd`（零侵入快照）→ `lsof -nP -p <pid>` → `ss -tupn`（或 `nsenter -t <pid> -n ss -tupn`）→ 必要时短时 `strace -p <pid>`（§17.3.3）。


5. 给一个运行 Nginx 或 Java 的生产容器开启 `readOnlyRootFilesystem: true` 后启动报错提示无权写 `/tmp` 或缓存目录，应该如何正确修复？为什么还要配合移除容器内的 Shell 与包管理器？

    > ✅ **查看参考答案**
    > 正确修复方式是**保持 `readOnlyRootFilesystem: true` 不变**，仅针对应用运行确实需要的可写路径挂载带配额限制（`sizeLimit`）的独立 `emptyDir` 卷（如 `/tmp`、`/var/cache/nginx`），不要回退为可写根文件系统，也不要把可写卷挂到可执行目录（§17.4.1）。配合移除 Shell、包管理器及 `curl`/`nc` 等工具（终极形态为 Distroless / Scratch），可以防止攻击者在获得代码执行能力后利用系统自带工具下载恶意载荷或发起交互式横向攻击（§17.4.2）。


6. 在使用 `jq` 排查 `/var/log/kubernetes/audit.log` 时，为什么重点关注 `responseStatus.code == 403` 与 `objectRef.subresource == "exec"`？如果审计日志里没有查到目标 Pod 的 `pods/exec` 记录，说明什么？

    > ✅ **查看参考答案**
    > 大量 `403 Forbidden` 往往暴露了攻击者利用失窃凭据正在做权限枚举与越权探测；而 `pods/exec` 则能精准锁定是否有用户或 ServiceAccount 通过控制面进入容器执行了交互式命令（§17.5.2）。如果在确认审计策略已开启 `pods/exec` 规则且时间窗口无误的前提下仍无 `pods/exec` 记录，则基本可以排除“通过 Kubernetes API 进入容器”，应优先排查**业务应用自身暴露的远程代码执行漏洞、第三方依赖组件漏洞或宿主机侧入口**（如 §17.6 微案例）。


> 🎯 **CKS 考点标注（域 6：Monitoring, Logging and Runtime Security 20%）**
>
> - **域 6 全部 5 项官方考点覆盖**：
>     1. **行为分析检测恶意活动（Falco）**：安装/启动 Falco（`modern_ebpf`）、编写与覆盖 `falco_rules.local.yaml`、严格按考题指定格式输出 `%evt.time,%user.uid,%proc.name,%k8s.pod.name` 等字段；
>     2. **发现攻击阶段与不良行为者**：识别异常进程派生、敏感文件读取、异常外连等跨阶段信号；
>     3. **分析运行期系统并定位恶意进程**：熟练使用 `crictl ps/inspect`、`ps`、`/proc/<pid>/*`、`lsof`、`strace -p`、`ss -tupn` 在节点上定位 PID 并隔离/缩容对应工作负载；
>     4. **确保容器运行时不可变性**：排查特权与可变容器，配置 `readOnlyRootFilesystem: true` + 最小 `emptyDir`、非 root、去特权与精简镜像；
>     5. **配置与分析审计日志**：与第 14 章衔接，熟练编写 `audit-policy.yaml`（`secrets` 只记 `Metadata`、`omitStages` 降噪）并用 `jq` 快速从 JSON `audit.log` 溯源。
> - **考场时间陷阱**：① 修改 Falco 规则后务必重启服务并验证日志确实有新告警输出；② 修改 `kube-apiserver.yaml` 挂载审计策略前先备份到 `/tmp/`，缩进报错立刻查 `/var/log/pods` 与 `crictl logs`；③ 节点排障定位 Pod 时别忘了 `kubectl get pod -o wide` 先确认 Pod 落在哪台 Node 再 SSH 过去！


---

# 第 18 章 集群运维、升级、API 弃用迁移与灾备

> **版本基线**：Kubernetes v1.38（GA） ｜ **认证标签**：CKA · CKAD · CKS ｜ **建议学时**：4.5 学时（理论 2h + 实验 2.5h） ｜ **前置章节**：第 6 章 · 第 14 章 · 第 17 章 ｜ **配套实验**：实验 18 集群维护、升级与 API 迁移 ｜ **考核域覆盖**：CKA 域 1（25%）/ 域 5（30%）· CKAD 域 3（15%）· CKS 域 6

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

> 💡 **核心认知：两条运维铁律**
>
> 1. **先备份，再动集群**：任何升级、迁移、内核变更或证书轮换前，必须先留一份刚校验通过的 etcd 快照。
> 2. **先演练，再上生产**：升级必须在 staging 环境走完一轮并核对弃用 API；备份必须周期性在隔离环境真正做一次 `restore` 验证。**流程的价值在于“出事时有确定的退路”。**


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

> ⚠️ **生产避坑：分清 `--delete-emptydir-data`、`--force` 与 `--disable-eviction`**
> 这三个参数是“**显式确认后果**”的安全开关，绝不能当成默认习惯盲敲：
>
> - `--delete-emptydir-data`：确认节点上的 `emptyDir` 数据允许随 Pod 销毁；
> - `--force`：确认无控制器托管的**裸 Pod** 删了不需要自动重建（并不会跳过 PDB 校验！）；
> - `--disable-eviction`：改用普通 Delete API 直接删除 Pod，**完全绕过 PDB 保护**，仅在节点即将物理失联或 PDB 配置死锁时由值班负责人审批使用。


### 18.2.3 PDB 与运维保护边界

维护窗口前应先巡检全集群的 PDB 状态：

```bash
kubectl get pdb -A
```

重点关注 `ALLOWED DISRUPTIONS` 列：

- **值为 `≥ 1`**：允许 `drain` 立即驱逐对应数量的 Pod，驱逐后控制器会在其他节点补齐副本，待新 Pod `Ready` 后再驱逐下一个。
- **值为 `0`**：说明应用正处于降级临界点（例如 `replicas: 2`、`minAvailable: 2`，或已有 1 个副本不健康）。`drain` 会持续重试等待，直到 `ALLOWED DISRUPTIONS ≥ 1`。

> 🔧 **真实生产排障微案例：单副本配置 `minAvailable: 1` 导致整夜 drain 死锁**
> **现象**：某业务团队给 `replicas: 1` 的后台定时同步服务配了 `PDB(minAvailable: 1)`（误以为“至少保 1 个活着”）。SRE 执行节点内核升级 `drain` 时，命令行卡死超 40 分钟，持续刷屏 `Cannot evict pod as it would violate the pod's disruption budget`。
> **根因**：`replicas = 1` 且 `minAvailable = 1` 时，`ALLOWED DISRUPTIONS = 1 - 1 = 0`，任何自愿驱逐都被永久阻止——这既保护不了单副本不中断（升级/宕机仍会断），又锁死了整个集群的自动化维护。
> **修复**：无状态服务至少扩到 `replicas: 2` 再配 `maxUnavailable: 1`；若业务确属单实例且可短时重启，不应配 `minAvailable: 1`，应改用 `maxUnavailable: 1` 或在维护窗口直接走停机切换。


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

> 🎯 **CKA 考点：升级题常见失分点**
>
> - 忘记先 `kubectl drain` 就直接升 Worker 的 `kubelet`（或升完忘记 `kubectl uncordon`）；
> - 在**其余控制面节点**或 **Worker 节点**误敲 `kubeadm upgrade apply`（除首个控制面外，其余节点一律敲 **`kubeadm upgrade node`**）；
> - 升级完 `kubelet` 包忘记执行 `systemctl daemon-reload && systemctl restart kubelet`；
> - 忘记用 `kubectl get nodes` 检查节点重新回到 `Ready` 且 `VERSION` 已变为目标版本。
>
> - **排障提醒**：升级前未排查旧版 API 清单会导致 CI/CD 部署报错 `no matches for kind ... in version ...`（详见下节 §18.3.7）。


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

> ⚠️ **生产避坑：不要无脑依赖 `kubectl-convert` 直接上线**
> `kubectl-convert` 能自动完成字段重命名与 `apiVersion` 升级，但它**不会替你修正语义变化**（例如 `policy/v1` PDB 的空 `selector: {}` 行为差异、`Ingress` 的 `ingressClassName` 选择、以及 `PodSecurityPolicy` 被彻底废除等），转换后**务必执行 `kubectl apply --dry-run=server -f new.yaml`**，并逐项用 `kubectl diff` 核对变更。


> 🎯 **CKAD 考点标注（域 3 应用可观测与维护 15%）**
> - 考场高频题型：给你一份含 `batch/v1beta1` CronJob 或 `networking.k8s.io/v1beta1` Ingress 的旧 YAML，`kubectl apply` 报错后要求**修复为当前集群支持的 `apiVersion` 并成功创建资源**。
> - 三步解题法：① `kubectl api-resources | grep <kind>` 查现代 `APIVERSION` → ② `kubectl explain <kind>.spec...` 核对改名或新增必填字段（尤其是 Ingress 的 `pathType` 和 `service.name`/`service.port.number`）→ ③ 用 `kubectl apply --dry-run=server` 校验通过后再正式 `apply`。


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

> 💡 **核心认知：没有验证过的备份 = 没有备份**
> 每年都有团队在事故发生后才发现 cron 定时备份脚本早已因证书过期静默失败，或者导出的快照文件为 0 字节。**不仅要对备份任务本身配置 Prometheus 告警（如距离上次成功备份 > 24h 告警），更要每季度/每半年真刀真枪演练一次恢复。**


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

> ℹ️ **排障关联：etcd 数据库写满告警（`mvcc: database space exceeded`）**
> etcd 是 MVCC 键值库，每一次对象变更都会留下历史版本；默认空间上限通常为 `2 GiB`。若集群内存在频繁更新的大对象或死循环控制器，etcd 空间耗尽后会**进入只读告警状态（NOSPACE alarm）**，全集群无法创建/修改任何资源！标准恢复思路是：定位并止住高频写入源 → 执行 `compact`（压缩旧 revision）→ 逐节点执行 `defrag`（整理磁盘碎片释放空间）→ `alarm disarm` 解除只读锁。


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

    > ✅ **查看参考答案**
    > `cordon` 先“挡新”（打上 `SchedulingDisabled`，阻止新 Pod 调度进来且不影响存量业务），`drain` 再“排空”（通过 Eviction API 逐个优雅迁移存量 Pod）。分开执行能避免排空期间新 Pod 不断调度上来导致震荡，并给运维留出观察窗口（§18.2.1）。遇到 `cannot delete Pods with local storage`，须先确认该 Pod 的 `emptyDir` 数据属于临时可重建数据，再加 `--delete-emptydir-data`；遇到 PDB 拦截（`ALLOWED DISRUPTIONS = 0`），应优先排查原因（等新副本 `Ready` 或检查是否单副本误配了 `minAvailable: 1`），不要随意使用 `--disable-eviction` 绕开保护（§18.2.2–18.2.3）。


2. 升级 Worker 节点时为什么要逐台（或小批次）而不是全部一起升？

    > ✅ **查看参考答案**
    > 逐台升级保证任何时刻集群只损失 1 台节点的计算容量，业务无感迁移（§18.3.3）。每台按 `drain` → 升级 `kubeadm/kubelet/kubectl` → `kubeadm upgrade node` → 重启 `kubelet` → `uncordon` 执行，叠加多副本、PDB 驱逐保护与优雅终止三层保障；若全部同时升级，将瞬间丢失全部 Worker 容量，导致业务全量中断。


3. 为什么 `kubeadm` 不能跨次要版本升级？从 `v1.36` 升到 `v1.38` 应该怎么规划？

    > ✅ **查看参考答案**
    > 因为 Kubernetes 版本偏斜策略限制控制面与节点间、以及控制面组件之间的兼容性窗口，API 存储版本迁移和弃用字段处理只保证跨 1 个次要版本平滑过渡（§18.3.1）。从 `v1.36` 升到 `v1.38` 必须分两步走：`v1.36 → v1.37 → v1.38`，每次升级前备份 etcd、执行 `kubeadm upgrade plan` 并核对 Addons 与弃用 API 清单。


4. etcd 快照恢复后，“丢失”的是什么？为什么说“etcd 快照保集群底座，Velero 保业务应用”？

    > ✅ **查看参考答案**
    > 恢复意味着把集群状态回滚到快照时刻，**丢失的是快照之后的所有集群对象变更**（如新建/修改的 Pod、ConfigMap、Secret 等）（§18.4.3）。升级失败回滚时可以接受，因为“丢几分钟配置变更”远优于“集群控制面瘫痪”。etcd 只保存集群元数据，不保存 PV 里的业务数据，也无法单独无损回滚某一个命名空间；**Velero** 同时备份资源对象与 PV 数据，支持按命名空间精细恢复与跨集群迁移（§18.5.4）。


5. 4 节点 etcd 比 3 节点更可靠吗？为什么？

    > ✅ **查看参考答案**
    > **不是**，4 节点与 3 节点容错能力完全相同，反而多花成本并增加 Raft 写延迟（§18.5.2）。etcd 的 Raft 共识要求写操作获得多数派确认（超过一半）：3 节点允许挂 1 台（剩 2/3 仍为多数派）；4 节点挂 2 台后仅剩 2/4，不再构成多数派，集群变为只读/不可用。`N` 节点可容忍 `(N-1)/2` 台故障（向下取整），因此生产只选 3 / 5 / 7 奇数节点。


6. “没有验证过的备份 = 没有备份”——怎么才算真正“验证过”？

    > ✅ **查看参考答案**
    > 必须形成“**生成 + 校验 + 演练**”闭环（§18.4.3）：① `snapshot save` 定时生成并异地加密存储（同时监控备份任务成功指标）；② `snapshot status` 校验快照完整性（Hash / Revision / Total Keys / Size）；③ 定期在隔离环境实际执行一次 `snapshot restore` 演练（对应实验 18 Lab 1 五步走查），确认 RTO / RPO 真实达标。


7. Cluster Autoscaler 与 Karpenter 在扩缩容机制上最核心的区别是什么？分别适合什么场景？

    > ✅ **查看参考答案**
    > Cluster Autoscaler 绑定云厂商预定义的**节点组**（ASG/MIG）进行扩缩，多云兼容性最成熟，适合节点规格规整的通用托管集群；Karpenter 采用**无节点组**（Group-less）设计，直接根据 Pending Pod 需求实时挑选最优机型与 Spot 实例，扩容更快且内置碎片整合（Consolidation）降本能力，适合流量剧烈波动、重度使用 Spot 或异构 GPU 混部的集群（§18.7.1）。


8. 某业务升级至 Kubernetes v1.38 后，原本存放在集群里的旧版 Ingress 对象仍能正常转发流量，但 CI/CD 流水线执行 `kubectl apply -f ingress.yaml` 却报错 `no matches for kind "Ingress" in version "networking.k8s.io/v1beta1"`。原因是什么？该如何安全排查与迁移？

    > ✅ **查看参考答案**
    > 原因在于 Kubernetes 的 **Round-trip 往返转换机制**与 API 移除规则（§18.3.7）：存量对象在升级前已写入 etcd，升级后集群会通过存储版本转换继续对外提供 `networking.k8s.io/v1` 视图，因此业务流量不受影响；而外部 Git 仓库中的 YAML 写死了已在 `v1.22` 移除的 `networking.k8s.io/v1beta1`，API Server 不再提供该 REST 路径，所以直接拒绝写入。排查与迁移步骤：① 用 `pluto detect-files` 扫描全部待发布清单与 Helm Chart，定位所有废弃/已移除 GVK；② 用 `kubectl api-resources | grep ingress` 与 `kubectl explain ingress.spec.rules.http.paths --api-version=networking.k8s.io/v1` 核对目标版本及必填字段变更（如新增 `pathType`、`serviceName/servicePort` 改为 `service.name`/`service.port.number`、`ingressClassName` 替代旧注解）；③ 可先用 `kubectl-convert` 辅助转换，再逐项人工复核语义差异，最后执行 `kubectl apply --dry-run=server` 与 `kubectl diff` 验证无误后再正式上线。


> 🎯 **CKA / CKAD / CKS 考点标注**
>
> - **CKA（域 1 架构与配置 25% · 域 5 排障 30%）**：`etcdctl snapshot save / status / restore`、`kubeadm upgrade plan / apply / node`（**只有首控制面用 `apply`，其余一律用 `node`**）、`kubectl cordon / drain / uncordon`、`kubectl get pdb -A`、版本偏斜策略、堆叠 vs 外部 etcd、Raft 奇数节点与 `drain` 阻塞排障
> - **CKAD（域 3 应用可观测与维护 15%）**：识别并修复废弃/已移除 `apiVersion` 的旧清单（`batch/v1beta1` CronJob、`networking.k8s.io/v1beta1` Ingress、`policy/v1beta1` PDB、`autoscaling/v2beta2` HPA 等），熟练组合 `kubectl api-resources`、`kubectl api-versions`、`kubectl explain`、`kubectl-convert` 与 `pluto`
> - **CKS（域 6 监控、日志与运行时安全）**：定期执行集群升级（及时修补控制面 CVE 漏洞）与 API 弃用清零，将 `pluto` 等静态检测纳入 CI/CD 安全门禁


---

# 第 19 章 可观测性：监控、日志、追踪与事件

> **版本基线**：Kubernetes v1.38 · OTel / Prometheus / Loki ｜ **认证标签**：Core · CKA · CKAD ｜ **建议学时**：4 学时（理论 2h + 实验 2h） ｜ **前置章节**：第 7 章 · 第 18 章 ｜ **配套实验**：实验 07 · 实验 19（进阶） ｜ **CKA 考核域**：域 5 故障排查（30%）数据底座

> 可观测性（Observability）回答一个核心问题：“**系统内部正在发生什么，我们能否只靠外部输出信号推断出未知故障的根因？**”本章将 Kubernetes 的四大信号体系化——**指标（Metrics）+ 日志（Logs）+ 追踪（Traces）+ 事件（Events）**，厘清 `metrics-server` 与 Prometheus 的边界，引入 **OpenTelemetry + Prometheus + Loki / Tempo + Grafana** 现代云原生可观测性落地栈，并给出 **RED / USE 黄金指标与告警收敛**生产设计指南。这些信号是第 20 章排障方法论的直接证据来源。

## 学习目标

学完本章，你应该能够：

1. 说清可观测性四大信号（指标 / 日志 / 追踪 / 事件）各自回答的问题、数据形态与排障协同顺序
2. 明确区分实时快照（`metrics-server` / `kubectl top`）与生产监控栈（Prometheus 体系）的定位边界与选型逻辑
3. 画出 **OpenTelemetry + Prometheus + Loki + Tempo + Grafana** 现代云原生可观测性全景架构图，并说明 `traceID` 如何打通三信号关联
4. 掌握 `ServiceMonitor` 采集模型与核心 `PromQL` 查询思路（计数器 `rate()`、按标签聚合与告警防抖 `for:`）
5. 解释 Kubernetes 的日志铁律（`stdout/stderr` 落盘路径）并对比 **DaemonSet 采集 vs Sidecar 采集**的架构取舍
6. 区分 **Events（事件）** 与 **Audit Logs（审计日志）** 的来源、生命周期与安全合规用途
7. 依据 **RED / USE 方法论**设计分层监控指标与 Alertmanager 告警收敛策略，避免“告警风暴”

---

## 19.1 可观测性全景：四大信号如何协同

“集群出问题了吗？**哪个对象变了？为什么报错？慢在哪一环？**”——传统监控只看“CPU/内存高不高”，无法回答微服务架构中的未知故障。现代云原生可观测性通过四大信号互相印证：

```mermaid
flowchart TB
    subgraph K8S["Kubernetes 集群数据源"]
        M_SRC["kubelet / cAdvisor /\nnode-exporter / 应用 /metrics"]
        L_SRC["容器 stdout / stderr\n（/var/log/containers/*.log）"]
        T_SRC["应用 HTTP / gRPC 调用链\n（W3C traceparent 上下文）"]
        E_SRC["API Server 对象状态变更\n& Audit 请求日志"]
    end

    subgraph SIG["四大可观测性信号"]
        M["指标 Metrics\n“现在和过去用量/趋势如何？”\n低成本数值时序 · 适合告警"]
        L["日志 Logs\n“应用内部说了什么？”\n带时间戳文本 · 适合查细节"]
        T["追踪 Traces\n“单次请求慢在哪一环？”\nSpan 火焰图 · 适合查链路"]
        E["事件 Events\n“集群调度与状态发生了什么？”\n临时流水账 · 适合查现场"]
    end

    M_SRC --> M
    L_SRC --> L
    T_SRC --> T
    E_SRC --> E

    M ---|"告警触发下钻"| E
    E ---|"定位问题 Pod"| L
    L ---|"traceID 串联"| T
    T ---|"Exemplar 跳转"| M

    style K8S fill:#F5F5F5,stroke:#666666
    style M fill:#E8F4FD,stroke:#4A90D9
    style L fill:#E8F8E8,stroke:#5BA85B
    style T fill:#E0E7FF,stroke:#4F46E5
    style E fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：**四大信号不是四个孤岛，而是互相跳转的证据网**——告警（Metrics）发现延迟飙升 → 查事件（Events）确认是否有 Pod 重启/驱逐/拉镜像失败 → 下钻日志（Logs）拿报错堆栈与 `traceID` → 打开追踪（Traces）火焰图一眼锁定拖慢请求的下游依赖或慢 SQL。

| 信号类型 | 核心回答问题 | 数据形态与成本 | 典型工具 | CKA 考试相关性 |
|:---|:---|:---|:---|:---|
| **指标（Metrics）** | “现在和过去趋势如何？” | 聚合数值时序，存储成本低，适合长期保留与告警 | `kubectl top` / Prometheus | `kubectl top` 必考；Prometheus 了解 |
| **日志（Logs）** | “应用内部具体说了什么？” | 非结构化/JSON 文本，体积大，需分级与轮转 | `kubectl logs` / Loki / ES | **`kubectl logs --previous` 必考** |
| **追踪（Traces）** | “一次跨服务请求慢在哪？” | 树状 Span 链路，按比例采样降低开销 | OpenTelemetry / Tempo / Jaeger | 生产必备（非 CKA 直接考题） |
| **事件（Events）** | “集群对对象做了什么变更？” | 结构化短期对象（默认约 **1 小时** TTL） | `kubectl get events` / `describe` | **`describe` Events 必考** |

> 💡 **核心认知：排障时的黄金分工**
> **指标负责“发现异常与佐证资源瓶颈”**，**事件负责“指明对象状态变化方向”**，**日志负责“给出报错堆栈细节”**，**追踪负责“定位分布式慢链路”**。四者互补，缺一就会在复杂生产故障中盲人摸象。


---

## 19.2 指标（Metrics）：从实时快照到 Prometheus 体系

### 19.2.1 `metrics-server` vs Prometheus 边界

Kubernetes 生态里存在两条完全不同的指标链路，很多初学者容易混淆：

| 对比维度 | `metrics-server` | Prometheus 体系 |
|:---|:---|:---|
| **核心定位** | 集群内**实时资源快照**（Core Metrics API：`metrics.k8s.io`） | **生产级时序监控平台**（自定义/业务/集群全量指标） |
| **数据保留期** | **不落盘、无历史**（仅保留内存中最近约 1 分钟窗口） | 长期持久化（本地 TSDB + 远程对象存储 Thanos/Mimir/VM） |
| **指标粒度** | 仅节点与 Pod/容器级 CPU、内存当前值 | 节点、Pod、cAdvisor、API Server、etcd、应用业务 QPS/延迟/错误率 |
| **告警与可视化** | **不支持告警，无大盘** | 原生配合 **Alertmanager**（告警路由）与 **Grafana**（大盘） |
| **主要消费端** | `kubectl top node/pod`、**HPA / VPA**（第 7 章） | SRE 值班告警、容量规划、SLO 计算、根因分析 |

```bash
# metrics-server 实时快照（无历史，仅当前瞬时用量）
kubectl top node
kubectl top pod -A --sort-by=memory
```

> **决策逻辑**：**学习环境或仅需驱动 HPA + `kubectl top`，装 `metrics-server` 即可；任何正式生产集群，必须部署 `metrics-server`（供 HPA）+ Prometheus 体系（供监控、历史与告警）双轨并行**——两者职责互补，互不替代。

### 19.2.2 Prometheus 最小架构与 `kube-prometheus-stack`

Prometheus 是 CNCF 毕业项目，核心采用 **Pull（主动拉取 / scrape）模型**：定时访问目标的 `/metrics` HTTP 端点拉取指标文本，写入本地时序数据库（TSDB）。相比客户端主动 Push，Pull 模型配置集中、目标是否存活直接可通过 `up == 0` 指标观测。

```mermaid
flowchart LR
    subgraph SRC["指标暴露源（/metrics）"]
        K["kubelet / cAdvisor\n（容器资源）"]
        NE["node-exporter\n（宿主机 OS/磁盘/网络）"]
        KSM["kube-state-metrics\n（对象状态/副本数）"]
        APP["业务应用\n（RED 业务指标）"]
    end

    SM["ServiceMonitor /\nPodMonitor CRD"] -. "声明抓取规则" .-> PROM
    SRC -->|"定期 Scrape 拉取"| PROM["Prometheus Server\n（TSDB + PromQL 规则评估）"]
    PROM -->|"触发告警"| ALERT["Alertmanager\n（分组/抑制/静默/通知）"]
    PROM -->|"查询数据源"| GRAF["Grafana\n（统一可视化大盘）"]
    PROM -. "长期归档（可选）" .-> LTS[("Thanos / Mimir /\nVictoriaMetrics")]

    style SRC fill:#F5F5F5,stroke:#666666
    style SM fill:#FFF3E0,stroke:#E08A3C
    style PROM fill:#E8F4FD,stroke:#4A90D9,stroke-width:2px
    style ALERT fill:#FDECEA,stroke:#D94F4F
    style GRAF fill:#E8F8E8,stroke:#5BA85B
    style LTS fill:#F5F5F5,stroke:#666666
```

> 读图要点：**`kube-state-metrics` 与 `node-exporter` / `cAdvisor` 缺一不可**——后者回答“Pod 用了多少 CPU/内存”，而 `kube-state-metrics` 把 API Server 里的对象状态翻译成指标（如 `kube_pod_status_phase`、`kube_deployment_spec_replicas`），没有它你就写不出“副本不足”“Pod 卡在 Pending”等核心告警！

在生产中通常通过 Helm 一键部署 **`kube-prometheus-stack`**（集成 Prometheus Operator、Alertmanager、Grafana、`node-exporter`、`kube-state-metrics` 与全套开箱即用大盘），参见 [实验 19 Lab 1](../manual/19-observability-optional.md)。

### 19.2.3 PromQL 极简实战与 `ServiceMonitor`

`ServiceMonitor` 是 Prometheus Operator 提供的 CRD，让业务团队用声明式 YAML 接入监控（指标采集的“最后一公里”）：

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: order-api
  namespace: prod
  labels:
    release: kube-prom        # 必须匹配 Prometheus 的 serviceMonitorSelector
spec:
  selector:
    matchLabels:
      app: order-api          # 匹配目标 Service 的标签
  endpoints:
    - port: metrics           # Service 中暴露指标的端口名（非数字端口）
      path: /metrics
      interval: 15s
```

掌握四类高频 `PromQL` 查询即可覆盖 80% 日常值班与大盘场景：

```promql
# 1. 节点 CPU 使用率（Counter 指标必须先用 rate() 计算每秒增量速率）
100 - (avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)

# 2. Pod 内存 Working Set 与 limit 比值（评估 OOM 风险，比单纯 usage 更贴近内核 OOM 判断）
sum by (namespace, pod) (container_memory_working_set_bytes{container!="", image!=""})
  / sum by (namespace, pod) (kube_pod_container_resource_limits{resource="memory"})

# 3. 业务 HTTP 5xx 错误率（RED 指标核心公式）
sum(rate(http_requests_total{status=~"5.."}[5m]))
  / sum(rate(http_requests_total[5m]))

# 4. 业务请求 P99 延迟（Histogram 分桶指标）
histogram_quantile(0.99, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))
```

> ⚠️ **生产避坑：警惕 Prometheus 高基数（High Cardinality）标签**
> Prometheus 中每个“指标名 + 标签组合”都会生成一条独立时间序列。**严禁把 `user_id`、`request_id`、`order_no` 或原始 URL 路径（含动态 ID）放进指标标签！** 这会瞬间制造数千万条序列打爆 Prometheus 内存并导致全集群告警失明。高基数明细属于 **Logs / Traces** 的职责，Metrics 只记录低基数维度（如 `namespace`、`service`、`route_template`、`status_class`）。


> 🔧 **真实生产排障微案例：动态 URL 路径打爆 Prometheus 内存**
> **现象**：某电商团队上线新网关指标后，Prometheus Pod 每隔 20 分钟便触发一次 `OOMKilled`（退出码 `137`），监控大盘大面积断线且 Alertmanager 告警失灵。
> **根因**：应用直接把原始 HTTP 请求路径（如 `/api/orders/202612280001`、`/api/orders/202612280002`）塞进 `path` 标签；短短 10 分钟内 `http_requests_total` 膨胀出超过 **180 万条活跃时间序列**，瞬间吞光 16 GiB 内存。
> **修复**：在路由框架与网关层将路径归一化为低基数模板（如 `/api/orders/:id`），并配置 `metric_relabel_configs` 临时丢弃异常标签；上线前启用 `tsdb` 基数审计（`prometheus_tsdb_head_series` 告警阈值）。


---

## 19.3 日志（Logs）：架构、采集模式与现代日志栈

### 19.3.1 `kubectl logs` 的边界与核心排障参数

```bash
kubectl logs <pod>                        # 查看当前运行容器的 stdout/stderr
kubectl logs <pod> -c <container>         # 多容器 / Init / 原生 Sidecar 指定容器
kubectl logs <pod> --previous             # 查看上一个已崩溃实例的日志（排障核心！）
kubectl logs <pod> -f --tail=100          # 实时跟踪最近 100 行
kubectl logs <pod> --since=10m            # 只看最近 10 分钟输出
```

**必须牢记两个边界**：

1. 容器崩溃重启后，`kubectl logs <pod>` 只能看到**新启动的当前容器**输出；要看崩溃前的报错堆栈，必须加 **`--previous`**（简写 `-p`）。
2. Pod 一旦被删除，节点上的容器日志文件会被垃圾回收，**`kubectl logs` 彻底失效**——这就是生产必须把日志“送出集群”集中存储的根本原因。

### 19.3.2 Kubernetes 日志铁律：`stdout/stderr` 是唯一标准

Kubernetes 约定：**容器直接把日志输出到 `stdout` / `stderr`**（推荐结构化 JSON 格式），无需应用自行管理本地日志文件轮转：

```text
容器进程写 stdout / stderr
  → containerd（容器运行时）捕获并按配置大小/份数自动轮转
  → 落盘宿主机目录 /var/log/containers/<pod>_<ns>_<container>-<cid>.log
  → kubelet 对外提供 kubectl logs 读取接口；日志采集 DaemonSet 统一尾随读取
```

> **核心原则**：“**打日志 = 打 `stdout/stderr`**”。把日志写进容器内普通文件（或 `emptyDir`）会导致无法被 `kubectl logs` 直接查看，且容易写满节点磁盘触发 `DiskPressure` 驱逐。

### 19.3.3 两种集中采集模式对比

| 维度 | DaemonSet 模式（节点级 · 主流默认） | Sidecar 模式（Pod 级 · 特殊场景） |
|:---|:---|:---|
| **架构形态** | 每节点运行 1 个采集器（OTel Collector / Grafana Alloy / Vector / Fluent Bit），读取 `/var/log/containers/` | 每个业务 Pod 内多挂载 1 个辅助容器（或原生 Sidecar），共享 `emptyDir` 读取业务文件日志 |
| **应用侵入性** | **零侵入**：业务只需写 `stdout/stderr`，运维统一纳管全集群 | 需修改每个工作负载 YAML 注入 Sidecar |
| **资源开销** | 低（按节点数线性增长，与 Pod 密度解耦） | 高（随 Pod 数量翻倍，且多容器管理复杂） |
| **典型适用场景** | **95% 现代云原生应用默认首选** | 无法改造代码、强制把多种日志分别写入独立本地文件的遗留应用 |

> **决策逻辑**：**默认一律采用 DaemonSet 节点级采集模式**；仅当遗留应用确实无法改输出到 `stdout` 时，才使用原生 Sidecar（`initContainers[].restartPolicy: Always`，见第 4 章）做日志流式转发或格式转换。

### 19.3.4 生产日志实践与 Loki vs Elasticsearch 选型

- **结构化与分级**：输出单行 JSON（含 `ts`、`level`、`msg`、`trace_id`、`service`），严格区分 `ERROR / WARN / INFO / DEBUG`，生产默认关闭 `DEBUG` 防日志爆炸。
- **敏感信息脱敏**：严禁打印密码、Token、身份证号、银行卡号或完整的 Secret 内容。
- **集中存储选型**：
    - **Grafana Loki**：号称“日志界的 Prometheus”，**只对低基数标签（如 `namespace`、`app`、`env`）建索引，不对全文建倒排索引**，日志块压缩直存 S3/OSS 对象存储——存储成本仅为 ELK 的 `1/5–1/10`，且与 Grafana/Prometheus/Tempo 原生无缝下钻，是现代云原生首选。
    - **Elasticsearch / OpenSearch（ELK）**：全文倒排索引极强，适合超复杂 ad-hoc 关键词模糊搜索、审计取证与长文本分析，但集群内存/磁盘与运维成本显著更高。

```logql
# Loki LogQL 典型排障查询：过滤 prod 命名空间 order-api 最近 5xx 错误 JSON 日志
{namespace="prod", app="order-api"} |= "error" | json | status >= 500
```

---

## 19.4 事件（Events）与审计日志（Audit Logs）

### 19.4.1 事件（Events）：对象状态变化的短期流水账

`Event` 是 Kubernetes 控制面与节点组件记录的“对象最近发生了什么变化”，可通过 `kubectl describe` 底部或全局命令查看：

```bash
kubectl get events -A --sort-by=.lastTimestamp           # 按时间顺序查看全集群事件
kubectl get events -n prod --field-selector type=Warning  # 只看告警类事件（排障过滤利器）
kubectl describe pod <pod-name> -n prod                   # 查看单个 Pod 的 Events 段
```

**高频关键事件速查**：

- `Scheduled`：调度器已成功为 Pod 绑定目标节点
- `FailedScheduling`：过滤阶段无可用节点（资源不足 / 亲和冲突 / 污点不容忍）
- `Pulling` / `Pulled`：开始拉取 / 成功拉取容器镜像
- `Failed` / `ErrImagePull`：拉取镜像或启动容器失败
- `Unhealthy`：`startup` / `readiness` / `liveness` 探针检测失败
- `Killing`：容器被终止（滚动更新、缩容、liveness 失败重启）
- `BackOff`：容器反复崩溃进入指数退避重启（`CrashLoopBackOff`）

> ⚠️ **生产避坑：Event 默认仅保留约 1 小时！**
> Kubernetes 内置的 Event 对象存在 etcd 中，**默认 TTL 仅约 1 小时左右就会被自动清理**。排障必须“趁热看”；若希望在事后复盘（如半夜 3 点的故障）还能检索历史事件，生产应部署事件导出器（如 `event-exporter` / OTel Collector `k8sobjects` receiver）将 Event 持久化写入 Loki 或 Elasticsearch。


### 19.4.2 审计日志（Audit Logs）：API Server 请求全记录

**审计日志**回答的不是“Pod 发生了什么”，而是**安全与合规层面的“谁在什么时间对 API Server 做了什么操作、结果如何”**（四阶段与策略详见第 14 章）：

- **记录示例**：用户 `alice@corp.com` 在 `2026-12-28T03:14:22Z` 对 `prod` 命名空间的 `secrets/db-cred` 执行 `DELETE`，返回 HTTP `200 OK`，源 IP 为 `10.0.12.8`。
- **开启方式**：默认关闭，需通过 API Server 启动参数 `--audit-policy-file` 与 `--audit-log-path` 配置（生产建议同时导出到安全审计平台防篡改）。
- **一句话区分**：**Event 是“资源对象状态变化的流水账（排障看）”；Audit 是“所有访问 API Server 请求的黑白名单账本（安全合规取证看）”。**

---

## 19.5 现代云原生可观测性落地栈：OTel + Prometheus + Loki/Tempo + Grafana ⭐

### 19.5.1 为什么 OpenTelemetry（OTel）成为统一事实标准

在微服务架构里，一个请求穿过 `Gateway → 订单服务 → 库存服务 → MySQL`。过去往往需要同时在代码里集成 Prometheus SDK、Jaeger SDK 与 Fluentd 插件，既重复埋点又被厂商绑定。**OpenTelemetry（OTel，CNCF 毕业级热门标准）** 统一了 **Metrics + Logs + Traces** 的采集协议（OTLP）与上下文传播标准（W3C `traceparent` HTTP Header）：

```mermaid
flowchart TB
    subgraph APP["业务 Pod（统一 OTel SDK / 自动插桩）"]
        SVC1["order-api\n（导出 OTLP：Trace + Metric + Log）"]
        SVC2["stock-api\n（透传 W3C traceparent）"]
        SVC1 -->|"HTTP Header:\ntraceparent: 00-<traceID>-..."| SVC2
    end

    subgraph COL["OTel Collector（统一采集网关 / DaemonSet + Deployment）"]
        REC["Receivers\n（OTLP / filelog /\nkubeletstats / k8sobjects）"]
        PROC["Processors\n（batch / 脱敏 / k8sattributes\n/ 尾部采样 Tail Sampling）"]
        EXP["Exporters\n（路由分发至三大后端）"]
        REC --> PROC --> EXP
    end

    SVC1 & SVC2 -->|"OTLP gRPC :4317"| REC
    EXP -->|"Remote Write"| PROM["Prometheus / Mimir\n（Metrics 时序库）"]
    EXP -->|"OTLP / Push"| LOKI["Loki\n（Logs 低成本存储）"]
    EXP -->|"OTLP gRPC"| TEMPO["Grafana Tempo\n（Traces 分布式追踪）"]

    PROM & LOKI & TEMPO --> GRAF["Grafana 统一可观测性平台\n（Trace ↔ Log ↔ Metric 一键跳转）"]

    style APP fill:#E8F8E8,stroke:#5BA85B
    style COL fill:#FFF3E0,stroke:#E08A3C,stroke-width:2px
    style PROM fill:#E8F4FD,stroke:#4A90D9
    style LOKI fill:#E8F4FD,stroke:#4A90D9
    style TEMPO fill:#E0E7FF,stroke:#4F46E5
    style GRAF fill:#F5F5F5,stroke:#666666,stroke-width:2px
```

> 读图要点：**OTel Collector 是解耦核心**——应用代码只向 Collector 输出一种标准协议（OTLP），后续无论底层后端从 Jaeger 换成 Tempo，还是从 ES 换成 Loki，**业务代码零改动**。同时 Collector 的 **`k8sattributes` 处理器**会自动给遥测数据打上 `namespace`、`pod`、`node`、`deployment` 标签，**尾部采样**（Tail Sampling）则可做到“正常 200ms 请求只留 1%，所有报错或慢请求 100% 保留”。

### 19.5.2 OTel Collector 最小管道配置与 LGTM 关联闭环

理解 OTel Collector 只需要记住它的三段式 Pipeline 模型——**`receivers`（收）→ `processors`（洗/打标/采样）→ `exporters`（发）**：

```yaml
# OTel Collector 核心配置骨架（展示三信号统一路由）
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318
processors:
  batch: {}                     # 批量压缩发送，降低网络开销
  k8sattributes: {}             # 自动注入 namespace / pod / node / deployment 标签
  memory_limiter:
    limit_mib: 512
exporters:
  otlphttp/prometheus:
    endpoint: http://prometheus.monitoring.svc:9090/api/v1/otlp
  otlphttp/loki:
    endpoint: http://loki.monitoring.svc:3100/otlp
  otlp/tempo:
    endpoint: tempo.monitoring.svc:4317
service:
  pipelines:
    metrics: { receivers: [otlp], processors: [memory_limiter, k8sattributes, batch], exporters: [otlphttp/prometheus] }
    logs:    { receivers: [otlp], processors: [memory_limiter, k8sattributes, batch], exporters: [otlphttp/loki] }
    traces:  { receivers: [otlp], processors: [memory_limiter, k8sattributes, batch], exporters: [otlp/tempo] }
```

> **前沿演进：eBPF 零侵入可观测性**——对于无法修改源码或不想逐个接入 SDK 的老服务，生产已广泛引入 **eBPF 自动插桩**（如 **Cilium Hubble** 观测四层/七层网络流与 DNS 失败，**Grafana Beyla / OTel eBPF Instrumentation** 自动捕获 HTTP/gRPC RED 指标与基础 Trace）。它适合作为“快速铺底盲区消除”，深层业务 Span 仍推荐配合应用级 OTel SDK。

**LGTM + OTel 关联闭环体验**：

- **Metrics → Traces（Exemplars 范例）**：Prometheus 的直方图指标（如 P99 延迟尖峰）可附带一条样本 `trace_id`；值班工程师在 Grafana 延迟毛刺上轻轻一点，**直接跳转到引发尖峰的那条完整 Span 火焰图**。
- **Traces → Logs（Derived Fields）**：在 Tempo 查看慢 Span 时，一键按 `trace_id` 过滤 Loki 中同一请求的所有日志行。
- **Logs → Traces**：在 Loki 看到 `NullPointerException` 或超时日志时，通过日志字段里的 `trace_id` 反向还原整条跨服务调用链。

| 查询语言 | 对应后端 | 擅长场景 | 极简示例 |
|:---|:---|:---|:---|
| **PromQL** | Prometheus / Mimir | 趋势曲线、聚合统计、SLA/告警阈值 | `rate(http_requests_total{status=~"5.."}[5m])` |
| **LogQL** | Grafana Loki | 关键字过滤、JSON 字段提取、错误聚类 | `{namespace="prod"} \|= "timeout" \| json` |
| **TraceQL** | Grafana Tempo | 按服务、耗时或错误状态筛选跨链路火焰图 | `{status=error && duration>1s}` |

---

## 19.6 生产设计指南：RED / USE 黄金指标与告警收敛

### 19.6.1 面向不同对象的黄金指标方法论

监控最忌“把所有指标全堆到大盘上”。生产设计应遵循两套业界经典模型，按层级拆解：

| 方法论 | 适用层级 | 核心指标定义 | Kubernetes 典型映射 |
|:---|:---|:---|:---|
| **RED**（面向服务/请求） | 微服务、Gateway、API、前端 | **R**ate（请求速率/QPS）、**E**rrors（错误率）、**D**uration（延迟分布 P50/P95/P99） | `http_requests_total`、`http_request_duration_seconds_bucket`、Envoy Gateway 指标 |
| **USE**（面向资源/节点） | Node、CPU、内存、磁盘、网络、etcd | **U**tilization（利用率）、**S**aturation（饱和度/排队）、**E**rrors（硬件/系统错误） | CPU Throttling、磁盘 IO wait、内存 Working Set / Limit、网络丢包、etcd fsync 延迟 |

> **一句话记忆**：**对外看业务体验用 RED（客户感受到什么），对内看基础设施用 USE（机器是不是快撑爆了）**。

### 19.6.2 告警分级与防疲劳收敛设计

“每天收 200 条微信/钉钉告警”等于没有告警（工程师会直接免打扰）。生产 Alertmanager 必须落实四条收敛规则：

1. **分级路由（只把“可立即行动的症状”半夜叫人）**：
    - **P0 / Critical（电话/短信，立即醒来）**：直接面向用户的 SLO 违背（如核心支付 5xx 错误率 > 1% 持续 5m、多控制面集群 API 不可用、磁盘即将 100% 写满）。
    - **P1 / Warning（IM 群通知，工作时间处理）**：预测性/局部风险（如单节点 CPU 持续高水位、证书剩余 < 30 天、某非核心 Pod 重启次数增加）。
    - **Info / Ticket（自动建单或大盘巡检，不弹窗）**：容量趋势、低优先级配置漂移。
2. **防抖动延迟（`for:`）**：所有告警规则必须设置合理的 `for` 窗口（如 `for: 5m`），避免瞬时毛刺误报。
3. **Alertmanager 分组与抑制（`group_by` & `inhibit_rules`）**：
    - **分组**：按 `cluster`、`namespace`、`alertname` 聚合，节点宕机时合并为 **1 条消息**而不是 50 条 Pod 告警。
    - **抑制**：当触发 `NodeNotReady` 时，自动抑制该节点上所有衍生的 `PodPending` / `ContainerDown` 告警（只报根因，不报连带噪音）。
4. **基于症状而非原因（SLO Burn Rate）**：优先对“错误预算消耗速率”告警（例如 5 分钟内烧掉了本月 2% 的故障预算），而非仅盯着“单台机器 CPU > 85%”。

```yaml
# Alertmanager 典型防抖动告警规则示例（PrometheusRule）
groups:
  - name: core-service-alerts
    rules:
      - alert: OrderApiHighErrorRate
        expr: |
          (sum(rate(http_requests_total{app="order-api",status=~"5.."}[5m]))
          / sum(rate(http_requests_total{app="order-api"}[5m]))) > 0.01
        for: 5m                       # 持续 5 分钟才触发，防瞬时毛刺
        labels:
          severity: critical
        annotations:
          summary: "order-api 5xx 错误率超过 1%"
          runbook_url: "https://wiki.internal/runbooks/order-api-5xx"
```

> 🔧 **真实生产排障微案例：未配置抑制规则导致 300 条告警淹没真正根因**
> **现象**：某核心机房交换机闪断导致 `worker-04` 失联 3 分钟，值班群瞬间炸出 300+ 条告警（涵盖 `PodUnhealthy`、`EndpointDown`、`HighLatency`、`BackupFailed`），值班人员翻了 10 分钟群消息才发现真正原因只是 `worker-04` 节点失联。
> **根因**：Alertmanager 未配置 `group_by` 与 `inhibit_rules`；且所有 Pod 级告警均路由到了同一高优渠道，节点宕机的连带症状掩盖了基础设施根因。
> **修复**：增加 `inhibit_rules`（同 `node` 下触发 `NodeNotReady` 时抑制 `severity: warning` 级 Pod 告警），并将同 `alertname + cluster` 消息按 `group_wait: 30s` 打包推送，同时为每条告警强制附带 `runbook_url` 处置手册链接。


---

## 19.7 排障入口：四信号实战联动走查

以线上典型故障“**订单接口报 502 / 延迟暴增**”为例，提前预览第 20 章的证据链思维：

```text
故障现象：Prometheus 告警触发 OrderApiHighErrorRate（5xx > 1%）
   │
   ① 事件（Events）：kubectl get events -n prod --sort-by=.lastTimestamp
      → 发现某副本连续出现 Unhealthy（readiness 失败）→ BackOff / Killing
   │
   ② 日志（Logs）：kubectl logs <pod> -n prod --previous
      → 看到 OutOfMemoryError / "java.lang.OutOfMemoryError: Java heap space"
   │
   ③ 指标（Metrics）：kubectl top pod -n prod 或 Grafana Working Set 曲线
      → 确认内存贴近 limit（如 508Mi / 512Mi），且 OOMKilled 计数上升
   │
   ④ 追踪（Traces，若为超时慢请求）：Tempo 火焰图按 trace_id 查 Span
      → 发现耗时 95% 卡在下游 MySQL 锁等待 Span（而非 order-api 本身 CPU）
   │
   处置：先止损（回滚或调高内存/限流）→ 修复根因 → 复盘补监控与 runbook
```

---

## 19.8 实验演练指引

本章配套两组实验：

- **基础必做**：
    - [实验 07“自动扩缩与资源治理”](../manual/07-autoscaling-and-resources.md) Lab 1–2：安装 `metrics-server` 并验证 `kubectl top` 与 HPA 指标闭环（§19.2.1）
    - [实验 20“故障排查与可靠性演练”](../manual/20-troubleshooting.md) Lab 1：排查三板斧（`describe` 事件 / `logs --previous` / `events`）标准动作（§19.7）
- **可选·进阶**：
    - [实验 19“生产可观测性（可选·进阶）”](../manual/19-observability-optional.md)（3 个 Lab）：部署 `kube-prometheus-stack`（Prometheus + Grafana）→ 编写 `ServiceMonitor` 与执行 PromQL → 部署 DaemonSet 模式日志收集（§19.2.2–19.3.3）

---

## 本章小结

- **四大信号全景**：Metrics（趋势与告警）、Logs（应用报错细节）、Traces（微服务跨链路耗时）、Events（对象状态变更流水账）通过 `traceID` 与 Kubernetes 元数据标签形成互通证据网。
- **`metrics-server` vs Prometheus**：前者提供无历史的实时快照（服务 `kubectl top` 与 HPA），后者是生产监控中枢（时序历史、PromQL、Alertmanager 告警与 Grafana 大盘），生产中双轨并行。
- **日志铁律**：应用日志统一写 `stdout/stderr`（由运行时落盘 `/var/log/containers/`）；崩溃排查必用 `kubectl logs <pod> --previous`；集中采集默认选 **DaemonSet 模式**，存储端现代云原生优选低成本 **Loki**。
- **现代落地栈**：**OpenTelemetry Collector** 统一收口 OTLP 三信号与 `k8sattributes`，后端衔接 **Prometheus + Loki + Tempo + Grafana**（LGTM），实现无厂商绑定与一键关联下钻。
- **事件 vs 审计**：Event 是临时（约 1 小时 TTL）的对象状态流水账，Audit 是安全合规级 API Server 请求全记录。
- **黄金指标与告警收敛**：业务看 **RED**、设施看 **USE**；告警严格分级、配 `for:` 防抖、配 Alertmanager 分组与抑制，杜绝告警风暴。

**衔接下一章**：第 20 章将这四大信号融汇为 CKA 权重最高（30%）的**分层排障方法论、五大经典故障树、`kubectl debug` 实战与 SRE 可靠性工程**。

## 思考题

1. 可观测性四大信号各自回答什么问题？遇到“Pod 一直在重启”时，分别能从哪三个信号看到什么证据？

    > ✅ **查看参考答案**
    > 指标回答“现在与过去的用量/趋势如何”，日志回答“应用内部说了什么”，追踪回答“单次请求慢在哪一环”，事件回答“集群对象状态发生了什么变化”（§19.1）。针对“Pod 反复重启”：① 事件（`describe` / `get events`）可看到 `Unhealthy`、`Killing`、`BackOff` 等线索指明方向；② 日志（`kubectl logs <pod> --previous`）可看到崩溃前实例的报错堆栈或异常退出信息；③ 指标（`kubectl top pod` / Grafana Working Set）若贴近 `limits` 则直接佐证 OOMKilled 根因（§19.7）。


2. `metrics-server` 与 Prometheus 体系的定位边界是什么？生产环境装了 Prometheus 还需要 `metrics-server` 吗？

    > ✅ **查看参考答案**
    > **需要，两者互补**。`metrics-server` 实现 Core Metrics API（`metrics.k8s.io`），零配置、无历史、无告警，专为 `kubectl top` 和 HPA/VPA 提供低延迟实时快照；Prometheus 体系负责全量历史存储、PromQL 分析、Alertmanager 告警与 Grafana 大盘（§19.2.1）。生产标准通常是双轨并行（若要用 Prometheus 驱动 HPA，需额外引入 Prometheus Adapter）。


3. 为什么 Kubernetes 强烈要求应用把日志打到 `stdout/stderr` 而不是写本地文件？写文件会带来哪些运维隐患？

    > ✅ **查看参考答案**
    > 容器写 `stdout/stderr` 时，容器运行时（`containerd`）会自动接管落盘 `/var/log/containers/` 并按规则轮转，原生支持 `kubectl logs` 与节点级 DaemonSet 统一采集（§19.3.2）。若写本地普通文件，`kubectl logs` 看不到输出，应用必须自己负责日志切分与清理，稍有不慎便会打满节点磁盘引发 `DiskPressure` 节点驱逐。


4. 日志集中采集的 DaemonSet 模式与 Sidecar 模式各自如何取舍？默认选哪个？

    > ✅ **查看参考答案**
    > **默认选 DaemonSet 模式**：每节点仅部署 1 个采集器（如 OTel Collector / Alloy / Vector / Fluent Bit）读取 `/var/log/containers/`，零业务侵入、资源开销随节点数线性可控。Sidecar 模式（在每个 Pod 内多挂一个采集容器，优先用原生 Sidecar）仅用于**无法改造源码、必须将日志写入独立文件**的遗留应用，缺点是配置侵入性强、资源占用随 Pod 数量成倍增长（§19.3.3）。


5. Event 默认保留多久？为什么排障要“趁热看”？Event 与审计日志（Audit Log）的本质区别是什么？

    > ✅ **查看参考答案**
    > Event 存在 etcd 中，默认 TTL 仅约 **1 小时左右**即被自动回收，若不及时查看或未做事件持久化导出，事后复盘将失去“当时发生了什么”的第一手线索（§19.4.1）。两者区别：**Event 是“对象状态发生了什么变化”（如 `Scheduled`、`Unhealthy`、`BackOff`），面向排障**；**Audit Log 记录“谁在何时对 API Server 发起了什么请求、结果如何”，面向安全审计与合规取证**（默认关闭，需显式配置审计策略）（§19.4.2）。


6. 为什么说“严禁把 `user_id`、`request_id` 等高基数字段放进 Prometheus 指标标签”？这类数据应该放在哪？

    > ✅ **查看参考答案**
    > Prometheus 中每一个唯一的“指标名 + 标签键值对组合”都会在内存中创建一条独立时间序列；高基数标签（如数百万用户 ID、动态订单号）会导致序列数量指数级爆炸，迅速打爆 Prometheus 内存与磁盘并拖垮告警评估（§19.2.3）。高基数明细数据应写入 **Logs（Loki）或 Traces（Tempo）** 中按 `trace_id` 检索，Metrics 只保留有限枚举的低基数维度。


7. 什么是 RED 与 USE 方法论？设计 Alertmanager 告警时如何避免“告警风暴”？

    > ✅ **查看参考答案**
    > **RED** 面向业务与服务体验（Rate 请求速率、Errors 错误率、Duration 延迟分布），**USE** 面向底层基础设施资源（Utilization 利用率、Saturation 饱和度/排队、Errors 系统错误）（§19.6.1）。防告警风暴四大手段：① 严格分级路由（仅可立即行动的 P0/SLO 症状半夜弹窗）；② 合理设置 `for:` 防抖窗口；③ Alertmanager `group_by` 聚合推送；④ 配置 `inhibit_rules` 抑制（如 `NodeNotReady` 时屏蔽该节点下全部衍生 Pod 告警）（§19.6.2）。


> 🎯 **CKA 考点标注（域 5：故障排查 30% 数据底座）**
>
> - **必考命令**：`kubectl logs <pod> --previous`（以及 `-c <容器>`、`--tail`）、`kubectl top node / pod`、`kubectl get events -A --sort-by=.lastTimestamp`、`kubectl describe pod <pod>`（Events 段）
> - **必考机制**：`stdout/stderr` 标准日志路径、Event 临时性（1 小时 TTL）、`metrics-server` 与 `kubectl top` / HPA 依赖链路
> - **生产进阶（非 CKA 直接考题）**：OpenTelemetry Collector、Prometheus + `ServiceMonitor` + `PromQL`、Loki / Tempo / Grafana 关联与告警收敛


---

# 第 20 章 故障排查与可靠性工程

> **版本基线**：Kubernetes v1.38（GA） ｜ **认证标签**：Core · CKA · CKAD ｜ **建议学时**：6 学时（理论 2.5h + 实验 3.5h） ｜ **前置章节**：第 4 章 · 第 9 章 · 第 10 章 · 第 19 章 ｜ **配套实验**：实验 20 故障排查与可靠性演练（8 个 Lab） ｜ **CKA 考核域**：域 5 故障排查（30% · 最高权重）

> 本章是 **CKA 考试权重最高的域（域 5，占 30%）**，也是前 19 章所有机制在生产战场上的总汇合。前半篇建立“**5 层排障框架 Mermaid 决策树 + 五大经典故障树 + `kubectl debug` 临时容器实战 + 全量故障图谱**”，把“出事怎么快速定位”变为肌肉记忆；后半篇讲“**如何让故障少发生**”——滚动更新调优、**优雅终止全时序**、**PDB 数学计算**、**SRE SLO / Error Budget** 与一篇完整的**无指责故障复盘案例**。

## 学习目标

学完本章，你应该能够：

1. 画出 **5 层排障框架决策树**（节点 / Pod / 容器 / 网络 / 存储），说明每一层的判断依据与专属取证命令
2. 运用**证据链思维**（现象 → 事件 → 日志 → 指标 / 追踪 → 根因）与三条排障纪律快速止损定位
3. 独立走查 **5 大经典故障树**：`Pending`、`ImagePullBackOff`、`CrashLoopBackOff`（含退出码精确解读）、Service 不通 / 503、Node `NotReady`
4. 熟练选择 **`kubectl exec` vs `kubectl debug`（临时容器 / 副本调试 / 节点调试）**，在不依赖 SSH 的前提下安全排查精简镜像与宿主机问题
5. 掌握**可靠性三件套**：零中断滚动更新（`maxUnavailable: 0` + `readinessProbe`）、**优雅终止全时序**（消除 502 竞态）与 **PDB 数学计算规则**
6. 解释主动演练（混沌工程思想）的最小实践与 Node `NotReady` 默认驱逐窗口（300 秒）
7. 使用 **SLI / SLO / Error Budget** 量化可靠性，并按**无指责复盘**（Blameless Post-mortem）模板输出带 `5 Whys` 与闭环行动项的真实复盘报告

---

## 20.1 排障方法论：先有框架，再动手敲命令

### 20.1.1 5 层排障框架决策树

生产故障一定落在某个确定层次上。最忌讳“上来盲目 `logs` 或反复重启”，必须坚持**从外层往内层逐层排查**（节点都 `NotReady` 了，查 Pod 日志纯属浪费时间）：

```mermaid
flowchart TD
    start(["收到故障现象 / 告警"]) --> q1{"① 节点层\n所有 Node 均为 Ready？"}
    q1 -- "否（NotReady / Pressure）" --> a1["systemctl / journalctl -u kubelet\n检查 containerd / CNI / df -h / free -m"]
    q1 -- "是" --> q2{"② Pod 层\nPod 处于 Running？"}
    q2 -- "Pending" --> a2p["describe pod 看 Events\n查调度资源 / 亲和 / 污点 / PVC"]
    q2 -- "ImagePullBackOff" --> a2i["describe pod 看 ErrImagePull\n查镜像名 / 凭据 / 仓库网络"]
    q2 -- "CrashLoopBackOff" --> a2c["logs --previous + Last State 退出码\n查 1 / 127 / 137 / 143"]
    q2 -- "是（Running）" --> q3{"③ 容器层\nREADY 为 1/1 且业务无报错？"}
    q3 -- "否" --> a3["describe 查 Unhealthy 探针事件\nlogs / exec / kubectl debug 查应用"]
    q3 -- "是" --> q4{"④ 网络层\nService / DNS / 网关可达？"}
    q4 -- "否（502/503/超时）" --> a4["查 EndpointSlice → CoreDNS\n→ HTTPRoute / NetworkPolicy"]
    q4 -- "是" --> q5{"⑤ 存储层\nPVC Bound 且挂载无误？"}
    q5 -- "否" --> a5["describe pvc / pv / pod\n查容量 / 访问模式 / SC / FailedMount"]
    q5 -- "是" --> done(["进入应用内部性能 / Tracing 追踪\n或检查外部依赖 DB / Redis"])

    style start fill:#FFF3E0,stroke:#E08A3C
    style a1 fill:#FDECEA,stroke:#D94F4F
    style a2p fill:#E8F4FD,stroke:#4A90D9
    style a2i fill:#E8F4FD,stroke:#4A90D9
    style a2c fill:#E8F4FD,stroke:#4A90D9
    style a3 fill:#FFF3E0,stroke:#E08A3C
    style a4 fill:#E0E7FF,stroke:#4F46E5
    style a5 fill:#FDECEA,stroke:#D94F4F
    style done fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**每一层都有明确“出口条件”**——节点全 `Ready` 才进 Pod 层，Pod 全 `Running` 且 `READY` 才重点查网络与网关，不要跳层猜测。如果控制面本身连不上（`kubectl` 超时/拒连），则先查控制面静态 Pod（`crictl ps` / `/etc/kubernetes/manifests/`）与证书状态。

### 20.1.2 证据链思维（整合第 19 章可观测性信号）

```text
故障现象（用户报 502 / Prometheus 告警）
   │
   ① 事件（集群对象视角）：kubectl get events -n <ns> --sort-by=.lastTimestamp / describe
      → 先看“发生了什么”（FailedScheduling / Unhealthy / BackOff / Killing）
   │
   ② 日志（应用运行视角）：kubectl logs <pod> --previous（崩溃前） / 当前日志
      → 再看“应用说了什么”（堆栈报错 / 连接拒绝 / 配置缺失）
   │
   ③ 指标与追踪（资源与链路视角）：kubectl top / Grafana / Tempo
      → 最后“用数据佐证”（内存逼近 limit 证实 OOM / Span 锁定慢 DB）
   │
   定位根因 → 最小变更修复 → 验证恢复 → 复盘防再发
```

### 20.1.3 排障纪律（三条铁律）

1. **报错信息就是答案**：Kubernetes 绝大部分报错都直说了“差在哪里”——例如 `manifest not found` 直指镜像名或标签不存在、`exceeded quota` 直指命名空间配额耗尽、`Insufficient cpu/memory` 直指节点可分配资源不足。**完整读完报错再动手，别靠猜。**
2. **先恢复业务，再深挖根因**：线上严重故障第一优先级是止损（`kubectl rollout undo` 回滚、临时扩容、隔离故障节点），**让用户恢复可用后再保留现场查根因**。
3. **一次只改一个变量**：改完立即验证；若同时改了镜像、资源限制和探针阈值，即使恢复了也无法知道究竟是谁修好了问题，更无法防止复发。

---

## 20.2 五大经典故障树系统排查 ⭐

本节针对 CKA 与生产中最常遇到的 5 类核心故障，给出可按图索骥的系统排查表。

### 20.2.1 故障树一：Pod 卡在 `Pending`

**含义**：API Server 已接收 Pod 对象，但**调度器尚未把它绑定到节点**（或等待绑定动态卷）。

| 排查步骤 | 检查命令 / Events 关键词 | 常见根因 | 修复方向 |
|:---|:---|:---|:---|
| ① 查调度失败原因 | `kubectl describe pod <pod>` → `FailedScheduling` | 汇总全部排除节点原因，如 `0/3 nodes are available` | 逐字读出括号内的排除计数明细 |
| ② 资源不足 | `Insufficient cpu` / `Insufficient memory` | `requests` 写得过大，或节点已满载 | 下调过高的 `requests` / 清理冗余负载 / 扩容节点 |
| ③ 亲和 / 污点冲突 | `didn't match pod anti-affinity` / `untolerated taint` | `nodeSelector`、`required` 亲和、反亲和副本数超过节点数、节点污点无对应容忍 | 修正标签与约束、补充 `tolerations` 或改用 `preferred` |
| ④ 存储未绑定 | `pod has unbound immediate PersistentVolumeClaims` | 引用的 PVC 处于 `Pending` 或 `WaitForFirstConsumer` 未满足拓扑 | 跳转存储层排查 `kubectl describe pvc`（§20.2.6） |
| ⑤ 配额/准入阻拦 | ReplicaSet Events 报 `exceeded quota` / `Forbidden` | Pod 根本没被创建出来（卡在 RS 层） | `kubectl describe rs` + 查 `ResourceQuota` / `LimitRange` / PSA |

### 20.2.2 故障树二：`ImagePullBackOff` / `ErrImagePull`

**含义**：Pod 已成功调度到节点，但 `kubelet` 通知 `containerd` 拉取镜像失败并进入指数退避重试。

| Events 报错关键词 | 精准含义 | 修复方向 |
|:---|:---|:---|
| `manifest for ... not found` | 镜像名拼写错误，或该 `tag` 在仓库中根本不存在 | 核对镜像名、仓库路径与具体版本号 |
| `pull access denied` / `unauthorized` | 私有仓库缺少拉取凭据，或 Secret 过期/所在命名空间不对 | 创建 `dockerconfigjson` Secret 并在 Pod `imagePullSecrets` 引用 |
| `i/o timeout` / `TLS handshake timeout` | 节点无法连通镜像仓库（DNS/代理/防火墙/国内网络） | 在节点侧验证网络与仓库镜像源配置，必要时配置镜像仓库代理/内网 Registry |
| `no matching manifest for linux/arm64` | 镜像架构与目标节点 CPU 架构不匹配（amd64 vs arm64） | 构建多架构镜像或通过 `nodeAffinity` 限定节点架构 |

### 20.2.3 故障树三：`CrashLoopBackOff` 与容器退出码全解

**含义**：容器启动后不久即退出，`kubelet` 按 `restartPolicy` 不断拉起并指数退避等待（10s → 20s → 40s → … → 上限 300s）。**排障双板斧**：`kubectl logs <pod> --previous` + `kubectl describe pod <pod>` 查看 **`Last State` 的 `Reason` 与 `Exit Code`**。

| 退出码（Exit Code） | 信号 / 典型含义 | 高频根因 | 第一排查动作 |
|:---:|:---|:---|:---|
| **`0`** | 正常退出 | 一次性任务误配 `restartPolicy: Always`（Deployment 默认值），跑完即退被反复拉起 | 改用 `Job` / `CronJob`（`OnFailure` / `Never`） |
| **`1`** | 通用应用错误 | 应用启动异常（配置错、环境变量缺失、连不上 DB/Redis、端口被占） | **`kubectl logs <pod> --previous`** 看报错堆栈 |
| **`2`** | Shell 误用/语法错 | 启动脚本或命令参数写错 | 检查 `command` / `args` 与脚本语法 |
| **`126`** | 权限不足/不可执行 | 挂载的入口脚本没有 `+x` 执行权限，或格式为 Windows CRLF | 镜像构建加 `chmod +x` 并确保 LF 换行 |
| **`127`** | **命令不存在** | 精简镜像（如 `busybox`、`alpine`）里没有 `bash` 或拼错二进制名 | 检查镜像内容与 `command` 路径（改用 `/bin/sh`） |
| **`137`** | **`SIGKILL` 强杀**（128+9） | **`OOMKilled`（最常见：超内存 `limits`）**，或优雅终止超时被强杀 | `describe pod` 看 `OOMKilled`；调大内存 `limits` 或排查内存泄漏 |
| **`139`** | `SIGSEGV` 段错误（128+11） | C/C++/Go/本地库内存越界或镜像与宿主机内核/CPU 指令集不兼容 | 核对核心库版本与运行架构 |
| **`143`** | **`SIGTERM` 终止**（128+15） | 收到优雅终止信号（滚动更新、缩容、或 `livenessProbe` 失败触发重启） | 对照 Events 看是否为 `Killing` / `Unhealthy` 引发 |

> 🎯 **CKA 考点：看到 `CrashLoopBackOff` 记住“三看”**
> 一看 `kubectl logs <pod> --previous`（如果完全无输出，多半是刚启动就退出了或被 OOM 秒杀）；二看 `kubectl describe pod <pod>` 的 `Last State`（`Exit Code` 与 `Reason: OOMKilled`）；三看 `command` / `args` 与 ConfigMap/Secret 注入是否正确。


```mermaid
flowchart LR
    start(["Pod 处于\nCrashLoopBackOff"]) --> prev["① kubectl logs --previous\n读取崩溃前输出"]
    prev --> haslog{"有报错日志？"}
    haslog -- "有" --> appfix["按堆栈修复：配置缺失 /\nDB 连接拒绝 / 权限错误"]
    haslog -- "无 / 信息不足" --> desc["② describe pod\n查看 Last State"]
    desc --> code{"Exit Code？"}
    code -- "0" --> e0["误用 Always 重启策略\n改用 Job / CronJob"]
    code -- "126 / 127" --> e127["核对脚本 +x 权限\n与镜像内命令路径"]
    code -- "137 + OOMKilled" --> e137["调大内存 limits\n或排查内存泄漏"]
    code -- "143" --> e143["查 Events 是否为\nUnhealthy 探针重启"]

    style start fill:#FDECEA,stroke:#D94F4F
    style prev fill:#E8F4FD,stroke:#4A90D9
    style desc fill:#E8F4FD,stroke:#4A90D9
    style appfix fill:#E8F8E8,stroke:#5BA85B
    style e0 fill:#FFF3E0,stroke:#E08A3C
    style e127 fill:#FFF3E0,stroke:#E08A3C
    style e137 fill:#FDECEA,stroke:#D94F4F
    style e143 fill:#FFF3E0,stroke:#E08A3C
```

> 读图要点：**切忌一看到 `CrashLoopBackOff` 就盲目重启或删除 Pod**——退避重启不会自愈配置错误，必须通过 `--previous` 日志与 `Last State` 退出码一次抓准根因。

### 20.2.4 故障树四：Service 不通 / 502 / 503

访问 Service 或 Gateway API 入口出现超时、502 或 503 时，按以下 5 步**由内向外或由外向内二分排查**（结合第 9–10 章全链路）：

```mermaid
flowchart LR
    s0(["Service / Gateway\n返回 502 / 503 / 超时"]) --> s1{"① EndpointSlice\n有 Ready 后端 IP？"}
    s1 -- "空列表" --> f1["检查 Service selector\n与 Pod readinessProbe"]
    s1 -- "有 IP" --> s2{"② 直连 Pod IP:端口\n能否正常响应？"}
    s2 -- "不通" --> f2["查容器监听地址\n(0.0.0.0 vs 127.0.0.1)\n与 targetPort 映射"]
    s2 -- "通" --> s3{"③ ClusterIP 与 DNS\n解析/访问正常？"}
    s3 -- "不通" --> f3["查 CoreDNS / FQDN\n与 kube-proxy / CNI"]
    s3 -- "通" --> s4{"④ Gateway HTTPRoute\n状态全 True？"}
    s4 -- "否" --> f4["describe gateway/httproute\n查 TLS / ReferenceGrant"]
    s4 -- "是" --> f5["排查 NetworkPolicy\n入站/出站白名单与 DNS 53"]

    style s0 fill:#FDECEA,stroke:#D94F4F
    style f1 fill:#FFF3E0,stroke:#E08A3C
    style f2 fill:#FFF3E0,stroke:#E08A3C
    style f3 fill:#FFF3E0,stroke:#E08A3C
    style f4 fill:#E0E7FF,stroke:#4F46E5
    style f5 fill:#E0E7FF,stroke:#4F46E5
```

> 读图要点：**二分法最省时间**——只要直连 `<Pod IP>:<targetPort>` 返回 200，应用进程本身就已洗脱嫌疑，问题必然落在 Service / DNS / Gateway / NetworkPolicy 四个转发环节之一。

| 排查层级 | 验证命令 | 异常信号与典型根因 |
|:---|:---|:---|
| ① **后端 EndpointSlice** | `kubectl get endpointslice -l kubernetes.io/service-name=<svc>`（或 `kubectl get ep <svc>`） | **列表为空！** 90% 是 Service 的 **`selector` 标签拼错**（如大小写 `app=Web` vs `app=web`），或后端 Pod **`readinessProbe` 未通过**被摘除 |
| ② **端口映射一致性** | `kubectl describe svc <svc>` 对比 Pod `containerPort` | Service `targetPort` 写错（与容器实际监听端口不一致），或应用只监听了 `127.0.0.1` 而非 `0.0.0.0` |
| ③ **CoreDNS 解析** | `kubectl exec <test-pod> -- nslookup <svc>.<ns>.svc` | 解析失败：服务名/命名空间写错，或 `kube-system` 中 `coredns` 异常 / **Egress NetworkPolicy 漏放 53/UDP** |
| ④ **七层入口（Gateway API）** | `kubectl describe gateway` & `kubectl describe httproute` | 检查 `Accepted=True` 与 `ResolvedRefs=True`、TLS Secret 存在性、跨命名空间 `ReferenceGrant` 与路径重写规则 |
| ⑤ **网络策略与转发** | `kubectl get networkpolicy -n <ns>` / 节点 `kube-proxy` 日志 | 入站/出站白名单误拦（注意 `-` 引起的 AND vs OR 语义），或 CNI（`calico-node`）异常 |

### 20.2.5 故障树五：Node `NotReady`

`kubectl get nodes` 出现 `NotReady` 或 `Unknown` 时，先在控制面查看节点状况，再登录问题节点（或通过 `kubectl debug node/<name>`）逐项核查：

| 排查顺序 | 命令 | 典型根因与修复方向 |
|:---|:---|:---|
| ① 看节点 Conditions | `kubectl describe node <node>` | 关注 `Ready`、`MemoryPressure`、`DiskPressure`、`PIDPressure`、`NetworkUnavailable` 五大条件与 `Events` |
| ② 查 `kubelet` 服务 | `systemctl status kubelet` & `journalctl -u kubelet -n 100 --no-pager` | `kubelet` 停止/未开机自启、配置文件（`/var/lib/kubelet/config.yaml`）写错、证书过期或 `swap` 未关闭 |
| ③ 查容器运行时 | `systemctl status containerd` & `crictl ps` | `containerd` 挂死、Socket 路径错、或 **`SystemdCgroup` 与 `kubelet` 不一致** |
| ④ 查宿主机资源压力 | `df -h`、`df -i`、`free -m`、`uptime` | 根分区或 `/var/lib/containerd` 磁盘/inode 写满、严重内存耗尽或负载过高 |
| ⑤ 查 CNI 与网络连通 | `kubectl get pods -n kube-system -o wide`（看该节点上的 `calico-node`） | CNI 插件未就绪/崩了、节点防火墙误拦 `6443` / BGP `179` / VXLAN `8472` 端口 |

> **关键认知（`Unknown` vs `NotReady`）**：当节点 `kubelet` 停止上报心跳超过 `node-monitor-grace-period`（默认 40 秒）后，控制面会把节点标为 `NotReady`；**此时 Pod 不会立刻迁走，而是等待 `tolerationSeconds`（默认 300 秒 / 5 分钟）后才驱逐重建**，以防短时网络抖动引发大规模雪崩迁移。

> 🔧 **真实生产排障微案例：容器日志打满磁盘触发 `DiskPressure` 连环驱逐**
> **现象**：某个夜间批处理任务上线后，`worker-03` 上的 20 多个无关业务 Pod 突然成批变为 `Evicted`，新调度过来的 Pod 很快又被驱逐。
> **根因**：批处理程序把未轮转的 `DEBUG` 日志写进了 `emptyDir`（未使用 `sizeLimit`），节点根分区磁盘占用超过 85%，触发 `kubelet` 的 `nodefs.available<15%` 驱逐阈值，节点标出 `DiskPressure: True` 并按 QoS（先 `BestEffort`、再 `Burstable`）无差别驱逐 Pod 腾空间。
> **修复**：临时清理大文件与无用旧镜像（`crictl rmi --prune`）使节点解除 `DiskPressure`；根治措施为日志改写 `stdout/stderr`（由运行时自动轮转）、给 `emptyDir` 显式设 `sizeLimit`，并配置 Prometheus `node_filesystem_avail_bytes` 预测性告警（剩余 `< 20%` 预警）。


### 20.2.6 补充排查层：存储层 `Pending` 与 `FailedMount`

```bash
kubectl get pvc -n <ns>            # 查看 STATUS（Pending = 未绑定）
kubectl describe pvc <pvc> -n <ns> # 重点看 Events（no persistent volumes available）
kubectl get pv                     # 核对容量 / AccessMode / StorageClass / ReclaimPolicy
kubectl describe pod <pod> -n <ns> # 挂载阶段报错重点看 FailedMount / Multi-Attach error
```

- **PVC `Pending`**：无匹配 PV、容量不足、访问模式不一致、`storageClassName` 未对齐（第 11 章）。
- **`Multi-Attach error`**：RWO 云盘仍挂载在刚宕机的旧节点上，滚动更新或迁移时新节点抢挂失败（`Recreate` 策略或等待旧节点彻底释放挂载）。

### 20.2.7 控制面故障树（`kubectl` 完全连不上时怎么办）

CKA 域 5 经常出现“执行 `kubectl get nodes` 直接报 `connection refused` 或 `i/o timeout`”的极端故障。此时控制面 API Server 本身已下线，必须登录控制面节点，**绕开 `kubectl` 直接用 `crictl` 和静态 Pod 清单排查**：

| 故障症状 | 排查入口 | 高频根因与修复 |
|:---|:---|:---|
| `connection to server 6443 was refused` | `sudo crictl ps -a` + `sudo crictl logs <apiserver-cid>` | `/etc/kubernetes/manifests/kube-apiserver.yaml` 参数拼错、`--etcd-servers` 指向错、证书路径写错或已过期 |
| `etcd` 容器反复重启 | `sudo crictl logs <etcd-cid>` / `/var/log/pods/kube-system_etcd-*` | 数据目录权限异常、端口 `2379/2380` 冲突、磁盘空间打满（`NOSPACE`）或 `etcd.yaml` 挂载路径错 |
| Pod 永远 `Pending` 且 `describe` 无 `FailedScheduling` 事件 | `kubectl get pods -n kube-system` 看 `kube-scheduler` | 调度器静态 Pod 崩溃、镜像名写错或 `scheduler.conf` kubeconfig 损坏 |
| Deployment 改了 `replicas` 毫无反应 | `kubectl get pods -n kube-system` 看 `kube-controller-manager` | 控制器管理器静态 Pod 异常、Leader 选举卡死或 RBAC/证书失效 |

---

## 20.3 排障利器：`kubectl debug` 与 `crictl` 实战

### 20.3.1 为什么生产不应该动不动 SSH 进节点

现代生产容器越来越多采用 `distroless`、`scratch` 或精简 `alpine` 镜像——里面既没有 `curl`/`nslookup`，甚至连 `/bin/sh` 都没有；同时，出于安全合规，生产节点通常禁止向开发开放 SSH 登录权限。**`kubectl debug`**（基于临时容器 `ephemeralContainers`，v1.23+ GA）提供了三种零侵入、全可审计的官方排障路径：

```bash
# 路径 ①：临时容器（向运行中的 Pod 注入调试容器，共享网络与可选进程命名空间）
# --target 指定目标容器以共享其 PID 命名空间（可看到目标进程、/proc 与文件系统）
kubectl debug -it <pod> -n <ns> \
  --image=nicolaka/netshoot \
  --target=<app-container> -- sh
# 进入 netshoot 后可用：curl / nslookup / dig / tcpdump / ss / nc 等全套网络工具

# 路径 ②：副本调试（当原 Pod 处于 CrashLoop 进不去，或不想影响线上容器时）
# 复制一份 Pod 定义，替换为调试镜像或覆盖 command 启动排查
kubectl debug <pod> -n <ns> -it \
  --copy-to=debug-pod \
  --container=<app-container> \
  --image=busybox -- sh

# 路径 ③：节点调试（替代 SSH 登录节点，在节点上拉起挂载宿主机根文件系统 /host 的特权 Pod）
kubectl debug node/<node-name> -it --image=ubuntu
# 进入后执行 chroot /host 即可使用宿主机视角检查 systemd / journalctl / 磁盘
```

> **决策逻辑**：**容器自带工具 → `kubectl exec -it <pod> -- sh`（v1.38 必须使用 `--` 分隔命令）；精简镜像无工具 → `kubectl debug` 临时容器；容器反复崩溃进不去 → `--copy-to` 副本调试；要查宿主机 → `kubectl debug node/<name>`**。全程走 API Server 鉴权与审计，排障完毕记得清理 `--copy-to` 与 `node/` 生成的调试 Pod。

> **注意**：`kubectl debug` 注入的临时容器**无法在运行中被删除或重启**（会随原 Pod 销毁而一同清理），且不会影响原 Pod 的资源调度与健康检查；但若给线上核心 Pod 挂了 `netshoot` 做 `tcpdump`，抓完包记得及时退出进程以免占用过多网络与 CPU。

### 20.3.2 `crictl` 节点容器排障速查（替代旧 `docker` 命令）

Kubernetes v1.24+ 移除 dockershim 后，节点排查容器运行时一律使用 **`crictl`**（遵循 CRI 标准，直接连 `containerd.sock`）：

```bash
sudo crictl pods                          # 查看节点上全部 Pod 沙箱（含控制面静态 Pod）
sudo crictl ps -a                         # 查看运行中与已退出的全部容器（含崩溃实例）
sudo crictl logs --tail=50 <container-id> # 不依赖 API Server，直接读容器日志
sudo crictl inspect <container-id>        # 查看底层 ExitCode、挂载点、环境变量
sudo crictl images                        # 查看节点本地缓存镜像（配合 rmi --prune 清理）
```

> **记住边界**：`crictl` 仅是节点级**只读排障与镜像维护工具**，不要在生产上用它手动启停容器或绕过 `kubelet` 管理生命周期；一旦 API Server 恢复，立即回到 `kubectl` 统一操作。

---

## 20.4 全量故障图谱与快速分诊

### 20.4.1 故障图谱速查表

考试或值班遇到报错时，按这张表快速映射“**现象 → 第一条命令 → 常见根因 → 修复动作**”：

| 故障现象 | 第一条检查命令 | 最常见根因 | 修复方向 |
|:---|:---|:---|:---|
| 节点 `NotReady` | `journalctl -u kubelet -n 50` | `kubelet` 挂 / 磁盘满 / CNI 异常 / 证书过期 | 修 `kubelet` / 清磁盘 / 查 `calico-node` |
| Pod `Pending` | `kubectl describe pod` | 资源不足 / 亲和冲突 / 污点不容忍 / PVC 未绑 | 调 `requests` / 改约束 / 补容忍 |
| `ImagePullBackOff` | `kubectl describe pod` | 镜像名/tag 错 / 私有仓缺凭据 / 网络超时 | 改镜像 / 配 `imagePullSecrets` |
| `CrashLoopBackOff` | `kubectl logs --previous` | 启动报错 / 缺环境变量 / 命令不存在（127） | 修 `command` / 配置 / 依赖 |
| 退出码 `137` | `describe pod` + `kubectl top` | 超内存 `limits` 被 `OOMKilled` | 调大内存 `limits` / 查泄漏 |
| Service 502 / 503 | `kubectl get endpointslice` | `selector` 标签错 / `readiness` 失败 | 修标签 / 修应用就绪探针 |
| DNS 解析失败 | `nslookup <svc>.<ns>.svc` | 跨命名空间未写全 / CoreDNS 挂 / Egress 拦 53 | 补全 FQDN / 放行 `53/UDP` |
| Gateway 404 / 503 | `describe gateway,httproute` | `Accepted`/`ResolvedRefs` 为 False / 路由不匹配 | 核对 `parentRefs` / `backendRefs` / TLS |
| PVC `Pending` | `kubectl describe pvc` | 无匹配 PV / 访问模式或 SC 不一致 | 补 PV / 改 `storageClassName` |
| `FailedMount` | `kubectl describe pod` | 存储节点故障 / 权限 / `Multi-Attach` 冲突 | 查 CSI 插件与挂载冲突 |
| 探针 `Unhealthy` | `kubectl describe pod` | 探针路径/端口错或启动慢于阈值 | 调阈值 / 加 `startupProbe` |
| `exceeded quota` | `kubectl get resourcequota` | 命名空间总量配额耗尽 | 清理冗余对象 / 申请扩容配额 |
| `Forbidden` | `kubectl auth can-i ... --as=` | RBAC 缺绑定 / `apiGroups` 误写 `"core"` | 补 Binding / 修正 `rules` |
| `drain` 卡住 | `kubectl get pdb -A` | `local storage` / PDB 为 0 / 孤儿 Pod | 确认后果后用对应开关或修 PDB |

### 20.4.2 高压 10 分钟快速分诊清单（Triage Checklist）

无论 CKA 考场计时器跳动还是深夜 P0 群响个不停，按以下节奏快速收敛范围：

| 时间窗口 | 核心动作 | 目标产出 |
|:---:|:---|:---|
| **0–1 min** | `kubectl config current-context` 确认集群；`kubectl get nodes` 看健康 | 排除“敲错集群”与节点/控制面整体失联 |
| **1–3 min** | `kubectl get pods -A --field-selector=status.phase!=Running,status.phase!=Succeeded` | 一秒筛出全集群异常 Pod 与所在命名空间 |
| **3–6 min** | `kubectl get events -n <ns> --field-selector type=Warning --sort-by=.lastTimestamp` + `describe` | 从最新 Warning 事件锁定精准报错关键词 |
| **6–8 min** | `kubectl logs --previous` / `get endpointslice` / `crictl logs`（视层而定） | 拿到直接根因证据（禁止靠猜改配置） |
| **8–10 min** | **一次只改一个变量**修复并端到端验证（`curl` / `READY 1/1` / 告警恢复） | 确认恢复闭环并记录复盘要点 |

常用高效排障组合命令（考场与值班即拷即用）：

```bash
# 1. 只列出当前所有非 Running/Succeeded 的异常 Pod（跨全命名空间）
kubectl get pods -A --field-selector=status.phase!=Running,status.phase!=Succeeded

# 2. 按重启次数排序，迅速发现隐蔽的“高频抖动容器”
kubectl get pods -A --sort-by='.status.containerStatuses[0].restartCount'

# 3. 检查哪些 Service 的后端节点为空（排查 502/503 全量扫描）
kubectl get endpointslice -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,ADDRS:.endpoints[*].addresses

# 4. 实时跟踪某命名空间近期全部变更与告警事件
kubectl get events -n <ns> -w --sort-by=.lastTimestamp

# 5. 快速核对某个 Pod 实际被注入的环境变量与挂载（排查配置错漏）
kubectl exec <pod> -n <ns> -- env | sort
```

> 💡 **核心认知：排障速度来自“少猜多证”**
> 新手排障往往花 80% 时间在“我觉得可能是某处错了，改一下试试”；资深 SRE 把 80% 时间花在“**用最精准的一条命令证伪 90% 的可能**”，找到唯一证据后再做一次最小修复。


---

## 20.5 可靠性工程：让故障少发生

排障解决“出事怎么救”，可靠性工程解决“**怎么尽量不出事、出事也不影响用户**”。核心依靠三件套与主动演练：

### 20.5.1 发布可靠性：零中断滚动更新调优

```yaml
spec:
  replicas: 4
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0   # 任何时刻可用副本不少于期望值（4 个）
      maxSurge: 1         # 最多先额外拉起 1 个新副本（短暂变为 5 个）
```

**两个硬前提**：① 集群节点必须有能容纳 `maxSurge` 的额外空闲资源；② Pod **必须配置真实的 `readinessProbe`**——没有就绪探针，滚动更新就是“盲更新”，新容器刚启动还没连上数据库就接管流量并被误判为就绪，随后停掉旧副本，照样导致中断。

### 20.5.2 下线可靠性：优雅终止全时序（消除 502 竞态）

很多团队配了 `maxUnavailable: 0` 和 `readinessProbe`，**每次发版依然偶发少量 502**——根因就在 Kubernetes 摘流量与发 `SIGTERM` 是**异步并行**的：

```mermaid
sequenceDiagram
    participant API as API Server
    participant EPS as EndpointSlice / kube-proxy
    participant KL as 目标节点 kubelet
    participant APP as 业务容器进程

    API->>API: Pod 标记 Terminating（开始倒计时 gracePeriod，默认 30s）
    par 并行分支 A：控制面摘流量
        API->>EPS: 移除该 Pod IP（异步 Watch 传播）
        EPS->>EPS: 各节点更新内核规则 / Gateway 刷新后端
        Note over EPS: 通常耗时 1–5 秒（竞态窗口！）
    and 并行分支 B：节点侧停容器
        API->>KL: 通知终止 Pod
        KL->>APP: ① 执行 preStop 钩子（如 sleep 5）
        Note over APP: 阻塞等待 A 分支摘完流量<br/>新请求不再打进来
        KL->>APP: ② 发送 SIGTERM 信号
        APP->>APP: 停止接收新连接，处理完在途请求并关资源
        APP-->>KL: 正常退出（Exit Code 0/143）
    end
    Note over KL,APP: 若 gracePeriod 到期仍未退出，kubelet 发送 SIGKILL（Exit Code 137）
```

> 读图要点：**`preStop: sleep 5` 不是玄学，而是用阻塞时间盖住“分支 A 摘除规则同步延迟”**！同时请记住：`preStop` 的耗时是**计入** `terminationGracePeriodSeconds` 总预算里的——如果 `preStop` 睡 10 秒、应用排空在途请求需要 35 秒，就必须把 `terminationGracePeriodSeconds` 调大到至少 `60` 秒（`10 + 35 + 15` 缓冲），否则会被 `SIGKILL` 强杀。

### 20.5.3 驱逐可靠性：PDB 数学计算与边界

`PodDisruptionBudget`（PDB）通过 `minAvailable` 或 `maxUnavailable` 限制**自愿中断**（Voluntary Disruptions，如 `drain` / 节点升级 / 弹性缩容）期间同时不可用的副本上限。核心计算公式：

```text
ALLOWED DISRUPTIONS = 当前健康可用副本数（currentHealthy） - 期望最少可用副本数（desiredHealthy）
```

**百分比取整规则**（易错考点）：

- `minAvailable` 使用百分比时：**向上取整**（更保守，确保“至少这么多”）。
- `maxUnavailable` 使用百分比时：**向上取整**（允许至少多下线 1 个以防死锁；但注意**必须核对实际 `kubectl get pdb` 输出**）。

| 场景（目标 `replicas`） | PDB 配置 | `desiredHealthy` 计算 | 若当前 100% 健康，`ALLOWED DISRUPTIONS` | 风险评估 |
|:---|:---|:---|---:|:---|
| `replicas: 1` | `minAvailable: 1` | `1` | **`0`** | **危险！永久锁死 `drain`** |
| `replicas: 3` | `minAvailable: 2` | `2` | **`1`** | 合理：允许逐台迁移 |
| `replicas: 4` | `minAvailable: 70%` | `ceil(4 × 0.7) = 3` | **`1`** | 合理：至少保 3 个健康 |
| `replicas: 4` | `maxUnavailable: 1` | `4 - 1 = 3` | **`1`** | 推荐：语义直观不易出错 |
| `replicas: 5` | `maxUnavailable: 25%` | `5 - ceil(5 × 0.25) = 3` | **`2`** | 允许同时驱逐 2 个 |

> **关键边界**：**PDB 只管“自愿中断”（Eviction API），完全管不了“非自愿中断”（物理断电、内核崩溃、OOMKilled）**。应对非自愿中断靠的是多副本 + `topologySpreadConstraints` 跨 AZ 打散 + 控制器自愈。

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: order-api-pdb
  namespace: prod
spec:
  maxUnavailable: 1        # 推荐：任何自愿驱逐时刻最多允许 1 个副本不可用
  selector:
    matchLabels:
      app: order-api
```

```bash
# 查看 PDB 实时允许驱逐数量（维护窗口前必查）
kubectl get pdb -n prod
# NAME            MIN AVAILABLE   MAX UNAVAILABLE   ALLOWED DISRUPTIONS   AGE
# order-api-pdb   N/A             1                 1                     12d
```

### 20.5.4 主动演练（混沌工程思想）

“**故障早晚会来，不如在白天有人值班时受控地让它来一次**”。最小主动演练清单：

1. **杀 Pod 演练**：`kubectl delete pod <pod>` 并观察 `kubectl get pods -w` 验证 ReplicaSet 自动重建、业务无感。
2. **模拟节点失联演练**（[实验 20 Lab 7](../manual/20-troubleshooting.md)）：停止某台 Worker 的 `kubelet` → 观察 40s 后标 `NotReady`、**等待 300s 驱逐容忍期后** Pod 在健康节点重建。
3. **探针失效演练**（[实验 20 Lab 8](../manual/20-troubleshooting.md)）：人为破坏某副本的 `readinessProbe` 路径 → 验证其被立即移出 `EndpointSlice` 且用户流量 0 报错。

---

## 20.6 SRE 运营规范：SLO / Error Budget 与真实故障复盘

个人英雄主义救火不可持续；**SLO（服务级别目标）、Error Budget（错误预算）与 Blameless Post-mortem（无指责复盘）** 把可靠性沉淀为组织能力（配合第 18 章 §18.6 运维日历落地）。

### 20.6.1 SLI → SLO → SLA 与月度错误预算对照表

- **SLI（指标）**：可量化的服务体验事实，如“HTTP 非 5xx 成功请求占比”“P99 响应延迟”。
- **SLO（内部目标）**：团队承诺维持的可靠性水位，如“核心订单 API 月度可用性 ≥ 99.95%”。
- **SLA（对外契约）**：写入商务合同、违约需赔付的底线（通常比 SLO 宽松一个台阶，留出缓冲）。
- **Error Budget（错误预算 = `100% - SLO`）**：用来调和“**发布新功能速度**”与“**系统稳定性**”的硬约束。预算充足时可大胆发布与做混沌演练；**预算耗尽时暂停非紧急功能上线，全员聚焦稳定性修复**。

| SLO 可用性目标 | 每年允许不可用时长 | 每月（30 天）允许不可用时长 | 典型业务等级 |
|:---|---:|---:|:---|
| **99%（2 个 9）** | `87.6 小时` | `7.2 小时` | 内部测试 / 非关键后台报表 |
| **99.9%（3 个 9）** | `8.76 小时` | `43.2 分钟` | 企业内部核心工具 / 中台服务 |
| **99.95%** | `4.38 小时` | `21.6 分钟` | 电商主站 / 常见核心微服务 |
| **99.99%（4 个 9）** | `52.6 分钟` | `4.3 分钟` | 金融支付 / 关键基础设施底座 |

> **Google SRE 推荐：基于错误预算消耗速率（Burn Rate）的多窗口告警**——相比死板的“错误率 > 1%”，按消耗速率分级更能精准降噪：
>
> - **1 小时内烧掉月度预算的 2%（`14.4×` 消耗速率）且近 5 分钟仍持续**：**P0 电话立即唤醒**（严重故障，数天内就会耗尽全年预算）。
> - **6 小时内烧掉月度预算的 5%（`6×` 消耗速率）且近 30 分钟仍持续**：**P0 告警**（持续慢性失血）。
> - **3 天内烧掉月度预算的 10%（`1×` 消耗速率）**：**P1 工单通知**（工作时间排查优化，半夜不吵醒值班员）。

### 20.6.2 真实生产故障复盘案例（无指责模板示范）

> 🔧 **真实生产故障复盘案例：发版期间 order-api 连续 14 分钟高比例 502 与级联 OOM**
> **① 事件概要**：2026-11-18 14:12–14:26（共 **14 分钟**），`prod` 命名空间核心 `order-api`（原 6 副本）在日常发版期间出现 502 错误率飙升至 **18.4%**，影响下单请求约 2,400 笔；消耗当月 Error Budget（21.6 分钟）的 **65%**。
>
> **② 精确时间线（UTC+8）**：
>
> - `14:12`：CI/CD 执行 `helm upgrade` 发布 `order-api:v2.8.0`，新镜像启动预热变慢（需 28s）。
> - `14:13`：滚动更新启动，新 Pod 因缺少 `preStop` 且旧 Pod 被快速终止，Gateway 仍向旧 Pod IP 转发产生首批 502。
> - `14:15`：新版本中引入的本地缓存未设上限，高峰流量下 2 个新副本内存突破 `1Gi` 触发 `OOMKilled`（退出码 `137`），陷入 `CrashLoopBackOff`。
> - `14:17`：Prometheus 触发 P0 告警；值班 SRE 按“**先恢复再排查**”铁律立即执行 `kubectl rollout undo deployment/order-api -n prod` 回滚至 `v2.7.9`。
> - `14:26`：全部 6 个旧版副本就绪并扛稳流量，5xx 错误率归零，故障恢复。
>
> **③ 根因分析（5 Whys）**：
>
> 1. **为什么发版即出现 502？** → 旧 Pod 收到 `SIGTERM` 后立刻停服务，但 Gateway/内核规则摘除尚未完成（竞态窗口）；且新 Pod 缺 `startupProbe`。
> 2. **为什么紧接着大规模雪崩？** → `v2.8.0` 2 个新副本发生 `OOMKilled` 退出，剩余副本瞬间承载翻倍流量进一步加剧抖动。
> 3. **为什么新版本 OOM 没在上线前发现？** → Staging 环境压测流量仅为生产的 1/10，未触发本地缓存膨胀。
> 4. **为什么故障持续了 14 分钟？** → 自动发布流水线未开启金丝雀灰度（仅 100% 滚动推进）与自动错误率回滚。
> 5. **系统性缺口是什么？** → 缺少统一上线基线校验（未强制检查 `preStop` / `startupProbe` / 金丝雀门禁）。
>
> **④ 闭环改进措施（Blameless，对事不对人）**：
>
> - **补齐优雅终止基线**（Owner：平台组 / Deadline：11-25）：所有核心 Deployment 模板增加 `preStop: sleep 5`、`terminationGracePeriodSeconds: 60` 与 `startupProbe`，并纳入 CI 准入策略检查（`ValidatingAdmissionPolicy`）。
> - **修复缓存并补压测**（Owner：订单研发 / Deadline：11-28）：为本地缓存设置最大条数与 TTL 淘汰；Staging 按生产 1.2× 峰值流量跑通回归压测。
> - **引入渐进式发布**（Owner：SRE / Deadline：12-10）：基于 Envoy Gateway `HTTPRoute` 权重分流接入 5% → 25% → 100% 金丝雀发布，错误率 > 1% 自动回滚。


> **复盘文化**：**72 小时内完成初稿、对事不对人（Blameless）、每条改进措施必须有唯一 Owner 与 Deadline 并进入排期跟踪**——只有系统防呆机制落地，同类事故才不会第二次发生。

---

## 20.7 实验演练指引

本章配套 [实验 20“故障排查与可靠性演练”](../manual/20-troubleshooting.md)（共 8 个 Lab，覆盖 CKA 域 5 全部核心动作）：

- **Lab 1–4（必做 · 排障实战）**：排查三板斧（`describe` / `logs` / `events`）→ `CrashLoopBackOff` 与退出码定位 → 节点 `NotReady`（`kubelet`）→ Service/DNS 排查（`selector` 与 `Endpoints`）
- **Lab 5（必做 · 可靠性三件套）**：零中断滚动更新（0/1）、`preStop` 优雅下线与 PDB 保护演练
- **Lab 6–8（推荐 · 进阶演练）**：`kubectl debug` 临时容器（`netshoot`）→ 停节点主动演练（观察 300s 驱逐窗口）→ 探针失败动态摘除观察

> 备考建议：域 5 占 CKA **30%** 权重！请把实验 20 的前 5 个必做 Lab 和 Lab 6 亲手敲到不看提示就能一次定位完成，并把 §20.4 全量故障图谱作为考前速查表。

---

## 本章小结

- **5 层排障框架**：控制面/节点 → Pod → 容器 → 网络 → 存储，严格由外向内定位；坚持**证据链顺序**（事件 → 日志 → 指标/追踪）与**三条纪律**（报错即答案、先恢复再排查、一次只改一个）。
- **五大经典故障树**：熟记 `Pending`（调度条件/资源/PVC）、`ImagePullBackOff`（镜像名/凭据/网络）、`CrashLoopBackOff`（退出码 `0/1/127/137/143`）、Service 不通（`EndpointSlice`/DNS/`HTTPRoute`/NP）与 Node `NotReady`（`kubelet`/`containerd`/资源/CNI）的精准排查动作。
- **`kubectl debug` 官方路径**：无工具镜像用临时容器，崩到进不去用 `--copy-to`，宿主机排查优先用 `kubectl debug node/<name>` 替代随意 SSH。
- **可靠性三件套**：`maxUnavailable: 0` + `maxSurge: 1` + `readinessProbe` 保障发布零中断；`preStop` + `terminationGracePeriodSeconds` 消除摘流量竞态 502；PDB 保护自愿中断（注意避开单副本 `minAvailable: 1` 死锁）。
- **SRE 制度化**：用 SLI / SLO / Error Budget 量化可靠性，用 **Blameless Post-mortem**（时间线 + `5 Whys` + 带 Owner/Deadline 改进项）推动系统持续进化。

**衔接下一章**：第 21 章学习应用打包交付（**Helm v4 与 Kustomize**），第 22 章学习平台扩展（**CRD / Operator**）与 **GitOps** 持续交付，第 23 章将全书机制串联为安全合规的企业级应用发布综合实战。

## 思考题

1. 用户反馈某服务返回 “503 Service Unavailable”，请按 5 层排障框架写出你的完整排查顺序。

    > ✅ **查看参考答案**
    > 严格从外层往内层二分排查（§20.1.1、§20.2.4）：① 先确认承载该应用的 **Node 层**全为 `Ready`；② **Pod 层**：`kubectl get pods -o wide` 确认副本处于 `Running` 且 `READY` 为 `1/1`（503 极常见于 `readinessProbe` 失败被摘除）；③ **网络层**：查 `kubectl get endpointslice -l kubernetes.io/service-name=<svc>` 看后端是否为空（为空优先核对 `selector` 标签拼写与探针状态），再验证 Service `targetPort`、CoreDNS `nslookup`、Gateway `HTTPRoute`（`Accepted`/`ResolvedRefs`）与 NetworkPolicy；④ **容器层**：查看 `kubectl logs` 与 `describe` 核对应用报错，始终遵守“一次只改一个变量”。


2. `kubectl logs <pod>` 和 `kubectl logs <pod> --previous` 的核心区别是什么？什么场景必须加 `--previous`？

    > ✅ **查看参考答案**
    > `kubectl logs <pod>` 只读取**当前正在运行（或最近一次）容器实例**的标准输出；`kubectl logs <pod> --previous`（`-p`）读取**上一个已退出/崩溃容器实例**的日志（§19.3.1、§20.2.3）。在 `CrashLoopBackOff` 场景下，容器反复崩溃重启、当前实例往往刚启动或空输出，**必须加 `--previous` 才能看到导致上次崩溃的真实报错堆栈**。


3. `CrashLoopBackOff` 中退出码 `137` 和 `143` 分别意味着什么？应该怎么进一步确认？

    > ✅ **查看参考答案**
    > `137` = `128 + 9`（`SIGKILL`），通常是**内存超限触发 `OOMKilled`** 或优雅终止超时被强杀；`143` = `128 + 15`（`SIGTERM`），表示容器收到了优雅终止信号（可能是正常滚动更新/缩容，也可能是 `livenessProbe` 失败触发重启）（§20.2.3）。确认方式：`kubectl describe pod <pod>` 查看 `Last State.Terminated.Reason` 是否为 `OOMKilled` 以及 `Events` 段是否有 `Killing` / `Unhealthy`；同时结合 `kubectl top pod` 或 Grafana Working Set 曲线确认内存是否贴近 `limits`。


4. “报错信息就是答案”——请举出 3 个 Kubernetes 经典报错，说明它们各自直接指出了什么问题。

    > ✅ **查看参考答案**
    > ① `manifest not found`（`ImagePullBackOff` Events）：镜像名称或标签拼错，或仓库中确实没有该镜像；② `no persistent volumes available` / `unbound immediate PersistentVolumeClaims`：没有满足容量、访问模式或 `storageClassName` 的 PV；③ `exceeded quota`：命名空间 `ResourceQuota` 资源配额耗尽（§20.1.3、§20.4）。同理，`Insufficient cpu/memory` 直指节点可分配资源不足，`Forbidden` 直指 RBAC 授权缺失。


5. 滚动更新要做到真正“零中断”，除了 `maxUnavailable: 0` 和 `maxSurge: 1`，还需要配合哪些关键配置？

    > ✅ **查看参考答案**
    > ① 新 Pod 必须配置真实的 **`readinessProbe`**（否则是“盲更新”，新 Pod 未就绪就停旧 Pod 仍会中断）；② 配置 **`preStop` 钩子（如 `sleep 5`）与足够的 `terminationGracePeriodSeconds`**，覆盖“摘流量同步延迟”消除下线 502 竞态（§20.5.1–20.5.2）；③ 节点集群须预留容纳 `maxSurge` 副本的空闲算力。


6. 为什么说“PDB 只管自愿中断”？物理节点突然断电宕机时，谁在保护业务？

    > ✅ **查看参考答案**
    > PDB 仅在管理员或自动化工具调用 **Eviction API**（如 `kubectl drain`、集群升级、节点缩容等**自愿中断**）时介入校验 `ALLOWED DISRUPTIONS`（§20.5.3）。节点物理宕机、内核崩溃、OOM 属于**非自愿中断**，不经过 Eviction API，PDB 无法阻止。此时保护业务的是**多副本 + 跨节点/跨 AZ 拓扑分散 + 控制器自愈重建**（节点 `NotReady` 超过默认 300s 容忍期后控制面驱逐并在健康节点重建 Pod）。


7. 精简镜像（无 `curl`/`nslookup`/`sh`）在集群内出现网络不通，在不 SSH 登录节点的前提下应该如何排查？

    > ✅ **查看参考答案**
    > 使用 **`kubectl debug`**：① 优先向目标运行中 Pod 注入带全套工具的**临时容器**（`kubectl debug -it <pod> --image=nicolaka/netshoot --target=<容器名> -- sh`），共享网络与进程命名空间直接抓包测试；② 若原 Pod 崩溃进不去或担心影响线上，加 `--copy-to` 拉起调试副本；③ 若确需检查宿主机状态，使用 `kubectl debug node/<name> -it --image=ubuntu` 替代 SSH（§20.3.1）。


> 🎯 **CKA 考点标注（域 5：故障排查 · 权重 30%，CKA 第一重）**
>
> - **必考命令**：`kubectl describe pod/node/svc/pvc`（精读 Events 段）、`kubectl logs <pod> --previous`、`kubectl get endpointslice` / `kubectl get ep`、`kubectl debug`、`journalctl -u kubelet -n 50`
> - **必考场景**：`CrashLoopBackOff`（退出码 `0 / 1 / 127 / 137 / 143`）、`ImagePullBackOff`、Node `NotReady`（`kubelet` / `containerd` / 磁盘 / CNI）、Service/DNS 不通、PVC `Pending`/`FailedMount`、`Forbidden`（RBAC）、`exceeded quota`
> - **必考机制**：探针失败摘除与重启、优雅终止（`preStop` + `terminationGracePeriodSeconds`）、PDB 计算、零中断滚动更新
> - **备考策略**：域 5 占总分 **30%**，务必亲手通刷 [实验 20](../manual/20-troubleshooting.md) 的 Lab 1–6，考前复看 §20.4 全量故障图谱


---

# 第 21 章 Helm v4 与 Kustomize（应用打包与交付）

> **版本基线**：Kubernetes v1.38 · Helm v4.3.x ｜ **认证标签**：Core · CKA · CKAD ｜ **建议学时**：4 学时（理论 2h + 实验 2h） ｜ **前置章节**：第 20 章 故障排查与可靠性工程 ｜ **配套实验**：实验 21 Helm v4 与 Kustomize ｜ **考核域覆盖**：CKA 域 1 / CKAD 域 2（应用部署与交付）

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

> 💡 **核心认知（先分场景，再选工具）**
> **打包分发应用 / 安装第三方开源组件 → Helm**；**内部业务项目多环境差异化定制 → Kustomize**；**既想复用第三方 Chart、又想打私有安全补丁 → Helm + Kustomize 组合**；**生产级自动同步与防漂移 → 上层统一交由 [第 22 章](ch22-crd-operator-and-gitops.md) 的 GitOps（Argo CD / Flux）驱动**。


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

> 🎯 **区分 `version` 与 `appVersion`**
> 在 `Chart.yaml` 中，**`version`** 是 Chart 包自身的语义化版本号（如 `1.4.0`，改模板或默认 values 就要递增）；**`appVersion`** 是其内部部署的业务应用版本（如 `2.8.1`，仅作人类可读标识）。`helm push` 与 `--version` 指定的都是 Chart 的 `version`。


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

> ⚠️ **生产避坑：数字型 Tag 务必用 `--set-string`！**
> 使用 `--set image.tag=1.20` 或 `--set image.tag=20260101` 时，Helm 解析器可能把它们误判为浮点数 `1.2` 或科学计数法 `2.0260101e+07`，导致 `ImagePullBackOff`！传递镜像 Tag 或纯数字字符串时，请始终使用 **`--set-string`** 或写入 `values-*.yaml` 并加引号（如 `tag: "1.20"`）。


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

> ⚠️ **生产避坑：Helm v3 EOL 时间表（2027 年 2 月 10 日）**
>
> - **2026 年 9 月 9 日**：Helm v3 最后一个功能/客户端库小版本发布，此后不再接收常规 Bug 修复与新 K8s API 适配。
> - **2027 年 2 月 10 日**：**Helm v3 彻底停止安全补丁更新（EOL）**。所有生产 CI/CD 流水线、Argo CD / Flux 及运维工作站应在截止日前完成向 Helm v4 的迁移。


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

> 🎯 **神技：`configMapGenerator` / `secretGenerator` 自动滚动重启**
> 还记得 [第 8 章](ch08-configuration-management.md) 的痛点吗？修改 ConfigMap 后默认不会触发 Deployment 滚动更新。Kustomize 的 `configMapGenerator` 会自动给生成的 ConfigMap 名字加上**内容哈希后缀**（如 `app-config-8d4f9m2g6h`）并自动改写 Deployment 里的引用名——一旦配置变化，`kubectl apply -k` 会自动触发零停机滚动更新！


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

> ℹ️ **从“命令式交付”迈向“声明式闭环”**
> 单纯执行 `helm upgrade --install` 或 `kubectl apply -k` 仍属于**一次性推送（Push）动作**——若线上被人工 `kubectl edit` 修改，Helm 或 Kustomize 不会主动察觉并自愈。下一章（[第 22 章 平台扩展与 GitOps](ch22-crd-operator-and-gitops.md)）将系统展开 **CRD / Operator 调和循环** 与 **GitOps（Argo CD / Flux）拉取式持续交付闭环**，补齐“装完之后怎么持续对齐与自治运维”的拼图。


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

    > ✅ **查看参考答案**
    > Chart 是应用包的模板集合（`Chart.yaml` + `values.yaml` + `templates/`），即“安装包”；Release 是 Chart 在集群中的一次部署实例，拥有独立的 `revision` 版本历史；Repository / OCI Registry 是存放与分发 Chart 的仓库（§21.2.1）。对同一个 Chart 执行两次 `helm install`（指定不同 release 名或不同命名空间）会产生**两个完全独立的 Release**，互不影响、各自拥有独立版本号，可分别升级、回滚和卸载。


2. values 的优先级顺序是什么？`--set` 和 `-f` 谁覆盖谁？传递纯数字镜像 Tag 时有什么坑？

    > ✅ **查看参考答案**
    > 优先级从高到低：`--set` / `--set-string`（命令行）> 右侧 `-f` 指定文件 > 左侧 `-f` 指定文件 > Chart 内置 `values.yaml` 默认值，即 `--set` 覆盖 `-f` 文件（§21.2.3）。传递如 `1.20` 或 `20260101` 这类数字型 Tag 时，`--set` 可能将其误解析为浮点数或科学计数法，必须改用 **`--set-string`** 或在 YAML 中用引号显式声明字符串。


3. `helm template` 有什么用途？为什么建议在执行 `helm upgrade --install` 前先跑它？

    > ✅ **查看参考答案**
    > `helm template <release> <chart>` 在本地将模板与 values 合并渲染出最终 YAML 并输出到终端，**不会修改集群**（§21.2.3）。它相当于“先编译检查、再下发执行”，能提前发现 Go Template 语法错误、缩进错位、条件分支遗漏或错误的镜像版本/Namespace，也是 CI 流水线校验 Chart 质量的标准动作。


4. Helm 与 Kustomize 的核心机制差异是什么？什么场景选 Kustomize？两者如何组合使用？

    > ✅ **查看参考答案**
    > Helm 使用 **Go Template 模板 + `values.yaml` 参数化渲染**，擅长打包分发与版本回滚；Kustomize 使用 **`base` + `overlay` 无模板补丁覆盖**，直接维护原生 YAML，通过 `kubectl apply -k` 下发（§21.4.2）。仅需项目内多环境（dev/prod）少量差异定制、不想维护模板语法、希望 Git Diff 直观时首选 Kustomize；两者可通过 Kustomize 的 `helmCharts` 字段（配合 `--enable-helm`）或 Helm v4 插件化 `--post-renderer` 组合，实现“上游 Chart 复用 + 企业补丁叠加”。


5. 从 Helm v3 迁移到 Helm v4（v3 将于 2027-02-10 EOL）时，最容易导致 CI/CD 流水线失败的 4 个破坏性变更是什么？

    > ✅ **查看参考答案**
    > 现有 `apiVersion: v2` Chart 本身兼容，断点集中在自动化脚本（§21.3）：① **`helm registry login` 仅接受纯域名**，传 `https://` 或路径会报错；② **`--post-renderer` 改为插件机制**，不能直接传本地脚本路径；③ **`--wait` 改用 `kstatus` 并检查 CRD**，若 CI 的 ServiceAccount 缺少 `watch` 权限会超时；④ **参数变更与环境变量移除**（`--atomic` → `--rollback-on-failure`、`--force` → `--force-replace`、`helm version --client` 移除、设置 `HELM_EXPERIMENTAL_OCI=1` 会报错）。


6. `helm upgrade --install` 的幂等语义是什么？为什么企业通常还要在 Helm/Kustomize 之上引入 GitOps 控制器？

    > ✅ **查看参考答案**
    > `helm upgrade --install` 的语义是“Release 不存在则执行首次 `install`，已存在则执行 `upgrade`”，同一条流水线脚本可重复执行而无需区分首装与更新（§21.2.4）。但它仍是一次性推送（Push）执行，无法主动感知线上人工误改导致的状态漂移，且会让外部 CI 持有集群写凭据；因此在生产中常在 Helm/Kustomize 之上引入第 22 章的 **GitOps 控制器（Argo CD / Flux）**，实现自动拉取与持续调和自愈。


> 🎯 **CKA / CKAD 考点标注（2026/2027 新版考纲已将 Helm & Kustomize 纳入实操）**
>
> - **CKA（新版大纲 · 域 1 / 交付实操）**：已明确要求使用 **Helm 与 Kustomize** 安装/升级集群组件与管理配置（如 `helm repo add`、`helm upgrade --install`、`helm template`、`helm uninstall`、`kubectl apply -k`）
> - **CKAD（域 2 / 应用部署）**：Helm 与 Kustomize 均为核心高频考点，重点考核 values 定制、升级、回滚与多环境 Overlay
> - **考试速查**：考场浏览器允许访问 `https://helm.sh/docs`，考前把本章 §21.2.4 与 §21.4.1 的命令练到肌肉记忆即可轻松拿分


---

# 第 22 章 平台扩展（CRD / Operator）与 GitOps 持续交付

> **版本基线**：Kubernetes v1.38 · Argo CD v3.6.x · Helm v4.3.x ｜ **认证标签**：Core · CKA · CKAD ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 21 章 Helm v4 与 Kustomize ｜ **配套实验**：实验 22 CRD/Operator 与 GitOps ｜ **考核域覆盖**：CKA 域 1/5 · CKAD 域 1/3（扩展与持续交付）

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

> 💡 **核心认知：Kubernetes 的终极魅力在于“可扩展的控制平面”**
> 从底层看，Deployment Controller 监听 `Deployment` CR 并调和 `ReplicaSet`；Envoy Gateway 监听 `HTTPRoute` CR 并调和 Envoy 代理配置；Argo CD 监听 `Application` CR 并调和目标业务清单。**Built-in 资源、Operator、GitOps 本质上是同一套声明式控制循环模式在不同抽象层的复用。**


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

> ⚠️ **生产避坑：严禁随意 `kubectl delete crd`！**
> 删除一个 CRD 会立即触发 `kube-apiserver` **级联销毁全集群所有命名空间下的同类型 CR 实例**（例如误删 `applications.argoproj.io` 会清空全部 Argo CD 应用声明，误删 `certificates.cert-manager.io` 会销毁全部证书声明）。生产升级 CRD 时应先备份存量 CR 清单，且遵循“**先升级 CRD，再升级控制器**”的顺序。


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

> 🎯 **一句话区分 Helm 与 Operator（生产黄金搭档）**
> **Helm 解决“怎么把应用装上去和升级版本”**（部署态包管理，执行完毕即退出）；**Operator 解决“装上去之后怎么 7×24 小时自我运维”**（运行态自治大脑，常驻控制循环）。生产最常见的实践是：**先用 Helm 安装 Operator 控制器本身**（例如用 Helm 安装 Envoy Gateway、cert-manager 或 Argo CD），**再通过声明 CR 对象**（`Gateway` / `Certificate` / `Application`）驱动它们持续自动化工作。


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

> ⚠️ **生产避坑：GitOps 严禁明文密码入库！**
> Git 是整个平台的共享事实源，任何具有只读权限的成员甚至备份仓库都能看到历史 Commit。**绝不能把数据库密码、TLS 私钥或 API Token 以明文 `Secret` 提交进 Git！** 正确方案是结合 **External Secrets Operator（ESO）**（详见 [第 8 章](ch08-configuration-management.md)，从云 KMS / Vault 动态同步 Secret）、**Sealed Secrets** 或 **Mozilla SOPS**（加密入库、集群内解密）。


---

## 22.5 真实生产排障微案例

> 🔧 **真实生产排障微案例 1：CRD 升级失败，报错 Schema 变更冲突**
> **现象**：升级某开源 Operator 时，先执行 `kubectl apply -f new-crds.yaml`，API Server 报错 `Invalid value: ... may not be removed` 或 `metadata.annotations: Too long: must have at most 262144 bytes`。
>
> **根因**：① 旧版 `kubectl apply`（客户端三方合并）把整份庞大的 CRD YAML 写入 `last-applied-configuration` 注解，超过了 Kubernetes `262144` 字节上限；② 新 CRD 直接删除了当前仍标记为 `storage: true` 的旧版本，或把某字段类型从 `string` 强改为 `integer` 导致存量 CR 校验失效。
>
> **排查与解法**：
> - 大体积 CRD 一律改用 **Server-Side Apply**：`kubectl apply --server-side --force-conflicts -f new-crds.yaml`（Helm v4 新装已默认启用 SSA）；
> - 多版本切换时先保留旧版本（`served: true, storage: false`），确认所有存量 CR 已转换至新版本后再退役旧版本；
> - 用 `kubectl get crd <name> -o jsonpath='{.status.storedVersions}'` 检查历史存储版本残留。


> 🔧 **真实生产排障微案例 2：删除 CR / Namespace 长时间卡在 `Terminating`**
> **现象**：清理测试环境时执行 `kubectl delete ns demo`，十分钟后仍停留在 `Terminating`，定位发现命名空间内一个自定义 `Backup` CR 删不掉。
>
> **根因**：该 CR 带有 `metadata.finalizers`（例如 `backup.db.example.com/cleanup`），而负责监听该 CR 并清理外部对象存储的 Operator Pod **已经被提前删除或处于 `CrashLoopBackOff`**——没人执行清理逻辑，也没人摘除 Finalizer，API Server 会一直忠实地等待它。
>
> **排查与解法**：
> 1. 查卡住的资源：`kubectl api-resources --verbs=list --namespaced -o name | xargs -n 1 kubectl get --show-kind --ignore-not-found -n demo`；
> 2. 查它的 `metadata.finalizers`：`kubectl get <cr> <name> -n demo -o yaml | grep -A 5 finalizers`；
> 3. **正确顺序**：优先恢复对应的 Operator 控制器让其完成外部资源清理并自动摘除 Finalizer；
> 4. **最后兜底（仅限确认外部资源已人工清理干净）**：`kubectl patch <cr> <name> -n demo -p '{"metadata":{"finalizers":null}}' --type=merge`。


> 🔧 **真实生产排障微案例 3：Argo CD 开启 `selfHeal` 后仍反复 `OutOfSync`**
> **现象**：某个生产 Deployment 已开启 Argo CD `automated.selfHeal: true`，但看板上持续闪烁 `OutOfSync`，手动 Sync 后几秒又变回 `OutOfSync`，事件里满屏调和记录。
>
> **根因**：Git 仓库的 YAML 声明了 `spec.replicas: 2`，同时集群里的 **HPA** 在高峰期把副本扩到了 `5`——Argo CD 看到 `5 != 2` 立即按 `selfHeal` 压回 `2`，HPA 随即又扩到 `5`，形成“**双控制器打架**”（类似原因还包括 Mutating Webhook 自动注入了 Git 中未写的注解或默认值）。
>
> **排查与解法**：
> - 确认真正冲突的字段（`argocd app diff <app>` 或对比 `live` 与 `target` manifest）；
> - **根治 HPA 冲突**：直接从 Git 的 Deployment YAML 中移除 `spec.replicas` 字段，将副本控制权唯一交给 HPA；
> - 对由 Webhook / 集群自动管理的字段，在 `Application` CR 中配置 `spec.ignoreDifferences` 并配合 `syncOptions: ["RespectIgnoreDifferences=true"]`，避免控制器反复覆盖。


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

    > ✅ **查看参考答案**
    > **CRD** 本质上是注册到 `kube-apiserver` 与 etcd 的数据结构定义（Schema），它只负责让 API Server 认识新资源、执行 RBAC 与 OpenAPI Schema 校验并持久化对象，本身不包含任何业务逻辑（§22.2.1）。**Operator** 才是常驻运行的自定义控制器，它监听 CR 变更并运行 `Informer → WorkQueue → Reconcile()` 调和循环，负责真正创建子资源、调用外部云 API 并回写 `status.conditions`（§22.3.1）。


2. 为什么生产级 CRD 强烈建议开启 `subresources.status: {}`？多版本并存时 `served` 和 `storage` 分别有什么约束？

    > ✅ **查看参考答案**
    > 开启 `subresources.status: {}` 会分离 `spec` 与 `status` 的更新端点，避免用户更新 `spec` 时误覆盖控制器写入的 `status`，也避免控制器频繁刷新状态触发与用户更新的乐观锁冲突，同时支持更精细的 RBAC 授权（§22.2.2）。多版本并存时，**多个版本可以同时 `served: true`** 以兼容过渡期旧客户端，但 **`storage: true` 在整个 CRD 中严格只能有 1 个**（§22.2.3）。


3. Operator 的 `Reconcile()` 函数为什么必须满足“面向状态（Level-triggered）”和“幂等性（Idempotent）”？

    > ✅ **查看参考答案**
    > 因为分布式环境中控制器可能随时重启、漏掉中间事件，或者因外部依赖暂时失败而被 WorkQueue 反复重试（§22.3.2）。面向状态保证每次都以“当前最新实际状态 vs `spec` 期望状态”的差值驱动动作，不依赖历史事件序列；幂等性保证同一个 CR 被连续调和 1 次和 100 次结果完全一致，避免重复创建资源或造成状态震荡。


4. 为什么说“Helm 解决怎么装，Operator 解决装完怎么自我管理”？请举一个真实生态组件为例。

    > ✅ **查看参考答案**
    > Helm 是**部署态包管理器**，负责模板渲染、安装、升级与回滚，命令结束即退出，不常驻感知运行状态；Operator 是**运行态自治控制器**，常驻集群持续调和 CR（§22.3.3）。例如生产中常用 **Helm 安装 cert-manager 或 Envoy Gateway**（部署态），此后业务团队只需提交 `Certificate` 或 `HTTPRoute` CR，由对应的 **Operator 控制器**持续完成证书签发续期或代理路由动态下发（运行态）。


5. 对比传统 Push 式 CI/CD，Pull 式 GitOps（Argo CD / Flux）解决了哪三个核心痛点？在什么场景下你会优先选择 Argo CD 而不是 Flux？

    > ✅ **查看参考答案**
    > GitOps 由集群内控制器主动拉取并持续调和 Git 期望状态，解决了三大痛点（§22.4.1）：① 外部 CI 不再持有高权限集群写凭据，大幅缩小攻击面；② 人工误改引发的配置漂移会被及时发现并可由 `selfHeal` 自动修复；③ Git 成为唯一事实源，审计、评审与 `git revert` 回滚统一收敛。当团队**需要功能完善的 Web UI（可视化拓扑、实时 Diff、一键同步）以及跨多集群/多团队的集中自助发布平台**时，优先选 Argo CD（§22.4.3）。


6. 当一个开启了 `selfHeal: true` 的 Argo CD 应用同时被 HPA 管理副本数时，会发生什么故障？应该如何根治？

    > ✅ **查看参考答案**
    > 会发生“**双控制器打架**”导致的反复 `OutOfSync`（§22.5 微案例 3）：HPA 在高负载时调大 Deployment `replicas`，Argo CD 检测到集群副本数与 Git 仓库不一致便立即按 `selfHeal` 拉回原值，引发持续震荡。根治方法是从 Git 的 Deployment 清单中移除 `spec.replicas` 字段（将副本数控制权唯一交给 HPA），或者在 `Application` CR 中配置 `ignoreDifferences` 并启用 `RespectIgnoreDifferences=true`。


> 🎯 **CKA / CKAD 考点标注（平台扩展与 GitOps 核心高频）**
>
> - **CKA（域 1 / 域 5）**：重点考核 **CRD 与 Operator 发现及排障**（`kubectl get crd`、`kubectl api-resources --api-group=...`、`kubectl explain`、检查 Operator 控制器 Pod 日志与 CR `status.conditions`）以及 `Finalizer` 卡住排查。
> - **CKAD（域 1 / 域 3）**：要求能识别、查询并编写自定义资源（CR）清单，理解 Helm / Kustomize 产物接入持续交付的基本工作流与 `openAPIV3Schema` 字段约束。
> - **考试速查**：考场遇到不熟悉的第三方 CR，**切勿盲猜字段**——第一时间执行 `kubectl api-resources | grep -i <关键词>` 和 `kubectl explain <kind>.spec --recursive` 即可秒查结构。


---

# 第 23 章 综合实战：安全合规的企业级应用发布全流程

> **版本基线**：Kubernetes v1.38 · Envoy Gateway v1.10 ｜ **认证标签**：Core · CKA · CKAD · CKS ｜ **建议学时**：5 学时（理论 2h + 综合实战 3h） ｜ **前置章节**：第 22 章 平台扩展与 GitOps ｜ **配套实验**：实验 23 WordPress 综合演练 ｜ **考核域覆盖**：综合运用（CKA 域 1–5 · CKAD · CKS 安全合规验收）

> 本章是**全书核心机制的“总装车间”**——用一个真实的生产风格应用（WordPress 博客站点）把第 4–22 章的机制串联成完整闭环：需求拆解 → 架构设计 → 逐层落地 → 三层验证 → 安全合规上线检查 → 规范清理。配合社区 `ingress-nginx` 于 **2026 年 3 月归档退役（EOL）**，本章外网入口已全面升级为 **Gateway API（Envoy Gateway v1.10）**；而原综合章中的 **CRD 与 Operator 调和循环**已独立升格为 [第 22 章 平台扩展（CRD / Operator）与 GitOps 持续交付](ch22-crd-operator-and-gitops.md)，本章聚焦端到端业务发布与安全合规验收。

## 学习目标

学完本章，你应该能够：

1. 从业务需求出发设计生产风格 Web 应用的集群架构，贯彻“**数据与应用分离**”原则
2. 独立逐层落地完整资源链：**Secret / PVC / StatefulSet（数据层）→ Deployment / 探针 / preStop（应用层）→ Service / Gateway API（访问层）→ HPA（扩展层）→ PDB / ResourceQuota / NetworkPolicy（保护与隔离层）**
3. 准确解释多副本共享存储（`local-path` RWO vs NFS / 云盘 RWX）的物理边界与生产选型
4. 执行“通不通、丢不丢、够不够”三层验证体系，并按“先入口、再应用、后数据”的规范顺序清理
5. 对照**生产上线前安全合规 Checklist**（覆盖高可用、存储容灾、CKS 最小权限与供应链基线）逐项评估应用就绪度

---

## 23.1 从需求到全链路架构设计

### 23.1.1 需求拆解

> 业务需求：上线一个安全合规的 WordPress 内容站点——外部用户通过 HTTPS 域名访问，可发布文章与上传图片，数据库与附件绝对不能丢，流量高峰能自动扩容，同时禁止前端越权直接扫描内网其他服务。

将其拆解为六个技术子问题，逐一映射至全书机制：

| 子问题 | 生产技术决策 | 机制来源 |
|:---|:---|:---|
| **数据库怎么跑？** | MySQL `StatefulSet` + 独立 `volumeClaimTemplates` PVC + Headless Service | [第 5 章](ch05-workload-controllers.md)、[第 11 章](ch11-storage.md) |
| **密码怎么管？** | `Secret` 注入环境变量（YAML 零明文，生产建议开启 KMS v2 静态加密） | [第 8 章](ch08-configuration-management.md)、[第 14 章](ch14-cluster-security-hardening-and-cis.md) |
| **前端应用怎么跑？** | WordPress `Deployment` 多副本 + 三类探针 + `preStop` + `resources` + 安全上下文 | [第 4 章](ch04-pod-and-containers.md)、[第 5 章](ch05-workload-controllers.md)、[第 13 章](ch13-admission-and-container-security.md) |
| **外部流量怎么进？** | **Gateway API（Envoy Gateway：`Gateway` + `HTTPRoute`）** + `ClusterIP` Service | [第 9 章](ch09-internal-networking-service-dns.md)、[第 10 章](ch10-gateway-ingress-and-networkpolicy.md) |
| **高峰与维护怎么扛？** | `HPA` 自动水平扩缩 + `PDB` 防止 `drain` 时全部中断 + `ResourceQuota` | [第 6 章](ch06-scheduling-and-pod-placement.md)、[第 7 章](ch07-autoscaling-and-resource-governance.md) |
| **横向攻击怎么防？** | `NetworkPolicy` 微隔离（MySQL 仅放行 WordPress 3306，Egress 放行 DNS） | [第 10 章](ch10-gateway-ingress-and-networkpolicy.md)、[第 12 章](ch12-authentication-and-authorization.md) |

### 23.1.2 全链路架构图：数据、应用、入口与安全隔离

```mermaid
flowchart TB
    USER[/"外部用户\nhttps://wp.example.com"/]

    subgraph ENTRY["① 入口治理层（Gateway API · Envoy Gateway v1.10）"]
        GC["GatewayClass: eg"]
        GW["Gateway: wp-gateway\n监听 80 / 443（TLS Secret）"]
        RT["HTTPRoute: wp-route\nHost: wp.example.com → wordpress-svc:80"]
        GC -. "实例化" .-> GW
        RT -- "parentRefs 绑定" --> GW
    end

    subgraph NS["命名空间：wp（受 ResourceQuota / LimitRange 约束）"]
        WSVC["Service: wordpress-svc\n（ClusterIP · 稳定虚拟 IP）"]

        subgraph APP["② 应用与保护层"]
            WP["Deployment: wordpress\n（多副本 · readiness / liveness / preStop）"]
            HPA["HPA\nCPU 目标 60%（min 2 / max 6）"]
            PDB["PDB\nminAvailable: 1"]
            WPV[("PVC: wordpress-pvc\n上传文件 / 主题")]
            HPA -. "自动扩缩" .-> WP
            PDB -. "保护驱逐" .-> WP
            WP --> WPV
        end

        NP["NetworkPolicy: mysql-allow-wp\n仅允许 app=wordpress 访问 TCP 3306"]

        subgraph DATA["③ 数据层（有状态独立隔离）"]
            MSVC["Headless Service: mysql\n（clusterIP: None）"]
            MY["StatefulSet: mysql\n（稳定标识 mysql-0）"]
            MYV[("PVC: data-mysql-0\nvolumeClaimTemplates")]
            SEC[("Secret: mysql-pass\n数据库凭据（零明文）")]
            MSVC --> MY
            MY --> MYV
            MY -. "envFrom / secretKeyRef" .-> SEC
        end

        WSVC --> WP
        WP -->|"mysql.wp.svc:3306"| NP
        NP --> MSVC
    end

    USER --> GW
    GW --> RT
    RT --> WSVC

    style USER fill:#FFF3E0,stroke:#E08A3C
    style ENTRY fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style NS fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
    style APP fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style DATA fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style NP fill:#FDECEA,stroke:#D94F4F,stroke-width:1.5px
    style SEC fill:#FDECEA,stroke:#D94F4F
    style WPV fill:#F5F5F5,stroke:#666666
    style MYV fill:#F5F5F5,stroke:#666666
```

> 读图要点：**一条受控入口、两条清晰边界、一道内网防火墙**。外部 HTTPS 流量先经过 **Gateway API（Envoy Gateway）** 完成 TLS 终止与域名匹配，再转发至 `wordpress-svc` 均衡到多个无状态前端副本；前端仅通过 `NetworkPolicy` 放行的 `3306` 端口访问 `mysql` Headless Service 背后的 `mysql-0` 有状态实例。

> 💡 **核心架构原则：能无状态就无状态，必须有状态就给它最稳妥的家**
>
> - **前端**（WordPress）删了重建不影响业务连续性 → 用 `Deployment`，可自由滚动更新与弹性扩缩。
> - **数据库**（MySQL）数据必须持久、网络身份必须稳定 → 用 `StatefulSet` + 独立 PVC + `Secret` 凭据。
> - **分离的收益**：前端放心高频迭代与扩缩容，核心数据层保持稳固与最小变更面。


---

## 23.2 逐层落地（生产级清单走查）

以下清单把全书机制逐层落盘为清晰可读的 YAML 片段（完整操作步骤见 [实验 23](../manual/23-wordpress-app.md)）。

### 23.2.1 数据层：Secret + Headless Service + MySQL StatefulSet

```yaml
# 1. Headless Service：配合 StatefulSet 提供稳定 DNS（mysql-0.mysql.wp.svc）
apiVersion: v1
kind: Service
metadata:
  name: mysql
  namespace: wp
spec:
  clusterIP: None
  selector:
    app: mysql
  ports:
  - name: mysql
    port: 3306
    targetPort: 3306
---
# 2. MySQL StatefulSet：稳定标识 mysql-0 + 自动绑定独立 PVC
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: mysql
  namespace: wp
spec:
  serviceName: mysql
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      containers:
      - name: mysql
        image: mysql:8.4
        ports:
        - containerPort: 3306
        env:
        - name: MYSQL_ROOT_PASSWORD
          valueFrom:
            secretKeyRef:
              name: mysql-pass          # 提前用 kubectl create secret generic 创建
              key: password
        - name: MYSQL_DATABASE
          value: wordpress
        volumeMounts:
        - name: data
          mountPath: /var/lib/mysql
        resources:
          requests:
            cpu: 250m
            memory: 512Mi
          limits:
            memory: 1Gi
  volumeClaimTemplates:
  - metadata:
      name: data
    spec:
      accessModes: ["ReadWriteOnce"]
      resources:
        requests:
          storage: 10Gi
```

> ⚠️ **生产避坑：为什么数据库必须用 StatefulSet（而非 Deployment）？**
> 即使当前只有 1 个副本，也必须使用 `StatefulSet`：① Pod 名称固定为 **`mysql-0`**（重建后身份不变）；② `volumeClaimTemplates` 自动为 `mysql-0` 创建独立 PVC（`data-mysql-0`），确保数据与实例严格绑定；③ 未来扩展主从时天然按序启停。教学实验 23 中若为简化 YAML 使用 Deployment，**生产与面试的标准答案始终是：有状态数据库必须用 StatefulSet（或直接用托管 RDS / 数据库 Operator，见 [第 22 章](ch22-crd-operator-and-gitops.md)）**。


### 23.2.2 应用层：WordPress Deployment（含探针与优雅终止）

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: wordpress
  namespace: wp
spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0               # 零中断发布：先起新副本就绪后再停旧副本
      maxSurge: 1
  selector:
    matchLabels:
      app: wordpress
  template:
    metadata:
      labels:
        app: wordpress
    spec:
      terminationGracePeriodSeconds: 30
      containers:
      - name: wordpress
        image: wordpress:6.7-apache   # 固定镜像 Tag，禁用 :latest
        ports:
        - containerPort: 80
        env:
        - name: WORDPRESS_DB_HOST
          value: mysql.wp.svc         # 使用 Service DNS 名解耦 Pod IP
        - name: WORDPRESS_DB_USER
          value: root
        - name: WORDPRESS_DB_PASSWORD
          valueFrom:
            secretKeyRef:
              name: mysql-pass
              key: password
        resources:
          requests:
            cpu: 100m
            memory: 256Mi
          limits:
            cpu: 500m
            memory: 512Mi
        readinessProbe:               # 就绪才接入 Service 流量（滚动更新生命线）
          httpGet:
            path: /wp-login.php
            port: 80
          initialDelaySeconds: 10
          periodSeconds: 5
        livenessProbe:                # 僵死自动重启（注意：不要指向强依赖 DB 的慢接口）
          tcpSocket:
            port: 80
          initialDelaySeconds: 30
          periodSeconds: 15
        lifecycle:
          preStop:                    # 优雅排空：给 kube-proxy / Envoy 摘流留出窗口
            exec:
              command: ["sh", "-c", "sleep 5"]
        volumeMounts:
        - name: wp-content
          mountPath: /var/www/html/wp-content
      volumes:
      - name: wp-content
        persistentVolumeClaim:
          claimName: wordpress-pvc
---
apiVersion: v1
kind: Service
metadata:
  name: wordpress-svc
  namespace: wp
spec:
  selector:
    app: wordpress
  ports:
  - port: 80
    targetPort: 80
```

### 23.2.3 访问层：Gateway API（Envoy Gateway v1.10）

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: wp-gateway
  namespace: wp
spec:
  gatewayClassName: eg                # Envoy Gateway 创建的 GatewayClass
  listeners:
  - name: http
    protocol: HTTP
    port: 80
  - name: https
    protocol: HTTPS
    port: 443
    hostname: "wp.example.com"
    tls:
      mode: Terminate
      certificateRefs:
      - kind: Secret
        name: wp-tls                  # 由 cert-manager 自动签发或手动创建
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: wp-route
  namespace: wp
spec:
  parentRefs:
  - name: wp-gateway
  hostnames:
  - "wp.example.com"
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /
    backendRefs:
    - name: wordpress-svc
      port: 80
```

> ℹ️ **排障关联：关于传统 Ingress 与 `ingress-nginx` 退役说明**
> 社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日正式归档退役（EOL）**，不再发布安全补丁。本课程全面主推 **Gateway API（Envoy Gateway）** 作为生产外网入口；若企业存量集群仍在使用 `networking.k8s.io/v1` Ingress（实验 10 使用 Traefik 演示兼容与 TLS），迁移四步法与 `ingress2gateway` 工具用法请回顾 [第 10 章](ch10-gateway-ingress-and-networkpolicy.md)。


### 23.2.4 弹性、保护与安全隔离层：HPA + PDB + NetworkPolicy

```yaml
# 1. HPA：CPU 利用率超过 60% 自动在 2–6 副本间伸缩（注意：需安装 metrics-server 且 Pod 配了 requests）
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: wordpress-hpa
  namespace: wp
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: wordpress
  minReplicas: 2
  maxReplicas: 6
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 60
---
# 2. PDB：保护节点维护（drain）时至少保留 1 个可用 WordPress 副本
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: wordpress-pdb
  namespace: wp
spec:
  minAvailable: 1
  selector:
    matchLabels:
      app: wordpress
---
# 3. NetworkPolicy：数据库零信任入站白名单（仅放行同命名空间 app=wordpress 的 3306）
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: mysql-allow-wp
  namespace: wp
spec:
  podSelector:
    matchLabels:
      app: mysql
  policyTypes:
  - Ingress
  ingress:
  - from:
    - podSelector:
        matchLabels:
          app: wordpress
    ports:
    - protocol: TCP
      port: 3306
```

> ⚠️ **生产避坑：存储选型硬边界——`local-path` RWO 无法跨节点共享多副本！**
> 在自建实验环境里，若 `wordpress-pvc` 使用节点本地存储 `local-path`（`ReadWriteOnce`），当 WordPress 扩容到多副本时，**所有副本会被迫调度到同一台节点**，一旦该节点宕机站点全挂！**生产多副本共享附件的正确解法**：① 使用支持 `ReadWriteMany`（RWX）的 **NFS / 云厂商 NAS / EFS / Filestore**；② 更云原生的方式是安装对象存储插件（如 S3 / OSS / GCS），让 WordPress Pod 彻底无状态，任意跨节点打散调度（配合 `topologySpreadConstraints`）。


---

## 23.3 验证体系与生产上线前 Checklist

### 23.3.1 三层验证框架（通不通、丢不丢、够不够）

1. **全链路连通验证（“通不通”）**

    ```bash
    # 检查 Gateway 与 HTTPRoute 状态（必须 Accepted: True / ResolvedRefs: True）
    kubectl get gateway,httproute -n wp
    kubectl describe httproute wp-route -n wp

    # 携带域名请求入口（WordPress 首次访问根路径返回 302 跳转安装页）
    curl -i -H "Host: wp.example.com" http://<GATEWAY_NODE_IP>:<HTTP_PORT>/wp-admin/install.php
    ```

    预期返回 HTTP 200 与 WordPress 安装页面，一次证明：**Gateway API 路由 ✓ → Service 转发 ✓ → Pod 就绪 ✓ → NetworkPolicy 放行 ✓ → MySQL 连通 ✓**。

2. **持久化验证（“丢不丢”）**

    ```bash
    # ① 向 PVC 挂载目录写入标识文件
    WP_POD=$(kubectl get pod -n wp -l app=wordpress -o jsonpath='{.items[0].metadata.name}')
    kubectl exec -n wp "$WP_POD" -- sh -c 'echo persistence-ok > /var/www/html/wp-content/persist.txt'

    # ② 强制删除全部 WordPress Pod，等待控制器重建
    kubectl delete pod -n wp -l app=wordpress
    kubectl wait --for=condition=Ready pod -n wp -l app=wordpress --timeout=120s

    # ③ 在新 Pod 中读取标识文件
    NEW_POD=$(kubectl get pod -n wp -l app=wordpress -o jsonpath='{.items[0].metadata.name}')
    kubectl exec -n wp "$NEW_POD" -- cat /var/www/html/wp-content/persist.txt
    ```

    返回 `persistence-ok` 证明数据落在持久卷上而非容器临时可写层。

3. **弹性与保护验证（“够不够”）**

    ```bash
    kubectl get hpa,pdb -n wp
    kubectl get endpointslice -n wp -l kubernetes.io/service-name=wordpress-svc
    ```

    确认 HPA `TARGETS` 正常显示 CPU 百分比（而非 `<unknown>`）、PDB `ALLOWED DISRUPTIONS` 大于等于 1、`EndpointSlice` 列出全部 Ready 后端。

### 23.3.2 生产上线前安全合规 Checklist

“能跑起来”与“敢接真实生产流量”之间隔着一份严谨的上线检查单。每次发布新业务到生产前，逐项打勾确认（安全基线详见第 12–17 章 CKS 模块）：

| 检查域 | 检查项 | 验证命令 / 标准 |
|:---|:---|:---|
| **高可用与发布** | 固定镜像 Tag（禁用 `:latest`），多副本且配置 `topologySpreadConstraints` | `kubectl get deploy -o yaml` 无 `:latest` |
| **高可用与发布** | 配置 `readinessProbe` + `livenessProbe` + `preStop` + `maxUnavailable: 0` | 滚动更新期间压测零 5xx 错误 |
| **高可用与发布** | 配置 `PodDisruptionBudget`（`minAvailable: 1` 或 `maxUnavailable: 1`） | `kubectl get pdb` 验证允许中断数 |
| **资源与弹性** | 所有容器设置合理的 `requests` 与内存 `limits`；命名空间有 `ResourceQuota` | `kubectl get hpa` 指标正常读出 |
| **存储与容灾** | 多副本共享卷使用 RWX（NFS/NAS）或对象存储；有状态数据用 `StatefulSet` | PV `reclaimPolicy` 为 `Retain`（防误删） |
| **存储与容灾** | 制定数据库定期备份与**实际恢复演练**计划（如 Velero + mysqldump CronJob） | 近 30 天内有成功恢复验证记录 |
| **安全与隔离（CKS）** | 零明文密码（使用 `Secret` / External Secrets + KMS v2 静态加密） | Git 仓库扫描零敏感信息 |
| **安全与隔离（CKS）** | 最小权限 `ServiceAccount`（`automountServiceAccountToken: false`）+ 非 root 安全上下文 | 符合 PSA `restricted` 或 `baseline` |
| **安全与隔离（CKS）** | `NetworkPolicy` 限制数据库仅允许应用访问，并显式阻断云元数据 `169.254.169.254/32` | 非授权测试 Pod 访问 3306 超时被拒 |
| **供应链安全（CKS）** | 镜像经过漏洞扫描（Trivy）与签名校验，无高危/严重未修复漏洞 | 准入策略或 CI 扫描报告通过 |
| **流量与可观测** | `Gateway` + `HTTPRoute` 配置 HTTPS TLS 证书自动续期（cert-manager） | `curl https://` 证书链完整有效 |
| **流量与可观测** | 接入指标（Prometheus）、结构化日志（Loki/ELK）与运行时告警（Falco） | 告警渠道实测能收到通知 |
| **交付与回滚** | 纳入 Helm v4 Chart / Kustomize + GitOps（Argo CD）管理，明确一键回滚方案 | 演练 `helm rollback` 或 `git revert` |

---

## 23.4 规范清理顺序（先入口、再应用、后数据）

清理整套应用时必须严格遵守“**先断流、再停伸缩、然后删应用、最后确认数据不需要了再删 PVC**”：

```bash
# ① 入口与伸缩层：先切断外部流量与自动扩缩（防止删除期间产生噪音事件）
kubectl delete httproute wp-route -n wp
kubectl delete gateway wp-gateway -n wp
kubectl delete hpa wordpress-hpa -n wp
kubectl delete pdb wordpress-pdb -n wp

# ② 应用与隔离层
kubectl delete deploy wordpress -n wp
kubectl delete svc wordpress-svc mysql -n wp
kubectl delete statefulset mysql -n wp
kubectl delete networkpolicy mysql-allow-wp -n wp

# ③ 数据层（高危！删除 PVC 在 Delete 回收策略下会物理销毁数据）
kubectl delete pvc wordpress-pvc data-mysql-0 -n wp

# ④ 凭据与命名空间
kubectl delete secret mysql-pass wp-tls -n wp
kubectl delete ns wp
```

> ⚠️ **生产避坑：防误删红线**
> `StatefulSet` 删除时**默认不会自动删除其创建的 PVC**（Kubernetes 特意设计的安全保护！）。确认彻底废弃数据后，才手动执行 `kubectl delete pvc` 或删除整个 Namespace；生产核心数据 PV 建议将回收策略设为 **`Retain`**。


> ℹ️ **延伸衔接：从手工发布 WordPress 到平台扩展（CRD / Operator & GitOps）**
> 原版本章末尾的 **CRD 与 Operator 调和循环**专题已全面升格为独立核心章——请结合 [第 22 章 平台扩展（CRD / Operator）与 GitOps 持续交付](ch22-crd-operator-and-gitops.md) 与 [实验 22](../manual/22-crd-operator-gitops.md) 回顾：在本章实战里，`Gateway` 与 `HTTPRoute` 本身就是 **Envoy Gateway Operator** 调和的自定义资源（CR）；在真实企业中，MySQL 可进一步交给 **MySQL Operator** 自动完成备份与主从切换，整套 WordPress 声明式清单则可封装为 [第 21 章](ch21-helm-and-kustomize.md) 的 Helm v4 Chart 并交由 **Argo CD** 持续同步防漂移。


---

## 23.5 实验演练指引

本章配套 [实验 23 “综合演练：WordPress 应用发布”](../manual/23-wordpress-app.md)（6 个 Lab）：

- **Lab 1（必做）**：MySQL 数据库——Secret + PVC + Service 数据层落地（§23.2.1）
- **Lab 2（必做）**：发布 WordPress——Deployment + env + PVC + readinessProbe（§23.2.2）
- **Lab 3（必做）**：水平扩展——多副本 + HPA（§23.2.4）
- **Lab 4（必做）**：外网域名发布（Gateway API / Envoy Gateway，保留 Ingress 退役对照）+ 全链路验证（§23.2.3 / §23.3.1）
- **Lab 5（必做）**：数据持久化验证 + 按序清理（§23.3.1 / §23.4）
- **Lab 6（可选·进阶）**：WordPress 生产化补配——PDB + ResourceQuota + livenessProbe + preStop（§23.2.4 / §23.3.2）

> 毕业检验标准：**不看实验手册，独立从零完成整套 WordPress 发布并能解释每一行核心配置的作用**，同时能用 `kubectl get crd` 与 `kubectl describe httproute` 验证 Envoy Gateway 控制器如何调和 `Gateway`/`HTTPRoute`。

---

## 本章小结

- **架构总装**：贯彻“数据与应用分离”——**Gateway API（Envoy Gateway）→ Service → WordPress Deployment（HPA/PDB/探针/preStop）→ NetworkPolicy → MySQL StatefulSet（Headless Service + `volumeClaimTemplates` + Secret）**
- **存储边界**：`local-path`（RWO）无法跨节点共享多副本；生产多副本共享附件必须选用 RWX（NFS/NAS）或对象存储
- **三层验证与安全合规 Checklist**：通不通（全链路）、丢不丢（删全部 Pod 重读 PVC）、够不够（HPA/PDB/EndpointSlice）；上线前逐项核对高可用、存储备份、CKS 安全隔离/供应链基线与可观测性
- **规范清理**：严格执行“先入口与 HPA → 再应用与隔离 → 确认后才删 PVC → 最后删 Secret 与 Namespace”
- **对接平台工程**：借助第 21 章（Helm v4 / Kustomize）完成打包复用，借助第 22 章（CRD / Operator & GitOps）实现数据库自治与声明式防漂移交付

**衔接后续章节**：若你希望拓展异构 GPU / AI 推理调度能力，可继续选读 **第 24 章【选修】云原生 AI 算力与异构调度**；备考冲刺请直达 [第 25 章 CKA & CKAD 双证考试指南](ch25-cka-ckad-exam-guide.md) 与 **第 26 章 CKS 安全专家考试指南**。

## 思考题

1. 为什么 WordPress 前端可以多副本部署，而 MySQL 必须使用 StatefulSet 且教学环境保持单副本？

    > ✅ **查看参考答案**
    > WordPress 前端逻辑无状态，可随时水平扩容、滚动更新和重建；而 MySQL 是有状态数据库，依赖**稳定网络标识**（`mysql-0`）与**独立绑定的持久化存储（`volumeClaimTemplates`）**，即使单副本也必须用 StatefulSet（而非随机名字的 Deployment）（§23.2.1）。教学环境使用 `local-path` 且无主从复制配置，多副本会导致写冲突与数据不一致，因此保持单副本；生产高可用应使用主从复制/MGR、托管数据库或数据库 Operator。


2. 在教学演练中扩容 WordPress 到多副本后，它们往往全部调度在同一台节点上——原因是什么？生产如何解决？

    > ✅ **查看参考答案**
    > 因为 `local-path` 是节点本地存储，其访问模式为 **`ReadWriteOnce`（RWO，单节点挂载）**（§23.2.4）。所有 WordPress Pod 共享同一个 `wordpress-pvc`，必须调度到数据所在的同一台节点才能挂载该卷。生产解法有两种：① 改用支持 **`ReadWriteMany`（RWX）** 的共享存储（如 NFS / 云厂商 NAS / EFS）；② 将上传附件迁移至对象存储（S3 / OSS / GCS），让 WordPress Pod 彻底无状态并跨节点打散调度。


3. 验证“持久化”时，为什么要删除**全部** WordPress Pod 再读文件，而不是直接读正在运行的 Pod？

    > ✅ **查看参考答案**
    > 读取正在运行的 Pod 只能证明文件当前存在，它可能仍位于容器临时可写层或内存中，无法证明数据真的落在了外部持久卷上（§23.3.1）。删除全部 Pod 强制触发控制器重建全新容器，新 Pod 挂载原 PVC 后仍能读出 `persistence-ok`，才能严格验证“Pod 可随时死亡重建，业务数据绝不丢失”。


4. 清理应用时，为什么要“先删 Gateway/HTTPRoute 与 HPA，再删 Deployment 与 Service，最后删 PVC”？

    > ✅ **查看参考答案**
    > 先删 `HTTPRoute` / `Gateway` 可以立刻切断外部入口流量，避免后续删除后端时用户撞到 502/503 错误；先删 `HPA` 可以阻止自动扩缩器在销毁过程中继续发出扩缩噪声指令；再删工作负载与 Service 回收运行资源；最后**确认彻底不需要业务数据后**才手动删 PVC（在 `Delete` 回收策略下 PVC 删除等同物理销毁数据）（§23.4）。


5. 对照生产上线前安全合规 Checklist，教学版 WordPress（`mysql` + `wordpress`）还需要在安全隔离与供应链方面补齐哪三项关键加固？

    > ✅ **查看参考答案**
    > 对照 §23.3.2 Checklist：① **最小权限与安全上下文**：为应用配置专用 ServiceAccount 并设 `automountServiceAccountToken: false`，设置非 root 运行与受限 `securityContext` 以满足 PSA `baseline`/`restricted`；② **网络微隔离**：部署 `NetworkPolicy` 限制 MySQL 仅放行 `app=wordpress` 的 3306 流量，并显式阻断 Egress 访问节点元数据 `169.254.169.254/32`；③ **密钥与镜像供应链安全**：禁用 `:latest` 镜像、接入 Trivy 漏洞扫描与签名校验，并将明文 Secret 迁移至 KMS v2 静态加密或 External Secrets Operator（ESO）。


6. 如果要把本章的 WordPress 从“一次性手工发布”升级为“企业级全自动交付与自治运行”，应该如何串联第 21 章和第 22 章的工具链？

    > ✅ **查看参考答案**
    > ① **应用打包（第 21 章）**：把 WordPress Deployment、Service、Gateway/HTTPRoute、NetworkPolicy、HPA/PDB 封装为 **Helm v4 Chart**（或 Kustomize `base` + `dev/prod` Overlay），推送至 OCI Registry；② **自治运维（第 22 章 Operator）**：MySQL 可迁移至 **MySQL Operator** 自动完成备份与主从切换，HTTPS 证书交由 **cert-manager** 续期；③ **声明式持续交付（第 22 章 GitOps）**：由 **Argo CD** 监听 Git 仓库中的环境 values / Overlay，自动同步并消除集群配置漂移（注意将敏感密码交给 ESO/Sealed Secrets，绝不明文入库）。


> 🎯 **CKA / CKAD / CKS 考点标注（全书综合运用 · 覆盖全链路）**
>
> - **CKA / CKAD 综合实操**：本章把 Secret 注入、PVC / StorageClass、StatefulSet / Deployment、探针与优雅终止、PDB、HPA、**Gateway API（`Gateway` / `HTTPRoute`）**、**NetworkPolicy** 全部串联一遍，是考前最佳“综合体检”。
> - **CKS 安全合规视角**：重点检查 `NetworkPolicy` 最小访问面（含云元数据 `169.254.169.254/32` 防护）、固定镜像 Tag 与扫描、SA 最小权限、PSA 安全上下文及 KMS 静态加密意识。


---

# 第 24 章 【选修】云原生 AI 算力与异构调度（DRA / Gang Scheduling）

> **版本基线**：Kubernetes v1.38（GA）· DRA 稳定增强 ｜ **认证标签**：选修·AI（企业进阶，不占考证主线学时） ｜ **建议学时**：4 学时（理论 2h + 实验 2h） ｜ **前置章节**：第 6 章 调度器与高级调度策略 · 第 7 章 自动扩缩与资源治理 ｜ **配套实验**：实验 24 云原生 AI 算力与异构调度（可选·进阶） ｜ **考核域覆盖**：非考证必考（企业 AI 基础设施进阶）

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

> ⚠️ **生产避坑：升级 Kubernetes v1.38 必须清理已移除的特性门控**
> Kubernetes v1.38 移除了约 30 个早已转正锁定的历史 Feature Gates。如果你的老集群在 `kubelet` 或 `kube-apiserver` 配置中仍显式保留了 `featureGates: { DynamicResourceAllocation: true }`，升级后组件将**拒绝启动**。执行升级前务必先检查各节点配置并剔除已毕业移除的门控项。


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

> 💡 **核心认知**
> DRA 的真正威力在于把**“选设备”从临时标签拼接变为强类型契约**：平台团队通过 `DeviceClass` 统一约束驱动与准入范围，业务团队通过 `ResourceClaimTemplate` 中的 CEL 表达式精准声明所需显存、型号或互联能力，且 `spec.resourceClaims` 支持声明同一张卡被 Pod 内多个容器（如模型加载 initContainer 与推理主容器）共享。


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

> 🔧 **真实生产排障微案例 1：多租户推理池 GPU 碎片化与整卡浪费**
> **现象**：某企业 AI 平台拥有 16 张 80GB H100（2 台 8 卡节点），业务反馈新提交的 4 个 7B 轻量推理服务一直 `Pending` 报错 `Insufficient nvidia.com/gpu`，但监控面板显示整座集群的 GPU 显存总利用率还不到 **35%**。
> **排查**：逐 Pod 核对发现，之前 16 个开发/小模型测试 Pod 均通过传统 Device Plugin 申请了 `nvidia.com/gpu: 1`（整卡），每个 Pod 实际只占 10–18GB 显存，却把全部 16 张物理卡的整数配额占光。
> **根因**：纯整数扩展资源模型无法在调度层切分和共享显存容量，产生典型的“**配额已满、算力闲置**”碎片化浪费。
> **修复**：① 短期采用静态 MIG 切分 + 节点池分级标签隔离“开发小卡池”与“生产整卡池”；② 中长期迁移至 **Kubernetes v1.38 + DRA（Partitionable devices / Consumable capacity）**，用 CEL 精确按显存档位申领设备，把整体显存利用率提升至 70% 以上。


> 🔧 **真实生产排障微案例 2：多机训练部分调度引发全集群 GPU 死锁**
> **现象**：晚间批处理高峰期，值班工程师发现 2 台 8 卡 GPU 节点显示 `16/16` 卡全部分配，但告警中心连续 2 小时提示两项分布式训练任务 `progress = 0`（无任何 Loss 输出）。
> **排查**：查看两项任务的 Pod 列表：`train-job-a` 有 8 个 Pod（其中 5 个 `Running`、3 个 `Pending`），`train-job-b` 同样有 8 个 Pod（其中 3 个 `Running`、5 个 `Pending`）。进入运行中的容器查看 NCCL 日志，发现均卡在等待其余 rank 建立通信连接（Timeout）。
> **根因**：两项任务同时提交给默认 `kube-scheduler`，缺少 **Gang Scheduling** 约束。调度器按单 Pod 维度贪心放置，导致双方各自锁住部分卡、互相卡死。
> **修复**：先手工暂停 `train-job-b` 释放 3 张卡让 `train-job-a` 先跑通；随后引入 **Kueue / Volcano** 并配置队列级 `minMember` 成组准入策略，确保“凑不齐整组卡数前，一张卡也不提前占用”。


> 🔧 **真实生产排障微案例 3：升级 v1.38 后 GPU 节点 kubelet 拒绝启动**
> **现象**：平台将 Kubernetes 从 v1.37 滚动升级到 v1.38 时，预置 GPU 节点池的 `kubelet` 启动即崩溃退出，节点持续 `NotReady`。
> **排查**：执行 `journalctl -u kubelet -n 50` 看到核心报错：`unknown feature gate: DynamicResourceAllocation`。
> **根因**：该 GPU 节点模板是在 v1.32 时期制作的，配置里残留了手动开启的 `featureGates: { DynamicResourceAllocation: true }`。DRA 核心转正并在 **v1.38** 移除了该历史门控，显式声明未知门控会直接阻断启动。
> **修复**：更新节点启动模板与 `/var/lib/kubelet/config.yaml`，移除已转正清理的 `DynamicResourceAllocation` 门控并重启 `kubelet`，同时把 `kube-apiserver`、`kube-scheduler`、`kubelet` 的门控清理纳入升级前 CheckList。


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

    > ✅ **查看参考答案**
    > `DeviceClass` 类比 `StorageClass`（平台定义的设备类别与默认约束）；`ResourceSlice` 相当于厂商驱动上报到集群的节点硬件清单（描述每张物理设备的显存、型号、拓扑与可切分方案）；`ResourceClaim` 类比 `PVC`（某个 Pod 对具体硬件能力与 CEL 过滤条件的申领单）；`ResourceClaimTemplate` 类比 `StatefulSet` 的 `volumeClaimTemplates`（控制器按模板为每个 Pod 自动实例化并回收独立的 `ResourceClaim`）（§24.2.1）。


2. 简述 Kubernetes v1.38 中 DRA 正式转正的三项关键能力分别解决了什么痛点？

    > ✅ **查看参考答案**
    > ① **Partitionable devices（可分区设备）**：将一张物理 GPU 声明为互斥分区组合（如整卡 / 半卡 / 四分之一卡），调度器保证绝不把重叠物理分区同时分给两个 Pod，解决整卡浪费；② **Consumable capacity（可消耗共享容量）**：允许多个申领按显存/带宽份额共享同一设备，提升轻量推理混部密度；③ **Binding conditions（绑定条件）**：匹配设备后等待厂商驱动完成动态切分/初始化并上报就绪再正式绑定 Pod，消除启动期竞态失败（§24.2.2）。


3. 同样是“缓解分布式训练资源争夺”，Kueue 和 Volcano 的核心架构差异是什么？什么场景选 Kueue？

    > ✅ **查看参考答案**
    > **Volcano** 是独立的批处理调度器（通常替代或并行于 `default-scheduler`，通过 `schedulerName: volcano` 接管 Pod），内置 Gang、DRF 与深度 HPC 拓扑插件；**Kueue** 是**作业级队列管理器**（不替换 `kube-scheduler`），负责多租户配额（`ClusterQueue`/`LocalQueue`）、资源借用与作业准入时机仲裁，底层单节点打分仍交回 `kube-scheduler`（§24.3.3）。**多团队共享算力池、混合在线服务与离线训练且希望保留原生调度器**时优先选 Kueue。


4. 为什么大模型在线推理服务不宜只用原生 CPU HPA 做扩缩？若引入 KEDA 并启用 `minReplicaCount: 0`，必须重点权衡什么风险？

    > ✅ **查看参考答案**
    > 因为 LLM 推理瓶颈在 **GPU 算力与显存/KV Cache**，过载时 CPU 利用率可能依然很低，且原生 HPA 无法直接连接等待队列或 TTFT 指标，也不支持缩容到 0（§24.4.1）。启用 KEDA `minReplicaCount: 0` 可在零流量期显著省钱，但必须权衡**大模型数十 GB 权重冷启动耗时**与频繁扩缩抖动风险：需将 `cooldownPeriod` 设得明显高于冷启动时长，配合权重共享缓存/镜像预热及 `terminationGracePeriodSeconds` 保护流式响应不被强杀（§24.4.2）。


---

# 第 25 章 CKA & CKAD 双证考试指南（2026/2027 新版大纲）

> **版本基线**：Kubernetes v1.37→v1.38 · 新版 CKA &amp; CKAD ｜ **认证标签**：CKA · CKAD ｜ **建议学时**：6 学时（双证精讲 + 限时模拟） ｜ **前置章节**：第 20 章 · 第 21 章 · 第 22 章 · 第 23 章 ｜ **配套实验**：全书实验 01–23（CKA 重点 03/09/10/11/12/13/14/18/20/21 · CKAD 重点 01/04/05/08/09/10/18/20/21/22） ｜ **考核域覆盖**：CKA 全部 5 域 / CKAD 全部 5 域（均 66% 及格 · 120 分钟）

> 本章是**双证考前冲刺作战手册**——全面对齐 **2026/2027 新版 CKA（Certified Kubernetes Administrator）与 CKAD（Certified Kubernetes Application Developer）官方考试大纲（Kubernetes v1.37→v1.38 过渡）**。在完整保留新版 CKA 五大域、**Gateway API（3–5 题高频）**、**Helm v4 / Kustomize** 与 **CRD / Operator 排查**核心速查内容的基础上，新增独立的 **CKAD 专项大节（§25.7）**，覆盖最新五大能力域、24 项官方考点映射与 8 张高频实操速写卡。**两门考试均为 100% 实操——“会查、手快、切换对集群、验证结果”决定通过率。**

## 学习目标

学完本章，你应该能够：

1. 准确掌握新版 CKA 与 CKAD 的考试形式、PSI Secure Browser 环境规则与允许查阅的官方文档白名单
2. 熟练驾驭新版 CKA 三大高频新增板块：**Gateway API**（含迁移与排障）、**Helm v4 / Kustomize** 与 **CRD / Operator 排查**
3. 按 CKA 五大域对照考前冲刺速查表，完成 etcd 备份恢复、kubeadm 升级、RBAC、NetworkPolicy、存储与排障全链路覆盖
4. 配置极速答题环境（`kuberc` / shell alias / Vim / tmux / `dry-run` / `jsonpath` / `custom-columns`）
5. 避开 v1.37→v1.38 的高频版本与命令行参数陷阱，执行 4–6 周科学双证备考冲刺计划
6. 对照 **CKAD（v1.37）五大能力域与 24 项考点映射**，厘清 CKA vs CKAD 差异，熟练运用镜像构建导出、Job/CronJob、多容器模式、原生蓝绿/金丝雀、API 弃用排查、CRD 查询、`SecurityContext`/`Capabilities` 与 `kubectl create ingress` 速写卡

---

## 25.1 新版 CKA 考试概览与环境规则

### 25.1.1 考试核心参数（2026/2027）

| 项目 | 规则说明 |
|:---|:---|
| **考试形式** | **100% 在线实操**（远程监考，在真实 Kubernetes 集群终端执行任务，无选择题） |
| **时长与题量** | **2 小时（120 分钟）**，通常 **15–20 道题**（常见 16–17 题，每题标明权重百分比） |
| **及格线与有效期** | **66%** 通过；证书有效期 **2 年**（报名费包含 1 次免费补考 + 2 次 Killer.sh 模拟） |
| **Kubernetes 版本** | **v1.37**（v1.38 已于 2026 年 12 月 16 日发布，LF 通常在发版后 4–8 周内切换，考前以官方 FAQ 为准） |
| **交付平台** | **PSI Secure Browser**（内嵌 Ubuntu Linux 远程桌面：终端 + 允许白名单的 Firefox 浏览器） |
| **评分机制** | 按集群最终状态与要求文件自动判分——**存在部分得分（Partial Credit）** |

### 25.1.2 PSI 浏览器允许查阅的官方资料（不再是“纯盲考”！）

新版考试环境并非完全断网盲考，PSI 远程桌面内置浏览器允许访问以下**官方白名单域名**（禁止打开外部搜索引擎结果或个人笔记）：

- `https://kubernetes.io/docs`（**支持站内搜索**，可查阅 YAML 示例与命令行参考）
- `https://kubernetes.io/blog`
- `https://helm.sh/docs`（Helm v4 / v3 文档参考）
- `https://gateway-api.sigs.k8s.io`（Gateway API 规范、`HTTPRoute` / `ReferenceGrant` 示例）
- 题面 Quick Reference 框内直接附带的官方链接

> 🎯 **查文档纪律：先用本地 `kubectl explain`，复杂 YAML 再翻浏览器**
> 浏览器开在远程桌面里，网络渲染略慢于本机。**简单字段（如探针、容忍、volumeClaimTemplates）优先敲 `kubectl explain`**，只需 1 秒；需要完整骨架（如 `NetworkPolicy`、`Gateway` + `HTTPRoute`、`ValidatingAdmissionPolicy`）再打开白名单文档直接复制模板修改！


### 25.1.3 远程桌面与多集群操作铁律

- **多集群上下文切换**：几乎每道题开头都给出类似 `kubectl config use-context k8s-c1-H`，**切错集群 = 整题 0 分**！
- **SSH 节点规则（禁止嵌套 SSH）**：需要上某节点执行 `kubeadm`、`systemctl` 或 `etcdctl` 时，先从 `base` 机 `ssh <node>`，做完务必 **`exit` 退回 `base` 机**，再 SSH 到下一题的节点；**绝对不要在 `base` 机上执行 `reboot`**！
- **快捷键差异**：终端内复制/粘贴是 **`Ctrl+Shift+C` / `Ctrl+Shift+V`**；浏览器内是 `Ctrl+C` / `Ctrl+V`；关闭浏览器标签页用 **`Ctrl+Alt+W`**（避免误触 `Ctrl+W` 触发浏览器拦截）。
- **预装工具**：任务节点通常预装 `kubectl`（带 `k` 别名与补全）、`jq`、`yq`、`curl`、`wget`、`tmux`、`vim`/`nano`。

---

## 25.2 新版三大高频增量考点专项速查 ⭐

2025 年 2 月改版后延续至今的新版 CKA 考纲，在传统运维题之外重点新增并强化了以下三大实操方向：

### 25.2.1 Gateway API 专项（3–5 题高频！）

随着社区 `ingress-nginx` 于 **2026 年 3 月 24 日归档退役**，考场高频出现：**从存量 Ingress 迁移至 Gateway API、创建 `Gateway` + TLS 监听、编写 `HTTPRoute` 路径/Header/权重分流、跨命名空间 `ReferenceGrant` 授权以及排障**。

**考场 30 秒速写模板（`Gateway` + `HTTPRoute` + `ReferenceGrant`）**：

```yaml
# 1. Gateway（运维层：监听端口、hostname、TLS 终止、允许挂载的 Namespace）
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: web-gateway
  namespace: gateway-ns
spec:
  gatewayClassName: envoy                 # 题目会指定，先 kubectl get gatewayclass 确认！
  listeners:
  - name: https
    protocol: HTTPS
    port: 443
    hostname: "app.example.com"
    tls:
      mode: Terminate
      certificateRefs:
      - kind: Secret
        name: app-tls
    allowedRoutes:
      namespaces:
        from: All                         # 或 Selector（按题面要求选 Same / All / Selector）
---
# 2. HTTPRoute（业务层：域名/路径/Header 匹配与权重分流）
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: web-route
  namespace: app-ns
spec:
  parentRefs:
  - name: web-gateway
    namespace: gateway-ns                 # 跨命名空间绑定 Gateway 必须显式写 namespace！
  hostnames:
  - "app.example.com"
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /api
    backendRefs:
    - name: api-v1-svc
      port: 80
      weight: 80
    - name: api-v2-svc
      port: 80
      weight: 20
---
# 3. ReferenceGrant（当 HTTPRoute 引用另一个 Namespace 的 Service/Secret 时必配！）
apiVersion: gateway.networking.k8s.io/v1beta1
kind: ReferenceGrant
metadata:
  name: allow-route-to-secret
  namespace: secret-ns                    # 建在【被引用目标资源】所在的命名空间！
spec:
  from:
  - group: gateway.networking.k8s.io
    kind: Gateway
    namespace: gateway-ns
  to:
  - group: ""
    kind: Secret
```

**Ingress → Gateway API 考场快速对照表**：

| 传统 Ingress 字段 | Gateway API 等价写法 | 考场易错点 |
|:---|:---|:---|
| `spec.ingressClassName` | `Gateway.spec.gatewayClassName` | 先 `kubectl get gatewayclass` 抄准名字 |
| `spec.tls[].hosts / secretName` | `Gateway.spec.listeners[].tls.certificateRefs` | 跨 ns 引用 TLS Secret 需配 `ReferenceGrant` |
| `spec.rules[].host` | `HTTPRoute.spec.hostnames[]` | 若 `Gateway` 设了 `hostname`，二者必须匹配或为子域 |
| `paths[].pathType: Prefix` | `matches[].path.type: PathPrefix` | 注意拼写：`PathPrefix`（不是 `Prefix`） |
| `nginx.ingress.../canary-weight` | `backendRefs[].weight` | 原生字段，无需任何厂商 Annotation |

**Gateway API 排障命令（必看 `Status.Conditions`）**：

```bash
kubectl get gatewayclass,gateway,httproute -A
kubectl describe gateway web-gateway -n gateway-ns
kubectl describe httproute web-route -n app-ns
```

- **`Accepted: False`** → 检查 `parentRefs` 名字/命名空间是否正确、`allowedRoutes.namespaces` 是否放行、`hostname` 是否冲突。
- **`ResolvedRefs: False`** → 检查后端 Service 名/端口是否拼错、跨命名空间引用是否漏建 **`ReferenceGrant`**、TLS Secret 是否存在。
- **`Programmed: False`** → 检查底层 Gateway 控制器 Pod 是否处于 `Running` 并查看控制器日志。

### 25.2.2 Helm v4 与 Kustomize 实操考点

新版考纲明确要求会用 **Helm** 和 **Kustomize** 安装/管理集群应用与插件：

```bash
# Helm 常用高频操作
helm repo add <别名> <URL> && helm repo update
helm search repo <关键词> --versions
helm show values <repo/chart> > values.yaml        # 导出默认 values 查看参数名
helm template <rel> <chart> -f values.yaml         # 安装前预渲染检查
helm upgrade --install <rel> <chart> -n <ns> --create-namespace -f values.yaml
helm list -A
helm rollback <rel> <rev> -n <ns>                  # 升级失败回滚
helm uninstall <rel> -n <ns>

# 注意：Helm v4 新增/变更参数
#   --rollback-on-failure （替代旧版 --atomic）
#   --force-replace       （替代旧版 --force）
#   helm registry login ghcr.io （仅纯域名，不带 https://）

# Kustomize 高频操作（无需额外装 CLI，kubectl 内置 -k）
kubectl kustomize overlays/prod                    # 预览最终 YAML
kubectl apply -k overlays/prod                     # 直接应用 overlay
kubectl delete -k overlays/prod
```

> 🎯 **考场常见 Helm 题套路**
> 题目往往要求“只渲染模板导出到指定文件，不要实际安装”（用 **`helm template ... --namespace <ns> > /path/out.yaml`**），或者“使用指定版本号安装/升级某个 Chart 并定制 values 参数”（务必核对 `--version` 与 `-n <ns>`）。


### 25.2.3 CRD 与 Operator 排查考点

考场常考“查看集群已装 CRD、提取某个 CRD 的字段文档到指定文件、查找 Operator 管理的自定义资源或排查 Operator 不生效原因”：

```bash
# ① 列出集群所有 CRD 并筛选目标组
kubectl get crd | grep -i <关键词>
kubectl api-resources --api-group=<api-group>

# ② 提取 CRD 字段说明保存到考题指定文件（非常高频！）
kubectl explain <cr-name>.spec.<field> --recursive > /root/cr-spec.txt

# ③ 排查 CR 为什么卡住不生效
kubectl get <cr-plural> -A
kubectl describe <cr-kind> <cr-name> -n <ns>       # 首看 Status / Conditions / Events
kubectl get pods -A | grep -i <operator关键词>      # 找到控制器 Pod
kubectl logs -n <op-ns> <operator-pod> --tail=100  # 读 Reconcile 报错栈
```

---

## 25.3 五大域考前冲刺速查表（对齐全书第 1–23 章 & 实验 01–23）

| 考核域（官方权重） | 必背高频考点与核心命令 | 对应教材 / 实验 |
|:---|:---|:---|
| **域 1：集群架构、安装与配置（25%）** | 控制面星型通信、核心端口（`6443`/`2379`/`10250`）；`kubeadm init/join` 与 `kubeadm token create --print-join-command`；**etcd 备份与恢复（必考）**；`kubeadm upgrade plan/apply`（v1.37→v1.38）；`kubeadm certs check-expiration/renew`；HA 控制面与外部/堆叠 etcd；**RBAC**（`create role/clusterrole/rolebinding` + `auth can-i`）；**Helm / Kustomize**；**CRD / Operator**；静态加密 `EncryptionConfiguration` | 第 2–3、12–14、18、21–22 章；实验 03、12–14、18、21–22 |
| **域 2：工作负载与调度（15%）** | Deployment 滚动更新/回滚（`rollout status/undo`）；DaemonSet / StatefulSet / Job / CronJob；**原生 Sidecar（`initContainers[].restartPolicy: Always`）**；探针三件套 + `preStop`；资源 `requests`/`limits` 与 **原地垂直扩缩（v1.38 GA）**；`nodeSelector` / 亲和与反亲和 / 污点容忍；`ConfigMap`/`Secret` 挂载；**HPA**（`kubectl autoscale --cpu=60%`） | 第 4–8 章；实验 04–08 |
| **域 3：服务与网络（20%）** | Service 四类型 + Headless + **`EndpointSlice`**；`kube-proxy`（`iptables`/`IPVS`/`nftables`）；**Gateway API（`GatewayClass`/`Gateway`/`HTTPRoute`/`ReferenceGrant` 3–5 题高频）**；存量 Ingress（`ingressClassName` + `tls`）与迁移；**NetworkPolicy**（严防 AND vs OR 短横线陷阱、Egress 放行 `53/UDP+TCP`）；CoreDNS 跨 ns 解析（`<svc>.<ns>.svc`） | 第 9–10 章；实验 09–10 |
| **域 4：存储（10%）** | PV / PVC 静态绑定（容量 / AccessMode / `storageClassName: ""` 匹配）；动态供应 **`StorageClass`**（默认类注解、`volumeBindingMode: WaitForFirstConsumer`、CSI）；`emptyDir` / `hostPath` / NFS 边界与回收策略（`Retain` vs `Delete`） | 第 11 章；实验 11 |
| **域 5：故障排查（30% · 第一重）** | 分层排障三板斧：`describe`（Events）/ `logs --previous` / `get events --sort-by=.lastTimestamp`；控制面故障（`/etc/kubernetes/manifests/*.yaml`、`/var/log/pods/`）；节点 `NotReady`（`systemctl status kubelet containerd`、`journalctl -u kubelet -f`）；`CrashLoopBackOff`（退出码 `137`/`143`/`1`）、`ImagePullBackOff`；Service 后端空、DNS 不通、PVC `Pending`、RBAC `Forbidden`、**Gateway API / Operator 故障** | 第 19–20 章；实验 20 |

> 💡 **分数权重真相：拿下域 5 + 域 1 = 锁定 55% 基本盘！**
> 备考最后两周，时间投入比例应当与官方权重对齐：**故障排查（30%）+ 集群运维与安装配置（25%）+ Gateway API 与网络（20%）= 75%**。把 [实验 20](../manual/20-troubleshooting.md)、[实验 18](../manual/18-cluster-maintenance.md) 与 [实验 09](../manual/09-service-and-dns.md) / [实验 10](../manual/10-gateway-ingress-networkpolicy.md) 刷到闭眼敲命令的熟练度，通过考试就稳了大半。


---

## 25.4 极速答题技巧（把 2 小时榨出 3 小时效率）

### 25.4.1 开考前 2 分钟：一次性初始化环境（`alias` + `kuberc` + `vim`）

一进终端，先花 90 秒配好高频环境变量与编辑习惯，后面 16 道题每题都能省下 30–60 秒：

```bash
# ① 核心环境变量与缩写（按需求写入 ~/.bashrc 后 source）
export do="--dry-run=client -o yaml"
export now="--force --grace-period=0"
alias k=kubectl
alias kgp="kubectl get pods -o wide"
alias kgn="kubectl get nodes -o wide"

# ② Vim 缩进神配（写 YAML 零缩进事故！）
cat <<'EOF' >> ~/.vimrc
set tabstop=2
set shiftwidth=2
set expandtab
set autoindent
set nu
EOF
```

**`kuberc`（Kubernetes v1.38 正式转正 GA）**：如果你在本地或支持 v1.38 的集群练习，还可以使用官方标准偏好配置文件 `~/.kube/kuberc` 定义默认参数与别名（例如默认 `kubectl delete` 开启 `--interactive` 防误删、配置常用子命令短别名），替代脆弱的 shell 包装脚本：

```yaml
# ~/.kube/kuberc（v1.38 GA 示例：自定义别名与安全默认参数）
apiVersion: kubectl.config.k8s.io/v1beta1
kind: Preference
aliases:
- name: getn
  command: get
  appendArgs: ["nodes", "-o", "wide"]
defaults:
- command: apply
  options:
  - name: server-side
    default: "false"
```

### 25.4.2 `--dry-run=client -o yaml` 骨架速成（禁止从零手写！）

```bash
k run nginx --image=nginx:1.27 --port=80 $do > pod.yaml
k create deploy web --image=nginx:1.27 --replicas=3 $do > web.yaml
k create job myjob --image=busybox:1.36 $do -- sh -c "echo ok" > job.yaml
k create cronjob mycj --image=busybox:1.36 --schedule="*/5 * * * *" $do -- date > cj.yaml
k create svc clusterip web-svc --tcp=80:80 $do > svc.yaml
k create sa app-sa -n prod $do > sa.yaml
k create role pod-reader --verb=get,list,watch --resource=pods,pods/log -n default $do > role.yaml
k create rolebinding pr-bind --role=pod-reader --serviceaccount=default:app-sa -n default $do > rb.yaml
```

### 25.4.3 `jsonpath`、`custom-columns` 与排序速查

考场几乎必出 1–2 道“提取节点 IP / 按重启次数排序 Pod / 输出指定格式到文件”的题目：

```bash
# ① 提取所有节点 InternalIP（换行输出）
k get nodes -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.status.addresses[?(@.type=="InternalIP")].address}{"\n"}{end}'

# ② 提取所有 Pod 名称与所在节点（custom-columns 更直观不易写错！）
k get pods -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,NODE:.spec.nodeName --no-headers

# ③ 按创建时间 / 重启次数排序事件与 Pod
k get events -A --sort-by='.lastTimestamp'
k get pods -A --sort-by='.status.containerStatuses[0].restartCount'

# ④ 排查 JSON 路径结构（忘了字段名就先看全量 JSON 前几行）
k get node <node名> -o json | jq '.status.addresses'
```

### 25.4.4 `tmux` 分屏与 2 小时时间分配策略

**`tmux` 速查**：`Ctrl+b` 后按 `%` 左右分屏、`"` 上下分屏、方向键切屏——左屏执行排查命令，右屏开 Vim 编辑 YAML，效率翻倍。

```mermaid
flowchart LR
    S["① 开考 0–2 min\n配置 vim / $do / alias\n通览题目难度"] --> P1["② 第一轮 2–70 min\n先做高把握题 & 高权重题\n（每题严格控时 ≤ 7 min）"]
    P1 --> P2["③ 第二轮 70–105 min\n集中攻坚标记的难题\n（kubeadm / 网络排查 / Gateway）"]
    P2 --> CHK["④ 终盘复查 105–120 min\n核对 context、Namespace、输出文件\n确保对象 Ready / 节点正常"]

    style S fill:#F1F5F9,stroke:#475569
    style P1 fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style P2 fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
    style CHK fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
```

> ⚠️ **考场三大保命纪律**
>
> 1. **先切 `context` 再敲命令**：每题第一行永远是 `kubectl config use-context <题目指定>` + `kubectl get nodes` 验证。
> 2. **卡住 5 分钟立刻 Mark 跳过**：不要为一道 4% 的偏题烧掉 20 分钟，后面可能有两道 8% 的送分题。
> 3. **留 15 分钟复查结果**：检查题面要求写入 `/root/*.txt` 或 `/opt/*.yaml` 的文件是否非空、拼写准确、无多余提示文字；做完 `apply` 必须 `kubectl get` 确认真正生效。


---

## 25.5 常见版本陷阱与高频扣分项（v1.37→v1.38）

### 25.5.1 命令行与版本语法差异（对照旧教程必改！）

| 旧教程常见写法 | v1.37 / v1.38 正确做法 | 错误后果 / 说明 |
|:---|:---|:---|
| `kubectl exec -it pod bash` | **`kubectl exec -it pod -- bash`** | 缺少 `--` 分隔符导致参数解析告警或报错 |
| `kubectl autoscale deploy web --cpu-percent=60` | **`kubectl autoscale deploy web --cpu=60% --min=1 --max=5`** | `--cpu-percent` 已弃用，新版统一用 `--cpu=<百分比>` |
| `kubectl run web --image=nginx --requests=cpu=100m` | 不支持，需用 `--dry-run=client -o yaml` 后在 YAML 中加 `resources` | 报 `unknown flag: --requests` |
| 找 SA 长期 Token Secret | **`kubectl create token <sa> -n <ns>`** | v1.24+ 默认不再自动生成长期 SA Token Secret |
| `kubectl create pvc ...` | 无此子命令，一律用 YAML 创建 | 报 `unknown command` |
| `kubectl run` 创建 Deployment | `kubectl run` **只创建裸 Pod**；Deployment 用 `kubectl create deployment` | 语义错误导致副本与控制器不符 |
| 假定 SPDY 端口转发 | **v1.38 `kubectl` 流式命令默认且强制使用 WebSockets** | 代理/防火墙需放行 WebSocket Upgrade 头部 |
| 安装 `ingress-nginx` | 社区已于 **2026-03-24 退役**，新建与新题改用 **Gateway API（Envoy Gateway）** | 不再接收安全补丁，不适配新版 K8s |
| `helm upgrade --atomic` / `--force` | Helm v4 改用 **`--rollback-on-failure`** / **`--force-replace`** | 旧参数在 v4 中打印弃用告警 |
| `helm registry login https://ghcr.io/org` | Helm v4 改用 **`helm registry login ghcr.io`** | 传协议头或路径直接报错 |

### 25.5.2 考场 7 大高频无声扣分项

1. **忘记加 `-n <namespace>`**：对象静默建在了 `default` 而非题目指定的命名空间。
2. **`selector` 与 Pod 标签拼写不一致**：Service 的 `EndpointSlice` 为空（`ENDPOINTS: <none>`），导致流量全挂。
3. **RBAC `apiGroups` 填错**：核心组资源（Pod、Service、ConfigMap、Secret、PVC）的 `apiGroups` 是 **`[""]`**（空字符串），不是 `["core"]` 或 `["v1"]`；Deployment 是 `["apps"]`。
4. **NetworkPolicy 短横线 `-` 写错**：同一个 `-` 下同时写 `namespaceSelector` 与 `podSelector` 是 **AND**，拆成两个 `-` 变成 **OR**；启用 `Egress` 时漏放行 `53/UDP` + `53/TCP` 导致 DNS 瘫痪。
5. **PV/PVC `storageClassName` 陷阱**：集群存在默认 StorageClass 时，若题目要求“静态绑定指定 PV”，必须在 PVC 中匹配 PV 的 `storageClassName`（无 SC 时显式写 **`storageClassName: ""`**）。
6. **镜像名与 Tag 抄错**：题目要求 `nginx:1.27` 就不要写成 `nginx` 或 `nginx:latest`（Tag 直接影响拉取策略与判分）。
7. **etcd 恢复后忘记等静态 Pod 重启或写错 `data-dir`**：务必确认恢复时修改了 `etcd.yaml` 中的 `--data-dir` 或已完整替换 `/var/lib/etcd` 且权限正确，最后用 `kubectl get nodes,pods -A` 实测恢复成功。

---

## 25.6 考场高频排障与 YAML 速写卡

### 25.6.1 域 5（30%）高频故障“症状 → 第一条命令 → 根因”速查

| 症状 / 报错 | 第一条定位命令 | 高频根因与修复要点 |
|:---|:---|:---|
| **节点 `NotReady`** | `ssh <node>` 后 `systemctl status kubelet containerd` | `kubelet` 服务停止、证书过期、`containerd` `SystemdCgroup` 不匹配或 CNI Pod 挂掉（看 `journalctl -u kubelet -n 50`） |
| **控制面失联（Connection refused `6443`）** | `crictl ps -a` / 查 `/etc/kubernetes/manifests/*.yaml` | 静态 Pod YAML 参数拼错（如 `--etcd-servers`、证书路径错）、`/var/log/pods/` 查报错日志后修正（kubelet 自动重建） |
| **`CrashLoopBackOff`** | `kubectl logs <pod> --previous` | 启动命令错、配置/Secret 缺失、退出码 `137`（OOMKilled → 调大内存 `limits`）、`143`（SIGTERM） |
| **`ImagePullBackOff`** | `kubectl describe pod <pod>` | 镜像名/Tag 拼错、私有仓库缺 `imagePullSecrets` 或仓库不可达 |
| **`Pending`（无事件或 FailedScheduling）** | `kubectl describe pod <pod>` | 节点资源不足、缺 `toleration`、`nodeSelector`/亲和性不匹配、`Pod` 绑定的 PVC 仍为 `Pending` |
| **Service 流量不通** | `kubectl get endpointslice -l kubernetes.io/service-name=<svc>` | 后端为空 → 90% 是 `selector` 标签拼错或 `readinessProbe` 失败；后端正常 → 查 `targetPort` 与 `NetworkPolicy` |
| **DNS 解析超时** | 临时 Pod 内 `nslookup <svc>.<ns>.svc` | `coredns` Pod 异常、跨命名空间只写了短服务名，或 `Egress` NetworkPolicy 漏放行 `53/UDP+TCP` |
| **`HTTPRoute` 404/不生效** | `kubectl describe httproute <name> -n <ns>` | `Accepted: False`（`parentRefs`/`hostname`/`allowedRoutes` 错）或 `ResolvedRefs: False`（缺 `ReferenceGrant` / Service 拼错） |
| **PVC 长期 `Pending`** | `kubectl describe pvc <name> -n <ns>` | 容量/AccessMode/`storageClassName` 与 PV 不匹配，或 StorageClass 为 `WaitForFirstConsumer`（正常，需绑定 Pod 后才会变 `Bound`） |
| **`Forbidden`（RBAC 403）** | `kubectl auth can-i <verb> <res> --as=... -n <ns>` | Role/ClusterRole 漏 `verb` 或 `apiGroups` 错写（核心组须为 `""`）、Binding 命名空间错 |

### 25.6.2 考场三大高频 YAML 速写骨架

**骨架 A：静态绑定 PV + PVC（注意 `storageClassName: ""`！）**

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: pv-log
spec:
  capacity:
    storage: 2Gi
  accessModes: ["ReadWriteOnce"]
  storageClassName: ""
  hostPath:
    path: /mnt/data
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: pvc-log
  namespace: default
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: ""                    # 存在默认 SC 时必须显式写 "" 才能静态绑定无 SC 的 PV！
  resources:
    requests:
      storage: 2Gi
```

**骨架 B：原生 Sidecar 容器（`initContainers[].restartPolicy: Always`，v1.33+ GA）**

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: app-with-sidecar
spec:
  initContainers:
  - name: log-sidecar
    image: busybox:1.36
    restartPolicy: Always                 # 声明为原生 Sidecar：随主容器常驻运行、共享卷
    command: ["sh", "-c", "tail -F /var/log/app.log"]
    volumeMounts:
    - name: logs
      mountPath: /var/log
  containers:
  - name: app
    image: nginx:1.27
    volumeMounts:
    - name: logs
      mountPath: /var/log
  volumes:
  - name: logs
    emptyDir: {}
```

**骨架 C：NetworkPolicy 精准隔离（AND vs OR + DNS 出口放行）**

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: api-netpol
  namespace: prod
spec:
  podSelector:
    matchLabels:
      app: api
  policyTypes: ["Ingress", "Egress"]
  ingress:
  - from:
    - namespaceSelector:                  # 同一个 "-" 下同时写 ns + pod = AND！
        matchLabels:
          kubernetes.io/metadata.name: frontend
      podSelector:
        matchLabels:
          role: web
    ports:
    - protocol: TCP
      port: 8080
  egress:
  - to:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: kube-system
      podSelector:
        matchLabels:
          k8s-app: kube-dns
    ports:
    - protocol: UDP
      port: 53
    - protocol: TCP
      port: 53
```

---

## 25.7 CKAD 专项冲刺指南（v1.37 官方大纲） ⭐

CKAD（Certified Kubernetes Application Developer）面向**云原生应用开发与交付工程师**，重点考察“集群已经搭好，如何高效构建、配置、发布、暴露与观测应用”。本节基于 CNCF 官方最新 **CKAD（v1.37）** 考纲整理，与前文 CKA 指南无缝衔接，助你一套知识体系通吃双证。

### 25.7.1 五大能力域权重与 24 项考点全书映射

| 能力域（CNCF 官方权重） | 考核聚焦 | 考点数 |
|:---|:---|:---:|
| **域 1：Application Design and Build（应用设计与构建 · 20%）** | 容器镜像构建与优化、工作负载选型、多容器 Pod 模式、持久与临时卷 | 4 项 |
| **域 2：Application Deployment（应用部署 · 20%）** | 原生蓝绿/金丝雀策略、Deployment 滚动更新与回滚、Helm、Kustomize | 4 项 |
| **域 3：Application Observability and Maintenance（应用可观测性与维护 · 15%）** | API 弃用迁移、探针与健康检查、CLI 资源监控、容器日志与故障排查 | 5 项 |
| **域 4：Application Environment, Configuration and Security（应用环境、配置与安全 · 25% · 第一重）** | CRD/Operator、认证鉴权与准入、`requests`/`limits`/配额、ConfigMap、Secret、SA、`SecurityContext`/Capabilities | 8 项 |
| **域 5：Services and Networking（服务与网络 · 20%）** | NetworkPolicy 基础隔离、Service 访问与排障、Ingress 规则暴露 | 3 项 |

> 💡 **核心认知：CKAD 五域合计 24 项官方考点，85% 集中在“配置安全 + 构建 + 部署 + 网络”**
> 不同于 CKA 把 55% 压在“故障排查 + 集群运维”，CKAD 权重分布非常均衡：仅 `Application Environment, Configuration and Security` 占 25%，其余三域各 20%，`Observability and Maintenance` 占 15%。其中约 **75%–80% 内容与 CKA 重叠**，真正的增量只有**镜像构建与导出、多容器 Ambassador/Adapter、原生蓝绿/金丝雀、API 弃用迁移、应用级 `SecurityContext`/Capabilities 与 `Ingress` 规则**这 6 块。


**CNCF CKAD（v1.37）全部 24 项考点 → 全书章节 / 实验 Lab 速查映射表**：

| # | 所属域 | CNCF 官方考点（Competency） | 对应教材章节 | 配套实验 / Lab |
|:---:|:---|:---|:---|:---|
| 1 | 设计与构建 (20%) | Define, build and modify container images（定义、构建与修改容器镜像） | 第 1 章 §1.2 | 实验 01（Lab 1–4） |
| 2 | 设计与构建 (20%) | Choose and use the right workload resource（选择正确工作负载：Deployment/DaemonSet/CronJob 等） | 第 5 章 | 实验 05（Lab 1、3、5–7） |
| 3 | 设计与构建 (20%) | Understand multi-container Pod design patterns（多容器 Pod 设计模式：sidecar/init/adapter/ambassador） | 第 4 章 §4.1.3 | 实验 04（Lab 3、11、13、14） |
| 4 | 设计与构建 (20%) | Utilize persistent and ephemeral volumes（使用持久卷与临时卷） | 第 11 章 | 实验 11（Lab 1–4） |
| 5 | 应用部署 (20%) | Use Kubernetes primitives to implement common deployment strategies（原生蓝绿/金丝雀发布） | 第 5 章 §5.2.4 | 实验 05（Lab 9） |
| 6 | 应用部署 (20%) | Understand Deployments and how to perform rolling updates（Deployment 滚动更新与回滚） | 第 5 章 | 实验 05（Lab 1–2、8） |
| 7 | 应用部署 (20%) | Use the Helm package manager to deploy existing packages（使用 Helm 部署与管理应用包） | 第 21 章 | 实验 21（Lab 1–2） |
| 8 | 应用部署 (20%) | Kustomize（使用 Kustomize 管理多环境配置） | 第 21 章 | 实验 21（Lab 3） |
| 9 | 可观测与维护 (15%) | Understand API deprecations（理解 API 弃用与清单迁移） | 第 18 章 | 实验 18（Lab 5） |
| 10 | 可观测与维护 (15%) | Implement probes and health checks（实现探针与健康检查） | 第 4 章 | 实验 04（Lab 8–9）、实验 20（Lab 8） |
| 11 | 可观测与维护 (15%) | Use built-in CLI tools to monitor Kubernetes applications（使用内置 CLI 监控应用资源） | 第 7、19 章 | 实验 07（Lab 1）、`kubectl top` |
| 12 | 可观测与维护 (15%) | Utilize container logs（利用容器日志定位问题） | 第 19–20 章 | 实验 20（Lab 1–2） |
| 13 | 可观测与维护 (15%) | Debugging in Kubernetes（Kubernetes 应用故障排查） | 第 20 章 | 实验 20（Lab 1–2、4、6） |
| 14 | 环境配置安全 (25%) | Discover and use resources that extend Kubernetes (CRD, Operators)（发现并使用 CRD 与 Operator） | 第 22 章 | 实验 22（Lab 1–3） |
| 15 | 环境配置安全 (25%) | Understand authentication, authorization and admission control（理解认证、授权与准入控制） | 第 12–13 章 | 实验 12（Lab 4–5、7）、实验 13（Lab 2、4） |
| 16 | 环境配置安全 (25%) | Understand requests, limits, quotas（理解请求、限制与资源配额） | 第 7 章 | 实验 07（Lab 3–4） |
| 17 | 环境配置安全 (25%) | Understand ConfigMaps（理解与使用 ConfigMap） | 第 8 章 | 实验 08（Lab 1–3、6–7） |
| 18 | 环境配置安全 (25%) | Define resource requirements（为容器定义资源需求） | 第 4、7 章 | 实验 04（Lab 10、12）、实验 07（Lab 7） |
| 19 | 环境配置安全 (25%) | Create & consume Secrets（创建与消费 Secret） | 第 8 章 | 实验 08（Lab 4–5、8） |
| 20 | 环境配置安全 (25%) | Understand ServiceAccounts（理解与绑定 ServiceAccount） | 第 12 章 | 实验 12（Lab 3、5、7） |
| 21 | 环境配置安全 (25%) | Understand Application Security (SecurityContexts, Capabilities, etc.)（应用安全上下文与内核能力） | 第 13 章 | 实验 13（Lab 1） |
| 22 | 服务与网络 (20%) | Demonstrate basic understanding of NetworkPolicies（掌握 NetworkPolicy 隔离基础） | 第 10 章 | 实验 10（Lab 2–3） |
| 23 | 服务与网络 (20%) | Provide and troubleshoot access to applications via services（通过 Service 暴露与排查应用访问） | 第 9 章 | 实验 09（Lab 1–4）、实验 20（Lab 4） |
| 24 | 服务与网络 (20%) | Use Ingress rules to expose applications（使用 Ingress 规则暴露应用） | 第 10 章 | 实验 10（Lab 4，Traefik） |

> 补强实验直达：CKAD 专项增量实验请重点练习 [实验 01（容器镜像构建与导出）](../manual/01-container-image-build.md)、[实验 04（Pod 多容器模式）](../manual/04-pod.md)、[实验 05（原生蓝绿/金丝雀）](../manual/05-workload-controllers.md)、[实验 10（Ingress + TLS）](../manual/10-gateway-ingress-networkpolicy.md)、[实验 18（API 弃用迁移）](../manual/18-cluster-maintenance.md) 与 [实验 22（CRD 与 Operator）](../manual/22-crd-operator-gitops.md)。

### 25.7.2 CKA vs CKAD 差异对照表（共同点、独有考点与答题节奏）

| 对比维度 | CKA（集群管理员） | CKAD（应用开发者） |
|:---|:---|:---|
| **角色视角** | 平台 / SRE / 集群运维（搭集群、保稳定、救故障） | 应用开发 / DevOps（打包应用、编排配置、发布暴露） |
| **共同考试参数** | 120 分钟、15–20 题、66% 及格、有效期 2 年、1 次免费补考 + 2 次 Killer.sh、同一套 PSI 浏览器与官方白名单文档（§25.1.2） | 同左（题量通常偏 **16–19 题**，单题体量略小但节奏更紧） |
| **共同核心考点** | Pod/Deployment/StatefulSet/DaemonSet/Job/CronJob、ConfigMap/Secret、PV/PVC、Service/CoreDNS/NetworkPolicy、RBAC/SA、探针/日志/排障、Helm/Kustomize、CRD 基础查询 | 同左（约占两门考试 **75%–80%** 的共同知识底座） |
| **CKA 独有重点** | `kubeadm` 安装与升级、etcd 快照备份恢复、HA 控制面与证书续期、节点 `NotReady`/kubelet/静态 Pod 排障、Gateway API 大比重迁移、StorageClass 运维 | 通常**不考**（无需进控制面改 `/etc/kubernetes/manifests/` 或做 etcd 恢复） |
| **CKAD 独有重点** | 极少直接考镜像构建或应用级细粒度发布策略 | Dockerfile 构建与 OCI tar 导出、多容器 Ambassador/Adapter、原生蓝绿/金丝雀、API 弃用清单迁移、`SecurityContext` + `Capabilities`、`ResourceQuota`/`LimitRange`、`Ingress` 速写 |
| **时间分配与节奏** | **“重排查、防陷落”**：大权重排障/etcd/升级题单题常需 **8–12 min**，其余小题 **4–6 min**；卡 5 min 立即跳过 | **“拼手速、零手误”**：单题平均 **6–7 min**，几乎每题都涉及写/改 YAML 或命令式生成；`--dry-run=client -o yaml` 与 Vim 熟练度直接决定是否能做完 |
| **双证推荐顺序** | 已有运维经验可先考 CKA，考完只需 **2–3 周**补齐 CKAD 6 块增量考点即可连考 | 零基础或开发背景推荐**先考 CKAD** 建立手感，再补 `kubeadm`/etcd/排障拿下 CKA |

```mermaid
flowchart LR
    CKA["CKA 独有重点\nkubeadm 升级 · etcd 恢复\n控制面/节点排障 · Gateway API 迁移\nHA 证书 · StorageClass 运维"]
    CORE["双证共同底座（约 75%–80%）\n核心工作负载 · ConfigMap/Secret · PV/PVC\nService/CoreDNS/NetworkPolicy · RBAC/SA\n探针/日志/排障 · Helm/Kustomize · CRD 查询"]
    CKAD["CKAD 独有重点\nDockerfile/OCI tar · 多容器全模式\n原生蓝绿/金丝雀 · API 弃用迁移\nSecurityContext/Capabilities · Ingress 速写"]

    CKA --> CORE
    CKAD --> CORE

    style CKA fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style CORE fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style CKAD fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
```

> 读图要点：备考双证不必“两套书从头刷两遍”。中间绿色共同底座覆盖两门考试约 75%–80% 的核心内容，完成第一张证书后，只需定向攻克另一侧的独有重点清单即可实现高性价比双证通关。

### 25.7.3 CKAD 高频实操速写卡（8 张必背模板）

#### 卡 1：Dockerfile / `nerdctl`（+ `docker` 对照）构建与 OCI 归档导出

考场常见“给定源码目录与 Dockerfile，构建镜像并打 Tag，再导出为 OCI tar 归档文件”。本课程采用独立守护进程 `nerdctl` + `buildkitd` 为主线，同时附 `docker` 等价命令：

```dockerfile
# Dockerfile（非 root + 多阶段精简示例）
FROM golang:1.23-alpine AS builder
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /out/app .

FROM alpine:3.20
RUN adduser -D -u 10001 appuser
COPY --from=builder /out/app /usr/local/bin/app
USER 10001
ENV APP_ENV=prod
EXPOSE 8080
CMD ["/usr/local/bin/app"]
```

```bash
# 主线：nerdctl + buildkitd（直接对接 containerd）
nerdctl build -t my-app:1.0 .
nerdctl save -o /opt/my-app-1.0.tar my-app:1.0
# 导入到 Kubernetes 使用的 containerd k8s.io 命名空间（离线节点 Pod 设 imagePullPolicy: Never）
ctr -n k8s.io images import /opt/my-app-1.0.tar

# 等价对照：docker（dockerd）
docker build -t my-app:1.0 .
docker save -o /opt/my-app-1.0.tar my-app:1.0
# 若考题环境为 podman 且要求显式 OCI 归档格式
podman save --format=oci-archive -o /opt/my-app-oci.tar my-app:1.0
```

#### 卡 2：`CronJob` / `Job` 命令式生成与高频字段

```bash
# 一键生成骨架（切记先 dry-run 再补控制字段）
kubectl create job batch-job --image=busybox:1.36 --dry-run=client -o yaml -- sh -c "echo done; sleep 5" > job.yaml
kubectl create cronjob clean-cj --image=busybox:1.36 --schedule="*/10 * * * *" --dry-run=client -o yaml -- date > cj.yaml
```

**生成后高频手补字段速查**：

```yaml
# Job.spec 关键控制字段
completions: 3                 # 需要成功完成的 Pod 总数
parallelism: 2                 # 最大并发 Pod 数
backoffLimit: 4                # 失败重试上限（默认 6）
activeDeadlineSeconds: 60      # 整体超时秒数（超时直接终止）
ttlSecondsAfterFinished: 120   # 完成后自动清理秒数
# Job.spec.template.spec.restartPolicy 只能是 Never 或 OnFailure（禁止 Always！）

# CronJob.spec 关键控制字段
concurrencyPolicy: Forbid      # Allow | Forbid | Replace
startingDeadlineSeconds: 30    # 错过调度窗口后的宽限秒数
successfulJobsHistoryLimit: 3  # 保留成功历史 Job 数
failedJobsHistoryLimit: 1      # 保留失败历史 Job 数
```

#### 卡 3：多容器协作共享 `emptyDir`（Sidecar / Adapter / Ambassador）

同一 Pod 内所有容器共享**网络命名空间（`localhost`）**与**声明的 `volumes`**；考场最常考共享 `emptyDir` 日志目录（Sidecar 采集 / Adapter 格式转换）或本地端口代理（Ambassador）：

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: web-adapter
spec:
  containers:
  - name: app
    image: busybox:1.36
    command: ["sh", "-c", "while true; do echo \"$(date) ok\" >> /var/log/raw.log; sleep 5; done"]
    volumeMounts:
    - name: shared-logs
      mountPath: /var/log
  - name: adapter
    image: busybox:1.36
    command: ["sh", "-c", "tail -F /logs/raw.log | sed -u 's/^/[JSON-ADAPT] /'"]
    volumeMounts:
    - name: shared-logs
      mountPath: /logs
  volumes:
  - name: shared-logs
    emptyDir: {}               # 卷生命周期随 Pod 存在，两容器挂载路径可不同！
```

> 若考题要求“辅助容器必须先于主容器启动并常驻”，请改用 **`initContainers[].restartPolicy: Always`**（原生 Sidecar，见 §25.6.2 骨架 B）；若要求“通过 `localhost:<port>` 代理访问外部数据库”，则为 **Ambassador 模式**（无需共享卷，走回环网络）。

#### 卡 4：原生蓝绿部署与金丝雀发布（不依赖 Mesh / Gateway API）

```bash
# 蓝绿切换：app-blue 与 app-green 均带 app=web，各自带 version=blue / version=green
kubectl create deploy app-blue --image=nginx:1.26 --replicas=3 --dry-run=client -o yaml > blue.yaml
# （在 YAML 中补标签 app: web、version: blue；同法建 app-green 含 version: green）
# Service 初始指向 blue，验证 green Ready 后原子切流（零停机！）
kubectl patch svc web-svc -p '{"spec":{"selector":{"app":"web","version":"green"}}}'
# 一键回滚到 blue
kubectl patch svc web-svc -p '{"spec":{"selector":{"app":"web","version":"blue"}}}'

# 原生金丝雀（80% / 20%）：Service selector 只写 app: web（不写 version！）
# 稳定版 Deployment 设 4 副本（80%），金丝雀版 Deployment 设 1 副本（20%）
kubectl scale deploy app-blue --replicas=4
kubectl scale deploy app-green --replicas=1
```

> 选型区分：纯 K8s 原语金丝雀只能按**副本比例**近似分流（无法基于 Header/Cookie 灰度）；若题目要求“精准按权重 80/20 或请求头路由”，改用 **Gateway API `HTTPRoute` 的 `backendRefs[].weight`**（见 §25.2.1）。

#### 卡 5：API 弃用排查与旧清单迁移

```bash
# ① 查看当前集群支持的 API 版本与资源组
kubectl api-versions | grep -E "networking|batch|policy|autoscaling"
kubectl api-resources --namespaced=true | grep -E "cronjob|ingress|pdb|hpa"

# ② 查目标资源新版字段差异
kubectl explain cronjob.spec --api-version=batch/v1

# ③ 自动扫描与转换工具（若考场环境预装）
pluto detect-files -d ./manifests/
pluto detect-api-resources -o wide
kubectl-convert -f old-ingress.yaml --output-version networking.k8s.io/v1 > new-ingress.yaml
```

**CKAD 高频旧 → 新 `apiVersion` 速查**：

| 资源 | 已移除旧版本 | 现行标准版本（v1.37/v1.38） | 关键字段变更 |
|:---|:---|:---|:---|
| Ingress | `extensions/v1beta1`、`networking.k8s.io/v1beta1` | **`networking.k8s.io/v1`** | 必写 `pathType`，`backend.service.name/port.number` |
| CronJob | `batch/v1beta1` | **`batch/v1`** | 主结构不变，改 `apiVersion` 后校验字段 |
| PodDisruptionBudget | `policy/v1beta1` | **`policy/v1`** | 结构基本兼容 |
| HorizontalPodAutoscaler | `autoscaling/v2beta2` | **`autoscaling/v2`** | `metrics[].resource.target` 语法对齐 v2 |
| Deployment | `extensions/v1beta1`、`apps/v1beta1` | **`apps/v1`** | **必须显式写 `spec.selector.matchLabels`** |

#### 卡 6：CRD / CR 查询与字段导出

```bash
kubectl get crd                                            # 列出所有 CRD
kubectl api-resources --api-group=<group>                  # 查某 API 组下的短名（SHORTNAMES）与作用域
kubectl get <cr-plural-or-shortname> -A                    # 跨命名空间查找所有 CR 实例
kubectl explain <cr-kind>.spec --recursive > /tmp/cr.txt   # 导出 CRD 字段树（高频考题！）
kubectl get <cr-kind> <name> -n <ns> -o jsonpath='{.status.conditions[*].type}{"\n"}'
```

#### 卡 7：`SecurityContext` + `Capabilities` + `ServiceAccount`

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: secure-app
  namespace: prod
spec:
  serviceAccountName: app-sa
  automountServiceAccountToken: false   # 应用无需调 API Server 时关闭自动挂载 Token（高分习惯！）
  securityContext:                      # Pod 级：控制用户/组/卷权限
    runAsNonRoot: true
    runAsUser: 1000
    runAsGroup: 3000
    fsGroup: 2000
  containers:
  - name: app
    image: nginx:1.27
    securityContext:                    # 容器级：覆盖 Pod 级 + 独占 capabilities/提权/只读根FS
      allowPrivilegeEscalation: false
      readOnlyRootFilesystem: true
      capabilities:                     # ⚠️ capabilities 只能写在容器级，写在 Pod 级直接校验报错！
        drop: ["ALL"]
        add: ["NET_BIND_SERVICE"]
```

#### 卡 8：Ingress 速写命令 `kubectl create ingress`

```bash
# 规则语法：--rule="host/path=service:port[,tls[=secret]]"
# 路径末尾带 * 表示 pathType: Prefix；不带 * 表示 pathType: Exact！
kubectl create ingress web-ing -n prod \
  --class=traefik \
  --rule="app.example.com/api*=api-svc:8080,tls=app-tls" \
  --rule="app.example.com/health=health-svc:80" \
  --dry-run=client -o yaml > ingress.yaml
```

> ⚠️ **生产避坑：Ingress 与 Gateway API 双线识别**
> 社区 `ingress-nginx` 已于 **2026-03-24 归档退役**，但 CKAD 考纲仍实考 `networking.k8s.io/v1` Ingress 资源。本课程 [实验 10 Lab 4](../manual/10-gateway-ingress-networkpolicy.md) 选用仍在维护的轻量 **Traefik**（`--class=traefik`）实操 Ingress + TLS；考试时务必看清题面——先 `kubectl get ingressclass` 抄准类名，**要求 Ingress 就写 `Ingress`，要求 Gateway API 就写 `Gateway + HTTPRoute`**，切勿张冠李戴！


---

## 25.8 4–6 周双证备考冲刺路线图与考前自检

```mermaid
flowchart TB
    W1["阶段一（第 1–2 周）：夯实双证底座\n通读教材第 1–23 章\n亲手完成实验 01–23（含 19 可选）\n产出：个人高频命令与 YAML 速查笔记"]
    W2["阶段二（第 3–4 周）：按域限时刷练\nCKA：实验 20 排障（30%）+ 实验 18 etcd/升级（25%）+ 实验 10 Gateway（20%）\nCKAD：实验 01 镜像构建 + 实验 04/05 多容器/蓝绿金丝雀 + 实验 08/12/13 安全配置\n补充：实验 21 Helm/Kustomize + 实验 22 CRD/Operator"]
    W3["阶段三（第 5–6 周）：全真模拟冲刺\n完成官方赠送的 2 次 Killer.sh 模拟（比真题更难）\n严格按 2 小时倒计时训练时间分配与跳题纪律\n考前 1 天：CKA 过 §25.2+§25.5，CKAD 过 §25.7.3 速写卡"]

    W1 --> W2 --> W3

    style W1 fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style W2 fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
    style W3 fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

**CKA 考前终极自检清单（全打勾即可报名上考场）**：

- [ ] 不看笔记，8 分钟内独立完成一次 **etcd 快照备份与恢复**（含证书路径与重启验证）
- [ ] 不看笔记，10 分钟内完成 **`kubeadm` 控制面与 Worker 节点升级（v1.37→v1.38）** 完整流程
- [ ] 5 分钟内用 `Gateway` + `HTTPRoute` + `ReferenceGrant` 配通域名路径路由与权重分流，并会看 `Status.Conditions` 排障
- [ ] 3 分钟内写出精准的 **NetworkPolicy**（区分 AND/OR，Egress 放行 DNS）
- [ ] 熟练使用 `helm template` / `helm upgrade --install` / `kubectl apply -k` 与 `kubectl explain` 排查 CRD
- [ ] 限时 45 分钟独立通关 [实验 20 “故障排查与可靠性演练”](../manual/20-troubleshooting.md) 全部故障场景
- [ ] 不看手册独立完成 [实验 23 “WordPress 综合演练”](../manual/23-wordpress-app.md) 全部必做 Lab
- [ ] 在 Killer.sh 模拟考中稳定达成 65%+（通常相当于真题 80%+ 水平）

**CKAD 增补自检清单（冲刺双证必勾）**：

- [ ] 5 分钟内完成 **Dockerfile 编写 → `nerdctl`/`docker` 构建打 Tag → OCI tar 归档导出**
- [ ] 熟练使用命令式生成 **`Job` / `CronJob`** 并手补 `completions`、`parallelism`、`backoffLimit`、`activeDeadlineSeconds`、`concurrencyPolicy`
- [ ] 不看文档写出 **多容器共享 `emptyDir`（Sidecar / Adapter）** 与 **Ambassador 本地代理** Pod 清单
- [ ] 3 分钟内完成原生 **蓝绿 `Service` `selector` 原子切换** 与 **4:1 副本比例金丝雀分流**
- [ ] 会排查 **API 弃用清单** 并迁移至现行 `v1` 版本（`Ingress`/`CronJob`/`PDB`/`HPA`）
- [ ] 熟记 **`SecurityContext` Pod 级 vs 容器级边界**（`capabilities` 仅限容器级）与 `automountServiceAccountToken: false`
- [ ] 1 分钟内用 **`kubectl create ingress`** 配出多路径（`Prefix`/`Exact`）+ `--class` + TLS 规则

**考前 24 小时准备清单**：

- [ ] 提前用官方链接完成 **PSI Secure Browser 系统兼容性检测**（摄像头、麦克风、网络带宽、关闭 VPN 与副屏）
- [ ] 准备有效实体身份证件（护照或含英文拼音的证件，姓名需与 Linux Foundation 报名账号完全一致）
- [ ] 清理桌面与周围环境（水杯需透明无标签，桌面无纸笔、手机与智能手表），提前 30 分钟登入候考室完成身份核验

---

## 本章小结

- **新版考试形式**：2 小时 15–20 道实操题（66% 及格），**PSI Secure Browser** 允许查阅 `kubernetes.io/docs`、`kubernetes.io/blog`、`helm.sh/docs` 与 `gateway-api.sigs.k8s.io`，严守多集群 `context` 切换与非嵌套 SSH 规则
- **CKA 三大高频新增板块**：**Gateway API**（`GatewayClass`/`Gateway`/`HTTPRoute`/`ReferenceGrant` 3–5 题）、**Helm v4 / Kustomize**、**CRD / Operator 排查**
- **CKA 五大域重心**：域 5 故障排查（30%）+ 域 1 架构配置（25%）+ 域 3 服务网络（20%）占总分 75%
- **CKAD 双证增量（v1.37 五域 24 项考点）**：与 CKA 重叠约 75%–80%，只需重点补齐**镜像构建与 OCI tar 导出、多容器 Ambassador/Adapter、原生蓝绿/金丝雀、API 弃用迁移、`SecurityContext`/`Capabilities` 与 `kubectl create ingress`**（§25.7）
- **效率武器**：开考 2 分钟配好 `alias` / `$do` / `vim`（及熟悉 v1.38 GA 的 `kuberc`），善用 `--dry-run=client -o yaml`、`custom-columns`、`tmux` 与“卡 5 分钟跳过”时间纪律
- **版本避坑**：牢记 `kubectl exec --`、`autoscale --cpu=60%`、`create token`、`apiGroups: [""]`、`storageClassName: ""`、WebSockets 流式通信与 Helm v4 参数重命名

> **结语**：本书的每一章与每一个实验，最终都指向同一个核心工程能力——**给你一个真实的生产 Kubernetes 集群，你能把它搭起来、把应用稳稳跑上去、把故障迅速查出来**。CKA 与 CKAD 证书只是这个能力的注脚。祝你备考顺利，双证通关！

## 思考题（自测）

1. 在 PSI 远程桌面中，每道题开始前最先要做的两个动作是什么？允许打开哪些官方文档域名？

    > ✅ **查看参考答案**
    > 最先要做的两个动作：① 若题目指定节点，从 `base` 机 SSH 到目标节点（切记结束时 `exit` 回 `base`，禁止嵌套 SSH）；② 立即执行题面给出的 `kubectl config use-context <目标集群>` 并 `kubectl get nodes` 确认切对集群（§25.1.3）。新版 CKA 浏览器允许查阅四个官方白名单域名：**`kubernetes.io/docs`**（含站内搜索）、**`kubernetes.io/blog`**、**`helm.sh/docs`**、**`gateway-api.sigs.k8s.io`** 以及题面 Quick Reference 框内链接（§25.1.2）。


2. `HTTPRoute` 创建完成后一直不生效，用 `kubectl describe httproute` 排查时，`Accepted: False` 和 `ResolvedRefs: False` 分别指向哪类问题？

    > ✅ **查看参考答案**
    > **`Accepted: False`** 表示路由未能成功挂载到网关，常见原因是 `parentRefs` 中的 Gateway 名称或命名空间写错、Gateway 的 `allowedRoutes.namespaces` 未放行当前命名空间，或 `hostnames` 与监听规则冲突。**`ResolvedRefs: False`** 表示后端引用解析失败，常见原因是 `backendRefs` 中的 Service 名字或端口拼错，或跨命名空间引用 Service / TLS Secret 时**漏建了目标命名空间的 `ReferenceGrant`**（§25.2.1）。


3. 一道 RBAC 题要求“让 `default` 命名空间的 ServiceAccount `log-sa` 只能读取本命名空间的 Pod 和 Pod 日志”，写出完整命令序列（含验证）。

    > ✅ **查看参考答案**


    ```bash
    kubectl create sa log-sa -n default
    kubectl create role pod-log-reader -n default \
      --verb=get,list,watch --resource=pods,pods/log
    kubectl create rolebinding pod-log-rb -n default \
      --role=pod-log-reader --serviceaccount=default:log-sa
    # 验证（应分别返回 yes 和 no）
    kubectl auth can-i get pods/log --as=system:serviceaccount:default:log-sa -n default
    kubectl auth can-i delete pods --as=system:serviceaccount:default:log-sa -n default
    ```

    核心要点：`pods/log` 是子资源名，绑定 SA 时必须用 `--serviceaccount=<ns>:<sa>`（§25.3、§25.5.2）。


4. 背写出 **etcd 备份与恢复**的完整核心步骤与关键参数。

    > ✅ **查看参考答案**

    **备份**：

    ```bash
    ETCDCTL_API=3 etcdctl \
      --endpoints=https://127.0.0.1:2379 \
      --cacert=/etc/kubernetes/pki/etcd/ca.crt \
      --cert=/etc/kubernetes/pki/etcd/server.crt \
      --key=/etc/kubernetes/pki/etcd/server.key \
      snapshot save /backup/etcd-snapshot.db
    ```

    **恢复**：① 临时移走 `/etc/kubernetes/manifests/kube-apiserver.yaml`（及 `etcd.yaml`）停止静态 Pod；② 执行 `ETCDCTL_API=3 etcdctl snapshot restore /backup/etcd-snapshot.db --data-dir=/var/lib/etcd-restore`；③ 更新 `etcd.yaml` 的 `volumes.hostPath.path` 指向新目录（或备份旧 `/var/lib/etcd` 后替换）；④ 放回 manifest 等待 kubelet 重建；⑤ 用 `kubectl get nodes,pods -A` 验证恢复成功（配套 [实验 18](../manual/18-cluster-maintenance.md)）。


5. 2 小时 17 道题，你在第 6 题（权重 4%）已经卡了 12 分钟还没查出来，应该怎么办？

    > ✅ **查看参考答案**
    > **立即 Mark 标记并果断跳过**！平均每题预算仅约 7 分钟，为一道 4% 的题继续恋战会挤占后面高权重题（例如 8%–10% 的故障排查与 etcd 题）的时间，极易导致整体崩盘（§25.4.4）。正确做法是先保住已做的部分配置（Partial Credit），把所有高把握题稳稳拿完后，利用剩余时间再回来攻坚。


6. 列出 6 个 **Kubernetes v1.37/v1.38（含 Helm v4）与旧版教程**的关键语法/生态差异。

    > ✅ **查看参考答案**
    > ① `kubectl exec -it pod -- bash` 必须使用 `--` 分隔命令；② `kubectl autoscale --cpu=60%` 替代已弃用的 `--cpu-percent`；③ `kubectl run` 不再支持 `--requests/--limits` 且只创建裸 Pod；④ `kubectl create token <sa>` 取代查询长期 SA Token Secret；⑤ `kubectl` 流式命令在 v1.38 默认且强制使用 **WebSockets**，`kuberc` 正式 GA；⑥ 社区 `ingress-nginx` 已于 2026-03 归档退役，转向 **Gateway API**；Helm v4 将 `--atomic`/`--force` 重命名为 `--rollback-on-failure`/`--force-replace`，且 `helm registry login` 仅接受纯域名（§25.5.1）。


7. 【CKAD 场景】不用 Service Mesh 或 Gateway API，如何仅用 Kubernetes 原生 `Deployment` 和 `Service` 实现 **80% / 20% 金丝雀分流**，以及**零停机蓝绿切换**？切换前后如何快速验证？

    > ✅ **查看参考答案**

    ① **原生金丝雀（80% / 20%）**：创建稳定版（`app: web, version: v1`）与金丝雀版（`app: web, version: v2`）两个 Deployment，副本数分别设为 **4** 与 **1**；`Service` 的 `spec.selector` **只匹配公共标签 `app: web`**（不包含 `version`），kube-proxy 会按 EndpointSlice 中的 5 个 Pod 均匀轮询，近似实现 80% / 20% 分流。
    ② **零停机蓝绿切换**：两套 Deployment 均带 `app: web` 且各自区分 `version: blue` / `version: green`；`Service` 的 `selector` 初始设为 `app: web, version: blue`。确认 `green` 全部 Pod 通过就绪探针后，执行：

    ```bash
    kubectl patch svc web-svc -p '{"spec":{"selector":{"app":"web","version":"green"}}}'
    ```

    ③ **验证方法**：切换前后分别查看 `kubectl get endpointslice -l kubernetes.io/service-name=web-svc` 确认后端 Pod IP 集合已整体切换，再用临时 Pod 多次 `curl` 服务地址核对响应版本比例（配套 [实验 05](../manual/05-workload-controllers.md) 与 §25.7.3 卡 4）。


8. 【CKAD 场景】为什么把 `capabilities.add: ["SYS_TIME"]` 写在 Pod 级 `spec.securityContext` 会直接报错？另外请写出一条 `kubectl create ingress` 命令，在 `prod` 命名空间创建使用 `traefik` 类的 TLS Ingress：将 `app.example.com/api`（`Prefix`）转发至 `api-svc:8080`、`/health`（`Exact`）转发至 `health-svc:80`，证书 Secret 名为 `app-tls`。

    > ✅ **查看参考答案**

    ① **报错原因**：Linux 内核能力（`capabilities`）与 `allowPrivilegeEscalation`、`readOnlyRootFilesystem` 一样属于**容器级独占字段**，只能在 `spec.containers[].securityContext` 中定义；Pod 级 `spec.securityContext` 仅支持 `runAsUser`、`runAsGroup`、`fsGroup`、`runAsNonRoot` 等共享用户/卷权限字段（§25.7.3 卡 7）。
    ② **命令速写**（路径末尾带 `*` 生成 `Prefix`，不带 `*` 生成 `Exact`）：

    ```bash
    kubectl create ingress web-ing -n prod \
      --class=traefik \
      --rule="app.example.com/api*=api-svc:8080,tls=app-tls" \
      --rule="app.example.com/health=health-svc:80" \
      --dry-run=client -o yaml > web-ing.yaml
    ```

    生成后检查 `apiVersion: networking.k8s.io/v1`、`spec.ingressClassName: traefik`、`spec.tls[].secretName: app-tls` 及 `pathType` 是否准确，确认无误再 `kubectl apply -f web-ing.yaml`（配套 [实验 10](../manual/10-gateway-ingress-networkpolicy.md) 与 §25.7.3 卡 8）。


> 🎯 **下一步：从双证走向安全专家与生产架构**
> 拿下 **CKA + CKAD 双证**后，你已覆盖 Kubernetes 运维与交付全链路；若想向安全方向继续进阶：**CKS（Certified Kubernetes Security Specialist）** 侧重供应链安全、OPA/CEL 准入、Falco 运行时防护、最小镜像瘦身与 Pod-to-Pod 零信任加密（衔接第 1、12–17 章与第 26 章 CKS 指南）。愿这份指南助你顺利拿下双证、稳健驾驭生产集群！


---

# 第 26 章 CKS 安全专家考试指南与攻防速查（2026/2027 新版大纲）

> **版本基线**：Kubernetes v1.38（对齐 CNCF CKS v1.37 官方大纲） ｜ **认证标签**：CKS ｜ **建议学时**：4 学时 ｜ **前置章节**：第 17 章 运行时安全与取证 · 第 25 章 CKA &amp; CKAD 指南 ｜ **配套实验**：实验 14 · 15 · 16 · 17 ｜ **考核域覆盖**：CKS 全部 6 大能力域（100%）

> 本章是 **CKS（Certified Kubernetes Security Specialist，认证 Kubernetes 安全专家）考前冲刺与攻防速查手册**，基于课程 **Kubernetes v1.38** 基线编写，全面对齐 **CNCF CKS v1.37 官方考试大纲（6 大能力域、26 项考点）**。相比 CKA/CKAD，CKS 的核心特点是“**改控制面配置频率极高、错一个 YAML 参数就会锁死 API Server、工具链跨度覆盖 OS 内核到软件供应链**”。本章将全部 26 项考点精准映射到全书 26 章与实验手册，并提供 10 张考场可直接落地的攻防速写卡与“零翻车”保命铁律。

## 学习目标

学完本章，你应该能够：

1. 准确掌握 CKS 考试的核心参数、前置要求（有效 CKA）、**2026 年 6 月 CARE 联动续期政策**与 PSI 官方白名单文档边界
2. 清晰掌握 CKS 六大能力域权重分布，并利用 **26 项官方考点 ↔ 全书章节/实验映射表**定位薄弱环节
3. 熟练运用 **10 大高频攻防速写卡**完成 CIS 合规修复、NetworkPolicy/IMDS 阻断、RBAC 收紧、二进制校验、AppArmor/Seccomp、gVisor/mTLS、etcd 静态加密/PSA、供应链扫描验签、`ImagePolicyWebhook` 与 Falco/Audit 取证
4. 严守动 `kube-apiserver.yaml` 前备份与 `crictl logs` 急救纪律，按 2 小时四阶段节奏稳妥推进且不锁死控制面
5. 依照 4–6 周冲刺路线图与考前自检清单完成全真模拟并顺利通关

---

## 26.1 CKS 认证概览、前置要求与考场环境规则

### 26.1.1 考试核心参数、前置要求与 CARE 联动续期

| 项目 | 官方规则与备考说明 |
|:---|:---|
| **前置要求** | **必须持有效 CKA 认证**（可在预约前先购买 CKS 考位，但须先通过 CKA 方可正式预约开考） |
| **考试形式与语言** | **100% 在线实操**（远程监考，真实多集群终端），支持英文、简体中文与日文题面实时切换 |
| **时长与题量** | **2 小时（120 分钟）**，通常 **15–16 道实操题**（每题标明权重百分比，存在部分得分） |
| **及格线与有效期** | **66%** 通过；证书有效期 **2 年**（报名含 1 次免费补考 + 2 次 Killer.sh 模拟考） |
| **版本基线** | **Kubernetes v1.37**（v1.38 发布后通常 4–8 周内切换，考前以 Linux Foundation FAQ 为准） |
| **CARE 联动续期** | **2026 年 6 月 18 日起**，通过或续期 CKS 自动顺延/恢复 **CKA** 有效期（同时级联续期 **KCSA** 与 **KCNA**） |

> 💡 **核心认知：一张 CKS 续期，串联四证生命周期**
> 依据 Linux Foundation 2026 年更新的 **CARE（Certification Advancement & Recertification Experience）** 政策：自 **2026 年 6 月 18 日**起，新考取或续期 **CKS** 会自动将你历史已取得的 **CKA**（以及 KCSA、KCNA）有效期同步对齐到新的 CKS 到期日。但需注意：① 仅适用于 2026-06-18 及之后通过/续期的 CKS（不追溯既往）；② 只能续期已考取的证书，不会凭空授予从未考过的证书；③ 若多张证书分散在不同 LF 账号下，需联系官方客服合并关联。


### 26.1.2 PSI 考场环境与允许查阅的官方文档边界

CKS 继续沿用 **PSI Secure Browser**（内嵌 Ubuntu 远程桌面 + Firefox 浏览器，支持 `Ctrl+Shift+C`/`V` 终端复制粘贴）。与 CKA/CKAD 不同，CKS 允许查阅部分安全生态官方文档，但**白名单边界极为严格**——打开未授权外链会触发监考警告甚至终止考试：

- **基础全局白名单（Linux Foundation 现行清单）**：
  - `https://kubernetes.io/docs/`（允许使用站内搜索，**严禁点击外部搜索结果**）
  - `https://kubernetes.io/blog/`
  - `https://falco.org/docs/`（Falco 规则语法与字段参考）
  - `https://kubernetes-sigs.github.io/bom/cli-reference/`（`bom` SBOM 工具参数）
  - `https://etcd.io/docs/`
  - `https://docs.cilium.io/`（Cilium 安全策略与加密文档）
  - `https://istio.io/latest/docs/`（Istio `PeerAuthentication` / mTLS 文档）
  - `https://kubernetes.github.io/ingress-nginx/user-guide/nginx-configuration/`（社区 `ingress-nginx` 已于 2026-03 归档退役，但 LF 白名单仍暂留以兼容存量 Ingress 题）
- **题面 Quick Reference 框内授权文档**：
  - **Trivy**、**AppArmor** 等未直接列入全局基础清单的工具文档，**以具体题面 Quick Reference 框给出的链接为准**；框内有则可点开，框内无则优先用本地 `--help` 或 `man` 手册，切勿凭记忆手敲第三方域名。
- **本地系统资料**：允许查阅终端预装的 `man` 页面、`/usr/share/` 发行版文档以及 `kubectl explain`。

> ⚠️ **考场避坑：不要把时间浪费在搜文档上**
> Falco、Trivy、AppArmor 和 `ImagePolicyWebhook` 的语法在真题中高频出现，远程桌面浏览器加载外站明显慢于本机。**建议将本节 26.3 的 10 张速写卡练成肌肉记忆**，浏览器只用于快速复制 `Audit Policy`、`EncryptionConfiguration`、`AppArmor` 或 `RuntimeClass` 的完整骨架。


### 26.1.3 多集群上下文、SSH 与提权纪律

1. **先切 `context` 再行动**：每道题开头几乎都会指定 `kubectl config use-context <集群名>`，切错集群整题 0 分。
2. **非嵌套 SSH + 显式提权**：需改动节点静态 Pod、kubelet 或内核配置时，先从 `base` 机 `ssh <目标节点>`，再执行 `sudo -i` 获取 root 权限；完成并验证后**连续 `exit` 退回 `base` 机**，严禁跨节点套娃 SSH。
3. **预装安全工具即开即用**：考场集群通常已预装 `kube-bench`、`trivy`、`falco`、`apparmor_parser`、`crictl`、`strace`、`lsof`、`jq`、`cosign` 等 CLI，无需自行下载或联网安装。

---

## 26.2 CKS 六大能力域权重与 26 项考点全书映射

### 26.2.1 六大能力域权重总览

| 编号 | 能力域（CNCF 官方名称） | 权重 | 考点数 | 核心考核焦点 |
|:---:|:---|:---:|:---:|:---|
| **1** | **Cluster Setup（集群搭建安全）** | **15%** | 5 项 | NetworkPolicy 默认拒绝、`kube-bench` CIS 扫描修复、Ingress TLS、IMDS 元数据防护、二进制校验 |
| **2** | **Cluster Hardening（集群加固）** | **15%** | 4 项 | RBAC 最小权限、ServiceAccount 安全治理、API Server 访问收敛、集群版本升级 |
| **3** | **System Hardening（系统加固）** | **10%** | 4 项 | 宿主机 OS 减面、最小权限 IAM、减少外部网络暴露、AppArmor / Seccomp 内核加固 |
| **4** | **Minimize Microservice Vulnerabilities（最小化微服务漏洞）** | **20%** | 4 项 | Pod Security Standards（PSA）、Secret 安全管理、沙箱隔离（gVisor）、Pod-to-Pod 加密 |
| **5** | **Supply Chain Security（供应链安全）** | **20%** | 4 项 | 基础镜像瘦身、SBOM/CI-CD 认知、镜像准入与签名验签（`ImagePolicyWebhook` / Cosign）、静态分析 |
| **6** | **Monitoring, Logging and Runtime Security（监控、日志与运行时安全）** | **20%** | 5 项 | Falco 行为分析、威胁检测、攻击链溯源取证、容器运行时不可变性、API Server Audit 日志 |

> 🎯 **CKS 考点权重重心：后三大域合计占 60%**
> 与 CKA 把 55% 压在“排障 + 搭建运维”不同，CKS 的**三大重锤域（微服务漏洞 20% + 供应链安全 20% + 监控日志运行时 20% = 60%）**全部集中在工作负载、软件制品与运行时检测；再加上 Cluster Setup（15%）与 Cluster Hardening（15%），把 **Ch12–Ch17 与 Lab 12–17** 刷透，就稳稳覆盖超过 85% 的分值。


```mermaid
flowchart TB
    ROOT["CKS 六大能力域备考全景（100% · 26 项考点）"]

    subgraph BASE["平台与系统防线（40%）"]
        D1["域 1：Cluster Setup · 15%\nNetPol / CIS / Ingress TLS / IMDS / sha512sum"]
        D2["域 2：Cluster Hardening · 15%\nRBAC / SA / API 收敛 / 版本升级"]
        D3["域 3：System Hardening · 10%\nOS 减面 / 最小权限 / 防火墙 / AppArmor & Seccomp"]
    end

    subgraph WORK["工作负载、供应链与运行时主战场（60%）"]
        D4["域 4：Microservice Vulns · 20%\nPSA / Secret 加密 / gVisor / mTLS & WireGuard"]
        D5["域 5：Supply Chain · 20%\n镜像瘦身 / SBOM / ImagePolicyWebhook / Cosign / 静态扫描"]
        D6["域 6：Runtime Security · 20%\nFalco / 威胁检测 / 溯源取证 / 不可变性 / Audit 日志"]
    end

    ROOT --> BASE
    ROOT --> WORK
    D1 --> D4
    D2 --> D5
    D3 --> D6

    style ROOT fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
    style BASE fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style WORK fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style D1 fill:#E8F4FD,stroke:#4A90D9
    style D2 fill:#E8F4FD,stroke:#4A90D9
    style D3 fill:#E8F4FD,stroke:#4A90D9
    style D4 fill:#E8F8E8,stroke:#5BA85B
    style D5 fill:#E8F8E8,stroke:#5BA85B
    style D6 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：CKS 防御架构自左向右构成“基础设施底座 → 工作负载与交付 → 运行时检测响应”的纵深防线。备考时先夯实蓝色平台与系统防线（40%），再把主要火力投入右侧橙框三大 20% 权重域（60%），尤其是 `ImagePolicyWebhook`、`AppArmor/Seccomp`、`Falco` 与 `Audit Policy` 等动手即得分的硬核任务。

### 26.2.2 CNCF 官方全部 26 项考点 ↔ 全书章节 / 实验手册精准映射表

| # | 所属域 | CNCF 官方考点（Competency） | 对应教材章节 | 配套实验手册 |
|:---:|:---|:---|:---|:---|
| 1 | Cluster Setup (15%) | Use Network security policies to restrict cluster level access（使用 NetworkPolicy 限制集群访问） | [Ch10](ch10-gateway-ingress-and-networkpolicy.md) | [实验 10](../manual/10-gateway-ingress-networkpolicy.md)（Lab 2–3） |
| 2 | Cluster Setup (15%) | Use CIS benchmark to review Kubernetes components（使用 CIS 基准审查 etcd/kubelet/kubedns/kubeapi） | [Ch14](ch14-cluster-security-hardening-and-cis.md) | [实验 14](../manual/14-cluster-security-hardening.md) |
| 3 | Cluster Setup (15%) | Properly set up Ingress with TLS（正确配置带 TLS 的 Ingress） | [Ch10](ch10-gateway-ingress-and-networkpolicy.md) | [实验 10](../manual/10-gateway-ingress-networkpolicy.md)（Lab 4） |
| 4 | Cluster Setup (15%) | Protect node metadata and endpoints（保护节点元数据端点 `169.254.169.254` 与组件端点） | [Ch10](ch10-gateway-ingress-and-networkpolicy.md) · [Ch14](ch14-cluster-security-hardening-and-cis.md) | [实验 10](../manual/10-gateway-ingress-networkpolicy.md) · [实验 14](../manual/14-cluster-security-hardening.md) |
| 5 | Cluster Setup (15%) | Verify platform binaries before deploying（部署前校验平台二进制签名与哈希） | [Ch03](ch03-cluster-installation-and-configuration.md) | [实验 03](../manual/03-cluster-installation.md) |
| 6 | Cluster Hardening (15%) | Use RBAC to minimize exposure（使用 RBAC 最小化权限暴露面） | [Ch12](ch12-authentication-and-authorization.md) | [实验 12](../manual/12-authentication-and-authorization.md)（Lab 4–5、7） |
| 7 | Cluster Hardening (15%) | Exercise caution in using service accounts（审慎使用 ServiceAccount，禁用默认自动挂载） | [Ch12](ch12-authentication-and-authorization.md) | [实验 12](../manual/12-authentication-and-authorization.md)（Lab 3、5） |
| 8 | Cluster Hardening (15%) | Restrict access to Kubernetes API（限制对 Kubernetes API 的访问与鉴权收敛） | [Ch14](ch14-cluster-security-hardening-and-cis.md) | [实验 14](../manual/14-cluster-security-hardening.md) |
| 9 | Cluster Hardening (15%) | Upgrade Kubernetes to avoid vulnerabilities（升级 Kubernetes 以修复已知漏洞） | [Ch18](ch18-cluster-maintenance-and-api-migration.md) | [实验 18](../manual/18-cluster-maintenance.md) |
| 10 | System Hardening (10%) | Minimize host OS footprint（最小化宿主机操作系统攻击面） | [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 11 | System Hardening (10%) | Using least-privilege identity and access management（使用最小权限身份与访问管理） | [Ch12](ch12-authentication-and-authorization.md) · [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 12 | System Hardening (10%) | Minimize external access to the network（最小化宿主机外部网络端口与访问） | [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 13 | System Hardening (10%) | Appropriately use kernel hardening tools such as AppArmor, seccomp（使用 AppArmor 与 seccomp 加固内核） | [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 14 | Microservice Vulns (20%) | Use appropriate pod security standards（使用合适的 Pod Security Standards / PSA） | [Ch13](ch13-admission-and-container-security.md) | [实验 13](../manual/13-admission-and-container-security.md)（Lab 2–3） |
| 15 | Microservice Vulns (20%) | Manage Kubernetes secrets（安全管理 Secret 与 etcd 静态加密） | [Ch08](ch08-configuration-management.md) · [Ch14](ch14-cluster-security-hardening-and-cis.md) | [实验 08](../manual/08-configmap-and-secret.md) · [实验 14](../manual/14-cluster-security-hardening.md)（Lab 1） |
| 16 | Microservice Vulns (20%) | Understand and implement isolation techniques（实现隔离技术：多租户、gVisor 沙箱容器 `RuntimeClass`） | [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 17 | Microservice Vulns (20%) | Implement Pod-to-Pod encryption（实现 Pod-to-Pod 传输加密：Cilium / Istio mTLS / Calico WireGuard） | [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 18 | Supply Chain (20%) | Minimize base image footprint（精简基础镜像体积与多阶段非 root 构建） | [Ch01](ch01-containers-and-cloud-native.md) · [Ch16](ch16-supply-chain-security.md) | [实验 01](../manual/01-container-image-build.md) · [实验 16](../manual/16-supply-chain-security.md) |
| 19 | Supply Chain (20%) | Understand your supply chain（理解供应链：SBOM、CI/CD 与制品仓库） | [Ch16](ch16-supply-chain-security.md) | [实验 16](../manual/16-supply-chain-security.md) |
| 20 | Supply Chain (20%) | Secure your supply chain（保护供应链：仓库白名单、`ImagePolicyWebhook`、Cosign 签名验签） | [Ch16](ch16-supply-chain-security.md) | [实验 16](../manual/16-supply-chain-security.md) |
| 21 | Supply Chain (20%) | Perform static analysis of user workloads and container images（静态分析：Kubesec / KubeLinter / Trivy） | [Ch16](ch16-supply-chain-security.md) | [实验 16](../manual/16-supply-chain-security.md) |
| 22 | Runtime Security (20%) | Perform behavioral analytics to detect malicious activities（行为分析检测恶意活动：Falco） | [Ch17](ch17-runtime-security-and-forensics.md) | [实验 17](../manual/17-runtime-security-forensics.md) |
| 23 | Runtime Security (20%) | Detect threats within physical infra, apps, networks, data, users and workloads（检测全栈威胁） | [Ch17](ch17-runtime-security-and-forensics.md) | [实验 17](../manual/17-runtime-security-forensics.md) |
| 24 | Runtime Security (20%) | Investigate and identify phases of attack and bad actors（调查攻击阶段与定位恶意进程/主体） | [Ch17](ch17-runtime-security-and-forensics.md) | [实验 17](../manual/17-runtime-security-forensics.md) |
| 25 | Runtime Security (20%) | Ensure immutability of containers at runtime（确保容器运行时不可变性） | [Ch13](ch13-admission-and-container-security.md) · [Ch17](ch17-runtime-security-and-forensics.md) | [实验 13](../manual/13-admission-and-container-security.md)（Lab 1）· [实验 17](../manual/17-runtime-security-forensics.md) |
| 26 | Runtime Security (20%) | Use Kubernetes audit logs to monitor access（使用 Audit 日志监控与溯源 API 访问） | [Ch14](ch14-cluster-security-hardening-and-cis.md) · [Ch17](ch17-runtime-security-and-forensics.md) | [实验 14](../manual/14-cluster-security-hardening.md)（Lab 2）· [实验 17](../manual/17-runtime-security-forensics.md) |

> 补充综合验收：完成全部安全模块后，可结合 [Ch23 综合实战](ch23-comprehensive-practical-wordpress.md) 与 [实验 23](../manual/23-wordpress-app.md) 走查一次从镜像、网络、RBAC、PSA 到审计日志的端到端安全合规验收。

---

## 26.3 CKS 高频 10 大攻防实操速写卡

### 卡 1：`kube-bench` 扫描与修复 `apiserver` / `etcd` / `kubelet`

**修改静态 Pod 前的铁律：先备份到 `/tmp`（绝对不要留在 `/etc/kubernetes/manifests/` 里，否则 kubelet 会把备份文件当第二个静态 Pod 拉起！）。**

```bash
# ① 备份静态 Pod 清单与 kubelet 配置到 /tmp
cp /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/kube-apiserver.yaml.bak
cp /etc/kubernetes/manifests/etcd.yaml /tmp/etcd.yaml.bak
cp /var/lib/kubelet/config.yaml /tmp/kubelet-config.yaml.bak

# ② 分别按角色运行 CIS 基准扫描并只看 FAIL 项
kube-bench run --targets master --check 1.2.1,1.2.5,1.2.6,1.2.16
kube-bench run --targets etcd
kube-bench run --targets node --check 4.2.1,4.2.2

# ③ 修复 kubelet（改完必须重启服务！）
systemctl daemon-reload && systemctl restart kubelet
systemctl status kubelet --no-pager
```

| 组件 | 考场高频 FAIL 修复参数 |
|:---|:---|
| **`kube-apiserver`** | `--anonymous-auth=false`、`--authorization-mode=Node,RBAC`、`--enable-admission-plugins=NodeRestriction`、`--profiling=false`、`--kubelet-certificate-authority=/etc/kubernetes/pki/ca.crt` |
| **`etcd`** | `--client-cert-auth=true`、`--peer-client-cert-auth=true`、`--auto-tls=false`、`--peer-auto-tls=false` |
| **`kubelet`**（`/var/lib/kubelet/config.yaml`） | `authentication.anonymous.enabled: false`、`authorization.mode: Webhook`、`protectKernelDefaults: true`、`readOnlyPort: 0` |

### 卡 2：`NetworkPolicy` 默认拒绝 + 阻断 IMDS `169.254.169.254/32` + `Ingress` TLS

云上环境若未限制出站，被攻陷的 Pod 可直连 **`169.254.169.254/32`** 窃取节点云凭据。考场常考“全局放行公网/集群但唯独阻断元数据地址”与“命名空间级默认拒绝”：

```yaml
# ① 命名空间默认拒绝所有入站与出站
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: prod
spec:
  podSelector: {}
  policyTypes: ["Ingress", "Egress"]
---
# ② 仅阻断云元数据端点 169.254.169.254/32（放行其他出站）
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: deny-metadata-access
  namespace: prod
spec:
  podSelector: {}
  policyTypes: ["Egress"]
  egress:
  - to:
    - ipBlock:
        cidr: 0.0.0.0/0
        except:
        - 169.254.169.254/32
```

**`Ingress` + TLS 速写**（先 `kubectl get ingressclass` 确认类名；本课程实验 10 使用 `traefik`，考场若为 `nginx` 则照抄题面类名）：

```bash
kubectl create secret tls web-tls --cert=tls.crt --key=tls.key -n prod
kubectl create ingress web-ing -n prod \
  --class=traefik \
  --rule="secure.example.com/*=web-svc:80,tls=web-tls" \
  --dry-run=client -o yaml > ingress.yaml
```

> 关键避坑：若题面要求仅允许 HTTPS 访问，还需在对应控制器上配置 HTTP→HTTPS 强制重定向注解（以题面控制器文档为准），并用 `curl -sk https://secure.example.com --resolve secure.example.com:443:<IP>` 验证证书与路由。

### 卡 3：RBAC 最小化收紧 + SA 禁用自动挂载 + `NodeRestriction`

```bash
# ① 审计并删除冗余高危权限（查找绑定到 cluster-admin 或含 "*" 的 Role/ClusterRole）
kubectl get rolebinding,clusterrolebinding -A \
  -o custom-columns=KIND:.kind,NS:.metadata.namespace,NAME:.metadata.name,ROLE:.roleRef.name
kubectl auth can-i --list --as=system:serviceaccount:prod:app-sa -n prod

# ② 生成最小权限 Role + RoleBinding（绝不用 ClusterRoleBinding 替代 RoleBinding！）
kubectl create role app-reader -n prod --verb=get,list --resource=configmaps
kubectl create rolebinding app-reader-rb -n prod \
  --role=app-reader --serviceaccount=prod:app-sa
```

```yaml
# ③ ServiceAccount 与 Pod 双重关闭 Token 自动挂载
apiVersion: v1
kind: ServiceAccount
metadata:
  name: app-sa
  namespace: prod
automountServiceAccountToken: false
---
apiVersion: v1
kind: Pod
metadata:
  name: app-pod
  namespace: prod
spec:
  serviceAccountName: app-sa
  automountServiceAccountToken: false
  containers:
  - name: app
    image: nginx:1.27
```

**`NodeRestriction` 准入插件**：确保 `kube-apiserver.yaml` 中包含 `--enable-admission-plugins=NodeRestriction`（多个插件用英文逗号分隔，不留空格），防止被攻陷的 kubelet 越权修改其他节点的标签或 Pod。

### 卡 4：`sha512sum` 平台二进制校验 + 宿主机端口与服务审计

```bash
# ① 校验二进制 SHA-512 哈希（将下载的二进制与官方发布哈希值比对）
sha512sum /usr/local/bin/kube-apiserver
echo "<官方给出的完整 sha512 哈希>  /usr/local/bin/kube-apiserver" | sha512sum -c -
# 若使用官方 .sha512 文件直接校验：
echo "$(cat kube-apiserver.sha512)  /usr/local/bin/kube-apiserver" | sha512sum -c -

# ② 宿主机监听端口与对应进程审计（定位异常高危服务）
ss -tulnp
ps -ef | grep -E "nc|sshd|apache|nginx|telnet"

# ③ 停用并禁止开机自启不必要服务，卸载冗余软件包
systemctl disable --now <高危服务名>
systemctl list-units --type=service --state=running
apt-get purge -y <冗余包名>

# ④ UFW 防火墙最小化放行（⚠️ 先放行 SSH 22 端口，否则会当场断联！）
ufw allow 22/tcp
ufw allow 6443/tcp
ufw default deny incoming
ufw --force enable && ufw status numbered
```

### 卡 5：`AppArmor` 与 `Seccomp` 内核加固

**注意**：Kubernetes **v1.30+ 已将 `appArmorProfile` 设为 GA 字段**（v1.38 中直接使用原生字段，不再使用已弃用的旧版注解）。

```bash
# ① AppArmor：在目标 Worker 节点加载并确认状态为 enforce
apparmor_parser -q /etc/apparmor.d/k8s-deny-write
aa-status | grep k8s-deny-write

# ② Seccomp：确认自定义 JSON 配置放在 kubelet 默认根目录
ls -la /var/lib/kubelet/seccomp/profiles/audit.json
```

```yaml
# ③ Pod/容器级同时启用 AppArmor（GA）与自定义 Seccomp
apiVersion: v1
kind: Pod
metadata:
  name: kernel-hardened
spec:
  securityContext:
    seccompProfile:
      type: Localhost
      localhostProfile: profiles/audit.json      # 相对 /var/lib/kubelet/seccomp/ 的路径！
  containers:
  - name: app
    image: busybox:1.36
    command: ["sh", "-c", "sleep 3600"]
    securityContext:
      appArmorProfile:
        type: Localhost
        localhostProfile: k8s-deny-write         # 与 profile 文件内定义的 profile 名完全一致！
```

> 若题目只要求启用运行时默认系统调用拦截，将 `seccompProfile.type` 设为 `RuntimeDefault`（无需 `localhostProfile`）；若需限制特定系统调用，务必先确认 Pod 调度到了**已加载对应 profile 的节点**（可配合 `nodeName` 或 `nodeSelector`）。

### 卡 6：`RuntimeClass`（gVisor `runsc`）与 Pod-to-Pod 加密

**沙箱容器（gVisor `runsc`）**：

```yaml
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata:
  name: gvisor
handler: runsc                          # 须与 /etc/containerd/config.toml 中 runtime 名称一致
---
apiVersion: v1
kind: Pod
metadata:
  name: sandboxed-pod
spec:
  runtimeClassName: gvisor
  containers:
  - name: app
    image: nginx:1.27
```

**验证方法**：`kubectl exec sandboxed-pod -- dmesg`（输出含 `Starting gVisor` 或 `uname -r` 返回 gVisor 内核标识）。

**Pod-to-Pod 传输加密三路线对比（按题面集群 CNI/Mesh 选择）**：

| 路线 | 加密层级与实现 | 核心配置 / 验证动作 |
|:---|:---|:---|
| **Istio `PeerAuthentication: STRICT`**（本课程主线） | L7 应用层双向 mTLS | 创建 `PeerAuthentication`（`mtls.mode: STRICT`）；为 ns 打标签 `istio-injection=enabled` 并重启 Pod 注入 Sidecar |
| **Cilium 透明加密**（官方大纲点名） | L3/L4 节点间 WireGuard / IPsec | Helm 参数 `encryption.enabled=true`、`encryption.type=wireguard`；用 `cilium status` 与 `hubble observe` 验证 |
| **Calico WireGuard**（本课程底层 CNI） | L3/L4 节点间 WireGuard | `kubectl patch felixconfiguration default --type=merge -p '{"spec":{"wireguardEnabled":true}}'` |

```yaml
# Istio 强制全命名空间 Pod-to-Pod 双向 mTLS 速写模板
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata:
  name: default-strict-mtls
  namespace: secure-ns
spec:
  mtls:
    mode: STRICT
```

### 卡 7：`etcd` 静态加密 `EncryptionConfiguration` 与 PSA `restricted:v1.38`

```bash
# ① 生成 32 字节 Base64 密钥
head -c 32 /dev/urandom | base64
```

```yaml
# ② /etc/kubernetes/enc/enc.yaml（⚠️ identity: {} 必须放在 providers 末尾！）
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
  - resources:
      - secrets
    providers:
      - aescbc:
          keys:
            - name: key1
              secret: <替换为上一步生成的 base64 密钥>
      - identity: {}                    # 兜底读取旧的未加密 Secret；绝不能放在第一位！
```

```bash
# ③ 在 kube-apiserver.yaml 中添加参数并挂载目录（readOnly: true）：
#   --encryption-provider-config=/etc/kubernetes/enc/enc.yaml
# ④ 重写存量 Secret，使其全部落盘为密文！
kubectl get secrets -A -o json | kubectl replace -f -

# ⑤ 直接读取 etcd 验证密文前缀为 k8s:enc:aescbc:v1:key1
ETCDCTL_API=3 etcdctl \
  --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  get /registry/secrets/default/my-secret | hexdump -C | head -n 5
```

**Pod Security Admission（PSA）命名空间强制启用 `restricted`**：

```bash
kubectl label ns prod \
  pod-security.kubernetes.io/enforce=restricted \
  pod-security.kubernetes.io/enforce-version=v1.38 \
  pod-security.kubernetes.io/warn=restricted \
  pod-security.kubernetes.io/audit=restricted \
  --overwrite
```

> 关键提醒：给存量运行了不符合规则的 Pod 的命名空间打 `enforce=restricted` 时，**不会杀掉正在运行的 Pod**，但会拦截后续任何违规的创建或重建！上线前先用 `warn`/`audit` 验证。

### 卡 8：供应链工具链速查（Trivy / Syft / Kubesec / KubeLinter / Cosign）

```bash
# ① Trivy 扫描镜像漏洞、配置缺陷与生成 SBOM
trivy image --severity HIGH,CRITICAL --exit-code 1 nginx:1.27
trivy config ./manifests/
trivy image --format spdx-json -o /tmp/sbom.spdx.json nginx:1.27

# ② Syft（与官方 bom 工具二选一）生成 CycloneDX / SPDX SBOM
syft nginx:1.27 -o spdx-json=/tmp/app.spdx.json
bom generate --image nginx:1.27 --format json --output /tmp/bom.spdx.json

# ③ Kubesec / KubeLinter 静态安全评分与合规检查
kubesec scan deploy.yaml
kube-linter lint deploy.yaml

# ④ Cosign 镜像签名校验（无钥匙 OIDC 或本地公钥）
cosign verify --key /opt/cosign.pub <registry/image:tag>
cosign verify --certificate-identity=<email> --certificate-oidc-issuer=<issuer> <image@sha256:...>
```

**极简基础镜像与 Dockerfile 加固铁律**：使用多阶段构建、`FROM scratch` 或 `gcr.io/distroless/static:nonroot`、显式 `USER 10001`、用固定摘要或具体 Tag（禁用 `latest`）、不往镜像层写入密钥（`ENV`/`ARG` 均可通过 `docker history` 泄露）。

### 卡 9：`ImagePolicyWebhook` 准入插件全链路

`ImagePolicyWebhook` 是 CKS 最容易因路径错漏导致 `kube-apiserver` 启动失败的题型，务必按“**配置文件 → kubeconfig → API Server 挂载与参数 → 负向测试**”四步闭环：

```yaml
# ① /etc/kubernetes/epconfig/admission_config.yaml
apiVersion: apiserver.config.k8s.io/v1
kind: AdmissionConfiguration
plugins:
  - name: ImagePolicyWebhook
    configuration:
      imagePolicy:
        kubeConfigFile: /etc/kubernetes/epconfig/kubeconfig.yaml
        allowTTL: 50
        denyTTL: 50
        retryBackoff: 500
        defaultAllow: false             # ⚠️ 考场高频要求：后端不可达时默认拒绝！
```

```yaml
# ② /etc/kubernetes/epconfig/kubeconfig.yaml（关键字段骨架）
apiVersion: v1
kind: Config
clusters:
- name: trivy-k8s-webhook
  cluster:
    certificate-authority: /etc/kubernetes/epconfig/external-cert.crt
    server: https://image-bouncer-webhook.default.svc:1323/image_policy
contexts:
- name: webhook
  context:
    cluster: trivy-k8s-webhook
    user: api-server
current-context: webhook
users:
- name: api-server
  user:
    client-certificate: /etc/kubernetes/epconfig/apiserver-client-cert.crt
    client-key: /etc/kubernetes/epconfig/apiserver-client-key.key
```

**③ 修改 `/etc/kubernetes/manifests/kube-apiserver.yaml`（先备份到 `/tmp`！）**：
- `--enable-admission-plugins=NodeRestriction,ImagePolicyWebhook`
- `--admission-control-config-file=/etc/kubernetes/epconfig/admission_config.yaml`
- 新增 `volumes` 与 `volumeMounts` 将宿主机 `/etc/kubernetes/epconfig` 挂载至容器内相同路径（`readOnly: true`）。

**④ 负向验证**：提交一个引用黑名单镜像（如带 `latest` 或高危标签）的 Pod，确认 API Server 返回 `image policy webhook backend denied` 或拒绝创建。

### 卡 10：`Falco` 自定义规则 + 应急取证 + `Audit Policy` 溯源

**Falco 自定义规则覆盖（`/etc/falco/falco_rules.local.yaml`）**：

```yaml
- rule: Detect Sensitive Read in Container
  desc: Detect any attempt to read /etc/shadow inside a container
  condition: >
    open_read and container and fd.name = /etc/shadow
  output: >
    %evt.time,%user.name,%proc.cmdline,%container.id,%container.name,%k8s.pod.name,%k8s.ns.name
  priority: CRITICAL
```

```bash
# 校验自定义规则语法后重启 Falco
falco --validate /etc/falco/falco_rules.local.yaml
systemctl restart falco && journalctl -u falco -n 20 --no-pager
```

**节点级应急取证五板斧（从 Pod → 容器 → 进程 → 文件/系统调用）**：

```bash
# ① 由可疑 Pod 名或容器名反查宿主机 PID
crictl ps | grep <可疑容器>
crictl inspect <container-id> | jq '.info.pid'

# ② 查看进程真实可执行文件、启动参数与环境变量（排查伪装进程与恶意参数）
ls -la /proc/<PID>/exe
tr '\0' ' ' < /proc/<PID>/cmdline; echo
tr '\0' '\n' < /proc/<PID>/environ

# ③ 查看进程打开的文件、Socket 连接与实时系统调用
lsof -p <PID>
strace -f -p <PID> -e trace=openat,connect -s 128

# ④ 处置：先保留证据再止损（scale 0 或 delete pod，若为恶意镜像则一并溯源 Deployment）
kubectl get pod <pod> -n <ns> -o jsonpath='{.metadata.ownerReferences[0].name}{"\n"}'
```

**`Audit Policy` 核心配置与 `audit.log` `jq` 溯源**：

```yaml
# /etc/kubernetes/audit/audit-policy.yaml（注意规则【从上到下首条匹配即止】！）
apiVersion: audit.k8s.io/v1
kind: Policy
omitStages: ["RequestReceived"]
rules:
  - level: None                         # 静音高频只读噪音
    verbs: ["get", "watch", "list"]
    resources: [{group: "", resources: ["events"]}]
  - level: Metadata                     # 记录 Secret 元数据（严禁 RequestResponse 泄露明文！）
    resources: [{group: "", resources: ["secrets", "configmaps"]}]
  - level: RequestResponse              # 记录 Pod 变更完整请求与响应体
    namespaces: ["prod"]
    verbs: ["create", "update", "patch", "delete"]
    resources: [{group: "", resources: ["pods"]}]
  - level: Metadata                     # 兜底规则
```

```bash
# 在 kube-apiserver.yaml 挂载并追加：
#   --audit-policy-file=/etc/kubernetes/audit/audit-policy.yaml
#   --audit-log-path=/var/log/kubernetes/audit.log
#   --audit-log-maxage=30 --audit-log-maxbackup=10 --audit-log-maxsize=100

# 使用 jq 快速溯源“谁在何时删除了 prod 下的 Secret”
jq -c 'select(.verb=="delete" and .objectRef.resource=="secrets" and .objectRef.namespace=="prod")
  | {time:.requestReceivedTimestamp, user:.user.username, ip:.sourceIPs, name:.objectRef.name, code:.responseStatus.code}' \
  /var/log/kubernetes/audit.log
```

---

## 26.4 CKS 考场 2 小时节奏与“零翻车”保命铁律

### 26.4.1 2 小时四阶段推进策略

```mermaid
flowchart LR
    S["① 0–2 min 初始化\n配 vim / alias / $do\n通览全部 15–16 题"] --> P1["② 2–65 min 高把握先行\nNetPol / RBAC / SA / PSA\nTrivy / 二进制校验 / 不可变性"]
    P1 --> P2["③ 65–105 min 控制面攻坚\nImagePolicyWebhook / Audit\nEncryptionConfig / kube-bench / Falco"]
    P2 --> CHK["④ 105–120 min 终盘核验\n确保所有集群 Ready\n复查输出文件与负向验证"]

    style S fill:#F5F5F5,stroke:#666666
    style P1 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style P2 fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style CHK fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
```

> 读图要点：CKS 中改坏控制面静态 Pod 最消耗时间且最容易引发连锁恐慌。**把高把握、低风险的命名空间/应用级任务放在前半场（2–65 min）落袋为安**，把需要动 `kube-apiserver.yaml` 的重型题集中在 65–105 min，每改完一次立刻验证 API Server 恢复健康再推进下一题。

### 26.4.2 动 `kube-apiserver.yaml` 必备份与 `crictl logs` 急救三步法

```bash
# ① 修改前永远先 cp 备份到 /tmp（切勿备份在 /etc/kubernetes/manifests/ 下！）
cp /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/apiserver.yaml.bak

# ② 修改后等待约 20–40 秒，监控容器重建状态
watch -n 2 "crictl ps | grep kube-apiserver"

# ③ 若 API Server 拒绝连接（6443 refused），按顺序急救：
crictl ps -a | grep kube-apiserver                 # 找到最新 Exited 容器 ID
crictl logs --tail=40 <CONTAINER_ID>               # 直读精确报错行（flags/yaml/mount）
# 若 2 分钟内无法定位，立即回滚再冷静排查：
cp /tmp/apiserver.yaml.bak /etc/kubernetes/manifests/kube-apiserver.yaml
```

> 🔧 **真实生产排障微案例：备份文件引发的静态 Pod 双胞胎死循环**
> **现象**：某工程师在加固 `kube-apiserver.yaml` 前顺手执行 `cp kube-apiserver.yaml kube-apiserver.yaml.bak` 保存在同一目录 `/etc/kubernetes/manifests/`，随后发现节点出现同名冲突、`kubelet` 日志持续报错且集群偶发 `503`。
> **证据链**：`journalctl -u kubelet -n 50` 显示 kubelet 不断扫描 `/etc/kubernetes/manifests/` 下的所有文件并尝试创建重复镜像 Pod。
> **根因**：kubelet 对静态 Pod 目录采用全目录扫描，不会忽略 `.bak` 后缀。
> **修复与防复发**：将备份文件移至 `/tmp/`，从此严守“静态 Pod 备份绝对不出 `/tmp/`”铁律。


### 26.4.3 “防锁死控制面”与考场零失误清单

1. **绝不删除 `RBAC` 或 `Node` 鉴权模式**：`--authorization-mode` 只能收紧为 `Node,RBAC`（移除 `AlwaysAllow`），误删 `RBAC` 会导致集群所有控制器与 `kubectl` 立即瘫痪。
2. **谨慎给 `kube-system` 打 `restricted` PSA**：系统组件（CNI、kube-proxy、Falco）依赖特权与 hostNetwork，误打强制标签会导致节点网络或监控重建失败。
3. **核对上下文与 SSH 节点双重身份**：每次执行节点操作前敲 `hostname && kubectl config current-context` 确认“人在哪台节点、手连哪个集群”。
4. **改完配置必做“正向 + 负向”双验证**：例如做完 `ImagePolicyWebhook` 不仅要看 API Server Running，还要试跑一个违规镜像 Pod 确认被拒；做完 `EncryptionConfiguration` 务必查 `etcdctl get` 确认密文前缀。
5. **留心文件输出与权限细节**：题目要求把扫描报告、SBOM 或被攻击 Pod 名写入指定路径时，用 `cat <文件>` 复核无多余提示词或换行错误。

---

## 26.5 4–6 周 CKS 备考冲刺路线图与考前自检表

```mermaid
flowchart TB
    W1["阶段一（第 1–2 周）：平台与系统加固\n精读 Ch03 / Ch10 / Ch12–Ch15\n完成实验 03 / 10 / 12–15\n重点：NetPol / IMDS / kube-bench / AppArmor / gVisor"]
    W2["阶段二（第 3–4 周）：供应链与运行时攻坚\n精读 Ch01 / Ch16 / Ch17\n完成实验 01 / 16 / 17\n重点：Trivy / SBOM / ImagePolicyWebhook / Falco / Audit"]
    W3["阶段三（第 5–6 周）：全真模拟与急救训练\n刷透 2 次官方 Killer.sh 模拟考\n专项演练改坏 apiserver 后 90 秒 crictl logs 救回\n考前 1 天过完 26.3 十大速写卡与自检清单"]

    W1 --> W2 --> W3

    style W1 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style W2 fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style W3 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：CKS 的 4–6 周计划前 4 周按“平台系统 → 供应链 → 运行时”逐层击穿实验 14–17，最后 2 周务必重点打磨 **Killer.sh 模拟考时间管理**和 **API Server 故障急救肌肉记忆**。

| 周次 | 核心学习与实验目标 | 对应章节 / 实验 |
|:---:|:---|:---|
| **第 1 周** | NetworkPolicy 默认拒绝 + IMDS 阻断、Ingress TLS、二进制校验、RBAC/SA 收紧 | Ch03/10/12 · 实验 03/10/12 |
| **第 2 周** | `kube-bench` 扫描修复、`etcd` 静态加密、PSA、`AppArmor`/`Seccomp`、gVisor 与 mTLS | Ch13/14/15 · 实验 13/14/15 |
| **第 3 周** | 镜像瘦身、Trivy 漏洞与配置扫描、SBOM 生成、Kubesec/KubeLinter、Cosign 验签 | Ch01/16 · 实验 01/16 |
| **第 4 周** | `ImagePolicyWebhook` 全链路、Falco 规则、进程取证、`Audit Policy` 与 `jq` 溯源 | Ch16/17 · 实验 16/17 |
| **第 5–6 周** | 综合安全合规验收、Killer.sh 全真模拟（2 次）、错题与急救演练复盘 | Ch23/26 · 实验 23 |

**CKS 考前终极自检清单（全部打勾再进考场）**：

- [ ] 确认前置 **CKA 认证状态有效**，且已核实 LF 账号下证书关联（享受 2026-06-18 CARE 联动续期）
- [ ] 不看文档，3 分钟内写出 **default-deny + 阻断 `169.254.169.254/32` 的 `NetworkPolicy`**
- [ ] 熟练完成 **`kube-bench` → `/tmp` 备份 → 修复 apiserver/etcd/kubelet → 重启验证**闭环
- [ ] 5 分钟内完成 **AppArmor `Localhost`（GA 字段）+ Seccomp `Localhost`** 加载与绑定
- [ ] 不翻笔记写出 **`EncryptionConfiguration`（`aescbc` + 末尾 `identity: {}`）** 并重写全量 Secret
- [ ] 熟练敲出 **`trivy`、`syft`/`bom`、`kubesec`、`kube-linter`、`cosign verify`** 核心参数
- [ ] 独立打通 **`ImagePolicyWebhook`**（`defaultAllow: false` + 挂载 + 负向拒绝验证）
- [ ] 独立完成 **`Falco` 规则校验、`crictl`/`/proc`/`lsof`/`strace` 溯源、`Audit Policy` + `jq` 查询**
- [ ] 故意改错一次 `kube-apiserver.yaml`，能在 **90 秒内通过 `crictl logs` 定位并修复恢复**
- [ ] 在 Killer.sh CKS 模拟考中稳定达成 **65%+**，并已完成 PSI 系统环境、单显示器与身份证件检测

---

## 本章小结

- **CKS 定位与新政**：前置需持有效 CKA；2026 年 6 月 18 日起通过/续期 CKS 自动顺延 CKA（及 KCSA/KCNA）。考试时长 120 分钟、66% 及格，允许查阅 LF 基础白名单域名及题面 Quick Reference 框内工具文档。
- **权重与映射**：Cluster Setup（15%）+ Cluster Hardening（15%）+ System Hardening（10%）占 40%，Microservice Vulns（20%）+ Supply Chain（20%）+ Runtime Security（20%）占 60%；全部 26 项官方考点已与本书 Ch01–Ch23 及实验 01–23 建立 1:1 映射。
- **十大攻防速写卡**：完整覆盖 CIS 修复、IMDS 阻断、RBAC/SA 收紧、`sha512sum`/宿主机审计、AppArmor/Seccomp、gVisor/mTLS、etcd 加密/PSA、供应链扫描验签、`ImagePolicyWebhook`、Falco/取证/Audit。
- **保命核心**：动 `kube-apiserver.yaml` 前**永远先备份到 `/tmp`**，异常时用 `crictl ps -a` + `crictl logs` 精准排障，先拿稳高把握 60% 分值再攻坚控制面重型题。

> **结语**：拿下 **CKA + CKAD + CKS 三证**，意味着你已完整具备 Kubernetes 集群搭建运维、应用云原生交付与纵深安全攻防三大核心能力。祝你冷静作答、一次通关！

## 思考题（自测）

1. 【考场规则】2026 年 6 月 18 日起，Linux Foundation 的 CARE 政策为 CKS 持证者带来了什么变化？在 CKS 考试浏览器中，为什么不应直接手敲打开 `trivy.dev` 或 `apparmor.net`？

    > ✅ **查看参考答案**
    > 自 **2026 年 6 月 18 日**起，通过或续期 **CKS** 会通过 CARE 政策自动顺延/恢复历史已取得的 **CKA** 有效期（同时级联续期 KCSA 与 KCNA，但不追溯 2026-06-18 之前通过的 CKS）。在 PSI 远程桌面中，Trivy、AppArmor 等工具文档并未无条件列入全局基础白名单（全局基础清单为 `kubernetes.io/docs`、`kubernetes.io/blog`、`falco.org/docs`、`bom` CLI 文档、`etcd.io/docs`、`ingress-nginx` 遗留文档、`docs.cilium.io` 与 `istio.io/latest/docs`），**只有在题面 Quick Reference 框内明确给出了链接才可访问**，擅自打开未授权外链可能触发监考违规警告（§26.1.1、§26.1.2）。


2. 【etcd 加密】配置 `EncryptionConfiguration` 时，为什么 `identity: {}` 必须放在 `providers` 列表的最后一位？开启加密并重启 `kube-apiserver` 后，存量已创建的 Secret 会自动加密吗？

    > ✅ **查看参考答案**
    > Kubernetes API Server 在**写入** Secret 时总是使用 `providers` 列表的**第一位**（即 `aescbc`）；在**读取** Secret 时则按列表顺序逐个尝试解密。把 `identity: {}` 放最后，既能保证新写入的数据全部加密，又能兜底读取尚未重新加密的历史明文 Secret；若误把 `identity: {}` 放第一位，所有新建 Secret 将继续以明文落盘。开启配置重启后**存量 Secret 不会自动重新加密**，必须执行 `kubectl get secrets -A -o json | kubectl replace -f -` 全量触发重写（§26.3 卡 7）。


3. 【静态 Pod 急救】你修改 `/etc/kubernetes/manifests/kube-apiserver.yaml` 加入 `ImagePolicyWebhook` 后，`kubectl get nodes` 立刻报错 `connection refused 6443`。写出你的 3 步急救命令，并说明为什么绝对不能把备份文件放在 `/etc/kubernetes/manifests/` 里。

    > ✅ **查看参考答案**
    > 急救 3 步：① `crictl ps -a | grep kube-apiserver` 找到最新退出的容器 ID；② `crictl logs --tail=40 <CONTAINER_ID>` 读取精确参数、YAML 缩进或挂载路径报错；③ 若 2 分钟内无法定位，立即 `cp /tmp/apiserver.yaml.bak /etc/kubernetes/manifests/kube-apiserver.yaml` 回滚恢复。不能把 `.bak` 备份留在 `/etc/kubernetes/manifests/` 的原因是 **kubelet 会扫描该目录下全部文件并试图创建同名冲突的第二个静态 Pod**，引发持续重启或异常（§26.4.2）。


4. 【网络与元数据防护】写出两条独立场景的要点：① 如何通过 `NetworkPolicy` 仅阻断 `prod` 命名空间内所有 Pod 访问云元数据端点 `169.254.169.254/32`，同时放行其他出站流量？② 如何验证某个容器确实跑在 gVisor `runsc` 沙箱中？

    > ✅ **查看参考答案**
    > ① 在 `prod` 命名空间创建 `NetworkPolicy`，`spec.podSelector: {}`、`policyTypes: ["Egress"]`，在 `egress[].to[].ipBlock` 中设置 `cidr: 0.0.0.0/0` 并通过 `except: ["169.254.169.254/32"]` 精确排除元数据地址（§26.3 卡 2）。② 在 Pod 上指定 `spec.runtimeClassName: gvisor` 后，执行 `kubectl exec <pod> -- dmesg`（应出现 `Starting gVisor` 字样）或检查 `uname -r` 返回的内核标识不同于宿主机内核（§26.3 卡 6）。


5. 【供应链与准入】在 `ImagePolicyWebhook` 的 `admission_config.yaml` 中，若题面要求“当外部镜像扫描后端不可达时必须拒绝创建 Pod”，应如何设置？此外还必须在 `kube-apiserver.yaml` 中同步哪三处配置？

    > ✅ **查看参考答案**
    > 必须在 `admission_config.yaml` 中将 `defaultAllow` 显式设为 **`false`**（fail-closed 模式，后端超时或异常时默认拒绝）。在 `kube-apiserver.yaml` 中须同步三处：① `--enable-admission-plugins` 追加 `ImagePolicyWebhook`（保留 `NodeRestriction`）；② 新增 `--admission-control-config-file=/etc/kubernetes/epconfig/admission_config.yaml`；③ 新增 `volumes` 与 `volumeMounts` 将宿主机配置目录（含 `admission_config.yaml`、`kubeconfig.yaml` 及证书文件）只读挂载至容器内相同路径（§26.3 卡 9）。


6. 【运行时取证与审计】在 `Audit Policy` 中，为什么对 `secrets` 资源通常只配置 `level: Metadata` 而禁止设为 `RequestResponse`？发现节点上某个容器行为异常后，请说出从 `crictl` 定位到系统调用分析的 4 步取证链路。

    > ✅ **查看参考答案**
    > `RequestResponse` 会将 HTTP 请求体与响应体完整写入 `audit.log`，对 `secrets` 开启此级别会导致明文/Base64 凭据直接暴露在日志系统和下游采集链路中，违背最小暴露原则；因此应使用 `Metadata` 仅记录“谁、何时、对哪个 Secret 执行了什么动词”（§26.3 卡 10）。4 步取证链路：① `crictl ps` 定位可疑容器 ID 并用 `crictl inspect <id> | jq '.info.pid'` 获取宿主机 PID；② 查 `/proc/<PID>/exe`、`/proc/<PID>/cmdline` 与 `/proc/<PID>/environ` 排查伪装进程；③ 用 `lsof -p <PID>` 查看打开的文件与 Socket 外联；④ 用 `strace -f -p <PID> -e trace=openat,connect` 抓实时系统调用，固定证据后再删 Pod 或缩容 Deployment 止损。


---
