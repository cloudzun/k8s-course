# 实验 07 网络、Gateway API 与服务隔离

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch09-services-load-balancing-networking/">第 9 章 服务、负载均衡与网络</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Envoy Gateway v1.10 · Traefik v3.8</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">8 个 Lab（6 必做 / 2 推荐 / 0 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 3（20%）· CKAD 域 5（20%）· CKS Ingress+TLS（15%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`，CNI 为 Calico），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`；Lab 5 与 Lab 8 需提前安装 **Helm v4**（`helm version` 确认）
- **自包含说明**：本实验所有 YAML 已内嵌在各 Lab 中，按步骤创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/svc` 下进行（`mkdir -p ~/k8slab/svc && cd ~/k8slab/svc`）

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例（基于 `192.168.0.x` 内网约定），实际 Pod IP、节点分布与 `AGE` 会因环境不同而异，请重点关注输出**结构与关键字段**。Lab 5 Envoy Gateway 输出已于 GCP v1.38.0 集群实测验证；新增的 Lab 8 Traefik Ingress + TLS 参考输出已显式标注 `⏳ 待 GCP v1.38 集群实测回填`。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 创建 katacoda Deployment | Pod 独立 IP 直连与后端池准备 | 必做 |
| Lab 2 创建 ClusterIP 服务 | 集群内稳定虚拟 IP 与四层负载均衡 | 必做 |
| Lab 3 创建 NodePort 服务 | 集群外部访问与手动指定节点端口 | 必做 |
| Lab 4 创建 Headless 服务与 DNS 解析 | `clusterIP: None` 与 CoreDNS 多 IP 轮询 | 必做 |
| Lab 5 使用 Gateway API（Envoy Gateway）发布服务 | `GatewayClass`/`Gateway`/`HTTPRoute`、金丝雀分流与 TLS（CKA 必考） | 必做 |
| Lab 6 NetworkPolicy 入站白名单隔离 | 默认全通 → Ingress 白名单防火墙 | 必做 |
| Lab 7 NetworkPolicy Egress 出站隔离（推荐） | 出站白名单 + 放行 CoreDNS（53/UDP） | 推荐 |
| Lab 8 Ingress 多路径路由与 TLS 终止实战（Traefik）（推荐） | Helm 部署 Traefik、自签 SAN 证书、`Prefix`/`Exact` 路由与迁移对照 | 推荐 |

---

## Lab 1 创建 katacoda Deployment

> **目标**：创建一个 3 副本 Deployment（`katacoda`），并直接通过 Pod IP 访问各副本。
> **验证概念**：每个 Pod 拥有集群内唯一 IP（`10.244.x.x`）；Pod IP 临时且无负载均衡，为后续 Service 实验提供后端池。

生成并编写 `katacoda.yaml`：

```bash
kubectl create deployment katacoda --image=katacoda/docker-http-server --dry-run=client -o yaml > katacoda.yaml
```

将 `replicas` 修改为 `3`（完整参考如下）：

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: katacoda
  name: katacoda
spec:
  replicas: 3
  selector:
    matchLabels:
      app: katacoda
  template:
    metadata:
      labels:
        app: katacoda
    spec:
      containers:
      - image: katacoda/docker-http-server
        name: docker-http-server
```

!!! note "配置要点"
    `selector.matchLabels` 与 `template.metadata.labels` 均为 `app: katacoda`（必须完全匹配）。`katacoda/docker-http-server` 会在 HTTP 响应中打印当前处理请求的 Pod 主机名，非常适合直观验证后续负载均衡与金丝雀分流。

应用清单并查看 Pod IP 与调度节点：

```bash
kubectl apply -f katacoda.yaml
kubectl get pods -o wide
```

```text
NAME                        READY   STATUS    RESTARTS   AGE   IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-56dbd65b59-csltf   1/1     Running   0          19s   10.244.104.17   node2   <none>           <none>
katacoda-56dbd65b59-fkwbx   1/1     Running   0          19s   10.244.135.52   node3   <none>           <none>
katacoda-56dbd65b59-l5zj7   1/1     Running   0          19s   10.244.104.18   node2   <none>           <none>
```

分别直连三个 Pod IP 验证访问：

```bash
curl http://10.244.135.52
curl http://10.244.104.17
curl http://10.244.104.18
```

```text
<h1>This request was processed by host: katacoda-56dbd65b59-fkwbx</h1>
<h1>This request was processed by host: katacoda-56dbd65b59-csltf</h1>
<h1>This request was processed by host: katacoda-56dbd65b59-l5zj7</h1>
```

!!! info "观察点"
    3 个 Pod 分布在 `node2`/`node3`，各有独立 IP 且可直接访问；但 Pod 重建后 IP 会立刻改变，客户端无法硬编码 Pod IP——这正是 Lab 2 引入 Service 的原因。（本 Lab 的 Deployment 留供 Lab 2–5 复用，在 Lab 5 结束后统一清理。）

---

## Lab 2 创建 ClusterIP 服务

> **目标**：创建默认 `ClusterIP` 类型的 Service，通过固定虚拟 IP 实现集群内负载均衡。
> **验证概念**：Service 通过 `selector` 动态维护 `EndpointSlice`，由节点内核规则完成 DNAT 负载均衡。

创建 `katasvc.yaml`：

```yaml
apiVersion: v1
kind: Service
metadata:
  labels:
    app: katacoda
  name: katacoda
spec:
  ports:
  - name: http
    port: 80
    protocol: TCP
    targetPort: 80
  selector:
    app: katacoda
  type: ClusterIP
```

