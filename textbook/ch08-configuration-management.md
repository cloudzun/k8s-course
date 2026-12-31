# 第 8 章 配置管理：ConfigMap 与 Secret

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">4 学时（理论 2h + 实验 2h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch04-pod-and-containers/">第 4 章 Pod 与容器</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/08-configmap-and-secret/">实验 08 配置管理：ConfigMap 与 Secret</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKAD 域 4（25%） / CKS 域 1·4（Secret 安全） / CKA 域 5（30%）</span></div>
</div>

> 本章承接第 4 章“容器怎么传参”，系统讲解**配置与敏感信息的外部化治理**——把环境差异参数和密钥从镜像与 YAML 中彻底剥离出来。重点讲透 ConfigMap 卷挂载热更新底层的 **`..data` 原子符号链接机制**、`subPath` 丧失热更新的根本原因、Secret 的四层安全防线，以及企业级外部密钥方案 **External Secrets Operator（ESO）** 与 **Secrets Store CSI Driver** 的架构选型。

## 学习目标

学完本章，你应该能够：

1. 解释配置外部化的必要性（镜像不可变、多环境复用、敏感信息零泄露三痛点）
2. 掌握 ConfigMap 的创建方式（`data` / `binaryData`）与两种消费模式（卷挂载 vs 环境变量）
3. 深度画清 `kubelet` 卷挂载热更新的 **`..data` 原子符号链接机制**，并解释 **`subPath` 彻底丧失热更新**的底层原因
4. 掌握 `immutable: true` 优化与自动滚动重启工具（Reloader）的适用场景
5. 深刻理解“**base64 是编码，不是加密**”，掌握 Secret 四种核心类型及系统级引用方式（`tls` / `dockerconfigjson`）
6. 设计 Secret 的四层纵深安全防线（Git 零明文、RBAC 最小权限、`etcd` 静态加密、轮换与审计）
7. 对比 **External Secrets Operator（ESO）** 与 **Secrets Store CSI Driver**，能为不同安全等级的集群做出选型
8. 清晰区分 ConfigMap、Secret 与 Downward API 三种注入通道的边界并排查常见配置故障

---

## 8.1 为什么需要“配置外部化”

### 8.1.1 把配置写死在镜像或 YAML 里的三个痛点

如果在 Dockerfile 或 Deployment YAML 中直接硬编码数据库地址、功能开关和密码，会立刻遇到三大工程危机：

1. **破坏镜像不可变原则**：容器镜像一旦构建签名就应当跨环境一致；如果改一行超时时间就要重新打包推送镜像，CI/CD 可信链条彻底断裂。
2. **多环境无法复用**：`dev` / `staging` / `prod` 的数据库连接串、日志级别、限流阈值各不相同，写死配置会导致每个环境被迫维护一份独立镜像。
3. **敏感信息大规模泄露**：明文密码写进 YAML 会永久留在 Git 提交历史里；打进镜像层则会暴露给所有能 `docker pull` 该镜像的人员与流水线节点。

### 8.1.2 十二要素（12-Factor）外部化原则

> 云原生应用设计铁律：**代码/镜像与配置严格分离**——用同一份不可变镜像，通过运行时动态注入不同配置驱动所有环境。

Kubernetes 提供两个同构但安全等级不同的原生对象：

- **ConfigMap**：承载**非敏感配置**（地址、端口、开关、日志级别、完整配置文件）。
- **Secret**：承载**敏感凭据**（数据库密码、API Token、TLS 私钥、镜像仓库凭据）。

---

## 8.2 ConfigMap：非敏感配置与热更新底层机制 ⭐

### 8.2.1 本质、数据结构与创建

ConfigMap 是命名空间级别的键值对仓库，支持明文文本区 `data` 与二进制区 `binaryData`：

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  LOG_LEVEL: info            # 短键值对
  APP_PORT: "8080"           # 注意：所有 value 必须是字符串，数字须加引号
  app.conf: |                # 键 = 文件名，值 = 完整多行配置文件
    server.port=8080
    server.timeout=30
```

常见创建方式：

- 字面量：`kubectl create configmap app-config --from-literal=LOG_LEVEL=info`
- 单文件：`kubectl create configmap app-config --from-file=app.conf`
- 整目录：`kubectl create configmap app-config --from-file=conf.d/`（目录下每个文件名作为一个键）
- 声明式 YAML：`kubectl apply -f app-config.yaml`（生产 GitOps 推荐）

### 8.2.2 消费方式一：卷挂载（键变文件）

把 ConfigMap 作为 Volume 挂载进容器目录，默认每个键变成该目录下的一个同名文件：

```yaml
spec:
  containers:
  - name: app
    image: my-app:1.0
    volumeMounts:
    - name: config-vol
      mountPath: /etc/app      # 挂载目录
      readOnly: true
  volumes:
  - name: config-vol
    configMap:
      name: app-config
      # 可选：通过 items 仅投影指定键并重命名文件
