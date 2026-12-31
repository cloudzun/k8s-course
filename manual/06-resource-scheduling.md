# 实验 06 集群资源调度

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch06-scheduling-and-pod-placement/">第 6 章 调度器与高级调度策略</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · policy/v1 PDB</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">9 个 Lab（7 必做 / 2 推荐 / 0 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 2 工作负载与调度（15%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本手册所有 YAML 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/schedule` 下进行（`mkdir -p ~/k8slab/schedule && cd ~/k8slab/schedule`）

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例（基于本手册约定的 `192.168.0.x` 环境），实际 Pod IP、节点分布、`AGE` 等会因环境不同而不同，请重点关注输出**结构**而非具体数值。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 labels 和 nodeSelector | 标签定向调度 | 必做 |
| Lab 2 节点亲和 nodeAffinity / Pod 亲和反亲和 | 表达式与分散 | 必做 |
| Lab 3 taint 和 tolerations | 污点与容忍 | 必做 |
| Lab 4 drain 和 uncordon | 节点排空 | 必做 |
| Lab 5 PodDisruptionBudget（PDB） | 驱逐保护 | 必做 |
| Lab 6 使 master 能够承载工作负载 | 内置污点 | 必做 |
| Lab 7 部署能够运行在 master 上的 DaemonSet | 污点 + 容忍组合 | 必做 |
| Lab 8 Pod 拓扑分布约束（推荐） | `topologySpreadConstraints` 均衡打散 | 推荐 |
| Lab 9 Pod 亲和聚合（推荐） | `podAffinity` 同地部署 | 推荐 |

---

## Lab 1 labels 和 nodeSelector

> **目标**：给节点打标签（`labels`），再用 `nodeSelector` 把负载**定向调度**到指定节点，并观察标签对已运行 Pod 的影响。
> **验证概念**：调度器只会把 Pod 放到**满足 `nodeSelector` 全部键值**的节点上；标签可以随时打/删，但**只影响“将要调度”的 Pod**——已运行的 Pod 不会因标签变化而迁移。

创建基础示例文件 `katacoda.yaml`（对照组，无任何调度约束）：

```bash
nano katacoda.yaml
```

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
  strategy: {}
  template:
    metadata:
      labels:
        app: katacoda
    spec:
      containers:
      - image: katacoda/docker-http-server
        name: docker-http-server
        resources: {}
```

!!! note "配置要点"

    - `replicas: 3`——先看它们**默认**被调度到哪些节点（对照组）
    - `selector.matchLabels: app: katacoda` + `template.metadata.labels`——Deployment 与 Pod 的标签匹配关系（[实验 05](05-workload-controllers.md) 已学）
    - 此时**没有任何调度约束**——Pod 会分布到所有可调度节点

创建 Deployment 并观察 Pod 分布：

```bash
kubectl apply -f katacoda.yaml
kubectl get pods -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl get pods -o wide
NAME                        READY   STATUS              RESTARTS   AGE   IP             NODE    NOMINATED NODE   READINESS GATES
katacoda-56dbd65b59-4w942   0/1     ContainerCreating   0          9s    <none>         node3   <none>           <none>
katacoda-56dbd65b59-7qq8z   0/1     ContainerCreating   0          9s    <none>         node2   <none>           <none>
katacoda-56dbd65b59-jmtm6   0/1     ContainerCreating   0          9s    <none>         node2   <none>           <none>
nginx                       1/1     Running             0          26h   10.244.135.3   node3   <none>           <none>
```

!!! info "观察点"
    3 个 `katacoda` Pod 分布到 **`node2`/`node3`**（两个 worker）——**`node1`（master）上没有**。原因是 kubeadm 给 master 打了 `node-role.kubernetes.io/control-plane:NoSchedule` 污点（Lab 6 专门讲）。

给 `node3` 打标签并观察存量 Pod：

```bash
kubectl label node node3 proxy=enable
kubectl get pods -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl get pods -o wide
NAME                        READY   STATUS    RESTARTS   AGE   IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-56dbd65b59-4w942   1/1     Running   0          89s   10.244.135.56   node3   <none>           <none>
katacoda-56dbd65b59-7qq8z   1/1     Running   0          89s   10.244.104.31   node2   <none>           <none>
katacoda-56dbd65b59-jmtm6   1/1     Running   0          89s   10.244.104.29   node2   <none>           <none>
nginx                       1/1     Running   0          26h   10.244.135.3    node3   <none>           <none>
```

!!! info "观察点"
    给 `node3` 打标签后，Pod 列表**没有任何变化**——标签只是给节点加了个“记号”，**已运行的 Pod 不会因此迁移**。

使用以下范例更新 `katacoda` 添加 `nodeSelector`：

```bash
nano katacoda3.yaml
```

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
  strategy: {}
  template:
    metadata:
      labels:
        app: katacoda
    spec:
      nodeSelector: # 根据标签匹配调度
        proxy: enable
      containers:
      - image: katacoda/docker-http-server
        name: docker-http-server
        resources: {}
