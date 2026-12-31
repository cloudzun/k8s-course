# 第 20 章 故障排查与可靠性工程

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">6 学时（理论 2.5h + 实验 3.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch04-pod-and-containers/">第 4 章</a> · <a href="../ch09-internal-networking-service-dns/">第 9 章</a> · <a href="../ch10-gateway-ingress-and-networkpolicy/">第 10 章</a> · <a href="../ch19-observability-monitoring-logging-events/">第 19 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/20-troubleshooting/">实验 20 故障排查与可靠性演练（8 个 Lab）</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">CKA 考核域</span><span class="k8s-meta-value">域 5 故障排查（30% · 最高权重）</span></div>
</div>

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

!!! tip "CKA 考点：看到 `CrashLoopBackOff` 记住“三看”"
    一看 `kubectl logs <pod> --previous`（如果完全无输出，多半是刚启动就退出了或被 OOM 秒杀）；二看 `kubectl describe pod <pod>` 的 `Last State`（`Exit Code` 与 `Reason: OOMKilled`）；三看 `command` / `args` 与 ConfigMap/Secret 注入是否正确。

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

!!! failure "真实生产排障微案例：容器日志打满磁盘触发 `DiskPressure` 连环驱逐"
    **现象**：某个夜间批处理任务上线后，`worker-03` 上的 20 多个无关业务 Pod 突然成批变为 `Evicted`，新调度过来的 Pod 很快又被驱逐。
    **根因**：批处理程序把未轮转的 `DEBUG` 日志写进了 `emptyDir`（未使用 `sizeLimit`），节点根分区磁盘占用超过 85%，触发 `kubelet` 的 `nodefs.available<15%` 驱逐阈值，节点标出 `DiskPressure: True` 并按 QoS（先 `BestEffort`、再 `Burstable`）无差别驱逐 Pod 腾空间。
    **修复**：临时清理大文件与无用旧镜像（`crictl rmi --prune`）使节点解除 `DiskPressure`；根治措施为日志改写 `stdout/stderr`（由运行时自动轮转）、给 `emptyDir` 显式设 `sizeLimit`，并配置 Prometheus `node_filesystem_avail_bytes` 预测性告警（剩余 `< 20%` 预警）。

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

!!! abstract "核心认知：排障速度来自“少猜多证”"
    新手排障往往花 80% 时间在“我觉得可能是某处错了，改一下试试”；资深 SRE 把 80% 时间花在“**用最精准的一条命令证伪 90% 的可能**”，找到唯一证据后再做一次最小修复。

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

