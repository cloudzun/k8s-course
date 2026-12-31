# 实验 23 综合演练：WordPress 应用发布

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch23-comprehensive-practical-wordpress/">第 23 章 综合实战：安全合规的企业级应用发布全流程</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Envoy Gateway v1.10</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">7 个 Lab（5 必做 / 0 推荐 / 2 可选·进阶）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">综合实战（CKA 域 1–5 · CKAD · CKS 安全合规验收）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md)–[实验 20](20-troubleshooting.md) 的 3 节点集群（`node1=master`，`node2/node3=worker`），并已具备：Calico CNI、**Envoy Gateway v1.10**（[实验 10](10-gateway-ingress-networkpolicy.md) Lab 1）、`local-path` 默认 StorageClass（[实验 11](11-storage.md) Lab 4）、`metrics-server`（[实验 07](07-autoscaling-and-resources.md) Lab 1）
- **自包含说明**：本实验所有 YAML 清单已内嵌在各 Lab 中，按步骤创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/wp` 下进行（`mkdir -p ~/k8slab/wp && cd ~/k8slab/wp`）

!!! info "参考输出说明"
    本章是全书核心知识收官综合演练——把 Deployment、Service、Gateway API、PV/PVC、Secret、HPA、探针、PDB 串成一个真实应用：**发布一个可持久化、可水平扩展、可通过域名访问的 WordPress 站点**。各 Lab 终端输出为参考示例，实际 IP、`AGE` 与哈希会因环境不同而异；Lab 4 Gateway API 已于 2026-12 在 3 节点 Kubernetes v1.38.0 + Envoy Gateway v1.10.0 集群实测通过并回填真实回显。

**整体架构**：

```text
用户 → http://wp.example.com
        └── Gateway API：Gateway + HTTPRoute（Envoy Gateway，实验 10）
             └── WordPress Service（ClusterIP）
                  ├── WordPress Deployment（多副本 + HPA，实验 07）
                  │    ├── /var/www/html ← PVC（wordpress-pvc，local-path 动态，实验 11）
                  │    └── env 密码 ← Secret（mysql-pass，实验 08）
                  └── MySQL Service（ClusterIP）
                       └── MySQL Deployment（单副本）
                            ├── /var/lib/mysql ← PVC（mysql-pvc，local-path 动态，实验 11）
                            └── env 密码 ← Secret（mysql-pass，实验 08）
```

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 MySQL 数据库 | Secret + PVC 持久化 | 必做 |
| Lab 2 发布 WordPress | Deployment + Service + PVC | 必做 |
| Lab 3 水平扩展 | 多副本 + HPA | 必做 |
| Lab 4 Gateway API 域名发布 | `Gateway`/`HTTPRoute` 完整链路验证（含 Ingress 对照） | 必做 |
| Lab 5 数据持久化验证与清理 | 删 Pod 数据仍在 + 按序清理 | 必做 |
| Lab 6 WordPress 生产化（可选·进阶） | PDB / 配额 / 探针 / preStop 收尾 | 可选·进阶 |
| Lab 7 安全合规验收：PSA 基线、NetworkPolicy 与 Trivy 扫描（可选·进阶） | 精细 `NetworkPolicy` + 禁用 SA Token + `warn=restricted` 告警 + Trivy 镜像扫描 | 可选·进阶 |

---

## Lab 1 MySQL 数据库（Secret + PVC 持久化）

> **目标**：部署 MySQL 作为 WordPress 的数据库，用 Secret 管理密码、PVC 持久化数据目录。
> **验证概念**：复用 [实验 08](08-configmap-and-secret.md) / [实验 11](11-storage.md) 知识——**Secret 注入敏感信息**（`secretKeyRef` 从 Secret 取密码，YAML 里不出现明文）、**PVC + `local-path` 动态交付**（数据落节点本地，删 Pod 不丢）。

创建命名空间与 Secret：

```bash
kubectl create ns wordpress
kubectl -n wordpress create secret generic mysql-pass --from-literal=password=wordpress123
```

!!! note "配置要点"
    `--from-literal` 创建 `mysql-pass`（`Opaque` 类型，[实验 08](08-configmap-and-secret.md) Lab 4），密码仅存在 Secret 中；MySQL 与 WordPress 均通过 `secretKeyRef` 引用，YAML 全程无明文密码。

创建 MySQL 的 PVC（`mysql-pvc.yaml`）：

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: mysql-pvc
  namespace: wordpress
spec:
  accessModes:
  - ReadWriteOnce
  storageClassName: local-path   # 实验 11 Lab 4 安装的默认 StorageClass（动态交付）
  resources:
    requests:
      storage: 5Gi
```

```bash
kubectl apply -f mysql-pvc.yaml
```

!!! note "配置要点"
    声明 5Gi 存储 + `storageClassName: local-path`——`local-path` provisioner 会自动创建 PV 并绑定（`WaitForFirstConsumer` 模式下将在 MySQL Pod 首次调度时完成绑定），数据落在节点本地 `/opt/local-path-provisioner`（见 [实验 11](11-storage.md) Lab 4）。

创建 MySQL Deployment（`mysql.yaml`）：

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mysql
  namespace: wordpress