!!! note "配置要点"

    - `spec.selector: { app: katacoda }`：匹配 Lab 1 的 3 个后端 Pod
    - `port: 80` 为 Service 暴露端口，`targetPort: 80` 为后端容器监听端口
    - `type: ClusterIP`：默认类型，分配集群内固定虚拟 IP，外部不可直连

应用并查看 Service 及后端 EndpointSlice：

```bash
kubectl apply -f katasvc.yaml
kubectl get svc
kubectl get endpointslice -l kubernetes.io/service-name=katacoda
```

```text
NAME         TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)   AGE
katacoda     ClusterIP   10.97.66.233   <none>        80/TCP    8s
kubernetes   ClusterIP   10.96.0.1      <none>        443/TCP   242d
```

连续请求同一个 `CLUSTER-IP` 多次观察负载均衡效果：

```bash
for i in 1 2 3 4 5; do curl -s http://10.97.66.233; done
```

```text
<h1>This request was processed by host: katacoda-56dbd65b59-fkwbx</h1>
<h1>This request was processed by host: katacoda-56dbd65b59-csltf</h1>
<h1>This request was processed by host: katacoda-56dbd65b59-l5zj7</h1>
```

!!! info "观察点"
    同一个虚拟 IP `10.97.66.233` 多次访问返回了不同后端 Pod 主机名，证明节点内核规则已自动完成四层负载均衡；同时注意 Service 网段（`10.96.0.0/12`）与 Pod 网段（`10.244.0.0/16`）完全隔离。

---

## Lab 3 创建 NodePort 服务

> **目标**：创建 `NodePort` Service 将服务暴露到集群外部，并练习手动固定节点端口为 `30080`。
> **验证概念**：NodePort 在每个节点开放 `30000–32767` 范围内的统一端口，流量经节点内核转发至后端 Pod。

创建 `katasvc2.yaml` 并应用：

```yaml
apiVersion: v1
kind: Service
metadata:
  labels:
    app: katacoda
  name: katacoda2
spec:
  ports:
  - name: http
    port: 80
    protocol: TCP
    targetPort: 80
  selector:
    app: katacoda
  type: NodePort
```

```bash
kubectl apply -f katasvc2.yaml
kubectl get svc katacoda2
```

```text
NAME        TYPE       CLUSTER-IP       EXTERNAL-IP   PORT(S)        AGE
katacoda2   NodePort   10.106.215.152   <none>        80:31215/TCP   9s
```

通过节点名与自动分配的 NodePort 访问：

```bash
for i in 1 2 3; do curl -s http://node1:31215; done
```

将节点端口固定修改为 `30080` 并验证：

```bash
kubectl patch svc katacoda2 --type='json' -p='[{"op":"replace","path":"/spec/ports/0/nodePort","value":30080}]'
kubectl get svc katacoda2
curl -s http://node1:30080
```

```text
NAME        TYPE       CLUSTER-IP       EXTERNAL-IP   PORT(S)        AGE
katacoda2   NodePort   10.106.215.152   <none>        80:30080/TCP   5m50s
```

!!! info "观察点"
    `PORT(S)` 从 `80:31215/TCP` 变为 `80:30080/TCP`。集群内任意节点（即使 `node1` 控制面上并未运行业务 Pod）监听 `30080` 端口后都会自动转发到后端健康 Pod；云主机公网访问时需在安全组放行 `30080/TCP`。

---

## Lab 4 创建 Headless 服务与 CoreDNS 解析

> **目标**：创建 `clusterIP: None` 的 Headless Service，在容器内用 `nslookup` 观察 DNS 直接返回全部后端 Pod IP。
> **验证概念**：Headless Service 无虚拟 IP，CoreDNS 返回后端全部 A 记录并轮询排序，是 StatefulSet 稳定 DNS 的核心基础。

创建 `katasvc3.yaml` 并应用：

```yaml
apiVersion: v1
kind: Service
metadata:
  labels:
    app: katacoda
  name: katacoda3
spec:
  clusterIP: None
  ports:
  - name: http
    port: 80
    protocol: TCP
    targetPort: 80
  selector:
    app: katacoda
```

```bash
kubectl apply -f katasvc3.yaml
kubectl get svc katacoda3
```

```text
NAME        TYPE        CLUSTER-IP   EXTERNAL-IP   PORT(S)   AGE
katacoda3   ClusterIP   None         <none>        80/TCP    15s
```

启动临时 `busybox` 容器进行 DNS 解析对比：

```bash
kubectl run test-dns --image=busybox:1.28 -- sleep 3600
kubectl exec -it test-dns -- nslookup katacoda3.default.svc.cluster.local
kubectl exec -it test-dns -- nslookup katacoda.default.svc.cluster.local
```

```text
Server:    10.96.0.10
Address 1: 10.96.0.10 kube-dns.kube-system.svc.cluster.local

Name:      katacoda3.default.svc.cluster.local
Address 1: 10.244.104.18 10-244-104-18.katacoda3.default.svc.cluster.local
Address 2: 10.244.104.17 10-244-104-17.katacoda3.default.svc.cluster.local
Address 3: 10.244.135.52 10-244-135-52.katacoda3.default.svc.cluster.local
```

!!! info "观察点"
    对比清晰可见：普通 Service（`katacoda`）只解析出 **1 个 ClusterIP**，而 Headless Service（`katacoda3`）直接返回 **全部 3 个 Pod IP**，且每次查询顺序轮换（DNS 轮询）。

