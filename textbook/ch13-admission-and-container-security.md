# 第 13 章 准入控制（PSA / CEL）与容器安全上下文

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（PSA v1.38 · CEL GA）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2.5h + 实验 2.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch12-authentication-and-authorization/">第 12 章 认证、授权（RBAC）与 ServiceAccount 最小权限</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/13-admission-and-container-security/">实验 13 准入控制（PSA / CEL）与容器安全</a>（Lab 1–4）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1 / CKAD 域 4 / CKS 域 1–2（准入策略与容器安全）</span></div>
</div>

> 本章讲解安全模型的**第三道门**（准入控制）与**容器安全上下文加固**——第 12 章管“谁能访问集群”（认证与授权），本章管“提交的 YAML 合不合规、容器进程跑得安不安全”。全章基于 **Kubernetes v1.38**，涵盖 **Pod Security Admission（`v1.38` 版本锁定）**、原生 **ValidatingAdmissionPolicy（CEL 表达式准入策略，GA）**、`securityContext` 与私有仓库凭据 `imagePullSecrets`（软件供应链安全实操将在 **第 16 章《容器与软件供应链安全》** 深度展开）。配套 [实验 13“准入控制（PSA / CEL）与容器安全”](../manual/13-admission-and-container-security.md) Lab 1–4。

## 学习目标

学完本章，你应该能够：

1. 准确画出 `kube-apiserver` 准入控制完整流水线（Mutating → Schema 校验 → Validating → etcd），说清进程内准入与外部 Webhook 的本质差异
2. 掌握 **Pod Security Admission（PSA）** 三个安全级别（`privileged` / `baseline` / `restricted`）、三种动作与 **`v1.38` 版本标签锁定**的渐进落地策略
3. 掌握 **ValidatingAdmissionPolicy（CEL 表达式，GA）** 的核心原理，能独立编写可运行的策略清单与 `ValidatingAdmissionPolicyBinding`
4. 全面对比内置 PSA、原生 `ValidatingAdmissionPolicy`（CEL）与第三方策略引擎（Kyverno / OPA Gatekeeper），做出合理选型
5. 熟练配置 `securityContext` 核心加固字段（`runAsNonRoot` / `runAsUser` / `readOnlyRootFilesystem` / `capabilities` / `seccompProfile` / `appArmorProfile` / `hostUsers`），区分 Pod 级与容器级作用域
6. 解释 `imagePullSecrets` 私有仓库拉取凭据与 **Cosign / Sigstore 供应链镜像签名校验**闭环
7. 独立排查 PSA `violates PodSecurity`、Webhook 故障拦截与 `CreateContainerConfigError` 等生产高频安全问题

---

## 13.1 准入控制：API Server 的第三道门

### 13.1.1 完整准入流水线

第 12 章的三道门中，**准入控制（Admission Control）发生在认证和授权之后、对象写入 `etcd` 之前**——它是资源落盘前的最后一道技术闸门。更细粒度地看，准入阶段本身分为两个严格有序的阶段：**先修改（Mutating），再做对象 Schema 校验，最后做合规校验（Validating）**。

<!-- 原 ASCII 图已转为 Mermaid -->

```mermaid
flowchart LR
    auth["认证 + 授权\n（第 12 章）"] --> mut["阶段 1：Mutating\n· 内置修改控制器\n· MutatingWebhook\n（如注入默认值/Sidecar）"]
    mut --> schema["Object Schema\n格式校验"]
    schema --> val["阶段 2：Validating\n· 内置校验（PSA / Quota）\n· ValidatingAdmissionPolicy (CEL)\n· ValidatingWebhook"]
    val -->|"全部通过"| etcd[("写入 etcd")]
    val -. "任一拒绝" .-> deny["403 Forbidden\n返回明确违规原因"]

    style auth fill:#E8F4FD,stroke:#4A90D9
    style mut fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style schema fill:#F5F5F5,stroke:#666666
    style val fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style etcd fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style deny fill:#FDECEA,stroke:#D94F4F
```

> 读图要点：**为什么必须“先 Mutating、再 Validating”？** 因为 Mutating 阶段会修改请求内容（例如 `LimitRange` 补默认 `requests`、`ServiceAccount` 自动挂载配置、Istio 注入 Sidecar 容器）。Validating 必须等所有“改完的结果”定型后，才能做最终合法性判决，避免出现“补默认值之前校验不通过”或“注入的 Sidecar 绕过安全检查”。

### 13.1.2 内置准入控制器（前后知识点的汇聚点）

| 准入控制器 | 类型 | 核心职责 | 关联章节 |
|:---|:---:|:---|:---|
| `LimitRange` | Mutating + Validating | 给未写资源的容器自动填默认值 + 拦截单 Pod 资源超限 | 第 7 章 |
| `ResourceQuota` | Validating | 拦截命名空间累计资源/对象数量超配（`exceeded quota`） | 第 7 章 |
| `ServiceAccount` | Mutating | 校验 SA 存在性并按需注入 Bound Token 投影卷 | 第 12 章 |
| `NamespaceLifecycle` | Validating | 阻止在正在删除（`Terminating`）的命名空间里创建新对象 | — |
| **`PodSecurity`** | Validating | 按命名空间标签强制校验 Pod 安全标准（§13.2） | 本章 |
| **`ValidatingAdmissionPolicy`** | Validating | 在 `kube-apiserver` **进程内**直接执行 CEL 表达式校验（§13.3） | 本章 |
| `Mutating / ValidatingAdmissionWebhook` | 外部 HTTP 回调 | 将请求转发给集群外或业务命名空间的策略服务（如 Kyverno / OPA） | 本章 |

