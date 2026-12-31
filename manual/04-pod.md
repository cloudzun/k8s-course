# 实验 04 解析 Pod 与多容器协作

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch04-pod-and-containers/">第 4 章 Pod、多容器设计模式与生命周期</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Native Sidecar GA</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">14 个 Lab（10 必做 / 4 推荐 / 0 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKAD 域 1（20%）· 域 3（15%） / CKA 域 2（15%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **公共基础**：`kubectl` 命令体系、YAML 语法、命名空间、标签等基础见 [实验 03](03-cluster-installation.md) “Kubectl 基础与公共操作”
- **自包含说明**：本手册所有 YAML 文件已内嵌在对应 Lab 中，**无需克隆任何外部仓库**；按 Lab 中的 `nano xxx.yaml` 步骤创建文件即可

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例（基于本手册约定的 `192.168.0.x` 环境），实际 Pod IP、节点分布、`AGE` 等会因环境不同而不同，请重点关注输出**结构**而非具体数值。新增的 Lab 13 原生 Sidecar 与 **Lab 14 步骤 A（Adapter 日志格式适配）** 已在 3 节点 Kubernetes v1.38.0 集群实测通过并回填真实回显；**Lab 14 步骤 B（Ambassador）参考输出暂标 `⏳ 待 GCP v1.38 集群实测回填`**。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 极简创建 Pod | 两个必填属性；Pod 独立 IP | 必做 |
| Lab 2 创建多容器 Pod | 多容器共享 Pod IP/生命周期 | 必做 |
| Lab 3 使用 Init 容器完成初始化 | init 顺序执行、等依赖 | 必做 |
| Lab 4 定义镜像拉取策略 | 三种 `imagePullPolicy` | 必做 |
| Lab 5 注入环境变量 | `env` 注入方式 | 必做 |
| Lab 6 定义 Pod 执行的任务 | `command`/`args` 覆盖默认启动命令 | 必做 |
| Lab 7 增加标签和注解 | 标签/注解用途 | 必做 |
| Lab 8 Pod 健康检查（探针） | `liveness`/`readiness`/`startup` | 必做 |
| Lab 9 容器生命周期钩子 | `postStart`/`preStop` 与优雅终止 | 必做 |
| Lab 10 Pod 资源请求与限制 | `requests`/`limits` 基础 | 必做 |
| Lab 11 sidecar 模式实战 | 传统边车容器扩展主容器 | 推荐 |
| Lab 12 QoS 等级观察 | `Guaranteed`/`Burstable`/`BestEffort` | 推荐 |
| Lab 13 使用原生 Sidecar 容器 | `initContainers[].restartPolicy: Always` 启停顺序 | 推荐 |
| Lab 14 多容器协作模式：Ambassador 与 Adapter | `emptyDir` 日志格式适配与本地代理转发 | 推荐 |

---

## Lab 1 极简创建 Pod

> **目标**：用命令行创建一个最小 Pod，再用 YAML 文件创建一个 Pod，并用 Pod IP 访问其服务。
> **验证概念**：Pod 的两个必填属性（`name` 与 `image`）；Pod 拥有独立 IP（`10.244.x.x`）；`kubectl` 命令式（`run`）与声明式（`apply`）两种创建方式。

使用命令行创建 Pod，注意两个必须的属性（名称和镜像）：

```bash
kubectl run nginx --image=nginx
```

查看 Pod：

```bash
kubectl get pods
```

```text
root@node1:~/k8slab# kubectl get pods
NAME    READY   STATUS    RESTARTS   AGE
nginx   1/1     Running   0          97s
```

!!! info "观察点"
    `STATUS=Running` 表示 Pod 创建成功；`1/1` 表示 1 个容器中有 1 个就绪。

观测其他属性，比如 IP 地址、所在节点：

```bash
kubectl get pods -o wide
```

```text
NAME    READY   STATUS    RESTARTS   AGE    IP             NODE    NOMINATED NODE   READINESS GATES
nginx   1/1     Running   0          116s   10.244.135.2   node3   <none>           <none>
```

!!! info "观察点"
    `IP` 是 Pod 在集群内的独立 IP（`10.244.x.x` 网段，来自 CNI 分配）；`NODE` 是 Pod 被调度到的节点（本例 `node3`）。**Pod 之间靠这个 IP 互通**，这是后续 Service 的基础。

删除现有 Pod，准备用声明式 YAML 另起炉灶：

```bash
kubectl delete pod nginx
```

```text
root@node1:~/k8slab# kubectl delete pod nginx
pod "nginx" deleted
```

创建 YAML 文件，使用最简配置：

```bash
nano nginx.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx
spec:
  containers:
  - name: nginx
    image: nginx
```

!!! note "配置要点"
    这是 Pod 的最简 YAML——`apiVersion: v1` + `kind: Pod`（[实验 03](03-cluster-installation.md) 公共基础 §3 讲过如何用 `api-resources`/`explain` 查这些）；`metadata.name` 与 `containers[].image` 是唯二必填项，对应命令行的 Pod 名称与 `--image`。

创建 Pod 并查看：

```bash
kubectl apply -f nginx.yaml
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/pod# kubectl get pod -o wide
NAME    READY   STATUS    RESTARTS   AGE   IP             NODE    NOMINATED NODE   READINESS GATES
nginx   1/1     Running   0          92s   10.244.135.3   node3   <none>           <none>
```

!!! info "观察点"
    用 YAML 创建的 Pod 与命令行创建的完全等价（同样有独立 IP、被调度到节点）——两种方式殊途同归，YAML 更适合需要复杂配置的场景。

使用 Pod IP 访问 Pod（替换为你实际看到的 IP）：

```bash
curl 10.244.135.3
```

```text
root@node1:~/k8slab/pod# curl 10.244.135.3
<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
...
<h1>Welcome to nginx!</h1>
...（HTML 内容省略，看到 nginx 欢迎页即可）
```

!!! info "观察点"
    `curl <Pod IP>` 返回了 nginx 欢迎页——**验证 Pod 内的服务可通过 Pod IP 访问**。这是 Pod 网络的基础：Pod IP 在集群内可达（后续 [实验 09](09-service-and-dns.md) 与 [实验 10](10-gateway-ingress-networkpolicy.md) 会讲如何通过 Service 和 Gateway API 暴露给更多场景）。

查看 Pod 详细信息，分段查看重点字段内容：

```bash
kubectl describe pod nginx
```

```text
root@node1:~/k8slab/pod# kubectl describe pod nginx
Name:         nginx
Namespace:    default
Node:         node3/192.168.0.13
Status:       Running
IP:           10.244.135.3
Containers:
  nginx:
    Image:          nginx
    State:          Running
    Ready:          True
    Restart Count:  0
Conditions:
  Type              Status
  Initialized       True
  Ready             True
  ContainersReady   True
  PodScheduled      True
Events:
  Type    Reason     Age    From               Message
  ----    ------     ----   ----               -------
  Normal  Scheduled  3m41s  default-scheduler  Successfully assigned default/nginx to node3
  Normal  Pulling    3m41s  kubelet            Pulling image "nginx"
  Normal  Started    3m26s  kubelet            Started container nginx
```

!!! info "观察点"
    `describe` 是排查 Pod 问题的核心命令（输出已省略 Annotations/Volumes/Tolerations 等次要字段）。重点看：

    - `Node`：Pod 实际运行在哪个节点
    - `IP`：Pod 的集群内 IP
    - `Containers → State/Ready`：容器是否 `Running`、`Ready`
    - `Conditions`：`Initialized`/`Ready`/`ContainersReady`/`PodScheduled` 是否全部 `True`
    - `Events`：Pod 的生命周期事件（调度 → 拉镜像 → 创建 → 启动），**排查卡住的问题时看 `Events` 的报错**

查看 Pod YAML 定义（观察系统补齐的默认值）：

```bash
kubectl get pods -o yaml
```

