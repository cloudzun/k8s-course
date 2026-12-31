# 第 25 章 CKA & CKAD 双证考试指南（2026/2027 新版大纲）

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.37→v1.38 · 新版 CKA &amp; CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">6 学时（双证精讲 + 限时模拟）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch20-troubleshooting-and-reliability/">第 20 章</a> · <a href="../ch21-helm-and-kustomize/">第 21 章</a> · <a href="../ch22-crd-operator-and-gitops/">第 22 章</a> · <a href="../ch23-comprehensive-practical-wordpress/">第 23 章</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value">全书实验 01–23（CKA 重点 03/09/10/11/12/13/14/18/20/21 · CKAD 重点 01/04/05/08/09/10/18/20/21/22）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 全部 5 域 / CKAD 全部 5 域（均 66% 及格 · 120 分钟）</span></div>
</div>

> 本章是**双证考前冲刺作战手册**——全面对齐 **2026/2027 新版 CKA（Certified Kubernetes Administrator）与 CKAD（Certified Kubernetes Application Developer）官方考试大纲（Kubernetes v1.37→v1.38 过渡）**。在完整保留新版 CKA 五大域、**Gateway API（3–5 题高频）**、**Helm v4 / Kustomize** 与 **CRD / Operator 排查**核心速查内容的基础上，新增独立的 **CKAD 专项大节（§25.7）**，覆盖最新五大能力域、24 项官方考点映射与 8 张高频实操速写卡。**两门考试均为 100% 实操——“会查、手快、切换对集群、验证结果”决定通过率。**

## 学习目标

学完本章，你应该能够：

1. 准确掌握新版 CKA 与 CKAD 的考试形式、PSI Secure Browser 环境规则与允许查阅的官方文档白名单
2. 熟练驾驭新版 CKA 三大高频新增板块：**Gateway API**（含迁移与排障）、**Helm v4 / Kustomize** 与 **CRD / Operator 排查**
3. 按 CKA 五大域对照考前冲刺速查表，完成 etcd 备份恢复、kubeadm 升级、RBAC、NetworkPolicy、存储与排障全链路覆盖
4. 配置极速答题环境（`kuberc` / shell alias / Vim / tmux / `dry-run` / `jsonpath` / `custom-columns`）
5. 避开 v1.37→v1.38 的高频版本与命令行参数陷阱，执行 4–6 周科学双证备考冲刺计划
6. 对照 **CKAD（v1.37）五大能力域与 24 项考点映射**，厘清 CKA vs CKAD 差异，熟练运用镜像构建导出、Job/CronJob、多容器模式、原生蓝绿/金丝雀、API 弃用排查、CRD 查询、`SecurityContext`/`Capabilities` 与 `kubectl create ingress` 速写卡

---

## 25.1 新版 CKA 考试概览与环境规则

### 25.1.1 考试核心参数（2026/2027）

| 项目 | 规则说明 |
|:---|:---|
| **考试形式** | **100% 在线实操**（远程监考，在真实 Kubernetes 集群终端执行任务，无选择题） |
| **时长与题量** | **2 小时（120 分钟）**，通常 **15–20 道题**（常见 16–17 题，每题标明权重百分比） |
| **及格线与有效期** | **66%** 通过；证书有效期 **2 年**（报名费包含 1 次免费补考 + 2 次 Killer.sh 模拟） |
| **Kubernetes 版本** | **v1.37**（v1.38 已于 2026 年 12 月 16 日发布，LF 通常在发版后 4–8 周内切换，考前以官方 FAQ 为准） |
| **交付平台** | **PSI Secure Browser**（内嵌 Ubuntu Linux 远程桌面：终端 + 允许白名单的 Firefox 浏览器） |
| **评分机制** | 按集群最终状态与要求文件自动判分——**存在部分得分（Partial Credit）** |

### 25.1.2 PSI 浏览器允许查阅的官方资料（不再是“纯盲考”！）

新版考试环境并非完全断网盲考，PSI 远程桌面内置浏览器允许访问以下**官方白名单域名**（禁止打开外部搜索引擎结果或个人笔记）：

- `https://kubernetes.io/docs`（**支持站内搜索**，可查阅 YAML 示例与命令行参考）
- `https://kubernetes.io/blog`
- `https://helm.sh/docs`（Helm v4 / v3 文档参考）
- `https://gateway-api.sigs.k8s.io`（Gateway API 规范、`HTTPRoute` / `ReferenceGrant` 示例）
- 题面 Quick Reference 框内直接附带的官方链接

!!! tip "查文档纪律：先用本地 `kubectl explain`，复杂 YAML 再翻浏览器"
    浏览器开在远程桌面里，网络渲染略慢于本机。**简单字段（如探针、容忍、volumeClaimTemplates）优先敲 `kubectl explain`**，只需 1 秒；需要完整骨架（如 `NetworkPolicy`、`Gateway` + `HTTPRoute`、`ValidatingAdmissionPolicy`）再打开白名单文档直接复制模板修改！

### 25.1.3 远程桌面与多集群操作铁律

- **多集群上下文切换**：几乎每道题开头都给出类似 `kubectl config use-context k8s-c1-H`，**切错集群 = 整题 0 分**！
- **SSH 节点规则（禁止嵌套 SSH）**：需要上某节点执行 `kubeadm`、`systemctl` 或 `etcdctl` 时，先从 `base` 机 `ssh <node>`，做完务必 **`exit` 退回 `base` 机**，再 SSH 到下一题的节点；**绝对不要在 `base` 机上执行 `reboot`**！
- **快捷键差异**：终端内复制/粘贴是 **`Ctrl+Shift+C` / `Ctrl+Shift+V`**；浏览器内是 `Ctrl+C` / `Ctrl+V`；关闭浏览器标签页用 **`Ctrl+Alt+W`**（避免误触 `Ctrl+W` 触发浏览器拦截）。
- **预装工具**：任务节点通常预装 `kubectl`（带 `k` 别名与补全）、`jq`、`yq`、`curl`、`wget`、`tmux`、`vim`/`nano`。

