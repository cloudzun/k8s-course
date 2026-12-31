# 实验 09 集群内部网络、Service 与 CoreDNS

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch09-internal-networking-service-dns/">第 9 章 集群内部网络、Service 与 CoreDNS</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Calico v3.32.4</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">4 个 Lab（4 必做 / 0 推荐 / 0 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 3（20%）· CKAD 域 5（20%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`，CNI 为 Calico），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`
- **自包含说明**：本实验所有 YAML 已内嵌在各 Lab 中，按步骤创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/svc` 下进行（`mkdir -p ~/k8slab/svc && cd ~/k8slab/svc`）

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例（基于 `192.168.0.x` 内网约定），实际 Pod IP、节点分布与 `AGE` 会因环境不同而异，请重点关注输出**结构与关键字段**。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 创建 katacoda Deployment | Pod 独立 IP 直连与后端池准备 | 必做 |
| Lab 2 创建 ClusterIP 服务 | 集群内稳定虚拟 IP 与四层负载均衡 | 必做 |
| Lab 3 创建 NodePort 服务 | 集群外部访问与手动指定节点端口 | 必做 |
| Lab 4 创建 Headless 服务与 CoreDNS 解析 | `clusterIP: None` 与 CoreDNS 多 IP 轮询 | 必做 |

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
    3 个 Pod 分布在 `node2`/`node3`，各有独立 IP 且可直接访问；但 Pod 重建后 IP 会立刻改变，客户端无法硬编码 Pod IP——这正是 Lab 2 引入 Service 的原因。（本 Lab 的 Deployment 留供 Lab 2–4 复用，在 Lab 4 结束后统一清理。）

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

**清理（Lab 1–4 全部资源）**

```bash
kubectl delete pod test-dns
kubectl delete -f katasvc3.yaml
kubectl delete -f katasvc2.yaml
kubectl delete -f katasvc.yaml
kubectl delete -f katacoda.yaml
```

> **衔接提示**：若计划紧接着执行 [实验 10](10-gateway-ingress-networkpolicy.md)，可先保留 `katacoda` Deployment 与 ClusterIP Service（`katasvc.yaml`）；实验 10 Lab 1 也内置了自包含检查与创建命令，可直接独立运行。

---

## 本章小结

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 创建 katacoda Deployment | Pod 独立 IP 与后端池 | Pod IP（`10.244.x.x`） | 必做 |
| Lab 2 创建 ClusterIP 服务 | 稳定虚拟 IP 与内核转发均衡 | `ClusterIP`、`EndpointSlice`、`selector` | 必做 |
| Lab 3 创建 NodePort 服务 | 集群外部节点端口暴露 | `NodePort`（30000–32767） | 必做 |
| Lab 4 创建 Headless 服务与 CoreDNS 解析 | 无虚拟 IP、DNS 返回全量 Pod IP | `clusterIP: None`、CoreDNS 轮询 | 必做 |

**与后续实验的衔接**：

- [实验 10 南北向流量（Gateway API & Ingress TLS）与微隔离](10-gateway-ingress-networkpolicy.md)：在 Service 四层基础之上继续演练 Envoy Gateway、Traefik Ingress TLS 与 `NetworkPolicy` 微隔离
- [实验 11 存储](11-storage.md)：网络打通后解决有状态应用数据持久化
- [实验 20 故障排查](20-troubleshooting.md)：围绕 `EndpointSlice`、CoreDNS 与网关路由做综合排障实战