```

```text
/etc/app/
├── LOG_LEVEL     # 内容为 "info"
├── APP_PORT      # 内容为 "8080"
└── app.conf      # 内容为完整配置文本
```

### 8.2.3 消费方式二：环境变量（键变变量）

逐键映射（`configMapKeyRef`）或整包导入（`envFrom`）：

```yaml
spec:
  containers:
  - name: app
    image: my-app:1.0
    env:
    - name: LOG_LEVEL
      valueFrom:
        configMapKeyRef:
          name: app-config
          key: LOG_LEVEL
          optional: false      # 若设为 true，键缺失时 Pod 仍可启动
    envFrom:
    - configMapRef:
        name: app-config       # 批量导入所有键作为环境变量
```

### 8.2.4 两种消费方式对比与选型

| 对比维度 | 卷挂载（Volume） | 环境变量（`env` / `envFrom`） |
| :--- | :--- | :--- |
| 呈现形态 | 键 → 目录内文件 | 键 → 进程环境变量 |
| 适用配置 | 多行配置文件（Nginx/Prometheus/YAML） | 少量键值开关、端口、简单连接串 |
| **热更新能力** | **支持（`subPath` 除外）** | **不支持（必须重启 Pod）** |
| 大小限制 | 适合较大配置文本（仍受 ConfigMap 1MiB 总上限约束） | 不适合超大文本或含特殊字符的键名 |
| 安全暴露面 | 仅对有文件系统权限的进程可见 | 易被调试端点、崩溃转储或日志打印带出 |

```mermaid
flowchart TD
    q{"配置形态与\n更新需求？"}
    q -- "完整配置文件\n或需要运行时热更新" --> v["卷挂载 Volume\n（键变文件，..data 原子切换）"]
    q -- "少量启动参数\n且应用仅读环境变量" --> e["env 注入\n（进程启动快照，变更需重启）"]
    v --> sub{"是否打算使用\nsubPath 挂单文件？"}
    sub -- "是，且需热更新" --> warn["禁止！subPath 会丧失热更新\n改用挂载独立子目录"]
    sub -- "否，或配置永不变" --> ok(["合理使用"])

    style v fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style e fill:#EFF6FF,stroke:#326CE5
    style warn fill:#FEF2F2,stroke:#DC2626
    style ok fill:#ECFDF5,stroke:#059669
```

> 读图要点：**需要热更新就直接排除 `env` 和 `subPath`**。对于无法热更新的场景，可借助自动滚动重启控制器（§8.2.7）弥补。

### 8.2.5 热更新的底层原理：`..data` 原子符号链接机制 ⭐

很多人知道“卷挂载能热更新，但 `env` 不能”，却不知道 **`kubelet` 如何保证多文件更新时不出现“一半新配置、一半旧配置”的撕裂状态**。秘密就在容器挂载目录里的**隐藏时间戳目录与 `..data` 符号链接**：

```text
/etc/app/  （容器内实际看到的挂载目录）
├── ..2026_12_28_04_10_01.123456789/   ← 旧版本目录（存放旧文件）
│   ├── LOG_LEVEL  ("info")
│   └── app.conf   (old)
├── ..2026_12_28_04_15_00.987654321/   ← kubelet 刚拉下来的新版本目录
│   ├── LOG_LEVEL  ("debug")
│   └── app.conf   (new)
├── ..data -> ..2026_12_28_04_15_00.987654321   ← 关键！原子切换的符号链接
├── LOG_LEVEL -> ..data/LOG_LEVEL               ← 真实键名均指向 ..data/<key>
└── app.conf  -> ..data/app.conf
```

```mermaid
sequenceDiagram
    participant User as 管理员
    participant API as kube-apiserver / etcd
    participant Kubelet as 目标节点 kubelet
    participant FS as 容器卷目录 /etc/app
    participant App as 业务进程

    User->>API: 更新 ConfigMap（info → debug）
    Kubelet->>API: 周期同步 / Watch 检测版本变化
    Kubelet->>FS: ① 新建时间戳目录 ..2026_12_28_04_15_00<br/>一次性写入全部新文件
    Kubelet->>FS: ② 创建临时软链 ..data_tmp → 新目录
    Kubelet->>FS: ③ 调用 Linux rename(2) 原子替换<br/>..data → ..data_tmp（零撕裂！）
    Kubelet->>FS: ④ 清理旧时间戳目录
    App->>FS: 重新读取 /etc/app/app.conf<br/>（依赖应用自身监听 inotify 或 SIGHUP 重载）