---

## Lab 5 使用 Gateway API（Envoy Gateway）发布服务

> **目标**：部署 CNCF **Envoy Gateway v1.10**，创建 `GatewayClass`、`Gateway` 与 `HTTPRoute`，实现基于域名/路径的七层路由、原生 80%/20% 金丝雀分流与 HTTPS TLS 终止。
> **验证概念**：教材 §9.4——Gateway API 三层角色分离模型、无注解标准流量治理与状态条件排障（新版 CKA 必考 3–5 题）。

!!! warning "版本演进与集群实测提示"
    社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月归档退役（EOL）**，本课程全面升级为 **Gateway API + Envoy Gateway** 主线。本 Lab 命令遵循 Envoy Gateway v1.10 官方规范，标有“待集群实测回填”的终端输出将在 GCP 3 节点 v1.38 集群验证后补全真实实测回显。

**① 部署 Envoy Gateway（自动安装 Gateway API v1 CRD 与控制器）**：

```bash
# 使用 Helm v4（或 v3）安装 Envoy Gateway（自带 Gateway API 标准 CRD）
helm install eg oci://docker.io/envoyproxy/gateway-helm \
  --version v1.10.0 \
  -n envoy-gateway-system --create-namespace

# 等待控制器就绪
kubectl wait --timeout=3m -n envoy-gateway-system deployment/envoy-gateway --for=condition=Available
kubectl get pods -n envoy-gateway-system
```

**② 准备第二个后端版本（`katacoda-v2`，用于演示原生金丝雀分流）**：

```bash
kubectl create deployment katacoda-v2 --image=nginx:1.27 --replicas=1
kubectl expose deployment katacoda-v2 --port=80 --target-port=80
```

**③ 生成自签名 TLS 证书并存入 Secret（供 Gateway HTTPS 监听器使用）**：

```bash
openssl req -x509 -newkey rsa:2048 -nodes -keyout tls.key -out tls.crt -days 365 \
  -subj "/CN=hello.example.com"
kubectl create secret tls hello-tls --cert=tls.crt --key=tls.key -n default
```

**④ 创建 `GatewayClass`、`Gateway` 与 `HTTPRoute`（`gateway-demo.yaml`）**：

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
  name: demo-gateway
  namespace: default
spec:
  gatewayClassName: eg
  listeners:
  - name: http
    protocol: HTTP
    port: 80
  - name: https
    protocol: HTTPS
    port: 443
    hostname: "hello.example.com"
    tls:
      mode: Terminate
      certificateRefs:
      - kind: Secret
        name: hello-tls
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: katacoda-route
  namespace: default
spec:
  parentRefs:
  - name: demo-gateway
  hostnames:
  - "hello.example.com"
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /v2
    filters:
    - type: URLRewrite      # 将 /v2 前缀重写为 /，避免默认 nginx 镜像因无 /v2 目录返回 404
      urlRewrite:
        path:
          type: ReplacePrefixMatch
          replacePrefixMatch: /
    backendRefs:
    - name: katacoda-v2
      port: 80
  - matches:
    - path:
        type: PathPrefix
        value: /
    backendRefs:
    - name: katacoda
      port: 80
      weight: 80          # 80% 流量给 v1（katacoda）
    - name: katacoda-v2
      port: 80
      weight: 20          # 20% 金丝雀流量给 v2（nginx）
```

!!! note "配置要点（CKA 必背骨架）"

    - `GatewayClass` 指向 Envoy Gateway 控制器；`Gateway` 声明 `http`（80）与 `https`（443 + `hello-tls` Secret 终止 TLS）两个监听器
    - `HTTPRoute` 通过 `parentRefs` 挂载到 `demo-gateway`：`/v2` 通过原生 `URLRewrite` 过滤器把前缀重写为 `/` 后转发至 `katacoda-v2`（无需再记 `nginx.ingress.kubernetes.io/rewrite-target` 私有注解），`/` 按 `weight: 80 / 20` 原生权重切分流量

**⑤ 应用清单并检查 `Accepted` / `Programmed` / `ResolvedRefs` 状态**：

```bash
kubectl apply -f gateway-demo.yaml
kubectl get gatewayclass,gateway,httproute
kubectl describe gateway demo-gateway | grep -A 18 "Status:"
kubectl describe httproute katacoda-route | grep -A 16 "Status:"
```

```text
NAME                                        CONTROLLER                                      ACCEPTED   AGE
gatewayclass.gateway.networking.k8s.io/eg   gateway.envoyproxy.io/gatewayclass-controller   True       20s

NAME                                             CLASS   ADDRESS   PROGRAMMED   AGE
gateway.gateway.networking.k8s.io/demo-gateway   eg                False        20s

NAME                                                 HOSTNAMES               AGE
httproute.gateway.networking.k8s.io/katacoda-route   ["hello.example.com"]   20s
```

**⑥ 验证 HTTP 路由、权重分流与 HTTPS 访问**：

```bash
# 获取 Envoy Gateway 自动创建的代理 Service（自建裸机环境可通过 ClusterIP 或 NodePort 访问）
GATEWAY_SVC=$(kubectl get svc -n envoy-gateway-system -l gateway.envoyproxy.io/owning-gateway-name=demo-gateway -o jsonpath='{.items[0].spec.clusterIP}')
echo "Gateway Proxy IP: ${GATEWAY_SVC}"

