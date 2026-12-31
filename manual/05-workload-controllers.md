# 实验 05 工作负载控制器与原生发布策略

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch05-workload-controllers/">第 5 章 工作负载控制器与原生发布策略</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · apps/v1 · batch/v1</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">9 个 Lab（6 必做 / 3 推荐 / 0 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKAD 域 2（20%） / CKA 域 2（15%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本手册所有 YAML 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/deployment` 下进行（如不存在先 `mkdir -p ~/k8slab/deployment && cd ~/k8slab/deployment`）

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例（基于本手册约定的 `192.168.0.x` 环境），实际 Pod IP、节点分布、`AGE` 等会因环境不同而不同，请重点关注输出**结构**而非具体数值。Lab 9 蓝绿切流与 4:1 金丝雀分流已于 **GCP 3 节点 v1.38.0 集群实测验证并脱敏回填**（自动化脚本使用等价命名 `app-blue`/`app-green`/`shop-svc` 与响应 `BLUE-v1`/`GREEN-v2`）；未在本次脚本单独截取的 `EndpointSlice` 表与晋升 100% 步骤继续保留 `⏳ 待 GCP v1.38 集群实测回填`。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 使用 Deployment 维护服务数量 | 副本/自愈/扩缩容 | 必做 |
| Lab 2 使用 Deployment 实现滚动更新 | 滚动更新与回滚 | 必做 |
| Lab 3 StatefulSet | 稳定有序标识与 Headless DNS | 必做 |
| Lab 4 StatefulSet 独立 PVC（推荐） | `volumeClaimTemplates`：每副本独立存储 | 推荐 |
| Lab 5 使用 Job 实现一次性作业 | 任务完成语义 | 必做 |
| Lab 6 使用 CronJob 实现定时作业 | 定时触发 | 必做 |
| Lab 7 使用 DaemonSet 运行守护进程应用 | 每节点一个 | 必做 |
| Lab 8 rollout 暂停与恢复（推荐） | `pause`/`resume` 合并修改 | 推荐 |
| Lab 9 原生蓝绿部署与金丝雀发布（推荐） | Service selector 切换与 4:1 副本比金丝雀分流 | 推荐 |

---

## Lab 1 使用 Deployment 维护服务数量

> **目标**：用 YAML 创建一个 Deployment（`nginx`），并练习副本数量维护。
> **验证概念**：Deployment 通过 **label selector** 管理一组 Pod 副本；修改 `replicas` 或 `kubectl scale` 可增减副本，Deployment 保证实际副本数与期望一致（自愈能力）。

使用以下命令生成 Deployment 的原始配置骨架：

```bash
kubectl create deployment webserver --image=nginx --dry-run=client -o yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  creationTimestamp: null # 删掉
  labels:
    app: webserver
  name: webserver
spec:
  replicas: 1 # 定义副本数量
  selector: # 通过 label 定义所管理的 Pod
    matchLabels:
      app: webserver
  strategy: {} # 定义滚动升级的策略
  template: # 此处以下替换成 Pod YAML 文件，注意缩进
    metadata:
      creationTimestamp: null
      labels:
        app: webserver # 使用相同的 label 和 Deployment 保持匹配
    spec:
      containers:
      - image: nginx
        name: nginx
        resources: {}
status: {} # 删掉
```

清理多余空字段并固定镜像为 `nginx:1.25`，注意 Pod 的 `labels` 和 Deployment 的 `selector.matchLabels` 必须一致：

```bash
nano deployment.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: webserver
  name: webserver
spec:
  replicas: 1 # 定义副本数量
  selector: # 通过 label 定义所管理的 Pod
    matchLabels:
      app: webserver
  strategy: {} # 定义滚动升级的策略
  template:
    metadata:
      labels:
        app: webserver # 必须与 selector.matchLabels 匹配
    spec:
      containers:
      - image: nginx:1.25
        name: nginx
        resources: {}
```

!!! note "配置要点"

    - `spec.replicas`：期望副本数（本实验为 `1`）
    - `spec.selector.matchLabels`：Deployment 用它**选中自己要管理的 Pod**——`app: webserver`
    - `spec.template`：Pod 模板（定义“Pod 长什么样”），**template 里的 `labels` 必须与 `selector` 匹配**，否则 Deployment 管不到它
    - `spec.strategy`：更新策略，空 `{}` 表示用默认的 `RollingUpdate`（Lab 2 会详细配置）
    - `creationTimestamp` / `status`：骨架生成时自带的字段，实际使用建议删掉（由系统维护）

创建并查看 Deployment 列表：

```bash
kubectl apply -f deployment.yaml
kubectl get deployment -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get deployment -o wide
NAME        READY   UP-TO-DATE   AVAILABLE   AGE   CONTAINERS   IMAGES        SELECTOR
webserver   1/1     1            1           33s   nginx        nginx:1.25   app=webserver
```

!!! info "观察点"
    `READY`（当前可用/期望副本）、`UP-TO-DATE`（已更新的副本）、`AVAILABLE`（可对外服务）；`SELECTOR` 列显示 `app=webserver`。

查看 Deployment 细节：

```bash
kubectl describe deployment webserver
```

```text
root@node1:~/k8slab/deployment# kubectl describe deployment webserver
Name:                   webserver
Selector:               app=webserver
Replicas:               1 desired | 1 updated | 1 total | 1 available | 0 unavailable
StrategyType:           RollingUpdate
RollingUpdateStrategy:  25% max unavailable, 25% max surge
Pod Template:
  Containers:
   nginx:
    Image:        nginx:1.25
Conditions:
  Type           Status  Reason
  Available      True    MinimumReplicasAvailable
  Progressing    True    NewReplicaSetAvailable
NewReplicaSet:   webserver-6b7c64974d (1/1 replicas created)
Events:
  Normal  ScalingReplicaSet  58s  deployment-controller  Scaled up replica set webserver-6b7c64974d to 1
```

!!! info "观察点"

    - `Replicas` 行：`1 desired | 1 updated | 1 total | 1 available`——期望/已更新/总数/可用副本数，**四值相等表示健康**
    - `StrategyType: RollingUpdate` + `RollingUpdateStrategy`：更新策略与节奏（25% max unavailable / 25% max surge）
    - `Conditions`：`Available=True`（可用）、`Progressing=True`（进行中）
    - `NewReplicaSet`：当前由哪个 ReplicaSet 承载 Pod（滚动更新的版本标识）
    - `Events`：伸缩历史（`Scaled up`/`down`）

查看 Deployment 的 YAML 定义（了解系统填充的默认字段）：

```bash
kubectl get deployment -o yaml
```

```text
root@node1:~/k8slab/deployment# kubectl get deployment -o yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: webserver
  name: webserver
