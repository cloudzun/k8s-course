# 实验 20 故障排查与可靠性演练

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch20-troubleshooting-and-reliability/">第 20 章 故障排查与可靠性工程</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">8 个 Lab（5 必做 / 3 推荐）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">CKA 考核域</span><span class="k8s-meta-value">域 5 故障排查（30%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md)–[实验 12](12-authentication-and-authorization.md) 的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本实验所有 YAML 清单已内嵌在各 Lab 中，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/trouble` 下进行（`mkdir -p ~/k8slab/trouble && cd ~/k8slab/trouble`）

!!! info "本章定位与参考输出说明"
    CKA 考试中“故障排查”占 **30%** 权重，也是运维日常最高频的能力。本章把前序实验的排查命令系统化为“**三板斧 + 分层定位 + 可靠性演练**”。各 Lab 终端输出为参考示例，实际报错信息、Pod IP、版本与时间戳会因环境不同而异，请重点关注**报错结构与定位思路**。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 排查三板斧 | `describe` / `logs` / `events` | 必做 |
| Lab 2 排查 CrashLoopBackOff | 崩溃循环与退出码 | 必做 |
| Lab 3 排查节点 NotReady | `kubelet` 心跳与日志定位 | 必做 |
| Lab 4 排查 Service 无法访问 | `EndpointSlice` / `Endpoints` 与 DNS 解析链 | 必做 |
| Lab 5 可靠性演练 | 滚动更新调优 / 优雅终止 / PDB | 必做 |
| Lab 6 排障容器与 `kubectl debug`（推荐） | 临时容器注入调试 | 推荐 |
| Lab 7 停节点主动演练（推荐） | 混沌演练：业务迁移与恢复 | 推荐 |
| Lab 8 探针失败动态观察（推荐） | `readinessProbe` 摘除与恢复 | 推荐 |

---

## Lab 1 排查三板斧：logs / describe / events

> **目标**：建立标准排查流程——遇到任何异常，先按“看事件 → 看状态 → 看日志”的顺序取证。
> **验证概念**：三个命令各管一段：`kubectl describe`（对象状态 + Events 历史，回答“发生了什么”）、`kubectl logs`（容器 stdout/stderr，回答“应用说了什么”）、`kubectl get events`（集群级事件流，回答“整个集群在发生什么”）。**排查顺序：先 `describe` 看 Events，再 `logs` 看容器输出**。

先创建一个正常 Pod 作为“对照组”：

```bash
kubectl run web-ok --image=nginx:1.27
```

查看 `describe`（重点看 Events 段）：

```bash
kubectl describe pod web-ok
```

```text
# 以下为参考输出示例
Name:             web-ok
Namespace:        default
Node:             node2/192.168.0.12
Status:           Running
IP:               10.244.104.80
Containers:
  web-ok:
    Container ID:  containerd://8f2a...
    Image:         nginx:1.27
    State:         Running
      Started:     2026-01-01T10:00:00Z
    Ready:         True
Events:
  Type    Reason     Age   From               Message
  ----    ------     ----  ----               -------
  Normal  Scheduled  15s   default-scheduler  Successfully assigned default/web-ok to node2
  Normal  Pulling    15s   kubelet            Pulling image "nginx:1.27"
  Normal  Pulled     12s   kubelet            Successfully pulled image "nginx:1.27"
  Normal  Created    12s   kubelet            Created container web-ok
  Normal  Started    12s   kubelet            Started container web-ok
```

!!! info "观察点"
    正常 Pod 的 Events 是一条完整时间线：`Scheduled → Pulling → Pulled → Created → Started`（全部 `Normal`）。异常时会在这里出现 `FailedScheduling`（[实验 06](06-resource-scheduling.md)）、`FailedMount`（[实验 11](11-storage.md)）、`ErrImagePull`（下节 Lab 2）等 `Warning`——**看到哪个 Warning，问题就卡在哪一步**。

查看日志与集群事件：

```bash
kubectl logs web-ok
kubectl get events --sort-by=.lastTimestamp | tail -20
```