!!! abstract "核心认知"
    你在第 7 章遇到的 `exceeded quota`、第 12 章之后遇到的 `violates PodSecurity`，以及企业里拦截 `:latest` 镜像标签的报错，**全部发生在准入控制这一关**——此时用户的身份（认证）与操作权限（授权）都已经通过，拦住它的是“对象内容本身不合规”。

---

## 13.2 Pod Security Admission（PSA）：内置 Pod 安全基线

> **版本提示**：PSA 的前身 **PodSecurityPolicy（PSP）** 已于 **K8s v1.21 弃用、v1.25 彻底移除**。在 **Kubernetes v1.38** 中，任何依赖旧版 `PodSecurityPolicy` 的教程或 Helm Chart 均已失效，统一使用内置的 **PSA**。

### 13.2.1 三个安全级别（由松到严）

PSA 将官方《Pod Security Standards（PSS）》固化为三个标准安全级别：

| 级别 | 安全定位 | 核心限制与要求（逐级叠加） | 适用场景 |
|:---|:---|:---|:---|
| **`privileged`** | 完全放开 | 无任何限制，等同于不启用 PSA | 极少数系统组件命名空间（如 `kube-system`、CNI/CSI 驱动） |
| **`baseline`** | **最小安全底线（默认推荐）** | 禁止 `privileged: true`、`hostNetwork`/`hostPID`/`hostIPC`、`hostPath`、特权端口（非标准）、危险 `capabilities`（如 `SYS_ADMIN`）等 | **大多数常规业务命名空间的起步标准** |
| **`restricted`** | **纵深加固（核心/多租户）** | 包含 `baseline` 全部限制 **+** 强制 `runAsNonRoot: true`、`allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]`（仅允许 `add: ["NET_BIND_SERVICE"]`）、`seccompProfile.type: RuntimeDefault`（或 `Localhost`）及受限卷类型 | **生产核心业务、金融、多租户共享集群与新上线微服务** |

> **关键细节**：`restricted` 级别允许的卷类型是白名单（如 `configMap`、`downwardAPI`、`emptyDir`、`persistentVolumeClaim`、`projected`、`secret`、`csi`），严禁 `hostPath`。

**PSS 核心控制项对照速查**：

| 检查维度 | `privileged` | `baseline` | `restricted` |
|:---|:---|:---|:---|
| `hostNetwork` / `hostPID` / `hostIPC` | 允许 | **禁止** | **禁止** |
| `securityContext.privileged: true` | 允许 | **禁止** | **禁止** |
| `capabilities` | 无限制 | 仅允许默认安全子集（禁 `SYS_ADMIN`/`NET_ADMIN` 等） | **必须 `drop: ["ALL"]`**，仅允许 `add: ["NET_BIND_SERVICE"]` |
| `hostPath` 卷 | 允许 | **禁止** | **禁止**（且限制为标准安全卷白名单） |
| `hostPorts` | 允许 | **禁止**（除明确 `0`/未设） | **禁止** |
| `allowPrivilegeEscalation` | 允许 | 允许 | **必须显式设为 `false`** |
| `runAsNonRoot` | 不限制 | 不限制 | **必须设为 `true`**（Pod 级或所有容器级） |
| `seccompProfile.type` | 不限制 | 仅限 `RuntimeDefault`/`Localhost`（若显式设置） | **必须显式设为 `RuntimeDefault` 或 `Localhost`** |
| `appArmorProfile.type` | 不限制 | 若设置则仅限 `RuntimeDefault`/`Localhost` | 若设置则仅限 `RuntimeDefault`/`Localhost` |
| `procMount` | 允许 | 仅限 `Default` | 仅限 `Default` |

### 13.2.2 实施方式：命名空间标签与 `v1.38` 版本锁定

PSA 通过给 **Namespace 打标签**生效，包含三个**动作**（可同时叠加使用）：

| 动作标签 | 违规行为 | 典型用途 |
|:---|:---|:---|
| `pod-security.kubernetes.io/enforce` | **直接拒绝创建**（返回 `403 Forbidden`） | 已经改造合规的命名空间强卡红线 |
| `pod-security.kubernetes.io/audit` | 允许创建，但写入 **API Server 审计日志** | 存量业务盘点与长期安全合规追踪 |
| `pod-security.kubernetes.io/warn` | 允许创建，但向客户端终端返回 **Warning 警告** | 开发者联调提示与上线前灰度观察 |

**生产强烈建议显式锁定版本标签（例如 `v1.38`）**：

```bash
# 生产推荐写法：enforce=baseline 锁定 v1.38，同时对 restricted 做 audit + warn 提前预警！
kubectl label namespace app-prod \
  pod-security.kubernetes.io/enforce=baseline \
  pod-security.kubernetes.io/enforce-version=v1.38 \
  pod-security.kubernetes.io/audit=restricted \
  pod-security.kubernetes.io/audit-version=v1.38 \
  pod-security.kubernetes.io/warn=restricted \
  pod-security.kubernetes.io/warn-version=v1.38
```