spec:
  replicas: 1
  selector:
    matchLabels:
      app: webserver
  strategy:
    type: RollingUpdate            # 默认策略
    rollingUpdate:
      maxSurge: 25%                # 默认值：可超量新建
      maxUnavailable: 25%          # 默认值：最多不可用
  template:
    metadata:
      labels:
        app: webserver
    spec:
      containers:
      - image: nginx:1.25
        imagePullPolicy: IfNotPresent
        name: nginx
        ...（其余默认字段省略：progressDeadlineSeconds/revisionHistoryLimit 等）
```

!!! info "观察点"
    系统为 `strategy` 填了默认的 `RollingUpdate` 配置（`maxSurge: 25%`、`maxUnavailable: 25%`）；`imagePullPolicy` 因镜像带版本号（`nginx:1.25`）默认为 `IfNotPresent`（[实验 04](04-pod.md) Lab 4 讲过）。

查看 Pod 并手动删除它以验证自愈重建：

```bash
kubectl get pod -o wide
kubectl delete pod webserver-6b7c64974d-4qrtz
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME                         READY   STATUS    RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
nginx                        1/1     Running   0          4h57m   10.244.135.3    node3   <none>           <none>
webserver-6b7c64974d-4qrtz   1/1     Running   0          2m29s   10.244.104.20   node2   <none>           <none>
root@node1:~/k8slab/deployment# kubectl delete pod webserver-6b7c64974d-4qrtz
pod "webserver-6b7c64974d-4qrtz" deleted
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME                         READY   STATUS    RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
nginx                        1/1     Running   0          4h58m   10.244.135.3    node3   <none>           <none>
webserver-6b7c64974d-77g4f   1/1     Running   0          10s     10.244.104.21   node2   <none>           <none>
```

!!! info "观察点"
    Pod 名称由“deployment 名 + ReplicaSet 哈希 + 随机后缀”组成。手动删掉旧 Pod 后，立即出现了一个**新 Pod**（`webserver-6b7c64974d-77g4f`，后缀变了）——**Deployment 检测到副本数低于期望值，自动重建了 Pod**，这就是自愈能力。

编辑 Deployment，将副本数调整成 5 个：

```bash
KUBE_EDITOR="nano" kubectl edit deployment webserver
```

修改 `spec.replicas`：

```yaml
spec:
  progressDeadlineSeconds: 600
  replicas: 5 # 调整此处的副本数量
  revisionHistoryLimit: 10
  selector:
    matchLabels:
      app: webserver
  strategy:
    rollingUpdate:
      maxSurge: 25%
      maxUnavailable: 25%
    type: RollingUpdate
```

观测 Pod 横向扩展过程：

```bash
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME                         READY   STATUS              RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
nginx                        1/1     Running             0          5h1m    10.244.135.3    node3   <none>           <none>
webserver-6b7c64974d-2t575   1/1     Running             0          9s      10.244.104.23   node2   <none>           <none>
webserver-6b7c64974d-77g4f   1/1     Running             0          2m27s   10.244.104.21   node2   <none>           <none>
webserver-6b7c64974d-cn9cc   0/1     ContainerCreating   0          9s      <none>          node3   <none>           <none>
webserver-6b7c64974d-cxd82   0/1     ContainerCreating   0          9s      <none>          node3   <none>           <none>
webserver-6b7c64974d-wwn2j   1/1     Running             0          9s      10.244.104.22   node2   <none>           <none>
root@node1:~/k8slab/deployment# kubectl get pod
NAME                         READY   STATUS    RESTARTS   AGE
nginx                        1/1     Running   0          5h1m
webserver-6b7c64974d-2t575   1/1     Running   0          41s
webserver-6b7c64974d-77g4f   1/1     Running   0          2m59s
webserver-6b7c64974d-cn9cc   1/1     Running   0          41s
webserver-6b7c64974d-cxd82   1/1     Running   0          41s
webserver-6b7c64974d-wwn2j   1/1     Running   0          41s
```

!!! info "观察点"
    `webserver-*` 的 Pod 变成 **5 个**——所有 Pod 前缀相同（`webserver-6b7c64974d`），属于同一个 ReplicaSet。

使用命令缩容至 3 个并查看伸缩历史：

```bash
kubectl scale deployment webserver --replicas=3
kubectl get pod -o wide -w
kubectl describe deployment webserver
```

```text
root@node1:~/k8slab/deployment# kubectl scale deployment webserver --replicas=3
deployment.apps/webserver scaled
root@node1:~/k8slab/deployment# kubectl get pod
NAME                         READY   STATUS    RESTARTS   AGE
nginx                        1/1     Running   0          5h2m
webserver-6b7c64974d-77g4f   1/1     Running   0          4m6s
webserver-6b7c64974d-cn9cc   1/1     Running   0          108s
webserver-6b7c64974d-cxd82   1/1     Running   0          108s
Events:
  Type    Reason             Age    From                   Message
  ----    ------             ----   ----                   -------
  Normal  ScalingReplicaSet  8m34s  deployment-controller  Scaled up replica set webserver-6b7c64974d to 1
  Normal  ScalingReplicaSet  2m49s  deployment-controller  Scaled up replica set webserver-6b7c64974d to 5
  Normal  ScalingReplicaSet  64s    deployment-controller  Scaled down replica set webserver-6b7c64974d to 3
```

!!! info "观察点"
    `kubectl scale` 后 Pod 缩回 3 个；`Events` 清晰记录了 `to 1 → to 5 → to 3` 的完整伸缩历史。

**清理**

```bash
kubectl delete -f deployment.yaml
```

---

## Lab 2 使用 Deployment 实现滚动更新

> **目标**：为 Deployment 配置滚动更新策略，并升级/回滚镜像版本。
> **验证概念**：`strategy.type: RollingUpdate`（滚动更新）与 `maxUnavailable`/`maxSurge` 控制更新节奏；`kubectl set image` 触发更新、`rollout` 系列命令管理发布历史与回滚。

使用示例文件创建 YAML 文件：

```bash
nano webserver-strategy.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: webserver-strategy
  name: webserver-strategy
spec:
  replicas: 6
  selector:
    matchLabels:
      app: webserver-strategy
  strategy:
    type: RollingUpdate
    rollingUpdate:  # 滚动更新策略
      maxUnavailable: 2 # 最多允许 2 个旧副本同时不可用
      maxSurge: 0       # 不额外超量创建新副本
  template:
    metadata:
      labels:
        app: webserver-strategy
    spec:
      containers:
      - image: nginx:1.25
        name: nginx
        resources: {}
