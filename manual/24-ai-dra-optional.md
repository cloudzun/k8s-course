# 实验 24 云原生 AI 算力与异构调度（可选·进阶）

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch24-ai-workloads-dra-and-scheduling/">第 24 章 【选修】云原生 AI 算力与异构调度</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · resource.k8s.io/v1 · KEDA</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">选修·AI（企业进阶）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">2 个 Lab（0 必做 / 0 推荐 / 2 可选·进阶）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">非考证必考（企业 AI 基础设施选修）</span></div>
</div>

!!! info "整章级别说明：可选·进阶"
    本手册整章定位为 **可选·进阶**（不占用 CKA / CKAD / CKS 考证主线学时）。即使你的实验集群**没有物理 GPU 显卡**，也可以通过 Lab 1 完整验证 DRA 控制面对象模型与调度契约，通过 Lab 2 完整演练面向 AI 推理队列的 KEDA 事件驱动扩缩（Scale-to-Zero）。

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点 Kubernetes v1.38 集群（`node1=master`，`node2/node3=worker`，均 `Ready`），并已安装 Helm v4（[实验 21](21-helm-and-kustomize.md)）用于 Lab 2。
- **自包含说明**：本手册所有 YAML 清单已内嵌，无需克隆外部仓库；**Lab 1 无需 GPU 硬件即可完成对象创建与调度状态观察**。
- **工作目录**：本章实验在 `~/k8slab/ai-dra` 下进行（`mkdir -p ~/k8slab/ai-dra && cd ~/k8slab/ai-dra`）。
- **网络提示**：Lab 2 安装 KEDA 时需拉取 `ghcr.io/kedacore/*` 镜像，国内网络受限环境可配置镜像代理或跳过实操仅研读架构要点。

!!! info "参考输出说明"
    Lab 1 中 `kubectl api-resources --api-group=resource.k8s.io`（含 v1.38 新增 `DeviceTaintRule`）与 `DeviceClass demo-gpu.example.com` 创建/查询已于 **GCP 3 节点 v1.38.0 集群实测验证并脱敏回填**。Lab 1 其余未单独截取的子步骤（`ResourceClaimTemplate` 与无卡 Pod `Pending` 调度事件）及 **Lab 2（KEDA 事件驱动扩缩）** 均未在本次自动化脚本执行，继续诚实保留 **`⏳ 待 GCP v1.38 集群实测回填`** 标注，仅展示关键字段结构与预期行为。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 DRA 对象模型与无卡环境模拟演练（可选·进阶） | 检查 `resource.k8s.io/v1` API、创建 `DeviceClass` 与 `ResourceClaimTemplate` | 可选·进阶 |
| Lab 2 面向 AI 推理队列的事件驱动扩缩演练（KEDA）（可选·进阶） | 队列积压驱动 `0 → N` 弹性扩容与空闲回收 | 可选·进阶 |

---

## Lab 1 DRA 对象模型与无卡环境模拟演练（可选·进阶）

> **目标**：在不依赖物理 GPU 节点的前提下，检验 Kubernetes v1.38 内置的 `resource.k8s.io/v1` API，编写声明式 `DeviceClass` 与含 CEL 过滤表达式的 `ResourceClaimTemplate`，并观察引用该申领模板的 Pod 在无驱动环境下的调度器状态。
> **验证概念**：教材 §24.2——DRA 将传统整数计数型 Device Plugin 升级为“类别模板（`DeviceClass`）+ 设备清单（`ResourceSlice`）+ 声明式申领（`ResourceClaim` / `ResourceClaimTemplate`）”。

### 步骤 1：验证集群 `resource.k8s.io/v1` API 就绪

执行以下命令确认 Kubernetes v1.38 已内置稳定的 DRA Core API：

```bash
kubectl api-versions | grep resource.k8s.io
kubectl api-resources --api-group=resource.k8s.io
kubectl explain deviceclass.spec --api-version=resource.k8s.io/v1 | head -n 25
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
NAME                     SHORTNAMES   APIVERSION           NAMESPACED   KIND
deviceclasses                         resource.k8s.io/v1   false        DeviceClass
devicetaintrules                      resource.k8s.io/v1   false        DeviceTaintRule
resourceclaims                        resource.k8s.io/v1   true         ResourceClaim
resourceclaimtemplates                resource.k8s.io/v1   true         ResourceClaimTemplate
resourceslices                        resource.k8s.io/v1   false        ResourceSlice
# ⏳ 注：api-versions 与 explain deviceclass.spec 回显未在本次自动化脚本单独截取，待补充
```

