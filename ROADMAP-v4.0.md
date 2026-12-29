# Kubernetes 容器云原生实战课程 — v4.0 大版本升级规划（Roadmap）

> **状态**：📋 **已立项规划（待择机启动）**
> **制定日期**：2026-12-29（基于 v3.0.2 / Kubernetes v1.38.0 实测基线）
> **建议启动窗口**：**2027 年 4–5 月（配合 Kubernetes v1.39 发布）**，或 **2027 年 8–9 月（配合 Kubernetes v1.40 与 `kube-proxy IPVS` 正式移除）**

---

## 一、v4.0 升级目标与定位

v3.0 完成了“技术基线追新（v1.38.0 / Gateway API / Headlamp / Helm v4）+ 现代云原生版式 + GCP 3 节点真机实测 + 439 页回归教材的逐字口播稿”，但为了控制风险保留了原有的 19 章骨架。

**v4.0 的核心目标是完成一次彻底的“课程知识体系与章节结构升级”**，同时适配 **Kubernetes v1.39 / v1.40** 新基线，使本课程同时胜任：
1. **2027 新版 CKA 认证与 K8s 管理员标准课**（主线必学部分）；
2. **企业级云原生平台运维与 AI 基础设施进阶内训**（扩展与 AI 算力进阶部分）。

---

## 二、四大结构性手术（解决 v3.x 遗留的结构痛点）

### 手术 1：拆分过重的第 9 章（网络）
- **v3.x 痛点**：Ch09 将 CNI、Service/`kube-proxy`、CoreDNS、Gateway API（新版 CKA 3–5 题核心）与 NetworkPolicy 全塞在一章（近 900 行），学生一次吸收负担过重。
- **v4.0 方案**：拆分为两章——
  - **新 Ch09：集群内部网络、Service 与 CoreDNS**（CNI 选型 Calico/Cilium、`EndpointSlice`、`kube-proxy` `nftables` 主线与 `IPVS` 退场、CoreDNS 与 `ndots`）
  - **新 Ch10：南北向流量治理（Gateway API）与微隔离**（Envoy Gateway 全链路、金丝雀/蓝绿/TLS/`URLRewrite`/`ReferenceGrant`、NetworkPolicy 微隔离、服务网格演进视角）

### 手术 2：将 CRD / Operator 与 GitOps 升格为独立核心章与实战实验
- **v3.x 痛点**：CRD/Operator 仅附带在 Ch18 末尾一小节且无实操 Lab；GitOps（Argo CD / Flux）仅停留在 Ch17 理论收尾。
- **v4.0 方案**：
  - 独立设置 **「平台扩展（CRD / Operator）与 GitOps 持续交付」** 章节；
  - 新增独立实操实验（CRD 定义与排查、Operator 调和循环排障、Argo CD 声明式同步与漂移自愈）。

### 手术 3：新增「云原生 AI 算力与异构调度」进阶篇（选修）
- **v3.x 痛点**：DRA、Gang Scheduling（`PodGroup`）、Dynamic Pods、GPU/队列驱动弹性扩缩零散分布在 Ch06/Ch07 角落，无法作为企业内训独立卖点。
- **v4.0 方案**：
  - 整合为独立进阶章（选修模块），系统讲透 **DRA（可分区 GPU / 共享容量 / 绑定条件）→ 批处理与 Gang Scheduling（`PodGroup` 拓扑感知全有或全无调度）→ AI 推理服务弹性扩缩（KEDA / 队列与 GPU 指标）→ Dynamic Pods 演进趋势**。

### 手术 4：教材章号 ↔ 实验手册编号对齐 + 拆分巨型实验 09
- **v3.x 痛点**：
  - 教材与实验编号全程错位，且后半程交错乱序（Ch14↔实验 12、Ch15↔实验 14、Ch16↔实验 10、Ch17↔实验 13、Ch18↔实验 11）；
  - 安全理论占 Ch11/12/13 三章，但实操全部堆在 1500+ 行的单一实验 09（13 个 Lab）。
- **v4.0 方案**：
  - 实验手册按教材章号对齐编号（无独立实验的基础/备考章留空或标“无独立实验”，做到“看到第 N 章就知道找实验 N”）；
  - 原实验 09 拆为两本清晰手册：**认证授权与 Headlamp 实操** + **准入安全（PSA/CEL）与集群加固实操**。

---

## 三、v4.0 目标章节全景蓝图（22 章 · 7 阶段）