!!! warning "生产避坑：为什么不要在生产写 `enforce-version=latest`？"
    如果不写 `*-version` 标签，默认值是 `latest`。一旦集群未来从 `v1.38` 升级到 `v1.39`，而新版 PSS 恰巧收紧了某条 `restricted` 校验规则，原本稳定运行的 Deployment 在滚动重启时就可能**瞬间无法创建新 Pod**！正确做法是：**先用 `audit`/`warn` 观察有哪些应用违规 → 逐步改造修复 → 再切 `enforce` 并显式锁定 `v1.38`**，每次升级集群后再有计划地演进安全标签版本。

### 13.2.3 违规报错三要素解读

```bash
kubectl -n app-prod run bad --image=busybox --privileged
```

```text
Error from server (Forbidden): pods "bad" is forbidden: violates PodSecurity "baseline:v1.38":
privileged (container "bad" must not set securityContext.privileged=true)
```

报错永远清晰给出三要素：① **违反的级别与版本**（`baseline:v1.38`）；② **违反的规则名**（`privileged`）；③ **直接修复提示**（`must not set securityContext.privileged=true`）。

---

## 13.3 ValidatingAdmissionPolicy：CEL 原生准入策略（GA） ⭐

### 13.3.1 为什么 Kubernetes 要把策略引擎做进内核？

过去多年，PSA 只能管“Pod 安全”这一件事；如果想强制实施“**所有业务镜像必须来自公司内网 Harbor**”“**禁止使用 `:latest` 标签**”“**所有 Deployment 至少 2 副本**”这类组织级策略，唯一办法是部署外部 `ValidatingAdmissionWebhook`（例如 Kyverno 或 OPA Gatekeeper）。

但外部 Webhook 有三个绕不开的工程痛点：

1. **网络延迟与可用性放大**：每次 API 写请求都要跨网络调一次外部策略 Pod；一旦 Webhook Pod 崩溃且配置了 `failurePolicy: Fail`，**整个集群控制面都可能锁死**（甚至连修复 Webhook 自己的更新都被拦住！）。
2. **TLS 证书运维负担**：Webhook Server 必须持续维护与轮换自签 TLS 证书及 `caBundle`。
3. **资源开销**：为了保证控制面高可用，策略控制器本身往往需要多副本 HA 部署与监控。

因此，Kubernetes 推出了 **`ValidatingAdmissionPolicy`（`admissionregistration.k8s.io/v1`，v1.30+ GA，v1.38 成熟标配）**：使用轻量、确定性、无副作用的 **CEL（Common Expression Language）** 表达式，**直接在 `kube-apiserver` 进程内存中毫秒级完成校验**，零外部网络调用、零证书运维、零额外组件！

### 13.3.2 双对象分离架构

与 RBAC“定义与绑定分离”一脉相承，`ValidatingAdmissionPolicy` 也拆分为两个集群级对象：

- **`ValidatingAdmissionPolicy`**：定义**规则逻辑本身**（匹配什么资源 `matchConstraints`、可选 `variables` 变量、CEL `validations` 校验表达式、可选 `paramKind` 参数化 CRD）。
- **`ValidatingAdmissionPolicyBinding`**：定义**规则生效范围与动作**（绑定哪个 `policyName`、作用于哪些 `namespaceSelector`、以及触发违规时的 `validationActions`——`Deny` / `Warn` / `Audit`，支持像 PSA 一样渐进式灰度！）。

### 13.3.3 可直接运行的实战 YAML 示例

下面这套清单实现三条典型生产红线：① 禁止使用 `:latest` 或未指定标签的镜像；② 生产命名空间镜像必须来自受信任私有仓库 `registry.company.internal/`；③ 所有业务容器必须显式声明 `resources.limits.memory`。

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: prod-workload-guardrails
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
    - apiGroups: ["apps"]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["deployments", "statefulsets"]
  variables:
  - name: containers
    expression: "object.spec.template.spec.containers"
  validations:
  - expression: "variables.containers.all(c, !c.image.endsWith(':latest') && c.image.contains(':'))"
    message: "禁止使用 :latest 或无标签镜像，请指定明确版本标签或 @sha256 摘要"
    reason: Invalid
  - expression: "variables.containers.all(c, c.image.startsWith('registry.company.internal/'))"
    message: "生产镜像必须来自受信任的内部仓库 registry.company.internal/"
    reason: Forbidden
  - expression: "variables.containers.all(c, has(c.resources.limits) && has(c.resources.limits.memory))"
    message: "所有容器必须显式设置 resources.limits.memory 防止 OOM 拖垮节点"
    reason: Invalid
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: prod-workload-guardrails-binding
spec:
  policyName: prod-workload-guardrails
  validationActions: ["Deny", "Audit"]     # 可先设 ["Warn", "Audit"] 灰度观察，再切 ["Deny", "Audit"]
  matchResources:
    namespaceSelector:
      matchLabels:
        env: prod                          # 仅对带 env=prod 标签的命名空间生效，不影响 kube-system
