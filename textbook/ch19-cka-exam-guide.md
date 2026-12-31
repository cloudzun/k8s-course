# 第 19 章 CKA 考试指南（2026/2027 新版大纲）

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.37→v1.38 · 新版 CKA</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">4 学时（技巧精讲 + 限时模拟）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch16-troubleshooting-and-reliability/">第 16 章</a> · <a href="../ch17-helm-and-kustomize/">第 17 章</a> · <a href="../ch18-comprehensive-practical-wordpress/">第 18 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value">全书实验 01–14（重点 01/07/08/09/10/12/13）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">CKA 考核域</span><span class="k8s-meta-value">全部 5 域（及格线 66% · 120 分钟）</span></div>
</div>

> 本章是**考前冲刺作战手册**——全面对齐 **2026/2027 新版 CKA（Certified Kubernetes Administrator）考试大纲（Kubernetes v1.37→v1.38 过渡）**。相比旧版教程，新版考纲显著提升了 **Gateway API（3–5 题高频）**、**Helm 与 Kustomize 实操**、**CRD / Operator 排查**与 **PSI 浏览器官方文档查阅策略**的权重。**CKA 是 100% 实操考试——“会查、手快、切换对集群、验证结果”决定通过率。**

## 学习目标

学完本章，你应该能够：

1. 准确掌握新版 CKA 的考试形式、PSI Secure Browser 环境规则与允许查阅的官方文档白名单
2. 熟练驾驭新版三大高频新增板块：**Gateway API**（含迁移与排障）、**Helm v4 / Kustomize** 与 **CRD / Operator 排查**
3. 按五大域对照考前冲刺速查表，完成 etcd 备份恢复、kubeadm 升级、RBAC、NetworkPolicy、存储与排障全链路覆盖
4. 配置极速答题环境（`kuberc` / shell alias / Vim / tmux / `dry-run` / `jsonpath` / `custom-columns`）
5. 避开 v1.37→v1.38 的高频版本与命令行参数陷阱，执行 4–6 周科学备考冲刺计划

---

## 19.1 新版 CKA 考试概览与环境规则

### 19.1.1 考试核心参数（2026/2027）

| 项目 | 规则说明 |
|:---|:---|
| **考试形式** | **100% 在线实操**（远程监考，在真实 Kubernetes 集群终端执行任务，无选择题） |
| **时长与题量** | **2 小时（120 分钟）**，通常 **15–20 道题**（常见 16–17 题，每题标明权重百分比） |
| **及格线与有效期** | **66%** 通过；证书有效期 **2 年**（报名费包含 1 次免费补考 + 2 次 Killer.sh 模拟） |
| **Kubernetes 版本** | **v1.37**（v1.38 已于 2026 年 12 月 16 日发布，LF 通常在发版后 4–8 周内切换，考前以官方 FAQ 为准） |
| **交付平台** | **PSI Secure Browser**（内嵌 Ubuntu Linux 远程桌面：终端 + 允许白名单的 Firefox 浏览器） |
| **评分机制** | 按集群最终状态与要求文件自动判分——**存在部分得分（Partial Credit）** |

### 19.1.2 PSI 浏览器允许查阅的官方资料（不再是“纯盲考”！）

新版考试环境并非完全断网盲考，PSI 远程桌面内置浏览器允许访问以下**官方白名单域名**（禁止打开外部搜索引擎结果或个人笔记）：

- `https://kubernetes.io/docs`（**支持站内搜索**，可查阅 YAML 示例与命令行参考）
- `https://kubernetes.io/blog`
- `https://helm.sh/docs`（Helm v4 / v3 文档参考）
- `https://gateway-api.sigs.k8s.io`（Gateway API 规范、`HTTPRoute` / `ReferenceGrant` 示例）
- 题面 Quick Reference 框内直接附带的官方链接

!!! tip "查文档纪律：先用本地 `kubectl explain`，复杂 YAML 再翻浏览器"
    浏览器开在远程桌面里，网络渲染略慢于本机。**简单字段（如探针、容忍、volumeClaimTemplates）优先敲 `kubectl explain`**，只需 1 秒；需要完整骨架（如 `NetworkPolicy`、`Gateway` + `HTTPRoute`、`ValidatingAdmissionPolicy`）再打开白名单文档直接复制模板修改！

### 19.1.3 远程桌面与多集群操作铁律

