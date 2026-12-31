# 第 12 章 认证、授权（RBAC）与 ServiceAccount 最小权限

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（RBAC v1 · TokenRequest）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2h + 实验 3h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch11-storage/">第 11 章 持久化存储与 CSI</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/12-authentication-and-authorization/">实验 12 认证、授权与 Headlamp 可视化</a>（Lab 1–8）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1 / CKAD 域 4 / CKS 域 1–2（认证、RBAC 与最小权限）</span></div>
</div>

> 本章讲解 Kubernetes 安全模型的**前两道门**：**认证（你是谁）** 与 **授权（你能干什么）**——打通它们，就彻底理解了“为什么证书有效、能连上集群，却被提示 `Forbidden` 不让操作”这一核心现象。配套 [实验 12“认证、授权与 Headlamp 可视化”](../manual/12-authentication-and-authorization.md)（Lab 1–8）；第三道门（准入控制与容器加固）将在第 13 章展开。全章基于 **Kubernetes v1.38**。

## 学习目标

学完本章，你应该能够：

1. 准确画出 API Server 的“三道门”请求安全链路（认证 → 授权 → 准入），辨析 `401` 与 `403` 的根因差异
2. 区分两种身份主体（`User` 面向人、`ServiceAccount` 面向程序）以及三种主流认证链路（X.509 双向认证、OIDC 企业 SSO、Bound SA Token）
3. 解释为什么 v1.24+ 取消自动生成长期静态 Secret Token，掌握 `TokenRequest` API（`kubectl create token` 与 `projected` 卷）机制
4. 完整掌握 RBAC 四对象（`Role` / `ClusterRole` / `RoleBinding` / `ClusterRoleBinding`）及其交叉组合的生效范围规则
5. 熟练编写自定义 `rules`（`apiGroups` / `resources` / `verbs`），熟练规避核心组误写 `core`/`v1` 等常见错误
6. 基于最小权限原则（Least Privilege）为开发、运维、CI/CD 与应用 Pod 设计 RBAC 授权矩阵
7. 熟练使用 `kubectl auth can-i` 进行权限预演、审计与生产 `403 Forbidden` 排障
8. 掌握 **CKS 域 2 ServiceAccount 最小化加固**（禁用 `default` SA、关闭 `automountServiceAccountToken: false`）与 **RBAC 逆向权限审计收紧流程**

---

## 12.1 安全模型总览：API Server 的三道门

第 2 章 §2.4.1 讲过 `kube-apiserver` 是集群唯一的星型入口，所有 `kubectl` 命令、控制器调和与 Pod 内部调用都必须穿过它的安全关卡，展开后即为**三道门**：

<!-- 原 ASCII 图已转为 Mermaid -->

```mermaid
flowchart LR
    req[/"客户端请求\n(kubectl / Pod / 控制器)"/] --> auth["① 认证\nAuthentication\n你是谁？"]
    auth --> authz["② 授权\nAuthorization (RBAC)\n你能干什么？"]
    authz --> admit["③ 准入控制\nAdmission (第 13 章)\n请求内容合法吗？"]
    admit --> etcd[("持久化写入 etcd")]

    auth -. "身份无效" .-> d1["401 Unauthorized"]
    authz -. "权限不足" .-> d2["403 Forbidden"]
    admit -. "策略拦截" .-> d3["Forbidden / 策略不符"]

    style auth fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style authz fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style admit fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style etcd fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style d1 fill:#FDECEA,stroke:#D94F4F
    style d2 fill:#FDECEA,stroke:#D94F4F
    style d3 fill:#FDECEA,stroke:#D94F4F
```

> 读图要点：**三道门严格串行、各有独立拒绝出口**。请求只有连过三关才能落盘到 `etcd`。“能连上集群但报错不让操作”，就是第一道门（认证）通过了，但被第二道门（授权）或第三道门（准入）拦了下来。

| 关卡 | 核心问题 | 失败状态码 | 代表机制 | 对应实验 |
|:---:|:---|:---:|:---|:---|
| ① 认证 | 你是谁？ | `401 Unauthorized` | X.509 证书 / OIDC / SA Token | 实验 12 Lab 1–2 |
| ② 授权 | 你能干什么？ | `403 Forbidden` | RBAC / Node / Webhook | 实验 12 Lab 3–7 |
| ③ 准入 | 请求本身合法吗？ | `Forbidden` / 校验错误 | LimitRange / ResourceQuota / PSA / CEL 策略 | 实验 13 Lab 1–4（第 13 章） |

!!! abstract "核心认知"
    Kubernetes 权限排障的第一步，永远是先看错误发生在哪一道门：`Unauthorized` 查凭据与证书（认证）；`is forbidden: User ... cannot ...` 查 RBAC 绑定（授权）；`violates PodSecurity` / `exceeded quota` 查策略与配额（准入）。

---

## 12.2 认证：你是谁（Authentication）

### 12.2.1 两种身份主体与用户组

Kubernetes 将访问者清晰划分为两类主体：

| 身份类型 | 面向对象 | 是否存在 K8s 资源对象 | 典型凭据 | 内部用户名格式 |
|:---|:---|:---:|:---|:---|
| **`User`（普通用户）** | 人类（管理员、开发者） | **否**（无 `User` 对象，属外部概念） | X.509 客户端证书 / OIDC JWT | 证书 `CN` 或 Token `sub`（如 `train`、`alice`） |
| **`ServiceAccount`（SA）** | 程序（Pod 内进程、CI/CD） | **是**（命名空间级对象） | 短期签发 Bearer JWT Token | `system:serviceaccount:<ns>:<sa名>` |