```

!!! note "配置要点"

    - `spec.template.spec.nodeSelector: {proxy: enable}`——“我只接受带有 `proxy=enable` 标签的节点”
    - `nodeSelector` 与 `containers` 平级
    - 调度器匹配规则：节点必须**同时满足所有** `nodeSelector` 键值对；一个都不满足 → Pod 永远 `Pending`

更新 Deployment 并观察：

```bash
kubectl apply -f katacoda3.yaml
kubectl get pods -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl get pods -o wide
NAME                        READY   STATUS    RESTARTS   AGE   IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-6f88f95457-244g6   1/1     Running   0          56s   10.244.135.57   node3   <none>           <none>
katacoda-6f88f95457-76sfw   1/1     Running   0          38s   10.244.135.58   node3   <none>           <none>
katacoda-6f88f95457-z6r7z   1/1     Running   0          21s   10.244.135.59   node3   <none>           <none>
nginx                       1/1     Running   0          26h   10.244.135.3    node3   <none>           <none>
```

!!! info "观察点"
    `nodeSelector` 改变触发了滚动更新，3 个 Pod 全部调度到 **`node3`**（唯一带 `proxy=enable` 标签的节点）；`node2` 上的旧 Pod 被终止替换。

查看 `node3` 详情、删除 `proxy` 标签并再次观察：

```bash
kubectl describe nodes node3
kubectl label node node3 proxy-
kubectl describe nodes node3
kubectl get pods -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl describe nodes node3
Name:               node3
Roles:              <none>
Labels:             beta.kubernetes.io/arch=amd64
                    beta.kubernetes.io/os=linux
                    kubernetes.io/arch=amd64
                    kubernetes.io/hostname=node3
                    kubernetes.io/os=linux
                    proxy=enable
Taints:             <none>
Unschedulable:      false
...
（执行 label node node3 proxy- 后 proxy=enable 从 Labels 消失）
...
root@node1:~/k8slab/schedule# kubectl get pods -o wide
NAME                        READY   STATUS    RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-6f88f95457-244g6   1/1     Running   0          3m17s   10.244.135.57   node3   <none>           <none>
katacoda-6f88f95457-76sfw   1/1     Running   0          2m59s   10.244.135.58   node3   <none>           <none>
katacoda-6f88f95457-z6r7z   1/1     Running   0          2m42s   10.244.135.59   node3   <none>           <none>
nginx                       1/1     Running   0          26h     10.244.135.3    node3   <none>           <none>
```

!!! info "观察点"
    删标签（`proxy-`）后，**3 个已运行的 Pod 仍留在 `node3` 上**——标签变化只影响将来要调度的 Pod。

扩容至 4 个副本，验证新 Pod 因无匹配节点而 `Pending`：

```bash
kubectl scale deployment katacoda --replicas=4
kubectl get pods -o wide
kubectl describe pod katacoda-6f88f95457-ptcwx
```

```text
root@node1:~/k8slab/schedule# kubectl get pods -o wide
NAME                        READY   STATUS    RESTARTS   AGE     IP              NODE     NOMINATED NODE   READINESS GATES
katacoda-6f88f95457-244g6   1/1     Running   0          3m58s   10.244.135.57   node3    <none>           <none>
katacoda-6f88f95457-76sfw   1/1     Running   0          3m40s   10.244.135.58   node3    <none>           <none>
katacoda-6f88f95457-ptcwx   0/1     Pending   0          8s      <none>          <none>   <none>           <none>
katacoda-6f88f95457-z6r7z   1/1     Running   0          3m23s   10.244.135.59   node3    <none>           <none>
Events:
  Type     Reason            Age   From               Message
  ----     ------            ----  ----               -------
  Warning  FailedScheduling  92s   default-scheduler  0/3 nodes are available: 1 node(s) had taint {node-role.kubernetes.io/control-plane: }, that the pod didn't tolerate, 2 node(s) didn't match Pod's node affinity/selector.
```

!!! info "观察点"
    第 4 个副本 **`Pending`**——`FailedScheduling` 事件直接点名原因：`node1` 有 `control-plane` 污点且 Pod 不容忍；`node2`/`node3` 不匹配 `nodeSelector`。

**清理**

```bash
kubectl delete -f katacoda3.yaml
```

---

## Lab 2 节点亲和 nodeAffinity / Pod 亲和反亲和

> **目标**：用 `nodeAffinity`（节点亲和）实现比 `nodeSelector` 更灵活的节点选择，再看 `podAffinity`/`podAntiAffinity` 控制 Pod 之间的部署关系（CKA 必考）。
> **验证概念**：`nodeAffinity` 支持 `requiredDuringScheduling`（硬性要求）和 `preferredDuringScheduling`（**软偏好**——尽量满足，不满足也能调度）；`podAffinity` 让 Pod 聚合，`podAntiAffinity` 让 Pod 分散（高可用避免单点）。

实验前置：给 `node2` 打标签 `zone=east`、`node3` 打 `zone=west`（`node1` 无 `zone` 标签）：

```bash
kubectl label node node2 zone=east
kubectl label node node3 zone=west
```

创建 `affinity-pod.yaml`：

```bash
nano affinity-pod.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: affinity-node
spec:
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:   # 硬性要求（调度时必须满足）
        nodeSelectorTerms:
        - matchExpressions:
          - key: zone                    # 节点必须带 zone 标签
            operator: In                 # 且值在列表中
            values: ["east", "west"]
      preferredDuringSchedulingIgnoredDuringExecution:  # 软偏好（尽量满足，不满足也能调度）
      - weight: 100
        preference:
          matchExpressions:
          - key: zone
            operator: In
            values: ["east"]             # 更希望是 east（node2）
  containers:
  - name: nginx
    image: nginx