- **多集群上下文切换**：几乎每道题开头都给出类似 `kubectl config use-context k8s-c1-H`，**切错集群 = 整题 0 分**！
- **SSH 节点规则（禁止嵌套 SSH）**：需要上某节点执行 `kubeadm`、`systemctl` 或 `etcdctl` 时，先从 `base` 机 `ssh <node>`，做完务必 **`exit` 退回 `base` 机**，再 SSH 到下一题的节点；**绝对不要在 `base` 机上执行 `reboot`**！
- **快捷键差异**：终端内复制/粘贴是 **`Ctrl+Shift+C` / `Ctrl+Shift+V`**；浏览器内是 `Ctrl+C` / `Ctrl+V`；关闭浏览器标签页用 **`Ctrl+Alt+W`**（避免误触 `Ctrl+W` 触发浏览器拦截）。
- **预装工具**：任务节点通常预装 `kubectl`（带 `k` 别名与补全）、`jq`、`yq`、`curl`、`wget`、`tmux`、`vim`/`nano`。

---

## 19.2 新版三大高频增量考点专项速查 ⭐

2025 年 2 月改版后延续至今的新版 CKA 考纲，在传统运维题之外重点新增并强化了以下三大实操方向：

### 19.2.1 Gateway API 专项（3–5 题高频！）

随着社区 `ingress-nginx` 于 **2026 年 3 月 24 日归档退役**，考场高频出现：**从存量 Ingress 迁移至 Gateway API、创建 `Gateway` + TLS 监听、编写 `HTTPRoute` 路径/Header/权重分流、跨命名空间 `ReferenceGrant` 授权以及排障**。

**考场 30 秒速写模板（`Gateway` + `HTTPRoute` + `ReferenceGrant`）**：

```yaml
# 1. Gateway（运维层：监听端口、hostname、TLS 终止、允许挂载的 Namespace）
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: web-gateway
  namespace: gateway-ns
spec:
  gatewayClassName: envoy                 # 题目会指定，先 kubectl get gatewayclass 确认！
  listeners:
  - name: https
    protocol: HTTPS
    port: 443
    hostname: "app.example.com"
    tls:
      mode: Terminate
      certificateRefs:
      - kind: Secret
        name: app-tls
    allowedRoutes:
      namespaces:
        from: All                         # 或 Selector（按题面要求选 Same / All / Selector）
---
# 2. HTTPRoute（业务层：域名/路径/Header 匹配与权重分流）
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: web-route
  namespace: app-ns
spec:
  parentRefs:
  - name: web-gateway
    namespace: gateway-ns                 # 跨命名空间绑定 Gateway 必须显式写 namespace！
  hostnames:
  - "app.example.com"
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /api
    backendRefs:
    - name: api-v1-svc
      port: 80
      weight: 80
    - name: api-v2-svc
      port: 80
      weight: 20
---
# 3. ReferenceGrant（当 HTTPRoute 引用另一个 Namespace 的 Service/Secret 时必配！）
apiVersion: gateway.networking.k8s.io/v1beta1
kind: ReferenceGrant
metadata:
  name: allow-route-to-secret
  namespace: secret-ns                    # 建在【被引用目标资源】所在的命名空间！
spec:
  from:
  - group: gateway.networking.k8s.io
    kind: Gateway
    namespace: gateway-ns
  to:
  - group: ""
    kind: Secret
```

**Ingress → Gateway API 考场快速对照表**：

| 传统 Ingress 字段 | Gateway API 等价写法 | 考场易错点 |
|:---|:---|:---|
| `spec.ingressClassName` | `Gateway.spec.gatewayClassName` | 先 `kubectl get gatewayclass` 抄准名字 |
| `spec.tls[].hosts / secretName` | `Gateway.spec.listeners[].tls.certificateRefs` | 跨 ns 引用 TLS Secret 需配 `ReferenceGrant` |
| `spec.rules[].host` | `HTTPRoute.spec.hostnames[]` | 若 `Gateway` 设了 `hostname`，二者必须匹配或为子域 |
| `paths[].pathType: Prefix` | `matches[].path.type: PathPrefix` | 注意拼写：`PathPrefix`（不是 `Prefix`） |
| `nginx.ingress.../canary-weight` | `backendRefs[].weight` | 原生字段，无需任何厂商 Annotation |

**Gateway API 排障命令（必看 `Status.Conditions`）**：

```bash
kubectl get gatewayclass,gateway,httproute -A
kubectl describe gateway web-gateway -n gateway-ns
kubectl describe httproute web-route -n app-ns
```

- **`Accepted: False`** → 检查 `parentRefs` 名字/命名空间是否正确、`allowedRoutes.namespaces` 是否放行、`hostname` 是否冲突。
- **`ResolvedRefs: False`** → 检查后端 Service 名/端口是否拼错、跨命名空间引用是否漏建 **`ReferenceGrant`**、TLS Secret 是否存在。
- **`Programmed: False`** → 检查底层 Gateway 控制器 Pod 是否处于 `Running` 并查看控制器日志。

### 19.2.2 Helm v4 与 Kustomize 实操考点

新版考纲明确要求会用 **Helm** 和 **Kustomize** 安装/管理集群应用与插件：

