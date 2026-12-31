# 第 18 章 综合实战：应用发布全流程

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Envoy Gateway v1.10</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2h + 综合实战 3h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch16-troubleshooting-and-reliability/">第 16 章</a> · <a href="../ch17-helm-and-kustomize/">第 17 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/11-wordpress-app/">实验 11 WordPress 综合演练</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">CKA 考核域</span><span class="k8s-meta-value">综合运用（覆盖域 1–5 全链路）</span></div>
</div>

> 本章是**全书核心机制的“总装车间”**——用一个真实的生产风格应用（WordPress 博客站点）把第 4–17 章的机制串联成完整闭环：需求拆解 → 架构设计 → 逐层落地 → 三层验证 → 上线检查 → 规范清理，并在最后深入剖析 **CRD 与 Operator 调和循环**，补齐“Kubernetes 平台扩展与自运维”的最后一块拼图。配合社区 `ingress-nginx` 于 **2026 年 3 月归档退役（EOL）**，本章外网入口已全面升级为 **Gateway API（Envoy Gateway v1.10）**。

## 学习目标

学完本章，你应该能够：

1. 从业务需求出发设计生产风格 Web 应用的集群架构，贯彻“**数据与应用分离**”原则
2. 独立逐层落地完整资源链：**Secret / PVC / StatefulSet（数据层）→ Deployment / 探针 / preStop（应用层）→ Service / Gateway API（访问层）→ HPA（扩展层）→ PDB / ResourceQuota / NetworkPolicy（保护与隔离层）**
3. 准确解释多副本共享存储（`local-path` RWO vs NFS / 云盘 RWX）的物理边界与生产选型
4. 执行“通不通、丢不丢、够不够”三层验证体系，并按“先入口、再应用、后数据”的规范顺序清理
5. 对照**生产上线前 Checklist** 逐项评估应用是否达到生产就绪标准
6. 深入理解 **CRD + Operator 的控制循环（Informer → WorkQueue → Reconcile）**，清晰区分 Helm 与 Operator 的职责边界

---

## 18.1 从需求到全链路架构设计

### 18.1.1 需求拆解

> 业务需求：上线一个 WordPress 内容站点——外部用户通过 HTTPS 域名访问，可发布文章与上传图片，数据库与附件绝对不能丢，流量高峰能自动扩容，同时禁止前端越权直接扫描内网其他服务。

将其拆解为六个技术子问题，逐一映射至全书机制：

| 子问题 | 生产技术决策 | 机制来源 |
|:---|:---|:---|
| **数据库怎么跑？** | MySQL `StatefulSet` + 独立 `volumeClaimTemplates` PVC + Headless Service | 第 5 章、第 10 章 |
| **密码怎么管？** | `Secret` 注入环境变量（YAML 零明文，生产建议开启静态加密） | 第 8 章、第 13 章 |
| **前端应用怎么跑？** | WordPress `Deployment` 多副本 + 三类探针 + `preStop` + `resources` | 第 4 章、第 5 章 |
| **外部流量怎么进？** | **Gateway API（Envoy Gateway：`Gateway` + `HTTPRoute`）** + `ClusterIP` Service | 第 9 章 |
| **高峰与维护怎么扛？** | `HPA` 自动水平扩缩 + `PDB` 防止 `drain` 时全部中断 + `ResourceQuota` | 第 6 章、第 7 章 |
| **横向攻击怎么防？** | `NetworkPolicy` 微隔离（MySQL 仅放行 WordPress 3306，Egress 放行 DNS） | 第 9 章 |

### 18.1.2 全链路架构图：数据、应用、入口与安全隔离