```text
# 以下为参考输出示例
/docker-entrypoint.sh: /docker-entrypoint.d/ is not empty, will attempt to perform configuration
/docker-entrypoint.sh: Looking for shell scripts in /docker-entrypoint.d/
...
LAST SEEN   TYPE      REASON             OBJECT            MESSAGE
2m          Normal    Scheduled          pod/web-ok        Successfully assigned ...
1m          Normal    Pulling            pod/web-ok        Pulling image "nginx:1.27"
...
```

!!! info "观察点"
    - `kubectl logs`：应用自身输出；容器反复崩溃时 `logs` 是最快线索（Lab 2）
    - `kubectl get events --sort-by=.lastTimestamp`：全集群事件流（按时间排序），适合排查多个 Pod 同时异常的场景
    - 三板斧口诀：**`describe`（看对象）→ `logs`（看容器）→ `events`（看集群）**

**清理**

```bash
kubectl delete pod web-ok
```

---

## Lab 2 排查 CrashLoopBackOff（Pod 崩溃循环）

> **目标**：制造两种典型故障（镜像不存在、启动命令报错），用 `describe` + `logs` 定位并修复。
> **验证概念**：常见两种“卡死”状态：**`ImagePullBackOff`**（镜像拉取失败，Events 里有 `ErrImagePull`）和 **`CrashLoopBackOff`**（容器反复崩溃重启）。

**故障一：镜像不存在**

```bash
kubectl run bad-image --image=nginx:notexist
kubectl get pod bad-image
```

```text
# 以下为参考输出示例
NAME        READY   STATUS             RESTARTS   AGE
bad-image   0/1     ImagePullBackOff   0          20s
```

用 `describe` 看 Events 确认原因：

```bash
kubectl describe pod bad-image | grep -A5 Events
```

```text
# 以下为参考输出示例
Events:
  Type     Reason     Age   From     Message
  ----     ------     ----  ----     -------
  Normal   Pulling    22s   kubelet  Pulling image "nginx:notexist"
  Warning  Failed     19s   kubelet  Failed to pull image "nginx:notexist": ... manifest for nginx:notexist not found
  Warning  Failed     19s   kubelet  Error: ErrImagePull
  Warning  Failed     8s    kubelet  Back-off pulling image "nginx:notexist"
```

!!! info "观察点"
    `manifest for nginx:notexist not found` 直指镜像 tag 不存在（或私有仓库未配置 `imagePullSecrets`）。若是国内网络拉取超时，报错会是 `timeout` / `connection refused`，请按 [实验 03](03-cluster-installation.md) 镜像加速方案处理。

**故障二：启动命令报错（崩溃循环）**

```bash
kubectl run bad-cmd --image=busybox:1.36 --command -- /bin/sh -c "exit 1"
kubectl get pod bad-cmd
```

```text
# 以下为参考输出示例
NAME      READY   STATUS             RESTARTS   AGE
bad-cmd   0/1     CrashLoopBackOff   4          90s
```

查看日志与上次终止状态：

```bash
kubectl logs bad-cmd
kubectl logs bad-cmd --previous
kubectl describe pod bad-cmd | grep -A3 'Last State'
```

```text
# 以下为参考输出示例
    Last State:     Terminated
      Reason:       Error
      Exit Code:    1
```

!!! info "观察点"
    `logs` 为空说明容器在打印任何输出前就已退出；`Last State: Terminated / Exit Code: 1` 直接定位根因。**退出码速查**：`0` 正常、`1` 应用错误、`127` 命令不存在、`137` OOM 被杀（SIGKILL）、`143` 优雅终止（SIGTERM）。

**实战修复**：

```bash
kubectl delete pod bad-cmd
kubectl run bad-cmd-fixed --image=busybox:1.36 --command -- /bin/sh -c "sleep 3600"
kubectl get pod bad-cmd-fixed
```

```text
# 以下为参考输出示例
NAME            READY   STATUS    RESTARTS   AGE
bad-cmd-fixed   1/1     Running   0          10s
```

!!! info "观察点"
    `1/1 Running`——修复生效，形成完整排障闭环：异常状态 → `describe`/`logs` 定位根因 → 修复 → 验证恢复。

**清理**

```bash
kubectl delete pod bad-image bad-cmd-fixed
```

---

## Lab 3 排查节点 NotReady