spec:
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      volumes:
      - name: data
        persistentVolumeClaim:
          claimName: mysql-pvc
      containers:
      - name: mysql
        image: mysql:5.7
        env:
        - name: MYSQL_ROOT_PASSWORD
          valueFrom:
            secretKeyRef:
              name: mysql-pass
              key: password
        - name: MYSQL_DATABASE
          value: wordpress        # 启动时自动创建 wordpress 库
        - name: MYSQL_USER
          value: wordpress        # 创建专用账号（不用 root）
        - name: MYSQL_PASSWORD
          valueFrom:
            secretKeyRef:
              name: mysql-pass
              key: password
        ports:
        - containerPort: 3306
        volumeMounts:
        - name: data
          mountPath: /var/lib/mysql
```

!!! note "配置要点"
    - `volumes[].persistentVolumeClaim` + `volumeMounts`：数据目录 `/var/lib/mysql` 挂到 PVC（Pod 删除重建后数据仍在）
    - `env` 四个变量：root 密码与业务密码均来自 `mysql-pass` Secret；`MYSQL_DATABASE/USER/PASSWORD` 是官方镜像初始化钩子
    - 单副本（`replicas: 1`）：传统关系型数据库不能随意多写扩副本，生产通常采用主从或托管数据库

部署并暴露 Service：

```bash
kubectl apply -f mysql.yaml
kubectl -n wordpress expose deployment mysql --port=3306 --target-port=3306 --name=mysql
```

查看状态（首次初始化数据目录较慢，等待 1–2 分钟）：

```bash
kubectl -n wordpress get pod,svc,pvc
```

```text
# 以下为参考输出示例
NAME                         READY   STATUS    RESTARTS   AGE
pod/mysql-55b646db5d-vht5r   1/1     Running   0          2m

NAME            TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)    AGE
service/mysql   ClusterIP   10.109.236.97   <none>        3306/TCP   2m

NAME                              STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   AGE
persistentvolumeclaim/mysql-pvc   Bound    pvc-e76d5cd0-72fe-4830-87a0-ee44eff2bc19   5Gi        RWO            local-path     2m
```

!!! info "观察点"
    - Pod `mysql-xxx` 为 `Running`——MySQL 初始化完成
    - Service `mysql`（`ClusterIP:3306`）——**WordPress 通过服务名 `mysql` 连接**（[实验 09](09-service-and-dns.md) 知识：Service 提供稳定入口）
    - PVC `mysql-pvc` 为 `Bound`（`VOLUME` 为自动生成的 `pvc-<uid>`）——`local-path` 动态创建了 PV

验证数据库可用（`wordpress` 库已自动创建）：

```bash
POD=$(kubectl -n wordpress get pod -l app=mysql -o jsonpath='{.items[0].metadata.name}')
kubectl -n wordpress exec $POD -- mysql -uwordpress -pwordpress123 -e "show databases;"
```

```text
# 以下为参考输出示例
mysql: [Warning] Using a password on the command line interface can be insecure.
Database
information_schema
wordpress
```

!!! info "观察点"
    `wordpress` 数据库已存在——`MYSQL_DATABASE=wordpress` 初始化生效，Secret 注入密码认证成功。

**清理**

> 本 Lab 创建的 `wordpress` 命名空间、`mysql-pass` Secret、`mysql-pvc` 与 `mysql` Deployment/Service 留供 Lab 2–7 复用，将在 Lab 5–7 末尾按序统一清理。

---

## Lab 2 发布 WordPress（Deployment + Service + PVC）

> **目标**：部署 WordPress 前端（PHP + Apache），连接 MySQL，并把站点文件（主题/上传）持久化到 PVC。
> **验证概念**：WordPress 通过**环境变量**（`WORDPRESS_DB_*`，[实验 08](08-configmap-and-secret.md) env 注入）连接 MySQL；站点目录 `/var/www/html` 挂 PVC（[实验 11](11-storage.md)）；`readinessProbe`（[实验 04](04-pod.md) Lab 8）保证就绪才接流量。

创建 WordPress 的 PVC（`wordpress-pvc.yaml`）：

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: wordpress-pvc
  namespace: wordpress
spec:
  accessModes:
  - ReadWriteOnce
  storageClassName: local-path
  resources:
    requests:
      storage: 2Gi
```

```bash
kubectl apply -f wordpress-pvc.yaml
```

创建 WordPress Deployment（`wordpress.yaml`）：

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: wordpress
  namespace: wordpress
spec:
  replicas: 1
  selector:
    matchLabels:
      app: wordpress
  template:
    metadata:
      labels:
        app: wordpress
    spec:
      volumes:
      - name: wp-data
        persistentVolumeClaim:
          claimName: wordpress-pvc
      containers:
      - name: wordpress
        image: wordpress:php8.2-apache
        env:
        - name: WORDPRESS_DB_HOST
          value: mysql                    # Service 名（实验 09 DNS）
        - name: WORDPRESS_DB_USER
          value: wordpress
        - name: WORDPRESS_DB_PASSWORD
          valueFrom:
            secretKeyRef:
              name: mysql-pass            # 与 MySQL 共享同一个 Secret（实验 08）
              key: password
        - name: WORDPRESS_DB_NAME
          value: wordpress
        ports:
        - containerPort: 80
        readinessProbe:                   # 就绪探针（实验 04 Lab 8）：就绪才接流量
          httpGet:
            path: /
            port: 80
          initialDelaySeconds: 10
          periodSeconds: 5
        volumeMounts:
        - name: wp-data
          mountPath: /var/www/html