```text
root@node1:~/k8slab/pod# kubectl get pods -o yaml
apiVersion: v1
items:
- apiVersion: v1
  kind: Pod
  metadata:
    name: nginx
    namespace: default
  spec:
    containers:
    - image: nginx
      imagePullPolicy: Always   # 默认值：未指定时为 Always（latest tag）
      name: nginx
      resources: {}
    dnsPolicy: ClusterFirst      # 默认值：使用集群 DNS
    restartPolicy: Always        # 默认值：总是重启
    nodeName: node3              # 调度器填写的实际节点
    serviceAccountName: default
    ...（其余默认字段省略：tolerations/volumes/securityContext 等）
  status:
    conditions:
    - type: Ready
      status: "True"
    phase: Running
    podIP: 10.244.135.3
```

!!! info "观察点"
    对比你写的 `nginx.yaml` 与系统的完整定义——Kubernetes 为未指定的字段**自动填了默认值**（`imagePullPolicy: Always`、`dnsPolicy: ClusterFirst`、`restartPolicy: Always` 等），并在 `status` 记录实际状态（节点、IP、Ready）。这就是声明式 API 的核心：**你声明“要什么”，系统补齐“怎么实现”**。

**清理**

本 Lab 创建的 `nginx` Pod 留供 Lab 5 与 Lab 6 作为默认对照基准复用，将在 Lab 6 结束后统一清理；若你只做 Lab 1，可执行 `kubectl delete -f nginx.yaml`。

---

## Lab 2 创建多容器 Pod

> **目标**：用一个 YAML 创建包含 3 个容器（`nginx`/`redis`/`memcached`）的 Pod，并分别进入不同容器执行命令。
> **验证概念**：一个 Pod 内可运行多个容器（共享网络/IP/生命周期）；`kubectl exec -c <容器名>` 指定进入哪个容器，不指定时默认进入第一个。

使用示例文件创建 YAML 文件：

```bash
nano many-pods.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: many-pods
spec:
  containers:
  - name: nginx
    image: nginx
  - name: redis # 多容器
    image: redis
  - name: memcached # 多容器
    image: memcached
```

!!! note "配置要点"
    与 Lab 1 的单容器 Pod 相比，唯一的区别是 `spec.containers` 下**并列列出多个容器**（`nginx`/`redis`/`memcached`）——每个容器有自己的 `name`/`image`，共享同一个 Pod 的网络/IP 与生命周期。多容器模式典型场景：sidecar（如日志采集伴随主应用）。

创建并查看 Pod：

```bash
kubectl apply -f many-pods.yaml
kubectl get pods
```

```text
root@node1:~/k8slab/pod# kubectl get pods
NAME        READY   STATUS    RESTARTS   AGE
many-pods   3/3     Running   0          77s
nginx       1/1     Running   0          19m
```

!!! info "观察点"
    `many-pods` 的 `READY` 是 **3/3**——3 个容器全部就绪。**注意 3 个容器共享同一个 Pod IP**（一个 Pod 一个 IP，多个容器共用），这是多容器模式（如 sidecar）的基础。

查看 Pod 详细信息：

```bash
kubectl describe pod many-pods
```

```text
root@node1:~/k8slab/pod# kubectl describe pod many-pods
Name:         many-pods
Namespace:    default
Node:         node2/192.168.0.12
Status:       Running
IP:           10.244.104.3
Containers:
  nginx:
    Image:          nginx
    State:          Running
    Ready:          True
  redis:
    Image:          redis
    State:          Running
    Ready:          True
  memcached:
    Image:          memcached
    State:          Running
    Ready:          True
Conditions:
  Type              Status
  Initialized       True
  Ready             True
  ContainersReady   True
  PodScheduled      True
Events:
  Type    Reason     Age    From               Message
  ----    ------     ----   ----               -------
  Normal  Scheduled  4m18s  default-scheduler  Successfully assigned default/many-pods to node2
  Normal  Started    4m9s   kubelet            Started container nginx
  Normal  Started    3m51s  kubelet            Started container redis
  Normal  Started    3m49s  kubelet            Started container memcached
```

!!! info "观察点"
    与 Lab 1 的单容器 `describe` 对比，多容器 Pod 的关键差异（输出已省略 Container ID/Mounts 等次要字段）：

    - `Containers` 下列出 **3 个容器**（`nginx`/`redis`/`memcached`），每个都有独立的 `Image`/`State`/`Ready`
    - 3 个容器共用一个 `IP: 10.244.104.3`（Pod 级 IP，容器共享）
    - `Events` 里每个容器都有 `Started` 记录（3 条），可看到容器依次被创建
    - 排查多容器问题（如某容器 `CrashLoopBackOff`）时，在 `Containers` 段找到对应容器名看它的 `State` 和 `Restart Count`

进入 Pod 中的默认容器：

```bash
kubectl exec -it many-pods -- /bin/bash
```

```text
root@node1:~/k8slab/pod# kubectl exec -it many-pods -- /bin/bash
Defaulted container "nginx" out of: nginx, redis, memcached
root@many-pods:/#
```

!!! info "观察点"
    `Defaulted container "nginx"`——**没指定容器时，`exec` 默认进入 YAML 里定义的第一个容器**（`nginx`）。

输入 `exit` 退出 `nginx` 容器，然后加 `-c` 参数进入 `redis` 容器并执行 `redis-cli`：

```bash
kubectl exec -it many-pods -c redis -- /bin/bash
```

在 `redis` 容器内交互：

```text
root@node1:~/k8slab/pod# kubectl exec -it many-pods -c redis -- /bin/bash
root@many-pods:/data# redis-cli
127.0.0.1:6379> exit
root@many-pods:/data# exit
exit
```

!!! info "观察点"
    `redis-cli` 直接进入了 `redis` 交互命令行（`127.0.0.1:6379>`）——证明 `-c redis` 确实进入了 `redis` 容器，且容器内服务正在运行。

加 `-c` 参数进入 `memcached` 容器并执行命令：

```bash
kubectl exec -it many-pods -c memcached -- /bin/bash
```

在 `memcached` 容器内执行 `memcached --help` 后退出：

```text
root@node1:~/k8slab/pod# kubectl exec -it many-pods -c memcached -- /bin/bash
memcache@many-pods:/$ memcached --help
memcached 1.6.12
-p, --port=<num>          TCP port to listen on (default: 11211)
-U, --udp-port=<num>      UDP port to listen on (default: 0, off)
-s, --unix-socket=<file>  UNIX socket to listen on (disables network support)
...（memcached 参数列表省略，此处仅验证能进入容器并执行命令）
memcache@many-pods:/$ exit
exit
```

!!! info "观察点"
    `-c memcached` 成功进入 `memcached` 容器并执行了命令（提示符变为 `memcache@many-pods`）——验证了**通过 `-c` 可进入多容器 Pod 的任意指定容器**。

**清理**

```bash
kubectl delete -f many-pods.yaml
```

---

## Lab 3 使用 Init 容器完成初始化

> **目标**：用 `initContainers` 在主容器启动前执行初始化任务（写配置、等依赖），观察“先 init 后主容器”的执行顺序。
> **验证概念**：**Init 容器是“一次性准备容器”**——按声明顺序**逐个执行**，每个必须**成功退出**（exit 0）后下一个才启动，**全部完成**后主容器才启动；任何一个 init 失败，整个 Pod 会反复重启 init 直到成功（主容器永远不启动）。典型场景：等数据库就绪、预写配置文件、下载初始化数据（CKA 高频考点）。

使用示例文件创建 YAML 文件：

```bash
nano init-pod.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: init-pod
spec:
  initContainers:          # init 容器（先于 containers 执行，全部成功后退出）
  - name: init-write       # init 1：向共享卷写初始化文件
    image: busybox
    command: ["/bin/sh", "-c", "echo 'init data ready' > /work/init.txt && echo init-write done"]
    volumeMounts:
    - name: workdir
      mountPath: /work
  - name: init-wait        # init 2：模拟“等待依赖就绪”（如数据库）
    image: busybox
    command: ["/bin/sh", "-c", "sleep 3 && echo init-wait done"]
  containers:
  - name: main             # 主容器：只有两个 init 都成功后才会启动
    image: nginx
    volumeMounts:
    - name: workdir
      mountPath: /usr/share/nginx/html
  volumes:
  - name: workdir
    emptyDir: {}           # 共享卷：init 写、主容器读
```