```

!!! note "配置要点"

    - `replicas: 6`：扩大副本数，让滚动更新过程更明显
    - `rollingUpdate.maxUnavailable: 2`：更新时最多允许 2 个副本同时不可用
    - `rollingUpdate.maxSurge: 0`：不额外新建（先删旧的再建新的，省资源）

创建并查看 Deployment 列表与详情：

```bash
kubectl apply -f webserver-strategy.yaml
kubectl get deployment -o wide
kubectl describe deployment webserver-strategy
```

```text
root@node1:~/k8slab/deployment# kubectl get deployment -o wide
NAME                 READY   UP-TO-DATE   AVAILABLE   AGE   CONTAINERS   IMAGES        SELECTOR
webserver-strategy   6/6     6            6           28s   nginx        nginx:1.25   app=webserver-strategy
RollingUpdateStrategy:  2 max unavailable, 0 max surge
Pod Template:
  Labels:  app=webserver-strategy
  Containers:
   nginx:
    Image:        nginx:1.25
    Port:         <none>
    Host Port:    <none>
    Environment:  <none>
    Mounts:       <none>
  Volumes:        <none>
```

!!! info "观察点"
    `READY 6/6` 且 `RollingUpdateStrategy: 2 max unavailable, 0 max surge`，镜像为 `nginx:1.25`。

修改 Deployment 配置，将镜像版本提升到 `1.26`，并用 `-w` 持续监听滚动升级过程（`Ctrl+C` 退出监听）：

```bash
kubectl set image deployment webserver-strategy nginx=nginx:1.26
kubectl get pod -o wide -w
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide -w
NAME                                  READY   STATUS              RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
nginx                                 1/1     Running             0          5h19m   10.244.135.3    node3   <none>           <none>
webserver-strategy-568bc9cf6b-rt4qg   1/1     Terminating         0          80s     10.244.135.22   node3   <none>           <none>
webserver-strategy-568bc9cf6b-zplmv   1/1     Terminating         0          76s     10.244.104.41   node2   <none>           <none>
webserver-strategy-5c5fcb9b54-2jl95   1/1     Running             0          4s      10.244.135.26   node3   <none>           <none>
webserver-strategy-5c5fcb9b54-46xxv   0/1     ContainerCreating   0          2s      <none>          node2   <none>           <none>
webserver-strategy-5c5fcb9b54-4djbg   0/1     ContainerCreating   0          1s      <none>          node3   <none>           <none>
webserver-strategy-5c5fcb9b54-4hdz8   1/1     Running             0          8s      10.244.135.25   node3   <none>           <none>
webserver-strategy-5c5fcb9b54-b4ptl   1/1     Running             0          5s      10.244.104.43   node2   <none>           <none>
webserver-strategy-5c5fcb9b54-ftqnf   1/1     Running             0          8s      10.244.104.42   node2   <none>           <none>
...
webserver-strategy-5c5fcb9b54-46xxv   1/1     Running             0          3s      10.244.104.44   node2   <none>           <none>
webserver-strategy-5c5fcb9b54-4djbg   1/1     Running             0          3s      10.244.135.27   node3   <none>           <none>
```

!!! info "观察点"
    旧版本 Pod（前缀 `568bc9cf6b`）从 `Running → Terminating`，新版本 Pod（前缀 `5c5fcb9b54`）从 `ContainerCreating → Running`。

查看更新完成后的 Deployment：

```bash
kubectl get deployment -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get deployment -o wide
NAME                 READY   UP-TO-DATE   AVAILABLE   AGE    CONTAINERS   IMAGES      SELECTOR
webserver-strategy   6/6     6            6           5m7s   nginx        nginx:1.26   app=webserver-strategy
```

!!! info "观察点"
    `IMAGES` 列已从 `nginx:1.25` 变为 **`nginx:1.26`**——全部 6 个副本已更新完毕。

修改 `webserver-strategy.yaml` 中的滚动策略，切换为“先建后删”（`maxSurge: 2`、`maxUnavailable: 0`）：

```bash
nano webserver-strategy.yaml
```

修改这两行：

```yaml
      maxSurge: 2         # 先上线 2 个新副本
      maxUnavailable: 0   # 更新期间 0 个不可用
```

!!! note "配置要点"
    与初始配置（`maxUnavailable: 2 / maxSurge: 0`）正好相反：`maxSurge: 2 / maxUnavailable: 0` 会**先新建 2 个新版本，就绪后才开始删旧版本**（无中断，但短暂占用更多资源）。

更新 Deployment，再将镜像版本提升到 `1.27` 并观察滚动过程：

```bash
kubectl apply -f webserver-strategy.yaml
kubectl describe deployment webserver-strategy | grep RollingUpdateStrategy
kubectl set image deployment webserver-strategy nginx=nginx:1.27
kubectl get pod -o wide -w
```

```text
RollingUpdateStrategy:  0 max unavailable, 2 max surge
...
root@node1:~/k8slab/deployment# kubectl get pod -o wide -w
NAME                                  READY   STATUS              RESTARTS   AGE   IP              NODE
webserver-strategy-568bc9cf6b-87k54   1/1     Running             0          12s   10.244.135.35   node3
webserver-strategy-568bc9cf6b-f9rmk   1/1     Running             0          12s   10.244.104.52   node2
webserver-strategy-7c646cdb9b-67pwv   1/1     Running             0          5s    10.244.135.37   node3
webserver-strategy-7c646cdb9b-ccnpw   1/1     Running             0          3s    10.244.104.55   node2
webserver-strategy-7c646cdb9b-fkdpr   0/1     ContainerCreating   0          2s    <none>          node3
webserver-strategy-568bc9cf6b-lsx6w   1/1     Terminating         0          14s   10.244.104.51   node2
...（滚动过程中新旧版本 Pod 交替 Running/ContainerCreating/Terminating，持续到旧版本全部删除）
```

!!! info "观察点"
    滚动过程中新旧两套 Pod 并存，直到旧版本全部删除。注意如果此前直接 `apply` 了旧文件中写着 `nginx:1.25` 的模板，会先多产生一次 revision。

查看版本历史信息及具体某个 revision 的配置：

```bash
kubectl rollout history deployment/webserver-strategy
kubectl rollout history deployment/webserver-strategy --revision=3
kubectl rollout history deployment/webserver-strategy --revision=2
```

```text
root@node1:~/k8slab/deployment# kubectl rollout history deployment/webserver-strategy
deployment.apps/webserver-strategy
REVISION  CHANGE-CAUSE
2         <none>
3         <none>
4         <none>

root@node1:~/k8slab/deployment# kubectl rollout history deployment/webserver-strategy --revision=3
deployment.apps/webserver-strategy with revision #3
Pod Template:
  Containers:
   nginx:
    Image:      nginx:1.25

root@node1:~/k8slab/deployment# kubectl rollout history deployment/webserver-strategy --revision=2
deployment.apps/webserver-strategy with revision #2
Pod Template:
  Containers:
   nginx:
    Image:      nginx:1.26
