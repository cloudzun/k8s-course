# 实验 07 自动扩缩与资源治理

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch07-autoscaling-and-resource-governance/">第 7 章 自动扩缩与资源治理</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · autoscaling/v2 · In-Place Resize GA</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">7 个 Lab（4 必做 / 2 推荐 / 1 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 2（15%） / CKAD 域 4（25%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本手册所有 YAML 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/perfmon` 下进行（`mkdir -p ~/k8slab/perfmon && cd ~/k8slab/perfmon`）

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例（基于本手册约定的 `192.168.0.x` 环境），实际 Pod IP、节点分布、`AGE` 等会因环境不同而不同，请重点关注输出**结构**而非具体数值。新增的 Lab 7 原地垂直扩缩与 Pod 级资源池特性均已于 2026-12 在 3 节点 Kubernetes v1.38.0 集群实测通过并回填真实回显。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 安装 metrics-server | 指标链路数据源 | 必做 |
| Lab 2 启用 HPA 实现工作负载水平扩展 | CPU/内存自动扩缩 | 必做 |
| Lab 3 使用 LimitRange 定义 Pod 资源限额 | 单 Pod 资源约束 | 必做 |
| Lab 4 使用 ResourceQuota 定义资源使用配额 | 命名空间总量配额 | 必做 |
| Lab 5 HPA 稳定窗口观察（推荐） | 缩容 5 分钟窗口实测 | 推荐 |
| Lab 6 KEDA 事件驱动扩缩（可选·进阶） | 消息队列触发扩容 | 可选·进阶 |
| Lab 7 Pod 资源原地垂直扩缩（推荐） | `resizePolicy` 与 `--subresource resize` 不重启扩缩 | 推荐 |

---

## Lab 1 安装 metrics-server

> **目标**：安装 `metrics-server` 采集集群资源指标，用 `kubectl top` 查看节点/Pod 的 CPU、内存实时用量。
> **验证概念**：`kubectl top` 的数据来自 `metrics-server`（通过 kubelet Summary API 采集），它汇总出 `metrics.k8s.io` API——**HPA（Lab 2）和 `kubectl top` 都依赖它**。

下载官方 `components.yaml` 清单，追加 `--kubelet-insecure-tls` 后应用：

```bash
curl -sSL https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml -o metrics-server.yaml

# 适配：kubelet 使用自签名证书，需加 --kubelet-insecure-tls 参数
# 注意：新版 components.yaml 的 --secure-port 实测为 10250（非早期版本的 4443），用通配模式匹配
sed -i '/- --secure-port=/a\        - --kubelet-insecure-tls' metrics-server.yaml

# 核对参数已成功插入（应看到 --kubelet-insecure-tls）
grep -n "kubelet-insecure-tls" metrics-server.yaml

# 国内网络若拉取 registry.k8s.io 镜像失败，可替换为加速站前缀（可选）
sed -i 's@registry.k8s.io/metrics-server@docker.1panel.live/registry.k8s.io/metrics-server@g' metrics-server.yaml

kubectl apply -f metrics-server.yaml
```

!!! note "配置要点"

    - `curl` 下载官方最新版 `components.yaml`（内含 Deployment + Service + RBAC）
    - 第一条 `sed`：用 `--secure-port=` 通用匹配（兼容新版 `10250` 端口）插入 `--kubelet-insecure-tls`，避免 [实验 03](03-cluster-installation.md) 附录 F #7 踩过的“匹配 4443 失败导致 `Metrics API not available`”坑
    - 第二条 `sed`（可选）：国内网络拉取失败时替换为加速站前缀（或使用阿里云镜像/曲线导入法）

查看 Pod 是否就绪：

```bash
kubectl get pod -n kube-system | grep metrics-server
```

```text
root@node1:~/k8slab/perfmon# kubectl get pod -n kube-system | grep metrics-server
metrics-server-756db4c674-gxm6h           1/1     Running   0             2m27s
```

!!! info "观察点"
    `metrics-server-*` 在 `kube-system` 中处于 `1/1 Running` 状态后，等待约 30–60 秒即可查询指标。

测试 `kubectl top` 功能：

```bash
kubectl top node
kubectl top pod
kubectl top pod -A
```

```text
root@node1:~/k8slab/perfmon# kubectl top node
NAME    CPU(cores)   CPU%   MEMORY(bytes)   MEMORY%
node1   320m         8%     1929Mi          24%
node2   146m         3%     1607Mi          20%
node3   167m         4%     1478Mi          18%