> **目标**：模拟 `kubelet` 故障导致节点 `NotReady`，用 `systemctl`/`journalctl` 定位并恢复（CKA 高频场景）。
> **验证概念**：**节点状态由 `kubelet` 的心跳决定**——超过 `node-monitor-grace-period`（默认 40s）未上报心跳，节点即变为 **`NotReady`**。排查节点问题第一步永远是查 `kubelet`。

!!! warning "生产避坑"
    本 Lab 会**真实停止 `node2` 的 `kubelet`**（约 1–2 分钟），仅限教学/实验集群演练；生产排障严禁随意停止运行中节点的 `kubelet`，只做只读检查。

在 **`node2`** 上停掉 `kubelet`（模拟故障）：

```bash
sudo systemctl stop kubelet
```

回到控制面 `node1` 查看节点状态（等待约 60 秒让心跳超时）：

```bash
kubectl get nodes
```

```text
# 以下为参考输出示例（node2 心跳超时变为 NotReady）
NAME    STATUS     ROLES           AGE    VERSION
node1   Ready      control-plane   30d    v1.38.x
node2   NotReady   <none>          30d    v1.38.x
node3   Ready      <none>          30d    v1.38.x
```

!!! info "观察点"
    `node2` 变成 **`NotReady`**——节点上未就绪或失联后的 Pod 将逐步停止接收新流量；超过 `unreachable` 容忍期（默认 300s）后控制器会在其他节点重建副本。

在 **`node2`** 上定位 `kubelet` 状态与日志：

```bash
systemctl status kubelet
journalctl -u kubelet -n 50 --no-pager | tail -20
```

```text
# 以下为参考输出示例
● kubelet.service - kubelet: The Kubernetes Node Agent
   Loaded: loaded (/etc/systemd/system/kubelet.service; enabled)
   Active: inactive (dead)
```

!!! info "观察点"
    `Active: inactive (dead)` 表明服务未运行。真实故障中常见 `activating (auto-restart)` 或 `failed`，此时 `journalctl -u kubelet -n 50` 会直接给出配置损坏、证书过期或连接 apiserver 超时等关键报错。

在 **`node2`** 上恢复 `kubelet`，回到 `node1` 验证：

```bash
# 在 node2 执行：
sudo systemctl start kubelet

# 在 node1 验证：
kubectl get nodes
```

```text
# 以下为参考输出示例
NAME    STATUS   ROLES           AGE    VERSION
node1   Ready    control-plane   30d    v1.38.x
node2   Ready    <none>          30d    v1.38.x
node3   Ready    <none>          30d    v1.38.x
```

!!! info "观察点"
    `node2` 恢复 `Ready`。**节点排障标准流程**：`kubectl get nodes` → 上节点 `systemctl status kubelet` → `journalctl -u kubelet -n 50` → 修复并 `systemctl start kubelet`（必要时同时检查 `containerd` 与节点磁盘/内存压力）。

**清理**

本 Lab 无额外业务资源残留，确认 `node2` 已恢复 `Ready` 即可。

---

## Lab 4 排查 Service 无法访问（EndpointSlice / Endpoints 与 DNS）

> **目标**：诊断两类常见网络故障——Service 无后端（`EndpointSlice`/`Endpoints` 为空）、DNS 解析失败。
> **验证概念**：**Service 无法访问，第一眼查后端列表**：`Service(selector) → EndpointSlice → 流量转发`。后端为空通常是 `selector` 标签写错或 Pod 未通过 `readinessProbe`；DNS 由 `CoreDNS` 提供，Pod 内 `nslookup <svc>.<ns>.svc` 可验证。

**故障一：Service 的 `selector` 写错（后端为空）**

```bash
# 创建一个 3 副本 Deployment（标签 app=web）
kubectl create deployment web --image=nginx:1.27 --replicas=3

# 创建 Service，但 selector 故意写错（app=wrong）
kubectl create service clusterip web-svc --tcp=80:80
kubectl patch svc web-svc -p '{"spec":{"selector":{"app":"wrong"}}}'
```

查看 `EndpointSlice`（现代 K8s 标准后端对象）与 `Endpoints`：