```

> 读图要点：
>
> 1. **零撕裂原子切换**：因为所有业务文件都软链到 `..data/<key>`，而 Linux 的 `rename(2)` 系统调用是**原子操作**，应用任何时刻读取到的要么全是旧配置、要么全是新配置。
> 2. **存在同步延迟**：热更新并非瞬间完成，最大延迟约等于 `kubelet` 的同步周期（`--sync-frequency`，默认 1 分钟）叠加 ConfigMap 缓存 TTL（默认约 1 分钟），通常需要几十秒到 1–2 分钟生效。
> 3. **应用侧责任**：Kubernetes 只负责把磁盘上的文件内容替换掉；**进程是否重新加载新内容，取决于应用代码本身**（如使用 `fsnotify`/`inotify` 监听或响应 `SIGHUP`）。
> 4. **为什么 `env` 永远不能热更新**：环境变量是 Linux `execve(2)` 启动进程时写入进程地址空间栈帧的只读快照，容器跑起来后外部无法安全改写，只能销毁重建 Pod。

### 8.2.6 `subPath` 挂载丧失热更新的底层原因（经典头号坑）

当你希望只挂载 ConfigMap 中的**某一个文件**而不覆盖宿主机原目录里的其他文件时，常会写出 `subPath`：

```yaml
volumeMounts:
- name: config-vol
  mountPath: /etc/nginx/nginx.conf
  subPath: nginx.conf          # 仅挂单个文件到目标路径
```

**为什么 `subPath` 会彻底丧失热更新？**
底层容器运行时执行 `subPath` 挂载时，会在启动瞬间把当时 **`..data/nginx.conf` 解析后的具体文件 inode（即旧时间戳目录里的文件）做一次性 bind-mount**！之后即使 `kubelet` 把 `..data` 原子切换到了新时间戳目录，容器里 `/etc/nginx/nginx.conf` 的挂载点**依然死死绑在旧 inode 上**——文件内容永远不会更新（哪怕等一天也没用），直到重启 Pod 才会重新解析新文件。

!!! tip "规避方案"
    需要热更新的单文件配置，**绝不要用 `subPath`**：

    - 方案 A：挂载整个独立子目录（如 `/etc/nginx/conf.d/`），让应用程序加载该目录；
    - 方案 B：若应用必须保留原目录其他文件，使用 `ConfigMap` + `subPath` 但搭配 **Reloader**（§8.2.7）在配置变更时自动滚动重启 Pod。

### 8.2.7 `immutable: true` 优化与自动滚动工具

- **不可变配置（`immutable: true`）**：给稳定不变的 ConfigMap 或 Secret 加上 `immutable: true` 后，API Server 会禁止任何修改（只能删除重建）。**重大收益**：`kubelet` 不再定期向 API Server 轮询 Watch 这些对象的变更，在数千节点的大型集群中能**大幅降低 `kube-apiserver` 的 CPU 与网络压力**（注意：一旦设为 `true` 不可改回 `false`）。
- **Stakater Reloader（生态标配工具）**：在 Deployment 上添加注解 `reloader.stakater.com/auto: "true"` 后，Reloader 会自动 Watch 关联的 ConfigMap/Secret；一旦哈希值改变，立刻触发 Deployment 的**零中断滚动更新**——彻底补齐 `env` 与 `subPath` 无法热更新的短板。

---

## 8.3 Secret：敏感配置与安全防线 ⭐

### 8.3.1 与 ConfigMap 的同构关系

Secret 在 API 结构与消费方式上与 ConfigMap 几乎完全一致，主要差异在于：

- `data` 区的值必须是 **base64 编码字符串**（Kubernetes 也贴心提供了 **`stringData`** 字段，允许你在 YAML 中写明文，提交时由 API Server 自动转为 base64 存进 `data`）。
- `kubectl describe secret` 与 `kubectl get secret` 默认**不直接打印键值明文**（仅显示键名与字节长度）。
- 拥有显式的 `type` 字段以适配不同系统组件（§8.3.3）。
- 挂载为卷时，`kubelet` 使用内存文件系统 **`tmpfs`** 挂载（**不落节点磁盘**），并自动将 base64 还原为明文。

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: mysql-pass
type: Opaque
data:
  password: d29yZHByZXNzMTIz     # "wordpress123" 的 base64 编码
# stringData:                    # 等价明文写法（API Server 接收后自动编码入 data）
#   password: wordpress123
```

### 8.3.2 核心认知：base64 是编码，不是加密！