```

!!! tip "进阶提示：CEL 变更能力（MutatingAdmissionPolicy）"
    如果你需要“校验之前自动给对象**打默认标签或注入字段**”（修改型能力），社区也在推进与 `ValidatingAdmissionPolicy` 对应的原生 **`MutatingAdmissionPolicy`**（CEL 修改型策略，Beta 演进阶段）。在现阶段生产环境中，纯校验场景首选已 GA 的 `ValidatingAdmissionPolicy`；复杂修改、自动生成资源或校验镜像签名则仍搭配 Kyverno 等策略引擎。

### 13.3.4 全景对比：PSA vs CEL 原生策略 vs Webhook（Kyverno / OPA）

| 对比维度 | 内置 PSA | `ValidatingAdmissionPolicy`（CEL） | Kyverno / OPA Gatekeeper |
|:---|:---|:---|:---|
| **执行位置** | `kube-apiserver` 进程内 | `kube-apiserver` 进程内 | 外部 Webhook Pod（HTTP 回调） |
| **延迟与故障域** | 极低，无外部依赖 | **极低（微秒/毫秒级），零控制面锁死风险** | 相对较高，需保障 Webhook HA 与证书 |
| **策略语言** | 预置 3 级别（不可自定义） | **CEL 表达式**（简洁强类型，非图灵完备） | Kyverno：YAML 声明式；OPA：Rego（表达力极强） |
| **管辖资源** | 仅 Pod 安全标准 | **任意 K8s 资源与 CRD** | 任意 K8s 资源与 CRD |
| **Mutate（修改）** | ❌ 不支持 | 仅校验（修改型 `MutatingAdmissionPolicy` 演进中） | ✅ **完整支持**（改字段/自动生成配套资源） |
| **镜像签名校验** | ❌ 不支持 | ❌ 不支持（无法发起外部网络查签名） | ✅ **原生支持**（Kyverno 直验 Cosign/Notary） |
| **策略报告/CLI** | 靠 `audit`/`warn` | 轻量原生 | 生态完善（`PolicyReport` CRD、CI 离线测试） |

> **选型决策逻辑**：
>
> - **第一层（必开）**：用内置 **PSA** 定死 Pod 安全底线（`baseline` / `restricted` + 锁定 `v1.38`）。
> - **第二层（优先）**：纯资源校验规则（镜像仓库白名单、禁 `:latest`、必带 `limits`、命名规范）优先用**原生 `ValidatingAdmissionPolicy`**（CEL），性能最优、运维零负担。
> - **第三层（按需）**：需要自动注入/生成资源（Mutate/Generate）、跨资源查外部数据、校验 Cosign 镜像签名或统一合规大盘报告时，再引入 **Kyverno**（YAML 友好，上手快）或 **OPA Gatekeeper**（跨云/微服务统一 Rego 策略复用）。

#### 进阶技巧：`matchConditions` 豁免与 Kyverno 对照示例

在 `ValidatingAdmissionPolicy` 中，可利用 `matchConditions` 在执行主校验前精准豁免特定对象（例如跳过带有特定运维注解的应急修复任务，或排除 `kube-system` 关键系统组件）；也可以配合 `paramKind` 引用 `ConfigMap` 或自定义 CRD 实现**一份策略模板、多命名空间不同阈值参数**。

以下为实现同样“要求所有容器声明 `resources.limits`”需求的 **Kyverno `ClusterPolicy`** 声明式写法，供与 §13.3.3 的 CEL 策略直观对照：

```yaml
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: require-resources
spec:
  validationFailureAction: Enforce         # 也支持 Audit 先观察后阻断
  rules:
  - name: require-limits
    match:
      any:
      - resources:
          kinds: ["Pod"]
          namespaces: ["prod"]
    validate:
      message: "所有生产 Pod 必须显式声明 resources.limits"
      pattern:
        spec:
          containers:
          - resources:
              limits:
                memory: "?*"
```

#### 参数化策略示例（`paramKind`）与本地验证输出

当不同命名空间需要共用同一套 CEL 规则、但阈值各不相同时（例如测试环境允许 `replicas: 1`，核心生产环境要求 `replicas >= 2`），只需通过 `paramKind` 引用一个 `ConfigMap` 即可动态传参，避免复制粘贴多份策略：

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: min-replicas-prod
  namespace: platform-policies
data:
  minReplicas: "2"
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: require-min-replicas
spec:
  failurePolicy: Fail
  paramKind:
    apiVersion: v1
    kind: ConfigMap
  matchConstraints:
    resourceRules:
    - apiGroups: ["apps"]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["deployments"]
  validations:
  - expression: "object.spec.replicas >= int(params.data.minReplicas)"
    messageExpression: "'Deployment 副本数 (' + string(object.spec.replicas) + ') 不得低于策略要求: ' + params.data.minReplicas"
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: require-min-replicas-prod
spec:
  policyName: require-min-replicas
  paramRef:
    name: min-replicas-prod
    namespace: platform-policies
    parameterNotFoundAction: Deny
  validationActions: ["Deny", "Audit"]
  matchResources:
    namespaceSelector:
      matchLabels:
        env: prod
```

部署上述策略后，在 `env=prod` 命名空间创建单副本 Deployment 时，API Server 在进程内即刻拦截并返回动态报错：

```text
The deployments "demo-api" is invalid: : ValidatingAdmissionPolicy 'require-min-replicas'
with binding 'require-min-replicas-prod' denied request:
Deployment 副本数 (1) 不得低于策略要求: 2
```

