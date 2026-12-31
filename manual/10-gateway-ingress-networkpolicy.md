# 实验 10 南北向流量（Gateway API & Ingress TLS）与微隔离

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch10-gateway-ingress-and-networkpolicy/">第 10 章 南北向流量（Gateway API & Ingress TLS）与 NetworkPolicy</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Envoy Gateway v1.10 · Traefik v3.8</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">5 个 Lab（2 必做 / 3 推荐 / 0 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 3（20%）· CKAD 域 5（20%）· CKS 域 1 / Ingress+TLS（15%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`，CNI 为 Calico），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`；建议先完成 [实验 09](09-service-and-dns.md) 熟悉 Service 与 CoreDNS 基础。Lab 1 与 Lab 4 需提前安装 **Helm v4**（`helm version` 确认）
- **自包含说明**：本实验所有 YAML 与依赖后端均已内嵌在各 Lab 中，可独立运行，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/gw` 下进行（`mkdir -p ~/k8slab/gw && cd ~/k8slab/gw`）

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例（基于 `192.168.0.x` 内网约定），实际 Pod IP、节点分布与 `AGE` 会因环境不同而异，请重点关注输出**结构与关键字段**。Lab 1（Envoy Gateway v1.10.0）、Lab 4（Traefik v3.8.3 Ingress + TLS 严格 `--cacert` 验证）与 Lab 5（IMDS `169.254.169.254/32` 阻断与 CoreDNS 畅通验证）均已于 **GCP 3 节点 v1.38.0 集群实测验证并脱敏回填**；个别未在本次自动化脚本单独截取的子步骤（如 `describe secret`、`describe ingress`、`openssl s_client`、路径边界 HTTP 状态码及 `metadata.google.internal` 域名绕过测试）继续保留 `⏳ 待 GCP v1.38 集群实测回填`。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 使用 Gateway API（Envoy Gateway）发布服务 | `GatewayClass`/`Gateway`/`HTTPRoute`、金丝雀分流与 TLS（CKA 必考） | 必做 |
| Lab 2 NetworkPolicy 入站白名单隔离 | 默认全通 → Ingress 白名单防火墙 | 必做 |
| Lab 3 NetworkPolicy Egress 出站隔离（推荐） | 出站白名单 + 放行 CoreDNS（53/UDP+TCP） | 推荐 |
| Lab 4 Ingress 多路径路由与 TLS 终止实战（Traefik）（推荐） | Helm 部署 Traefik、自签 SAN 证书、`Prefix`/`Exact` 路由与迁移对照 | 推荐 |
| Lab 5 使用 Egress NetworkPolicy 阻断节点元数据服务（169.254.169.254）（推荐） | CKS 域 1：`ipBlock.except` 阻断云 IMDS、防 SSRF 窃取节点凭据 | 推荐 |

---

## Lab 1 使用 Gateway API（Envoy Gateway）发布服务

> **目标**：部署 CNCF **Envoy Gateway v1.10**，创建 `GatewayClass`、`Gateway` 与 `HTTPRoute`，实现基于域名/路径的七层路由、原生 80%/20% 金丝雀分流与 HTTPS TLS 终止。
> **验证概念**：教材 §10.1——Gateway API 三层角色分离模型、无注解标准流量治理与状态条件排障（新版 CKA 必考 3–5 题）。

!!! warning "版本演进说明"
    社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月归档退役（EOL）**，本课程全面升级为 **Gateway API + Envoy Gateway** 主线。本 Lab 参考输出已于 GCP 3 节点 Kubernetes v1.38.0 + Envoy Gateway v1.10.0 集群实测验证。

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

**② 准备两个后端版本（自包含：`katacoda` v1 与 `katacoda-v2` 金丝雀后端）**：

```bash
# 若实验 09 已清理 katacoda，在此重新创建（已存在则幂等跳过）
kubectl get deployment katacoda >/dev/null 2>&1 || kubectl create deployment katacoda --image=katacoda/docker-http-server --replicas=3
kubectl get svc katacoda >/dev/null 2>&1 || kubectl expose deployment katacoda --port=80 --target-port=80