这是 Kubernetes 新手最危险的误解。base64 只是“任意字节 → 可打印 ASCII 字符”的**可逆编码格式**（便于在 YAML/JSON 中安全承载二进制证书与密钥），**没有任何保密性**！

```bash
# 只要有该 Secret 的 get 权限，1 秒即可还原明文：
kubectl get secret mysql-pass -o jsonpath='{.data.password}' | base64 -d
# 输出：wordpress123
```

> **核心认知**：**Secret 名字叫“秘密”，但默认机制一点都不秘密！** 真正保护敏感信息的是 §8.3.5 的四层安全防线。

### 8.3.3 Secret 的四种核心类型

| `type` 类型 | 典型用途 | 必须包含的键名 | 系统消费方式 |
| :--- | :--- | :--- | :--- |
| `Opaque`（默认） | 通用敏感信息（密码、Token、API Key） | 任意自定义键 | `secret` 卷挂载 / `secretKeyRef` 环境变量 |
| `kubernetes.io/tls` | HTTPS TLS 证书与私钥 | 固定 **`tls.crt`** + **`tls.key`** | `Gateway.spec.listeners[].tls.certificateRefs` / 存量 Ingress `spec.tls[].secretName` |
| `kubernetes.io/dockerconfigjson` | 私有镜像仓库认证凭据 | 固定 **`.dockerconfigjson`** | Pod 的 `spec.imagePullSecrets` |
| `kubernetes.io/service-account-token` | ServiceAccount 令牌（历史长期令牌，v1.24+ 不再默认自动创建） | 自动管理（`token`/`ca.crt`/`namespace`） | 现推荐 Bound ServiceAccount 短期令牌（第 12 章） |

```bash
# 创建 TLS 证书 Secret（供 Gateway API / Ingress HTTPS 终止使用）
kubectl create secret tls my-tls --cert=cert.crt --key=key.key

# 创建私有仓库凭据 Secret（供 Pod.spec.imagePullSecrets 引用）
kubectl create secret docker-registry regcred \
  --docker-server=registry.example.com \
  --docker-username=ci-bot \
  --docker-password=strong-password
```

### 8.3.4 Secret 消费与 `optional` 容错

通用型 Secret（`Opaque`）的消费语法与 ConfigMap 完全对应（卷使用 `secret.secretName`，环境变量使用 `secretKeyRef`）。对于非关键凭据或灰度特性开关，可显式声明 `optional: true`，防止 Secret 暂未同步时阻塞整个 Pod 启动。

### 8.3.5 Secret 的四层纵深安全防线

```mermaid
flowchart LR
    l1["第 1 层：Git 零明文\n严禁提交明文 YAML\n采用外部密钥 / SOPS / Sealed"] --> l2["第 2 层：RBAC 最小权限\n收紧 secrets get/list/watch\n杜绝跨命名空间通配读取"]
    l2 --> l3["第 3 层：etcd 静态加密\nEncryptionConfiguration\naescbc 或 KMS v2 落盘加密"]
    l3 --> l4["第 4 层：运行时与审计\ntmpfs 挂载不落盘\n审计日志 + 定期自动轮换"]

    style l1 fill:#EFF6FF,stroke:#326CE5
    style l2 fill:#E0E7FF,stroke:#4F46E5
    style l3 fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px
    style l4 fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

> 读图要点：**四层防线缺一不可**——① Git 仓库泄露即全盘沦陷；② 宽泛 RBAC（如误授 `get secrets`）会让攻击者绕过加密直接读到明文；③ 未配 `EncryptionConfiguration` 时 `etcd` 快照备份里全是可读的 base64 密码（第 14 章展开加固实操）；④ 优先用 `tmpfs` 卷挂载代替 `env`，防止密码泄露至进程调试界面或日志。

---

## 8.4 外部密钥管理架构：ESO vs Secrets Store CSI Driver ⭐

### 8.4.1 为什么原生 Secret 无法满足企业合规？

在生产环境中，企业通常已有统一的外部密钥保险库（HashiCorp Vault / OpenBao、AWS Secrets Manager、GCP Secret Manager、Azure Key Vault 或阿里云 KMS）。直接把密钥复制进原生 Kubernetes Secret 会产生三大顽疾：**多集群密钥漂移、缺乏集中轮换与细粒度审计、以及明文数据多一份落盘在 `etcd` 中的攻击面**。

目前云原生社区最主流的两套集成方案是 **External Secrets Operator（ESO）** 与 **Secrets Store CSI Driver**。

### 8.4.2 两大方案工作原理对比

```mermaid
flowchart TB
    EXT[("外部密钥库\nVault / AWS SM / GCP SM / Azure KV")]

    subgraph ESO_BOX["方案 A：External Secrets Operator（ESO v3）"]
        ES["ExternalSecret CR\n（external-secrets.io/v1）"] --> CTRL["ESO 控制器\n（定时拉取 & 刷新）"]
        CTRL --> KSEC["原生 K8s Secret\n（写入 etcd，需静态加密）"]
        KSEC --> POD1["Pod\nenv / 卷 / Ingress / 任何控制器"]
    end

    subgraph CSI_BOX["方案 B：Secrets Store CSI Driver"]
        SPC["SecretProviderClass CR"] --> DS["CSI Driver DaemonSet\n（宿主机节点级挂载）"]
        DS --> TMP["Pod 内 tmpfs 内存盘\n（默认不创建 Secret、不落 etcd）"]
        TMP --> POD2["Pod\n以文件形式直接读取"]
    end

    EXT -. "ClusterSecretStore\n统一 API 同步" .-> CTRL
    EXT -. "Pod 启动时\n节点直连拉取" .-> DS

    style EXT fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px
    style ESO_BOX fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style CSI_BOX fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

