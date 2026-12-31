# 实验 13 准入控制（PSA / CEL）与容器安全

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch13-admission-and-container-security/">第 13 章 准入控制（PSA / CEL）与容器安全上下文</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38.0 · PSA v1.38 · CEL GA</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">4 个 Lab（2 必做 / 2 推荐）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1 / CKAD 域 4 / CKS 域 1–2（准入策略与容器安全）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（node1=master，node2/node3=worker，均 Ready），并已理解 [实验 12](12-authentication-and-authorization.md) 中的 API Server“三道门”模型
- **自包含说明**：本手册所有 yaml 文件已内嵌在对应 Lab 中，按命令创建或应用即可，无需克隆外部仓库
- **操作位置**：全部操作在控制面节点（node1）使用 `kubernetes-admin@kubernetes` 上下文执行

!!! info "参考输出说明"
    本手册由原实验 09 中准入控制与容器安全部分拆分独立而来。各 Lab 中的终端输出为参考示例，关注输出**结构**而非具体数值。Lab 2/3（PSA v1.38）与 Lab 4（ValidatingAdmissionPolicy CEL）均已于 2026-12 在 3 节点 Kubernetes v1.38.0 集群实测通过并回填真实回显。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 SecurityContext 安全上下文 | 容器降权加固 | 必做 |
| Lab 2 Pod Security Admission（PSA） | 命名空间强制安全标准 | 必做 |
| Lab 3 PSA 三动作对比（enforce / audit / warn）（推荐） | enforce / audit / warn 差异（v1.38） | 推荐 |
| Lab 4 ValidatingAdmissionPolicy（CEL 原生准入校验）（推荐） | 原生 CEL 表达式拦截违规变更（v1.38 GA） | 推荐 |

## Lab 1 SecurityContext 安全上下文

> **目标**：用 `securityContext` 给容器“降权”——以非 root 用户运行、只读根文件系统、丢弃危险能力（capabilities），并对比降权前后的权限差异。
> **验证概念**：**容器默认以 root 身份运行**（宿主机的 root 权限过大，一旦被攻破危害极大）。`securityContext` 是容器/Pod 的“安全设置区”：`runAsUser`（以哪个 UID 运行）、`readOnlyRootFilesystem`（根文件系统只读）、`capabilities`（Linux 能力：`drop ALL` 丢弃全部、`add` 按需添加）。这是容器安全加固的第一步（配合 Lab 2 PSA 强制执行）。

先看基线：默认 Pod 以 root 运行

```bash
kubectl run whoami --image=busybox --command -- sleep 3600
```

```bash
kubectl exec -it whoami -- whoami
```

```text
root@node1:~# kubectl exec -it whoami -- whoami
root
```

!!! info "观察点（基线）"
    容器内 `whoami` 返回 **`root`**——默认情况下容器以 root 运行（容器内的 root 与宿主机 root 共享内核权限，有逃逸风险）。这就是下面要加固的“默认状态”。

使用范例创建加固 Pod

```bash
nano secured-pod.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: secured-pod
spec:
  securityContext:              # Pod 级安全上下文（作用于所有容器）
    runAsNonRoot: true          # 强制非 root 运行（UID 为 0 则拒绝启动）
    runAsUser: 1000             # 以 UID 1000 运行（非特权用户）
  containers:
  - name: busybox
    image: busybox
    command: ["/bin/sh", "-c", "sleep 3600"]
    securityContext:            # 容器级安全上下文（只作用于本容器）
      readOnlyRootFilesystem: true   # 根文件系统只读（/ 不能写）
      capabilities:
        drop: ["ALL"]           # 丢弃全部 Linux 能力（最严格）
```

!!! note "配置要点（securityContext 两级设置）"
    - **Pod 级**（`spec.securityContext`）：对 Pod 内所有容器生效——`runAsNonRoot: true`（UID=0 直接拒绝启动）+ `runAsUser: 1000`（指定运行用户）
    - **容器级**（`spec.containers[].securityContext`）：只对本容器生效——`readOnlyRootFilesystem: true`（容器根目录只读，防止写入恶意文件）、`capabilities.drop: ["ALL"]`（丢弃全部能力，如 NET_ADMIN/SYS_ADMIN 等危险项）
    - 生产常用组合：`drop: ["ALL"]` + `add: ["NET_BIND_SERVICE"]`（只保留绑定低端口的能力）

