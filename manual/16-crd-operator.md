# 实验 16 CRD 与 Operator 调和演练

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch18-comprehensive-practical-wordpress/">第 18 章 §18.5 CRD 与 Operator（Phase 2 将独立对应第 22 章）</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · containerd 2.4.x · Calico v3.32.4 · Envoy Gateway v1.10.0</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">3 个 Lab（2 必做 / 1 推荐 / 0 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1/5 · CKAD 域 1/3</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`，已安装 Calico v3.32.4）；Lab 3 复用 [实验 07](07-network-and-service.md) Lab 5 部署的 **Envoy Gateway v1.10.0**（若尚未安装，Lab 3 内附只读替代巡检方案 `calico-kube-controllers`）。
- **自包含说明**：全部 CRD / CR 与测试资源 YAML 均内嵌于本手册，无需克隆外部仓库，也无需构建自定义容器镜像。
- **工作目录**：`~/k8slab/crd-operator`
- **本章定位**：把教材 [第 18 章 §18.5](../textbook/ch18-comprehensive-practical-wordpress.md)（Phase 2 将独立成第 22 章）中的 **CRD（`apiextensions.k8s.io/v1`）** 与 **Operator 调和循环（Informer → WorkQueue → Reconcile）** 落地为真机实操，覆盖“发现内置 CRD → 自建带校验 Schema 的 CRD/CR → 观察并故障注入 Operator 调和”完整闭环。

!!! info "参考输出说明"
    本手册所有终端参考输出均为新增未实测内容，均已显式标注 **`⏳ 待 GCP v1.38 集群实测回填`**，仅示意输出结构与关键字段；实际对象 `AGE`、`UID`、资源版本号与集群已装插件数量会因环境而异。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 发现与解析集群内置 CRD 与自定义资源 | `get crd` / `api-resources` / `explain` 排查 Calico 与 Envoy Gateway CRD | 必做 |
| Lab 2 编写并注册自定义 Backup CRD（含 OpenAPI Schema 与短名） | 注册 `backups.db.example.com`、验证必填/范围拦截与 `kubectl get bk` | 必做 |
| Lab 3 Operator 调和循环与排障演练（推荐） | 检查控制器日志与 `status.conditions`，故障注入触发调和报错并修复 | 推荐 |

---

## Lab 1 发现与解析集群内置 CRD 与自定义资源

> **目标**：熟练运用 `kubectl get crd`、`kubectl api-resources` 与 `kubectl explain` 盘点并解析集群内已有的 Calico 与 Envoy Gateway 自定义资源（CRD/CR）。
> **验证概念**：CRD 向 API Server 注册新的 REST 资源类型后，会与 Pod/Deployment 一样被纳入 OpenAPI Discovery 文档与 RBAC 鉴权体系，可以直接用 `kubectl` 通用命令查询结构与实例。

**① 列出集群当前全部 CRD，并筛选 Calico 与 Gateway API 相关定义**：

```bash
# 查看集群全部 CRD（数量取决于已安装的 CNI / Gateway / Operator）
kubectl get crd

# 按 API Group 筛选 Calico 网络 CRD 与 Gateway API / Envoy Gateway CRD
kubectl get crd | grep -E "NAME|projectcalico|gateway"
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
NAME                                             CREATED AT
bgpconfigurations.crd.projectcalico.org          2026-12-20T08:15:10Z
felixconfigurations.crd.projectcalico.org        2026-12-20T08:15:10Z
globalnetworkpolicies.crd.projectcalico.org      2026-12-20T08:15:10Z
...
gatewayclasses.gateway.networking.k8s.io         2026-12-20T09:02:44Z
gateways.gateway.networking.k8s.io               2026-12-20T09:02:44Z
httproutes.gateway.networking.k8s.io             2026-12-20T09:02:44Z
clienttrafficpolicies.gateway.envoyproxy.io      2026-12-20T09:02:46Z
```

> 若集群尚未执行 [实验 07](07-network-and-service.md) Lab 5 安装 Envoy Gateway，上述筛选只会显示 `crd.projectcalico.org` 组，属于正常现象。

**② 按 API Group 查询资源清单（短名、作用域、Kind）**：

```bash
kubectl api-resources --api-group=crd.projectcalico.org | head -n 15
kubectl api-resources --api-group=gateway.networking.k8s.io
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
NAME                       SHORTNAMES   APIVERSION                     NAMESPACED   KIND
bgpconfigurations                       crd.projectcalico.org/v1       false        BGPConfiguration
felixconfigurations                     crd.projectcalico.org/v1       false        FelixConfiguration
globalnetworkpolicies      gnp          crd.projectcalico.org/v1       false        GlobalNetworkPolicy
ippools                                 crd.projectcalico.org/v1       false        IPPool
...