```bash
# Helm 常用高频操作
helm repo add <别名> <URL> && helm repo update
helm search repo <关键词> --versions
helm show values <repo/chart> > values.yaml        # 导出默认 values 查看参数名
helm template <rel> <chart> -f values.yaml         # 安装前预渲染检查
helm upgrade --install <rel> <chart> -n <ns> --create-namespace -f values.yaml
helm list -A
helm rollback <rel> <rev> -n <ns>                  # 升级失败回滚
helm uninstall <rel> -n <ns>

# 注意：Helm v4 新增/变更参数
#   --rollback-on-failure （替代旧版 --atomic）
#   --force-replace       （替代旧版 --force）
#   helm registry login ghcr.io （仅纯域名，不带 https://）

# Kustomize 高频操作（无需额外装 CLI，kubectl 内置 -k）
kubectl kustomize overlays/prod                    # 预览最终 YAML
kubectl apply -k overlays/prod                     # 直接应用 overlay
kubectl delete -k overlays/prod
```

!!! tip "考场常见 Helm 题套路"
    题目往往要求“只渲染模板导出到指定文件，不要实际安装”（用 **`helm template ... --namespace <ns> > /path/out.yaml`**），或者“使用指定版本号安装/升级某个 Chart 并定制 values 参数”（务必核对 `--version` 与 `-n <ns>`）。

### 19.2.3 CRD 与 Operator 排查考点

考场常考“查看集群已装 CRD、提取某个 CRD 的字段文档到指定文件、查找 Operator 管理的自定义资源或排查 Operator 不生效原因”：

```bash
# ① 列出集群所有 CRD 并筛选目标组
kubectl get crd | grep -i <关键词>
kubectl api-resources --api-group=<api-group>

# ② 提取 CRD 字段说明保存到考题指定文件（非常高频！）
kubectl explain <cr-name>.spec.<field> --recursive > /root/cr-spec.txt

# ③ 排查 CR 为什么卡住不生效
kubectl get <cr-plural> -A
kubectl describe <cr-kind> <cr-name> -n <ns>       # 首看 Status / Conditions / Events
kubectl get pods -A | grep -i <operator关键词>      # 找到控制器 Pod
kubectl logs -n <op-ns> <operator-pod> --tail=100  # 读 Reconcile 报错栈
```

---

## 19.3 五大域考前冲刺速查表（对齐全书 1–18 章 & 实验 01–14）

| 考核域（官方权重） | 必背高频考点与核心命令 | 对应教材 / 实验 |
|:---|:---|:---|
| **域 1：集群架构、安装与配置（25%）** | 控制面星型通信、核心端口（`6443`/`2379`/`10250`）；`kubeadm init/join` 与 `kubeadm token create --print-join-command`；**etcd 备份与恢复（必考）**；`kubeadm upgrade plan/apply`（v1.37→v1.38）；`kubeadm certs check-expiration/renew`；HA 控制面与外部/堆叠 etcd；**RBAC**（`create role/clusterrole/rolebinding` + `auth can-i`）；**Helm / Kustomize**；**CRD / Operator**；静态加密 `EncryptionConfiguration` | 第 2–3、11–14、17–18 章；实验 01、09、12、13 |
| **域 2：工作负载与调度（15%）** | Deployment 滚动更新/回滚（`rollout status/undo`）；DaemonSet / StatefulSet / Job / CronJob；**原生 Sidecar（`initContainers[].restartPolicy: Always`）**；探针三件套 + `preStop`；资源 `requests`/`limits` 与 **原地垂直扩缩（v1.38 GA）**；`nodeSelector` / 亲和与反亲和 / 污点容忍；`ConfigMap`/`Secret` 挂载；**HPA**（`kubectl autoscale --cpu=60%`） | 第 4–8 章；实验 02–06 |
| **域 3：服务与网络（20%）** | Service 四类型 + Headless + **`EndpointSlice`**；`kube-proxy`（`iptables`/`IPVS`/`nftables`）；**Gateway API（`GatewayClass`/`Gateway`/`HTTPRoute`/`ReferenceGrant` 3–5 题高频）**；存量 Ingress（`ingressClassName` + `tls`）与迁移；**NetworkPolicy**（严防 AND vs OR 短横线陷阱、Egress 放行 `53/UDP+TCP`）；CoreDNS 跨 ns 解析（`<svc>.<ns>.svc`） | 第 9 章；实验 07 |
| **域 4：存储（10%）** | PV / PVC 静态绑定（容量 / AccessMode / `storageClassName: ""` 匹配）；动态供应 **`StorageClass`**（默认类注解、`volumeBindingMode: WaitForFirstConsumer`、CSI）；`emptyDir` / `hostPath` / NFS 边界与回收策略（`Retain` vs `Delete`） | 第 10 章；实验 08 |
| **域 5：故障排查（30% · 第一重）** | 分层排障三板斧：`describe`（Events）/ `logs --previous` / `get events --sort-by=.lastTimestamp`；控制面故障（`/etc/kubernetes/manifests/*.yaml`、`/var/log/pods/`）；节点 `NotReady`（`systemctl status kubelet containerd`、`journalctl -u kubelet -f`）；`CrashLoopBackOff`（退出码 `137`/`143`/`1`）、`ImagePullBackOff`；Service 后端空、DNS 不通、PVC `Pending`、RBAC `Forbidden`、**Gateway API / Operator 故障** | 第 15–16 章；实验 10 |