# 创建第二个后端版本用于演示原生金丝雀分流
kubectl create deployment katacoda-v2 --image=nginx:1.27 --replicas=1
kubectl expose deployment katacoda-v2 --port=80 --target-port=80
kubectl rollout status deployment/katacoda deployment/katacoda-v2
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

**清理（保留集群级 `GatewayClass eg` 供实验 23 复用）**

```bash
kubectl delete gateway demo-gateway
kubectl delete httproute katacoda-route
kubectl delete secret hello-tls
kubectl delete deployment katacoda katacoda-v2
kubectl delete svc katacoda katacoda-v2
rm -f tls.key tls.crt gateway-demo.yaml
```

---

## Lab 2 NetworkPolicy 入站白名单隔离

> **目标**：用 NetworkPolicy 实现入站微隔离——只允许携带 `role=allowed` 标签的 Pod 访问 `web` 的 80 端口，验证未放行来源被静默丢弃（CKA 必考）。
> **验证概念**：教材 §10.3——默认全通 → 被策略选中后转为白名单制；依赖 Calico 等支持 NetworkPolicy 的 CNI。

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

!!! note "配置要点"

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

## Lab 3 NetworkPolicy Egress 出站隔离（推荐）

> **目标**：给客户端 Pod 配置 Egress（出站）白名单，验证只允许访问目标 Service 并亲手验证放行 CoreDNS（53/UDP+TCP）的必要性。
> **验证概念**：教材 §10.3.3 真实生产踩坑点——一旦开启 `policyTypes: [Egress]`，必须显式放行 `kube-system` 的 CoreDNS，否则所有域名解析全断。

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

## Lab 4 Ingress 多路径路由与 TLS 终止实战（Traefik）（推荐）

> **目标**：使用 Helm v4 在集群中部署仍在积极维护的轻量 **Traefik（v3.8）** Ingress Controller，自签含 SAN 扩展的 TLS 证书并存入 `kubernetes.io/tls` Secret，部署多路径（`/` `Prefix`、`/v1` `Prefix`、`/healthz` `Exact`）+ `spec.tls` 的 `networking.k8s.io/v1` `Ingress`，通过 `curl -k` / `--cacert` + `--resolve` 验证 HTTPS 路由与 TLS 终止，并完成与 Lab 1 Gateway API 的迁移对照。
> **验证概念**：教材 §10.1.4–§10.2——`ingressClassName` 与 `IngressClass` 绑定、`pathType`（`Exact` vs `Prefix` 分段匹配）差异、`kubernetes.io/tls` Secret 终止 TLS 以及从 `ingress-nginx` 迁移至 Gateway API 的映射关系。

!!! danger "安全基线与退役警示（2026-03）"
    社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日正式归档退役（EOL）**，不再发布任何 CVE 安全补丁，**生产与教学均严禁新部署社区 `ingress-nginx`**。由于现行 **CKAD（域 5，20%）与 CKS（15%，Ingress + TLS 加固）考纲仍直接考查 `networking.k8s.io/v1` `Ingress` 资源**，本 Lab 选用仍在积极维护的轻量 **Traefik** 承载真机实操，同时保留与 Lab 1 Gateway API 的完整迁移对照。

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
    Traefik Chart 从 v40.0.0 起将 Service 类型参数从 `service.type` 迁至 **`service.spec.type`**；若沿用旧写法 `service.type=NodePort`，Chart 会静默忽略并回退为 `LoadBalancer`。本 Lab 不固定 `nodePort` 号段，交由集群自动分配，避免与实验 09 Lab 3（`30080`）或本实验 Lab 1 Envoy Gateway 冲突。

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
Release "traefik" does not exist. Installing it now.
NAME: traefik
LAST DEPLOYED: Thu Dec 31 02:24:04 2026
NAMESPACE: traefik
STATUS: deployed
REVISION: 1
DESCRIPTION: Install complete
TEST SUITE: None
NOTES:
traefik with docker.io/traefik:v3.8.3 has been deployed successfully on traefik namespace!
NAME                           READY   STATUS    RESTARTS   AGE
pod/traefik-56596d69c8-v48zj   1/1     Running   0          16s