NAME               SHORTNAMES   APIVERSION                     NAMESPACED   KIND
gatewayclasses     gc           gateway.networking.k8s.io/v1   false        GatewayClass
gateways           gtw          gateway.networking.k8s.io/v1   true         Gateway
httproutes                      gateway.networking.k8s.io/v1   true         HTTPRoute
referencegrants    refgrant     gateway.networking.k8s.io/v1   true         ReferenceGrant
```

**③ 使用 `kubectl explain` 与 `describe crd` 解析 CRD 契约与状态**：

```bash
# 1. 查看 Calico GlobalNetworkPolicy 或 Gateway API HTTPRoute 的字段结构
kubectl explain globalnetworkpolicy.spec --api-version=crd.projectcalico.org/v1 | head -n 25
kubectl explain httproute.spec.rules.backendRefs --api-version=gateway.networking.k8s.io/v1 | head -n 25

# 2. 检查 CRD 的存储版本、作用域与校验状态（Established / NamesAccepted）
kubectl get crd ippools.crd.projectcalico.org \
  -o jsonpath='{.metadata.name}{"\tscope="}{.spec.scope}{"\tversions="}{range .spec.versions[*]}{.name}(served={.served},storage={.storage}) {end}{"\n"}'
kubectl describe crd ippools.crd.projectcalico.org | grep -A 8 "Conditions:"
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
ippools.crd.projectcalico.org	scope=Cluster	versions=v1(served=true,storage=true)
Conditions:
  Last Transition Time:  2026-12-20T08:15:11Z
  Message:               no conflicts found
  Reason:                NoConflicts
  Status:                True
  Type:                  NamesAccepted
  Last Transition Time:  2026-12-20T08:15:11Z
  Message:               the initial names have been accepted
  Reason:                InitialNamesAccepted
  Status:                True
  Type:                  Established
```

!!! info "观察点"
    1. CRD 命名遵循 `<plural>.<group>` 规则（例如 `httproutes.gateway.networking.k8s.io`）。
    2. `NAMESPACED` 列区分集群级资源（如 `IPPool`、`GatewayClass`）与命名空间级资源（如 `Gateway`、`HTTPRoute`）。
    3. 每个 CRD 必须同时具备 `NamesAccepted: True` 与 `Established: True` 才能对外正常提供读写服务；且多版本共存时只能有 **1 个** `storage: true` 的存储版本。

!!! tip "CKA / CKAD 考点"
    考场遇到陌生的第三方 CR（如 `Certificate`、`HTTPRoute`、`NetworkPolicy` 扩展版），**不要猜字段**：立刻用 `kubectl api-resources --api-group=<组>` 确认 `SHORTNAMES` 与 `NAMESPACED`，再用 `kubectl explain <kind>.spec --recursive` 快速定位字段层级。

**清理**

```bash
# 本 Lab 为纯只读排查实验，无集群资源残留
```

---

## Lab 2 编写并注册自定义 Backup CRD（含 OpenAPI Schema 与短名）

> **目标**：亲手创建教材 §18.5.1 定义的 `backups.db.example.com` CRD（含 `openAPIV3Schema` 必填字段与数值范围校验、短名 `bk` 与自定义打印列），验证 API Server 端自动拦截非法 CR 并成功创建合法 CR。
> **验证概念**：CRD 本质是注册进 etcd 与 API Server 的**结构化数据表定义（Schema）**；启用 OpenAPI v3 Schema 后，非法请求在入库前即被 API Server 拒绝。同时体验“只有 CRD、没有 Operator 控制器时，CR 仅存储状态而不会自动执行备份”。

**① 准备工作目录与测试命名空间，编写并注册 `Backup` CRD**：

```bash
mkdir -p ~/k8slab/crd-operator
kubectl create namespace crd-demo

