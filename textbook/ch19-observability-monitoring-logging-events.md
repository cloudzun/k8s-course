# 第 19 章 可观测性：监控、日志、追踪与事件

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · OTel / Prometheus / Loki</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">4 学时（理论 2h + 实验 2h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch07-autoscaling-and-resource-governance/">第 7 章</a> · <a href="../ch18-cluster-maintenance-and-api-migration/">第 18 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/07-autoscaling-and-resources/">实验 07</a> · <a href="../../manual/19-observability-optional/">实验 19（进阶）</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">CKA 考核域</span><span class="k8s-meta-value">域 5 故障排查（30%）数据底座</span></div>
</div>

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

!!! abstract "核心认知：排障时的黄金分工"
    **指标负责“发现异常与佐证资源瓶颈”**，**事件负责“指明对象状态变化方向”**，**日志负责“给出报错堆栈细节”**，**追踪负责“定位分布式慢链路”**。四者互补，缺一就会在复杂生产故障中盲人摸象。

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

!!! warning "生产避坑：警惕 Prometheus 高基数（High Cardinality）标签"
    Prometheus 中每个“指标名 + 标签组合”都会生成一条独立时间序列。**严禁把 `user_id`、`request_id`、`order_no` 或原始 URL 路径（含动态 ID）放进指标标签！** 这会瞬间制造数千万条序列打爆 Prometheus 内存并导致全集群告警失明。高基数明细属于 **Logs / Traces** 的职责，Metrics 只记录低基数维度（如 `namespace`、`service`、`route_template`、`status_class`）。

!!! failure "真实生产排障微案例：动态 URL 路径打爆 Prometheus 内存"
    **现象**：某电商团队上线新网关指标后，Prometheus Pod 每隔 20 分钟便触发一次 `OOMKilled`（退出码 `137`），监控大盘大面积断线且 Alertmanager 告警失灵。
    **根因**：应用直接把原始 HTTP 请求路径（如 `/api/orders/202612280001`、`/api/orders/202612280002`）塞进 `path` 标签；短短 10 分钟内 `http_requests_total` 膨胀出超过 **180 万条活跃时间序列**，瞬间吞光 16 GiB 内存。
    **修复**：在路由框架与网关层将路径归一化为低基数模板（如 `/api/orders/:id`），并配置 `metric_relabel_configs` 临时丢弃异常标签；上线前启用 `tsdb` 基数审计（`prometheus_tsdb_head_series` 告警阈值）。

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

!!! warning "生产避坑：Event 默认仅保留约 1 小时！"
    Kubernetes 内置的 Event 对象存在 etcd 中，**默认 TTL 仅约 1 小时左右就会被自动清理**。排障必须“趁热看”；若希望在事后复盘（如半夜 3 点的故障）还能检索历史事件，生产应部署事件导出器（如 `event-exporter` / OTel Collector `k8sobjects` receiver）将 Event 持久化写入 Loki 或 Elasticsearch。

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

!!! failure "真实生产排障微案例：未配置抑制规则导致 300 条告警淹没真正根因"
    **现象**：某核心机房交换机闪断导致 `worker-04` 失联 3 分钟，值班群瞬间炸出 300+ 条告警（涵盖 `PodUnhealthy`、`EndpointDown`、`HighLatency`、`BackupFailed`），值班人员翻了 10 分钟群消息才发现真正原因只是 `worker-04` 节点失联。
    **根因**：Alertmanager 未配置 `group_by` 与 `inhibit_rules`；且所有 Pod 级告警均路由到了同一高优渠道，节点宕机的连带症状掩盖了基础设施根因。
    **修复**：增加 `inhibit_rules`（同 `node` 下触发 `NodeNotReady` 时抑制 `severity: warning` 级 Pod 告警），并将同 `alertname + cluster` 消息按 `group_wait: 30s` 打包推送，同时为每条告警强制附带 `runbook_url` 处置手册链接。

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

    ??? success "查看参考答案"
        指标回答“现在与过去的用量/趋势如何”，日志回答“应用内部说了什么”，追踪回答“单次请求慢在哪一环”，事件回答“集群对象状态发生了什么变化”（§19.1）。针对“Pod 反复重启”：① 事件（`describe` / `get events`）可看到 `Unhealthy`、`Killing`、`BackOff` 等线索指明方向；② 日志（`kubectl logs <pod> --previous`）可看到崩溃前实例的报错堆栈或异常退出信息；③ 指标（`kubectl top pod` / Grafana Working Set）若贴近 `limits` 则直接佐证 OOMKilled 根因（§19.7）。

