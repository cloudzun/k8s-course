# 第 9 章 服务、负载均衡与网络

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Gateway API v1 · Traefik v3.8</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">6.5 学时（理论 2.5h + 实验 4h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch02-kubernetes-overview-and-architecture/">第 2 章</a> · <a href="../ch08-configuration-management/">第 8 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/07-network-and-service/">实验 07 网络、Gateway API 与隔离</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 3（20%）· CKAD 域 5（20%）· CKS Ingress+TLS（15%）</span></div>
</div>

> 本章是 **CKA（20%）与 CKAD（20%）核心网络域**，并直接支撑 **CKS（15%，Ingress + TLS）** 安全加固考点，系统打通“外部流量如何进入集群、集群内服务如何发现与均衡、Pod 之间如何隔离”的完整网络链路。随着社区 `ingress-nginx` 于 **2026 年 3 月正式归档退役（EOL）**，本章生产与 CKA 主线全面升级为 **Gateway API（Envoy Gateway v1.10）**；同时针对 CKAD 与 CKS 仍实考 `networking.k8s.io/v1` `Ingress` 资源的现实，课程实验选用仍在积极维护的轻量 **Traefik** 作为 Ingress Controller 载体完成真机 TLS 终止与多路径路由实操，兼顾安全基线与双证/三证考纲覆盖。

## 学习目标

学完本章，你应该能够：

1. 准确画出集群的四层网络模型（节点 / Pod / Service / 集群外部）并说明各层网段与 CNI 选型依据
2. 解释 Service 的底层机制：`EndpointSlice` 动态维护后端 + `kube-proxy` 同步内核转发规则（对比 `iptables` / `IPVS` / `nftables`）
3. 对比 Service 四种类型与 Headless Service，并能根据场景做出合理选型
4. 掌握 CoreDNS 的集群内/跨命名空间解析规则与排障方法
5. 掌握 **Gateway API** 三层角色分离模型（`GatewayClass` / `Gateway` / `HTTPRoute`）完成域名路径路由、TLS 终止与金丝雀权重分流；同时掌握标准 **`networking.k8s.io/v1` Ingress** 的 `ingressClassName`、`pathType` 与 TLS 终止机制，以及从已退役 `ingress-nginx` 平滑迁移的路径
6. 设计基于 **NetworkPolicy** 的生产白名单隔离策略，避开 `podSelector`/`namespaceSelector` 逻辑组合与 Egress DNS 放行陷阱
7. 端到端走查“外部用户 → Gateway / Ingress → Service → Pod → 数据库”全链路，并能逐层定位网络故障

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

!!! abstract "核心认知（高频排障点）"
    Service 访问不通时，第一步检查 `kubectl get endpointslice -l kubernetes.io/service-name=<svc名>`（或 `kubectl get ep <svc名>`）：**如果后端 IP 列表为空，90% 是 Service 的 `selector` 标签写错，或后端 Pod 的 `readinessProbe` 未通过！**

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

!!! warning "生产避坑：命名空间作用域 & `ndots:5` 放大效应"

    1. **跨命名空间陷阱**：在 `app` 命名空间的 Pod 里只写 `mysql`，CoreDNS 只会查 `mysql.app.svc.cluster.local`；访问 `db` 命名空间的数据库**必须写 `mysql.db.svc`**！
    2. **外部域名解析延迟**：因默认 `ndots:5`，访问 `api.github.com`（仅 2 个点 < 5）会先按 `search` 列表试探 3 次集群内部域名再查外网；高并发调用外部 API 时，可在域名末尾加点（`api.github.com.`）或部署 **NodeLocal DNSCache** 优化延迟。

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

!!! tip "CKA 考点：Gateway API 排障看什么？"
    创建完 `Gateway` 与 `HTTPRoute` 后，务必执行 `kubectl describe gateway <名>` 和 `kubectl describe httproute <名>` 检查 `Status.Conditions`：**`Accepted: True`**（语法与策略通过）与 **`Programmed: True` / `ResolvedRefs: True`**（数据面已下发、后端 Service 引用有效）。若 `ResolvedRefs` 为 `False`，常见原因是后端 Service 名字拼错或跨命名空间缺少 `ReferenceGrant`。

### 9.4.4 Gateway API 与 Ingress 控制器选型指南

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

### 9.4.5 标准 Ingress 核心机制、TLS 终止与平滑迁移指南

虽然新项目首选 Gateway API，但大量企业存量集群以及现行 **CKAD（20%）与 CKS（15%，Ingress + TLS）** 考纲仍直接使用标准 **`networking.k8s.io/v1` Ingress** 资源。下面从核心机制、TLS 终止与迁移路径三层彻底拆解。

