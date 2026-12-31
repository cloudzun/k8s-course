# 教材术语对照表（Glossary）

> 本书核心名词**按惯例保留英文**（Pod/Node/Namespace 等不翻译）；以下为全书统一译法与对照，编写与修订时保持一致。条目按**英文术语字母序**排列，首次出现章节供检索。

| 英文术语 | 中文对照 / 说明 | 首次出现 |
| :--- | :--- | :---: |
| Audit Log | 审计日志（kube-apiserver 请求全记录，含四阶段） | 第 13 章 |
| Bound ServiceAccount Token | 绑定式 ServiceAccount 令牌（v1.24+ 由 TokenRequest API 签发，带有效期与受众限制） | 第 11 章 |
| CEL | 通用表达式语言（Common Expression Language，用于原生准入策略校验） | 第 12 章 |
| cert-manager | 证书自动签发与续期 Operator（**保留英文**） | 第 18 章 |
| cgroups v2 | 控制组 v2（Linux 统一层级资源隔离与限制机制，containerd 推荐 `SystemdCgroup = true`） | 第 1 章 |
| CNI | 容器网络接口（Container Network Interface，本课程基线 Calico v3.32+） | 第 3 章 |
| ConfigMap | 配置映射（**保留英文**） | 第 8 章 |
| Control Plane | 控制面（旧称 master，不建议使用旧称） | 第 2 章 |
| Container Runtime | 容器运行时（本课程基线 containerd 2.2） | 第 3 章 |
| CRI | 容器运行时接口（Container Runtime Interface） | 第 3 章 |
| CSI | 容器存储接口（Container Storage Interface） | 第 10 章 |
| DaemonSet | 守护控制器（**保留英文**） | 第 5 章 |
| Deployment | 部署控制器（**保留英文**） | 第 5 章 |
| Downward API | 下行 API（将 Pod/节点元数据注入容器） | 第 8 章 |
| DRA | 动态资源分配（Dynamic Resource Allocation，面向 GPU/AI 等异构硬件调度，v1.38 稳定增强） | 第 6 章 |
| Endpoints / EndpointSlice | 服务后端列表 / 下一代后端切片（大规模集群默认机制） | 第 9 章、第 16 章 |
| Envoy Gateway | 基于 Envoy 的 CNCF Gateway API 控制器（本课程 v3.0 推荐实现，v1.10+） | 第 9 章 |
| Error Budget | 故障预算（SLO 允许的不可用余量） | 第 16 章 |
| etcd | 分布式键值状态存储（**组件名保留英文**） | 第 2 章 |
| etcd snapshot | etcd 快照（控制面状态备份） | 第 14 章 |
| Gateway | 网关实例资源（Gateway API 中由平台运维定义监听端口、协议与 TLS 终止） | 第 9 章 |
| Gateway API | 网关 API（Ingress 的现代继任者，按角色分离管理七层流量） | 第 9 章 |
| GatewayClass | 网关类（Gateway API 中声明底层网关控制器模板，类似 StorageClass） | 第 9 章 |
| GitOps | 以 Git 仓库为唯一事实源的声明式持续交付模式（代表工具 Argo CD / Flux） | 第 17 章 |
| Helm / Chart | 包管理器 / 打包单元（**保留英文**） | 第 17 章 |
| Helm v4 | Helm 4.x 新一代主版本（本课程基线 v4.3.x；Helm v3 将于 2027-02 EOL） | 第 17 章 |
| HPA | 水平 Pod 自动扩缩器（`autoscaling/v2`） | 第 7 章 |
| HTTPRoute | HTTP 路由规则资源（Gateway API 中由业务开发定义主机、路径与权重分流） | 第 9 章 |
| In-Place Pod Vertical Scaling | Pod 资源原地垂直扩缩（不重建 Pod 在线调整 CPU/内存 requests/limits，v1.38 GA） | 第 7 章 |
| Ingress | 入口（传统七层路由资源，**保留英文**；`ingress-nginx` 已退役，新项目优先 Gateway API） | 第 9 章 |
| Job / CronJob | 一次性任务 / 定时任务 | 第 5 章 |
| JSONPath | 查询 JSON 的路径表达式（`kubectl -o jsonpath`） | 第 19 章 |
| Karpenter | 弹性节点自动供应器（**保留英文**） | 第 14 章 |
| KEDA | 事件驱动自动扩缩器（**保留英文**） | 第 7 章 |
| KMS v2 | 密钥管理服务 v2（etcd 静态信封加密标准方案） | 第 13 章 |
| kube-apiserver | API 服务器（**组件名保留英文**） | 第 2 章 |
| kube-controller-manager | 控制器管理器（**组件名保留英文**） | 第 2 章 |
| kube-proxy | 网络代理（**组件名保留英文**，支持 iptables / IPVS / nftables 模式） | 第 2 章 |
| kube-scheduler | 调度器（**组件名保留英文**） | 第 2 章 |
| kubectl debug | 临时容器排障命令（ephemeral containers） | 第 16 章 |
| kubelet | 节点代理（**组件名保留英文**） | 第 2 章 |
| kuberc | `kubectl` 用户偏好配置文件（v1.38 常用技巧，用于集中声明别名与默认参数） | 第 2 章 |
| Kustomize | 无模板配置定制工具（**保留英文**，base/overlay 模式） | 第 17 章 |
| LimitRange | 资源范围限制（单 Pod/容器级约束） | 第 7 章 |
| Liveness / Readiness / Startup Probe | 存活 / 就绪 / 启动探针 | 第 4 章 |
| Mutating / Validating Webhook | 准入 Webhook（修改型 / 校验型） | 第 12 章 |
| Namespace | 命名空间 | 第 2 章 |
| Native Sidecar | 原生 Sidecar 容器（`initContainers[].restartPolicy: Always`，按序启动、随主容器运行与优雅退出） | 第 4 章 |
| NetworkPolicy | 网络策略（集群内微隔离） | 第 9 章 |
| nftables | Linux 下一代包过滤框架（`kube-proxy` 新模式，替代老旧 iptables 规则链性能瓶颈） | 第 9 章 |
| Node | 节点（**保留英文**） | 第 2 章 |
| OCI | 开放容器倡议（镜像/运行时/Helm Chart 开放标准） | 第 1 章、第 17 章 |
| OIDC | 开放身份连接（企业 SSO 联邦认证标准） | 第 11 章 |
| OPA Gatekeeper / Kyverno | 第三方策略即代码引擎（**保留英文**） | 第 12 章 |
| OpenTelemetry | 开放可观测性框架（统一指标、日志、分布式追踪采集标准） | 第 15 章 |
| Operator / CRD | 操作器 / 自定义资源定义 | 第 18 章 |
| PDB | Pod 中断预算（`PodDisruptionBudget`） | 第 6 章 |
| Pod | 容器组（**保留英文**，不翻译） | 第 2 章 |
| Post-mortem | 故障复盘（无指责事后回顾） | 第 16 章 |
| PromQL | Prometheus 查询语言 | 第 15 章 |
| PSA | Pod 安全准入（Pod Security Admission，含 `privileged` / `baseline` / `restricted`） | 第 12 章 |
| PV / PVC | 持久卷 / 持久卷声明 | 第 10 章 |
| RBAC | 基于角色的访问控制 | 第 11 章 |
| ReferenceGrant | 跨命名空间引用授权资源（Gateway API 安全边界对象） | 第 9 章 |
| ReplicaSet | 副本集 | 第 5 章 |
| ResourceQuota | 资源配额（命名空间总量约束） | 第 7 章 |
| Seccomp / AppArmor | 系统调用过滤 / 强制访问控制 | 第 12 章 |
| Secret | 密钥（**保留英文**；base64 是编码而非加密） | 第 8 章 |
| SecurityContext | 安全上下文（Pod 级 / 容器级运行时安全配置） | 第 4、12 章 |
| Service | 集群内稳定访问入口（**保留英文**，不译作“服务”） | 第 2 章 |
| ServiceAccount | 服务账号（**保留英文**） | 第 11 章 |
| ServiceMonitor | Prometheus Operator 的指标抓取声明 | 第 15 章 |
| SLI / SLO / SLA | 服务级别指标 / 目标 / 协议 | 第 16 章 |
| StatefulSet | 有状态控制器（**保留英文**） | 第 5 章 |
| StorageClass | 存储类 | 第 10 章 |
| Taint / Toleration | 污点 / 容忍 | 第 6 章 |
| topologySpreadConstraints | Pod 拓扑分布约束（跨节点/可用区均衡打散） | 第 6 章 |
| Tracing | 分布式追踪（请求全链路调用分析） | 第 15 章 |
| ValidatingAdmissionPolicy | 原生声明式校验准入策略（基于 CEL，免外置 Webhook 服务） | 第 12 章 |
| Velero | 应用级灾备与迁移工具（**保留英文**） | 第 14 章 |
| Volume | 卷（Pod 级存储抽象） | 第 10 章 |
| VolumeSnapshot | 卷快照资源（持久化数据时间点保护） | 第 10 章 |
| VPA | 垂直 Pod 自动扩缩器 | 第 7 章 |
| Worker Node | 工作节点 | 第 2 章 |

> **维护规则**：新增术语先查本表；同一术语全书统一译法；**核心组件/资源名（Pod / Node / Namespace / Service / Deployment / etcd / Gateway / HTTPRoute 等）一律保留英文，不译作中文**。