```bash
kubectl get endpointslice -l kubernetes.io/service-name=web-svc
kubectl get endpoints web-svc
kubectl describe svc web-svc | grep -A3 Endpoints
```

```text
# 以下为参考输出示例
NAME            ADDRESSTYPE   PORTS   ENDPOINTS   AGE
web-svc-xxxxx   IPv4          80      <unset>     30s
NAME      ENDPOINTS   AGE
web-svc   <none>      30s
```

!!! info "观察点"
    `ENDPOINTS: <unset>/<none>`——Service 没有任何健康后端。原因：`selector` 为 `app=wrong`，而 Pod 标签为 `app=web`（用 `kubectl get pod --show-labels` 核对）。**提示**：Kubernetes v1.38 已全面采用 `EndpointSlice` 替代传统单一 `Endpoints` 对象（`Endpoints` API 仍保留兼容但新排障推荐优先查 `endpointslice`）。

**故障二：修复 `selector` 并验证 DNS 解析链**

```bash
kubectl patch svc web-svc -p '{"spec":{"selector":{"app":"web"}}}'
kubectl run dns-test --image=busybox:1.36 --command -- sleep 3600
kubectl exec -it dns-test -- nslookup web-svc.default.svc
```

```text
# 以下为参考输出示例（Server 为 CoreDNS 的 ClusterIP 10.96.0.10，Name/Address 应返回 web-svc 的 ClusterIP）
Server:    10.96.0.10
Address:   10.96.0.10:53

Name:      web-svc.default.svc
Address:   10.96.x.x
```

!!! info "观察点"
    - `Server: 10.96.0.10` 是 CoreDNS Service 的固定 ClusterIP
    - 跨命名空间访问必须写全 `<service>.<namespace>.svc`（同命名空间可简写 `web-svc`）
    - 若报 `server can't find`，按顺序查：`CoreDNS Pod 健康吗` → `Service 存在吗` → `名字/命名空间对吗` → `NetworkPolicy Egress 放行 53/UDP+TCP 了吗`（见 [实验 10](10-gateway-ingress-networkpolicy.md) Lab 3）

验证修复后 Service 可访问：

```bash
kubectl exec -it dns-test -- wget -q -O- http://web-svc | head -1
kubectl get endpointslice -l kubernetes.io/service-name=web-svc
```

```text
# 以下为参考输出示例
<!DOCTYPE html>
NAME            ADDRESSTYPE   PORTS   ENDPOINTS                                     AGE
web-svc-xxxxx   IPv4          80      10.244.104.85,10.244.135.32,10.244.135.33     2m
```

!!! info "观察点"
    `selector` 修正后，`EndpointSlice` 立即填入 3 个 Pod IP，`wget http://web-svc` 正常返回页面——Service 排障闭环完成。

**清理**

```bash
kubectl delete pod dns-test
kubectl delete deployment web
kubectl delete svc web-svc
```

---

## Lab 5 可靠性演练（发布不中断 / 下线不丢请求 / 驱逐有保护）

> **目标**：把“可靠性工程”三件套亲手演练一遍——**滚动更新策略调优**、**优雅终止深化**、**PDB 保护计算**。
> **验证概念**：教材第 20 章核心机制：① `maxUnavailable/maxSurge` 控制新旧交替节奏；② `preStop` + 宽限期保障旧 Pod 优雅排空（[实验 04](04-pod.md) Lab 9）；③ PDB 限制并发驱逐数量（[实验 06](06-resource-scheduling.md) Lab 5）。

**① 滚动更新策略调优（发布不中断）**：

```bash
cat > reliable-app.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: reliable
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0       # 更新时允许 0 个不可用（新 Pod 先就绪）
      maxSurge: 1             # 允许超出期望 1 个（新旧并存峰值 4 个）
  selector:
    matchLabels:
      app: reliable
  template:
    metadata:
      labels:
        app: reliable
    spec:
      containers:
      - name: nginx
        image: nginx:1.27
        readinessProbe:       # 就绪才接管流量（实验 04 Lab 8）
          httpGet:
            path: /
            port: 80
EOF
kubectl apply -f reliable-app.yaml
kubectl set image deployment/reliable nginx=nginx:1.28
kubectl rollout status deployment/reliable
```