#### 1. `ingressClassName` 与 `IngressClass` 绑定机制

集群内可能同时运行多个入口控制器（例如实验 07 同时演示 Envoy Gateway 与按需启停的 Traefik）。`Ingress` 通过 **`spec.ingressClassName`** 显式声明“由哪个控制器接管我”：

- **`IngressClass`（集群级资源）**：通过 `spec.controller` 绑定到具体控制器实现（如 `traefik.io/ingress-controller`）。
- **淘汰旧注解**：早期 v1beta1 时代使用的 `metadata.annotations["kubernetes.io/ingress.class"]` 已弃用；现代清单统一使用 **`spec.ingressClassName`**。
- **默认类语义**：若管理员为某个 `IngressClass` 添加注解 `ingressclass.kubernetes.io/is-default-class: "true"`，则未填写 `ingressClassName` 的 `Ingress` 会被该默认控制器接管；生产多控制器并存环境建议始终显式指定 `ingressClassName`，避免路由误接管。

#### 2. `pathType` 三种路径匹配语义

`networking.k8s.io/v1` 要求每条 HTTP 路径规则**必填 `pathType`**，三种枚举语义如下：

| `pathType` | 匹配规则 | 典型边界示例（规则 `path: /v1`） | 适用场景 |
| :--- | :--- | :--- | :--- |
| **`Exact`** | 大小写敏感、**逐字符完全相等** | 仅匹配 `/v1`；不匹配 `/v1/`、`/v1/orders`、`/v10` | 健康检查端点（`/healthz`）、精确回调接口 |
| **`Prefix`** | 基于路径分段 `/` 的**前缀匹配** | 匹配 `/v1`、`/v1/`、`/v1/orders`；**不匹配 `/v10`** | API 版本分组、微服务子路径（最常用） |
| **`ImplementationSpecific`** | 由具体 Ingress Controller 自行定义解释规则 | 行为随控制器而异，跨控制器不可移植 | 仅在依赖特定控制器正则/专有语法时使用 |

> **关键细节**：`Prefix` 不是简单的字符串前缀！规则 `/v1` 命中 `/v1/orders`（以 `/` 分段），但不会误命中 `/v10`；当同一个 `host` 下多条路径同时命中时，控制器按**最长路径匹配优先**，若长度相同则 `Exact` 优先于 `Prefix`。

#### 3. TLS 终止与 `kubernetes.io/tls` Secret

Ingress 通过引用类型为 **`kubernetes.io/tls`** 的 Secret 完成 HTTPS 接入与 **TLS 终止（TLS Termination）**：

1. **Secret 数据结构固定**：必须包含 `tls.crt`（PEM 公钥证书，可含中间证书链）与 `tls.key`（对应私钥），通常由 `kubectl create secret tls <名> --cert=... --key=...` 创建，或生产环境由 `cert-manager` 自动签发续期。
2. **`spec.tls` 与 SNI 匹配**：`spec.tls[].hosts` 列出要启用 HTTPS 的域名，并与 `rules[].host` 一一对应。TLS 握手阶段，控制器读取客户端 **SNI（Server Name Indication）** 域名选择对应的 Secret 证书返回给客户端；若客户端域名未在 `spec.tls[].hosts` 命中，控制器会退回默认自签证书，触发浏览器或 `curl` 校验失败。
3. **证书 SAN 扩展要求**：现代 TLS 客户端（如 Ubuntu 24.04 的 OpenSSL 3 / `curl` 8.x 及 Go 运行时）要求证书包含 **`subjectAltName`（SAN）** 扩展（如 `DNS:ingress.example.com`），仅填写旧式 `CN` 会被拒绝校验证书。
4. **三种 TLS 模式区分**：标准 `Ingress` 原生面向 **TLS 终止**（外部到控制器为 HTTPS，控制器解密后以 HTTP 转发给后端 Service，降低后端 Pod 证书管理开销）；若需端到端加密（TLS Re-encryption）或 L4 透传（TLS Passthrough），往往需要厂商专有注解，或直接升级到原生支持 `tls.mode` 的 **Gateway API**（§9.4.3）。

#### 4. HTTPS 路由与 TLS 终止工作流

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

#### 5. 多路径 + TLS 的标准 `Ingress` 示例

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

