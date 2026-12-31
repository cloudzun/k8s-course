# 第 23 章 综合实战：安全合规的企业级应用发布全流程

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Envoy Gateway v1.10</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2h + 综合实战 3h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch22-crd-operator-and-gitops/">第 22 章 平台扩展与 GitOps</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/23-wordpress-app/">实验 23 WordPress 综合演练</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">综合运用（CKA 域 1–5 · CKAD · CKS 安全合规验收）</span></div>
</div>

> 本章是**全书核心机制的“总装车间”**——用一个真实的生产风格应用（WordPress 博客站点）把第 4–22 章的机制串联成完整闭环：需求拆解 → 架构设计 → 逐层落地 → 三层验证 → 安全合规上线检查 → 规范清理。配合社区 `ingress-nginx` 于 **2026 年 3 月归档退役（EOL）**，本章外网入口已全面升级为 **Gateway API（Envoy Gateway v1.10）**；而原综合章中的 **CRD 与 Operator 调和循环**已独立升格为 [第 22 章 平台扩展（CRD / Operator）与 GitOps 持续交付](ch22-crd-operator-and-gitops.md)，本章聚焦端到端业务发布与安全合规验收。

## 学习目标

学完本章，你应该能够：

1. 从业务需求出发设计生产风格 Web 应用的集群架构，贯彻“**数据与应用分离**”原则
2. 独立逐层落地完整资源链：**Secret / PVC / StatefulSet（数据层）→ Deployment / 探针 / preStop（应用层）→ Service / Gateway API（访问层）→ HPA（扩展层）→ PDB / ResourceQuota / NetworkPolicy（保护与隔离层）**
3. 准确解释多副本共享存储（`local-path` RWO vs NFS / 云盘 RWX）的物理边界与生产选型
4. 执行“通不通、丢不丢、够不够”三层验证体系，并按“先入口、再应用、后数据”的规范顺序清理
5. 对照**生产上线前安全合规 Checklist**（覆盖高可用、存储容灾、CKS 最小权限与供应链基线）逐项评估应用就绪度

---

## 23.1 从需求到全链路架构设计

### 23.1.1 需求拆解

> 业务需求：上线一个安全合规的 WordPress 内容站点——外部用户通过 HTTPS 域名访问，可发布文章与上传图片，数据库与附件绝对不能丢，流量高峰能自动扩容，同时禁止前端越权直接扫描内网其他服务。

将其拆解为六个技术子问题，逐一映射至全书机制：

| 子问题 | 生产技术决策 | 机制来源 |
|:---|:---|:---|
| **数据库怎么跑？** | MySQL `StatefulSet` + 独立 `volumeClaimTemplates` PVC + Headless Service | [第 5 章](ch05-workload-controllers.md)、[第 11 章](ch11-storage.md) |
| **密码怎么管？** | `Secret` 注入环境变量（YAML 零明文，生产建议开启 KMS v2 静态加密） | [第 8 章](ch08-configuration-management.md)、[第 14 章](ch14-cluster-security-hardening-and-cis.md) |
| **前端应用怎么跑？** | WordPress `Deployment` 多副本 + 三类探针 + `preStop` + `resources` + 安全上下文 | [第 4 章](ch04-pod-and-containers.md)、[第 5 章](ch05-workload-controllers.md)、[第 13 章](ch13-admission-and-container-security.md) |
| **外部流量怎么进？** | **Gateway API（Envoy Gateway：`Gateway` + `HTTPRoute`）** + `ClusterIP` Service | [第 9 章](ch09-internal-networking-service-dns.md)、[第 10 章](ch10-gateway-ingress-and-networkpolicy.md) |
| **高峰与维护怎么扛？** | `HPA` 自动水平扩缩 + `PDB` 防止 `drain` 时全部中断 + `ResourceQuota` | [第 6 章](ch06-scheduling-and-pod-placement.md)、[第 7 章](ch07-autoscaling-and-resource-governance.md) |
| **横向攻击怎么防？** | `NetworkPolicy` 微隔离（MySQL 仅放行 WordPress 3306，Egress 放行 DNS） | [第 10 章](ch10-gateway-ingress-and-networkpolicy.md)、[第 12 章](ch12-authentication-and-authorization.md) |