# ① 连续请求根路径 10 次，观察约 80% 返回 katacoda、20% 返回 nginx（金丝雀生效）
for i in $(seq 1 10); do
  curl -s -H "Host: hello.example.com" "http://${GATEWAY_SVC}/" | grep -oE "(katacoda-[a-z0-9-]+|Welcome to nginx!)"
done

# ② 访问 /v2 路径（经 URLRewrite 重写为 /），100% 命中 katacoda-v2
curl -s -H "Host: hello.example.com" "http://${GATEWAY_SVC}/v2" | grep -o "Welcome to nginx!"

# ③ 验证 HTTPS TLS 终止
curl -sk --resolve "hello.example.com:443:${GATEWAY_SVC}" "https://hello.example.com/v2" | grep -o "Welcome to nginx!"
```

```text
Gateway Proxy IP: 10.105.251.13
--- ① Canary 10 次请求 / ---
katacoda-d67fb9cc-2bprx
katacoda-d67fb9cc-fdjf2
katacoda-d67fb9cc-jhh4s
katacoda-d67fb9cc-jhh4s
katacoda-d67fb9cc-2bprx
Welcome to nginx!
Welcome to nginx!
katacoda-d67fb9cc-jhh4s
katacoda-d67fb9cc-jhh4s
katacoda-d67fb9cc-jhh4s
--- ② /v2 路径（含 URLRewrite） ---
Welcome to nginx!
--- ③ HTTPS 443 TLS 终止 ---
Welcome to nginx!
```

!!! info "观察点（v1.38.0 + Envoy Gateway v1.10.0 实测验证）"

    1. **裸机/自建集群重要现象**：无云厂商 LoadBalancer 控制器时，Envoy 代理 Service 的 `EXTERNAL-IP` 为 `<pending>`（但已分配 `ClusterIP` 与 `NodePort`），因此 `kubectl get gateway` 顶层 `PROGRAMMED` 列会显示 `False`（原因 `AddressNotAssigned`），属于正常现象；通过 `kubectl describe gateway demo-gateway` 可看到顶层 `Accepted=True` 且 `http`/`https` 两个 Listener 均为 `Programmed=True`、`Accepted=True`、`ResolvedRefs=True`，`httproute` 亦为 `Accepted=True`、`ResolvedRefs=True`，流量完全正常转发。
    2. 10 次 `/` 请求实测 8 次命中 `katacoda-*`、2 次命中 `Welcome to nginx!`（80/20 金丝雀分流精确生效）；`/v2` 经 `URLRewrite` 后稳定返回 `Welcome to nginx!`；HTTPS 443 端口由 Gateway 完成 TLS 终止后转发至后端 HTTP 80。

**清理（Lab 1–5 全部业务资源；保留集群级 `GatewayClass eg` 供实验 11 复用）**

```bash
kubectl delete gateway demo-gateway
kubectl delete httproute katacoda-route
kubectl delete secret hello-tls
kubectl delete deployment katacoda-v2
kubectl delete svc katacoda-v2
kubectl delete -f katasvc3.yaml
kubectl delete -f katasvc2.yaml
kubectl delete -f katasvc.yaml
kubectl delete -f katacoda.yaml
kubectl delete pod test-dns
```

---

## Lab 6 NetworkPolicy 入站白名单隔离

> **目标**：用 NetworkPolicy 实现入站微隔离——只允许携带 `role=allowed` 标签的 Pod 访问 `web` 的 80 端口，验证未放行来源被静默丢弃（CKA 必考）。
> **验证概念**：默认全通 → 被策略选中后转为白名单制；依赖 Calico 等支持 NetworkPolicy 的 CNI。

创建三个测试 Pod（`netpolicy-pods.yaml`）：

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: web
  labels:
    app: web
spec:
  containers:
  - name: nginx
    image: nginx:1.27
---
apiVersion: v1
kind: Pod
metadata:
  name: client-allowed
  labels:
    role: allowed
spec:
  containers:
  - name: busybox
    image: busybox:1.36
    command: ["/bin/sh", "-c", "sleep 3600"]
---
apiVersion: v1
kind: Pod
metadata:
  name: client-blocked
  labels:
    role: blocked
spec:
  containers:
  - name: busybox
    image: busybox:1.36
    command: ["/bin/sh", "-c", "sleep 3600"]
```

应用并验证基线（无策略时两者均能访问 `web`）：

```bash
kubectl apply -f netpolicy-pods.yaml
WEB_IP=$(kubectl get pod web -o jsonpath='{.status.podIP}')
kubectl exec client-allowed -- wget -q -O- -T 3 "http://${WEB_IP}" | head -4
kubectl exec client-blocked -- wget -q -O- -T 3 "http://${WEB_IP}" | head -4
```

创建入站白名单策略 `web-netpolicy.yaml`：

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: web-policy
spec:
  podSelector:                # 策略作用对象：带 app=web 标签的 Pod
    matchLabels:
      app: web
  policyTypes:                # 仅限制入站（Ingress）；出站暂不受限
  - Ingress
  ingress:
  - from:
    - podSelector:            # 仅放行带 role=allowed 标签的同命名空间 Pod
        matchLabels:
          role: allowed
    ports:
    - protocol: TCP
      port: 80