> **关键认知**：不要试图去执行 `kubectl get users`——Kubernetes 压根不维护内部用户数据库！集群只认“可信签发方颁发的凭据”。

### 12.2.2 三大主流认证链路全景

生产集群中最常协同工作的三条认证路径（X.509 双向认证、OIDC 企业 SSO、Bound SA Token）汇总如下：

```mermaid
flowchart TB
    subgraph P1["路径 A：X.509 双向 TLS（管理员 / 系统组件）"]
        u1[/"kubectl / kubelet"/] --> c1["出示客户端证书\nCN=用户名, O=用户组"]
        c1 --> v1["API Server 用集群 CA 校验签名"]
    end

    subgraph P2["路径 B：OIDC 企业单点登录（生产大量人员首选）"]
        u2[/"企业员工"/] --> sso["Keycloak / Dex / Okta\nMFA 登录换 ID Token (JWT)"]
        sso --> v2["API Server OIDC 认证器\nJWKS 验签 + 提取 username/groups"]
    end

    subgraph P3["路径 C：Bound SA Token（Pod 内程序 / v1.24+ 标准）"]
        pod[/"业务 Pod"/] --> tr["kubelet 调 TokenRequest API\n按 audience 与有效期动态签发 JWT"]
        tr --> v3["API Server 用 sa.pub 验签\n绑定 Pod UID 生命周期"]
    end

    v1 & v2 & v3 --> out(["统一输出 UserInfo:\nusername + groups\n移交 RBAC 授权模块"])

    style P1 fill:#E8F4FD,stroke:#4A90D9
    style P2 fill:#FFF3E0,stroke:#E08A3C
    style P3 fill:#E8F8E8,stroke:#5BA85B
    style out fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
```

> 读图要点：**无论走哪条认证路径，终点都是提取出统一的 `UserInfo`（用户名 + 用户组 + 扩展属性）**，然后无缝交给下一关（RBAC 授权模块）。RBAC 根本不关心你是用证书登录还是用 OIDC 登录的。

### 12.2.3 路径 A：X.509 客户端证书认证与 CSR API

第 3 章 `kubeadm init` 时生成了集群根 CA（`/etc/kubernetes/pki/ca.crt` 与 `ca.key`）。管理员签发用户证书的核心逻辑：

1. **生成私钥与签名请求（CSR）**：将证书主题中的 **`CN`（Common Name）设为用户名**（如 `CN=train`），**`O`（Organization）设为用户组**（如 `O=devs`，可多个）。
2. **用集群 CA 签发**：签发方式有两种——离线直接用 `openssl` 调 `ca.key`（实验 12 Lab 2），或生产推荐的 **Kubernetes `CertificateSigningRequest`（CSR）API**（实验 12 Lab 2 补充：由管理员执行 `kubectl certificate approve` 在控制面安全签发，无需到处拷贝高危的 `ca.key`）。
3. **写入 kubeconfig**：将客户端证书/私钥与 CA 公钥、API Server 地址组装为 `cluster` + `user` + `context`。
4. **认证生效**：`kubectl` 发起 HTTPS 双向 TLS 连接，`kube-apiserver` 用 `ca.crt` 验证签名合法且未过期后，即直接将 `CN` 视为当前用户名、`O` 视为所属组。

!!! warning "生产避坑：证书无法“单张吊销”"
    Kubernetes 默认**不检查证书吊销列表（CRL / OCSP）**！一旦用 `ca.key` 给员工签发了一张 1 年有效期的个人证书（尤其是挂了 `O=system:masters` 的证书），员工离职时你几乎无法单独让这张证书失效，除非轮换整个集群根 CA。因此：**X.509 证书只适合极少数系统组件与应急 Break-Glass 管理员，绝不要给日常大批员工签发长期证书！**

**标准 `CertificateSigningRequest`（CSR API）审批示例（实验 12 Lab 2 补充）**：

```yaml
apiVersion: certificates.k8s.io/v1
kind: CertificateSigningRequest
metadata:
  name: train-csr
spec:
  request: <base64 编码的 .csr 文件内容>
  signerName: kubernetes.io/kube-apiserver-client   # 签发供 API Server 客户端认证的证书
  expirationSeconds: 86400                          # 可控短期有效期（例如 1 天）
  usages:
  - client auth
```

提交后由具备权限的管理员审批：`kubectl certificate approve train-csr`，再从 `.status.certificate` 解码提取已签发证书。这种方式全程**无需接触高危的 `ca.key` 私钥文件**。

### 12.2.4 路径 B：OIDC 企业单点登录（生产人员认证事实标准）

在真实企业中，人员认证几乎 100% 对接 **OIDC（OpenID Connect）**（如 Keycloak、Dex、Okta、Azure AD / Entra ID）：

- **传统配置参数**：在 `kube-apiserver` 上配置 `--oidc-issuer-url`、`--oidc-client-id`、`--oidc-username-claim`（如 `email` 或 `preferred_username`）与 `--oidc-groups-claim`（如 `groups`）。
- **现代增强：结构化认证配置（`StructuredAuthenticationConfiguration`，v1.34+ GA）**：通过 `--authentication-config` 加载 YAML 文件，原生支持**同时对接多个 OIDC 身份源**，还能使用 **CEL 表达式**对 Token 声明做校验、过滤与用户名映射（支持热加载变更，无需重启 API Server）：

