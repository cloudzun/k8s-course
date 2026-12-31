# 第 17 章 运行时威胁检测、审计溯源与应急取证

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA） · Falco 0.44 · containerd 2.4.x</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2.5h + 实验 2.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch16-supply-chain-security/">第 16 章 容器与软件供应链安全</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/17-runtime-security-forensics/">实验 17 运行时威胁检测、不可变性与应急取证</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKS 域 6（Monitoring, Logging and Runtime Security 20%）</span></div>
</div>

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

!!! abstract "核心认知"
    静态扫描抓的是“已知的坏东西”，运行时行为分析抓的是“**正在发生的异常动作**”。无论漏洞多隐蔽，只要进程想要读 `/etc/shadow`、拉起交互式 Shell、修改系统目录或发起异常外连，最终都必须向 Linux 内核发起**系统调用（Syscall）**——而内核永远无法被用户态进程绕过。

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

!!! warning "生产避坑"
    1. 每次修改 `/etc/falco/falco_rules.local.yaml` 后，**先执行校验命令再重启服务**：`falco -V /etc/falco/falco_rules.yaml -V /etc/falco/falco_rules.local.yaml`（新版亦支持 `falco --validate`），否则一个缩进错误就能让 Falco 静默启动失败、留下监控真空。
    2. 降噪时**切忌粗暴把整条规则设成 `enabled: false`**——正确的收敛维度是“特定命名空间 + 特定进程/镜像”，保留对其他全部业务 Pod 的监控覆盖。
    3. 警惕告警风暴中的“假阴性”：如果每天有 5,000 条未调优的 `NOTICE` 告警淹没群消息，值班人员很快会选择静音，真正的 `CRITICAL` 告警就会被彻底无视。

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

!!! info "排障关联"
    第 20 章排障排查的是“业务为什么挂了”，本章取证排查的是“业务为什么干了不该干的事”。二者共享 `crictl`、`nsenter`、`ss`、`jq` 这同一套工具底座，区别仅在于安全取证多了一条铁律：**先留证据快照，再做销毁止损**。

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

!!! warning "审计溯源三大常见陷阱"
    1. **`pods/exec` 成功返回码是 `101` 而非 `200`**：`kubectl exec` / `attach` / `port-forward` 会将连接升级为 WebSocket/SPDY 双向流，HTTP 状态码为 `101 Switching Protocols`；如果只筛选 `code == 200`，会完美漏掉全部容器入侵会话！
    2. **忽略轮转归档文件**：配置 `--audit-log-maxbackup` 后，早期入侵记录可能已滚动到 `audit-2026-xx-xx.log` 甚至 `.gz` 压缩归档中，排查跨天时间线需结合通配符或 `zcat` 联合检索。
    3. **未配 `omitStages` 导致双倍记录**：若历史集群未设置 `omitStages: ["RequestReceived"]`，同一请求会同时出现 `RequestReceived`（无状态码）和 `ResponseComplete` 两条记录，可在 `jq` 条件里追加 `.stage == "ResponseComplete"` 去重。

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

!!! tip "生产溯源建议"
    生产集群切勿仅把审计日志留在单台控制面节点的本地磁盘上——攻击者若拿到控制面宿主机权限可能直接清空本地文件。应通过采集代理将 JSON 审计流**实时异步外发**至独立只读权限的 SIEM 或对象存储归档（同时保持 `--audit-log-maxage`、`--audit-log-maxbackup`、`--audit-log-maxsize` 本地轮转防爆盘）。此外，别忘了利用 **`stage == "ResponseComplete"`** 过滤条件消除重复条目（如未配置 `omitStages: ["RequestReceived"]` 的老集群）。

---

## 17.6 真实生产应急演练微案例