- **External Secrets Operator（ESO，CNCF 生态主流）**：通过 `SecretStore` / `ClusterSecretStore` 连接外部密钥库，再由 `ExternalSecret`（注：ESO v3.0.0 起已全面采用 `external-secrets.io/v1` 并移除 `v1beta1`）把远程密钥**同步为标准的 Kubernetes Secret**。几乎零改造成本兼容所有现有应用、Gateway/Ingress TLS、Helm Chart 与环境变量注入。
- **Secrets Store CSI Driver**：通过标准的 CSI 存储插件接口（`SecretProviderClass`）在 Pod 启动时由节点 `DaemonSet` 直接向外部保险库拉取密钥，挂载进容器内存盘 `tmpfs`。**核心安全优势**：默认**完全不创建原生 Secret 对象、密钥不经过也不落盘 `etcd`**（虽然也提供可选的 `secretObjects` 同步回写能力，但安全最佳实践建议仅在必须兼容时开启）。

```yaml
# 方案 A 概念示例：External Secrets Operator（ESO v3）
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata:
  name: db-credentials
spec:
  refreshInterval: 1h                    # 自动轮换同步周期
  secretStoreRef:
    name: vault-backend
    kind: ClusterSecretStore
  target:
    name: mysql-pass                     # 自动生成并维护的原生 K8s Secret
    creationPolicy: Owner
  data:
  - secretKey: password
    remoteRef:
      key: prod/mysql
      property: root_password
---
# 方案 B 概念示例：Secrets Store CSI Driver
apiVersion: secrets-store.csi.x-k8s.io/v1
kind: SecretProviderClass
metadata:
  name: vault-db-provider
spec:
  provider: vault                        # 亦可为 aws / azure / gcp
  parameters:
    vaultAddress: "https://vault.internal:8200"
    roleName: "order-api-role"
    objects: |
      - objectName: "db-password"
        secretPath: "secret/data/prod/mysql"
        secretKey: "root_password"
```

!!! info "选型落地小贴士：云原生工作负载身份免密对接"
    无论采用 ESO 还是 CSI Driver，**都不要再把“访问密钥库的静态 Token”又塞回另一个 K8s Secret 里（鸡生蛋问题）**。生产上应结合云厂商的 Workload Identity / AWS IRSA 或 Vault Kubernetes Auth，让 Pod / 控制器凭短期 ServiceAccount OIDC 令牌直接完成无密码鉴权。

### 8.4.3 外部密钥方案选型对比矩阵

| 对比维度 | External Secrets Operator（ESO） | Secrets Store CSI Driver | Sealed Secrets / SOPS |
| :--- | :--- | :--- | :--- |
| **核心形态** | 同步生成原生 K8s Secret | CSI 卷直挂 `tmpfs` 内存盘 | Git 内保存加密密文，集群内解密 |
| **是否落盘 `etcd`** | 是（必须配 `etcd` 静态加密） | **否**（默认不建 K8s Secret） | 是（解密后仍生成 K8s Secret） |
| **支持 `env` 注入** | 原生支持 | 默认不支持（须开可选同步） | 原生支持 |
| **支持 Gateway/TLS** | 原生支持（生成 `tls` Secret） | 默认不支持 | 原生支持 |
| **模板转换/多源融合** | **极强**（支持复杂模板与跨云） | 较弱 | 弱 |
| **外部库短暂故障容错** | **高**（集群内保留 Secret 缓存，不影响扩容） | 依赖外部连通性（新 Pod 启动可能失败） | 无外部依赖 |
| **适用场景** | **绝大多数云上/多集群生产平台默认首选** | **高合规金融/政企、严禁密钥落 `etcd` 且应用读文件** | **无外部 KMS 的轻量单集群 GitOps 团队** |