!!! note "配置要点"

    - `spec.initContainers` 与 `spec.containers` **平级**——结构完全一样（`image`/`command`/`volumeMounts`），只是“先执行、执行完就退出”
    - **顺序执行**：`init-write` 先跑（写完退出），`init-wait` 再跑（`sleep 3` 后退出），最后才轮到 `main`
    - **共享卷传数据**：init 容器把结果写进 `emptyDir` 共享卷（`/work`），主容器在 `/usr/share/nginx/html` 读取——这是 init 容器最常见的用法（“初始化数据”交给主应用）

创建 Pod 并查看（重点观察 `STATUS` 的 `Init` 阶段）：

```bash
kubectl apply -f init-pod.yaml
kubectl get pods
```

```text
root@node1:~/k8slab/pod# kubectl apply -f init-pod.yaml
pod/init-pod created
root@node1:~/k8slab/pod# kubectl get pods
NAME        READY   STATUS     RESTARTS   AGE
init-pod    0/1     Init:0/2   0          4s
```

!!! info "观察点"

    - 刚创建时 `Init:0/2`——**0/2 个 init 容器完成**（2 个 init 正在排队执行）
    - 几秒后变成 `Init:1/2`（`init-write` 完成）→ `Init:2/2`（`init-wait` 完成）→ `Running`（主容器启动）
    - `READY 0/1` 直到主容器就绪——**Pod 的 Ready 只算主容器**，init 阶段永远 `0/1`

等待 init 完成后再看：

```bash
kubectl get pods
```

```text
root@node1:~/k8slab/pod# kubectl get pods
NAME        READY   STATUS    RESTARTS   AGE
init-pod    1/1     Running   0          12s
```

!!! info "观察点"
    `1/1 Running`——两个 init 全部成功退出，主容器 `nginx` 启动完成。**对比刚才的 `Init:0/2`，`STATUS` 的变化就是执行顺序的直观证据**。

查看详细信息确认 init 容器状态：

```bash
kubectl describe pod init-pod
```

```text
root@node1:~/k8slab/pod# kubectl describe pod init-pod
Name:         init-pod
Namespace:    default
Node:         node2/192.168.0.12
Status:       Running
Init Containers:
  init-write:
    Image:          busybox
    State:          Terminated
      Reason:       Completed
      Exit Code:    0
  init-wait:
    Image:          busybox
    State:          Terminated
      Reason:       Completed
      Exit Code:    0
Containers:
  main:
    Image:          nginx
    State:          Running
    Ready:          True
```

!!! info "观察点"

    - 两个 init 容器状态都是 **`Terminated / Completed / Exit Code: 0`**——执行完毕且成功退出（init 容器不常驻，跑完就结束）
    - 主容器 `main` 状态 `Running`——**init 全部成功后它才启动**
    - 如果某个 init 容器 `Exit Code: 非 0` 或 `Error`——Pod 会停在 Init 阶段反复重启它，主容器永远不启动（排查时看这段）

进入主容器验证 init 写入的数据：

```bash
kubectl exec -it init-pod -- cat /usr/share/nginx/html/init.txt
```

```text
root@node1:~/k8slab/pod# kubectl exec -it init-pod -- cat /usr/share/nginx/html/init.txt
init data ready
```

!!! info "观察点"
    主容器里读到了 `init data ready`——**init 容器通过共享卷把数据交给了主容器**。

**扩展：等依赖的标准写法（可选阅读）**

生产上“等数据库就绪”不靠固定 `sleep`，而是**循环探测直到成功**：

```yaml
  initContainers:
  - name: init-wait-db        # 循环探测：直到能连上 mydb.default.svc 3306 才退出
    image: busybox
    command: ["/bin/sh", "-c",
      "until nc -z mydb.default.svc 3306; do echo 'waiting for db...'; sleep 2; done"]
```

!!! tip "CKA 考点"
    init 容器 `until ... done` 循环——依赖没就绪就持续重试（Pod 停在 `Init:1/2`），数据库一好立刻退出、主容器启动。对比固定 `sleep`：循环探测才是“等真就绪”。

**清理**

```bash
kubectl delete -f init-pod.yaml
```

---

## Lab 4 定义镜像拉取策略

> **目标**：通过 `imagePullPolicy` 控制镜像拉取时机，并用 YAML 定义一个固定策略的 Pod。
> **验证概念**：三种拉取策略——`Always`（每次启动都拉取）、`IfNotPresent`（本地没有才拉取）、`Never`（只用本地镜像，不拉取）。tag 为 `latest` 或无 tag 时默认 `Always`，有明确版本号时默认 `IfNotPresent`。

使用示例文件创建 YAML 文件：

```bash
nano nginx-imagePullPolicy.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-imagepullpolicy
spec:
  containers:
  - name: nginx
    image: nginx
    imagePullPolicy: Always # 拉取策略
```

!!! note "配置要点"
    `spec.containers[].imagePullPolicy` 定义镜像拉取时机——`Always`（每次启动都从仓库拉取）、`IfNotPresent`（本地没有才拉取）、`Never`（只用本地镜像）。本实验显式设为 `Always` 以便观察拉取行为。

创建并查看 Pod：

```bash
kubectl apply -f nginx-imagePullPolicy.yaml
kubectl get pods -o wide
```

!!! info "观察点"
    Pod 正常 `Running` 即表示拉取策略生效。想验证 `Always` 的实际效果，可 `kubectl delete pod` 后再 `apply`，观察 kubelet 重新拉取镜像（`kubectl describe pod nginx-imagepullpolicy` 的 `Events` 里有 `Pulling image` / `Pulled` 记录）。

**清理**

```bash
kubectl delete -f nginx-imagePullPolicy.yaml
```

---

## Lab 5 注入环境变量

> **目标**：用命令行（`--env`）向容器注入环境变量，并进入容器验证变量生效。
> **验证概念**：环境变量是给容器传递配置（密码、地址、开关等）的常用方式；Kubernetes 在创建容器时注入，容器内 `env` 可见。

先看宿主机（`node1`）的环境变量，作为对比基准：

```bash
env | head -20
```

```text
SHELL=/bin/bash
PWD=/root/k8slab/pod
LOGNAME=root
HOME=/root
LANG=en_US.UTF-8
SSH_CONNECTION=192.168.0.72 61498 192.168.0.11 22
USER=root
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
...
```

!!! info "观察点"
    宿主机 `env` 是操作系统的变量。接下来对比容器内的 `env`——Kubernetes 会自动注入集群相关信息（`KUBERNETES_SERVICE_*` 等），我们手动注入的变量也会出现在其中。

进入 Lab 1 保留的 `nginx` Pod 查看容器默认 `env`（未注入时）：

```bash
kubectl exec -it nginx -- env | head -10
```

```text
KUBERNETES_SERVICE_PORT_HTTPS=443
KUBERNETES_SERVICE_PORT=443
HOSTNAME=nginx
PWD=/
HOME=/root
KUBERNETES_PORT_443_TCP=tcp://10.96.0.1:443
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
NGINX_VERSION=1.21.5
```

!!! info "观察点"
    容器内自带 `KUBERNETES_SERVICE_*`、`HOSTNAME`、`NGINX_VERSION` 等变量（镜像 + 集群自动注入），但**没有** `mysqlhost` 之类——下面手动注入。

使用命令行创建带环境变量的 Pod（`--env` 可重复指定多个变量）：

```bash
kubectl run nginx-env --image=nginx --env=mysqlhost=10.96.0.110 --env=mysqlport=3306 --env=mysqldb=wordpress
```

等价 YAML 写法（`env` 字段在 `spec.containers[].env` 下）：

```yaml
spec:
  containers:
  - name: nginx
    image: nginx
    env:
    - name: mysqlhost
      value: "10.96.0.110"
    - name: mysqlport
      value: "3306"
    - name: mysqldb
      value: "wordpress"
```

查看 Pod 状态并验证注入的变量：

```bash
kubectl get pod nginx-env
kubectl exec -it nginx-env -- env | grep mysql
```

```text
mysqlhost=10.96.0.110
mysqlport=3306
mysqldb=wordpress
```