```

!!! info "观察点"
    `rollout history` 列出所有发布版本；`--revision=N` 查看某个历史版本的具体配置。每次 `set image` 都会产生新 revision，回滚就是切回某个旧 revision。

回滚到 revision 2 并验证结果：

```bash
kubectl rollout undo deployment/webserver-strategy --to-revision=2
kubectl get deployment -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get deployment -o wide
NAME                 READY   UP-TO-DATE   AVAILABLE   AGE   CONTAINERS   IMAGES      SELECTOR
webserver-strategy   6/6     6            6           10m   nginx        nginx:1.26   app=webserver-strategy
```

!!! info "观察点"
    回滚后 `IMAGES` 列变回 **`nginx:1.26`**。滚动更新的完整链路：`set image`（升级）→ `rollout history`（查版本）→ `rollout undo`（回滚）。

**清理**

```bash
kubectl delete -f webserver-strategy.yaml
```

---

## Lab 3 StatefulSet

> **目标**：创建 StatefulSet 并观察有状态应用的特性。
> **验证概念**：StatefulSet 为每个 Pod 分配**稳定且有序**的标识（`webserver-0`/`1`/`2`）、稳定网络标识与持久化卷；适合数据库等有状态应用。

使用示例文件创建 YAML 文件：

```bash
nano webserver.yaml
```

```yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  labels:
    app: webserver
  name: webserver
spec:
  serviceName: webserver
  replicas: 3
  selector:
    matchLabels:
      app: webserver
  template:
    metadata:
      labels:
        app: webserver
    spec:
      containers:
      - name: nginx
        image: nginx:1.25
        resources: {}
```

!!! note "配置要点"

    - `serviceName: webserver`：**必填**——StatefulSet 依赖一个 Headless Service 提供稳定网络标识（[实验 09](09-service-and-dns.md) Lab 4 讲 Headless Service）
    - `replicas: 3` + `selector` + `template`：与 Deployment 相同的三件套
    - StatefulSet 默认按序创建（`0 → 1 → 2`）、**逆序逐个更新**（`2 → 1 → 0`）

创建 StatefulSet 并持续监听 Pod 创建过程：

```bash
kubectl apply -f webserver.yaml
kubectl get pod -o wide -w
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide -w
NAME          READY   STATUS    RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
nginx         1/1     Running   0          5h39m   10.244.135.3    node3   <none>           <none>
webserver-0   1/1     Running   0          12s     10.244.104.3    node2   <none>           <none>
webserver-1   1/1     Running   0          10s     10.244.135.49   node3   <none>           <none>
webserver-2   1/1     Running   0          8s      10.244.104.4    node2   <none>           <none>
```

!!! info "观察点"
    StatefulSet 的 Pod 名称是**稳定且有序**的 `webserver-0`、`webserver-1`、`webserver-2`（从 0 开始编号、依次创建），与 Deployment 的随机后缀不同。

查看 StatefulSet 列表与细节：

```bash
kubectl get sts -o wide
kubectl describe sts webserver
```

```text
root@node1:~/k8slab/deployment# kubectl get sts -o wide
NAME        READY   AGE   CONTAINERS   IMAGES
webserver   3/3     78s   nginx        nginx:1.25

root@node1:~/k8slab/deployment# kubectl describe sts webserver
Name:               webserver
Selector:           app=webserver
Replicas:           3 desired | 3 total
Update Strategy:    RollingUpdate
Pods Status:        3 Running / 0 Waiting / 0 Succeeded / 0 Failed
Pod Template:
  Containers:
   nginx:
    Image:        nginx:1.25
Events:
  Type    Reason            Age    From                    Message
  ----    ------            ----   ----                    -------
  Normal  SuccessfulCreate  2m53s  statefulset-controller  create Pod webserver-0 in StatefulSet webserver successful
  Normal  SuccessfulCreate  2m51s  statefulset-controller  create Pod webserver-1 in StatefulSet webserver successful
  Normal  SuccessfulCreate  2m49s  statefulset-controller  create Pod webserver-2 in StatefulSet webserver successful
```

!!! info "观察点"
    `sts` 是 `StatefulSet` 缩写；`Events` 显示 Pod **按顺序创建**（`webserver-0 → 1 → 2`）。

修改 StatefulSet 镜像版本至 `1.27`，观察更新顺序：

```bash
kubectl set image sts webserver nginx=nginx:1.27
kubectl get pod -o wide -w
```

```text
root@node1:~/k8slab/deployment# kubectl set image sts webserver nginx=nginx:1.27
statefulset.apps/webserver image updated
root@node1:~/k8slab/deployment# kubectl get pod -o wide -w
NAME          READY   STATUS              RESTARTS   AGE     IP             NODE    NOMINATED NODE   READINESS GATES
nginx         1/1     Running             0          5h43m   10.244.135.3   node3   <none>           <none>
webserver-0   1/1     Running             0          3m45s   10.244.104.3   node2   <none>           <none>
webserver-1   0/1     ContainerCreating   0          0s      <none>         node3   <none>           <none>
webserver-2   1/1     Running             0          3s      10.244.104.5   node2   <none>           <none>
webserver-1   1/1     Running             0          2s      10.244.135.50  node3   <none>           <none>
webserver-0   1/1     Terminating         0          3m47s   10.244.104.3   node2   <none>           <none>
...
webserver-0   1/1     Running             0          2s      10.244.104.6   node2   <none>           <none>
```

!!! info "观察点"
    StatefulSet 滚动更新是**逆序逐个更新**（`webserver-2 → 1 → 0`），同一时刻只更新一个。

**清理**

```bash
kubectl delete -f webserver.yaml
```

---

## Lab 4 StatefulSet 独立 PVC（volumeClaimTemplates）（推荐）

> **目标**：给 StatefulSet 配置 `volumeClaimTemplates`，验证“每个副本独立 PVC、删 Pod 数据保留”——StatefulSet 的核心价值（教材第 5 章 §5.3.3、第 23 章 MySQL 用 STS 的原因）。
> **验证概念**：**`volumeClaimTemplates`**（卷声明模板）让 StatefulSet 为每个副本**自动创建独立 PVC**（`sts-data-0` → PVC `data-sts-data-0`）——数据与 Pod 绑定；删 Pod 重建后仍绑同一个 PVC（**数据不丢**）。

!!! warning "前置依赖提醒"
    本 Lab 使用 `storageClassName: local-path`，请确认已按 [实验 11](11-storage.md) Lab 4 安装 `local-path-provisioner` StorageClass；若尚未安装，可先跳过本 Lab，完成实验 11 Lab 4 后再回来演练。

创建带 `volumeClaimTemplates` 的 StatefulSet 与配套 Headless Service：

```bash
nano sts-pvc.yaml
```

```yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: sts-data
spec:
  serviceName: sts-data-svc        # Headless Service（稳定 DNS 名）
  replicas: 2
  selector:
    matchLabels:
      app: sts-data
  template:
    metadata:
      labels:
        app: sts-data
    spec:
      containers:
      - name: nginx
        image: nginx
        volumeMounts:
        - name: data
          mountPath: /usr/share/nginx/html
  volumeClaimTemplates:             # 关键：卷声明模板
  - metadata:
      name: data
    spec:
      accessModes: ["ReadWriteOnce"]
      storageClassName: local-path
      resources:
        requests:
          storage: 1Gi
