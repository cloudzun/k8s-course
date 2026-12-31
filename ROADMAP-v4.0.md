# Kubernetes 容器云原生实战课程 — v4.0 三证合一（CKA + CKAD + CKS）课程体系重构路线图

> **状态**：🚀 **已批准启动施工（采用 Swarm 主从协作模式分四阶段推进）**
> **制定/修订日期**：2026-12-30（基于 v3.0.2 / Kubernetes v1.38.0 GCP 实测基线与 CNCF 官方 v1.37 CKA/CKAD/CKS 最新考纲）
> **基线版本**：**Kubernetes v1.38.0 · containerd 2.4.x · Ubuntu 24.04 LTS · Calico v3.32.4 · Envoy Gateway v1.10.0 · Traefik（Ingress TLS 实操对照）· Helm v4.3.3**

---

## 一、v4.0 重构目标与“一核三轨”架构定位

v3.0 完成了“技术基线追新（v1.38.0 / Gateway API / Headlamp / Helm v4）+ 现代云原生版式 + GCP 3 节点真机实测 + 439 页逐字口播稿”，但知识体系仅覆盖 CKA 单证，且保留了历史 19 章骨架与章/实验编号错位问题。

**v4.0 的核心目标是完成一次彻底的“一核三轨（Core + CKA / CKAD / CKS）”模块化课程体系重构**，使本课程同时胜任四大教学与认证场景：

1. **CKA 管理员标准课**（紧凑 ≈ 56h / 完整 ≈ 96h）：集群搭建、升级、灾备、Gateway API 网络与五层排障；
2. **CKAD 应用开发者速通课**（≈ 52h）：容器镜像构建、多容器设计模式、原生蓝绿/金丝雀发布、配置安全、API 弃用迁移与 CRD/Operator；
3. **CKS 安全专家进阶课**（≈ 34h 增量，前置 CKA）：CIS 合规（`kube-bench`）、OS 与内核加固（AppArmor / Seccomp / gVisor）、Pod-to-Pod 加密（Istio mTLS / Calico WireGuard）、软件供应链安全（Trivy / SBOM / Kubesec / KubeLinter / `ImagePolicyWebhook` / Cosign）与运行时威胁检测取证（Falco / `strace` / `lsof` / 不可变性 / Audit 溯源）；
4. **全栈三证大师班 & 企业 AI 基础设施进阶内训**（≈ 136h，含选修 DRA / Gang Scheduling AI 算力专题）。

---

## 二、已锁定的四大技术与工程决策（用户确认）

| # | 决策项 | 最终锁定方案 |
|---|---|---|
| **1** | **体系结构与实施节奏** | 采用 **“一核三轨 · 26 章 8 大模块 · 章↔实验 1:1 编号对齐”** 架构，按 **Phase 1（CKAD 100% 补齐）→ Phase 2（26 章 1:1 结构重排）→ Phase 3（CKS 独立安全模块与实验）→ Phase 4（双证/三证指南、全量课件与 CI 闭环）** 四阶段递进交付 |
| **2** | **Ingress 实操方案** | 保持 **Envoy Gateway（Gateway API）** 为生产与 CKA 主线；引入仍在积极维护的轻量 **Traefik** 承载 `networking.k8s.io/v1` `Ingress` + TLS Secret 真机实操，同时覆盖 CKAD（20%）与 CKS（15%）官方考纲，规避已 EOL 的 `ingress-nginx` |
| **3** | **CKS Pod-to-Pod 加密路线** | 保留现有 **Calico v3.32.4** 基础集群，在安全实验上叠加 **Istio `PeerAuthentication: STRICT`（L7 mTLS）+ Calico WireGuard（L3/L4 节点间加密）** 对照与原理对比（含 Cilium 透明加密架构对照），不推翻前序 Calico 网络基线 |
| **4** | **容器镜像构建工具** | 采用 **独立守护进程方案**：以 **`nerdctl` + `buildkitd` 独立守护进程**（直接复用节点 `containerd 2.4.x` 运行时，兼容 Docker CLI 体验）为核心实操链路，并同步提供 **Docker（`dockerd` 独立守护进程）** 100% 等价命令对照，共同服务于 CKAD 镜像构建与 CKS 基础镜像瘦身 |