### 23.1.2 全链路架构图：数据、应用、入口与安全隔离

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

    style USER fill:#FFF3E0,stroke:#E08A3C
    style ENTRY fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style NS fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
    style APP fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style DATA fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style NP fill:#FDECEA,stroke:#D94F4F,stroke-width:1.5px
    style SEC fill:#FDECEA,stroke:#D94F4F
    style WPV fill:#F5F5F5,stroke:#666666
    style MYV fill:#F5F5F5,stroke:#666666
```

> 读图要点：**一条受控入口、两条清晰边界、一道内网防火墙**。外部 HTTPS 流量先经过 **Gateway API（Envoy Gateway）** 完成 TLS 终止与域名匹配，再转发至 `wordpress-svc` 均衡到多个无状态前端副本；前端仅通过 `NetworkPolicy` 放行的 `3306` 端口访问 `mysql` Headless Service 背后的 `mysql-0` 有状态实例。

!!! abstract "核心架构原则：能无状态就无状态，必须有状态就给它最稳妥的家"

    - **前端**（WordPress）删了重建不影响业务连续性 → 用 `Deployment`，可自由滚动更新与弹性扩缩。
    - **数据库**（MySQL）数据必须持久、网络身份必须稳定 → 用 `StatefulSet` + 独立 PVC + `Secret` 凭据。
    - **分离的收益**：前端放心高频迭代与扩缩容，核心数据层保持稳固与最小变更面。

---

## 23.2 逐层落地（生产级清单走查）

以下清单把全书机制逐层落盘为清晰可读的 YAML 片段（完整操作步骤见 [实验 23](../manual/23-wordpress-app.md)）。

### 23.2.1 数据层：Secret + Headless Service + MySQL StatefulSet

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

!!! warning "生产避坑：为什么数据库必须用 StatefulSet（而非 Deployment）？"
    即使当前只有 1 个副本，也必须使用 `StatefulSet`：① Pod 名称固定为 **`mysql-0`**（重建后身份不变）；② `volumeClaimTemplates` 自动为 `mysql-0` 创建独立 PVC（`data-mysql-0`），确保数据与实例严格绑定；③ 未来扩展主从时天然按序启停。教学实验 23 中若为简化 YAML 使用 Deployment，**生产与面试的标准答案始终是：有状态数据库必须用 StatefulSet（或直接用托管 RDS / 数据库 Operator，见 [第 22 章](ch22-crd-operator-and-gitops.md)）**。

### 23.2.2 应用层：WordPress Deployment（含探针与优雅终止）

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

### 23.2.3 访问层：Gateway API（Envoy Gateway v1.10）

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

!!! info "排障关联：关于传统 Ingress 与 `ingress-nginx` 退役说明"
    社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日正式归档退役（EOL）**，不再发布安全补丁。本课程全面主推 **Gateway API（Envoy Gateway）** 作为生产外网入口；若企业存量集群仍在使用 `networking.k8s.io/v1` Ingress（实验 10 使用 Traefik 演示兼容与 TLS），迁移四步法与 `ingress2gateway` 工具用法请回顾 [第 10 章](ch10-gateway-ingress-and-networkpolicy.md)。

### 23.2.4 弹性、保护与安全隔离层：HPA + PDB + NetworkPolicy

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

!!! warning "生产避坑：存储选型硬边界——`local-path` RWO 无法跨节点共享多副本！"
    在自建实验环境里，若 `wordpress-pvc` 使用节点本地存储 `local-path`（`ReadWriteOnce`），当 WordPress 扩容到多副本时，**所有副本会被迫调度到同一台节点**，一旦该节点宕机站点全挂！**生产多副本共享附件的正确解法**：① 使用支持 `ReadWriteMany`（RWX）的 **NFS / 云厂商 NAS / EFS / Filestore**；② 更云原生的方式是安装对象存储插件（如 S3 / OSS / GCS），让 WordPress Pod 彻底无状态，任意跨节点打散调度（配合 `topologySpreadConstraints`）。

---

## 23.3 验证体系与生产上线前 Checklist

### 23.3.1 三层验证框架（通不通、丢不丢、够不够）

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

### 23.3.2 生产上线前安全合规 Checklist

“能跑起来”与“敢接真实生产流量”之间隔着一份严谨的上线检查单。每次发布新业务到生产前，逐项打勾确认（安全基线详见第 12–17 章 CKS 模块）：

| 检查域 | 检查项 | 验证命令 / 标准 |
|:---|:---|:---|
| **高可用与发布** | 固定镜像 Tag（禁用 `:latest`），多副本且配置 `topologySpreadConstraints` | `kubectl get deploy -o yaml` 无 `:latest` |
| **高可用与发布** | 配置 `readinessProbe` + `livenessProbe` + `preStop` + `maxUnavailable: 0` | 滚动更新期间压测零 5xx 错误 |
| **高可用与发布** | 配置 `PodDisruptionBudget`（`minAvailable: 1` 或 `maxUnavailable: 1`） | `kubectl get pdb` 验证允许中断数 |
| **资源与弹性** | 所有容器设置合理的 `requests` 与内存 `limits`；命名空间有 `ResourceQuota` | `kubectl get hpa` 指标正常读出 |
| **存储与容灾** | 多副本共享卷使用 RWX（NFS/NAS）或对象存储；有状态数据用 `StatefulSet` | PV `reclaimPolicy` 为 `Retain`（防误删） |
| **存储与容灾** | 制定数据库定期备份与**实际恢复演练**计划（如 Velero + mysqldump CronJob） | 近 30 天内有成功恢复验证记录 |
| **安全与隔离（CKS）** | 零明文密码（使用 `Secret` / External Secrets + KMS v2 静态加密） | Git 仓库扫描零敏感信息 |
| **安全与隔离（CKS）** | 最小权限 `ServiceAccount`（`automountServiceAccountToken: false`）+ 非 root 安全上下文 | 符合 PSA `restricted` 或 `baseline` |
| **安全与隔离（CKS）** | `NetworkPolicy` 限制数据库仅允许应用访问，并显式阻断云元数据 `169.254.169.254/32` | 非授权测试 Pod 访问 3306 超时被拒 |
| **供应链安全（CKS）** | 镜像经过漏洞扫描（Trivy）与签名校验，无高危/严重未修复漏洞 | 准入策略或 CI 扫描报告通过 |
| **流量与可观测** | `Gateway` + `HTTPRoute` 配置 HTTPS TLS 证书自动续期（cert-manager） | `curl https://` 证书链完整有效 |
| **流量与可观测** | 接入指标（Prometheus）、结构化日志（Loki/ELK）与运行时告警（Falco） | 告警渠道实测能收到通知 |
| **交付与回滚** | 纳入 Helm v4 Chart / Kustomize + GitOps（Argo CD）管理，明确一键回滚方案 | 演练 `helm rollback` 或 `git revert` |