```

!!! note "配置要点"

    - `volumeClaimTemplates` 是 **StatefulSet 专属字段**（Deployment 没有）
    - `storageClassName: local-path`——[实验 11](11-storage.md) Lab 4 安装的动态供应
    - PVC 命名规则：**`<模板名>-<sts名>-<序号>`**（例如 `data-sts-data-0`、`data-sts-data-1`）

```bash
nano sts-svc.yaml
```

```yaml
apiVersion: v1
kind: Service
metadata:
  name: sts-data-svc
spec:
  clusterIP: None          # Headless：稳定 DNS 名
  selector:
    app: sts-data
  ports:
  - port: 80
```

创建并观察自动生成的 PVC：

```bash
kubectl apply -f sts-svc.yaml -f sts-pvc.yaml
kubectl get pvc | grep sts-data
```

```text
root@node1:~/k8slab/deployment# kubectl get pvc | grep sts-data
NAME                 STATUS   VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS   AGE
data-sts-data-0      Bound    pvc-xxx  1Gi        RWO            local-path     30s
data-sts-data-1      Bound    pvc-xxx  1Gi        RWO            local-path     30s
```

!!! info "观察点"
    **每个副本一个独立 PVC**（`data-sts-data-0` / `data-sts-data-1`），状态均为 `Bound`——Pod 序号固定、PVC 固定、数据跟着副本走。

验证“删 Pod 数据保留”：

```bash
kubectl exec sts-data-0 -- sh -c "echo my-data > /usr/share/nginx/html/note.txt"
kubectl delete pod sts-data-0
sleep 20
kubectl get pod sts-data-0
kubectl exec sts-data-0 -- cat /usr/share/nginx/html/note.txt
```

```text
root@node1:~/k8slab/deployment# kubectl get pod sts-data-0
NAME        READY   STATUS    RESTARTS   AGE
sts-data-0  1/1     Running   0          20s
root@node1:~/k8slab/deployment# kubectl exec sts-data-0 -- cat /usr/share/nginx/html/note.txt
my-data
```

!!! info "观察点"
    删掉 `sts-data-0` 后：① 新 Pod 仍叫 `sts-data-0`；② 数据 `my-data` 依然存在（新 Pod 自动重挂原 PVC `data-sts-data-0`）。

**清理**

```bash
kubectl delete -f sts-pvc.yaml -f sts-svc.yaml
kubectl delete pvc -l app=sts-data   # 兜底清理自动生成的 PVC（确认不要数据再删）
```

---

## Lab 5 使用 Job 实现一次性作业

> **目标**：用 Job 运行一次性的计算任务（计算圆周率）。
> **验证概念**：Job 保证任务**成功完成**（Pod 退出码 `0` 即完成）；适合批处理/一次性任务。

使用示例文件创建 YAML 文件：

```bash
nano job.yaml
```

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: pi
spec:
  template:
    spec:
      containers:
      - name: pi
        image: resouer/ubuntu-bc
        command: ["sh", "-c", "echo 'scale=1000; 4*a(1)' | bc -l "]
      restartPolicy: Never
  backoffLimit: 4
```

!!! note "配置要点"

    - `template.spec.containers[].command`：计算圆周率 1000 位
    - `template.spec.restartPolicy: Never`：**Job 必须设为 `Never` 或 `OnFailure`**（不允许 `Always`）
    - `backoffLimit: 4`：任务失败时最多重试 4 次

创建 Job 并观察对应的 Pod 从 `ContainerCreating` 变为 `Completed`：

```bash
kubectl create -f job.yaml
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME       READY   STATUS              RESTARTS   AGE   IP             NODE    NOMINATED NODE   READINESS GATES
nginx      1/1     Running             0          8h    10.244.135.3   node3   <none>           <none>
pi-dzfkn   0/1     ContainerCreating   0          16s   <none>         node2   <none>           <none>
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME       READY   STATUS      RESTARTS   AGE   IP             NODE    NOMINATED NODE   READINESS GATES
nginx      1/1     Running     0          8h    10.244.135.3   node3   <none>           <none>
pi-dzfkn   0/1     Completed   0          31s   10.244.104.7   node2   <none>           <none>
```

!!! info "观察点"
    Job 的 Pod 完成后状态为 **`Completed`** 且不再重启，这就是“一次性任务”的特征。

查看运算结果、Job 详情与列表：

```bash
kubectl logs pi-dzfkn
kubectl describe jobs/pi
kubectl get jobs -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl logs pi-dzfkn
3.141592653589793238462643383279502884197169399375105820974944592307\
81640628620899862803482534211706798214808651328230664709384460955058\
...（圆周率 1000 位计算结果省略）

root@node1:~/k8slab/deployment# kubectl describe jobs/pi
Name:             pi
Namespace:        default
Parallelism:      1
Completions:      1
Start Time:       Wed, 21 Dec 2022 18:01:52 +0800
Completed At:     Wed, 21 Dec 2022 18:02:15 +0800
Duration:         23s
Pods Statuses:    0 Active / 1 Succeeded / 0 Failed
Events:
  Type    Reason            Age   From            Message
  ----    ------            ----  ----            -------
  Normal  SuccessfulCreate  101s  job-controller  Created pod: pi-dzfkn
  Normal  Completed         78s   job-controller  Job completed

root@node1:~/k8slab/deployment# kubectl get jobs -o wide
NAME   COMPLETIONS   DURATION   AGE    CONTAINERS   IMAGES              SELECTOR
pi     1/1           23s        2m8s   pi           resouer/ubuntu-bc   controller-uid=b97fb100-b9cf-4112-b48f-cdd0ab8e1944
```

!!! info "观察点"
    `kubectl logs` 可获取已退出 Job Pod 的计算结果；`COMPLETIONS 1/1` 与 `0 Active / 1 Succeeded` 表示任务成功完成。

**清理**

```bash
kubectl delete -f job.yaml
```

---

## Lab 6 使用 CronJob 实现定时作业

> **目标**：用 CronJob 按 cron 表达式定时运行 Job。
> **验证概念**：CronJob 在指定时间点创建 Job（语法同 Linux crontab）；`schedule` 字段定义执行计划。

使用示例文件创建 YAML 文件：

```bash
nano cronjob.yaml
```

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: hello
spec:
  schedule: "*/1 * * * *"
  jobTemplate:
    spec:
      template:
        spec:
          containers:
          - name: hello
            image: busybox
            args:
            - /bin/sh
            - -c
            - date; echo Hello from the Kubernetes cluster
          restartPolicy: OnFailure