```mermaid
flowchart TB
    USER[/"外部用户\nhttps://wp.example.com"/]

    subgraph ENTRY["① 入口治理层（Gateway API · Envoy Gateway v1.10）"]
        GC["GatewayClass: eg"]
        GW["Gateway: wp-gateway\n监听 80 / 443（TLS Secret）"]
        RT["HTTPRoute: wp-route\nHost: wp.example.com → wordpress-svc:80"]
        GC -. "实例化" .-> GW
        RT -- "parentRefs 绑定" --> GW
    end

    subgraph NS["命名空间：wp（受 ResourceQuota / LimitRange 约束）"]
        WSVC["Service: wordpress-svc\n（ClusterIP · 稳定虚拟 IP）"]

        subgraph APP["② 应用与保护层"]
            WP["Deployment: wordpress\n（多副本 · readiness / liveness / preStop）"]
            HPA["HPA\nCPU 目标 60%（min 2 / max 6）"]
            PDB["PDB\nminAvailable: 1"]
            WPV[("PVC: wordpress-pvc\n上传文件 / 主题")]
            HPA -. "自动扩缩" .-> WP
            PDB -. "保护驱逐" .-> WP
            WP --> WPV
        end

        NP["NetworkPolicy: mysql-allow-wp\n仅允许 app=wordpress 访问 TCP 3306"]

        subgraph DATA["③ 数据层（有状态独立隔离）"]
            MSVC["Headless Service: mysql\n（clusterIP: None）"]
            MY["StatefulSet: mysql\n（稳定标识 mysql-0）"]
            MYV[("PVC: data-mysql-0\nvolumeClaimTemplates")]
            SEC[("Secret: mysql-pass\n数据库凭据（零明文）")]
            MSVC --> MY
            MY --> MYV
            MY -. "envFrom / secretKeyRef" .-> SEC
        end

        WSVC --> WP
        WP -->|"mysql.wp.svc:3306"| NP
        NP --> MSVC
    end

    USER --> GW
    GW --> RT
    RT --> WSVC

    style USER fill:#FFFBEB,stroke:#D97706
    style ENTRY fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style NS fill:#F8FAFC,stroke:#64748B,stroke-width:1.5px
    style APP fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style DATA fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
    style NP fill:#FDECEA,stroke:#DC2626,stroke-width:1.5px
    style SEC fill:#FEE2E2,stroke:#DC2626
    style WPV fill:#E2E8F0,stroke:#475569
    style MYV fill:#E2E8F0,stroke:#475569
```

> 读图要点：**一条受控入口、两条清晰边界、一道内网防火墙**。外部 HTTPS 流量先经过 **Gateway API（Envoy Gateway）** 完成 TLS 终止与域名匹配，再转发至 `wordpress-svc` 均衡到多个无状态前端副本；前端仅通过 `NetworkPolicy` 放行的 `3306` 端口访问 `mysql` Headless Service 背后的 `mysql-0` 有状态实例。

!!! abstract "核心架构原则：能无状态就无状态，必须有状态就给它最稳妥的家"

    - **前端**（WordPress）删了重建不影响业务连续性 → 用 `Deployment`，可自由滚动更新与弹性扩缩。
    - **数据库**（MySQL）数据必须持久、网络身份必须稳定 → 用 `StatefulSet` + 独立 PVC + `Secret` 凭据。
    - **分离的收益**：前端放心高频迭代与扩缩容，核心数据层保持稳固与最小变更面。

---

## 18.2 逐层落地（生产级清单走查）

以下清单把全书机制逐层落盘为清晰可读的 YAML 片段（完整操作步骤见 [实验 11](../manual/11-wordpress-app.md)）。

### 18.2.1 数据层：Secret + Headless Service + MySQL StatefulSet

```yaml
# 1. Headless Service：配合 StatefulSet 提供稳定 DNS（mysql-0.mysql.wp.svc）
apiVersion: v1
kind: Service
metadata:
  name: mysql
  namespace: wp
spec:
  clusterIP: None
  selector:
    app: mysql
  ports:
  - name: mysql
    port: 3306
    targetPort: 3306
---
# 2. MySQL StatefulSet：稳定标识 mysql-0 + 自动绑定独立 PVC
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: mysql
  namespace: wp
spec:
  serviceName: mysql
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      containers:
      - name: mysql
        image: mysql:8.4
        ports:
        - containerPort: 3306
        env:
        - name: MYSQL_ROOT_PASSWORD
          valueFrom:
            secretKeyRef:
              name: mysql-pass          # 提前用 kubectl create secret generic 创建
              key: password
        - name: MYSQL_DATABASE
          value: wordpress
        volumeMounts:
        - name: data
          mountPath: /var/lib/mysql
        resources:
          requests:
            cpu: 250m
            memory: 512Mi
          limits:
            memory: 1Gi
  volumeClaimTemplates:
  - metadata:
      name: data
    spec:
      accessModes: ["ReadWriteOnce"]
      resources:
        requests:
          storage: 10Gi
```