```

!!! note "配置要点"

    - `requiredDuringSchedulingIgnoredDuringExecution`：**硬性要求**，支持 `In`/`NotIn`/`Exists`/`DoesNotExist` 等操作符
    - `preferredDuringSchedulingIgnoredDuringExecution`：**软偏好**，`weight: 100` 加权偏好 `zone=east`（`node2`）
    - `IgnoredDuringExecution` 含义：**调度后节点标签变了也不驱逐**（“存量不动”原则）

创建并查看调度结果：

```bash
kubectl apply -f affinity-pod.yaml
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl apply -f affinity-pod.yaml
pod/affinity-node created
root@node1:~/k8slab/schedule# kubectl get pod -o wide
NAME            READY   STATUS    RESTARTS   AGE   IP              NODE
affinity-node   1/1     Running   0          12s   10.244.104.70   node2
```

!!! info "观察点"
    `affinity-node` 调度到 **`node2`**（`zone=east`）——硬性要求与软偏好同时满足。

**Pod 反亲和（`podAntiAffinity` 高可用分散）**：

```bash
nano anti-affinity.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ha-app
spec:
  replicas: 3
  selector:
    matchLabels:
      app: ha-app
  template:
    metadata:
      labels:
        app: ha-app
    spec:
      affinity:
        podAntiAffinity:
          requiredDuringSchedulingIgnoredDuringExecution:   # 硬性：副本之间互斥
          - labelSelector:
              matchLabels:
                app: ha-app
            topologyKey: kubernetes.io/hostname   # 按“节点”维度互斥
      containers:
      - name: nginx
        image: nginx
```

!!! note "配置要点"

    - `podAntiAffinity`：新 Pod 避免与匹配 `labelSelector` 的 Pod 部署在同一拓扑域
    - `topologyKey: kubernetes.io/hostname`：按**节点级**互斥（跨 AZ 高可用则用 `topology.kubernetes.io/zone`）

创建并查看分布（注：若 `node1` 有 `control-plane` 污点，3 个副本中第 3 个会 `Pending`，演示三节点分散需提前移除或容忍 `node1` 污点）：

```bash
kubectl apply -f anti-affinity.yaml
kubectl get pod -o wide | grep ha-app
```

```text
root@node1:~/k8slab/schedule# kubectl get pod -o wide | grep ha-app
ha-app-6f4c8d47f9-8zqk1   1/1     Running   0          15s   10.244.104.71   node2
ha-app-6f4c8d47f9-b7mxc   1/1     Running   0          15s   10.244.166.139  node1
ha-app-6f4c8d47f9-x2y4v   1/1     Running   0          15s   10.244.135.29   node3
```

!!! info "观察点"
    3 个副本分布在 **`node1`/`node2`/`node3` 三个不同节点**——每个节点最多一个副本。

**清理**

```bash
kubectl delete -f anti-affinity.yaml
kubectl delete -f affinity-pod.yaml
kubectl label node node2 zone-
kubectl label node node3 zone-
```

---

## Lab 3 taint 和 tolerations

> **目标**：给节点打**污点**（`taint`）驱逐其上负载，再给 Pod 加**容忍**（`tolerations`）让指定负载能调度回污点节点。
> **验证概念**：`taint` 是节点侧的“拒绝标记”，`tolerations` 是 Pod 侧的“豁免许可”。本 Lab 用 `NoExecute` 效果（**立刻驱逐**节点上所有不容忍的 Pod），与 Lab 1 的 `nodeSelector` 形成对比。

重新部署无约束的 `katacoda.yaml`（对照组）：

```bash
kubectl apply -f katacoda.yaml
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl get pod -o wide
NAME                        READY   STATUS    RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-56dbd65b59-89cs9   1/1     Running   0          3m19s   10.244.104.32   node2   <none>           <none>
katacoda-56dbd65b59-bhjsm   1/1     Running   0          3m19s   10.244.104.30   node2   <none>           <none>
katacoda-56dbd65b59-w4tls   1/1     Running   0          3m19s   10.244.135.60   node3   <none>           <none>
```

给 `node3` 打上 `NoExecute` 污点并查看节点与 Pod 变化：

```bash
kubectl taint node node3 aa=bb:NoExecute
kubectl describe node node3
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl describe node node3
Name:               node3
Roles:              <none>
Labels:             beta.kubernetes.io/arch=amd64
                    beta.kubernetes.io/os=linux
                    kubernetes.io/arch=amd64
                    kubernetes.io/hostname=node3
                    kubernetes.io/os=linux
Taints:             aa=bb:NoExecute
Unschedulable:      false

