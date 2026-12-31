# 第 9 章 集群内部网络、Service 与 CoreDNS

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Calico v3.32.4</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">3 学时（理论 1.5h + 实验 1.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch08-configuration-management/">第 8 章 配置管理</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/09-service-and-dns/">实验 09 集群内部网络、Service 与 CoreDNS</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 3（20%）· CKAD 域 5（20%）</span></div>
</div>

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

!!! warning "生产避坑：命名空间作用域 & `ndots:5` 放大效应"

    1. **跨命名空间陷阱**：在 `app` 命名空间的 Pod 里只写 `mysql`，CoreDNS 只会查 `mysql.app.svc.cluster.local`；访问 `db` 命名空间的数据库**必须写 `mysql.db.svc`**！
    2. **外部域名解析延迟**：因默认 `ndots:5`，访问 `api.github.com`（仅 2 个点 < 5）会先按 `search` 列表试探 3 次集群内部域名再查外网；高并发调用外部 API 时，可在域名末尾加点（`api.github.com.`）、按需在 Pod `dnsConfig` 中调低 `ndots`，或部署 **NodeLocal DNSCache** 优化延迟。

!!! info "排障关联"
    在测试 Pod 内执行 `nslookup <svc>.<ns>.svc`；若超时先查 `kubectl get pods -n kube-system -l k8s-app=kube-dns` 确认 CoreDNS 运行正常，再查是否被 `NetworkPolicy` Egress 策略误拦了 `53/UDP`（第 10 章 §10.3）。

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

    ??? success "查看参考答案"
        **完全不经过 `kube-proxy` 进程**。`kube-proxy` 只是规则同步器，负责监听 API Server 的 `Service` / `EndpointSlice` 变更并把规则写入 Linux 内核；真实流量在内核态直接完成 DNAT 转发（§9.2.2）。三种后端的差异：`iptables` 是顺序链表（`O(n)`），服务多了匹配慢且随机分发；`IPVS` 基于 LVS 哈希表（`O(1)`），支持多种调度算法（上游计划在 v1.40 移除）；`nftables`（K8s v1.33+ GA）是新一代 Linux 内核规则引擎，兼顾高性能与增量更新，是官方推荐的新一代默认方向。

2. Headless Service 的 DNS 查询返回什么？为什么 StatefulSet 必须依赖 Headless Service？

    ??? success "查看参考答案"
        Headless Service（`clusterIP: None`）不分配虚拟 IP，CoreDNS 直接返回所有健康后端 Pod 的 IP 列表（A 记录），由客户端自行选择连接（§9.2.4）。StatefulSet 需要它是因为有状态集群（如主从数据库、分布式协调节点）要求每个副本拥有固定可寻址的独立域名（如 `mysql-0.mysql-hl.prod.svc`），只有绑定 Headless Service 时控制面才会为每个有序 Pod 自动注册该 DNS 记录。

3. 跨命名空间访问 `prod` 里的 `mysql` Service，DNS 名称应该怎么写？只写 `mysql` 会发生什么？

    ??? success "查看参考答案"
        应写为 `mysql.prod.svc`（或完整 FQDN `mysql.prod.svc.cluster.local`，简写 `mysql.prod` 也可）（§9.3.2）。因为集群 DNS 解析具有命名空间作用域，在 `app` 命名空间只写 `mysql` 时，CoreDNS 按 `search` 域只会查找 `mysql.app.svc.cluster.local`，找不到 `prod` 里的服务而直接返回 `NXDOMAIN`。

4. 某 Service 创建后访问一直超时，而直连 Pod IP 正常；同时一个 `NodePort` 服务希望后端看到客户端真实源 IP，分别应该怎么做？

    ??? success "查看参考答案"
        第一步执行 `kubectl get endpointslice -l kubernetes.io/service-name=<svc名>` 检查后端列表：若为空，通常是 `spec.selector` 标签写错或后端 Pod 的 `readinessProbe` 未通过（§9.2.2）。若要让 `NodePort` / `LoadBalancer` 后端看到客户端真实源 IP 并避免跨节点转发，在 Service 中设置 `spec.externalTrafficPolicy: Local`（同时确保前端负载均衡或访问节点上确实运行了就绪的后端 Pod）（§9.2.3）。

!!! tip "CKA / CKAD 考点标注"

    - **CKA 域 3（服务与网络 · 20%）**：`kubectl expose` 快速创建 `ClusterIP` / `NodePort`、理解 `EndpointSlice` 与 `kube-proxy`（`iptables`/`IPVS`/`nftables`）原理、CoreDNS 跨命名空间解析与 `ndots:5` 排障
    - **CKAD 域 5（服务与网络 · 20%）**：熟练选型四种 Service 类型与 Headless Service、编写多端口命名 Service（`ports[].name` 必填 + `targetPort` 引用容器端口名）、利用 `nslookup` 与 Pod/Service/EndpointSlice 逐层定位网络问题
    - **排障联动（CKA 域 5，30%）**：EndpointSlice 为空（`selector` 不匹配或 `readinessProbe` 失败）、CoreDNS Pod 异常或跨命名空间漏写 `<svc>.<ns>.svc`
