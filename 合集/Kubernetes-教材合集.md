# Kubernetes 容器云原生实战课程 · 教材合集（19 章）

> 一源多出标准 Markdown 合集 · 适配 Kubernetes v1.38 升级版

> 本文件由 `scripts/export_standard_md.py` 自动从源码转译合并，已将网页版交互组件降级为标准 Markdown，可直接导入飞书或离线阅读。


---

# 第 1 章 容器与云原生基础

> **版本基线**：OCI v1.1 · cgroup v2 · containerd 2.2 ｜ **建议学时**：3 学时（理论 2.5h + 热身 0.5h） ｜ **前置章节**：无（课程起点，建议熟悉 Linux 基础命令） ｜ **配套实验**：无强制实验 · 可选热身衔接 实验 01 ｜ **CKA 考核域**：前置底座（支撑运行时与排障）

> 本章是整门课程的技术地基：在进入 Kubernetes（第 2 章）之前，先把“容器到底是什么、它靠 Linux 内核哪些机制隔离与限额、OCI 运行时链路如何分层解耦、为什么单机容器扛不住生产规模、以及云原生生态为何收敛到 Kubernetes”一次讲透。全文统一对齐现代 Linux **cgroup v2**、**containerd 2.2** 与 **Kubernetes v1.38** 基线。

## 学习目标

学完本章，你应该能够：

1. 准确说明虚拟机与容器的本质差异，并解释 Linux **Namespaces（隔离）** 与 **cgroups v2（限额）** 的底层协作原理
2. 解释镜像分层与 **OverlayFS（写时复制）** 机制，说清“容器为什么默认无持久化”及多阶段构建瘦身原则
3. 完整画出 **OCI 运行时调用链路**（`kubelet` → CRI → `containerd` → `containerd-shim-runc-v2` → `runc` → Linux 内核），并说明每一层的解耦价值
4. 区分 Docker 的镜像/容器/仓库三要素，以及 Docker 与 `containerd` 在 OCI 标准下的分工关系
5. 分析容器化应用在**单机场景**下的七大生产痛点，说明“为什么必须引入编排器”
6. 阐述云原生定义、现代 CNCF 全景核心层次，并对比 Kubernetes / Docker Swarm / Apache Mesos / HashiCorp Nomad，给出编排器选型逻辑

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
    KL["kubelet\n（节点代理）"] -->|"CRI（gRPC）\nRunPodSandbox\nCreateContainer"| CTD["containerd 2.2\n（高层运行时\n管理镜像/存储/快照）"]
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

## 1.2 Docker 快速回顾与 OCI 工具链

> 本课程生产与实验环境统一使用 `containerd 2.2` 作为 Kubernetes 运行时，不强求精通 Docker；但理解镜像/容器/仓库三要素，有助于快速上手构建与调试。

### 1.2.1 三大核心概念

| 概念 | 形象类比 | 技术本质 |
| :--- | :--- | :--- |
| **镜像（Image）** | 只读安装包 / 软件模板 | 符合 OCI Image Spec 的只读分层产物（应用 + 依赖 + 启动配置） |
| **容器（Container）** | 运行中的应用程序实例 | 镜像叠加可写层 + Namespaces + cgroups v2 启动后的受控进程组 |
| **仓库（Registry）** | 企业应用商店 | 符合 OCI Distribution Spec 的镜像存储与分发服务（Docker Hub / Harbor / ACR 等） |

### 1.2.2 常用命令速查（附 `nerdctl` / `ctr` 对应认知）

```bash
docker build -t myapp:v1.0 .          # 构建 OCI 镜像（推荐用具体版本 tag，避免 :latest）
docker images                         # 查看本地镜像列表
docker pull nginx:1.27                # 从仓库拉取指定版本镜像
docker run -d -p 8080:80 nginx:1.27   # 后台启动容器并映射宿主机端口
docker ps                             # 查看运行中容器
docker exec -it <容器> /bin/sh        # 进入容器命名空间执行交互调试
docker logs -f <容器>                 # 实时查看容器标准输出日志
docker rm -f <容器>                   # 强制删除容器（可写层随之消失）
docker rmi <镜像>                     # 删除本地镜像（若无容器引用）
```

> **衔接 Kubernetes 工具链**：在没有安装 Docker 的 `containerd` 节点上，排查运行时容器与镜像通常使用 CRI 官方调试工具 **`crictl`**（`crictl ps`、`crictl images`、`crictl logs`），或兼容 Docker CLI 体验的 **`nerdctl`**（第 3 章与实验 01 实操）。

### 1.2.3 运行时 CLI 工具对照：`docker` / `nerdctl` / `crictl` / `ctr`

在 Kubernetes `containerd` 节点上，经常会遇到多个看似都能“管容器”的命令行工具，混淆它们的命名空间与定位是排障新手的头号误区：

| 工具 | 定位与协议 | 是否兼容 Docker 参数 | 可见 K8s 容器（`k8s.io` 命名空间） | 典型适用场景 |
| :--- | :--- | :---: | :---: | :--- |
| **`docker`** | Docker Engine 专属 CLI | 原生 | **否**（走 `dockerd` 独立管理） | 开发机本地构建镜像与调试 |
| **`crictl`** | **Kubernetes CRI 官方调试 CLI** | 接近 Docker | **是**（原生面向 Pod/容器排障） | **K8s 节点排障首选**（控制面失联时查日志/沙箱） |
| **`nerdctl`** | `containerd` 社区全功能 CLI | 高度兼容 | 需加 `-n k8s.io` | 替代 Docker 在 `containerd` 节点构建/运行镜像 |
| **`ctr`** | `containerd` 内置底层测试 CLI | 差异较大 | 需加 `-n k8s.io` | 底层镜像 `tag`、导入离线包（如国内注入 `pause` 镜像） |

> ℹ️ **排障关联**
> 当 `kube-apiserver` 宕机导致 `kubectl logs` 完全不可用时，登录问题节点执行 `crictl ps -a` 与 `crictl logs <容器ID>`，是定位控制面静态 Pod 启动失败的**保命命令**（第 3、16 章深化）。


### 1.2.4 工程实战：多阶段构建与镜像瘦身原理

结合 §1.1.4 的 OverlayFS 分层原理，生产镜像应严守“**构建环境与运行环境分离**”的原则。以下 Go 应用 Dockerfile 对比直观展示了为什么多阶段构建是云原生标配：

```dockerfile
# 第一阶段：构建阶段（含完整编译器与源码，仅用于产出二进制）
FROM golang:1.24-alpine AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /out/app ./cmd/server

# 第二阶段：最终运行阶段（仅拷贝静态二进制 + 非 root 用户运行）
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder /out/app /app
USER 65532:65532
ENTRYPOINT ["/app"]
```

- **体积对比**：单阶段构建打包 Go 工具链后动辄 **300–800MB**；多阶段构建配合 `distroless` 仅 **10–20MB**，节点扩容拉镜像耗时从数十秒降至 1 秒内。
- **安全加固**：最终镜像没有 `sh`、`curl`、`apt`，即便业务代码出现命令注入漏洞，攻击者也几乎找不到可利用的本地工具，直接衔接第 4 章 `SecurityContext` 与第 12 章供应链安全。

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
| **缺少负载均衡** | 10 个后端副本之间如何按健康状态均匀分发流量？ | Service 四层内核转发 + **Gateway API** 七层路由与权重切分（第 9 章） |
| **“活着”不等于“能用”** | Java 进程没挂但线程池死锁，用户请求全部 504 | `startupProbe` / `readinessProbe` / `livenessProbe` 三探针协同（第 4 章） |
| **有状态存储丢失** | 容器删除即丢可写层，数据库与文件怎么跨节点保留？ | PV / PVC / StorageClass / CSI 持久化存储抽象（第 10 章） |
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
    L5["交付、GitOps 与平台工程\nHelm · Kustomize · Argo CD · Flux（第 17 章）"]
    L4["可观测性与安全治理\nPrometheus · Grafana · OpenTelemetry · Kyverno · Falco · Trivy（第 12/13/15 章）"]
    L3["流量入口、服务网格与发现\nGateway API（Envoy Gateway）· CoreDNS · Istio · Linkerd（第 9 章）"]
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
| **容器运行时（CRI）** | `containerd` 2.2、`CRI-O`、Kata Containers | 拉取镜像、创建沙箱并驱动 `runc`/轻量 VM | 第 1、3 章 |
| **编排核心** | **Kubernetes v1.38** | 调度、自愈、扩缩容、声明式控制循环 | 全书主线 |
| **网络与网关（CNI / L7）** | Calico v3.32+、Cilium、**Envoy Gateway**（Gateway API） | Pod 扁平网络、微隔离策略、七层路由与灰度 | 第 3、9 章 |
| **持久化存储（CSI）** | local-path、NFS、Rook-Ceph、Longhorn | 动态卷供应、快照与多副本共享 | 第 10 章 |
| **可观测性** | Prometheus、Grafana、OpenTelemetry、Loki | 指标（Metrics）、日志（Logs）、链路（Traces） | 第 15 章 |
| **交付与 GitOps** | Helm、Kustomize、Argo CD | 应用模板化打包、多环境配置复用与声明式发布 | 第 17 章 |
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

本章为基础原理铺垫，**无强制实验**。如果你想在搭建 Kubernetes 集群（第 3 章）之前先建立直观手感，可在任意装有 Docker 的 Linux 机器上用 3 分钟体验“容器 = 受控隔离进程”：

```bash
# 1. 启动一个隔离的 nginx 容器（使用明确版本 tag）
docker run -d --name demo -p 8080:80 nginx:1.27

# 2. 进入容器内部观察隔离视图（PID 命名空间与 UTS 命名空间）
docker exec -it demo sh -c "hostname && ps -ef | head -5"

# 3. 观察可写层特性：写入临时文件后删除容器，文件随可写层销毁
docker exec demo sh -c "echo temp > /tmp/test.txt && ls -l /tmp/test.txt"
docker rm -f demo
```

> **观察点**：容器内 `nginx` 的 PID 是 `1`、`hostname` 是容器 ID，但在宿主机执行 `ps -ef | grep nginx` 能看到它的真实宿主机 PID；删除容器后 `/tmp/test.txt` 消失，但本地 `nginx:1.27` 只读镜像仍在。正式环境搭建与 `crictl` 实操衔接 [实验 01“集群安装”](../manual/01-cluster-installation.md)。

---

## 本章小结

- **容器本质**：共享宿主机 Linux 内核的一组受控进程；**Namespaces** 负责“隔离视图”，**cgroups v2**（统一层级树 + PSI 观测）负责“资源限额与防争抢”。
- **镜像分层与 OverlayFS**：只读层（`lowerdir`）共享复用 + 顶部可写层（`upperdir`）写时复制；删除容器即可写层销毁，这是容器默认无状态的底层根源。
- **OCI 三规范与运行时链路**：Image / Runtime / Distribution 三规范打通生态；Kubernetes 沿 `kubelet → CRI → containerd → shim → runc → 内核` 分层解耦，其中 `shim` 保障了升级运行时不中断业务容器。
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


> 🎯 **CKA 考点标注（前置基础 · 支撑全考纲运行时与排障）**
>
> - **无直接独立考题**，但本章机制是理解**域 1（集群架构与运行时 25%）**和**域 5（故障排查 30%）**的底层钥匙。
> - **高频间接关联**：cgroup v2 与 `SystemdCgroup` 对齐（第 3 章节点安装）、OverlayFS 可写层写满触发 `DiskPressure` 驱逐、内存超 `memory.max` 触发 OOM Killer（退出码 `137`）、OCI 标准下的 `crictl` 运行时排查。


---

# 第 2 章 Kubernetes 概述与架构

> **版本基线**：Kubernetes v1.38（GA） ｜ **建议学时**：4 学时（含 30min 沙盒） ｜ **前置章节**：第 1 章 容器与云原生 ｜ **配套实验**：实验 01 · Killercoda 沙盒 ｜ **CKA 考核域**：域 1 架构（25%）· 排障底座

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
| 多副本流量如何均衡分发 | **四层/七层流量治理**：Service + Gateway API / Ingress | §2.5.2、第 9 章 |
| “进程活着”不等于“服务可用” | **健康探针**：`startup` / `readiness` / `liveness` 探针 | 第 4 章 |
| 容器删除即丢失本地数据 | **持久化存储抽象**：Volume / PV / PVC / StorageClass / CSI | 第 10 章 |
| 配置与密钥散落、难以热更新 | **外部化配置**：ConfigMap / Secret + 静态加密 | 第 8 章、第 13 章 |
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
> 排查任何集群级问题，第一步往往是 `kubectl get nodes -o wide`，确认所有节点状态均为 `Ready`（第 16 章展开分层排障）。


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
> **无状态用 Deployment、有状态用 StatefulSet、每节点守护用 DaemonSet、一次性批处理用 Job、周期定时用 CronJob**。完整实操见实验手册（实验 03）。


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
- **权限边界隔离**：RBAC 权限（Role / RoleBinding）可精准限制在单个 Namespace 内（第 11 章）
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
> Namespace 隔离的是**对象名称、RBAC 权限和资源配额**，**默认并不隔离网络流量**——`dev` 命名空间的 Pod 默认可以直接 `curl` 到 `prod` 命名空间的数据库 Pod！实现网络隔离必须配置 **NetworkPolicy**（第 9 章详解）。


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
- **数据安全**：`Secret` 在 `etcd` 中默认以未加密的明文（protobuf/base64）落盘，生产必须开启静态加密（`EncryptionConfiguration` / KMS v2，第 13 章详解）
- **端口**：`2379`（客户端读写端口，仅 `kube-apiserver` 访问）、`2380`（etcd 集群节点间 Raft 同步端口）
- **职责边界**：`etcd` 只存**集群元数据与期望状态**，绝不存储业务应用数据（业务数据放在 PV 存储卷中，第 10 章）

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
> Pod 长期处于 `Pending` 状态，十有八九卡在过滤阶段——立即执行 `kubectl describe pod <pod名>` 查看 `Events` 中的 `FailedScheduling` 原因（常见：CPU/内存不足、污点未容忍、PVC 未绑定，第 16 章详解）。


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

> **衔接实验手册**：上述基础命令的完整训练见 [实验 01“Kubectl 基础与公共操作”](../manual/01-cluster-installation.md)；第 3 章搭建完自有 3 节点集群后，欢迎重新跑一遍深化手感。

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

> **版本基线**：Kubernetes v1.38 · containerd 2.2 · Calico v3.32+ ｜ **建议学时**：5 学时（理论 2h + 搭建实验 3h） ｜ **前置章节**：第 1 章 · 第 2 章 ｜ **配套实验**：实验 01 集群安装 · 实验 12 维护 ｜ **CKA 考核域**：域 1 架构、安装与配置（25% · 最高权重）

> 本章系统拆解 **Kubernetes v1.38** 集群从零落地的**原理、架构规划与选型决策**——第 2 章认识的每个组件（`kube-apiserver`、`etcd`、`kube-scheduler`、`kubelet`、`containerd`、CNI），都会在本章说清“为什么这么配、底层怎么初始化、踩坑根因是什么”。具体命令行步骤与国内镜像脚本统一收拢在实验手册 [实验 01“集群安装”](../manual/01-cluster-installation.md)。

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

> **资源底线**：实验节点每台至少 **2 核 / 2GB 内存 / 20GB 磁盘**（推荐 **4 核 / 8GB / 40GB SSD** 跑实验 07–14 更从容）。**硬性前提：所有节点之间内网互通，且延迟稳定。**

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

> **容量红线**：`etcd` 默认存储配额仅 **2GB**（最大建议不超过 **8GB**），超限会触发 `NOSPACE` 告警并切为只读模式。生产必须定期执行快照备份、压缩（`compact`）与碎片整理（`defrag`）（第 14 章详解）。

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

`kubeadm init` 执行完毕后，控制面最重要的“命脉资产”全部落在 `/etc/kubernetes/` 下，这也是第 13 章证书加固与第 14 章备份升级的核心现场：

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

1. **完整教学闭环**：第 9 章需要实战演练标准 `NetworkPolicy` 微隔离——Flannel 不支持策略隔离，Calico 原生支持且语义精准。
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

> 海外或直连网络通畅环境可跳过本节。本节只讲**问题根因与分类思路**，具体预测试脚本、加速站清单与实测踩坑记录见 [实验 01 附录 A–F](../manual/01-cluster-installation.md)。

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
> 记得在 `/etc/containerd/config.toml` 的 `[plugins.'io.containerd.cri.v1.images'.registry]` 中设置 `config_path = "/etc/containerd/certs.d"`，否则 `hosts.toml` 不会被加载（实测脚本与完整参数见 [实验 01 附录 B](../manual/01-cluster-installation.md)）。


> 🔧 **真实生产排障微案例：containerd 2.2 升级后控制面卡死在 wait-control-plane**
> **现象**：某运维团队在新装的 Ubuntu 24.04 + Kubernetes v1.38 集群上沿用旧脚本安装 `containerd 2.2` 并修改 `config.toml`，执行 `kubeadm init` 后持续卡在 `[wait-control-plane] Waiting for the kubelet to boot up the control plane...`，最终超时报错。
> **根因**：`journalctl -u kubelet` 中出现两条关键错误——① `failed to pull sandbox image "registry.k8s.io/pause:3.10.1": deadline exceeded`；② 旧脚本用 `sed` 匹配的是 containerd 1.x 的 `io.containerd.grpc.v1.cri`，导致 `containerd 2.2`（`version = 3`）中 `SystemdCgroup = true` 根本未生效！
> **修复**：重新生成 `version = 3` 配置，按新路径 `[plugins.'io.containerd.cri.v1.runtime'.containerd.runtimes.runc.options]` 正确设置 `SystemdCgroup = true`，在 `pinned_images` 对齐可达 `pause` 镜像并重启 `containerd` 与 `kubelet`，无需 `kubeadm reset`，控制面 40 秒内全绿通过。


---

## 3.10 安装完成之后：立刻衔接日常维护

集群刚刚装好、还没有跑重要业务时，就是建立运维安全网的最佳时刻（动手实操见 [实验 12“集群维护与运维”](../manual/12-cluster-maintenance.md)，原理见第 14 章）：

- **第一件事：演练一次 `etcd` 快照备份与状态检查**——`etcd` 丢了等于集群失忆，先确认 `etcdctl snapshot save` 与 `snapshot status` 链路打通并纳入定时任务。
- **第二件事：记录证书到期时间**——`kubeadm certs check-expiration` 确认默认 1 年有效期，提前规划自动续期或日历提醒（第 13 章）。

---

## 3.11 实验演练指引

本章配套实验手册 [实验 01“集群安装”](../manual/01-cluster-installation.md) 与 [实验 12“集群维护与运维”](../manual/12-cluster-maintenance.md)：

- **实验 01（必做 · 10 步标准安装）**：节点初始化与 cgroup v2 校验 → `containerd 2.2` 配置 → 安装三件套并 `hold` → `kubeadm init` → Worker `join` → 部署 Calico v3.32+ → 四层验收。
- **实验 01 附录 A–F（按需）**：国内加速站实测脚本、containerd `version = 3` 配置原理、版本兼容组合、一键 Worker 脚本与典型踩坑复盘。
- **实验 12（后续衔接）**：`etcd` 快照备份恢复演练、`kubeadm upgrade` 滚动升级与节点 `cordon`/`drain` 维护。

---

## 本章小结

- **部署方式选型**：`kubeadm` 过程透明、可扩展且 CKA 必考；云托管适合生产省心，minikube/kind/k3s 适合本地体验。
- **四大前置规划**：3 节点教学最优；`kubeadm`/`kubelet`/`kubectl` 三件套锁齐 v1.38；**节点 / Pod / Service 三个网段绝不能重叠**；关闭 swap、加载 `overlay`/`br_netfilter`、开启 `ip_forward` 并确认 **cgroup v2**。
- **etcd 与 HA**：生产必须高性能 SSD（fsync `< 10ms`），严格采用 **3/5 奇数节点**；中小规模用 Stacked 堆叠式，超大规模拆分 External 外部独立式。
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


> 🎯 **CKA 考点标注（域 1：集群架构、安装与配置 · 权重 25%，最高权重域）**
>
> - **必考命令**：`kubeadm init`（核心参数与 `v1beta4` 配置文件）、`kubeadm join`、`kubeadm token create --print-join-command`、`kubeadm config images pull`、`kubeadm reset`
> - **必考机制**：`init` 七步流程与静态 Pod 目录（`/etc/kubernetes/manifests/`）、TLS Bootstrap、`SystemdCgroup = true` 与 cgroup v2、CNI 与 `Ready` 关系、Pod 网段一致性、`etcd` 奇数节点与 HA 拓扑
> - **必考排障（联动域 5，30%）**：`wait-control-plane` 卡死（镜像/`pause`/cgroup 驱动）、节点持续 `NotReady`（`kubelet` 与 CNI）、网段冲突导致跨节点不通
> - **考试环境提示**：CKA 考场网络可直连官方镜像源，掌握标准流程与底层原理即可，国内镜像加速属于本地自建加成。


---

# 第 4 章 Pod 与容器

> **版本基线**：Kubernetes v1.38（原生 Sidecar GA · Pod 级 resources GA） ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 2 章 · 第 3 章 ｜ **配套实验**：实验 02 解析 Pod（10 个 Lab） ｜ **CKA 考核域**：域 2 工作负载与调度（15%）· 域 5 排障（30%）

> 本章是“在集群上跑应用”的第一课，也是后续控制器（第 5 章）、调度（第 6 章）、资源治理（第 7 章）、配置与存储（第 8、10 章）的共同基石。在全面修复与补强传统核心机制之外，本章已对齐 **Kubernetes v1.38** 最新生产能力：完整讲透**原生 Sidecar 容器（`initContainers[].restartPolicy: Always`）** 与 **Pod 级 `resources`（v1.38 GA）**，彻底消除多容器编排的历史痛点。

## 学习目标

学完本章，你应该能够：

1. 解释“Pod 为什么是调度的最小单元”，说清 Pod 内多个容器共享与隔离的内核边界
2. 区分多容器 Pod 的三种经典协作模式（Sidecar / 适配器 / 大使）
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


### 4.1.3 多容器协作的三种经典模式

大多数情况下，**一个 Pod 只放一个容器**（运维最简单、扩缩容粒度最清晰）。仅当进程必须共享本地网络/文件并同生共死时，才采用以下三种模式：

- **Sidecar（边车）**：辅助主容器并增强其能力，如日志转发（Fluent Bit）、服务网格代理（Envoy）、备份/同步代理。
- **Adapter（适配器）**：将主容器的异构输出转换为平台统一标准格式，如把旧应用私有文本日志转成标准 JSON，或把业务指标转为 Prometheus 格式暴露。
- **Ambassador（大使）**：代表主容器连接外部世界，对主容器屏蔽复杂的拓扑与鉴权细节，如本地数据库连接池代理（Cloud SQL Proxy / PgBouncer）。

> **决策逻辑**：“**能一个容器搞定绝不拆两个**”；一旦拆分为多容器，优先评估是否使用**原生 Sidecar（§4.3.3）** 来获得确定的启动与终止顺序。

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

容器默认以 `root`（UID 0）运行，一旦应用存在远程代码执行漏洞，攻击者更容易结合内核漏洞实现容器逃逸。生产推荐从第 4 章起就养成最小权限习惯（第 12 章配合 Pod Security Admission 强制落地）：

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

**高频退出码排障速查（第 16 章展开）**：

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

本章全部机制均在 [实验 02“解析 Pod”](../manual/02-pod.md)（共 10 个 Lab）中配有对应实操：

- **Lab 1–7（基础与配置）**：极简 Pod → 多容器共享网络/卷 → Init 容器顺序执行 → `imagePullPolicy` 验证 → 环境变量 → `command`/`args` 覆盖规则 → 标签与注解。
- **Lab 8（必做 · 探针）**：验证 `readinessProbe` 失败只摘流不重启、`livenessProbe` 失败触发容器重启。
- **Lab 9（必做 · 钩子与优雅终止）**：实测 `preStop` 阻塞排空、`SIGTERM` 退出与宽限期控制。
- **Lab 10（必做 · 资源限制）**：压测 CPU 节流与内存超限触发 `OOMKilled`（Exit Code `137`）。

> 拓展建议：在 v1.38 集群上，可亲手把 Lab 2/Lab 3 改写为 **`initContainers[].restartPolicy: Always`**（原生 Sidecar）与 **`spec.resources`**（Pod 级资源池），直观验证启动顺序、Job 自动退出与共享内存配额效果。

---

## 本章小结

- **Pod 共享边界**：`pause` 沙箱持有 Net/UTS/IPC 命名空间与 Pod IP，内部容器共享卷与生命周期、默认隔离 Mount 与 PID；多容器常用 Sidecar / Adapter / Ambassador 三模式。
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


> 🎯 **CKA 考点标注（域 2：工作负载与调度 15% · 域 5：排障 30%）**
>
> - **必考配置**：三探针（`startup`/`readiness`/`liveness`）参数与区别、`requests`/`limits` 与 **Pod 级 `resources`（v1.38 GA）**、**原生 Sidecar（`initContainers[].restartPolicy: Always`）**、`imagePullPolicy`、`command`/`args` 覆盖、`restartPolicy`
> - **必考命令**：`kubectl run --command -- <cmd>`、`kubectl logs <pod> -c <container> -p`（查看上次崩溃日志）、`kubectl describe pod`（查 `Events` / `Exit Code` / `OOMKilled`）
> - **高频排障**：`CrashLoopBackOff`（退出码 `137` OOM vs 探针误杀）、`ImagePullBackOff`（镜像名/tag/`imagePullSecrets`）、`PodInitializing`（Init 容器失败或原生 Sidecar 探针未过）、滚动更新瞬间 502（缺 `preStop`）。


---

# 第 5 章 工作负载控制器

> **版本基线**：Kubernetes v1.38 · Gateway API v1 ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 2 章 · 第 4 章 ｜ **配套实验**：实验 03 工作负载 · 实验 10 排障 ｜ **CKA 考核域**：域 2 工作负载与调度（15% · 核心主干）

> 第 4 章把单个 Pod 的机制彻底拆解开了，本章回答下一个生产必答题：**如何让一群 Pod 自动维持数量、零中断更新、一键回滚、有序持久化，或按计划跑批？** 我们将完整剖析 Deployment / ReplicaSet、StatefulSet、DaemonSet、Job 与 CronJob 五大内置控制器，并结合现代 **Gateway API（Envoy Gateway v1.10）** 落地蓝绿与金丝雀发布实践，配套真实生产排障微案例。

## 学习目标

学完本章，你应该能够：

1. 说出裸 Pod 的三大致命局限，解释工作负载控制器的共同骨架与控制循环职责边界
2. 使用**控制器选型决策树**为无状态、有状态、守护进程、一次性/定时任务做出准确选型
3. 完整走查 **Deployment → ReplicaSet → Pod** 三层架构、滚动更新节奏（`maxUnavailable` / `maxSurge` 取整规则）与一键回滚原理
4. 掌握基于 **Gateway API（`HTTPRoute`）** 的金丝雀权重分流与蓝绿部署设计，替代已退役的 `ingress-nginx` 注解方案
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

### 5.2.4 设计指南：蓝绿部署、金丝雀发布与 Gateway API 衔接

内置的 `RollingUpdate` 足以覆盖大多数常规迭代，但在面对**大版本重构、核心支付链路或高风险变更**时，需要更精细的流量切分策略。随着社区 `ingress-nginx` 已于 **2026 年 3 月正式归档退役（EOL）**，现代 Kubernetes 统一借助 **Gateway API（`HTTPRoute`，第 9 章详解）** 实现零注解原生灰度与秒级切流：

| 发布策略 | 核心机制 | 回滚速度 | 资源成本 | 现代 K8s 标准实现 |
| :--- | :--- | :---: | :---: | :--- |
| **滚动更新** | 分批新旧交替（§5.2.2） | 中（需反向滚动） | 低（仅多 `+maxSurge`） | Deployment 原生 `RollingUpdate` |
| **蓝绿部署（Blue/Green）** | 同时部署两套完整环境，瞬间全量切流 | **极快（毫秒级改指向）** | 高（`2×` 集群资源） | 两个 Deployment + 切换 Service `selector` 或 `HTTPRoute` 后端 |
| **金丝雀发布（Canary）** | 仅切 5%–10% 真实流量验证，稳妥后逐步放量至 100% | **极快（权重调回 0）** | 中（主版本 + 少量灰度副本） | 两个 Deployment + **Gateway API `HTTPRoute` 原生 `weight` 权重**（或 Argo Rollouts） |
| **A/B 测试 / 影子灰度** | 按特定 HTTP Header / Cookie / Path 精准导流 | 极快 | 中 | **Gateway API `HTTPRoute` `matches.headers`** |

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

> 读图要点：相比过去依赖各种非标 `nginx.ingress.kubernetes.io/canary-weight` 注解，**Gateway API 的 `HTTPRoute` 将权重分流与 Header 匹配直接写进标准 API 字段**（第 9 章 §9.4.3 给出完整清单），跨 Envoy Gateway / Cilium / NGINX Gateway Fabric 完全可移植。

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

StatefulSet 必须搭配两项关键设计：**Headless Service（`clusterIP: None`，第 9 章）** 与 **`volumeClaimTemplates`（卷声明模板，第 10 章）**。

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

本章配套实验手册 [实验 03“工作负载”](../manual/03-workload-scheduling.md)（6 个核心 Lab）及故障演练 [实验 10“故障排查”](../manual/10-troubleshooting.md)：

- **Lab 1（Deployment 副本与自愈）**：`kubectl scale` 调整期望副本数，删除 Pod 亲眼见证控制循环秒级补齐。
- **Lab 2（滚动更新与回滚）**：`kubectl set image` 触发更新 → `kubectl rollout status` / `history` → `kubectl rollout undo` 秒级回滚。
- **Lab 3（StatefulSet）**：验证 `webserver-0/1/2` 有序启停、独立 PVC 绑定与 Headless DNS 独立解析。
- **Lab 4（Job）**：观察 `Completed` 状态、失败重试与 `kubectl logs` 查看批处理输出。
- **Lab 5（CronJob）**：配置 `*/1 * * * *` 每分钟触发，用 `kubectl get jobs` 观察并发与历史保留策略。
- **Lab 6（DaemonSet）**：`kubectl get pods -o wide` 验证“每个 Worker 节点恰好 1 个”分布特性。
- **拓展进阶**：配合 [实验 07“网络、Gateway API 与服务隔离”](../manual/07-network-and-service.md) 实战演练 `HTTPRoute` 原生 90/10 金丝雀分流。

---

## 本章小结

- **控制器共性**：弥补裸 Pod 不自愈、不扩缩、不平滑更新的致命缺陷；统一由 `selector` + `template` + 控制循环驱动。
- **Deployment / ReplicaSet**：中间层 RS 保存版本模板以支持一键 `rollout undo`；零中断标配 `maxUnavailable: 0, maxSurge: 1` + **`readinessProbe`**；牢记 `rollout undo` 不会自动回滚原地修改的 ConfigMap/Secret。
- **现代发布策略**：蓝绿、金丝雀与 A/B 测试全面衔接 **Gateway API（`HTTPRoute` `weight` 与 `headers`）**，告别已退役 `ingress-nginx` 注解地狱。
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


> 🎯 **CKA 考点标注（域 2：工作负载与调度 · 权重 15%）**
>
> - **必考操作**：`kubectl scale`、`kubectl set image`、`kubectl rollout status / history / undo / pause / resume`、`kubectl create job` / `cronjob`
> - **必考机制**：Deployment 三层结构与 `maxUnavailable`/`maxSurge`、`revisionHistoryLimit`、StatefulSet 稳定标识 + Headless DNS + `volumeClaimTemplates` + `partition` 更新、Job `Completed`/`backoffLimit`/`ttlSecondsAfterFinished`、CronJob `concurrencyPolicy`/`timeZone`
> - **高频选型与衔接**：五大控制器选型决策树、**Gateway API `HTTPRoute` 金丝雀权重切流**（替代退役 `ingress-nginx`）
> - **排障联动（域 5，30%）**：更新后 `CrashLoopBackOff` 首要动作 `rollout undo`；卡在 `ProgressDeadlineExceeded` 查新 RS 探针/镜像；StatefulSet 节点失联卡 `Terminating` 理解脑裂防护与 Fencing。


---

# 第 6 章 调度器与调度策略

> **版本基线**：Kubernetes v1.38（GA）· DRA 稳定增强 ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 4 章 · 第 5 章 ｜ **配套实验**：实验 04 集群资源调度 ｜ **CKA 考核域**：域 2 工作负载与调度（15%）· 域 5 排障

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

> ⚠️ **升级 Kubernetes v1.38 注意事项**
> v1.38 移除了 30 个早已转正锁定的旧特性门控。如果你的老集群在 `kubelet` 配置中仍显式写着 `featureGates: { DynamicResourceAllocation: true }`，升级后 **`kubelet` 将拒绝启动**！升级前务必清理已转正并被移除的历史特性门控。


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


8. 为什么传统 Device Plugin 难以满足大模型 AI 集群的切卡与拓扑感知调度？DRA v1.38 新增了哪三项关键 GA 能力？

    > ✅ **查看参考答案**
    > 传统 Device Plugin 只上报整数计数（如 `nvidia.com/gpu: 4`），无法切分单卡、无法描述显存/NVLink/NUMA 等细粒度属性，也难以在设备初始化完成前避免竞态（§6.6.1）。DRA（`resource.k8s.io/v1`）通过 `ResourceSlice` + `DeviceClass` + `ResourceClaim` 实现结构化声明与匹配；v1.38 正式转正的三项关键能力是：**Partitionable devices**（可分区设备，零重叠切卡）、**Consumable capacity**（可消耗容量，多申领共享同一设备）和 **Binding conditions**（等待驱动上报设备就绪后再绑定 Pod）（§6.6.3）。