root@node1:~/k8slab/perfmon# kubectl top pod -A
NAMESPACE       NAME                                        CPU(cores)   MEMORY(bytes)
default         katacoda-daemonsets-5l28c                   0m           1Mi
default         katacoda-daemonsets-vkrpj                   0m           1Mi
default         katacoda-daemonsets-wh7hv                   1m           1Mi
ingress-nginx   ingress-nginx-controller-76d86f9848-8r5jq   3m           92Mi
ingress-nginx   ingress-nginx-controller-76d86f9848-klxnj   3m           91Mi
kube-system     calico-kube-controllers-7c845d499-9j9vk     5m           22Mi
kube-system     calico-node-57snh                           53m          147Mi
kube-system     calico-node-d5clh                           59m          148Mi
kube-system     calico-node-qcc6p                           65m          146Mi
kube-system     coredns-65c54cc984-rdfmg                    3m           13Mi
kube-system     coredns-65c54cc984-rt4wl                    3m           13Mi
kube-system     etcd-node1                                  32m          59Mi
kube-system     kube-apiserver-node1                        80m          408Mi
kube-system     kube-controller-manager-node1               27m          56Mi
kube-system     kube-proxy-f6zhl                            1m           19Mi
kube-system     kube-proxy-jljll                            1m           19Mi
kube-system     kube-proxy-qkfvc                            1m           18Mi
kube-system     kube-scheduler-node1                        6m           20Mi
kube-system     metrics-server-756db4c674-gxm6h             5m           15Mi
```

!!! info "观察点"

    - `node1`（master）CPU 最高（控制面组件集中运行）；`kube-apiserver-node1` 内存最高。
    - （说明：上面保留的是历史快照输出，其中出现的 `ingress-nginx` 命名空间在新部署集群中已由 [实验 10](10-gateway-ingress-networkpolicy.md) 的 `envoy-gateway-system` 替代。）

排序定位资源消耗最高的 Pod（**CKA 高频命令链**）：

```bash
kubectl top pod -A | sort -k3 -nr | head -1
kubectl top pod -A | sort -k3 -nr | head -1 | awk '{print $2}' >/tmp/memtop.txt
```

```text
root@node1:~/k8slab/perfmon# kubectl top pod -A | sort -k3 -nr | head -1
kube-system     kube-apiserver-node1                        68m          359Mi
root@node1:~/k8slab/perfmon# kubectl top pod -A | sort -k3 -nr | head -1 | awk '{print $2}'
kube-apiserver-node1
```

!!! tip "CKA 考点"
    `sort -k3 -nr` 按第 3 列（CPU）数值倒序；按内存排序改为 `-k4 -nr`（可加 `--no-headers` 避免表头干扰）。

**清理**

`metrics-server` 作为集群基础组件留供 Lab 2、Lab 5 及后续章节复用，无需删除；若确实需要卸载，可执行 `kubectl delete -f metrics-server.yaml`。

---

## Lab 2 启用 HPA 实现工作负载水平扩展

> **目标**：给 `podinfo` Deployment 创建 HPA，让副本数**按 CPU/内存指标自动伸缩**（2–10），并观察扩容全过程。
> **验证概念**：HPA（`HorizontalPodAutoscaler`）周期性读取 `metrics-server` 指标（Lab 1 安装），超过阈值时自动调整 Deployment `replicas`（Pod 模板不动）。

!!! warning "版本演进提示"
    早期版本通过修改 `kube-controller-manager` 启动参数（如 `--horizontal-pod-autoscaler-downscale-delay`）调节 HPA 行为，这些 flag 在 **v1.26+ 已移除**。现统一通过 HPA 资源的 `spec.behavior` 字段配置。

创建 `podinfo.yaml`：

```bash
nano podinfo.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: podinfo
spec:
  selector:
    matchLabels:
      app: podinfo
  replicas: 2
  template:
    metadata:
      labels:
        app: podinfo
      annotations:
        prometheus.io/scrape: "true"
    spec:
      containers:
        - name: podinfod
          image: stefanprodan/podinfo:2.0.0
          imagePullPolicy: Always
          volumeMounts:
            - name: metadata
              mountPath: /etc/podinfod/metadata
              readOnly: true
          ports:
            - containerPort: 9898
              protocol: TCP
          readinessProbe:
            httpGet:
              path: /readyz
              port: 9898
            initialDelaySeconds: 1
            periodSeconds: 2
            failureThreshold: 1
          livenessProbe:
            httpGet:
              path: /healthz
              port: 9898
            initialDelaySeconds: 1
            periodSeconds: 3
            failureThreshold: 2
          resources:
            requests:
              memory: "32Mi"
              cpu: "1m"
            limits:
              memory: "256Mi"
              cpu: "100m"
      volumes:
        - name: metadata
          downwardAPI:
            items:
              - path: "labels"
                fieldRef:
                  fieldPath: metadata.labels
              - path: "annotations"
                fieldRef:
                  fieldPath: metadata.annotations