---

## 23.4 规范清理顺序（先入口、再应用、后数据）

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

!!! warning "生产避坑：防误删红线"
    `StatefulSet` 删除时**默认不会自动删除其创建的 PVC**（Kubernetes 特意设计的安全保护！）。确认彻底废弃数据后，才手动执行 `kubectl delete pvc` 或删除整个 Namespace；生产核心数据 PV 建议将回收策略设为 **`Retain`**。

!!! info "延伸衔接：从手工发布 WordPress 到平台扩展（CRD / Operator & GitOps）"
    原版本章末尾的 **CRD 与 Operator 调和循环**专题已全面升格为独立核心章——请结合 [第 22 章 平台扩展（CRD / Operator）与 GitOps 持续交付](ch22-crd-operator-and-gitops.md) 与 [实验 22](../manual/22-crd-operator-gitops.md) 回顾：在本章实战里，`Gateway` 与 `HTTPRoute` 本身就是 **Envoy Gateway Operator** 调和的自定义资源（CR）；在真实企业中，MySQL 可进一步交给 **MySQL Operator** 自动完成备份与主从切换，整套 WordPress 声明式清单则可封装为 [第 21 章](ch21-helm-and-kustomize.md) 的 Helm v4 Chart 并交由 **Argo CD** 持续同步防漂移。