!!! info "观察点"
    关注 `NAMESPACED` 列：`DeviceClass`、`DeviceTaintRule`（v1.38.0 实测一并列出）和 `ResourceSlice` 是**集群级资源**（`false`），分别对应平台设备类别、设备污点规则与节点驱动上报清单；`ResourceClaim` 和 `ResourceClaimTemplate` 是**命名空间级资源**（`true`），由业务方按需创建。

### 步骤 2：创建命名空间、演示 `DeviceClass` 与 `ResourceClaimTemplate`

准备测试命名空间与演示用声明文件（不依赖真实驱动即可通过 API Server 校验并落库）：

```bash
kubectl create namespace ai-dra-demo

cat > dra-demo.yaml <<'EOF'
apiVersion: resource.k8s.io/v1
kind: DeviceClass
metadata:
  name: demo-gpu.example.com
spec:
  selectors:
  - cel:
      expression: "device.driver == 'demo-gpu.example.com'"
---
apiVersion: resource.k8s.io/v1
kind: ResourceClaimTemplate
metadata:
  name: demo-gpu-half-template
  namespace: ai-dra-demo
spec:
  spec:
    devices:
      requests:
      - name: gpu
        deviceClassName: demo-gpu.example.com
        allocationMode: ExactCount
        count: 1
        selectors:
        - cel:
            expression: "device.attributes['demo-gpu.example.com'].memory >= 40"
EOF

kubectl apply -f dra-demo.yaml
kubectl get deviceclass demo-gpu.example.com
kubectl get resourceclaimtemplate -n ai-dra-demo
```

!!! note "配置要点"

    - `device.driver == 'demo-gpu.example.com'`：在 `DeviceClass` 中限定该类别仅匹配指定 DRA 驱动上报的设备。
    - `allocationMode: ExactCount` 与 `count: 1`：精确申请 1 台满足条件的设备单元（物理卡或可分区切卡后的分区单元）。
    - `selectors[].cel.expression`：使用 CEL 表达式声明硬性属性约束（此处模拟“显存 ≥ 40Gi”），取代传统手工给节点打标签的做法。

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
deviceclass.resource.k8s.io/demo-gpu.example.com created
NAME                   AGE
demo-gpu.example.com   0s
deviceclass.resource.k8s.io "demo-gpu.example.com" deleted
# ⏳ 注：ai-dra-demo 命名空间与 ResourceClaimTemplate 创建回显未在本次自动化脚本单独截取，待补充
```

!!! info "观察点"
    即使节点上还没有安装任何 GPU DRA 驱动，只要 CEL 语法合法，API Server 即可成功接收 `DeviceClass` 与 `ResourceClaimTemplate`。若把表达式写成非法字段或语法错误，API Server 会在提交阶段直接拒绝。

### 步骤 3：创建引用申领模板的 Pod 并观察无卡调度状态

部署一个模拟推理 Pod，观察 `kube-scheduler` 在缺少 `ResourceSlice` 时的真实反馈：

```bash
cat > dra-pod.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: llm-inference-sim
  namespace: ai-dra-demo
spec:
  resourceClaims:
  - name: inference-gpu
    resourceClaimTemplateName: demo-gpu-half-template
  containers:
  - name: server
    image: nginx:1.27
    resources:
      claims:
      - name: inference-gpu
EOF

kubectl apply -f dra-pod.yaml
sleep 10
kubectl get resourceclaim -n ai-dra-demo
kubectl get pod llm-inference-sim -n ai-dra-demo
kubectl describe pod llm-inference-sim -n ai-dra-demo | tail -n 15
```

!!! note "配置要点"

    - `spec.resourceClaims[].resourceClaimTemplateName`：指示控制面按模板为该 Pod 自动创建独立的 `ResourceClaim` 实例（删除 Pod 后自动回收）。
    - `containers[].resources.claims[].name`：必须与 Pod 级 `spec.resourceClaims[].name` 一致，才能将分配到的设备挂载给对应容器；Pod 内多个容器可引用同一个 `claim` 实现共享。
    - 这里用轻量 `nginx:1.27` 模拟容器镜像，因为 Pod 在调度阶段即会停留在 `Pending`，不会真正拉取重型 LLM 镜像。

```text
# ⏳ 待 GCP v1.38 集群实测回填
pod/llm-inference-sim created
NAME                                    STATE     AGE
llm-inference-sim-inference-gpu-xxxxx   pending   10s
NAME                READY   STATUS    RESTARTS   AGE
llm-inference-sim   0/1     Pending   0          10s
Events:
  Type     Reason            Age   From               Message
  ----     ------            ----  ----               -------
  Warning  FailedScheduling  8s    default-scheduler  0/3 nodes are available: 1 node(s) had taint ..., 2 cannot allocate all claims.
