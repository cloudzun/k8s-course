# 第 2 章 Kubernetes 概述与架构

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">4 学时（含 30min 沙盒）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch01-containers-and-cloud-native/">第 1 章 容器与云原生</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value">章内 Killercoda 沙盒（衔接 <a href="../../manual/03-cluster-installation/">实验 03</a>）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1 架构（25%）· 全证排障底座</span></div>
</div>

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

!!! info "排障关联"
    排查任何集群级问题，第一步往往是 `kubectl get nodes -o wide`，确认所有节点状态均为 `Ready`（第 20 章展开分层排障）。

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

!!! abstract "核心认知"
    Kubernetes 中所有的**调度、扩缩容、健康检查、自愈重建**都以 **Pod** 为基本单位。Pod 本身是无状态、可随时销毁替换的“牲口（Cattle）”，而非精心呵护的“宠物（Pet）”。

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

!!! tip "选型口诀（第 5 章实操深化）"
    **无状态用 Deployment、有状态用 StatefulSet、每节点守护用 DaemonSet、一次性批处理用 Job、周期定时用 CronJob**。完整实操见实验手册（实验 05）。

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

!!! abstract "核心认知"
    Pod 生生灭灭，IP 随时变化；**Service 是稳定锚点**——集群内微服务的调用边界与七层网关的后端目标永远指向 Service，而非裸 Pod IP。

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

!!! warning "生产避坑：命名空间不隔离网络！"
    Namespace 隔离的是**对象名称、RBAC 权限和资源配额**，**默认并不隔离网络流量**——`dev` 命名空间的 Pod 默认可以直接 `curl` 到 `prod` 命名空间的数据库 Pod！实现网络隔离必须配置 **NetworkPolicy**（第 10 章详解）。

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

!!! abstract "记忆法"
    **Label 是“索引标签 / 身份证号”**（用来查和关联），**Annotation 是“备注栏”**（只用来读和附加元信息）。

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

!!! abstract "核心认知"
    命令式是“手把手教系统做事”，声明式是“给系统一张目标蓝图，让它自己达成并 7×24 小时守住底线”。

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

!!! warning "生产避坑（CKA 必考）"
    **丢了 `etcd` 就等于丢了整个集群的记忆！** 控制面其他组件都是无状态的，崩溃重启后可以从 `etcd` 瞬间恢复；但 `etcd` 一旦损坏且无备份，集群无法从节点反推重建。因此定时快照与恢复演练（第 3/14 章）是管理员最高优先级的保底能力。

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

!!! info "排障关联"
    Pod 长期处于 `Pending` 状态，十有八九卡在过滤阶段——立即执行 `kubectl describe pod <pod名>` 查看 `Events` 中的 `FailedScheduling` 原因（常见：CPU/内存不足、污点未容忍、PVC 未绑定，第 20 章详解）。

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

!!! abstract "核心认知（高频面试与考试误区）"
    `kube-proxy` **不是用户态代理进程**！业务流量**完全不经过** `kube-proxy` 进程，而是直接在 Linux 内核态命中转发规则完成 DNAT；它也不做域名解析（服务发现由 CoreDNS 负责）。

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

!!! info "排障速查"
    看到 `The connection to the server ...:6443 was refused`，直接排查控制面 `kube-apiserver`（及它依赖的 `etcd`）；节点报 `NotReady` 或 `kubectl logs` 超时，优先排查目标节点 `kubelet` 与 `10250` 端口连通性。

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

!!! abstract "记忆法"
    `spec` 是你递交的“**心愿单**”，`status` 是系统实时更新的“**体检报告**”——控制循环不断对比这两份清单并抹平差异。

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

!!! info "观察点"
    在 `kube-system` 中逐一对照 §2.4/§2.5 的架构组件：`kube-apiserver`、`etcd`、`kube-scheduler`、`kube-controller-manager`（控制面四大组件）、`kube-proxy`（节点转发同步）、`coredns`（集群 DNS）以及 `calico-node` / `flannel`（CNI 网络插件）。架构图里的每个方块，此刻都是真实运行着的 Pod。

### 2.9.3 演练 2：describe 解剖核心组件（5 分钟）

```bash
kubectl describe pod -n kube-system kube-apiserver-<控制面节点名>
```

!!! info "观察点"
    重点查看两处：一是 `Containers` 段的启动参数（如 `--authorization-mode`、`--etcd-servers`、`--service-cluster-ip-range`，直接印证 §2.4.1）；二是底部的 `Events` 事件时间线，这是全书排障最核心的标准动作。

### 2.9.4 演练 3：创建第一个 Pod，对照 spec 与 status（5 分钟）

```bash
kubectl run nginx --image=nginx:1.27
kubectl get pods -o wide
kubectl describe pod nginx
kubectl get pod nginx -o yaml
```

!!! info "观察点"
    在 `get pods -o wide` 中确认 `READY 1/1`、`STATUS Running`、分配到的 Pod IP（如 `10.244.x.x`）与落点节点；在 `-o yaml` 输出中亲眼对照上半部 `spec`（心愿单）与下半部 `status`（系统回写的体检报告）。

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