---

## 25.2 新版三大高频增量考点专项速查 ⭐

2025 年 2 月改版后延续至今的新版 CKA 考纲，在传统运维题之外重点新增并强化了以下三大实操方向：

### 25.2.1 Gateway API 专项（3–5 题高频！）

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

### 25.2.2 Helm v4 与 Kustomize 实操考点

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

### 25.2.3 CRD 与 Operator 排查考点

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

## 25.3 五大域考前冲刺速查表（对齐全书第 1–23 章 & 实验 01–23）

| 考核域（官方权重） | 必背高频考点与核心命令 | 对应教材 / 实验 |
|:---|:---|:---|
| **域 1：集群架构、安装与配置（25%）** | 控制面星型通信、核心端口（`6443`/`2379`/`10250`）；`kubeadm init/join` 与 `kubeadm token create --print-join-command`；**etcd 备份与恢复（必考）**；`kubeadm upgrade plan/apply`（v1.37→v1.38）；`kubeadm certs check-expiration/renew`；HA 控制面与外部/堆叠 etcd；**RBAC**（`create role/clusterrole/rolebinding` + `auth can-i`）；**Helm / Kustomize**；**CRD / Operator**；静态加密 `EncryptionConfiguration` | 第 2–3、12–14、18、21–22 章；实验 03、12–14、18、21–22 |
| **域 2：工作负载与调度（15%）** | Deployment 滚动更新/回滚（`rollout status/undo`）；DaemonSet / StatefulSet / Job / CronJob；**原生 Sidecar（`initContainers[].restartPolicy: Always`）**；探针三件套 + `preStop`；资源 `requests`/`limits` 与 **原地垂直扩缩（v1.38 GA）**；`nodeSelector` / 亲和与反亲和 / 污点容忍；`ConfigMap`/`Secret` 挂载；**HPA**（`kubectl autoscale --cpu=60%`） | 第 4–8 章；实验 04–08 |
| **域 3：服务与网络（20%）** | Service 四类型 + Headless + **`EndpointSlice`**；`kube-proxy`（`iptables`/`IPVS`/`nftables`）；**Gateway API（`GatewayClass`/`Gateway`/`HTTPRoute`/`ReferenceGrant` 3–5 题高频）**；存量 Ingress（`ingressClassName` + `tls`）与迁移；**NetworkPolicy**（严防 AND vs OR 短横线陷阱、Egress 放行 `53/UDP+TCP`）；CoreDNS 跨 ns 解析（`<svc>.<ns>.svc`） | 第 9–10 章；实验 09–10 |
| **域 4：存储（10%）** | PV / PVC 静态绑定（容量 / AccessMode / `storageClassName: ""` 匹配）；动态供应 **`StorageClass`**（默认类注解、`volumeBindingMode: WaitForFirstConsumer`、CSI）；`emptyDir` / `hostPath` / NFS 边界与回收策略（`Retain` vs `Delete`） | 第 11 章；实验 11 |
| **域 5：故障排查（30% · 第一重）** | 分层排障三板斧：`describe`（Events）/ `logs --previous` / `get events --sort-by=.lastTimestamp`；控制面故障（`/etc/kubernetes/manifests/*.yaml`、`/var/log/pods/`）；节点 `NotReady`（`systemctl status kubelet containerd`、`journalctl -u kubelet -f`）；`CrashLoopBackOff`（退出码 `137`/`143`/`1`）、`ImagePullBackOff`；Service 后端空、DNS 不通、PVC `Pending`、RBAC `Forbidden`、**Gateway API / Operator 故障** | 第 19–20 章；实验 20 |

!!! abstract "分数权重真相：拿下域 5 + 域 1 = 锁定 55% 基本盘！"
    备考最后两周，时间投入比例应当与官方权重对齐：**故障排查（30%）+ 集群运维与安装配置（25%）+ Gateway API 与网络（20%）= 75%**。把 [实验 20](../manual/20-troubleshooting.md)、[实验 18](../manual/18-cluster-maintenance.md) 与 [实验 09](../manual/09-service-and-dns.md) / [实验 10](../manual/10-gateway-ingress-networkpolicy.md) 刷到闭眼敲命令的熟练度，通过考试就稳了大半。

---

## 25.4 极速答题技巧（把 2 小时榨出 3 小时效率）

### 25.4.1 开考前 2 分钟：一次性初始化环境（`alias` + `kuberc` + `vim`）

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

### 25.4.2 `--dry-run=client -o yaml` 骨架速成（禁止从零手写！）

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

### 25.4.3 `jsonpath`、`custom-columns` 与排序速查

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

### 25.4.4 `tmux` 分屏与 2 小时时间分配策略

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

## 25.5 常见版本陷阱与高频扣分项（v1.37→v1.38）

### 25.5.1 命令行与版本语法差异（对照旧教程必改！）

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

### 25.5.2 考场 7 大高频无声扣分项

1. **忘记加 `-n <namespace>`**：对象静默建在了 `default` 而非题目指定的命名空间。
2. **`selector` 与 Pod 标签拼写不一致**：Service 的 `EndpointSlice` 为空（`ENDPOINTS: <none>`），导致流量全挂。
3. **RBAC `apiGroups` 填错**：核心组资源（Pod、Service、ConfigMap、Secret、PVC）的 `apiGroups` 是 **`[""]`**（空字符串），不是 `["core"]` 或 `["v1"]`；Deployment 是 `["apps"]`。
4. **NetworkPolicy 短横线 `-` 写错**：同一个 `-` 下同时写 `namespaceSelector` 与 `podSelector` 是 **AND**，拆成两个 `-` 变成 **OR**；启用 `Egress` 时漏放行 `53/UDP` + `53/TCP` 导致 DNS 瘫痪。
5. **PV/PVC `storageClassName` 陷阱**：集群存在默认 StorageClass 时，若题目要求“静态绑定指定 PV”，必须在 PVC 中匹配 PV 的 `storageClassName`（无 SC 时显式写 **`storageClassName: ""`**）。
6. **镜像名与 Tag 抄错**：题目要求 `nginx:1.27` 就不要写成 `nginx` 或 `nginx:latest`（Tag 直接影响拉取策略与判分）。
7. **etcd 恢复后忘记等静态 Pod 重启或写错 `data-dir`**：务必确认恢复时修改了 `etcd.yaml` 中的 `--data-dir` 或已完整替换 `/var/lib/etcd` 且权限正确，最后用 `kubectl get nodes,pods -A` 实测恢复成功。