!!! tip "CKAD / CKS 考点：Ingress 命令式速写与 TLS 校验"

    - **考场速写**：用 `kubectl create ingress demo --class=traefik --rule="ingress.example.com/v1=api-v1:80,tls=ingress-tls" --dry-run=client -o yaml > ing.yaml` 快速生成骨架，再按题目补充 `pathType: Exact` 或多路径，可大幅节省手写缩进时间。
    - **TLS 校验三板斧**：`kubectl create secret tls` 建证 → `curl -k` 快速通断验证 → `curl --cacert <cert> --resolve "<host>:443:<ip>"`（无 `-k`）验证严格信任链与 SAN 匹配，辅以 `openssl s_client` 核对证书 `Subject`/`Issuer`。
    - **CKS 安全视角**：确保私钥 `tls.key` 仅存在于 Secret 且通过 RBAC 限制读取范围（第 11 章），并避免在集群内继续部署已停止安全修复的社区 `ingress-nginx`。

#### 6. 从已退役 `ingress-nginx` 迁移至 Gateway API 的四步法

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

!!! warning "CKA 与生产头号陷阱：短横线 `-` 决定 AND 还是 OR！"
    在 `ingress.from` 中，**一个 `-` 下面同时写 `namespaceSelector` 和 `podSelector` 表示“且（AND）”**（只允许 `prod` 命名空间里带 `app=order-api` 的 Pod）；如果多加了一个 `-` 拆成两项，就变成了“**或（OR）**”（放行 `prod` 整个命名空间**或者**本命名空间带 `app=order-api` 的 Pod），会导致严重越权！写完务必用 `kubectl describe networkpolicy` 核对规则逻辑。

### 9.5.3 设计指南：生产三层微隔离基线

1. **命名空间级默认拒绝兜底**：为生产敏感命名空间（如 `prod`）部署一条 `podSelector: {}` 且 `ingress: []` 的默认拒绝入站策略，迫使每项服务显式声明访问依赖。
2. **数据层严格白名单**：数据库（MySQL / Redis）仅放行业务后端 Pod 标签的 3306/6379 端口与监控采集器网段。
3. **出站（Egress）必留 DNS 出口**：凡声明 `policyTypes: [Egress]`，必须同步放行 `kube-system` 中 `k8s-app: kube-dns` 的 `53/UDP` 与 `53/TCP`。

!!! failure "真实生产排障微案例：上线 Egress 策略后微服务全线报 UnknownHost"
    **现象**：某支付团队给 `payment` 命名空间配置了严格的 Egress NetworkPolicy，只放行目标支付网关 IP 段与内部 DB Pod IP；策略 `kubectl apply` 10 秒后，业务日志瞬间刷屏 `java.net.UnknownHostException: order-svc`，连白名单内的服务都调不通！
    **根因**：策略声明了 `policyTypes: [Egress]`，白名单里放行了业务目标却**漏了 CoreDNS（53/UDP）**，导致 Pod 发往 `10.96.0.10:53` 的 DNS 查询包被 Calico 静默丢弃，所有基于 Service 名和外部域名的访问全部失效。
    **修复**：补齐放行 `kube-system` 的 `kube-dns` 53/UDP & 53/TCP 规则，并用 `kubectl get networkpolicy` 与 `nslookup` 即刻验证恢复。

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

本章配套 [实验 07“网络、Gateway API 与服务隔离”](../manual/07-network-and-service.md)（8 个 Lab：6 必做 / 2 推荐）：

- **Lab 1–4（必做）**：部署多副本应用 → ClusterIP 负载均衡 → NodePort 外部访问 → Headless Service + CoreDNS 轮询解析
- **Lab 5（必做 · v3.0 升级）**：部署 **Envoy Gateway v1.10**，实践 Gateway API（`GatewayClass` + `Gateway` + `HTTPRoute` 路由、金丝雀权重分流与 TLS 终止）
- **Lab 6–7（必做/推荐）**：NetworkPolicy Ingress 白名单隔离 + Egress 出站隔离与 DNS 53/UDP 放行踩坑复现
- **Lab 8（推荐 · CKAD/CKS 实操）**：用 Helm v4 安装轻量 **Traefik**，真机实操 `networking.k8s.io/v1` Ingress 多路径路由（`Prefix`/`Exact`）、自签 SAN 证书 + `kubernetes.io/tls` Secret 终止 TLS，并对照 Lab 5 Gateway API 完成 `ingress2gateway` 迁移分析

---

## 本章小结