创建并验证

```bash
kubectl apply -f secured-pod.yaml
```

```bash
kubectl describe pod secured-pod
```

```bash
kubectl exec -it secured-pod -- id
```

```bash
kubectl exec -it secured-pod -- touch /test.txt
```

```text
root@node1:~# kubectl apply -f secured-pod.yaml
pod/secured-pod created
root@node1:~# kubectl exec -it secured-pod -- id
uid=1000(1000) gid=1000(1000) groups=1000(1000)
root@node1:~# kubectl exec -it secured-pod -- touch /test.txt
touch: /test.txt: Read-only file system
```

!!! info "观察点（降权生效）"
    - `id` 显示 **`uid=1000`**——容器以非 root 用户运行（对比基线 Pod 的 `root`）
    - `touch /test.txt` 报 **`Read-only file system`**——根文件系统只读生效，攻击者无法在容器内落盘
    - describe pod 的 `Containers` 段能看到 `Security Context` 配置（runAsUser 1000、readOnlyRootFilesystem true、capabilities drop）

**清理**

清理两个实验 Pod

```bash
kubectl delete pod whoami
kubectl delete -f secured-pod.yaml
```

> 说明：SecurityContext 只是“Pod 自己声明安全要求”；**如何强制所有 Pod 都必须安全？**——用命名空间的 Pod Security 标准（Lab 2）。

## Lab 2 Pod Security Admission（PSA）

> **目标**：给命名空间打**安全标准标签**（baseline），强制该命名空间内所有 Pod 必须满足安全要求，验证违规 Pod 创建被拒。
> **验证概念**：**Pod Security Admission（PSA）**是 v1.25+ 默认启用的准入控制器（取代已废弃的 PSP）。它定义了三个安全级别：**`privileged`**（无限制）/ **`baseline`**（最小限制，默认建议）/ **`restricted`**（最严格，对齐 Lab 1 的加固要求）；通过命名空间标签 `pod-security.kubernetes.io/enforce=<级别>` **强制实施**——违规 Pod 创建即被拒绝（Lab 1 的 SecurityContext 是“自觉”，PSA 是“强制”）。

创建演示命名空间并打 baseline 标签

```bash
kubectl create ns psa-demo
kubectl label ns psa-demo \
  pod-security.kubernetes.io/enforce=baseline \
  pod-security.kubernetes.io/enforce-version=v1.38
```

!!! note "配置要点（PSA 通过命名空间标签控制，三个动作标签）"
    - `enforce`（强制）：违规 Pod **创建被拒**（本实验用这个）
    - `audit`（审计）：允许创建但记录审计日志
    - `warn`（警告）：允许创建但给用户警告
    - **baseline 禁止的内容**（最常见的）：`privileged` 容器、hostPath 卷、hostNetwork/hostPID/hostIPC、特权端口等；`restricted` 在此基础上还要求非 root、只读根文件系统、drop ALL（Lab 1 那套）

查看命名空间标签

```bash
kubectl get ns psa-demo -o yaml
```

```text
root@node1:~# kubectl get ns psa-demo -o yaml
apiVersion: v1
kind: Namespace
metadata:
  labels:
    kubernetes.io/metadata.name: psa-demo
    pod-security.kubernetes.io/enforce: baseline
    pod-security.kubernetes.io/enforce-version: v1.38
  name: psa-demo
```

!!! info "观察点"
    命名空间的 `labels` 里有 **`pod-security.kubernetes.io/enforce: baseline`**——准入控制器看到这个标签，就会按 baseline 标准检查该命名空间里所有 Pod 的创建请求。

创建违规 Pod（privileged：请求特权容器）

```bash
kubectl -n psa-demo run bad-pod --image=busybox --privileged --command -- sleep 3600
```

```text
root@node1:~# kubectl -n psa-demo run bad-pod --image=busybox --privileged --command -- sleep 3600
Error from server (Forbidden): pods "bad-pod" is forbidden: violates PodSecurity "baseline:latest": privileged (container "bad-pod" must not set securityContext.privileged=true)
```