---

## 25.6 考场高频排障与 YAML 速写卡

### 25.6.1 域 5（30%）高频故障“症状 → 第一条命令 → 根因”速查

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

### 25.6.2 考场三大高频 YAML 速写骨架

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

## 25.7 CKAD 专项冲刺指南（v1.37 官方大纲） ⭐

CKAD（Certified Kubernetes Application Developer）面向**云原生应用开发与交付工程师**，重点考察“集群已经搭好，如何高效构建、配置、发布、暴露与观测应用”。本节基于 CNCF 官方最新 **CKAD（v1.37）** 考纲整理，与前文 CKA 指南无缝衔接，助你一套知识体系通吃双证。

### 25.7.1 五大能力域权重与 24 项考点全书映射

| 能力域（CNCF 官方权重） | 考核聚焦 | 考点数 |
|:---|:---|:---:|
| **域 1：Application Design and Build（应用设计与构建 · 20%）** | 容器镜像构建与优化、工作负载选型、多容器 Pod 模式、持久与临时卷 | 4 项 |
| **域 2：Application Deployment（应用部署 · 20%）** | 原生蓝绿/金丝雀策略、Deployment 滚动更新与回滚、Helm、Kustomize | 4 项 |
| **域 3：Application Observability and Maintenance（应用可观测性与维护 · 15%）** | API 弃用迁移、探针与健康检查、CLI 资源监控、容器日志与故障排查 | 5 项 |
| **域 4：Application Environment, Configuration and Security（应用环境、配置与安全 · 25% · 第一重）** | CRD/Operator、认证鉴权与准入、`requests`/`limits`/配额、ConfigMap、Secret、SA、`SecurityContext`/Capabilities | 8 项 |
| **域 5：Services and Networking（服务与网络 · 20%）** | NetworkPolicy 基础隔离、Service 访问与排障、Ingress 规则暴露 | 3 项 |

!!! abstract "核心认知：CKAD 五域合计 24 项官方考点，85% 集中在“配置安全 + 构建 + 部署 + 网络”"
    不同于 CKA 把 55% 压在“故障排查 + 集群运维”，CKAD 权重分布非常均衡：仅 `Application Environment, Configuration and Security` 占 25%，其余三域各 20%，`Observability and Maintenance` 占 15%。其中约 **75%–80% 内容与 CKA 重叠**，真正的增量只有**镜像构建与导出、多容器 Ambassador/Adapter、原生蓝绿/金丝雀、API 弃用迁移、应用级 `SecurityContext`/Capabilities 与 `Ingress` 规则**这 6 块。

**CNCF CKAD（v1.37）全部 24 项考点 → 全书章节 / 实验 Lab 速查映射表**：

| # | 所属域 | CNCF 官方考点（Competency） | 对应教材章节 | 配套实验 / Lab |
|:---:|:---|:---|:---|:---|
| 1 | 设计与构建 (20%) | Define, build and modify container images（定义、构建与修改容器镜像） | 第 1 章 §1.2 | 实验 01（Lab 1–4） |
| 2 | 设计与构建 (20%) | Choose and use the right workload resource（选择正确工作负载：Deployment/DaemonSet/CronJob 等） | 第 5 章 | 实验 05（Lab 1、3、5–7） |
| 3 | 设计与构建 (20%) | Understand multi-container Pod design patterns（多容器 Pod 设计模式：sidecar/init/adapter/ambassador） | 第 4 章 §4.1.3 | 实验 04（Lab 3、11、13、14） |
| 4 | 设计与构建 (20%) | Utilize persistent and ephemeral volumes（使用持久卷与临时卷） | 第 11 章 | 实验 11（Lab 1–4） |
| 5 | 应用部署 (20%) | Use Kubernetes primitives to implement common deployment strategies（原生蓝绿/金丝雀发布） | 第 5 章 §5.2.4 | 实验 05（Lab 9） |
| 6 | 应用部署 (20%) | Understand Deployments and how to perform rolling updates（Deployment 滚动更新与回滚） | 第 5 章 | 实验 05（Lab 1–2、8） |
| 7 | 应用部署 (20%) | Use the Helm package manager to deploy existing packages（使用 Helm 部署与管理应用包） | 第 21 章 | 实验 21（Lab 1–2） |
| 8 | 应用部署 (20%) | Kustomize（使用 Kustomize 管理多环境配置） | 第 21 章 | 实验 21（Lab 3） |
| 9 | 可观测与维护 (15%) | Understand API deprecations（理解 API 弃用与清单迁移） | 第 18 章 | 实验 18（Lab 5） |
| 10 | 可观测与维护 (15%) | Implement probes and health checks（实现探针与健康检查） | 第 4 章 | 实验 04（Lab 8–9）、实验 20（Lab 8） |
| 11 | 可观测与维护 (15%) | Use built-in CLI tools to monitor Kubernetes applications（使用内置 CLI 监控应用资源） | 第 7、19 章 | 实验 07（Lab 1）、`kubectl top` |
| 12 | 可观测与维护 (15%) | Utilize container logs（利用容器日志定位问题） | 第 19–20 章 | 实验 20（Lab 1–2） |
| 13 | 可观测与维护 (15%) | Debugging in Kubernetes（Kubernetes 应用故障排查） | 第 20 章 | 实验 20（Lab 1–2、4、6） |
| 14 | 环境配置安全 (25%) | Discover and use resources that extend Kubernetes (CRD, Operators)（发现并使用 CRD 与 Operator） | 第 22 章 | 实验 22（Lab 1–3） |
| 15 | 环境配置安全 (25%) | Understand authentication, authorization and admission control（理解认证、授权与准入控制） | 第 12–13 章 | 实验 12（Lab 4–5、7）、实验 13（Lab 2、4） |
| 16 | 环境配置安全 (25%) | Understand requests, limits, quotas（理解请求、限制与资源配额） | 第 7 章 | 实验 07（Lab 3–4） |
| 17 | 环境配置安全 (25%) | Understand ConfigMaps（理解与使用 ConfigMap） | 第 8 章 | 实验 08（Lab 1–3、6–7） |
| 18 | 环境配置安全 (25%) | Define resource requirements（为容器定义资源需求） | 第 4、7 章 | 实验 04（Lab 10、12）、实验 07（Lab 7） |
| 19 | 环境配置安全 (25%) | Create & consume Secrets（创建与消费 Secret） | 第 8 章 | 实验 08（Lab 4–5、8） |
| 20 | 环境配置安全 (25%) | Understand ServiceAccounts（理解与绑定 ServiceAccount） | 第 12 章 | 实验 12（Lab 3、5、7） |
| 21 | 环境配置安全 (25%) | Understand Application Security (SecurityContexts, Capabilities, etc.)（应用安全上下文与内核能力） | 第 13 章 | 实验 13（Lab 1） |
| 22 | 服务与网络 (20%) | Demonstrate basic understanding of NetworkPolicies（掌握 NetworkPolicy 隔离基础） | 第 10 章 | 实验 10（Lab 2–3） |
| 23 | 服务与网络 (20%) | Provide and troubleshoot access to applications via services（通过 Service 暴露与排查应用访问） | 第 9 章 | 实验 09（Lab 1–4）、实验 20（Lab 4） |
| 24 | 服务与网络 (20%) | Use Ingress rules to expose applications（使用 Ingress 规则暴露应用） | 第 10 章 | 实验 10（Lab 4，Traefik） |