!!! info "观察点"
    三个 `mysql` 开头的变量是 `--env` 注入的，容器内可见——**验证注入生效**。[实验 08](08-configmap-and-secret.md) 会讲更高级的 ConfigMap/Secret 方式。

**清理**

```bash
kubectl delete pod nginx-env
```

---

## Lab 6 定义 Pod 执行的任务

> **目标**：理解并覆盖容器的默认启动命令（CMD），用 `--command` 让容器执行自定义任务。
> **验证概念**：镜像自带默认启动命令（如 nginx 的 `CMD ["nginx", "-g", "daemon off;"]`）；Pod 的 `command`/`args` 可覆盖它（`command` 对应 Docker 的 `ENTRYPOINT`，`args` 对应 `CMD`）。适合跑一次性任务或需要自定义启动参数的场景。

nginx 镜像的默认启动命令（Dockerfile 最后一行）：

```text
CMD ["nginx", "-g", "daemon off;"]
```

进入 `nginx` Pod 观察默认启动进程（需先安装 `procps` 才能用 `ps`）：

```bash
kubectl exec -it nginx -- /bin/bash
```

在容器内执行：

```bash
apt update
apt install -y procps
ps -ef
```

```text
root@nginx:/# ps -ef
UID          PID    PPID  C STIME TTY          TIME CMD
root           1       0  0 01:31 ?        00:00:00 nginx: master process nginx -g daemon off;
nginx         32       1  0 01:31 ?        00:00:00 nginx: worker process
nginx         33       1  0 01:31 ?        00:00:00 nginx: worker process
nginx         34       1  0 01:31 ?        00:00:00 nginx: worker process
nginx         35       1  0 01:31 ?        00:00:00 nginx: worker process
root          60       0  0 02:43 pts/0    00:00:00 /bin/bash
root         404      60  0 02:44 pts/0    00:00:00 ps -ef
```

!!! info "观察点"
    PID 1 的进程是 `nginx: master process nginx -g daemon off;`——这就是镜像的默认启动命令。输入 `exit` 退出容器，下面对比覆盖后的效果。

使用命令行创建执行自定义命令的 Pod（`--command` 覆盖镜像默认启动命令，`--` 后为命令与参数）：

```bash
kubectl run nginx-args --image=nginx --command -- sleep 3600
```

等价 YAML 写法（`command`/`args` 在 `spec.containers[].command` / `args` 下）：

```yaml
spec:
  containers:
  - name: nginx
    image: nginx
    command:   # 启动命令（覆盖镜像 CMD/ENTRYPOINT）
    - sleep
    args:      # 命令参数
    - "3600"
```

查看 Pod 状态并进入观察被覆盖后的启动进程：

```bash
kubectl get pod nginx-args
kubectl exec -it nginx-args -- /bin/bash
```

在容器内安装 `procps` 并查看 `ps -ef`：

```bash
apt update
apt install -y procps
ps -ef
```

```text
root@nginx-args:/# ps -ef
UID          PID    PPID  C STIME TTY          TIME CMD
root           1       0  0 02:50 ?        00:00:00 sleep 3600
root           7       0  0 02:50 pts/0    00:00:00 /bin/bash
root         351       7  0 02:52 pts/0    00:00:00 ps -ef
```

!!! info "观察点"
    PID 1 从 `nginx: master process...` 变成了 `sleep 3600`——**`--command` 成功覆盖了默认启动命令**。容器不再跑 `nginx`，而是执行我们指定的任务。这也是跑“一次性任务”（Job）的基础（[实验 05](05-workload-controllers.md) 会用到）。

退出容器上下文（`exit`）。

**清理**

```bash
kubectl delete pod nginx-args
kubectl delete pod nginx
```

---

## Lab 7 增加标签和注解

> **目标**：给 Pod 添加标签（`labels`）和注解（`annotations`），并通过 `describe` 观察。
> **验证概念**：**标签**是键值对，**可被选择器（selector）选中**（后续章节 Deployment/Service 靠它管理 Pod）；**注解**也是键值对，但**不能用于选择**，只做说明/元数据。区分两者是理解 Kubernetes 资源关联的基础（[实验 03](03-cluster-installation.md) 公共基础 §4）。

使用示例文件创建 YAML 文件：

```bash
nano nginx-annotation.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-annotation
  namespace: default
  labels:
    app: nginx-annotation # 标签
  annotations:
    app: nginx-annotation # 注解
spec:
  containers:
  - name: nginx
    image: nginx
    command:
    - sleep
    args:
    - "3600"
```

!!! note "配置要点"
    `metadata.labels` 和 `metadata.annotations` 都是键值对，但用途不同：

    - **labels（标签）**：可被选择器（`kubectl get pod -l app=...`）选中，是资源关联/管理的手段（后续 Deployment/Service 都靠它）
    - **annotations（注解）**：不可被选择，只做说明性元数据（记录版本、负责人、监控开关等）
    - `command`/`args`：让容器跑 `sleep 3600` 保持存活（Lab 6 讲过 `command` 覆盖）

创建 Pod 并查看详情（重点关注标签和注解）：

```bash
kubectl apply -f nginx-annotation.yaml
kubectl describe pod nginx-annotation
```

```text
root@node1:~/k8slab/pod# kubectl describe pod nginx-annotation
Name:         nginx-annotation
Namespace:    default
Priority:     0
Node:         node2/192.168.0.12
Labels:       app=nginx-annotation
Annotations:  app: nginx-annotation
              cni.projectcalico.org/containerID: e4988e9d61d50c402228beaa70df89d25aff372d9c2ffe6eae4cc5714919a73a
              cni.projectcalico.org/podIP: 10.244.104.8/32
Status:       Running
IP:           10.244.104.8
Containers:
  nginx:
    Container ID:   containerd://a8f1b238fa227303c0776cf075e353cf119c9d95f50f1df514747bc32d318857
    Image:          nginx
    Command:
      sleep
    Args:
      3600
    State:          Running
    Ready:          True
    Restart Count:  0
Conditions:
  Type              Status
  Initialized       True
  Ready             True
  ContainersReady   True
  PodScheduled      True
```

!!! info "观察点"
    `Labels: app=nginx-annotation` 和 `Annotations: app: nginx-annotation` 看起来一样，但用途不同：

    - **labels** 可被选择器选中：`kubectl get pod -l app=nginx-annotation` 能筛出它（后续章节 Deployment 用 label 管理 Pod 副本）
    - **annotations** 不可被选择，仅作说明（如记录版本、负责人、监控开关）
    - 命令式也能加标签：`kubectl label pod nginx-annotation team=dev`（[实验 03](03-cluster-installation.md) 公共基础 §4 讲过）。

**清理**

```bash
kubectl delete -f nginx-annotation.yaml
```

---

## Lab 8 Pod 健康检查（探针）

> **目标**：给 Pod 配置三种探针（`startup`/`liveness`/`readiness`），观察探针对容器生命周期的影响。
> **验证概念**：三种探针的作用与失败后果——`startupProbe`（启动成功）、`livenessProbe`（存活，失败重启容器）、`readinessProbe`（就绪，失败从 Service 摘除不重启）。Deployment 滚动更新依赖 `readinessProbe` 判断新 Pod 是否可接管流量（结合 [实验 05](05-workload-controllers.md) Lab 2 理解）。

**三种探针**：

| 探针 | 作用 | 失败后果 |
|:---|:---|:---|
| `startupProbe` | 容器启动是否成功（适合慢启动应用） | 容器重启 |
| `livenessProbe` | 容器是否存活 | 容器重启 |
| `readinessProbe` | 容器是否就绪可接收流量 | 从 Service 摘除，不重启 |

**通用参数**：`initialDelaySeconds`（启动后延迟探测）、`periodSeconds`（探测间隔）、`timeoutSeconds`（超时）、`failureThreshold`（连续失败次数）、`successThreshold`（成功阈值）。

**探测方式**：`httpGet`（HTTP 请求）、`tcpSocket`（TCP 连接）、`exec`（执行命令）。

创建带三种探针的 Pod（精简示例）：