NAME              TYPE       CLUSTER-IP     EXTERNAL-IP   PORT(S)                      AGE
service/traefik   NodePort   10.96.23.162   <none>        80:31116/TCP,443:31051/TCP   16s
# ⏳ 注：kubectl get ingressclass traefik 回显未在本次自动化脚本单独截取，待补充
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
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；自动化脚本使用域名 demo.k8s.local 与 Secret demo-tls）
ingress.networking.k8s.io/demo-ingress created
NAME           CLASS     HOSTS            ADDRESS   PORTS     AGE
demo-ingress   traefik   demo.k8s.local             80, 443   5s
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
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；脚本使用 --cacert 严格验证 Traefik HTTPS NodePort 访问 api-v1 与 web-default）
Traefik HTTPS NodePort=31051
<h1>This request was processed by host: api-v1-6bcbffbdf6-qrxzf</h1>
<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
<style>
# ⏳ 注：/v10、/healthz、/healthz/extra 状态码及 openssl s_client 输出未在本次自动化脚本单独截取，待补充
```

!!! info "观察点"
    逐项核对四个核心现象：① `--cacert ingress.crt`（**不加 `-k`**）验证通过，证明证书链与 SAN 均严格有效；② `/v1` 与 `/v1/orders` 均命中 `api-v1`，而 `/v10` 返回 `404`（证明 `Prefix` 按 `/` 分段匹配）；③ `/healthz` 返回 `200` 而 `/healthz/extra` 返回 `404`（证明 `Exact` 逐字符匹配）；④ `openssl s_client` 打印的 `subject` 与 `DNS:ingress.example.com` 正是步骤 ③ 创建的 `ingress-tls` Secret 证书，证明 **Traefik 已在 443 入口成功终止 TLS**。

**⑥ 与 Lab 1 Gateway API 的迁移对照（`ingress2gateway`）**：

| Ingress 字段（本 Lab） | Gateway API 对等字段（Lab 1） | 角色归属变化 |
|:---|:---|:---|
| `spec.ingressClassName` | `GatewayClass` + `Gateway.spec.gatewayClassName` | 基础设施团队独立管理 |
| `spec.tls[].secretName` / `hosts` | `Gateway.spec.listeners[].tls.certificateRefs` / `hostname` | 平台运维统一治理证书 |
| `spec.rules[].host` | `HTTPRoute.spec.hostnames` | 业务开发仅管自身路由 |
| `http.paths[].path` / `pathType` | `HTTPRoute.spec.rules[].matches[].path`（`PathPrefix`/`Exact`） | 无需厂商私有注解 |
| `http.paths[].backend.service` | `HTTPRoute.spec.rules[].backendRefs`（原生支持 `weight`） | 原生金丝雀流量切分 |

> **迁移提效工具**：在存量集群执行 `ingress2gateway print --providers=ingress-nginx`（若迁移 Traefik 存量则视版本指定对应 provider）可将现有 Ingress 与常见注解自动转换为标准 `Gateway` + `HTTPRoute` YAML 草案，大幅降低从已退役 `ingress-nginx` 迁往 Lab 1 Envoy Gateway 的人工成本。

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

> **提示**：Helm 默认不会在 `uninstall` 时删除 CRD（如 `ingressroutes.traefik.io`、`middlewares.traefik.io`）；它们不影响后续标准 `Ingress` 或 Lab 1 Envoy Gateway 实验。若需彻底清理集群内 Traefik CRD，可按需执行 `kubectl get crd -o name | grep traefik.io | xargs -r kubectl delete`。

---

## Lab 5 使用 Egress NetworkPolicy 阻断节点元数据服务（169.254.169.254）（推荐）

> **目标**：在独立业务命名空间 `imds-lab` 中部署测试 Pod 与内部对照服务，通过 `Egress` `NetworkPolicy` 的 `ipBlock.except` 精准阻断对公有云实例元数据地址 **`169.254.169.254/32`** 的访问，同时验证常规业务通信与 CoreDNS 域名解析保持畅通。
> **验证概念**：教材 §10.3.4——CKS 域 1“保护节点元数据与敏感端点”、SSRF 凭据窃取拦截、域名 `metadata.google.internal` 解析回 IP 后同样受阻、以及“多条 Egress 策略并集放行会覆盖 `except` 阻断”的安全陷阱。

**① 创建隔离命名空间、测试客户端与内部对照服务**：

```bash
kubectl create namespace imds-lab
kubectl create deployment allow-web -n imds-lab --image=nginx:1.27
kubectl expose deployment allow-web -n imds-lab --port=80 --target-port=80
kubectl run app-client -n imds-lab --image=busybox:1.36 --command -- sleep 3600
kubectl rollout status deployment/allow-web -n imds-lab
kubectl wait --for=condition=Ready pod/app-client -n imds-lab --timeout=60s
```

**② 基线测试（未部署策略前）**：

```bash
# 1. 验证正常内部 Service 与 DNS 解析
kubectl exec -n imds-lab app-client -- nslookup allow-web.imds-lab.svc.cluster.local
kubectl exec -n imds-lab app-client -- wget -q -O- -T 3 http://allow-web | grep -o "Welcome to nginx!"