```yaml
apiVersion: apiserver.config.k8s.io/v1
kind: AuthenticationConfiguration
jwt:
- issuer:
    url: https://sso.company.internal/realms/k8s
    audiences:
    - kubernetes-prod
  claimMappings:
    username:
      expression: "'oidc:' + claims.email"          # 统一加前缀，防止与系统内置账号重名冲突
    groups:
      expression: "claims.groups.map(g, 'corp:' + g)"
  claimValidationRules:
  - expression: "claims.email_verified == true"     # 拒绝未验证邮箱的账号登录集群
    message: "SSO 邮箱必须完成验证"
```

- **核心优势**：员工入职/离职/转岗只需在企业 SSO 中心修改组归属，**零接触 K8s 证书与 RBAC**，天然支持 MFA 双因素认证与短期 Token 自动刷新（客户端配合 `kubectl oidc-login` / `kubelogin` 插件）。

### 12.2.5 路径 C：Bound ServiceAccount Token（TokenRequest API，v1.24+ 标准）

**ServiceAccount（SA）** 是运行在集群内的 Pod 与 CI/CD 流水线的专属身份。自 **Kubernetes v1.24 起**，SA Token 机制发生了里程碑式的安全升级（在 **v1.38** 中已是绝对默认）：

| 对比维度 | 旧机制（v1.24 之前，已淘汰） | 新机制（TokenRequest API / Bound Token，v1.24+） |
|:---|:---|:---|
| 是否自动建 Secret | 自动创建一个 `kubernetes.io/service-account-token` Secret | **不再自动创建长期静态 Secret** |
| Token 有效期 | **永不过期**（泄露即永久沦陷） | **有时限**（`kubectl create token` 默认 **1 小时**；Pod 挂卷默认 1 小时并自动轮换） |
| 绑定范围（Binding） | 仅绑定 SA，可被拿到任意环境重放 | **绑定目标 Pod 对象与 UID + 指定 `audience`**（Pod 一删，Token 立即失效！） |
| 获取/挂载方式 | `kubectl describe secret` 拷贝明文 Token | 命令行用 `kubectl create token <sa>`；Pod 内通过 `projected` 卷自动注入 |

```bash
# 动态签发一个有效期为 1 小时的短期 JWT Token（v1.38 标准用法）
kubectl create token chengzh --namespace=default --duration=1h
```

在 Pod 清单中显式配置 **Bound Projected Token**（最小化权限暴露）：

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: api-client
spec:
  serviceAccountName: order-sa
  automountServiceAccountToken: false   # 安全最佳实践：关闭默认自动挂载，改为按需显式声明
  containers:
  - name: app
    image: registry.company.internal/order:v1.2
    volumeMounts:
    - name: kube-token
      mountPath: /var/run/secrets/tokens
      readOnly: true
  volumes:
  - name: kube-token
    projected:
      sources:
      - serviceAccountToken:
          path: token
          expirationSeconds: 3600       # 1 小时过期，kubelet 会自动无感轮换
          audience: https://kubernetes.default.svc.cluster.local
```

!!! tip "安全基线提醒"
    绝大多数普通业务 Pod（如 Nginx、前端、纯数据库）**根本不需要调用 `kube-apiserver`**！建议在 `ServiceAccount` 上设置 `automountServiceAccountToken: false`（实验与生产安全扫描常查此项），避免容器被入侵后攻击者顺手偷走 SA Token 发起横向探测。

### 12.2.6 `kubeconfig` 多上下文切换

同一个 `~/.kube/config` 文件可同时保管多个集群（`clusters`）、多个身份（`users`）与组合视角（`contexts`）：

```bash
kubectl config get-contexts                     # 列出全部上下文（带 * 为当前生效）
kubectl config use-context train@kubernetes     # 切换为普通用户 train 的视角
kubectl config set-context --current --namespace=prod   # 快速固定当前默认命名空间
```

---

## 12.3 授权：你能干什么（RBAC） ⭐

### 12.3.1 RBAC 四对象关系与核心原则

**RBAC（Role-Based Access Control，基于角色的访问控制）** 是 Kubernetes 默认且唯一的生产标准授权模型。其核心由“权限定义 + 绑定关系 + 主体对象”组成：

```mermaid
flowchart LR
    subgraph SUB["Subject（谁？）"]
        U["User\n例如 train"]
        G["Group\n例如 devs"]
        SA["ServiceAccount\nsystem:serviceaccount:dev:ci"]
    end

    subgraph BIND["Binding（怎么绑？决定生效范围！）"]
        RB["RoleBinding\n（仅在所属 Namespace 生效）"]
        CRB["ClusterRoleBinding\n（全集群生效）"]
    end

    subgraph ROLE["Role（能干什么？定义 rules）"]
        R["Role\n（命名空间级资源）"]
        CR["ClusterRole\n（全集群 / 集群级资源\n如 Node / PV / Namespace）"]
    end

    U & G & SA --> RB & CRB
    RB -->|"允许绑定"| R
    RB -->|"允许绑定\n（权限被收窄到本 ns！）"| CR
    CRB -->|"允许绑定"| CR
    CRB -. "❌ 禁止绑定（报错）" .-> R

    style SUB fill:#FFF3E0,stroke:#E08A3C
    style BIND fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style ROLE fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：**`Role` / `ClusterRole` 定义“权限清单”，`RoleBinding` / `ClusterRoleBinding` 决定“生效范围”**。最常考也最实用的技巧是 **`RoleBinding` 引用 `ClusterRole`**——例如全公司共用一个内置的只读 `ClusterRole: view`，但分别在 `team-a` 命名空间用 `RoleBinding` 绑给 A 团队，权限就只落在 `team-a` 内！