> **决策逻辑**：**已有云密钥库且希望兼容所有 K8s 原生用法（`env`/TLS/各种 Operator）→ 选 ESO；严禁密钥写入 `etcd` 且应用能直接读内存文件 → 选 Secrets Store CSI Driver；纯小团队 GitOps 无外部密钥系统 → 选 Sealed Secrets / SOPS**。

---

## 8.5 Downward API：注入“自己是谁”

学习完 ConfigMap 与 Secret 后，需要把它们与第 4 章的 **Downward API** 放在一张图里彻底分清边界：

| 注入来源 | 数据归属 | 典型内容 | 回答的问题 |
| :--- | :--- | :--- | :--- |
| **ConfigMap** | 外部非敏感配置 | 数据库地址、超时阈值、开关、配置文件 | 应用“要什么环境配置” |
| **Secret** | 外部敏感凭据 | 密码、API Token、TLS 证书、仓库凭据 | 应用“凭什么认证授权” |
| **Downward API** | **Pod 自身元数据** | Pod 名、Namespace、Pod IP、节点名、Labels/Annotations、资源配额 | 应用“**我自己是谁**” |

```mermaid
flowchart LR
    cm["ConfigMap\n外部非敏感配置"] --> ch["env 注入 / 卷挂载"]
    sec["Secret\n外部敏感凭据"] --> ch
    dw["Downward API\nfieldRef / resourceFieldRef"] --> ch
    ch --> app["业务容器进程"]

    style cm fill:#EFF6FF,stroke:#326CE5
    style sec fill:#FEF2F2,stroke:#DC2626
    style dw fill:#E0E7FF,stroke:#4F46E5
    style app fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

> 读图要点：**判断标准永远是一句话**——数据是“外部环境给的”（ConfigMap / Secret），还是“天生写在 Pod 自己身份证上的”（Downward API）？

---

## 8.6 生产配置最佳实践与排障微案例

### 8.6.1 生产六条铁律

1. **配置全外部化，代码与模板零硬编码**：镜像和 Deployment 模板不包含任何环境相关的 IP、域名与密码。
2. **敏感与非敏感严格分流**：绝不图省事把数据库密码塞进 ConfigMap。
3. **热更新选目录挂载，拒用 `subPath`**：配置文件走完整目录挂载，配合应用 `inotify` 或 SIGHUP 平滑重载。
4. **稳定配置加 `immutable: true`**：减轻大规模集群控制面 Watch/轮询负担；需要自动触发重启的 `env` 场景配 Reloader。
5. **落实 Secret 四层防线**：Git 零明文 + RBAC 最小权限 + `etcd` 静态加密 + 企业级接入 ESO / CSI Driver。
6. **版本化命名与无损回滚**：对于重大配置变更，可在 ConfigMap 名后带哈希后缀（如 Helm/Kustomize 默认机制），让配置与镜像一起享受回滚能力。

### 8.6.2 真实生产排障微案例

!!! failure "真实生产排障微案例 1：修改 ConfigMap 半小时，Nginx 仍返回旧路由"
    **现象**：运维修改了 `nginx-config` ConfigMap 新增一条限流规则，等了 30 分钟后 `curl` 验证仍走旧规则，进入容器 `cat /etc/nginx/nginx.conf` 发现内容压根没变。
    **根因**：Deployment 挂载时为了只覆盖主配置文件，使用了 **`subPath: nginx.conf`**，导致容器启动时将挂载点死锁在了旧时间戳目录的 inode 上，完全丧失了 `..data` 原子软链热更新能力；此外即便文件变了，Nginx 也需要 `nginx -s reload`（SIGHUP）才会重载内存配置。
    **修复**：改为将独立配置文件挂载到 `/etc/nginx/conf.d/`（去掉 `subPath`），或在 Deployment 上启用 Reloader 实现变更后自动无损滚动更新。

!!! failure "真实生产排障微案例 2：Pod 启动卡死在 `CreateContainerConfigError`"
    **现象**：发版后新 Pod 一直停留在 `CreateContainerConfigError`，甚至没有真正拉起容器进程。
    **排查**：`kubectl describe pod <pod名>` 的 Events 报错：`Error: secret "db-cred" not found` 或 `couldn't find key DB_PASS in Secret prod/db-cred`。
    **根因**：ConfigMap 与 Secret 均为**命名空间级资源**——常见错误是把 Secret 建在了 `default` 而 Deployment 在 `prod`，或者键名大小写拼写不一致（如 `db_pass` vs `DB_PASS`）。
    **修复**：在目标 Namespace 创建或补齐对应 Secret/键名后，`kubelet` 会在几秒内自动重试拉起（无需删除重建 Pod）。