!!! warning "为什么数据库必须用 StatefulSet（而非 Deployment）？"
    即使当前只有 1 个副本，也必须使用 `StatefulSet`：① Pod 名称固定为 **`mysql-0`**（重建后身份不变）；② `volumeClaimTemplates` 自动为 `mysql-0` 创建独立 PVC（`data-mysql-0`），确保数据与实例严格绑定；③ 未来扩展主从时天然按序启停。教学实验 11 中若为简化 YAML 使用 Deployment，**生产与面试的标准答案始终是：有状态数据库必须用 StatefulSet（或直接用托管 RDS / 数据库 Operator）**。

### 18.2.2 应用层：WordPress Deployment（含探针与优雅终止）

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: wordpress
  namespace: wp
spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0               # 零中断发布：先起新副本就绪后再停旧副本
      maxSurge: 1
  selector:
    matchLabels:
      app: wordpress
  template:
    metadata:
      labels:
        app: wordpress
    spec:
      terminationGracePeriodSeconds: 30
      containers:
      - name: wordpress
        image: wordpress:6.7-apache   # 固定镜像 Tag，禁用 :latest
        ports:
        - containerPort: 80
        env:
        - name: WORDPRESS_DB_HOST
          value: mysql.wp.svc         # 使用 Service DNS 名解耦 Pod IP
        - name: WORDPRESS_DB_USER
          value: root
        - name: WORDPRESS_DB_PASSWORD
          valueFrom:
            secretKeyRef:
              name: mysql-pass
              key: password
        resources:
          requests:
            cpu: 100m
            memory: 256Mi
          limits:
            cpu: 500m
            memory: 512Mi
        readinessProbe:               # 就绪才接入 Service 流量（滚动更新生命线）
          httpGet:
            path: /wp-login.php
            port: 80
          initialDelaySeconds: 10
          periodSeconds: 5
        livenessProbe:                # 僵死自动重启（注意：不要指向强依赖 DB 的慢接口）
          tcpSocket:
            port: 80
          initialDelaySeconds: 30
          periodSeconds: 15
        lifecycle:
          preStop:                    # 优雅排空：给 kube-proxy / Envoy 摘流留出窗口
            exec:
              command: ["sh", "-c", "sleep 5"]
        volumeMounts:
        - name: wp-content
          mountPath: /var/www/html/wp-content
      volumes:
      - name: wp-content
        persistentVolumeClaim:
          claimName: wordpress-pvc
---
apiVersion: v1
kind: Service
metadata:
  name: wordpress-svc
  namespace: wp
spec:
  selector:
    app: wordpress
  ports:
  - port: 80
    targetPort: 80
```

### 18.2.3 访问层：Gateway API（Envoy Gateway v1.10）

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: wp-gateway
  namespace: wp
spec:
  gatewayClassName: eg                # Envoy Gateway 创建的 GatewayClass
  listeners:
  - name: http
    protocol: HTTP
    port: 80
  - name: https
    protocol: HTTPS
    port: 443
    hostname: "wp.example.com"
    tls:
      mode: Terminate
      certificateRefs:
      - kind: Secret
        name: wp-tls                  # 由 cert-manager 自动签发或手动创建
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: wp-route
  namespace: wp
spec:
  parentRefs:
  - name: wp-gateway
  hostnames:
  - "wp.example.com"
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /
    backendRefs:
    - name: wordpress-svc
      port: 80
```

!!! info "关于传统 Ingress 与 `ingress-nginx` 退役说明"
    社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日正式归档退役（EOL）**，不再发布安全补丁。本课程 v3.0 全面主推 **Gateway API（Envoy Gateway）** 作为外网入口；若企业存量集群仍在使用 `networking.k8s.io/v1` Ingress，迁移四步法与 `ingress2gateway` 工具用法请回顾 [第 9 章 §9.4.5](ch09-services-load-balancing-networking.md)。

### 18.2.4 弹性、保护与安全隔离层：HPA + PDB + NetworkPolicy