!!! abstract "分数权重真相：拿下域 5 + 域 1 = 锁定 55% 基本盘！"
    备考最后两周，时间投入比例应当与官方权重对齐：**故障排查（30%）+ 集群运维与安装配置（25%）+ Gateway API 与网络（20%）= 75%**。把 [实验 10](../manual/10-troubleshooting.md)、[实验 12](../manual/12-cluster-maintenance.md) 与 [实验 07](../manual/07-network-and-service.md) 刷到闭眼敲命令的熟练度，通过考试就稳了大半。

---

## 19.4 极速答题技巧（把 2 小时榨出 3 小时效率）

### 19.4.1 开考前 2 分钟：一次性初始化环境（`alias` + `kuberc` + `vim`）

一进终端，先花 90 秒配好高频环境变量与编辑习惯，后面 16 道题每题都能省下 30–60 秒：

```bash
# ① 核心环境变量与缩写（按需求写入 ~/.bashrc 后 source）
export do="--dry-run=client -o yaml"
export now="--force --grace-period=0"
alias k=kubectl
alias kgp="kubectl get pods -o wide"
alias kgn="kubectl get nodes -o wide"

# ② Vim 缩进神配（写 YAML 零缩进事故！）
cat <<'EOF' >> ~/.vimrc
set tabstop=2
set shiftwidth=2
set expandtab
set autoindent
set nu
EOF
```

**`kuberc`（Kubernetes v1.38 正式转正 GA）**：如果你在本地或支持 v1.38 的集群练习，还可以使用官方标准偏好配置文件 `~/.kube/kuberc` 定义默认参数与别名（例如默认 `kubectl delete` 开启 `--interactive` 防误删、配置常用子命令短别名），替代脆弱的 shell 包装脚本：

```yaml
# ~/.kube/kuberc（v1.38 GA 示例：自定义别名与安全默认参数）
apiVersion: kubectl.config.k8s.io/v1beta1
kind: Preference
aliases:
- name: getn
  command: get
  appendArgs: ["nodes", "-o", "wide"]
defaults:
- command: apply
  options:
  - name: server-side
    default: "false"
```

### 19.4.2 `--dry-run=client -o yaml` 骨架速成（禁止从零手写！）

```bash
k run nginx --image=nginx:1.27 --port=80 $do > pod.yaml
k create deploy web --image=nginx:1.27 --replicas=3 $do > web.yaml
k create job myjob --image=busybox:1.36 $do -- sh -c "echo ok" > job.yaml
k create cronjob mycj --image=busybox:1.36 --schedule="*/5 * * * *" $do -- date > cj.yaml
k create svc clusterip web-svc --tcp=80:80 $do > svc.yaml
k create sa app-sa -n prod $do > sa.yaml
k create role pod-reader --verb=get,list,watch --resource=pods,pods/log -n default $do > role.yaml
k create rolebinding pr-bind --role=pod-reader --serviceaccount=default:app-sa -n default $do > rb.yaml
```

### 19.4.3 `jsonpath`、`custom-columns` 与排序速查

考场几乎必出 1–2 道“提取节点 IP / 按重启次数排序 Pod / 输出指定格式到文件”的题目：

```bash
# ① 提取所有节点 InternalIP（换行输出）
k get nodes -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.status.addresses[?(@.type=="InternalIP")].address}{"\n"}{end}'

# ② 提取所有 Pod 名称与所在节点（custom-columns 更直观不易写错！）
k get pods -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,NODE:.spec.nodeName --no-headers

# ③ 按创建时间 / 重启次数排序事件与 Pod
k get events -A --sort-by='.lastTimestamp'
k get pods -A --sort-by='.status.containerStatuses[0].restartCount'

# ④ 排查 JSON 路径结构（忘了字段名就先看全量 JSON 前几行）
k get node <node名> -o json | jq '.status.addresses'
```

### 19.4.4 `tmux` 分屏与 2 小时时间分配策略

**`tmux` 速查**：`Ctrl+b` 后按 `%` 左右分屏、`"` 上下分屏、方向键切屏——左屏执行排查命令，右屏开 Vim 编辑 YAML，效率翻倍。

