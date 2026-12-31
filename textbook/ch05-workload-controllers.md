# 第 5 章 工作负载控制器

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Gateway API v1</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2.5h + 实验 2.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch02-kubernetes-overview-and-architecture/">第 2 章</a> · <a href="../ch04-pod-and-containers/">第 4 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/05-workload-controllers/">实验 05 工作负载（9 个 Lab）</a> · <a href="../../manual/20-troubleshooting/">实验 20 排障</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 2（15%） / CKAD 域 2（20%）</span></div>
</div>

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

!!! warning "生产避坑：rollout undo 不会回滚 ConfigMap 与 Secret 的内容！"
    Deployment 回滚还原的是 **Pod Template 的快照**（镜像 tag、环境变量字面量、引用的配置名）。如果你把 `app-config` ConfigMap 原地改坏了，直接执行 `kubectl rollout undo deployment/web` 后，Pod 依然挂载着改坏后的同一个 ConfigMap！生产最佳实践是**配置版本化**（如 `app-config-v1` / `app-config-v2`，或借助 Kustomize hash / Helm 版本号一起切回）。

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

!!! failure "真实生产排障微案例：滚动更新配了 maxUnavailable: 0，新版本探针写错导致发布永久卡死"
    **现象**：某核心订单服务执行 `kubectl set image` 发布 v2.3 后，执行 `kubectl rollout status` 提示 `Waiting for deployment rollout to finish: 1 out of 3 new replicas have been updated...`，10 分钟后直接报错 **`error: deployment "order" exceeded its progress deadline`**，好在线上用户流量没有报错。
    **根因**：该 Deployment 配了生产零中断参数 `maxUnavailable: 0, maxSurge: 1`，但研发把 v2.3 的健康检查路径从 `/health` 改成了 `/healthz` 却没同步改 YAML 里的 `readinessProbe`。唯一的 surge 新 Pod 一直 `0/1 NotReady`，控制器严格遵守“新不就绪绝不杀旧”，死锁等满 600 秒触发 `ProgressDeadlineExceeded`。
    **修复**：好在 `maxUnavailable: 0` 保护了线上 3 个旧副本完好无损！运维立刻执行 `kubectl rollout undo deployment/order` 秒级清除坏 RS；修正 `readinessProbe.httpGet.path` 后重新发布即顺利完成。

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

!!! failure "真实生产排障微案例：单节点失联后，StatefulSet 副本卡死在 Terminating 阻断重建"
    **现象**：`worker-2` 机房断电失联标记 `NotReady`，其上运行的 `mysql-1` 处于 **`Terminating`** 状态长达数十分钟，StatefulSet 控制器迟迟不在健康节点 `worker-3` 上重建新的 `mysql-1`，业务从库少了一个副本！
    **根因**：StatefulSet 拥有极强的 **At-most-one（最多一个）语义保证**——为了防止脑裂（两个同名 `mysql-1` 同时读写同一块存储卷把数据库写坏），只要旧 `mysql-1` 还没确认彻底终止，控制器绝不会提前创建新 `mysql-1`！
    **修复**：**严禁在不确定旧节点是否真宕机时盲目强删！** 正确的安全动作是先人工确认 `worker-2` 已彻底断电或隔离存储挂载（Fencing），确认旧进程绝对不可能再写盘后，再执行 `kubectl delete pod mysql-1 --force --grace-period=0` 释放身份锁，StatefulSet 会在数秒内安全地在 `worker-3` 上接管 PVC 并拉起新 `mysql-1`。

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

!!! info "排障关联"
    当生产上出现 `kubectl rollout status` 迟迟不前进、或 CronJob 连续几天没有生成新 Job 时，优先检查 `kubectl describe deploy/cronjob <名>` 底部的 **`Events`**（如 `ProgressDeadlineExceeded`、`FailedCreate` 或 `MissedSchedule`），再查看最近一次 Pod 日志与资源配额限制。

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

    ??? success "查看参考答案"
        核心原因正是为了**保留历史模板快照以实现一键回滚**（§5.2.1）。每次更新 Pod 模板时，Deployment 会创建一个全新的 ReplicaSet（Revision 递增），旧 RS 副本数缩至 `0` 但模板仍保留在集群中；执行 `kubectl rollout undo` 时，Deployment 只需把旧模板反向切回活跃状态即可。若无 RS 这一层，旧模板无处留存，也就无法支持历史版本回退。

2. 滚动更新时设置 `maxUnavailable: 0, maxSurge: 1` 带来什么保护与代价？如果新版本没配 `readinessProbe` 会发生什么？

    ??? success "查看参考答案"
        `maxUnavailable: 0` 保证更新全程可用副本数**绝不低于期望值**（零中断底线），代价是需要额外预留至少 `+1` 个 Pod 的集群计算资源来“腾挪空间”。但这一切高度依赖 **`readinessProbe`**（§5.2.2）：控制器靠它判断新 Pod 是否真正可接流量；如果漏配，新 Pod 一进入 `Running` 就被当作就绪，旧 Pod 被立刻摘除，用户请求会打到尚未初始化完成的进程上导致闪断。