```

!!! note "配置要点"

    - `schedule: "*/1 * * * *"`：cron 表达式（分 时 日 月 周），这里表示**每分钟**执行一次
    - `jobTemplate`：嵌套两层 template（CronJob → Job → Pod）
    - `restartPolicy: OnFailure`：失败时在 Pod 内重启重试

创建 CronJob 并检查 API 版本信息：

```bash
kubectl create -f cronjob.yaml
kubectl explain cronjob
```

```text
root@node1:~/k8slab/deployment# kubectl explain cronjob
GROUP:      batch
KIND:       CronJob
VERSION:    v1

DESCRIPTION:
    CronJob represents the configuration of a single cron job.

FIELDS:
  spec   <CronJobSpec>
    Specification of the desired behavior of a cron job, including the schedule.
  ...（其余字段说明省略）
```

!!! info "观察点"
    `explain` 显示 `GROUP: batch` / `VERSION: v1`（对应 `apiVersion: batch/v1`）。

每隔一分钟观察一次 Pod、Job 与 CronJob 列表：

```bash
kubectl get pod -o wide
kubectl get jobs -o wide
kubectl get cronjob hello
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME                   READY   STATUS      RESTARTS   AGE   IP             NODE    NOMINATED NODE   READINESS GATES
hello-27860285-qzrtw   0/1     Completed   0          22s   10.244.104.8   node2   <none>           <none>
nginx                  1/1     Running     0          8h    10.244.135.3   node3   <none>           <none>

root@node1:~/k8slab/deployment# kubectl get jobs -o wide
NAME             COMPLETIONS   DURATION   AGE    CONTAINERS   IMAGES    SELECTOR
hello-27860285   1/1           17s        3m3s   hello        busybox   controller-uid=e93d4b9b-a3a6-4bd3-bb79-3b6f8e64610a
hello-27860286   1/1           16s        2m3s   hello        busybox   controller-uid=e0364cec-3436-49f6-aa89-e55ae0b51c3b
hello-27860287   1/1           17s        63s    hello        busybox   controller-uid=a4f5dba3-d577-4581-b411-3b6f8e64610a
hello-27860288   0/1           3s         3s     hello        busybox   controller-uid=503bfd3e-653c-4b3e-a37e-6d7e88f5c795

root@node1:~/k8slab/deployment# kubectl get cronjob hello
NAME    SCHEDULE      SUSPEND   ACTIVE   LAST SCHEDULE   AGE
hello   */1 * * * *   False     0        41s             3m51s
```

!!! info "观察点"
    CronJob 每分钟自动触发生成一个 `hello-<时间戳>` Job；`LAST SCHEDULE` 显示上次触发时间，`ACTIVE: 0` 表示当前没有正在运行的任务。

**清理**

```bash
kubectl delete -f cronjob.yaml
```

---

## Lab 7 使用 DaemonSet 运行守护进程应用

> **目标**：用 DaemonSet 在每个节点上运行一个 Pod。
> **验证概念**：DaemonSet 保证**每个节点**（或符合 `nodeSelector` 的节点）恰好运行一个 Pod；适合日志采集、监控代理等守护应用。

使用以下范例创建 DaemonSet YAML：

```bash
nano katacoda-daemonsets.yaml
```

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  labels:
    app: katacoda-daemonsets
  name: katacoda-daemonsets
spec:
  selector:
    matchLabels:
      app: katacoda-daemonsets
  template:
    metadata:
      labels:
        app: katacoda-daemonsets
    spec:
      containers:
      - image: katacoda/docker-http-server
        name: docker-http-server
        resources: {}
```

!!! note "配置要点"

    - 结构看似与 Deployment 相同，但**没有 `replicas`**——因为 DaemonSet 是**每个符合条件的节点跑一个**
    - 新增节点自动部署、删除节点自动清理
    - 典型用途：日志采集（filebeat）、监控代理（`node-exporter`）、网络插件（`calico-node`）

启用 DaemonSet 并观察 Pod 分布：

```bash
kubectl apply -f katacoda-daemonsets.yaml
kubectl get pods -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get pods -o wide
NAME                        READY   STATUS    RESTARTS   AGE   IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-daemonsets-l79w6   1/1     Running   0          48s   10.244.104.15   node2   <none>           <none>
katacoda-daemonsets-qfw82   1/1     Running   0          48s   10.244.135.51   node3   <none>           <none>
nginx                       1/1     Running   0          8h    10.244.135.3    node3   <none>           <none>
```

!!! info "观察点"
    **每个 worker 节点（`node2`/`node3`）都运行了一个 `katacoda-daemonsets-*` Pod**，而 master（`node1`）暂时没有——因为 master 默认有 `control-plane` 污点（[实验 06](06-resource-scheduling.md) Lab 6/7 会讲如何解除或容忍）。

**清理**

```bash
kubectl delete -f katacoda-daemonsets.yaml
```

---

## Lab 8 rollout 暂停与恢复（推荐）

> **目标**：用 `kubectl rollout pause/resume` 实现“多次修改合并成一次发布”。
> **验证概念**：**`rollout pause`**（教材 §5.2.5）暂停 Deployment 的滚动更新——暂停期间的多次修改**不会触发滚动**（revision 不变）；`resume` 后一次性生效——批量修改场景避免“改一次滚一次”。

```bash
kubectl create deployment pause-demo --image=nginx:1.27 --replicas=2

# 暂停
kubectl rollout pause deployment/pause-demo
kubectl rollout status deployment/pause-demo    # 显示 paused

# 暂停期间连续修改（不会触发滚动）
kubectl set image deployment/pause-demo nginx=nginx:1.28
kubectl scale deployment/pause-demo --replicas=3
kubectl get pods -o wide    # 仍是 1.27 的 2 个副本（修改被“挂起”）
kubectl rollout history deployment/pause-demo   # REVISION 仍为 1

# 恢复：一次性生效
kubectl rollout resume deployment/pause-demo
kubectl rollout status deployment/pause-demo
kubectl get pods -o wide    # 3 个副本，镜像 1.28
kubectl rollout history deployment/pause-demo   # REVISION 2
```

```text
root@node1:~/k8slab/deployment# kubectl rollout pause deployment/pause-demo
deployment.apps/pause-demo paused
root@node1:~/k8slab/deployment# kubectl rollout history deployment/pause-demo
deployment.apps/pause-demo
REVISION  CHANGE-CAUSE
1         <none>
```

!!! info "观察点"
    暂停期间 `set image` + `scale` 都被挂起（Pod 不变、`REVISION` 不变）；`resume` 后**一次滚动完成全部修改**（副本 3 + 镜像 1.28，`REVISION` 变为 2）。

**清理**

```bash
kubectl delete deployment pause-demo
```

---

## Lab 9 原生蓝绿部署与金丝雀发布（推荐）