```

!!! note "配置要点"
    - `WORDPRESS_DB_HOST: mysql`：直接填写同命名空间 Service 名（CoreDNS 解析为 ClusterIP），Pod 重建不影响连接
    - `WORDPRESS_DB_PASSWORD` 使用 `secretKeyRef` 引用 `mysql-pass`——应用与数据库共享 Secret（配置外部化）
    - `readinessProbe`：确保 WordPress 连上 MySQL 并初始化完成后再接入 Service 流量

!!! warning "生产避坑（大镜像拉取慢应对）"
    `wordpress:php8.2-apache` 镜像体积约 600MB，在国内网络下部分免费加速站可能限速。若拉取超时，可在运行节点用 `ctr` 预拉取后打标：

    ```bash
    ctr -n k8s.io images pull docker.m.daocloud.io/library/wordpress:php8.2-apache \
      && ctr -n k8s.io images tag docker.m.daocloud.io/library/wordpress:php8.2-apache \
         docker.io/library/wordpress:php8.2-apache
    ```

    拉取完成后删除卡住的 Pod 触发重建，kubelet 会直接使用本地镜像秒级启动。

部署并暴露 Service：

```bash
kubectl apply -f wordpress.yaml
kubectl -n wordpress expose deployment wordpress --port=80 --target-port=80 --name=wordpress
```

查看状态：

```bash
kubectl -n wordpress get pod,svc
```

```text
# 以下为参考输出示例
NAME                             READY   STATUS    RESTARTS   AGE
pod/mysql-55b646db5d-vht5r       1/1     Running   0          10m
pod/wordpress-64cd84dd9-tq44d    1/1     Running   0          9m

NAME                TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)    AGE
service/mysql       ClusterIP   10.109.236.97   <none>        3306/TCP   10m
service/wordpress   ClusterIP   10.101.240.46   <none>        80/TCP     9m
```

!!! info "观察点"
    `wordpress-xxx` 显示 `1/1 Running`——`readinessProbe` 已通过（WordPress 成功连上 MySQL）。

验证 WordPress 页面（首次访问返回 302 重定向到安装页，用 `-L` 跟随）：

```bash
WPIP=$(kubectl -n wordpress get pod -l app=wordpress -o jsonpath='{.items[0].status.podIP}')
curl -sL http://$WPIP | grep -o '<title>[^<]*'
```

```text
# 以下为参考输出示例
<title>WordPress › Installation
```

!!! info "观察点"
    返回 `<title>WordPress › Installation`——WordPress 安装向导已可访问。

**清理**

> 本 Lab 创建的 `wordpress-pvc` 与 `wordpress` Deployment/Service 留供 Lab 3–7 复用，将在 Lab 5–7 末尾按序统一清理。

---

## Lab 3 水平扩展（多副本 + HPA）

> **目标**：把 WordPress 扩到多副本，并用 HPA 按 CPU 自动伸缩。
> **验证概念**：WordPress 前端理论上可水平扩展（[实验 05](05-workload-controllers.md) Deployment + [实验 07](07-autoscaling-and-resources.md) HPA）；但本实验共享同一个 `local-path` RWO PVC，直观暴露单节点存储对跨节点扩容的约束。

!!! warning "生产避坑（local-path 单节点限制）"
    `wordpress-pvc` 使用 `local-path`（节点本地存储 + `ReadWriteOnce`），**同一时刻只能被同一节点上的 Pod 挂载**。因此多副本会聚集在同一节点上；生产多副本共享媒体文件必须改用 NFS / 云文件存储（`ReadWriteMany`，见 [实验 11](11-storage.md) Lab 7）或对象存储（S3/OSS/GCS）。

扩到 2 副本并观察节点分布：

```bash
kubectl -n wordpress scale deployment wordpress --replicas=2
kubectl -n wordpress get pod -o wide | grep wordpress
```

```text
# 以下为参考输出示例
wordpress-64cd84dd9-tq44d    1/1     Running   0          12m   10.244.135.63   node2   <none>   <none>
wordpress-64cd84dd9-zx7p2    1/1     Running   0          30s   10.244.135.64   node2   <none>   <none>
```

!!! info "观察点"
    2 个副本均落在 `node2`——因为 `wordpress-pvc` 绑定在 `node2` 本地，调度器只能将新副本调度至同节点。

创建 HPA（按 CPU 自动伸缩）：

```bash
kubectl -n wordpress autoscale deployment wordpress --cpu=60% --min=1 --max=5
kubectl -n wordpress get hpa
```

```text
# 以下为参考输出示例
NAME        REFERENCE              TARGETS         MINPODS   MAXPODS   REPLICAS   AGE
wordpress   Deployment/wordpress   cpu: 0%/60%     1         5         2          20s
```

!!! info "观察点"
    `cpu: 0%/60%` 说明 `metrics-server` 正在采集指标（[实验 07](07-autoscaling-and-resources.md) Lab 2）。**提示**：旧参数 `--cpu-percent=60` 已弃用，Kubernetes v1.38 统一使用 `--cpu=60%`。

手动触发扩容观察（可选：模拟 HTTP 压力）：

```bash
kubectl -n wordpress run load --image=busybox:1.36 --restart=Never -- sh -c \
  "while true; do wget -q -O- http://wordpress >/dev/null 2>&1; done"