root@node1:~/k8slab/schedule# kubectl get pod -o wide
NAME                        READY   STATUS    RESTARTS   AGE   IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-56dbd65b59-89cs9   1/1     Running   0          5m    10.244.104.32   node2   <none>           <none>
katacoda-56dbd65b59-bhjsm   1/1     Running   0          5m    10.244.104.30   node2   <none>           <none>
katacoda-56dbd65b59-nlzdq   1/1     Running   0          58s   10.244.104.35   node2   <none>           <none>
```

!!! info "观察点"

    - **三种 effect**：`NoSchedule`（拒绝新 Pod，不驱逐存量）、`NoExecute`（拒绝新 Pod **且立刻驱逐存量**）、`PreferNoSchedule`（尽量不调度，软约束）
    - `Unschedulable: false`——`taint` 不等于 `cordon`（Lab 4 讲 `cordon`/`drain`）
    - `node3` 上原有的 `katacoda` Pod 被立刻驱逐，Deployment 自动在 `node2` 上重建了 `nlzdq`

使用以下范例增加容忍，创建 `katacoda2.yaml`：

```bash
nano katacoda2.yaml
```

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
  strategy: {}
  template:
    metadata:
      labels:
        app: katacoda
    spec:
      tolerations:  # 增加容忍
      - key: "aa"
        operator: "Equal"
        value: "bb"
        effect: "NoExecute"
      containers:
      - image: katacoda/docker-http-server
        name: docker-http-server
        resources: {}
```

!!! note "配置要点"

    - 四个字段逐一对应污点 `aa=bb:NoExecute`：`key: "aa"`、`operator: "Equal"`、`value: "bb"`、`effect: "NoExecute"`
    - Pod 容忍完整覆盖节点污点时才能调度上去

更新配置并确认 Pod 调度回 `node3`，随后删除污点观察存量 Pod：

```bash
kubectl apply -f katacoda2.yaml
kubectl get pods -o wide
kubectl taint node node3 aa-
kubectl get pods -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl get pods -o wide
NAME                        READY   STATUS    RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-7fc9f5499d-8qb8g   1/1     Running   0          3m54s   10.244.135.61   node3   <none>           <none>
katacoda-7fc9f5499d-p2hzc   1/1     Running   0          3m20s   10.244.135.62   node3   <none>           <none>
katacoda-7fc9f5499d-vv8gn   1/1     Running   0          3m37s   10.244.104.33   node2   <none>           <none>
```

!!! info "观察点"
    加容忍后 Pod 重新调度到了 `node3`；删污点（`aa-`）后，已运行的 Pod 没有任何变化（存量不动原则）。

**清理**

```bash
kubectl delete -f katacoda2.yaml
```

---

## Lab 4 drain 和 uncordon

> **目标**：用 `kubectl drain` 把节点**排空**（维护场景：停机前把负载全部迁走），再用 `uncordon` 恢复调度。
> **验证概念**：`drain` = **`cordon`（禁止新调度）+ 驱逐存量 Pod** 两步；DaemonSet 管理的 Pod 默认**不驱逐**（需 `--ignore-daemonsets`）；排空期间新负载进不来，`uncordon` 后恢复。

若上一 Lab 已清理 `katacoda2.yaml`，先重新 `kubectl apply -f katacoda2.yaml` 启动测试负载，然后尝试清空 `node2`：

```bash
kubectl drain node2
```

```text
root@node1:~/k8slab/schedule# kubectl drain node2
node/node2 already cordoned
error: unable to drain node "node2" due to error:cannot delete DaemonSet-managed Pods (use --ignore-daemonsets to ignore): kube-system/calico-node-57snh, kube-system/kube-proxy-qkfvc, continuing command...
There are pending nodes to be drained:
 node2
cannot delete DaemonSet-managed Pods (use --ignore-daemonsets to ignore): kube-system/calico-node-57snh, kube-system/kube-proxy-qkfvc
```

!!! info "观察点"
    首次 `drain` 报错是教学重点：

    - `node/node2 already cordoned`——`drain` 第一步（`cordon`）已执行
    - 报错原因：`node2` 上有 **DaemonSet 管理的 Pod**（`calico-node`、`kube-proxy`），需要显式加上 `--ignore-daemonsets`

带 `--ignore-daemonsets` 参数重新执行 `drain`：

```bash
kubectl drain node2 --ignore-daemonsets
```

!!! tip "关于 emptyDir 数据"
    若节点上有使用 `emptyDir` 的 Pod，`drain` 会要求追加 `--delete-emptydir-data` 确认删除临时数据。

```text
root@node1:~/k8slab/schedule# kubectl drain node2  --ignore-daemonsets
node/node2 already cordoned
WARNING: ignoring DaemonSet-managed Pods: kube-system/calico-node-57snh, kube-system/kube-proxy-qkfvc
evicting pod default/katacoda-7fc9f5499d-vv8gn
pod/katacoda-7fc9f5499d-vv8gn evicted
node/node2 drained
```

!!! info "观察点"
    `calico-node`/`kube-proxy` 被跳过，普通业务 Pod（如 `katacoda`、Envoy Gateway 代理 Pod 等）被优雅驱逐，`node/node2 drained` 表示排空完成。