- **四层网络与 CNI**：节点/Pod/Service/外部四网段互不重叠；Calico 提供成熟 BGP/VXLAN 与标准 NetworkPolicy，Cilium 以 eBPF 引领超大规模与可观测融合。
- **Service 底层原理**：`EndpointSlice` 追踪 Ready Pod + `kube-proxy` 把规则同步进 Linux 内核（`iptables` / `IPVS` / `nftables`），流量不经过 `kube-proxy` 进程；Headless Service（`clusterIP: None`）返回全部 Pod IP 列表，是 StatefulSet 稳定 DNS 的基石。
- **CoreDNS**：同命名空间可简写服务名，跨命名空间须写 `<svc>.<ns>.svc`；留意 `ndots:5` 对外网查询的影响。
- **Gateway API 为现代主线，Traefik 承载 Ingress 实操**：随着社区 `ingress-nginx` 于 2026-03 归档退役，生产与新版 CKA 全面主推 Gateway API 三层角色分离模型（`GatewayClass` / `Gateway` / `HTTPRoute`，Envoy Gateway v1.10）；针对仍实考 `Ingress` 的 CKAD（20%）与 CKS（15%），本章以积极维护的轻量 **Traefik** 完成 `ingressClassName`、`pathType`（`Exact`/`Prefix`/`ImplementationSpecific`）与 `kubernetes.io/tls` TLS 终止全链路实操。
- **NetworkPolicy 微隔离**：默认全通，一旦选中即白名单制；紧盯 `from`/`to` 中 `-` 引发的 AND vs OR 语义，配置 Egress 时绝不可漏放行 DNS（53/UDP+TCP）。

**衔接下一章**：第 10 章深入 Kubernetes 存储体系（Volume / PV / PVC / StorageClass / CSI），解决“网络通了之后，有状态应用的数据怎么安全落盘与动态供应”。

## 思考题

1. 业务流量真的经过 `kube-proxy` 进程吗？`iptables`、`IPVS` 和 `nftables` 三种模式的本质差异是什么？

    ??? success "查看参考答案"
        **完全不经过 `kube-proxy` 进程**。`kube-proxy` 只是规则同步器，负责监听 API Server 的 Service/EndpointSlice 变更并把规则写入 Linux 内核；真实流量在内核态直接完成 DNAT 转发（§9.2.2）。三种后端的差异：`iptables` 是顺序链表（`O(n)`），服务多了匹配慢且随机分发；`IPVS` 基于 LVS 哈希表（`O(1)`），支持多种调度算法；`nftables`（K8s v1.33+ GA）是新一代 Linux 内核规则引擎，兼顾高性能与增量更新，正逐步接替老旧 `iptables`。

2. Headless Service 的 DNS 查询返回什么？为什么 StatefulSet 必须依赖 Headless Service？

    ??? success "查看参考答案"
        Headless Service（`clusterIP: None`）不分配虚拟 IP，CoreDNS 直接返回所有健康后端 Pod 的 IP 列表（A 记录），由客户端自行选择连接（§9.2.4）。StatefulSet 需要它是因为有状态集群（如主从数据库、分布式协调节点）要求每个副本拥有固定可寻址的独立域名（如 `mysql-0.mysql-hl.prod.svc`），只有绑定 Headless Service 时控制面才会为每个有序 Pod 自动注册该 DNS 记录。

3. 跨命名空间访问 `prod` 里的 `mysql` Service，DNS 名称应该怎么写？只写 `mysql` 会发生什么？

    ??? success "查看参考答案"
        应写为 `mysql.prod.svc`（或完整 FQDN `mysql.prod.svc.cluster.local`，简写 `mysql.prod` 也可）（§9.3.2）。因为集群 DNS 解析具有命名空间作用域，在 `app` 命名空间只写 `mysql` 时，CoreDNS 按 `search` 域只会查找 `mysql.app.svc.cluster.local`，找不到 `prod` 里的服务而直接返回 `NXDOMAIN`。

4. 为什么社区推动从传统 Ingress 迁移到 Gateway API？Gateway API 的三个核心对象分别对应什么团队职责？

    ??? success "查看参考答案"
        传统 Ingress 标准字段过于简单导致“注解地狱”、运维与开发配置混杂耦合，且社区 `ingress-nginx` 已于 2026 年 3 月归档退役（不再修复安全漏洞）（§9.4.1）。Gateway API 采用面向角色的三层解耦：① `GatewayClass`（基础设施团队声明底层控制器实现如 Envoy Gateway）；② `Gateway`（平台运维管理监听端口、TLS 证书与路由准入）；③ `HTTPRoute`（业务开发声明域名/路径/Header/权重分流并绑定 Service）（§9.4.2）。