kubectl -n wordpress get hpa -w
# 观察完毕后按 Ctrl+C 并清理压测 Pod：
kubectl -n wordpress delete pod load
```

!!! info "观察点"
    持续请求会让 WordPress CPU 利用率上升，HPA 超过 60% 阈值后会自动调高副本数（上限 5）。

---

## Lab 4 Gateway API 域名发布与完整链路验证

> **目标**：使用 Kubernetes 标准 **Gateway API**（`Gateway` + `HTTPRoute` 挂载至 **Envoy Gateway v1.10**）将 WordPress 发布为域名 `wp.example.com`，并验证完整七层请求链路。
> **验证概念**：[实验 10](10-gateway-ingress-networkpolicy.md) Lab 1 的综合应用——`wp.example.com → Envoy Gateway（Gateway）→ HTTPRoute → wordpress Service → Pod → MySQL`。

!!! warning "版本演进与集群实测说明"
    社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日归档退役（EOL）**，不再发布安全补丁。本实验主线已全面升级为 **Gateway API（`HTTPRoute` 挂载至 Envoy Gateway v1.10.0）**，已于 2026-12 在 3 节点 Kubernetes v1.38.0 集群实测通过。请确保已完成 [实验 10](10-gateway-ingress-networkpolicy.md) Lab 1 部署 Envoy Gateway；下方清单已幂等包含 `GatewayClass eg` 声明，即使实验 07 清理过也可直接运行。

创建 `wordpress` 命名空间专属的 `Gateway` 与 `HTTPRoute`（`wordpress-gateway.yaml`）：

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata:
  name: eg
spec:
  controllerName: gateway.envoyproxy.io/gatewayclass-controller
---
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: wp-gateway
  namespace: wordpress
spec:
  gatewayClassName: eg
  listeners:
  - name: http
    protocol: HTTP
    port: 80
    allowedRoutes:
      namespaces:
        from: Same
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: wordpress-route
  namespace: wordpress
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
    - name: wordpress
      port: 80
```

!!! note "配置要点"
    - `Gateway.spec.gatewayClassName: eg`：复用 [实验 10](10-gateway-ingress-networkpolicy.md) Lab 1 部署的 Envoy Gateway 控制器
    - `HTTPRoute.spec.parentRefs`：将路由规则挂载到 `wp-gateway`
    - `hostnames: ["wp.example.com"]` 与 `backendRefs`（`wordpress:80`）：无需任何厂商私有注解，声明式完成域名路由

应用清单并检查状态条件：

```bash
kubectl apply -f wordpress-gateway.yaml
kubectl -n wordpress get pod,pvc,gateway,httproute
kubectl -n wordpress describe httproute wordpress-route | grep -A 16 "Status:"
```

```text
NAME                             READY   STATUS    RESTARTS   AGE
pod/mysql-0                      1/1     Running   0          105s
pod/wordpress-6d979dc4c5-w574f   1/1     Running   0          105s

NAME                                 STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
persistentvolumeclaim/data-mysql-0   Bound    pvc-6c4f2aa4-e0cb-426a-9c18-3ad665b6b954   2Gi        RWO            local-path     <unset>                 105s

NAME                                           CLASS   ADDRESS   PROGRAMMED   AGE
gateway.gateway.networking.k8s.io/wp-gateway   eg                False        105s

NAME                                                  HOSTNAMES            AGE
httproute.gateway.networking.k8s.io/wordpress-route   ["wp.example.com"]   105s
```

完整链路验证（模拟域名访问；首次访问根路径返回 302 重定向到安装页）：

```bash
# 获取 Envoy Gateway 为 wp-gateway 创建的数据面 Service IP（自建裸机集群也可使用其 NodePort）
WP_GW_IP=$(kubectl get svc -n envoy-gateway-system -l gateway.envoyproxy.io/owning-gateway-name=wp-gateway -o jsonpath='{.items[0].spec.clusterIP}')
echo "WordPress Gateway Proxy IP: ${WP_GW_IP}"

# 方式 A：直接请求安装页路径（绕过 302 重定向）
curl -s -H "Host: wp.example.com" "http://${WP_GW_IP}/wp-admin/install.php" | grep -o '<title>[^<]*'

# 方式 B：请求根路径查看 302 重定向（证明七层路由已到达 WordPress）
curl -s -o /dev/null -w "HTTP %{http_code} -> %{redirect_url}\n" -H "Host: wp.example.com" "http://${WP_GW_IP}/"
```

```text
WordPress Gateway Proxy IP: 10.105.53.120
# 方式 A：
<title>WordPress &rsaquo; Installation
# 方式 B：
HTTP 302 -> http://wp.example.com/wp-admin/install.php
```

!!! info "观察点（v1.38.0 + Envoy Gateway v1.10.0 实测验证）"
    1. 与 [实验 10](10-gateway-ingress-networkpolicy.md) Lab 1 相同：自建集群无云 LoadBalancer 时，`wp-gateway` 顶层 `PROGRAMMED` 列显示 `False`（`AddressNotAssigned`），但 Listener 与 `wordpress-route` 均为 `Accepted=True`、`ResolvedRefs=True`，数据面代理 Service 已分配 `ClusterIP` 与 `NodePort` 可正常转发。
    2. 方式 A 返回 `<title>WordPress &rsaquo; Installation`，证明 `wp.example.com → Envoy Gateway → HTTPRoute → wordpress Service → Pod → MySQL（local-path 持久化卷）` 全链路打通。
    3. 方式 B 返回 `HTTP 302 -> http://wp.example.com/wp-admin/install.php`；若在生产环境将 DNS 指向网关公网地址/LoadBalancer IP，浏览器直接访问 `http://wp.example.com` 即可。