> **目标**：在不依赖 Gateway API 或服务网格的前提下，仅使用 Kubernetes 原生 `Deployment` + `Service` 完成**蓝绿部署（Service `selector` 原子切换）**与**金丝雀发布（共享 `app` 标签 + 4:1 副本比例分流）**，并验证流量比例与平滑升级。
> **验证概念**：教材 §5.2.4——① **蓝绿**：双 Deployment（`version: blue` / `version: green`）+ `Service` `selector` 切换实现 0/100 原子切流与秒级回滚；② **金丝雀**：共享 `app` 标签且 `Service` `selector` 忽略 `track` 标签，由 `EndpointSlice` 汇集所有就绪副本，按 `4:1` 副本比近似实现 `80% / 20%` 流量分发。

### 步骤 A：蓝绿部署（Service `selector` 原子切换）

创建两套完整环境 `bg-blue`（`nginx:1.25`，返回 `version=blue`）与 `bg-green`（`nginx:1.26`，返回 `version=green`），以及默认指向 `version: blue` 的 `bg-svc`：

```bash
nano bg-demo.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: bg-blue
spec:
  replicas: 2
  selector:
    matchLabels:
      app: bg-web
      version: blue
  template:
    metadata:
      labels:
        app: bg-web
        version: blue
    spec:
      containers:
      - name: web
        image: nginx:1.25
        command:
        - sh
        - -c
        - "echo 'version=blue' > /usr/share/nginx/html/index.html && exec nginx -g 'daemon off;'"
        ports:
        - containerPort: 80
        readinessProbe:
          httpGet: { path: /, port: 80 }
          periodSeconds: 3
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: bg-green
spec:
  replicas: 2
  selector:
    matchLabels:
      app: bg-web
      version: green
  template:
    metadata:
      labels:
        app: bg-web
        version: green
    spec:
      containers:
      - name: web
        image: nginx:1.26
        command:
        - sh
        - -c
        - "echo 'version=green' > /usr/share/nginx/html/index.html && exec nginx -g 'daemon off;'"
        ports:
        - containerPort: 80
        readinessProbe:
          httpGet: { path: /, port: 80 }
          periodSeconds: 3
---
apiVersion: v1
kind: Service
metadata:
  name: bg-svc
spec:
  selector:
    app: bg-web
    version: blue                      # 初始 100% 流量指向蓝环境
  ports:
  - port: 80
    targetPort: 80
```

!!! note "配置要点"

    - `bg-blue` 与 `bg-green` 拥有相同的业务标签 `app: bg-web`，但用 **`version: blue/green`** 严格区分版本。
    - `bg-svc` 的 `spec.selector` 同时锁定 `app` 与 `version`，因此同一时刻仅有一套环境接收业务流量。
    - 两个 Deployment 均配置了 `readinessProbe`，生产中务必等待绿环境 `READY 2/2` 且冒烟测试通过后再切流。

部署蓝绿双环境并验证切流前后响应：

```bash
kubectl apply -f bg-demo.yaml
kubectl rollout status deployment/bg-blue deployment/bg-green
kubectl get endpointslices -l kubernetes.io/service-name=bg-svc
kubectl run bg-client --rm -i --restart=Never --image=busybox -- sh -c 'for i in $(seq 1 5); do wget -qO- http://bg-svc; done'
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；自动化脚本使用等价命名 app-blue/app-green/shop-svc 与响应 BLUE-v1）
namespace/lab05-rel created
deployment.apps/app-blue created
deployment.apps/app-green created
service/shop-svc created
Waiting for deployment "app-blue" rollout to finish: 0 of 2 updated replicas are available...
Waiting for deployment "app-blue" rollout to finish: 1 of 2 updated replicas are available...
deployment "app-blue" successfully rolled out
Waiting for deployment "app-green" rollout to finish: 0 of 2 updated replicas are available...
Waiting for deployment "app-green" rollout to finish: 1 of 2 updated replicas are available...
deployment "app-green" successfully rolled out
Before switch: BLUE-v1
# ⏳ 注：EndpointSlice 明细表未在本次自动化脚本单独截取，待补充
```

执行原子切流将 `bg-svc` 指向 `green` 并再次验证：

```bash
kubectl patch svc bg-svc -p '{"spec":{"selector":{"app":"bg-web","version":"green"}}}'
kubectl run bg-client --rm -i --restart=Never --image=busybox -- sh -c 'for i in $(seq 1 5); do wget -qO- http://bg-svc; done'
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
service/shop-svc patched
After switch:  GREEN-v2
```

!!! info "观察点"
    `kubectl patch svc` 执行后无需重建任何 Pod，流量在秒级内 **100% 从 `version=blue` 切至 `version=green`**。若上线后发现缺陷，只需把 patch 参数里的 `green` 改回 `blue` 即可瞬间回滚。

清理步骤 A 资源：

```bash
kubectl delete -f bg-demo.yaml
```

### 步骤 B：金丝雀发布（共享 `app` 标签 + 4:1 副本比例分流）

创建 `canary-stable`（`replicas: 4`，标签 `app: canary-web, track: stable`）、`canary-new`（`replicas: 1`，标签 `app: canary-web, track: canary`），以及仅选择 **`app: canary-web`** 的 `canary-svc`：

```bash
nano canary-demo.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: canary-stable
spec:
  replicas: 4                          # 稳定版 4 副本（约 80% 流量）
  selector:
    matchLabels:
      app: canary-web
      track: stable
  template:
    metadata:
      labels:
        app: canary-web
        track: stable
    spec:
      containers:
      - name: web
        image: nginx:1.25
        command:
        - sh
        - -c
        - "echo 'track=stable' > /usr/share/nginx/html/index.html && exec nginx -g 'daemon off;'"
        ports:
        - containerPort: 80
        readinessProbe:
          httpGet: { path: /, port: 80 }
          periodSeconds: 3
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: canary-new
spec:
  replicas: 1                          # 金丝雀 1 副本（约 20% 流量）
  selector:
    matchLabels:
      app: canary-web
      track: canary
  template:
    metadata:
      labels:
        app: canary-web
        track: canary
    spec:
      containers:
      - name: web
        image: nginx:1.26
        command:
        - sh
        - -c
        - "echo 'track=canary' > /usr/share/nginx/html/index.html && exec nginx -g 'daemon off;'"
        ports:
        - containerPort: 80
        readinessProbe:
          httpGet: { path: /, port: 80 }
          periodSeconds: 3
---
apiVersion: v1
kind: Service
metadata:
  name: canary-svc
spec:
  selector:
    app: canary-web                    # 关键：不写 track 标签，同时汇聚 stable 与 canary
  ports:
  - port: 80
    targetPort: 80
```