!!! failure "真实生产排障微案例：业务容器内意外拉起 Shell 读取 `/etc/shadow` 并发起可疑公网外连"
    **现象**：凌晨 02:14，某电商核心命名空间 `prod` 连续触发 3 条 Falco 告警（间隔不到 8 秒）：

    1. `WARNING`：`Terminal shell in container` —— Pod `checkout-web-7d9c6` 内的 `nginx` 进程意外派生出 `/bin/sh`；
    2. `WARNING`：`Read Sensitive Auth File in Container` —— 同一容器内进程以 `uid=0` 尝试读取 `/etc/shadow`；
    3. `CRITICAL`：`Unexpected Outbound Connection` —— 同一容器向一个非业务白名单的公网 IP 非常规高位端口发起出站 TCP 连接。

    **排查与取证证据链（严格执行“隔离 → 保留证据 → 溯源 → 根除”）**：

    1. **立即隔离止血（不删 Pod）**：确认该 Pod 位于 `node2` 后，值班工程师先为其追加隔离标签 `security.example.com/quarantine=true`（使其立即脱离 `Service` 负载均衡并命中预先下发的“全阻断”`NetworkPolicy`），阻断其继续向公网外传数据或横向探测集群内部组件，同时保留容器现场。
    2. **节点级现场取证**：SSH 登录 `node2`，通过 `crictl ps` 找到该容器 ID 并用 `crictl inspect` 提取宿主机 PID（例如 `48219`）；查看 `/proc/48219/cmdline` 与 `ps -ef` 子进程树，确认存在异常后台子进程；执行 `lsof -nP -p <pid>` 与 `nsenter -t 48219 -n ss -tupn` 核实其已建立的异常外连目标 IP 与打开的临时文件；检查 `/proc/48219/environ` 与挂载目录确认容器是否挂载了高危自动 Token。
    3. **跨层溯源（联动 API Server 审计日志）**：在控制面使用 `jq` 检索 `/var/log/kubernetes/audit.log` 中 `02:00–02:20` 针对 `prod/checkout-web-7d9c6` 的 `pods/exec`、`secrets` 读取与 `403` 记录。结果显示：**无任何 `pods/exec` 记录**（排除内部账号误操作/凭据盗用），而同一时间段该容器因 `automountServiceAccountToken` 未关闭，挂载的默认 SA 凭据虽存在但未能越权读到其他命名空间 Secret（审计日志出现多条 `403` 记录）。结合应用访问日志，定位初始入口为某公开接口暴露了未打补丁的依赖组件漏洞。
    4. **根除与防复发**：
        - 对受影响工作负载执行镜像重建与安全补丁升级，并确认所有可能出现在该容器环境变量或挂载卷中的数据库密码、API Key 全部完成轮换；
        - 按第 17.4 节基线改造该 Deployment：启用 `readOnlyRootFilesystem: true` + 最小 `emptyDir`（`/var/cache/nginx`、`/tmp`）、`runAsNonRoot: true`、`allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]`、`automountServiceAccountToken: false`；
        - 将基础镜像替换为无 Shell、无包管理器的精简镜像，并在 `prod` 命名空间补齐默认拒绝的 Egress `NetworkPolicy`（仅放行 DNS 与必需内网数据库/第三方域名），同时在 CI 中新增 Trivy 漏洞扫描与每日定时基线审计。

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

    ??? success "查看参考答案"
        静态扫描与准入控制解决的都是“启动前是否允许部署”的问题，无法覆盖三类运行期风险：① **零日漏洞**（CVE 尚未公开收录时扫描器报零漏洞，但运行期仍会被利用）；② **合法凭据滥用**（攻击者盗用合法 kubeconfig 或 `pods/exec` 权限操作，准入校验会正常放行）；③ **运行期状态漂移**（启动后通过漏洞写入脚本或拉取未知工具）。Falco 在内核态直接观察真实系统调用，能够及时捕获这些异常行为（§17.1.1）。

2. Falco 0.44 为什么默认推荐 `modern_ebpf` 引擎而不是传统的内核模块（`kmod`）？在什么场景下你会考虑叠加或改用 Tetragon？

    ??? success "查看参考答案"
        `modern_ebpf` 基于 CO-RE 技术直接内嵌在 Falco 二进制中，在 Linux 5.8+ 内核（如 Ubuntu 24.04 默认 6.8 内核）上**无需编译内核模块、无需内核头文件、无需 init 容器即可运行**，升级与运维复杂度极低且对内核稳定性更友好（§17.1.2）。如果集群已经部署了 Cilium 作为 CNI，且安全团队具备成熟的策略灰度测试流程，需要**在内核态直接阻断/终止异常进程（如实时 `SIGKILL`）**而不仅仅是事后告警时，可以考虑叠加或引入 Tetragon（§17.1.3）。

3. 为什么绝对不能直接修改 `/etc/falco/falco_rules.yaml`？如果想给一条噪声很高的默认规则增加白名单例外，推荐的做法是什么？

    ??? success "查看参考答案"
        `/etc/falco/falco_rules.yaml` 属于官方默认规则文件，在软件包升级或 `falcoctl` 规则制品自动更新时会被整体覆盖，导致自定义改动丢失（§17.2）。推荐做法是在 `/etc/falco/falco_rules.local.yaml`（或 Helm `customRules`）中使用 **`override:`** 语法（例如 `condition: append`）对目标规则追加精准的白名单例外（如限定特定 `k8s.ns.name` 与 `proc.name`），切勿直接把整条规则 `enabled: false`，且重启前务必先用 `falco -V` / `--validate` 校验语法（§17.2.4）。