| 阶段 | v4.0 章号与名称 | 来源（v3.x 映射） | 配套实验（v4.0 对齐编号） | 定位 |
|---|---|---|---|---|
| **一、基础入门** | Ch01 容器与云原生基础 | v3 Ch01 | 无（前置认知） | 必修 |
| | Ch02 Kubernetes 概述与架构 | v3 Ch02 | 沙盒初探 / 关联 Lab 03 | 必修 |
| | Ch03 集群安装与配置 | v3 Ch03 | Lab 03（原实验 01） | 必修 / CKA 域 1 |
| **二、工作负载** | Ch04 Pod 与容器（含原生 Sidecar / Pod 级资源） | v3 Ch04 | Lab 04（原实验 02） | 必修 / CKA 域 2 |
| | Ch05 工作负载控制器（含 StatefulSet Recreate） | v3 Ch05 | Lab 05（原实验 03） | 必修 / CKA 域 2 |
| | Ch06 调度器与高级调度策略 | v3 Ch06 | Lab 06（原实验 04） | 必修 / CKA 域 2 |
| | Ch07 自动扩缩与资源治理（含原地垂直扩缩） | v3 Ch07 | Lab 07（原实验 05） | 必修 / CKA 域 2 |
| | Ch08 配置管理（ConfigMap / Secret / ESO） | v3 Ch08 | Lab 08（原实验 06） | 必修 / CKA 域 1/2 |
| **三、网络与存储** | **Ch09 集群内部网络、Service 与 CoreDNS** | **v3 Ch09 拆分（上）** | **Lab 09（原实验 07 Lab 1–4）** | 必修 / CKA 域 3 |
| | **Ch10 南北向流量治理（Gateway API）与微隔离** | **v3 Ch09 拆分（下）** | **Lab 10（原实验 07 Lab 5–8 + 增强）** | 必修 / CKA 域 3 |
| | Ch11 持久化存储与 CSI | v3 Ch10 | Lab 11（原实验 08） | 必修 / CKA 域 4 |
| **四、安全体系** | Ch12 认证、授权与 Headlamp 可视化 | v3 Ch11 | **Lab 12（原实验 09 Lab 1–6、12）** | 必修 / CKA 域 1 |
| | Ch13 准入控制（PSA / CEL）与容器安全 | v3 Ch12 | **Lab 13（原实验 09 Lab 7–11、13）** | 必修 / CKA 域 1 |
| | Ch14 集群安全加固（PKI / KMS v2 / 审计） | v3 Ch13 | 合并入 Lab 13（下篇） | 必修 / CKA 域 1 |
| **五、运维与排障** | Ch15 集群维护、升级与容灾 | v3 Ch14 | Lab 15（原实验 12） | 必修 / CKA 域 1 |
| | Ch16 可观测性（Metrics / Logs / Traces） | v3 Ch15 | Lab 16（原实验 14，可选·进阶） | 进阶 |
| | Ch17 故障排查与可靠性工程（含 EvictionRequest） | v3 Ch16 | Lab 17（原实验 10） | 必修 / CKA 域 5 |
| **六、交付与扩展** | Ch18 Helm v4 与 Kustomize 应用打包 | v3 Ch17（精炼） | Lab 18（原实验 13） | 必修 / CKA 域 1 |
| | **Ch19 平台扩展（CRD / Operator）与 GitOps 交付** | **新增独立章**（整合 Ch17/18 碎片） | **Lab 19（新增：CRD/Operator 排障 + Argo CD）** | 推荐 / CKA 域 1 |
| **七、综合、AI 与认证** | Ch20 综合实战：生产级应用发布全流程 | v3 Ch18 | Lab 20（原实验 11） | 必修 |
| | **Ch21 云原生 AI 算力与异构调度（DRA / Gang Scheduling）** | **新增选修章**（整合 Ch06/07 AI 主题） | **Lab 21（可选·进阶：DRA / KEDA 推理扩缩）** | 选修·企业进阶 |
| | Ch22 CKA 认证考试指南（2027 新考纲） | v3 Ch19 | 无（考场速查与冲刺） | 考证必读 |

> **说明**：实施时可按实际情况决定 Ch13/14 是否共用一本 Lab 13 或拆成两本；所有旧章节与实验路径需在 `mkdocs.yml`、`scripts/build_docs.py`、`scripts/render_slides.js`、`scripts/merge_ppt.js`、`课程大纲.md`、`textbook/COURSE-OUTLINE.md` 与 `manual/00-实验镜像清单.md` 中同步更新。

---

## 四、面向 Kubernetes v1.39 / v1.40 的技术演进追踪清单