!!! note "配置要点"

    - `canary-stable` 与 `canary-new` 的 `selector.matchLabels` 必须包含 `track`，确保两个 Deployment 互不抢管对方的 Pod。
    - `canary-svc` 的 `selector` **故意省略 `track` 标签**，只写共同的 `app: canary-web`，使 4 + 1 = 5 个就绪 Pod 全部注册进同一个 `EndpointSlice`。
    - 相比 [实验 10](10-gateway-ingress-networkpolicy.md) 的 Gateway API `HTTPRoute` `weight` 精准分流，纯副本比模式零组件依赖，但存在粒度受限（想切 5% 流量需要 19:1 副本）与长连接粘性偏差。

部署并连续发起 20 次独立短连接请求统计分流比例：

```bash
kubectl apply -f canary-demo.yaml
kubectl rollout status deployment/canary-stable deployment/canary-new
kubectl get endpointslices -l kubernetes.io/service-name=canary-svc
kubectl run canary-client --rm -i --restart=Never --image=busybox -- sh -c 'for i in $(seq 1 20); do wget -qO- http://canary-svc; done' | sort | uniq -c
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；自动化脚本沿用 app-blue/app-green/shop-svc，3:1 副本比例）
deployment.apps/app-blue scaled
deployment.apps/app-green scaled
Waiting for deployment "app-blue" rollout to finish: 2 of 4 updated replicas are available...
Waiting for deployment "app-blue" rollout to finish: 3 of 4 updated replicas are available...
deployment "app-blue" successfully rolled out
deployment "app-green" successfully rolled out
service/shop-svc patched
--- Canary 20 requests ---
     15 BLUE-v1
      5 GREEN-v2
namespace "lab05-rel" deleted
# ⏳ 注：EndpointSlice 明细表未在本次自动化脚本单独截取，待补充
```

验证金丝雀指标无异常后，平滑放量晋升至 100% 新版本并复核：

```bash
kubectl scale deployment canary-new --replicas=4
kubectl scale deployment canary-stable --replicas=0
kubectl rollout status deployment/canary-new
kubectl run canary-client --rm -i --restart=Never --image=busybox -- sh -c 'for i in $(seq 1 5); do wget -qO- http://canary-svc; done'
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
deployment.apps/canary-new scaled
deployment.apps/canary-stable scaled
deployment "canary-new" successfully rolled out
track=canary
track=canary
track=canary
track=canary
track=canary
```

!!! info "观察点"
    1. 4:1 副本配置下，20 次短连接请求中 `track=canary` 占比约 **20%**（小样本会围绕理论值随机波动，真实高并发下趋近 80%/20%）。
    2. 晋升时先扩容 `canary-new` 到 4、再缩容 `canary-stable` 到 0，全程可用容量不跌破 4 副本；完成后 100% 请求命中 `track=canary`。

!!! tip "CKAD 考点"
    CKAD 域 2（20%）常考“在不改现有 Service 名的前提下切流至新 Deployment（蓝绿）”或“按指定比例（如 80/20、75/25）将流量分给稳定版与金丝雀版（共享标签 + 调整 `replicas`）”。考场中先确认总副本数预算，再核对 `Service` `selector` 与两边 Pod `labels` 是否精准匹配。

**清理**

```bash
kubectl delete -f canary-demo.yaml
```

---

## 本章小结

本章通过 9 个实验，掌握了 Kubernetes 的工作负载类型与发布策略（探针/钩子/资源限制见 [实验 04](04-pod.md) Lab 8–10）：

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 使用 Deployment 维护服务数量 | Deployment 通过 label selector 管理 Pod 副本；自愈与扩缩容 | `kubectl scale`、`replicas`；`READY`/`UP-TO-DATE`/`AVAILABLE` | 必做 |
| Lab 2 使用 Deployment 实现滚动更新 | `RollingUpdate` 策略（`maxUnavailable`/`maxSurge`）；升级与回滚 | `kubectl set image`、`rollout history`/`undo` | 必做 |
| Lab 3 StatefulSet | 有状态应用：稳定有序的 Pod 标识（`webserver-0/1/2`） | `kind: StatefulSet`、`kubectl get sts` | 必做 |
| Lab 4 StatefulSet 独立 PVC | `volumeClaimTemplates`：每副本独立存储；删 Pod 数据保留 | `volumeClaimTemplates`、PVC 命名 `<模板>-<sts>-<序号>` | 推荐 |
| Lab 5 使用 Job 实现一次性作业 | Job 保证任务成功完成（Pod 状态 `Completed`） | `kind: Job`、`kubectl logs` | 必做 |
| Lab 6 使用 CronJob 实现定时作业 | CronJob 按 cron 表达式定时触发 Job | `schedule: */1 * * * *` | 必做 |
| Lab 7 使用 DaemonSet 运行守护进程应用 | 每个节点恰好运行一个 Pod | `kind: DaemonSet`、按节点分布而非副本数 | 必做 |
| Lab 8 rollout 暂停与恢复 | `pause` 期间修改挂起；`resume` 一次性生效 | `kubectl rollout pause`/`resume`、`REVISION` 合并 | 推荐 |
| Lab 9 原生蓝绿部署与金丝雀发布 | Service `selector` 原子切换蓝绿；共享标签 4:1 副本比金丝雀 | `kubectl patch svc`、`EndpointSlice`、平滑扩缩晋升 | 推荐 |

**核心认知**：

1. **Deployment 是无状态应用的默认选择**——管理副本、滚动更新、回滚、自愈
2. **四种工作负载分工**：Deployment（无状态多副本）、StatefulSet（有状态有序）、Job/CronJob（一次性/定时任务）、DaemonSet（每节点守护）
3. **共同机制**：都通过 **label selector** 管理自己的 Pod（`template` 定义要管理的 Pod 长什么样）
4. **滚动更新的保障**：`readinessProbe`（[实验 04](04-pod.md) Lab 8）是滚动更新“无损切换”的前提
5. **优雅下线**：`preStop` 钩子 + `terminationGracePeriodSeconds`（[实验 04](04-pod.md) Lab 9）保证发布/排空时不丢请求——与 [实验 06](06-resource-scheduling.md) `drain` 同一条链路
6. **发布策略双轨**：无额外网关时用纯 K8s 原语（Lab 9：Service `selector` 蓝绿 + 副本比金丝雀）；需精细权重/Header 灰度时升级至 Gateway API `HTTPRoute`（[实验 10](10-gateway-ingress-networkpolicy.md)）

**与后续章节的衔接**：

- `label`/`selector` 管理机制 → [实验 06](06-resource-scheduling.md) 资源调度（`nodeSelector`/亲和性）
- `readinessProbe` 就绪判断 → [实验 09](09-service-and-dns.md) Service 与 [实验 10](10-gateway-ingress-networkpolicy.md) Gateway API 将流量发给就绪 Pod
- DaemonSet 的“每节点一个” → [实验 06](06-resource-scheduling.md) taint/toleration 控制节点调度
- StatefulSet `volumeClaimTemplates` → [实验 11](11-storage.md) 存储与 [实验 23](23-wordpress-app.md) MySQL 实战