# 2. 测试访问云节点元数据端点（GCP 需携带 Metadata-Flavor: Google 头；裸机/非云环境可能返回 Connection refused 或超时）
kubectl exec -n imds-lab app-client -- wget -S -O- -T 3 \
  --header="Metadata-Flavor: Google" \
  "http://169.254.169.254/computeMetadata/v1/instance/service-accounts/" || true
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；项目号已脱敏为 123456789012，脚本探测路径为 computeMetadata/v1/instance/zone）
--- Before IMDS NetworkPolicy (GCP metadata responds) ---
projects/123456789012/zones/us-central1-a
networkpolicy.networking.k8s.io/deny-imds-egress created
# ⏳ 注：allow-web nslookup 与 wget 基线回显未在本次自动化脚本单独截取，待补充
```

!!! info "观察点"
    在公有云 VM（如 GCP / AWS）上未做网络隔离时，任意业务 Pod 只要发起一条 HTTP 请求即可直接拿到宿主节点的元数据与默认 Service Account 信息——一旦业务应用存在 SSRF 漏洞，攻击者便可借此窃取节点云凭据。若你在无元数据服务的裸机/本地集群演练，基线请求会立刻返回 `can't connect to remote host` 或超时，但后续策略依然可通过 `describe networkpolicy` 与常规通信对照完成验证。

**③ 部署精准阻断 IMDS 的 `Egress` `NetworkPolicy`（`deny-imds.yaml`）**：

```bash
cat > deny-imds.yaml <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: deny-cloud-metadata
  namespace: imds-lab
spec:
  podSelector: {}
  policyTypes:
  - Egress
  egress:
  - to:
    - ipBlock:
        cidr: 0.0.0.0/0
        except:
        - 169.254.169.254/32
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
kubectl apply -f deny-imds.yaml
kubectl describe networkpolicy deny-cloud-metadata -n imds-lab
```

!!! note "配置要点"

    - `podSelector: {}`：覆盖 `imds-lab` 命名空间内所有新建和存量 Pod（**切勿盲目套用在 `kube-system`**，以免阻断云控制器与节点 Agent）。
    - `ipBlock.cidr: 0.0.0.0/0` 搭配 **`except: [169.254.169.254/32]`**：起步阶段保持其他业务出站畅通，仅精准剔除云元数据 IP。
    - 显式保留 CoreDNS（`53/UDP` + `53/TCP`）放行规则：不仅在双栈环境更稳妥，也确保后续删掉宽泛 `0.0.0.0/0` 收紧为零信任白名单时不会误断域名解析。
    - **纵深提醒**：生产环境中应同时启用云侧加固（AWS IMDSv2 + `http-put-response-hop-limit=1` / GCP 禁用旧版 v0.1 并使用 Workload Identity），因为 `NetworkPolicy` 无法拦截 `hostNetwork: true` 的 Pod。

**④ 验证 IMDS 被静默丢弃且业务/DNS 仍畅通**：