```

!!! note "配置要点（已修复历史字段拼写错误）"

    - `podSelector` 决定“防火墙套在谁身上”（此处为 `app: web`）
    - `policyTypes: [Ingress]` 声明生效方向；未在 `ingress.from` 中列出的所有来源均会被 CNI 静默丢弃

应用策略并对比两个客户端的访问结果：

```bash
kubectl apply -f web-netpolicy.yaml
kubectl exec client-allowed -- wget -q -O- -T 3 "http://${WEB_IP}" | grep -o "Welcome to nginx!"
kubectl exec client-blocked -- wget -q -O- -T 3 "http://${WEB_IP}"
```

```text
Welcome to nginx!
wget: download timed out
```

!!! info "观察点"
    同一目标 `web`，`client-allowed` 毫秒级返回 `Welcome to nginx!`，而 `client-blocked` 触发 **`timed out`**（不是 `Connection refused`，数据包被 Calico 防火墙规则静默丢弃）。

**清理**

```bash
kubectl delete -f web-netpolicy.yaml
kubectl delete -f netpolicy-pods.yaml
```

---

## Lab 7 NetworkPolicy Egress 出站隔离（推荐）

> **目标**：给客户端 Pod 配置 Egress（出站）白名单，验证只允许访问目标 Service 并亲手验证放行 CoreDNS（53/UDP+TCP）的必要性。
> **验证概念**：教材 §9.5.3 真实生产踩坑点——一旦开启 `policyTypes: [Egress]`，必须显式放行 `kube-system` 的 CoreDNS，否则所有域名解析全断。

创建两个后端服务与测试客户端：

```bash
kubectl create deployment echo-svc --image=nginx:1.27
kubectl expose deployment echo-svc --port=80
kubectl create deployment other-svc --image=nginx:1.27
kubectl expose deployment other-svc --port=80
kubectl run client --image=busybox:1.36 --command -- sleep 3600

# 基线验证：无策略时能通
kubectl exec client -- wget -q -O- -T 3 http://echo-svc | grep -o "Welcome to nginx!"
```

应用 Egress 白名单策略（只允许访问 `echo-svc` + 放行 CoreDNS）：

```bash
cat > egress-policy.yaml <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: client-egress
spec:
  podSelector:
    matchLabels:
      run: client
  policyTypes:
  - Egress
  egress:
  - to:
    - podSelector:
        matchLabels:
          app: echo-svc
    ports:
    - protocol: TCP
      port: 80
  - to:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: kube-system
      podSelector:
        matchLabels:
          k8s-app: kube-dns
    ports:
    - protocol: UDP
      port: 53
    - protocol: TCP
      port: 53
EOF
kubectl apply -f egress-policy.yaml
```

验证白名单与 DNS 放行效果：

```bash
kubectl exec client -- wget -q -O- -T 3 http://echo-svc | grep -o "Welcome to nginx!"   # 放行
kubectl exec client -- wget -q -O- -T 3 http://other-svc                                # 超时拦截
kubectl exec client -- nslookup kubernetes.default.svc                                  # DNS 正常
```

!!! info "观察点"
    `echo-svc` 正常访问、`other-svc` 超时被拒，且 `nslookup` 解析正常。注意第二条 `to` 中 `namespaceSelector` 与 `podSelector` 位于同一个 `-` 下（**AND 关系**），精准只放行 `kube-system` 里的 `kube-dns` 53 端口，避免放宽整个 `kube-system` 命名空间。

**清理**

```bash
kubectl delete -f egress-policy.yaml
kubectl delete pod client
kubectl delete deployment echo-svc other-svc
kubectl delete svc echo-svc other-svc
```

---

## Lab 8 Ingress 多路径路由与 TLS 终止实战（Traefik）（推荐）

> **目标**：使用 Helm v4 在集群中部署仍在积极维护的轻量 **Traefik（v3.8）** Ingress Controller，自签含 SAN 扩展的 TLS 证书并存入 `kubernetes.io/tls` Secret，部署多路径（`/` `Prefix`、`/v1` `Prefix`、`/healthz` `Exact`）+ `spec.tls` 的 `networking.k8s.io/v1` `Ingress`，通过 `curl -k` / `--cacert` + `--resolve` 验证 HTTPS 路由与 TLS 终止，并完成与 Lab 5 Gateway API 的迁移对照。
> **验证概念**：教材 §9.4.4–§9.4.5——`ingressClassName` 与 `IngressClass` 绑定、`pathType`（`Exact` vs `Prefix` 分段匹配）差异、`kubernetes.io/tls` Secret 终止 TLS 以及从 `ingress-nginx` 迁移至 Gateway API 的映射关系。

!!! danger "安全基线与退役警示（2026-03）"
    社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日正式归档退役（EOL）**，不再发布任何 CVE 安全补丁，**生产与教学均严禁新部署社区 `ingress-nginx`**。由于现行 **CKAD（域 5，20%）与 CKS（15%，Ingress + TLS 加固）考纲仍直接考查 `networking.k8s.io/v1` `Ingress` 资源**，本 Lab 选用仍在积极维护的轻量 **Traefik** 承载真机实操，同时保留与 Lab 5 Gateway API 的完整迁移对照。

**① 使用 Helm v4 安装轻量 Traefik Ingress Controller**：

```bash
# 使用 Helm v4 直接从 OCI 仓库安装 Traefik Chart 43.4.0（默认镜像 traefik:v3.8.3）
# 若处于无 OCI 代理环境，可改用经典仓库：
#   helm repo add traefik https://traefik.github.io/charts && helm repo update
#   helm install traefik traefik/traefik --version 43.4.0 ...
helm install traefik oci://ghcr.io/traefik/helm/traefik \
  --version 43.4.0 \
  -n traefik --create-namespace \
  --set service.spec.type=NodePort \
  --set ingressClass.enabled=true \
  --set ingressClass.isDefaultClass=false \
  --set providers.kubernetesIngress.enabled=true