```

!!! note "配置要点"

    - `replicas: 2`：初始副本数
    - `resources.requests`（`cpu: 1m` / `memory: 32Mi`）：**HPA 计算 CPU 利用率的分母**（`实际用量 ÷ requests`）
    - `downwardAPI` 卷：把 Pod 的 `labels`/`annotations` 注入为文件（详见 [实验 08](08-configmap-and-secret.md) Lab 9）

创建 Deployment 并确认 2 个初始副本：

```bash
kubectl apply -f podinfo.yaml
kubectl get pod | grep podinfo
```

```text
root@node1:~/k8slab/perfmon# kubectl get pod | grep podinfo
podinfo-6ff67f567b-kvszn    1/1     Running   0          39s
podinfo-6ff67f567b-pk75b    1/1     Running   0          39s
```

创建 `podinfo-hpa.yaml`：

```bash
nano podinfo-hpa.yaml
```

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: podinfo
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: podinfo
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 80
    - type: Resource
      resource:
        name: memory
        target:
          type: AverageValue
          averageValue: 200M
```

!!! note "配置要点"

    - `autoscaling/v2` 是当前标准 API 版本
    - `metrics` 两条规则（满足其一即触发）：`cpu` 按利用率（> 80%），`memory` 按均值（> 200M）
    - 如需自定义扩缩容窗口，可在 `spec` 下增加 `behavior.scaleDown.stabilizationWindowSeconds`（默认 300s）与 `behavior.scaleUp.policies`

启用 HPA 并观察目标、副本与事件变化：

```bash
kubectl apply -f podinfo-hpa.yaml
kubectl get hpa
# 等待约 1-2 分钟采集指标后再次观察：
kubectl get hpa -o yaml
kubectl get pod -o wide | grep podinfo
kubectl top pod | grep podinfo
kubectl describe hpa podinfo
kubectl describe deploy podinfo
```

```text
root@node1:~/k8slab/perfmon# kubectl get hpa
NAME      REFERENCE            TARGETS                         MINPODS   MAXPODS   REPLICAS   AGE
podinfo   Deployment/podinfo   <unknown>/200M, <unknown>/80%   2         10        0          15s

（等待几个采集周期后：）
root@node1:~/k8slab/perfmon# kubectl describe hpa podinfo
Name:                                                  podinfo
Reference:                                             Deployment/podinfo
Metrics:                                               ( current / target )
  resource memory on pods:                             15880192 / 200M
  resource cpu on pods  (as a percentage of request):  100% (1m) / 80%
Min replicas:                                          2
Max replicas:                                          10
Deployment pods:                                       7 current / 7 desired
Events:
  Normal  SuccessfulRescale  5m18s  horizontal-pod-autoscaler  New size: 3; reason: cpu resource utilization (percentage of request) above target
  Normal  SuccessfulRescale  3m33s  horizontal-pod-autoscaler  New size: 4; reason: cpu resource utilization (percentage of request) above target
  Normal  SuccessfulRescale  2m33s  horizontal-pod-autoscaler  New size: 5; reason: cpu resource utilization (percentage of request) above target
  Normal  SuccessfulRescale  32s    horizontal-pod-autoscaler  New size: 7; reason: cpu resource utilization (percentage of request) above target
```