!!! failure "真实生产排障微案例 3：调试接口 `/env` 意外暴露数据库密码"
    **现象**：某服务上线后被安全扫描告警高危漏洞：公网暴露的诊断端点或异常日志直接打印出了明文 `DATABASE_PASSWORD`。
    **根因**：应用通过 `secretKeyRef` 将密码注入进程环境变量，而部分框架或崩溃转储机制会默认输出全部环境变量。
    **修复**：对于高敏感凭据（数据库密码、签名私钥），优先改用 **`tmpfs` 卷挂载（或 Secrets Store CSI Driver）** 以受限权限文件（`defaultMode: 0400`）注入，并彻底下线公网调试端点。

---

## 8.7 实验演练指引

本章机制对应 [实验 08“配置管理：ConfigMap 与 Secret”](../manual/08-configmap-and-secret.md)（5 个 Lab + 2 个补充）：

- **Lab 1 文件型 ConfigMap**：`--from-file` 创建、卷挂载进 MySQL（配置外部化实战）
- **Lab 2 键值对 ConfigMap**：`--from-literal` 创建、观察键变成目录内文件与热更新行为
- **Lab 3 `env` 映射 ConfigMap**：`configMapKeyRef` 注入环境变量并对比更新生效机制
- **Lab 4 Secret 保存敏感信息**：`secretKeyRef` 注入密码，亲手验证“base64 编码 ≠ 加密”
- **Lab 5 文件型 Secret**：整份敏感配置文件封装进 Secret，验证挂载至 `tmpfs` 后自动还原明文
- **补充 1 Secret 特殊类型**：`kubernetes.io/tls` 与 `kubernetes.io/dockerconfigjson` 创建与系统级引用
- **补充 2 Downward API**：`fieldRef` 环境变量注入 + `downwardAPI` 卷投影元数据

> 教学建议：建议亲手在容器内执行 `ls -la /etc/app` 观察 `..data` 符号链接与时间戳目录，一次看懂后终身不会再踩 `subPath` 的坑。

---

## 本章小结

- **配置外部化**：坚持 12-Factor 原则，同一份不可变镜像通过不同命名空间的 ConfigMap / Secret 驱动多环境。
- **ConfigMap 两种通道与热更新原理**：`env` 是进程启动快照，变更必重启；卷挂载通过 `kubelet` **`..data` 原子符号链接 + `rename(2)`** 实现无撕裂热更新（有 1–2 分钟同步延迟，需应用自行重载）；**`subPath` 会锁定旧 inode 彻底丧失热更新**。
- **优化与自动化**：不变配置设为 `immutable: true` 减轻控制面压力；需要重启生效的场景搭配 Stakater Reloader。
- **Secret 本质与安全防线**：**base64 只是编码不是加密**；安全依靠 Git 零明文、RBAC 最小权限、`etcd` 静态加密、`tmpfs` 挂载与定期轮换四层防线；四种类型中 `tls`（固定 `tls.crt`/`tls.key`）和 `dockerconfigjson`（固定 `.dockerconfigjson`）直接由系统组件消费。
- **企业级外部密钥管理**：**ESO** 同步生成原生 Secret 兼容全生态；**Secrets Store CSI Driver** 直挂 `tmpfs` 默认不落盘 `etcd`；无外部密钥库的小团队可用 Sealed Secrets / SOPS。

**衔接下一章**：第 9 章《集群内部网络、Service 与 CoreDNS》正式开启集群流量体系，紧接着第 10 章会将本章创建的 `kubernetes.io/tls` Secret 直接用于 **Gateway API（Envoy Gateway）** 与 **Traefik Ingress** 的 HTTPS TLS 终止；第 12 章 RBAC 与第 14 章 `etcd` 静态加密则会为 Secret 的访问安全落地实操。

## 思考题

1. 为什么“改 `env` 注入的配置”必须重启 Pod，而“改卷挂载的配置”不用？

    ??? success "查看参考答案"
        环境变量是在容器进程启动时通过 `execve(2)` 写入进程地址空间的只读快照，进程运行后外部修改不会传入已运行进程，必须重启 Pod 才能加载新值；而卷挂载由 `kubelet` 定期把最新内容同步进本地目录并通过 `..data` 原子符号链接切换，容器内文件随之更新，应用只需重新读取文件即可热生效（§8.2.5）。