> 补强实验直达：CKAD 专项增量实验请重点练习 [实验 01（容器镜像构建与导出）](../manual/01-container-image-build.md)、[实验 04（Pod 多容器模式）](../manual/04-pod.md)、[实验 05（原生蓝绿/金丝雀）](../manual/05-workload-controllers.md)、[实验 10（Ingress + TLS）](../manual/10-gateway-ingress-networkpolicy.md)、[实验 18（API 弃用迁移）](../manual/18-cluster-maintenance.md) 与 [实验 22（CRD 与 Operator）](../manual/22-crd-operator-gitops.md)。

### 25.7.2 CKA vs CKAD 差异对照表（共同点、独有考点与答题节奏）

| 对比维度 | CKA（集群管理员） | CKAD（应用开发者） |
|:---|:---|:---|
| **角色视角** | 平台 / SRE / 集群运维（搭集群、保稳定、救故障） | 应用开发 / DevOps（打包应用、编排配置、发布暴露） |
| **共同考试参数** | 120 分钟、15–20 题、66% 及格、有效期 2 年、1 次免费补考 + 2 次 Killer.sh、同一套 PSI 浏览器与官方白名单文档（§25.1.2） | 同左（题量通常偏 **16–19 题**，单题体量略小但节奏更紧） |
| **共同核心考点** | Pod/Deployment/StatefulSet/DaemonSet/Job/CronJob、ConfigMap/Secret、PV/PVC、Service/CoreDNS/NetworkPolicy、RBAC/SA、探针/日志/排障、Helm/Kustomize、CRD 基础查询 | 同左（约占两门考试 **75%–80%** 的共同知识底座） |
| **CKA 独有重点** | `kubeadm` 安装与升级、etcd 快照备份恢复、HA 控制面与证书续期、节点 `NotReady`/kubelet/静态 Pod 排障、Gateway API 大比重迁移、StorageClass 运维 | 通常**不考**（无需进控制面改 `/etc/kubernetes/manifests/` 或做 etcd 恢复） |
| **CKAD 独有重点** | 极少直接考镜像构建或应用级细粒度发布策略 | Dockerfile 构建与 OCI tar 导出、多容器 Ambassador/Adapter、原生蓝绿/金丝雀、API 弃用清单迁移、`SecurityContext` + `Capabilities`、`ResourceQuota`/`LimitRange`、`Ingress` 速写 |
| **时间分配与节奏** | **“重排查、防陷落”**：大权重排障/etcd/升级题单题常需 **8–12 min**，其余小题 **4–6 min**；卡 5 min 立即跳过 | **“拼手速、零手误”**：单题平均 **6–7 min**，几乎每题都涉及写/改 YAML 或命令式生成；`--dry-run=client -o yaml` 与 Vim 熟练度直接决定是否能做完 |
| **双证推荐顺序** | 已有运维经验可先考 CKA，考完只需 **2–3 周**补齐 CKAD 6 块增量考点即可连考 | 零基础或开发背景推荐**先考 CKAD** 建立手感，再补 `kubeadm`/etcd/排障拿下 CKA |

```mermaid
flowchart LR
    CKA["CKA 独有重点\nkubeadm 升级 · etcd 恢复\n控制面/节点排障 · Gateway API 迁移\nHA 证书 · StorageClass 运维"]
    CORE["双证共同底座（约 75%–80%）\n核心工作负载 · ConfigMap/Secret · PV/PVC\nService/CoreDNS/NetworkPolicy · RBAC/SA\n探针/日志/排障 · Helm/Kustomize · CRD 查询"]
    CKAD["CKAD 独有重点\nDockerfile/OCI tar · 多容器全模式\n原生蓝绿/金丝雀 · API 弃用迁移\nSecurityContext/Capabilities · Ingress 速写"]

    CKA --> CORE
    CKAD --> CORE

    style CKA fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style CORE fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
    style CKAD fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
```