> 🎯 **CKA 考点标注（域 2：工作负载与调度 · 权重 15%）**
>
> - **必考命令**：`kubectl label node`、`kubectl taint nodes`、`kubectl cordon` / `drain` / `uncordon`、`kubectl get pdb`
> - **必考机制**：两阶段调度（Filter + Score）、`nodeAffinity`（`required`/`preferred` + `matchExpressions`）、`podAntiAffinity` + `topologyKey`、`topologySpreadConstraints`（`maxSkew`）、污点三种 `effect`、PDB 计算（`minAvailable` / `maxUnavailable`）
> - **高频场景题**：给定需求（专用节点 / 跨可用区打散 / 安全维护窗口）→ 组合配置亲和性 + 污点容忍 + PDB
> - **排障联动（域 5，30%）**：`FailedScheduling`（`describe pod` 看 Events）、`drain` 被 PDB 拦截（`ALLOWED DISRUPTIONS=0`）


---

# 第 7 章 自动扩缩与资源治理

> **版本基线**：Kubernetes v1.38（GA）· 原地扩缩 &amp; Pod 级资源 ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 4 章 · 第 6 章 ｜ **配套实验**：实验 05 资源管理和监控 ｜ **CKA 考核域**：域 2（15%）· 域 5 排障（30%）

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
    req[/"用户提交 Pod\nkubectl apply -f pod.yaml"/] --> auth["认证（AuthN）与授权（AuthZ）\n（第 11 章）"]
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
            N3["NetworkPolicy 白名单（第 9 章）\n默认拒绝跨命名空间互访"]
            subgraph L2["L2 资源配额隔离（本章）"]
                N2["ResourceQuota + LimitRange\n杜绝 Noisy Neighbor 吵闹邻居"]
                subgraph L1["L1 逻辑与权限隔离"]
                    N1["Namespace + RBAC（第 11 章）\n按团队 × 环境划分最小权限边界"]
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

本章机制对应 [实验 05“资源管理和监控”](../manual/05-performance-and-monitoring.md)（4 个 Lab）：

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

> **版本基线**：Kubernetes v1.38（GA） ｜ **建议学时**：4 学时（理论 2h + 实验 2h） ｜ **前置章节**：第 4 章 Pod 与容器 ｜ **配套实验**：实验 06 ConfigMap 和 Secret ｜ **CKA 考核域**：域 1/2 配置管理 · 域 5 排障（30%）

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
| `kubernetes.io/service-account-token` | ServiceAccount 令牌（历史长期令牌，v1.24+ 不再默认自动创建） | 自动管理（`token`/`ca.crt`/`namespace`） | 现推荐 Bound ServiceAccount 短期令牌（第 11 章） |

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

> 读图要点：**四层防线缺一不可**——① Git 仓库泄露即全盘沦陷；② 宽泛 RBAC（如误授 `get secrets`）会让攻击者绕过加密直接读到明文；③ 未配 `EncryptionConfiguration` 时 `etcd` 快照备份里全是可读的 base64 密码（第 13 章展开加固实操）；④ 优先用 `tmpfs` 卷挂载代替 `env`，防止密码泄露至进程调试界面或日志。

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

本章机制对应 [实验 06“ConfigMap 和 Secret”](../manual/06-configmap-and-secret.md)（5 个 Lab + 2 个补充）：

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

**衔接下一章**：第 9 章《服务、负载均衡与网络》正式开启集群流量体系——本章创建的 `kubernetes.io/tls` Secret 将直接成为 **Gateway API（Envoy Gateway）** 与 HTTPS 终端加密的原料；第 11 章 RBAC 与第 13 章 `etcd` 静态加密则会为 Secret 的访问安全落地实操。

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

# 第 9 章 服务、负载均衡与网络

> **版本基线**：Kubernetes v1.38 · Gateway API v1 ｜ **建议学时**：6 学时（理论 2.5h + 实验 3.5h） ｜ **前置章节**：第 2 章 · 第 8 章 ｜ **配套实验**：实验 07 网络、Gateway API 与隔离 ｜ **CKA 考核域**：域 3 服务与网络（20% · 第二高权重）

> 本章是 **CKA 第二高权重核心域（20%）**，系统打通“外部流量如何进入集群、集群内服务如何发现与均衡、Pod 之间如何隔离”的完整网络链路。随着社区 `ingress-nginx` 于 **2026 年 3 月正式归档退役（EOL）**，本章已全面升级为以 **Gateway API（Envoy Gateway v1.10）** 为现代主线，同时完整覆盖存量 **Ingress 原理与平滑迁移方案**，直接对齐新版 CKA 考纲。

## 学习目标

学完本章，你应该能够：

1. 准确画出集群的四层网络模型（节点 / Pod / Service / 集群外部）并说明各层网段与 CNI 选型依据
2. 解释 Service 的底层机制：`EndpointSlice` 动态维护后端 + `kube-proxy` 同步内核转发规则（对比 `iptables` / `IPVS` / `nftables`）
3. 对比 Service 四种类型与 Headless Service，并能根据场景做出合理选型
4. 掌握 CoreDNS 的集群内/跨命名空间解析规则与排障方法
5. 掌握 **Gateway API** 三层角色分离模型（`GatewayClass` / `Gateway` / `HTTPRoute`），完成域名路径路由、TLS 终止与金丝雀权重分流配置，并说清它与传统 Ingress 的关系及从 `ingress-nginx` 迁移的路径
6. 设计基于 **NetworkPolicy** 的生产白名单隔离策略，避开 `podSelector`/`namespaceSelector` 逻辑组合与 Egress DNS 放行陷阱
7. 端到端走查“外部用户 → Gateway → Service → Pod → 数据库”全链路，并能逐层定位网络故障

---

## 9.1 网络全景：四层模型与 CNI 选型

### 9.1.1 四个网络层次

Kubernetes 集群中同时存在四个职责分明、网段互不重叠的网络平面（第 3 章已规划网段）：

```text
① 节点网络（物理/内网）   192.168.0.0/24   宿主机真实网卡 IP，节点之间直接互通
② Pod 网络（虚拟扁平）    10.244.0.0/16    每个 Pod 独占一个 IP（由 CNI 插件分配）
③ Service 网络（虚拟）    10.96.0.0/12     Service 固定虚拟 IP（ClusterIP，仅存在于内核规则中）
④ 集群外访问（南北向）     域名 / 公网 LB → Gateway API（Envoy Gateway）或 NodePort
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
| **Calico（本课程 v3.32+）** | BGP 三层路由 / IPIP / VXLAN / 可选 eBPF | 原生完整支持（含全局策略） | 性能优异、运维文档成熟、排障直观 | 生产通用首选（自建/混合云） |
| **Cilium** | 纯 **eBPF** 内核态编程 | L3/L4 + L7 应用层策略 | 极高性能，可完全替代 `kube-proxy`、内置 Hubble 可观测性与 Gateway API | 大规模集群、高安全、零信任与可观测性一体化 |
| **Flannel** | VXLAN 叠加网络 | **不支持** | 架构极简、开箱即用 | 个人学习、轻量测试集群 |

**本课程选择 Calico v3.32+ 的理由**：① 原生支持标准 `NetworkPolicy`，直接满足 CKA 与生产隔离教学；② BGP/VXLAN 模式网络路径清晰，学员可用 `ip route` / `tcpdump` 直观验证原理；③ 社区生态稳定且国内镜像易于同步。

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

    style app fill:#FFFBEB,stroke:#D97706
    style kernel fill:#EFF6FF,stroke:#326CE5
    style dnat fill:#E0E7FF,stroke:#4F46E5
    style pod fill:#ECFDF5,stroke:#059669
    style kp fill:#F1F5F9,stroke:#64748B
```

> 读图要点：**业务数据包全程在 Linux 内核态完成 DNAT 转发，完全不经过用户态的 `kube-proxy` 进程！** `kube-proxy` 只是“规则同步器”。

**`kube-proxy` 三种内核后端对比（K8s v1.38 演进全景）**：

| 模式 | 底层数据结构 | 查表复杂度 | 负载均衡算法 | 状态与适用场景 |
| :--- | :--- | :---: | :--- | :--- |
| **iptables** | 顺序规则链表 | `O(n)` | 概率随机分发 | 经典默认，小规模集群（<1,000 Service）够用 |
| **IPVS** | 内核 LVS 哈希表 | `O(1)` | 支持 `rr` / `lc` / `sh` 等多种算法 | 大规模生产集群成熟高性能方案 |
| **nftables（v1.33+ GA）** | Linux 新一代内核规则引擎 | 集合映射近似 `O(1)` | 高效规则集 + 无全量重写开销 | **新一代官方推荐方向**，逐步替代老旧 iptables 后端 |

> **决策逻辑**：**中小规模集群沿用默认或切换 `nftables`；数千 Service 生产集群选 `IPVS` 或 `nftables`；若 CNI 已采用 Cilium，可直接开启 `kube-proxy replacement` 由 eBPF 接管**。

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

> **提示**：当客户端访问 NodePort 时，即便目标 Pod 不在当前接收流量的节点上，该节点内核仍会跨节点转发给目标 Pod（多一跳网络开销）；若需保留客户端真实源 IP 并避免跨节点转发，可设置 `externalTrafficPolicy: Local`（仅路由至本机 Pod）。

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
> 2. **外部域名解析延迟**：因默认 `ndots:5`，访问 `api.github.com`（仅 2 个点 < 5）会先按 `search` 列表试探 3 次集群内部域名再查外网；高并发调用外部 API 时，可在域名末尾加点（`api.github.com.`）或部署 **NodeLocal DNSCache** 优化延迟。


**排障速查**：在测试 Pod 内执行 `nslookup <svc>.<ns>.svc`；若超时先查 `kubectl get pods -n kube-system -l k8s-app=kube-dns`，再查是否被 NetworkPolicy Egress 拦截（§9.5）。

---

## 9.4 Gateway API：现代七层流量管理标准 ⭐

### 9.4.1 历史转折：为什么从 Ingress 全面迈向 Gateway API？

四层 `NodePort` / `LoadBalancer` 只能按“IP + 端口”暴露服务，无法让多个业务共享 80/443 端口并按域名/路径路由。过去多年，Kubernetes 社区广泛使用 **Ingress + `ingress-nginx`** 解决七层入口问题，但生产实践暴露出三大硬伤：

1. **注解地狱（Annotation Hell）**：Ingress 标准字段极其简陋，超时、重写、限流、金丝雀权重全靠各厂商私自定义海量 Annotation，跨控制器零可移植性。
2. **职责耦合与越权风险**：基础设施的 TLS 证书/监听端口与业务团队的路由规则全混在同一份 `Ingress` YAML 里，运维与开发互相覆盖配置。
3. **社区 `ingress-nginx` 正式退役（EOL）**：Kubernetes SIG Network 与安全响应委员会已于 **2026 年 3 月 24 日正式归档退役 `kubernetes/ingress-nginx`**，此后**不再提供任何新版本与安全补丁**（此前 CVE-2025-1974 IngressNightmare 等高危漏洞已充分暴露其架构维护瓶颈）。

因此，**Kubernetes 官方与新版 CKA 考纲（明确纳入 3–5 道实操题）全面转向新一代标准——Gateway API（`gateway.networking.k8s.io/v1`）**。

### 9.4.2 核心模型：三层角色分离架构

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

    style INFRA fill:#F1F5F9,stroke:#475569
    style OPS fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style DEV fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style SVC1 fill:#FFFBEB,stroke:#D97706
    style SVC2 fill:#FFFBEB,stroke:#D97706
```

> 读图要点：**`GatewayClass` 类比 `StorageClass`**（声明用谁实现）；**`Gateway` 类比入口大门**（运维管端口和 HTTPS 证书）；**`HTTPRoute` 是独立路由规则**（开发通过 `parentRefs` 挂载到网关，可精细控制路径、Header、权重与跨命名空间授权 `ReferenceGrant`）。

### 9.4.3 实战配置：Gateway + TLS + 金丝雀权重分流

以下是一套符合 `gateway.networking.k8s.io/v1` 标准的完整配置（可直接用于 CKA 备考模板与实验 07）：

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


### 9.4.4 Gateway API 控制器选型指南

Gateway API 本身只是一组标准 CRD 规范，必须配合具体控制器实现才能转发流量：

| 控制器实现 | 数据面引擎 | 特点与优势 | 适用场景 |
| :--- | :--- | :--- | :--- |
| **Envoy Gateway（本课程 v1.10）** | Envoy Proxy | CNCF 官方子项目，Gateway API 原生一等公民，配置简洁、金丝雀/限流/OIDC 丰富 | **新建集群与替换 `ingress-nginx` 通用首选** |
| **NGINX Gateway Fabric** | NGINX（F5 维护） | 沿用 NGINX 运维心智，轻量高效（注意：与已退役社区 `ingress-nginx` 是不同项目） | 强依赖 NGINX 生态的团队平滑迁移 |
| **Cilium Gateway API** | eBPF + 内置 Envoy | 若已使用 Cilium CNI，无需额外装独立控制器即可一体化启用 | 已采用 Cilium 的云原生平台 |

**本课程选用 Envoy Gateway v1.10 的理由**：① 依托 CNCF Envoy 社区，完全中立、无商业绑定；② 完整实现 Gateway API v1 一致性测试；③ 在自建裸机 3 节点集群下部署轻量，支持 NodePort 直接暴露验证。

> **决策逻辑**：**新建集群统一直接采用 Gateway API（首选 Envoy Gateway；已用 Cilium 可直接复用其内置实现）；避免在生产新装已退役的社区 `ingress-nginx`**。

### 9.4.5 存量 Ingress 原理与平滑迁移指南

虽然新项目首选 Gateway API，但大量企业存量集群（以及部分 CKA 题目）仍在使用标准 **`networking.k8s.io/v1` Ingress**，必须掌握其核心结构与迁移方法：

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: web-ingress
spec:
  ingressClassName: nginx        # 必填：指定负责解析该规则的 Ingress 控制器
  tls:
  - hosts: [shop.example.com]
    secretName: shop-tls         # kubernetes.io/tls Secret（包含 tls.crt 与 tls.key）
  rules:
  - host: shop.example.com
    http:
      paths:
      - path: /
        pathType: Prefix         # Prefix 前缀匹配 / Exact 精确匹配
        backend:
          service:
            name: shop-svc       # 指向 Service（四层），而非直接指向 Pod
            port:
              number: 80
```

**Ingress 与 Service 的分工**：**七层入口（Gateway API / Ingress）负责域名路径路由与 TLS 终止；四层 Service 负责稳定虚拟 IP 与后端 Pod 负载均衡**。

**从已退役 `ingress-nginx` 迁移至 Gateway API 的四步法**：

1. **清点存量规则与注解**：盘点集群中所有 `Ingress` 对象及依赖的 `nginx.ingress.kubernetes.io/*` 注解（重定向、重写、超时、CORS）。
2. **并行部署新网关**：在集群中安装 Envoy Gateway 并创建 `Gateway` 实例，与旧 `ingress-nginx` 并行运行（零停机前提）。
3. **翻译与灰度验证**：借助官方开源工具 **`ingress2gateway`** 自动生成 `HTTPRoute` 草案，人工核对过滤规则后用 `curl -H "Host: ..."` 验证新网关行为一致。
4. **切流与下线**：通过 DNS 权重或外部 LB 将流量逐步切至新 `Gateway`，观察 24–72 小时无报错后下线旧 `ingress-nginx`。

---

## 9.5 NetworkPolicy：集群内微隔离

### 9.5.1 默认全通与白名单语义

Kubernetes 默认网络是完全扁平的——**任何命名空间的任何 Pod 都可以随意访问集群内其他 Pod**。一旦前端 Web 容器存在漏洞被入侵，攻击者即可直接横向扫描并连接生产数据库。

**NetworkPolicy** 为 Pod 提供 L3/L4 层**白名单防火墙**，必须牢记三条铁律：

1. **无策略 = 全通**：只要 Pod 没有被任何 NetworkPolicy 的 `podSelector` 选中，其入站与出站全部放行。
2. **一旦选中 = 默认拒绝（白名单制）**：只要某个 NetworkPolicy 选中了目标 Pod 并声明了 `policyTypes: [Ingress]`，则**仅放行 `ingress` 列表里显式允许的来源，其余入站流量全部静默丢弃（超时）**；未声明的方向不受影响。
3. **多策略叠加取并集**：多个 NetworkPolicy 同时作用于同一 Pod 时，允许规则按“逻辑或（OR）”叠加，不存在“显式拒绝（Deny）”规则。

### 9.5.2 核心语法与 AND / OR 高频易错点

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


### 9.5.3 设计指南：生产三层微隔离基线

1. **命名空间级默认拒绝兜底**：为生产敏感命名空间（如 `prod`）部署一条 `podSelector: {}` 且 `ingress: []` 的默认拒绝入站策略，迫使每项服务显式声明访问依赖。
2. **数据层严格白名单**：数据库（MySQL / Redis）仅放行业务后端 Pod 标签的 3306/6379 端口与监控采集器网段。
3. **出站（Egress）必留 DNS 出口**：凡声明 `policyTypes: [Egress]`，必须同步放行 `kube-system` 中 `k8s-app: kube-dns` 的 `53/UDP` 与 `53/TCP`。

> 🔧 **真实生产排障微案例：上线 Egress 策略后微服务全线报 UnknownHost**
> **现象**：某支付团队给 `payment` 命名空间配置了严格的 Egress NetworkPolicy，只放行目标支付网关 IP 段与内部 DB Pod IP；策略 `kubectl apply` 10 秒后，业务日志瞬间刷屏 `java.net.UnknownHostException: order-svc`，连白名单内的服务都调不通！
> **根因**：策略声明了 `policyTypes: [Egress]`，白名单里放行了业务目标却**漏了 CoreDNS（53/UDP）**，导致 Pod 发往 `10.96.0.10:53` 的 DNS 查询包被 Calico 静默丢弃，所有基于 Service 名和外部域名的访问全部失效。
> **修复**：补齐放行 `kube-system` 的 `kube-dns` 53/UDP & 53/TCP 规则，并用 `kubectl get networkpolicy` 与 `nslookup` 即刻验证恢复。


---

## 9.6 综合走查：外部用户访问应用的完整链路

把本章所有机制串联起来，走查一次典型的生产请求（外部用户访问 `https://shop.example.com`）：

```mermaid
flowchart TD
    user[/"① 用户浏览器\nhttps://shop.example.com"/] --> dns["② 外部 DNS 解析\n域名 → 集群 LB / 节点 IP"]
    dns --> gw["③ Gateway API 网关\n（Envoy Gateway · 80/443）\nTLS 终止 + HTTPRoute 匹配与权重分流"]
    gw -->|"按 HTTPRoute 选定后端"| svc["④ Service（ClusterIP）\nEndpointSlice 维护健康 Pod 列表"]
    svc -->|"⑤ 节点内核 DNAT\n（kube-proxy 规则）"| pod["⑥ 业务 Pod 容器\n（受 NetworkPolicy 白名单保护）"]
    pod -->|"⑦ CoreDNS 解析\nmysql.prod.svc"| db[("⑧ MySQL StatefulSet\nHeadless Service + PVC")]
    pod --> resp["⑨ 响应沿原路返回用户"]

    style user fill:#FFFBEB,stroke:#D97706
    style gw fill:#EFF6FF,stroke:#326CE5,stroke-width:2px
    style svc fill:#E0E7FF,stroke:#4F46E5
    style pod fill:#ECFDF5,stroke:#059669
    style db fill:#FEF3C7,stroke:#D97706
```

> 读图要点：**排障永远坚持“由外向内”或“由内向外”逐层二分定位**——先在集群内 `curl <Pod IP>`（验证应用本身）→ `curl <Service ClusterIP>`（验证 EndpointSlice 与内核转发）→ `nslookup <svc>`（验证 CoreDNS）→ `curl -H "Host:..." <Gateway 入口>`（验证 HTTPRoute 与 TLS）。

---

## 9.7 实验演练指引

本章配套 [实验 07“网络、Gateway API 与服务隔离”](../manual/07-network-and-service.md)（8 个 Lab + 进阶补充）：

- **Lab 1–4（必做）**：部署多副本应用 → ClusterIP 负载均衡 → NodePort 外部访问 → Headless Service + CoreDNS 轮询解析
- **Lab 5（必做 · v3.0 升级）**：部署 **Envoy Gateway v1.10**，实践 Gateway API（`GatewayClass` + `Gateway` + `HTTPRoute` 路由、金丝雀权重分流与 TLS 终止）
- **Lab 6–7（必做/推荐）**：NetworkPolicy Ingress 白名单隔离 + Egress 出站隔离与 DNS 53/UDP 放行踩坑复现
- **Lab 8（可选·进阶 · 历史兼容）**：存量 Ingress 规则体验与 `ingress-nginx` 退役迁移对照

---

## 本章小结

- **四层网络与 CNI**：节点/Pod/Service/外部四网段互不重叠；Calico 提供成熟 BGP/VXLAN 与标准 NetworkPolicy，Cilium 以 eBPF 引领超大规模与可观测融合。
- **Service 底层原理**：`EndpointSlice` 追踪 Ready Pod + `kube-proxy` 把规则同步进 Linux 内核（`iptables` / `IPVS` / `nftables`），流量不经过 `kube-proxy` 进程；Headless Service（`clusterIP: None`）返回全部 Pod IP 列表，是 StatefulSet 稳定 DNS 的基石。
- **CoreDNS**：同命名空间可简写服务名，跨命名空间须写 `<svc>.<ns>.svc`；留意 `ndots:5` 对外网查询的影响。
- **Gateway API 成为现代七层主线**：随着社区 `ingress-nginx` 于 2026-03 归档退役，生产与新版 CKA 全面主推 Gateway API 三层角色分离模型（`GatewayClass` / `Gateway` / `HTTPRoute`），原生支持跨命名空间治理、Header 路由与金丝雀权重分流。
- **NetworkPolicy 微隔离**：默认全通，一旦选中即白名单制；紧盯 `from`/`to` 中 `-` 引发的 AND vs OR 语义，配置 Egress 时绝不可漏放行 DNS（53/UDP+TCP）。

**衔接下一章**：第 10 章深入 Kubernetes 存储体系（Volume / PV / PVC / StorageClass / CSI），解决“网络通了之后，有状态应用的数据怎么安全落盘与动态供应”。

## 思考题

1. 业务流量真的经过 `kube-proxy` 进程吗？`iptables`、`IPVS` 和 `nftables` 三种模式的本质差异是什么？

    > ✅ **查看参考答案**
    > **完全不经过 `kube-proxy` 进程**。`kube-proxy` 只是规则同步器，负责监听 API Server 的 Service/EndpointSlice 变更并把规则写入 Linux 内核；真实流量在内核态直接完成 DNAT 转发（§9.2.2）。三种后端的差异：`iptables` 是顺序链表（`O(n)`），服务多了匹配慢且随机分发；`IPVS` 基于 LVS 哈希表（`O(1)`），支持多种调度算法；`nftables`（K8s v1.33+ GA）是新一代 Linux 内核规则引擎，兼顾高性能与增量更新，正逐步接替老旧 `iptables`。


2. Headless Service 的 DNS 查询返回什么？为什么 StatefulSet 必须依赖 Headless Service？

    > ✅ **查看参考答案**
    > Headless Service（`clusterIP: None`）不分配虚拟 IP，CoreDNS 直接返回所有健康后端 Pod 的 IP 列表（A 记录），由客户端自行选择连接（§9.2.4）。StatefulSet 需要它是因为有状态集群（如主从数据库、分布式协调节点）要求每个副本拥有固定可寻址的独立域名（如 `mysql-0.mysql-hl.prod.svc`），只有绑定 Headless Service 时控制面才会为每个有序 Pod 自动注册该 DNS 记录。


3. 跨命名空间访问 `prod` 里的 `mysql` Service，DNS 名称应该怎么写？只写 `mysql` 会发生什么？

    > ✅ **查看参考答案**
    > 应写为 `mysql.prod.svc`（或完整 FQDN `mysql.prod.svc.cluster.local`，简写 `mysql.prod` 也可）（§9.3.2）。因为集群 DNS 解析具有命名空间作用域，在 `app` 命名空间只写 `mysql` 时，CoreDNS 按 `search` 域只会查找 `mysql.app.svc.cluster.local`，找不到 `prod` 里的服务而直接返回 `NXDOMAIN`。


4. 为什么社区推动从传统 Ingress 迁移到 Gateway API？Gateway API 的三个核心对象分别对应什么团队职责？

    > ✅ **查看参考答案**
    > 传统 Ingress 标准字段过于简单导致“注解地狱”、运维与开发配置混杂耦合，且社区 `ingress-nginx` 已于 2026 年 3 月归档退役（不再修复安全漏洞）（§9.4.1）。Gateway API 采用面向角色的三层解耦：① `GatewayClass`（基础设施团队声明底层控制器实现如 Envoy Gateway）；② `Gateway`（平台运维管理监听端口、TLS 证书与路由准入）；③ `HTTPRoute`（业务开发声明域名/路径/Header/权重分流并绑定 Service）（§9.4.2）。


5. 在 NetworkPolicy 的 `ingress.from` 里，把 `namespaceSelector` 和 `podSelector` 写在同一个 `-` 下，与拆成两个 `-` 写，效果有什么天壤之别？

    > ✅ **查看参考答案**
    > 写在**同一个 `-` 下是逻辑“且（AND）”**：只允许“同时满足该命名空间标签**且**带有该 Pod 标签”的精准流量；拆成**两个 `-` 是逻辑“或（OR）”**：放行“匹配该命名空间的所有 Pod **或者** 本命名空间匹配该标签的所有 Pod”，往往会造成远超预期的安全放行范围（§9.5.2）。


6. 给数据库配置了只放行业务 Pod 的 Egress NetworkPolicy 后，为什么数据库 Pod 突然连 DNS 域名都解析不了了？

    > ✅ **查看参考答案**
    > 因为 NetworkPolicy 是白名单机制：一旦声明 `policyTypes: [Egress]`，除白名单外所有出站流量均被丢弃；若未显式放行发往 `kube-system` 命名空间 CoreDNS（`k8s-app: kube-dns`）的 `53/UDP`（及 `53/TCP`）端口，Pod 的 DNS 查询请求会被 CNI 直接丢弃，导致域名解析超时失败（§9.5.3）。


7. 外部用户访问 `https://shop.example.com` 返回 503/超时，按照全链路走查，你应该按什么顺序定位问题？

    > ✅ **查看参考答案**
    > 按“由内向外”或“由外向内”逐层二分定位（§9.6）：① 在集群内直接 `curl <Pod IP>` 确认业务进程本身正常；② `curl <Service ClusterIP>` 并查 `kubectl get endpointslice` 确认 `selector` 与 `readinessProbe` 正常；③ 用测试 Pod `nslookup` 确认 CoreDNS 正常；④ 查 `kubectl describe gateway/httproute` 确认 `Accepted=True`、`ResolvedRefs=True` 且 TLS Secret 有效；⑤ 确认未被 NetworkPolicy 误拦。


> 🎯 **CKA 考点标注（域 3：服务与网络 · 权重 20%，CKA 第二重）**
>
> - **必考操作**：`kubectl expose` 创建 ClusterIP/NodePort、编写 **`GatewayClass` / `Gateway` / `HTTPRoute`**（新版 CKA 高频 3–5 题：路径/域名路由、TLS、流量迁移）、编写标准 `Ingress`（`ingressClassName` + `tls`）、编写 `NetworkPolicy`（精准区分 AND vs OR、放行 DNS）
> - **必考机制**：Service 四类型与 `EndpointSlice`、`kube-proxy` 内核转发、Headless + StatefulSet、CoreDNS 跨命名空间解析、Gateway API 角色分离与状态排查（`Accepted` / `ResolvedRefs`）
> - **排障联动（域 5，30%）**：EndpointSlice 为空（selector 错/探针失败）、DNS 解析失败、Gateway/HTTPRoute 404/502、NetworkPolicy 误拦超时


---

# 第 10 章 存储

> **版本基线**：Kubernetes v1.38（CSI v1 · Snapshot v1） ｜ **建议学时**：5 学时（理论 2h + 实验 3h） ｜ **前置章节**：第 4 章 · 第 5 章 · 第 9 章 ｜ **配套实验**：实验 08 实现基本存储（Lab 1–4） ｜ **CKA 考核域**：域 4 存储（10%）· 域 5 排障联动

> 本章系统回答“有状态应用的数据放在哪里、如何跨 Pod 生命周期持久化、如何在大规模集群里自动交付与安全扩容”。配套 [实验 08“实现基本存储”](../manual/08-storage.md)（4 个 Lab：卷基础 / hostPath 应用 / PV 静态绑定 / StorageClass 动态交付——**本课程坚持 `local-path` 在实验 08 Lab 4 才安装**，先学透静态绑定再体会动态供应）。全章基于 **Kubernetes v1.38**。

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

## 10.1 存储问题全景

### 10.1.1 容器文件系统为什么“靠不住”

第 1 章讲过容器镜像的 UnionFS 分层结构：底层镜像是只读的，容器运行时的所有文件写入都发生在最顶层的**可写层（Container Layer）**。这种设计对无状态 Web 服务极其轻便，但对数据库和文件上传业务却是致命的：

- **Pod 删除或重建**：可写层随容器实例一并销毁，业务写入的数据**全部丢失**
- **Pod 跨节点漂移**：即使数据落在宿主机普通目录，Pod 被调度到另一台节点后也**无法访问原节点磁盘**
- **容器内进程共享困难**：主容器与日志采集 Sidecar 默认拥有各自独立的挂载命名空间，无法直接互读文件

因此，凡是需要留存数据的应用（MySQL、PostgreSQL、Redis AOF、Kafka、WordPress 上传目录等），都必须把数据目录显式挂载到独立于容器可写层的存储卷上。

### 10.1.2 三个核心诉求与三层抽象

Kubernetes 通过**逐层抽象**回应生产环境的三大存储诉求：

1. **共享（Sharing）**：同一 Pod 内多个容器协同读写同一份文件（如 Sidecar 实时收集主容器日志）→ **Pod 级 Volume**
2. **持久化与解耦（Persistence & Decoupling）**：数据跨越 Pod 生命周期存活，且应用清单不硬编码底层存储细节（盘在哪、是 NFS 还是云盘）→ **PV + PVC**
3. **自动化交付（Dynamic Provisioning）**：无需管理员逐个手工预建 PV，应用按需声明即自动创建底层存储 → **StorageClass + CSI**

> 💡 **核心认知**
> Kubernetes 存储体系的演进脉络是：**Volume（单机挂载抽象） → PV/PVC（集群级供需解耦） → StorageClass + CSI（云原生自动化与生态标准）**。每一层都在屏蔽下一层的复杂性。


---

## 10.2 卷（Volume）：Pod 内的存储抽象

**Volume（卷）** 是声明在 Pod 模板（`spec.volumes`）中、再由容器通过 `volumeMounts` 挂载进内部路径的存储对象，其生命周期与 **Pod** 绑定。常用内置卷类型如下：

### 10.2.1 `emptyDir`：Pod 内的临时共享盘

- **生命周期**：Pod 调度到节点时创建为一个空目录（支持 `medium: Memory` 挂载为 tmpfs 内存盘，但占用容器内存配额）。**同一 Pod 内某容器崩溃重启时数据不丢；一旦整个 Pod 被删除或驱逐，目录彻底清空**。
- **典型用途**：主容器与 Sidecar 共享临时文件或日志、只读根文件系统（`readOnlyRootFilesystem: true`）下的 `/tmp` 写入目录、本地缓存加速。
- **容量保护**：建议设置 `sizeLimit`（例如 `500Mi`），防止失控写入打爆节点本地磁盘引发 `DiskPressure` 驱逐。

### 10.2.2 `hostPath`：宿主机目录直挂（单节点绑定）

- **生命周期**：直接把宿主机上的文件或目录（如 `/var/log` 或 `/data/mysql`）挂载进容器。Pod 删除后宿主机上的数据依然存在，但**数据被死死绑定在该台节点上**——一旦 Pod 漂移到其他节点，面对的就是另一个空目录或旧数据。
- **安全风险**：`hostPath` 可逃逸容器文件系统边界，在生产 Pod Security Admission（PSA）`baseline` 与 `restricted` 级别中均被**默认禁止**（第 12 章详解）。
- **典型用途**：单节点实验演示、必须读取宿主机信息的系统级 DaemonSet（如 `kube-proxy`、日志采集 Agent Fluent Bit / Promtail）。

### 10.2.3 配置卷（`configMap` / `secret` / `downwardAPI` / `projected`）

第 8 章已详述：将配置项、密钥或 Pod 元数据以只读文件形式挂载进容器；第 11 章的 ServiceAccount Bound Token 同样通过 `projected` 卷注入。它们的本质都是由 `kubelet` 在节点本地维护的特殊临时卷。

> ⚠️ **生产避坑：Volume 仍是“单机思维”**
> `emptyDir` 与 `hostPath` 都无法让数据“跟着 Pod 跨节点迁移”。在多节点生产集群中，业务应用几乎从不直接写 `hostPath`，而是统一通过 **PVC** 申请集群级持久化存储。


---

## 10.3 PV 与 PVC：存储供需解耦 ⭐

### 10.3.1 为什么需要两层对象

如果让每个开发团队在 Deployment YAML 中直接填存储路径或云盘 ID，会带来两大灾难：① **强耦合**——从开发环境的本地盘迁移到生产环境的 AWS EBS 或阿里云 ESSD 时，必须重写所有应用清单；② **失控**——运维团队无法统一管控存储容量配额、回收策略与底层盘池。