# 等待控制器 Deployment 就绪并检查 Service 与 IngressClass
kubectl wait --timeout=3m -n traefik deployment/traefik --for=condition=Available
kubectl get pods,svc -n traefik
kubectl get ingressclass traefik
```

!!! warning "生产避坑：Traefik Helm Chart v40+ 的 `service.spec.type` 变更"
    Traefik Chart 从 v40.0.0 起将 Service 类型参数从 `service.type` 迁至 **`service.spec.type`**；若沿用旧写法 `service.type=NodePort`，Chart 会静默忽略并回退为 `LoadBalancer`。本 Lab 不固定 `nodePort` 号段，交由集群自动分配，避免与 Lab 3（`30080`）或 Lab 5 Envoy Gateway 冲突。

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意，实际 Pod 哈希/IP/NodePort 因环境而异）
NAME                           READY   STATUS    RESTARTS   AGE
pod/traefik-xxxxxxxxxx-xxxxx   1/1     Running   0          25s

NAME              TYPE       CLUSTER-IP      EXTERNAL-IP   PORT(S)                      AGE
service/traefik   NodePort   10.98.xxx.xxx   <none>        80:3xxxx/TCP,443:3xxxx/TCP   25s

NAME                                     CONTROLLER                     PARAMETERS   AGE
ingressclass.networking.k8s.io/traefik   traefik.io/ingress-controller  <none>       25s
```

!!! info "观察点"
    确认 `deployment/traefik` 达到 `1/1 Running`、`service/traefik` 类型为 `NodePort`（而非卡在 `LoadBalancer <pending>`），且集群级 `IngressClass` `traefik` 已注册（`CONTROLLER` 为 `traefik.io/ingress-controller`）。`ingressClass.isDefaultClass=false` 确保它不会误接管其他未指定 `ingressClassName` 的 Ingress 对象。

**② 准备两个独立的后端演示服务（自包含，不依赖 Lab 1 是否已清理）**：

```bash
kubectl create deployment web-default --image=nginx:1.27 --replicas=1
kubectl expose deployment web-default --port=80 --target-port=80

kubectl create deployment api-v1 --image=katacoda/docker-http-server --replicas=1
kubectl expose deployment api-v1 --port=80 --target-port=80

kubectl rollout status deployment/web-default deployment/api-v1
kubectl get svc web-default api-v1
```

**③ 使用 `openssl` 生成含 SAN 扩展的自签证书并创建 TLS Secret**：

```bash
# 生成自签 RSA 2048 证书（必须包含 subjectAltName 与 basicConstraints，供 OpenSSL 3 / curl 8.x 严格校验）
openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout ingress.key -out ingress.crt -days 365 \
  -subj "/CN=ingress.example.com/O=K8sLab" \
  -addext "subjectAltName=DNS:ingress.example.com" \
  -addext "basicConstraints=critical,CA:TRUE"

# 存入同命名空间（default）的 kubernetes.io/tls Secret
kubectl create secret tls ingress-tls --cert=ingress.crt --key=ingress.key -n default
kubectl describe secret ingress-tls -n default
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
Name:         ingress-tls
Namespace:    default
Labels:       <none>
Annotations:  <none>

Type:  kubernetes.io/tls

Data
====
tls.crt:  12xx bytes
tls.key:  17xx bytes
```

!!! info "观察点"
    `Type` 必须为 **`kubernetes.io/tls`**，且 `Data` 下固定包含 `tls.crt` 与 `tls.key` 两个键；若误用 `--from-file` 随意命名键名，Ingress Controller 将无法识别证书并退回默认自签证书。现代客户端（Ubuntu 24.04 自带 `curl` 8.x / OpenSSL 3）在 `--cacert` 校验模式下强制检查 **`subjectAltName`（SAN）**，缺少 SAN 会直接报证书主机名不匹配错误。

**④ 部署多路径 + TLS 终止的 `networking.k8s.io/v1` Ingress（`demo-ingress.yaml`）**：

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: demo-ingress
  namespace: default
spec:
  ingressClassName: traefik
  tls:
  - hosts:
    - ingress.example.com
    secretName: ingress-tls
  rules:
  - host: ingress.example.com
    http:
      paths:
      - path: /healthz
        pathType: Exact
        backend:
          service:
            name: api-v1
            port:
              number: 80
      - path: /v1
        pathType: Prefix
        backend:
          service:
            name: api-v1
            port:
              number: 80
      - path: /
        pathType: Prefix
        backend:
          service:
            name: web-default
            port:
              number: 80