cat <<'EOF' > ~/k8slab/crd-operator/backup-crd.yaml
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: backups.db.example.com
spec:
  group: db.example.com
  names:
    kind: Backup
    plural: backups
    singular: backup
    shortNames: ["bk"]
  scope: Namespaced
  versions:
  - name: v1alpha1
    served: true
    storage: true
    subresources:
      status: {}
    additionalPrinterColumns:
    - name: Target
      type: string
      jsonPath: .spec.targetService
    - name: Schedule
      type: string
      jsonPath: .spec.schedule
    - name: RetentionDays
      type: integer
      jsonPath: .spec.retentionDays
    - name: Phase
      type: string
      jsonPath: .status.phase
    - name: Age
      type: date
      jsonPath: .metadata.creationTimestamp
    schema:
      openAPIV3Schema:
        type: object
        properties:
          spec:
            type: object
            required: ["targetService", "schedule"]
            properties:
              targetService:
                type: string
                minLength: 1
              schedule:
                type: string
                minLength: 1
              retentionDays:
                type: integer
                minimum: 1
                maximum: 365
                default: 7
          status:
            type: object
            properties:
              phase:
                type: string
              lastBackupTime:
                type: string
EOF

kubectl apply -f ~/k8slab/crd-operator/backup-crd.yaml
kubectl wait --for=condition=Established crd/backups.db.example.com --timeout=30s
```

!!! note "配置要点"
    对照教材 §18.5.1 与 `apiextensions.k8s.io/v1` 强制规范：

    - `metadata.name` 必须严格等于 `<spec.names.plural>.<spec.group>`（即 `backups.db.example.com`），否则 API Server 直接拒绝创建。
    - `shortNames: ["bk"]` 允许后续使用 `kubectl get bk` 简写查询。
    - `openAPIV3Schema` 在 API Server 端执行强类型校验：`required: ["targetService", "schedule"]` 强制必填，`retentionDays` 限制为 `1..365` 整数且默认 `7`。
    - `subresources: status: {}` 分离 `spec` 与 `status` 的更新权限（Operator 更新 `status` 不会误改用户 `spec`），配合 `additionalPrinterColumns` 让 `kubectl get bk` 直接展示业务关键列。

**② 验证 CRD 已成功注册并支持 `api-resources` 与 `explain`**：

```bash
kubectl api-resources --api-group=db.example.com
kubectl explain backup.spec --api-version=db.example.com/v1alpha1
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
NAME      SHORTNAMES   APIVERSION                NAMESPACED   KIND
backups   bk           db.example.com/v1alpha1   true         Backup

GROUP:      db.example.com
KIND:       Backup
VERSION:    v1alpha1

FIELD: spec <Object>
FIELDS:
  retentionDays <integer>
  schedule      <string> -required-
  targetService <string> -required-
```

**③ 反向验证：提交两份非法 `Backup` CR，观察 API Server Schema 拦截**：

```bash
# 用例 A：缺失必填字段 schedule
cat <<'EOF' > ~/k8slab/crd-operator/backup-invalid-missing.yaml
apiVersion: db.example.com/v1alpha1
kind: Backup
metadata:
  name: invalid-missing
  namespace: crd-demo
spec:
  targetService: mysql-svc
EOF

# 用例 B：retentionDays 超出 maximum: 365
cat <<'EOF' > ~/k8slab/crd-operator/backup-invalid-range.yaml
apiVersion: db.example.com/v1alpha1
kind: Backup
metadata:
  name: invalid-range
  namespace: crd-demo
spec:
  targetService: mysql-svc
  schedule: "0 2 * * *"
  retentionDays: 999
EOF

kubectl apply -f ~/k8slab/crd-operator/backup-invalid-missing.yaml
kubectl apply -f ~/k8slab/crd-operator/backup-invalid-range.yaml
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
The Backup "invalid-missing" is invalid: spec.schedule: Required value
The Backup "invalid-range" is invalid: spec.retentionDays: Invalid value: 999: spec.retentionDays in body should be less than or equal to 365
```

!!! info "观察点"
    两份非法清单在**尚未编写任何自定义控制器**的情况下即被 API Server 拒绝——这就是声明式 `openAPIV3Schema` 的价值：把错误挡在写入 etcd 之前。

**④ 正向验证：创建合法 `Backup` CR，用短名 `bk` 查询并检查默认值**：

```bash
cat <<'EOF' > ~/k8slab/crd-operator/backup-valid.yaml
apiVersion: db.example.com/v1alpha1
kind: Backup
metadata:
  name: mysql-daily
  namespace: crd-demo
spec:
  targetService: mysql.wp.svc
  schedule: "0 2 * * *"
EOF

kubectl apply -f ~/k8slab/crd-operator/backup-valid.yaml
kubectl get bk -n crd-demo
kubectl describe bk mysql-daily -n crd-demo
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
backup.db.example.com/mysql-daily created