```

!!! info "观察点"
    ① 系统自动从 `ResourceClaimTemplate` 派生出了 `llm-inference-sim-inference-gpu-xxxxx` 的 `ResourceClaim` 且状态为 `pending`；② `kube-scheduler` 在过滤阶段清晰指出 `cannot allocate all claims`——说明调度器已经原生理解 DRA 申领语义，只是当前节点没有任何驱动上报匹配 `demo-gpu.example.com` 的 `ResourceSlice`。

!!! note "真实 GPU 节点接入说明（NVIDIA DRA Driver）"
    如果你在云上或机房拥有真实 NVIDIA GPU 节点（驱动支持 MIG / CUDA），通常通过 Helm 安装 **NVIDIA DRA Driver（`nvidia-dra-driver-gpu`）**，并在集群中核验节点自动上报的 `ResourceSlice`：

    - `kubectl get resourceslices`（查看每张卡的 `attributes` 与分区信息）
    - 将业务 `DeviceClass` 切换为 `gpu.nvidia.com`（由驱动 Chart 自动创建），Pod 即可由调度器真实分配整卡、动态 MIG 分区（Partitionable devices）或共享容量（Consumable capacity）。
    - 升级前务必确认 `kubelet` 配置中已移除历史 `featureGates: { DynamicResourceAllocation: true }`（见教材 §24.2.2）。

**清理**

```bash
kubectl delete namespace ai-dra-demo
kubectl delete deviceclass demo-gpu.example.com
```

---

## Lab 2 面向 AI 推理队列的事件驱动扩缩演练（KEDA）（可选·进阶）

> **目标**：安装 KEDA，搭建一个模拟大模型异步推理请求的 Redis 队列与消费者 Deployment，配置 **`minReplicaCount: 0`（Scale-to-Zero）** 的 `ScaledObject`，验证队列积压触发 `0 → N` 自动扩容及处理完毕后 `N → 0` 自动回收。
> **验证概念**：教材 §24.4——CPU 利用率无法反映 LLM 推理拥塞；KEDA 通过外部事件指标（队列深度 / Prometheus TTFT）驱动底层 HPA 实现弹性扩缩并支持缩容到 0，与 [实验 07](07-autoscaling-and-resources.md) Lab 6（`minReplicaCount: 1` 通用演示）相比，本 Lab 重点强化 AI 场景的“零流量省卡”与“防抖冷却”参数。

### 步骤 1：使用 Helm v4 安装 KEDA

```bash
helm repo add kedacore https://kedacore.github.io/charts
helm repo update kedacore
helm upgrade --install keda kedacore/keda \
  --namespace keda --create-namespace \
  --wait --timeout 180s
kubectl get pods -n keda
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
Release "keda" does not exist. Installing it now.
NAME                                               READY   STATUS    RESTARTS   AGE
keda-admission-webhooks-xxxxxxxxx-xxxxx            1/1     Running   0          40s
keda-operator-xxxxxxxxx-xxxxx                      1/1     Running   0          40s
keda-operator-metrics-apiserver-xxxxxxxxx-xxxxx    1/1     Running   0          40s
```

!!! info "观察点"
    确保 `keda-operator` 与 `keda-operator-metrics-apiserver` 均为 `1/1 Running`；后者负责把外部指标（如 Redis 队列长度、Prometheus 查询结果）注册到 Kubernetes `external.metrics.k8s.io` 聚合 API 供 HPA 拉取。

### 步骤 2：部署模拟推理队列（Redis）与推理 Worker（初始 0 副本）

```bash
kubectl create namespace ai-scaling-demo

cat > inference-sim.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: inference-queue
  namespace: ai-scaling-demo
spec:
  replicas: 1
  selector:
    matchLabels:
      app: inference-queue
  template:
    metadata:
      labels:
        app: inference-queue
    spec:
      containers:
      - name: redis
        image: redis:7
        ports:
        - containerPort: 6379
---
apiVersion: v1
kind: Service
metadata:
  name: inference-queue
  namespace: ai-scaling-demo
spec:
  selector:
    app: inference-queue
  ports:
  - port: 6379
    targetPort: 6379
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: llm-worker-sim
  namespace: ai-scaling-demo