> 读图要点：备考双证不必“两套书从头刷两遍”。中间绿色共同底座覆盖两门考试约 75%–80% 的核心内容，完成第一张证书后，只需定向攻克另一侧的独有重点清单即可实现高性价比双证通关。

### 25.7.3 CKAD 高频实操速写卡（8 张必背模板）

#### 卡 1：Dockerfile / `nerdctl`（+ `docker` 对照）构建与 OCI 归档导出

考场常见“给定源码目录与 Dockerfile，构建镜像并打 Tag，再导出为 OCI tar 归档文件”。本课程采用独立守护进程 `nerdctl` + `buildkitd` 为主线，同时附 `docker` 等价命令：

```dockerfile
# Dockerfile（非 root + 多阶段精简示例）
FROM golang:1.23-alpine AS builder
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /out/app .

FROM alpine:3.20
RUN adduser -D -u 10001 appuser
COPY --from=builder /out/app /usr/local/bin/app
USER 10001
ENV APP_ENV=prod
EXPOSE 8080
CMD ["/usr/local/bin/app"]
```

```bash
# 主线：nerdctl + buildkitd（直接对接 containerd）
nerdctl build -t my-app:1.0 .
nerdctl save -o /opt/my-app-1.0.tar my-app:1.0
# 导入到 Kubernetes 使用的 containerd k8s.io 命名空间（离线节点 Pod 设 imagePullPolicy: Never）
ctr -n k8s.io images import /opt/my-app-1.0.tar

# 等价对照：docker（dockerd）
docker build -t my-app:1.0 .
docker save -o /opt/my-app-1.0.tar my-app:1.0
# 若考题环境为 podman 且要求显式 OCI 归档格式
podman save --format=oci-archive -o /opt/my-app-oci.tar my-app:1.0
```

#### 卡 2：`CronJob` / `Job` 命令式生成与高频字段

```bash
# 一键生成骨架（切记先 dry-run 再补控制字段）
kubectl create job batch-job --image=busybox:1.36 --dry-run=client -o yaml -- sh -c "echo done; sleep 5" > job.yaml
kubectl create cronjob clean-cj --image=busybox:1.36 --schedule="*/10 * * * *" --dry-run=client -o yaml -- date > cj.yaml
```

**生成后高频手补字段速查**：

```yaml
# Job.spec 关键控制字段
completions: 3                 # 需要成功完成的 Pod 总数
parallelism: 2                 # 最大并发 Pod 数
backoffLimit: 4                # 失败重试上限（默认 6）
activeDeadlineSeconds: 60      # 整体超时秒数（超时直接终止）
ttlSecondsAfterFinished: 120   # 完成后自动清理秒数
# Job.spec.template.spec.restartPolicy 只能是 Never 或 OnFailure（禁止 Always！）

# CronJob.spec 关键控制字段
concurrencyPolicy: Forbid      # Allow | Forbid | Replace
startingDeadlineSeconds: 30    # 错过调度窗口后的宽限秒数
successfulJobsHistoryLimit: 3  # 保留成功历史 Job 数
failedJobsHistoryLimit: 1      # 保留失败历史 Job 数
```

#### 卡 3：多容器协作共享 `emptyDir`（Sidecar / Adapter / Ambassador）

同一 Pod 内所有容器共享**网络命名空间（`localhost`）**与**声明的 `volumes`**；考场最常考共享 `emptyDir` 日志目录（Sidecar 采集 / Adapter 格式转换）或本地端口代理（Ambassador）：

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: web-adapter
spec:
  containers:
  - name: app
    image: busybox:1.36
    command: ["sh", "-c", "while true; do echo \"$(date) ok\" >> /var/log/raw.log; sleep 5; done"]
    volumeMounts:
    - name: shared-logs
      mountPath: /var/log
  - name: adapter
    image: busybox:1.36
    command: ["sh", "-c", "tail -F /logs/raw.log | sed -u 's/^/[JSON-ADAPT] /'"]
    volumeMounts:
    - name: shared-logs
      mountPath: /logs
  volumes:
  - name: shared-logs
    emptyDir: {}               # 卷生命周期随 Pod 存在，两容器挂载路径可不同！
```

> 若考题要求“辅助容器必须先于主容器启动并常驻”，请改用 **`initContainers[].restartPolicy: Always`**（原生 Sidecar，见 §25.6.2 骨架 B）；若要求“通过 `localhost:<port>` 代理访问外部数据库”，则为 **Ambassador 模式**（无需共享卷，走回环网络）。

#### 卡 4：原生蓝绿部署与金丝雀发布（不依赖 Mesh / Gateway API）

```bash
# 蓝绿切换：app-blue 与 app-green 均带 app=web，各自带 version=blue / version=green
kubectl create deploy app-blue --image=nginx:1.26 --replicas=3 --dry-run=client -o yaml > blue.yaml
# （在 YAML 中补标签 app: web、version: blue；同法建 app-green 含 version: green）
# Service 初始指向 blue，验证 green Ready 后原子切流（零停机！）
kubectl patch svc web-svc -p '{"spec":{"selector":{"app":"web","version":"green"}}}'
# 一键回滚到 blue
kubectl patch svc web-svc -p '{"spec":{"selector":{"app":"web","version":"blue"}}}'

# 原生金丝雀（80% / 20%）：Service selector 只写 app: web（不写 version！）
# 稳定版 Deployment 设 4 副本（80%），金丝雀版 Deployment 设 1 副本（20%）
kubectl scale deploy app-blue --replicas=4
kubectl scale deploy app-green --replicas=1
```

> 选型区分：纯 K8s 原语金丝雀只能按**副本比例**近似分流（无法基于 Header/Cookie 灰度）；若题目要求“精准按权重 80/20 或请求头路由”，改用 **Gateway API `HTTPRoute` 的 `backendRefs[].weight`**（见 §25.2.1）。

#### 卡 5：API 弃用排查与旧清单迁移

```bash
# ① 查看当前集群支持的 API 版本与资源组
kubectl api-versions | grep -E "networking|batch|policy|autoscaling"
kubectl api-resources --namespaced=true | grep -E "cronjob|ingress|pdb|hpa"

