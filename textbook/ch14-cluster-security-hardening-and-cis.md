# 第 14 章 集群安全加固与 CIS 合规

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（KMS v2 GA · CIS Benchmark）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKA · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2.5h + 实验 2.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch13-admission-and-container-security/">第 13 章 准入控制（PSA / CEL）与容器安全上下文</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/14-cluster-security-hardening/">实验 14 集群安全加固、静态加密与审计日志</a>（Lab 1–4）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1（25%）/ CKS 域 1–2（集群加固、CIS、加密与审计）</span></div>
</div>

> 第 12 章管“谁能访问集群”，第 13 章管“Pod 和容器安不安全”，本章上升到**集群基础设施与信任根本身**：**TLS 证书信任链与续期、etcd 静态加密与 KMS v2 信封加密、kubelet 入口安全、API Server 审计日志四阶段、API 暴露面收敛与 `NodeRestriction` 准入防线，以及基于 `kube-bench` 的 CIS Kubernetes Benchmark 扫描修复闭环**。配套 [实验 14“集群安全加固、静态加密与审计日志”](../manual/14-cluster-security-hardening.md) Lab 1–4（原证书目录观察对应 [实验 12](../manual/12-authentication-and-authorization.md) Lab 1）；全章基于 **Kubernetes v1.38**。

## 学习目标

学完本章，你应该能够：

1. 画出集群完整 TLS 证书信任链（三大 CA 与各组件叶子证书），解释证书有效期、过期影响与续期/kubeconfig 重建流程
2. 掌握 `etcd` 静态加密机制（`EncryptionConfiguration`、`aescbc` 与 `identity` 兜底），深入理解生产级 **KMS v2 信封加密（DEK / KEK）** 与密钥无损轮换
3. 解释 `kubelet` `10250` 端口的认证授权安全基线（禁用匿名 + Webhook 委托 `TokenReview` / `SubjectAccessReview`）
4. 区分 **API Server 审计日志的 4 个级别（Level）与 4 个阶段（Stage）**，设计可直接落地的生产合规 `audit-policy.yaml`
5. 掌握 **CIS Kubernetes Benchmark** 核心加固核查清单，并能使用 `kube-bench` 完成“扫描 → 解读 → 修复 → 复扫转 PASS”闭环
6. 理解 **`NodeRestriction` 准入插件** 与 `kube-apiserver` 访问面收敛（`--anonymous-auth=false` / `AuthenticationConfiguration`、`--authorization-mode=Node,RBAC`、`--profiling=false`）
7. 将第 9–14 章串联为完整的**四层纵深防御全景**，并能独立排查证书过期与 `EncryptionConfiguration` 误配导致的故障

---

## 14.1 集群信任链与纵深防御总览

第 2 章讲过“控制面与数据面全链路围绕 `kube-apiserver` 进行双向 TLS 通信”。在集群底座安全视角下，整套防线由“三大安全线”共同托底：

- **① 证书线（通信可信）**：根 CA 签发全部组件证书；一旦核心证书过期，集群控制面即瘫痪（§14.2）。
- **② 数据线（落盘安全）**：`etcd` 默认以明文（仅 base64 格式）存储 Secret；必须通过静态加密或 **KMS v2 信封加密**防备份/磁盘泄露（§14.3）。
- **③ 节点线与天眼（入口收紧 + 全量留痕）**：`kubelet` 禁用匿名并全部 Webhook 委托鉴权（§14.4），`kube-apiserver` 开启审计日志全程记录谁做了什么（§14.5）。

**一句话总览**：**网络隔离让攻击者够不着、RBAC 让越权者拿不到、证书与加密让偷走也解不开、审计让出事一定查得到。**

---

## 14.2 集群 TLS 证书信任链与续期 ⭐

### 14.2.1 三大独立 CA 与组件证书全景

第 3 章执行 `kubeadm init` 时，控制面在 `/etc/kubernetes/pki/` 下生成了一套**按职责隔离的 PKI 体系**（默认根 CA 有效期 **10 年**，叶子组件证书有效期 **1 年**）：

```mermaid
flowchart TB
    subgraph KCA["集群主 CA（10 年）\nca.crt / ca.key"]
        API_S["apiserver.crt\n（对外 HTTPS 服务端 · 1 年）"]
        API_K["apiserver-kubelet-client.crt\n（调 kubelet 10250 · 1 年）"]
        ADM["admin.conf / kubelet.conf\n（客户端身份 · 1 年）"]
        CM["controller-manager.conf / scheduler.conf"]
    end

    subgraph ECA["etcd 专属 CA（10 年）\netcd/ca.crt / ca.key"]
        ES["etcd/server.crt & peer.crt\n（2379 / 2380 双向 TLS）"]
        AEC["apiserver-etcd-client.crt\n（apiserver 连 etcd）"]
    end

    subgraph FCA["聚合代理 CA（10 年）\nfront-proxy-ca.crt / key"]
        FP["front-proxy-client.crt\n（Metrics/聚合 API 代理）"]
    end

    SA["sa.pub / sa.key\n（非证书 · 签发/验证 SA JWT Token）"]

    KCA --> R1["续期方式：\nkubeadm certs renew all\n（+ 重启控制面静态 Pod\n+ 重新生成 admin.conf）"]
    ADM -. "Worker 节点 kubelet" .-> R2["kubelet 证书默认自动轮换\n（rotateCertificates: true）"]

    style KCA fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style ECA fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style FCA fill:#F5F5F5,stroke:#666666
    style SA fill:#E8F8E8,stroke:#5BA85B
    style R1 fill:#E8F4FD,stroke:#4A90D9
    style R2 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**`ca.key`、`etcd/ca.key` 与 `sa.key` 是整座集群最核心的“印章”**——一旦泄露，攻击者可任意伪造超级管理员身份或签发任意 ServiceAccount Token；必须加密异地备份，且严禁放到工作节点或 Git 仓库中。

### 14.2.2 证书过期为什么等于集群瘫痪？

因为 Kubernetes 组件之间采用**双向 TLS（mTLS）**：任何一方证书过期，对端校验都会立刻报错 `x509: certificate has expired or is not yet valid` 并中断连接。

- **`apiserver.crt` 过期**：`kubectl`、调度器、控制器、`kubelet` 全部断连 → **整个集群完全失联瘫痪**。
- **`etcd/server.crt` 或 `peer.crt` 过期**：`apiserver` 无法读写状态、`etcd` 节点间 Raft 心跳断开 → **集群只读或不可用**。
- **`kubelet` 证书过期**：仅影响该台节点的上报与 `exec`/`logs` 代理（现代 `kubeadm` 集群默认已开启 `kubelet` 客户端证书自动轮换）。

### 14.2.3 证书检查、续期与 TLS 套件加固

```bash
# 1. 例行检查各组件证书与 kubeconfig 的到期时间和剩余天数（建议 < 90 天即安排续期）
kubeadm certs check-expiration