4. 收到“某业务 Pod 疑似被入侵并发起异常外连”的告警后，为什么不能第一时间执行 `kubectl delete pod`？正确的四步响应顺序及节点级取证工具链路是什么？

    ??? success "查看参考答案"
        直接删除 Pod 会瞬间销毁容器进程内存、打开的文件描述符、网络连接现场和临时落盘文件，导致无法确认攻击入口、失窃数据与横向波及范围，攻击者随后仍会通过相同漏洞再次入侵新 Pod（§17.3.2）。正确顺序是 **隔离 → 保留证据 → 溯源 → 根除**（先打隔离标签 + 全阻断 NetworkPolicy 止血）。节点级取证链路为：`crictl ps` / `crictl inspect` 映射宿主机 PID → `/proc/<pid>/cmdline`、`exe`、`environ`、`cwd`、`fd`（零侵入快照）→ `lsof -nP -p <pid>` → `ss -tupn`（或 `nsenter -t <pid> -n ss -tupn`）→ 必要时短时 `strace -p <pid>`（§17.3.3）。

5. 给一个运行 Nginx 或 Java 的生产容器开启 `readOnlyRootFilesystem: true` 后启动报错提示无权写 `/tmp` 或缓存目录，应该如何正确修复？为什么还要配合移除容器内的 Shell 与包管理器？

    ??? success "查看参考答案"
        正确修复方式是**保持 `readOnlyRootFilesystem: true` 不变**，仅针对应用运行确实需要的可写路径挂载带配额限制（`sizeLimit`）的独立 `emptyDir` 卷（如 `/tmp`、`/var/cache/nginx`），不要回退为可写根文件系统，也不要把可写卷挂到可执行目录（§17.4.1）。配合移除 Shell、包管理器及 `curl`/`nc` 等工具（终极形态为 Distroless / Scratch），可以防止攻击者在获得代码执行能力后利用系统自带工具下载恶意载荷或发起交互式横向攻击（§17.4.2）。

6. 在使用 `jq` 排查 `/var/log/kubernetes/audit.log` 时，为什么重点关注 `responseStatus.code == 403` 与 `objectRef.subresource == "exec"`？如果审计日志里没有查到目标 Pod 的 `pods/exec` 记录，说明什么？

    ??? success "查看参考答案"
        大量 `403 Forbidden` 往往暴露了攻击者利用失窃凭据正在做权限枚举与越权探测；而 `pods/exec` 则能精准锁定是否有用户或 ServiceAccount 通过控制面进入容器执行了交互式命令（§17.5.2）。如果在确认审计策略已开启 `pods/exec` 规则且时间窗口无误的前提下仍无 `pods/exec` 记录，则基本可以排除“通过 Kubernetes API 进入容器”，应优先排查**业务应用自身暴露的远程代码执行漏洞、第三方依赖组件漏洞或宿主机侧入口**（如 §17.6 微案例）。

!!! tip "CKS 考点标注（域 6：Monitoring, Logging and Runtime Security 20%）"

    - **域 6 全部 5 项官方考点覆盖**：
        1. **行为分析检测恶意活动（Falco）**：安装/启动 Falco（`modern_ebpf`）、编写与覆盖 `falco_rules.local.yaml`、严格按考题指定格式输出 `%evt.time,%user.uid,%proc.name,%k8s.pod.name` 等字段；
        2. **发现攻击阶段与不良行为者**：识别异常进程派生、敏感文件读取、异常外连等跨阶段信号；
        3. **分析运行期系统并定位恶意进程**：熟练使用 `crictl ps/inspect`、`ps`、`/proc/<pid>/*`、`lsof`、`strace -p`、`ss -tupn` 在节点上定位 PID 并隔离/缩容对应工作负载；
        4. **确保容器运行时不可变性**：排查特权与可变容器，配置 `readOnlyRootFilesystem: true` + 最小 `emptyDir`、非 root、去特权与精简镜像；
        5. **配置与分析审计日志**：与第 14 章衔接，熟练编写 `audit-policy.yaml`（`secrets` 只记 `Metadata`、`omitStages` 降噪）并用 `jq` 快速从 JSON `audit.log` 溯源。
    - **考场时间陷阱**：① 修改 Falco 规则后务必重启服务并验证日志确实有新告警输出；② 修改 `kube-apiserver.yaml` 挂载审计策略前先备份到 `/tmp/`，缩进报错立刻查 `/var/log/pods` 与 `crictl logs`；③ 节点排障定位 Pod 时别忘了 `kubectl get pod -o wide` 先确认 Pod 落在哪台 Node 再 SSH 过去！