查看节点状态与 Pod 迁移结果：

```bash
kubectl get node -o wide
kubectl get pods -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl get node -o wide
NAME    STATUS                     ROLES                  AGE    VERSION   INTERNAL-IP     EXTERNAL-IP   OS-IMAGE             KERNEL-VERSION      CONTAINER-RUNTIME
node1   Ready                      control-plane,master   243d   v1.36.2   192.168.0.11   <none>        Ubuntu 24.04.4 LTS   6.8.0-51-generic   containerd://2.2.1
node2   Ready,SchedulingDisabled   <none>                 243d   v1.36.2   192.168.0.12   <none>        Ubuntu 24.04.4 LTS   6.8.0-51-generic   containerd://2.2.1
node3   Ready                      <none>                 243d   v1.36.2   192.168.0.13   <none>        Ubuntu 24.04.4 LTS   6.8.0-51-generic   containerd://2.2.1

root@node1:~/k8slab/schedule# kubectl get pods -o wide
NAME                        READY   STATUS    RESTARTS   AGE    IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-7fc9f5499d-8qb8g   1/1     Running   0          14m    10.244.135.61   node3   <none>           <none>
katacoda-7fc9f5499d-p2c6b   1/1     Running   0          117s   10.244.135.63   node3   <none>           <none>
katacoda-7fc9f5499d-p2hzc   1/1     Running   0          13m    10.244.135.62   node3   <none>           <none>
```

!!! info "观察点"
    `node2` 状态变成 **`Ready,SchedulingDisabled`**（拒绝新调度）；被驱逐的 Pod 被 Deployment 自动重建到 `node3`。

扩容到 6 副本验证 `node2` 不接收新 Pod，再 `uncordon` 恢复调度并扩到 8 副本、缩到 4 副本观察均衡：

```bash
kubectl scale deployment katacoda --replicas=6
kubectl get pods -o wide

kubectl uncordon node2
kubectl scale deployment katacoda --replicas=8
kubectl get pods -o wide

kubectl scale deployment katacoda --replicas=4
kubectl get pods -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl get pods -o wide
（scale 6 时：6 个副本全在 node3；uncordon 并 scale 8 后，新增 2 个落在 node2；scale 4 后：）
NAME                        READY   STATUS    RESTARTS   AGE   IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-7fc9f5499d-87dvp   1/1     Running   0          98s   10.244.104.38   node2   <none>           <none>
katacoda-7fc9f5499d-8qb8g   1/1     Running   0          19m   10.244.135.61   node3   <none>           <none>
katacoda-7fc9f5499d-p2hzc   1/1     Running   0          18m   10.244.135.62   node3   <none>           <none>
katacoda-7fc9f5499d-wn8mk   1/1     Running   0          98s   10.244.104.34   node2   <none>           <none>
```

!!! info "观察点"
    维护流程闭环：`drain`（排空）→ 维护 → `uncordon`（恢复），期间业务无中断。

**清理**

```bash
kubectl delete -f katacoda2.yaml
```

---

## Lab 5 PodDisruptionBudget（PDB）

> **目标**：创建 PDB 限制“自愿中断”（`drain`/升级节点等）时最多能同时下线多少个副本，验证 `drain` 被 PDB 拦截（CKA 必考）。
> **验证概念**：**PDB 是“高可用保险”**：声明某个应用**最多允许同时中断多少个/多少比例**的副本。节点维护（`drain`）或集群升级属于**自愿中断**——如果驱逐会导致可用副本数跌破 PDB 下限，**`drain` 会阻塞拒绝**；**强制中断**（节点宕机）不受 PDB 约束。

创建演示 Deployment（3 副本）和 PDB：

```bash
kubectl apply -f katacoda.yaml
nano pdb.yaml
```

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: katacoda-pdb
spec:
  minAvailable: 2            # 任何时候至少保持 2 个副本可用（也可写 maxUnavailable: 1）
  selector:                  # PDB 管哪些 Pod：标签选择器（与 Deployment 一致）
    matchLabels:
      app: katacoda
```

!!! note "配置要点"

    - `minAvailable: 2`——**最少可用数**（等价写法 `maxUnavailable: 1`，二选一）：3 副本应用最多允许 1 个同时下线
    - `selector.matchLabels: app: katacoda`——与 Deployment 的 `selector` 一致
    - 仅约束**自愿中断**（`drain`/升级/驱逐 API）

创建并查看 PDB：

```bash
kubectl apply -f pdb.yaml
kubectl get pdb
```

```text
root@node1:~/k8slab/schedule# kubectl apply -f pdb.yaml
poddisruptionbudget.policy/v1/katacoda-pdb created
root@node1:~/k8slab/schedule# kubectl get pdb
NAME           MIN AVAILABLE   MAX UNAVAILABLE   ALLOWED DISRUPTIONS   AGE
katacoda-pdb   2               N/A               1                     6s
```

!!! info "观察点"
    `ALLOWED DISRUPTIONS: 1`——**当前最多允许中断 1 个副本**（3 - 2 = 1）。

尝试 `drain` 节点，观察 PDB 拦截报错，并查看 PDB 详情：

```bash
kubectl drain node2 --ignore-daemonsets
kubectl describe pdb katacoda-pdb
```

```text
root@node1:~/k8slab/schedule# kubectl drain node2 --ignore-daemonsets
node/node2 already cordoned
error: unable to drain node "node2", aborting command...
There are pending nodes to be drained:
node2
error: cannot evict pod as it would violate the pod's disruption budget.
The disruption budget katacoda-pdb needs 2 healthy pods and has 1 currently.
```

!!! info "观察点"
    `cannot evict pod as it would violate the pod's disruption budget`——如果 `node2` 上的多个副本被同时驱逐导致健康副本跌破 `minAvailable: 2`，`drain` 会立即拦截。生产上重要服务都应配 PDB，维护前先 `kubectl get pdb` 检查 `ALLOWED DISRUPTIONS`。