!!! warning "生产避坑：外部 Webhook 的 `failurePolicy: Fail` 死锁风险"
    如果给第三方 `ValidatingWebhookConfiguration` 或 `MutatingWebhookConfiguration` 配置了 **`failurePolicy: Fail`**，一旦策略服务 Pod 故障崩溃或网络分区，且 `namespaceSelector` **忘记排除 `kube-system`**，就可能连重建策略 Pod 自身或核心 DNS/CNI 的请求也被自己拦截，造成整个集群陷入“死锁”！生产配置 Webhook 务必做到三点：① `namespaceSelector` 排除 `kube-system` 及 Webhook 自身命名空间；② 合理设置 `timeoutSeconds`（如 5–10 秒，避免拖垮 API Server 请求池）；③ 纯校验规则能迁往进程内 `ValidatingAdmissionPolicy`（CEL）就优先迁移。

---

## 13.4 SecurityContext：容器与 Pod 加固

### 13.4.1 默认风险与核心字段

第 1 章演示过：许多官方镜像默认以 **root（UID 0）** 身份运行。容器内 root 与宿主机共享同一个 Linux 内核——一旦应用漏洞被利用且容器配置不当（如赋予了过宽的 Capabilities 或挂载了 `hostPath`），攻击者就可能发生**容器逃逸**，接管整台工作节点。

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: hardened-web
spec:
  hostUsers: false                        # v1.33+ GA：启用 Linux User Namespace 隔离，映射容器 root 为宿主机非特权 UID
  automountServiceAccountToken: false     # 无需调 API Server 时禁用自动挂 Token
  securityContext:                        # 【Pod 级】对 Pod 内全部容器生效
    runAsNonRoot: true                    # 强制非 root（UID 0 直接拒绝启动）
    runAsUser: 1000                       # 指定运行用户 UID
    runAsGroup: 1000                      # 指定运行用户组 GID
    fsGroup: 1000                         # 挂载卷的文件属组自动设为 1000
    seccompProfile:
      type: RuntimeDefault                # 使用 containerd 内置默认 seccomp 系统调用白名单
  containers:
  - name: app
    image: registry.company.internal/web:1.8.2
    securityContext:                      # 【容器级】仅对本容器生效，可覆盖 Pod 级同名字段
      allowPrivilegeEscalation: false     # 禁止子进程通过 setuid 等机制提权
      readOnlyRootFilesystem: true        # 根文件系统只读（防止攻击者落盘木马或改代码）
      capabilities:
        drop: ["ALL"]                     # 先丢弃全部 Linux 内核能力（最小能力原则）
        add: ["NET_BIND_SERVICE"]         # 按需仅加回绑定 80/443 低端口能力
      appArmorProfile:                    # v1.30+ GA：原生支持 AppArmor 强制访问控制策略
        type: RuntimeDefault
    volumeMounts:
    - name: tmp-dir
      mountPath: /tmp                     # 只读根下为应用显式挂载可写临时 emptyDir
  volumes:
  - name: tmp-dir
    emptyDir:
      sizeLimit: 100Mi
```

**关键字段速查表**：

| 字段 | 作用与防什么 | 生产标准建议 |
|:---|:---|:---|
| `runAsNonRoot: true` + `runAsUser: 1000` | 禁止 UID 0 启动并明确固定非特权 UID，防 root 权限滥用 | **必填组合**（单写 `runAsUser` 易被改回 0；单写 `runAsNonRoot` 对默认 root 镜像会启动失败） |
| `readOnlyRootFilesystem: true` | 容器镜像层只读，防恶意写入/篡改二进制 | 搭配 `emptyDir`（挂载 `/tmp`、`/var/cache`）使用 |
| `capabilities.drop: ["ALL"]` | 剥离 `SYS_ADMIN`、`NET_RAW` 等高危内核能力 | 搭配 `add: ["NET_BIND_SERVICE"]`（若非必要，端口改用 8080 连 add 都不需要） |
| `allowPrivilegeEscalation: false` | 内核态置位 `no_new_privs`，禁止 `setuid` 子进程提权 | `restricted` 级别强制要求 |
| `seccompProfile: RuntimeDefault` | 拦截 `mount`、`ptrace` 等危险 Linux 系统调用，收敛内核攻击面 | `restricted` 级别强制要求（未设则为 `Unconfined`） |
| `appArmorProfile`（v1.30+ GA） | 原生字段替代旧注解，限制容器对特定文件/网络的内核级操作 | 宿主机内核启用 AppArmor 时推荐设为 `RuntimeDefault` |
| `hostUsers: false`（v1.33+ GA） | 启用 User Namespace：即使容器内确实是 root，映射到宿主机上也是无权普通 UID | 极适合难以改造为非 root 的老旧镜像（需运行时支持） |

### 13.4.2 “自觉”与“强制”的协同关系

- **`SecurityContext`** 是 Pod **自己声明**的安全加固细节（“我自觉遵守安全规范”）；
- **PSA / `ValidatingAdmissionPolicy`** 是集群/命名空间下发的**强制红线**（“你不达标就不让你创建”）。

二者绝非二选一，而是上下游配合：`restricted` 级别强制检查的，正是 `runAsNonRoot`、`allowPrivilegeEscalation: false`、`drop: ["ALL"]` 与 `seccompProfile: RuntimeDefault` 这套字段。

---

## 13.5 供应链镜像安全概览与运行时防御基线

> **章节衔接说明**：本节建立 `imagePullSecrets` 与供应链安全闭环的核心概念基线；完整的容器镜像瘦身、Trivy 漏洞扫描、SBOM、静态清单分析（Kubesec / KubeLinter）、`ImagePolicyWebhook` 与 Cosign 验签实操将在 CKS 进阶篇 **第 16 章《容器与软件供应链安全》** 深度展开。

### 13.5.1 私有仓库凭据：`imagePullSecrets`

拉取私有镜像仓库（Harbor / ECR / ACR）时，`kubelet` 需要使用 `kubernetes.io/dockerconfigjson` 类型的 Secret 认证：

```bash
# ① 在目标命名空间创建仓库凭据 Secret（每个命名空间需独立创建）
kubectl create secret docker-registry regcred -n app-prod \
  --docker-server=registry.company.internal \
  --docker-username=<user> \
  --docker-password=<token>