```yaml
# 1. HPA：CPU 利用率超过 60% 自动在 2–6 副本间伸缩（注意：需安装 metrics-server 且 Pod 配了 requests）
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: wordpress-hpa
  namespace: wp
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: wordpress
  minReplicas: 2
  maxReplicas: 6
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 60
---
# 2. PDB：保护节点维护（drain）时至少保留 1 个可用 WordPress 副本
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: wordpress-pdb
  namespace: wp
spec:
  minAvailable: 1
  selector:
    matchLabels:
      app: wordpress
---
# 3. NetworkPolicy：数据库零信任入站白名单（仅放行同命名空间 app=wordpress 的 3306）
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: mysql-allow-wp
  namespace: wp
spec:
  podSelector:
    matchLabels:
      app: mysql
  policyTypes:
  - Ingress
  ingress:
  - from:
    - podSelector:
        matchLabels:
          app: wordpress
    ports:
    - protocol: TCP
      port: 3306
```

!!! warning "存储选型硬边界：`local-path` RWO 无法跨节点共享多副本！"
    在自建实验环境里，若 `wordpress-pvc` 使用节点本地存储 `local-path`（`ReadWriteOnce`），当 WordPress 扩容到多副本时，**所有副本会被迫调度到同一台节点**，一旦该节点宕机站点全挂！**生产多副本共享附件的正确解法**：① 使用支持 `ReadWriteMany`（RWX）的 **NFS / 云厂商 NAS / EFS / Filestore**；② 更云原生的方式是安装对象存储插件（如 S3 / OSS / GCS），让 WordPress Pod 彻底无状态，任意跨节点打散调度（配合 `topologySpreadConstraints`）。

---

## 18.3 验证体系与生产上线前 Checklist

### 18.3.1 三层验证框架（通不通、丢不丢、够不够）

1. **全链路连通验证（“通不通”）**

    ```bash
    # 检查 Gateway 与 HTTPRoute 状态（必须 Accepted: True / ResolvedRefs: True）
    kubectl get gateway,httproute -n wp
    kubectl describe httproute wp-route -n wp

    # 携带域名请求入口（WordPress 首次访问根路径返回 302 跳转安装页）
    curl -i -H "Host: wp.example.com" http://<GATEWAY_NODE_IP>:<HTTP_PORT>/wp-admin/install.php
    ```

    预期返回 HTTP 200 与 WordPress 安装页面，一次证明：**Gateway API 路由 ✓ → Service 转发 ✓ → Pod 就绪 ✓ → NetworkPolicy 放行 ✓ → MySQL 连通 ✓**。

2. **持久化验证（“丢不丢”）**

    ```bash
    # ① 向 PVC 挂载目录写入标识文件
    WP_POD=$(kubectl get pod -n wp -l app=wordpress -o jsonpath='{.items[0].metadata.name}')
    kubectl exec -n wp "$WP_POD" -- sh -c 'echo persistence-ok > /var/www/html/wp-content/persist.txt'

    # ② 强制删除全部 WordPress Pod，等待控制器重建
    kubectl delete pod -n wp -l app=wordpress
    kubectl wait --for=condition=Ready pod -n wp -l app=wordpress --timeout=120s

    # ③ 在新 Pod 中读取标识文件
    NEW_POD=$(kubectl get pod -n wp -l app=wordpress -o jsonpath='{.items[0].metadata.name}')
    kubectl exec -n wp "$NEW_POD" -- cat /var/www/html/wp-content/persist.txt
    ```

    返回 `persistence-ok` 证明数据落在持久卷上而非容器临时可写层。

3. **弹性与保护验证（“够不够”）**

    ```bash
    kubectl get hpa,pdb -n wp
    kubectl get endpointslice -n wp -l kubernetes.io/service-name=wordpress-svc
    ```

    确认 HPA `TARGETS` 正常显示 CPU 百分比（而非 `<unknown>`）、PDB `ALLOWED DISRUPTIONS` 大于等于 1、`EndpointSlice` 列出全部 Ready 后端。

### 18.3.2 生产上线前 Checklist

“能跑起来”与“敢接真实生产流量”之间隔着一份严谨的上线检查单。每次发布新业务到生产前，逐项打勾确认：