!!! failure "真实生产故障复盘案例：发版期间 order-api 连续 14 分钟高比例 502 与级联 OOM"
    **① 事件概要**：2026-11-18 14:12–14:26（共 **14 分钟**），`prod` 命名空间核心 `order-api`（原 6 副本）在日常发版期间出现 502 错误率飙升至 **18.4%**，影响下单请求约 2,400 笔；消耗当月 Error Budget（21.6 分钟）的 **65%**。

    **② 精确时间线（UTC+8）**：

    - `14:12`：CI/CD 执行 `helm upgrade` 发布 `order-api:v2.8.0`，新镜像启动预热变慢（需 28s）。
    - `14:13`：滚动更新启动，新 Pod 因缺少 `preStop` 且旧 Pod 被快速终止，Gateway 仍向旧 Pod IP 转发产生首批 502。
    - `14:15`：新版本中引入的本地缓存未设上限，高峰流量下 2 个新副本内存突破 `1Gi` 触发 `OOMKilled`（退出码 `137`），陷入 `CrashLoopBackOff`。
    - `14:17`：Prometheus 触发 P0 告警；值班 SRE 按“**先恢复再排查**”铁律立即执行 `kubectl rollout undo deployment/order-api -n prod` 回滚至 `v2.7.9`。
    - `14:26`：全部 6 个旧版副本就绪并扛稳流量，5xx 错误率归零，故障恢复。

    **③ 根因分析（5 Whys）**：

    1. **为什么发版即出现 502？** → 旧 Pod 收到 `SIGTERM` 后立刻停服务，但 Gateway/内核规则摘除尚未完成（竞态窗口）；且新 Pod 缺 `startupProbe`。
    2. **为什么紧接着大规模雪崩？** → `v2.8.0` 2 个新副本发生 `OOMKilled` 退出，剩余副本瞬间承载翻倍流量进一步加剧抖动。
    3. **为什么新版本 OOM 没在上线前发现？** → Staging 环境压测流量仅为生产的 1/10，未触发本地缓存膨胀。
    4. **为什么故障持续了 14 分钟？** → 自动发布流水线未开启金丝雀灰度（仅 100% 滚动推进）与自动错误率回滚。
    5. **系统性缺口是什么？** → 缺少统一上线基线校验（未强制检查 `preStop` / `startupProbe` / 金丝雀门禁）。

    **④ 闭环改进措施（Blameless，对事不对人）**：

    - **补齐优雅终止基线**（Owner：平台组 / Deadline：11-25）：所有核心 Deployment 模板增加 `preStop: sleep 5`、`terminationGracePeriodSeconds: 60` 与 `startupProbe`，并纳入 CI 准入策略检查（`ValidatingAdmissionPolicy`）。
    - **修复缓存并补压测**（Owner：订单研发 / Deadline：11-28）：为本地缓存设置最大条数与 TTL 淘汰；Staging 按生产 1.2× 峰值流量跑通回归压测。
    - **引入渐进式发布**（Owner：SRE / Deadline：12-10）：基于 Envoy Gateway `HTTPRoute` 权重分流接入 5% → 25% → 100% 金丝雀发布，错误率 > 1% 自动回滚。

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

    ??? success "查看参考答案"
        严格从外层往内层二分排查（§20.1.1、§20.2.4）：① 先确认承载该应用的 **Node 层**全为 `Ready`；② **Pod 层**：`kubectl get pods -o wide` 确认副本处于 `Running` 且 `READY` 为 `1/1`（503 极常见于 `readinessProbe` 失败被摘除）；③ **网络层**：查 `kubectl get endpointslice -l kubernetes.io/service-name=<svc>` 看后端是否为空（为空优先核对 `selector` 标签拼写与探针状态），再验证 Service `targetPort`、CoreDNS `nslookup`、Gateway `HTTPRoute`（`Accepted`/`ResolvedRefs`）与 NetworkPolicy；④ **容器层**：查看 `kubectl logs` 与 `describe` 核对应用报错，始终遵守“一次只改一个变量”。

2. `kubectl logs <pod>` 和 `kubectl logs <pod> --previous` 的核心区别是什么？什么场景必须加 `--previous`？

    ??? success "查看参考答案"
        `kubectl logs <pod>` 只读取**当前正在运行（或最近一次）容器实例**的标准输出；`kubectl logs <pod> --previous`（`-p`）读取**上一个已退出/崩溃容器实例**的日志（§19.3.1、§20.2.3）。在 `CrashLoopBackOff` 场景下，容器反复崩溃重启、当前实例往往刚启动或空输出，**必须加 `--previous` 才能看到导致上次崩溃的真实报错堆栈**。

3. `CrashLoopBackOff` 中退出码 `137` 和 `143` 分别意味着什么？应该怎么进一步确认？

    ??? success "查看参考答案"
        `137` = `128 + 9`（`SIGKILL`），通常是**内存超限触发 `OOMKilled`** 或优雅终止超时被强杀；`143` = `128 + 15`（`SIGTERM`），表示容器收到了优雅终止信号（可能是正常滚动更新/缩容，也可能是 `livenessProbe` 失败触发重启）（§20.2.3）。确认方式：`kubectl describe pod <pod>` 查看 `Last State.Terminated.Reason` 是否为 `OOMKilled` 以及 `Events` 段是否有 `Killing` / `Unhealthy`；同时结合 `kubectl top pod` 或 Grafana Working Set 曲线确认内存是否贴近 `limits`。