---

## 三、五大结构性手术（整合原 v4.0 手术 + 三证升级）

1. **手术 1（拆分过重网络章）**：原 Ch09 拆分为 **Ch09 集群内部网络、Service 与 CoreDNS** + **Ch10 南北向流量（Gateway API & Ingress TLS）与 NetworkPolicy（含 IMDS `169.254.169.254` 防护）**。
2. **手术 2（CRD/Operator 与 GitOps 升格独立章）**：整合原 Ch17 GitOps 与 Ch18 CRD/Operator 碎片为 **Ch22 平台扩展（CRD / Operator）与 GitOps 持续交付** + 独立实操 **Lab 22**。
3. **手术 3（新增独立 CKS 安全专家进阶篇）**：拆分巨型原实验 09（13 Lab）为 **Lab 12 / Lab 13 / Lab 14**，并在安全基础（Ch12–Ch13）之后系统构建 **Ch14（集群加固与 CIS）+ Ch15（OS/内核/沙箱/mTLS）+ Ch16（软件供应链安全）+ Ch17（运行时安全 Falco 与入侵取证）** 四大硬核安全章与 4 本独立安全实验手册。
4. **手术 4（AI 算力异构调度独立为选修章）**：将原 Ch06/Ch07 中零散的 DRA、Gang Scheduling 与 KEDA 推理扩缩整合为 **Ch24【选修】云原生 AI 算力与异构调度** + **Lab 24（可选·进阶）**，不挤占考证主线学时。
5. **手术 5（全仓 1:1 编号对齐与认证徽章化）**：教材 `ch01`–`ch26` ↔ 实验 `manual/01`–`24` ↔ 课件 `ppt/ch01`–`ch26` 严格 1:1 编号对齐（无独立实验的 Ch02/Ch25/Ch26 留空），顶部导航卡统一增加 **认证标签（`[Core]` / `[CKA]` / `[CKAD]` / `[CKS]` / `[选修·AI]`）**。

---

## 四、v4.0 目标章节与 1:1 实验全景蓝图（26 章 · 8 大模块 · 23 本实验手册）