# ② 查目标资源新版字段差异
kubectl explain cronjob.spec --api-version=batch/v1

# ③ 自动扫描与转换工具（若考场环境预装）
pluto detect-files -d ./manifests/
pluto detect-api-resources -o wide
kubectl-convert -f old-ingress.yaml --output-version networking.k8s.io/v1 > new-ingress.yaml
```

**CKAD 高频旧 → 新 `apiVersion` 速查**：

| 资源 | 已移除旧版本 | 现行标准版本（v1.37/v1.38） | 关键字段变更 |
|:---|:---|:---|:---|
| Ingress | `extensions/v1beta1`、`networking.k8s.io/v1beta1` | **`networking.k8s.io/v1`** | 必写 `pathType`，`backend.service.name/port.number` |
| CronJob | `batch/v1beta1` | **`batch/v1`** | 主结构不变，改 `apiVersion` 后校验字段 |
| PodDisruptionBudget | `policy/v1beta1` | **`policy/v1`** | 结构基本兼容 |
| HorizontalPodAutoscaler | `autoscaling/v2beta2` | **`autoscaling/v2`** | `metrics[].resource.target` 语法对齐 v2 |
| Deployment | `extensions/v1beta1`、`apps/v1beta1` | **`apps/v1`** | **必须显式写 `spec.selector.matchLabels`** |

#### 卡 6：CRD / CR 查询与字段导出

```bash
kubectl get crd                                            # 列出所有 CRD
kubectl api-resources --api-group=<group>                  # 查某 API 组下的短名（SHORTNAMES）与作用域
kubectl get <cr-plural-or-shortname> -A                    # 跨命名空间查找所有 CR 实例
kubectl explain <cr-kind>.spec --recursive > /tmp/cr.txt   # 导出 CRD 字段树（高频考题！）
kubectl get <cr-kind> <name> -n <ns> -o jsonpath='{.status.conditions[*].type}{"\n"}'
```

#### 卡 7：`SecurityContext` + `Capabilities` + `ServiceAccount`

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: secure-app
  namespace: prod
spec:
  serviceAccountName: app-sa
  automountServiceAccountToken: false   # 应用无需调 API Server 时关闭自动挂载 Token（高分习惯！）
  securityContext:                      # Pod 级：控制用户/组/卷权限
    runAsNonRoot: true
    runAsUser: 1000
    runAsGroup: 3000
    fsGroup: 2000
  containers:
  - name: app
    image: nginx:1.27
    securityContext:                    # 容器级：覆盖 Pod 级 + 独占 capabilities/提权/只读根FS
      allowPrivilegeEscalation: false
      readOnlyRootFilesystem: true
      capabilities:                     # ⚠️ capabilities 只能写在容器级，写在 Pod 级直接校验报错！
        drop: ["ALL"]
        add: ["NET_BIND_SERVICE"]
```

#### 卡 8：Ingress 速写命令 `kubectl create ingress`

```bash
# 规则语法：--rule="host/path=service:port[,tls[=secret]]"
# 路径末尾带 * 表示 pathType: Prefix；不带 * 表示 pathType: Exact！
kubectl create ingress web-ing -n prod \
  --class=traefik \
  --rule="app.example.com/api*=api-svc:8080,tls=app-tls" \
  --rule="app.example.com/health=health-svc:80" \
  --dry-run=client -o yaml > ingress.yaml
```

!!! warning "生产避坑：Ingress 与 Gateway API 双线识别"
    社区 `ingress-nginx` 已于 **2026-03-24 归档退役**，但 CKAD 考纲仍实考 `networking.k8s.io/v1` Ingress 资源。本课程 [实验 10 Lab 4](../manual/10-gateway-ingress-networkpolicy.md) 选用仍在维护的轻量 **Traefik**（`--class=traefik`）实操 Ingress + TLS；考试时务必看清题面——先 `kubectl get ingressclass` 抄准类名，**要求 Ingress 就写 `Ingress`，要求 Gateway API 就写 `Gateway + HTTPRoute`**，切勿张冠李戴！

---

## 25.8 4–6 周双证备考冲刺路线图与考前自检

```mermaid
flowchart TB
    W1["阶段一（第 1–2 周）：夯实双证底座\n通读教材第 1–23 章\n亲手完成实验 01–23（含 19 可选）\n产出：个人高频命令与 YAML 速查笔记"]
    W2["阶段二（第 3–4 周）：按域限时刷练\nCKA：实验 20 排障（30%）+ 实验 18 etcd/升级（25%）+ 实验 10 Gateway（20%）\nCKAD：实验 01 镜像构建 + 实验 04/05 多容器/蓝绿金丝雀 + 实验 08/12/13 安全配置\n补充：实验 21 Helm/Kustomize + 实验 22 CRD/Operator"]
    W3["阶段三（第 5–6 周）：全真模拟冲刺\n完成官方赠送的 2 次 Killer.sh 模拟（比真题更难）\n严格按 2 小时倒计时训练时间分配与跳题纪律\n考前 1 天：CKA 过 §25.2+§25.5，CKAD 过 §25.7.3 速写卡"]

    W1 --> W2 --> W3

    style W1 fill:#EFF6FF,stroke:#326CE5,stroke-width:1.5px
    style W2 fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px
    style W3 fill:#ECFDF5,stroke:#059669,stroke-width:1.5px
```

**CKA 考前终极自检清单（全打勾即可报名上考场）**：