!!! info "观察点"
    `maxUnavailable: 0 + maxSurge: 1` 保证先起新 Pod、就绪后才停旧 Pod——**零中断发布**（对比默认 `25%/25%` 允许短暂少副本）。

**② 优雅终止深化（下线不丢请求）**：

```bash
# 给 reliable 加 preStop（模拟排空连接 5 秒）
kubectl patch deployment reliable --type=json -p='[
  {"op":"add","path":"/spec/template/spec/containers/0/lifecycle","value":
    {"preStop":{"exec":{"command":["/bin/sh","-c","sleep 5"]}}}}
]'
# 再次触发滚动更新，观察旧 Pod 停留约 5 秒再退出
kubectl set image deployment/reliable nginx=nginx:1.29
kubectl get pods -w
```

!!! info "观察点"
    旧 Pod 进入 `Terminating` 后不会立刻被杀，而是先执行 `preStop`（`sleep 5`），给负载均衡器摘除 `EndpointSlice` 留足时间窗口——这是滚动更新不丢请求的第二道防线。

**③ PDB 保护计算（驱逐有保护）**：

```bash
kubectl create poddisruptionbudget reliable-pdb --selector=app=reliable --min-available=2
kubectl get pdb
```

```text
# 以下为参考输出示例
NAME            MIN AVAILABLE   MAX UNAVAILABLE   ALLOWED DISRUPTIONS   AGE
reliable-pdb    2               N/A               1                     8s
```

!!! info "观察点"
    `replicas=3`、`min-available=2` → `ALLOWED DISRUPTIONS = 3 - 2 = 1`。执行 `kubectl drain` 时一次最多驱逐 1 个副本，服务始终保留 ≥2 个可用副本（配合 [实验 18](18-cluster-maintenance.md) Lab 3 节点维护窗口使用）。

**清理**

```bash
kubectl delete deployment reliable
kubectl delete pdb reliable-pdb
```

---

## Lab 6 排障容器与 kubectl debug（推荐）

> **目标**：给“没有 shell/网络工具”的精简镜像 Pod 注入调试容器，掌握用 `kubectl debug` 替代直接 SSH 进节点排障。
> **验证概念**：教材 §20.3.1——**临时容器（ephemeral containers）**动态注入运行中的 Pod（共享进程/网络命名空间），排障退出后不影响业务容器。

```bash
# ① 创建一个精简镜像 Pod
kubectl run debug-target --image=busybox:1.36 --restart=Never -- sleep 3600

# ② 注入预装网络工具的临时容器（netshoot）
kubectl debug -it debug-target --image=nicolaka/netshoot --target=debug-target -- sh
# 进入临时容器后可执行：
#   nslookup kubernetes.default.svc
#   curl -s http://kubernetes.default.svc | head -1
#   exit
```

```text
# 以下为参考输出示例
Targeting container "debug-target". If you don't see a command prompt, try pressing enter.
~ # nslookup kubernetes.default.svc
Server:    10.96.0.10
Address:   10.96.0.10#53
Name:    kubernetes.default.svc.cluster.local
...
~ # exit
```

!!! note "配置要点"
    - `--target=debug-target`：指定共享目标容器的 PID/网络命名空间
    - `nicolaka/netshoot` 预装 `curl`/`dig`/`nslookup`/`tcpdump`/`ss` 等全套排障工具
    - 节点级免 SSH 排查可用 `kubectl debug node/<节点名> -it --image=ubuntu:24.04`（宿主机根文件系统挂载在 `/host`）

!!! info "观察点"
    临时容器内直接复用原 Pod 网络命名空间完成 DNS 与 HTTP 诊断——“借壳排障”，无需改动业务镜像或重启 Pod。

**清理**

```bash
kubectl delete pod debug-target
```

---

## Lab 7 停节点主动演练（推荐）

> **目标**：真实停掉一台 worker 的 `kubelet`，观察业务自愈迁移与节点恢复（混沌演练核心动作）。
> **验证概念**：教材 §20.5.4——停节点 → 控制面标记 `NotReady`（约 40–60s）→ 等待 `unreachable` 容忍期（默认 300s）→ Pod 被驱逐并在健康节点重建。

!!! warning "生产避坑"
    演练前务必确认业务有多副本 + PDB；建议在负载最低的 `node3` 上进行。