NAME          TARGET         SCHEDULE    RETENTIONDAYS   PHASE   AGE
mysql-daily   mysql.wp.svc   0 2 * * *   7                       4s
```

!!! info "观察点"
    1. 未显式填写 `retentionDays`，API Server 已按 Schema 自动填充默认值 `7`。
    2. 注意 `PHASE` 列**为空**且不会生成任何备份 Job/Pod——印证核心结论：**CRD 只是“表结构”，没有 Operator 控制器监听它，什么事也不会发生**。
    3. 后续如在 `apiextensions.k8s.io/v1` 中增加校验规则，还可通过 `x-kubernetes-validations`（CEL 表达式）实现跨字段校验（详见第 13 章）。

**清理**

```bash
# 先删 CR 再删 CRD（注意：直接删除 CRD 会级联销毁全集群所有该类型的 CR！）
kubectl delete bk mysql-daily -n crd-demo
kubectl delete -f ~/k8slab/crd-operator/backup-crd.yaml
```

!!! warning "生产避坑"
    生产集群中**严禁随意执行 `kubectl delete crd <name>`**——删除 CRD 会立即触发 API Server 级联删除该资源在**所有命名空间**下的全部 CR 实例（例如误删 `certificates.cert-manager.io` 会销毁全部证书声明对象）。

---

## Lab 3 Operator 调和循环与排障演练（推荐）

> **目标**：观察集群中真实运行的 Operator 控制器日志与 CR `status.conditions`，通过故意制造无效 CR 配置触发调和报错，再修复并验证控制器自动收敛恢复。
> **验证概念**：Operator 遵循 `Informer → Event Handler → WorkQueue → Reconcile()` 水平触发调和循环：任何期望状态（`spec`）与实际状态之间的偏差都会被写入 CR 的 `status.conditions`，且修复后无需重启控制器即可自动收敛（对应教材 §18.5.2）。

> **前置说明**：本 Lab 优先使用 [实验 07](07-network-and-service.md) Lab 5 部署的 **Envoy Gateway Operator**（`envoy-gateway-system` 命名空间）；若尚未安装，可先回看实验 07 Lab 5 一键安装，或先执行下方步骤 ① 的 `calico-kube-controllers` 只读巡检。

**① 查看 Operator 控制器 Pod 状态与实时调和日志**：

```bash
# 检查 Envoy Gateway Operator 控制器
kubectl get pods -n envoy-gateway-system
kubectl logs -n envoy-gateway-system -l control-plane=envoy-gateway --tail=20

# （若未装 Envoy Gateway，可查看 Calico 内置控制器状态作为对照）
kubectl get pods -n kube-system -l k8s-app=calico-kube-controllers
kubectl logs -n kube-system -l k8s-app=calico-kube-controllers --tail=20
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
NAME                            READY   STATUS    RESTARTS   AGE
envoy-gateway-7f8d9c6b4-x2k9p   1/1     Running   0          2d

{"level":"info","logger":"gateway-api","msg":"reconciled gateways","runner":"gateway-api"}
```

**② 故障注入：创建引用不存在后端 Service 的 `HTTPRoute` CR**：

```bash
cat <<'EOF' > ~/k8slab/crd-operator/operator-fault-demo.yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: crd-op-gw
  namespace: crd-demo
spec:
  gatewayClassName: eg
  listeners:
  - name: http
    protocol: HTTP
    port: 8080
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: crd-op-route
  namespace: crd-demo
spec:
  parentRefs:
  - name: crd-op-gw
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /
    backendRefs:
    - name: missing-backend-svc
      port: 80
EOF

kubectl apply -f ~/k8slab/crd-operator/operator-fault-demo.yaml
sleep 5
kubectl describe httproute crd-op-route -n crd-demo
```

!!! note "配置要点"
    这里刻意让 `HTTPRoute` 绑定 `parentRefs: crd-op-gw`，但将 `backendRefs.name` 指向一个**根本不存在的 Service**（`missing-backend-svc`）：该清单本身完全符合 OpenAPI Schema，因此能通过 API Server 准入并写入 etcd，**真正的业务语义校验由 Envoy Gateway Operator 在 `Reconcile()` 阶段完成**。

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
Status:
  Parents:
    Conditions:
      Last Transition Time:  2026-12-30T10:12:05Z
      Message:               Route is accepted
      Reason:                Accepted
      Status:                True
      Type:                  Accepted
      Last Transition Time:  2026-12-30T10:12:05Z
      Message:               Service crd-demo/missing-backend-svc not found
      Reason:                BackendNotFound
      Status:                False
      Type:                  ResolvedRefs
```