- [ ] 不看笔记，8 分钟内独立完成一次 **etcd 快照备份与恢复**（含证书路径与重启验证）
- [ ] 不看笔记，10 分钟内完成 **`kubeadm` 控制面与 Worker 节点升级（v1.37→v1.38）** 完整流程
- [ ] 5 分钟内用 `Gateway` + `HTTPRoute` + `ReferenceGrant` 配通域名路径路由与权重分流，并会看 `Status.Conditions` 排障
- [ ] 3 分钟内写出精准的 **NetworkPolicy**（区分 AND/OR，Egress 放行 DNS）
- [ ] 熟练使用 `helm template` / `helm upgrade --install` / `kubectl apply -k` 与 `kubectl explain` 排查 CRD
- [ ] 限时 45 分钟独立通关 [实验 20 “故障排查与可靠性演练”](../manual/20-troubleshooting.md) 全部故障场景
- [ ] 不看手册独立完成 [实验 23 “WordPress 综合演练”](../manual/23-wordpress-app.md) 全部必做 Lab
- [ ] 在 Killer.sh 模拟考中稳定达成 65%+（通常相当于真题 80%+ 水平）

**CKAD 增补自检清单（冲刺双证必勾）**：

- [ ] 5 分钟内完成 **Dockerfile 编写 → `nerdctl`/`docker` 构建打 Tag → OCI tar 归档导出**
- [ ] 熟练使用命令式生成 **`Job` / `CronJob`** 并手补 `completions`、`parallelism`、`backoffLimit`、`activeDeadlineSeconds`、`concurrencyPolicy`
- [ ] 不看文档写出 **多容器共享 `emptyDir`（Sidecar / Adapter）** 与 **Ambassador 本地代理** Pod 清单
- [ ] 3 分钟内完成原生 **蓝绿 `Service` `selector` 原子切换** 与 **4:1 副本比例金丝雀分流**
- [ ] 会排查 **API 弃用清单** 并迁移至现行 `v1` 版本（`Ingress`/`CronJob`/`PDB`/`HPA`）
- [ ] 熟记 **`SecurityContext` Pod 级 vs 容器级边界**（`capabilities` 仅限容器级）与 `automountServiceAccountToken: false`
- [ ] 1 分钟内用 **`kubectl create ingress`** 配出多路径（`Prefix`/`Exact`）+ `--class` + TLS 规则

**考前 24 小时准备清单**：

- [ ] 提前用官方链接完成 **PSI Secure Browser 系统兼容性检测**（摄像头、麦克风、网络带宽、关闭 VPN 与副屏）
- [ ] 准备有效实体身份证件（护照或含英文拼音的证件，姓名需与 Linux Foundation 报名账号完全一致）
- [ ] 清理桌面与周围环境（水杯需透明无标签，桌面无纸笔、手机与智能手表），提前 30 分钟登入候考室完成身份核验

---

## 本章小结

- **新版考试形式**：2 小时 15–20 道实操题（66% 及格），**PSI Secure Browser** 允许查阅 `kubernetes.io/docs`、`kubernetes.io/blog`、`helm.sh/docs` 与 `gateway-api.sigs.k8s.io`，严守多集群 `context` 切换与非嵌套 SSH 规则
- **CKA 三大高频新增板块**：**Gateway API**（`GatewayClass`/`Gateway`/`HTTPRoute`/`ReferenceGrant` 3–5 题）、**Helm v4 / Kustomize**、**CRD / Operator 排查**
- **CKA 五大域重心**：域 5 故障排查（30%）+ 域 1 架构配置（25%）+ 域 3 服务网络（20%）占总分 75%
- **CKAD 双证增量（v1.37 五域 24 项考点）**：与 CKA 重叠约 75%–80%，只需重点补齐**镜像构建与 OCI tar 导出、多容器 Ambassador/Adapter、原生蓝绿/金丝雀、API 弃用迁移、`SecurityContext`/`Capabilities` 与 `kubectl create ingress`**（§25.7）
- **效率武器**：开考 2 分钟配好 `alias` / `$do` / `vim`（及熟悉 v1.38 GA 的 `kuberc`），善用 `--dry-run=client -o yaml`、`custom-columns`、`tmux` 与“卡 5 分钟跳过”时间纪律
- **版本避坑**：牢记 `kubectl exec --`、`autoscale --cpu=60%`、`create token`、`apiGroups: [""]`、`storageClassName: ""`、WebSockets 流式通信与 Helm v4 参数重命名

> **结语**：本书的每一章与每一个实验，最终都指向同一个核心工程能力——**给你一个真实的生产 Kubernetes 集群，你能把它搭起来、把应用稳稳跑上去、把故障迅速查出来**。CKA 与 CKAD 证书只是这个能力的注脚。祝你备考顺利，双证通关！

## 思考题（自测）

1. 在 PSI 远程桌面中，每道题开始前最先要做的两个动作是什么？允许打开哪些官方文档域名？

    ??? success "查看参考答案"
        最先要做的两个动作：① 若题目指定节点，从 `base` 机 SSH 到目标节点（切记结束时 `exit` 回 `base`，禁止嵌套 SSH）；② 立即执行题面给出的 `kubectl config use-context <目标集群>` 并 `kubectl get nodes` 确认切对集群（§25.1.3）。新版 CKA 浏览器允许查阅四个官方白名单域名：**`kubernetes.io/docs`**（含站内搜索）、**`kubernetes.io/blog`**、**`helm.sh/docs`**、**`gateway-api.sigs.k8s.io`** 以及题面 Quick Reference 框内链接（§25.1.2）。

2. `HTTPRoute` 创建完成后一直不生效，用 `kubectl describe httproute` 排查时，`Accepted: False` 和 `ResolvedRefs: False` 分别指向哪类问题？

    ??? success "查看参考答案"
        **`Accepted: False`** 表示路由未能成功挂载到网关，常见原因是 `parentRefs` 中的 Gateway 名称或命名空间写错、Gateway 的 `allowedRoutes.namespaces` 未放行当前命名空间，或 `hostnames` 与监听规则冲突。**`ResolvedRefs: False`** 表示后端引用解析失败，常见原因是 `backendRefs` 中的 Service 名字或端口拼错，或跨命名空间引用 Service / TLS Secret 时**漏建了目标命名空间的 `ReferenceGrant`**（§25.2.1）。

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

        核心要点：`pods/log` 是子资源名，绑定 SA 时必须用 `--serviceaccount=<ns>:<sa>`（§25.3、§25.5.2）。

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

        **恢复**：① 临时移走 `/etc/kubernetes/manifests/kube-apiserver.yaml`（及 `etcd.yaml`）停止静态 Pod；② 执行 `ETCDCTL_API=3 etcdctl snapshot restore /backup/etcd-snapshot.db --data-dir=/var/lib/etcd-restore`；③ 更新 `etcd.yaml` 的 `volumes.hostPath.path` 指向新目录（或备份旧 `/var/lib/etcd` 后替换）；④ 放回 manifest 等待 kubelet 重建；⑤ 用 `kubectl get nodes,pods -A` 验证恢复成功（配套 [实验 18](../manual/18-cluster-maintenance.md)）。