Kubernetes 采用与 RBAC 相同的“供需解耦”思想，把存储拆成集群级与命名空间级两个对象：

- **PV（PersistentVolume，持久卷）——集群级资源**：“运维提供的货架”。由管理员手工创建，或由 StorageClass 动态自动生成；完整描述底层实现（NFS、iSCSI、云盘 CSI、local）、总容量、访问模式与回收策略。
- **PVC（PersistentVolumeClaim，持久卷声明）——命名空间级资源**：“应用提交的需求单”。由业务团队声明“我要多大空间、什么访问模式、哪个存储类”；应用 Pod 只通过 `persistentVolumeClaim.claimName` 引用 PVC，对底层盘类型完全无感。

### 10.3.2 PV 清单与四大访问模式、回收策略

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

### 10.3.3 PVC 清单与静态绑定匹配规则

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
> 这是实验 08 Lab 3 最经典的实测坑：**当集群存在默认 StorageClass 时**，PVC 若**省略** `storageClassName` 字段，准入控制器会自动填入默认存储类名称并触发**动态供应**，根本不会去绑定管理员手工创建的 PV！若想强制走静态绑定，**必须显式写上 `storageClassName: ""`**（空字符串）。


### 10.3.4 生命周期状态机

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


### 10.3.5 静态绑定 vs 动态供应

| 维度 | 静态绑定（Static） | 动态供应（Dynamic） |
| :--- | :--- | :--- |
| 谁创建 PV | 管理员预先手工创建 | `StorageClass` 指定的 Provisioner 自动创建 |
| 容量灵活性 | 固定死板（易浪费或不够匹配） | 按 PVC 请求精确创建（如要 `8Gi` 就建 `8Gi`） |
| 运维成本 | 高，每新增服务都要提工单建盘 | 极低，声明 `storageClassName` 即用 |
| 典型场景 | 存量 SAN/NFS 目录管控、严格审计 | 云原生微服务、StatefulSet 自动扩缩容、公有云环境 |

---

## 10.4 StorageClass、动态供应与高级能力 ⭐

### 10.4.1 StorageClass 核心字段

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

> **教学顺序说明（本课程设计）**：StorageClass 是“先懂原理、再动手安装”的典型——**本课程坚持在实验 08 Lab 4 才安装 `local-path-provisioner`**（安装阶段第 3 章 §3.8 验收清单将其列为延迟项）。先做完 Lab 3 的手工静态绑定，再在 Lab 4 亲眼看到 `local-path` 自动建 PV 和目录，体会最深刻。

### 10.4.2 绑定模式：`Immediate` vs `WaitForFirstConsumer`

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

### 10.4.3 CSI（Container Storage Interface）插件架构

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

### 10.4.4 PVC 在线扩容（Volume Expansion）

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


### 10.4.5 VolumeSnapshot：存储快照与克隆恢复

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

> **提示**：① `local-path` 默认不支持 `VolumeSnapshot`（需云盘、Rook-Ceph 或 CSI HostPath 驱动支持）；② **etcd 快照保的是“集群资源状态（YAML）”，VolumeSnapshot 保的是“应用业务数据”**——生产灾备工具 Velero 正是将两者结合（第 14 章展开）。

### 10.4.6 真实生产排障微案例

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

### 10.4.7 存储常见故障速查表

| 现象 / 报错关键词 | 高概率根因 | 第一时间定位与修复 |
| :--- | :--- | :--- |
| PVC 长期 `Pending`（无匹配 PV） | 静态绑定容量/访问模式/SC 不匹配，或漏写 `storageClassName: ""` | `kubectl describe pvc <名>` 看 `Events`，逐项核对四项匹配规则 |
| PVC `Pending`（`waiting for first consumer`） | `WaitForFirstConsumer` 模式下尚未创建挂载该 PVC 的 Pod | **属正常等待状态**，部署引用它的 Pod 后会自动绑定 |
| PVC 卡在 `Terminating` 删不掉 | 仍有运行中或未清理的 Pod 正在引用该 PVC（存储保护 finalizer） | `kubectl get pod -o json` 查引用者并先删除该 Pod |
| Pod `FailedMount` / `volume node affinity conflict` | PV 所在节点/可用区与 Pod `nodeSelector`/亲和性冲突 | 动态 SC 改用 `WaitForFirstConsumer`；静态盘对齐调度约束 |
| Pod `Multi-Attach error for volume` | 单节点独占盘（`RWO`）正被旧节点上的旧 Pod 挂载 | 单副本 Deployment 更新策略改 `Recreate`，或确认旧节点失联后强制释放 |
| PVC 扩完容但容器内 `df -h` 未变 | 仅完成控制面扩盘，节点侧 `FileSystemResizePending` 尚未触发或需重启 | 查 `kubectl describe pvc` `Conditions`；不支持在线 resize 的老插件需重建 Pod |

---

## 10.5 存储方案选型：本地 vs 共享 vs 云盘

### 10.5.1 `local-path`：本地方案的本质与局限

本课程在实验 08 Lab 4 安装的 `rancher/local-path-provisioner` 本质极其透明：动态在目标节点的 `/opt/local-path-provisioner/<pvc-uuid>_<ns>_<name>` 下创建本地文件夹，并生成带 `nodeAffinity` 的 `local` 类型 PV。

- **优点**：零外部依赖、部署极快、直写本地 SSD 延迟极低，是学习动态供应与单机试验的绝佳方案。
- **三大局限（生产必须清醒认知）**：
    1. **强绑定单节点**：节点宕机或 Pod 漂移时，其他节点访问不到该目录，Pod 永久卡在 `Pending`
    2. **不支持 `RWX` 共享**：无法让多副本 Deployment 同时挂载同一个 PVC 读写（这正是实验 11 WordPress 水平扩展受限的根本原因）
    3. **无副本冗余、无原生快照/硬配额**：底层盘损坏即数据丢失，且目录写入可能超出 PVC 声明容量

### 10.5.2 主流存储方案对比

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

### 10.5.3 设计指南：生产存储规划核查要点

1. **按业务等级划分多级 StorageClass**：例如 `fast-ssd`（核心数据库，`reclaimPolicy: Retain`、`allowVolumeExpansion: true`、`volumeBindingMode: WaitForFirstConsumer`）与 `standard-temp`（临时分析，`Delete`）。
2. **禁止在生产直接使用默认 `Delete` 存放核心账本数据**：即使使用动态供应，数据库也应使用 `Retain` 回收策略的 StorageClass。
3. **存储与节点故障域对齐**：StatefulSet + `local-path` / 云盘时，务必结合 `topologySpreadConstraints` 或 `podAntiAffinity` 将副本打散到不同节点和可用区。
4. **监控 PVC 容量水位**：结合 Prometheus `kubelet_volume_stats_used_bytes`（第 15 章）在 75%/85% 阈值触发告警，在写满前完成在线扩容。

---

## 10.6 实验演练指引

本章对应 [实验 08“实现基本存储”](../manual/08-storage.md)（4 个 Lab，顺序与本章讲解完全一致）：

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
- **选型原则**：**水平扩展的前提是存储可共享**；`local-path` 仅适合教学或自带多副本的中间件；共享文件优先对象存储，必须 POSIX 挂载则用 NFS/CephFS；**本课程 `local-path` 在实验 08 Lab 4 才安装**。

**衔接下一章**：数据能安全持久化之后，第 11 章进入 Kubernetes 安全三道门的前两道——**认证（Authentication）与授权（Authorization / RBAC）**，解决“谁能访问集群、谁能读取你的 PVC 与 Secret”。

## 思考题

1. 容器内写的文件，Pod 删除后还在吗？`emptyDir` 和 `hostPath` 的数据分别在什么情况下会丢？

    > ✅ **查看参考答案**
    > 不在。容器运行时写入发生在镜像最顶层的可写层，Pod 删除即可写层一起消失，文件全部丢失（§10.1.1）。`emptyDir`：Pod 存在期间数据都在（内部容器重启不丢），但 **Pod 删除即清空**，调度到别的节点也是全新的空目录；`hostPath`：数据保存在节点宿主机磁盘上，Pod 删了数据还在，但**只在该节点**——Pod 漂移到其他节点就找不到原数据了（§10.2）。


2. PV 与 PVC 各自是谁创建的？为什么应用只写 PVC 不写 PV？

    > ✅ **查看参考答案**
    > PV 由管理员手工创建，或由 StorageClass 动态自动创建；PVC 由应用团队声明（§10.3.1）。这是典型的供需解耦设计：应用只声明“需要多大空间、什么访问模式”，完全不用关心底层是本地盘、NFS 还是云盘；换环境或换存储时无需修改应用 YAML，同时管理员还能统一管控存储池、容量与回收策略。


3. PVC 一直 `Pending`，可能的原因有哪些（至少三个）？怎么排查？

    > ✅ **查看参考答案**
    > 常见原因至少有四个：① 静态绑定时没有满足容量或存在状态的 `Available` PV；② 访问模式不匹配（如 PVC 要 `RWX` 而 PV 只有 `RWO`）；③ `storageClassName` 不一致（集群有默认 StorageClass 时，PVC 省略该字段会走动态供应而不匹配手工 PV，静态绑定必须写 `storageClassName: ""`）；④ 使用了 `WaitForFirstConsumer` 模式且尚未创建引用该 PVC 的 Pod（此时属于正常等待）。排查方法：执行 `kubectl describe pvc <name>` 查看底部 `Events` 信息，并逐项核对 PV 与 SC 配置（§10.3.3、§10.3.4）。


4. `local-path` 的 PV 为什么必须是 `WaitForFirstConsumer` 绑定模式？

    > ✅ **查看参考答案**
    > 因为 `local-path` 的 PV 本质是某一台节点上的本地目录，属于节点本地存储（§10.4.2）。若采用 `Immediate` 立即绑定，PVC 创建瞬间就可能在任意节点创建了 PV，等后续 Pod 调度时因资源/亲和性落到其他节点，就会导致 Pod 与数据不在同一台机器上而无法启动；`WaitForFirstConsumer` 会等第一个引用它的 Pod 完成调度选点后，再在该节点精准创建 PV 并绑定。


5. 一个 3 副本应用要共享同一个 PVC，`local-path` 行吗？应该用什么方案？

    > ✅ **查看参考答案**
    > 不行。`local-path` 只支持 `RWO`（单节点读写），且数据仅在创建它的单台节点上，无法满足跨节点多副本共享同一 PVC（§10.5.1）。应改用支持 `RWX` 的共享存储方案：自建环境常用 NFS 或 Rook-Ceph（CephFS），公有云可使用云文件存储（如 EFS/NAS/Azure Files）；如果共享的是图片、附件等非结构化文件，最佳实践是改造为对象存储（S3/OSS/MinIO）（§10.5.2）。


6. 为什么说“水平扩展的前提是存储可共享”？StatefulSet 遇到需要扩容 `volumeClaimTemplates` 时应该如何无损处理？

    > ✅ **查看参考答案**
    > 无状态/共享型应用水平扩展时，新增副本往往被调度到不同节点；如果存储绑定在单节点（如 `local-path`），新节点上的副本就读不到共享数据，扩展便失去意义（§10.5.1）。对于每副本独占盘的 StatefulSet，直接修改 `volumeClaimTemplates` 会被 API Server 以不可变字段拒绝；正确无损步骤是：① 逐个 `patch` 现有 PVC 扩容（依赖 `allowVolumeExpansion: true`）；② `kubectl delete sts <name> --cascade=orphan` 仅删控制器保留运行中 Pod；③ 更新 YAML 的 `volumeClaimTemplates` 后重新 `apply` 接管现有 Pod（§10.4.6）。


> 🎯 **CKA 考点标注（域 4：存储 · 权重 10%）**
>
> - **必考操作**：`kubectl apply -f pv.yaml / pvc.yaml`、`kubectl get pv,pvc,sc`、`kubectl describe pvc <name>` 查看绑定事件、`kubectl patch pvc` 在线扩容、通过 `VolumeSnapshot` 创建/恢复 PVC
> - **必考机制**：PV/PVC 一对一绑定条件（容量/模式/`storageClassName: ""`）、四大访问模式（`RWO`/`ROX`/`RWX`/`RWOP`）、回收策略（`Retain` vs `Delete`）、StorageClass（`provisioner`/默认类/`WaitForFirstConsumer`/`allowVolumeExpansion`）
> - **高频场景题**：为应用配置持久化（静态 vs 动态）、将 PVC 挂入 Pod 特定路径、扩容现有 PVC 与 StatefulSet 模板、多副本共享存储选型
> - **排障联动（域 5，30%）**：PVC `Pending`（查 Events 匹配条件）、Pod `FailedMount`、`Multi-Attach error`（单副本 RWO 改 `Recreate` 策略）


---

# 第 11 章 认证与授权

> **版本基线**：Kubernetes v1.38（RBAC v1 · TokenRequest） ｜ **建议学时**：5 学时（理论 2h + 实验 3h） ｜ **前置章节**：第 2 章 · 第 3 章 ｜ **配套实验**：实验 09 认证与授权（Lab 1–6） ｜ **CKA 考核域**：域 1/2/3 安全与 RBAC（高频必考）

> 本章讲解 Kubernetes 安全模型的**前两道门**：**认证（你是谁）** 与 **授权（你能干什么）**——打通它们，就彻底理解了“为什么证书有效、能连上集群，却被提示 `Forbidden` 不让操作”这一核心现象。配套 [实验 09“认证与授权”](../manual/09-authentication-and-authorization.md)（Lab 1–6）；第三道门（准入控制与容器加固）将在第 12 章展开。全章基于 **Kubernetes v1.38**。

## 学习目标

学完本章，你应该能够：

1. 准确画出 API Server 的“三道门”请求安全链路（认证 → 授权 → 准入），辨析 `401` 与 `403` 的根因差异
2. 区分两种身份主体（`User` 面向人、`ServiceAccount` 面向程序）以及三种主流认证链路（X.509 双向认证、OIDC 企业 SSO、Bound SA Token）
3. 解释为什么 v1.24+ 取消自动生成长期静态 Secret Token，掌握 `TokenRequest` API（`kubectl create token` 与 `projected` 卷）机制
4. 完整掌握 RBAC 四对象（`Role` / `ClusterRole` / `RoleBinding` / `ClusterRoleBinding`）及其交叉组合的生效范围规则
5. 熟练编写自定义 `rules`（`apiGroups` / `resources` / `verbs`），熟练规避核心组误写 `core`/`v1` 等常见错误
6. 基于最小权限原则（Least Privilege）为开发、运维、CI/CD 与应用 Pod 设计 RBAC 授权矩阵
7. 熟练使用 `kubectl auth can-i` 进行权限预演、审计与生产 `403 Forbidden` 排障

---

## 11.1 安全模型总览：API Server 的三道门

第 2 章 §2.4.1 讲过 `kube-apiserver` 是集群唯一的星型入口，所有 `kubectl` 命令、控制器调和与 Pod 内部调用都必须穿过它的安全关卡，展开后即为**三道门**：

<!-- 原 ASCII 图已转为 Mermaid -->

```mermaid
flowchart LR
    req[/"客户端请求\n(kubectl / Pod / 控制器)"/] --> auth["① 认证\nAuthentication\n你是谁？"]
    auth --> authz["② 授权\nAuthorization (RBAC)\n你能干什么？"]
    authz --> admit["③ 准入控制\nAdmission (第 12 章)\n请求内容合法吗？"]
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
| ① 认证 | 你是谁？ | `401 Unauthorized` | X.509 证书 / OIDC / SA Token | 实验 09 Lab 1–2 |
| ② 授权 | 你能干什么？ | `403 Forbidden` | RBAC / Node / Webhook | 实验 09 Lab 3–6 |
| ③ 准入 | 请求本身合法吗？ | `Forbidden` / 校验错误 | LimitRange / ResourceQuota / PSA / CEL 策略 | 实验 09 Lab 7–8（第 12 章） |

> 💡 **核心认知**
> Kubernetes 权限排障的第一步，永远是先看错误发生在哪一道门：`Unauthorized` 查凭据与证书（认证）；`is forbidden: User ... cannot ...` 查 RBAC 绑定（授权）；`violates PodSecurity` / `exceeded quota` 查策略与配额（准入）。


---

## 11.2 认证：你是谁（Authentication）

### 11.2.1 两种身份主体与用户组

Kubernetes 将访问者清晰划分为两类主体：

| 身份类型 | 面向对象 | 是否存在 K8s 资源对象 | 典型凭据 | 内部用户名格式 |
|:---|:---|:---:|:---|:---|
| **`User`（普通用户）** | 人类（管理员、开发者） | **否**（无 `User` 对象，属外部概念） | X.509 客户端证书 / OIDC JWT | 证书 `CN` 或 Token `sub`（如 `train`、`alice`） |
| **`ServiceAccount`（SA）** | 程序（Pod 内进程、CI/CD） | **是**（命名空间级对象） | 短期签发 Bearer JWT Token | `system:serviceaccount:<ns>:<sa名>` |

> **关键认知**：不要试图去执行 `kubectl get users`——Kubernetes 压根不维护内部用户数据库！集群只认“可信签发方颁发的凭据”。

### 11.2.2 三大主流认证链路全景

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

### 11.2.3 路径 A：X.509 客户端证书认证与 CSR API

第 3 章 `kubeadm init` 时生成了集群根 CA（`/etc/kubernetes/pki/ca.crt` 与 `ca.key`）。管理员签发用户证书的核心逻辑：

1. **生成私钥与签名请求（CSR）**：将证书主题中的 **`CN`（Common Name）设为用户名**（如 `CN=train`），**`O`（Organization）设为用户组**（如 `O=devs`，可多个）。
2. **用集群 CA 签发**：签发方式有两种——离线直接用 `openssl` 调 `ca.key`（实验 09 Lab 1），或生产推荐的 **Kubernetes `CertificateSigningRequest`（CSR）API**（实验 09 Lab 5：由管理员执行 `kubectl certificate approve` 在控制面安全签发，无需到处拷贝高危的 `ca.key`）。
3. **写入 kubeconfig**：将客户端证书/私钥与 CA 公钥、API Server 地址组装为 `cluster` + `user` + `context`。
4. **认证生效**：`kubectl` 发起 HTTPS 双向 TLS 连接，`kube-apiserver` 用 `ca.crt` 验证签名合法且未过期后，即直接将 `CN` 视为当前用户名、`O` 视为所属组。

> ⚠️ **生产避坑：证书无法“单张吊销”**
> Kubernetes 默认**不检查证书吊销列表（CRL / OCSP）**！一旦用 `ca.key` 给员工签发了一张 1 年有效期的个人证书（尤其是挂了 `O=system:masters` 的证书），员工离职时你几乎无法单独让这张证书失效，除非轮换整个集群根 CA。因此：**X.509 证书只适合极少数系统组件与应急 Break-Glass 管理员，绝不要给日常大批员工签发长期证书！**


**标准 `CertificateSigningRequest`（CSR API）审批示例（实验 09 Lab 5）**：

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

### 11.2.4 路径 B：OIDC 企业单点登录（生产人员认证事实标准）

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

### 11.2.5 路径 C：Bound ServiceAccount Token（TokenRequest API，v1.24+ 标准）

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


### 11.2.6 `kubeconfig` 多上下文切换

同一个 `~/.kube/config` 文件可同时保管多个集群（`clusters`）、多个身份（`users`）与组合视角（`contexts`）：

```bash
kubectl config get-contexts                     # 列出全部上下文（带 * 为当前生效）
kubectl config use-context train@kubernetes     # 切换为普通用户 train 的视角
kubectl config set-context --current --namespace=prod   # 快速固定当前默认命名空间
```

---

## 11.3 授权：你能干什么（RBAC） ⭐

### 11.3.1 RBAC 四对象关系与核心原则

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

### 11.3.2 交叉组合生效范围矩阵（必背）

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

> **易错提示**：给 `ServiceAccount` 授权时，`subjects[].namespace` 指的是 **SA 所在的命名空间**（如 `ci`），而 `metadata.namespace` 指的是**权限生效的目标命名空间**（如 `prod`）——实验 09 与真实 CI/CD 排障中最常搞混的就是这两个 `namespace`！

### 11.3.3 `Group` 用户组与内置特殊组

生产中很少把权限逐个绑给个人，而是绑定给 **Group（组）**：

- **来源**：X.509 证书中的 `O` 字段（如 `CN=train, O=devs`），或 OIDC JWT 中的 `groups` 声明。
- **高频内置特殊组**：
    - `system:masters`：无条件拥有 `cluster-admin` 超级权限的最高组（`kubeadm` 生成的 `admin.conf` 即属此组；**注意：该组直接绕过 RBAC 鉴权，绝不滥用！**）。
    - `system:serviceaccounts:<ns>`：代表某个命名空间里的所有 `ServiceAccount`。
    - `system:authenticated`：所有通过认证的合法用户。
    - `system:unauthenticated`：未认证匿名用户。

### 11.3.4 `rules` 三要素写法与 `ClusterRole` 聚合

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

### 11.3.5 内置高频角色速查

| 内置 ClusterRole | 典型能力 | 生产使用建议 |
|:---|:---|:---|
| `cluster-admin` | 全集群无限制超级权限（含 RBAC 与 CRD） | **严格限制**：仅限集群平台管理员或应急运维 |
| `admin` | 某命名空间内几乎全权（含创建 `Role`/`RoleBinding`） | 配合 `RoleBinding` 授予业务团队 Namespace 负责人 |
| `edit` | 命名空间内读写业务资源（含 **Secrets**，但不可改 RBAC） | 配合 `RoleBinding` 授予受信任开发者（注意 Secret 读取风险） |
| `view` | 命名空间内只读（**默认不含 Secrets** 读取权限） | 配合 `RoleBinding` 授予日常开发者/只读排查账号首选 |

### 11.3.6 认证 ≠ 授权（核心辨析）

```text
证书合法 / Token 有效（认证通过） ≠ 允许执行操作（授权通过）

典型场景（实验 09 Lab 1 / Lab 3）：
  ① 为 train 签发合法证书并切好 context → 能连通 kube-apiserver（401 已消除）
  ② 执行 kubectl get pods → 报错：
     Error from server (Forbidden): pods is forbidden: User "train" cannot list resource "pods" in API group "" in the namespace "default"
     （原因：train 身上没有任何 Role/ClusterRole 绑定）
  ③ 创建 RoleBinding 或 ClusterRoleBinding → 权限毫秒级即时生效，无需重启任何组件！
```

---

## 11.4 最小权限设计矩阵与 `kubectl auth can-i` 排障

### 11.4.1 最小权限设计矩阵（Least Privilege）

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


### 11.4.2 权限验证利器：`kubectl auth can-i`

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

### 11.4.3 真实生产排障微案例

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

## 11.5 实验演练指引

本章对应 [实验 09“认证与授权”](../manual/09-authentication-and-authorization.md) Lab 1–6：

- **Lab 1（查看证书目录与生成用户证书）**：观察 `/etc/kubernetes/pki/` 根 CA 与组件证书，签发 `train` 客户端证书并构建 kubeconfig——亲眼见证“认证通过但 `403 Forbidden`”
- **Lab 2（创建 SA 与动态 Token）**：验证 v1.24+/v1.38 下无自动长期 Secret，掌握 `kubectl create token` 签发短期 JWT
- **Lab 3（给用户授权）**：实践 `ClusterRoleBinding` 与自定义 `Role` 的 `rules` 三要素写法
- **Lab 4（给 SA 授权）**：对比 `RoleBinding` 跨命名空间拒绝与作用域隔离
- **Lab 5（CSR API 方式签发证书，进阶）**：体验不接触 `ca.key` 的规范化证书签发流
- **Lab 6（综合演练）**：将 SA + RBAC + Token 串成完整登录鉴权闭环

> **教学建议**：务必亲手执行 Lab 1 的 `Forbidden` 报错与 Lab 4 的跨命名空间拒绝，并在每一步授权前后都敲一次 `kubectl auth can-i` 对照变化。

---

## 本章小结

- **三道门模型**：认证（`401` 你是谁） → 授权（`403` 你能干啥） → 准入（策略是否合法），严格依次放行。
- **认证三链路**：X.509 双向 TLS（适合少量管理员/组件，注意无 CRL 吊销）；OIDC 企业 SSO（生产人员认证事实标准，支持 `StructuredAuthenticationConfiguration`）；Bound SA Token（v1.24+ 默认短期 JWT、绑定 Pod UID，`kubectl create token` 动态签发）。
- **RBAC 四对象规则**：`Role`/`ClusterRole` 定权限内容，`RoleBinding`/`ClusterRoleBinding` 定生效范围；`RoleBinding` 绑 `ClusterRole` 会被收窄到本命名空间；`ClusterRoleBinding` **不能**绑 `Role`。
- **`rules` 三要素**：核心组 **`apiGroups: [""]`**（非 `core`/`v1`）、复数 `resources`（支持子资源如 `pods/log`）、精确 `verbs`；编写前先查 `kubectl api-resources`。
- **最小权限与排障**：白名单无 Deny；优先复用内置角色（`view`/`edit`/`admin`）并通过 `Group` 授权；**权限修改即时生效**，排障首选 `kubectl auth can-i --as=...` 精准定位。

**衔接下一章**：当一个用户通过了认证与授权，他提交的 YAML 就真的安全了吗？第 12 章走进安全模型的第三道门——**准入控制（含 PSA v1.38 与原生 CEL `ValidatingAdmissionPolicy`）** 与 **容器/供应链安全加固**。

## 思考题

1. “签发一张用户证书”在 Kubernetes 里相当于“创建一个用户”——为什么？它给生产人员离职管理带来什么挑战？

    > ✅ **查看参考答案**
    > 因为 Kubernetes 没有内部“用户注册表”或 `User` 对象，身份完全通过客户端证书的 `CN`（用户名）和 `O`（用户组）识别，信任链就是集群 CA 签名（§11.2.1、§11.2.3）。因此用 CA 签发一张证书就等于建立了该身份。但由于默认没有 CRL/OCSP 吊销机制，证书一旦签发就难以单独作废（除非轮换根 CA），所以企业生产给大量员工管理身份应优先对接 **OIDC 企业 SSO**，而非手工签发长期证书（§11.2.4）。


2. v1.24 之前 ServiceAccount 会自动创建长期静态 Token Secret，为什么被官方改掉？新机制有哪些安全优势？

    > ✅ **查看参考答案**
    > 旧机制自动生成的 Secret Token 永不过期，且不绑定具体 Pod，一旦泄露就永远有效，危害极大（§11.2.5）。v1.24+（含 v1.38）改用 **TokenRequest API / Bound Token**：不再自动建长期 Secret，改由 `kubectl create token` 或 `projected` 卷动态签发短期 JWT（默认 1 小时并自动轮换），且 Token 绑定目标 Pod 对象/UID 与 `audience`——Pod 一旦销毁该 Token 立即失效，极大压缩了泄露窗口。


3. `Role` 与 `ClusterRole`、`RoleBinding` 与 `ClusterRoleBinding` 的四种交叉组合，生效范围分别是什么？

    > ✅ **查看参考答案**
    > ① `Role` + `RoleBinding`：仅在 `RoleBinding` 所在命名空间内生效；② `ClusterRole` + `RoleBinding`：权限范围**被限制在该 `RoleBinding` 所在命名空间内**（非常适合全公司共用 `view`/`edit` 模板分 ns 授权）；③ `ClusterRole` + `ClusterRoleBinding`：全集群生效（覆盖所有命名空间及 `Node`/`PV`/`Namespace` 等集群级资源）；④ `Role` + `ClusterRoleBinding`：**非法组合**，API Server 直接报错拒绝（§11.3.2）。


4. 自定义 `Role` 里 `apiGroups: [""]` 是什么意思？如果误写成 `apiGroups: ["core"]` 或 `apiGroups: ["v1"]` 会怎样？

    > ✅ **查看参考答案**
    > `apiGroups: [""]` 表示**核心 API 组**（Core Group），涵盖 `pods`、`services`、`configmaps`、`secrets`、`persistentvolumeclaims` 等最基础的资源（§11.3.4）。如果误写成 `"core"` 或 `"v1"`，RBAC 引擎匹配不到任何实际 API 组，规则形同虚设，请求依然返回 `403 Forbidden`。编写前养成好习惯：先运行 `kubectl api-resources` 核对 `APIGROUP` 列。


5. 用户 `train` 证书有效但执行 `kubectl get pods` 报 `Forbidden`——问题出在哪道门？怎么修复？

    > ✅ **查看参考答案**
    > 问题出在第二道门——**授权（RBAC）**（§11.3.6）。证书有效说明第一道门（认证）已通过，但 `train` 尚未绑定任何 `Role`/`ClusterRole`，因此被拒绝。修复方法：按最小权限创建对应绑定（如 `kubectl create rolebinding train-view -n default --clusterrole=view --user=train`，或按需授予自定义 `Role`），权限即时生效无需重启任何组件，随后用 `kubectl auth can-i get pods --as=train -n default` 验证返回 `yes`。


6. 给一个“只能看 `default` 命名空间 Pod 和日志”的账号，写出完整的 RBAC 方案（Role + Binding + 验证命令）。

    > ✅ **查看参考答案**
    > 使用命名空间级的 `Role` + `RoleBinding` 即可实现最小权限：
    >
    > 1. 创建角色：`kubectl create role pod-reader -n default --verb=get,list,watch --resource=pods,pods/log`（`pods/log` 是查看日志必需的子资源）；
    > 2. 创建绑定：`kubectl create rolebinding pod-reader-binding -n default --role=pod-reader --user=train`（若对象是 SA，则换为 `--serviceaccount=default:my-sa`）；
    > 3. 三向验证：`kubectl auth can-i get pods -n default --as=train`（应返回 `yes`）、`kubectl auth can-i get pods/log -n default --as=train`（`yes`）、`kubectl auth can-i get pods -n kube-system --as=train`（应返回 `no`，确认跨命名空间已隔离）。


> 🎯 **CKA 考点标注（域 1/2/3 · 授权与 RBAC 高频必考）**
>
> - **必考操作**：`kubectl create role / clusterrole / rolebinding / clusterrolebinding`、`kubectl create token <sa>`、`kubectl auth can-i`（含 `--as` 与 `--as-group`）、`kubectl config use-context`
> - **必考机制**：三道门（`401` vs `403` vs 准入）、RBAC 四对象交叉生效规则、`rules` 三要素（核心组 `""`、子资源如 `pods/log`）、v1.24+ Bound SA Token 机制与 `automountServiceAccountToken: false`
> - **高频场景题**：按最小权限要求为 `ServiceAccount` 或 `User` 配置跨命名空间授权、排查 CI/CD 或 Pod 访问 API Server 报 `Forbidden`
> - **排障联动（域 5，30%）**：看到 `is forbidden: User ... cannot ...` 第一时间跑 `kubectl auth can-i --list --as=...` 定位是绑定缺失、命名空间建错还是 `apiGroups` 拼错


---

# 第 12 章 准入控制与容器安全

> **版本基线**：Kubernetes v1.38（PSA v1.38 · CEL GA） ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 7 章 · 第 8 章 · 第 11 章 ｜ **配套实验**：实验 09 认证与授权（Lab 7–8） ｜ **CKA 考核域**：域 1/2/3 安全与策略（高频必考）

> 本章讲解安全模型的**第三道门**（准入控制）与**容器/供应链级安全加固**——第 11 章管“谁能访问集群”（认证与授权），本章管“提交的 YAML 合不合规、容器镜像可不可信、进程跑得安不安全”。全章基于 **Kubernetes v1.38**，全面升级 **Pod Security Admission（`v1.38` 版本锁定）** 与原生 **ValidatingAdmissionPolicy（CEL 表达式准入策略，GA）**，并涵盖 Cosign/Sigstore 镜像签名与现代容器运行时基线。配套 [实验 09“认证与授权”](../manual/09-authentication-and-authorization.md) Lab 7–8。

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

## 12.1 准入控制：API Server 的第三道门

### 12.1.1 完整准入流水线

第 11 章的三道门中，**准入控制（Admission Control）发生在认证和授权之后、对象写入 `etcd` 之前**——它是资源落盘前的最后一道技术闸门。更细粒度地看，准入阶段本身分为两个严格有序的阶段：**先修改（Mutating），再做对象 Schema 校验，最后做合规校验（Validating）**。

<!-- 原 ASCII 图已转为 Mermaid -->

```mermaid
flowchart LR
    auth["认证 + 授权\n（第 11 章）"] --> mut["阶段 1：Mutating\n· 内置修改控制器\n· MutatingWebhook\n（如注入默认值/Sidecar）"]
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

### 12.1.2 内置准入控制器（前后知识点的汇聚点）

| 准入控制器 | 类型 | 核心职责 | 关联章节 |
|:---|:---:|:---|:---|
| `LimitRange` | Mutating + Validating | 给未写资源的容器自动填默认值 + 拦截单 Pod 资源超限 | 第 7 章 |
| `ResourceQuota` | Validating | 拦截命名空间累计资源/对象数量超配（`exceeded quota`） | 第 7 章 |
| `ServiceAccount` | Mutating | 校验 SA 存在性并按需注入 Bound Token 投影卷 | 第 11 章 |
| `NamespaceLifecycle` | Validating | 阻止在正在删除（`Terminating`）的命名空间里创建新对象 | — |
| **`PodSecurity`** | Validating | 按命名空间标签强制校验 Pod 安全标准（§12.2） | 本章 |
| **`ValidatingAdmissionPolicy`** | Validating | 在 `kube-apiserver` **进程内**直接执行 CEL 表达式校验（§12.3） | 本章 |
| `Mutating / ValidatingAdmissionWebhook` | 外部 HTTP 回调 | 将请求转发给集群外或业务命名空间的策略服务（如 Kyverno / OPA） | 本章 |