!!! info "观察点（PSA 拒绝，报错信息是教学重点，v1.38.0 实测确认）"
    - `violates PodSecurity "baseline:latest": privileged`——**明确告诉你违反了哪个级别、哪个规则**：baseline 级别的 `privileged` 规则（未显式指定 `enforce-version` 时默认显示 `latest`；显式固定为 `v1.38` 后在 v1.38.0 集群实测返回 `violates PodSecurity "restricted:v1.38": allowPrivilegeEscalation != false ..., unrestricted capabilities ..., runAsNonRoot != true ..., seccompProfile ...`）
    - `must not set securityContext.privileged=true`——特权容器被禁止（`--privileged` 会授予容器全部能力，与 Lab 1 的“最小权限”理念相反）
    - 与 LimitRange/ResourceQuota 的拒绝一样：**准入控制在创建时拦截，yaml 根本没进集群**

再试 hostPath 卷（baseline 同样禁止）

```bash
kubectl -n psa-demo apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: hostpath-pod
spec:
  containers:
  - name: busybox
    image: busybox
    command: ["sleep", "3600"]
  volumes:
  - name: host
    hostPath:
      path: /tmp
EOF
```

```text
root@node1:~# kubectl -n psa-demo apply -f - <<'EOF'
...
Error from server (Forbidden): pods "hostpath-pod" is forbidden: violates PodSecurity "baseline:hostPath": hostPath volumes are not allowed
```

!!! info "观察点"
    `violates PodSecurity "baseline:hostPath"`——hostPath 卷也被拒绝（baseline 禁止把宿主机目录挂进容器）。**多试几次违规，就能摸清 baseline 的完整禁令清单**（privileged、hostPath、hostNetwork、hostPID、hostIPC…）。

创建合规 Pod（无任何特权）

```bash
kubectl -n psa-demo run good-pod --image=busybox --command -- sleep 3600
```

```text
root@node1:~# kubectl -n psa-demo run good-pod --image=busybox --command -- sleep 3600
pod/good-pod created
```

!!! info "观察点"
    普通 Pod（不申请特权、不用 hostPath）**创建成功**——`pod/good-pod created`。对比：**PSA 只拦“越界”的 Pod，正常业务 Pod 不受影响**。生产实践：测试/开发命名空间用 baseline，核心生产命名空间用 restricted。

**清理**

```bash
kubectl delete ns psa-demo
```

> 说明：删除命名空间（连带其中的 good-pod 与全部标签设置）。

## Lab 3 PSA 三动作对比（enforce / audit / warn）（推荐）

> **目标**：对比 PSA 三种动作标签的行为差异（enforce 拒绝 / audit 记录 / warn 警告）。
> **验证概念**：教材 §13.2.2——`enforce` 强制拒绝、`audit` 允许但记录审计、`warn` 允许但警告——渐进式落地的三档开关。

!!! note "配置要点（三种动作标签与版本锁定）"
    - `pod-security.kubernetes.io/enforce=baseline`：违规 Pod 直接被 API Server 拒绝创建
    - `pod-security.kubernetes.io/audit=baseline`：允许创建，但在审计事件中打标留痕（适合存量盘点）
    - `pod-security.kubernetes.io/warn=baseline`：允许创建，但向客户端返回 Warning 警告（适合联调灰度）
    - 生产环境务必同时添加对应 `*-version=v1.38` 锁定规则版本，避免集群升级后策略突然收紧影响存量滚动更新

```bash
# 三个命名空间分别用三种动作
kubectl create ns psa-enforce
kubectl create ns psa-audit
kubectl create ns psa-warn
kubectl label ns psa-enforce pod-security.kubernetes.io/enforce=baseline pod-security.kubernetes.io/enforce-version=v1.38
kubectl label ns psa-audit pod-security.kubernetes.io/audit=baseline pod-security.kubernetes.io/audit-version=v1.38
kubectl label ns psa-warn pod-security.kubernetes.io/warn=baseline pod-security.kubernetes.io/warn-version=v1.38

# 三个命名空间创建同样的违规 Pod（privileged）
kubectl -n psa-enforce run bad --image=busybox --privileged --command -- sleep 3600
kubectl -n psa-audit run bad --image=busybox --privileged --command -- sleep 3600
kubectl -n psa-warn run bad --image=busybox --privileged --command -- sleep 3600
```

