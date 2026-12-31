# 实验 19 生产可观测性（可选·进阶）

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch19-observability-monitoring-logging-events/">第 19 章 可观测性：监控、日志、追踪与事件</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · Helm v4.3.x</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">3 个 Lab（3 可选·进阶）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">CKA 考核域</span><span class="k8s-meta-value">域 5 故障排查（30%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`containerd 2.4`）；已掌握 [实验 21](21-helm-and-kustomize.md) Helm v4 基本操作
- **自包含说明**：本实验全部 YAML 清单已内嵌，无需克隆外部仓库
- **定位说明**：本实验整体为“可选·进阶”——需安装额外组件（Prometheus / Grafana / Filebeat），资源占用较大，进阶学员选做；核心可观测性三支柱基础已在 [实验 07](07-autoscaling-and-resources.md)（metrics-server）与 [实验 20](20-troubleshooting.md)（排障三板斧）中完成验证，本章补齐**生产级监控与日志收集**

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例，实际 Pod 哈希、抓取目标数量与版本号会因环境不同而异，请重点关注输出**结构与组件角色**。Lab 3 的 `containerd 2.4.3` 日志路径与 CRI 格式已于 2026-12 在 3 节点 Kubernetes v1.38.0 集群实测验证并回填真实回显。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 安装 Prometheus + Grafana（可选·进阶） | `kube-prometheus-stack`（Helm）一键装；指标抓取验证 | 可选·进阶 |
| Lab 2 ServiceMonitor 与 PromQL（可选·进阶） | 自定义指标采集声明；`rate()` 典型查询 | 可选·进阶 |
| Lab 3 日志收集（DaemonSet 模式）（可选·进阶） | Filebeat 每节点采集；containerd 日志路径与收集模式 | 可选·进阶 |

---

## Lab 1 安装 Prometheus + Grafana（可选·进阶）

> **目标**：用 Helm 安装 `kube-prometheus-stack`（Prometheus + Grafana + Alertmanager 一体），验证集群指标被采集。
> **验证概念**：教材 §19.2.2 的 Prometheus 体系落地——**主动抓取**（scrape）各指标源；Grafana 提供可视化大盘；Helm（[实验 21](21-helm-and-kustomize.md)）是标准安装方式。

安装（版本以官方 release 为准；Helm v4.3.x 与 v3 均兼容）：

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update
helm upgrade --install kube-prometheus-stack prometheus-community/kube-prometheus-stack \
  --namespace monitoring --create-namespace \
  --set prometheus.prometheusSpec.replicas=1 \
  --set alertmanager.alertmanagerSpec.replicas=1 \
  --set grafana.replicas=1
kubectl get pods -n monitoring
```

!!! warning "生产避坑（国内网络实测经验）"
    - `helm repo add` 拉 `index.yaml` 可能长时间卡住（索引文件较大）——可改从 GitHub Releases 直接下载 chart 包安装，再执行 `helm upgrade --install kube-prometheus-stack ./kps.tgz --namespace monitoring --create-namespace ...`
    - `kube-state-metrics` 镜像位于 `registry.k8s.io`（国内可能拉取缓慢）：按 [实验 03](03-cluster-installation.md) 镜像加速/预拉方案处理，或实验环境临时禁用：`--set kubeStateMetrics.enabled=false`
    - `kubeEtcd` 监控默认开启，但默认 kubeadm 集群的 etcd metrics 仅监听 `127.0.0.1`：可加 `--set kubeEtcd.enabled=false`（否则 ServiceMonitor 可能空抓取）
    - 若旧版 chart 报 `spec.maximumStartupDurationSeconds: 0 应 >= 60`：加 `--set prometheus.prometheusSpec.maximumStartupDurationSeconds=600`
    - 验证抓取健康度：`kubectl -n monitoring exec prometheus-kube-prometheus-stack-prometheus-0 -- wget -q -T 5 -O - "http://localhost:9090/api/v1/query?query=count(up)"`（3 节点正常环境约返回 `25` 左右）

```text
# 以下为参考输出示例
NAME                                                     READY   STATUS    RESTARTS   AGE
alertmanager-kube-prometheus-stack-alertmanager-0        2/2     Running   0          2m
kube-prometheus-stack-grafana-5f7d9c77d9-xxxxx           3/3     Running   0          2m
kube-prometheus-stack-kube-state-metrics-xxx             1/1     Running   0          2m
kube-prometheus-stack-prometheus-node-exporter-xxxxx     1/1     Running   0          2m
prometheus-kube-prometheus-stack-prometheus-0            2/2     Running   0          2m
```

!!! info "观察点"
    对照教材 §19.2.2 架构：`prometheus-0`（时序库 + PromQL）、`grafana`（可视化大盘）、`alertmanager`（告警路由）、`node-exporter`（每节点一个，DaemonSet——[实验 05](05-workload-controllers.md) Lab 7）——**一套 Helm Chart 装齐整个监控体系**。

访问 Grafana：

```bash
kubectl -n monitoring get svc | grep grafana
kubectl -n monitoring port-forward svc/kube-prometheus-stack-grafana 3000:80 &
# 浏览器打开 http://localhost:3000（默认账号 admin / prom-operator，生产环境务必修改）
```

!!! info "观察点"
    Grafana 默认内置 Kubernetes 集群大盘（节点 CPU/内存/网络）——**数据来自 Prometheus 对 kubelet、`node-exporter` 等指标源的周期抓取**。`port-forward` 是临时访问集群内服务的最简方式（详见 [实验 09](09-service-and-dns.md) 与教材第 9 章）。

**清理**

```bash
# 做 Lab 2/3 前不要清理；全部完成后统一卸载
helm uninstall kube-prometheus-stack -n monitoring
kubectl delete ns monitoring
```

---

## Lab 2 ServiceMonitor 与 PromQL（可选·进阶）

> **目标**：让 Prometheus Operator 通过声明式 CR 发现目标应用指标，并用 PromQL 查询。
> **验证概念**：教材 §19.2.3——Prometheus Operator 用 **ServiceMonitor** 声明“抓哪些服务的 `/metrics`”；PromQL 的 `rate()` 用于处理单调递增的计数器指标。

部署带命名端口的应用（注意 ServiceMonitor 按**端口名**匹配）：

```bash
cat > demo-app.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: demo-app
  labels:
    app: demo-app