| 模块 | 新章与教材文件（`textbook/`） | 认证标签 | 配套实验手册（`manual/`，1:1 对齐） | 来源与定位 |
| :--- | :--- | :---: | :--- | :--- |
| **一、基础与容器构建** | **Ch01** `ch01-containers-and-cloud-native.md` 容器原理与 OCI 镜像构建实战 | `[Core][CKAD][CKS]` | `01-container-image-build.md`（新增） | 原 Ch01 升级 + Dockerfile/多阶段/nerdctl+buildkitd |
| | **Ch02** `ch02-kubernetes-overview-and-architecture.md` Kubernetes 概述、架构与对象模型 | `[Core]` | *无独立手册（章内 Killercoda 沙盒）* | 原 Ch02 |
| | **Ch03** `ch03-cluster-installation-and-configuration.md` 集群安装、配置与二进制校验 | `[CKA][CKS]` | `03-cluster-installation.md`（原实验 01） | 原 Ch03 + CKS 平台二进制 `sha512sum` 校验 |
| **二、工作负载与配置** | **Ch04** `ch04-pod-and-containers.md` Pod、多容器设计模式与生命周期 | `[Core][CKAD]` | `04-pod.md`（原实验 02） | 原 Ch04 + Ambassador/Adapter 多容器实操 |
| | **Ch05** `ch05-workload-controllers.md` 工作负载控制器与原生发布策略 | `[Core][CKAD]` | `05-workload-controllers.md`（原实验 03） | 原 Ch05 + 原生 Service 蓝绿/金丝雀 Lab |
| | **Ch06** `ch06-scheduling-and-pod-placement.md` 调度器与高级调度策略 | `[Core][CKA]` | `06-resource-scheduling.md`（原实验 04） | 原 Ch06（DRA 迁至 Ch24） |
| | **Ch07** `ch07-autoscaling-and-resource-governance.md` 自动扩缩与资源治理 | `[Core][CKA][CKAD]` | `07-autoscaling-and-resources.md`（原实验 05） | 原 Ch07 |
| | **Ch08** `ch08-configuration-management.md` 配置管理（ConfigMap / Secret / ESO） | `[Core][CKAD][CKS]` | `08-configmap-and-secret.md`（原实验 06） | 原 Ch08 |
| **三、网络与存储** | **Ch09** `ch09-internal-networking-service-dns.md` 集群内部网络、Service 与 CoreDNS | `[Core][CKA][CKAD]` | `09-service-and-dns.md`（原实验 07 Lab 1–4） | 原 Ch09 拆分（上） |
| | **Ch10** `ch10-gateway-ingress-and-networkpolicy.md` 南北向流量（Gateway API & Ingress TLS）与 NetworkPolicy | `[Core][CKA][CKAD][CKS]` | `10-gateway-ingress-networkpolicy.md`（原实验 07 Lab 5–8 重构） | 原 Ch09 拆分（下）+ Traefik Ingress TLS + IMDS 阻断 |
| | **Ch11** `ch11-storage.md` 持久化存储与 CSI | `[Core][CKA][CKAD]` | `11-storage.md`（原实验 08，保留 `local-path` 在 Lab 4 红线） | 原 Ch10 |
| **四、安全基础** | **Ch12** `ch12-authentication-and-authorization.md` 认证、授权（RBAC）与 ServiceAccount 最小权限 | `[Core][CKA][CKAD][CKS]` | `12-authentication-and-authorization.md`（原实验 09 上篇） | 原 Ch11 + SA 禁用自动挂载与 RBAC 逆向审计 |
| | **Ch13** `ch13-admission-and-container-security.md` 准入控制（PSA / CEL）与容器安全上下文 | `[Core][CKA][CKAD][CKS]` | `13-admission-and-container-security.md`（原实验 09 中篇） | 原 Ch12 核心（供应链独立至 Ch16） |
| **五、CKS 安全专家进阶** | **Ch14** `ch14-cluster-security-hardening-and-cis.md` 集群安全加固与 CIS 合规（PKI / KMS v2 / API 收敛 / kube-bench） | `[CKA][CKS]` | `14-cluster-security-hardening.md`（原实验 09 下篇 + 新增） | 原 Ch13 升级 + `kube-bench` + `NodeRestriction` + API 加固 |
| | **Ch15** `ch15-os-kernel-sandbox-and-mtls.md` 操作系统、内核加固与微服务隔离（OS / AppArmor / Seccomp / gVisor / mTLS） | `[CKS]` | `15-os-kernel-sandbox-mtls.md`（新增） | **全新**：宿主机减面/防火墙 + AppArmor/Seccomp + gVisor + Istio mTLS / Calico WireGuard |
| | **Ch16** `ch16-supply-chain-security.md` 容器与软件供应链安全（Trivy / SBOM / 静态分析 / ImagePolicyWebhook / Cosign） | `[CKS][CKAD]` | `16-supply-chain-security.md`（新增） | **全新**：镜像瘦身 + Trivy + SBOM + Kubesec/KubeLinter + ImagePolicyWebhook + Cosign |
| | **Ch17** `ch17-runtime-security-and-forensics.md` 运行时威胁检测、审计溯源与应急取证（Falco / 不可变性 / strace / Audit） | `[CKS]` | `17-runtime-security-forensics.md`（新增） | **全新**：Falco 规则 + 节点取证（`crictl`/`strace`/`lsof`/`/proc`）+ 不可变性 + Audit `jq` 溯源 |
| **六、集群运维与排障** | **Ch18** `ch18-cluster-maintenance-and-api-migration.md` 集群运维、升级、API 弃用迁移与灾备 | `[CKA][CKAD][CKS]` | `18-cluster-maintenance.md`（原实验 12 + 新增） | 原 Ch14 + CKAD API Deprecations 迁移专题 |
| | **Ch19** `ch19-observability-monitoring-logging-events.md` 可观测性：监控、日志与事件 | `[Core][CKA][CKAD]` | `19-observability-optional.md`（原实验 14，整章可选） | 原 Ch15 |
| | **Ch20** `ch20-troubleshooting-and-reliability.md` 故障排查与可靠性工程 | `[Core][CKA][CKAD]` | `20-troubleshooting.md`（原实验 10） | 原 Ch16 |
| **七、交付与平台扩展** | **Ch21** `ch21-helm-and-kustomize.md` Helm v4 与 Kustomize 应用打包交付 | `[Core][CKA][CKAD]` | `21-helm-and-kustomize.md`（原实验 13） | 原 Ch17 精炼（GitOps 迁至 Ch22） |
| | **Ch22** `ch22-crd-operator-and-gitops.md` 平台扩展（CRD / Operator）与 GitOps 持续交付 | `[Core][CKA][CKAD]` | `22-crd-operator-gitops.md`（新增） | **新增独立章**：CRD/CR 实操 + Operator 调和排障 + Argo CD |
| **八、综合、AI 与三证冲刺** | **Ch23** `ch23-comprehensive-practical-wordpress.md` 综合实战：安全合规的企业级应用发布全流程 | `[Core][CKA][CKAD][CKS]` | `23-wordpress-app.md`（原实验 11 + 安全合规验收） | 原 Ch18 升级 |
| | **Ch24** `ch24-ai-workloads-dra-and-scheduling.md` 【选修】云原生 AI 算力与异构调度（DRA / Gang Scheduling） | `[选修·AI]` | `24-ai-dra-optional.md`（新增，可选·进阶） | 整合原 Ch06/07 AI 算力与异构调度专题 |
| | **Ch25** `ch25-cka-ckad-exam-guide.md` CKA & CKAD 双证考试指南与高频速查 | `[CKA][CKAD]` | *无独立手册（考场冲刺演练）* | 原 Ch19 升级为双证冲刺指南 |
| | **Ch26** `ch26-cks-exam-guide.md` CKS 安全专家考试指南与攻防速查 | `[CKS]` | *无独立手册（安全攻防冲刺）* | **全新**：CKS 6 大域冲刺速查与模拟演练 |