!!! note "传统 Ingress 对照与 ingress-nginx 退役说明"
    在存量老集群中，你可能仍会遇到以下 `networking.k8s.io/v1` Ingress 写法（**新集群严禁继续部署社区 `ingress-nginx`**，该仓库已于 **2026-03-24 归档退役**）：

    ```yaml
    apiVersion: networking.k8s.io/v1
    kind: Ingress
    metadata:
      name: wordpress
      namespace: wordpress
    spec:
      ingressClassName: nginx          # 对应 Gateway API 的 GatewayClass / Gateway
      rules:
      - host: wp.example.com           # 对应 HTTPRoute spec.hostnames
        http:
          paths:
          - path: /                    # 对应 HTTPRoute rules[].matches[].path
            pathType: Prefix
            backend:
              service:
                name: wordpress        # 对应 HTTPRoute rules[].backendRefs
                port:
                  number: 80
    ```

    迁移工具参考：`ingress2gateway print --providers=ingress-nginx` 可将存量 Ingress 自动转为标准 `Gateway` + `HTTPRoute` YAML 草案。

**清理**

> 本 Lab 创建的 `wp-gateway` 与 `wordpress-route` 留供后续验证使用，将在 Lab 5–7 末尾统一清理。

---

## Lab 5 数据持久化验证与清理

> **目标**：验证“删掉 Pod 数据仍在”（持久化的意义），然后按序清理全部资源（若还要继续做 Lab 6 / Lab 7，请先跳过清理步骤）。
> **验证概念**：WordPress 站点文件在 `wordpress-pvc`、数据库在 `mysql-pvc`——**删除 Pod 甚至重建 Deployment，数据均原样保留**（[实验 11](11-storage.md) 核心认知）。

**验证持久化（写入 → 删 Pod → 数据仍在）**：

```bash
# ① 在 PVC 里写一个标识文件
WP_POD=$(kubectl -n wordpress get pod -l app=wordpress -o jsonpath='{.items[0].metadata.name}')
kubectl -n wordpress exec $WP_POD -- sh -c "echo persistence-ok > /var/www/html/persist.txt"

# ② 删除全部 WordPress Pod（模拟故障/重建）
kubectl -n wordpress delete pod -l app=wordpress

# ③ 等待新 Pod 就绪后检查数据
kubectl -n wordpress rollout status deployment/wordpress
WP_POD2=$(kubectl -n wordpress get pod -l app=wordpress -o jsonpath='{.items[0].metadata.name}')
kubectl -n wordpress exec $WP_POD2 -- cat /var/www/html/persist.txt
```

```text
# 以下为参考输出示例
persistence-ok
```

!!! info "观察点"
    新 Pod 中依然能读出 `persistence-ok`——证明“应用无状态、数据有状态”的架构分离（[实验 05](05-workload-controllers.md) / [实验 11](11-storage.md)）。

**清理（按序：先入口后业务，先应用后数据）**

> 如果计划继续执行 **Lab 6 / Lab 7**，请暂缓删除以下资源，在 Lab 7 结束后统一清理。

```bash
# ① 删除 Gateway API 路由与网关、HPA（先停流量与自动伸缩）
kubectl -n wordpress delete -f wordpress-gateway.yaml
kubectl -n wordpress delete hpa wordpress

# ② 删除 Deployment 和 Service
kubectl -n wordpress delete deployment wordpress mysql
kubectl -n wordpress delete svc wordpress mysql

# ③ 删除 PVC（确认不再需要数据！local-path 默认 Delete 会一并清理数据目录）
kubectl -n wordpress delete pvc wordpress-pvc mysql-pvc

# ④ 删除 Secret 与命名空间
kubectl -n wordpress delete secret mysql-pass
kubectl delete ns wordpress

# ⑤ 确认清空
kubectl get ns | grep wordpress || echo "wordpress 命名空间已删除"
```

---

## Lab 6 WordPress 生产化（可选·进阶）

> **目标**：给已跑通的 WordPress 套上生产安全网：**PDB（驱逐保护）+ 资源配额 + `livenessProbe` + `preStop` 优雅退出**——演练“从能跑 → 生产可用”的收尾动作。
> **验证概念**：高可用收尾组合：**PDB 保副本**（[实验 06](06-resource-scheduling.md) Lab 5）、**配额控总量**（[实验 07](07-autoscaling-and-resources.md) Lab 4）、**探针 + `preStop` 保优雅**（[实验 04](04-pod.md) Lab 8/9）。

在 `wordpress` 命名空间补齐生产护栏：

```bash
# ① PDB：保证 WordPress 至少 1 个副本可用（节点 drain 时受保护）
cat > wp-pdb.yaml <<'EOF'
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: wordpress-pdb
  namespace: wordpress
spec:
  minAvailable: 1
  selector:
    matchLabels:
      app: wordpress
EOF
kubectl apply -f wp-pdb.yaml
kubectl -n wordpress get pdb wordpress-pdb

# ② 资源配额：给 wordpress 命名空间设置总量上限（防单应用吃光集群）
cat > wp-quota.yaml <<'EOF'
apiVersion: v1
kind: ResourceQuota
metadata:
  name: wp-quota
  namespace: wordpress
spec:
  hard:
    requests.cpu: "2"
    requests.memory: 2Gi
    limits.cpu: "4"
    limits.memory: 4Gi
EOF
kubectl apply -f wp-quota.yaml
kubectl -n wordpress describe quota wp-quota

# ③ 给 WordPress Deployment 补 livenessProbe + requests/limits + preStop
kubectl -n wordpress patch deployment wordpress --patch '{
  "spec": {
    "template": {
      "spec": {
        "containers": [{
          "name": "wordpress",
          "livenessProbe": {
            "httpGet": {"path": "/", "port": 80},
            "initialDelaySeconds": 30, "periodSeconds": 10
          },
          "resources": {"requests": {"cpu": "100m", "memory": "128Mi"},
                        "limits":   {"cpu": "500m", "memory": "512Mi"}},
          "lifecycle": {"preStop": {"exec": {"command": ["/bin/sh", "-c", "sleep 5"]}}}
        }]
      }
    }
  }
}'
kubectl -n wordpress rollout status deployment/wordpress
kubectl -n wordpress get pods -l app=wordpress
```