| 检查域 | 检查项 | 验证命令 / 标准 |
|:---|:---|:---|
| **高可用与发布** | 固定镜像 Tag（禁用 `:latest`），多副本且配置 `topologySpreadConstraints` | `kubectl get deploy -o yaml` 无 `:latest` |
| **高可用与发布** | 配置 `readinessProbe` + `livenessProbe` + `preStop` + `maxUnavailable: 0` | 滚动更新期间压测零 5xx 错误 |
| **高可用与发布** | 配置 `PodDisruptionBudget`（`minAvailable: 1` 或 `maxUnavailable: 1`） | `kubectl get pdb` 验证允许中断数 |
| **资源与弹性** | 所有容器设置合理的 `requests` 与内存 `limits`；命名空间有 `ResourceQuota` | `kubectl get hpa` 指标正常读出 |
| **存储与容灾** | 多副本共享卷使用 RWX（NFS/NAS）或对象存储；有状态数据用 `StatefulSet` | PV `reclaimPolicy` 为 `Retain`（防误删） |
| **存储与容灾** | 制定数据库定期备份与**实际恢复演练**计划（如 Velero + mysqldump CronJob） | 近 30 天内有成功恢复验证记录 |
| **安全与隔离** | 零明文密码（使用 `Secret` / External Secrets + KMS 静态加密） | Git 仓库扫描零敏感信息 |
| **安全与隔离** | 配置最小权限 `ServiceAccount` + `securityContext`（非 root、只读根文件系统） | 符合 PSA `restricted` 或 `baseline` |
| **安全与隔离** | 部署 `NetworkPolicy` 限制数据库仅允许应用 Pod 访问，并显式放行 DNS | 非授权测试 Pod 访问 3306 超时被拒 |
| **流量与可观测** | `Gateway` + `HTTPRoute` 配置 HTTPS TLS 证书自动续期（cert-manager） | `curl https://` 证书链完整有效 |
| **流量与可观测** | 接入指标（Prometheus）、结构化日志（Loki/ELK）与关键告警（5xx/OOM/证书到期） | 告警渠道实测能收到通知 |
| **交付与回滚** | 纳入 Helm v4 Chart / Kustomize + GitOps 管理，明确一键回滚方案 | 演练 `helm rollback` 或 `git revert` |

---

## 18.4 规范清理顺序（先入口、再应用、后数据）

清理整套应用时必须严格遵守“**先断流、再停伸缩、然后删应用、最后确认数据不需要了再删 PVC**”：

```bash
# ① 入口与伸缩层：先切断外部流量与自动扩缩（防止删除期间产生噪音事件）
kubectl delete httproute wp-route -n wp
kubectl delete gateway wp-gateway -n wp
kubectl delete hpa wordpress-hpa -n wp
kubectl delete pdb wordpress-pdb -n wp

# ② 应用与隔离层
kubectl delete deploy wordpress -n wp
kubectl delete svc wordpress-svc mysql -n wp
kubectl delete statefulset mysql -n wp
kubectl delete networkpolicy mysql-allow-wp -n wp

# ③ 数据层（高危！删除 PVC 在 Delete 回收策略下会物理销毁数据）
kubectl delete pvc wordpress-pvc data-mysql-0 -n wp

# ④ 凭据与命名空间
kubectl delete secret mysql-pass wp-tls -n wp
kubectl delete ns wp
```

!!! danger "防误删红线"
    `StatefulSet` 删除时**默认不会自动删除其创建的 PVC**（Kubernetes 特意设计的安全保护！）。确认彻底废弃数据后，才手动执行 `kubectl delete pvc` 或删除整个 Namespace；生产核心数据 PV 建议将回收策略设为 **`Retain`**。

---

## 18.5 深度走查：CRD 与 Operator 调和循环

前 18 章大部分时间我们在操作 Kubernetes **内置资源**（Pod、Deployment、Service、StatefulSet）。但在真实生产平台里，你一定会遇到 `Certificate`（cert-manager）、`Prometheus`（Prometheus Operator）、`MySQLCluster`、`Gateway`（Envoy Gateway）等**自定义资源**——它们的底层基石就是 **CRD + Operator**。

### 18.5.1 CRD：向 Kubernetes 注册“新名词”

**CRD（CustomResourceDefinition）** 允许你在不修改一行 Kubernetes 源码的前提下，把任意业务概念注册成 API Server 认识的一等公民对象，同样享受 RBAC 鉴权、Watch 机制、OpenAPI Schema 校验与 `kubectl` 原生操作：