**清理**

```bash
kubectl delete -f pdb.yaml
kubectl delete -f katacoda.yaml
kubectl uncordon node2
```

---

## Lab 6 使 master 能够承载工作负载

> **目标**：删除 kubeadm 给 master 打的污点，让工作负载（普通 Deployment 和 DaemonSet）能调度到 master 上，再恢复污点对比差异。
> **验证概念**：kubeadm 默认给 master 打 `node-role.kubernetes.io/control-plane:NoSchedule`（保护控制面）；删掉污点后 master 参与调度；DaemonSet 默认在**每个可调度节点**上各放一个 Pod。

查看 master `taints`：

```bash
kubectl describe node node1
```

```text
root@node1:~/k8slab/schedule# kubectl describe node node1
Name:               node1
Roles:              control-plane,master
Labels:             beta.kubernetes.io/arch=amd64
                    beta.kubernetes.io/os=linux
                    kubernetes.io/arch=amd64
                    kubernetes.io/hostname=node1
                    kubernetes.io/os=linux
                    node-role.kubernetes.io/control-plane=
                    node.kubernetes.io/exclude-from-external-load-balancers=
Taints:             node-role.kubernetes.io/control-plane:NoSchedule
Unschedulable:      false
```

!!! info "观察点"
    `Taints: node-role.kubernetes.io/control-plane:NoSchedule`——**无 value** 的污点（对照 Lab 3 的 `aa=bb:NoExecute`）。

删除 master 污点，运行 `katacoda.yaml` 观察 Pod 分布到全部三个节点：

```bash
kubectl taint node node1 node-role.kubernetes.io/control-plane-
kubectl apply -f katacoda.yaml
kubectl get pods -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl taint node node1 node-role.kubernetes.io/control-plane-
node/node1 untainted
root@node1:~/k8slab/schedule# kubectl get pods -o wide
NAME                        READY   STATUS    RESTARTS   AGE   IP               NODE    NOMINATED NODE   READINESS GATES
katacoda-56dbd65b59-7ml5v   1/1     Running   0          18s   10.244.135.6     node3   <none>           <none>
katacoda-56dbd65b59-ccwvd   1/1     Running   0          18s   10.244.166.135   node1   <none>           <none>
katacoda-56dbd65b59-cg9b2   1/1     Running   0          18s   10.244.104.36    node2   <none>           <none>
```

!!! info "观察点"
    `node/node1 untainted`（`<key>-` 语法，与 Lab 3 删 `aa-` 一致），3 个副本分布到 `node1`/`node2`/`node3` 各 1 个。

先删掉普通 Deployment，再用 DaemonSet 做对照实验：

```bash
kubectl delete -f katacoda.yaml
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
    `kind: DaemonSet` 没有 `replicas` 字段——副本数由集群中可调度节点数决定。

运行 DaemonSet 观察 3 节点全覆盖，再删除、恢复 master 污点并重新运行对比：

```bash
kubectl apply -f katacoda-daemonsets.yaml
kubectl get pod -o wide

kubectl delete -f katacoda-daemonsets.yaml
kubectl taint node node1 node-role.kubernetes.io/control-plane:NoSchedule
kubectl apply -f katacoda-daemonsets.yaml
kubectl get pod -o wide
```

```text
# 删除污点时（3 节点各 1）：
katacoda-daemonsets-4xvng   1/1     Running   0          55s   10.244.135.5     node3
katacoda-daemonsets-cdq7h   1/1     Running   0          55s   10.244.104.37    node2
katacoda-daemonsets-mdjr5   1/1     Running   0          55s   10.244.166.136   node1