```bash
# ① 准备一个多副本应用与 PDB
kubectl create deployment chaos-web --image=nginx:1.27 --replicas=3
kubectl create poddisruptionbudget chaos-pdb --selector=app=chaos-web --min-available=2

# ② 记录当前分布
kubectl get pods -o wide | grep chaos-web

# ③ 在 node3 上停掉 kubelet（模拟节点失联）
ssh node3 "sudo systemctl stop kubelet"

# ④ 观察 NotReady 与 300s 驱逐窗口后的自愈迁移
kubectl get nodes
kubectl get pods -o wide | grep chaos-web
sleep 300
kubectl get pods -o wide | grep chaos-web
```

```text
# 以下为参考输出示例
NAME    STATUS     ROLES           AGE    VERSION
node1   Ready      control-plane   30d    v1.38.x
node2   Ready      <none>          30d    v1.38.x
node3   NotReady   <none>          30d    v1.38.x
chaos-web-xxx1   1/1   Running   0   3m   10.244.x.x   node1
chaos-web-xxx2   1/1   Running   0   3m   10.244.x.x   node2
chaos-web-xxx3   1/1   Running   0   3m   10.244.x.x   node1
```

!!! info "观察点"
    ① 控制面约 40–60s 内将 `node3` 标为 `NotReady`；② 驱逐并非瞬间发生，`node.kubernetes.io/unreachable` 污点默认容忍 **300s**；③ 窗口结束后控制器在其他健康节点拉起替代副本，完成自愈。

恢复节点：

```bash
ssh node3 "sudo systemctl start kubelet"
sleep 30
kubectl get nodes
```

!!! info "观察点"
    `kubelet` 恢复后节点自动回到 `Ready`，无需重新执行 `kubeadm join`。

**清理**

```bash
kubectl delete deployment chaos-web
kubectl delete pdb chaos-pdb
```

---

## Lab 8 探针失败动态观察（推荐）

> **目标**：让 `readinessProbe` 失败再恢复，动态观察 Service 后端被摘除与重新挂载的全过程。
> **验证概念**：教材 §4.4.2——`readinessProbe` 失败只会将 Pod **从 Service `EndpointSlice` 摘除（不重启容器）**；恢复后自动重新接管流量。

```bash
cat > probe-demo.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: probe-demo
spec:
  replicas: 2
  selector:
    matchLabels:
      app: probe-demo
  template:
    metadata:
      labels:
        app: probe-demo
    spec:
      containers:
      - name: nginx
        image: nginx:1.27
        readinessProbe:
          httpGet:
            path: /healthz          # 故意使用不存在的路径 → 探针失败
            port: 80
          initialDelaySeconds: 3
          periodSeconds: 5
EOF
kubectl apply -f probe-demo.yaml
kubectl expose deployment probe-demo --port=80
sleep 20

# 观察：探针失败 → READY 0/1 且无后端 IP
kubectl get pods -l app=probe-demo
kubectl get endpointslice -l kubernetes.io/service-name=probe-demo
kubectl describe pod -l app=probe-demo | grep -A2 "Readiness"
```

```text
# 以下为参考输出示例（每个 Pod 内仅 1 个容器，因此显示 0/1）
NAME                          READY   STATUS    RESTARTS   AGE
probe-demo-xxx1               0/1     Running   0          20s
probe-demo-xxx2               0/1     Running   0          20s
NAME               ADDRESSTYPE   PORTS   ENDPOINTS   AGE
probe-demo-xxxxx   IPv4          80      <unset>     20s
```

!!! info "观察点"
    探针访问 `/healthz` 返回 404 → 两个 Pod 均为 `READY 0/1`、`EndpointSlice` 为 `<unset>`，但容器 `STATUS` 保持 `Running` 且 `RESTARTS=0`——证明 `readinessProbe` 只摘流量不重启（区别于 `livenessProbe`）。

修复探针并观察恢复：

```bash
kubectl patch deployment probe-demo --type=json -p='[{"op":"replace","path":"/spec/template/spec/containers/0/readinessProbe/httpGet/path","value":"/"}]'
kubectl rollout status deployment/probe-demo
kubectl get endpointslice -l kubernetes.io/service-name=probe-demo
```