---

## 23.5 实验演练指引

本章配套 [实验 23 “综合演练：WordPress 应用发布”](../manual/23-wordpress-app.md)（6 个 Lab）：

- **Lab 1（必做）**：MySQL 数据库——Secret + PVC + Service 数据层落地（§23.2.1）
- **Lab 2（必做）**：发布 WordPress——Deployment + env + PVC + readinessProbe（§23.2.2）
- **Lab 3（必做）**：水平扩展——多副本 + HPA（§23.2.4）
- **Lab 4（必做）**：外网域名发布（Gateway API / Envoy Gateway，保留 Ingress 退役对照）+ 全链路验证（§23.2.3 / §23.3.1）
- **Lab 5（必做）**：数据持久化验证 + 按序清理（§23.3.1 / §23.4）
- **Lab 6（可选·进阶）**：WordPress 生产化补配——PDB + ResourceQuota + livenessProbe + preStop（§23.2.4 / §23.3.2）

> 毕业检验标准：**不看实验手册，独立从零完成整套 WordPress 发布并能解释每一行核心配置的作用**，同时能用 `kubectl get crd` 与 `kubectl describe httproute` 验证 Envoy Gateway 控制器如何调和 `Gateway`/`HTTPRoute`。

---

## 本章小结

- **架构总装**：贯彻“数据与应用分离”——**Gateway API（Envoy Gateway）→ Service → WordPress Deployment（HPA/PDB/探针/preStop）→ NetworkPolicy → MySQL StatefulSet（Headless Service + `volumeClaimTemplates` + Secret）**
- **存储边界**：`local-path`（RWO）无法跨节点共享多副本；生产多副本共享附件必须选用 RWX（NFS/NAS）或对象存储
- **三层验证与安全合规 Checklist**：通不通（全链路）、丢不丢（删全部 Pod 重读 PVC）、够不够（HPA/PDB/EndpointSlice）；上线前逐项核对高可用、存储备份、CKS 安全隔离/供应链基线与可观测性
- **规范清理**：严格执行“先入口与 HPA → 再应用与隔离 → 确认后才删 PVC → 最后删 Secret 与 Namespace”
- **对接平台工程**：借助第 21 章（Helm v4 / Kustomize）完成打包复用，借助第 22 章（CRD / Operator & GitOps）实现数据库自治与声明式防漂移交付

**衔接后续章节**：若你希望拓展异构 GPU / AI 推理调度能力，可继续选读 **第 24 章【选修】云原生 AI 算力与异构调度**；备考冲刺请直达 [第 25 章 CKA & CKAD 双证考试指南](ch25-cka-ckad-exam-guide.md) 与 **第 26 章 CKS 安全专家考试指南**。

## 思考题

1. 为什么 WordPress 前端可以多副本部署，而 MySQL 必须使用 StatefulSet 且教学环境保持单副本？

    ??? success "查看参考答案"
        WordPress 前端逻辑无状态，可随时水平扩容、滚动更新和重建；而 MySQL 是有状态数据库，依赖**稳定网络标识**（`mysql-0`）与**独立绑定的持久化存储（`volumeClaimTemplates`）**，即使单副本也必须用 StatefulSet（而非随机名字的 Deployment）（§23.2.1）。教学环境使用 `local-path` 且无主从复制配置，多副本会导致写冲突与数据不一致，因此保持单副本；生产高可用应使用主从复制/MGR、托管数据库或数据库 Operator。

2. 在教学演练中扩容 WordPress 到多副本后，它们往往全部调度在同一台节点上——原因是什么？生产如何解决？

    ??? success "查看参考答案"
        因为 `local-path` 是节点本地存储，其访问模式为 **`ReadWriteOnce`（RWO，单节点挂载）**（§23.2.4）。所有 WordPress Pod 共享同一个 `wordpress-pvc`，必须调度到数据所在的同一台节点才能挂载该卷。生产解法有两种：① 改用支持 **`ReadWriteMany`（RWX）** 的共享存储（如 NFS / 云厂商 NAS / EFS）；② 将上传附件迁移至对象存储（S3 / OSS / GCS），让 WordPress Pod 彻底无状态并跨节点打散调度。