# 恢复污点后（仅 worker 节点）：
katacoda-daemonsets-pkx9w   1/1     Running   0          35s   10.244.104.40    node2
katacoda-daemonsets-q85wj   1/1     Running   0          35s   10.244.135.9     node3
```

!!! info "观察点"
    污点恢复后，`node1` 上不再调度新的 DaemonSet Pod。

**清理**

本 Lab 的 `katacoda-daemonsets` 留供 Lab 7 直接原地更新添加容忍，在 Lab 7 结束后统一清理；若你只做 Lab 6，可执行 `kubectl delete -f katacoda-daemonsets.yaml`。

---

## Lab 7 部署能够运行在 master 上的 DaemonSet

> **目标**：给 DaemonSet 加上对 master 污点的**容忍（`tolerations`）**，让它在 master 污点存在时也能调度到 master 上。
> **验证概念**：Lab 6 结尾演示了“master 有污点 → DaemonSet 不覆盖 master”。本 Lab 用 `operator: Exists` 豁免这个污点——对比 Lab 3 的 `operator: Equal`：这里 `key` 无 `value`，用 `Exists` 只判断污点 `key` 是否存在。

创建 `katacoda-daemonsets2.yaml` 增加针对 master 的容忍：

```bash
nano katacoda-daemonsets2.yaml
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
      tolerations: # 增加针对 master 的容忍
      - key: node-role.kubernetes.io/control-plane
        operator: Exists
        effect: NoSchedule
```

!!! note "配置要点"

    - `operator: Exists` 只看 `key` 是否存在，不关心 `value`（master 污点无 value，用 `Equal` 会匹配不上）
    - 生产案例：`calico-node`、`kube-proxy` 等系统 DaemonSet 都带类似容忍（还记得 Lab 4 `drain` 时它们被 ignore 吗）

应用并观察 Pod 分布：

```bash
kubectl apply -f katacoda-daemonsets2.yaml
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/schedule# kubectl get pod -o wide
NAME                        READY   STATUS        RESTARTS   AGE     IP               NODE    NOMINATED NODE   READINESS GATES
katacoda-daemonsets-pkx9w   1/1     Terminating   0          3m15s   10.244.104.40    node2   <none>           <none>
katacoda-daemonsets-q85wj   1/1     Running       0          3m15s   10.244.135.9     node3   <none>           <none>
katacoda-daemonsets-vkrpj   1/1     Running       0          18s     10.244.166.137   node1   <none>           <none>
```

!!! info "观察点"
    `node1` 上出现了 **`katacoda-daemonsets-vkrpj`**——容忍生效，DaemonSet 覆盖了 master！本 Lab 结束后 **master 污点保持恢复状态**（`control-plane:NoSchedule`）。

**清理**

```bash
kubectl delete -f katacoda-daemonsets2.yaml
```

!!! tip "备注：单节点学习环境删除所有 master 污点"
    如果使用 [实验 03](03-cluster-installation.md) 附录 E 的单节点安装，可一次性移除所有节点上的 `control-plane` 污点（生产环境不建议）：`kubectl taint nodes --all node-role.kubernetes.io/control-plane-`。

---

## Lab 8 Pod 拓扑分布约束（topologySpreadConstraints）（推荐）

> **目标**：用 `topologySpreadConstraints` 实现副本跨节点**均衡打散**（`maxSkew` 控制偏差）。
> **验证概念**：教材 §6.3.4——`topologySpreadConstraints` 按拓扑域（`topologyKey`）均匀分布，`maxSkew: 1` 表示“任意两个拓扑域上的副本数差 ≤ 1”。

创建均衡分布的 Deployment：

```bash
cat > spread-demo.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: spread-demo
spec:
  replicas: 4
  selector:
    matchLabels:
      app: spread-demo
  template:
    metadata:
      labels:
        app: spread-demo
    spec:
      topologySpreadConstraints:
      - maxSkew: 1                          # 任意节点副本数差 ≤ 1
        topologyKey: kubernetes.io/hostname # 以节点为拓扑域
        whenUnsatisfiable: ScheduleAnyway   # 无法满足时尽量（软约束）
        labelSelector:
          matchLabels:
            app: spread-demo
      containers:
      - name: nginx
        image: nginx
EOF
kubectl apply -f spread-demo.yaml
kubectl get pods -o wide | grep spread-demo
```

```text
root@node1:~/k8slab/schedule# kubectl get pods -o wide | grep spread-demo
spread-demo-xxx1   1/1   Running   0   30s   10.244.x.x   node1
spread-demo-xxx2   1/1   Running   0   30s   10.244.x.x   node2
spread-demo-xxx3   1/1   Running   0   30s   10.244.x.x   node3
spread-demo-xxx4   1/1   Running   0   30s   10.244.x.x   node2
```

!!! note "配置要点"

    - `topologyKey: kubernetes.io/hostname`——以节点为拓扑域（跨 AZ 用 `topology.kubernetes.io/zone`）
    - `maxSkew: 1`——任意拓扑域之间的副本数差不超过 1
    - `whenUnsatisfiable: ScheduleAnyway`——软约束；`DoNotSchedule` 为硬约束（可能 `Pending`）

!!! info "观察点"
    4 个副本在 3 个可调度节点上的分布为 **2/1/1**（任意两节点差 ≤ 1）。若 `node1` 保留污点且未容忍，则在 `node2`/`node3` 上均匀分布为 **2/2**。

**清理**

```bash
kubectl delete deployment spread-demo
```

---

## Lab 9 Pod 亲和聚合（podAffinity）（推荐）

> **目标**：用 `podAffinity` 实现“计算 Pod 与缓存 Pod 同节点”（聚合部署）。
> **验证概念**：教材 §6.3.3——`podAffinity` 让新 Pod **尽量调度到有指定标签 Pod 的节点**（数据本地性）；与 Lab 2 的反亲和（分散）方向相反。

```bash
# ① 先部署“缓存”应用（标记 app=cache）
kubectl create deployment cache --image=nginx --replicas=1
kubectl label deployment cache app=cache --overwrite