```yaml
# 极简 CRD 示例：定义一个名为 Backup 的自定义资源
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: backups.db.example.com          # 规则：<plural>.<group>
spec:
  group: db.example.com
  names:
    kind: Backup                        # YAML 里的 kind
    plural: backups                     # URL 与 kubectl 复数名
    singular: backup
    shortNames: ["bk"]                  # 支持 kubectl get bk
  scope: Namespaced
  versions:
  - name: v1alpha1
    served: true
    storage: true
    schema:
      openAPIV3Schema:                  # API Server 端自动字段校验！
        type: object
        properties:
          spec:
            type: object
            required: ["targetService", "schedule"]
            properties:
              targetService: { type: string }
              schedule: { type: string }
              retentionDays: { type: integer, minimum: 1, maximum: 365 }
```

> **核心认知**：**CRD 本身只是“一张存进 etcd 的数据表结构”**。你 `kubectl apply` 创建了一个 `Backup` CR（Custom Resource）后，etcd 里确实存下了对象，但如果集群里没有运行监听它的控制器，什么事也不会发生！

### 18.5.2 Operator 调和循环（Reconciliation Loop）全景

**Operator = CRD（数据结构定义）+ 自定义控制器（领域运维大脑）**。它把资深 DBA / SRE 手工执行的“建主从、做故障转移、定期备份、签发续期证书、滚动升级”固化为一段永不疲倦的 Go/Python 控制循环程序：

```mermaid
flowchart TB
    USER["平台/业务人员\nkubectl apply Backup / Certificate CR"] --> API["kube-apiserver\nOpenAPI Schema 校验 → 存入 etcd"]

    subgraph OP["Operator 控制器 Pod（如 cert-manager / MySQL Operator）"]
        INF["① Informer / Reflector\nWatch API Server CR 与关联子资源变更"]
        EH["② Event Handler\n过滤 Add / Update / Delete 事件"]
        WQ["③ WorkQueue（限速去重队列）\n只存 namespace/name Key"]
        REC["④ Reconcile() 调和函数（必须幂等！）\n1. 读取当前 CR 的 spec（期望状态）\n2. 查询集群实际状态（Secret/StatefulSet/外部云 API）\n3. 计算差异并执行创建/更新/修复动作\n4. 更新 CR 的 status.conditions"]
        INF --> EH --> WQ --> REC
    end

    API -. "Watch 事件流" .-> INF
    REC -- "创建/更新子资源 & 回写 status" --> API
    REC -. "失败则指数退避重试\n（RequeueAfter）" .-> WQ

    style USER fill:#FFFBEB,stroke:#D97706
    style API fill:#EFF6FF,stroke:#326CE5,stroke-width:2px
    style OP fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style REC fill:#E0E7FF,stroke:#4F46E5,stroke-width:1.5px
```

**Reconcile（调和）函数的三大黄金法则**：

1. **面向状态（Level-triggered），而非面向事件（Edge-triggered）**：哪怕控制器重启漏掉了中间 10 次变更事件，只要重新读取“当前最新状态”并与 `spec` 对比，依然能收敛到正确结果。
2. **严格幂等（Idempotent）**：同一份 `Backup` CR 的 `Reconcile()` 被连续调用 1 次和 100 次，产生的最终状态必须完全一致，绝不会重复建出两个相同的 Secret 或 Job。
3. **快速失败与指数退避重试（Requeue）**：外部云 API 暂时超时？不要死循环阻塞，直接返回错误让 WorkQueue 按退避间隔自动重试，并将真实原因写入 `status.conditions`（方便用户 `kubectl describe` 排障）。

### 18.5.3 Operator 成熟度模型（Level 1–5）与 Helm 的分工

| 等级 | 名称 | 核心能力 | 典型示例 |
|:---:|:---|:---|:---|
| **Level 1** | 基础安装（Basic Install） | 自动化部署应用资源 | Helm 也能轻松胜任 |
| **Level 2** | 无缝升级（Seamless Upgrades） | 自动处理小版本与配置升级 | Helm + 简单 Hook |
| **Level 3** | 全生命周期（Full Lifecycle） | **应用级备份、故障恢复与主从切换** | MySQL / PostgreSQL Operator |
| **Level 4** | 深度洞察（Deep Insights） | 自动暴露指标、告警、日志与健康诊断 | Prometheus Operator |
| **Level 5** | 自动驾驶（Auto Pilot） | 根据负载自动扩缩、调优、自愈与异常修复 | 生产级云厂商托管 Operator |