3. 验证“持久化”时，为什么要删除**全部** WordPress Pod 再读文件，而不是直接读正在运行的 Pod？

    ??? success "查看参考答案"
        读取正在运行的 Pod 只能证明文件当前存在，它可能仍位于容器临时可写层或内存中，无法证明数据真的落在了外部持久卷上（§23.3.1）。删除全部 Pod 强制触发控制器重建全新容器，新 Pod 挂载原 PVC 后仍能读出 `persistence-ok`，才能严格验证“Pod 可随时死亡重建，业务数据绝不丢失”。

4. 清理应用时，为什么要“先删 Gateway/HTTPRoute 与 HPA，再删 Deployment 与 Service，最后删 PVC”？

    ??? success "查看参考答案"
        先删 `HTTPRoute` / `Gateway` 可以立刻切断外部入口流量，避免后续删除后端时用户撞到 502/503 错误；先删 `HPA` 可以阻止自动扩缩器在销毁过程中继续发出扩缩噪声指令；再删工作负载与 Service 回收运行资源；最后**确认彻底不需要业务数据后**才手动删 PVC（在 `Delete` 回收策略下 PVC 删除等同物理销毁数据）（§23.4）。

5. 对照生产上线前安全合规 Checklist，教学版 WordPress（`mysql` + `wordpress`）还需要在安全隔离与供应链方面补齐哪三项关键加固？

    ??? success "查看参考答案"
        对照 §23.3.2 Checklist：① **最小权限与安全上下文**：为应用配置专用 ServiceAccount 并设 `automountServiceAccountToken: false`，设置非 root 运行与受限 `securityContext` 以满足 PSA `baseline`/`restricted`；② **网络微隔离**：部署 `NetworkPolicy` 限制 MySQL 仅放行 `app=wordpress` 的 3306 流量，并显式阻断 Egress 访问节点元数据 `169.254.169.254/32`；③ **密钥与镜像供应链安全**：禁用 `:latest` 镜像、接入 Trivy 漏洞扫描与签名校验，并将明文 Secret 迁移至 KMS v2 静态加密或 External Secrets Operator（ESO）。

6. 如果要把本章的 WordPress 从“一次性手工发布”升级为“企业级全自动交付与自治运行”，应该如何串联第 21 章和第 22 章的工具链？

    ??? success "查看参考答案"
        ① **应用打包（第 21 章）**：把 WordPress Deployment、Service、Gateway/HTTPRoute、NetworkPolicy、HPA/PDB 封装为 **Helm v4 Chart**（或 Kustomize `base` + `dev/prod` Overlay），推送至 OCI Registry；② **自治运维（第 22 章 Operator）**：MySQL 可迁移至 **MySQL Operator** 自动完成备份与主从切换，HTTPS 证书交由 **cert-manager** 续期；③ **声明式持续交付（第 22 章 GitOps）**：由 **Argo CD** 监听 Git 仓库中的环境 values / Overlay，自动同步并消除集群配置漂移（注意将敏感密码交给 ESO/Sealed Secrets，绝不明文入库）。

!!! tip "CKA / CKAD / CKS 考点标注（全书综合运用 · 覆盖全链路）"

    - **CKA / CKAD 综合实操**：本章把 Secret 注入、PVC / StorageClass、StatefulSet / Deployment、探针与优雅终止、PDB、HPA、**Gateway API（`Gateway` / `HTTPRoute`）**、**NetworkPolicy** 全部串联一遍，是考前最佳“综合体检”。
    - **CKS 安全合规视角**：重点检查 `NetworkPolicy` 最小访问面（含云元数据 `169.254.169.254/32` 防护）、固定镜像 Tag 与扫描、SA 最小权限、PSA 安全上下文及 KMS 静态加密意识。