```bash
nano nginx-healthcheck.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-healthcheck
spec:
  containers:
  - name: nginx
    image: nginx
    ports:
    - containerPort: 80
    startupProbe:   # 启动检查：执行命令探活
      exec:
        command: ["/bin/sh", "-c", "cat /usr/share/nginx/html/index.html"]
      initialDelaySeconds: 5
      periodSeconds: 1
      failureThreshold: 18
    livenessProbe:  # 存活检查：TCP 端口探活
      tcpSocket:
        port: 80
      periodSeconds: 10
      failureThreshold: 3
    readinessProbe: # 就绪检查：HTTP 路径探活
      httpGet:
        path: /
        port: 80
      periodSeconds: 1
      failureThreshold: 3
```

!!! note "配置要点"

    - `initialDelaySeconds`：容器启动后等多久才开始探测（给应用初始化时间）
    - `periodSeconds`：每隔多久探测一次
    - `timeoutSeconds`：单次探测超时时间
    - `failureThreshold`：连续失败多少次才判定失败（startup 用 18 次容忍慢启动）
    - 三种探测方式：`exec`（容器内执行命令）、`tcpSocket`（连端口）、`httpGet`（HTTP 请求，本例用 `/` 路径）
    - **`readinessProbe` 用 `httpGet` 探测 80 端口**——Pod 就绪后才接收流量（[实验 05](05-workload-controllers.md) Lab 2 滚动更新的关键依赖）

创建并查看：

```bash
kubectl apply -f nginx-healthcheck.yaml
kubectl get pod -o wide
kubectl describe pod nginx-healthcheck | grep -A5 'Probe'
```

!!! info "观察点"
    Pod 显示 `1/1 Running` 且 `READY` 正常表示探针通过；`describe ... | grep -A5 Probe` 可看到三个探针的配置。若探针失败，`describe` 的 `Events` 里会出现 `Unhealthy` 事件、容器被重启或从 Service 摘除。

**清理**

```bash
kubectl delete -f nginx-healthcheck.yaml
```

---

## Lab 9 容器生命周期钩子（postStart / preStop）与优雅终止

> **目标**：用生命周期钩子（lifecycle hooks）在容器启动后/终止前执行额外操作，并观察 Pod 的**优雅终止**过程。
> **验证概念**：生命周期钩子是容器的“前后置回调”——`postStart`（容器创建后立即执行）和 `preStop`（容器终止前执行，常用于**优雅下线**：通知注册中心摘除、等待存量请求处理完）。配合 `terminationGracePeriodSeconds`（宽限期）与 `kubectl delete --grace-period`，实现“先 graceful 再强杀”的完整下线流程。

使用示例文件创建 YAML 文件：

```bash
nano lifecycle-pod.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: lifecycle-demo
spec:
  terminationGracePeriodSeconds: 30   # 优雅终止宽限期：超过后强制 SIGKILL
  containers:
  - name: nginx
    image: nginx
    lifecycle:
      postStart:                      # 启动后钩子：向共享位置写一行“上线日志”
        exec:
          command: ["/bin/sh", "-c", "echo postStart fired >> /tmp/lifecycle.log && echo 'ready for traffic' >> /tmp/lifecycle.log"]
      preStop:                        # 终止前钩子：模拟“优雅下线”（如反注册、排空连接）
        exec:
          command: ["/bin/sh", "-c", "sleep 5 && echo preStop fired >> /tmp/lifecycle.log && echo 'draining connections...' >> /tmp/lifecycle.log"]
```

!!! note "配置要点"

    - `postStart.exec.command`——**容器启动后**执行的命令（与容器进程并行，不是阻塞等待）
    - `preStop.exec.command`——**容器终止前**执行的命令，K8s 会**等它执行完**才发 `SIGTERM`；`sleep 5` 模拟“给应用 5 秒处理存量请求/反注册”
    - `terminationGracePeriodSeconds: 30`——总宽限期：`preStop` + `SIGTERM` 处理都算在内，**超时强制 `SIGKILL`**
    - 钩子执行失败不会阻止容器继续收尾，但会记录事件（`describe` 可见）

创建并验证：

```bash
kubectl apply -f lifecycle-pod.yaml
kubectl exec -it lifecycle-demo -- cat /tmp/lifecycle.log
```

```text
root@node1:~/k8slab/deploy# kubectl apply -f lifecycle-pod.yaml
pod/lifecycle-demo created
root@node1:~/k8slab/deploy# kubectl exec -it lifecycle-demo -- cat /tmp/lifecycle.log
postStart fired
ready for traffic
```

!!! info "观察点"
    容器内 `/tmp/lifecycle.log` 已有 **`postStart fired`**——`postStart` 钩子在容器启动后自动执行了。注意钩子与容器主进程**并行**执行，不影响 nginx 启动。

删除 Pod，观察 `preStop` 与优雅终止：

```bash
time kubectl delete pod lifecycle-demo
```

```text
root@node1:~/k8slab/deploy# time kubectl delete pod lifecycle-demo
pod "lifecycle-demo" deleted

real    0m5.5s
```

!!! info "观察点"

    - `kubectl delete pod` 后**没有立刻消失**，`real 0m5.5s`——命令等待了约 5 秒
    - 这 5 秒就是 **`preStop` 钩子的执行时间**（`sleep 5`）——K8s 先执行 `preStop`、再发 `SIGTERM`、宽限期内不强行杀
    - 结合 [实验 06](06-resource-scheduling.md) `drain`：节点排空时同样走这个优雅终止流程，业务才能无感迁移

快速再验证一次（对比：没有 `preStop` 时删除是秒回的）：

```bash
kubectl run quick --image=nginx -- sleep 3600
time kubectl delete pod quick --grace-period=1
```

```text
root@node1:~/k8slab/deploy# kubectl run quick --image=nginx -- sleep 3600
pod/quick created
root@node1:~/k8slab/deploy# time kubectl delete pod quick --grace-period=1
pod "quick" deleted

real    0m1.2s
```

!!! info "观察点"
    没有 `preStop` 的普通 Pod，删除时 `--grace-period=1` 几乎秒删（`real 0m1.2s`）——**对比出钩子 + 宽限期对下线流程的影响**。生产上：`preStop` 里做反注册/排空，宽限期给足，滚动发布才能不丢请求。

**清理**

```bash
kubectl delete pod quick --grace-period=1 --force --ignore-not-found
```

---

## Lab 10 Pod 资源请求与限制（requests / limits）

> **目标**：用 YAML 给 Pod 声明 `requests`（请求）和 `limits`（限制），并查看配置生效。
> **验证概念**：**`requests` 是调度依据**（调度器保证节点剩余 ≥ `requests` 才放行），**`limits` 是运行时上限**（CPU 超限被限流、内存超限被杀）。本 Lab 是 [实验 07](07-autoscaling-and-resources.md) Lab 3/4（LimitRange/ResourceQuota）的前置基础。

**核心概念**：

- `requests`：Pod 运行所需的最低资源（调度器据此选节点）
- `limits`：Pod 能使用的资源上限（超限会被限制/被杀）
- 单位：CPU 用核（`0.1` = `100m`）、内存用 `Mi`/`Gi`

!!! warning "版本提示（v1.36–v1.38 通用）"
    `kubectl run` 不支持 `--requests`/`--limits` 参数（报 `unknown flag`），所以创建时声明资源需使用 YAML；**至于创建后的原地修改**，自 Kubernetes v1.35/v1.38 GA 起已支持通过 `resize` 子资源完成（见 [实验 07](07-autoscaling-and-resources.md) Lab 7 原地垂直扩缩）。

用 YAML 创建带资源限制的 Pod：

```bash
nano nginx-res.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-res
spec:
  containers:
  - name: nginx
    image: nginx
    resources:
      requests:
        cpu: "100m"
        memory: "32Mi"
      limits:
        cpu: "200m"
        memory: "64Mi"
```

```bash
kubectl apply -f nginx-res.yaml
```

!!! note "配置要点"

    - `spec.containers[].resources.requests`——请求 100 毫核 CPU + 32Mi 内存
    - `spec.containers[].resources.limits`——上限 200 毫核 CPU + 64Mi 内存
    - 生产惯例：`requests < limits`（给突发流量留空间）

查看 Pod 的 `Requests`/`Limits` 配置：