!!! tip "一句话区分 Helm 与 Operator"
    **Helm 解决“怎么把应用装上去和升级版本”**（部署态，无常驻大脑）；**Operator 解决“装上去之后怎么 7×24 小时自我运维”**（运行态，有控制循环）。实际生产中常用 **Helm 安装 Operator 控制器本身**（例如用 Helm 装 Envoy Gateway 和 cert-manager），再通过声明 **CR 对象**（`Gateway` / `Certificate`）驱动它们自动工作！

**CKA 实操排查 CRD / Operator 常用命令**：

```bash
kubectl get crd                                    # 查看集群所有 CRD
kubectl get crd | grep gateway                     # 筛选 Gateway API 相关 CRD
kubectl explain httproute.spec.rules.backendRefs   # 查 CRD 字段结构（依赖 openAPIV3Schema）
kubectl api-resources --api-group=gateway.networking.k8s.io
kubectl logs -n envoy-gateway-system -l control-plane=envoy-gateway --tail=50
```

---

## 18.6 实验演练指引

本章配套 [实验 11 “综合演练：WordPress 应用发布”](../manual/11-wordpress-app.md)（6 个 Lab）：

- **Lab 1（必做）**：MySQL 数据库——Secret + PVC + Service 数据层落地（§18.2.1）
- **Lab 2（必做）**：发布 WordPress——Deployment + env + PVC + readinessProbe（§18.2.2）
- **Lab 3（必做）**：水平扩展——多副本 + HPA（§18.2.4）
- **Lab 4（必做）**：外网域名发布（Gateway API / Envoy Gateway，保留 Ingress 退役对照）+ 全链路验证（§18.2.3 / §18.3.1）
- **Lab 5（必做）**：数据持久化验证 + 按序清理（§18.3.1 / §18.4）
- **Lab 6（可选·进阶）**：WordPress 生产化补配——PDB + ResourceQuota + livenessProbe + preStop（§18.2.4 / §18.3.2）

> 毕业检验标准：**不看实验手册，独立从零完成整套 WordPress 发布并能解释每一行核心配置的作用**，同时用 `kubectl get crd` 与 `kubectl describe` 熟悉 Envoy Gateway 控制器如何调和 `Gateway`/`HTTPRoute`。

---

## 本章小结

- **架构总装**：贯彻“数据与应用分离”——**Gateway API（Envoy Gateway）→ Service → WordPress Deployment（HPA/PDB/探针/preStop）→ NetworkPolicy → MySQL StatefulSet（Headless Service + `volumeClaimTemplates` + Secret）**
- **存储边界**：`local-path`（RWO）无法跨节点共享多副本；生产多副本共享附件必须选用 RWX（NFS/NAS）或对象存储
- **三层验证与上线 Checklist**：通不通（全链路）、丢不丢（删全部 Pod 重读 PVC）、够不够（HPA/PDB/EndpointSlice），上线前逐项核对高可用、存储备份、安全隔离与可观测性
- **规范清理**：严格执行“先入口与 HPA → 再应用与隔离 → 确认后才删 PVC → 最后删 Secret 与 Namespace”
- **CRD 与 Operator**：CRD 注册资源 Schema（数据结构），Operator 以 `Informer → WorkQueue → Reconcile()` 幂等调和循环赋予集群应用级自运维能力

**衔接下一章**：第 19 章 **CKA 考试指南**——全面对齐 2026/2027 新版考纲（v1.37→v1.38），把全书知识与 Gateway API、Helm/Kustomize、CRD/Operator 排查考点转化为考场实战得分能力。

## 思考题

1. 为什么 WordPress 前端可以多副本部署，而 MySQL 必须使用 StatefulSet 且教学环境保持单副本？

    ??? success "查看参考答案"
        WordPress 前端逻辑无状态，可随时水平扩容、滚动更新和重建；而 MySQL 是有状态数据库，依赖**稳定网络标识**（`mysql-0`）与**独立绑定的持久化存储（`volumeClaimTemplates`）**，即使单副本也必须用 StatefulSet（而非随机名字的 Deployment）（§18.2.1）。教学环境使用 `local-path` 且无主从复制配置，多副本会导致写冲突与数据不一致，因此保持单副本；生产高可用应使用主从复制/MGR、托管数据库或数据库 Operator。