### 12.3.2 交叉组合生效范围矩阵（必背）

| 角色类型 \ 绑定类型 | `RoleBinding`（命名空间级） | `ClusterRoleBinding`（集群级） |
|:---|:---|:---|
| **`Role`**（命名空间级） | ✅ 仅在该 `RoleBinding` 所在命名空间生效 | ❌ **非法组合**（API Server 直接拒绝创建） |
| **`ClusterRole`**（集群级） | ✅ **被收窄到该 `RoleBinding` 所在命名空间生效**（不含集群级资源） | ✅ **全集群生效**（全部命名空间 + `Node`/`PV`/`Namespace` 等） |

**实战模板：`RoleBinding` 引用 `ClusterRole`（跨团队隔离与复用最佳实践）**：

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: prod-readonly-and-ci-ref
  namespace: prod                              # 权限仅在本命名空间生效（关键！）
subjects:
- kind: Group
  name: corp:devs                              # OIDC 映射的企业研发组
  apiGroup: rbac.authorization.k8s.io
- kind: ServiceAccount
  name: deployer                               # 跨命名空间引用 ci 命名空间的 SA
  namespace: ci
roleRef:
  kind: ClusterRole                            # 复用集群级只读角色，但范围被 RoleBinding 锁死在 prod
  name: view
  apiGroup: rbac.authorization.k8s.io
```

> **易错提示**：给 `ServiceAccount` 授权时，`subjects[].namespace` 指的是 **SA 所在的命名空间**（如 `ci`），而 `metadata.namespace` 指的是**权限生效的目标命名空间**（如 `prod`）——实验 12 与真实 CI/CD 排障中最常搞混的就是这两个 `namespace`！

### 12.3.3 `Group` 用户组与内置特殊组

生产中很少把权限逐个绑给个人，而是绑定给 **Group（组）**：

- **来源**：X.509 证书中的 `O` 字段（如 `CN=train, O=devs`），或 OIDC JWT 中的 `groups` 声明。
- **高频内置特殊组**：
    - `system:masters`：无条件拥有 `cluster-admin` 超级权限的最高组（`kubeadm` 生成的 `admin.conf` 即属此组；**注意：该组直接绕过 RBAC 鉴权，绝不滥用！**）。
    - `system:serviceaccounts:<ns>`：代表某个命名空间里的所有 `ServiceAccount`。
    - `system:authenticated`：所有通过认证的合法用户。
    - `system:unauthenticated`：未认证匿名用户。

### 12.3.4 `rules` 三要素写法与 `ClusterRole` 聚合

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: dev-pod-reader
  namespace: dev
rules:
- apiGroups: [""]                           # 核心组（Pod / Service / ConfigMap / Secret 等）必须写空字符串 ""！
  resources: ["pods", "pods/log"]           # 资源名一律复数；子资源用斜杠（如 pods/log、pods/exec）
  verbs: ["get", "list", "watch"]           # 动作动词（仅读）
- apiGroups: ["apps"]                       # Deployment / StatefulSet / DaemonSet 所在组
  resources: ["deployments", "deployments/scale"]
  verbs: ["get", "list", "watch", "patch", "update"]
- apiGroups: ["batch"]                      # Job / CronJob 所在组
  resources: ["jobs"]
  verbs: ["get", "list", "watch", "create", "delete"]
  resourceNames: ["nightly-report"]         # 可选：进一步精细限定到某个具体对象名
```

- **`apiGroups`（最易错）**：核心 API 组用 **`""`（空字符串）**，其他常用组有 `"apps"`、`"batch"`、`"networking.k8s.io"`、`"storage.k8s.io"`、`"gateway.networking.k8s.io"`。不确定时**永远先查 `kubectl api-resources` 的 `APIGROUP` 列**！
- **`resources`**：必须用**复数小写**，常见子资源有 `pods/log`（查日志）、`pods/exec`（进容器）、`pods/portforward`（端口转发）。
- **`verbs`**：常见动词为 `get`、`list`、`watch`、`create`、`update`、`patch`、`delete`、`deletecollection`（慎用 `*` 通配符）。

> **进阶机制：`ClusterRole` 聚合（AggregationRule）**：内置的 `admin`、`edit`、`view` 角色本身使用了 `aggregationRule` 标签选择器。当你安装新 CRD（如 Envoy Gateway 的 `HTTPRoute`）时，控制器自带的子 `ClusterRole` 只要打上 `rbac.authorization.k8s.io/aggregate-to-view: "true"` 标签，其权限就会自动汇总进集群 `view` 角色，无需人工改内置角色！

### 12.3.5 内置高频角色速查

| 内置 ClusterRole | 典型能力 | 生产使用建议 |
|:---|:---|:---|
| `cluster-admin` | 全集群无限制超级权限（含 RBAC 与 CRD） | **严格限制**：仅限集群平台管理员或应急运维 |
| `admin` | 某命名空间内几乎全权（含创建 `Role`/`RoleBinding`） | 配合 `RoleBinding` 授予业务团队 Namespace 负责人 |
| `edit` | 命名空间内读写业务资源（含 **Secrets**，但不可改 RBAC） | 配合 `RoleBinding` 授予受信任开发者（注意 Secret 读取风险） |
| `view` | 命名空间内只读（**默认不含 Secrets** 读取权限） | 配合 `RoleBinding` 授予日常开发者/只读排查账号首选 |