```

在 Pod 中通过 `spec.imagePullSecrets` 显式引用（或在 `ServiceAccount` 上配置 `imagePullSecrets` 实现同 SA 自动继承，减少重复配置）。

### 13.5.2 软件供应链安全闭环（Cosign / Sigstore）

仅靠 `imagePullSecrets` 和“禁 `:latest`”仍无法防止构建流水线被投毒或仓库镜像标签被篡改。现代云原生供应链推崇基于 **Sigstore / Cosign** 的“签名 + 摘要锁定 + 准入验签 + 运行时监测”闭环：

```mermaid
flowchart LR
    ci["1. CI 构建\n精简镜像 (Distroless)\n生成 SBOM 物料清单"] --> scan["2. 漏洞扫描\nTrivy / Grype\n阻断 Critical CVE"]
    scan --> sign["3. Cosign 签名\nOIDC 无密钥或 KMS 签名\n推送至 OCI 仓库"]
    sign --> admit["4. 准入验签\nKyverno verifyImages\n校验签名 + 锁定 @sha256"]
    admit --> rt["5. 运行时基线\nseccomp + 只读根\nFalco (eBPF) 异常行为告警"]

    style ci fill:#E8F4FD,stroke:#4A90D9
    style scan fill:#FFF3E0,stroke:#E08A3C
    style sign fill:#E8F4FD,stroke:#4A90D9
    style admit fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style rt fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：**生产高敏业务建议使用镜像摘要（`image@sha256:...`）替代可变标签**，并借助 Cosign 把签名作为 OCI Artifact 一并存储在仓库中。准入阶段验证签名通过后才放行部署，运行阶段再用基于 eBPF 的 **Falco** 实时捕获“容器内意外拉起 `/bin/sh`”“读取 `/etc/shadow`”等入侵特征。

### 13.5.3 真实生产排障微案例

!!! failure "真实生产排障微案例：开启 `restricted` 后 Nginx 镜像报错 `CreateContainerConfigError`"
    **现象**：安全团队将某新建命名空间打上了 `enforce=restricted`、`enforce-version=v1.38`。研发在 Pod YAML 中加上了 `runAsNonRoot: true`，但启动后 Pod 一直卡在 `CreateContainerConfigError`，`kubectl describe pod` 显示：
    `Error: container has runAsNonRoot and image will run as root (pod: "web", container: nginx)`

    **根因**：官方基础镜像 `nginx:1.27` 的 `Dockerfile` 默认 `USER root`（因为需要写 `/var/cache/nginx`、`/var/run/nginx.pid` 并绑定 80 端口）。只写 `runAsNonRoot: true` 而不更换镜像或设置非特权 `runAsUser`，`kubelet` 在启动容器时会直接拦截。

    **修复方案（按推荐优先级）**：

    1. **首选**：改用非 root 官方镜像（如 `nginxinc/nginx-unprivileged:1.27`，默认以 UID `101` 监听 `8080` 端口），同时为 `/var/cache/nginx` 与 `/var/run` 挂载可写 `emptyDir`。
    2. **备选**：若为短期难以改造的遗留 root 镜像，优先评估是否可启用 `hostUsers: false`（User Namespace 隔离）；否则将该老应用临时放入独立命名空间并设置为 `enforce=baseline` + `warn=restricted`，制定限期改造计划，**绝不为单个老应用把整个生产命名空间降级成 `privileged`**！

#### 准入与容器安全故障速查表

| 报错关键词 / 现象 | 高概率根因 | 第一时间定位与修复 |
|:---|:---|:---|
| `violates PodSecurity "baseline:v1.38"` | 命名空间开启了 `enforce=baseline`，清单含 `privileged`/`hostPath`/`hostNetwork` 等 | 按报错提示逐项移除高危字段，确需特权的系统组件迁移至专属 ns |
| `violates PodSecurity "restricted:v1.38"` | 缺少 `runAsNonRoot`/`allowPrivilegeEscalation: false`/`drop: ["ALL"]`/`seccompProfile` | 对照 §13.4.1 模板补齐 Pod/容器级 `securityContext` |
| `CreateContainerConfigError`（runAsNonRoot） | 设了 `runAsNonRoot: true`，但基础镜像默认 `USER root` 且未指定非零 UID | 更换 unprivileged 镜像或显式设非零 `runAsUser` 并挂载可写 `emptyDir` |
| 容器启动报 `Read-only file system` | 开启 `readOnlyRootFilesystem: true` 后应用尝试写入 `/tmp` 或日志目录 | 精准挂载 `emptyDir` 到应用必需的可写子目录，勿直接关掉只读根 |
| 挂载卷报 `Permission denied` | 非 root `runAsUser` 对新挂载卷目录无写权限 | 在 Pod 级补充 `fsGroup`（与 `runAsGroup` 对齐）自动赋权 |
| `ImagePullBackOff` / `ErrImagePull` | 命名空间缺 `imagePullSecrets`、仓库地址/凭据错误或摘要拼写有误 | 核对目标 ns 内的 `dockerconfigjson` Secret 与 Pod/SA 的 `imagePullSecrets` |
| 创建任何资源超时报错 `failed calling webhook` | 外部策略 Webhook Pod 故障/网络不通且 `failurePolicy: Fail` | 先 `kubectl get validatingwebhookconfigurations` 排查，紧急恢复时剔除或修正 `namespaceSelector` |