```mermaid
flowchart LR
    S["① 开考 0–2 min\n配置 vim / $do / alias\n通览题目难度"] --> P1["② 第一轮 2–70 min\n先做高把握题 & 高权重题\n（每题严格控时 ≤ 7 min）"]
    P1 --> P2["③ 第二轮 70–105 min\n集中攻坚标记的难题\n（kubeadm / 网络排查 / Gateway）"]
    P2 --> CHK["④ 终盘复查 105–120 min\n核对 context、Namespace、输出文件\n确保对象 Ready / 节点正常"]

    style S fill:#F1F5F9,stroke:#475569
    style P1 fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style P2 fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
    style CHK fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
```

!!! warning "考场三大保命纪律"

    1. **先切 `context` 再敲命令**：每题第一行永远是 `kubectl config use-context <题目指定>` + `kubectl get nodes` 验证。
    2. **卡住 5 分钟立刻 Mark 跳过**：不要为一道 4% 的偏题烧掉 20 分钟，后面可能有两道 8% 的送分题。
    3. **留 15 分钟复查结果**：检查题面要求写入 `/root/*.txt` 或 `/opt/*.yaml` 的文件是否非空、拼写准确、无多余提示文字；做完 `apply` 必须 `kubectl get` 确认真正生效。

---

## 19.5 常见版本陷阱与高频扣分项（v1.37→v1.38）

### 19.5.1 命令行与版本语法差异（对照旧教程必改！）

| 旧教程常见写法 | v1.37 / v1.38 正确做法 | 错误后果 / 说明 |
|:---|:---|:---|
| `kubectl exec -it pod bash` | **`kubectl exec -it pod -- bash`** | 缺少 `--` 分隔符导致参数解析告警或报错 |
| `kubectl autoscale deploy web --cpu-percent=60` | **`kubectl autoscale deploy web --cpu=60% --min=1 --max=5`** | `--cpu-percent` 已弃用，新版统一用 `--cpu=<百分比>` |
| `kubectl run web --image=nginx --requests=cpu=100m` | 不支持，需用 `--dry-run=client -o yaml` 后在 YAML 中加 `resources` | 报 `unknown flag: --requests` |
| 找 SA 长期 Token Secret | **`kubectl create token <sa> -n <ns>`** | v1.24+ 默认不再自动生成长期 SA Token Secret |
| `kubectl create pvc ...` | 无此子命令，一律用 YAML 创建 | 报 `unknown command` |
| `kubectl run` 创建 Deployment | `kubectl run` **只创建裸 Pod**；Deployment 用 `kubectl create deployment` | 语义错误导致副本与控制器不符 |
| 假定 SPDY 端口转发 | **v1.38 `kubectl` 流式命令默认且强制使用 WebSockets** | 代理/防火墙需放行 WebSocket Upgrade 头部 |
| 安装 `ingress-nginx` | 社区已于 **2026-03-24 退役**，新建与新题改用 **Gateway API（Envoy Gateway）** | 不再接收安全补丁，不适配新版 K8s |
| `helm upgrade --atomic` / `--force` | Helm v4 改用 **`--rollback-on-failure`** / **`--force-replace`** | 旧参数在 v4 中打印弃用告警 |
| `helm registry login https://ghcr.io/org` | Helm v4 改用 **`helm registry login ghcr.io`** | 传协议头或路径直接报错 |

### 19.5.2 考场 7 大高频无声扣分项

1. **忘记加 `-n <namespace>`**：对象静默建在了 `default` 而非题目指定的命名空间。
2. **`selector` 与 Pod 标签拼写不一致**：Service 的 `EndpointSlice` 为空（`ENDPOINTS: <none>`），导致流量全挂。
3. **RBAC `apiGroups` 填错**：核心组资源（Pod、Service、ConfigMap、Secret、PVC）的 `apiGroups` 是 **`[""]`**（空字符串），不是 `["core"]` 或 `["v1"]`；Deployment 是 `["apps"]`。
4. **NetworkPolicy 短横线 `-` 写错**：同一个 `-` 下同时写 `namespaceSelector` 与 `podSelector` 是 **AND**，拆成两个 `-` 变成 **OR**；启用 `Egress` 时漏放行 `53/UDP` + `53/TCP` 导致 DNS 瘫痪。
5. **PV/PVC `storageClassName` 陷阱**：集群存在默认 StorageClass 时，若题目要求“静态绑定指定 PV”，必须在 PVC 中匹配 PV 的 `storageClassName`（无 SC 时显式写 **`storageClassName: ""`**）。
6. **镜像名与 Tag 抄错**：题目要求 `nginx:1.27` 就不要写成 `nginx` 或 `nginx:latest`（Tag 直接影响拉取策略与判分）。
7. **etcd 恢复后忘记等静态 Pod 重启或写错 `data-dir`**：务必确认恢复时修改了 `etcd.yaml` 中的 `--data-dir` 或已完整替换 `/var/lib/etcd` 且权限正确，最后用 `kubectl get nodes,pods -A` 实测恢复成功。

---

## 19.6 考场高频排障与 YAML 速写卡