```text
# 以下为参考输出示例
NAME               ADDRESSTYPE   PORTS   ENDPOINTS                         AGE
probe-demo-xxxxx   IPv4          80      10.244.104.x,10.244.135.x         1m
```

!!! info "观察点"
    路径改回 `/` 后 Pod 变为 `1/1 Running`，`EndpointSlice` 自动恢复 2 个健康 IP——这就是滚动更新零中断的底层开关。

**清理**

```bash
kubectl delete deployment probe-demo
kubectl delete svc probe-demo
```

---

## 本章小结

本章通过 8 个实验，将前序实验的排障手段系统化为“**三板斧 + 分层排查 + 可靠性演练**”：

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 排查三板斧 | `describe` / `logs` / `events` 取证顺序 | `kubectl describe`、`kubectl logs`、`kubectl get events` | 必做 |
| Lab 2 排查 CrashLoopBackOff | `ImagePullBackOff` / `CrashLoopBackOff` 与退出码 | `ErrImagePull`、`logs --previous`、Exit Code 0/1/127/137/143 | 必做 |
| Lab 3 排查节点 NotReady | `kubelet` 心跳决定节点状态；服务与日志定位 | `systemctl status kubelet`、`journalctl -u kubelet -n 50` | 必做 |
| Lab 4 排查 Service 无法访问 | 后端为空（`selector` 错）与 CoreDNS 解析链 | `get endpointslice`、`nslookup <svc>.<ns>.svc` | 必做 |
| Lab 5 可靠性演练 | 滚动更新调优（0/1）；`preStop` 优雅下线；PDB 计算 | `maxUnavailable/maxSurge`、`ALLOWED DISRUPTIONS` | 必做 |
| Lab 6 排障容器与 `kubectl debug` | 临时容器注入调试工具（替代 SSH） | `kubectl debug`、`--target`、`nicolaka/netshoot` | 推荐 |
| Lab 7 停节点主动演练 | 混沌演练：`NotReady`、300s 容忍期、自愈迁移 | `systemctl stop kubelet`、自愈观察 | 推荐 |
| Lab 8 探针失败动态观察 | `readinessProbe` 摘流量 → 恢复回流量（不重启） | `0/1 READY`、`EndpointSlice <unset>`、`patch` 修复 | 推荐 |

**核心认知**：

1. **排查三板斧**：`describe` → `logs` → `events`，90% 的故障在前两步即可定位
2. **报错信息就是答案**：`manifest not found`、`violates PodSecurity`、`exceeded quota`、`didn't match Pod's node affinity` 都直接指明根因
3. **分层定位**：节点级（`NotReady` → `kubelet`）→ Pod 级（`ImagePullBackOff`/`CrashLoop` → `describe`/`logs`）→ 网络级（`EndpointSlice`/DNS → `selector`/CoreDNS）
4. **可靠性三件套**：`maxUnavailable: 0` 零中断发布、`preStop` 优雅排空、PDB 驱逐保护

**与前后实验的正确衔接**：

- `describe` Events → [实验 06](06-resource-scheduling.md) `FailedScheduling`、[实验 07](07-autoscaling-and-resources.md) `exceeded quota`、[实验 12](12-authentication-and-authorization.md) `Forbidden`、[实验 13](13-admission-and-container-security.md) PSA 拒绝
- 退出码与探针 → [实验 04](04-pod.md) Lab 8/9/10（探针、`preStop`/143、`OOM`/137）
- Service / `EndpointSlice` / DNS → [实验 09](09-service-and-dns.md)（Service / DNS）与 [实验 10](10-gateway-ingress-networkpolicy.md)（Gateway API / Ingress TLS / NetworkPolicy）全链路
- `kubelet` 与证书认证 → [实验 03](03-cluster-installation.md) 集群安装、[实验 12](12-authentication-and-authorization.md) 证书与 RBAC
- 集群升级与节点维护 → [实验 18](18-cluster-maintenance.md)（`etcd` 备份、`v1.37 → v1.38` 升级、`drain`/PDB）
- 综合应用排障实战 → [实验 23](23-wordpress-app.md) WordPress 全链路发布