5. 在 NetworkPolicy 的 `ingress.from` 里，把 `namespaceSelector` 和 `podSelector` 写在同一个 `-` 下，与拆成两个 `-` 写，效果有什么天壤之别？

    ??? success "查看参考答案"
        写在**同一个 `-` 下是逻辑“且（AND）”**：只允许“同时满足该命名空间标签**且**带有该 Pod 标签”的精准流量；拆成**两个 `-` 是逻辑“或（OR）”**：放行“匹配该命名空间的所有 Pod **或者** 本命名空间匹配该标签的所有 Pod”，往往会造成远超预期的安全放行范围（§9.5.2）。

6. 给数据库配置了只放行业务 Pod 的 Egress NetworkPolicy 后，为什么数据库 Pod 突然连 DNS 域名都解析不了了？

    ??? success "查看参考答案"
        因为 NetworkPolicy 是白名单机制：一旦声明 `policyTypes: [Egress]`，除白名单外所有出站流量均被丢弃；若未显式放行发往 `kube-system` 命名空间 CoreDNS（`k8s-app: kube-dns`）的 `53/UDP`（及 `53/TCP`）端口，Pod 的 DNS 查询请求会被 CNI 直接丢弃，导致域名解析超时失败（§9.5.3）。

7. 外部用户访问 `https://shop.example.com` 返回 503/超时，按照全链路走查，你应该按什么顺序定位问题？

    ??? success "查看参考答案"
        按“由内向外”或“由外向内”逐层二分定位（§9.6）：① 在集群内直接 `curl <Pod IP>` 确认业务进程本身正常；② `curl <Service ClusterIP>` 并查 `kubectl get endpointslice` 确认 `selector` 与 `readinessProbe` 正常；③ 用测试 Pod `nslookup` 确认 CoreDNS 正常；④ 查 `kubectl describe gateway/httproute` 确认 `Accepted=True`、`ResolvedRefs=True` 且 TLS Secret 有效；⑤ 确认未被 NetworkPolicy 误拦。

8. 为什么本课程实验选用 Traefik 而不是社区 `ingress-nginx` 来实操 `networking.k8s.io/v1` `Ingress`？当一条规则配置 `path: /v1` 时，`pathType: Prefix` 与 `pathType: Exact` 对 `/v1/orders` 和 `/v10` 的匹配结果分别是什么？

    ??? success "查看参考答案"
        社区 `kubernetes/ingress-nginx` 已于 2026-03-24 归档退役（EOL），不再提供安全补丁，生产与教学均不应继续新装；但 CKAD（20%）与 CKS（15%）现行考纲仍直接考查 `Ingress` 资源与 TLS 终止，因此实验改用积极维护的轻量 **Traefik** 兼顾安全与考纲覆盖（§9.4.4、§9.4.5）。路径匹配结果：`pathType: Prefix` 按 `/` 分段匹配，**命中 `/v1` 与 `/v1/orders`，但不命中 `/v10`**；`pathType: Exact` 要求逐字符完全相等，**仅命中 `/v1`，既不命中 `/v1/orders` 也不命中 `/v10`**（§9.4.5）。

!!! tip "CKA / CKAD / CKS 考点标注"

    - **CKA 域 3（服务与网络 · 20%）**：`kubectl expose` 创建 ClusterIP/NodePort、编写 **`GatewayClass` / `Gateway` / `HTTPRoute`**（新版 CKA 高频 3–5 题：路径/域名路由、TLS、流量迁移）、`EndpointSlice` 与 CoreDNS 跨命名空间解析、编写 `NetworkPolicy`（区分 AND vs OR、放行 DNS）
    - **CKAD 域 5（服务与网络 · 20%）**：快速编写 `networking.k8s.io/v1` `Ingress`（`kubectl create ingress` 速写、`ingressClassName`、`pathType: Exact/Prefix` 多路径路由）、Service 四类型选型与 `NetworkPolicy` 隔离
    - **CKS 考点联动（15%，Ingress + TLS 加固）**：用 `openssl` / `kubectl create secret tls` 创建 `kubernetes.io/tls` Secret（注意 SAN 扩展），配置 `Ingress` `spec.tls` 实现 HTTPS TLS 终止并用 `curl --cacert` / `openssl s_client` 核对证书；生产避用已 EOL 的 `ingress-nginx`
    - **排障联动（CKA 域 5，30%）**：EndpointSlice 为空（selector 错/探针失败）、DNS 解析失败、Gateway/HTTPRoute 404/502、Ingress `ingressClassName` 不匹配或 TLS 证书 SAN/域名不匹配、NetworkPolicy 误拦超时
