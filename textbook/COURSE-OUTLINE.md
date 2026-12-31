# Kubernetes 课程教材大纲（与实验手册配套 · v3.0）

> **课程定位**：本课程面向 **Kubernetes 管理员**，目标是让学生：① 理解 Kubernetes 的概念、组件与设计原理；② 独立完成集群的搭建与日常管理；③ 掌握容器化应用的编排、运维与管理；④ 具备通过 **2026/2027 新版 CKA（Certified Kubernetes Administrator）** 认证考试的能力。
>
> **教材与实验手册的关系**：教材是**独立的理论体系**（概念、组件、原理、设计决策），不是实验手册的说明文档；实验手册（**实验 01–14**，另附 `00-实验镜像清单.md`，当前共 **98 个 Lab**）**从属于教材**，每章教材末尾的“实验演练指引”小节把本章重要知识点映射到实验手册对应 Lab——**先学原理，再动手验证**。
>
> **版本基线**：**Kubernetes v1.38 · containerd 2.2 · Ubuntu 24.04 · Calico v3.32+ · Envoy Gateway v1.10 · Helm v4.3**。
>
> **权威依据**：本大纲对标 [Kubernetes 官方文档 Concepts 体系](https://kubernetes.io/docs/concepts/) 与 [CKA 考试大纲](https://training.linuxfoundation.org/certified-kubernetes-administrator-cka-program-changes/)（5 域权重：集群架构/安装/配置 25%、工作负载与调度 15%、服务与网络 20%、存储 10%、故障排查 30%），章节组织参考 [《Kubernetes in Action》](https://www.manning.com/books/kubernetes-in-action-second-edition)（Marko Lukša）等权威教材的认知顺序。

---

## 第一部分：Kubernetes 基础（第 1–3 章）

### 第 1 章 容器与云原生基础

- **目标**：建立容器与云原生的前置认知，理解“为什么需要 Kubernetes”
- **要点**：
    - 容器技术原理（Namespaces、cgroups v2、镜像分层）；Docker 快速回顾（镜像/容器/仓库）
    - **OCI 运行时链路**：`containerd` → `containerd-shim` → `runc` → CRI 接口边界
    - 容器化的痛点：单机编排、健康检查、网络、存储、多副本
    - 现代云原生概念与 CNCF 生态全景；编排器选型逻辑（K8s / Docker Swarm / Nomad 等）
- **实验演练**：无（前置知识，可使用 Docker 快速体验）
- **CKA 覆盖**：—（基础铺垫）

### 第 2 章 Kubernetes 概述与架构

- **目标**：理解 K8s 的核心概念与组件架构——**本书最重要的基础章**
- **要点**：
    - 核心概念：集群、节点、Pod、控制器、Service、命名空间；**声明式 API 与期望状态**（控制循环）
    - 控制面组件：`kube-apiserver`（API 入口）、`etcd`（状态存储）、`kube-scheduler`（调度）、`kube-controller-manager`（控制器）
    - 节点组件：`kubelet`、`kube-proxy`、容器运行时（CRI：`containerd`）
    - 对象模型：API 分组与版本、`kind`/`apiVersion`/`metadata`/`spec`/`status`、YAML 声明、`kubectl` 工作流（`get`/`describe`/`apply`/`explain`）
    - **v1.38 新增特性**：`kuberc` 用户偏好配置与 WebSockets 流式传输
    - **企业级命名与标签规范**：K8s 官方推荐标签体系（`app.kubernetes.io/*`）、命名空间/对象命名规范
- **实验演练**：实验手册（[实验 01](../manual/01-cluster-installation.md)）完成集群安装后观察 `kube-system` 各组件 Pod；章内 §2.9 含 Killercoda 沙盒演练
- **CKA 覆盖**：域 1（架构）

### 第 3 章 集群安装与配置

- **目标**：掌握用 `kubeadm` 从零搭建多节点集群，并能验证、维护
- **要点**：
    - 安装前置：资源规划、系统准备（swap/内核参数/CRI）、网络连通性评估（镜像源选择）
    - **容量规划与节点选型**：控制面/Worker 规格决策树、CIDR 容量推演、`etcd` 性能基线（SSD/IOPS）与 HA 拓扑
    - **v1.38 基线对齐**：`kubeadm` v1.38 全流程（`init` → `join` → 部署 Calico v3.32+ → 验证）、containerd 2.2 与 cgroups v2 / `SystemdCgroup = true` 强校验
    - 证书与 `kubeconfig` 体系（CA、`admin.conf`、节点证书）
    - 集群维护初探：节点管理、`etcd` 备份与恢复、`kubeadm` 升级（详见第 14 章深化）
- **实验演练**：实验手册（[实验 01](../manual/01-cluster-installation.md)）全部步骤（3 节点·国内网络版）+ 实测附录
- **CKA 覆盖**：域 1（安装与配置，**核心域**）

---

## 第二部分：工作负载（第 4–8 章）

### 第 4 章 Pod 与容器

- **目标**：理解 Pod 作为最小调度单元的设计，掌握容器配置的方方面面
- **要点**：
    - Pod 设计：单/多容器、共享网络与存储、sidecar 模式、Init 容器
    - **原生 Sidecar 容器（`initContainers[].restartPolicy: Always`）**：对比传统 Sidecar 启动顺序与 Job 退出痛点
    - 容器配置：镜像与拉取策略、命令与参数、环境变量、标签与注解
    - 生命周期管理：**探针**（startup/liveness/readiness，含 gRPC 探针）、**生命周期钩子**（postStart/preStop）、优雅终止
    - **`SecurityContext` 概览**（安全基线）：`runAsNonRoot`/`runAsUser`、`readOnlyRootFilesystem`、`capabilities`——第 12 章深入
    - 资源模型：`requests`/`limits`（调度依据与运行时上限）、**Pod 级 `resources`（v1.38 GA）**、Downward API
- **实验演练**：实验手册（[实验 02](../manual/02-pod.md)）（13 Lab：必做 10 / 推荐 3，含 Lab 13 原生 Sidecar 演示）
- **CKA 覆盖**：域 2（工作负载）

### 第 5 章 工作负载控制器

- **目标**：掌握各类控制器的原理与适用场景
- **要点**：
    - Deployment 与 ReplicaSet：副本管理、自愈、**滚动更新与回滚**（`maxUnavailable`/`maxSurge`）、扩缩容
    - StatefulSet：有序部署/启停、稳定标识与网络、独立 PVC 有状态应用
    - DaemonSet：每节点一个、系统组件模式
    - Job 与 CronJob：一次性/定时任务、`backoffLimit`、并发策略
    - 控制器选择决策树（无状态/有状态/守护/任务）
    - **生产发布策略设计**：滚动更新调优、蓝绿部署、金丝雀发布（**衔接 Gateway API 权重分流**）、真实生产排障微案例
- **实验演练**：实验手册（[实验 03](../manual/03-workload-scheduling.md)）（8 Lab：必做 6 / 推荐 2）
- **CKA 覆盖**：域 2（工作负载与调度）

### 第 6 章 调度器与调度策略

- **目标**：理解调度器决策过程，掌握控制 Pod 落点的机制
- **要点**：
    - 调度器原理：过滤（Filtering）与打分（Scoring）两阶段
    - 节点选择：`nodeSelector` → **节点亲和/反亲和**（required/preferred、`matchExpressions`）
    - Pod 亲和/反亲和：`topologyKey`、多副本高可用分布
    - 污点与容忍：三种 effect（`NoSchedule`/`NoExecute`/`PreferNoSchedule`）、驱逐语义
    - 节点维护：`cordon`/`uncordon`/`drain`；**`PodDisruptionBudget`**
    - **Pod 拓扑分布约束（`topologySpreadConstraints`）**：跨可用区/节点均衡打散选型决策树；Descheduler 重调度
    - **DRA（Dynamic Resource Allocation，v1.38 稳定增强）**：面向 GPU/AI 异构硬件的现代调度演进
- **实验演练**：实验手册（[实验 04](../manual/04-resource-scheduling.md)）（9 Lab：必做 7 / 推荐 2）
- **CKA 覆盖**：域 2（调度）

### 第 7 章 自动扩缩与资源治理

- **目标**：掌握水平/垂直扩缩与命名空间资源约束
- **要点**：
    - `metrics-server` 与指标链路；**HPA**（`autoscaling/v2`、指标类型、`behavior`）
    - **In-Place Pod Vertical Scaling（Pod 资源原地垂直扩缩，v1.38 GA）** 与 Pod-level `resources`
    - HPA v2 vs VPA vs KEDA 选型矩阵；ClusterAutoscaler 概念
    - 资源治理三层：`requests`/`limits` → **`LimitRange`**（单 Pod 约束）→ **`ResourceQuota`**（命名空间总量）
    - **多租户治理体系**：命名空间规划模型、四层隔离（逻辑/资源/网络/节点）、超卖策略
- **实验演练**：实验手册（[实验 05](../manual/05-performance-and-monitoring.md)）（7 Lab：必做 4 / 推荐 2 / 可选·进阶 1，含 Lab 7 原地垂直扩缩演示）
- **CKA 覆盖**：域 2/5（扩缩与资源相关）

### 第 8 章 配置管理（ConfigMap 与 Secret）

- **目标**：掌握配置与敏感信息的外部化管理（承接第 4 章“容器怎么配置”，本章讲“配置怎么外部化”）
- **要点**：
    - ConfigMap：创建方式（字面量/文件/目录）、消费方式（卷挂载 vs 环境变量）、热更新 `..data` 原子符号链接机制
    - Secret：类型（`Opaque`/`kubernetes.io/tls`/`dockerconfigjson`）、base64 本质（编码≠加密）、RBAC 保护
    - 与 Downward API 的对比（外部配置 vs Pod 自身元数据）
    - **`subPath` 挂载陷阱警示**（丧失热更新）；`immutable` 配置与热更新工具（Reloader）
    - 安全最佳实践：最小权限、`etcd` 静态加密（详见第 13 章）、外部密钥管理架构（External Secrets Operator / CSI Secrets Store Driver）
- **实验演练**：实验手册（[实验 06](../manual/06-configmap-and-secret.md)）（9 Lab：必做 6 / 推荐 2 / 可选·进阶 1，含 Lab 9 Downward API）
- **CKA 覆盖**：域 1/2（配置相关）

---

## 第三部分：网络与存储（第 9–10 章）

### 第 9 章 服务、负载均衡与网络

- **目标**：理解 Service 与网络模型，掌握 **Gateway API 主线**流量治理与网络隔离
- **要点**：
    - Service 原理：**EndpointSlice** + `kube-proxy`（iptables / IPVS / **nftables**）、`ClusterIP`/`NodePort`/`LoadBalancer`/`ExternalName`、Headless
    - 集群 DNS 与名称解析（CoreDNS、命名空间作用域）
    - **Gateway API 主线（Envoy Gateway v1.10）**：三层角色分离（`GatewayClass` / `Gateway` / `HTTPRoute` / `ReferenceGrant`）、TLS 终止、原生权重金丝雀分流；控制器选型指南
    - 存量 Ingress 原理与向 Gateway API 平滑迁移指南（注明 `ingress-nginx` 已退役）
    - **NetworkPolicy**：默认全通与白名单隔离、ingress/egress、CNI 支持（Calico v3.32+）
    - CNI 与 Pod 网络模型（每 Pod 一 IP）与主流 CNI 选型
- **实验演练**：实验手册（[实验 07](../manual/07-network-and-service.md)）（8 Lab：必做 6 / 推荐 1 / 可选·进阶 1；Lab 5 为 Gateway API，Lab 8 为传统 Ingress 对照）
- **CKA 覆盖**：域 3（服务与网络，**核心域**）

### 第 10 章 存储

- **目标**：理解存储抽象层次，掌握持久化配置
- **要点**：
    - 卷（Volume）类型：`emptyDir`/`hostPath`/`configMap`/`secret` 等
    - **PV 与 PVC**：生命周期（Provision/Bind/Use/Reclaim）、访问模式、回收策略
    - **StorageClass** 与动态供应：provisioner、默认类、`WaitForFirstConsumer`
    - **CSI 插件架构**、**`VolumeSnapshot`** 快照恢复、PVC 在线扩容与 StatefulSet `volumeClaimTemplates` 避坑
- **实验演练**：实验手册（[实验 08](../manual/08-storage.md)）（7 Lab：必做 4 / 推荐 3；**`local-path` StorageClass 在 Lab 4 安装**）
- **CKA 覆盖**：域 4（存储）

---

## 第四部分：安全（第 11–13 章）

### 第 11 章 认证与授权

- **目标**：理解 K8s 安全模型的信任边界，掌握身份与权限管理——**管理员核心技能**
- **要点**：
    - 认证机制：X.509 双向认证（CA 签发）、OIDC 企业 SSO、**Bound ServiceAccount Token**（TokenRequest API，v1.24+ 无长期静态 Token）、`kubeconfig` 多上下文
    - 授权模型：**RBAC**（Subject/`Role`/`ClusterRole`/Binding）、内置角色（`view`/`edit`/`admin`/`cluster-admin`）、最小权限设计矩阵
    - 认证 vs 授权：两个独立环节（能登录 ≠ 有权限）；`kubectl auth can-i` 权限验证与排障
    - 自定义 `Role` 的 `rules` 写法（`apiGroups`/`resources`/`verbs`）
- **实验演练**：实验手册（[实验 09](../manual/09-authentication-and-authorization.md)）Lab 1–6、Lab 12（证书/SA/授权/Headlamp/`auth can-i` 演练）
- **CKA 覆盖**：域 1/2/3（安全贯穿，**考试高频**）

### 第 12 章 准入控制与容器安全

- **目标**：理解“创建时把关”与“运行时加固”两道防线
- **要点**：
    - Admission Controllers 原理（Mutating/Validating、准入时机）
    - **`ValidatingAdmissionPolicy`（CEL 表达式原生准入策略，GA）**：零外置 Webhook 策略校验，对比 Kyverno / OPA Gatekeeper
    - **Pod Security Admission（PSA）**：`privileged`/`baseline`/`restricted` 三级、命名空间标签与 **`v1.38` 版本对齐**（PSP 已废弃）
    - **Seccomp Profile**（`RuntimeDefault`，`restricted` 强制项）
    - **`SecurityContext`**：`runAsUser`/`readOnlyRootFilesystem`/`capabilities`、Pod 级与容器级
    - 镜像安全：`imagePullSecrets`、供应链镜像签名（Cosign/Sigstore）、最小镜像原则与运行时安全基线
- **实验演练**：实验手册（[实验 09](../manual/09-authentication-and-authorization.md)）Lab 7、8、11、13（`SecurityContext` / PSA / 三动作对比 / CEL 原生准入）
- **CKA 覆盖**：域 1/2/3

### 第 13 章 集群安全加固

- **目标**：理解集群级信任链（证书、数据、节点），掌握加固手段
- **要点**：
    - 集群 TLS 信任链体系：组件证书、`kubeconfig`、`kubeadm certs renew` 续期
    - `etcd` 安全：TLS、**静态加密 `EncryptionConfiguration` 与 KMS v2 信封加密**
    - `kubelet` 认证授权（Webhook 模式）；ServiceAccount 令牌安全
    - **API Server 审计日志**：Audit Policy 四阶段（`RequestReceived`/`ResponseStarted`/`ResponseComplete`/`Panic`）、存储与合规
    - CIS Kubernetes Benchmark 生产加固核查清单、Secret 保护与网络隔离深化
- **实验演练**：实验手册（[实验 09](../manual/09-authentication-and-authorization.md)）Lab 1、7、8、9、10（证书/SC/PSA/静态加密/审计日志）
- **CKA 覆盖**：域 1/3

---

## 第五部分：集群运维（第 14–16 章）

### 第 14 章 集群日常管理与维护

- **目标**：掌握生产集群运维的**完整流程**（从“命令”到“流程”）
- **要点**：
    - 节点管理：`cordon`/`drain`/`uncordon`、污点隔离、维护窗口；**PDB 保护业务**
    - **`kubeadm` v1.37 → v1.38 升级路径**：完整流程（排空→升级→验证→回滚预案、控制面先行、worker 逐台）、版本偏斜策略
    - **`etcd` 备份策略**：周期/保留、异地存放、**恢复演练**（何时恢复、恢复损失范围）
    - **控制面高可用架构**：堆叠 `etcd` vs 外部 `etcd`、`--control-plane-endpoint`、Raft 奇数节点原则
    - **应用级灾备（Velero）**；运维日历（日/周/月/季巡检项）；Cluster Autoscaler vs Karpenter 选型
- **实验演练**：实验手册（[实验 12](../manual/12-cluster-maintenance.md)）（4 Lab：必做 3 / 可选·进阶 1）
- **CKA 覆盖**：域 1/5

### 第 15 章 可观测性：监控、日志与事件

- **目标**：建立“指标 + 日志 + 追踪 + 事件”可观测性体系
- **要点**：
    - 指标：`metrics-server` vs Prometheus 边界、`kubectl top`、PromQL 精要
    - 日志：`kubectl logs`、日志收集模式（sidecar / DaemonSet）、Loki 聚合架构
    - **现代可观测性落地栈**：**OpenTelemetry** + Prometheus + Loki / Grafana；RED/USE 黄金指标与告警收敛
    - 事件：`kubectl get events` 与审计日志分工
- **实验演练**：实验手册（[实验 05](../manual/05-performance-and-monitoring.md)）Lab 1/2 + [实验 14](../manual/14-observability-optional.md)（可选·进阶，3 Lab）
- **CKA 覆盖**：域 5

### 第 16 章 故障排查与可靠性

- **目标**：建立分层排障方法论与可靠性工程思维（**CKA 最高权重域 30%**）
- **要点**：
    - **五层排障框架**：节点层 → Pod 层 → 容器层 → 网络层 → 存储层，每层关键命令与决策树
    - **五大经典故障树**：`Pending`、`ImagePullBackOff`、`CrashLoopBackOff`、Service 不通、Node `NotReady`
    - **证据链思维**：`describe`（事件）→ `logs`（输出）→ `events`（全局）→ **`kubectl debug`** 临时容器
    - 可靠性工程：滚动更新调优、优雅终止全时序、**PDB 数学计算**（`ALLOWED DISRUPTIONS`）、主动演练
    - **SRE 运营规范**：SLO/SLI/Error Budget、无指责故障复盘（Post-mortem）模板与实战案例
- **实验演练**：实验手册（[实验 10](../manual/10-troubleshooting.md)）（8 Lab：必做 5 / 推荐 3）
- **CKA 覆盖**：域 5（故障排查，**30% 权重**）

---

## 第六部分：综合与扩展（第 17–19 章）

### 第 17 章 Helm 与 Kustomize（应用打包与部署）

- **目标**：掌握企业级应用交付工具链——用 **Helm v4** 打包/发布应用，用 Kustomize 做环境化定制，并接入 GitOps 闭环
- **要点**：
    - **Helm v4（v4.3.x）核心模型**：Chart → Release → Repository / **OCI Chart 仓库**；注明 **Helm v3 将于 2027-02 EOL** 与迁移要点
    - 常用命令：`helm install/upgrade/rollback/uninstall`、`helm template`、`helm push/pull`（OCI）
    - Kustomize：`kustomization.yaml`、base/overlay 环境定制；**Helm 打包 + Kustomize Overlay** 组合实践
    - **GitOps（Argo CD / Flux）**：以 Git 为唯一事实源的声明式持续交付闭环
- **实验演练**：实验手册（[实验 13](../manual/13-helm-delivery.md)）（3 Lab：必做 2 / 推荐 1，适配 Helm v4.3.x）
- **CKA 覆盖**：域 1/2（**2026/2027 新版 CKA 明确覆盖 Helm/Kustomize**）

### 第 18 章 综合实战：应用发布全流程

- **目标**：综合运用全书知识发布真实应用（WordPress 全链路案例）
- **要点**：
    - 应用架构设计（数据/应用分离、无状态前端 + 有状态 MySQL StatefulSet）
    - **现代全链路架构**：**Gateway API（Envoy Gateway）入口** → Service → Deployment（HPA/PDB/探针）→ PVC → Secret → NetworkPolicy
    - 持久化验证、扩缩验证、上线前生产 Checklist
    - **扩展：CRD 与 Operator 调和循环**——自定义资源扩展集群机制（cert-manager / Prometheus Operator）
- **实验演练**：实验手册（[实验 11](../manual/11-wordpress-app.md)）（6 Lab：必做 5 / 可选·进阶 1；Lab 4 升级 Gateway API 入口对照）
- **CKA 覆盖**：综合运用

### 第 19 章 CKA 考试指南

- **目标**：备考冲刺与 **2026/2027 新版 CKA（v1.37→v1.38）** 实战策略
- **要点**：
    - 考试环境与题型（PSI 远程桌面、终端实操、允许查阅 `kubernetes.io/docs`、多集群上下文切换）
    - **新版高频考点强化**：**Gateway API（`GatewayClass`/`Gateway`/`HTTPRoute` 速写与排障，3–5 题高频）**、Helm/Kustomize、CRD/Operator 排查、PSA/RBAC/NetworkPolicy
    - 五大域考点冲刺速查表（命令/对象/场景）
    - 极速答题技巧：**`kuberc`** / shell alias / `--dry-run=client -o yaml` / `jsonpath` 速查 / 现代 `kubectl autoscale --cpu=...` 参数
    - 模拟演练与常见版本陷阱
- **实验演练**：全书 Lab 按 CKA 域重刷 + 模拟题
- **CKA 覆盖**：全部 5 域

---

## 课程安排建议

| 部分 | 章节 | 建议学时（紧凑班） | 配套实验手册 | CKA 域覆盖 |
| :--- | :---: | ---: | :--- | :---: |
| 一、基础 | 第 1–3 章 | 8 学时 | 实验 01 | 域 1 |
| 二、工作负载 | 第 4–8 章 | 12 学时 | 实验 02 / 03 / 04 / 05 / 06 | 域 2 |
| 三、网络与存储 | 第 9–10 章 | 8 学时 | 实验 07 / 08 | 域 3、域 4 |
| 四、安全 | 第 11–13 章 | 8 学时 | 实验 09 | 域 1 / 2 / 3 |
| 五、集群运维 | 第 14–16 章 | 8 学时 | 实验 12 / 10 | 域 1 / 5 |
| 六、综合与扩展 | 第 17–19 章 | 8 学时 | 实验 13 / 实验 14（可选）/ 实验 11 | 全部 5 域 |

**合计**：紧凑班约 **52 学时**（理论 24 + 实验 28）；完整班详见仓库根目录 [`课程大纲.md`](../课程大纲.md)（约 **98 学时**）。

---

## 教材与实验手册映射速查

> 下表 Lab 数量统计基于当前仓库 `manual/01–14` 实有 `## Lab N`（合计 **98 个 Lab**：必做 67 / 推荐 23 / 可选·进阶 8）；另附 [manual/00-实验镜像清单.md](../manual/00-实验镜像清单.md)。

| 教材章节 | 配套实验手册演练 | Lab 数量与分布 |
| :--- | :--- | :--- |
| 第 1 章 容器与云原生基础 | 无（前置概念，可配合 Docker 体验） | — |
| 第 2 章 概述与架构 | 实验 01（装完观察组件）+ 章内 §2.9 沙盒 | — |
| 第 3 章 集群安装与配置 | 实验 01 全部（3 节点·国内网络版）+ 附录 | 10 步安装流程 |
| 第 4 章 Pod 与容器 | 实验 02（`02-pod.md`） | 13 Lab（必做 10 / 推荐 3） |
| 第 5 章 工作负载控制器 | 实验 03（`03-workload-scheduling.md`） | 8 Lab（必做 6 / 推荐 2） |
| 第 6 章 调度器与调度策略 | 实验 04（`04-resource-scheduling.md`） | 9 Lab（必做 7 / 推荐 2） |
| 第 7 章 自动扩缩与资源治理 | 实验 05（`05-performance-and-monitoring.md`） | 7 Lab（必做 4 / 推荐 2 / 可选 1） |
| 第 8 章 配置管理 | 实验 06（`06-configmap-and-secret.md`） | 9 Lab（必做 6 / 推荐 2 / 可选 1） |
| 第 9 章 服务、负载均衡与网络 | 实验 07（`07-network-and-service.md`，Gateway API 主线） | 8 Lab（必做 6 / 推荐 1 / 可选 1） |
| 第 10 章 存储 | 实验 08（`08-storage.md`，Lab 4 装 `local-path`） | 7 Lab（必做 4 / 推荐 3） |
| 第 11 章 认证与授权 | 实验 09 Lab 1–6、Lab 12 | 7 个对应 Lab（13 Lab 总表见下） |
| 第 12 章 准入控制与容器安全 | 实验 09 Lab 7、8、11、13 | 4 个对应 Lab |
| 第 13 章 集群安全加固 | 实验 09 Lab 1、7、8、9、10 | 2 个独有新增 Lab（实验 09 共 **13 Lab**：必做 9 / 推荐 4） |
| 第 14 章 集群日常管理与维护 | 实验 12（`12-cluster-maintenance.md`） | 4 Lab（必做 3 / 可选 1） |
| 第 15 章 可观测性 | 实验 05 Lab 1/2 + 实验 14（`14-observability-optional.md`） | 3 Lab（整章可选·进阶 3） |
| 第 16 章 故障排查与可靠性 | 实验 10（`10-troubleshooting.md`） | 8 Lab（必做 5 / 推荐 3） |
| 第 17 章 Helm 与 Kustomize | 实验 13（`13-helm-delivery.md`，Helm v4） | 3 Lab（必做 2 / 推荐 1） |
| 第 18 章 综合实战 | 实验 11（`11-wordpress-app.md`） | 6 Lab（必做 5 / 可选 1） |
| 第 19 章 CKA 考试指南 | 全书按 CKA 5 域重刷 + 模拟题 | — |

---

> **说明**：本大纲为教材与实验映射总纲（v3.0，对齐 Kubernetes v1.38）。教材每章采用统一现代结构：顶部 `k8s-chapter-meta` 学习导航卡 → 学习目标 → 概念/机制讲解（含 Mermaid 图与语义化 Admonition）→ 设计指南 → 实验演练指引 → 本章小结 → 思考题（含折叠参考答案）。上表计数已与 `manual/01–14` 实有 Lab 完全对齐（含原生 Sidecar、原地垂直扩缩、Downward API 与 `ValidatingAdmissionPolicy` 推荐 Lab）。