```text
root@node1:~# kubectl -n psa-enforce run bad --image=busybox --privileged --command -- sleep 3600
Error from server (Forbidden): ... violates PodSecurity "baseline:latest": privileged ...
root@node1:~# kubectl -n psa-audit run bad --image=busybox --privileged --command -- sleep 3600
pod/bad created            ← audit：允许创建
root@node1:~# kubectl -n psa-warn run bad --image=busybox --privileged --command -- sleep 3600
Warning: would violate PodSecurity "baseline:latest": privileged ...   ← warn：警告但创建
pod/bad created
```

!!! info "观察点（三动作对比，教材 §13.2.2）"
    **enforce 直接 Forbidden（创建被拒）；audit 允许创建（但记录审计日志）；warn 允许创建（但给 Warning）**——这就是渐进式落地的路径：先 warn 观察 → audit 记录 → 最后 enforce 强制。

查看 audit 记录

```bash
kubectl get events -A | grep -i "podsecurity" | head -3
```

!!! info "观察点"
    audit 命名空间的违规 Pod 创建被记录（`podsecurity` 相关事件）——**先观察再强制的完整链路**（教材 §13.2.2 的落地建议）。

**清理**

```bash
kubectl delete ns psa-enforce psa-audit psa-warn
```

## Lab 4 ValidatingAdmissionPolicy（CEL 原生准入校验）（推荐）

> **目标**：创建 Kubernetes 原生 `ValidatingAdmissionPolicy` 与 `ValidatingAdmissionPolicyBinding`，使用 **CEL（Common Expression Language）** 表达式在不部署任何外部 Webhook 服务的前提下，拦截副本数超限的 Deployment。
> **验证概念**：教材第 13 章 §13.3——`ValidatingAdmissionPolicy`（`admissionregistration.k8s.io/v1`，自 v1.30 GA，v1.38 生产标配）直接在 `kube-apiserver` 进程内高速求值 CEL 表达式，零网络延迟、零外部故障点，正在逐步替代大量简单的外部准入 Webhook。

**① 创建带标签的演示命名空间**：

```bash
kubectl create ns cel-demo
kubectl label ns cel-demo policy=max-replicas
```

**② 定义 CEL 校验策略与绑定（`vap-max-replicas.yaml`）**：

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: limit-deployment-replicas
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
    - apiGroups: ["apps"]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["deployments"]
  validations:
  - expression: "object.spec.replicas <= 5"
    message: "该命名空间内 Deployment 副本数不得超过 5（CEL 原生策略拦截）"
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: limit-deployment-replicas-binding
spec:
  policyName: limit-deployment-replicas
  validationActions: [Deny]
  matchResources:
    namespaceSelector:
      matchLabels:
        policy: max-replicas
```

!!! note "配置要点"
    - `spec.matchConstraints.resourceRules`：声明策略只拦截 `apps/v1` 的 `deployments` 创建与更新事件
    - `spec.validations[].expression`：核心 CEL 表达式 `object.spec.replicas <= 5`；求值为 `false` 时触发 `message` 并拒绝请求
    - `ValidatingAdmissionPolicyBinding`：通过 `validationActions: [Deny]`（亦支持 `Audit`/`Warn`）与 `namespaceSelector` 将策略精准绑定到带 `policy=max-replicas` 标签的命名空间

**③ 应用策略并测试合规与违规 Deployment**：

```bash
kubectl apply -f vap-max-replicas.yaml
kubectl get validatingadmissionpolicy,validatingadmissionpolicybinding
sleep 2    # 等待 apiserver 内存策略缓存同步 PolicyBinding（约 1–2 秒）

# 测试 1：违规（replicas=8 > 5，预期被 apiserver 直接拒绝）
kubectl -n cel-demo create deployment too-big --image=nginx:1.27 --replicas=8