### 12.3.6 认证 ≠ 授权（核心辨析）

```text
证书合法 / Token 有效（认证通过） ≠ 允许执行操作（授权通过）

典型场景（实验 12 Lab 2 / Lab 3）：
  ① 为 train 签发合法证书并切好 context → 能连通 kube-apiserver（401 已消除）
  ② 执行 kubectl get pods → 报错：
     Error from server (Forbidden): pods is forbidden: User "train" cannot list resource "pods" in API group "" in the namespace "default"
     （原因：train 身上没有任何 Role/ClusterRole 绑定）
  ③ 创建 RoleBinding 或 ClusterRoleBinding → 权限毫秒级即时生效，无需重启任何组件！
```

---

## 12.4 最小权限设计矩阵与 `kubectl auth can-i` 排障

### 12.4.1 最小权限设计矩阵（Least Privilege）

RBAC 遵循**纯白名单、无显式 Deny（拒绝）规则**的哲学——你赋予的每一条 `rules` 都会做并集叠加，无法用“另一条规则收回”。生产推荐设计矩阵如下：

| 角色 / 场景 | 绑定方式 | 推荐角色 / 核心权限 | 明确禁止的高危权限 |
|:---|:---|:---|:---|
| 普通研发（日常排查） | `RoleBinding`（业务 ns） | 内置 `view` + 必要时追加 `pods/log` | 禁读 `secrets`、禁 `pods/exec`、禁改生产配置 |
| 值班 SRE（应急排障） | `RoleBinding`（按需） | `edit`（剔除或审计 `secrets`）+ `pods/exec` | 避免长期常驻 `cluster-admin` |
| 业务团队 Namespace 管理员 | `RoleBinding`（团队 ns） | 内置 `admin` | 无权修改 `ClusterRole`、`Node`、`PV`、`Namespace` |
| CI/CD 流水线 SA | `RoleBinding`（目标 ns） | 自定义 `Deployer`（仅 `deployments`/`services`/`httproutes` 的 CRUD） | 禁 `cluster-admin`、禁操作 `kube-system`、禁 `impersonate` |
| 监控采集 SA（Prometheus） | `ClusterRoleBinding` | 自定义只读（`nodes`/`services`/`endpointslices`/`pods` 的 `get/list/watch`） | 禁一切写操作、禁读 `secrets` |
| 普通业务 Pod SA | 不绑定任何角色 | **`automountServiceAccountToken: false`** | 默认零 API 权限 |

!!! warning "隐藏提权风险（CKA / 安全审计必看）"
    授出以下任意权限都等价于间接交出集群超级控制权，生产务必严审：① `bind` / `escalate` 权限（可给自己绑 `cluster-admin`）；② `impersonate` 权限（可冒充任何用户）；③ 写 `secrets` / `pods` 的权限（若能建特权 Pod 挂宿主机根路径或 `kube-system` 命名空间，即可夺取控制面）；④ `certificatesigningrequests/approval`（可自签 `system:masters` 证书）。

### 12.4.2 权限验证利器：`kubectl auth can-i`

不用切换 kubeconfig、也不必真的冒险执行危险删除，即可直接向 `SubjectAccessReview` 接口询问权限：

```bash
# 1. 检查当前身份能否在 prod 命名空间创建 Deployment
kubectl auth can-i create deployments -n prod

# 2. 模拟普通用户或用户组（--as / --as-group）
kubectl auth can-i get pods/log -n dev --as=train --as-group=devs

# 3. 模拟某个 ServiceAccount（必须写全 system:serviceaccount:<ns>:<name>）
kubectl auth can-i list secrets -n prod --as=system:serviceaccount:ci:deployer

# 4. 一次性列出某个身份在指定命名空间的完整权限清单
kubectl auth can-i --list -n dev --as=train
```

### 12.4.3 ServiceAccount 最小化与 RBAC 逆向权限审计收紧（CKS 域 2）

在 CKS 实战与真实安全巡检中，除了“从零配对权限”，更常见的是**治理存量过度授权**：随手使用 `default` SA、默认自动挂载 Token、以及图省事给应用绑了 `cluster-admin` 或通配符 `*` 权限。

#### 1. 谨慎使用 ServiceAccount 的三条硬基线

1. **禁用 `default` SA 承载业务**：每个命名空间都会自动生成一个 `default` SA，任何未显式指定 `serviceAccountName` 的 Pod 都会默认挂上它。**严禁**给 `default` SA 或 `system:serviceaccounts` 组绑定任何角色；否则该命名空间里任意一个被入侵的普通 Pod 都能借 `default` Token 发起提权。
2. **关闭 `automountServiceAccountToken: false`**：绝大部分 Web/DB Pod 根本不需要调用 `kube-apiserver`。应在 `ServiceAccount` 级别默认设为 `false`（或在 Pod 级别显式覆盖）：
   - **生效时机提示**：修改 SA 的 `automountServiceAccountToken: false` **仅对后续新建的 Pod 生效**，已运行的老 Pod 会继续保留原挂载目录 `/var/run/secrets/kubernetes.io/serviceaccount/`，直到重建滚动。
   - **优先级规则**：若 SA 设为 `false`，而某个确实需要调 API 的 Pod 在 `spec.automountServiceAccountToken` 显式设为 `true`，则以 **Pod 级别为准**。