---

## 13.6 实验演练指引

本章对应 [实验 13“准入控制（PSA / CEL）与容器安全”](../manual/13-admission-and-container-security.md) Lab 1–4：

- **Lab 1（SecurityContext 安全上下文，必做）**：先观察默认容器 `whoami` 为 `root` 的基线，再叠加 `runAsNonRoot`、`runAsUser: 1000`、`readOnlyRootFilesystem` 与 `capabilities.drop: ["ALL"]` 对比验证
- **Lab 2（Pod Security Admission，必做）**：为测试命名空间打上 `enforce=baseline`（锁定 `v1.38`）标签，亲手触发 `privileged` 与 `hostPath` 违规拒绝，再部署合规 Pod 验证通过
- **Lab 3（PSA 三动作对比，推荐）**：在同一集群对照 `enforce` / `audit` / `warn` 三个命名空间标签的行为差异，体会渐进式落地路径
- **Lab 4（`ValidatingAdmissionPolicy` CEL 原生准入校验，推荐）**：零外部 Webhook 部署原生 CEL 策略拦截超额副本 Deployment，并观察 `deployments/scale` 子资源绕过风险

> **教学建议**：建议学员完成 Lab 4 后，尝试把本章 §13.3.3 的多规则 `prod-workload-guardrails` 清单改造后测试镜像仓库前缀与 `resources.limits.memory` 校验。

---

## 本章小结

- **准入控制流水线**：认证/授权之后、写入 `etcd` 之前，严格执行 **Mutating（修改/补默认） → Schema 校验 → Validating（拦截拒绝）**；`LimitRange`、`ResourceQuota`、PSA、CEL 策略与 Webhook 全在这一关生效。
- **PSA（v1.38 标配，取代已移除的 PSP）**：三级别（`privileged` / `baseline` / `restricted`）+ 三动作（`enforce` / `audit` / `warn`）；生产务必**锁定版本号标签**（如 `enforce-version=v1.38`），坚持 `audit`/`warn` 先行、逐步收紧至 `enforce`。
- **ValidatingAdmissionPolicy（CEL，GA）**：直接在 `kube-apiserver` 进程内执行确定性校验，零网络延迟、零证书运维、零控制面死锁风险；与 `ValidatingAdmissionPolicyBinding` 解耦，支持 `Deny`/`Warn`/`Audit` 灰度；需 Mutate/Generate 或验 Cosign 签名时再搭配 Kyverno/OPA。
- **SecurityContext 与运行时基线**：生产黄金组合为 `runAsNonRoot: true` + `runAsUser` + `allowPrivilegeEscalation: false` + `readOnlyRootFilesystem: true` + `capabilities.drop: ["ALL"]` + `seccompProfile: RuntimeDefault`（进阶叠加 `appArmorProfile` 与 `hostUsers: false`）。
- **供应链安全**：`imagePullSecrets` 管理私有仓库凭据；构建期用精简镜像 + SBOM + 漏洞扫描 + Cosign 签名，部署期锁定 `@sha256` 摘要并验签，运行期由 Falco 等监测异常行为。

**衔接下一章**：至此“谁能用集群”（第 12 章）与“Pod/容器安不安全”（第 13 章）都已闭环。第 14 章进入 CKS 安全专家进阶篇，上升到集群基础设施本身——**TLS 证书信任链与续期、etcd 静态加密与 KMS v2 信封加密、API Server 审计日志四阶段与 CIS 加固基线**。

## 思考题

1. 准入控制在请求处理流程的哪个位置？“补默认值”和“拒绝请求”分别是哪类控制器？为什么 Mutating 必须排在 Validating 之前？

    ??? success "查看参考答案"
        准入控制位于认证和授权之后、对象持久化写入 `etcd` 之前（§13.1.1）。“补默认值”是 **Mutating**（修改型）控制器（如 `LimitRange` 填默认 `requests`、`ServiceAccount` 挂 Token）；“拒绝请求”是 **Validating**（校验型）控制器（如 `ResourceQuota` 超限、PSA 违规、CEL 策略拦截）。Mutating 必须排在 Validating 之前，因为校验需要针对“已经修改定型的最终对象”执行，既防止未补默认值前误拒，也防止 Mutating 注入的内容（如 Sidecar 容器）绕过安全检查。

2. 第 7 章的 `exceeded quota` 报错，是哪道门拦下的？为什么不是授权问题？

    ??? success "查看参考答案"
        是第三道门——**准入控制**（Admission）拦下的（§13.1.2）。用户已经通过了身份验证（认证）并拥有创建 Pod 的 RBAC 权限（授权），但在写入 `etcd` 前被 `ResourceQuota`（Validating 准入控制器）检查出命名空间累计资源超出上限，因此以 `Forbidden / exceeded quota` 拒绝。