# ② 部署“计算”应用：preferred 亲和（尽量与 cache 同节点）
cat > compute.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: compute
spec:
  replicas: 2
  selector:
    matchLabels:
      app: compute
  template:
    metadata:
      labels:
        app: compute
    spec:
      affinity:
        podAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
          - weight: 100
            podAffinityTerm:
              labelSelector:
                matchLabels:
                  app: cache
              topologyKey: kubernetes.io/hostname
      containers:
      - name: nginx
        image: nginx
EOF
kubectl apply -f compute.yaml
kubectl get pods -o wide | grep -E "cache|compute"
```

```text
root@node1:~/k8slab/schedule# kubectl get pods -o wide | grep -E "cache|compute"
cache-xxx   1/1   Running   0   1m   10.244.x.x   node2
compute-xx1 1/1   Running   0   30s  10.244.x.x   node2    ← 与 cache 同节点
compute-xx2 1/1   Running   0   30s  10.244.x.x   node3
```

!!! note "配置要点"

    - `podAffinityTerm.labelSelector` 匹配目标 Pod 的标签（`app=cache`）、`topologyKey` 定义“同处”（`hostname`=同节点）
    - `preferred...`（软）尽量同节点，不满足也能调度

!!! info "观察点"
    `compute-xx1` 与 `cache` 同节点（`node2`）——聚合偏好生效。对照 Lab 2 的 `podAntiAffinity`：**反亲和是“分散防同挂”，亲和是“聚合求本地”**。

**清理**

```bash
kubectl delete deployment cache compute
```

---

## 本章小结

本章通过 9 个实验，掌握了 Kubernetes 调度器的筛选与打分机制：

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 labels 和 nodeSelector | 节点打标签；`nodeSelector` 定向调度；标签删除只影响新 Pod | 节点标签、`nodeSelector`、`Pending` 排查 | 必做 |
| Lab 2 节点亲和 nodeAffinity / Pod 亲和反亲和 | 硬性要求 vs 软偏好；副本跨节点高可用 | `matchExpressions`、`required`/`preferred`、`topologyKey` | 必做 |
| Lab 3 taint 和 tolerations | 节点污点驱逐存量 Pod（`NoExecute`）；Pod 容忍豁免 | `taint`、`tolerations`、三种 effect | 必做 |
| Lab 4 drain 和 uncordon | 排空节点：`cordon` + 驱逐；DaemonSet Pod 不驱逐；恢复调度 | `drain`、`--ignore-daemonsets`、`uncordon` | 必做 |
| Lab 5 PodDisruptionBudget（PDB） | 限制自愿中断时同时下线的副本数；`drain` 被 PDB 拦截 | `minAvailable`、`ALLOWED DISRUPTIONS` | 必做 |
| Lab 6 使 master 能够承载工作负载 | kubeadm 的 master 污点；删除后 master 参与调度 | `control-plane` 污点、DaemonSet | 必做 |
| Lab 7 部署能够运行在 master 上的 DaemonSet | `operator: Exists` 容忍豁免 master 污点 | `Exists` vs `Equal`、系统 DaemonSet 模式 | 必做 |
| Lab 8 Pod 拓扑分布约束 | `topologySpreadConstraints` 均衡打散 | `maxSkew`、`topologyKey`、`ScheduleAnyway` | 推荐 |
| Lab 9 Pod 亲和聚合 | `podAffinity` 与 `cache` 同节点（数据本地性） | `preferred`、`podAffinityTerm` | 推荐 |

**核心认知**：

1. **调度的本质是“匹配与打分”**：节点可用性 → 污点/容忍 → 标签匹配（`nodeSelector`/亲和）→ 拓扑分布打分
2. **主动选择 vs 被动排斥**：`nodeSelector`/亲和是 Pod 主动选择；`taint` 是节点被动排斥；`toleration` 是豁免通行证
3. **“存量不动”原则**：标签删除、污点删除、`uncordon` 都不会迁移已运行的 Pod——只有 `NoExecute` 污点会驱逐存量
4. **`drain` 是运维标准动作**：`drain` → 维护 → `uncordon`，配合 PDB 防止可用副本跌破下限

**与后续章节的衔接**：

- DaemonSet 每节点一个 → [实验 07](07-autoscaling-and-resources.md) `metrics-server` 与 [实验 19](19-observability-optional.md) `node-exporter`
- `drain`/`taint`/PDB → [实验 18](18-cluster-maintenance.md) 集群维护与升级（v1.37 → v1.38）
- `NetworkPolicy` 隔离 → [实验 10](10-gateway-ingress-networkpolicy.md) 南北向流量与微隔离
- AI / GPU 异构调度选修 → [实验 24（可选·进阶）](24-ai-dra-optional.md) DRA 对象模型与 KEDA 推理扩缩