4. “报错信息就是答案”——请举出 3 个 Kubernetes 经典报错，说明它们各自直接指出了什么问题。

    ??? success "查看参考答案"
        ① `manifest not found`（`ImagePullBackOff` Events）：镜像名称或标签拼错，或仓库中确实没有该镜像；② `no persistent volumes available` / `unbound immediate PersistentVolumeClaims`：没有满足容量、访问模式或 `storageClassName` 的 PV；③ `exceeded quota`：命名空间 `ResourceQuota` 资源配额耗尽（§20.1.3、§20.4）。同理，`Insufficient cpu/memory` 直指节点可分配资源不足，`Forbidden` 直指 RBAC 授权缺失。

5. 滚动更新要做到真正“零中断”，除了 `maxUnavailable: 0` 和 `maxSurge: 1`，还需要配合哪些关键配置？

    ??? success "查看参考答案"
        ① 新 Pod 必须配置真实的 **`readinessProbe`**（否则是“盲更新”，新 Pod 未就绪就停旧 Pod 仍会中断）；② 配置 **`preStop` 钩子（如 `sleep 5`）与足够的 `terminationGracePeriodSeconds`**，覆盖“摘流量同步延迟”消除下线 502 竞态（§20.5.1–20.5.2）；③ 节点集群须预留容纳 `maxSurge` 副本的空闲算力。

6. 为什么说“PDB 只管自愿中断”？物理节点突然断电宕机时，谁在保护业务？

    ??? success "查看参考答案"
        PDB 仅在管理员或自动化工具调用 **Eviction API**（如 `kubectl drain`、集群升级、节点缩容等**自愿中断**）时介入校验 `ALLOWED DISRUPTIONS`（§20.5.3）。节点物理宕机、内核崩溃、OOM 属于**非自愿中断**，不经过 Eviction API，PDB 无法阻止。此时保护业务的是**多副本 + 跨节点/跨 AZ 拓扑分散 + 控制器自愈重建**（节点 `NotReady` 超过默认 300s 容忍期后控制面驱逐并在健康节点重建 Pod）。

7. 精简镜像（无 `curl`/`nslookup`/`sh`）在集群内出现网络不通，在不 SSH 登录节点的前提下应该如何排查？

    ??? success "查看参考答案"
        使用 **`kubectl debug`**：① 优先向目标运行中 Pod 注入带全套工具的**临时容器**（`kubectl debug -it <pod> --image=nicolaka/netshoot --target=<容器名> -- sh`），共享网络与进程命名空间直接抓包测试；② 若原 Pod 崩溃进不去或担心影响线上，加 `--copy-to` 拉起调试副本；③ 若确需检查宿主机状态，使用 `kubectl debug node/<name> -it --image=ubuntu` 替代 SSH（§20.3.1）。

!!! tip "CKA 考点标注（域 5：故障排查 · 权重 30%，CKA 第一重）"

    - **必考命令**：`kubectl describe pod/node/svc/pvc`（精读 Events 段）、`kubectl logs <pod> --previous`、`kubectl get endpointslice` / `kubectl get ep`、`kubectl debug`、`journalctl -u kubelet -n 50`
    - **必考场景**：`CrashLoopBackOff`（退出码 `0 / 1 / 127 / 137 / 143`）、`ImagePullBackOff`、Node `NotReady`（`kubelet` / `containerd` / 磁盘 / CNI）、Service/DNS 不通、PVC `Pending`/`FailedMount`、`Forbidden`（RBAC）、`exceeded quota`
    - **必考机制**：探针失败摘除与重启、优雅终止（`preStop` + `terminationGracePeriodSeconds`）、PDB 计算、零中断滚动更新
    - **备考策略**：域 5 占总分 **30%**，务必亲手通刷 [实验 20](../manual/20-troubleshooting.md) 的 Lab 1–6，考前复看 §20.4 全量故障图谱