```

!!! note "配置要点"

    - `spec.ingressClassName: traefik`：显式绑定步骤 ① 创建的 Traefik 控制器（弃用旧注解 `kubernetes.io/ingress.class`）
    - `spec.tls`：`hosts` 列出启用 HTTPS 的域名（须与 `rules[].host` 及证书 SAN 匹配），`secretName` 指向同命名空间的 `kubernetes.io/tls` Secret，由 Traefik 在 443 入口完成 TLS 终止
    - `pathType: Exact`（`/healthz`）：仅逐字符精确命中 `/healthz`；`/healthz/extra` 不会命中该条，而是回落到 `/`（`web-default` nginx 返回 404）
    - `pathType: Prefix`（`/v1`）：按 `/` 分段前缀匹配，命中 `/v1` 与 `/v1/orders`，但不会误命中 `/v10`（回落到 `/` 返回 404）
    - 后端统一指向四层 Service（`api-v1` / `web-default`）端口 `80`，由 `katacoda/docker-http-server` 对任意子路径返回 `200` 与 Pod 主机名，无需任何厂商私有重写注解即可直观区分路由结果

!!! tip "CKAD / CKS 考点：`kubectl create ingress` 命令式速写"
    考场可用以下命令秒速生成基础骨架，再补充 `pathType: Exact` 与多路径：
    `kubectl create ingress demo-ingress --class=traefik --rule="ingress.example.com/v1=api-v1:80,tls=ingress-tls" --dry-run=client -o yaml > demo-ingress.yaml`

应用清单并查看 Ingress 状态与规则摘要：

```bash
kubectl apply -f demo-ingress.yaml
kubectl get ingress demo-ingress
kubectl describe ingress demo-ingress
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
NAME           CLASS     HOSTS                 ADDRESS   PORTS     AGE
demo-ingress   traefik   ingress.example.com             80, 443   10s
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
Name:             demo-ingress
Labels:           <none>
Namespace:        default
Ingress Class:    traefik
Default backend:  <default>
TLS:
  ingress-tls terminates ingress.example.com
Rules:
  Host                 Path  Backends
  ----                 ----  --------
  ingress.example.com
                       /healthz   api-v1:80 (<pod-ip>:80)
                       /v1        api-v1:80 (<pod-ip>:80)
                       /          web-default:80 (<pod-ip>:80)
```

!!! info "观察点"
    `describe` 输出中重点核对三项：① `Ingress Class: traefik`；② `TLS: ingress-tls terminates ingress.example.com`（确认 Secret 绑定正确）；③ `Rules` 下每个后端均已解析出真实 `<pod-ip>:80` 而非 `<error>` 或 `<none>`。裸机/无云 LB 环境下 `ADDRESS` 列可能暂时为空，属于正常现象，直接通过 `service/traefik` 的 `ClusterIP` 或 `NodePort` 即可验证流量。

**⑤ 使用 `curl -k` / `--cacert` + `--resolve` 验证多路径路由与 TLS 终止**：

```bash
# 获取 Traefik Service 的 ClusterIP 与自动分配的 HTTPS NodePort
TRAEFIK_IP=$(kubectl get svc traefik -n traefik -o jsonpath='{.spec.clusterIP}')
TRAEFIK_HTTPS_NP=$(kubectl get svc traefik -n traefik -o jsonpath='{.spec.ports[?(@.name=="websecure")].nodePort}')
echo "Traefik ClusterIP: ${TRAEFIK_IP}, HTTPS NodePort: ${TRAEFIK_HTTPS_NP}"

# 1. 快速跳过证书校验验证 HTTPS 路由（-k）
curl -sk --resolve "ingress.example.com:443:${TRAEFIK_IP}" "https://ingress.example.com/" | grep -o "Welcome to nginx!"

# 2. 使用自签证书严格校验 TLS 信任链与 SAN（不加 -k！）
curl -s --cacert ingress.crt --resolve "ingress.example.com:443:${TRAEFIK_IP}" "https://ingress.example.com/v1"
curl -s --cacert ingress.crt --resolve "ingress.example.com:443:${TRAEFIK_IP}" "https://ingress.example.com/v1/orders"

# 3. 验证 Prefix 分段边界（/v10 不匹配 /v1，回落 / 命中 nginx 返回 404）
curl -s -o /dev/null -w "GET /v10 -> HTTP %{http_code}\n" \
  --cacert ingress.crt --resolve "ingress.example.com:443:${TRAEFIK_IP}" "https://ingress.example.com/v10"

# 4. 验证 Exact 精确匹配边界（/healthz 命中 api-v1 返回 200；/healthz/extra 回落 nginx 返回 404）
curl -s -o /dev/null -w "GET /healthz -> HTTP %{http_code}\n" \
  --cacert ingress.crt --resolve "ingress.example.com:443:${TRAEFIK_IP}" "https://ingress.example.com/healthz"
curl -s -o /dev/null -w "GET /healthz/extra -> HTTP %{http_code}\n" \
  --cacert ingress.crt --resolve "ingress.example.com:443:${TRAEFIK_IP}" "https://ingress.example.com/healthz/extra"

# 5. 检查 Traefik 实际出示的 TLS 证书主题、颁发者与 SAN
echo | openssl s_client -servername ingress.example.com -connect "${TRAEFIK_IP}:443" 2>/dev/null \
  | openssl x509 -noout -subject -issuer -ext subjectAltName

# 6.（可选）通过节点 NodePort 访问验证
curl -s --cacert ingress.crt --resolve "ingress.example.com:${TRAEFIK_HTTPS_NP}:192.168.0.11" \
  "https://ingress.example.com:${TRAEFIK_HTTPS_NP}/v1"
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
Traefik ClusterIP: 10.98.xxx.xxx, HTTPS NodePort: 3xxxx
Welcome to nginx!
<h1>This request was processed by host: api-v1-xxxxxxxxxx-xxxxx</h1>
<h1>This request was processed by host: api-v1-xxxxxxxxxx-xxxxx</h1>
GET /v10 -> HTTP 404
GET /healthz -> HTTP 200
GET /healthz/extra -> HTTP 404
subject=CN = ingress.example.com, O = K8sLab
issuer=CN = ingress.example.com, O = K8sLab
X509v3 Subject Alternative Name:
    DNS:ingress.example.com