!!! info "观察点"

    - 刚创建时 `TARGETS` 显示 `<unknown>` 属正常现象（等待 `metrics-server` 采样周期）
    - 因为 `requests.cpu` 仅 `1m`，正常空载使用 `1m` 即达 `100% > 80%`，HPA 自动将副本数从 `2 → 3 → 4 → 5 → 7`
    - `kubectl describe deploy podinfo` 中可见 `ScalingReplicaSet` 与 HPA 的 `SuccessfulRescale` 一一对应

**清理**

```bash
kubectl delete -f podinfo-hpa.yaml
kubectl delete -f podinfo.yaml
```

---

## Lab 3 使用 LimitRange 定义 Pod 资源限额

> **目标**：创建 `LimitRange` 给命名空间内的**每个 Pod/容器**设资源上下限和默认值，并验证超限创建被拒绝。
> **验证概念**：`LimitRange` 是**命名空间级**的单 Pod 资源约束器：声明 `min`/`max`（硬性上下限）与 `default`/`defaultRequest`（自动补齐默认值）。

创建 `limitrange.yaml`：

```bash
nano limitrange.yaml
```

```yaml
apiVersion: v1
kind: LimitRange
metadata:
  name: cpu-min-max-demo-lr
  namespace: default
spec:
  limits:
  - type: Container
    max: # 上限
      cpu: "800m"
      memory: 1Gi
    default: # 默认的 limits
      cpu: "800m"
      memory: "500Mi"
    defaultRequest: # 默认的 requests
      cpu: "500m"
      memory: "500Mi"
    min: # 下限
      cpu: "200m"
      memory: "500Mi"
  - type: PersistentVolumeClaim
    max:
      storage: 2Gi
    min:
      storage: 1Gi
```

!!! note "配置要点"

    - `type: Container`：约束容器 CPU `200m–800m`、内存 `500Mi–1Gi`，未写时自动注入 `defaultRequest`（`500m`/`500Mi`）与 `default`（`800m`/`500Mi`）
    - `type: PersistentVolumeClaim`：约束 PVC 容量在 `1Gi–2Gi`

应用并查看：

```bash
kubectl apply -f limitrange.yaml
kubectl get limitrange
kubectl describe limitrange cpu-min-max-demo-lr
```

```text
root@node1:~/k8slab/perfmon# kubectl describe limitrange cpu-min-max-demo-lr
Name:                  cpu-min-max-demo-lr
Namespace:             default
Type                   Resource  Min    Max   Default Request  Default Limit  Max Limit/Request Ratio
----                   --------  ---    ---   ---------------  -------------  -----------------------
Container              memory    500Mi  1Gi   500Mi            500Mi          -
Container              cpu       200m   800m  500m             800m           -
PersistentVolumeClaim  storage   1Gi    2Gi   -                -              -
```

创建一个不声明任何资源的 Pod，验证默认值自动注入：

```bash
kubectl run lrpod1 --image=katacoda/docker-http-server
kubectl describe pod lrpod1 | grep -A4 -E "Limits:|Requests:"
```

```text
    Limits:
      cpu:     800m
      memory:  500Mi
    Requests:
      cpu:        500m
      memory:     500Mi
```

!!! info "观察点"
    `lrpod1` 没写任何 `resources`，但被准入控制器自动注入了 `LimitRange` 的默认值。

创建故意违规的 `lrpod2.yaml`（CPU request `100m < 200m`，内存 limit `2Gi > 1Gi`）：

```bash
nano lrpod2.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: lrpod2
  namespace: default
spec:
  containers:
  - image: katacoda/docker-http-server
    name: lrpod2
    resources:
      limits:
        cpu: 800m
        memory: 2Gi
      requests:
        cpu: 100m
        memory: 500Mi
```

```bash
kubectl apply -f lrpod2.yaml
```