spec:
  replicas: 2
  selector:
    matchLabels:
      app: demo-app
  template:
    metadata:
      labels:
        app: demo-app
    spec:
      containers:
      - name: nginx
        image: nginx:1.27
        ports:
        - name: http
          containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: demo-app
  labels:
    app: demo-app
spec:
  selector:
    app: demo-app
  ports:
  - name: http
    port: 80
    targetPort: 80
EOF
kubectl apply -f demo-app.yaml
```

创建 ServiceMonitor（声明抓取 `demo-app`）：

```bash
cat > demo-servicemonitor.yaml <<'EOF'
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: demo-app
  labels:
    release: kube-prometheus-stack   # 匹配 kube-prometheus-stack 默认的 serviceMonitorSelector
spec:
  selector:
    matchLabels:
      app: demo-app                  # 选中目标 Service
  endpoints:
  - port: http                       # Service 端口名（必须与 Service 的 ports[].name 一致）
    path: /metrics                   # 演示声明方式；实际应用需在 /metrics 暴露 Prometheus 格式指标
EOF
kubectl apply -f demo-servicemonitor.yaml
kubectl get servicemonitor -n default
```

!!! note "配置要点"
    `ServiceMonitor` 三要素（教材 §19.2.3）：

    - `metadata.labels.release: kube-prometheus-stack`：匹配 Operator 的 `serviceMonitorSelector`，否则 Prometheus 不会加载该监控规则
    - `selector.matchLabels`：选中目标 Service（不是直接选 Pod）
    - `endpoints[].port: http` 与 `path: /metrics`：指定指标端口名与路径——**Prometheus Operator 自动将其翻译为抓取配置**（若使用普通 `nginx:1.27` 镜像，`/metrics` 会返回 404，真实业务需接入 Exporter 或应用内嵌指标端点）

PromQL 查询（Prometheus UI）：

```bash
kubectl -n monitoring port-forward svc/kube-prometheus-stack-prometheus 9090:9090 &
# 浏览器打开 http://localhost:9090，在查询框输入：
#   1. rate(node_cpu_seconds_total{mode="idle"}[5m])          → 节点 CPU idle 速率
#   2. sum(rate(node_cpu_seconds_total[5m])) by (instance)    → 各节点 CPU 时间速率聚合
```

!!! info "观察点"
    `rate(x[5m])` 是**计数器指标**（只增不减，如 `node_cpu_seconds_total`）的标准处理——换算成“每秒增量”；`by (instance)` 按节点维度聚合。掌握这两条，就掌握了 PromQL 的核心分析套路。

**清理**

```bash
kubectl delete servicemonitor demo-app
kubectl delete -f demo-app.yaml
```

---

## Lab 3 日志收集（DaemonSet 模式）（可选·进阶）

> **目标**：用 Filebeat DaemonSet 演示“每节点一个采集器”的日志收集模式。
> **验证概念**：教材 §19.3.3 模式一（DaemonSet 节点级收集）——**每个节点运行一个日志采集 Pod，读取该节点所有容器日志**（`/var/log/containers/` 与 `/var/log/pods/`），发送到集中后端；业务应用零改造。

!!! warning "生产避坑（containerd 2.x 日志路径，已实测验证）"
    Kubernetes v1.38.0 + `containerd 2.4.3` 环境中，容器日志文件位于 **`/var/log/pods/<ns>_<pod>_<uid>/<container>/0.log`**（并软链到 `/var/log/containers/`），每行采用 CRI 标准格式 `<时间戳> <stdout|stderr> <F|P> <日志内容>`，**不再使用旧版 Docker 的 `/var/lib/docker/containers`**！以下清单已适配挂载 `/var/log/pods` 与 `/var/log/containers`。此外若节点为控制面存在 `NoSchedule` 污点，需添加容忍度才能在 `node1` 上调度。

部署 Filebeat DaemonSet（简化版：输出到 stdout 验证采集）：

```bash
cat > filebeat-ds.yaml <<'EOF'
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: filebeat
  namespace: kube-system