spec:
  replicas: 0
  selector:
    matchLabels:
      app: llm-worker-sim
  template:
    metadata:
      labels:
        app: llm-worker-sim
    spec:
      containers:
      - name: worker
        image: redis:7
        command:
        - sh
        - -c
        - |
          while true; do
            item=$(redis-cli -h inference-queue.ai-scaling-demo.svc -p 6379 --raw rpop llm_requests)
            if [ -n "$item" ]; then
              echo "[$(date +%H:%M:%S)] processed inference request: $item"
              sleep 3
            else
              sleep 1
            fi
          done
EOF

kubectl apply -f inference-sim.yaml
kubectl wait --for=condition=Available deploy/inference-queue -n ai-scaling-demo --timeout=90s
kubectl get deploy,pods -n ai-scaling-demo
```

!!! note "配置要点"

    - `llm-worker-sim` 初始 `replicas: 0`：模拟夜间/空闲期不占用任何推理算力。
    - 复用 `redis:7` 镜像同时充当队列和模拟 Worker（每处理一条请求 `sleep 3` 秒模拟大模型推理耗时），避免额外引入大体积镜像。

```text
# ⏳ 待 GCP v1.38 集群实测回填
NAME                              READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/inference-queue   1/1     1            1           18s
deployment.apps/llm-worker-sim    0/0     0            0           18s

NAME                                   READY   STATUS    RESTARTS   AGE
pod/inference-queue-xxxxxxxxxx-xxxxx   1/1     Running   0          18s
```

!!! info "观察点"
    此时集群中只有 `inference-queue` 在运行，`llm-worker-sim` 副本数为 `0/0`，没有产生任何推理 Pod 开销。

### 步骤 3：配置 `ScaledObject`（Scale-to-Zero 与冷却防抖）

```bash
cat > llm-scaledobject.yaml <<'EOF'
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: llm-worker-scaler
  namespace: ai-scaling-demo
spec:
  scaleTargetRef:
    name: llm-worker-sim
  minReplicaCount: 0
  maxReplicaCount: 4
  pollingInterval: 10
  cooldownPeriod: 30
  triggers:
  - type: redis
    metadata:
      address: inference-queue.ai-scaling-demo.svc:6379
      listName: llm_requests
      listLength: "4"
EOF

kubectl apply -f llm-scaledobject.yaml
kubectl get scaledobject,hpa -n ai-scaling-demo
```

!!! note "配置要点"

    - `minReplicaCount: 0`：开启 **Scale-to-Zero**；在生产大权重模型场景下，通常会把 `cooldownPeriod` 设为 `300`–`600` 秒（本实验为缩短观察时间设为 `30` 秒）。
    - `listLength: "4"`：目标平均每个 Worker 分担 4 条排队请求；当队列里压入 20 条请求时，KEDA 会按上限 `maxReplicaCount: 4` 拉起 4 个副本并行消费。
    - **生产扩展替换提示**：若生产环境部署了 vLLM / Triton + Prometheus，只需将上述 `triggers` 替换为教材 §24.4.2 的 `type: prometheus` 触发器（监听 `vllm:num_requests_waiting` 或 P95 `vllm:time_to_first_token_seconds_bucket`），无需修改其余弹性骨架。

```text
# ⏳ 待 GCP v1.38 集群实测回填
scaledobject.keda.sh/llm-worker-scaler created
NAME                                    SCALETARGETKIND      SCALETARGETNAME   MIN   MAX   TRIGGERS   AUTHENTICATION   READY   ACTIVE   AGE
scaledobject.keda.sh/llm-worker-scaler  apps/v1.Deployment   llm-worker-sim    0     4     redis                       True    False    5s

NAME                                                     REFERENCE                   TARGETS             MINPODS   MAXPODS   REPLICAS   AGE
horizontalpodautoscaler.autoscaling/keda-hpa-llm-work... Deployment/llm-worker-sim   0/4 (avg)           1         4         0          5s
```

!!! info "观察点"
    `ScaledObject` 中 `ACTIVE` 为 `False`、`REPLICAS` 为 `0`。底层自动生成的 HPA 中 `MINPODS` 显示为 `1`（这是 KEDA 设计机制：从 `0 ↔ 1` 由 KEDA Operator 直接接管，`1 ↔ N` 交由原生 HPA 扩缩）。

### 步骤 4：压入模拟推理请求，观察 `0 → N → 0` 全链路

```bash
# 一次性压入 20 条模拟推理请求
kubectl exec -n ai-scaling-demo deploy/inference-queue -- sh -c 'for i in $(seq 1 20); do redis-cli lpush llm_requests "prompt-$i" >/dev/null; done; redis-cli llen llm_requests'