### 19.6.1 域 5（30%）高频故障“症状 → 第一条命令 → 根因”速查

| 症状 / 报错 | 第一条定位命令 | 高频根因与修复要点 |
|:---|:---|:---|
| **节点 `NotReady`** | `ssh <node>` 后 `systemctl status kubelet containerd` | `kubelet` 服务停止、证书过期、`containerd` `SystemdCgroup` 不匹配或 CNI Pod 挂掉（看 `journalctl -u kubelet -n 50`） |
| **控制面失联（Connection refused `6443`）** | `crictl ps -a` / 查 `/etc/kubernetes/manifests/*.yaml` | 静态 Pod YAML 参数拼错（如 `--etcd-servers`、证书路径错）、`/var/log/pods/` 查报错日志后修正（kubelet 自动重建） |
| **`CrashLoopBackOff`** | `kubectl logs <pod> --previous` | 启动命令错、配置/Secret 缺失、退出码 `137`（OOMKilled → 调大内存 `limits`）、`143`（SIGTERM） |
| **`ImagePullBackOff`** | `kubectl describe pod <pod>` | 镜像名/Tag 拼错、私有仓库缺 `imagePullSecrets` 或仓库不可达 |
| **`Pending`（无事件或 FailedScheduling）** | `kubectl describe pod <pod>` | 节点资源不足、缺 `toleration`、`nodeSelector`/亲和性不匹配、`Pod` 绑定的 PVC 仍为 `Pending` |
| **Service 流量不通** | `kubectl get endpointslice -l kubernetes.io/service-name=<svc>` | 后端为空 → 90% 是 `selector` 标签拼错或 `readinessProbe` 失败；后端正常 → 查 `targetPort` 与 `NetworkPolicy` |
| **DNS 解析超时** | 临时 Pod 内 `nslookup <svc>.<ns>.svc` | `coredns` Pod 异常、跨命名空间只写了短服务名，或 `Egress` NetworkPolicy 漏放行 `53/UDP+TCP` |
| **`HTTPRoute` 404/不生效** | `kubectl describe httproute <name> -n <ns>` | `Accepted: False`（`parentRefs`/`hostname`/`allowedRoutes` 错）或 `ResolvedRefs: False`（缺 `ReferenceGrant` / Service 拼错） |
| **PVC 长期 `Pending`** | `kubectl describe pvc <name> -n <ns>` | 容量/AccessMode/`storageClassName` 与 PV 不匹配，或 StorageClass 为 `WaitForFirstConsumer`（正常，需绑定 Pod 后才会变 `Bound`） |
| **`Forbidden`（RBAC 403）** | `kubectl auth can-i <verb> <res> --as=... -n <ns>` | Role/ClusterRole 漏 `verb` 或 `apiGroups` 错写（核心组须为 `""`）、Binding 命名空间错 |

### 19.6.2 考场三大高频 YAML 速写骨架

**骨架 A：静态绑定 PV + PVC（注意 `storageClassName: ""`！）**

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: pv-log
spec:
  capacity:
    storage: 2Gi
  accessModes: ["ReadWriteOnce"]
  storageClassName: ""
  hostPath:
    path: /mnt/data
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: pvc-log
  namespace: default
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: ""                    # 存在默认 SC 时必须显式写 "" 才能静态绑定无 SC 的 PV！
  resources:
    requests:
      storage: 2Gi
```

**骨架 B：原生 Sidecar 容器（`initContainers[].restartPolicy: Always`，v1.33+ GA）**

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: app-with-sidecar
spec:
  initContainers:
  - name: log-sidecar
    image: busybox:1.36
    restartPolicy: Always                 # 声明为原生 Sidecar：随主容器常驻运行、共享卷
    command: ["sh", "-c", "tail -F /var/log/app.log"]
    volumeMounts:
    - name: logs
      mountPath: /var/log
  containers:
  - name: app
    image: nginx:1.27
    volumeMounts:
    - name: logs
      mountPath: /var/log
  volumes:
  - name: logs
    emptyDir: {}
```

**骨架 C：NetworkPolicy 精准隔离（AND vs OR + DNS 出口放行）**

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: api-netpol
  namespace: prod
