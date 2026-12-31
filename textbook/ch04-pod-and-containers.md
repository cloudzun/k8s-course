# 第 4 章 Pod 与容器

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（原生 Sidecar GA · Pod 级 resources GA）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2.5h + 实验 2.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch02-kubernetes-overview-and-architecture/">第 2 章</a> · <a href="../ch03-cluster-installation-and-configuration/">第 3 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/04-pod/">实验 04 解析 Pod 与多容器协作（14 个 Lab）</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 2（15%）· 域 5（30%） / CKAD 域 1（20%）· 域 3（15%）</span></div>
</div>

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

!!! abstract "核心认知"
    因为 **Pod IP 属于 `pause` 沙箱容器**，所以只要 `pause` 沙箱还在，即使主业务容器崩溃重启十次，**Pod IP 也纹丝不动**；反过来，一旦删除整个 Pod，沙箱销毁，所有内部容器一并消亡。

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

!!! warning "生产避坑：严禁在生产环境使用 `:latest`"
    使用 `:latest` + 默认 `Always` 会带来两大灾难：① 不同时间扩容出来的 Pod 可能跑着不同代码版本，故障无法复现；② 若外部镜像仓库抖动或凭据临时过期，即便节点本地已有缓存，新重启的 Pod 也会直接卡死在 `ImagePullBackOff`。**生产铁律：使用不可变语义化版本号（甚至 `@sha256:...` digest）+ `IfNotPresent`。**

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

!!! failure "真实生产排障微案例：滚动更新高峰期稳定爆出一小撮 502 错误"
    **现象**：某电商 API 服务每次执行滚动更新（即便已经配了 `maxUnavailable: 0` + `readinessProbe`），监控面板都在更新瞬间出现数十个 HTTP `502 Bad Gateway` 尖刺，持续约 2–3 秒。
    **根因**：该服务未配置 `preStop` 钩子，且业务代码捕获 `SIGTERM` 后立刻调用 `server.Close()` 关停监听端口。旧 Pod 被标记 `Terminating` 的同时，部分节点的 `kube-proxy` 与网关尚未同步完最新的 `EndpointSlice`，在途新请求依然被转发到了已经关端口的旧 Pod。
    **修复**：为容器补充 `lifecycle.preStop.exec.command: ["/bin/sh", "-c", "sleep 8"]`，并将 `terminationGracePeriodSeconds` 设为 `45`，应用端配合平滑 Drain（停止接受新连接但处理完存量请求）。再次高峰期滚动更新，502 错误归零。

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

    ??? success "查看参考答案"
        CPU 属于**可压缩资源**，超出 `limits.cpu` 时 cgroups v2 只会进行节流（throttling），容器运行变慢但不会死亡；内存属于**不可压缩资源**，超出 `limits.memory` 会立即触发内核 **OOM Killer（`SIGKILL`，退出码 `137`）**直接杀掉进程，没有任何“慢一点”的缓冲（§4.5.1）。更严重的是，若不设内存 `limits`，单个内存泄漏容器甚至可能耗尽整台节点内存并波及同节点所有正常 Pod，因此内存 `limits` 是生产底线。

2. 一个 Java/AI 应用冷启动需要 90 秒，直接配默认参数 `livenessProbe` 会发生什么灾难？`startupProbe` 怎么解决？

    ??? success "查看参考答案"
        `livenessProbe` 默认 `initialDelaySeconds: 0`、`periodSeconds: 10`、`failureThreshold: 3`，也就是大约 30 秒没响应就会被判定失败，于是 90 秒才能启动的应用会被反复误杀重启，陷入无限 `CrashLoopBackOff`。加上 **`startupProbe`**（例如 `periodSeconds: 10`、`failureThreshold: 12`，最多宽限 120 秒）后，启动阶段仅检查 `startupProbe`，通过之后才激活 `liveness` 与 `readiness`，彻底终结慢启动误杀（§4.4.2）。

3. 在 `preStop` 钩子里写 `sleep 5~10` 的真正目的何在？如果业务本身还需要 60 秒排空长连接，要同步修改哪个字段？

    ??? success "查看参考答案"
        Pod 删除时，“网络面异步更新 `EndpointSlice` / 内核转发规则”与“容器面执行终止流程”是**并行发生**的。`preStop` 是阻塞式钩子，`sleep 5~10` 用来留出时间窗口让网络规则先摘除旧 Pod IP、停止接收新请求，再发 `SIGTERM` 让应用处理存量连接，避免出现 502（§4.4.4）。若业务收尾需要 60 秒，必须把 **`terminationGracePeriodSeconds`**（默认 30s）调大到至少 `75~80` 秒（覆盖 `preStop` + 应用排空时间），否则超时后会被 `SIGKILL` 强杀。