spec:
  selector:
    matchLabels:
      app: filebeat
  template:
    metadata:
      labels:
        app: filebeat
    spec:
      tolerations:
      - key: node-role.kubernetes.io/control-plane
        operator: Exists
        effect: NoSchedule
      containers:
      - name: filebeat
        image: docker.elastic.co/beats/filebeat:8.13.0
        args: ["-e", "-E", "output.console.pretty=false"]
        volumeMounts:
        - name: varlogcontainers
          mountPath: /var/log/containers
          readOnly: true
        - name: varlogpods
          mountPath: /var/log/pods
          readOnly: true
      volumes:
      - name: varlogcontainers
        hostPath:
          path: /var/log/containers
      - name: varlogpods
        hostPath:
          path: /var/log/pods
EOF
kubectl apply -f filebeat-ds.yaml
kubectl get pods -n kube-system -o wide | grep filebeat
kubectl logs -n kube-system ds/filebeat --tail=5

# 也可直接在节点上确认 containerd 2.x 的日志软链与 CRI 格式：
ls -la /var/log/containers/ | head -n 4
head -n 2 /var/log/containers/coredns-*.log
```

```text
# 节点 /var/log/containers 软链与 CRI 日志格式实测回显（v1.38.0 + containerd 2.4.3）：
lrwxrwxrwx 1 root root 98 Dec 28 05:58 calico-node-2j7nn_kube-system_calico-node-b0d1f...log -> /var/log/pods/kube-system_calico-node-2j7nn_b87a825d-.../calico-node/0.log
2026-12-28T05:48:54.373885733Z stdout F maxprocs: Leaving GOMAXPROCS=2: CPU quota undefined
2026-12-28T05:48:54.425874517Z stdout F [INFO] plugin/ready: Plugins not ready: "kubernetes"
```

!!! info "观察点"
    **每节点恰好一个 Filebeat Pod**（DaemonSet 按节点分布，[实验 05](05-workload-controllers.md) Lab 7），通过 `hostPath` 只读挂载 `/var/log/containers` 与真实目标目录 `/var/log/pods`（缺一不可，否则软链悬空）。**生产环境将 output 指向 Loki / Elasticsearch / OpenTelemetry Collector 即可完成集中日志汇聚**。

**清理**

```bash
kubectl delete -f filebeat-ds.yaml
```

> 若已完成本章全部实验，记得同时执行 Lab 1 的卸载命令清理 `monitoring` 命名空间。

---

## 本章小结

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 安装 Prometheus + Grafana | `kube-prometheus-stack` 一键装；抓取模型；Grafana 大盘 | `helm upgrade --install`、`node-exporter` DaemonSet | 可选·进阶 |
| Lab 2 ServiceMonitor 与 PromQL | 声明式抓取配置；`rate()` 查询 | `ServiceMonitor`、`rate(x[5m])`、`by (instance)` | 可选·进阶 |
| Lab 3 日志收集（DaemonSet 模式） | 每节点采集器模式；containerd 日志路径 | DaemonSet + `hostPath`、`/var/log/pods` | 可选·进阶 |

**核心认知**：

1. **生产监控 = 采集 + 存储 + 告警 + 展示**：`kube-prometheus-stack` 一个 Chart 齐备
2. **ServiceMonitor 是声明式抓取**：应用暴露 `/metrics` 并匹配端口名与标签，Operator 自动接入抓取
3. **PromQL 核心套路**：计数器用 `rate()`、按维度 `by ()` 聚合
4. **日志收集默认 DaemonSet 模式**：每节点一个采集器，读 `/var/log/pods` 与 `/var/log/containers`，应用零改造（现代环境也可配合 OpenTelemetry Collector 统一采集指标/日志/链路）

**与相关实验/教材的衔接**：

- [实验 07 自动扩缩与资源治理](07-autoscaling-and-resources.md)：轻量级 `metrics-server` 与 HPA 核心指标链路
- [实验 20 故障排查与可靠性演练](20-troubleshooting.md)：可观测性三支柱中的事件（Events）与现场排障三板斧
- [实验 21 Helm v4 与 Kustomize](21-helm-and-kustomize.md)：复杂云原生组件栈的 Helm 交付与升级管理