2. 在教学演练中扩容 WordPress 到多副本后，它们往往全部调度在同一台节点上——原因是什么？生产如何解决？

    ??? success "查看参考答案"
        因为 `local-path` 是节点本地存储，其访问模式为 **`ReadWriteOnce`（RWO，单节点挂载）**（§18.2.4）。所有 WordPress Pod 共享同一个 `wordpress-pvc`，必须调度到数据所在的同一台节点才能挂载该卷。生产解法有两种：① 改用支持 **`ReadWriteMany`（RWX）** 的共享存储（如 NFS / 云厂商 NAS / EFS）；② 将上传附件迁移至对象存储（S3 / OSS / GCS），让 WordPress Pod 彻底无状态并跨节点打散调度。

3. 验证“持久化”时，为什么要删除**全部** WordPress Pod 再读文件，而不是直接读正在运行的 Pod？

    ??? success "查看参考答案"
        读取正在运行的 Pod 只能证明文件当前存在，它可能仍位于容器临时可写层或内存中，无法证明数据真的落在了外部持久卷上（§18.3.1）。删除全部 Pod 强制触发控制器重建全新容器，新 Pod 挂载原 PVC 后仍能读出 `persistence-ok`，才能严格验证“Pod 可随时死亡重建，业务数据绝不丢失”。

4. 清理应用时，为什么要“先删 Gateway/HTTPRoute 与 HPA，再删 Deployment 与 Service，最后删 PVC”？

    ??? success "查看参考答案"
        先删 `HTTPRoute` / `Gateway` 可以立刻切断外部入口流量，避免后续删除后端时用户撞到 502/503 错误；先删 `HPA` 可以阻止自动扩缩器在销毁过程中继续发出扩缩噪声指令；再删工作负载与 Service 回收运行资源；最后**确认彻底不需要业务数据后**才手动删 PVC（在 `Delete` 回收策略下 PVC 删除等同物理销毁数据）（§18.4）。

5. 简述 **CRD** 与 **Operator** 的区别和协作方式，以及 Operator 的 `Reconcile()` 函数为什么必须满足幂等性？

    ??? success "查看参考答案"
        **CRD** 只是一份自定义资源的结构定义（Schema），注册到 API Server 后让你能用 `kubectl` 增删改查这类对象，但它本身不会执行任何操作；**Operator** 是监听这些 CR 并实施领域运维动作的自定义控制器（`Informer → WorkQueue → Reconcile()`）（§18.5.1–§18.5.2）。`Reconcile()` 必须**幂等**是因为控制器基于“面向状态”的水平触发模型，同一对象可能因事件重放、失败重试或控制器重启被反复调和；幂等性保证调用 1 次和 100 次结果完全一致，避免重复创建资源或造成状态震荡。

6. 为什么说“Helm 解决怎么装，Operator 解决装完怎么自我管理”？请结合 Envoy Gateway 或 cert-manager 举例说明。

    ??? success "查看参考答案"
        Helm 是**部署态包管理器**，负责把模板渲染并下发到集群（以及升级/回滚 Chart 版本），执行完即退出，不常驻感知运行状态；Operator 是**运行态自治大脑**，常驻集群持续调和用户声明的 CR（§18.5.3）。例如：生产中先用 **Helm 安装 cert-manager Operator**（部署态），此后业务只需提交 `Certificate` CR，**cert-manager 控制器**就会持续负责域名校验、自动签发 Secret 以及在到期前自动续期（运行态）。

!!! tip "CKA 考点标注（全书综合运用 · 覆盖域 1–5）"

    - **综合实操**：本章把 Secret 注入、PVC / StorageClass、StatefulSet / Deployment、探针与优雅终止、PDB、HPA、**Gateway API（`Gateway` / `HTTPRoute`）**、**NetworkPolicy** 全部串联一遍，是考前最佳“综合体检”
    - **新增高频考点**：新版 CKA 已纳入 **CRD 与 Operator 排查**（`kubectl get crd`、`kubectl explain`、`kubectl api-resources`、定位 Operator 控制器 Pod 日志与 CR `status.conditions`）