spec:
  podSelector:
    matchLabels:
      app: api
  policyTypes: ["Ingress", "Egress"]
  ingress:
  - from:
    - namespaceSelector:                  # 同一个 "-" 下同时写 ns + pod = AND！
        matchLabels:
          kubernetes.io/metadata.name: frontend
      podSelector:
        matchLabels:
          role: web
    ports:
    - protocol: TCP
      port: 8080
  egress:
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
```

---

## 19.7 4–6 周备考冲刺路线图与考前自检

```mermaid
flowchart TB
    W1["阶段一（第 1–2 周）：夯实体系\n通读教材第 1–18 章\n亲手完成实验 01–14（全流程）\n产出：个人高频命令与 YAML 速查笔记"]
    W2["阶段二（第 3–4 周）：按五大域限时刷练\n域 5（30%）→ 实验 10 反复限时排障\n域 1（25%）→ 实验 12 etcd 恢复 + kubeadm 升级\n域 3（20%）→ 实验 07 Gateway API + NetworkPolicy\n域 2 & 4 → 实验 02–05 & 08\n补充 → 实验 13 Helm/Kustomize + CRD 排查"]
    W3["阶段三（第 5–6 周）：全真模拟冲刺\n完成官方赠送的 2 次 Killer.sh 模拟（比真题更难）\n严格按 2 小时倒计时训练时间分配与跳题纪律\n考前 1 天：只过 §19.2 增量考点 + §19.5 陷阱清单"]

    W1 --> W2 --> W3

    style W1 fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style W2 fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
    style W3 fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

**考前终极自检清单（全打勾即可报名上考场）**：

- [ ] 不看笔记，8 分钟内独立完成一次 **etcd 快照备份与恢复**（含证书路径与重启验证）
- [ ] 不看笔记，10 分钟内完成 **`kubeadm` 控制面与 Worker 节点升级（v1.37→v1.38）** 完整流程
- [ ] 5 分钟内用 `Gateway` + `HTTPRoute` + `ReferenceGrant` 配通域名路径路由与权重分流，并会看 `Status.Conditions` 排障
- [ ] 3 分钟内写出精准的 **NetworkPolicy**（区分 AND/OR，Egress 放行 DNS）
- [ ] 熟练使用 `helm template` / `helm upgrade --install` / `kubectl apply -k` 与 `kubectl explain` 排查 CRD
- [ ] 限时 45 分钟独立通关 [实验 10 “故障排查”](../manual/10-troubleshooting.md) 全部故障场景
- [ ] 不看手册独立完成 [实验 11 “WordPress 综合演练”](../manual/11-wordpress-app.md) 全部必做 Lab
- [ ] 在 Killer.sh 模拟考中稳定达成 65%+（通常相当于真题 80%+ 水平）

**考前 24 小时准备清单**：

- [ ] 提前用官方链接完成 **PSI Secure Browser 系统兼容性检测**（摄像头、麦克风、网络带宽、关闭 VPN 与副屏）
- [ ] 准备有效实体身份证件（护照或含英文拼音的证件，姓名需与 Linux Foundation 报名账号完全一致）
- [ ] 清理桌面与周围环境（水杯需透明无标签，桌面无纸笔、手机与智能手表），提前 30 分钟登入候考室完成身份核验

---

## 本章小结

- **新版考试形式**：2 小时 15–20 道实操题（66% 及格），**PSI Secure Browser** 允许查阅 `kubernetes.io/docs`、`kubernetes.io/blog`、`helm.sh/docs` 与 `gateway-api.sigs.k8s.io`，严守多集群 `context` 切换与非嵌套 SSH 规则
- **三大高频新增板块**：**Gateway API**（`GatewayClass`/`Gateway`/`HTTPRoute`/`ReferenceGrant` 3–5 题）、**Helm v4 / Kustomize**、**CRD / Operator 排查**
- **五大域重心**：域 5 故障排查（30%）+ 域 1 架构配置（25%）+ 域 3 服务网络（20%）占总分 75%
- **效率武器**：开考 2 分钟配好 `alias` / `$do` / `vim`（及熟悉 v1.38 GA 的 `kuberc`），善用 `--dry-run=client -o yaml`、`custom-columns`、`tmux` 与“卡 5 分钟跳过”时间纪律
- **版本避坑**：牢记 `kubectl exec --`、`autoscale --cpu=60%`、`create token`、`apiGroups: [""]`、`storageClassName: ""`、WebSockets 流式通信与 Helm v4 参数重命名

> **结语**：本书的每一章与每一个实验，最终都指向同一个核心工程能力——**给你一个真实的生产 Kubernetes 集群，你能把它搭起来、把应用稳稳跑上去、把故障迅速查出来**。CKA 证书只是这个能力的注脚。祝你备考顺利，一次通关！

## 思考题（自测）

1. 在 PSI 远程桌面中，每道题开始前最先要做的两个动作是什么？允许打开哪些官方文档域名？

    ??? success "查看参考答案"
        最先要做的两个动作：① 若题目指定节点，从 `base` 机 SSH 到目标节点（切记结束时 `exit` 回 `base`，禁止嵌套 SSH）；② 立即执行题面给出的 `kubectl config use-context <目标集群>` 并 `kubectl get nodes` 确认切对集群（§19.1.3）。新版 CKA 浏览器允许查阅四个官方白名单域名：**`kubernetes.io/docs`**（含站内搜索）、**`kubernetes.io/blog`**、**`helm.sh/docs`**、**`gateway-api.sigs.k8s.io`** 以及题面 Quick Reference 框内链接（§19.1.2）。