2. `metrics-server` 与 Prometheus 体系的定位边界是什么？生产环境装了 Prometheus 还需要 `metrics-server` 吗？

    ??? success "查看参考答案"
        **需要，两者互补**。`metrics-server` 实现 Core Metrics API（`metrics.k8s.io`），零配置、无历史、无告警，专为 `kubectl top` 和 HPA/VPA 提供低延迟实时快照；Prometheus 体系负责全量历史存储、PromQL 分析、Alertmanager 告警与 Grafana 大盘（§19.2.1）。生产标准通常是双轨并行（若要用 Prometheus 驱动 HPA，需额外引入 Prometheus Adapter）。

3. 为什么 Kubernetes 强烈要求应用把日志打到 `stdout/stderr` 而不是写本地文件？写文件会带来哪些运维隐患？

    ??? success "查看参考答案"
        容器写 `stdout/stderr` 时，容器运行时（`containerd`）会自动接管落盘 `/var/log/containers/` 并按规则轮转，原生支持 `kubectl logs` 与节点级 DaemonSet 统一采集（§19.3.2）。若写本地普通文件，`kubectl logs` 看不到输出，应用必须自己负责日志切分与清理，稍有不慎便会打满节点磁盘引发 `DiskPressure` 节点驱逐。

4. 日志集中采集的 DaemonSet 模式与 Sidecar 模式各自如何取舍？默认选哪个？

    ??? success "查看参考答案"
        **默认选 DaemonSet 模式**：每节点仅部署 1 个采集器（如 OTel Collector / Alloy / Vector / Fluent Bit）读取 `/var/log/containers/`，零业务侵入、资源开销随节点数线性可控。Sidecar 模式（在每个 Pod 内多挂一个采集容器，优先用原生 Sidecar）仅用于**无法改造源码、必须将日志写入独立文件**的遗留应用，缺点是配置侵入性强、资源占用随 Pod 数量成倍增长（§19.3.3）。

5. Event 默认保留多久？为什么排障要“趁热看”？Event 与审计日志（Audit Log）的本质区别是什么？

    ??? success "查看参考答案"
        Event 存在 etcd 中，默认 TTL 仅约 **1 小时左右**即被自动回收，若不及时查看或未做事件持久化导出，事后复盘将失去“当时发生了什么”的第一手线索（§19.4.1）。两者区别：**Event 是“对象状态发生了什么变化”（如 `Scheduled`、`Unhealthy`、`BackOff`），面向排障**；**Audit Log 记录“谁在何时对 API Server 发起了什么请求、结果如何”，面向安全审计与合规取证**（默认关闭，需显式配置审计策略）（§19.4.2）。

6. 为什么说“严禁把 `user_id`、`request_id` 等高基数字段放进 Prometheus 指标标签”？这类数据应该放在哪？

    ??? success "查看参考答案"
        Prometheus 中每一个唯一的“指标名 + 标签键值对组合”都会在内存中创建一条独立时间序列；高基数标签（如数百万用户 ID、动态订单号）会导致序列数量指数级爆炸，迅速打爆 Prometheus 内存与磁盘并拖垮告警评估（§19.2.3）。高基数明细数据应写入 **Logs（Loki）或 Traces（Tempo）** 中按 `trace_id` 检索，Metrics 只保留有限枚举的低基数维度。

7. 什么是 RED 与 USE 方法论？设计 Alertmanager 告警时如何避免“告警风暴”？

    ??? success "查看参考答案"
        **RED** 面向业务与服务体验（Rate 请求速率、Errors 错误率、Duration 延迟分布），**USE** 面向底层基础设施资源（Utilization 利用率、Saturation 饱和度/排队、Errors 系统错误）（§19.6.1）。防告警风暴四大手段：① 严格分级路由（仅可立即行动的 P0/SLO 症状半夜弹窗）；② 合理设置 `for:` 防抖窗口；③ Alertmanager `group_by` 聚合推送；④ 配置 `inhibit_rules` 抑制（如 `NodeNotReady` 时屏蔽该节点下全部衍生 Pod 告警）（§19.6.2）。

!!! tip "CKA 考点标注（域 5：故障排查 30% 数据底座）"

    - **必考命令**：`kubectl logs <pod> --previous`（以及 `-c <容器>`、`--tail`）、`kubectl top node / pod`、`kubectl get events -A --sort-by=.lastTimestamp`、`kubectl describe pod <pod>`（Events 段）
    - **必考机制**：`stdout/stderr` 标准日志路径、Event 临时性（1 小时 TTL）、`metrics-server` 与 `kubectl top` / HPA 依赖链路
    - **生产进阶（非 CKA 直接考题）**：OpenTelemetry Collector、Prometheus + `ServiceMonitor` + `PromQL`、Loki / Tempo / Grafana 关联与告警收敛