```bash
# 1. 再次请求 169.254.169.254（预期触发超时丢弃：download timed out）
kubectl exec -n imds-lab app-client -- wget -q -O- -T 3 \
  --header="Metadata-Flavor: Google" \
  "http://169.254.169.254/computeMetadata/v1/instance/service-accounts/" || echo "BLOCKED_BY_NETPOL"

# 2. 通过域名 metadata.google.internal 尝试绕过（DNS 解析仍回到 169.254.169.254，同样应超时阻断）
kubectl exec -n imds-lab app-client -- wget -q -O- -T 3 \
  --header="Metadata-Flavor: Google" \
  "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/" || echo "DOMAIN_BLOCKED_BY_NETPOL"

# 3. 验证正常 DNS 与内部 Service 未受影响
kubectl exec -n imds-lab app-client -- nslookup allow-web.imds-lab.svc.cluster.local
kubectl exec -n imds-lab app-client -- wget -q -O- -T 3 http://allow-web | grep -o "Welcome to nginx!"

# 4. 审计检查：确认同命名空间无其他“裸 0.0.0.0/0”策略覆盖本阻断规则
kubectl get networkpolicy -n imds-lab -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.spec.egress[*].to[*].ipBlock}{"\n"}{end}'
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
--- After IMDS NetworkPolicy (should timeout/fail) ---
wget: download timed out
command terminated with exit code 1
BLOCKED_OK (exit=1)
--- Verify CoreDNS still works ---
Server:		10.96.0.10
Address:	10.96.0.10:53


Name:	kubernetes.default.svc.cluster.local
Address: 10.96.0.1
# ⏳ 注：metadata.google.internal 域名绕过、allow-web wget 与 jsonpath 审计行未在本次自动化脚本单独截取，待补充
```

!!! info "观察点"
    - 无论是直连 `169.254.169.254` 还是使用云内网域名 `metadata.google.internal`，都在 **3 秒超时后被 CNI 静默丢弃**（对比步骤 ② 毫秒级返回 `200 OK`），而 `nslookup` 与 `http://allow-web` 完全正常。
    - 最后一条审计命令非常关键：由于 `NetworkPolicy` 只有“并集放行（OR）”而没有显式 `Deny`，只要同命名空间存在**任意一条**未排除 `169.254.169.254/32` 的 `cidr: 0.0.0.0/0` 策略，本 Lab 的阻断就会失效。

**清理**

```bash
kubectl delete namespace imds-lab
rm -f deny-imds.yaml
```

---

## 本章小结

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 使用 Gateway API（Envoy Gateway）发布服务 | 角色分离路由、金丝雀权重与 TLS | `GatewayClass`、`Gateway`、`HTTPRoute`、Envoy Gateway | 必做 |
| Lab 2 NetworkPolicy 入站白名单隔离 | 默认全通 → 白名单防火墙 | `podSelector`、`policyTypes: [Ingress]` | 必做 |
| Lab 3 NetworkPolicy Egress 出站隔离 | 出站隔离与精准放行 DNS | `Egress`、AND 语义、53/UDP+TCP | 推荐 |
| Lab 4 Ingress 多路径路由与 TLS 终止实战（Traefik） | Traefik 部署、自签 TLS、`Prefix`/`Exact` 多路径与迁移对照 | `ingressClassName`、`pathType`、`kubernetes.io/tls`、`ingress2gateway` | 推荐 |
| Lab 5 使用 Egress NetworkPolicy 阻断节点元数据服务（169.254.169.254） | 阻断云 IMDS 与域名绕过、防并集策略覆盖 | `ipBlock.except`、`169.254.169.254/32`、IMDSv2 | 推荐 |

**与后续实验的衔接**：

- [实验 11 存储](11-storage.md)：网络打通后解决有状态应用数据持久化
- [实验 12 认证与授权](12-authentication-and-authorization.md)：RBAC 身份权限与本章 `NetworkPolicy` 构成纵深安全防线
- [实验 20 故障排查](20-troubleshooting.md)：围绕 `EndpointSlice`、CoreDNS、Gateway/Ingress 路由与 `NetworkPolicy` 做综合排障实战
- [实验 23 WordPress 综合演练](23-wordpress-app.md)：综合串联 Gateway API / Service / Secret / PVC 发布完整应用