3. 为什么线上把 ConfigMap 内容改坏了，直接执行 `kubectl rollout undo deployment/web` 却**无法**恢复业务？

    ??? success "查看参考答案"
        因为 `rollout undo` 回滚的只是 Deployment 记录的 **Pod Template 快照**（如镜像 tag、资源、引用的 ConfigMap 名称），并**不会**追踪或回滚被原地修改的 ConfigMap / Secret 对象本身（§5.2.3）。正确实践是采用“不可变/版本化配置”（如创建 `config-v2` 并改 Deployment 引用，或用 Helm / Kustomize 生成带 Hash 后缀的新对象）。

4. StatefulSet 的 `mysql-1` 被删除重建后，为什么名字依然是 `mysql-1`、数据还在？如果 `worker-2` 突然断电失联，为什么控制器迟迟不肯在其他节点新建 `mysql-1`？

    ??? success "查看参考答案"
        因为 StatefulSet 赋予副本固定递增序号与绑定 **Headless Service** 的稳定 DNS 名（`mysql-1.mysql-hl.prod.svc`），并通过 **`volumeClaimTemplates`** 为每个序号绑定专属 PVC，重建时自动挂回原 PVC，数据不丢不串（§5.3.2）。至于断电节点上卡 `Terminating` 不重建，是为了遵守 **At-most-one（最多一个实例）铁律**，防止出现脑裂双写破坏数据库；必须先确认旧节点已彻底隔离断电（Fencing），才能安全 `--force` 强制删除释放身份锁（§5.3.4）。

5. 为什么 Job 的 Pod 模板里禁止设置 `restartPolicy: Always`？生产环境运行 CronJob 必须配置哪几个防止 `etcd` 膨胀的字段？

    ??? success "查看参考答案"
        `restartPolicy: Always` 意味着“无论退出码为何都重启”，任务成功 `exit 0` 后仍会被反复拉起，永远无法变为 `Completed`，因此 Job 只能用 `OnFailure` 或 `Never`（§5.5.1）。防 `etcd` 膨胀必配字段：`ttlSecondsAfterFinished`（Job 完成后自动回收），以及 CronJob 的 `successfulJobsHistoryLimit` 和 `failedJobsHistoryLimit`（限制历史对象残留数），并建议显式配 `concurrencyPolicy: Forbid` 与 `timeZone`（§5.5.2）。

6. 用决策树判断：① 每台节点采集内核/磁盘指标的组件；② 每天凌晨 2 点执行的日志归档任务；③ 需主从固定域名与独立数据盘的 PostgreSQL——分别应选用哪种控制器？

    ??? success "查看参考答案"
        ① 每节点采集指标 → **DaemonSet**（按节点分布，新节点自动补齐，如 `node-exporter`）；② 每天凌晨定时归档 → **CronJob**（周期一次性任务，`schedule: "0 2 * * *"`）；③ 主从 PostgreSQL → **StatefulSet**（稳定身份 + Headless DNS + 专属 PVC + 有序启停）（§5.1.3、§5.6）。

7. 想把 **5%** 的真实流量切给金丝雀新版本，分别用“纯 K8s 副本比例”和“Gateway API `HTTPRoute`”各需要最少几个 Pod？该如何选型？

    ??? success "查看参考答案"
        纯 K8s 副本比例受整数副本数制约，要实现 95%/5% 至少需要 **19 个稳定版 + 1 个金丝雀 = 20 个 Pod**，且受 L4 连接粘性影响无法做到绝对精准；而 **Gateway API `HTTPRoute`** 只需 **1 个稳定版 + 1 个金丝雀 = 2 个 Pod** 配合 `weight: 95` / `weight: 5` 即可完成精准切流（§5.2.4）。选型原则：无网关依赖、快速粗粒度灰度或 CKAD 考场场景用纯 K8s 原语（Service `selector` + 副本比例）；生产小比例灰度或 Header/Cookie A/B 测试一律选 Gateway API。

!!! tip "CKA / CKAD 考点标注（CKA 域 2 15% / CKAD 域 2 20%）"

    - **必考操作**：`kubectl scale`、`kubectl set image`、`kubectl rollout status / history / undo / pause / resume`、`kubectl create job` / `cronjob`、`kubectl patch svc`
    - **必考机制**：Deployment 三层结构与 `maxUnavailable`/`maxSurge`、`revisionHistoryLimit`、StatefulSet 稳定标识 + Headless DNS + `volumeClaimTemplates` + `partition` 更新、Job `Completed`/`backoffLimit`/`ttlSecondsAfterFinished`、CronJob `concurrencyPolicy`/`timeZone`
    - **CKAD 发布策略高频考点**：① **蓝绿部署**（双 Deployment + `Service` `selector` 原子切换 `version: blue/green`）；② **金丝雀发布**（共享 `app` 标签 + 双 Deployment 副本比例分流如 `4:1 = 80%/20%`）；③ 生产精细切流衔接 **Gateway API `HTTPRoute` `weight`**（替代退役 `ingress-nginx`）
    - **排障联动（CKA 域 5，30%）**：更新后 `CrashLoopBackOff` 首要动作 `rollout undo`；卡在 `ProgressDeadlineExceeded` 查新 RS 探针/镜像；StatefulSet 节点失联卡 `Terminating` 理解脑裂防护与 Fencing。