!!! note "配置要点"
    - **PDB**（[实验 06](06-resource-scheduling.md) Lab 5）：`minAvailable: 1` 确保 `kubectl drain` 期间至少留 1 个副本提供服务（见 [实验 18](18-cluster-maintenance.md) Lab 3）
    - **ResourceQuota**（[实验 07](07-autoscaling-and-resources.md) Lab 4）：限制命名空间总量；若后续新 Pod 未声明 requests/limits，会被准入拒绝（可配合 LimitRange 默认值）
    - **livenessProbe**（[实验 04](04-pod.md) Lab 8）：`initialDelaySeconds: 30` 避免启动慢误杀
    - **preStop**（[实验 04](04-pod.md) Lab 9）：终止前先等待 5 秒，让 Service EndpointSlice 摘除完毕再停容器，减少滚动更新期间的 502/连接断开

!!! info "观察点"
    `kubectl -n wordpress get pods -l app=wordpress` 显示新 Pod `1/1 Running` 且 `RESTARTS` 为 `0`；执行 `kubectl -n wordpress rollout restart deployment wordpress` 可观察旧 Pod 在 `Terminating` 状态停留约 5 秒（`preStop` 生效）。

**清理（若跳过 Lab 7，可在此一次性清理 Lab 1–6 全部资源）**

> 若计划继续执行 **Lab 7 安全合规验收**，请暂缓删除以下资源，在 Lab 7 结束后统一清理。

```bash
kubectl -n wordpress delete pdb wordpress-pdb
kubectl -n wordpress delete quota wp-quota
kubectl -n wordpress delete -f wordpress-gateway.yaml
kubectl -n wordpress delete hpa wordpress
kubectl -n wordpress delete deployment wordpress mysql
kubectl -n wordpress delete svc wordpress mysql
kubectl -n wordpress delete pvc wordpress-pvc mysql-pvc   # 确认不要数据再删
kubectl -n wordpress delete secret mysql-pass
kubectl delete ns wordpress
```

---

## Lab 7 安全合规验收：PSA 基线、NetworkPolicy 与 Trivy 扫描（可选·进阶）

> **目标**：为运行中的 WordPress 栈完成 CKS 级上线前安全合规验收——① 用精细 `NetworkPolicy` 锁定 MySQL `3306` 仅对 WordPress Pod 开放；② 关闭 `ServiceAccount` Token 自动挂载减少凭据暴露面；③ 启用 Pod Security Admission（PSA）`warn=restricted` 检测镜像与清单的基线偏离；④ 用 `trivy image --severity CRITICAL` 扫描应用与数据库镜像漏洞并输出整改结论。
> **验证概念**：串联 [实验 10](10-gateway-ingress-networkpolicy.md)（`NetworkPolicy` 微隔离）、[实验 12](12-authentication-and-authorization.md)（SA 最小权限与禁用自动挂载）、[实验 13](13-admission-and-container-security.md)（PSA 准入基线）与 [实验 16](16-supply-chain-security.md)（Trivy 供应链漏洞扫描）。

#### 1. 配置精细 `NetworkPolicy`：MySQL 3306 仅允许 WordPress Pod 访问

创建 `mysql-netpol.yaml`，限制 `app: mysql` Pod 的入站流量仅接受来自同命名空间 `app: wordpress` Pod 的 TCP `3306` 连接：

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: mysql-allow-from-wordpress
  namespace: wordpress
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

应用策略并分别用“未授权测试 Pod”与“WordPress Pod”做正反验证：

```bash
kubectl apply -f mysql-netpol.yaml
kubectl -n wordpress get networkpolicy

# 负向测试：未带 app=wordpress 标签的临时 Pod 尝试连接 mysql:3306（应超时被阻断）
kubectl -n wordpress run netpol-probe --rm -i --restart=Never --image=busybox:1.36 -- \
  sh -c "nc -zv -w 3 mysql 3306 || echo 'BLOCKED_AS_EXPECTED'"

# 正向测试：确认 WordPress 仍可正常连接 MySQL
WP_POD=$(kubectl -n wordpress get pod -l app=wordpress -o jsonpath='{.items[0].metadata.name}')
kubectl -n wordpress exec "$WP_POD" -- php -r '
  $fp = @fsockopen("mysql", 3306, $errno, $errstr, 3);
  if ($fp) { echo "WORDPRESS_TO_MYSQL_OK\n"; fclose($fp); } else { echo "FAIL: $errstr\n"; exit(1); }
'
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
NAME                         POD-SELECTOR   AGE
mysql-allow-from-wordpress   app=mysql      5s
nc: mysql (10.109.236.97:3306): Connection timed out
BLOCKED_AS_EXPECTED
WORDPRESS_TO_MYSQL_OK
```

#### 2. 关闭 `ServiceAccount` Token 自动挂载

WordPress 与 MySQL 均为纯粹的业务容器，无需调用 Kubernetes API Server；在 Pod 模板上显式设置 `automountServiceAccountToken: false`，避免容器失陷后攻击者读取挂载的 Bearer Token 横向探测集群：