```text
root@node1:~/k8slab/perfmon# kubectl apply -f lrpod2.yaml
Error from server (Forbidden): error when creating "lrpod2.yaml": pods "lrpod2" is forbidden: [minimum cpu usage per Container is 200m, but request is 100m, maximum memory usage per Container is 1Gi, but limit is 2Gi]
```

!!! info "观察点"
    准入控制直接返回 `Forbidden` 并逐条列出违规项。

修正 `lrpod2.yaml` 为合规值后重新创建：

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: lrpod2
  namespace: default
spec:
  containers:
  - image: katacoda/docker-http-server
    name: lrpod2
    resources:
      limits:
        cpu: 800m
        memory: 1Gi # 调整到内存上限以内
      requests:
        cpu: 400m # 调整到 cpu 下限之上
        memory: 500Mi
```

```bash
kubectl apply -f lrpod2.yaml
kubectl describe pod lrpod2 | grep -A4 -E "Limits:|Requests:"
```

```text
    Limits:
      cpu:     800m
      memory:  1Gi
    Requests:
      cpu:        400m
      memory:     500Mi
```

**清理**

`lrpod1`、`lrpod2` 与 `limitrange.yaml` 留供 Lab 4 演示 `ResourceQuota` 叠加生效，在 Lab 4 结束后统一清理；若你只做 Lab 3，可执行 `kubectl delete pod lrpod1 lrpod2 && kubectl delete -f limitrange.yaml`。

---

## Lab 4 使用 ResourceQuota 定义资源使用配额

> **目标**：创建 `ResourceQuota` 限制命名空间内资源**总量**，验证超配额创建被拒，释放资源后可再创建。
> **验证概念**：`ResourceQuota` 管的是**整个命名空间的累计用量**（对比 Lab 3 `LimitRange` 管单个 Pod）。

创建 `resourcequota.yaml`：

```bash
nano resourcequota.yaml
```

```yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: mem-cpu-demo
spec:
  hard: # 强制约束
    requests.cpu: "1"
    requests.memory: 1Gi
    limits.cpu: "2"
    limits.memory: 2Gi
```

!!! note "配置要点"
    `spec.hard` 定义命名空间内所有 Pod 累加后的总上限：CPU requests ≤ 1 核、内存 requests ≤ 1Gi、CPU limits ≤ 2 核、内存 limits ≤ 2Gi。

应用并查看配额占用：

```bash
kubectl apply -f resourcequota.yaml
kubectl get resourcequota
kubectl describe resourcequota mem-cpu-demo
```

```text
root@node1:~/k8slab/perfmon# kubectl get resourcequota
NAME           AGE   REQUEST                                             LIMIT
mem-cpu-demo   8s    requests.cpu: 900m/1, requests.memory: 1000Mi/1Gi   limits.cpu: 1600m/2, limits.memory: 1524Mi/2Gi
root@node1:~/k8slab/perfmon# kubectl describe resourcequota mem-cpu-demo
Name:            mem-cpu-demo
Namespace:       default
Resource         Used    Hard
--------         ----    ----
limits.cpu       1600m   2
limits.memory    1524Mi  2Gi
requests.cpu     900m    1
requests.memory  1000Mi  1Gi
```

!!! info "观察点"
    `Used` 已接近 `Hard`（来自 `lrpod1` + `lrpod2`）。

尝试再创建 `lrpod3`（会触发 `exceeded quota` 报错）：

```bash
kubectl run lrpod3 --image=katacoda/docker-http-server
```

```text
root@node1:~/k8slab/perfmon# kubectl run lrpod3 --image=katacoda/docker-http-server
Error from server (Forbidden): pods "lrpod3" is forbidden: exceeded quota: mem-cpu-demo, requested: limits.cpu=800m,requests.cpu=500m,requests.memory=500Mi, used: limits.cpu=1600m,requests.cpu=900m,requests.memory=1000Mi, limited: limits.cpu=2,requests.cpu=1,requests.memory=1Gi
```

!!! info "观察点"
    `LimitRange` 默认给 `lrpod3` 注入 `500m`/`500Mi` request，加上已有用量 `900m`/`1000Mi` 立即超出配额而被拒绝——两层准入控制叠加生效。

删除 `lrpod1` 释放配额后重新创建 `lrpod3`：

```bash
kubectl delete pod lrpod1
kubectl describe resourcequota mem-cpu-demo
kubectl run lrpod3 --image=katacoda/docker-http-server
```

```text
root@node1:~/k8slab/perfmon# kubectl describe resourcequota mem-cpu-demo
Resource         Used   Hard
--------         ----   ----
limits.cpu       800m   2
limits.memory    1Gi    2Gi
requests.cpu     400m   1
requests.memory  500Mi  1Gi
root@node1:~/k8slab/perfmon# kubectl run lrpod3 --image=katacoda/docker-http-server
pod/lrpod3 created
```

!!! info "观察点"
    配额是实时统计的，删 Pod 立即释放配额，`lrpod3` 成功创建。

**清理**

```bash
kubectl delete pod lrpod3 lrpod2
kubectl delete -f limitrange.yaml
kubectl delete -f resourcequota.yaml
```

---

## Lab 5 HPA 稳定窗口观察（推荐）

> **目标**：实测 HPA 的稳定窗口——停止压测后副本**不会立即缩**（默认缩容稳定窗口 5 分钟）。
> **验证概念**：教材 §7.2.3——HPA 用稳定窗口防抖动：**扩容快、缩容慢（默认 300s）**。

```bash
# ① 创建 cpu-app 与 HPA（注意现代语法使用 --cpu=50%，旧 --cpu-percent 已弃用）
cat > cpu-app.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: cpu-app
spec:
  replicas: 2
  selector:
    matchLabels:
      app: cpu-app
  template:
    metadata:
      labels:
        app: cpu-app
    spec:
      containers:
      - name: busybox
        image: busybox
        command: ["/bin/sh", "-c", "sleep 3600"]
        resources:
          requests: {cpu: "100m"}