!!! info "观察点"
    1. 区分**Schema 校验（Lab 2）**与**Operator 调和校验（Lab 3）**：Lab 2 中缺必填字段/超范围在 `apply` 当场就被 API Server 拒绝；Lab 3 中 `missing-backend-svc` 语法合法，所以 `apply` 返回成功，但 Operator 在异步调和后把 `ResolvedRefs` 置为 `False`、原因标注为 `BackendNotFound`。
    2. **排查任何 Operator 故障的黄金三板斧**：① `kubectl get <cr> -o yaml` / `describe` 看 `status.conditions` → ② `kubectl logs` 看控制器 Pod 调和日志 → ③ `kubectl get events -n <ns>` 看关联事件。

**③ 修复故障并验证 Operator 自动调和收敛（无需重启控制器）**：

```bash
# 创建缺失的后端 Deployment 与 Service（复用镜像清单已有的 nginx:1.27）
kubectl create deployment missing-backend-svc -n crd-demo --image=nginx:1.27 --port=80
kubectl expose deployment missing-backend-svc -n crd-demo --port=80 --target-port=80
kubectl wait --for=condition=Available deployment/missing-backend-svc -n crd-demo --timeout=60s

# 等待数秒观察 HTTPRoute status.conditions 自动翻转为 True
kubectl get httproute crd-op-route -n crd-demo \
  -o jsonpath='{range .status.parents[0].conditions[*]}{.type}={.status} ({.reason}: {.message}){"\n"}{end}'
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
Accepted=True (Accepted: Route is accepted)
ResolvedRefs=True (ResolvedRefs: Resolved all the Object references for the Route)
```

!!! info "观察点"
    我们没有修改 `HTTPRoute` 本身，也没有重启 `envoy-gateway` Pod——仅补齐了 `Service/missing-backend-svc`，Informer Watch 到 Service 新增事件后立即把关联的 `crd-demo/crd-op-route` 重新入队执行 `Reconcile()`，使 **`ResolvedRefs` 从 `False` 自动收敛为 `True`**。这就是面向状态（Level-triggered）调和循环的威力。

**清理**

```bash
kubectl delete -f ~/k8slab/crd-operator/operator-fault-demo.yaml --ignore-not-found
kubectl delete deployment,service missing-backend-svc -n crd-demo --ignore-not-found
kubectl delete namespace crd-demo
rm -rf ~/k8slab/crd-operator
```

---

## 本章小结

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 发现与解析集群内置 CRD 与自定义资源 | CRD 命名规则、API Group 发现与 Schema 查询 | `kubectl get crd`、`api-resources`、`explain` | 必做 |
| Lab 2 编写并注册自定义 Backup CRD | `openAPIV3Schema` 必填/范围/默认值校验与短名 | `backups.db.example.com`、`kubectl get bk`、`subresources.status` | 必做 |
| Lab 3 Operator 调和循环与排障演练 | 控制器日志、CR `status.conditions` 与水平触发收敛 | `BackendNotFound` → `ResolvedRefs=True`、Watch 自动重调和 | 推荐 |

**核心认知**：

1. **CRD 定义数据结构，Operator 提供自运维大脑**：只有 CRD 时 API Server 仅负责存储与 Schema 校验；加上常驻控制循环（`Informer → WorkQueue → Reconcile()`），自定义资源才真正具备自动化能力。
2. **两道防线分工明确**：格式/类型/必填/数值范围由 **OpenAPI v3 Schema** 在入库前拦截；跨资源引用是否存在、外部依赖是否可达等运行时语义由 **Operator 调和循环**异步检出并写入 `status.conditions`。
3. **CRD 删除风险极高**：删除 CRD 会级联清空全集群所有命名空间的同类型 CR，生产操作前务必确认影响面并先备份。

**与后续/相关实验的衔接**：

- [实验 07 网络、Gateway API 与服务隔离](07-network-and-service.md)：Lab 5 部署的 Envoy Gateway 是本实验 Lab 3 的真实 Operator 载体。
- [实验 11 WordPress 综合演练](11-wordpress-app.md)：端到端串联内置资源与 Gateway API CR。
- [实验 12 集群维护与运维](12-cluster-maintenance.md)：Lab 5 API 弃用检测与迁移同样适用于升级第三方 Operator CRD（先升 CRD、再升控制器）。