> **时间线参考**：Kubernetes `v1.38.0`（*The Lotus of the Heart*）已于 **2026 年 12 月 16 日**发布（EOL `2028-02-28`）。按每年 3 个次版本（4 月 / 8 月 / 12 月，约 15 周周期）节奏：
> - **Kubernetes v1.39**：预计 **2027 年 4 月**发布
> - **Kubernetes v1.40**：预计 **2027 年 8 月**发布
> - **Helm v3 EOL**：**2027 年 2 月 28 日**

启动 v4.0 前，请对照当时正式发布的 Kubernetes Release Notes 核验以下重点变化：

| 类别 | 关键特性 / 破坏性变更 | v1.38 现状 | v1.39 / v1.40 预期与课程影响 |
|---|---|---|---|
| **破坏性变更** | **kubelet 移除 `cgroupDriver` 回退机制** | 原拟 v1.38，最终顺延至 **v1.39.0** | 节点必须使用支持 CRI `RuntimeConfig` 的运行时（`containerd 2.x`），启动 kubelet 时不再手写旧 `cgroupDriver` 配置（影响新 Ch03 / Lab 03） |
| **破坏性变更** | **`kube-proxy` IPVS 模式退场** | 自 v1.35 弃用，计划 **v1.40 移除** | 新 Ch09 全面确立 `nftables` 为默认生产模式，IPVS 退为历史背景对照 |
| **AI / 调度** | **Gang Scheduling（`PodGroup` / `CompositePodGroup` / Job `spec.scheduling` / 拓扑感知）** | v1.38 Beta（默认关闭） | 预计 v1.39/v1.40 迈向默认开启或 GA，作为新 Ch21 AI 算力调度核心 |
| **AI / 运行时** | **Dynamic Pods（`KEP-5972`，`pods/dynamic` 子资源）** | v1.38 Alpha（争议大，面向 AI Agent 动态增删容器） | 关注 v1.39/v1.40 是否进 Beta，在新 Ch04/Ch21 补充架构讨论 |
| **运维可靠性** | **`EvictionRequest` API + Deployment 先替后驱（Replacement-First Eviction）** | v1.38 Alpha；Deployment 配套支持暂定 **v1.39** | 解决单副本/有状态节点排空痛点，纳入新 Ch05 / Ch15 / Ch17 |
| **工作负载** | **`StatefulSet` `Recreate` 更新策略** | v1.38 Beta（默认开启） | 预计 v1.39 GA（注意 `kubectl rollout status` 不支持 `Recreate`），补充至新 Ch05 |
| **安全加固** | **API Server 向准入 Webhook 鉴权（短期 SA Token）& 容器级 `ulimits`** | v1.38 Alpha | 关注 v1.39 Beta 进展，补充至新 Ch13（防止 CVE-2025-1974 类准入越权） |
| **配置体验** | **环境变量文件（`valueFrom.fileKeyRef`）** | v1.38 维持 Beta | 预计 v1.39 GA，补充至新 Ch08 |

---

## 五、v4.0 实施工程纪律（启动前必读）

1. **先完成前置债**：启动 v4.0 前（或同期），先完成 `agent.md` §10 的国内云（阿里云 / 华为云）镜像加速实测，把国内网络适配沉淀完毕。
2. **四端原子重排**：章节拆分/重编号必须在同一阶段内原子同步以下全部资产，严禁半成品入库：
   - `textbook/ch01`–`ch22` + `textbook/思考题参考答案.md` + `textbook/GLOSSARY.md` + `textbook/COURSE-OUTLINE.md`
   - `manual/00-实验镜像清单.md` + 重编号后的 `manual/*.md`
   - `ppt/ch01`–`ch22`（`slide-NN.js` + `compile.js` + **逐字口播稿 `notes.js`**）+ `scripts/merge_ppt.js` + `scripts/render_slides.js`
   - `mkdocs.yml` + `scripts/build_docs.py` + `课程大纲.md` + `README.md` + `agent.md`
3. **双云实测纪律**：新版本升级路径（如 `v1.38 → v1.39`）与新增实验（CRD/Operator、Argo CD、DRA/Gang Scheduling）必须在真实 3 节点集群实测并回填脱敏输出。
4. **五重 CI 门禁 + 零越界 + 100% 逐字口播稿**：沿用并扩展 `ci/ci_validate.py`（建议在 v4.0 把 `python-pptx` 讲师备注 100% 覆盖与零元标签校验直接并入 CI 第 6 门禁）。