> 💡 **核心认知**
> 你在第 7 章遇到的 `exceeded quota`、第 11 章之后遇到的 `violates PodSecurity`，以及企业里拦截 `:latest` 镜像标签的报错，**全部发生在准入控制这一关**——此时用户的身份（认证）与操作权限（授权）都已经通过，拦住它的是“对象内容本身不合规”。


---

## 12.2 Pod Security Admission（PSA）：内置 Pod 安全基线

> **版本提示**：PSA 的前身 **PodSecurityPolicy（PSP）** 已于 **K8s v1.21 弃用、v1.25 彻底移除**。在 **Kubernetes v1.38** 中，任何依赖旧版 `PodSecurityPolicy` 的教程或 Helm Chart 均已失效，统一使用内置的 **PSA**。

### 12.2.1 三个安全级别（由松到严）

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

### 12.2.2 实施方式：命名空间标签与 `v1.38` 版本锁定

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


### 12.2.3 违规报错三要素解读

```bash
kubectl -n app-prod run bad --image=busybox --privileged
```

```text
Error from server (Forbidden): pods "bad" is forbidden: violates PodSecurity "baseline:v1.38":
privileged (container "bad" must not set securityContext.privileged=true)
```

报错永远清晰给出三要素：① **违反的级别与版本**（`baseline:v1.38`）；② **违反的规则名**（`privileged`）；③ **直接修复提示**（`must not set securityContext.privileged=true`）。

---

## 12.3 ValidatingAdmissionPolicy：CEL 原生准入策略（GA） ⭐

### 12.3.1 为什么 Kubernetes 要把策略引擎做进内核？

过去多年，PSA 只能管“Pod 安全”这一件事；如果想强制实施“**所有业务镜像必须来自公司内网 Harbor**”“**禁止使用 `:latest` 标签**”“**所有 Deployment 至少 2 副本**”这类组织级策略，唯一办法是部署外部 `ValidatingAdmissionWebhook`（例如 Kyverno 或 OPA Gatekeeper）。

但外部 Webhook 有三个绕不开的工程痛点：

1. **网络延迟与可用性放大**：每次 API 写请求都要跨网络调一次外部策略 Pod；一旦 Webhook Pod 崩溃且配置了 `failurePolicy: Fail`，**整个集群控制面都可能锁死**（甚至连修复 Webhook 自己的更新都被拦住！）。
2. **TLS 证书运维负担**：Webhook Server 必须持续维护与轮换自签 TLS 证书及 `caBundle`。
3. **资源开销**：为了保证控制面高可用，策略控制器本身往往需要多副本 HA 部署与监控。

因此，Kubernetes 推出了 **`ValidatingAdmissionPolicy`（`admissionregistration.k8s.io/v1`，v1.30+ GA，v1.38 成熟标配）**：使用轻量、确定性、无副作用的 **CEL（Common Expression Language）** 表达式，**直接在 `kube-apiserver` 进程内存中毫秒级完成校验**，零外部网络调用、零证书运维、零额外组件！

### 12.3.2 双对象分离架构

与 RBAC“定义与绑定分离”一脉相承，`ValidatingAdmissionPolicy` 也拆分为两个集群级对象：

- **`ValidatingAdmissionPolicy`**：定义**规则逻辑本身**（匹配什么资源 `matchConstraints`、可选 `variables` 变量、CEL `validations` 校验表达式、可选 `paramKind` 参数化 CRD）。
- **`ValidatingAdmissionPolicyBinding`**：定义**规则生效范围与动作**（绑定哪个 `policyName`、作用于哪些 `namespaceSelector`、以及触发违规时的 `validationActions`——`Deny` / `Warn` / `Audit`，支持像 PSA 一样渐进式灰度！）。

### 12.3.3 可直接运行的实战 YAML 示例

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


### 12.3.4 全景对比：PSA vs CEL 原生策略 vs Webhook（Kyverno / OPA）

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

以下为实现同样“要求所有容器声明 `resources.limits`”需求的 **Kyverno `ClusterPolicy`** 声明式写法，供与 §12.3.3 的 CEL 策略直观对照：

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

## 12.4 SecurityContext：容器与 Pod 加固

### 12.4.1 默认风险与核心字段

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

### 12.4.2 “自觉”与“强制”的协同关系

- **`SecurityContext`** 是 Pod **自己声明**的安全加固细节（“我自觉遵守安全规范”）；
- **PSA / `ValidatingAdmissionPolicy`** 是集群/命名空间下发的**强制红线**（“你不达标就不让你创建”）。

二者绝非二选一，而是上下游配合：`restricted` 级别强制检查的，正是 `runAsNonRoot`、`allowPrivilegeEscalation: false`、`drop: ["ALL"]` 与 `seccompProfile: RuntimeDefault` 这套字段。

---

## 12.5 供应链镜像安全与运行时防御基线

### 12.5.1 私有仓库凭据：`imagePullSecrets`

拉取私有镜像仓库（Harbor / ECR / ACR）时，`kubelet` 需要使用 `kubernetes.io/dockerconfigjson` 类型的 Secret 认证：

```bash
# ① 在目标命名空间创建仓库凭据 Secret（每个命名空间需独立创建）
kubectl create secret docker-registry regcred -n app-prod \
  --docker-server=registry.company.internal \
  --docker-username=<user> \
  --docker-password=<token>
```

在 Pod 中通过 `spec.imagePullSecrets` 显式引用（或在 `ServiceAccount` 上配置 `imagePullSecrets` 实现同 SA 自动继承，减少重复配置）。

### 12.5.2 软件供应链安全闭环（Cosign / Sigstore）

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

### 12.5.3 真实生产排障微案例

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
| `violates PodSecurity "restricted:v1.38"` | 缺少 `runAsNonRoot`/`allowPrivilegeEscalation: false`/`drop: ["ALL"]`/`seccompProfile` | 对照 §12.4.1 模板补齐 Pod/容器级 `securityContext` |
| `CreateContainerConfigError`（runAsNonRoot） | 设了 `runAsNonRoot: true`，但基础镜像默认 `USER root` 且未指定非零 UID | 更换 unprivileged 镜像或显式设非零 `runAsUser` 并挂载可写 `emptyDir` |
| 容器启动报 `Read-only file system` | 开启 `readOnlyRootFilesystem: true` 后应用尝试写入 `/tmp` 或日志目录 | 精准挂载 `emptyDir` 到应用必需的可写子目录，勿直接关掉只读根 |
| 挂载卷报 `Permission denied` | 非 root `runAsUser` 对新挂载卷目录无写权限 | 在 Pod 级补充 `fsGroup`（与 `runAsGroup` 对齐）自动赋权 |
| `ImagePullBackOff` / `ErrImagePull` | 命名空间缺 `imagePullSecrets`、仓库地址/凭据错误或摘要拼写有误 | 核对目标 ns 内的 `dockerconfigjson` Secret 与 Pod/SA 的 `imagePullSecrets` |
| 创建任何资源超时报错 `failed calling webhook` | 外部策略 Webhook Pod 故障/网络不通且 `failurePolicy: Fail` | 先 `kubectl get validatingwebhookconfigurations` 排查，紧急恢复时剔除或修正 `namespaceSelector` |

---

## 12.6 实验演练指引

本章对应 [实验 09“认证与授权”](../manual/09-authentication-and-authorization.md) Lab 7–8：

- **Lab 7（SecurityContext 容器加固）**：先观察默认容器 `whoami` 为 `root` 的基线，再逐步叠加 `runAsNonRoot`、`runAsUser: 1000`、`readOnlyRootFilesystem` 与 `capabilities.drop: ["ALL"]` 对比验证
- **Lab 8（Pod Security Admission）**：为测试命名空间打上 `enforce=baseline` 标签，亲手触发 `privileged` 与 `hostPath` 违规拒绝，再部署合规 Pod 验证通过

> **教学建议**：建议学员在 Lab 8 完成后，自己尝试把本章 §12.3.3 的 `ValidatingAdmissionPolicy` YAML 直接 `apply` 到实验集群（v1.38 原生内置，无需安装任何第三方组件！），直观感受毫秒级 CEL 拒绝报错。

---

## 本章小结

- **准入控制流水线**：认证/授权之后、写入 `etcd` 之前，严格执行 **Mutating（修改/补默认） → Schema 校验 → Validating（拦截拒绝）**；`LimitRange`、`ResourceQuota`、PSA、CEL 策略与 Webhook 全在这一关生效。
- **PSA（v1.38 标配，取代已移除的 PSP）**：三级别（`privileged` / `baseline` / `restricted`）+ 三动作（`enforce` / `audit` / `warn`）；生产务必**锁定版本号标签**（如 `enforce-version=v1.38`），坚持 `audit`/`warn` 先行、逐步收紧至 `enforce`。
- **ValidatingAdmissionPolicy（CEL，GA）**：直接在 `kube-apiserver` 进程内执行确定性校验，零网络延迟、零证书运维、零控制面死锁风险；与 `ValidatingAdmissionPolicyBinding` 解耦，支持 `Deny`/`Warn`/`Audit` 灰度；需 Mutate/Generate 或验 Cosign 签名时再搭配 Kyverno/OPA。
- **SecurityContext 与运行时基线**：生产黄金组合为 `runAsNonRoot: true` + `runAsUser` + `allowPrivilegeEscalation: false` + `readOnlyRootFilesystem: true` + `capabilities.drop: ["ALL"]` + `seccompProfile: RuntimeDefault`（进阶叠加 `appArmorProfile` 与 `hostUsers: false`）。
- **供应链安全**：`imagePullSecrets` 管理私有仓库凭据；构建期用精简镜像 + SBOM + 漏洞扫描 + Cosign 签名，部署期锁定 `@sha256` 摘要并验签，运行期由 Falco 等监测异常行为。

**衔接下一章**：至此“谁能用集群”（第 11 章）与“Pod/容器安不安全”（第 12 章）都已闭环。第 13 章上升到集群基础设施本身——**TLS 证书信任链与续期、etcd 静态加密与 KMS v2 信封加密、API Server 审计日志四阶段与 CIS 加固基线**。

## 思考题

1. 准入控制在请求处理流程的哪个位置？“补默认值”和“拒绝请求”分别是哪类控制器？为什么 Mutating 必须排在 Validating 之前？

    > ✅ **查看参考答案**
    > 准入控制位于认证和授权之后、对象持久化写入 `etcd` 之前（§12.1.1）。“补默认值”是 **Mutating**（修改型）控制器（如 `LimitRange` 填默认 `requests`、`ServiceAccount` 挂 Token）；“拒绝请求”是 **Validating**（校验型）控制器（如 `ResourceQuota` 超限、PSA 违规、CEL 策略拦截）。Mutating 必须排在 Validating 之前，因为校验需要针对“已经修改定型的最终对象”执行，既防止未补默认值前误拒，也防止 Mutating 注入的内容（如 Sidecar 容器）绕过安全检查。


2. 第 7 章的 `exceeded quota` 报错，是哪道门拦下的？为什么不是授权问题？

    > ✅ **查看参考答案**
    > 是第三道门——**准入控制**（Admission）拦下的（§12.1.2）。用户已经通过了身份验证（认证）并拥有创建 Pod 的 RBAC 权限（授权），但在写入 `etcd` 前被 `ResourceQuota`（Validating 准入控制器）检查出命名空间累计资源超出上限，因此以 `Forbidden / exceeded quota` 拒绝。


3. `baseline` 和 `restricted` 的核心区别是什么？生产默认推荐哪个？为什么要给 PSA 标签加 `enforce-version=v1.38`？

    > ✅ **查看参考答案**
    > `restricted` 在 `baseline` 全部禁令（禁止特权容器、`hostPath`、`hostNetwork`/`hostPID`/`hostIPC` 等）基础上，额外强制要求非 root 运行（`runAsNonRoot: true`）、禁止提权（`allowPrivilegeEscalation: false`）、丢弃全部 Linux 能力（`drop: ["ALL"]`）、`seccompProfile: RuntimeDefault` 及限制卷类型（§12.2.1）。存量业务起步默认推荐 `baseline`，新服务/核心多租户推荐 `restricted`。显式锁定 `enforce-version=v1.38` 是为了防止未来集群升级时 `latest` 自动收紧规则而突然阻断现有业务 Pod 的滚动重建（§12.2.2）。


4. 一个老应用镜像必须以 root 运行，如果所在命名空间开启了 `enforce=restricted` 会发生什么？应该怎么稳妥处理？

    > ✅ **查看参考答案**
    > 该 Pod 在创建或启动时会被直接拒绝（准入报错 `violates PodSecurity "restricted:v1.38"`，或运行期报 `CreateContainerConfigError: container has runAsNonRoot and image will run as root`）（§12.2.3、§12.5.3）。稳妥做法：① 首选推动升级为非 root 镜像或评估使用 `hostUsers: false`（User Namespace）；② 临时过渡期把老应用隔离到专门命名空间，只打 `enforce=baseline` + `audit/warn=restricted` 标签，绝不为个别老应用将整个生产命名空间降级到 `privileged`。


5. `SecurityContext` 的 `runAsNonRoot: true` 与 `runAsUser: 1000` 各自防什么？只写其中一个够吗？

    > ✅ **查看参考答案**
    > `runAsNonRoot: true` 是一道**安全防线**——只要检测到容器以 UID 0（root）运行就拒绝启动，防止误用 root 镜像带来逃逸风险；`runAsUser: 1000` 则是**明确指定运行 UID**。只写其中一个不够：只写 `runAsNonRoot: true` 时若镜像默认 `USER root` 会启动失败；只写 `runAsUser: 1000` 时后续变更若意外覆盖或去掉 UID 则失去拦截兜底。生产上应两者配合使用（§12.4.1）。


6. 私有仓库的 Pod 拉镜像报 `ImagePullBackOff`（`ErrImagePull`），可能是什么原因？怎样从供应链层面进一步防篡改？

    > ✅ **查看参考答案**
    > 最常见原因是目标命名空间缺少 `kubernetes.io/dockerconfigjson` 类型的凭据 Secret，或 Pod/ServiceAccount 未通过 `imagePullSecrets` 显式引用（凭据按命名空间隔离，不自动跨 ns 生效）；也可能是镜像地址/标签拼写错误或密码过期（§12.5.1）。防篡改层面：构建期用 Trivy 扫描并生成 SBOM、使用 **Cosign / Sigstore** 对镜像签名；部署期锁定不可变的 **`@sha256` 摘要**，并由准入策略（如 Kyverno `verifyImages`）校验签名通过后才放行（§12.5.2）。


7. 相比传统的 Kyverno / OPA Webhook，Kubernetes 原生 `ValidatingAdmissionPolicy`（CEL）最大的三个优势是什么？什么场景下仍需要外部策略引擎？

    > ✅ **查看参考答案**
    > 三大优势：① **进程内执行，极低延迟**（无需跨网络调 HTTP Webhook）；② **高可用与零死锁风险**（不依赖外部策略 Pod 存活，避免 `failurePolicy: Fail` 锁死控制面）；③ **零证书运维与零额外组件**（无需维护 TLS 轮换与 `caBundle`）（§12.3.1）。当需要 **Mutate（自动注入/改写字段）**、**Generate（自动派生配套资源）**、**外部网络校验**（如验证 Cosign 镜像签名）或完整 `PolicyReport` 合规报告时，仍需引入 Kyverno 或 OPA Gatekeeper（§12.3.4）。


> 🎯 **CKA 考点标注（域 1/2/3 · 准入与容器安全）**
>
> - **必考操作**：`kubectl label ns <ns> pod-security.kubernetes.io/enforce=baseline`（含 `enforce-version=v1.38`）、编写 `SecurityContext` 加固组合、创建 `docker-registry` Secret 并挂载 `imagePullSecrets`、阅读/应用 `ValidatingAdmissionPolicy`（CEL）与 Binding
> - **必考机制**：Mutating → Validating 顺序、PSA 三级别三动作与版本锁定、CEL 原生策略 vs Webhook 选型、`runAsNonRoot` + `runAsUser` + `drop: ["ALL"]` + `seccompProfile: RuntimeDefault`
> - **高频场景题**：按 `restricted` 标准加固 Pod、排查老镜像在 PSA 命名空间下启动失败、用 CEL 禁止 `:latest` 镜像或强制指定仓库前缀
> - **排障联动（域 5，30%）**：`violates PodSecurity`（PSA 拦截）、`ImagePullBackOff` / `ErrImagePull`（私有仓库凭据或镜像名错误）、`CreateContainerConfigError`（`runAsNonRoot` 与 root 镜像冲突）


---

# 第 13 章 集群安全加固

> **版本基线**：Kubernetes v1.38（KMS v2 GA · CIS Benchmark） ｜ **建议学时**：5 学时（理论 2.5h + 实验 2.5h） ｜ **前置章节**：第 9 章 · 第 11 章 · 第 12 章 ｜ **配套实验**：实验 09 认证与授权（Lab 1/9） ｜ **CKA 考核域**：域 1 架构与安全（25%）· 域 5 排障

> 第 11 章管“谁能访问集群”，第 12 章管“Pod 和镜像安不安全”，本章上升到**集群基础设施与信任根本身**：**TLS 证书信任链与续期、etcd 静态加密与 KMS v2 信封加密、kubelet 入口安全、API Server 审计日志四阶段与合规策略，以及 CIS Kubernetes Benchmark 生产加固核查清单**。配套 [实验 09“认证与授权”](../manual/09-authentication-and-authorization.md) Lab 1 与 Lab 9；全章基于 **Kubernetes v1.38**。

## 学习目标

学完本章，你应该能够：

1. 画出集群完整 TLS 证书信任链（三大 CA 与各组件叶子证书），解释证书有效期、过期影响与续期/kubeconfig 重建流程
2. 掌握 `etcd` 静态加密机制（`EncryptionConfiguration`、`aescbc` 与 `identity` 兜底），深入理解生产级 **KMS v2 信封加密（DEK / KEK）** 与密钥无损轮换
3. 解释 `kubelet` `10250` 端口的认证授权安全基线（禁用匿名 + Webhook 委托 `TokenReview` / `SubjectAccessReview`）
4. 区分 **API Server 审计日志的 4 个级别（Level）与 4 个阶段（Stage）**，设计可直接落地的生产合规 `audit-policy.yaml`
5. 掌握 **CIS Kubernetes Benchmark** 核心加固核查清单及自动化扫描工具 `kube-bench` 的用法
6. 将第 9–13 章串联为完整的**四层纵深防御全景**，并能独立排查证书过期与 `EncryptionConfiguration` 误配导致的故障

---

## 13.1 集群信任链与纵深防御总览

第 2 章讲过“控制面与数据面全链路围绕 `kube-apiserver` 进行双向 TLS 通信”。在集群底座安全视角下，整套防线由“三大安全线”共同托底：

- **① 证书线（通信可信）**：根 CA 签发全部组件证书；一旦核心证书过期，集群控制面即瘫痪（§13.2）。
- **② 数据线（落盘安全）**：`etcd` 默认以明文（仅 base64 格式）存储 Secret；必须通过静态加密或 **KMS v2 信封加密**防备份/磁盘泄露（§13.3）。
- **③ 节点线与天眼（入口收紧 + 全量留痕）**：`kubelet` 禁用匿名并全部 Webhook 委托鉴权（§13.4），`kube-apiserver` 开启审计日志全程记录谁做了什么（§13.5）。

**一句话总览**：**网络隔离让攻击者够不着、RBAC 让越权者拿不到、证书与加密让偷走也解不开、审计让出事一定查得到。**

---

## 13.2 集群 TLS 证书信任链与续期 ⭐

### 13.2.1 三大独立 CA 与组件证书全景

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

### 13.2.2 证书过期为什么等于集群瘫痪？

因为 Kubernetes 组件之间采用**双向 TLS（mTLS）**：任何一方证书过期，对端校验都会立刻报错 `x509: certificate has expired or is not yet valid` 并中断连接。

- **`apiserver.crt` 过期**：`kubectl`、调度器、控制器、`kubelet` 全部断连 → **整个集群完全失联瘫痪**。
- **`etcd/server.crt` 或 `peer.crt` 过期**：`apiserver` 无法读写状态、`etcd` 节点间 Raft 心跳断开 → **集群只读或不可用**。
- **`kubelet` 证书过期**：仅影响该台节点的上报与 `exec`/`logs` 代理（现代 `kubeadm` 集群默认已开启 `kubelet` 客户端证书自动轮换）。

### 13.2.3 证书检查、续期与 TLS 套件加固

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

## 13.3 etcd 安全：静态加密与 KMS v2 信封加密 ⭐

### 13.3.1 传输加密 vs 静态加密

第 3 章安装时已为 `etcd` 开启全链路 mTLS（客户端 `2379` 与集群节点间 `2380` 端口无明文传输）。但**传输加密解决不了“落盘明文”风险**：默认情况下，Kubernetes 写入 `etcd` 的 **Secret 依然是明文**（第 8 章强调过 base64 只是编码不是加密！）。任何窃取到 `etcd` 快照备份文件或底层磁盘数据的人，都能直接读出集群里的全部数据库密码与云厂商 AK/SK。

### 13.3.2 静态加密基础：`EncryptionConfiguration`（`aescbc`）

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
3. **验证密文落盘（实验 09 Lab 9 实测）**：由于 `kubeadm` 宿主机通常未安装 `etcdctl`，可进入 `etcd` 静态 Pod 容器内直查：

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

### 13.3.3 生产级标准：KMS v2 信封加密（Envelope Encryption，GA）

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
| `aescbc` | 中（密钥在本地文件） | 高 | 高（手动改文件 + 全量重写） | 教学实验（实验 09 Lab 9）、隔离内网小集群 |
| `secretbox` | 中（XSalsa20-Poly1305） | 极高 | 高（同样是本地静态密钥） | 比 `aescbc` 更现代的本地静态加密算法 |
| **`kms` v2（GA）** | **最高（KEK 托管 HSM）** | 高（DEK 复用与缓存） | **极低（`key_id` 无损轮换）** | **所有公有云与合规企业生产集群首选** |

#### 静态加密密钥零停机轮换四步法（`aescbc`）

如果仍使用本地 `aescbc` 密钥，务必严格按以下四步轮换，**切忌直接替换原有密钥行**：

1. **追加新密钥并置顶**：在 `keys` 列表首位插入 `key2`，**保留原 `key1` 在第二位**（`key2` 加密新写，`key1` 仍可解旧读）。
2. **重启控制面加载**：多控制面集群逐台同步 `/etc/kubernetes/enc/enc.yaml` 并确认所有 `kube-apiserver` 已重载新配置。
3. **全量重写触发重新加密**：执行 `kubectl get secrets --all-namespaces -o json | kubectl replace -f -`（所有 Secret 都会自动用 `key2` 重写落盘）。
4. **验证无旧前缀后下线旧密钥**：通过 `etcdctl` 确认已无 `k8s:enc:aescbc:v1:key1:` 存量对象，再安全移除 `key1`。

---

## 13.4 kubelet 安全：`10250` 端口防裸奔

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

## 13.5 API Server 审计日志：四阶段与合规策略设计 ⭐

### 13.5.1 审计（Audit）与事件（Events）的本质区别

- **Events（第 15 章）**：描述“Pod 调度失败/探针挂了”等对象状态变化，默认仅保留 **1 小时**，供日常排障用。
- **Audit Logs（审计日志）**：按时间顺序不可篡改地记录**每一条访问 `kube-apiserver` 的 API 请求**（谁、源 IP、何时、操作了什么资源、返回码多少），供安全合规（等保/SOC2/PCI-DSS）、取证溯源与入侵检测使用。

### 13.5.2 四个审计阶段（Stage）与四个记录级别（Level）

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

### 13.5.3 生产合规 `audit-policy.yaml` 策略示例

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

## 13.6 CIS Kubernetes Benchmark 生产加固核查清单与纵深防御

### 13.6.1 四层纵深防御全景（串联第 9–13 章）