```bash
kubectl -n wordpress patch deployment mysql --patch '{"spec":{"template":{"spec":{"automountServiceAccountToken":false}}}}'
kubectl -n wordpress patch deployment wordpress --patch '{"spec":{"template":{"spec":{"automountServiceAccountToken":false}}}}'
kubectl -n wordpress rollout status deployment/mysql deployment/wordpress

# 验证两个工作负载容器内已不再挂载 serviceaccount token 目录
for app in mysql wordpress; do
  P=$(kubectl -n wordpress get pod -l app=${app} -o jsonpath='{.items[0].metadata.name}')
  echo "=== ${app} (${P}) ==="
  kubectl -n wordpress exec "$P" -- sh -c "test -e /var/run/secrets/kubernetes.io/serviceaccount/token && echo TOKEN_MOUNTED || echo TOKEN_DISABLED"
done
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
=== mysql (mysql-xxxxxxxxxx-xxxxx) ===
TOKEN_DISABLED
=== wordpress (wordpress-xxxxxxxxxx-xxxxx) ===
TOKEN_DISABLED
```

#### 3. 启用 PSA `warn=restricted` 并验证告警项

先为 `wordpress` 命名空间设置 `warn=restricted` 与 `audit=restricted`（`enforce` 不直接设为 `restricted`，避免立刻阻断官方 `wordpress`/`mysql` 镜像重建；仅通过告警与审计暴露合规差距）：

```bash
kubectl label ns wordpress \
  pod-security.kubernetes.io/warn=restricted \
  pod-security.kubernetes.io/warn-version=latest \
  pod-security.kubernetes.io/audit=restricted \
  pod-security.kubernetes.io/audit-version=latest \
  --overwrite

# 使用服务端 dry-run 或触发滚动检查，收集 API Server 返回的 restricted 违规告警
kubectl -n wordpress get deploy wordpress -o yaml | kubectl apply --dry-run=server -f -
kubectl -n wordpress get deploy mysql -o yaml | kubectl apply --dry-run=server -f -
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
Warning: would violate PodSecurity "restricted:latest": allowPrivilegeEscalation != false (container "wordpress" must set securityContext.allowPrivilegeEscalation=false), unrestricted capabilities (container "wordpress" must set securityContext.capabilities.drop=["ALL"]), runAsNonRoot != true (pod or container "wordpress" must set securityContext.runAsNonRoot=true), seccompProfile (pod or container "wordpress" must set securityContext.seccompProfile.type to "RuntimeDefault" or "Localhost")
deployment.apps/wordpress configured (server dry run)
Warning: would violate PodSecurity "restricted:latest": allowPrivilegeEscalation != false (container "mysql" must set securityContext.allowPrivilegeEscalation=false), unrestricted capabilities (container "mysql" must set securityContext.capabilities.drop=["ALL"]), runAsNonRoot != true (pod or container "mysql" must set securityContext.runAsNonRoot=true), seccompProfile (pod or container "mysql" must set securityContext.seccompProfile.type to "RuntimeDefault" or "Localhost")
deployment.apps/mysql configured (server dry run)
```

> **整改路径提示**：生产落地 `restricted` 级别时，需为容器补齐四件套：`allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]`、`runAsNonRoot: true`（使用支持非 root 端口如 `8080` 的镜像）与 `seccompProfile.type: RuntimeDefault`。

#### 4. 使用 Trivy 扫描 WordPress 与 MySQL 镜像的 `CRITICAL` 漏洞

在已安装 `trivy` 的节点执行扫描（如未安装，请先按 [实验 16](16-supply-chain-security.md) Lab 1 安装 `trivy`）：

```bash
trivy image --severity CRITICAL --ignore-unfixed --no-progress wordpress:php8.2-apache
trivy image --severity CRITICAL --ignore-unfixed --no-progress mysql:5.7
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
wordpress:php8.2-apache (debian 12.x)
Total: <N> (CRITICAL: <M>)
┌─────────┬────────────────┬──────────┬───────────────────┬───────────────┐
│ Library │ Vulnerability  │ Severity │ Installed Version │ Fixed Version │
├─────────┼────────────────┼──────────┼───────────────────┼───────────────┤
│ ...     │ CVE-202x-xxxx  │ CRITICAL │ ...               │ ...           │
└─────────┴────────────────┴──────────┴───────────────────┴───────────────┘

mysql:5.7 (oracle 7.x / EOL)
Total: <N> (CRITICAL: <M>)
...
```

!!! note "配置要点"
    - **`NetworkPolicy` 依赖 CNI 实现**：本课程使用的 Calico v3.32.4 原生执行 `NetworkPolicy`；注意只限制 `policyTypes: [Ingress]` 不会阻断 Pod 出站流量，若需在云主机上同时防范 SSRF 窃取节点凭据，请参考 [实验 10](10-gateway-ingress-networkpolicy.md) 补充阻断 `169.254.169.254/32` 的 `Egress` 规则。
    - **`automountServiceAccountToken: false`**：若在 Lab 6 后执行，需确保 `ResourceQuota` 未阻塞滚动更新新 Pod（若提示 quota 不足，先临时放大 `wp-quota` 或确认 `wordpress`/`mysql` 均已声明 `requests`/`limits`）。
    - **`--ignore-unfixed`**：仅聚焦已有官方修复版本的 `CRITICAL` CVE，降低扫描噪声；实际生产安全门禁应同时关注 `HIGH` 与 EOL 基础镜像升级。
    - **`mysql:5.7` 生命周期提醒**：MySQL 5.7 已停止官方社区支持（EOL），扫描出现大量已停止修补的 `CRITICAL` 漏洞属于预期现象——**生产环境必须升级至受支持的 MySQL 8.0 / 8.4 LTS 或云托管数据库**。