3. **最小化新建专用 SA**：每个需要访问 API Server 的工作负载独立创建一个语义清晰的 SA（如 `order-metrics-sa`），并按需配合 `projected` 卷（§12.2.5）签发短期、限定 `audience` 的 Token。

#### 2. RBAC 逆向权限审计与收紧闭环

面对历史遗留集群，应遵循“**盘点高危绑定 → 核实真实权限 → 建最小新角色 → 验收后删旧绑定**”四步闭环：

```mermaid
flowchart LR
    s1["① 逆向排查高危绑定\ncluster-admin / 通配符 *\nsecrets / impersonate / bind"] --> s2["② 核验实际有效权限\nkubectl auth can-i --list\n--as=system:serviceaccount:ns:sa"]
    s2 --> s3["③ 新建最小权限 Role/Binding\n精确 apiGroups / resources / verbs"]
    s3 --> s4["④ 删除旧高危绑定并复验\n（切记 roleRef 不可变\n且 RBAC 按并集生效！）"]

    style s1 fill:#FDECEA,stroke:#D94F4F
    style s2 fill:#FFF3E0,stroke:#E08A3C
    style s3 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style s4 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：**RBAC 是纯并集（OR）授权，只要旧的高危 `ClusterRoleBinding` / `RoleBinding` 还留着一天，新建的最小权限角色就毫无收紧效果**；同时 `roleRef` 为不可变字段，无法通过 `kubectl apply` 原地改成新角色，必须先建新绑定、确认可用后**显式删除旧高危绑定**。

常用逆向审计排查命令（排除正常 `system:*` 控制面绑定后，重点审查业务 User 与 SA）：

```bash
# 1. 查找所有绑定了 cluster-admin 的高危 ClusterRoleBinding 与 RoleBinding
kubectl get clusterrolebindings -o json | jq -r '
  .items[] | select(.roleRef.name=="cluster-admin")
  | "\(.metadata.name)\t->\t\(.subjects // [] | map("\(.kind):\(.namespace // "-"):\(.name)") | join(","))"'

# 2. 查找包含通配符 "*"（apiGroups / resources / verbs 任一为 "*"）的自定义 Role
kubectl get roles -A -o json | jq -r '
  .items[] | select(.rules[]? | ((.apiGroups // []) + (.resources // []) + (.verbs // [])) | index("*"))
  | "\(.metadata.namespace)/\(.metadata.name)"'
```

### 12.4.4 真实生产排障微案例

!!! failure "真实生产排障微案例：CI/CD 流水线部署 `prod` 突然全线报 `403 Forbidden`"
    **现象**：新接入 GitLab CI 的发布流水线使用 `ci` 命名空间的 `ServiceAccount: deployer`，执行 `kubectl apply -n prod -f deploy.yaml` 时报错：
    `Error from server (Forbidden): error when retrieving current configuration: deployments.apps "order-api" is forbidden: User "system:serviceaccount:ci:deployer" cannot get resource "deployments" in API group "apps" in the namespace "prod"`

    **逐层排查流程**（耗时 2 分钟）：

    1. **确认在哪道门**：报错含 `Forbidden` 且精准打印了用户名 `system:serviceaccount:ci:deployer` → 认证已通过，问题锁定在 **RBAC 授权**。
    2. **精准复现验证**：
       `kubectl auth can-i get deployments.apps -n prod --as=system:serviceaccount:ci:deployer` → 输出 `no`。
    3. **核查绑定与规则**：检查 `kubectl get rolebinding -n prod -o wide` 发现管理员误将 `RoleBinding` 创建在了 `ci` 命名空间而非 `prod` 命名空间；且自定义 `Role` 中把 `apiGroups` 错写成了 `["core"]`（未写 `["apps"]`）！
    4. **修复与复核**：将 `RoleBinding` 建在目标 **`prod` 命名空间**，`subjects` 中指定 `namespace: ci` + `name: deployer`；将 `Role` 里的 `deployments` 正确归入 `apiGroups: ["apps"]`。再次执行 `kubectl auth can-i` 返回 `yes`，CI 流水线立即恢复，**全程无需重启任何 Pod 或组件**。

#### 常见权限故障速查表

| 报错现象 / 提示 | 所属关卡 | 高概率根因 | 修复方向 |
|:---|:---:|:---|:---|
| `error: You must be logged in to the server (Unauthorized)` | ① 认证（`401`） | 证书/Token 过期、CA 不匹配、kubeconfig 指错用户 | 检查 `kubeadm certs check-expiration`、重新签发或更新 OIDC Token |
| `pods is forbidden: User "system:anonymous" cannot ...` | ① 认证未通过 | 请求未携带任何有效凭据，落入匿名身份 | 检查 kubeconfig `current-context` 或 `kubectl` 是否指定了错误配置文件 |
| `deployments.apps is forbidden: User "..." cannot get ...` | ② 授权（`403`） | 未绑定角色、绑定建错命名空间或 `apiGroups` 漏写 `"apps"` | 跑 `kubectl auth can-i --list --as=...` 核对绑定位置与 `rules` |
| `cannot create resource "pods/exec" in API group ""` | ② 授权（`403`） | 只给了 `pods` 权限，漏配子资源 `pods/exec` 或 `pods/log` | 在 `resources` 中显式补充子资源（如 `"pods/log"`、`"pods/exec"`） |
| `RoleBinding` 创建报错 `roleRef cannot be changed` | 对象约束 | `roleRef` 为不可变字段，无法通过 `apply` 直接切换绑定角色 | 删除旧 `RoleBinding` 后重新创建 |
| `ClusterRoleBinding` 引用 `Role` 被拒 | 对象约束 | 集群级绑定禁止引用命名空间级 `Role` | 改用 `RoleBinding`，或将角色升级为 `ClusterRole` |

!!! info "延伸认知：`--authorization-mode=Node,RBAC` 中的 `Node` 授权器"
    在 `kubeadm` 集群里，`kube-apiserver` 默认同时启用了 `Node` 与 `RBAC` 两种授权模式。**`Node` 授权器**是专门服务于各工作节点 `kubelet` 的隔离防线：它只允许某台节点上的 `kubelet` 读取/更新**调度到自己节点上的 Pod 所关联的 Secret、ConfigMap 与 PV**——即使某一台工作节点被攻击者彻底攻破，他也无法借此 `kubelet` 证书偷窥集群中其他节点上的生产 Secret！

---

## 12.5 实验演练指引

本章对应 [实验 12“认证、授权与 Headlamp 可视化”](../manual/12-authentication-and-authorization.md) Lab 1–8：

- **Lab 1（查看 Kubernetes 证书目录）**：观察 `/etc/kubernetes/pki/` 根 CA、etcd 独立 PKI 与 `admin.conf` 信任结构
- **Lab 2（生成用户证书及配置文件）**：签发 `train` 客户端证书并构建 kubeconfig，亲眼见证“认证通过但 `403 Forbidden`”（内附 CSR API 签发补充）
- **Lab 3（创建 ServiceAccount）**：验证 v1.24+/v1.38 下无自动长期 Secret，掌握 `kubectl create token` 签发短期 JWT
- **Lab 4（给用户授权）**：实践 `ClusterRoleBinding` 与自定义 `Role` 的 `rules` 三要素写法
- **Lab 5（给 ServiceAccount 授权）**：对比 `RoleBinding` 跨命名空间拒绝与命名空间内作用域隔离
- **Lab 6（综合演练：安装 Headlamp 并用 SA/Token 登录）**：用 Helm v4 部署 Headlamp，将 SA + RBAC + Token 串成完整登录鉴权闭环
- **Lab 7（`kubectl auth can-i` 权限验证，推荐）**：授权前后无风险查询权限状态，巩固排障标准动作
- **Lab 8（ServiceAccount 最小化与 RBAC 过度权限审计收紧，推荐）**：为 `default` SA 关闭 `automountServiceAccountToken: false` 并验证新建 Pod 挂载目录消失，再逆向排查并收紧误绑 `cluster-admin` 与通配符 `*` 的高危 SA

> **教学建议**：务必亲手执行 Lab 2 的 `Forbidden` 报错与 Lab 5 的跨命名空间拒绝，并在每一步授权前后都敲一次 `kubectl auth can-i`（Lab 7）对照变化；备考 CKS 的学员务必重点演练 Lab 8。

---

## 本章小结

- **三道门模型**：认证（`401` 你是谁） → 授权（`403` 你能干啥） → 准入（策略是否合法），严格依次放行。
- **认证三链路**：X.509 双向 TLS（适合少量管理员/组件，注意无 CRL 吊销）；OIDC 企业 SSO（生产人员认证事实标准，支持 `StructuredAuthenticationConfiguration`）；Bound SA Token（v1.24+ 默认短期 JWT、绑定 Pod UID，`kubectl create token` 动态签发）。
- **RBAC 四对象规则**：`Role`/`ClusterRole` 定权限内容，`RoleBinding`/`ClusterRoleBinding` 定生效范围；`RoleBinding` 绑 `ClusterRole` 会被收窄到本命名空间；`ClusterRoleBinding` **不能**绑 `Role`。
- **`rules` 三要素**：核心组 **`apiGroups: [""]`**（非 `core`/`v1`）、复数 `resources`（支持子资源如 `pods/log`）、精确 `verbs`；编写前先查 `kubectl api-resources`。
- **最小权限与逆向收紧**：白名单无 Deny；禁用 `default` SA 并关闭 `automountServiceAccountToken: false`（仅对新建 Pod 生效）；定期审计 `cluster-admin` 与通配符 `*` 绑定，新建最小角色并**显式删除旧高危绑定**。

**衔接下一章**：当一个用户通过了认证与授权，他提交的 YAML 就真的安全了吗？第 13 章走进安全模型的第三道门——**准入控制（含 PSA v1.38 与原生 CEL `ValidatingAdmissionPolicy`）** 与 **容器安全上下文**。

## 思考题

1. “签发一张用户证书”在 Kubernetes 里相当于“创建一个用户”——为什么？它给生产人员离职管理带来什么挑战？

    ??? success "查看参考答案"
        因为 Kubernetes 没有内部“用户注册表”或 `User` 对象，身份完全通过客户端证书的 `CN`（用户名）和 `O`（用户组）识别，信任链就是集群 CA 签名（§12.2.1、§12.2.3）。因此用 CA 签发一张证书就等于建立了该身份。但由于默认没有 CRL/OCSP 吊销机制，证书一旦签发就难以单独作废（除非轮换根 CA），所以企业生产给大量员工管理身份应优先对接 **OIDC 企业 SSO**，而非手工签发长期证书（§12.2.4）。

2. v1.24 之前 ServiceAccount 会自动创建长期静态 Token Secret，为什么被官方改掉？新机制有哪些安全优势？

    ??? success "查看参考答案"
        旧机制自动生成的 Secret Token 永不过期，且不绑定具体 Pod，一旦泄露就永远有效，危害极大（§12.2.5）。v1.24+（含 v1.38）改用 **TokenRequest API / Bound Token**：不再自动建长期 Secret，改由 `kubectl create token` 或 `projected` 卷动态签发短期 JWT（默认 1 小时并自动轮换），且 Token 绑定目标 Pod 对象/UID 与 `audience`——Pod 一旦销毁该 Token 立即失效，极大压缩了泄露窗口。

3. `Role` 与 `ClusterRole`、`RoleBinding` 与 `ClusterRoleBinding` 的四种交叉组合，生效范围分别是什么？

    ??? success "查看参考答案"
        ① `Role` + `RoleBinding`：仅在 `RoleBinding` 所在命名空间内生效；② `ClusterRole` + `RoleBinding`：权限范围**被限制在该 `RoleBinding` 所在命名空间内**（非常适合全公司共用 `view`/`edit` 模板分 ns 授权）；③ `ClusterRole` + `ClusterRoleBinding`：全集群生效（覆盖所有命名空间及 `Node`/`PV`/`Namespace` 等集群级资源）；④ `Role` + `ClusterRoleBinding`：**非法组合**，API Server 直接报错拒绝（§12.3.2）。

4. 自定义 `Role` 里 `apiGroups: [""]` 是什么意思？如果误写成 `apiGroups: ["core"]` 或 `apiGroups: ["v1"]` 会怎样？

    ??? success "查看参考答案"
        `apiGroups: [""]` 表示**核心 API 组**（Core Group），涵盖 `pods`、`services`、`configmaps`、`secrets`、`persistentvolumeclaims` 等最基础的资源（§12.3.4）。如果误写成 `"core"` 或 `"v1"`，RBAC 引擎匹配不到任何实际 API 组，规则形同虚设，请求依然返回 `403 Forbidden`。编写前养成好习惯：先运行 `kubectl api-resources` 核对 `APIGROUP` 列。

5. 用户 `train` 证书有效但执行 `kubectl get pods` 报 `Forbidden`——问题出在哪道门？怎么修复？

    ??? success "查看参考答案"
        问题出在第二道门——**授权（RBAC）**（§12.3.6）。证书有效说明第一道门（认证）已通过，但 `train` 尚未绑定任何 `Role`/`ClusterRole`，因此被拒绝。修复方法：按最小权限创建对应绑定（如 `kubectl create rolebinding train-view -n default --clusterrole=view --user=train`，或按需授予自定义 `Role`），权限即时生效无需重启任何组件，随后用 `kubectl auth can-i get pods --as=train -n default` 验证返回 `yes`。

6. 给一个“只能看 `default` 命名空间 Pod 和日志”的账号，写出完整的 RBAC 方案（Role + Binding + 验证命令）。

    ??? success "查看参考答案"
        使用命名空间级的 `Role` + `RoleBinding` 即可实现最小权限：

        1. 创建角色：`kubectl create role pod-reader -n default --verb=get,list,watch --resource=pods,pods/log`（`pods/log` 是查看日志必需的子资源）；
        2. 创建绑定：`kubectl create rolebinding pod-reader-binding -n default --role=pod-reader --user=train`（若对象是 SA，则换为 `--serviceaccount=default:my-sa`）；
        3. 三向验证：`kubectl auth can-i get pods -n default --as=train`（应返回 `yes`）、`kubectl auth can-i get pods/log -n default --as=train`（`yes`）、`kubectl auth can-i get pods -n kube-system --as=train`（应返回 `no`，确认跨命名空间已隔离）。

7. 执行 `kubectl patch sa default -p '{"automountServiceAccountToken": false}'` 后，为什么已经运行着的 Pod 里依然能看到 `/var/run/secrets/kubernetes.io/serviceaccount/token`？另外，为什么收紧一个误绑 `cluster-admin` 的 SA 时不能只新建一个最小 `RoleBinding`？

    ??? success "查看参考答案"
        ① **SA 自动挂载只影响新建 Pod**：已运行的老 Pod 在启动阶段已完成 `projected` 卷挂载，必须滚动重建后 Token 目录才会消失（§12.4.3）；② **RBAC 按纯并集（OR）授权且 `roleRef` 不可变**：如果只新建最小 `RoleBinding` 而没有显式删除旧的 `cluster-admin` `ClusterRoleBinding`，该 SA 依然拥有全集群最高权限，收紧完全无效（§12.4.3）。

!!! tip "CKA / CKAD / CKS 考点标注（认证、授权与 RBAC 高频必考）"

    - **必考操作**：`kubectl create role / clusterrole / rolebinding / clusterrolebinding`、`kubectl create token <sa>`、`kubectl auth can-i`（含 `--as` 与 `--as-group` 与 `--list`）、`kubectl config use-context`
    - **必考机制**：三道门（`401` vs `403` vs 准入）、RBAC 四对象交叉生效规则、`rules` 三要素（核心组 `""`、子资源如 `pods/log`）、v1.24+ Bound SA Token 机制与 `automountServiceAccountToken: false`
    - **CKS 域 2 专项**：禁用 `default` SA、关闭自动挂载 Token、逆向审计并删除 `cluster-admin` / 通配符 `*` / `impersonate` / `bind` / `escalate` 等过度授权绑定，按最小权限重建专用 SA 与 `Role`
    - **排障联动（域 5，30%）**：看到 `is forbidden: User ... cannot ...` 第一时间跑 `kubectl auth can-i --list --as=...` 定位是绑定缺失、命名空间建错还是 `apiGroups` 拼错