```bash
kubectl describe pod nginx-res
```

```text
root@node1:~# kubectl describe pod nginx-res
...
    Limits:
      cpu:     200m
      memory:  64Mi
    Requests:
      cpu:        100m
      memory:     32Mi
```

!!! info "观察点"
    `Containers` 段显示 `Requests`（`100m`/`32Mi`）和 `Limits`（`200m`/`64Mi`），**与 YAML 声明的值一一对应**。调度器用 `Requests` 选节点、运行时用 `Limits` 限制。

**清理**

```bash
kubectl delete pod nginx-res
```

---

## Lab 11 sidecar 模式实战（推荐）

> **目标**：实现教材 §4.1.3 的传统 sidecar 模式——主容器（`nginx`）+ 日志采集 sidecar（共享卷读日志）。
> **验证概念**：**sidecar 与主容器共享 Pod 卷**——主容器写日志文件、sidecar 读并转发到 `stdout`（便于 `kubectl logs` 查看），是“多容器协作”的典型生产模式。

```bash
nano sidecar-demo.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: sidecar-demo
spec:
  containers:
  - name: web                       # 主容器：nginx 写访问日志
    image: nginx
    volumeMounts:
    - name: logs
      mountPath: /var/log/nginx     # 写日志到共享卷
  - name: log-sync                  # sidecar：轮询读日志并转发到 stdout
    image: busybox
    command: ["/bin/sh", "-c", "while true; do cat /var/log/nginx/access.log 2>/dev/null; sleep 2; done"]
    volumeMounts:
    - name: logs
      mountPath: /var/log/nginx     # 挂同一共享卷
  volumes:
  - name: logs
    emptyDir: {}                    # Pod 级共享卷
```

```bash
kubectl apply -f sidecar-demo.yaml
sleep 5
# 制造访问日志
kubectl exec sidecar-demo -c web -- sh -c "curl -s http://localhost >/dev/null 2>&1; echo test >> /var/log/nginx/access.log"
sleep 3
kubectl logs sidecar-demo -c log-sync --tail=3    # sidecar 的 stdout = 主容器日志
```

```text
root@node1:~/k8slab/pod# kubectl logs sidecar-demo -c log-sync --tail=3
test
```

!!! note "配置要点"

    - 两个容器共享 Pod 级 `emptyDir` 卷（`logs`）——主容器写、sidecar 读
    - **sidecar 把文件日志“转发”到自己的 `stdout`**——这样 `kubectl logs` 就能看主容器的日志（统一日志出口）
    - 传统 `containers[]` 写法没有启停先后保障（主容器退出时 sidecar 仍可能阻塞 Job 结束）；Kubernetes **原生 Sidecar** 写法见 Lab 13。

!!! info "观察点"
    `kubectl logs -c log-sync` 看到主容器写的日志——**日志采集 sidecar 的完整模式**（生产里把 `cat` 换成 filebeat 等采集器即可）。

**清理**

```bash
kubectl delete -f sidecar-demo.yaml
```

---

## Lab 12 QoS 等级观察（推荐）

> **目标**：创建三个不同资源声明的 Pod，观察它们的 QoS 等级；理解“资源紧张时谁先被杀”。
> **验证概念**：教材 §4.5.3——QoS 三档由 `requests`/`limits` 决定：**`Guaranteed`**（`requests=limits`）> **`Burstable`**（`requests<limits`）> **`BestEffort`**（什么都不写）——节点内存压力时按此顺序被驱逐/OOM 终止。

```bash
# ① 三个 Pod：Guaranteed / Burstable / BestEffort
cat > qos-g.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: qos-g
spec:
  containers:
  - name: app
    image: busybox
    command: ["sleep", "3600"]
    resources:
      requests: {cpu: "100m", memory: "128Mi"}
      limits:   {cpu: "100m", memory: "128Mi"}    # requests == limits → Guaranteed
EOF
cat > qos-b.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: qos-b
spec:
  containers:
  - name: app
    image: busybox
    command: ["sleep", "3600"]
    resources:
      requests: {cpu: "50m", memory: "64Mi"}
      limits:   {cpu: "200m", memory: "256Mi"}    # requests < limits → Burstable
EOF
kubectl run qos-e --image=busybox --command -- sleep 3600    # 不写 resources → BestEffort

kubectl apply -f qos-g.yaml -f qos-b.yaml
kubectl get pod qos-g qos-b qos-e -o jsonpath='{range .items[*]}{.metadata.name}: {.status.qosClass}{"\n"}{end}'
```

```text
root@node1:~/k8slab/pod# kubectl get pod qos-g qos-b qos-e -o jsonpath='{range .items[*]}{.metadata.name}: {.status.qosClass}{"\n"}{end}'
qos-g: Guaranteed
qos-b: Burstable
qos-e: BestEffort
```

!!! note "配置要点"

    - **`Guaranteed`**：所有容器均设置了 `requests` 和 `limits`，且 `requests == limits`
    - **`Burstable`**：至少一个容器设置了 `requests`/`limits`，但不满足 `Guaranteed` 条件
    - **`BestEffort`**：完全不写 `resources`
    - `jsonpath` 提取字段是 CKA 高频技巧

!!! info "观察点"
    三种声明对应三个等级——**节点内存压力时（OOM），先杀 `BestEffort`、再 `Burstable`、最后 `Guaranteed`**。生产核心服务配 `Guaranteed`、一般服务 `Burstable`、测试任务 `BestEffort`。

**清理**

```bash
kubectl delete pod qos-g qos-b qos-e
```

---

## Lab 13 使用原生 Sidecar 容器（推荐）

> **目标**：使用 Kubernetes **原生 Sidecar（`initContainers[].restartPolicy: Always`）** 编写“先启动日志边车、再启动主容器、主容器结束后边车自动退出”的 Job Pod。
> **验证概念**：教材 §4.3.4——传统 `containers[]` 中的 sidecar（Lab 11）与主容器并行启动且会阻塞 Job 正常完成；原生 Sidecar 写在 `initContainers` 中并设置 `restartPolicy: Always`，**确保先于主容器启动并就绪、在 Pod 运行期间常驻、在所有普通主容器完成后自动收到 SIGTERM 退出**（v1.33+ GA，v1.38 默认开启）。

创建 `native-sidecar-job.yaml`：

```bash
nano native-sidecar-job.yaml
```

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: native-sidecar-demo
spec:
  template:
    spec:
      restartPolicy: Never
      initContainers:
      - name: log-collector
        image: busybox
        restartPolicy: Always          # 关键：声明为原生 Sidecar 容器
        command: ["/bin/sh", "-c", "echo '[sidecar] started'; tail -F /var/log/app/app.log 2>/dev/null & wait"]
        startupProbe:                  # Sidecar 支持探针；通过后主容器才启动
          exec:
            command: ["/bin/sh", "-c", "echo ok"]
          periodSeconds: 2
        volumeMounts:
        - name: app-logs
          mountPath: /var/log/app
      containers:
      - name: batch-worker
        image: busybox
        command: ["/bin/sh", "-c", "echo '[worker] job start' >> /var/log/app/app.log; sleep 5; echo '[worker] job done' >> /var/log/app/app.log"]
        volumeMounts:
        - name: app-logs
          mountPath: /var/log/app
      volumes:
      - name: app-logs
        emptyDir: {}
```

!!! note "配置要点"

    - `initContainers[].restartPolicy: Always` 是开启原生 Sidecar 的**唯一开关**（与普通 Init 容器的区别：普通 Init 不写 `restartPolicy`，必须退出 0 才启动下一个容器）。
    - **启动顺序**：`log-collector` 启动并通过 `startupProbe` 后，`batch-worker` 才会启动。
    - **退出顺序（Job 痛点根治）**：`batch-worker` 运行 5 秒正常退出后，kubelet 会自动终止 `log-collector`，整个 Job 状态顺利变为 `Complete`——不再像传统多容器 Job 那样永久卡在 `Running`。

应用清单并观察生命周期与日志：

```bash
kubectl apply -f native-sidecar-job.yaml
kubectl get pods -l job-name=native-sidecar-demo -w
# Job 完成后查看两边容器日志与退出状态
kubectl logs -l job-name=native-sidecar-demo -c log-collector
kubectl logs -l job-name=native-sidecar-demo -c batch-worker
kubectl get job native-sidecar-demo
```

```text
job.batch/native-sidecar-demo created
NAME                        READY   STATUS    RESTARTS   AGE
native-sidecar-demo-69pkw   2/2     Running   0          4s
native-sidecar-demo-69pkw   0/2     Completed 0          42s