```mermaid
flowchart TB
    L1["第 1 层 · 网络隔离（第 9 章）\nNetworkPolicy 默认拒绝 + 白名单 + TLS"] --> L2["第 2 层 · 身份与权限（第 11 章）\nOIDC SSO + Bound SA Token + 最小权限 RBAC"]
    L2 --> L3["第 3 层 · 准入与容器加固（第 12 章）\nPSA v1.38 + CEL 策略 + 非 root/只读/seccomp + Cosign 验签"]
    L3 --> L4["第 4 层 · 基础设施与审计（本章）\nmTLS 轮换 + KMS v2 静态加密 + kubelet Webhook + Audit 日志"]

    style L1 fill:#E8F4FD,stroke:#4A90D9
    style L2 fill:#E8F4FD,stroke:#4A90D9
    style L3 fill:#FFF3E0,stroke:#E08A3C
    style L4 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

### 13.6.2 CIS Kubernetes Benchmark 核心核查清单

**CIS（Center for Internet Security）Kubernetes Benchmark** 是业界公认的集群加固合规标准，运维团队通常使用开源扫描器 **`kube-bench`** 一键自动化核对数百项配置：

| 检查域 | 关键核查项（生产必须通过项） | 核查目标 |
|:---|:---|:---|
| **Control Plane 文件权限** | `/etc/kubernetes/manifests/*.yaml`、`admin.conf`、`scheduler.conf` 权限为 `600`（仅 root 可读写）；`/etc/kubernetes/pki/*.key` 为 `600` | 防止普通宿主机用户窃取核心凭据 |
| **`kube-apiserver`** | `--anonymous-auth=false`；`--authorization-mode=Node,RBAC`；禁用 `AlwaysAllow`；开启 `--encryption-provider-config`；开启审计日志与日志轮转 | 杜绝未认证入口、保障静态加密与留痕 |
| **`etcd`** | `--client-cert-auth=true`、`--peer-client-cert-auth=true`、`--auto-tls=false`、数据目录 `/var/lib/etcd` 权限 `700` 且属主 `etcd` | 强制双向 TLS，保护核心状态文件 |
| **`controller-manager` / `scheduler`** | `--bind-address=127.0.0.1`、`--use-service-account-credentials=true`、`--profiling=false` | 关闭不必要的外网监听与调试接口 |
| **Worker `kubelet`** | `anonymous.enabled: false`、`authorization.mode: Webhook`、`readOnlyPort: 0`、`protectKernelDefaults: true` | 防止 `10250`/`10255` 成为节点突破口 |
| **工作负载与策略** | 禁用默认 SA 自动挂 Token；敏感命名空间启用 PSA `baseline`/`restricted`（锁定 `v1.38`）及默认拒绝 `NetworkPolicy` | 收敛业务容器爆炸半径 |

### 13.6.3 真实生产排障微案例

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


#### 使用 `kube-bench` 自动化执行 CIS 核查

在生产集群中，通常以一次性 Job 或节点命令行方式运行开源工具 `kube-bench`（自动识别当前 Kubernetes 版本并映射对应 CIS Benchmark 章节）：

```bash
# 在控制面节点运行 CIS 检查（常见输出标记：[PASS] 合规、[FAIL] 高危待修、[WARN] 人工复核）
kube-bench run --targets=master,etcd,policies

# 仅筛选出不合规的 FAIL 项并显示官方修复建议（Remediations）
kube-bench run --targets=node --check 4.2.1,4.2.2
```

> **落地建议**：不要盲目追求一次性“100% 全绿 PASS”——部分 CIS 检查项（如极严格的文件属主或关闭某些调试选项）可能与云厂商托管组件冲突。正确做法是结合业务安全等级（等保三级 / SOC2）固化**团队豁免基线**，并在每次集群升级或节点扩容后纳入 CI/CD 定期巡检。

#### 常见集群安全与加密故障速查表

| 报错关键词 / 现象 | 高概率根因 | 第一时间定位与修复 |
|:---|:---|:---|
| `x509: certificate has expired or is not yet valid` | 组件证书或 `kubeconfig` 客户端证书已过 1 年有效期 | `kubeadm certs check-expiration`；逐台控制面 `renew all` 并更新 `~/.kube/config` |
| `x509: certificate signed by unknown authority` | 客户端信任了错误的 CA（如重装集群后复用旧 kubeconfig） | 核对 `~/.kube/config` 的 `certificate-authority-data` 与 `/etc/kubernetes/pki/ca.crt` |
| `x509: certificate is valid for ..., not ...` | 新增了 LB VIP / 域名，但 `apiserver.crt` 的 SAN 未包含 | `openssl x509 -noout -ext subjectAltName` 检查，补充 `certSANs` 后重签 |
| `unable to transform key "/registry/secrets/..."` | `EncryptionConfiguration` 删掉了 `identity: {}` 或丢失旧密钥 | 补回末尾 `- identity: {}`（切勿改现有密钥），用 `crictl` 重载 apiserver |
| 审计日志暴涨打爆控制面根分区 | 未设 `omitStages`、`--audit-log-maxage/maxsize` 或误对高频资源开 `RequestResponse` | 补齐 `omitStages: ["RequestReceived"]` 与轮转参数，将高频只读设为 `None` |
| `Secret` 明文意外出现在日志或 Git 历史中 | 对 `secrets` 开了 `RequestResponse` 审计，或将明文 YAML 提交代码库 | 审计立即降级为 `Metadata`；**轮换全部泄露凭据**并接入 External Secrets/Vault |

> ⚠️ **Secret 管理三大反模式（生产严禁）**
>
> 1. **把明文 Secret YAML 提交进 Git**：即使删掉最新提交，历史 commit 中依然留存（应结合 SOPS / Sealed Secrets / External Secrets Operator，见第 8 章）。
> 2. **执行 `kubectl apply` 写入含密码的对象**：`kubectl.kubernetes.io/last-applied-configuration` 注解会额外保存一份明文副本。
> 3. **在 `audit-policy.yaml` 中记录 `secrets` 请求体**：直接把密码同步进了集中式日志平台，彻底击穿静态加密防线。


---

## 13.7 实验演练指引

本章对应 [实验 09“认证与授权”](../manual/09-authentication-and-authorization.md) Lab 1 与 Lab 9：

- **Lab 1（查看证书目录）**：登录控制面节点逐一对照 `/etc/kubernetes/pki/` 下的三大 CA 与叶子证书，建立实物感知
- **Lab 9（集群安全加固综合）**：
    1. 执行 `kubeadm certs check-expiration` 查看证书有效期并演示续期；
    2. 动手配置 `EncryptionConfiguration`（`aescbc` + `identity: {}`），修改 `kube-apiserver` 清单启用加密；
    3. **进入 `etcd` 容器内运行 `etcdctl get`**，亲眼见证 `k8s:enc:aescbc:v1:key1:` 密文前缀；
    4. 核对 `/var/lib/kubelet/config.yaml` 的 `anonymous.enabled: false` 与 Webhook 模式。

> **教学建议**：实操 Lab 9 前务必先备份 `/etc/kubernetes/manifests/kube-apiserver.yaml` 到 `/tmp/`——修改静态 Pod 清单一旦写错缩进，`kubectl` 会瞬间失联，必须靠宿主机文件备份与 `crictl logs` 排障。

---

## 本章小结

- **证书信任链**：`/etc/kubernetes/pki/` 由主 CA、etcd CA、聚合代理 CA（默认 10 年）签发 1 年期叶子证书；`ca.key` 必须加密保管。`kubeadm certs check-expiration` 例行检查（< 90 天续期），`kubeadm certs renew all` 后务必同步刷新 `admin.conf` 等 kubeconfig 并重载控制面静态 Pod。
- **etcd 静态加密与 KMS v2**：base64 不是加密，`etcd` 默认明文存 Secret。教学用 `aescbc` + 末尾 `identity: {}` 兜底（验证看 `k8s:enc:aescbc:v1:key1:` 前缀）；**生产推荐 KMS v2 信封加密**（本地 DEK + 云端 HSM KEK），安全且支持零停机密钥轮换。
- **`kubelet` 安全**：关闭匿名（`anonymous.enabled: false`）与只读端口（`readOnlyPort: 0`），认证授权全走 Webhook 委托 `kube-apiserver`。
- **审计日志（天眼）**：区分 4 个 Stage（推荐 `omitStages: ["RequestReceived"]` 减半日志量）与 4 个 Level（**`secrets` 最高只记 `Metadata`，严禁记录正文！**）；配置轮转参数防打爆磁盘。
- **纵深防御与 CIS 合规**：用 `kube-bench` 周期性扫描 CIS Kubernetes Benchmark；将网络隔离（第 9 章）→ RBAC（第 11 章）→ 准入与容器加固（第 12 章）→ 加密与审计（本章）叠成完整的四层防御体系。

**衔接下一章**：证书续期、etcd 快照备份与集群升级都是集群的例行维护工作——第 14 章《集群日常管理与维护》将把本章机制串联为完整的生产运维流程（含 `v1.37 → v1.38` 无损升级走查与灾备恢复演练）。

## 思考题

1. 为什么说“证书过期 = 集群瘫痪”？`apiserver` 证书过期和 `kubelet` 证书过期，影响面分别是什么？

    > ✅ **查看参考答案**
    > Kubernetes 组件之间全部采用双向 TLS（mTLS）通信，证书默认有效期为 1 年，过期后对端校验直接失败（`x509: certificate has expired`）并断开连接（§13.2.2）。`apiserver` 证书过期会导致 `kubectl` 和所有控制面/节点组件集体失联，整个集群瘫痪；`kubelet` 证书过期只影响该台节点与控制面之间的通信（如状态上报、`logs`、`exec`），且现代 `kubeadm` 集群默认已开启 `kubelet` 证书自动轮换。


2. 静态加密只对新写入的数据生效，存量旧 Secret 怎么办？`identity: {}` 放在最前面会怎样？

    > ✅ **查看参考答案**
    > 必须在 `EncryptionConfiguration` 的 `providers` 列表**最末尾**保留 `- identity: {}` 作为兜底，用于正常读取存量未加密的明文 Secret；随后执行一次全量重写（`kubectl get secrets -A -o json | kubectl replace -f -`）即可把旧数据平滑转为密文（§13.3.2）。如果把 `identity: {}` 错放到了**最前面**，新写入的 Secret 将继续以明文落盘，静态加密彻底失效！


3. 拿到 `etcd` 备份文件能直接看到 Secret 密码吗？分别讨论“未配加密”“配了加密且密钥安全”“配了加密但密钥泄露”三种情况。

    > ✅ **查看参考答案**
    > ① **未配静态加密**：能直接看到全部明文密码（Secret 的 base64 只是格式编码，秒解码还原）；② **配了加密且密钥安全**：不能，备份文件里是带前缀（如 `k8s:enc:aescbc:v1:key1:` 或 `k8s:enc:kms:v2:...`）的密文，无密钥无法解开；③ **配了加密但密钥泄露**：同样可被解密。因此生产上密钥必须托管于外部 KMS/HSM，同时备份文件本身也必须按高度敏感数据加密异地存放（§13.3）。


4. `kubelet` 的 `anonymous.enabled` 改成 `true` 会有什么风险？Webhook 模式的意义是什么？

    > ✅ **查看参考答案**
    > `kubelet` 的 `10250` 端口暴露了执行命令（`exec`）、取日志（`logs`）、读指标等高危能力；如果开启匿名访问，任何网络可达的攻击者无需凭据即可直接控制节点上的所有容器，相当于节点彻底“裸奔”（§13.4）。Webhook 模式的意义是让 `kubelet` 把认证（`TokenReview`）与授权（`SubjectAccessReview`）全部委托给 `kube-apiserver`，确保节点与集群共用同一套统一身份和 RBAC 体系，避免权限割裂。


5. 在设计 `audit-policy.yaml` 时，为什么建议加 `omitStages: ["RequestReceived"]`？为什么 `secrets` 资源绝不能设为 `RequestResponse` 级别？

    > ✅ **查看参考答案**
    > 加入 `omitStages: ["RequestReceived"]` 后，系统跳过请求刚到达时的中间态记录，仅在请求结束（`ResponseComplete`）或异常崩溃（`Panic`）时记录一条含最终状态码的完整日志，可将审计日志体量直接减少近 50% 而不丢失取证关键信息。而 **`secrets` 绝不能设为 `Request` 或 `RequestResponse`**，因为那样会把 Secret 的明文/base64 密码原样写入审计日志文件及下游日志平台，导致二次泄露，彻底破坏静态加密的价值——`secrets` 最高只记 `Metadata` 级别（§13.5.2、§13.5.3）。


6. 证书续期（`kubeadm certs renew all`）后为什么 `kubeconfig`（如 `admin.conf`）可能需要重新生成？

    > ✅ **查看参考答案**
    > `kubeadm certs renew all` 会顺延 `/etc/kubernetes/pki/` 下的服务端/客户端证书以及控制面 kubeconfig 文件，但**不会自动更新用户已拷贝到 `~/.kube/config` 中的旧客户端证书副本**；在某些版本或特定文件缺失/过期场景下，还需执行 `kubeadm init phase kubeconfig admin` 重新生成并覆盖 `$HOME/.kube/config`，否则 `kubectl` 仍会拿着旧证书报过期错误（§13.2.3）。


7. 生产环境下，**KMS v2 信封加密**相比本地静态 `aescbc` 有哪些核心优势？DEK 和 KEK 各自扮演什么角色？

    > ✅ **查看参考答案**
    > 核心优势：① 主密钥不落在控制面节点本地磁盘上，攻破节点文件也拿不到根密钥；② 支持依靠 `key_id` 实现零停机无缝轮换密钥；③ 结合内存缓存兼顾高安全与低延迟（§13.3.3）。角色分工：**DEK（数据加密密钥）** 由 `kube-apiserver` 本地生成并缓存，负责真正加密 Secret 数据本体；**KEK（密钥加密密钥）** 永久驻留在外部 KMS/HSM 中永不出境，仅负责加密保护那把小小的 DEK。


> 🎯 **CKA 考点标注（域 1 架构与安全 · 25% & 域 5 排障 · 30%）**
>
> - **必考命令**：`kubeadm certs check-expiration`、`kubeadm certs renew all`、`kubeadm init phase kubeconfig admin`、`etcdctl snapshot save / restore`（第 14 章深化）、`crictl ps / logs`（apiserver 挂掉时绕过 kubectl 排障）
> - **必考机制**：三大 CA 信任链与过期影响、`EncryptionConfiguration`（`aescbc` / `kms` v2 / `identity: {}` 兜底）、`kubelet` 安全基线（禁匿名 + Webhook）、审计日志四阶段与四级别、CIS 基线核查
> - **高频场景题**：控制面证书即将过期执行全量续期、为集群启用 `etcd` 静态加密并进容器用 `etcdctl` 验证密文前缀、检查与加固 `kubelet` 配置
> - **排障联动（域 5）**：`x509: certificate has expired`（证书过期）、`x509: certificate signed by unknown authority`（CA 不匹配）、`unable to transform key`（静态加密漏 `identity: {}` 或密钥丢失）


---

# 第 14 章 集群日常管理与维护

> **版本基线**：Kubernetes v1.38（GA） ｜ **建议学时**：4 学时（理论 2h + 实验 2h） ｜ **前置章节**：第 6 章 · 第 13 章 ｜ **配套实验**：实验 12 集群维护与运维 ｜ **CKA 考核域**：域 1 架构与配置（25%）· 域 5 排障（30%）

> 前 13 章聚焦“集群怎么搭、应用怎么跑、安全怎么守”，本章转向“**集群怎么长期稳健地管**”——从“会敲单条命令”升级为“**掌握工程化运维流程**”。内容覆盖维护窗口、**`kubeadm` v1.37 → v1.38 升级路径与版本偏斜策略**、**etcd 快照备份与灾备恢复五步走查**、**控制面高可用拓扑对比（堆叠 etcd vs 外部 etcd）**、**Velero 应用级灾备**、**Cluster Autoscaler vs Karpenter 节点弹性选型**以及生产运维日历。课程统一基于 **Kubernetes v1.38**（CKA 当前考核 v1.37 → v1.38 过渡），底层证书与静态加密机制见第 13 章。

## 学习目标

学完本章，你应该能够：

1. 说出集群运维的四大对象（节点 / 控制面 / 数据 / 版本）与“先备份、先演练”工程铁律
2. 执行完整的节点维护窗口流程（`cordon` → `drain` → 维护 → `uncordon`），准确处理 `local storage` / PDB 阻塞 / 孤儿 Pod 等异常，并说明 PDB 在其中的保护边界
3. 完整走查 **`kubeadm` v1.37 → v1.38 升级路径**（控制面 → Worker 逐台 → Addons 核对），解释 Kubernetes **版本偏斜策略**（Version Skew Policy）与不能跳次要版本的底层原因
4. 设计 etcd 备份策略（频率 / 保留 / 异地 / 加密 / 演练闭环），并独立走查 `etcdctl snapshot save / status / restore` 灾备恢复五步流程，说清“恢复会丢失什么”
5. 对比**堆叠 etcd**（Stacked etcd）与**外部 etcd**（External etcd）两种控制面高可用拓扑，并解释 Raft 多数派为什么要求奇数节点（3 / 5 / 7）
6. 区分 etcd 快照与 **Velero** 应用级灾备的职责边界，依据 RTO / RPO 矩阵规划 L1–L4 灾备等级与固定运维日历
7. 对比 **Cluster Autoscaler vs Karpenter** 的扩缩容机制、适用场景与选型决策逻辑

---

## 14.1 运维思维：从“单条命令”到“受控流程”

前 13 章接触的 `drain`、证书续期、快照备份在生产中从来不是孤立动作，而是**可审计、可回滚、有前置检查与后置验证的变更流程**。日常集群运维围绕四个核心对象展开：

| 运维对象 | 例行动作 | 变更风险等级 | 关联章节 |
|:---|:---|:---|:---|
| **节点（Node）** | 维护窗口（`cordon` / `drain` / `uncordon`）、内核补丁、污点隔离、弹性扩缩 | 中（依赖多副本与 PDB） | 第 6 章、§14.2、§14.7 |
| **控制面（Control Plane）** | 证书续期、参数调优、控制面 HA 巡检、静态 Pod 变更 | 高（影响全集群管控面） | 第 13 章、§14.5 |
| **数据（Data）** | etcd 快照与异地归档、碎片整理、PV 快照、Velero 应用级灾备、恢复演练 | 极高（决定 RPO / RTO） | 第 10 章、§14.4、§14.5 |
| **版本（Version）** | `kubeadm` 小版本/次版本升级、Addons（CNI / CoreDNS / Gateway API）同步升级 | 高（涉及 API 废弃与数据面重启） | §14.3 |

> 💡 **核心认知：两条运维铁律**
>
> 1. **先备份，再动集群**：任何升级、迁移、内核变更或证书轮换前，必须先留一份刚校验通过的 etcd 快照。
> 2. **先演练，再上生产**：升级必须在 staging 环境走完一轮并核对弃用 API；备份必须周期性在隔离环境真正做一次 `restore` 验证。**流程的价值在于“出事时有确定的退路”。**


---

## 14.2 节点管理与维护窗口流程

### 14.2.1 维护窗口四步曲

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

典型执行示例（具体操作步骤见 [实验 12 Lab 3](../manual/12-cluster-maintenance.md)）：

```bash
# ① 隔离节点：仅阻止新 Pod 调度，存量 Pod 不受影响
kubectl cordon node2

# ② 排空节点：忽略 DaemonSet，确认可丢弃 emptyDir 后安全驱逐
kubectl drain node2 --ignore-daemonsets --delete-emptydir-data

# ③ 执行维护完成后，解除不可调度标记
kubectl uncordon node2
```

> 注意：`kubectl drain` 内部会先自动给节点打上 `cordon`（`SchedulingDisabled`）再逐个调用 **Eviction API**（而非直接 `delete`），这样才能触发 PDB 校验。运维规范仍建议显式先 `cordon`、核对节点状态后再 `drain`，以便在复杂变更前留出观察窗口。

### 14.2.2 Drain 常见卡住场景与安全开关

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


### 14.2.3 PDB 与运维保护边界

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


### 14.2.4 污点隔离：节点级快速止损

结合第 6 章的污点机制，运维中常用三类节点污点：

- **故障应急隔离**：发现节点磁盘 IO 抖动或内核告警时，打上 `node-issue=true:NoExecute` 立即驱逐不带容忍的业务 Pod（快速止损），随后从容排查。
- **专用节点池**：GPU、高内存、本地 NVMe 等昂贵节点打上 `dedicated=gpu:NoSchedule`，仅让携带对应 `tolerations` 与 `nodeAffinity` 的负载落入。
- **灰度验证节点**：新购入或刚升级 OS / containerd 的节点先打上 `canary=true:NoSchedule`，只放灰度应用验证稳定性，确认无误后再移除污点全面投产。

---

## 14.3 集群升级：`kubeadm` v1.37 → v1.38 完整路径 ⭐

### 14.3.1 版本偏斜策略（Version Skew Policy）：为什么不能跳版本

Kubernetes 对集群各组件之间的版本差有严格上限，称为**版本偏斜策略**（假设 `kube-apiserver` 当前处于次要版本 `v1.38`）：

| 组件 | 相对 `kube-apiserver`（`v1.38`）允许的版本范围 | 核心约束说明 |
|:---|:---|:---|
| **`kube-apiserver`（HA 多控制面）** | `v1.37` ~ `v1.38`（最多差 1 个次版本） | 升级控制面期间允许短暂共存 1 个次版本差 |
| **`kube-controller-manager` / `kube-scheduler`** | `v1.37` ~ `v1.38`（**不得高于 apiserver**） | 必须与 apiserver 同版本或落后至多 1 个次版本 |
| **`kubelet`** | `v1.35` ~ `v1.38`（**不得高于 apiserver**，最多落后 3 个次版本） | 官方自 v1.28 起放宽至 `-3`，确保大规模节点池可平滑分批升级 |
| **`kube-proxy`** | `v1.35` ~ `v1.38`（最多与 apiserver 差 3 个次版本，与 kubelet 同理） | 仍建议与节点 `kubelet` 保持版本对齐 |
| **`kubectl`** | `v1.37` ~ `v1.39`（`±1` 个次版本） | 客户端工具可在 apiserver 的前 1 / 后 1 个次版本内使用 |

> **为什么 `kubeadm` 禁止跳次要版本升级？** 因为 API 转换（Storage Version Migration）、弃用/移除的 API 字段、以及组件间协议兼容性均只保证跨 **1 个次要版本**（`v1.36 → v1.37 → v1.38`）平滑演进。强行从 `v1.36` 直跳 `v1.38` 会跳过中间版本的配置迁移逻辑，极易导致静态 Pod 启动失败或存量资源序列化异常。

### 14.3.2 升级前检查清单（先做四件事）

在动手升级 `v1.37 → v1.38` 前，必须完成以下检查：

1. **留存 etcd 快照**：刚生成的快照文件已完成 `snapshot status` 校验并拷贝至集群外目录（§14.4）。
2. **排查已移除 / 弃用 API**：升级前阅读 Kubernetes v1.38 Release Notes 中的 *Urgent Upgrade Notes* 与 *Deprecations and Removals*，可使用 `kubent`（kube-no-trouble）或 `pluto` 扫描集群中是否仍在使用将被移除的 API 版本。
3. **核对运行时与 Addons 兼容矩阵**：确认 `containerd`（本课程对齐 `2.2.x` + `cgroup v2`）、CNI（`Calico v3.32+`）、`CoreDNS`、网关控制器（`Envoy Gateway`）与 `v1.38` 兼容。
4. **验证节点与工作负载健康**：确认 `kubectl get nodes` 全为 `Ready`、`kubectl get pdb -A` 无异常死锁，且所有控制面证书剩余有效期充足。

### 14.3.3 `kubeadm` v1.37 → v1.38 升级全流程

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

核心命令脉络如下（完整实操与 Debian/Ubuntu 包锁 `apt-mark unhold/hold` 步骤见 [实验 12 Lab 2](../manual/12-cluster-maintenance.md)）：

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

### 14.3.4 升级中的三层业务保障

升级 Worker 节点期间，业务持续可用依赖三层机制叠加：

```text
Worker 升级时的三层保障链：
  ① 多副本 + 反亲和 / 拓扑分布（第 5/6 章） → 其他节点有可用副本承接流量
  ② PDB 驱逐约束（第 6 章 / §14.2.3）       → 限制同时下线副本数，防止雪崩
  ③ 优雅终止（第 4 章）                     → 摘流量 → preStop → SIGTERM，在途请求零丢失
```

### 14.3.5 Addons 升级管理（最容易遗漏的环节）

`kubeadm upgrade` 只负责核心控制面、`CoreDNS`、`kube-proxy` 与 `kubelet` 配置，**不会自动升级第三方 Addons**：

| Addon 组件 | 升级方式与核对要点 | 风险提示 |
|:---|:---|:---|
| **CNI（Calico v3.32+）** | 查阅 Calico 与 K8s v1.38 官方兼容矩阵，按 Operator / Manifest 滚动升级 | 高风险操作：升级期间可能短暂影响新建 Pod IP 分配或策略下发，须选低峰期 |
| **CoreDNS** | `kubeadm upgrade plan` 会提示目标 CoreDNS 版本，升级后确认 `kube-system` 中副本 `Ready` 且 DNS 解析正常 | 若曾自定义过 Corefile，务必先备份 ConfigMap 防止参数冲突 |
| **七层网关（Envoy Gateway）** | 按 Gateway API CRD 版本与 Envoy Gateway 发行说明先升 CRD、再升控制器（注：原 `ingress-nginx` 已于 2026-03 归档退役，存量集群应规划迁移） | 跨次版本先用测试 `HTTPRoute` 验证路由与 TLS |
| **metrics-server / CSI / 监控栈** | 随各自 Helm Chart / Manifest 版本升级，确认 API 弃用告警清零 | 避免监控栈失联导致升级后“盲飞” |

### 14.3.6 升级失败与回滚预案

- **预检查失败或中途暂停**：先看 `kubeadm upgrade plan` 和 `journalctl -u kubelet -n 100` 的具体报错（常见于镜像拉取失败、包版本未锁定或旧配置字段不兼容）。**修复原因后可直接重跑 `kubeadm upgrade apply`，该命令设计为幂等**。
- **单个 Worker 异常**：单独隔离修复该节点（必要时重装 kubelet 或重建节点重新 `join`），**不要为了 1 台 Worker 回滚整个集群**。
- **控制面灾难性升级失败**：`kubeadm` **不支持直接 `downgrade` 降级命令**；唯一可靠的整体回滚路径是利用升级前留存的 etcd 快照恢复集群状态（§14.4），并将控制面组件静态 Pod 与二进制回退到原版本。

> 🎯 **CKA 考点：升级题常见失分点**
>
> - 忘记先 `kubectl drain` 就直接升 Worker 的 `kubelet`（或升完忘记 `kubectl uncordon`）；
> - 在**其余控制面节点**或 **Worker 节点**误敲 `kubeadm upgrade apply`（除首个控制面外，其余节点一律敲 **`kubeadm upgrade node`**）；
> - 升级完 `kubelet` 包忘记执行 `systemctl daemon-reload && systemctl restart kubelet`；
> - 忘记用 `kubectl get nodes` 检查节点重新回到 `Ready` 且 `VERSION` 已变为目标版本。


---

## 14.4 etcd 快照备份与灾备恢复完整走查 ⭐

第 13 章讲透了 etcd 的静态加密与 TLS 认证，本节从运维与灾备角度把“**怎么备份、怎么恢复、怎么验证**”走查到底。

### 14.4.1 备份策略四要素

| 决策维度 | 生产建议 | 设计依据 |
|:---|:---|:---|
| **频率** | 每小时~每日定时快照 + **每次重大变更（升级/迁移/大批量改动）前**手动快照 | 控制 RPO（允许丢失的最大时间窗口） |
| **保留** | 本地滚动保留最近 7 天 + 对象存储保留 30 天 / 月度归档 | 防磁盘打满，同时应对“潜伏数日才发现的误删/脏变更” |
| **存放位置** | **异地独立存储**（独立于集群的 S3/OSS/MinIO 对象存储或灾备主机） | 防止控制面主机磁盘损坏或整个可用区故障导致快照陪葬 |
| **安全加密** | 快照文件启用 KMS / AES 加密并收紧访问权限 | 若集群未启用 etcd 静态加密，快照中将包含所有明文 Secret（base64 只是编码） |

### 14.4.2 快照备份、校验与恢复五步走查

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

关键命令速查（`etcdctl` 需显式携带 TLS 三件套，路径可在 `/etc/kubernetes/manifests/etcd.yaml` 中直接核对；完整实操见 [实验 12 Lab 1](../manual/12-cluster-maintenance.md)）：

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

### 14.4.3 “恢复会丢失什么”与验证闭环

**恢复的本质是“时间倒流到快照时刻”**：快照之后创建/修改的 Deployment、ConfigMap、Secret、PVC 元数据等**全部会丢失**。此外，**etcd 只存集群元数据，不存 PV 中的业务文件或数据库行数据**。

- 因此，恢复前必须权衡：**丢几分钟~几小时的集群配置变更** vs **整个集群控制面不可用**；同时应确认是否有配合的 PV 快照/Velero 备份来对齐应用数据。
- **验证闭环三件套**：`snapshot save`（生成）→ `snapshot status`（校验）→ **定期在隔离环境 `restore` 演练**（验证真正可用）。

> 💡 **核心认知：没有验证过的备份 = 没有备份**
> 每年都有团队在事故发生后才发现 cron 定时备份脚本早已因证书过期静默失败，或者导出的快照文件为 0 字节。**不仅要对备份任务本身配置 Prometheus 告警（如距离上次成功备份 > 24h 告警），更要每季度/每半年真刀真枪演练一次恢复。**


---

## 14.5 控制面高可用与灾备架构（HA / DR）

### 14.5.1 堆叠 etcd vs 外部 etcd 拓扑对比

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

### 14.5.2 etcd Raft 共识：为什么必须是奇数节点

etcd 底层使用 **Raft 共识算法**：每次写操作必须获得集群中**多数派**（超过一半，即 `floor(N/2) + 1`）节点持久化确认后才算提交。因此 `N` 节点集群最多只能容忍 `(N - 1) / 2` 台节点同时故障（向下取整）：

| etcd 节点数 `N` | 多数派要求（Quorum） | 可容忍故障节点数 | 工程评估 |
|:---:|:---:|:---:|:---|
| **1 节点** | 1 | **0** | 仅适合单机实验/教学 |
| **3 节点** | 2 | **1** | **生产默认甜点值** |
| **4 节点** | 3 | **1**（挂 2 台即失 majority） | **最差选择**：花 4 台成本，容错数与 3 节点完全一样，且写确认还更慢 |
| **5 节点** | 3 | **2** | 超大规模/跨 3–5 故障域核心集群 |
| **7 节点** | 4 | **3** | 极端高可用场景（写延迟增大，通常不推荐超过 5） |

> 记住这个结论：**4 节点 etcd 不会比 3 节点更可靠**。因为 3 节点容忍 1 台挂、4 节点同样只容忍 1 台挂（剩 2 台不构成超过一半），多加那 1 台不仅白花钱，还增加 Raft 日志复制开销。

### 14.5.3 灾备等级（RTO / RPO）与故障域设计

**故障域**（Failure Domain）从小到大分为：容器 → Pod → 节点 → 机架 → 可用区（AZ）→ 区域（Region）。高可用设计的基本原则是：**任何一个单一故障域失效，都不应导致核心业务完全不可用**（控制面跨 2–3 个 AZ，核心业务 Pod 配合第 6 章 `topologySpreadConstraints` 跨 AZ 打散）。

| 灾备等级 | RTO（恢复时间目标） | RPO（数据丢失目标） | 典型实现方案 |
|:---|:---:|:---:|:---|
| **L1 基础级** | `< 4h` | `< 24h` | 每日 etcd 快照 + 异地对象存储归档（§14.4） |
| **L2 标准级** | `< 1h` | `< 1h` | 高频 etcd 快照 + CSI `VolumeSnapshot`（第 10 章）+ **Velero** 应用级灾备 |
| **L3 高级** | `< 15min` | `≈ 0` | 多集群主备架构 + 数据库主从/异步复制 + 全局 DNS / GSLB 切换 |
| **L4 同城双活** | `≈ 0` | `0` | 跨 AZ 多活集群 + 多活存储/数据库 + 实时流量调度 |

### 14.5.4 Velero 应用级灾备（补齐 etcd 快照盲区）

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

## 14.6 生产运维日历（SRE 例行动作）

把“该做的事”固定为制度化的运维日历，是避免故障累积的关键（与第 16 章 SRE 规范联动）：

| 周期 | 运维巡检 / 执行项 | 达标标准与关联工具 |
|:---:|:---|:---|
| **每日** | 告警收敛巡检、CrashLoop / Pending 异常 Pod 扫描、备份任务成功状态核对 | Prometheus / Alertmanager + 自动化巡检，确认无静默失败的备份 |
| **每周** | 节点 CPU/内存利用率与 `requests` 水位复盘、磁盘/inode 与容器镜像垃圾清理趋势 | `kubectl top` + Grafana 容量大盘；防止触发 `DiskPressure` 驱逐 |
| **每月** | **控制面证书有效期检查**、etcd DB 大小监控与必要时的碎片整理（defrag） | 剩余 `< 90 天` 启动续期（`kubeadm certs check-expiration`，见第 13 章与实验 12 Lab 4）；etcd DB 默认配额 2 GiB，接近上限及时告警清理历史 revision |
| **每季度** | 容器镜像漏洞扫描、RBAC 权限审计、弃用 API 清单扫描 | Trivy + `kubectl auth can-i` + `kubent` / `pluto` |
| **每半年** | **灾备恢复演练**（etcd 快照恢复 + Velero 跨命名空间/跨集群恢复） | 记录真实耗时，验证 RTO / RPO 满足业务承诺 |
| **按需（半年~1 年）** | Kubernetes 次版本升级（`v1.37 → v1.38`，绝不跳版本）+ Addons 同步 | 必须先走完 staging 集群验证，再进入生产分批维护窗口 |

> ℹ️ **排障关联：etcd 数据库写满告警（`mvcc: database space exceeded`）**
> etcd 是 MVCC 键值库，每一次对象变更都会留下历史版本；默认空间上限通常为 `2 GiB`。若集群内存在频繁更新的大对象或死循环控制器，etcd 空间耗尽后会**进入只读告警状态（NOSPACE alarm）**，全集群无法创建/修改任何资源！标准恢复思路是：定位并止住高频写入源 → 执行 `compact`（压缩旧 revision）→ 逐节点执行 `defrag`（整理磁盘碎片释放空间）→ `alarm disarm` 解除只读锁。


---

## 14.7 节点弹性与资源治理（运维视角）

### 14.7.1 节点自动扩缩：Cluster Autoscaler vs Karpenter

第 7 章讲解了 **Pod 级**扩缩容（HPA / VPA / In-Place Vertical Scaling）；当集群所有节点都塞满、新 Pod 因 `Insufficient cpu/memory` 卡在 `Pending` 时，就需要**节点级**自动扩缩器按需拉起或回收云主机节点。目前主流方案有 **Cluster Autoscaler（CA）** 与 **Karpenter**：

| 对比维度 | Cluster Autoscaler（CA） | Karpenter |
|:---|:---|:---|
| **底层调度抽象** | 绑定云厂商预定义的**节点组（NodeGroup / ASG / MIG）** | **无节点组（Group-less）**：直接监听 Pending Pod 需求，按需实时挑选最优机型 |
| **机型与 Spot 混部灵活性** | 较低：通常需为不同 CPU/内存/GPU/架构维护多个独立节点组 | 极高：通过 `NodePool` + `EC2NodeClass` 等声明约束，自动匹配最便宜且刚好的实例规格（含 Spot/按量混部） |
| **扩容速度** | 较慢（需经过云厂商 ASG 扩组 → 节点注册链路，常需 2–4 分钟） | 快（直调云实例 API，通常 40–60 秒拉起并就绪，适合突发大流量与 AI 批处理） |
| **缩容与碎片整合** | 支持空闲节点回收与简单缩容 | 内置 **Consolidation（碎片整合）**：自动将低利用率节点上的 Pod 迁移合并，或把大机型原地替换为更便宜的小机型，显著降本 |
| **多云与自建支持** | 成熟覆盖 AWS / GCP / Azure / 阿里云 / 华为云等几乎所有云平台 | 原生源自 AWS EKS，已逐步拓展支持 Azure AKS / OCI 等多云生态 |

> **决策逻辑**：**多云通用托管集群或对节点规格高度规整的场景，选 Cluster Autoscaler**（心智简单、生态覆盖最全）；**AWS / 大规模弹性波动 / 重度依赖 Spot 降本或 GPU 异构混部的集群，优先评估 Karpenter**（扩容更快、碎片整合省钱显著）。自建裸机集群则依赖提前预留物理冗余 + 完善的维护窗口管理。

### 14.7.2 命名空间配额巡检与僵尸对象清理

运维日常资源治理同样依赖例行动作（机制详见第 7 章）：

- **配额水位巡检**：定期检查 `kubectl get resourcequota -A`，提前识别 `used` 接近 `hard` 上限的业务命名空间，避免发版时突然撞到 `exceeded quota`。
- **历史垃圾清理**：定期检查并清理已完成或失败残留的 Pod（尤其是未配置 `successfulJobsHistoryLimit` / `failedJobsHistoryLimit` / `ttlSecondsAfterFinished` 的 Job 与 CronJob），防止 etcd 对象膨胀。
- **成本与容量分账**：按命名空间聚合 `requests` 与实际用量（`kubectl top` + Prometheus 趋势），识别长期“申请 4 核只用 0.1 核”的资源浪费团队，推动合理收紧配额或开启 VPA / 原地垂直扩缩。

---

## 14.8 实验演练指引

本章配套 [实验 12“集群维护与运维”](../manual/12-cluster-maintenance.md)（共 4 个 Lab）：

- **Lab 1 etcd 备份与恢复（必做）**：完整实操 `snapshot save` / `status` / `restore` 五步流程与恢复后验证（§14.4）
- **Lab 2 `kubeadm` 集群升级（必做）**：先升 `kubeadm` → 控制面 `upgrade apply` → Worker 逐台 `drain` / `upgrade node` / `uncordon`（§14.3）
- **Lab 3 节点维护综合演练（必做）**：完整执行 `cordon` → `drain` → 维护 → `uncordon`，验证 PDB 保护效果（§14.2）
- **Lab 4 证书续期演练（可选·进阶）**：`kubeadm certs check-expiration` 体检、`renew all` 续期、重启控制面静态容器加载新证书与更新 `admin.conf`（§14.6）

> 教学建议：Lab 1–3 直接对应 CKA 高频实操题（备份恢复、集群升级、节点排空），务必亲手敲通一遍并养成先校验、先备份的习惯。

---

## 本章小结

- **运维 = 受控流程**：牢记“先备份再动集群、先演练再上生产”两条铁律，把维护、升级、备份与治理固定进制度化流程。
- **节点维护**：`cordon`（挡新）→ `drain`（Eviction 排空，PDB 保护 + 优雅终止）→ 维护 → `uncordon`；理解 `--ignore-daemonsets`、`--delete-emptydir-data`、`--force` 与 `--disable-eviction` 的精确语义，避免误操作。
- **集群升级（`v1.37 → v1.38`）**：严格遵守“升级前备份 → `kubeadm` 先升 → 首控制面 `apply` → 其余控制面/Worker `upgrade node` → Addons 同步核对”顺序；严守版本偏斜策略，**绝不跳次要版本升级**。
- **etcd 灾备与 HA**：落实“备份 + `status` 校验 + 定期 `restore` 演练”三件套；掌握**堆叠 etcd vs 外部 etcd** 拓扑选型与 Raft 奇数节点原理（`3 / 5 / 7`，容错 `(N-1)/2`）；**etcd 保集群状态，Velero 保业务应用**。
- **弹性与治理**：结合 Cluster Autoscaler / Karpenter 选型、运维日历与配额巡检，形成长期稳健运营闭环。

**衔接下一章**：第 15 章进入可观测性体系（指标、日志、事件与分布式追踪）——集群运行得好不好、资源水位够不够、变更有没有引发异常，全靠数据说话；第 16 章将汇总为完整的分层排障与 SRE 可靠性工程。

## 思考题

1. 为什么维护节点要“先 `cordon` 再 `drain`”而不是直接 `drain`？遇到 `cannot delete Pods with local storage` 和 PDB 拦截分别应如何处理？

    > ✅ **查看参考答案**
    > `cordon` 先“挡新”（打上 `SchedulingDisabled`，阻止新 Pod 调度进来且不影响存量业务），`drain` 再“排空”（通过 Eviction API 逐个优雅迁移存量 Pod）。分开执行能避免排空期间新 Pod 不断调度上来导致震荡，并给运维留出观察窗口（§14.2.1）。遇到 `cannot delete Pods with local storage`，须先确认该 Pod 的 `emptyDir` 数据属于临时可重建数据，再加 `--delete-emptydir-data`；遇到 PDB 拦截（`ALLOWED DISRUPTIONS = 0`），应优先排查原因（等新副本 `Ready` 或检查是否单副本误配了 `minAvailable: 1`），不要随意使用 `--disable-eviction` 绕开保护（§14.2.2–14.2.3）。


2. 升级 Worker 节点时为什么要逐台（或小批次）而不是全部一起升？

    > ✅ **查看参考答案**
    > 逐台升级保证任何时刻集群只损失 1 台节点的计算容量，业务无感迁移（§14.3.3）。每台按 `drain` → 升级 `kubeadm/kubelet/kubectl` → `kubeadm upgrade node` → 重启 `kubelet` → `uncordon` 执行，叠加多副本、PDB 驱逐保护与优雅终止三层保障；若全部同时升级，将瞬间丢失全部 Worker 容量，导致业务全量中断。


3. 为什么 `kubeadm` 不能跨次要版本升级？从 `v1.36` 升到 `v1.38` 应该怎么规划？

    > ✅ **查看参考答案**
    > 因为 Kubernetes 版本偏斜策略限制控制面与节点间、以及控制面组件之间的兼容性窗口，API 存储版本迁移和弃用字段处理只保证跨 1 个次要版本平滑过渡（§14.3.1）。从 `v1.36` 升到 `v1.38` 必须分两步走：`v1.36 → v1.37 → v1.38`，每次升级前备份 etcd、执行 `kubeadm upgrade plan` 并核对 Addons 与弃用 API 清单。


4. etcd 快照恢复后，“丢失”的是什么？为什么说“etcd 快照保集群底座，Velero 保业务应用”？

    > ✅ **查看参考答案**
    > 恢复意味着把集群状态回滚到快照时刻，**丢失的是快照之后的所有集群对象变更**（如新建/修改的 Pod、ConfigMap、Secret 等）（§14.4.3）。升级失败回滚时可以接受，因为“丢几分钟配置变更”远优于“集群控制面瘫痪”。etcd 只保存集群元数据，不保存 PV 里的业务数据，也无法单独无损回滚某一个命名空间；**Velero** 同时备份资源对象与 PV 数据，支持按命名空间精细恢复与跨集群迁移（§14.5.4）。


5. 4 节点 etcd 比 3 节点更可靠吗？为什么？

    > ✅ **查看参考答案**
    > **不是**，4 节点与 3 节点容错能力完全相同，反而多花成本并增加 Raft 写延迟（§14.5.2）。etcd 的 Raft 共识要求写操作获得多数派确认（超过一半）：3 节点允许挂 1 台（剩 2/3 仍为多数派）；4 节点挂 2 台后仅剩 2/4，不再构成多数派，集群变为只读/不可用。`N` 节点可容忍 `(N-1)/2` 台故障（向下取整），因此生产只选 3 / 5 / 7 奇数节点。


6. “没有验证过的备份 = 没有备份”——怎么才算真正“验证过”？

    > ✅ **查看参考答案**
    > 必须形成“**生成 + 校验 + 演练**”闭环（§14.4.3）：① `snapshot save` 定时生成并异地加密存储（同时监控备份任务成功指标）；② `snapshot status` 校验快照完整性（Hash / Revision / Total Keys / Size）；③ 定期在隔离环境实际执行一次 `snapshot restore` 演练（对应实验 12 Lab 1 五步走查），确认 RTO / RPO 真实达标。


7. Cluster Autoscaler 与 Karpenter 在扩缩容机制上最核心的区别是什么？分别适合什么场景？

    > ✅ **查看参考答案**
    > Cluster Autoscaler 绑定云厂商预定义的**节点组**（ASG/MIG）进行扩缩，多云兼容性最成熟，适合节点规格规整的通用托管集群；Karpenter 采用**无节点组**（Group-less）设计，直接根据 Pending Pod 需求实时挑选最优机型与 Spot 实例，扩容更快且内置碎片整合（Consolidation）降本能力，适合流量剧烈波动、重度使用 Spot 或异构 GPU 混部的集群（§14.7.1）。


> 🎯 **CKA 考点标注（域 1 架构与配置 25% · 域 5 排障 30%）**
>
> - **必考命令**：`etcdctl snapshot save / status / restore`、`kubeadm upgrade plan / apply / node`、`kubectl cordon / drain / uncordon`、`kubectl get pdb -A`
> - **必考流程**：etcd 备份恢复五步（CKA 极高频实操题）、`kubeadm` 控制面与 Worker 升级顺序（**记住只有首控制面用 `apply`，其余一律用 `node`**）、节点维护窗口四步曲
> - **必考概念**：版本偏斜策略（`±1` 次版本升级禁止跳级）、堆叠 vs 外部 etcd、Raft 奇数节点与 `--control-plane-endpoint`
> - **排障关联（域 5）**：`drain` 卡在 `local storage` / PDB / 裸 Pod、`kubelet` 升级后未重启导致节点版本不更新或 `NotReady`、升级后 Addons（CNI / CoreDNS）不兼容


---

# 第 15 章 可观测性：监控、日志、追踪与事件

> **版本基线**：Kubernetes v1.38 · OTel / Prometheus / Loki ｜ **建议学时**：4 学时（理论 2h + 实验 2h） ｜ **前置章节**：第 7 章 · 第 14 章 ｜ **配套实验**：实验 05 · 实验 14（进阶） ｜ **CKA 考核域**：域 5 故障排查（30%）数据底座

> 可观测性（Observability）回答一个核心问题：“**系统内部正在发生什么，我们能否只靠外部输出信号推断出未知故障的根因？**”本章将 Kubernetes 的四大信号体系化——**指标（Metrics）+ 日志（Logs）+ 追踪（Traces）+ 事件（Events）**，厘清 `metrics-server` 与 Prometheus 的边界，引入 **OpenTelemetry + Prometheus + Loki / Tempo + Grafana** 现代云原生可观测性落地栈，并给出 **RED / USE 黄金指标与告警收敛**生产设计指南。这些信号是第 16 章排障方法论的直接证据来源。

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

## 15.1 可观测性全景：四大信号如何协同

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

## 15.2 指标（Metrics）：从实时快照到 Prometheus 体系

### 15.2.1 `metrics-server` vs Prometheus 边界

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

### 15.2.2 Prometheus 最小架构与 `kube-prometheus-stack`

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

在生产中通常通过 Helm 一键部署 **`kube-prometheus-stack`**（集成 Prometheus Operator、Alertmanager、Grafana、`node-exporter`、`kube-state-metrics` 与全套开箱即用大盘），参见 [实验 14 Lab 1](../manual/14-observability-optional.md)。

### 15.2.3 PromQL 极简实战与 `ServiceMonitor`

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

## 15.3 日志（Logs）：架构、采集模式与现代日志栈

### 15.3.1 `kubectl logs` 的边界与核心排障参数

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

### 15.3.2 Kubernetes 日志铁律：`stdout/stderr` 是唯一标准

Kubernetes 约定：**容器直接把日志输出到 `stdout` / `stderr`**（推荐结构化 JSON 格式），无需应用自行管理本地日志文件轮转：

```text
容器进程写 stdout / stderr
  → containerd（容器运行时）捕获并按配置大小/份数自动轮转
  → 落盘宿主机目录 /var/log/containers/<pod>_<ns>_<container>-<cid>.log
  → kubelet 对外提供 kubectl logs 读取接口；日志采集 DaemonSet 统一尾随读取
```

> **核心原则**：“**打日志 = 打 `stdout/stderr`**”。把日志写进容器内普通文件（或 `emptyDir`）会导致无法被 `kubectl logs` 直接查看，且容易写满节点磁盘触发 `DiskPressure` 驱逐。

### 15.3.3 两种集中采集模式对比

| 维度 | DaemonSet 模式（节点级 · 主流默认） | Sidecar 模式（Pod 级 · 特殊场景） |
|:---|:---|:---|
| **架构形态** | 每节点运行 1 个采集器（OTel Collector / Grafana Alloy / Vector / Fluent Bit），读取 `/var/log/containers/` | 每个业务 Pod 内多挂载 1 个辅助容器（或原生 Sidecar），共享 `emptyDir` 读取业务文件日志 |
| **应用侵入性** | **零侵入**：业务只需写 `stdout/stderr`，运维统一纳管全集群 | 需修改每个工作负载 YAML 注入 Sidecar |
| **资源开销** | 低（按节点数线性增长，与 Pod 密度解耦） | 高（随 Pod 数量翻倍，且多容器管理复杂） |
| **典型适用场景** | **95% 现代云原生应用默认首选** | 无法改造代码、强制把多种日志分别写入独立本地文件的遗留应用 |

> **决策逻辑**：**默认一律采用 DaemonSet 节点级采集模式**；仅当遗留应用确实无法改输出到 `stdout` 时，才使用原生 Sidecar（`initContainers[].restartPolicy: Always`，见第 4 章）做日志流式转发或格式转换。

### 15.3.4 生产日志实践与 Loki vs Elasticsearch 选型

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

## 15.4 事件（Events）与审计日志（Audit Logs）

### 15.4.1 事件（Events）：对象状态变化的短期流水账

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


### 15.4.2 审计日志（Audit Logs）：API Server 请求全记录

**审计日志**回答的不是“Pod 发生了什么”，而是**安全与合规层面的“谁在什么时间对 API Server 做了什么操作、结果如何”**（四阶段与策略详见第 13 章）：

- **记录示例**：用户 `alice@corp.com` 在 `2026-12-28T03:14:22Z` 对 `prod` 命名空间的 `secrets/db-cred` 执行 `DELETE`，返回 HTTP `200 OK`，源 IP 为 `10.0.12.8`。
- **开启方式**：默认关闭，需通过 API Server 启动参数 `--audit-policy-file` 与 `--audit-log-path` 配置（生产建议同时导出到安全审计平台防篡改）。
- **一句话区分**：**Event 是“资源对象状态变化的流水账（排障看）”；Audit 是“所有访问 API Server 请求的黑白名单账本（安全合规取证看）”。**

---

## 15.5 现代云原生可观测性落地栈：OTel + Prometheus + Loki/Tempo + Grafana ⭐

### 15.5.1 为什么 OpenTelemetry（OTel）成为统一事实标准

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

### 15.5.2 OTel Collector 最小管道配置与 LGTM 关联闭环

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

## 15.6 生产设计指南：RED / USE 黄金指标与告警收敛

### 15.6.1 面向不同对象的黄金指标方法论

监控最忌“把所有指标全堆到大盘上”。生产设计应遵循两套业界经典模型，按层级拆解：

| 方法论 | 适用层级 | 核心指标定义 | Kubernetes 典型映射 |
|:---|:---|:---|:---|
| **RED**（面向服务/请求） | 微服务、Gateway、API、前端 | **R**ate（请求速率/QPS）、**E**rrors（错误率）、**D**uration（延迟分布 P50/P95/P99） | `http_requests_total`、`http_request_duration_seconds_bucket`、Envoy Gateway 指标 |
| **USE**（面向资源/节点） | Node、CPU、内存、磁盘、网络、etcd | **U**tilization（利用率）、**S**aturation（饱和度/排队）、**E**rrors（硬件/系统错误） | CPU Throttling、磁盘 IO wait、内存 Working Set / Limit、网络丢包、etcd fsync 延迟 |

> **一句话记忆**：**对外看业务体验用 RED（客户感受到什么），对内看基础设施用 USE（机器是不是快撑爆了）**。

### 15.6.2 告警分级与防疲劳收敛设计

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

## 15.7 排障入口：四信号实战联动走查

以线上典型故障“**订单接口报 502 / 延迟暴增**”为例，提前预览第 16 章的证据链思维：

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

## 15.8 实验演练指引

本章配套两组实验：

- **基础必做**：
    - [实验 05“资源管理与监控”](../manual/05-performance-and-monitoring.md) Lab 1–2：安装 `metrics-server` 并验证 `kubectl top` 与 HPA 指标闭环（§15.2.1）
    - [实验 10“故障排查”](../manual/10-troubleshooting.md) Lab 1：排查三板斧（`describe` 事件 / `logs --previous` / `events`）标准动作（§15.7）
- **可选·进阶**：
    - [实验 14“生产可观测性（可选·进阶）”](../manual/14-observability-optional.md)（3 个 Lab）：部署 `kube-prometheus-stack`（Prometheus + Grafana）→ 编写 `ServiceMonitor` 与执行 PromQL → 部署 DaemonSet 模式日志收集（§15.2.2–15.3.3）

---

## 本章小结

- **四大信号全景**：Metrics（趋势与告警）、Logs（应用报错细节）、Traces（微服务跨链路耗时）、Events（对象状态变更流水账）通过 `traceID` 与 Kubernetes 元数据标签形成互通证据网。
- **`metrics-server` vs Prometheus**：前者提供无历史的实时快照（服务 `kubectl top` 与 HPA），后者是生产监控中枢（时序历史、PromQL、Alertmanager 告警与 Grafana 大盘），生产中双轨并行。
- **日志铁律**：应用日志统一写 `stdout/stderr`（由运行时落盘 `/var/log/containers/`）；崩溃排查必用 `kubectl logs <pod> --previous`；集中采集默认选 **DaemonSet 模式**，存储端现代云原生优选低成本 **Loki**。
- **现代落地栈**：**OpenTelemetry Collector** 统一收口 OTLP 三信号与 `k8sattributes`，后端衔接 **Prometheus + Loki + Tempo + Grafana**（LGTM），实现无厂商绑定与一键关联下钻。
- **事件 vs 审计**：Event 是临时（约 1 小时 TTL）的对象状态流水账，Audit 是安全合规级 API Server 请求全记录。
- **黄金指标与告警收敛**：业务看 **RED**、设施看 **USE**；告警严格分级、配 `for:` 防抖、配 Alertmanager 分组与抑制，杜绝告警风暴。

**衔接下一章**：第 16 章将这四大信号融汇为 CKA 权重最高（30%）的**分层排障方法论、五大经典故障树、`kubectl debug` 实战与 SRE 可靠性工程**。

## 思考题

1. 可观测性四大信号各自回答什么问题？遇到“Pod 一直在重启”时，分别能从哪三个信号看到什么证据？

    > ✅ **查看参考答案**
    > 指标回答“现在与过去的用量/趋势如何”，日志回答“应用内部说了什么”，追踪回答“单次请求慢在哪一环”，事件回答“集群对象状态发生了什么变化”（§15.1）。针对“Pod 反复重启”：① 事件（`describe` / `get events`）可看到 `Unhealthy`、`Killing`、`BackOff` 等线索指明方向；② 日志（`kubectl logs <pod> --previous`）可看到崩溃前实例的报错堆栈或异常退出信息；③ 指标（`kubectl top pod` / Grafana Working Set）若贴近 `limits` 则直接佐证 OOMKilled 根因（§15.7）。


2. `metrics-server` 与 Prometheus 体系的定位边界是什么？生产环境装了 Prometheus 还需要 `metrics-server` 吗？

    > ✅ **查看参考答案**
    > **需要，两者互补**。`metrics-server` 实现 Core Metrics API（`metrics.k8s.io`），零配置、无历史、无告警，专为 `kubectl top` 和 HPA/VPA 提供低延迟实时快照；Prometheus 体系负责全量历史存储、PromQL 分析、Alertmanager 告警与 Grafana 大盘（§15.2.1）。生产标准通常是双轨并行（若要用 Prometheus 驱动 HPA，需额外引入 Prometheus Adapter）。


3. 为什么 Kubernetes 强烈要求应用把日志打到 `stdout/stderr` 而不是写本地文件？写文件会带来哪些运维隐患？

    > ✅ **查看参考答案**
    > 容器写 `stdout/stderr` 时，容器运行时（`containerd`）会自动接管落盘 `/var/log/containers/` 并按规则轮转，原生支持 `kubectl logs` 与节点级 DaemonSet 统一采集（§15.3.2）。若写本地普通文件，`kubectl logs` 看不到输出，应用必须自己负责日志切分与清理，稍有不慎便会打满节点磁盘引发 `DiskPressure` 节点驱逐。


4. 日志集中采集的 DaemonSet 模式与 Sidecar 模式各自如何取舍？默认选哪个？

    > ✅ **查看参考答案**
    > **默认选 DaemonSet 模式**：每节点仅部署 1 个采集器（如 OTel Collector / Alloy / Vector / Fluent Bit）读取 `/var/log/containers/`，零业务侵入、资源开销随节点数线性可控。Sidecar 模式（在每个 Pod 内多挂一个采集容器，优先用原生 Sidecar）仅用于**无法改造源码、必须将日志写入独立文件**的遗留应用，缺点是配置侵入性强、资源占用随 Pod 数量成倍增长（§15.3.3）。


5. Event 默认保留多久？为什么排障要“趁热看”？Event 与审计日志（Audit Log）的本质区别是什么？

    > ✅ **查看参考答案**
    > Event 存在 etcd 中，默认 TTL 仅约 **1 小时左右**即被自动回收，若不及时查看或未做事件持久化导出，事后复盘将失去“当时发生了什么”的第一手线索（§15.4.1）。两者区别：**Event 是“对象状态发生了什么变化”（如 `Scheduled`、`Unhealthy`、`BackOff`），面向排障**；**Audit Log 记录“谁在何时对 API Server 发起了什么请求、结果如何”，面向安全审计与合规取证**（默认关闭，需显式配置审计策略）（§15.4.2）。


6. 为什么说“严禁把 `user_id`、`request_id` 等高基数字段放进 Prometheus 指标标签”？这类数据应该放在哪？

    > ✅ **查看参考答案**
    > Prometheus 中每一个唯一的“指标名 + 标签键值对组合”都会在内存中创建一条独立时间序列；高基数标签（如数百万用户 ID、动态订单号）会导致序列数量指数级爆炸，迅速打爆 Prometheus 内存与磁盘并拖垮告警评估（§15.2.3）。高基数明细数据应写入 **Logs（Loki）或 Traces（Tempo）** 中按 `trace_id` 检索，Metrics 只保留有限枚举的低基数维度。


7. 什么是 RED 与 USE 方法论？设计 Alertmanager 告警时如何避免“告警风暴”？

    > ✅ **查看参考答案**
    > **RED** 面向业务与服务体验（Rate 请求速率、Errors 错误率、Duration 延迟分布），**USE** 面向底层基础设施资源（Utilization 利用率、Saturation 饱和度/排队、Errors 系统错误）（§15.6.1）。防告警风暴四大手段：① 严格分级路由（仅可立即行动的 P0/SLO 症状半夜弹窗）；② 合理设置 `for:` 防抖窗口；③ Alertmanager `group_by` 聚合推送；④ 配置 `inhibit_rules` 抑制（如 `NodeNotReady` 时屏蔽该节点下全部衍生 Pod 告警）（§15.6.2）。


> 🎯 **CKA 考点标注（域 5：故障排查 30% 数据底座）**
>
> - **必考命令**：`kubectl logs <pod> --previous`（以及 `-c <容器>`、`--tail`）、`kubectl top node / pod`、`kubectl get events -A --sort-by=.lastTimestamp`、`kubectl describe pod <pod>`（Events 段）
> - **必考机制**：`stdout/stderr` 标准日志路径、Event 临时性（1 小时 TTL）、`metrics-server` 与 `kubectl top` / HPA 依赖链路
> - **生产进阶（非 CKA 直接考题）**：OpenTelemetry Collector、Prometheus + `ServiceMonitor` + `PromQL`、Loki / Tempo / Grafana 关联与告警收敛


---

# 第 16 章 故障排查与可靠性工程

> **版本基线**：Kubernetes v1.38（GA） ｜ **建议学时**：6 学时（理论 2.5h + 实验 3.5h） ｜ **前置章节**：第 4 章 · 第 9 章 · 第 15 章 ｜ **配套实验**：实验 10 故障排查（8 个 Lab） ｜ **CKA 考核域**：域 5 故障排查（30% · 最高权重）

> 本章是 **CKA 考试权重最高的域（域 5，占 30%）**，也是前 15 章所有机制在生产战场上的总汇合。前半篇建立“**5 层排障框架 Mermaid 决策树 + 五大经典故障树 + `kubectl debug` 临时容器实战 + 全量故障图谱**”，把“出事怎么快速定位”变为肌肉记忆；后半篇讲“**如何让故障少发生**”——滚动更新调优、**优雅终止全时序**、**PDB 数学计算**、**SRE SLO / Error Budget** 与一篇完整的**无指责故障复盘案例**。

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

## 16.1 排障方法论：先有框架，再动手敲命令

### 16.1.1 5 层排障框架决策树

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

### 16.1.2 证据链思维（整合第 15 章可观测性信号）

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

### 16.1.3 排障纪律（三条铁律）

1. **报错信息就是答案**：Kubernetes 绝大部分报错都直说了“差在哪里”——例如 `manifest not found` 直指镜像名或标签不存在、`exceeded quota` 直指命名空间配额耗尽、`Insufficient cpu/memory` 直指节点可分配资源不足。**完整读完报错再动手，别靠猜。**
2. **先恢复业务，再深挖根因**：线上严重故障第一优先级是止损（`kubectl rollout undo` 回滚、临时扩容、隔离故障节点），**让用户恢复可用后再保留现场查根因**。
3. **一次只改一个变量**：改完立即验证；若同时改了镜像、资源限制和探针阈值，即使恢复了也无法知道究竟是谁修好了问题，更无法防止复发。

---

## 16.2 五大经典故障树系统排查 ⭐

本节针对 CKA 与生产中最常遇到的 5 类核心故障，给出可按图索骥的系统排查表。

### 16.2.1 故障树一：Pod 卡在 `Pending`

**含义**：API Server 已接收 Pod 对象，但**调度器尚未把它绑定到节点**（或等待绑定动态卷）。

| 排查步骤 | 检查命令 / Events 关键词 | 常见根因 | 修复方向 |
|:---|:---|:---|:---|
| ① 查调度失败原因 | `kubectl describe pod <pod>` → `FailedScheduling` | 汇总全部排除节点原因，如 `0/3 nodes are available` | 逐字读出括号内的排除计数明细 |
| ② 资源不足 | `Insufficient cpu` / `Insufficient memory` | `requests` 写得过大，或节点已满载 | 下调过高的 `requests` / 清理冗余负载 / 扩容节点 |
| ③ 亲和 / 污点冲突 | `didn't match pod anti-affinity` / `untolerated taint` | `nodeSelector`、`required` 亲和、反亲和副本数超过节点数、节点污点无对应容忍 | 修正标签与约束、补充 `tolerations` 或改用 `preferred` |
| ④ 存储未绑定 | `pod has unbound immediate PersistentVolumeClaims` | 引用的 PVC 处于 `Pending` 或 `WaitForFirstConsumer` 未满足拓扑 | 跳转存储层排查 `kubectl describe pvc`（§16.2.6） |
| ⑤ 配额/准入阻拦 | ReplicaSet Events 报 `exceeded quota` / `Forbidden` | Pod 根本没被创建出来（卡在 RS 层） | `kubectl describe rs` + 查 `ResourceQuota` / `LimitRange` / PSA |

### 16.2.2 故障树二：`ImagePullBackOff` / `ErrImagePull`

**含义**：Pod 已成功调度到节点，但 `kubelet` 通知 `containerd` 拉取镜像失败并进入指数退避重试。

| Events 报错关键词 | 精准含义 | 修复方向 |
|:---|:---|:---|
| `manifest for ... not found` | 镜像名拼写错误，或该 `tag` 在仓库中根本不存在 | 核对镜像名、仓库路径与具体版本号 |
| `pull access denied` / `unauthorized` | 私有仓库缺少拉取凭据，或 Secret 过期/所在命名空间不对 | 创建 `dockerconfigjson` Secret 并在 Pod `imagePullSecrets` 引用 |
| `i/o timeout` / `TLS handshake timeout` | 节点无法连通镜像仓库（DNS/代理/防火墙/国内网络） | 在节点侧验证网络与仓库镜像源配置，必要时配置镜像仓库代理/内网 Registry |
| `no matching manifest for linux/arm64` | 镜像架构与目标节点 CPU 架构不匹配（amd64 vs arm64） | 构建多架构镜像或通过 `nodeAffinity` 限定节点架构 |

### 16.2.3 故障树三：`CrashLoopBackOff` 与容器退出码全解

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

### 16.2.4 故障树四：Service 不通 / 502 / 503

访问 Service 或 Gateway API 入口出现超时、502 或 503 时，按以下 5 步**由内向外或由外向内二分排查**（结合第 9 章全链路）：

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

### 16.2.5 故障树五：Node `NotReady`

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


### 16.2.6 补充排查层：存储层 `Pending` 与 `FailedMount`

```bash
kubectl get pvc -n <ns>            # 查看 STATUS（Pending = 未绑定）
kubectl describe pvc <pvc> -n <ns> # 重点看 Events（no persistent volumes available）
kubectl get pv                     # 核对容量 / AccessMode / StorageClass / ReclaimPolicy
kubectl describe pod <pod> -n <ns> # 挂载阶段报错重点看 FailedMount / Multi-Attach error
```

- **PVC `Pending`**：无匹配 PV、容量不足、访问模式不一致、`storageClassName` 未对齐（第 10 章）。
- **`Multi-Attach error`**：RWO 云盘仍挂载在刚宕机的旧节点上，滚动更新或迁移时新节点抢挂失败（`Recreate` 策略或等待旧节点彻底释放挂载）。

### 16.2.7 控制面故障树（`kubectl` 完全连不上时怎么办）

CKA 域 5 经常出现“执行 `kubectl get nodes` 直接报 `connection refused` 或 `i/o timeout`”的极端故障。此时控制面 API Server 本身已下线，必须登录控制面节点，**绕开 `kubectl` 直接用 `crictl` 和静态 Pod 清单排查**：

| 故障症状 | 排查入口 | 高频根因与修复 |
|:---|:---|:---|
| `connection to server 6443 was refused` | `sudo crictl ps -a` + `sudo crictl logs <apiserver-cid>` | `/etc/kubernetes/manifests/kube-apiserver.yaml` 参数拼错、`--etcd-servers` 指向错、证书路径写错或已过期 |
| `etcd` 容器反复重启 | `sudo crictl logs <etcd-cid>` / `/var/log/pods/kube-system_etcd-*` | 数据目录权限异常、端口 `2379/2380` 冲突、磁盘空间打满（`NOSPACE`）或 `etcd.yaml` 挂载路径错 |
| Pod 永远 `Pending` 且 `describe` 无 `FailedScheduling` 事件 | `kubectl get pods -n kube-system` 看 `kube-scheduler` | 调度器静态 Pod 崩溃、镜像名写错或 `scheduler.conf` kubeconfig 损坏 |
| Deployment 改了 `replicas` 毫无反应 | `kubectl get pods -n kube-system` 看 `kube-controller-manager` | 控制器管理器静态 Pod 异常、Leader 选举卡死或 RBAC/证书失效 |

---

## 16.3 排障利器：`kubectl debug` 与 `crictl` 实战

### 16.3.1 为什么生产不应该动不动 SSH 进节点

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

### 16.3.2 `crictl` 节点容器排障速查（替代旧 `docker` 命令）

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

## 16.4 全量故障图谱与快速分诊

### 16.4.1 故障图谱速查表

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

### 16.4.2 高压 10 分钟快速分诊清单（Triage Checklist）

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

## 16.5 可靠性工程：让故障少发生

排障解决“出事怎么救”，可靠性工程解决“**怎么尽量不出事、出事也不影响用户**”。核心依靠三件套与主动演练：

### 16.5.1 发布可靠性：零中断滚动更新调优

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

### 16.5.2 下线可靠性：优雅终止全时序（消除 502 竞态）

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

### 16.5.3 驱逐可靠性：PDB 数学计算与边界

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

### 16.5.4 主动演练（混沌工程思想）

“**故障早晚会来，不如在白天有人值班时受控地让它来一次**”。最小主动演练清单：

1. **杀 Pod 演练**：`kubectl delete pod <pod>` 并观察 `kubectl get pods -w` 验证 ReplicaSet 自动重建、业务无感。
2. **模拟节点失联演练**（[实验 10 Lab 7](../manual/10-troubleshooting.md)）：停止某台 Worker 的 `kubelet` → 观察 40s 后标 `NotReady`、**等待 300s 驱逐容忍期后** Pod 在健康节点重建。
3. **探针失效演练**（[实验 10 Lab 8](../manual/10-troubleshooting.md)）：人为破坏某副本的 `readinessProbe` 路径 → 验证其被立即移出 `EndpointSlice` 且用户流量 0 报错。

---

## 16.6 SRE 运营规范：SLO / Error Budget 与真实故障复盘

个人英雄主义救火不可持续；**SLO（服务级别目标）、Error Budget（错误预算）与 Blameless Post-mortem（无指责复盘）** 把可靠性沉淀为组织能力（配合第 14 章 §14.6 运维日历落地）。

### 16.6.1 SLI → SLO → SLA 与月度错误预算对照表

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

### 16.6.2 真实生产故障复盘案例（无指责模板示范）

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

## 16.7 实验演练指引

本章配套 [实验 10“故障排查”](../manual/10-troubleshooting.md)（共 8 个 Lab，覆盖 CKA 域 5 全部核心动作）：

- **Lab 1–4（必做 · 排障实战）**：排查三板斧（`describe` / `logs` / `events`）→ `CrashLoopBackOff` 与退出码定位 → 节点 `NotReady`（`kubelet`）→ Service/DNS 排查（`selector` 与 `Endpoints`）
- **Lab 5（必做 · 可靠性三件套）**：零中断滚动更新（0/1）、`preStop` 优雅下线与 PDB 保护演练
- **Lab 6–8（推荐 · 进阶演练）**：`kubectl debug` 临时容器（`netshoot`）→ 停节点主动演练（观察 300s 驱逐窗口）→ 探针失败动态摘除观察

> 备考建议：域 5 占 CKA **30%** 权重！请把实验 10 的前 5 个必做 Lab 和 Lab 6 亲手敲到不看提示就能一次定位完成，并把 §16.4 全量故障图谱作为考前速查表。

---

## 本章小结

- **5 层排障框架**：控制面/节点 → Pod → 容器 → 网络 → 存储，严格由外向内定位；坚持**证据链顺序**（事件 → 日志 → 指标/追踪）与**三条纪律**（报错即答案、先恢复再排查、一次只改一个）。
- **五大经典故障树**：熟记 `Pending`（调度条件/资源/PVC）、`ImagePullBackOff`（镜像名/凭据/网络）、`CrashLoopBackOff`（退出码 `0/1/127/137/143`）、Service 不通（`EndpointSlice`/DNS/`HTTPRoute`/NP）与 Node `NotReady`（`kubelet`/`containerd`/资源/CNI）的精准排查动作。
- **`kubectl debug` 官方路径**：无工具镜像用临时容器，崩到进不去用 `--copy-to`，宿主机排查优先用 `kubectl debug node/<name>` 替代随意 SSH。
- **可靠性三件套**：`maxUnavailable: 0` + `maxSurge: 1` + `readinessProbe` 保障发布零中断；`preStop` + `terminationGracePeriodSeconds` 消除摘流量竞态 502；PDB 保护自愿中断（注意避开单副本 `minAvailable: 1` 死锁）。
- **SRE 制度化**：用 SLI / SLO / Error Budget 量化可靠性，用 **Blameless Post-mortem**（时间线 + `5 Whys` + 带 Owner/Deadline 改进项）推动系统持续进化。

**衔接下一章**：第 17 章学习应用交付与声明式配置管理（**Helm v4、Kustomize 与 GitOps**），解决多环境模板复用与持续交付闭环；第 18 章将全书机制串联为 WordPress 全链路综合实战。

## 思考题

1. 用户反馈某服务返回 “503 Service Unavailable”，请按 5 层排障框架写出你的完整排查顺序。

    > ✅ **查看参考答案**
    > 严格从外层往内层二分排查（§16.1.1、§16.2.4）：① 先确认承载该应用的 **Node 层**全为 `Ready`；② **Pod 层**：`kubectl get pods -o wide` 确认副本处于 `Running` 且 `READY` 为 `1/1`（503 极常见于 `readinessProbe` 失败被摘除）；③ **网络层**：查 `kubectl get endpointslice -l kubernetes.io/service-name=<svc>` 看后端是否为空（为空优先核对 `selector` 标签拼写与探针状态），再验证 Service `targetPort`、CoreDNS `nslookup`、Gateway `HTTPRoute`（`Accepted`/`ResolvedRefs`）与 NetworkPolicy；④ **容器层**：查看 `kubectl logs` 与 `describe` 核对应用报错，始终遵守“一次只改一个变量”。


2. `kubectl logs <pod>` 和 `kubectl logs <pod> --previous` 的核心区别是什么？什么场景必须加 `--previous`？

    > ✅ **查看参考答案**
    > `kubectl logs <pod>` 只读取**当前正在运行（或最近一次）容器实例**的标准输出；`kubectl logs <pod> --previous`（`-p`）读取**上一个已退出/崩溃容器实例**的日志（§15.3.1、§16.2.3）。在 `CrashLoopBackOff` 场景下，容器反复崩溃重启、当前实例往往刚启动或空输出，**必须加 `--previous` 才能看到导致上次崩溃的真实报错堆栈**。


3. `CrashLoopBackOff` 中退出码 `137` 和 `143` 分别意味着什么？应该怎么进一步确认？

    > ✅ **查看参考答案**
    > `137` = `128 + 9`（`SIGKILL`），通常是**内存超限触发 `OOMKilled`** 或优雅终止超时被强杀；`143` = `128 + 15`（`SIGTERM`），表示容器收到了优雅终止信号（可能是正常滚动更新/缩容，也可能是 `livenessProbe` 失败触发重启）（§16.2.3）。确认方式：`kubectl describe pod <pod>` 查看 `Last State.Terminated.Reason` 是否为 `OOMKilled` 以及 `Events` 段是否有 `Killing` / `Unhealthy`；同时结合 `kubectl top pod` 或 Grafana Working Set 曲线确认内存是否贴近 `limits`。


4. “报错信息就是答案”——请举出 3 个 Kubernetes 经典报错，说明它们各自直接指出了什么问题。

    > ✅ **查看参考答案**
    > ① `manifest not found`（`ImagePullBackOff` Events）：镜像名称或标签拼错，或仓库中确实没有该镜像；② `no persistent volumes available` / `unbound immediate PersistentVolumeClaims`：没有满足容量、访问模式或 `storageClassName` 的 PV；③ `exceeded quota`：命名空间 `ResourceQuota` 资源配额耗尽（§16.1.3、§16.4）。同理，`Insufficient cpu/memory` 直指节点可分配资源不足，`Forbidden` 直指 RBAC 授权缺失。


5. 滚动更新要做到真正“零中断”，除了 `maxUnavailable: 0` 和 `maxSurge: 1`，还需要配合哪些关键配置？

    > ✅ **查看参考答案**
    > ① 新 Pod 必须配置真实的 **`readinessProbe`**（否则是“盲更新”，新 Pod 未就绪就停旧 Pod 仍会中断）；② 配置 **`preStop` 钩子（如 `sleep 5`）与足够的 `terminationGracePeriodSeconds`**，覆盖“摘流量同步延迟”消除下线 502 竞态（§16.5.1–16.5.2）；③ 节点集群须预留容纳 `maxSurge` 副本的空闲算力。


6. 为什么说“PDB 只管自愿中断”？物理节点突然断电宕机时，谁在保护业务？

    > ✅ **查看参考答案**
    > PDB 仅在管理员或自动化工具调用 **Eviction API**（如 `kubectl drain`、集群升级、节点缩容等**自愿中断**）时介入校验 `ALLOWED DISRUPTIONS`（§16.5.3）。节点物理宕机、内核崩溃、OOM 属于**非自愿中断**，不经过 Eviction API，PDB 无法阻止。此时保护业务的是**多副本 + 跨节点/跨 AZ 拓扑分散 + 控制器自愈重建**（节点 `NotReady` 超过默认 300s 容忍期后控制面驱逐并在健康节点重建 Pod）。


7. 精简镜像（无 `curl`/`nslookup`/`sh`）在集群内出现网络不通，在不 SSH 登录节点的前提下应该如何排查？

    > ✅ **查看参考答案**
    > 使用 **`kubectl debug`**：① 优先向目标运行中 Pod 注入带全套工具的**临时容器**（`kubectl debug -it <pod> --image=nicolaka/netshoot --target=<容器名> -- sh`），共享网络与进程命名空间直接抓包测试；② 若原 Pod 崩溃进不去或担心影响线上，加 `--copy-to` 拉起调试副本；③ 若确需检查宿主机状态，使用 `kubectl debug node/<name> -it --image=ubuntu` 替代 SSH（§16.3.1）。


> 🎯 **CKA 考点标注（域 5：故障排查 · 权重 30%，CKA 第一重）**
>
> - **必考命令**：`kubectl describe pod/node/svc/pvc`（精读 Events 段）、`kubectl logs <pod> --previous`、`kubectl get endpointslice` / `kubectl get ep`、`kubectl debug`、`journalctl -u kubelet -n 50`
> - **必考场景**：`CrashLoopBackOff`（退出码 `0 / 1 / 127 / 137 / 143`）、`ImagePullBackOff`、Node `NotReady`（`kubelet` / `containerd` / 磁盘 / CNI）、Service/DNS 不通、PVC `Pending`/`FailedMount`、`Forbidden`（RBAC）、`exceeded quota`
> - **必考机制**：探针失败摘除与重启、优雅终止（`preStop` + `terminationGracePeriodSeconds`）、PDB 计算、零中断滚动更新
> - **备考策略**：域 5 占总分 **30%**，务必亲手通刷 [实验 10](../manual/10-troubleshooting.md) 的 Lab 1–6，考前复看 §16.4 全量故障图谱


---

# 第 17 章 Helm 与 Kustomize（应用打包与交付）

> **版本基线**：Kubernetes v1.38 · Helm v4.3.x ｜ **建议学时**：4 学时（理论 2h + 实验 2h） ｜ **前置章节**：第 8 章 · 第 9 章 ｜ **配套实验**：实验 13 Helm 交付 ｜ **CKA 考核域**：域 1 架构（25%）· 交付实操

> 本章补齐企业级应用交付的核心工具链——**Helm v4（打包、参数化与版本回滚）**、**Kustomize**（无模板的声明式环境定制）以及 **GitOps（Argo CD / Flux 持续交付闭环）**。**Helm v4** 已于 2025 年 11 月正式发布（当前安全维护线为 **v4.3.x**），而 **Helm v3 将于 2027 年 2 月 10 日彻底停止安全维护（EOL）**。本章所有命令、安全实践与迁移指南均已对齐 **Helm v4.3.x + Kubernetes v1.38** 基线。

## 学习目标

学完本章，你应该能够：

1. 说出裸 YAML 管理在生产中的三个核心痛点，以及 Helm 与 Kustomize 各自的设计哲学
2. 解释 Helm 核心模型（Chart / Release / Repository / OCI Registry）、Chart 目录结构与完整模板渲染流程
3. 熟练掌握 Helm v4 核心命令（`template` / `install` / `upgrade --install` / `rollback` / `push` / `pull`）、values 覆盖优先级与 OCI 摘要锁定安装
4. 说出 **Helm v4 相对于 v3 的关键演进与破坏性变更**（Server-Side Apply、`kstatus`、`--rollback-on-failure`、`registry login`、插件化 post-renderer），并能按清单完成迁移
5. 解释 Kustomize 的 `base` / `overlay` 定制机制，做出合理的 **Helm vs Kustomize 选型**并落地“Helm 打包 + Kustomize Overlay”组合架构
6. 阐述 **GitOps（Argo CD / Flux）** 的核心原则与拉取式（Pull-based）持续交付闭环，对比传统推送式（Push-based）CI/CD 的差异

---

## 17.1 为什么需要应用交付工具链

### 17.1.1 裸 YAML 管理的三大痛点

在第 18 章的综合实战中，WordPress 应用包含十余个 YAML 清单——教学演示非常清晰，但进入多环境生产后会立刻暴露出三个硬伤：

1. **大量重复（DRY 原则失守）**：每个环境（`dev` / `staging` / `prod`）都需要一份几乎相同的 YAML，差异仅在镜像 Tag、副本数、域名、资源配额或存储类。复制粘贴极易出现“改了一处、漏了三处”的配置漂移。
2. **无法参数化**：原生 YAML 只是静态数据结构，没有“变量”“条件判断”或“循环”，难以在不同环境间复用同一套应用定义，也无法把一套基础组件（如 Prometheus、Envoy Gateway）分发给外部团队。
3. **缺乏应用级版本与回滚**：散落在各处的 YAML 文件没有“应用包”边界，Deployment、Service、ConfigMap、HTTPRoute 之间缺乏原子升级、依赖管理与一键整体回滚的能力。

### 17.1.2 两大互补工具与 GitOps 演进

| 工具 / 模式 | 核心定位 | 机制特点 | 工程类比 |
|:---|:---|:---|:---|
| **Helm v4** | **应用打包与发布** | 模板（Go Template）+ `values.yaml` 渲染；原生支持版本历史、回滚、依赖与 OCI 分发 | Linux 的 `apt` / `dnf` 包管理器 |
| **Kustomize** | **环境化配置定制** | 不引入模板语言，以 `base` + `overlay` 补丁叠加实现“原样 + 差异” | `git diff` 配置补丁层 |
| **GitOps（Argo CD / Flux）** | **声明式持续交付闭环** | 以 Git 为唯一事实源（SSOT），集群内控制器自动比对并调和 Helm / Kustomize 产物 | 交付层的 Kubernetes 控制循环 |

> 💡 **决策逻辑（先分场景，再选工具）**
> **打包分发应用 / 安装第三方开源组件 → Helm**；**内部业务项目多环境差异化定制 → Kustomize**；**既想复用第三方 Chart、又想打私有安全补丁 → Helm + Kustomize 组合**；**生产级自动同步与防漂移 → 上层统一交由 Argo CD / Flux（GitOps）驱动**。


---

## 17.2 Helm v4：Kubernetes 的包管理器

### 17.2.1 核心模型与 OCI 仓库演进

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

    style CH fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style RE fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style OCI fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
    style HTTP fill:#F1F5F9,stroke:#64748B
```

> 读图要点：**Chart 是静态安装包、Release 是集群中的运行实例、OCI Registry 是现代分发中心**。同一份 Chart 可以被反复安装为多个相互独立的 Release（如 `dev/web` 与 `prod/web`），每个 Release 拥有独立的 `revision` 版本历史（默认以 Secret 形态保存在目标 Namespace 中），支持独立升级、回滚与卸载。

- **Chart**：应用的标准打包单元（类比 `.deb` / `.rpm`），包含元数据、默认配置与资源模板。
- **Release**：Chart 在集群中的一次安装实例（有名称、有命名空间、有 revision 版本号）。
- **Repository / OCI Registry**：存放与分发 Chart 的中心仓库。**Helm v4 默认原生支持 OCI（Open Container Initiative）协议**，无需再维护单独的 `index.yaml` 文件，直接与现有容器镜像仓库（Harbor、GHCR、ACR、ECR、Artifact Registry）共用统一鉴权、扫描与签名体系。

### 17.2.2 Chart 目录结构解剖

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


### 17.2.3 模板渲染完整流程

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

    style INPUT fill:#FFFBEB,stroke:#D97706
    style ENGINE fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style POST fill:#F3E8FF,stroke:#7C3AED
    style APPLY fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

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

### 17.2.4 Helm v4 高频命令与 OCI 实战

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


### 17.2.5 版本历史与回滚机制

```text
helm upgrade --install（首次） → revision 1（STATUS: deployed）
helm upgrade（升级镜像）       → revision 2（STATUS: deployed；rev 1 → superseded）
helm upgrade（配置出错+回滚）  → revision 3（failed）→ 自动/手动 rollback → revision 4（内容同 rev 2）
```

> 每次 `install`、`upgrade` 或 `rollback` 都会新增一个递增的 `revision`（与第 5 章 Deployment 的 revision 机制同源）。回滚到 `revision 1` 并不会删除历史，而是生成一个新的 `revision` 恢复到当时的期望状态——审计链路完整可追溯。

---

## 17.3 Helm v3 → v4 升级与迁移指南（必读）

**Helm v4** 是 Helm 六年来的首个大版本更新（2025 年 11 月发布，当前安全维护线 **v4.3.x**，如 2026 年 12 月发布的 `v4.3.3`）。

> 🚨 **Helm v3 EOL 时间表（2027 年 2 月 10 日）**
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

## 17.4 Kustomize：无模板的环境化定制

### 17.4.1 核心理念：原样声明 + 补丁叠加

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
> 还记得第 8 章的痛点吗？修改 ConfigMap 后默认不会触发 Deployment 滚动更新。Kustomize 的 `configMapGenerator` 会自动给生成的 ConfigMap 名字加上**内容哈希后缀**（如 `app-config-8d4f9m2g6h`）并自动改写 Deployment 里的引用名——一旦配置变化，`kubectl apply -k` 会自动触发零停机滚动更新！


### 17.4.2 Helm vs Kustomize 深度选型对比

| 维度 | Helm v4 | Kustomize |
|:---|:---|:---|
| **核心机制** | Go Template 模板 + `values.yaml` 渲染 | `base` + `overlay` 无模板补丁覆盖 |
| **学习与维护成本** | 需掌握模板语法、缩进函数与 `_helpers.tpl` | **平缓**（纯原生 YAML，CR/Diff 极清晰） |
| **打包分发与生态** | **极强**（OCI 仓库分发、Artifact Hub 海量现成 Chart） | 弱（主要依赖 Git 目录或远程 Git URL 引用） |
| **应用级版本回滚** | **原生支持**（Release `revision` 历史 + `rollback`） | 无内置回滚（依赖 Git Revert + 重新 apply） |
| **依赖管理** | 支持 `dependencies` 子 Chart | 无包依赖管理机制 |
| **适用场景** | **安装第三方基础设施组件、对外分发标准应用包** | **内部微服务跨 dev/staging/prod 环境定制** |

### 17.4.3 生产最佳实践：Helm 打包 + Kustomize Overlay 组合

真实企业里最常见、最优雅的用法不是二选一，而是**强强联合**：用 **Helm 复用官方标准 Chart**（如 Envoy Gateway、Prometheus、Cert-Manager），再用 **Kustomize Overlay 追加企业专属补丁**（如内部注解、Sidecar 注入、自定义 NetworkPolicy、特定污点容忍），而无需 Fork 并维护一份庞大的上游 Chart！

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

> 另一种常见组合方式是：**在 Helm v4 中通过插件化 `--post-renderer` 调用 Kustomize**，或者直接交给下文要讲的 **Argo CD / Flux** 在 GitOps 流水线中无缝编排。

---

## 17.5 GitOps：现代声明式持续交付闭环

### 17.5.1 传统 CI/CD（Push）vs GitOps（Pull）

传统的 Jenkins / GitLab CI 部署模式通常是“**推送式（Push）**”：CI 流水线直接持有高权限的集群 `kubeconfig`，构建完镜像后执行 `helm upgrade` 或 `kubectl apply`。这在生产中有三大隐患：

1. **安全面过大**：外部 CI 服务器持有集群 `cluster-admin` 凭据，一旦 CI 被入侵即等同集群失守。
2. **状态漂移无人知**：有人手动 `kubectl edit` 改了生产副本数或镜像，CI 不再运行就不会发现，实际状态与 Git 仓库悄悄脱节。
3. **审计与回滚割裂**：线上到底跑的是哪个版本，需要翻查 CI 执行日志而非单一可信源。

**GitOps**（拉取式 / Pull）把 Kubernetes 的**控制循环哲学**（第 2 章）延伸到了应用交付层：

```mermaid
flowchart LR
    DEV["开发者提交 PR\n（业务代码 / Chart values / Overlay）"] --> CI["CI 流水线\n单测 → 构建镜像 → 推送 OCI Registry\n（无集群写权限！）"]
    CI -->|"提交新镜像 Tag PR"| GIT[("Git 配置仓库\n（唯一事实源 SSOT）")]

    subgraph K8S["Kubernetes 生产集群（内网安全边界）"]
        CTRL["GitOps 控制器\nArgo CD / Flux"]
        APP["运行中工作负载\nDeployment / Service / HTTPRoute"]
    end

    CTRL -- "定时 Pull / Watch 比对" --> GIT
    CTRL -- "自动 Sync / 调和消除漂移\n（支持 Helm v4 & Kustomize）" --> APP
    APP -. "状态上报与健康告警" .-> CTRL

    style DEV fill:#F1F5F9,stroke:#475569
    style CI fill:#FFFBEB,stroke:#D97706
    style GIT fill:#EFF6FF,stroke:#326CE5,stroke-width:2px
    style K8S fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style CTRL fill:#E0E7FF,stroke:#4F46E5
```

**GitOps 四大核心原则（OpenGitOps）**：

1. **声明式（Declarative）**：整个系统的期望状态（应用、网络策略、网关、配额）全部用声明式清单描述。
2. **版本化且不可变（Versioned and Immutable）**：期望状态存于 Git，每次变更都有 Commit、Review、审批与一键 `git revert` 历史。
3. **自动拉取（Pulled Automatically）**：由集群内部署的控制器主动从 Git / OCI 拉取目标状态，无需将集群凭据暴露给外部 CI。
4. **持续调和（Continuously Reconciled）**：控制器持续比对“Git 期望状态”与“集群实际状态”；一旦发生人工误改（漂移），自动修复（`selfHeal`）或告警。

### 17.5.2 主流工具对比：Argo CD vs Flux

| 维度 | Argo CD（CNCF 毕业） | Flux（CNCF 毕业） |
|:---|:---|:---|
| **交互体验** | **内置功能强大的 Web UI**（拓扑图、Diff 可视化、一键同步/回滚） | 无官方重 UI（纯 CLI + CRD，轻量极简，常配合 Grafana / Headlamp） |
| **资源模型** | `Application` / `ApplicationSet`（多集群批量编排极强） | `GitRepository` / `OCIRepository` + `Kustomization` / `HelmRelease`（高度模块化） |
| **多工具支持** | 原生支持 **Helm**、Kustomize、Jsonnet、多源混合 | 原生支持 **Helm Controller**、Kustomize Controller、镜像自动更新 |
| **典型适用** | 需要直观可视化看板、多团队自助平台的企业 | 追求极简资源占用、纯声明式基础设施与 Kubernetes 原生风格团队 |

### 17.5.3 最小实践片段：Argo CD `Application`

```yaml
# Argo CD 声明式接管一个 OCI Helm Chart + Git values 仓库（Multi-Source）
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: shop-prod
  namespace: argocd
spec:
  project: default
  source:
    repoURL: ghcr.io/myorg/charts             # OCI Chart 仓库
    chart: myapp
    targetRevision: 0.1.0
    helm:
      releaseName: shop-prod
      valueFiles:
        - values-prod.yaml
  destination:
    server: https://kubernetes.default.svc
    namespace: prod
  syncPolicy:
    automated:
      prune: true                             # Git 中删除资源时自动从集群清理
      selfHeal: true                          # 检测到集群人工篡改漂移时自动拉回 Git 状态
    syncOptions:
      - CreateNamespace=true
      - ServerSideApply=true                  # 与 Helm v4 SSA 保持一致
```

> **安全提醒**：敏感密钥（如数据库密码）**绝不能以明文提交到 Git 仓库**！GitOps 场景下应结合 **External Secrets Operator（ESO）**（从云厂商 KMS / Vault 动态同步 Secret）或 **Sealed Secrets** / **SOPS** 实现加密入库。

---

## 17.6 企业发布流程与供应链安全

```mermaid
flowchart LR
    A["① 构建业务镜像\n打固定 Tag + SBOM"] --> B["② 校验与打包 Chart\nhelm lint / template / package"]
    B --> C["③ 推送 OCI Registry\n记录不可变 Digest"]
    C --> D["④ 更新 Git 配置仓库\n修改目标环境 values Tag/Digest"]
    D --> E["⑤ GitOps 控制器调和\nArgo CD / Flux 自动同步集群"]

    style A fill:#EFF6FF,stroke:#326CE5
    style B fill:#E0E7FF,stroke:#4F46E5
    style C fill:#FEF3C7,stroke:#D97706
    style D fill:#FFFBEB,stroke:#D97706
    style E fill:#ECFDF5,stroke:#059669
```

**生产供应链安全三道防线**：

1. **镜像与 Chart 均使用固定版本或 Digest**：拒绝 `:latest`（“移动靶”导致回滚不可复现）；核心组件优先使用 `@sha256:...` 不可变摘要锁定（Helm v4 原生支持）。
2. **签名与来源验证**：启用 **Cosign / Sigstore** 对 OCI Chart 与镜像签名（兼容传统 GPG `--verify`），配合准入策略（第 12 章）拒绝未经签名的产物入群。
3. **最小权限与只读制品库**：私有 OCI Registry 按项目划分 Pull/Push 权限；CI 只有推制品和提 PR 的权限，不直接持有生产集群写凭据。

---

## 17.7 实验演练指引

本章配套 [实验 13 “Helm 应用交付”](../manual/13-helm-delivery.md)（3 个完整 Lab）：

- **Lab 1（必做）**：认识 Chart 目录结构、`helm lint` / `helm template` 渲染检查与 `helm package` 打包（§17.2.2–§17.2.3）
- **Lab 2（必做）**：完整演练 `helm upgrade --install`、`helm history`、`helm rollback` 与 `--rollback-on-failure`（Helm v4 参数，§17.2.4–§17.2.5）
- **Lab 3（推荐）**：多环境 `values-dev.yaml` / `values-prod.yaml` 切换 + Kustomize `base`/`overlay` 与 `kubectl apply -k` 对比实战（§17.4）

> 延伸练习：学完第 18 章后，试着把 WordPress 的裸 YAML 改造成一个包含 `Gateway`/`HTTPRoute`、MySQL StatefulSet 与 NetworkPolicy 的完整 Chart，并分别渲染出 `dev` 与 `prod` 两套配置。

---

## 本章小结

- **裸 YAML 痛点**：重复、无参数化、无应用级版本与回滚——应用交付工具链的出发点
- **Helm v4 核心模型**：Chart（包）→ Release（实例）→ OCI Registry（现代分发中心）；模板渲染在客户端完成，支持 `values.schema.json` 校验与 `helm template` 预检
- **Helm v3 → v4 关键迁移（v3 将于 2027-02-10 EOL）**：新装默认 Server-Side Apply、`--rollback-on-failure` 替代 `--atomic`、`--force-replace` 替代 `--force`、`kstatus` 增强等待、`helm registry login` 仅限纯域名、Post-Renderer 插件化
- **Kustomize**：无模板 `base` + `overlay` 补丁叠加、`patches` 规范字段、`configMapGenerator` 自动哈希触发滚动更新，`kubectl apply -k` 开箱即用
- **选型与组合**：分发/第三方组件选 Helm，内部多环境定制选 Kustomize，企业常用“Helm 渲染 + Kustomize 补丁”组合
- **GitOps 闭环**：Argo CD / Flux 以 Git 为唯一事实源，采用 Pull 拉取 + 持续调和模型消除状态漂移与 CI 高权限风险

**衔接下一章**：第 18 章综合实战将全书核心机制“总装”为一个完整的生产级 WordPress 站点（Gateway API + Deployment + MySQL StatefulSet + NetworkPolicy），并深入剖析 CRD 与 Operator 调和循环——补齐“Helm 解决怎么装、Operator 解决装完怎么自我管理”的最后一块拼图。

## 思考题

1. Chart、Release、Repository 分别是什么？两次 `helm install` 同一个 Chart 会产生什么？

    > ✅ **查看参考答案**
    > Chart 是应用包的模板集合（`Chart.yaml` + `values.yaml` + `templates/`），即“安装包”；Release 是 Chart 在集群中的一次部署实例，拥有独立的 `revision` 版本历史；Repository / OCI Registry 是存放与分发 Chart 的仓库（§17.2.1）。对同一个 Chart 执行两次 `helm install`（指定不同 release 名或不同命名空间）会产生**两个完全独立的 Release**，互不影响、各自拥有独立版本号，可分别升级、回滚和卸载。


2. values 的优先级顺序是什么？`--set` 和 `-f` 谁覆盖谁？传递纯数字镜像 Tag 时有什么坑？

    > ✅ **查看参考答案**
    > 优先级从高到低：`--set` / `--set-string`（命令行）> 右侧 `-f` 指定文件 > 左侧 `-f` 指定文件 > Chart 内置 `values.yaml` 默认值，即 `--set` 覆盖 `-f` 文件（§17.2.3）。传递如 `1.20` 或 `20260101` 这类数字型 Tag 时，`--set` 可能将其误解析为浮点数或科学计数法，必须改用 **`--set-string`** 或在 YAML 中用引号显式声明字符串。


3. `helm template` 有什么用途？为什么建议在执行 `helm upgrade --install` 前先跑它？

    > ✅ **查看参考答案**
    > `helm template <release> <chart>` 在本地将模板与 values 合并渲染出最终 YAML 并输出到终端，**不会修改集群**（§17.2.3）。它相当于“先编译检查、再下发执行”，能提前发现 Go Template 语法错误、缩进错位、条件分支遗漏或错误的镜像版本/Namespace，也是 CI 流水线校验 Chart 质量的标准动作。


4. Helm 与 Kustomize 的核心机制差异是什么？什么场景选 Kustomize？两者如何组合使用？

    > ✅ **查看参考答案**
    > Helm 使用 **Go Template 模板 + `values.yaml` 参数化渲染**，擅长打包分发与版本回滚；Kustomize 使用 **`base` + `overlay` 无模板补丁覆盖**，直接维护原生 YAML，通过 `kubectl apply -k` 下发（§17.4.2）。仅需项目内多环境（dev/prod）少量差异定制、不想维护模板语法、希望 Git Diff 直观时首选 Kustomize；两者可通过 Kustomize 的 `helmCharts` 字段（配合 `--enable-helm`）或 Helm v4 插件化 `--post-renderer` 组合，实现“上游 Chart 复用 + 企业补丁叠加”。


5. 从 Helm v3 迁移到 Helm v4（v3 将于 2027-02-10 EOL）时，最容易导致 CI/CD 流水线失败的 4 个破坏性变更是什么？

    > ✅ **查看参考答案**
    > 现有 `apiVersion: v2` Chart 本身兼容，断点集中在自动化脚本（§17.3）：① **`helm registry login` 仅接受纯域名**，传 `https://` 或路径会报错；② **`--post-renderer` 改为插件机制**，不能直接传本地脚本路径；③ **`--wait` 改用 `kstatus` 并检查 CRD**，若 CI 的 ServiceAccount 缺少 `watch` 权限会超时；④ **参数变更与环境变量移除**（`--atomic` → `--rollback-on-failure`、`--force` → `--force-replace`、`helm version --client` 移除、设置 `HELM_EXPERIMENTAL_OCI=1` 会报错）。


6. `helm upgrade --install` 的幂等语义是什么？GitOps（Argo CD / Flux）相比传统推送式 CI/CD 解决了什么核心痛点？

    > ✅ **查看参考答案**
    > `helm upgrade --install` 的语义是“Release 不存在则执行首次 `install`，已存在则执行 `upgrade`”，同一条流水线脚本可重复执行而无需区分首装与更新（§17.2.4）。GitOps 采用集群内控制器**主动拉取（Pull）并持续调和**的模型（§17.5.1），解决了传统 Push 式 CI 的三大痛点：① CI 无需持有高权限集群写凭据（缩小攻击面）；② 人工误改引发的状态漂移会被自动发现与修复（`selfHeal`）；③ Git 成为唯一事实源，所有变更可审阅、可追溯、可一键 `git revert`。


> 🎯 **CKA / CKAD 考点标注（2026/2027 新版考纲已将 Helm & Kustomize 纳入实操）**
>
> - **CKA（新版大纲 · 域 1 / 交付实操）**：已明确要求使用 **Helm 与 Kustomize** 安装/升级集群组件与管理配置（如 `helm repo add`、`helm upgrade --install`、`helm template`、`helm uninstall`、`kubectl apply -k`）
> - **CKAD**：Helm 与 Kustomize 均为核心高频考点，重点考核 values 定制、升级与回滚
> - **考试速查**：CKA 考试浏览器允许访问 `https://helm.sh/docs`，考前把本章 §17.2.4 与 §17.4.1 的命令练到肌肉记忆即可轻松拿分


---

# 第 18 章 综合实战：应用发布全流程

> **版本基线**：Kubernetes v1.38 · Envoy Gateway v1.10 ｜ **建议学时**：5 学时（理论 2h + 综合实战 3h） ｜ **前置章节**：第 16 章 · 第 17 章 ｜ **配套实验**：实验 11 WordPress 综合演练 ｜ **CKA 考核域**：综合运用（覆盖域 1–5 全链路）

> 本章是**全书核心机制的“总装车间”**——用一个真实的生产风格应用（WordPress 博客站点）把第 4–17 章的机制串联成完整闭环：需求拆解 → 架构设计 → 逐层落地 → 三层验证 → 上线检查 → 规范清理，并在最后深入剖析 **CRD 与 Operator 调和循环**，补齐“Kubernetes 平台扩展与自运维”的最后一块拼图。配合社区 `ingress-nginx` 于 **2026 年 3 月归档退役（EOL）**，本章外网入口已全面升级为 **Gateway API（Envoy Gateway v1.10）**。

## 学习目标

学完本章，你应该能够：

1. 从业务需求出发设计生产风格 Web 应用的集群架构，贯彻“**数据与应用分离**”原则
2. 独立逐层落地完整资源链：**Secret / PVC / StatefulSet（数据层）→ Deployment / 探针 / preStop（应用层）→ Service / Gateway API（访问层）→ HPA（扩展层）→ PDB / ResourceQuota / NetworkPolicy（保护与隔离层）**
3. 准确解释多副本共享存储（`local-path` RWO vs NFS / 云盘 RWX）的物理边界与生产选型
4. 执行“通不通、丢不丢、够不够”三层验证体系，并按“先入口、再应用、后数据”的规范顺序清理
5. 对照**生产上线前 Checklist** 逐项评估应用是否达到生产就绪标准
6. 深入理解 **CRD + Operator 的控制循环（Informer → WorkQueue → Reconcile）**，清晰区分 Helm 与 Operator 的职责边界

---

## 18.1 从需求到全链路架构设计

### 18.1.1 需求拆解

> 业务需求：上线一个 WordPress 内容站点——外部用户通过 HTTPS 域名访问，可发布文章与上传图片，数据库与附件绝对不能丢，流量高峰能自动扩容，同时禁止前端越权直接扫描内网其他服务。

将其拆解为六个技术子问题，逐一映射至全书机制：

| 子问题 | 生产技术决策 | 机制来源 |
|:---|:---|:---|
| **数据库怎么跑？** | MySQL `StatefulSet` + 独立 `volumeClaimTemplates` PVC + Headless Service | 第 5 章、第 10 章 |
| **密码怎么管？** | `Secret` 注入环境变量（YAML 零明文，生产建议开启静态加密） | 第 8 章、第 13 章 |
| **前端应用怎么跑？** | WordPress `Deployment` 多副本 + 三类探针 + `preStop` + `resources` | 第 4 章、第 5 章 |
| **外部流量怎么进？** | **Gateway API（Envoy Gateway：`Gateway` + `HTTPRoute`）** + `ClusterIP` Service | 第 9 章 |
| **高峰与维护怎么扛？** | `HPA` 自动水平扩缩 + `PDB` 防止 `drain` 时全部中断 + `ResourceQuota` | 第 6 章、第 7 章 |
| **横向攻击怎么防？** | `NetworkPolicy` 微隔离（MySQL 仅放行 WordPress 3306，Egress 放行 DNS） | 第 9 章 |

### 18.1.2 全链路架构图：数据、应用、入口与安全隔离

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

    style USER fill:#FFFBEB,stroke:#D97706
    style ENTRY fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style NS fill:#F8FAFC,stroke:#64748B,stroke-width:1.5px
    style APP fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style DATA fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
    style NP fill:#FDECEA,stroke:#DC2626,stroke-width:1.5px
    style SEC fill:#FEE2E2,stroke:#DC2626
    style WPV fill:#E2E8F0,stroke:#475569
    style MYV fill:#E2E8F0,stroke:#475569
```

> 读图要点：**一条受控入口、两条清晰边界、一道内网防火墙**。外部 HTTPS 流量先经过 **Gateway API（Envoy Gateway）** 完成 TLS 终止与域名匹配，再转发至 `wordpress-svc` 均衡到多个无状态前端副本；前端仅通过 `NetworkPolicy` 放行的 `3306` 端口访问 `mysql` Headless Service 背后的 `mysql-0` 有状态实例。

> 💡 **核心架构原则：能无状态就无状态，必须有状态就给它最稳妥的家**
>
> - **前端**（WordPress）删了重建不影响业务连续性 → 用 `Deployment`，可自由滚动更新与弹性扩缩。
> - **数据库**（MySQL）数据必须持久、网络身份必须稳定 → 用 `StatefulSet` + 独立 PVC + `Secret` 凭据。
> - **分离的收益**：前端放心高频迭代与扩缩容，核心数据层保持稳固与最小变更面。


---

## 18.2 逐层落地（生产级清单走查）

以下清单把全书机制逐层落盘为清晰可读的 YAML 片段（完整操作步骤见 [实验 11](../manual/11-wordpress-app.md)）。

### 18.2.1 数据层：Secret + Headless Service + MySQL StatefulSet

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

> ⚠️ **为什么数据库必须用 StatefulSet（而非 Deployment）？**
> 即使当前只有 1 个副本，也必须使用 `StatefulSet`：① Pod 名称固定为 **`mysql-0`**（重建后身份不变）；② `volumeClaimTemplates` 自动为 `mysql-0` 创建独立 PVC（`data-mysql-0`），确保数据与实例严格绑定；③ 未来扩展主从时天然按序启停。教学实验 11 中若为简化 YAML 使用 Deployment，**生产与面试的标准答案始终是：有状态数据库必须用 StatefulSet（或直接用托管 RDS / 数据库 Operator）**。


### 18.2.2 应用层：WordPress Deployment（含探针与优雅终止）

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

### 18.2.3 访问层：Gateway API（Envoy Gateway v1.10）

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

> ℹ️ **关于传统 Ingress 与 `ingress-nginx` 退役说明**
> 社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日正式归档退役（EOL）**，不再发布安全补丁。本课程 v3.0 全面主推 **Gateway API（Envoy Gateway）** 作为外网入口；若企业存量集群仍在使用 `networking.k8s.io/v1` Ingress，迁移四步法与 `ingress2gateway` 工具用法请回顾 [第 9 章 §9.4.5](ch09-services-load-balancing-networking.md)。


### 18.2.4 弹性、保护与安全隔离层：HPA + PDB + NetworkPolicy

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

> ⚠️ **存储选型硬边界：`local-path` RWO 无法跨节点共享多副本！**
> 在自建实验环境里，若 `wordpress-pvc` 使用节点本地存储 `local-path`（`ReadWriteOnce`），当 WordPress 扩容到多副本时，**所有副本会被迫调度到同一台节点**，一旦该节点宕机站点全挂！**生产多副本共享附件的正确解法**：① 使用支持 `ReadWriteMany`（RWX）的 **NFS / 云厂商 NAS / EFS / Filestore**；② 更云原生的方式是安装对象存储插件（如 S3 / OSS / GCS），让 WordPress Pod 彻底无状态，任意跨节点打散调度（配合 `topologySpreadConstraints`）。


---

## 18.3 验证体系与生产上线前 Checklist

### 18.3.1 三层验证框架（通不通、丢不丢、够不够）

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

### 18.3.2 生产上线前 Checklist

“能跑起来”与“敢接真实生产流量”之间隔着一份严谨的上线检查单。每次发布新业务到生产前，逐项打勾确认：

| 检查域 | 检查项 | 验证命令 / 标准 |
|:---|:---|:---|
| **高可用与发布** | 固定镜像 Tag（禁用 `:latest`），多副本且配置 `topologySpreadConstraints` | `kubectl get deploy -o yaml` 无 `:latest` |
| **高可用与发布** | 配置 `readinessProbe` + `livenessProbe` + `preStop` + `maxUnavailable: 0` | 滚动更新期间压测零 5xx 错误 |
| **高可用与发布** | 配置 `PodDisruptionBudget`（`minAvailable: 1` 或 `maxUnavailable: 1`） | `kubectl get pdb` 验证允许中断数 |
| **资源与弹性** | 所有容器设置合理的 `requests` 与内存 `limits`；命名空间有 `ResourceQuota` | `kubectl get hpa` 指标正常读出 |
| **存储与容灾** | 多副本共享卷使用 RWX（NFS/NAS）或对象存储；有状态数据用 `StatefulSet` | PV `reclaimPolicy` 为 `Retain`（防误删） |
| **存储与容灾** | 制定数据库定期备份与**实际恢复演练**计划（如 Velero + mysqldump CronJob） | 近 30 天内有成功恢复验证记录 |
| **安全与隔离** | 零明文密码（使用 `Secret` / External Secrets + KMS 静态加密） | Git 仓库扫描零敏感信息 |
| **安全与隔离** | 配置最小权限 `ServiceAccount` + `securityContext`（非 root、只读根文件系统） | 符合 PSA `restricted` 或 `baseline` |
| **安全与隔离** | 部署 `NetworkPolicy` 限制数据库仅允许应用 Pod 访问，并显式放行 DNS | 非授权测试 Pod 访问 3306 超时被拒 |
| **流量与可观测** | `Gateway` + `HTTPRoute` 配置 HTTPS TLS 证书自动续期（cert-manager） | `curl https://` 证书链完整有效 |
| **流量与可观测** | 接入指标（Prometheus）、结构化日志（Loki/ELK）与关键告警（5xx/OOM/证书到期） | 告警渠道实测能收到通知 |
| **交付与回滚** | 纳入 Helm v4 Chart / Kustomize + GitOps 管理，明确一键回滚方案 | 演练 `helm rollback` 或 `git revert` |

---

## 18.4 规范清理顺序（先入口、再应用、后数据）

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

> 🚨 **防误删红线**
> `StatefulSet` 删除时**默认不会自动删除其创建的 PVC**（Kubernetes 特意设计的安全保护！）。确认彻底废弃数据后，才手动执行 `kubectl delete pvc` 或删除整个 Namespace；生产核心数据 PV 建议将回收策略设为 **`Retain`**。


---

## 18.5 深度走查：CRD 与 Operator 调和循环

前 18 章大部分时间我们在操作 Kubernetes **内置资源**（Pod、Deployment、Service、StatefulSet）。但在真实生产平台里，你一定会遇到 `Certificate`（cert-manager）、`Prometheus`（Prometheus Operator）、`MySQLCluster`、`Gateway`（Envoy Gateway）等**自定义资源**——它们的底层基石就是 **CRD + Operator**。

### 18.5.1 CRD：向 Kubernetes 注册“新名词”

**CRD（CustomResourceDefinition）** 允许你在不修改一行 Kubernetes 源码的前提下，把任意业务概念注册成 API Server 认识的一等公民对象，同样享受 RBAC 鉴权、Watch 机制、OpenAPI Schema 校验与 `kubectl` 原生操作：

```yaml
# 极简 CRD 示例：定义一个名为 Backup 的自定义资源
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: backups.db.example.com          # 规则：<plural>.<group>
spec:
  group: db.example.com
  names:
    kind: Backup                        # YAML 里的 kind
    plural: backups                     # URL 与 kubectl 复数名
    singular: backup
    shortNames: ["bk"]                  # 支持 kubectl get bk
  scope: Namespaced
  versions:
  - name: v1alpha1
    served: true
    storage: true
    schema:
      openAPIV3Schema:                  # API Server 端自动字段校验！
        type: object
        properties:
          spec:
            type: object
            required: ["targetService", "schedule"]
            properties:
              targetService: { type: string }
              schedule: { type: string }
              retentionDays: { type: integer, minimum: 1, maximum: 365 }
```

> **核心认知**：**CRD 本身只是“一张存进 etcd 的数据表结构”**。你 `kubectl apply` 创建了一个 `Backup` CR（Custom Resource）后，etcd 里确实存下了对象，但如果集群里没有运行监听它的控制器，什么事也不会发生！

### 18.5.2 Operator 调和循环（Reconciliation Loop）全景

**Operator = CRD（数据结构定义）+ 自定义控制器（领域运维大脑）**。它把资深 DBA / SRE 手工执行的“建主从、做故障转移、定期备份、签发续期证书、滚动升级”固化为一段永不疲倦的 Go/Python 控制循环程序：

```mermaid
flowchart TB
    USER["平台/业务人员\nkubectl apply Backup / Certificate CR"] --> API["kube-apiserver\nOpenAPI Schema 校验 → 存入 etcd"]

    subgraph OP["Operator 控制器 Pod（如 cert-manager / MySQL Operator）"]
        INF["① Informer / Reflector\nWatch API Server CR 与关联子资源变更"]
        EH["② Event Handler\n过滤 Add / Update / Delete 事件"]
        WQ["③ WorkQueue（限速去重队列）\n只存 namespace/name Key"]
        REC["④ Reconcile() 调和函数（必须幂等！）\n1. 读取当前 CR 的 spec（期望状态）\n2. 查询集群实际状态（Secret/StatefulSet/外部云 API）\n3. 计算差异并执行创建/更新/修复动作\n4. 更新 CR 的 status.conditions"]
        INF --> EH --> WQ --> REC
    end

    API -. "Watch 事件流" .-> INF
    REC -- "创建/更新子资源 & 回写 status" --> API
    REC -. "失败则指数退避重试\n（RequeueAfter）" .-> WQ

    style USER fill:#FFFBEB,stroke:#D97706
    style API fill:#EFF6FF,stroke:#326CE5,stroke-width:2px
    style OP fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style REC fill:#E0E7FF,stroke:#4F46E5,stroke-width:1.5px
```

**Reconcile（调和）函数的三大黄金法则**：

1. **面向状态（Level-triggered），而非面向事件（Edge-triggered）**：哪怕控制器重启漏掉了中间 10 次变更事件，只要重新读取“当前最新状态”并与 `spec` 对比，依然能收敛到正确结果。
2. **严格幂等（Idempotent）**：同一份 `Backup` CR 的 `Reconcile()` 被连续调用 1 次和 100 次，产生的最终状态必须完全一致，绝不会重复建出两个相同的 Secret 或 Job。
3. **快速失败与指数退避重试（Requeue）**：外部云 API 暂时超时？不要死循环阻塞，直接返回错误让 WorkQueue 按退避间隔自动重试，并将真实原因写入 `status.conditions`（方便用户 `kubectl describe` 排障）。

### 18.5.3 Operator 成熟度模型（Level 1–5）与 Helm 的分工

| 等级 | 名称 | 核心能力 | 典型示例 |
|:---:|:---|:---|:---|
| **Level 1** | 基础安装（Basic Install） | 自动化部署应用资源 | Helm 也能轻松胜任 |
| **Level 2** | 无缝升级（Seamless Upgrades） | 自动处理小版本与配置升级 | Helm + 简单 Hook |
| **Level 3** | 全生命周期（Full Lifecycle） | **应用级备份、故障恢复与主从切换** | MySQL / PostgreSQL Operator |
| **Level 4** | 深度洞察（Deep Insights） | 自动暴露指标、告警、日志与健康诊断 | Prometheus Operator |
| **Level 5** | 自动驾驶（Auto Pilot） | 根据负载自动扩缩、调优、自愈与异常修复 | 生产级云厂商托管 Operator |

> 🎯 **一句话区分 Helm 与 Operator**
> **Helm 解决“怎么把应用装上去和升级版本”**（部署态，无常驻大脑）；**Operator 解决“装上去之后怎么 7×24 小时自我运维”**（运行态，有控制循环）。实际生产中常用 **Helm 安装 Operator 控制器本身**（例如用 Helm 装 Envoy Gateway 和 cert-manager），再通过声明 **CR 对象**（`Gateway` / `Certificate`）驱动它们自动工作！


**CKA 实操排查 CRD / Operator 常用命令**：

```bash
kubectl get crd                                    # 查看集群所有 CRD
kubectl get crd | grep gateway                     # 筛选 Gateway API 相关 CRD
kubectl explain httproute.spec.rules.backendRefs   # 查 CRD 字段结构（依赖 openAPIV3Schema）
kubectl api-resources --api-group=gateway.networking.k8s.io
kubectl logs -n envoy-gateway-system -l control-plane=envoy-gateway --tail=50
```

---

## 18.6 实验演练指引

本章配套 [实验 11 “综合演练：WordPress 应用发布”](../manual/11-wordpress-app.md)（6 个 Lab）：

- **Lab 1（必做）**：MySQL 数据库——Secret + PVC + Service 数据层落地（§18.2.1）
- **Lab 2（必做）**：发布 WordPress——Deployment + env + PVC + readinessProbe（§18.2.2）
- **Lab 3（必做）**：水平扩展——多副本 + HPA（§18.2.4）
- **Lab 4（必做）**：外网域名发布（Gateway API / Envoy Gateway，保留 Ingress 退役对照）+ 全链路验证（§18.2.3 / §18.3.1）
- **Lab 5（必做）**：数据持久化验证 + 按序清理（§18.3.1 / §18.4）
- **Lab 6（可选·进阶）**：WordPress 生产化补配——PDB + ResourceQuota + livenessProbe + preStop（§18.2.4 / §18.3.2）

> 毕业检验标准：**不看实验手册，独立从零完成整套 WordPress 发布并能解释每一行核心配置的作用**，同时用 `kubectl get crd` 与 `kubectl describe` 熟悉 Envoy Gateway 控制器如何调和 `Gateway`/`HTTPRoute`。

---

## 本章小结

- **架构总装**：贯彻“数据与应用分离”——**Gateway API（Envoy Gateway）→ Service → WordPress Deployment（HPA/PDB/探针/preStop）→ NetworkPolicy → MySQL StatefulSet（Headless Service + `volumeClaimTemplates` + Secret）**
- **存储边界**：`local-path`（RWO）无法跨节点共享多副本；生产多副本共享附件必须选用 RWX（NFS/NAS）或对象存储
- **三层验证与上线 Checklist**：通不通（全链路）、丢不丢（删全部 Pod 重读 PVC）、够不够（HPA/PDB/EndpointSlice），上线前逐项核对高可用、存储备份、安全隔离与可观测性
- **规范清理**：严格执行“先入口与 HPA → 再应用与隔离 → 确认后才删 PVC → 最后删 Secret 与 Namespace”
- **CRD 与 Operator**：CRD 注册资源 Schema（数据结构），Operator 以 `Informer → WorkQueue → Reconcile()` 幂等调和循环赋予集群应用级自运维能力

**衔接下一章**：第 19 章 **CKA 考试指南**——全面对齐 2026/2027 新版考纲（v1.37→v1.38），把全书知识与 Gateway API、Helm/Kustomize、CRD/Operator 排查考点转化为考场实战得分能力。

## 思考题

1. 为什么 WordPress 前端可以多副本部署，而 MySQL 必须使用 StatefulSet 且教学环境保持单副本？

    > ✅ **查看参考答案**
    > WordPress 前端逻辑无状态，可随时水平扩容、滚动更新和重建；而 MySQL 是有状态数据库，依赖**稳定网络标识**（`mysql-0`）与**独立绑定的持久化存储（`volumeClaimTemplates`）**，即使单副本也必须用 StatefulSet（而非随机名字的 Deployment）（§18.2.1）。教学环境使用 `local-path` 且无主从复制配置，多副本会导致写冲突与数据不一致，因此保持单副本；生产高可用应使用主从复制/MGR、托管数据库或数据库 Operator。


2. 在教学演练中扩容 WordPress 到多副本后，它们往往全部调度在同一台节点上——原因是什么？生产如何解决？

    > ✅ **查看参考答案**
    > 因为 `local-path` 是节点本地存储，其访问模式为 **`ReadWriteOnce`（RWO，单节点挂载）**（§18.2.4）。所有 WordPress Pod 共享同一个 `wordpress-pvc`，必须调度到数据所在的同一台节点才能挂载该卷。生产解法有两种：① 改用支持 **`ReadWriteMany`（RWX）** 的共享存储（如 NFS / 云厂商 NAS / EFS）；② 将上传附件迁移至对象存储（S3 / OSS / GCS），让 WordPress Pod 彻底无状态并跨节点打散调度。


3. 验证“持久化”时，为什么要删除**全部** WordPress Pod 再读文件，而不是直接读正在运行的 Pod？

    > ✅ **查看参考答案**
    > 读取正在运行的 Pod 只能证明文件当前存在，它可能仍位于容器临时可写层或内存中，无法证明数据真的落在了外部持久卷上（§18.3.1）。删除全部 Pod 强制触发控制器重建全新容器，新 Pod 挂载原 PVC 后仍能读出 `persistence-ok`，才能严格验证“Pod 可随时死亡重建，业务数据绝不丢失”。


4. 清理应用时，为什么要“先删 Gateway/HTTPRoute 与 HPA，再删 Deployment 与 Service，最后删 PVC”？

    > ✅ **查看参考答案**
    > 先删 `HTTPRoute` / `Gateway` 可以立刻切断外部入口流量，避免后续删除后端时用户撞到 502/503 错误；先删 `HPA` 可以阻止自动扩缩器在销毁过程中继续发出扩缩噪声指令；再删工作负载与 Service 回收运行资源；最后**确认彻底不需要业务数据后**才手动删 PVC（在 `Delete` 回收策略下 PVC 删除等同物理销毁数据）（§18.4）。


5. 简述 **CRD** 与 **Operator** 的区别和协作方式，以及 Operator 的 `Reconcile()` 函数为什么必须满足幂等性？

    > ✅ **查看参考答案**
    > **CRD** 只是一份自定义资源的结构定义（Schema），注册到 API Server 后让你能用 `kubectl` 增删改查这类对象，但它本身不会执行任何操作；**Operator** 是监听这些 CR 并实施领域运维动作的自定义控制器（`Informer → WorkQueue → Reconcile()`）（§18.5.1–§18.5.2）。`Reconcile()` 必须**幂等**是因为控制器基于“面向状态”的水平触发模型，同一对象可能因事件重放、失败重试或控制器重启被反复调和；幂等性保证调用 1 次和 100 次结果完全一致，避免重复创建资源或造成状态震荡。


6. 为什么说“Helm 解决怎么装，Operator 解决装完怎么自我管理”？请结合 Envoy Gateway 或 cert-manager 举例说明。

    > ✅ **查看参考答案**
    > Helm 是**部署态包管理器**，负责把模板渲染并下发到集群（以及升级/回滚 Chart 版本），执行完即退出，不常驻感知运行状态；Operator 是**运行态自治大脑**，常驻集群持续调和用户声明的 CR（§18.5.3）。例如：生产中先用 **Helm 安装 cert-manager Operator**（部署态），此后业务只需提交 `Certificate` CR，**cert-manager 控制器**就会持续负责域名校验、自动签发 Secret 以及在到期前自动续期（运行态）。


> 🎯 **CKA 考点标注（全书综合运用 · 覆盖域 1–5）**
>
> - **综合实操**：本章把 Secret 注入、PVC / StorageClass、StatefulSet / Deployment、探针与优雅终止、PDB、HPA、**Gateway API（`Gateway` / `HTTPRoute`）**、**NetworkPolicy** 全部串联一遍，是考前最佳“综合体检”
> - **新增高频考点**：新版 CKA 已纳入 **CRD 与 Operator 排查**（`kubectl get crd`、`kubectl explain`、`kubectl api-resources`、定位 Operator 控制器 Pod 日志与 CR `status.conditions`）


---

# 第 19 章 CKA 考试指南（2026/2027 新版大纲）

> **版本基线**：Kubernetes v1.37→v1.38 · 新版 CKA ｜ **建议学时**：4 学时（技巧精讲 + 限时模拟） ｜ **前置章节**：第 16 章 · 第 17 章 · 第 18 章 ｜ **配套实验**：全书实验 01–14（重点 01/07/08/09/10/12/13） ｜ **CKA 考核域**：全部 5 域（及格线 66% · 120 分钟）

> 本章是**考前冲刺作战手册**——全面对齐 **2026/2027 新版 CKA（Certified Kubernetes Administrator）考试大纲（Kubernetes v1.37→v1.38 过渡）**。相比旧版教程，新版考纲显著提升了 **Gateway API（3–5 题高频）**、**Helm 与 Kustomize 实操**、**CRD / Operator 排查**与 **PSI 浏览器官方文档查阅策略**的权重。**CKA 是 100% 实操考试——“会查、手快、切换对集群、验证结果”决定通过率。**

## 学习目标

学完本章，你应该能够：

1. 准确掌握新版 CKA 的考试形式、PSI Secure Browser 环境规则与允许查阅的官方文档白名单
2. 熟练驾驭新版三大高频新增板块：**Gateway API**（含迁移与排障）、**Helm v4 / Kustomize** 与 **CRD / Operator 排查**
3. 按五大域对照考前冲刺速查表，完成 etcd 备份恢复、kubeadm 升级、RBAC、NetworkPolicy、存储与排障全链路覆盖
4. 配置极速答题环境（`kuberc` / shell alias / Vim / tmux / `dry-run` / `jsonpath` / `custom-columns`）
5. 避开 v1.37→v1.38 的高频版本与命令行参数陷阱，执行 4–6 周科学备考冲刺计划

---

## 19.1 新版 CKA 考试概览与环境规则

### 19.1.1 考试核心参数（2026/2027）

| 项目 | 规则说明 |
|:---|:---|
| **考试形式** | **100% 在线实操**（远程监考，在真实 Kubernetes 集群终端执行任务，无选择题） |
| **时长与题量** | **2 小时（120 分钟）**，通常 **15–20 道题**（常见 16–17 题，每题标明权重百分比） |
| **及格线与有效期** | **66%** 通过；证书有效期 **2 年**（报名费包含 1 次免费补考 + 2 次 Killer.sh 模拟） |
| **Kubernetes 版本** | **v1.37**（v1.38 已于 2026 年 12 月 16 日发布，LF 通常在发版后 4–8 周内切换，考前以官方 FAQ 为准） |
| **交付平台** | **PSI Secure Browser**（内嵌 Ubuntu Linux 远程桌面：终端 + 允许白名单的 Firefox 浏览器） |
| **评分机制** | 按集群最终状态与要求文件自动判分——**存在部分得分（Partial Credit）** |

### 19.1.2 PSI 浏览器允许查阅的官方资料（不再是“纯盲考”！）

新版考试环境并非完全断网盲考，PSI 远程桌面内置浏览器允许访问以下**官方白名单域名**（禁止打开外部搜索引擎结果或个人笔记）：

- `https://kubernetes.io/docs`（**支持站内搜索**，可查阅 YAML 示例与命令行参考）
- `https://kubernetes.io/blog`
- `https://helm.sh/docs`（Helm v4 / v3 文档参考）
- `https://gateway-api.sigs.k8s.io`（Gateway API 规范、`HTTPRoute` / `ReferenceGrant` 示例）
- 题面 Quick Reference 框内直接附带的官方链接

> 🎯 **查文档纪律：先用本地 `kubectl explain`，复杂 YAML 再翻浏览器**
> 浏览器开在远程桌面里，网络渲染略慢于本机。**简单字段（如探针、容忍、volumeClaimTemplates）优先敲 `kubectl explain`**，只需 1 秒；需要完整骨架（如 `NetworkPolicy`、`Gateway` + `HTTPRoute`、`ValidatingAdmissionPolicy`）再打开白名单文档直接复制模板修改！


### 19.1.3 远程桌面与多集群操作铁律

- **多集群上下文切换**：几乎每道题开头都给出类似 `kubectl config use-context k8s-c1-H`，**切错集群 = 整题 0 分**！
- **SSH 节点规则（禁止嵌套 SSH）**：需要上某节点执行 `kubeadm`、`systemctl` 或 `etcdctl` 时，先从 `base` 机 `ssh <node>`，做完务必 **`exit` 退回 `base` 机**，再 SSH 到下一题的节点；**绝对不要在 `base` 机上执行 `reboot`**！
- **快捷键差异**：终端内复制/粘贴是 **`Ctrl+Shift+C` / `Ctrl+Shift+V`**；浏览器内是 `Ctrl+C` / `Ctrl+V`；关闭浏览器标签页用 **`Ctrl+Alt+W`**（避免误触 `Ctrl+W` 触发浏览器拦截）。
- **预装工具**：任务节点通常预装 `kubectl`（带 `k` 别名与补全）、`jq`、`yq`、`curl`、`wget`、`tmux`、`vim`/`nano`。

---

## 19.2 新版三大高频增量考点专项速查 ⭐

2025 年 2 月改版后延续至今的新版 CKA 考纲，在传统运维题之外重点新增并强化了以下三大实操方向：

### 19.2.1 Gateway API 专项（3–5 题高频！）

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

### 19.2.2 Helm v4 与 Kustomize 实操考点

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


### 19.2.3 CRD 与 Operator 排查考点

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

## 19.3 五大域考前冲刺速查表（对齐全书 1–18 章 & 实验 01–14）

| 考核域（官方权重） | 必背高频考点与核心命令 | 对应教材 / 实验 |
|:---|:---|:---|
| **域 1：集群架构、安装与配置（25%）** | 控制面星型通信、核心端口（`6443`/`2379`/`10250`）；`kubeadm init/join` 与 `kubeadm token create --print-join-command`；**etcd 备份与恢复（必考）**；`kubeadm upgrade plan/apply`（v1.37→v1.38）；`kubeadm certs check-expiration/renew`；HA 控制面与外部/堆叠 etcd；**RBAC**（`create role/clusterrole/rolebinding` + `auth can-i`）；**Helm / Kustomize**；**CRD / Operator**；静态加密 `EncryptionConfiguration` | 第 2–3、11–14、17–18 章；实验 01、09、12、13 |
| **域 2：工作负载与调度（15%）** | Deployment 滚动更新/回滚（`rollout status/undo`）；DaemonSet / StatefulSet / Job / CronJob；**原生 Sidecar（`initContainers[].restartPolicy: Always`）**；探针三件套 + `preStop`；资源 `requests`/`limits` 与 **原地垂直扩缩（v1.38 GA）**；`nodeSelector` / 亲和与反亲和 / 污点容忍；`ConfigMap`/`Secret` 挂载；**HPA**（`kubectl autoscale --cpu=60%`） | 第 4–8 章；实验 02–06 |
| **域 3：服务与网络（20%）** | Service 四类型 + Headless + **`EndpointSlice`**；`kube-proxy`（`iptables`/`IPVS`/`nftables`）；**Gateway API（`GatewayClass`/`Gateway`/`HTTPRoute`/`ReferenceGrant` 3–5 题高频）**；存量 Ingress（`ingressClassName` + `tls`）与迁移；**NetworkPolicy**（严防 AND vs OR 短横线陷阱、Egress 放行 `53/UDP+TCP`）；CoreDNS 跨 ns 解析（`<svc>.<ns>.svc`） | 第 9 章；实验 07 |
| **域 4：存储（10%）** | PV / PVC 静态绑定（容量 / AccessMode / `storageClassName: ""` 匹配）；动态供应 **`StorageClass`**（默认类注解、`volumeBindingMode: WaitForFirstConsumer`、CSI）；`emptyDir` / `hostPath` / NFS 边界与回收策略（`Retain` vs `Delete`） | 第 10 章；实验 08 |
| **域 5：故障排查（30% · 第一重）** | 分层排障三板斧：`describe`（Events）/ `logs --previous` / `get events --sort-by=.lastTimestamp`；控制面故障（`/etc/kubernetes/manifests/*.yaml`、`/var/log/pods/`）；节点 `NotReady`（`systemctl status kubelet containerd`、`journalctl -u kubelet -f`）；`CrashLoopBackOff`（退出码 `137`/`143`/`1`）、`ImagePullBackOff`；Service 后端空、DNS 不通、PVC `Pending`、RBAC `Forbidden`、**Gateway API / Operator 故障** | 第 15–16 章；实验 10 |

> 💡 **分数权重真相：拿下域 5 + 域 1 = 锁定 55% 基本盘！**
> 备考最后两周，时间投入比例应当与官方权重对齐：**故障排查（30%）+ 集群运维与安装配置（25%）+ Gateway API 与网络（20%）= 75%**。把 [实验 10](../manual/10-troubleshooting.md)、[实验 12](../manual/12-cluster-maintenance.md) 与 [实验 07](../manual/07-network-and-service.md) 刷到闭眼敲命令的熟练度，通过考试就稳了大半。


---

## 19.4 极速答题技巧（把 2 小时榨出 3 小时效率）

### 19.4.1 开考前 2 分钟：一次性初始化环境（`alias` + `kuberc` + `vim`）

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

### 19.4.2 `--dry-run=client -o yaml` 骨架速成（禁止从零手写！）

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

### 19.4.3 `jsonpath`、`custom-columns` 与排序速查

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

### 19.4.4 `tmux` 分屏与 2 小时时间分配策略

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

## 19.5 常见版本陷阱与高频扣分项（v1.37→v1.38）

### 19.5.1 命令行与版本语法差异（对照旧教程必改！）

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

### 19.5.2 考场 7 大高频无声扣分项

1. **忘记加 `-n <namespace>`**：对象静默建在了 `default` 而非题目指定的命名空间。
2. **`selector` 与 Pod 标签拼写不一致**：Service 的 `EndpointSlice` 为空（`ENDPOINTS: <none>`），导致流量全挂。
3. **RBAC `apiGroups` 填错**：核心组资源（Pod、Service、ConfigMap、Secret、PVC）的 `apiGroups` 是 **`[""]`**（空字符串），不是 `["core"]` 或 `["v1"]`；Deployment 是 `["apps"]`。
4. **NetworkPolicy 短横线 `-` 写错**：同一个 `-` 下同时写 `namespaceSelector` 与 `podSelector` 是 **AND**，拆成两个 `-` 变成 **OR**；启用 `Egress` 时漏放行 `53/UDP` + `53/TCP` 导致 DNS 瘫痪。
5. **PV/PVC `storageClassName` 陷阱**：集群存在默认 StorageClass 时，若题目要求“静态绑定指定 PV”，必须在 PVC 中匹配 PV 的 `storageClassName`（无 SC 时显式写 **`storageClassName: ""`**）。
6. **镜像名与 Tag 抄错**：题目要求 `nginx:1.27` 就不要写成 `nginx` 或 `nginx:latest`（Tag 直接影响拉取策略与判分）。
7. **etcd 恢复后忘记等静态 Pod 重启或写错 `data-dir`**：务必确认恢复时修改了 `etcd.yaml` 中的 `--data-dir` 或已完整替换 `/var/lib/etcd` 且权限正确，最后用 `kubectl get nodes,pods -A` 实测恢复成功。

---

## 19.6 考场高频排障与 YAML 速写卡

### 19.6.1 域 5（30%）高频故障“症状 → 第一条命令 → 根因”速查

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

### 19.6.2 考场三大高频 YAML 速写骨架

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

## 19.7 4–6 周备考冲刺路线图与考前自检

```mermaid
flowchart TB
    W1["阶段一（第 1–2 周）：夯实体系\n通读教材第 1–18 章\n亲手完成实验 01–14（全流程）\n产出：个人高频命令与 YAML 速查笔记"]
    W2["阶段二（第 3–4 周）：按五大域限时刷练\n域 5（30%）→ 实验 10 反复限时排障\n域 1（25%）→ 实验 12 etcd 恢复 + kubeadm 升级\n域 3（20%）→ 实验 07 Gateway API + NetworkPolicy\n域 2 & 4 → 实验 02–05 & 08\n补充 → 实验 13 Helm/Kustomize + CRD 排查"]
    W3["阶段三（第 5–6 周）：全真模拟冲刺\n完成官方赠送的 2 次 Killer.sh 模拟（比真题更难）\n严格按 2 小时倒计时训练时间分配与跳题纪律\n考前 1 天：只过 §19.2 增量考点 + §19.5 陷阱清单"]

    W1 --> W2 --> W3

    style W1 fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style W2 fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
    style W3 fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

**考前终极自检清单（全打勾即可报名上考场）**：

- [ ] 不看笔记，8 分钟内独立完成一次 **etcd 快照备份与恢复**（含证书路径与重启验证）
- [ ] 不看笔记，10 分钟内完成 **`kubeadm` 控制面与 Worker 节点升级（v1.37→v1.38）** 完整流程
- [ ] 5 分钟内用 `Gateway` + `HTTPRoute` + `ReferenceGrant` 配通域名路径路由与权重分流，并会看 `Status.Conditions` 排障
- [ ] 3 分钟内写出精准的 **NetworkPolicy**（区分 AND/OR，Egress 放行 DNS）
- [ ] 熟练使用 `helm template` / `helm upgrade --install` / `kubectl apply -k` 与 `kubectl explain` 排查 CRD
- [ ] 限时 45 分钟独立通关 [实验 10 “故障排查”](../manual/10-troubleshooting.md) 全部故障场景
- [ ] 不看手册独立完成 [实验 11 “WordPress 综合演练”](../manual/11-wordpress-app.md) 全部必做 Lab
- [ ] 在 Killer.sh 模拟考中稳定达成 65%+（通常相当于真题 80%+ 水平）

**考前 24 小时准备清单**：

- [ ] 提前用官方链接完成 **PSI Secure Browser 系统兼容性检测**（摄像头、麦克风、网络带宽、关闭 VPN 与副屏）
- [ ] 准备有效实体身份证件（护照或含英文拼音的证件，姓名需与 Linux Foundation 报名账号完全一致）
- [ ] 清理桌面与周围环境（水杯需透明无标签，桌面无纸笔、手机与智能手表），提前 30 分钟登入候考室完成身份核验

---

## 本章小结

- **新版考试形式**：2 小时 15–20 道实操题（66% 及格），**PSI Secure Browser** 允许查阅 `kubernetes.io/docs`、`kubernetes.io/blog`、`helm.sh/docs` 与 `gateway-api.sigs.k8s.io`，严守多集群 `context` 切换与非嵌套 SSH 规则
- **三大高频新增板块**：**Gateway API**（`GatewayClass`/`Gateway`/`HTTPRoute`/`ReferenceGrant` 3–5 题）、**Helm v4 / Kustomize**、**CRD / Operator 排查**
- **五大域重心**：域 5 故障排查（30%）+ 域 1 架构配置（25%）+ 域 3 服务网络（20%）占总分 75%
- **效率武器**：开考 2 分钟配好 `alias` / `$do` / `vim`（及熟悉 v1.38 GA 的 `kuberc`），善用 `--dry-run=client -o yaml`、`custom-columns`、`tmux` 与“卡 5 分钟跳过”时间纪律
- **版本避坑**：牢记 `kubectl exec --`、`autoscale --cpu=60%`、`create token`、`apiGroups: [""]`、`storageClassName: ""`、WebSockets 流式通信与 Helm v4 参数重命名

> **结语**：本书的每一章与每一个实验，最终都指向同一个核心工程能力——**给你一个真实的生产 Kubernetes 集群，你能把它搭起来、把应用稳稳跑上去、把故障迅速查出来**。CKA 证书只是这个能力的注脚。祝你备考顺利，一次通关！

## 思考题（自测）

1. 在 PSI 远程桌面中，每道题开始前最先要做的两个动作是什么？允许打开哪些官方文档域名？

    > ✅ **查看参考答案**
    > 最先要做的两个动作：① 若题目指定节点，从 `base` 机 SSH 到目标节点（切记结束时 `exit` 回 `base`，禁止嵌套 SSH）；② 立即执行题面给出的 `kubectl config use-context <目标集群>` 并 `kubectl get nodes` 确认切对集群（§19.1.3）。新版 CKA 浏览器允许查阅四个官方白名单域名：**`kubernetes.io/docs`**（含站内搜索）、**`kubernetes.io/blog`**、**`helm.sh/docs`**、**`gateway-api.sigs.k8s.io`** 以及题面 Quick Reference 框内链接（§19.1.2）。


2. `HTTPRoute` 创建完成后一直不生效，用 `kubectl describe httproute` 排查时，`Accepted: False` 和 `ResolvedRefs: False` 分别指向哪类问题？

    > ✅ **查看参考答案**
    > **`Accepted: False`** 表示路由未能成功挂载到网关，常见原因是 `parentRefs` 中的 Gateway 名称或命名空间写错、Gateway 的 `allowedRoutes.namespaces` 未放行当前命名空间，或 `hostnames` 与监听规则冲突。**`ResolvedRefs: False`** 表示后端引用解析失败，常见原因是 `backendRefs` 中的 Service 名字或端口拼错，或跨命名空间引用 Service / TLS Secret 时**漏建了目标命名空间的 `ReferenceGrant`**（§19.2.1）。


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

    核心要点：`pods/log` 是子资源名，绑定 SA 时必须用 `--serviceaccount=<ns>:<sa>`（§19.3、§19.5.2）。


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

    **恢复**：① 临时移走 `/etc/kubernetes/manifests/kube-apiserver.yaml`（及 `etcd.yaml`）停止静态 Pod；② 执行 `ETCDCTL_API=3 etcdctl snapshot restore /backup/etcd-snapshot.db --data-dir=/var/lib/etcd-restore`；③ 更新 `etcd.yaml` 的 `volumes.hostPath.path` 指向新目录（或备份旧 `/var/lib/etcd` 后替换）；④ 放回 manifest 等待 kubelet 重建；⑤ 用 `kubectl get nodes,pods -A` 验证恢复成功（配套 [实验 12](../manual/12-cluster-maintenance.md)）。


5. 2 小时 17 道题，你在第 6 题（权重 4%）已经卡了 12 分钟还没查出来，应该怎么办？

    > ✅ **查看参考答案**
    > **立即 Mark 标记并果断跳过**！平均每题预算仅约 7 分钟，为一道 4% 的题继续恋战会挤占后面高权重题（例如 8%–10% 的故障排查与 etcd 题）的时间，极易导致整体崩盘（§19.4.4）。正确做法是先保住已做的部分配置（Partial Credit），把所有高把握题稳稳拿完后，利用剩余时间再回来攻坚。


6. 列出 6 个 **Kubernetes v1.37/v1.38（含 Helm v4）与旧版教程**的关键语法/生态差异。

    > ✅ **查看参考答案**
    > ① `kubectl exec -it pod -- bash` 必须使用 `--` 分隔命令；② `kubectl autoscale --cpu=60%` 替代已弃用的 `--cpu-percent`；③ `kubectl run` 不再支持 `--requests/--limits` 且只创建裸 Pod；④ `kubectl create token <sa>` 取代查询长期 SA Token Secret；⑤ `kubectl` 流式命令在 v1.38 默认且强制使用 **WebSockets**，`kuberc` 正式 GA；⑥ 社区 `ingress-nginx` 已于 2026-03 归档退役，转向 **Gateway API**；Helm v4 将 `--atomic`/`--force` 重命名为 `--rollback-on-failure`/`--force-replace`，且 `helm registry login` 仅接受纯域名（§19.5.1）。


> 🎯 **下一步：从认证走向生产**
> 完成 CKA 后，若想向应用开发或安全方向继续进阶：**CKAD** 侧重应用构建与多容器/Helm 交付（你已覆盖约 80% 内容）；**CKS** 侧重供应链安全、OPA/CEL 准入、Falco 运行时防护与网络零信任（衔接第 12–13 章）。愿这份指南助你顺利拿下认证、稳健驾驭生产集群！


---
