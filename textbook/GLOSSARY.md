# 教材术语对照表（Glossary · v4.0）

> 本书核心名词**按惯例保留英文**（Pod/Node/Namespace 等不翻译）；以下为 v4.0 三证合一（CKA + CKAD + CKS）全书统一译法与对照，编写与修订时保持一致。条目按**英文术语字母序**排列，首次出现章节对应 v4.0 的 26 章体系供检索。

| 英文术语 | 中文对照 / 说明 | 首次出现 |
| :--- | :--- | :---: |
| Ambassador / Adapter / Sidecar | 大使 / 适配器 / 边车（Pod 多容器协作经典设计模式） | 第 4 章 |
| API Deprecation / Pluto | API 弃用与移除 / 开源 API 弃用扫描工具（配合 `kubectl-convert` 完成清单迁移） | 第 18 章 |
| AppArmor | Linux 内核强制访问控制框架（按路径与能力约束容器进程，支持 `localhost/` 自定义 Profile） | 第 15 章 |
| Argo CD | 面向 Kubernetes 的声明式 GitOps 持续交付控制器（本课程基线 v3.6.7） | 第 22 章 |
| Audit Log | 审计日志（`kube-apiserver` 请求全记录，含四阶段；配合 `jq` 实现入侵溯源） | 第 14 章、第 17 章 |
| Bound ServiceAccount Token | 绑定式 ServiceAccount 令牌（v1.24+ 由 TokenRequest API 签发，带有效期与受众限制） | 第 12 章 |
| BuildKit | 现代 OCI 容器镜像构建引擎（本课程采用独立 `buildkitd` 守护进程，复用节点 `containerd 2.4.x`） | 第 1 章 |
| CEL | 通用表达式语言（Common Expression Language，用于原生 `ValidatingAdmissionPolicy` 准入校验） | 第 13 章 |
| cert-manager | 证书自动签发与续期 Operator（**保留英文**） | 第 22 章 |
| cgroups v2 | 控制组 v2（Linux 统一层级资源隔离与限制机制，containerd 推荐 `SystemdCgroup = true`） | 第 1 章 |
| CIS Benchmark / kube-bench | 互联网安全中心 Kubernetes 安全基准 / 自动化合规扫描工具（本课程基线 `v0.17.0`） | 第 14 章 |
| CNI | 容器网络接口（Container Network Interface，本课程基线 Calico v3.32.4） | 第 3 章 |
| ConfigMap | 配置映射（**保留英文**） | 第 8 章 |
| Container Runtime | 容器运行时（本课程基线 containerd 2.4.x） | 第 3 章 |
| Control Plane | 控制面（旧称 master，不建议使用旧称） | 第 2 章 |
| Cosign | Sigstore 生态容器镜像签名与验签工具（配合 `@sha256` 摘要锁定防篡改） | 第 16 章 |
| CRI | 容器运行时接口（Container Runtime Interface） | 第 3 章 |
| CSI | 容器存储接口（Container Storage Interface） | 第 11 章 |
| DaemonSet | 守护控制器（**保留英文**） | 第 5 章 |
| Deployment | 部署控制器（**保留英文**） | 第 5 章 |
| Distroless | 无发行版极简基础镜像（仅含运行期二进制与最小依赖，无 Shell 与包管理器） | 第 1 章、第 16 章 |
| Downward API | 下行 API（将 Pod/节点元数据注入容器） | 第 8 章 |
| DRA | 动态资源分配（Dynamic Resource Allocation，面向 GPU/AI 等异构硬件的现代调度标准，v1.38 稳定增强） | 第 24 章 |
| Endpoints / EndpointSlice | 服务后端列表 / 下一代后端切片（大规模集群默认机制） | 第 9 章、第 20 章 |
| Envoy Gateway | 基于 Envoy 的 CNCF Gateway API 控制器（本课程主线推荐实现，v1.10.0） | 第 10 章 |
| Error Budget | 故障预算（SLO 允许的不可用余量） | 第 20 章 |
| ESO | 外部密钥操作器（External Secrets Operator，将外部 Vault/云 KMS 密钥同步为 K8s Secret） | 第 8 章 |
| etcd | 分布式键值状态存储（**组件名保留英文**） | 第 2 章 |
| etcd snapshot | etcd 快照（控制面状态备份） | 第 18 章 |
| Falco | CNCF 运行时威胁检测引擎（本课程基线 0.44，`modern_ebpf` 驱动 + `falco_rules.local.yaml` 自定义规则） | 第 17 章 |
| Gang Scheduling | 成组调度（分布式 AI 训练中所有 Worker 副本同起同停的“全有或全无”调度语义） | 第 24 章 |
| Gateway | 网关实例资源（Gateway API 中由平台运维定义监听端口、协议与 TLS 终止） | 第 10 章 |
| Gateway API | 网关 API（Ingress 的现代继任者，按角色分离管理七层流量） | 第 10 章 |
| GatewayClass | 网关类（Gateway API 中声明底层网关控制器模板，类似 StorageClass） | 第 10 章 |
| GitOps | 以 Git 仓库为唯一事实源的声明式持续交付模式（代表工具 Argo CD / Flux） | 第 22 章 |
| gVisor | 开源用户态内核沙箱容器运行时（执行二进制为 `runsc`，通过 `RuntimeClass` 提供强隔离） | 第 15 章 |
| Headlamp | 现代 Kubernetes Web UI（SIG UI 推荐，替代已归档的 `kubernetes-dashboard`） | 第 12 章 |
| Helm / Chart | 包管理器 / 打包单元（**保留英文**） | 第 21 章 |
| Helm v4 | Helm 4.x 新一代主版本（本课程基线 v4.3.3；Helm v3 将于 2027-02 EOL） | 第 21 章 |
| HPA | 水平 Pod 自动扩缩器（`autoscaling/v2`） | 第 7 章 |
| HTTPRoute | HTTP 路由规则资源（Gateway API 中由业务开发定义主机、路径与权重分流） | 第 10 章 |
| ImagePolicyWebhook | 镜像策略准入 Webhook（内置准入插件，调用外部校验后端拦截违规镜像仓库或标签） | 第 16 章 |
| IMDS | 实例元数据服务（Instance Metadata Service，云主机 `169.254.169.254` 端点，CKS 需通过 Egress NetworkPolicy 阻断） | 第 10 章 |
| Immutability | 不可变性（容器运行时防篡改原则：只读根文件系统、去特权、`allowPrivilegeEscalation: false`） | 第 17 章 |
| In-Place Pod Vertical Scaling | Pod 资源原地垂直扩缩（不重建 Pod 在线调整 CPU/内存 requests/limits，v1.38 GA） | 第 7 章 |
| Ingress | 入口（传统七层路由资源，**保留英文**；`ingress-nginx` 已于 2026-03 退役，本课程用 Traefik 承载实操，新项目优先 Gateway API） | 第 10 章 |
| Istio / PeerAuthentication | CNCF 服务网格（本课程基线 1.32.2）/ 网格 mTLS 策略对象（`STRICT` 模式强制加密并拦截明文流量） | 第 15 章 |
| Job / CronJob | 一次性任务 / 定时任务 | 第 5 章 |
| JSONPath | 查询 JSON 的路径表达式（`kubectl -o jsonpath`） | 第 25 章 |
| Karpenter | 弹性节点自动供应器（**保留英文**） | 第 18 章 |
| KEDA | 事件驱动自动扩缩器（**保留英文**，支持按队列长度缩容至 0） | 第 7 章、第 24 章 |
| KMS v2 | 密钥管理服务 v2（etcd 静态信封加密标准方案） | 第 14 章 |
| kube-apiserver | API 服务器（**组件名保留英文**） | 第 2 章 |
| kube-controller-manager | 控制器管理器（**组件名保留英文**） | 第 2 章 |
| kube-proxy | 网络代理（**组件名保留英文**，支持 iptables / IPVS / nftables 模式） | 第 2 章 |
| kube-scheduler | 调度器（**组件名保留英文**） | 第 2 章 |
| kubectl debug | 临时容器排障命令（ephemeral containers） | 第 20 章 |
| kubelet | 节点代理（**组件名保留英文**） | 第 2 章 |
| KubeLinter | 面向 Kubernetes YAML 清单与 Helm Chart 的静态安全与最佳实践扫描工具 | 第 16 章 |
| kuberc | `kubectl` 用户偏好配置文件（v1.38 常用技巧，用于集中声明别名与默认参数） | 第 2 章 |
| Kubesec | 面向 Kubernetes 资源清单的安全风险评分与静态分析工具 | 第 16 章 |
| Kustomize | 无模板配置定制工具（**保留英文**，base/overlay 模式） | 第 21 章 |
| LimitRange | 资源范围限制（单 Pod/容器级约束） | 第 7 章 |
| Liveness / Readiness / Startup Probe | 存活 / 就绪 / 启动探针 | 第 4 章 |
| Multi-stage Build | 多阶段构建（Dockerfile 中分离编译环境与运行环境，大幅缩减最终镜像体积与攻击面） | 第 1 章、第 16 章 |
| Mutating / Validating Webhook | 准入 Webhook（修改型 / 校验型） | 第 13 章 |
| Namespace | 命名空间 | 第 2 章 |
| Native Sidecar | 原生 Sidecar 容器（`initContainers[].restartPolicy: Always`，按序启动、随主容器运行与优雅退出） | 第 4 章 |
| nerdctl | 面向 containerd 的 Docker 兼容 CLI 工具（配合独立 `buildkitd` 完成 OCI 镜像构建、导出与管理） | 第 1 章 |
| NetworkPolicy | 网络策略（集群内微隔离） | 第 10 章 |
| nftables | Linux 下一代包过滤框架（`kube-proxy` 新模式，替代老旧 iptables 规则链性能瓶颈） | 第 9 章 |
| Node | 节点（**保留英文**） | 第 2 章 |
| NodeRestriction | 节点限制准入插件（限制 kubelet 仅能修改自身节点对象及调度到本节点的 Pod，防横向越权） | 第 14 章 |
| OCI | 开放容器倡议（镜像/运行时/Helm Chart 开放标准） | 第 1 章、第 21 章 |
| OIDC | 开放身份连接（企业 SSO 联邦认证标准） | 第 12 章 |
| OPA Gatekeeper / Kyverno | 第三方策略即代码引擎（**保留英文**） | 第 13 章 |
| OpenTelemetry | 开放可观测性框架（统一指标、日志、分布式追踪采集标准） | 第 19 章 |
| Operator / CRD | 操作器 / 自定义资源定义 | 第 22 章 |
| PDB | Pod 中断预算（`PodDisruptionBudget`） | 第 6 章 |
| Pod | 容器组（**保留英文**，不翻译） | 第 2 章 |
| Pod-to-Pod Encryption | Pod 间东西向通信加密（本课程涵盖 Calico WireGuard L3/L4 节点间加密与 Istio `STRICT` mTLS L7 双向认证） | 第 15 章 |
| Post-mortem | 故障复盘（无指责事后回顾） | 第 20 章 |
| PromQL | Prometheus 查询语言 | 第 19 章 |
| PSA | Pod 安全准入（Pod Security Admission，含 `privileged` / `baseline` / `restricted`） | 第 13 章 |
| PV / PVC | 持久卷 / 持久卷声明 | 第 11 章 |
| RBAC | 基于角色的访问控制 | 第 12 章 |
| ReferenceGrant | 跨命名空间引用授权资源（Gateway API 安全边界对象） | 第 10 章 |
| ReplicaSet | 副本集 | 第 5 章 |
| ResourceQuota | 资源配额（命名空间总量约束） | 第 7 章 |
| RuntimeClass | 运行时类（集群级对象，用于声明并选择 `runsc` / `kata` 等不同容器隔离运行时） | 第 15 章 |
| SBOM | 软件物料清单（Software Bill of Materials，常见标准格式为 SPDX 与 CycloneDX） | 第 16 章 |
| Seccomp | 安全计算模式（Linux 系统调用白名单过滤机制，支持 `RuntimeDefault` 与 `Localhost`） | 第 13 章、第 15 章 |
| Secret | 密钥（**保留英文**；base64 是编码而非加密） | 第 8 章 |
| SecurityContext | 安全上下文（Pod 级 / 容器级运行时安全配置） | 第 4、13 章 |
| Service | 集群内稳定访问入口（**保留英文**，不译作“服务”） | 第 2 章 |
| ServiceAccount | 服务账号（**保留英文**） | 第 12 章 |
| ServiceMonitor | Prometheus Operator 的指标抓取声明 | 第 19 章 |
| SLI / SLO / SLA | 服务级别指标 / 目标 / 协议 | 第 20 章 |
| SLSA | 软件制品供应链安全级别框架（Supply-chain Levels for Software Artifacts） | 第 16 章 |
| StatefulSet | 有状态控制器（**保留英文**） | 第 5 章 |
| StorageClass | 存储类 | 第 11 章 |
| Syft | 开源 SBOM 生成工具（可将容器镜像或源码目录导出为 SPDX / CycloneDX 清单） | 第 16 章 |
| Taint / Toleration | 污点 / 容忍 | 第 6 章 |
| topologySpreadConstraints | Pod 拓扑分布约束（跨节点/可用区均衡打散） | 第 6 章 |
| Tracing | 分布式追踪（请求全链路调用分析） | 第 19 章 |
| Traefik | 轻量开源 Ingress Controller（本课程选用 Chart 43.4.0 / `traefik:v3.8.3` 承载 `Ingress` + TLS 真机实操，规避已 EOL 的 `ingress-nginx`） | 第 10 章 |
| Trivy | 开源综合安全扫描器（支持容器镜像 CVE 漏洞、K8s 配置缺陷与 SBOM 离线复查） | 第 16 章 |
| ValidatingAdmissionPolicy | 原生声明式校验准入策略（基于 CEL，免外置 Webhook 服务） | 第 13 章 |
| Velero | 应用级灾备与迁移工具（**保留英文**） | 第 18 章 |
| Volume | 卷（Pod 级存储抽象） | 第 11 章 |
| VolumeSnapshot | 卷快照资源（持久化数据时间点保护） | 第 11 章 |
| VPA | 垂直 Pod 自动扩缩器 | 第 7 章 |
| WireGuard | 轻量现代 Linux 内核级 VPN 加密隧道协议（Calico 可一键启用实现节点间 L3/L4 Pod 流量透明加密） | 第 15 章 |
| Worker Node | 工作节点 | 第 2 章 |

> **维护规则**：新增术语先查本表；同一术语全书统一译法；**核心组件/资源名（Pod / Node / Namespace / Service / Deployment / etcd / Gateway / HTTPRoute 等）一律保留英文，不译作中文**。
