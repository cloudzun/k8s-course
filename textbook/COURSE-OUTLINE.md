# Kubernetes 课程教材大纲与 1:1 实验映射总纲（v4.0）

> **课程定位**：本课程升级为 **v4.0 三证合一（CKA + CKAD + CKS）“一核三轨”实战体系**，面向平台/运维工程师、云原生应用开发者与 Kubernetes 安全专家，完整对齐 **Kubernetes v1.38.0 · containerd 2.4.3 · Ubuntu 24.04 LTS · Calico v3.32.4 · Envoy Gateway v1.10.0 · Traefik v3.8.3 · Helm v4.3.3**。
>
> **1:1 编号对齐架构**：教材 **`ch01`–`ch26`（26 章 / 8 大模块）** 与实验手册 **`manual/01`、`03`–`24`（23 本手册 / 130 个 `## Lab N`）** 严格 1:1 编号对齐（第 2 章为 Killercoda 沙盒、第 25–26 章为认证冲刺指南，均无独立实验手册）。另附 [manual/00-实验镜像清单.md](../manual/00-实验镜像清单.md)。
>
> **实验分级统计（脚本实算）**：**130 个 Lab** = **84 必做 / 36 推荐 / 10 可选·进阶**（另有 [实验 03](../manual/03-cluster-installation.md) 10 步集群搭建主线 + CKS 平台二进制校验）。
>
> **权威依据**：对标 [Kubernetes 官方文档 Concepts](https://kubernetes.io/docs/concepts/) 与 CNCF 官方三证考纲：
> - **CKA**：集群架构/安装/配置 25%、工作负载与调度 15%、服务与网络 20%、存储 10%、故障排查 30%
> - **CKAD**：应用设计与构建 20%、应用部署 20%、可观测性与维护 15%、环境/配置与安全 25%、服务与网络 20%
> - **CKS**：Cluster Setup 15%、Cluster Hardening 15%、System Hardening 10%、Minimize Microservice Vulnerabilities 20%、Supply Chain Security 20%、Monitoring/Logging & Runtime Security 20%

---

## 模块一：基础与容器构建（Ch01–Ch03 · 13h）

### 第 1 章 容器与云原生基础 `[Core][CKAD][CKS]`

- **学时**：4h（理论 2.5h + 镜像构建实验 1.5h）
- **核心要点**：
    - 容器技术原理（Namespaces、cgroups v2、OverlayFS 镜像分层、OCI 运行时链路 `containerd` → `containerd-shim` → `runc` → CRI）
    - **OCI 镜像构建与优化**：Dockerfile 指令分层与缓存、多阶段构建、非 root 与 Distroless/Alpine 极简镜像瘦身
    - 独立守护进程工具链：`nerdctl`（`2.4.5`）+ `buildkitd`（`0.35.2`）主线与 `docker` 等价命令对照、OCI 归档导出与导入
    - 云原生全景与 CNCF 生态、编排器选型逻辑
- **配套实验**：[01-container-image-build.md](../manual/01-container-image-build.md)（4 Lab：3 必做 / 1 推荐）
- **认证覆盖**：CKAD 域 1（20%）· CKS 域 5（最小化镜像）· CKA 前置底座

### 第 2 章 Kubernetes 概述与架构 `[Core]`

- **学时**：4h（含 30min Killercoda 沙盒）
- **核心要点**：
    - 核心对象与控制循环（期望状态、命令式 vs 声明式）
    - 控制面（`kube-apiserver` / `etcd` / `kube-scheduler` / `kube-controller-manager`）与数据面（`kubelet` / `kube-proxy` / CRI）星型通信
    - 对象模型（GVK、`spec`/`status`）、`kuberc` 与 WebSockets 流式传输（v1.38）
    - 章内 Killercoda 免费沙盒演练
- **配套实验**：*无独立手册（章内 §2.9 沙盒，衔接实验 03）*
- **认证覆盖**：CKA 域 1 架构（25%）· 全证排障底座

### 第 3 章 集群安装与配置 `[CKA][CKS]`

- **学时**：5h（理论 2h + 搭建实验 3h）
- **核心要点**：
    - `kubeadm` v1.38.0 安装规划、三网段与 HA 拓扑、containerd 2.4.x + cgroups v2 / `SystemdCgroup = true`
    - `kubeadm init` 七步流程、`join` 与 TLS Bootstrap、Calico v3.32.4（`quay.io` + 云 VPC VXLAN 避坑）
    - **CKS 平台二进制完整性校验**：`sha512sum` 与 APT GPG 签名链核验
    - 国内镜像加速策略（`certs.d` / `hosts.toml`）
- **配套实验**：[03-cluster-installation.md](../manual/03-cluster-installation.md)（10 步安装主线 + 二进制校验 + 附录 A–F；`local-path` 延迟至实验 11 Lab 4）
- **认证覆盖**：CKA 域 1（25%）· CKS 域 1（二进制校验与安全基线）

---

## 模块二：工作负载与配置（Ch04–Ch08 · 23.5h）

### 第 4 章 Pod 与容器 `[Core][CKAD]`

- **学时**：5h（理论 2.5h + 实验 2.5h）
- **核心要点**：
    - Pod 逻辑主机模型、**多容器协作四大模式（Sidecar / 原生 Sidecar / Ambassador / Adapter）**
    - Init 容器与原生 Sidecar（`initContainers[].restartPolicy: Always`）
    - 生命周期探针（startup / liveness / readiness）、`postStart` / `preStop` 钩子与优雅终止
    - 资源模型：`requests`/`limits`、QoS 等级、**Pod 级 `resources`（v1.38 GA）**
- **配套实验**：[04-pod.md](../manual/04-pod.md)（14 Lab：10 必做 / 4 推荐）
- **认证覆盖**：CKA 域 2（15%）· 域 5（30%）· CKAD 域 1（20%）· 域 3（15%）

### 第 5 章 工作负载控制器 `[Core][CKAD]`

- **学时**：5h（理论 2.5h + 实验 2.5h）
- **核心要点**：
    - Deployment / ReplicaSet、滚动更新与回滚、**原生蓝绿部署（Service selector 切换）与金丝雀发布（副本比例分流）**
    - StatefulSet（稳定标识与 `volumeClaimTemplates`）、DaemonSet、Job / CronJob
    - 控制器选型决策树与排障微案例
- **配套实验**：[05-workload-controllers.md](../manual/05-workload-controllers.md)（9 Lab：6 必做 / 3 推荐）
- **认证覆盖**：CKA 域 2（15%）· CKAD 域 2（20%）

### 第 6 章 调度器与高级调度策略 `[Core][CKA]`

- **学时**：4.5h（理论 2h + 实验 2.5h）
- **核心要点**：
    - Filtering / Scoring 两阶段调度、Descheduler 重调度
    - `nodeSelector`、节点与 Pod 亲和/反亲和、**`topologySpreadConstraints`**
    - 污点与容忍、维护三步曲（`cordon`/`drain`/`uncordon`）与 `PodDisruptionBudget`
    - 异构硬件调度延伸概览（DRA 详见 Ch24）
- **配套实验**：[06-resource-scheduling.md](../manual/06-resource-scheduling.md)（9 Lab：7 必做 / 2 推荐）
- **认证覆盖**：CKA 域 2（15%）· 域 5 排障

### 第 7 章 自动扩缩与资源治理 `[Core][CKA][CKAD]`

- **学时**：5h（理论 2.5h + 实验 2.5h）
- **核心要点**：
    - `metrics-server` 指标链路、HPA v2（`behavior` 防抖窗口与 `--cpu=60%` 新参数）
    - **In-Place Pod Vertical Scaling（原地垂直扩缩，v1.38 GA）** 与 Pod 级资源池
    - HPA vs VPA vs KEDA 选型矩阵；`LimitRange` / `ResourceQuota` 与多租户四层隔离
- **配套实验**：[07-autoscaling-and-resources.md](../manual/07-autoscaling-and-resources.md)（7 Lab：4 必做 / 2 推荐 / 1 可选·进阶）
- **认证覆盖**：CKA 域 2（15%）· 域 5（30%）· CKAD 域 4（25%）

### 第 8 章 配置管理：ConfigMap 与 Secret `[Core][CKAD][CKS]`

- **学时**：4h（理论 2h + 实验 2h）
- **核心要点**：
    - ConfigMap 创建消费、`..data` 原子热更新、`subPath` 陷阱与 `immutable`
    - Secret 类型、base64 辨析与安全防线；**ESO vs Secrets Store CSI Driver** 外部密钥架构
    - Downward API 注入 Pod 元数据与生产配置治理
- **配套实验**：[08-configmap-and-secret.md](../manual/08-configmap-and-secret.md)（9 Lab：6 必做 / 2 推荐 / 1 可选·进阶）
- **认证覆盖**：CKAD 域 4（25%）· CKS 域 1/4（Secret 安全）· CKA 域 5（30%）

---

## 模块三：网络与存储（Ch09–Ch11 · 13h）

### 第 9 章 集群内部网络、Service 与 CoreDNS `[Core][CKA][CKAD]`

- **学时**：3h（理论 1.5h + 实验 1.5h）
- **核心要点**：
    - 四层网络全景与 CNI 选型（Calico v3.32.4）
    - Service 原理：**`EndpointSlice`** + `kube-proxy`（iptables / IPVS / **`nftables`**）、四种类型与 Headless
    - CoreDNS 集群域名解析规则与跨命名空间访问
- **配套实验**：[09-service-and-dns.md](../manual/09-service-and-dns.md)（4 Lab：4 必做）
- **认证覆盖**：CKA 域 3（20%）· CKAD 域 5（20%）

### 第 10 章 南北向流量（Gateway API & Ingress TLS）与 NetworkPolicy `[Core][CKA][CKAD][CKS]`

- **学时**：5h（理论 2.2h + 实验 2.8h）
- **核心要点**：
    - **Gateway API 主线（Envoy Gateway v1.10.0）**：`GatewayClass` / `Gateway` / `HTTPRoute` / `ReferenceGrant`、TLS 终止与金丝雀分流
    - **标准 Ingress 与 TLS 终止**：选用 **Traefik**（Chart `43.4.0` / `traefik:v3.8.3`）承载真机实操，规避已于 2026-03 退役的 `ingress-nginx`；`ingress2gateway` 迁移对照
    - **NetworkPolicy 微隔离**：Ingress/Egress 白名单、AND/OR 陷阱与 **CKS 阻断云主机 IMDS 元数据端点 `169.254.169.254/32`**
- **配套实验**：[10-gateway-ingress-networkpolicy.md](../manual/10-gateway-ingress-networkpolicy.md)（5 Lab：2 必做 / 3 推荐）
- **认证覆盖**：CKA 域 3（20%）· CKAD 域 5（20%）· CKS 域 1 / Ingress+TLS（15%）

### 第 11 章 持久化存储与 CSI `[Core][CKA][CKAD]`

- **学时**：5h（理论 2h + 实验 3h）
- **核心要点**：
    - Volume 抽象（`emptyDir` / `hostPath`）、PV/PVC 生命周期、访问模式与回收策略
    - StorageClass 动态供应、`WaitForFirstConsumer`、**`local-path-provisioner:v0.0.35`（实验 11 Lab 4 安装）**
    - CSI 架构、`VolumeSnapshot`、PVC 在线扩容与 NFS（RWX）选型
- **配套实验**：[11-storage.md](../manual/11-storage.md)（7 Lab：4 必做 / 3 推荐）
- **认证覆盖**：CKA 域 4 存储（10%）· CKAD 域 4（25% · 含 PVC）

---

## 模块四：安全基础（Ch12–Ch13 · 10h）

### 第 12 章 认证、授权（RBAC）与 ServiceAccount 最小权限 `[Core][CKA][CKAD][CKS]`

- **学时**：5h（理论 2h + 实验 3h）
- **核心要点**：
    - API Server 三道门模型、X.509 / OIDC / Bound ServiceAccount Token（TokenRequest API）
    - RBAC（`Role` / `ClusterRole` / Binding）、**Headlamp** Web UI 集成
    - `kubectl auth can-i` 验证、**SA 禁用自动挂载（`automountServiceAccountToken: false`）与 RBAC 过度权限审计收紧**
- **配套实验**：[12-authentication-and-authorization.md](../manual/12-authentication-and-authorization.md)（8 Lab：6 必做 / 2 推荐）
- **认证覆盖**：CKA 域 1 · CKAD 域 4 · CKS 域 1–2

### 第 13 章 准入控制（PSA / CEL）与容器安全上下文 `[Core][CKA][CKAD][CKS]`

- **学时**：5h（理论 2.5h + 实验 2.5h）
- **核心要点**：
    - Mutating / Validating 准入控制机制
    - **Pod Security Admission（PSA）**：`privileged` / `baseline` / `restricted`、`enforce` / `audit` / `warn` 与 `v1.38` 对齐
    - **`ValidatingAdmissionPolicy`（CEL 原生准入策略，GA）** 与第三方引擎（Kyverno / Gatekeeper）对照
    - `SecurityContext` 加固基线与供应链安全概览
- **配套实验**：[13-admission-and-container-security.md](../manual/13-admission-and-container-security.md)（4 Lab：2 必做 / 2 推荐）
- **认证覆盖**：CKA 域 1 · CKAD 域 4 · CKS 域 1–2

---

## 模块五：CKS 安全专家进阶（Ch14–Ch17 · 21h）

### 第 14 章 集群安全加固与 CIS 合规 `[CKA][CKS]`

- **学时**：5h（理论 2.5h + 实验 2.5h）
- **核心要点**：
    - TLS 信任链与 `kubeadm certs renew`、`etcd` 静态加密与 **KMS v2 信封加密**
    - `kubelet` 10250 认证授权收敛、API Server 审计日志四阶段与策略设计
    - **`kube-bench`（`v0.17.0`）CIS Benchmark 扫描与修复复扫**、**API 访问收敛与 `NodeRestriction` 准入加固**
- **配套实验**：[14-cluster-security-hardening.md](../manual/14-cluster-security-hardening.md)（4 Lab：2 必做 / 2 推荐）
- **认证覆盖**：CKA 域 1（25%）· CKS 域 1–2

### 第 15 章 操作系统、内核加固与微服务隔离 `[CKS]`

- **学时**：6h（理论 3h + 实验 3h）
- **核心要点**：
    - 宿主机 OS 减面、最小权限 IAM、SSH 与监听端口防火墙收敛
    - **自定义 AppArmor Profile** 与 **Localhost Seccomp Profile** 内核加固
    - **gVisor（`runsc`）沙箱运行时与 `RuntimeClass`** 强隔离
    - **Pod-to-Pod 通信加密**：Calico WireGuard（L3/L4）+ Istio `1.32.2` `PeerAuthentication: STRICT`（L7 mTLS）对照（含 Cilium 原理对比）
- **配套实验**：[15-os-kernel-sandbox-mtls.md](../manual/15-os-kernel-sandbox-mtls.md)（5 Lab：4 必做 / 1 推荐）
- **认证覆盖**：CKS 域 3（System Hardening 10%）· CKS 域 4（Microservice Vulns 20%）

### 第 16 章 容器与软件供应链安全 `[CKS][CKAD]`

- **学时**：5h（理论 2.5h + 实验 2.5h）
- **核心要点**：
    - 最小化基础镜像体积与攻击面（Distroless 非 root 对照）
    - **Trivy** 镜像 CVE 漏洞与 K8s 清单扫描、**SBOM** 生成与离线复查（**Syft** / SPDX / CycloneDX）
    - 静态安全分析：**Kubesec** 与 **KubeLinter** 评分与修复
    - 制品准入与签名：**`ImagePolicyWebhook`** 仓库白名单与故障关闭、**Cosign** 签名验签与 `@sha256` 摘要锁定、SLSA 认知
- **配套实验**：[16-supply-chain-security.md](../manual/16-supply-chain-security.md)（5 Lab：4 必做 / 1 推荐）
- **认证覆盖**：CKS 域 5（Supply Chain Security 20%）· CKAD 域 1（20%）

### 第 17 章 运行时威胁检测、审计溯源与应急取证 `[CKS]`

- **学时**：5h（理论 2.5h + 实验 2.5h）
- **核心要点**：
    - **Falco `0.44`（`modern_ebpf`）** 架构与自定义规则（`falco_rules.local.yaml`、`falco -V`）
    - 入侵应急取证：`crictl` / `strace` / `lsof` / `/proc` 定位与隔离异常容器
    - **容器运行时不可变性**（只读根文件系统、去特权与禁止提权）
    - API Server 审计日志 **`jq` 入侵溯源**
- **配套实验**：[17-runtime-security-forensics.md](../manual/17-runtime-security-forensics.md)（4 Lab：3 必做 / 1 推荐）
- **认证覆盖**：CKS 域 6（Monitoring, Logging and Runtime Security 20%）

---

## 模块六：集群运维与排障（Ch18–Ch20 · 14.5h）

### 第 18 章 集群运维、升级、API 弃用迁移与灾备 `[CKA][CKAD][CKS]`

- **学时**：4.5h（理论 2h + 实验 2.5h）
- **核心要点**：
    - 维护窗口流程与 PDB、`kubeadm` `v1.37 → v1.38` 升级路径、`etcd` 快照备份与灾备恢复
    - 控制面 HA 与 Velero 应用灾备、Karpenter 与 Cluster Autoscaler 选型
    - **Kubernetes API 弃用检测与旧清单迁移**（`pluto` + `kubectl-convert`）
- **配套实验**：[18-cluster-maintenance.md](../manual/18-cluster-maintenance.md)（5 Lab：3 必做 / 1 推荐 / 1 可选·进阶）
- **认证覆盖**：CKA 域 1（25%）/ 域 5（30%）· CKAD 域 3（15%）· CKS 域 6

### 第 19 章 可观测性：监控、日志、追踪与事件 `[Core][CKA][CKAD]`

- **学时**：4h（理论 2h + 实验 2h）
- **核心要点**：
    - 指标 / 日志 / 追踪 / 事件四大信号、`metrics-server` vs Prometheus 边界
    - 现代云原生栈：**OpenTelemetry + Prometheus + Loki/Tempo + Grafana**
    - RED / USE 黄金指标与 Alertmanager 告警收敛
- **配套实验**：[07-autoscaling-and-resources.md](../manual/07-autoscaling-and-resources.md) Lab 1–2 + [19-observability-optional.md](../manual/19-observability-optional.md)（3 Lab：3 可选·进阶，整章可选）
- **认证覆盖**：CKA 域 5 数据底座 · CKAD 域 3

### 第 20 章 故障排查与可靠性工程 `[Core][CKA][CKAD]`

- **学时**：6h（理论 2.5h + 实验 3.5h）
- **核心要点**：
    - **五层排障框架**（节点 → Pod → 容器 → 网络 → 存储）与五大经典故障树
    - **`kubectl debug`** 临时容器与 `crictl` 实战、全量故障图谱
    - 可靠性工程（零中断滚动更新、优雅终止、PDB 计算）与 SRE（SLO / Error Budget / 复盘）
- **配套实验**：[20-troubleshooting.md](../manual/20-troubleshooting.md)（8 Lab：5 必做 / 3 推荐）
- **认证覆盖**：CKA 域 5（30% · 第一重）· CKAD 域 3

---

## 模块七：交付与平台扩展（Ch21–Ch22 · 9h）

### 第 21 章 Helm v4 与 Kustomize `[Core][CKA][CKAD]`

- **学时**：4h（理论 2h + 实验 2h）
- **核心要点**：
    - **Helm v4（`v4.3.3`）** Chart 结构、Release 生命周期、OCI Chart 与 **v3 → v4 迁移指南**（v3 将于 2027-02 EOL）
    - Kustomize base / overlay 无模板定制与 Helm + Kustomize 组合实践
- **配套实验**：[21-helm-and-kustomize.md](../manual/21-helm-and-kustomize.md)（3 Lab：2 必做 / 1 推荐）
- **认证覆盖**：CKA 域 1 · CKAD 域 2（应用部署与交付）

### 第 22 章 平台扩展（CRD / Operator）与 GitOps 持续交付 `[Core][CKA][CKAD]`

- **学时**：5h（理论 2.5h + 实验 2.5h）
- **核心要点**：
    - **CRD** 定义、OpenAPI Schema 校验、短名与子资源
    - **Operator** 调和循环、成熟度模型与故障排查
    - **GitOps 持续交付闭环**（**Argo CD `v3.6.7`** 声明式部署与配置漂移自愈）
- **配套实验**：[22-crd-operator-gitops.md](../manual/22-crd-operator-gitops.md)（4 Lab：2 必做 / 2 推荐）
- **认证覆盖**：CKA 域 1/5 · CKAD 域 1/3

---

## 模块八：综合、AI 与三证冲刺（Ch23–Ch26 · 19h）

### 第 23 章 综合实战：安全合规的企业级应用发布全流程 `[Core][CKA][CKAD][CKS]`

- **学时**：5h（理论 2h + 综合实战 3h）
- **核心要点**：
    - 前后端分离架构：Gateway API（Envoy Gateway）→ Service → WordPress Deployment（HPA/探针）→ MySQL（PVC/Secret）
    - 持久化验证、生产化加固与 **CKS 安全合规验收（PSA 基线、NetworkPolicy、`trivy` 扫描）**
- **配套实验**：[23-wordpress-app.md](../manual/23-wordpress-app.md)（7 Lab：5 必做 / 2 可选·进阶）
- **认证覆盖**：综合运用（CKA / CKAD / CKS 全链路验收）

### 第 24 章 【选修】云原生 AI 算力与异构调度 `[选修·AI]`

- **学时**：4h（理论 2h + 实验 2h，不占考证主线学时）
- **核心要点**：
    - Device Plugin 局限与 **DRA（Dynamic Resource Allocation，v1.38 稳定增强）**
    - 分布式训练与批处理：**Gang Scheduling**
    - AI 推理服务弹性扩缩：队列长度、显存、TTFT 与 KEDA 缩容至 0
- **配套实验**：[24-ai-dra-optional.md](../manual/24-ai-dra-optional.md)（2 Lab：2 可选·进阶，整章可选）
- **认证覆盖**：非考证必考（企业 AI 基础设施进阶）

### 第 25 章 CKA & CKAD 双证考试指南 `[CKA][CKAD]`

- **学时**：6h（双证精讲 + 限时模拟）
- **核心要点**：
    - CKA（五域 25/15/20/10/30）与 CKAD（五域 20/20/15/25/20）考试规则与时间管理
    - 新版三大高频增量专题、极速答题技巧（`kuberc` / alias / `--dry-run=client -o yaml` / `jsonpath`）
    - 版本陷阱（`v1.37→v1.38`）与 4–6 周双证备考路线图
- **配套实验**：*无独立手册（按双证重点重刷实验 01–23）*
- **认证覆盖**：CKA 全部 5 域 · CKAD 全部 5 域

### 第 26 章 CKS 安全专家考试指南与攻防速查 `[CKS]`

- **学时**：4h
- **核心要点**：
    - CKS 认证规则（前置有效 CKA、2026-06 起续期自动顺延 CKA）与考场白名单
    - **六大能力域 26 项考点 100% 映射**与十大攻防实操速写卡
    - 2 小时节奏控制与 4–6 周 CKS 备考路线图
- **配套实验**：*无独立手册（重点重刷实验 10 / 12 / 14 / 15 / 16 / 17）*
- **认证覆盖**：CKS 全部 6 大能力域（100%）

---

## 全量 26 章 ↔ 23 本实验手册 1:1 映射速查表

> 以下数据经 Python 脚本直接扫描 `textbook/ch01`–`ch26` 与 `manual/01`、`03`–`24` 实有 `## Lab N` 生成，**合计 26 章 / 23 本手册 / 130 个 Lab（84 必做 / 36 推荐 / 10 可选·进阶）**。

| 章 | 教材文件 | 认证标签 | 配套实验手册 | Lab 统计（必做/推荐/可选） |
| :---: | :--- | :---: | :--- | :--- |
| Ch01 | `ch01-containers-and-cloud-native.md` | `[Core][CKAD][CKS]` | [01-container-image-build.md](../manual/01-container-image-build.md) | **4**（3 / 1 / 0） |
| Ch02 | `ch02-kubernetes-overview-and-architecture.md` | `[Core]` | *无独立手册（章内沙盒）* | — |
| Ch03 | `ch03-cluster-installation-and-configuration.md` | `[CKA][CKS]` | [03-cluster-installation.md](../manual/03-cluster-installation.md) | 10 步安装 + 二进制校验 |
| Ch04 | `ch04-pod-and-containers.md` | `[Core][CKAD]` | [04-pod.md](../manual/04-pod.md) | **14**（10 / 4 / 0） |
| Ch05 | `ch05-workload-controllers.md` | `[Core][CKAD]` | [05-workload-controllers.md](../manual/05-workload-controllers.md) | **9**（6 / 3 / 0） |
| Ch06 | `ch06-scheduling-and-pod-placement.md` | `[Core][CKA]` | [06-resource-scheduling.md](../manual/06-resource-scheduling.md) | **9**（7 / 2 / 0） |
| Ch07 | `ch07-autoscaling-and-resource-governance.md` | `[Core][CKA][CKAD]` | [07-autoscaling-and-resources.md](../manual/07-autoscaling-and-resources.md) | **7**（4 / 2 / 1） |
| Ch08 | `ch08-configuration-management.md` | `[Core][CKAD][CKS]` | [08-configmap-and-secret.md](../manual/08-configmap-and-secret.md) | **9**（6 / 2 / 1） |
| Ch09 | `ch09-internal-networking-service-dns.md` | `[Core][CKA][CKAD]` | [09-service-and-dns.md](../manual/09-service-and-dns.md) | **4**（4 / 0 / 0） |
| Ch10 | `ch10-gateway-ingress-and-networkpolicy.md` | `[Core][CKA][CKAD][CKS]` | [10-gateway-ingress-networkpolicy.md](../manual/10-gateway-ingress-networkpolicy.md) | **5**（2 / 3 / 0） |
| Ch11 | `ch11-storage.md` | `[Core][CKA][CKAD]` | [11-storage.md](../manual/11-storage.md) | **7**（4 / 3 / 0） |
| Ch12 | `ch12-authentication-and-authorization.md` | `[Core][CKA][CKAD][CKS]` | [12-authentication-and-authorization.md](../manual/12-authentication-and-authorization.md) | **8**（6 / 2 / 0） |
| Ch13 | `ch13-admission-and-container-security.md` | `[Core][CKA][CKAD][CKS]` | [13-admission-and-container-security.md](../manual/13-admission-and-container-security.md) | **4**（2 / 2 / 0） |
| Ch14 | `ch14-cluster-security-hardening-and-cis.md` | `[CKA][CKS]` | [14-cluster-security-hardening.md](../manual/14-cluster-security-hardening.md) | **4**（2 / 2 / 0） |
| Ch15 | `ch15-os-kernel-sandbox-and-mtls.md` | `[CKS]` | [15-os-kernel-sandbox-mtls.md](../manual/15-os-kernel-sandbox-mtls.md) | **5**（4 / 1 / 0） |
| Ch16 | `ch16-supply-chain-security.md` | `[CKS][CKAD]` | [16-supply-chain-security.md](../manual/16-supply-chain-security.md) | **5**（4 / 1 / 0） |
| Ch17 | `ch17-runtime-security-and-forensics.md` | `[CKS]` | [17-runtime-security-forensics.md](../manual/17-runtime-security-forensics.md) | **4**（3 / 1 / 0） |
| Ch18 | `ch18-cluster-maintenance-and-api-migration.md` | `[CKA][CKAD][CKS]` | [18-cluster-maintenance.md](../manual/18-cluster-maintenance.md) | **5**（3 / 1 / 1） |
| Ch19 | `ch19-observability-monitoring-logging-events.md` | `[Core][CKA][CKAD]` | [19-observability-optional.md](../manual/19-observability-optional.md) | **3**（0 / 0 / 3） |
| Ch20 | `ch20-troubleshooting-and-reliability.md` | `[Core][CKA][CKAD]` | [20-troubleshooting.md](../manual/20-troubleshooting.md) | **8**（5 / 3 / 0） |
| Ch21 | `ch21-helm-and-kustomize.md` | `[Core][CKA][CKAD]` | [21-helm-and-kustomize.md](../manual/21-helm-and-kustomize.md) | **3**（2 / 1 / 0） |
| Ch22 | `ch22-crd-operator-and-gitops.md` | `[Core][CKA][CKAD]` | [22-crd-operator-gitops.md](../manual/22-crd-operator-gitops.md) | **4**（2 / 2 / 0） |
| Ch23 | `ch23-comprehensive-practical-wordpress.md` | `[Core][CKA][CKAD][CKS]` | [23-wordpress-app.md](../manual/23-wordpress-app.md) | **7**（5 / 0 / 2） |
| Ch24 | `ch24-ai-workloads-dra-and-scheduling.md` | `[选修·AI]` | [24-ai-dra-optional.md](../manual/24-ai-dra-optional.md) | **2**（0 / 0 / 2） |
| Ch25 | `ch25-cka-ckad-exam-guide.md` | `[CKA][CKAD]` | *无独立手册（双证模拟演练）* | — |
| Ch26 | `ch26-cks-exam-guide.md` | `[CKS]` | *无独立手册（安全攻防冲刺）* | — |
| **合计** | **26 章（8 大模块）** | **一核三轨 + 选修 AI** | **23 本实验手册（`01`、`03`–`24`）** | **130 Lab（84 / 36 / 10）** |

> 完整对外版四级目录与四大推荐班型组合详见根目录 [课程大纲.md](../课程大纲.md)；全书 176 道思考题参考答案汇总见 [思考题参考答案.md](思考题参考答案.md)；统一术语见 [GLOSSARY.md](GLOSSARY.md)。