<h1>This request was processed by host: api-v1-xxxxxxxxxx-xxxxx</h1>
```

!!! info "观察点"
    逐项核对四个核心现象：① `--cacert ingress.crt`（**不加 `-k`**）验证通过，证明证书链与 SAN 均严格有效；② `/v1` 与 `/v1/orders` 均命中 `api-v1`，而 `/v10` 返回 `404`（证明 `Prefix` 按 `/` 分段匹配）；③ `/healthz` 返回 `200` 而 `/healthz/extra` 返回 `404`（证明 `Exact` 逐字符匹配）；④ `openssl s_client` 打印的 `subject` 与 `DNS:ingress.example.com` 正是步骤 ③ 创建的 `ingress-tls` Secret 证书，证明 **Traefik 已在 443 入口成功终止 TLS**。

**⑥ 与 Lab 5 Gateway API 的迁移对照（`ingress2gateway`）**：

| Ingress 字段（本 Lab） | Gateway API 对等字段（Lab 5） | 角色归属变化 |
|:---|:---|:---|
| `spec.ingressClassName` | `GatewayClass` + `Gateway.spec.gatewayClassName` | 基础设施团队独立管理 |
| `spec.tls[].secretName` / `hosts` | `Gateway.spec.listeners[].tls.certificateRefs` / `hostname` | 平台运维统一治理证书 |
| `spec.rules[].host` | `HTTPRoute.spec.hostnames` | 业务开发仅管自身路由 |
| `http.paths[].path` / `pathType` | `HTTPRoute.spec.rules[].matches[].path`（`PathPrefix`/`Exact`） | 无需厂商私有注解 |
| `http.paths[].backend.service` | `HTTPRoute.spec.rules[].backendRefs`（原生支持 `weight`） | 原生金丝雀流量切分 |

> **迁移提效工具**：在存量集群执行 `ingress2gateway print --providers=ingress-nginx`（若迁移 Traefik 存量则视版本指定对应 provider）可将现有 Ingress 与常见注解自动转换为标准 `Gateway` + `HTTPRoute` YAML 草案，大幅降低从已退役 `ingress-nginx` 迁往 Lab 5 Envoy Gateway 的人工成本。

**清理（卸载 Traefik 并删除全部实验资源，避免与后续实验端口或控制器冲突）**

```bash
kubectl delete -f demo-ingress.yaml
kubectl delete secret ingress-tls -n default
kubectl delete deployment web-default api-v1 -n default
kubectl delete svc web-default api-v1 -n default
rm -f ingress.crt ingress.key demo-ingress.yaml

# 卸载 Traefik Helm Release 并清理命名空间与残留 IngressClass
helm uninstall traefik -n traefik
kubectl delete namespace traefik
kubectl get ingressclass
```

> **提示**：Helm 默认不会在 `uninstall` 时删除 CRD（如 `ingressroutes.traefik.io`、`middlewares.traefik.io`）；它们不影响后续标准 `Ingress` 或 Lab 5 Envoy Gateway 实验。若需彻底清理集群内 Traefik CRD，可按需执行 `kubectl get crd -o name | grep traefik.io | xargs -r kubectl delete`。

---

## 本章小结

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 创建 katacoda Deployment | Pod 独立 IP 与后端池 | Pod IP（`10.244.x.x`） | 必做 |
| Lab 2 创建 ClusterIP 服务 | 稳定虚拟 IP 与内核转发均衡 | `ClusterIP`、`EndpointSlice`、`selector` | 必做 |
| Lab 3 创建 NodePort 服务 | 集群外部节点端口暴露 | `NodePort`（30000–32767） | 必做 |
| Lab 4 创建 Headless 服务与 DNS | 无虚拟 IP、DNS 返回全量 Pod IP | `clusterIP: None`、CoreDNS 轮询 | 必做 |
| Lab 5 使用 Gateway API 发布服务 | 角色分离路由、金丝雀权重与 TLS | `GatewayClass`、`Gateway`、`HTTPRoute`、Envoy Gateway | 必做 |
| Lab 6 NetworkPolicy 入站隔离 | 默认全通 → 白名单防火墙 | `podSelector`、`policyTypes: [Ingress]` | 必做 |
| Lab 7 NetworkPolicy Egress | 出站隔离与精准放行 DNS | `Egress`、AND 语义、53/UDP+TCP | 推荐 |
| Lab 8 Ingress 多路径路由与 TLS 终止实战（Traefik） | Traefik 部署、自签 TLS、`Prefix`/`Exact` 多路径与迁移对照 | `ingressClassName`、`pathType`、`kubernetes.io/tls`、`ingress2gateway` | 推荐 |

**与后续实验的衔接**：

- [实验 08 存储](08-storage.md)：网络打通后解决有状态应用数据持久化
- [实验 09 认证与授权](09-authentication-and-authorization.md)：RBAC 身份权限与本章 NetworkPolicy 构成纵深安全防线
- [实验 10 故障排查](10-troubleshooting.md)：围绕 EndpointSlice、CoreDNS 与网关路由做综合排障实战
- [实验 11 WordPress 综合演练](11-wordpress-app.md)：综合串联 Gateway API / Service / Secret / PVC 发布完整应用