5. 2 小时 17 道题，你在第 6 题（权重 4%）已经卡了 12 分钟还没查出来，应该怎么办？

    ??? success "查看参考答案"
        **立即 Mark 标记并果断跳过**！平均每题预算仅约 7 分钟，为一道 4% 的题继续恋战会挤占后面高权重题（例如 8%–10% 的故障排查与 etcd 题）的时间，极易导致整体崩盘（§25.4.4）。正确做法是先保住已做的部分配置（Partial Credit），把所有高把握题稳稳拿完后，利用剩余时间再回来攻坚。

6. 列出 6 个 **Kubernetes v1.37/v1.38（含 Helm v4）与旧版教程**的关键语法/生态差异。

    ??? success "查看参考答案"
        ① `kubectl exec -it pod -- bash` 必须使用 `--` 分隔命令；② `kubectl autoscale --cpu=60%` 替代已弃用的 `--cpu-percent`；③ `kubectl run` 不再支持 `--requests/--limits` 且只创建裸 Pod；④ `kubectl create token <sa>` 取代查询长期 SA Token Secret；⑤ `kubectl` 流式命令在 v1.38 默认且强制使用 **WebSockets**，`kuberc` 正式 GA；⑥ 社区 `ingress-nginx` 已于 2026-03 归档退役，转向 **Gateway API**；Helm v4 将 `--atomic`/`--force` 重命名为 `--rollback-on-failure`/`--force-replace`，且 `helm registry login` 仅接受纯域名（§25.5.1）。

7. 【CKAD 场景】不用 Service Mesh 或 Gateway API，如何仅用 Kubernetes 原生 `Deployment` 和 `Service` 实现 **80% / 20% 金丝雀分流**，以及**零停机蓝绿切换**？切换前后如何快速验证？

    ??? success "查看参考答案"
        ① **原生金丝雀（80% / 20%）**：创建稳定版（`app: web, version: v1`）与金丝雀版（`app: web, version: v2`）两个 Deployment，副本数分别设为 **4** 与 **1**；`Service` 的 `spec.selector` **只匹配公共标签 `app: web`**（不包含 `version`），kube-proxy 会按 EndpointSlice 中的 5 个 Pod 均匀轮询，近似实现 80% / 20% 分流。
        ② **零停机蓝绿切换**：两套 Deployment 均带 `app: web` 且各自区分 `version: blue` / `version: green`；`Service` 的 `selector` 初始设为 `app: web, version: blue`。确认 `green` 全部 Pod 通过就绪探针后，执行：

        ```bash
        kubectl patch svc web-svc -p '{"spec":{"selector":{"app":"web","version":"green"}}}'
        ```

        ③ **验证方法**：切换前后分别查看 `kubectl get endpointslice -l kubernetes.io/service-name=web-svc` 确认后端 Pod IP 集合已整体切换，再用临时 Pod 多次 `curl` 服务地址核对响应版本比例（配套 [实验 05](../manual/05-workload-controllers.md) 与 §25.7.3 卡 4）。

8. 【CKAD 场景】为什么把 `capabilities.add: ["SYS_TIME"]` 写在 Pod 级 `spec.securityContext` 会直接报错？另外请写出一条 `kubectl create ingress` 命令，在 `prod` 命名空间创建使用 `traefik` 类的 TLS Ingress：将 `app.example.com/api`（`Prefix`）转发至 `api-svc:8080`、`/health`（`Exact`）转发至 `health-svc:80`，证书 Secret 名为 `app-tls`。

    ??? success "查看参考答案"
        ① **报错原因**：Linux 内核能力（`capabilities`）与 `allowPrivilegeEscalation`、`readOnlyRootFilesystem` 一样属于**容器级独占字段**，只能在 `spec.containers[].securityContext` 中定义；Pod 级 `spec.securityContext` 仅支持 `runAsUser`、`runAsGroup`、`fsGroup`、`runAsNonRoot` 等共享用户/卷权限字段（§25.7.3 卡 7）。
        ② **命令速写**（路径末尾带 `*` 生成 `Prefix`，不带 `*` 生成 `Exact`）：

        ```bash
        kubectl create ingress web-ing -n prod \
          --class=traefik \
          --rule="app.example.com/api*=api-svc:8080,tls=app-tls" \
          --rule="app.example.com/health=health-svc:80" \
          --dry-run=client -o yaml > web-ing.yaml
        ```

        生成后检查 `apiVersion: networking.k8s.io/v1`、`spec.ingressClassName: traefik`、`spec.tls[].secretName: app-tls` 及 `pathType` 是否准确，确认无误再 `kubectl apply -f web-ing.yaml`（配套 [实验 10](../manual/10-gateway-ingress-networkpolicy.md) 与 §25.7.3 卡 8）。

!!! tip "下一步：从双证走向安全专家与生产架构"
    拿下 **CKA + CKAD 双证**后，你已覆盖 Kubernetes 运维与交付全链路；若想向安全方向继续进阶：**CKS（Certified Kubernetes Security Specialist）** 侧重供应链安全、OPA/CEL 准入、Falco 运行时防护、最小镜像瘦身与 Pod-to-Pod 零信任加密（衔接第 1、12–17 章与第 26 章 CKS 指南）。愿这份指南助你顺利拿下双证、稳健驾驭生产集群！