3. `baseline` 和 `restricted` 的核心区别是什么？生产默认推荐哪个？为什么要给 PSA 标签加 `enforce-version=v1.38`？

    ??? success "查看参考答案"
        `restricted` 在 `baseline` 全部禁令（禁止特权容器、`hostPath`、`hostNetwork`/`hostPID`/`hostIPC` 等）基础上，额外强制要求非 root 运行（`runAsNonRoot: true`）、禁止提权（`allowPrivilegeEscalation: false`）、丢弃全部 Linux 能力（`drop: ["ALL"]`）、`seccompProfile: RuntimeDefault` 及限制卷类型（§13.2.1）。存量业务起步默认推荐 `baseline`，新服务/核心多租户推荐 `restricted`。显式锁定 `enforce-version=v1.38` 是为了防止未来集群升级时 `latest` 自动收紧规则而突然阻断现有业务 Pod 的滚动重建（§13.2.2）。

4. 一个老应用镜像必须以 root 运行，如果所在命名空间开启了 `enforce=restricted` 会发生什么？应该怎么稳妥处理？

    ??? success "查看参考答案"
        该 Pod 在创建或启动时会被直接拒绝（准入报错 `violates PodSecurity "restricted:v1.38"`，或运行期报 `CreateContainerConfigError: container has runAsNonRoot and image will run as root`）（§13.2.3、§13.5.3）。稳妥做法：① 首选推动升级为非 root 镜像或评估使用 `hostUsers: false`（User Namespace）；② 临时过渡期把老应用隔离到专门命名空间，只打 `enforce=baseline` + `audit/warn=restricted` 标签，绝不为个别老应用将整个生产命名空间降级到 `privileged`。

5. `SecurityContext` 的 `runAsNonRoot: true` 与 `runAsUser: 1000` 各自防什么？只写其中一个够吗？

    ??? success "查看参考答案"
        `runAsNonRoot: true` 是一道**安全防线**——只要检测到容器以 UID 0（root）运行就拒绝启动，防止误用 root 镜像带来逃逸风险；`runAsUser: 1000` 则是**明确指定运行 UID**。只写其中一个不够：只写 `runAsNonRoot: true` 时若镜像默认 `USER root` 会启动失败；只写 `runAsUser: 1000` 时后续变更若意外覆盖或去掉 UID 则失去拦截兜底。生产上应两者配合使用（§13.4.1）。

6. 私有仓库的 Pod 拉镜像报 `ImagePullBackOff`（`ErrImagePull`），可能是什么原因？怎样从供应链层面进一步防篡改？

    ??? success "查看参考答案"
        最常见原因是目标命名空间缺少 `kubernetes.io/dockerconfigjson` 类型的凭据 Secret，或 Pod/ServiceAccount 未通过 `imagePullSecrets` 显式引用（凭据按命名空间隔离，不自动跨 ns 生效）；也可能是镜像地址/标签拼写错误或密码过期（§13.5.1）。防篡改层面：构建期用 Trivy 扫描并生成 SBOM、使用 **Cosign / Sigstore** 对镜像签名；部署期锁定不可变的 **`@sha256` 摘要**，并由准入策略（如 Kyverno `verifyImages`）校验签名通过后才放行（§13.5.2）。

7. 相比传统的 Kyverno / OPA Webhook，Kubernetes 原生 `ValidatingAdmissionPolicy`（CEL）最大的三个优势是什么？什么场景下仍需要外部策略引擎？

    ??? success "查看参考答案"
        三大优势：① **进程内执行，极低延迟**（无需跨网络调 HTTP Webhook）；② **高可用与零死锁风险**（不依赖外部策略 Pod 存活，避免 `failurePolicy: Fail` 锁死控制面）；③ **零证书运维与零额外组件**（无需维护 TLS 轮换与 `caBundle`）（§13.3.1）。当需要 **Mutate（自动注入/改写字段）**、**Generate（自动派生配套资源）**、**外部网络校验**（如验证 Cosign 镜像签名）或完整 `PolicyReport` 合规报告时，仍需引入 Kyverno 或 OPA Gatekeeper（§13.3.4）。

!!! tip "CKA / CKAD / CKS 考点标注（准入控制与容器安全）"

    - **必考操作**：`kubectl label ns <ns> pod-security.kubernetes.io/enforce=baseline`（含 `enforce-version=v1.38`）、编写 `SecurityContext` 加固组合、创建 `docker-registry` Secret 并挂载 `imagePullSecrets`、阅读/应用 `ValidatingAdmissionPolicy`（CEL）与 Binding
    - **必考机制**：Mutating → Validating 顺序、PSA 三级别三动作与版本锁定、CEL 原生策略 vs Webhook 选型、`runAsNonRoot` + `runAsUser` + `drop: ["ALL"]` + `seccompProfile: RuntimeDefault`
    - **高频场景题**：按 `restricted` 标准加固 Pod、排查老镜像在 PSA 命名空间下启动失败、用 CEL 禁止 `:latest` 镜像或强制指定仓库前缀
    - **排障联动（域 5，30%）**：`violates PodSecurity`（PSA 拦截）、`ImagePullBackOff` / `ErrImagePull`（私有仓库凭据或镜像名错误）、`CreateContainerConfigError`（`runAsNonRoot` 与 root 镜像冲突）