2. 详细说明 `kubelet` 更新 ConfigMap 挂载卷时，为什么要设计 `..data` 符号链接？为什么使用 `subPath` 会彻底丧失热更新？

    ??? success "查看参考答案"
        如果 `kubelet` 逐个覆盖配置文件，应用可能刚好读到“一半新文件、一半旧文件”的撕裂状态。因此 `kubelet` 先把全量新文件写入新时间戳目录，再通过 Linux 原子系统调用 `rename(2)` 一次性切换 `..data` 软链指向新目录，保证多文件切换瞬时原子完成（§8.2.5）。而 `subPath` 启动时会把当时 `..data/<file>` 解析出的具体文件 inode 直接做一次性 bind-mount，后续 `..data` 切换不影响已绑定的旧 inode，因此彻底丧失热更新（§8.2.6）。

3. 执行 `kubectl get secret mysql-pass -o yaml` 能看到密码吗？真正的安全防护靠什么？

    ??? success "查看参考答案"
        **能看到**。Secret 的 `data` 值只是 base64 编码，任何具备该 Secret `get` 权限的人都能通过 `base64 -d` 一秒还原明文（§8.3.2）。真正的安全防护依靠四层纵深防御：① Git 零明文（不提交敏感 YAML）；② RBAC 严控 `secrets` 的读取权限；③ 配置 `EncryptionConfiguration` 实现 `etcd` 落盘静态加密；④ `tmpfs` 挂载、审计与定期轮换（§8.3.5）。

4. 私有镜像仓库的凭据用什么 Secret 类型？固定键名是什么？Pod 怎么引用它？

    ??? success "查看参考答案"
        使用 **`kubernetes.io/dockerconfigjson`** 类型，内部固定键名为 **`.dockerconfigjson`**（通常由 `kubectl create secret docker-registry` 自动生成）。Pod 通过 **`spec.imagePullSecrets`** 引用该 Secret（属于系统直接消费特例，不走 `env` 或普通挂载卷，§8.3.3）。

5. 数据库密码、日志级别、Pod 所在节点名，分别应该用 ConfigMap、Secret 还是 Downward API？

    ??? success "查看参考答案"
        数据库密码属于外部敏感凭据 → **Secret**；日志级别属于外部非敏感配置 → **ConfigMap**；Pod 所在节点名属于 Pod 自身元数据 → **Downward API**（`fieldRef: spec.nodeName`）（§8.5）。

6. 为什么 Secret 的值要进行 base64 编码？ConfigMap 为什么不用？

    ??? success "查看参考答案"
        Secret 常用于保存二进制证书、私钥或包含不可打印字节的凭据，base64 将任意字节编码为安全的可打印 ASCII 字符，确保在 YAML/JSON 与 API 传输中不损坏数据；挂载到容器后 `kubelet` 自动还原为原始明文。ConfigMap 的 `data` 主要面向纯文本配置（若需存二进制可用 `binaryData` 字段）（§8.2.1、§8.3.1）。

7. 某金融平台要求“敏感密钥绝不能写入 `etcd`”且应用支持从文件读取；另一通用微服务平台大量依赖 `env` 注入和 Gateway TLS Secret。它们应分别选 ESO 还是 Secrets Store CSI Driver？

    ??? success "查看参考答案"
        金融平台应选 **Secrets Store CSI Driver**：它直接由节点 `DaemonSet` 从外部保险库拉取密钥挂载进 Pod 内存盘 `tmpfs`，默认完全不创建 Kubernetes Secret、不落盘 `etcd`。通用微服务平台应选 **External Secrets Operator（ESO）**：它将外部密钥同步为标准 K8s Secret，零改造成本兼容 `env`、Gateway/Ingress `tls` Secret 与现有 Helm 生态，且在外部密钥库短暂抖动时仍保留集群内缓存（§8.4.3）。

!!! tip "CKA 考点标注（域 1/2 配置管理 · 域 5 排障）"

    - **必考操作**：`kubectl create configmap` / `secret`（`--from-literal` / `--from-file`）、`kubectl create secret tls` / `docker-registry`、`kubectl get secret -o jsonpath='{.data.xxx}' | base64 -d`
    - **必考配置**：`configMapKeyRef` / `secretKeyRef`（`env`）、`envFrom`、`configMap` / `secret` 卷挂载、`spec.imagePullSecrets`、`fieldRef`（Downward API）
    - **必考认知**：卷挂载热更新（`..data` 原子切换）vs `env` / `subPath` 需重启、base64 是编码不是加密
    - **排障联动（域 5，30%）**：`CreateContainerConfigError`（`secret "xxx" not found` / 命名空间错 / 键名错）、改了 `env` 或 `subPath` 没重启不生效