2. `HTTPRoute` 创建完成后一直不生效，用 `kubectl describe httproute` 排查时，`Accepted: False` 和 `ResolvedRefs: False` 分别指向哪类问题？

    ??? success "查看参考答案"
        **`Accepted: False`** 表示路由未能成功挂载到网关，常见原因是 `parentRefs` 中的 Gateway 名称或命名空间写错、Gateway 的 `allowedRoutes.namespaces` 未放行当前命名空间，或 `hostnames` 与监听规则冲突。**`ResolvedRefs: False`** 表示后端引用解析失败，常见原因是 `backendRefs` 中的 Service 名字或端口拼错，或跨命名空间引用 Service / TLS Secret 时**漏建了目标命名空间的 `ReferenceGrant`**（§19.2.1）。

3. 一道 RBAC 题要求“让 `default` 命名空间的 ServiceAccount `log-sa` 只能读取本命名空间的 Pod 和 Pod 日志”，写出完整命令序列（含验证）。

    ??? success "查看参考答案"

        ```bash
        kubectl create sa log-sa -n default
        kubectl create role pod-log-reader -n default \
          --verb=get,list,watch --resource=pods,pods/log
        kubectl create rolebinding pod-log-rb -n default \
          --role=pod-log-reader --serviceaccount=default:log-sa
        # 验证（应分别返回 yes 和 no）
        kubectl auth can-i get pods/log --as=system:serviceaccount:default:log-sa -n default
        kubectl auth can-i delete pods --as=system:serviceaccount:default:log-sa -n default
        ```

        核心要点：`pods/log` 是子资源名，绑定 SA 时必须用 `--serviceaccount=<ns>:<sa>`（§19.3、§19.5.2）。

4. 背写出 **etcd 备份与恢复**的完整核心步骤与关键参数。

    ??? success "查看参考答案"
        **备份**：

        ```bash
        ETCDCTL_API=3 etcdctl \
          --endpoints=https://127.0.0.1:2379 \
          --cacert=/etc/kubernetes/pki/etcd/ca.crt \
          --cert=/etc/kubernetes/pki/etcd/server.crt \
          --key=/etc/kubernetes/pki/etcd/server.key \
          snapshot save /backup/etcd-snapshot.db
        ```

        **恢复**：① 临时移走 `/etc/kubernetes/manifests/kube-apiserver.yaml`（及 `etcd.yaml`）停止静态 Pod；② 执行 `ETCDCTL_API=3 etcdctl snapshot restore /backup/etcd-snapshot.db --data-dir=/var/lib/etcd-restore`；③ 更新 `etcd.yaml` 的 `volumes.hostPath.path` 指向新目录（或备份旧 `/var/lib/etcd` 后替换）；④ 放回 manifest 等待 kubelet 重建；⑤ 用 `kubectl get nodes,pods -A` 验证恢复成功（配套 [实验 12](../manual/12-cluster-maintenance.md)）。

5. 2 小时 17 道题，你在第 6 题（权重 4%）已经卡了 12 分钟还没查出来，应该怎么办？

    ??? success "查看参考答案"
        **立即 Mark 标记并果断跳过**！平均每题预算仅约 7 分钟，为一道 4% 的题继续恋战会挤占后面高权重题（例如 8%–10% 的故障排查与 etcd 题）的时间，极易导致整体崩盘（§19.4.4）。正确做法是先保住已做的部分配置（Partial Credit），把所有高把握题稳稳拿完后，利用剩余时间再回来攻坚。

6. 列出 6 个 **Kubernetes v1.37/v1.38（含 Helm v4）与旧版教程**的关键语法/生态差异。

    ??? success "查看参考答案"
        ① `kubectl exec -it pod -- bash` 必须使用 `--` 分隔命令；② `kubectl autoscale --cpu=60%` 替代已弃用的 `--cpu-percent`；③ `kubectl run` 不再支持 `--requests/--limits` 且只创建裸 Pod；④ `kubectl create token <sa>` 取代查询长期 SA Token Secret；⑤ `kubectl` 流式命令在 v1.38 默认且强制使用 **WebSockets**，`kuberc` 正式 GA；⑥ 社区 `ingress-nginx` 已于 2026-03 归档退役，转向 **Gateway API**；Helm v4 将 `--atomic`/`--force` 重命名为 `--rollback-on-failure`/`--force-replace`，且 `helm registry login` 仅接受纯域名（§19.5.1）。

!!! tip "下一步：从认证走向生产"
    完成 CKA 后，若想向应用开发或安全方向继续进阶：**CKAD** 侧重应用构建与多容器/Helm 交付（你已覆盖约 80% 内容）；**CKS** 侧重供应链安全、OPA/CEL 准入、Falco 运行时防护与网络零信任（衔接第 12–13 章）。愿这份指南助你顺利拿下认证、稳健驾驭生产集群！