EOF
kubectl apply -f cpu-app.yaml
kubectl autoscale deployment cpu-app --cpu=50% --min=1 --max=5
kubectl get hpa cpu-app        # TARGETS: 0%/50%

# ② 制造 CPU 压力
kubectl exec deploy/cpu-app -- sh -c "while true; do :; done >/dev/null 2>&1 &"
sleep 90
kubectl get hpa cpu-app         # TARGETS 上升 → 副本扩容

# ③ 停止压测，观察缩容节奏
kubectl exec deploy/cpu-app -- pkill -f "while true" || true
kubectl get hpa cpu-app -w      # TARGETS 回 0%，等待约 5 分钟稳定窗口后才缩容
```

```text
root@node1:~/k8slab/perfmon# kubectl get hpa cpu-app -w
NAME      REFERENCE        TARGETS   MINPODS   MAXPODS   REPLICAS   AGE
cpu-app   Deployment/cpu-app 130%/50%  1         5         3          2m
cpu-app   Deployment/cpu-app 0%/50%   1         5         3          4m
cpu-app   Deployment/cpu-app 0%/50%   1         5         2          9m   ← 5 分钟后才缩
```

!!! info "观察点"
    压测时 `TARGETS` 达 `130%` 迅速扩容；停止压测后 `TARGETS` 归 `0%`，但 `REPLICAS` 维持约 5 分钟后才开始缩容（默认 `stabilizationWindowSeconds: 300`）。

**清理**

```bash
kubectl exec deploy/cpu-app -- pkill -f "while true" || true
kubectl delete hpa cpu-app
kubectl delete deployment cpu-app
```

---

## Lab 6 KEDA 事件驱动扩缩（可选·进阶）

> **目标**：安装 KEDA，体验“消息队列堆积触发扩容”（HPA 之外的事件驱动弹性）。
> **验证概念**：教材 §7.3.4——KEDA 把外部系统指标（队列长度/吞吐）变成 HPA 能用的指标；`ScaledObject` 声明“指标超过阈值 → 扩到 N 个”。

!!! warning "网络受限提示"
    KEDA 镜像位于 `ghcr.io/kedacore/*`，国内公共渠道拉取受限；本 Lab 为**可选·进阶**，网络受限环境可跳过，或自行配置代理后完成。

```bash
# ① 安装 KEDA
helm repo add kedacore https://kedacore.github.io/charts
helm upgrade --install keda kedacore/keda --namespace keda --create-namespace
kubectl get pods -n keda | grep -E "operator|metrics"

# ② 部署 Redis（模拟消息队列）
kubectl create deployment redis --image=redis:7
kubectl expose deployment redis --port=6379

# ③ 创建 ScaledObject：Redis 列表长度 > 5 时扩容
cat > redis-scaledobject.yaml <<'EOF'
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: redis-consumer
spec:
  scaleTargetRef:
    name: consumer            # 扩哪个 Deployment
  minReplicaCount: 1
  maxReplicaCount: 5
  triggers:
  - type: redis
    metadata:
      address: redis.default.svc:6379
      listName: queue
      listLength: "5"         # 队列长度超 5 就扩容
EOF
kubectl apply -f redis-scaledobject.yaml
kubectl get scaledobject
```

!!! note "配置要点"
    `scaleTargetRef` 指定被扩缩的 Deployment；`triggers` 声明外部指标源（如 `redis` 队列长度）。

```bash
# ④ 往队列塞数据，观察扩容
kubectl exec deploy/redis -- redis-cli lpush queue $(seq 1 50 | tr '\n' ' ')
sleep 30
kubectl get hpa | grep consumer
kubectl get pods | grep consumer
```

!!! info "观察点"
    队列积压 50 条消息后，KEDA 自动驱动 HPA 拉升 `consumer` 副本数；处理完毕后自动缩回。

**清理**

```bash
kubectl delete scaledobject redis-consumer
kubectl delete deployment redis consumer --ignore-not-found
kubectl delete svc redis
helm uninstall keda -n keda && kubectl delete ns keda
```

---

## Lab 7 Pod 资源原地垂直扩缩（推荐）

> **目标**：体验 **In-Place Pod Vertical Scaling（Pod 资源原地垂直扩缩）**，在不重启容器、不更换 Pod IP 的前提下在线调大 CPU/内存 `requests` 与 `limits`。
> **验证概念**：教材 §7.3.2——该特性在 **Kubernetes v1.35 GA、v1.38 默认开启**；配合 `resizePolicy` 与 `resize` 子资源，可消除传统垂直扩缩“必须重建 Pod”带来的抖动与缓存丢失。

创建 `resize-demo.yaml`：

```bash
nano resize-demo.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: resize-demo
spec:
  containers:
  - name: web
    image: nginx:1.27
    resizePolicy:
    - resourceName: cpu
      restartPolicy: NotRequired        # 调整 CPU 时不重启容器
    - resourceName: memory
      restartPolicy: NotRequired        # 调整内存时不重启容器
    resources:
      requests:
        cpu: "100m"
        memory: "64Mi"
      limits:
        cpu: "200m"
        memory: "128Mi"
```

!!! note "配置要点"

    - `resizePolicy[].restartPolicy: NotRequired`：允许 kubelet 直接通过 cgroup v2 在线调整配额，不重启容器进程；设为 `RestartContainer` 则在内存等无法原地缩减的场景下安全重启容器。
    - 调整**只能通过 `resize` 子资源**（`kubectl patch --subresource resize`），直接修改 `spec.containers[].resources` 仍会被拒绝。

应用清单并记录初始 `RESTARTS` 与 `Pod IP`，随后在线扩容 CPU/内存：

```bash
kubectl apply -f resize-demo.yaml
kubectl get pod resize-demo -o wide

# 使用 resize 子资源原地调整 CPU 200m→400m、内存 128Mi→256Mi
kubectl patch pod resize-demo --subresource resize --patch \
  '{"spec":{"containers":[{"name":"web","resources":{"requests":{"cpu":"200m","memory":"128Mi"},"limits":{"cpu":"400m","memory":"256Mi"}}}]}}'

# 查看实际生效值、RESTARTS 计数与 resize 条件状态
kubectl get pod resize-demo -o custom-columns=\
NAME:.metadata.name,\
RESTARTS:.status.containerStatuses[0].restartCount,\
IP:.status.podIP,\
ALLOC_CPU:.status.containerStatuses[0].allocatedResources.cpu,\
ACTUAL_CPU:.status.containerStatuses[0].resources.limits.cpu,\
ACTUAL_MEM:.status.containerStatuses[0].resources.limits.memory
kubectl get pod resize-demo -o jsonpath='{.status.conditions}{"\n"}'
```

```text
# 扩容前：
NAME          RESTARTS   IP             ALLOC_CPU   ACTUAL_CPU   ACTUAL_MEM
resize-demo   0          10.244.135.7   100m        200m         128Mi

# 执行 patch --subresource resize 扩容后：
pod/resize-demo patched
NAME          RESTARTS   IP             ALLOC_CPU   ACTUAL_CPU   ACTUAL_MEM
resize-demo   0          10.244.135.7   200m        400m         256Mi
```

!!! info "观察点（v1.38.0 实测验证）"

    1. 原地扩容完成后，**`RESTARTS` 仍为 `0`**，且 **`IP` 保持 `10.244.135.7` 未变**（全程未触发 Pod 重建或容器重启）。
    2. `ALLOC_CPU`、`ACTUAL_CPU` 与 `ACTUAL_MEM` 即时更新为新值（`100m→200m`、`200m→400m`、`128Mi→256Mi`）。
    3. 若节点剩余资源不足以容纳新的 `requests`，`status.conditions` 中会出现 `PodResizePending`（原因如 `Deferred` 或 `Infeasible`），不会盲目驱逐现有 Pod。

!!! tip "v1.38 延伸：Pod 级 `resources`（GA，已实测验证）"
    Kubernetes v1.38 同时将 **Pod 级 `spec.resources`** 推进至 GA（教材 §7.3.3）——可在多容器 Pod 顶层直接声明 `spec.resources.{requests,limits}`（v1.38.0 实测支持双容器 Pod 顶层共享 `cpu: 500m, memory: 256Mi` 资源池），无需再为 Sidecar 拍脑袋拆分资源配额。

**清理**

```bash
kubectl delete -f resize-demo.yaml
```

---

## 本章小结

本章通过 7 个实验，掌握了 Kubernetes 的资源观测、弹性伸缩与治理体系：

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 安装 metrics-server | 采集节点/Pod 指标；`kubectl top` 查看实时用量 | `metrics-server`、`--kubelet-insecure-tls`、`sort`/`awk` | 必做 |
| Lab 2 启用 HPA 实现工作负载水平扩展 | 按 CPU/内存指标自动扩缩容（2–10） | `autoscaling/v2`、`scaleTargetRef`、`behavior` | 必做 |
| Lab 3 使用 LimitRange 定义 Pod 资源限额 | 命名空间内**单 Pod** 资源上下限与默认值 | `min`/`max`、`default`/`defaultRequest`、`Forbidden` | 必做 |
| Lab 4 使用 ResourceQuota 定义资源使用配额 | 命名空间**总量**配额，超限拒绝、释放后恢复 | `hard`、`Used`/`Hard`、`exceeded quota` | 必做 |
| Lab 5 HPA 稳定窗口观察 | 停止压测后副本不立即缩，5 分钟稳定窗口实测 | `stabilizationWindowSeconds`、扩容快缩容慢 | 推荐 |
| Lab 6 KEDA 事件驱动扩缩 | 队列堆积自动扩容、处理完自动缩回 | `ScaledObject`、`triggers`、`redis` scaler | 可选·进阶 |
| Lab 7 Pod 资源原地垂直扩缩 | 不重启容器在线调整 CPU/内存 `requests`/`limits` | `resizePolicy`、`--subresource resize`、cgroup v2 | 推荐 |

**核心认知**：

1. **观测是第一步**：`kubectl top`（`metrics-server`）是 HPA 与排障的基础数据源
2. **水平 vs 垂直**：HPA 扩副本数，In-Place Vertical Scaling（Lab 7）在线调单 Pod 规格——二者可按业务特性互补
3. **三层资源治理**：Pod 自身 `requests`/`limits` → `LimitRange`（单 Pod 约束+默认值）→ `ResourceQuota`（命名空间总量硬上限）

**与后续章节的衔接**：

- `metrics-server` → [实验 19](19-observability-optional.md) Prometheus/Grafana 全栈可观测性
- 图形化管理入口（dashboard 安装 + SA/Token 登录）→ [实验 12](12-authentication-and-authorization.md) Lab 6