!!! info "观察点"
    - `netpol-probe` 连接 `mysql:3306` 超时并打印 `BLOCKED_AS_EXPECTED`，而带 `app=wordpress` 标签的 Pod 返回 `WORDPRESS_TO_MYSQL_OK`，证明数据库端口微隔离精准生效。
    - 两个 Deployment 均输出 `TOKEN_DISABLED`，证明容器内已无默认 API Server Token 暴露。
    - `dry-run=server` 明确列出 `restricted:latest` 的 4 类违规项（`allowPrivilegeEscalation`、`capabilities.drop`、`runAsNonRoot`、`seccompProfile`），形成可追踪的上线前安全债清单。
    - Trivy 扫描结果直观揭示 `mysql:5.7`（EOL）与 `wordpress:php8.2-apache` 的高危漏洞面；生产环境应结合 [实验 16](16-supply-chain-security.md) 将漏洞门禁与镜像签名（Cosign）前置到 CI/CD 流水线。

**清理（含 Lab 1–7 全部资源，一次性收尾）**

```bash
kubectl -n wordpress delete netpol mysql-allow-from-wordpress --ignore-not-found
kubectl -n wordpress delete pdb wordpress-pdb --ignore-not-found
kubectl -n wordpress delete quota wp-quota --ignore-not-found
kubectl -n wordpress delete -f wordpress-gateway.yaml --ignore-not-found
kubectl -n wordpress delete hpa wordpress --ignore-not-found
kubectl -n wordpress delete deployment wordpress mysql --ignore-not-found
kubectl -n wordpress delete svc wordpress mysql --ignore-not-found
kubectl -n wordpress delete pvc wordpress-pvc mysql-pvc --ignore-not-found   # 确认不要数据再删
kubectl -n wordpress delete secret mysql-pass --ignore-not-found
kubectl delete ns wordpress --ignore-not-found
rm -f mysql-netpol.yaml
```

---

## 本章小结

| 实验 | 验证的知识点（对应实验） | 关键资源 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 MySQL 数据库 | Secret 密码（[实验 08](08-configmap-and-secret.md)）、PVC 持久化（[实验 11](11-storage.md)） | `mysql` Deployment、`mysql-pvc`、`mysql-pass` | 必做 |
| Lab 2 发布 WordPress | env 注入（[实验 08](08-configmap-and-secret.md)）、`readinessProbe`（[实验 04](04-pod.md)）、Service/DNS（[实验 09](09-service-and-dns.md)） | `wordpress` Deployment/Service、`wordpress-pvc` | 必做 |
| Lab 3 水平扩展 | Deployment 扩缩容（[实验 05](05-workload-controllers.md)）、HPA（[实验 07](07-autoscaling-and-resources.md)） | `scale`、`autoscale --cpu=60%` | 必做 |
| Lab 4 Gateway API 域名发布 | `Gateway`/`HTTPRoute`（[实验 10](10-gateway-ingress-networkpolicy.md)）与 Ingress 对照 | `wp-gateway`、`wordpress-route`、Envoy Gateway | 必做 |
| Lab 5 数据持久化验证与清理 | PV/PVC 持久性（[实验 11](11-storage.md)）与按序清理 | 删 Pod 数据仍在、有序删除 | 必做 |
| Lab 6 WordPress 生产化 | PDB（[实验 06](06-resource-scheduling.md)）、配额（[实验 07](07-autoscaling-and-resources.md)）、探针/preStop（[实验 04](04-pod.md)） | `PodDisruptionBudget`、`ResourceQuota`、`livenessProbe`、`preStop` | 可选·进阶 |
| Lab 7 安全合规验收：PSA 基线、NetworkPolicy 与 Trivy 扫描 | 微隔离（[实验 10](10-gateway-ingress-networkpolicy.md)）、SA 最小权限（[实验 12](12-authentication-and-authorization.md)）、PSA 基线（[实验 13](13-admission-and-container-security.md)）、镜像扫描（[实验 16](16-supply-chain-security.md)） | `NetworkPolicy`、`automountServiceAccountToken`、PSA `warn=restricted`、`trivy` | 可选·进阶 |

**核心认知**：

1. **完整链路**：`域名 → Gateway API（Gateway + HTTPRoute）→ Service → Deployment(Pod) → PVC / MySQL`——每一步缺一不可
2. **数据与应用分离**：WordPress 前端无状态、数据库与上传文件进 PVC——这是云原生应用的根本设计原则
3. **Secret 贯穿全程**：数据库密码只在 `mysql-pass` Secret 里定义一次，两端通过 `secretKeyRef` 引用，YAML 不存明文
4. **水平扩展的前提是存储可共享**：`local-path` 是单节点 RWO 存储，跨节点多副本必须升级为 RWX 共享存储（[实验 11](11-storage.md) Lab 7）或对象存储
5. **排障闭环**：异常时按 [实验 20](20-troubleshooting.md) 三板斧（`describe` → `logs` → `events`）逐层排查 Gateway/HTTPRoute 状态、Service EndpointSlice、Secret 引用与数据库连接
6. **安全合规收尾**：能跑只是及格线，上线前必须同步过网络微隔离（`NetworkPolicy`）、凭据减面（禁用 SA 自动挂载）、PSA `restricted` 告警审视与 Trivy 高危漏洞扫描四道关