---

## 五、四阶段施工计划与验收标准

### Phase 1：CKAD 100% 考纲补齐（里程碑 v3.5）
- **目标**：在不破坏现有 19 章骨架的前提下，以最小成本补齐全部 CKAD 增量知识点与可运行实验。
- **交付项**：
  1. 升级 Ch01 容器镜像构建理论（Dockerfile 多阶段、非 root、精简、OCI 导出），新增 `manual/15-container-image-build.md`（`nerdctl` + `buildkitd` 独立守护进程 + `docker` 等价命令对照，Phase 2 移至 `01`）；
  2. 补强 Ch04 Ambassador / Adapter 多容器模式，在 `manual/02-pod.md` 新增 Lab 14；
  3. 在 `manual/03-workload-scheduling.md` 新增 Lab 9（原生 Service selector 蓝绿切换 + 双 Deployment 副本比金丝雀发布）；
  4. 升级 `manual/07-network-and-service.md` Lab 8 为基于 **Traefik** 的真实可运行 `networking.k8s.io/v1` Ingress + TLS 实操；
  5. 在 Ch14 新增 “API 弃用（Deprecations）与版本迁移” 专题，并在 `manual/12-cluster-maintenance.md` 新增 Lab 5；
  6. 新增 `manual/16-crd-operator.md`（CRD/CR 发现、创建、验证与 Operator 排障，Phase 2 移至 `22`）；
  7. 升级 Ch19 增加 CKAD 考纲速查与高频题型；同步 `00-实验镜像清单.md`、`课程大纲.md`、`textbook/COURSE-OUTLINE.md`、`mkdocs.yml`、`CHANGELOG.md` 并通过 `ci/ci_validate.py`。

### Phase 2：26 章 1:1 结构重排（里程碑 v4.0-alpha）
- **目标**：落地五大结构性手术，实现 `textbook/ch01`–`ch26`、`manual/01`–`24`、`ppt/ch01`–`ch26` 1:1 编号对齐与站内链接原子更新。
- **交付项**：
  1. 拆分原 Ch09 → 新 Ch09 + Ch10；拆分原实验 07 → Lab 09 + Lab 10；
  2. 拆分巨型原实验 09 → Lab 12 + Lab 13 + Lab 14；
  3. 独立 Ch22（CRD/Operator + GitOps）+ Lab 22（含 Argo CD）；独立 Ch24（选修 AI 算力 DRA/Gang Scheduling）+ Lab 24；
  4. 全量教材/实验/课件重编号，全站导航卡追加认证徽章，更新所有站内链接、`mkdocs.yml`、`scripts/*` 并通过 `ci/ci_validate.py`。