!!! abstract "核心认知（全书第一个“顿悟时刻”）"
    裸 Pod 删了就没了；Deployment 管理的 Pod 删了瞬间自动重建且名字后缀焕然一新——因为 ReplicaSet 控制器的控制循环持续对比 `spec.replicas: 2` 与实际数量，发现偏差立刻调和。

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

    ??? success "查看参考答案"
        因为 Kubernetes 把“一个或多个紧密协作的容器 + 共享资源 + 统一生命周期”打包为一个逻辑主机来调度（§2.2.2）。Pod 内容器共享同一网络命名空间（同一 Pod IP，可通过 `localhost` 互通）、同一 UTS 主机名、共享存储卷并同生共死。这使得主容器与日志采集、流量代理等 Sidecar 容器能够零网络损耗共享本地文件与端口，同时又各自保持独立的镜像与构建节奏。

2. 控制循环中，“观察”依靠 `kube-apiserver` 的什么机制？“调和”具体由谁执行？

    ??? success "查看参考答案"
        “观察”依靠控制器内部的 Informer / Reflector 通过 `kube-apiserver` 的 **Watch 长连接机制**订阅资源变更事件（§2.4.1）；“调和”由 `kube-controller-manager` 中对应的控制器（如 Deployment、ReplicaSet 控制器）的 Worker 执行：取出队列对象，对比 `spec`（期望）与 `status`（当前），并调用 API Server 发起创建、更新或删除动作（§2.3.3）。

3. 如果 `etcd` 数据完全丢失且没有备份，集群会发生什么？为什么说其他控制面组件无法重建它？

    ??? success "查看参考答案"
        `etcd` 存储了集群所有对象的期望状态与元数据（Pod、Deployment、Service、ConfigMap、Secret、RBAC 等），是集群唯一的“记忆”（§2.4.2）。`kube-apiserver`、`kube-scheduler`、`kube-controller-manager` 都是无状态的，只能读取 `etcd` 工作；一旦 `etcd` 彻底丢失，集群等于失忆，无法从工作节点反向重建完整的控制器意图与配置，因此定期快照与恢复演练是生产底线与 CKA 必考点。

4. `kubectl create -f` 与 `kubectl apply -f` 的根本区别是什么？为什么生产 CI/CD 流水线必须用 `apply`？

    ??? success "查看参考答案"
        `kubectl create -f` 是命令式对象配置，把 YAML 当作一次性创建指令，资源已存在时直接报错（`AlreadyExists`）；`kubectl apply -f` 是声明式对象配置，天然**幂等**——资源不存在则创建、已存在则计算差异做补丁更新（§2.3.1）。CI/CD 必须用 `apply`，因为流水线需要支持重复执行、YAML 进 Git 审查与版本回滚，并让控制面持续守护期望状态。

5. 在 Killercoda 演练 4 中，裸 Pod 删除后不会重建，而 Deployment 托管的 Pod 会自动重建——请用控制循环完整解释。

    ??? success "查看参考答案"
        裸 Pod 没有上层控制器为其维护期望副本数，删除后没有任何控制器认为“当前状态偏离期望”，因此不会重建。而 Deployment 托管的 Pod 由下层 ReplicaSet 控制器持续监控（期望 `replicas: 2`）：删除 1 个 Pod 后，ReplicaSet 通过 Watch 立刻观察到实际副本降为 1，触发控制循环调和动作补建 1 个全新 Pod（后缀变化即为重建证明），直至恢复 `2/2`（§2.3.4、§2.9.5）。

6. 一条 `kubectl apply -f deploy.yaml` 命令从敲下回车到容器真正启动，依次经过哪 5 个核心组件的接力？

    ??? success "查看参考答案"
        ① **`kube-apiserver`**：完成认证 → 授权 → 准入后把 Deployment 持久化到 `etcd` 并广播 Watch 事件；② **Deployment 控制器**：Watch 到新 Deployment，调和创建子对象 ReplicaSet；③ **ReplicaSet 控制器**：Watch 到新 RS，按 `replicas` 创建 Pod 对象；④ **`kube-scheduler`**：Watch 到未调度 Pod，经 Filtering + Scoring 选出最优节点并回写 `spec.nodeName`；⑤ **`kubelet`**：Watch 到本节点新 Pod，通过 CRI 调用 `containerd` 建 `pause` 沙箱、拉镜像、起容器并回写 `Running` 状态（§2.6.2）。

7. `kube-proxy` 是“代理进程”吗？业务流量真的会流经它吗？

    ??? success "查看参考答案"
        **不是代理进程，业务流量完全不经过它**。`kube-proxy` 只负责监听 API Server 的 Service 与 EndpointSlice 变化，将四层转发规则（iptables / IPVS / nftables）提前同步到节点 Linux 内核中；真实流量进入节点后直接在内核态命中规则完成 DNAT 转发至后端 Pod，从而获得极高转发性能（§2.5.2）。

!!! tip "CKA 考点标注（域 1：集群架构、安装与配置 · 权重 25%）"

    - **架构必考**：控制面/数据面各组件职责、`apiserver` 唯一星型入口、`etcd` 状态存储与 Raft 奇数节点原则、`kubelet` 心跳决定节点健康、核心端口（`6443` / `10250` / `2379`）
    - **命令必考**：`kubectl get` / `describe` / `apply` / `explain`、多集群上下文切换（`kubectl config use-context`）、`-o yaml` 区分 `spec` 与 `status`
    - **机制必考**：声明式（`apply`）vs 命令式（`create`/`run`）、控制循环自愈、调度器两阶段（Filtering + Scoring）
    - **排障联动（域 5，30%）**：本章是全部故障排查的底层地图——看到报错第一反应定位到对应组件，均源自本章