4. 普通 Init 容器与**原生 Sidecar 容器（`initContainers[].restartPolicy: Always`）** 有什么本质区别？后者解决了传统 Sidecar 的哪些痛点？

    ??? success "查看参考答案"
        普通 Init 容器在主容器前串行运行、**跑完即 `exit 0` 退出**；原生 Sidecar 虽然同样写在 `initContainers` 中，但声明了 `restartPolicy: Always`，它会在后续 Init 与主容器之前启动并等待探针就绪，随后**长期伴随主容器并行运行**（§4.3.3）。它一举解决了传统 `containers[]` Sidecar 的三大硬伤：① 无法保证代理先于主容器启动；② Job 场景下主容器已 `Completed` 但 Sidecar 永不退出导致 Job 卡死；③ 优雅终止时主容器与 Sidecar 同时退出导致收尾丢流/丢日志。

5. 在多容器 Pod 中，为什么 Kubernetes v1.38 转正（GA）的 **Pod 级 `resources`** 比逐容器硬切配额更合理？

    ??? success "查看参考答案"
        传统逐容器配额迫使运维为每个 Sidecar 单独预估并锁死 `requests`/`limits`——估小了容易在日志/流量尖峰时被 OOMKilled，估大了又长期闲置形成资源碎片。Pod 级 `spec.resources` 在调度与 cgroups v2 层面建立了一个**Pod 共享预算池**，主容器与原生 Sidecar 可在总量护栏内错峰借用彼此空闲的 CPU 与内存，显著提升资源利用率并降低 OOM 误杀率（§4.5.3）。

6. 只设内存 `requests` 不设 `limits` 在生产环境有什么风险？QoS 三个等级决定什么？

    ??? success "查看参考答案"
        `requests` 只参与调度选节点，**运行时没有任何硬上限限制**；一旦发生内存泄漏，容器会无限蚕食节点剩余内存直到拖垮宿主机或触发节点级驱逐，连累同节点健康服务。QoS（`Guaranteed` / `Burstable` / `BestEffort`）则决定当节点资源告急时 `kubelet` **按什么先后顺序驱逐 Pod**——`BestEffort` 最先被杀，`Guaranteed`（`requests == limits`）最后被杀（§4.5.2）。

7. 镜像使用 `:latest`（或省略 tag）时，Kubernetes 默认使用什么拉取策略？带来什么生产风险？

    ??? success "查看参考答案"
        默认使用 **`Always`**（每次启动都连接镜像仓库校验 digest）（§4.2.1）。风险有二：① `:latest` 是移动靶，不同时间重启或扩出的 Pod 可能跑着不同代码版本，难以复现与回滚；② 仓库抖动或凭据失效会导致新 Pod 即使本地有缓存也卡在 `ImagePullBackOff`。规避原则：生产永远使用不可变明确版本号 tag + `IfNotPresent`。

8. 业务容器只输出自定义格式的文本日志，同时需要连接后端多地加密数据库，在不修改主应用代码的前提下，应该分别引入哪种多容器模式？为什么？

    ??? success "查看参考答案"
        ① 转换自定义文本日志为平台统一 JSON/指标格式 → **Adapter（适配器模式）**，通过共享 `emptyDir` 读取主容器输出并完成格式标准化（§4.1.3）；② 代理后端加密数据库 → **Ambassador（大使模式）**，主容器仅连接 `127.0.0.1:<本地端口>`，由代理容器屏蔽拓扑、TLS/mTLS 与鉴权细节。两者在 Kubernetes v1.38 中均可声明为**原生 Sidecar（`initContainers[].restartPolicy: Always`）** 以保障先启后退。

!!! tip "CKA / CKAD 考点标注（CKA 域 2 15% · 域 5 30% / CKAD 域 1 20% · 域 3 15%）"

    - **必考配置**：三探针（`startup`/`readiness`/`liveness`）参数与区别、`requests`/`limits` 与 **Pod 级 `resources`（v1.38 GA）**、**原生 Sidecar（`initContainers[].restartPolicy: Always`）**、`imagePullPolicy`、`command`/`args` 覆盖、`restartPolicy`
    - **CKAD 多容器设计模式**：**Sidecar / 原生 Sidecar / Adapter / Ambassador** 选型与实现（共享 `emptyDir` 卷做日志收集与格式转换、`localhost` 本地端口代理、`kubectl logs <pod> -c <container>`）
    - **必考命令**：`kubectl run --command -- <cmd>`、`kubectl logs <pod> -c <container> -p`（查看上次崩溃日志）、`kubectl describe pod`（查 `Events` / `Exit Code` / `OOMKilled`）
    - **高频排障**：`CrashLoopBackOff`（退出码 `137` OOM vs 探针误杀）、`ImagePullBackOff`（镜像名/tag/`imagePullSecrets`）、`PodInitializing`（Init 容器失败或原生 Sidecar 探针未过）、滚动更新瞬间 502（缺 `preStop`）。