### Phase 3：CKS 独立安全模块与实验建设 + GCP 真机实测（里程碑 v4.0-beta）
- **目标**：100% 覆盖 CKS 6 大能力域 26 项考点，并在 GCP 真实 3 节点 Ubuntu 24.04 + Kubernetes v1.38 集群上端到端验证全部新增 CKAD/CKS 实验。
- **交付项**：
  1. 升级 Ch03/Lab 03（`sha512sum` 平台二进制校验）、Ch10/Lab 10（Egress 阻断 `169.254.169.254/32` 节点元数据）、Ch12/Lab 12（SA `automountServiceAccountToken: false` 与 RBAC 逆向收紧）、Ch14/Lab 14（`kube-bench` 扫描修复 + `NodeRestriction` + API 访问收敛）、Ch23/Lab 23（安全合规验收）；
  2. 全新编写 **Ch15 + Lab 15**（OS 减面/SSH/防火墙 + 自定义 AppArmor & Seccomp + gVisor `RuntimeClass` + Istio mTLS / Calico WireGuard）；
  3. 全新编写 **Ch16 + Lab 16**（Dockerfile 瘦身 + Trivy + SBOM + Kubesec/KubeLinter + `ImagePolicyWebhook` + Cosign）；
  4. 全新编写 **Ch17 + Lab 17**（Falco 规则与告警 + `crictl`/`strace`/`lsof`/`/proc` 取证 + 容器不可变性 + Audit `jq` 溯源）；
  5. **GCP 真机实测**：搭建 3 节点 Ubuntu 24.04 + K8s v1.38 集群跑通所有新增实验，脱敏回填真实终端输出（统一 `node1/node2/node3` 与 `192.168.0.11/12/13`），消除所有新实验 `⏳` 标记并销毁临时云资源。

### Phase 4：三证冲刺指南、课件全量同步与五重 CI 收官（里程碑 v4.0 正式版）
- **目标**：完成全部三件套与自动化分发工程闭环。
- **交付项**：
  1. 完善 **Ch25（CKA & CKAD 双证考试指南）** 与全新编写 **Ch26（CKS 考试指南与攻防速查）**；
  2. 补齐并同步 `ppt/ch01`–`ch26` 全部页面源码 + 100% 第一人称逐字口播稿 `notes.js` + `ppt/course-master/`，编译分章与完整版 PPTX、渲染 reveal.js 网页课件；
  3. 同步更新 `课程大纲.md`、`textbook/COURSE-OUTLINE.md`、`textbook/GLOSSARY.md`、`textbook/思考题参考答案.md`、`manual/00-实验镜像清单.md`、`README.md`、`agent.md`、`mkdocs.yml`、`scripts/build_docs.py`、`scripts/export_standard_md.py`、`scripts/merge_ppt.js`、`CHANGELOG.md`；
  4. 全量通过 `render_slides.js`、`export_standard_md.py`、`build_docs.py`、`mkdocs build --strict` 与 `ci/ci_validate.py`（含 PPTX 越界检查）。

---

## 六、面向 Kubernetes v1.39 / v1.40 的后续演进追踪清单

> 以下上游特性持续追踪，待对应正式版发布后纳入 v4.1+ 增量升级：
> - **v1.39**：kubelet 移除 `cgroupDriver` 回退机制（需 CRI `RuntimeConfig`）；`StatefulSet` `Recreate` 策略 GA；`EvictionRequest` API 与先替后驱演进；`valueFrom.fileKeyRef` GA；API Server 向准入 Webhook 鉴权（短期 SA Token）Beta。
> - **v1.40**：`kube-proxy` IPVS 模式正式移除（全面确立 `nftables` 为默认生产模式）；Gang Scheduling（`PodGroup`）与 Dynamic Pods 演进。