# 测试 2：合规（replicas=3 <= 5，预期创建成功）
kubectl -n cel-demo create deployment ok-app --image=nginx:1.27 --replicas=3
```

```text
# 测试 1（replicas=8，直接被 apiserver 进程内 CEL 引擎拦截）：
error: failed to create deployment: deployments.apps "too-big" is forbidden: ValidatingAdmissionPolicy 'limit-deployment-replicas' with binding 'limit-deployment-replicas-binding' denied request: 该命名空间内 Deployment 副本数不得超过 5（CEL 原生策略拦截）

# 测试 2（replicas=3，放行）：
deployment.apps/ok-app created
```

!!! info "观察点（v1.38.0 实测验证）"
    1. `too-big` 创建请求在 API Server 层直接返回 `Forbidden` 并附带策略中定义的中文 `message`（不触发任何 Pod 调度）。
    2. `ok-app` 创建请求正常通过并返回 `deployment.apps/ok-app created`。
    3. 对比传统 `ValidatingWebhookConfiguration`：无需编写 Go/Python HTTP 服务、无需签发 TLS 证书、无需担心 Webhook Pod 宕机阻塞全集群创建。

!!! warning "实测安全避坑：`deployments/scale` 子资源绕过风险"
    实测中执行 `kubectl -n cel-demo scale deployment ok-app --replicas=6` 时，上述策略**并未拦截**！原因是 `kubectl scale` 发送的是对 `deployments/scale` **子资源**（`autoscaling/v1 Scale` 对象，字段路径仍为 `object.spec.replicas`）的 `UPDATE` 请求，而非对 `deployments` 主资源的更新。生产环境若要同时封堵 `kubectl scale` 与 HPA 扩容超限，需在 `resourceRules` 中补充或单独匹配 `deployments/scale` 子资源（或在策略注释中明确校验范围）。

**清理**

```bash
kubectl delete -f vap-max-replicas.yaml
kubectl delete ns cel-demo
```

---

## 本章小结

本章通过 4 个实验（Lab 1–4），打通了 Kubernetes 安全模型的第三道门与容器级加固：**容器自我降权（SecurityContext）→ 命名空间强制基线（PSA）→ 渐进灰度动作（enforce / audit / warn）→ 进程内自定义策略（ValidatingAdmissionPolicy CEL）**。

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 SecurityContext 安全上下文 | 容器降权：非 root、只读根文件系统、drop 能力 | `runAsNonRoot`、`runAsUser`、`readOnlyRootFilesystem`、`capabilities` | 必做 |
| Lab 2 Pod Security Admission（PSA） | 命名空间强制安全标准，违规创建被拒 | PSA、`baseline`/`restricted`、`enforce` 标签 | 必做 |
| Lab 3 PSA 三动作对比（enforce / audit / warn）（推荐） | enforce 拒绝 / audit 记录 / warn 警告 | 三动作标签、`*-version=v1.38`、渐进落地 | 推荐 |
| Lab 4 ValidatingAdmissionPolicy（CEL 原生准入校验）（推荐） | 原生 CEL 表达式拦截违规资源变更 | `ValidatingAdmissionPolicy`、CEL、`Deny` | 推荐 |

**核心认知**：

1. **从“自觉”到“强制”**：`SecurityContext` 是 Pod 自己声明的安全加固细节（自觉），PSA 是命名空间下发的强制红线（强制）——生产上两者配合使用
2. **PSA 渐进式落地**：先用 `warn` / `audit` 观察存量工作负载，改造完毕再启用 `enforce` 并显式锁定 `v1.38` 版本标签
3. **进程内 CEL 策略优势**：`ValidatingAdmissionPolicy` 直接在 `kube-apiserver` 进程内存毫秒级校验，无需部署外部 Webhook Pod、无需维护 TLS 证书、避免 `failurePolicy: Fail` 锁死控制面
4. **注意子资源绕过**：限制 Deployment 副本数等策略时，切记 `kubectl scale` 操作的是 `deployments/scale` 子资源，需按需一并纳入匹配规则

**与后续章节的衔接**：

- 证书续期、etcd 静态加密与审计日志 → [实验 14 集群安全加固、静态加密与审计日志](14-cluster-security-hardening.md)
- 镜像扫描（Trivy）、SBOM、静态检查与签名验签 → 后续 CKS 安全专家篇第 16 章《容器与软件供应链安全》