# 2. 在控制面节点一键续期全部叶子证书（有效期顺延 1 年）
kubeadm certs renew all

# 3. 关键补漏：admin.conf 等 kubeconfig 不会随静态 Pod 自动刷新，需检查并重新生成/覆盖！
kubeadm init phase kubeconfig admin
cp -i /etc/kubernetes/admin.conf $HOME/.kube/config

# 4. 确认静态 Pod 已重载新证书并验证集群恢复健康
kubectl get nodes
kubeadm certs check-expiration
```

> **提示**：高可用多控制面集群（3 台 Master）必须在**每一台控制面节点**上分别执行 `kubeadm certs renew all` 并重启对应控制面静态 Pod（在 `kubeadm` 较新版本中，移动或重建 `/etc/kubernetes/manifests/*.yaml` 或使用 `crictl` 重启相应容器均可触发加载新证书）。此外，在等保/金融场景下，需为 `kube-apiserver` 显式限制强 TLS 协议与密码套件：
> `--tls-min-version=VersionTLS12`（或 `VersionTLS13`）及 `--tls-cipher-suites=TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256,TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384`。

#### 排障必备：用 `openssl` 核验有效期与 SAN（备用名称）

当排查 `x509: certificate is valid for ..., not ...` 报错时（常见于给控制面新增了负载均衡 VIP 或外网域名却忘了重签 `apiserver.crt`），可直接用 `openssl` 核验：

```bash
# 查看证书生效时间、过期时间与 SAN（Subject Alternative Name）域名/IP 列表
openssl x509 -in /etc/kubernetes/pki/apiserver.crt -noout -dates -ext subjectAltName

# 确认当前 kubeconfig 中嵌入的客户端证书过期时间
kubectl config view --raw -o jsonpath='{.users[0].user.client-certificate-data}' \
  | base64 -d | openssl x509 -noout -dates -subject
```

---

## 14.3 etcd 安全：静态加密与 KMS v2 信封加密 ⭐

### 14.3.1 传输加密 vs 静态加密

第 3 章安装时已为 `etcd` 开启全链路 mTLS（客户端 `2379` 与集群节点间 `2380` 端口无明文传输）。但**传输加密解决不了“落盘明文”风险**：默认情况下，Kubernetes 写入 `etcd` 的 **Secret 依然是明文**（第 8 章强调过 base64 只是编码不是加密！）。任何窃取到 `etcd` 快照备份文件或底层磁盘数据的人，都能直接读出集群里的全部数据库密码与云厂商 AK/SK。

### 14.3.2 静态加密基础：`EncryptionConfiguration`（`aescbc`）

通过给 `kube-apiserver` 挂载 `--encryption-provider-config=/etc/kubernetes/enc/enc.yaml`，即可让 `apiserver` 在**写入 `etcd` 前自动加密、读取时自动解密**（对业务应用完全透明）：

```yaml
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
- resources:
  - secrets
  # 生产还可按需加入 configmaps 或敏感 CRD
  providers:
  - aescbc:
      keys:
      - name: key1
        secret: <32字节随机密钥的 base64 编码>   # 生成：head -c 32 /dev/urandom | base64
  - identity: {}                                 # 兜底读取存量未加密数据，必须放在最后！
```

**四个核心运行机制**：

1. **`providers` 顺序决定读写语义**：永远使用**列表第一项**加密新写入的数据；读取时按列表顺序逐个尝试解密。因此 `aescbc` 加密写入，`identity` 兜底解密存量明文。
2. **只加密新写入的数据**：启用后存量旧 Secret 仍为明文，必须执行一次全量重写触发加密：
   `kubectl get secrets --all-namespaces -o json | kubectl replace -f -`
3. **验证密文落盘（实验 14 Lab 1 实测）**：由于 `kubeadm` 宿主机通常未安装 `etcdctl`，可进入 `etcd` 静态 Pod 容器内直查：

```bash
kubectl -n kube-system exec etcd-node1 -- etcdctl \
  --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  get /registry/secrets/default/my-secret
# 若输出以 k8s:enc:aescbc:v1:key1: 开头，证明已密文落盘！
# 而执行 kubectl get secret my-secret -o yaml 仍正常返回明文（base64）
```

### 14.3.3 生产级标准：KMS v2 信封加密（Envelope Encryption，GA）

本地 `aescbc` 方案虽适合教学与小集群，但存在明显生产短板：**密钥明文躺在控制面磁盘文件里**，且轮换密钥操作繁琐、极易出错。因此 Kubernetes 生产环境强烈推荐 **KMS v2 信封加密（`apiVersion: v2`，v1.29+ GA，v1.38 标准）**——对接外部硬件安全模块/密钥管理服务（AWS KMS、GCP Cloud KMS、Azure Key Vault、HashiCorp Vault）：

```mermaid
sequenceDiagram
    participant API as kube-apiserver\n（内存缓存 DEK）
    participant Plugin as KMS v2 插件\n（本地 Unix Socket gRPC）
    participant KMS as 外部 KMS / HSM\n（托管主密钥 KEK）
    participant ETCD as etcd 存储

    Note over API,ETCD: 写入加密流程（信封加密）
    API->>API: 1. 本地生成随机 DEK（数据加密密钥）\n用 DEK 加密 Secret 数据
    API->>Plugin: 2. 仅发送 DEK 请求加密
    Plugin->>KMS: 3. 调用 KMS 用 KEK（主密钥）加密 DEK
    KMS-->>Plugin: 返回密文 DEK + key_id
    Plugin-->>API: 返回加密后的 DEK
    API->>ETCD: 4. 落盘：[密文数据 + 密文 DEK + key_id]\n（KEK 永不离开 KMS！）

    Note over API,ETCD: 读取解密流程（高并发缓存优化）
    API->>ETCD: 读取密文对象
    API->>API: 查本地内存缓存是否命中该密文 DEK？
    alt 未命中缓存
        API->>Plugin: 请求用 KMS 解密 DEK
        Plugin->>KMS: 调 KMS 解密（按 key_id 精准定位版本）
        KMS-->>API: 返回明文 DEK 并缓存
    end
    API->>API: 用 DEK 在内存瞬时解密 Secret 返回客户端
```

> 读图要点：**DEK（数据加密密钥）在本地加密大体积数据，KEK（密钥加密密钥）在云端 HSM 里只负责加密那把小小的 DEK**。这样既保证主密钥 KEK 永不出硬件边界、支持无感零停机密钥轮换（依靠 `key_id`），又避免了每次读写 Secret 都调外部 KMS API 造成控制面延迟飙升。

```yaml
# KMS v2 EncryptionConfiguration 生产配置示例
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
- resources:
  - secrets
  providers:
  - kms:
      apiVersion: v2                             # 务必使用 v2（旧版 v1 已弃用移除）
      name: corp-vault-kms
      endpoint: unix:///var/run/kmsplugin/socket.sock
      timeout: 3s
  - identity: {}
```

**加密 Provider 选型对比**：

| Provider | 安全性 | 性能 | 密钥轮换复杂度 | 适用场景 |
|:---|:---|:---:|:---|:---|
| `identity` | 无（明文落盘） | 最高 | — | 仅作存量兜底放在 `providers` 最末尾 |
| `aescbc` | 中（密钥在本地文件） | 高 | 高（手动改文件 + 全量重写） | 教学实验（实验 14 Lab 1）、隔离内网小集群 |
| `secretbox` | 中（XSalsa20-Poly1305） | 极高 | 高（同样是本地静态密钥） | 比 `aescbc` 更现代的本地静态加密算法 |
| **`kms` v2（GA）** | **最高（KEK 托管 HSM）** | 高（DEK 复用与缓存） | **极低（`key_id` 无损轮换）** | **所有公有云与合规企业生产集群首选** |

#### 静态加密密钥零停机轮换四步法（`aescbc`）

如果仍使用本地 `aescbc` 密钥，务必严格按以下四步轮换，**切忌直接替换原有密钥行**：

1. **追加新密钥并置顶**：在 `keys` 列表首位插入 `key2`，**保留原 `key1` 在第二位**（`key2` 加密新写，`key1` 仍可解旧读）。
2. **重启控制面加载**：多控制面集群逐台同步 `/etc/kubernetes/enc/enc.yaml` 并确认所有 `kube-apiserver` 已重载新配置。
3. **全量重写触发重新加密**：执行 `kubectl get secrets --all-namespaces -o json | kubectl replace -f -`（所有 Secret 都会自动用 `key2` 重写落盘）。
4. **验证无旧前缀后下线旧密钥**：通过 `etcdctl` 确认已无 `k8s:enc:aescbc:v1:key1:` 存量对象，再安全移除 `key1`。

---

## 14.4 kubelet 安全：`10250` 端口防裸奔

工作节点上的 `kubelet` 暴露 `10250/TCP` HTTPS API——`kube-apiserver` 通过它拉取容器日志、执行 `kubectl exec`、采集监控指标。如果配置失误，攻击者能直连节点 `10250` 端口接管整台机器的所有容器！

`kubeadm` 默认写入 `/var/lib/kubelet/config.yaml` 的安全基线如下：

```yaml
authentication:
  anonymous:
    enabled: false      # 严禁匿名访问！默认拒绝一切未携带凭据的请求
  webhook:
    enabled: true       # 通过 TokenReview 把令牌交给 apiserver 统一验真
authorization:
  mode: Webhook         # 通过 SubjectAccessReview 委托 apiserver 执行 RBAC 校验
readOnlyPort: 0         # 关闭不安全的只读 10255 端口（防未认证信息泄露）
```

> **核心认知**：**`kubelet` 自己不存用户表也不维护独立权限表**——它通过 Webhook 把认证与授权 100% 委托给 `kube-apiserver`，与集群共用同一套 RBAC 体系。**严禁在任何生产节点将 `anonymous.enabled` 改为 `true` 或将 `authorization.mode` 改为 `AlwaysAllow`！**

---

## 14.5 API Server 审计日志：四阶段与合规策略设计 ⭐

### 14.5.1 审计（Audit）与事件（Events）的本质区别

- **Events（第 19 章）**：描述“Pod 调度失败/探针挂了”等对象状态变化，默认仅保留 **1 小时**，供日常排障用。
- **Audit Logs（审计日志）**：按时间顺序不可篡改地记录**每一条访问 `kube-apiserver` 的 API 请求**（谁、源 IP、何时、操作了什么资源、返回码多少），供安全合规（等保/SOC2/PCI-DSS）、取证溯源与入侵检测使用。

### 14.5.2 四个审计阶段（Stage）与四个记录级别（Level）

一条请求进入 `kube-apiserver` 会依次经历 **4 个审计阶段（Stage）**；而审计策略决定为每个请求记录到哪一个**详细级别（Level）**：

```mermaid
flowchart LR
    s1["阶段 1：RequestReceived\n刚收到请求尚未处理\n（常被 omitStages 跳过）"] --> s2["阶段 2：ResponseStarted\n响应头已发出、正文流式发送\n（仅 Watch/Logs/Exec 等长连接）"]
    s2 --> s3["阶段 3：ResponseComplete\n响应全部发送完毕\n（包含最终 HTTP 状态码）"]
    s1 -. "发生内部 panic 崩溃" .-> s4["阶段 4：Panic\n记录严重异常现场"]

    subgraph LVL["四个审计级别（Level，成本由低到高）"]
        l0["None（不记录）"] --> l1["Metadata（元数据·推荐基线）"] --> l2["Request（+请求体）"] --> l3["RequestResponse（+响应体·最贵）"]
    end

    style s1 fill:#F5F5F5,stroke:#666666
    style s2 fill:#FFF3E0,stroke:#E08A3C
    style s3 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style s4 fill:#FDECEA,stroke:#D94F4F
    style LVL fill:#E8F4FD,stroke:#4A90D9
```

> 读图要点：**生产黄金优化技巧**：在 `audit-policy.yaml` 顶层加上 **`omitStages: ["RequestReceived"]`**，只等请求处理完毕的 `ResponseComplete`（与异常 `Panic`）再写一条完整记录，**可直接砍掉近 50% 的冗余审计日志量，而关键取证信息（谁/何时/状态码）零丢失！**

### 14.5.3 生产合规 `audit-policy.yaml` 策略示例

规则按**从上到下、首次命中即生效**（First-Match）执行——因此高优降噪与敏感规则要放上面，兜底放最下面：

```yaml
apiVersion: audit.k8s.io/v1
kind: Policy
omitStages:
  - "RequestReceived"                   # 砍半日志量：跳过中间态，仅保留完成态与 Panic
rules:
  # 1. 降噪：丢弃高频无安全价值的健康检查与只读 watch/system 心跳
  - level: None
    nonResourceURLs: ["/healthz*", "/readyz*", "/livez*", "/version", "/metrics"]
  - level: None
    users: ["system:kube-proxy"]
    verbs: ["watch"]
  - level: None
    userGroups: ["system:nodes"]
    verbs: ["get", "list", "watch"]

  # 2. 【极关键】Secret 与 ConfigMap 仅记 Metadata！绝不记录 Request/Response 体（防日志泄漏密码！）
  - level: Metadata
    resources:
    - group: ""
      resources: ["secrets", "configmaps"]

  # 3. 高危入侵监控：谁进容器执行命令、端口转发、挂载特权资源
  - level: Request
    resources:
    - group: ""
      resources: ["pods/exec", "pods/attach", "pods/portforward"]

  # 4. 权限变更全量取证：记录 RBAC / 准入策略修改的完整请求与响应体
  - level: RequestResponse
    verbs: ["create", "update", "patch", "delete"]
    resources:
    - group: "rbac.authorization.k8s.io"
      resources: ["roles", "clusterroles", "rolebindings", "clusterrolebindings"]
    - group: "admissionregistration.k8s.io"
      resources: ["validatingadmissionpolicies", "validatingwebhookconfigurations"]

  # 5. 兜底基线：其他所有认证请求统一记录元数据
  - level: Metadata
```

在 `kube-apiserver` 静态 Pod 清单中启用审计（改后静态 Pod 自动重启生效，务必同时配日志轮转防打爆磁盘）：

```text
--audit-policy-file=/etc/kubernetes/audit-policy.yaml
--audit-log-path=/var/log/kubernetes/audit/audit.log
--audit-log-maxage=30          # 日志保留 30 天
--audit-log-maxbackup=10       # 最多保留 10 个归档文件
--audit-log-maxsize=100        # 单个文件上限 100 MB
```

!!! warning "生产避坑：审计日志绝对不要对 `secrets` 开 `Request` / `RequestResponse`！"
    新手常犯的灾难性错误是为了“查得细”把 `secrets` 设为 `RequestResponse`——结果所有明文密码和证书私钥都被原封不动打进 `/var/log/kubernetes/audit/audit.log` 并同步进了 ELK/Loki 日志平台，彻底击穿了 etcd 静态加密的防线！**`secrets` 永远最高只记到 `Metadata` 级别**（知道谁在何时读了哪个 Secret 即可）。

---

## 14.6 CIS Kubernetes Benchmark 生产加固核查清单与纵深防御

### 14.6.1 四层纵深防御全景（串联第 9–14 章）

```mermaid
flowchart TB
    L1["第 1 层 · 网络隔离（第 9–10 章）\nNetworkPolicy 默认拒绝 + 白名单 + TLS"] --> L2["第 2 层 · 身份与权限（第 12 章）\nOIDC SSO + Bound SA Token + 最小权限 RBAC"]
    L2 --> L3["第 3 层 · 准入与容器加固（第 13 章）\nPSA v1.38 + CEL 策略 + 非 root/只读/seccomp"]
    L3 --> L4["第 4 层 · 基础设施与审计（本章）\nmTLS 轮换 + KMS v2 静态加密 + kubelet Webhook + Audit 日志"]

    style L1 fill:#E8F4FD,stroke:#4A90D9
    style L2 fill:#E8F4FD,stroke:#4A90D9
    style L3 fill:#FFF3E0,stroke:#E08A3C
    style L4 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

### 14.6.2 CIS Kubernetes Benchmark 核心核查清单

**CIS（Center for Internet Security）Kubernetes Benchmark** 是业界公认的集群加固合规标准，运维团队通常使用开源扫描器 **`kube-bench`** 一键自动化核对数百项配置：

| 检查域 | 关键核查项（生产必须通过项） | 核查目标 |
|:---|:---|:---|
| **Control Plane 文件权限** | `/etc/kubernetes/manifests/*.yaml`、`admin.conf`、`scheduler.conf` 权限为 `600`（仅 root 可读写）；`/etc/kubernetes/pki/*.key` 为 `600` | 防止普通宿主机用户窃取核心凭据 |
| **`kube-apiserver`** | `--anonymous-auth=false`；`--authorization-mode=Node,RBAC`；禁用 `AlwaysAllow`；开启 `--encryption-provider-config`；开启审计日志与日志轮转 | 杜绝未认证入口、保障静态加密与留痕 |
| **`etcd`** | `--client-cert-auth=true`、`--peer-client-cert-auth=true`、`--auto-tls=false`、数据目录 `/var/lib/etcd` 权限 `700` 且属主 `etcd` | 强制双向 TLS，保护核心状态文件 |
| **`controller-manager` / `scheduler`** | `--bind-address=127.0.0.1`、`--use-service-account-credentials=true`、`--profiling=false` | 关闭不必要的外网监听与调试接口 |
| **Worker `kubelet`** | `anonymous.enabled: false`、`authorization.mode: Webhook`、`readOnlyPort: 0`、`protectKernelDefaults: true` | 防止 `10250`/`10255` 成为节点突破口 |
| **工作负载与策略** | 禁用默认 SA 自动挂 Token；敏感命名空间启用 PSA `baseline`/`restricted`（锁定 `v1.38`）及默认拒绝 `NetworkPolicy` | 收敛业务容器爆炸半径 |

### 14.6.3 收敛 `kube-apiserver` 访问面与 `NodeRestriction` 准入防线（CKS 域 1–2）

`kube-apiserver` 是整座集群的控制中枢，在 CIS Benchmark 与 CKS 考纲中，收紧其暴露面并保护节点边界是最核心的两条防线。

#### 1. `kube-apiserver` 三大必检加固参数

| 加固参数 | 安全作用与推荐值 | 生产避坑与 v1.38 演进说明 |
|:---|:---|:---|
| **`--anonymous-auth=false`** | 彻底关闭全局匿名认证：未携带合法凭据的请求不再落入 `system:anonymous` / `system:unauthenticated`，而是在认证门直接返回 **`401 Unauthorized`** | **kubeadm 探针陷阱（必看）**：默认 `kube-apiserver.yaml` 的 `livenessProbe`/`readinessProbe` 直接请求 `https://127.0.0.1:6443/livez` 且**不带客户端证书**，全局设 `--anonymous-auth=false` 会导致探针收 `401` 并引发反复重启！v1.34+/v1.38 生产推荐改用 **`AuthenticationConfiguration`**（KEP-4633 GA）仅对 `/livez`、`/readyz`、`/healthz` 放行匿名探测 |
| **`--authorization-mode=Node,RBAC`** | 强制启用节点隔离授权与 RBAC；**严禁包含 `AlwaysAllow`** | 多个模式按顺序求值；`Node` 授权器限制某台 Worker 的 `kubelet` 只能读取调度到**本节点**的 Pod 所关联的 Secret/ConfigMap/PV |
| **`--profiling=false`** | 关闭 Go pprof 性能分析接口（`/debug/pprof`），降低运行时堆栈/内存信息泄露与 DoS 风险 | 同步适用于 `kube-controller-manager` 与 `kube-scheduler`（`kube-bench` 必查高危项） |

**v1.38 生产最佳实践：`AuthenticationConfiguration` 细粒度收敛匿名路径（与 `--anonymous-auth` 互斥！）**

```yaml
# /etc/kubernetes/auth/auth-config.yaml（通过 --authentication-config 挂载）
apiVersion: apiserver.config.k8s.io/v1
kind: AuthenticationConfiguration
anonymous:
  enabled: true
  conditions:
  - path: /livez       # 仅放行存活/就绪探针端点；其他一切路径未认证一律返回 401！
  - path: /readyz
  - path: /healthz
```

> **关键约束**：一旦在 `AuthenticationConfiguration` 中声明了 `anonymous` 字段，就**必须删除** `kube-apiserver` 启动参数里的 `--anonymous-auth`，否则 API Server 会因配置冲突拒绝启动。

#### 2. `NodeRestriction` 准入插件：防止被攻陷 Worker 横向篡改

即使某台工作节点被黑客彻底取得 root 并偷走 `kubelet.conf` 证书，**`NodeRestriction`** 准入插件（通过 `--enable-admission-plugins=NodeRestriction` 启用，`kubeadm` 默认开启）也能死死锁住它的破坏半径：

| 防线组件 | 所在关卡 | 核心约束对象 | 典型拦截能力 |
|:---|:---:|:---|:---|
| **`Node` 授权器**（§12.4） | ② 授权（读/写边界） | **读范围隔离** | Worker `kubelet` 只能读取**调度到本节点** Pod 的 Secret、ConfigMap 与 PV，偷不到其他节点上的机密 |
| **`NodeRestriction` 准入插件** | ③ 准入（修改内容校验） | **写字段隔离** | ① 只能修改**自身** `Node` 对象，禁改其他节点；② **禁改/禁增 `node-restriction.kubernetes.io/*` 前缀标签**与控制面敏感标签；③ 只能增删改绑定到本节点的 `Pod` |

> **为什么敏感标签要加 `node-restriction.kubernetes.io/` 前缀？** 在生产调度中，若运维用普通自定义标签标识“高密 GPU 节点”或“核心支付节点”，被攻陷的 Worker `kubelet` 仍可能篡改自身标签诱骗敏感 Pod 调度过来；为调度标签加上 `node-restriction.kubernetes.io/` 前缀（如 `node-restriction.kubernetes.io/tier=payment`）后，`kubelet` 将彻底失去修改权，必须由集群管理员操作。

### 14.6.4 真实生产排障微案例

!!! failure "真实生产排障微案例：修改 `EncryptionConfiguration` 遗漏 `identity: {}` 导致 `kube-apiserver` 启动失败"
    **现象**：某工程师为存量集群上线 etcd 静态加密时，直接把新生成的 `enc.yaml`（只写了 `aescbc` 却**删掉了末尾的 `identity: {}`**）挂进 `kube-apiserver.yaml`。几秒后 `kubectl get nodes` 全部断连，控制面节点 `crictl logs` 疯狂输出：
    `error reading secrets: unable to transform key "/registry/secrets/kube-system/...": no matching key was found for the provided AES transformer`

    **根因**：存量 `etcd` 中的 Secret 仍是未加密的明文格式；删掉 `identity: {}` 兜底项后，`kube-apiserver` 强行尝试用 `aescbc` 去解密明文数据导致直接解析失败，进而引发核心控制器全线异常。更严重的是，**若后续误删了密钥文件，哪怕是已经加密过的 Secret 也永远无法解密！**

    **安全恢复与防坑铁律**：

    1. 在控制面宿主机立即编辑 `/etc/kubernetes/enc/enc.yaml`，**补回 `- identity: {}` 到 `providers` 列表最末尾**（切勿改动原有 `aescbc` 密钥值！）。
    2. 保存后静态 Pod 若未立即重载，用 `crictl ps` 找到并重建 `kube-apiserver` 容器（或临时移出/移回 manifest）。
    3. 恢复后再执行全量重写让存量 Secret 逐个平滑转为密文；**密钥轮换必须“先加新密钥放首位 → 全量重写 → 确认无旧前缀后再淘汰旧密钥”**。

#### 使用 `kube-bench` 完成 CIS 扫描与修复闭环

在生产集群与 CKS 考场中，通常以一次性 Kubernetes Job（推荐镜像 `docker.io/aquasec/kube-bench:v0.17.0`）或宿主机命令行运行开源工具 **`kube-bench`**，形成四步闭环：**① 扫描（`master`/`etcd`/`node`/`policies`）→ ② 解读结果与 `Remediations`（`[PASS]` 合规 / `[FAIL]` 高危待修 / `[WARN]` 人工复核 / `[INFO]` 提示）→ ③ 备份清单并精准修复（如 `--profiling=false`、文件权限 `600`/`700`、`kubelet` 安全项）→ ④ 复扫目标编号确认翻转为 `[PASS]`**：

```bash
# 在控制面节点运行 CIS 检查（常见输出标记：[PASS] 合规、[FAIL] 高危待修、[WARN] 人工复核）
kube-bench run --targets=master,etcd,policies

# 仅复扫指定已修复的检查项（验证从 [FAIL] 变为 [PASS]）
kube-bench run --targets=master --check 1.2.1,1.3.2,1.4.1
```

> **落地建议**：不要盲目追求一次性“100% 全绿 PASS”——部分 CIS 检查项（如极严格的文件属主、`protectKernelDefaults` 依赖宿主机 sysctl 或托管控制面不可见）可能与现有发行版冲突。正确做法是结合业务安全等级（等保三级 / SOC2）固化**团队豁免基线**，并在每次集群升级或节点扩容后纳入 CI/CD 定期巡检。

#### 常见集群安全与加密故障速查表

| 报错关键词 / 现象 | 高概率根因 | 第一时间定位与修复 |
|:---|:---|:---|
| `x509: certificate has expired or is not yet valid` | 组件证书或 `kubeconfig` 客户端证书已过 1 年有效期 | `kubeadm certs check-expiration`；逐台控制面 `renew all` 并更新 `~/.kube/config` |
| `x509: certificate signed by unknown authority` | 客户端信任了错误的 CA（如重装集群后复用旧 kubeconfig） | 核对 `~/.kube/config` 的 `certificate-authority-data` 与 `/etc/kubernetes/pki/ca.crt` |
| `x509: certificate is valid for ..., not ...` | 新增了 LB VIP / 域名，但 `apiserver.crt` 的 SAN 未包含 | `openssl x509 -noout -ext subjectAltName` 检查，补充 `certSANs` 后重签 |
| `unable to transform key "/registry/secrets/..."` | `EncryptionConfiguration` 删掉了 `identity: {}` 或丢失旧密钥 | 补回末尾 `- identity: {}`（切勿改现有密钥），用 `crictl` 重载 apiserver |
| `HTTP probe failed with statuscode: 401`（`kube-apiserver`） | 开了 `--anonymous-auth=false` 但健康探针未带凭据 | 改用 `AuthenticationConfiguration` 仅放行 `/livez`、`/readyz`、`/healthz`，或为探针配认证 |
| 审计日志暴涨打爆控制面根分区 | 未设 `omitStages`、`--audit-log-maxage/maxsize` 或误对高频资源开 `RequestResponse` | 补齐 `omitStages: ["RequestReceived"]` 与轮转参数，将高频只读设为 `None` |
| `Secret` 明文意外出现在日志或 Git 历史中 | 对 `secrets` 开了 `RequestResponse` 审计，或将明文 YAML 提交代码库 | 审计立即降级为 `Metadata`；**轮换全部泄露凭据**并接入 External Secrets/Vault |

!!! warning "Secret 管理三大反模式（生产严禁）"

    1. **把明文 Secret YAML 提交进 Git**：即使删掉最新提交，历史 commit 中依然留存（应结合 SOPS / Sealed Secrets / External Secrets Operator，见第 8 章）。
    2. **执行 `kubectl apply` 写入含密码的对象**：`kubectl.kubernetes.io/last-applied-configuration` 注解会额外保存一份明文副本。
    3. **在 `audit-policy.yaml` 中记录 `secrets` 请求体**：直接把密码同步进了集中式日志平台，彻底击穿静态加密防线。

---

## 14.7 实验演练指引

本章对应 [实验 14“集群安全加固、静态加密与审计日志”](../manual/14-cluster-security-hardening.md) Lab 1–4（原证书目录观察对应 [实验 12](../manual/12-authentication-and-authorization.md) Lab 1）：

- **证书目录观察（实验 12 Lab 1）**：登录控制面节点逐一对照 `/etc/kubernetes/pki/` 下的三大 CA 与叶子证书，建立实物感知
- **Lab 1（集群安全加固：证书续期与 etcd 静态加密，必做）**：
    1. 执行 `kubeadm certs check-expiration` 查看证书有效期并演示续期；
    2. 动手配置 `EncryptionConfiguration`（`aescbc` + `identity: {}`），修改 `kube-apiserver` 清单启用加密；
    3. **进入 `etcd` 容器内运行 `etcdctl get`**，亲眼见证 `k8s:enc:aescbc:v1:key1:` 密文前缀；
    4. 核对 `/var/lib/kubelet/config.yaml` 的 `anonymous.enabled: false` 与 Webhook 模式。
- **Lab 2（API Server 审计日志，推荐）**：配置 `audit-policy.yaml` 仅对 `secrets` 记录 `Metadata` 级别并验证 JSON 审计日志落盘与清理还原。
- **Lab 3（使用 `kube-bench` 执行 CIS Benchmark 扫描与组件加固，必做）**：以自包含 Job 运行 `kube-bench` 扫描 `master`/`etcd`/`node`/`policies`，解读 `[FAIL]`/`[WARN]`，实战修复 `--profiling=false`、控制面文件权限与 `kubelet` 配置后复扫验证变为 `[PASS]`。
- **Lab 4（收敛 API Server 暴露面与验证 `NodeRestriction` 准入加固，推荐）**：核查 `--authorization-mode=Node,RBAC` 与 `--enable-admission-plugins=NodeRestriction`，验证未认证请求被 `401` 拒绝（含 `AuthenticationConfiguration` 探针放行对比），并使用 `--as=system:node:node2` `--dry-run=server` 验证越权改标签被拦截。

> **教学建议**：实操 Lab 1、Lab 2、Lab 3 与 Lab 4 前务必先备份 `/etc/kubernetes/manifests/*.yaml` 到 `/tmp/`——修改静态 Pod 清单一旦写错缩进或探针受阻，`kubectl` 会瞬间失联，必须靠宿主机文件备份与 `crictl logs` 排障。

---

## 本章小结

- **证书信任链**：`/etc/kubernetes/pki/` 由主 CA、etcd CA、聚合代理 CA（默认 10 年）签发 1 年期叶子证书；`ca.key` 必须加密保管。`kubeadm certs check-expiration` 例行检查（< 90 天续期），`kubeadm certs renew all` 后务必同步刷新 `admin.conf` 等 kubeconfig 并重载控制面静态 Pod。
- **etcd 静态加密与 KMS v2**：base64 不是加密，`etcd` 默认明文存 Secret。教学用 `aescbc` + 末尾 `identity: {}` 兜底（验证看 `k8s:enc:aescbc:v1:key1:` 前缀）；**生产推荐 KMS v2 信封加密**（本地 DEK + 云端 HSM KEK），安全且支持零停机密钥轮换。
- **`kubelet` 安全与 `NodeRestriction`**：关闭匿名（`anonymous.enabled: false`）与只读端口（`readOnlyPort: 0`），认证授权全走 Webhook 委托 `kube-apiserver`；`Node` 授权器限制读边界，**`NodeRestriction` 准入插件**限制 Worker 只能改自身非敏感属性（锁死 `node-restriction.kubernetes.io/*`）。
- **API Server 收敛与审计日志**：启用 `--authorization-mode=Node,RBAC`、`--profiling=false`，收敛匿名访问（注意 `--anonymous-auth=false` 与 kubeadm 探针的 `401` 冲突，v1.34+ 推荐 `AuthenticationConfiguration`）；审计跳过 `RequestReceived` 且 **`secrets` 最高只记 `Metadata`**。
- **纵深防御与 CIS 闭环**：用 `kube-bench` 执行“扫描 → 解读 → 修复 → 复扫转 `[PASS]`”；将网络隔离（第 9–10 章）→ RBAC（第 12 章）→ 准入与容器加固（第 13 章）→ 加密、收敛与审计（本章）叠成完整的四层防御体系。

**衔接后续章节**：在 CKS 安全专家进阶篇中，后续第 15–17 章将依次展开 **OS / 内核加固 / 沙箱 / mTLS**、**软件供应链安全** 与 **运行时威胁检测与应急取证**；而集群升级、API 弃用迁移与 etcd 快照灾备则在第 18 章《集群运维、升级、API 弃用迁移与灾备》系统展开。

## 思考题

1. 为什么说“证书过期 = 集群瘫痪”？`apiserver` 证书过期和 `kubelet` 证书过期，影响面分别是什么？

    ??? success "查看参考答案"
        Kubernetes 组件之间全部采用双向 TLS（mTLS）通信，证书默认有效期为 1 年，过期后对端校验直接失败（`x509: certificate has expired`）并断开连接（§14.2.2）。`apiserver` 证书过期会导致 `kubectl` 和所有控制面/节点组件集体失联，整个集群瘫痪；`kubelet` 证书过期只影响该台节点与控制面之间的通信（如状态上报、`logs`、`exec`），且现代 `kubeadm` 集群默认已开启 `kubelet` 证书自动轮换。

2. 静态加密只对新写入的数据生效，存量旧 Secret 怎么办？`identity: {}` 放在最前面会怎样？

    ??? success "查看参考答案"
        必须在 `EncryptionConfiguration` 的 `providers` 列表**最末尾**保留 `- identity: {}` 作为兜底，用于正常读取存量未加密的明文 Secret；随后执行一次全量重写（`kubectl get secrets -A -o json | kubectl replace -f -`）即可把旧数据平滑转为密文（§14.3.2）。如果把 `identity: {}` 错放到了**最前面**，新写入的 Secret 将继续以明文落盘，静态加密彻底失效！

3. 拿到 `etcd` 备份文件能直接看到 Secret 密码吗？分别讨论“未配加密”“配了加密且密钥安全”“配了加密但密钥泄露”三种情况。

    ??? success "查看参考答案"
        ① **未配静态加密**：能直接看到全部明文密码（Secret 的 base64 只是格式编码，秒解码还原）；② **配了加密且密钥安全**：不能，备份文件里是带前缀（如 `k8s:enc:aescbc:v1:key1:` 或 `k8s:enc:kms:v2:...`）的密文，无密钥无法解开；③ **配了加密但密钥泄露**：同样可被解密。因此生产上密钥必须托管于外部 KMS/HSM，同时备份文件本身也必须按高度敏感数据加密异地存放（§14.3）。

4. `kubelet` 的 `anonymous.enabled` 改成 `true` 会有什么风险？Webhook 模式的意义是什么？

    ??? success "查看参考答案"
        `kubelet` 的 `10250` 端口暴露了执行命令（`exec`）、取日志（`logs`）、读指标等高危能力；如果开启匿名访问，任何网络可达的攻击者无需凭据即可直接控制节点上的所有容器，相当于节点彻底“裸奔”（§14.4）。Webhook 模式的意义是让 `kubelet` 把认证（`TokenReview`）与授权（`SubjectAccessReview`）全部委托给 `kube-apiserver`，确保节点与集群共用同一套统一身份和 RBAC 体系，避免权限割裂。

5. 在设计 `audit-policy.yaml` 时，为什么建议加 `omitStages: ["RequestReceived"]`？为什么 `secrets` 资源绝不能设为 `RequestResponse` 级别？

    ??? success "查看参考答案"
        加入 `omitStages: ["RequestReceived"]` 后，系统跳过请求刚到达时的中间态记录，仅在请求结束（`ResponseComplete`）或异常崩溃（`Panic`）时记录一条含最终状态码的完整日志，可将审计日志体量直接减少近 50% 而不丢失取证关键信息。而 **`secrets` 绝不能设为 `Request` 或 `RequestResponse`**，因为那样会把 Secret 的明文/base64 密码原样写入审计日志文件及下游日志平台，导致二次泄露，彻底破坏静态加密的价值——`secrets` 最高只记 `Metadata` 级别（§14.5.2、§14.5.3）。

6. 证书续期（`kubeadm certs renew all`）后为什么 `kubeconfig`（如 `admin.conf`）可能需要重新生成？

    ??? success "查看参考答案"
        `kubeadm certs renew all` 会顺延 `/etc/kubernetes/pki/` 下的服务端/客户端证书以及控制面 kubeconfig 文件，但**不会自动更新用户已拷贝到 `~/.kube/config` 中的旧客户端证书副本**；在某些版本或特定文件缺失/过期场景下，还需执行 `kubeadm init phase kubeconfig admin` 重新生成并覆盖 `$HOME/.kube/config`，否则 `kubectl` 仍会拿着旧证书报过期错误（§14.2.3）。

7. 生产环境下，**KMS v2 信封加密**相比本地静态 `aescbc` 有哪些核心优势？DEK 和 KEK 各自扮演什么角色？

    ??? success "查看参考答案"
        核心优势：① 主密钥不落在控制面节点本地磁盘上，攻破节点文件也拿不到根密钥；② 支持依靠 `key_id` 实现零停机无缝轮换密钥；③ 结合内存缓存兼顾高安全与低延迟（§14.3.3）。角色分工：**DEK（数据加密密钥）** 由 `kube-apiserver` 本地生成并缓存，负责真正加密 Secret 数据本体；**KEK（密钥加密密钥）** 永久驻留在外部 KMS/HSM 中永不出境，仅负责加密保护那把小小的 DEK。

8. 已经有 `--authorization-mode=Node,RBAC` 了，为什么控制面还必须启用 `NodeRestriction` 准入插件？

    ??? success "查看参考答案"
        `Node` 授权器主要解决**读/访问范围隔离**（限制某台 `kubelet` 只能读取调度到本节点的 Pod 关联的 Secret/ConfigMap/PV），而 **`NodeRestriction` 准入插件**解决**写字段与标签边界**——阻止被攻陷的 Worker `kubelet` 修改其他节点对象、修改或伪造 `node-restriction.kubernetes.io/*` 等敏感标签以及操作非本节点的 Pod，两者共同组成节点防横向移动的双保险（§14.6.3）。

9. 为什么在 `kubeadm` 默认集群中直接给 `kube-apiserver` 添加 `--anonymous-auth=false` 可能导致控制面反复重启？v1.34+/v1.38 推荐怎么优雅解决？

    ??? success "查看参考答案"
        因为 `kubeadm` 默认生成的 `livenessProbe` / `readinessProbe` / `startupProbe` 通过无证书的 HTTPS 请求探测 `127.0.0.1:6443/livez`（或 `/readyz`），全局关闭匿名认证后这些探针会收到 `401 Unauthorized` 并被 `kubelet` 判定为失败进而重启容器（§14.6.3）。v1.34+/v1.38 推荐改用 `StructuredAuthenticationConfiguration`（`apiVersion: apiserver.config.k8s.io/v1`、`kind: AuthenticationConfiguration`），通过 `anonymous.conditions` **仅对 `/livez`、`/readyz`、`/healthz` 放行匿名探测**，同时移除 `--anonymous-auth` CLI 参数（二者互斥），其余一切 API 端点未认证一律返回 `401`。

!!! tip "CKA / CKS 考点标注（集群加固、加密、审计与 CIS 合规）"

    - **必考命令**：`kubeadm certs check-expiration`、`kubeadm certs renew all`、`kubeadm init phase kubeconfig admin`、`kube-bench run`、`etcdctl snapshot save / restore`（第 18 章深化）、`crictl ps / logs`（apiserver 挂掉时绕过 kubectl 排障）
    - **必考机制**：三大 CA 信任链与过期影响、`EncryptionConfiguration`（`aescbc` / `kms` v2 / `identity: {}` 兜底）、`kubelet` 安全基线（禁匿名 + Webhook）、审计日志四阶段与四级别、`NodeRestriction` 与 `kube-apiserver` 参数收敛（`--anonymous-auth=false` / `AuthenticationConfiguration`、`--authorization-mode=Node,RBAC`、`--profiling=false`）
    - **高频场景题**：控制面证书即将过期执行全量续期、为集群启用 `etcd` 静态加密并进容器用 `etcdctl` 验证密文前缀、使用 `kube-bench` 扫描并修复 `[FAIL]` 项后复扫转 `[PASS]`、检查与加固 `kube-apiserver`/`kubelet` 配置
    - **排障联动（域 5）**：`x509: certificate has expired`（证书过期）、`x509: certificate signed by unknown authority`（CA 不匹配）、`unable to transform key`（静态加密漏 `identity: {}` 或密钥丢失）、`HTTP probe failed with statuscode: 401`（全局禁匿名误伤探针）