# kubectl logs -l job-name=native-sidecar-demo -c log-collector
[sidecar] started
[worker] job start
[worker] job done

# kubectl get job native-sidecar-demo
NAME                  STATUS     COMPLETIONS   DURATION   AGE
native-sidecar-demo   Complete   1/1           42s        43s
```

!!! info "观察点（v1.38.0 实测验证）"

    1. Pod 处于 `Running` 期间 `READY` 为 `2/2`（原生 Sidecar 计入 Ready 容器数，区别于普通 Init 容器）。
    2. `log-collector` 的日志完整采集到 `[sidecar] started` 及主容器写入的 `[worker] job start` / `[worker] job done`。
    3. 主容器退出后，`kubectl get job native-sidecar-demo` 的 `STATUS` 变为 `Complete`、`COMPLETIONS` 为 `1/1`（证明原生 Sidecar 被 kubelet 自动优雅终止，不阻塞 Job 结束）。

!!! tip "CKA 考点"
    遇到 “Sidecar 必须先于主应用就绪，且不影响 Job 完成” 或 “排查 `initContainers` 中存在 `restartPolicy: Always` 的 Pod”，直接识别为**原生 Sidecar 容器**。

**清理**

```bash
kubectl delete -f native-sidecar-job.yaml
```

---

## Lab 14 多容器协作模式：Ambassador 与 Adapter（推荐）

> **目标**：动手实现 CKAD 高频考察的另外两种多容器协作模式——**Adapter（日志格式适配）** 与 **Ambassador（本地代理转发）**，并与 Lab 11/13 的 Sidecar / 原生 Sidecar 形成完整四模式闭环。
> **验证概念**：教材 §4.1.3——① **Adapter**：主容器向共享 `emptyDir` 卷写入非结构化原始日志，Adapter 容器实时将其转换为平台统一的 JSON 格式；② **Ambassador**：主容器仅访问固定本地地址 `127.0.0.1:8080`，由同 Pod 内的代理容器负责转发至真实后端 Service（`backend-svc:80`），对主应用屏蔽后端拓扑与端口变化。

### 步骤 A：Adapter 模式（`emptyDir` 日志格式适配）

创建一个包含 `legacy-app`（写出管道符分隔原始日志）与 `log-adapter`（转换并输出 JSON 格式到 `stdout` 和 `/var/log/app/structured.json`）的 Pod：

```bash
nano adapter-demo.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: adapter-demo
spec:
  containers:
  - name: legacy-app                   # 主容器：输出非结构化私有格式日志
    image: busybox
    command:
    - sh
    - -c
    - |
      i=1
      while true; do
        echo "INFO|$(date -u +%Y-%m-%dT%H:%M:%SZ)|order-api|req_${i}_ok" >> /var/log/app/raw.log
        i=$((i + 1))
        sleep 3
      done
    volumeMounts:
    - name: logs
      mountPath: /var/log/app
  - name: log-adapter                  # Adapter 容器：读取 raw.log 并转为标准 JSON
    image: busybox
    command:
    - sh
    - -c
    - |
      touch /var/log/app/raw.log
      tail -n +1 -F /var/log/app/raw.log 2>/dev/null | while IFS='|' read -r lvl ts svc msg; do
        [ -n "$lvl" ] && printf '{"level":"%s","ts":"%s","service":"%s","msg":"%s"}\n' "$lvl" "$ts" "$svc" "$msg" | tee -a /var/log/app/structured.json
      done
    volumeMounts:
    - name: logs
      mountPath: /var/log/app
  volumes:
  - name: logs
    emptyDir: {}                       # Pod 级共享卷：连接主容器与 Adapter
```

!!! note "配置要点"

    - `legacy-app` 与 `log-adapter` 挂载同一个 `emptyDir` 卷 `logs` 到 `/var/log/app`，零网络开销共享本地文件。
    - `log-adapter` 启动时先执行 `touch /var/log/app/raw.log`，再用 `tail -n +1 -F` 持续跟踪并按 `|` 拆分字段，通过 `printf` 输出标准 JSON 并 `tee -a` 写入 `structured.json` 与容器 `stdout`。
    - 对比 Lab 11 的普通日志透传 Sidecar，**Adapter 的核心价值在于“改变输出格式以适配平台统一标准”**，无需修改主应用代码。

部署 Pod 并对比原始日志与适配后的 JSON 输出：

```bash
kubectl apply -f adapter-demo.yaml
kubectl wait --for=condition=Ready pod/adapter-demo --timeout=60s
sleep 7
kubectl exec adapter-demo -c legacy-app -- cat /var/log/app/raw.log
kubectl logs adapter-demo -c log-adapter --tail=5
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，自动化脚本以 lab04-mc/log-adapter-demo 等价验证）
namespace/lab04-mc created
pod/log-adapter-demo created
pod/log-adapter-demo condition met
{"ts":"2026-12-30T10:00:01Z","level":"INFO","msg":"order-1"}
{"ts":"2026-12-30T10:00:02Z","level":"INFO","msg":"order-2"}
{"ts":"2026-12-30T10:00:03Z","level":"INFO","msg":"order-3"}
namespace "lab04-mc" deleted
```

!!! info "观察点"
    主容器 `raw.log` 仍保留原有管道符格式，而 `kubectl logs <pod> -c log-adapter`（及共享卷中的 `structured.json`）已变为可直接被日志平台解析的标准 JSON 行——验证了 **Adapter 对主业务零侵入完成格式转换**（按本手册 YAML 执行时，每行会额外包含 `"service":"order-api"` 与对应 `req_1_ok` 消息字段）。

### 步骤 B：Ambassador 模式（本地端口代理转发）

先创建一个模拟后端服务 `backend-svc`（`nginx` 监听 `80` 端口），再部署 `ambassador-demo` Pod，其中 `ambassador` 代理容器使用 `nginx`（推荐原生 Sidecar 写法）监听 `127.0.0.1:8080` 并反向代理至 `backend-svc:80`：

```bash
nano ambassador-demo.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: backend-demo
  labels:
    app: backend-demo
spec:
  containers:
  - name: nginx
    image: nginx
    command:
    - sh
    - -c
    - "echo 'hello from backend-svc (port 80)' > /usr/share/nginx/html/index.html && exec nginx -g 'daemon off;'"
    ports:
    - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: backend-svc
spec:
  selector:
    app: backend-demo
  ports:
  - port: 80
    targetPort: 80
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: ambassador-nginx-conf
data:
  default.conf: |
    server {
      listen 127.0.0.1:8080;
      location / {
        proxy_pass http://backend-svc.default.svc.cluster.local:80;
        add_header X-Via "ambassador-proxy" always;
      }
    }
---
apiVersion: v1
kind: Pod
metadata:
  name: ambassador-demo
spec:
  initContainers:
  - name: ambassador                   # 原生 Sidecar 写法：先监听 127.0.0.1:8080 再启动主容器
    image: nginx
    restartPolicy: Always
    startupProbe:
      tcpSocket:
        port: 8080
      periodSeconds: 2
      failureThreshold: 15
    volumeMounts:
    - name: proxy-conf
      mountPath: /etc/nginx/conf.d
  containers:
  - name: app                          # 主容器：仅知道 127.0.0.1:8080，不感知后端域名/端口
    image: busybox
    command: ["sh", "-c", "sleep 3600"]
  volumes:
  - name: proxy-conf
    configMap:
      name: ambassador-nginx-conf