# 等待 KEDA 轮询并触发从 0 到多副本扩容
sleep 25
kubectl get scaledobject,hpa,pods -n ai-scaling-demo

# 查看其中一个 Worker 的消费日志
kubectl logs -n ai-scaling-demo -l app=llm-worker-sim --tail=10

# 等待请求消费完并超过 cooldownPeriod（30s）后观察自动缩容至 0
sleep 60
kubectl get scaledobject,deploy -n ai-scaling-demo
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
20
NAME                                    SCALETARGETKIND      SCALETARGETNAME   MIN   MAX   TRIGGERS   READY   ACTIVE   AGE
scaledobject.keda.sh/llm-worker-scaler  apps/v1.Deployment   llm-worker-sim    0     4     redis      True    True     45s

NAME                                   READY   STATUS    RESTARTS   AGE
pod/inference-queue-xxxxxxxxxx-xxxxx   1/1     Running   0          65s
pod/llm-worker-sim-xxxxxxxxxx-aaa11    1/1     Running   0          15s
pod/llm-worker-sim-xxxxxxxxxx-bbb22    1/1     Running   0          15s
pod/llm-worker-sim-xxxxxxxxxx-ccc33    1/1     Running   0          15s
pod/llm-worker-sim-xxxxxxxxxx-ddd44    1/1     Running   0          15s
...
（队列清空并经过 cooldownPeriod 后）
NAME                                    SCALETARGETKIND      SCALETARGETNAME   MIN   MAX   TRIGGERS   READY   ACTIVE   AGE
scaledobject.keda.sh/llm-worker-scaler  apps/v1.Deployment   llm-worker-sim    0     4     redis      True    False    110s

NAME                              READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/inference-queue   1/1     1            1           130s
deployment.apps/llm-worker-sim    0/0     0            0           130s
```

!!! info "观察点"
    完整验证了 AI 推理弹性闭环：① 队列积压 `20` 条后，`ScaledObject` 切为 `ACTIVE: True`，`llm-worker-sim` 从 `0` 迅速扩至 `4` 副本并行消化请求；② 队列清空并度过 `cooldownPeriod` 后，自动切回 `ACTIVE: False` 并缩容至 `0/0`。

**清理**

```bash
kubectl delete namespace ai-scaling-demo
helm uninstall keda -n keda
kubectl delete namespace keda
```

---

## 本章小结

本选修章通过 2 个无卡可跑的实验，直观掌握了云原生 AI 算力调度与弹性扩展的核心机制：

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 DRA 对象模型与无卡环境模拟演练 | `resource.k8s.io/v1` API 检查；`DeviceClass` + `ResourceClaimTemplate` 声明式申领与无驱动 `Pending` 状态观察 | `DeviceClass`、`ResourceSlice`、`ResourceClaim`、CEL 过滤 | 可选·进阶 |
| Lab 2 面向 AI 推理队列的事件驱动扩缩演练（KEDA） | Redis 队列积压触发 `0 → 4 → 0` Scale-to-Zero 全链路；对照 Prometheus TTFT/队列触发器思路 | `ScaledObject`、`minReplicaCount: 0`、`cooldownPeriod` | 可选·进阶 |

**核心认知**：

1. **DRA 把硬件调度升级为强类型声明契约**：即使没有物理卡，也可以验证 `DeviceClass` 与 CEL 过滤规则；接入真实厂商 DRA 驱动后即可解锁 v1.38 的可分区切卡、共享容量与绑定条件。
2. **KEDA 补齐了原生 HPA 在 AI 推理场景的盲区**：通过队列深度或 Prometheus TTFT 指标驱动，并借助 `0 ↔ 1` 接管机制实现零流量期省卡。
3. **生产闭环需叠加底层算力弹性**：当 KEDA 将副本数拉高但节点 GPU 不足时，必须由 Cluster Autoscaler / Karpenter 协同扩容底层 GPU 节点。

**与主线章节的衔接**：

- 回到基础调度与亲和/污点实验 → [实验 06](06-resource-scheduling.md) 集群资源调度
- 回到 HPA v2 与原地垂直扩缩实验 → [实验 07](07-autoscaling-and-resources.md) 自动扩缩与资源治理
- 回到考证冲刺 → [第 25 章 CKA & CKAD 双证考试指南](../textbook/ch25-cka-ckad-exam-guide.md)