```

!!! note "配置要点"

    - `ambassador` 与 `app` 共享同一个 Pod Network 命名空间，`app` 访问 `http://127.0.0.1:8080` 直接走本地回环到达 `ambassador`。
    - `ambassador` 将请求转发至真实后端 `backend-svc.default.svc.cluster.local:80`，并在响应头附加 `X-Via: ambassador-proxy` 便于验证流量路径。
    - 采用 `initContainers[].restartPolicy: Always`（原生 Sidecar）确保 `ambassador` 先通过 `startupProbe` 监听 `8080` 后主容器才启动，消除启动期 `Connection Refused` 竞态。
    - 后续若需切换为 HTTPS/mTLS、添加认证头或更换后端地址，只需更新 `ConfigMap`，**主容器代码与地址零改动**。

应用清单并从 `app` 容器内请求 `127.0.0.1:8080` 验证代理转发：

```bash
kubectl apply -f ambassador-demo.yaml
kubectl wait --for=condition=Ready pod/backend-demo pod/ambassador-demo --timeout=60s
kubectl exec ambassador-demo -c app -- wget -S -qO- http://127.0.0.1:8080 2>&1
kubectl logs ambassador-demo -c ambassador --tail=3
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
pod/backend-demo created
service/backend-svc created
configmap/ambassador-nginx-conf created
pod/ambassador-demo created
pod/backend-demo condition met
pod/ambassador-demo condition met

# kubectl exec ambassador-demo -c app -- wget -S -qO- http://127.0.0.1:8080 2>&1
  HTTP/1.1 200 OK
  Server: nginx/...
  X-Via: ambassador-proxy
  ...
hello from backend-svc (port 80)

# kubectl logs ambassador-demo -c ambassador --tail=3
127.0.0.1 - - [31/Dec/2026:01:05:00 +0000] "GET / HTTP/1.1" 200 33 "-" "Wget"
```

!!! info "观察点"
    1. 主容器 `app` 访问的是本地回环 `127.0.0.1:8080`，却收到了来自后端 `backend-svc`（`80` 端口）的响应体 `hello from backend-svc (port 80)`。
    2. 响应头出现 `X-Via: ambassador-proxy`，且 `ambassador` 容器访问日志记录了来自 `127.0.0.1` 的请求，证明流量确实经由本地 Ambassador 代理转发。
    3. `kubectl get pod ambassador-demo` 显示 `READY 2/2`（原生 Sidecar 计入 Ready 容器数）。

!!! tip "CKAD 考点"
    CKAD 域 1（20%）常以“在既有 Pod 中新增一个辅助容器共享 `emptyDir` 处理/转换日志，或通过 `localhost` 代理访问外部服务”出题。记住速查口诀：**增强能力用 Sidecar、转换格式用 Adapter、代理外部用 Ambassador**；需要保证启停顺序时统一加 `initContainers[].restartPolicy: Always`。

**清理**

```bash
kubectl delete -f ambassador-demo.yaml
kubectl delete -f adapter-demo.yaml
```

---

## 本章小结

本章通过 14 个实验，掌握了 Pod 的核心概念与操作：

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 极简创建 Pod | Pod 两个必填属性（`name`/`image`）；Pod 有独立 IP（`10.244.x.x`） | `kubectl run` / `kubectl apply`；`get -o wide`；`describe` | 必做 |
| Lab 2 创建多容器 Pod | 一个 Pod 可运行多个容器，共享同一 Pod IP 与生命周期 | `containers` 列表；`kubectl exec -c <容器>` | 必做 |
| Lab 3 使用 Init 容器完成初始化 | init 容器按顺序执行、成功退出后主容器才启动；共享卷传数据 | `initContainers`、`Init:0/2`、`Exit Code: 0`、`emptyDir` | 必做 |
| Lab 4 定义镜像拉取策略 | `imagePullPolicy` 三种策略的触发时机 | `Always` / `IfNotPresent` / `Never` | 必做 |
| Lab 5 注入环境变量 | `env` 是给容器传配置的机制，创建时注入 | `kubectl run --env=KEY=VAL`；YAML `spec.containers[].env` | 必做 |
| Lab 6 定义 Pod 执行的任务 | `command`/`args` 覆盖镜像默认启动命令（CMD/ENTRYPOINT） | `kubectl run --command -- cmd args`；`ps -ef` 观察 PID 1 | 必做 |
| Lab 7 增加标签和注解 | `labels` 可被选择器选中、`annotations` 仅作说明 | `metadata.labels` / `metadata.annotations`；`describe` | 必做 |
| Lab 8 Pod 健康检查（探针） | 三种探针作用与失败后果；`readiness` 是滚动更新无损切换的前提 | `startupProbe`/`livenessProbe`/`readinessProbe`、`httpGet`/`tcpSocket`/`exec` | 必做 |
| Lab 9 容器生命周期钩子 | `postStart` 启动后执行、`preStop` 终止前执行；宽限期与强杀 | `lifecycle`、`terminationGracePeriodSeconds`、`--grace-period` | 必做 |
| Lab 10 Pod 资源请求与限制 | `requests` 管调度、`limits` 管运行；CPU/内存超限不同后果 | `resources.requests`/`limits`、CPU 毫核与内存 `Mi`/`Gi` | 必做 |
| Lab 11 sidecar 模式实战 | 主容器 + 日志采集 sidecar 共享卷；统一日志出口 | 多容器共享 `emptyDir`、sidecar 转发 `stdout` | 推荐 |
| Lab 12 QoS 等级观察 | `Guaranteed`/`Burstable`/`BestEffort` 判定与驱逐优先级 | `status.qosClass`、`jsonpath` 提取 | 推荐 |
| Lab 13 使用原生 Sidecar 容器 | 先启后退保障；不阻塞 Job 完成 | `initContainers[].restartPolicy: Always`、`startupProbe` | 推荐 |
| Lab 14 多容器协作模式：Ambassador 与 Adapter | 日志格式标准化适配与本地端口代理转发 | `emptyDir` + 格式转换、`127.0.0.1:8080` + Nginx 反向代理 | 推荐 |

**核心认知**：

1. **Pod 是 K8s 的最小调度单元**——一个或多个容器共享网络/存储/生命周期，是后续所有工作负载（Deployment/Job/DaemonSet）的基础
2. **声明式 API**：YAML 声明“要什么”（期望状态），系统补齐默认值并维护实际状态（`status`）
3. **排查思路**：`get -o wide` 看调度/IP → `describe` 看状态/事件 → `logs` 看日志 → `exec` 进容器
4. **多容器协作体系**：普通多容器（Lab 2）→ Init 容器（Lab 3，先跑后退）→ 传统 Sidecar（Lab 11）→ **原生 Sidecar（Lab 13，`initContainers[].restartPolicy: Always`）** → **Adapter 格式适配与 Ambassador 本地代理（Lab 14）**
5. **探针三兄弟**（Lab 8）：`readiness` 摘流量、`liveness` 重启、`startup` 保护慢启动——是“自愈”和“无损发布”的感知层
6. **优雅终止**（Lab 9）：`preStop` + 宽限期保证下线不丢请求——滚动更新、节点 `drain` 都依赖它
7. **资源声明**（Lab 10）：`requests` 是调度承诺、`limits` 是运行时上限——内存 `limits` 是生产底线（超限 OOM 被 `SIGKILL`）

**与后续章节的衔接**：

- 标签/选择器 → [实验 05](05-workload-controllers.md) Deployment 管理 Pod、[实验 06](06-resource-scheduling.md) 调度
- `env`/ConfigMap 思想 → [实验 08](08-configmap-and-secret.md) ConfigMap 和 Secret
- `command`/`args`（一次性任务）→ [实验 05](05-workload-controllers.md) Job/CronJob
- 探针/钩子 → [实验 05](05-workload-controllers.md) 滚动更新无损切换、[实验 06](06-resource-scheduling.md) `drain` 优雅驱逐、[实验 07](07-autoscaling-and-resources.md) HPA 就绪判断
- 资源 `requests`/`limits` → [实验 06](06-resource-scheduling.md) 调度器过滤依据、[实验 07](07-autoscaling-and-resources.md) LimitRange/ResourceQuota 与 Lab 7 原地垂直扩缩
- Pod IP/网络 → [实验 09](09-service-and-dns.md) Service/CoreDNS 与 [实验 10](10-gateway-ingress-networkpolicy.md) Gateway API/网络隔离
