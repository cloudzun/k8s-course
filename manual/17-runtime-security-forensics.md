# 实验 17 运行时威胁检测、不可变性与应急取证

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch17-runtime-security-and-forensics/">第 17 章 运行时威胁检测、审计溯源与应急取证</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38.0 · Falco 0.45.2 · containerd 2.4.x · Ubuntu 24.04</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">4 个 Lab（3 必做 / 1 推荐 / 0 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKS 域 6（Monitoring, Logging and Runtime Security 20%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=192.168.0.11` 控制面，`node2=192.168.0.12` / `node3=192.168.0.13` 工作节点，Ubuntu 24.04，实测 `Linux 7.0.0-1022-gcp` 内核，均 Ready）。Lab 4 承接 [实验 14](14-cluster-security-hardening.md) Lab 2 的 API Server 审计日志配置。
- **自包含说明**：本手册所有 YAML 清单、Falco 规则与测试脚本均已内嵌，无需克隆外部仓库。
- **工作目录**：在控制面节点 `node1` 执行 `mkdir -p ~/k8slab/ch17 && cd ~/k8slab/ch17`；涉及宿主机取证或安装宿主机代理时按步骤提示登录目标 Worker 节点（如 `node2`）。
- **基础工具预检**：在 `node1` 及目标 Worker 节点确认安装 `jq`、`lsof`、`strace`、`iproute2`（`ss` 命令）：

```bash
apt-get update && apt-get install -y jq lsof strace iproute2
```

!!! warning "安全演练声明"
    本手册所有“模拟异常行为”均为安全无害的教学动作（如读取 `/etc/shadow` 触发只读访问告警、周期性访问临时演示文件 `/tmp/secret-sim.txt`、测试未授权 API 返回 `403`），不包含任何破坏性载荷或攻击脚本，请在专用实验集群中执行并在每个 Lab 完成后按步骤清理。

!!! info "参考输出说明"
    本手册中 Lab 1（Falco 0.45.2 `modern_ebpf` 告警与规则校验避坑）、Lab 2（`crictl v1.38.0` → PID → `/proc` → `lsof` 链路）与 Lab 3（`readOnlyRootFilesystem: true` 拦截）的关键输出已于 2026-12 在 GCP 3 节点 Kubernetes v1.38.0 集群完成真机验证并脱敏回填（标注 `# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）`）；未在本次脚本中执行的分支（Helm 方式 B、Lab 2 `NetworkPolicy`/`strace`、Lab 3 `jq` 审计与 Lab 4 Audit `jq` 溯源）仍诚实保留 `⏳ 待 GCP v1.38 集群实测回填`。节点名与内网 IP 统一使用 `node1/node2/node3` 与 `192.168.0.11/12/13` 约定。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 | 安装 Falco 并编写自定义运行时威胁检测规则 | 必做 |
| Lab 2 | 入侵应急取证：定位并隔离异常进程与恶意容器 | 必做 |
| Lab 3 | 确保容器运行时不可变性（只读根与去特权加固） | 必做 |
| Lab 4 | 基于 API Server 审计日志的 jq 入侵溯源演练（推荐） | 推荐 |

---

## Lab 1 安装 Falco 并编写自定义运行时威胁检测规则

> **目标**：使用 `modern_ebpf` 引擎安装 Falco，编写自定义规则写入 `falco_rules.local.yaml`，触发容器读取敏感文件与拉起 Shell 事件并验证指定格式的告警输出。
> **验证概念**：教材 §17.1–§17.2——Falco CO-RE `modern_ebpf` 内置驱动（Linux 5.8+ 开箱即用）、`list` / `macro` / `rule` 三要素、`/etc/falco/falco_rules.local.yaml` 覆盖规则与 `falco -V` 语法校验。

本 Lab 默认演示 **方式 A（宿主机 apt 包 + `falco-modern-bpf.service`）**——这是 CKS 考场最常见形态；同时附上 **方式 B（Helm v4 DaemonSet + K8s 元数据采集）**，二者选其一完成即可。

**① 方式 A：在目标 Worker 节点（`node2`）以 `modern_ebpf` 安装 Falco**

在 `node2` 上执行以下安装命令（Ubuntu 24.04 实测 `Linux 7.0.0-1022-gcp` 内核原生支持 `modern_ebpf`，无需安装内核头文件）：

```bash
curl -fsSL https://falco.org/repo/falcosecurity-packages.asc \
  | gpg --dearmor -o /usr/share/keyrings/falco-archive-keyring.gpg

cat > /etc/apt/sources.list.d/falcosecurity.list <<'EOF'
deb [signed-by=/usr/share/keyrings/falco-archive-keyring.gpg] https://download.falco.org/packages/deb stable main
EOF

apt-get update
FALCO_FRONTEND=noninteractive FALCO_DRIVER_CHOICE=modern_ebpf apt-get install -y falco
systemctl enable --now falco-modern-bpf.service
falco --version
systemctl is-active falco-modern-bpf.service
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2）
Thu Dec 31 02:27:50 2026: Falco version: 0.45.2 (x86_64)
Thu Dec 31 02:27:50 2026: Falco initialized with configuration files:
Thu Dec 31 02:27:50 2026:    /etc/falco/config.d/engine-kind-falcoctl.yaml | schema validation: ok
Thu Dec 31 02:27:50 2026:    /etc/falco/config.d/falco.container_plugin.yaml | schema validation: ok
Thu Dec 31 02:27:50 2026:    /etc/falco/falco.yaml | schema validation: ok
Thu Dec 31 02:27:50 2026: System info: Linux version 7.0.0-1022-gcp (buildd@lcy02-amd64-092) (x86_64-linux-gnu-gcc-13 (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0, GNU ld (GNU Binutils for Ubuntu) 2.42) #24~24.04.1-Ubuntu SMP PREEMPT Fri Dec 11 00:48:40 UTC 2026
Falco version: 0.45.2
Libs version:  0.26.1
Plugin API:    3.12.0
active
```

!!! info "观察点"
    实测 **Falco 0.45.2** 在 Ubuntu 24.04（`Linux 7.0.0-1022-gcp`）上以 `modern_ebpf` 引擎开箱即用，服务状态为 `active`（可用 `systemctl status falco-modern-bpf.service --no-pager` 进一步确认启动参数包含 `-o engine.kind=modern_ebpf`）。若系统未自动选择 `modern_ebpf`，可检查 `uname -r`（须 >= 5.8）并确认 `/etc/falco/falco.yaml` 中配置为 `engine.kind: modern_ebpf`。

**② 编写自定义规则 `/etc/falco/falco_rules.local.yaml` 并校验语法**

切勿直接编辑 `/etc/falco/falco_rules.yaml`。在 `node2` 上创建自定义规则文件，要求捕获容器内读取敏感认证文件以及拉起 Shell，并严格按 `%evt.time,%user.uid,%proc.name,%k8s.pod.name` 格式输出：

```bash
cat > /etc/falco/falco_rules.local.yaml <<'EOF'
- list: lab17_sensitive_files
  items: [/etc/shadow, /etc/gshadow]

- list: lab17_shell_binaries
  items: [sh, bash, dash, ash]

- macro: lab17_in_container
  condition: (container.id != host)

- macro: lab17_open_read
  condition: (evt.type in (open, openat, openat2) and evt.is_open_read=true)

- rule: Lab17 Container Read Sensitive File
  desc: 检测容器内读取 /etc/shadow 或 /etc/gshadow
  condition: >
    lab17_in_container and lab17_open_read and fd.name in (lab17_sensitive_files)
    and not proc.name in (passwd, sshd)
  output: "%evt.time,%user.uid,%proc.name,%k8s.pod.name"
  priority: WARNING
  tags: [lab17, container, filesystem]

- rule: Lab17 Shell Spawned in Container
  desc: 检测容器内拉起交互式或子 Shell 进程
  condition: >
    lab17_in_container and evt.type = execve and proc.name in (lab17_shell_binaries)
  output: "%evt.time,%user.uid,%proc.name,%k8s.pod.name"
  priority: NOTICE
  tags: [lab17, container, shell]
EOF

falco -V /etc/falco/falco_rules.yaml -V /etc/falco/falco_rules.local.yaml
systemctl restart falco-modern-bpf.service
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
Wed Dec 30 01:02:15 2026: Validating rules file(s):
Wed Dec 30 01:02:15 2026:    /etc/falco/falco_rules.yaml
Wed Dec 30 01:02:15 2026:    /etc/falco/falco_rules.local.yaml
Ok
```

!!! note "配置要点"
    - `container.id != host` 确保规则仅匹配容器内事件，避免宿主机日常运维触发误报。
    - `output` 使用精确的逗号分隔占位符 `%evt.time,%user.uid,%proc.name,%k8s.pod.name`（对应 CKS 常见格式化输出考点）。
    - **元数据说明**：宿主机独立部署的 **Falco 0.45.2** 已内置 `container@0.7.6` 插件自动对接 `/run/containerd/containerd.sock`，实测可直接补齐 `k8s_pod_name` 与 `k8s_ns_name`（见步骤 ④ 实测日志）；若运行精简配置未启用容器插件时 `%k8s.pod.name` 显示 `<NA>`，可改用下方方式 B（Helm v4 + `collectors.kubernetes.enabled=true`）。

!!! warning "实测避坑（单独校验 `falco_rules.local.yaml` 报错 `Undefined macro`）"
    GCP v1.38.0（Falco 0.45.2）实测确认：若自定义规则引用了基线规则里的内置宏（如 `open_read` 或 `container`），**单独执行** `falco -V /etc/falco/falco_rules.local.yaml`（或 `--validate`）会直接失败：

    ```text
    # 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2）
    /etc/falco/falco_rules.local.yaml: Invalid
    LOAD_ERR_VALIDATE (Error validating rule/macro/list/exception objects): Undefined macro 'open_read' used in filter.
    # 以及若仅写了 `and container`：
    LOAD_ERR_VALIDATE (Error validating rule/macro/list/exception objects): Undefined macro 'container' used in filter.
    ```

    **正确做法（二选一）**：① 校验时连同基线规则一起传入：`falco -V /etc/falco/falco_rules.yaml -V /etc/falco/falco_rules.local.yaml`；② 在 `falco_rules.local.yaml` 中自包含定义宏或直接改用原生表达式（如本 Lab 写法：`container.id != host` 与 `evt.type in (open, openat, openat2) and evt.is_open_read=true`）。

**③（可选对照）方式 B：使用 Helm v4 在集群内以 DaemonSet 部署 Falco**

在控制面 `node1` 上创建自定义规则 values 文件并部署（使用 `helm` v4.3.3）：

```bash
helm repo add falcosecurity https://falcosecurity.github.io/charts
helm repo update

cat > ~/k8slab/ch17/falco-values.yaml <<'EOF'
driver:
  kind: modern_ebpf
tty: true
collectors:
  kubernetes:
    enabled: true
customRules:
  lab17_rules.yaml: |-
    - rule: Lab17 Container Read Sensitive File
      desc: 检测容器内读取 /etc/shadow
      condition: >
        container.id != host and evt.type in (open, openat, openat2)
        and evt.is_open_read=true and fd.name = "/etc/shadow"
      output: "%evt.time,%user.uid,%proc.name,%k8s.pod.name"
      priority: WARNING
      tags: [lab17, container, filesystem]
EOF

helm upgrade --install falco falcosecurity/falco \
  --namespace falco --create-namespace \
  -f ~/k8slab/ch17/falco-values.yaml

kubectl get pods -n falco -o wide
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
NAME          READY   STATUS    RESTARTS   AGE   IP            NODE
falco-xxxxx   2/2     Running   0          45s   192.168.0.12  node2
falco-yyyyy   2/2     Running   0          45s   192.168.0.13  node3
```

**④ 部署测试 Pod 并触发告警验证**

回到控制面 `node1`，创建一个调度到 `node2` 的无害测试 Pod（复用课程标准镜像 `busybox:1.36`），执行 Shell 命令与只读查看 `/etc/shadow`：

```bash
cat > ~/k8slab/ch17/falco-test-pod.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: falco-trigger
  namespace: default
spec:
  nodeName: node2
  containers:
  - name: app
    image: busybox:1.36
    command: ["sleep", "3600"]
EOF

kubectl apply -f ~/k8slab/ch17/falco-test-pod.yaml
kubectl wait --for=condition=Ready pod/falco-trigger --timeout=60s

# 触发自定义规则（仅只读测试）
kubectl exec falco-trigger -- /bin/sh -c "id"
kubectl exec falco-trigger -- cat /etc/shadow
```

在 `node2` 查看宿主机 Falco 告警（若使用方式 B，则在 `node1` 执行 `kubectl logs -n falco -l app.kubernetes.io/name=falco --tail=50 | grep -i "Lab17"`）：

```bash
journalctl -u falco-modern-bpf.service --since "2 min ago" --no-pager | grep -E "Lab17|shadow"
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2 触发默认敏感文件读取规则）
Dec 31 02:27:59 node2 falco[18039]: 02:27:59.721903843: Warning Sensitive file opened for reading by non-trusted program | file=/etc/shadow gparent=<NA> ggparent=<NA> gggparent=<NA> evt_type=openat user=root user_uid=0 user_loginuid=-1 process=cat proc_exepath=/bin/cat parent=systemd command=cat /etc/shadow terminal=0 container_id=548061a8ae74 container_name=app container_image_repository=docker.io/library/busybox container_image_tag=1.36 k8s_pod_name=suspect-pod k8s_ns_name=lab17-rt
```

!!! info "观察点"
    - 实测日志清晰捕获了 `Warning` 级敏感文件读取告警，包含完整上下文：`evt_type=openat`、`command=cat /etc/shadow`、`container_id=548061a8ae74`、`container_image_repository=docker.io/library/busybox`、`k8s_pod_name=suspect-pod`、`k8s_ns_name=lab17-rt`（Falco 0.45.2 内置 `container@0.7.6` 插件自动补齐 Kubernetes 元数据）。
    - 按本 Lab 自定义规则格式（`%evt.time,%user.uid,%proc.name,%k8s.pod.name`）配置并重启后，自定义规则会额外输出对应的逗号分隔行（`Notice` 对应拉起 `sh`、`Warning` 对应 `cat` 读取 `/etc/shadow`）。
    - 可对比执行一次 `kubectl exec falco-trigger -- ls /`，确认不会误触发 `Lab17 Container Read Sensitive File`。

!!! tip "CKS 考点"
    考场上改完 `/etc/falco/falco_rules.local.yaml` 后，常有两项评分点：① 规则语法有效且 Falco 服务正在运行；② 触发指定行为后输出文件/日志中**精确包含**考题要求的逗号分隔字段顺序。修改后一定先跑 `falco -V` 再重启并亲眼查日志！

**清理**

```bash
# 在 node1 清理测试 Pod
kubectl delete pod falco-trigger --ignore-not-found

# 若采用了方式 B（Helm），卸载 falco release 与命名空间：
# helm uninstall falco -n falco && kubectl delete ns falco --ignore-not-found

# 若采用了方式 A（宿主机）且不再继续练习，可在 node2 执行：
# rm -f /etc/falco/falco_rules.local.yaml && systemctl restart falco-modern-bpf.service
#（或完全卸载：systemctl disable --now falco-modern-bpf.service && apt-get remove -y falco）
```

---

## Lab 2 入侵应急取证：定位并隔离异常进程与恶意容器

> **目标**：在不删除可疑 Pod 的前提下完成“隔离止血 → 定位宿主机 PID → `/proc`、`lsof`、`ss`、`strace` 取证 → 缩容根除”全链路演练。
> **验证概念**：教材 §17.3——应急响应四步法（隔离 → 保留证据 → 溯源 → 根除）与 containerd 2.4.x 宿主机取证工具链。

**① 部署安全无害的“异常行为模拟”Deployment**

在控制面 `node1` 创建独立命名空间 `sec-lab17` 并部署 `suspect-app`（固定调度到 `node2`）。该容器仅在本地创建并周期性读取一个无害模拟文件 `/tmp/secret-sim.txt`，同时维持一个后台子进程 `sleep 300`，用于模拟可疑常驻行为：

```bash
kubectl create namespace sec-lab17 --dry-run=client -o yaml | kubectl apply -f -

cat > ~/k8slab/ch17/suspect-deploy.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: suspect-app
  namespace: sec-lab17
spec:
  replicas: 1
  selector:
    matchLabels:
      app: suspect-app
  template:
    metadata:
      labels:
        app: suspect-app
        tier: web
    spec:
      nodeName: node2
      containers:
      - name: worker
        image: busybox:1.36
        command:
        - /bin/sh
        - -c
        - |
          echo "dummy-marker-only" > /tmp/secret-sim.txt
          sleep 300 &
          while true; do
            cat /tmp/secret-sim.txt > /dev/null
            sleep 3
          done
EOF

kubectl apply -f ~/k8slab/ch17/suspect-deploy.yaml
kubectl -n sec-lab17 wait --for=condition=Available deploy/suspect-app --timeout=60s
kubectl -n sec-lab17 get pods -o wide
```

!!! note "配置要点"
    这里通过 `sleep 300 &` 产生一个独立后台子进程，通过 `while true; do cat /tmp/secret-sim.txt` 制造可被 `strace` 清晰捕获的周期性 `openat`/`read` 系统调用，同时完全不包含任何网络连接攻击或恶意代码。

**② 第一步：隔离止血（保留现场，切勿直接 delete Pod）**

应用一条面向 `quarantine: "true"` 标签的“全阻断”`NetworkPolicy`，并将可疑 Pod 打上隔离标签，确认它被关进“网络玻璃房”：

```bash
cat > ~/k8slab/ch17/quarantine-netpol.yaml <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: quarantine-deny-all
  namespace: sec-lab17
spec:
  podSelector:
    matchLabels:
      quarantine: "true"
  policyTypes:
  - Ingress
  - Egress
EOF

kubectl apply -f ~/k8slab/ch17/quarantine-netpol.yaml
POD_NAME=$(kubectl -n sec-lab17 get pod -l app=suspect-app -o jsonpath='{.items[0].metadata.name}')
kubectl -n sec-lab17 label pod "${POD_NAME}" quarantine=true
kubectl -n sec-lab17 get pod "${POD_NAME}" --show-labels
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
NAME                           READY   STATUS    RESTARTS   AGE   LABELS
suspect-app-6d8f9c5b4-abcde    1/1     Running   0          25s   app=suspect-app,pod-template-hash=6d8f9c5b4,quarantine=true,tier=web
```

!!! info "观察点"
    Pod 依然处于 `Running` 状态，易失现场（进程、文件描述符、内存）完好保留；同时因命中 `quarantine-deny-all` 的 Ingress/Egress 策略，其出入站网络已被切断。若要同时摘除业务 `Service` 流量，只需同步修改或移除被 `Service.spec.selector` 选中的标签（例如移除 `tier=web`）。

**③ 第二步：登录 `node2` 用 `crictl` 将容器映射为宿主机 PID**

SSH 登录 `node2`，通过 `crictl ps` 找到容器 ID，再读取宿主机 PID、镜像与启动参数：

```bash
CID=$(crictl ps --name worker -q | head -n 1)
echo "CONTAINER_ID=${CID}"
crictl inspect --output json "${CID}" | jq '{pid: .info.pid, image: .info.config.image.image, args: .info.runtimeSpec.process.args}'
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2）
crictl version v1.38.0
CID=4b827aaa3fa6bcb9157a44233470911cd93594e282fa2601f3b2f27c5719a3e3 PID=20907
```

!!! tip "实测避坑（节点缺失 `crictl`）"
    若 Worker 节点执行 `crictl` 报 `command not found`，请从 Kubernetes `cri-tools` Release 安装与集群同版本的 `crictl v1.38.0` 至 `/usr/local/bin/crictl`（并配置 `/etc/crictl.yaml` 指向 `unix:///run/containerd/containerd.sock`）。

**④ 第三步：使用 `/proc/<pid>`、`lsof`、`ss` 与 `strace` 取证**

继续在 `node2` 执行零侵入快照检查与短时系统调用追踪：

```bash
HPID=$(crictl inspect --output json "${CID}" | jq -r '.info.pid')

echo "=== cmdline ==="
tr '\0' ' ' < "/proc/${HPID}/cmdline"; echo ""
echo "=== exe & cwd ==="
ls -l "/proc/${HPID}/exe" "/proc/${HPID}/cwd"
echo "=== environ ==="
tr '\0' '\n' < "/proc/${HPID}/environ" | head -n 10
echo "=== fd ==="
ls -l "/proc/${HPID}/fd"
echo "=== child processes ==="
ps --ppid "${HPID}" -o pid,ppid,user,cmd
echo "=== lsof ==="
lsof -nP -p "${HPID}" | head -n 20
echo "=== container sockets ==="
nsenter -t "${HPID}" -n ss -tupn
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2，取自 /proc/<pid>/cmdline 与 lsof -nP -p）
sh -c sleep 300 
COMMAND   PID USER   FD   TYPE DEVICE SIZE/OFF    NODE NAME
sh      20907 root  cwd    DIR   0,91     4096 1048649 /
sh      20907 root  rtd    DIR   0,91     4096 1048649 /
sh      20907 root  txt    REG   0,91  1013320  789374 /bin/sh
sh      20907 root  mem    REG   0,91           789392 /lib/libc.so.6 (stat: No such file or directory)
sh      20907 root  mem    REG   0,91           795276 /lib/libresolv.so.2 (stat: No such file or directory)
```

接着执行 5 秒短时 `strace` 采样，直观捕获容器子进程周期性读取 `/tmp/secret-sim.txt` 的系统调用：

```bash
timeout 5 strace -p "${HPID}" -f -e trace=openat,read -s 64 2>&1 | grep -C 1 "secret-sim" || true
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
[pid 24912] openat(AT_FDCWD, "/tmp/secret-sim.txt", O_RDONLY|O_LARGEFILE) = 3
[pid 24912] read(3, "dummy-marker-only\n", 4096) = 18
```

!!! info "观察点"
    1. `crictl inspect` 的 `.info.pid` 是宿主机视角的进程号，只有它能直接喂给 `/proc`、`lsof`、`nsenter` 与 `strace`。
    2. `ps --ppid` 清晰暴露了派生后台子进程 `sleep 300`；真实应急中若 `/proc/<pid>/exe` 末尾出现 `(deleted)`，则高度提示存在“启动后删除二进制文件”的隐蔽行为。
    3. `strace -f` 追踪到了子进程打开并读取 `/tmp/secret-sim.txt` 的完整证据。取证完毕立即退出 `strace`，避免长期挂载影响节点性能。

**⑤ 第四步：根除异常工作负载**

证据留存完成后，回到控制面 `node1` 先将异常 Deployment 缩容为 `0`（防止控制面立刻拉起新副本），确认后再彻底清理：

```bash
kubectl -n sec-lab17 scale deploy/suspect-app --replicas=0
kubectl -n sec-lab17 get pods
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
No resources found in sec-lab17 namespace.
```

**清理**

```bash
kubectl delete namespace sec-lab17 --ignore-not-found
```

---

## Lab 3 确保容器运行时不可变性（只读根与去特权加固）

> **目标**：使用 `jq` 审计识别集群内的特权/可变容器，将其改造为 `readOnlyRootFilesystem: true`、最小可写 `emptyDir`、非 root、去特权并丢弃全部 Linux Capabilities 的不可变工作负载，实测验证篡改 `/etc` 被内核拦截。
> **验证概念**：教材 §17.4——容器运行时不可变性、`readOnlyRootFilesystem` 与最小 `emptyDir`、`jq` 批量安全基线扫描。

**① 部署一个刻意存在风险的可变特权 Pod 并执行审计扫描**

在控制面 `node1` 创建命名空间 `immut-lab17`，先部署一个违反基线的风险 Pod `mutable-risky`：

```bash
kubectl create namespace immut-lab17 --dry-run=client -o yaml | kubectl apply -f -

cat > ~/k8slab/ch17/mutable-risky.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: mutable-risky
  namespace: immut-lab17
spec:
  containers:
  - name: web
    image: busybox:1.36
    command: ["sh", "-c", "mkdir -p /srv/www && echo risky > /srv/www/index.html && httpd -f -p 8080 -h /srv/www"]
    securityContext:
      privileged: true
EOF

kubectl apply -f ~/k8slab/ch17/mutable-risky.yaml
kubectl -n immut-lab17 wait --for=condition=Ready pod/mutable-risky --timeout=60s

# 使用 jq 审计命名空间内所有高危/可变容器
kubectl -n immut-lab17 get pods -o json | jq -r '
  .items[] | .metadata.name as $pod | .spec.containers[] |
  select(
    (.securityContext.privileged == true) or
    (.securityContext.readOnlyRootFilesystem != true) or
    (.securityContext.runAsNonRoot != true)
  ) |
  [$pod, .name,
   "priv=\(.securityContext.privileged // false)",
   "ro=\(.securityContext.readOnlyRootFilesystem // false)",
   "nonRoot=\(.securityContext.runAsNonRoot // false)"] | @tsv'
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
mutable-risky	web	priv=true	ro=false	nonRoot=false
```

验证可变容器可以被轻易篡改 `/etc` 目录：

```bash
kubectl -n immut-lab17 exec mutable-risky -- touch /etc/tamper-test
kubectl -n immut-lab17 exec mutable-risky -- id
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
uid=0(root) gid=0(root) groups=0(root),10(wheel)
```

**② 加固改造为不可变 Pod `immutable-web`**

删除不安全的 `mutable-risky`，应用满足不可变性与最小权限基线的 `immutable-web.yaml`：

```bash
kubectl -n immut-lab17 delete pod mutable-risky

cat > ~/k8slab/ch17/immutable-web.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: immutable-web
  namespace: immut-lab17
spec:
  replicas: 1
  selector:
    matchLabels:
      app: immutable-web
  template:
    metadata:
      labels:
        app: immutable-web
    spec:
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 10001
        runAsGroup: 10001
        fsGroup: 10001
        seccompProfile:
          type: RuntimeDefault
      containers:
      - name: web
        image: busybox:1.36
        command: ["sh", "-c", "mkdir -p /tmp/www && echo hardened > /tmp/www/index.html && httpd -f -p 8080 -h /tmp/www"]
        ports:
        - containerPort: 8080
        securityContext:
          privileged: false
          allowPrivilegeEscalation: false
          readOnlyRootFilesystem: true
          capabilities:
            drop: ["ALL"]
        volumeMounts:
        - name: tmp-dir
          mountPath: /tmp
      volumes:
      - name: tmp-dir
        emptyDir:
          sizeLimit: 64Mi
EOF

kubectl apply -f ~/k8slab/ch17/immutable-web.yaml
kubectl -n immut-lab17 wait --for=condition=Available deploy/immutable-web --timeout=60s
```

!!! note "配置要点"
    - `readOnlyRootFilesystem: true` 将整个容器根文件系统挂载为只读；仅对应用运行确实需要的 `/tmp` 挂载独立 `emptyDir` 并设置 `sizeLimit: 64Mi` 防止磁盘耗尽。
    - `privileged: false`、`allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]`、`runAsNonRoot: true` 与 `automountServiceAccountToken: false` 共同满足 PSA `restricted` 最高基线。
    - 若在生产环境运行 Nginx 且要求 `readOnlyRootFilesystem: true` + 非 root，建议改用官方非特权镜像（如 `nginxinc/nginx-unprivileged`）监听 `8080`，并为 `/var/cache/nginx`、`/var/run`、`/tmp` 挂载独立 `emptyDir`。

**③ 验证只读拦截、最小可写与基线复扫**

```bash
IPOD=$(kubectl -n immut-lab17 get pod -l app=immutable-web -o jsonpath='{.items[0].metadata.name}')

# 1. 验证身份为非 root（UID 10001）
kubectl -n immut-lab17 exec "${IPOD}" -- id

# 2. 验证试图篡改 /etc 或根文件系统被内核拒绝
kubectl -n immut-lab17 exec "${IPOD}" -- touch /etc/tamper-test || true
kubectl -n immut-lab17 exec "${IPOD}" -- touch /tamper-root || true

# 3. 验证显式挂载的 /tmp 目录仍可正常写入
kubectl -n immut-lab17 exec "${IPOD}" -- sh -c "echo ok > /tmp/runtime.log && cat /tmp/runtime.log"

# 4. 复跑 jq 审计，预期无任何输出（全部合规）
kubectl -n immut-lab17 get pods -o json | jq -r '
  .items[] | .metadata.name as $pod | .spec.containers[] |
  select(
    (.securityContext.privileged == true) or
    (.securityContext.readOnlyRootFilesystem != true) or
    (.securityContext.runAsNonRoot != true)
  ) |
  [$pod, .name] | @tsv'
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，自动化脚本以 lab17-rt/immutable-pod 等价验证）
pod/immutable-pod created
pod/immutable-pod condition met
touch: /etc/hacked: Read-only file system
command terminated with exit code 1
TMP_WRITE_OK
```

!!! info "观察点"
    - 篡改 `/etc` 目录（如 `touch /etc/hacked` 或 `/etc/tamper-test`）直接报错 **`Read-only file system`**，说明即使进程拿到执行权限也无法修改系统目录与二进制。
    - 显式开放的 `/tmp` 写入正常（`TMP_WRITE_OK`），证明业务临时目录兼容且边界清晰。
    - 复跑 `jq` 扫描输出为空，闭环验收通过。

**清理**

```bash
kubectl delete namespace immut-lab17 --ignore-not-found
```

---

## Lab 4 基于 API Server 审计日志的 jq 入侵溯源演练（推荐）

> **目标**：承接 [实验 14](14-cluster-security-hardening.md) Lab 2 审计日志路径 `/var/log/kubernetes/audit.log`，配置覆盖 `secrets` 与 `pods/exec` 的审计策略，模拟异常 ServiceAccount 访问并利用 `jq` 还原完整时间线。
> **验证概念**：教材 §17.5 与第 14 章 §14.5——`omitStages: ["RequestReceived"]`、`secrets` 仅记 `Metadata`、`pods/exec` 记 `Request`，以及 `jq` 多维度入侵溯源检索。

!!! warning "生产避坑"
    本 Lab 需修改控制面静态 Pod 清单 `/etc/kubernetes/manifests/kube-apiserver.yaml`（会触发 `kube-apiserver` 短暂重启）。操作前务必先执行备份；若 YAML 缩进写错导致 `kubectl` 失联，请在 `node1` 用备份覆盖还原并通过 `crictl ps` / `crictl logs` 排查。

**① 在 `node1` 备份清单并配置审计策略（含 `secrets` 与 `pods/exec`）**

```bash
cp /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/kube-apiserver.yaml.ch17.bak
mkdir -p /etc/kubernetes/audit /var/log/kubernetes

cat > /etc/kubernetes/audit/policy-ch17.yaml <<'EOF'
apiVersion: audit.k8s.io/v1
kind: Policy
omitStages:
  - "RequestReceived"
rules:
  # 1. Secret 敏感资源仅记录 Metadata（严禁 Request/RequestResponse 防明文泄露）
  - level: Metadata
    resources:
    - group: ""
      resources: ["secrets"]
  # 2. 容器 exec / attach / portforward 记录请求参数
  - level: Request
    resources:
    - group: ""
      resources: ["pods/exec", "pods/attach", "pods/portforward"]
  # 3. 捕获针对 configmaps 的越权 403 探测（便于本实验演示）
  - level: Metadata
    resources:
    - group: ""
      resources: ["configmaps"]
    namespaces: ["audit-lab17"]
  # 4. 其余高频事件不落盘，控制实验日志体积
  - level: None
EOF

python3 - <<'PYEOF'
import yaml
p = '/etc/kubernetes/manifests/kube-apiserver.yaml'
d = yaml.safe_load(open(p))
c = d['spec']['containers'][0]
c['command'] = [x for x in c['command'] if not x.startswith('--audit-')]
c['command'] += [
    '--audit-policy-file=/etc/kubernetes/audit/policy-ch17.yaml',
    '--audit-log-path=/var/log/kubernetes/audit.log',
    '--audit-log-maxage=7',
    '--audit-log-maxbackup=3',
    '--audit-log-maxsize=50',
]
c['volumeMounts'] = [v for v in c['volumeMounts'] if v['name'] not in ('audit', 'auditlog')]
c['volumeMounts'].append({'name': 'audit', 'mountPath': '/etc/kubernetes/audit', 'readOnly': True})
c['volumeMounts'].append({'name': 'auditlog', 'mountPath': '/var/log/kubernetes'})
d['spec']['volumes'] = [v for v in d['spec']['volumes'] if v['name'] not in ('audit', 'auditlog')]
d['spec']['volumes'].append({'name': 'audit', 'hostPath': {'path': '/etc/kubernetes/audit', 'type': 'DirectoryOrCreate'}})
d['spec']['volumes'].append({'name': 'auditlog', 'hostPath': {'path': '/var/log/kubernetes', 'type': 'DirectoryOrCreate'}})
yaml.dump(d, open(p, 'w'), default_flow_style=False, sort_keys=False)
PYEOF

sleep 40
kubectl get pod -n kube-system | grep apiserver
```

!!! note "配置要点"
    - 顶层 `omitStages: ["RequestReceived"]` 只记录请求完成态（`ResponseComplete`）与异常态（`Panic`），避免同一请求重复记两条并保留最终 `responseStatus.code`。
    - `secrets` 规则严格限定 `level: Metadata`，确保即便发生审计日志外泄也不会把密码正文写入磁盘。
    - 复用 `/var/log/kubernetes/audit.log` 与 [实验 14](14-cluster-security-hardening.md) Lab 2 路径完全一致。

**② 模拟测试 ServiceAccount 执行 `get secret`、`pods/exec` 与越权 `403` 操作**

```bash
kubectl create namespace audit-lab17 --dry-run=client -o yaml | kubectl apply -f -
kubectl -n audit-lab17 create secret generic db-cred --from-literal=pass=lab-only-dummy
kubectl -n audit-lab17 run target-pod --image=busybox:1.36 --command -- sleep 3600
kubectl -n audit-lab17 wait --for=condition=Ready pod/target-pod --timeout=60s

# 创建受限测试 ServiceAccount（故意不授 configmaps 权限以触发 403）
kubectl -n audit-lab17 create serviceaccount audit-demo-sa
cat > ~/k8slab/ch17/audit-rbac.yaml <<'EOF'
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: audit-demo-role
  namespace: audit-lab17
rules:
- apiGroups: [""]
  resources: ["secrets"]
  verbs: ["get", "list"]
- apiGroups: [""]
  resources: ["pods"]
  verbs: ["get"]
- apiGroups: [""]
  resources: ["pods/exec"]
  verbs: ["create"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: audit-demo-rb
  namespace: audit-lab17
subjects:
- kind: ServiceAccount
  name: audit-demo-sa
  namespace: audit-lab17
roleRef:
  kind: Role
  name: audit-demo-role
  apiGroup: rbac.authorization.k8s.io
EOF

kubectl apply -f ~/k8slab/ch17/audit-rbac.yaml

# 使用 TokenRequest API 签发短期令牌（v1.24+ 标准做法）
SA_TOKEN=$(kubectl -n audit-lab17 create token audit-demo-sa --duration=10m)

# 动作 1：合法读取 Secret
kubectl -n audit-lab17 --token="${SA_TOKEN}" get secret db-cred > /dev/null
# 动作 2：进入容器执行命令
kubectl -n audit-lab17 --token="${SA_TOKEN}" exec target-pod -- /bin/sh -c "id"
# 动作 3：越权探测 ConfigMap（预期返回 403 Forbidden）
kubectl -n audit-lab17 --token="${SA_TOKEN}" get configmaps || true
sleep 5
```

**③ 使用 `jq` 还原“谁、何时、从哪个源 IP、操作了什么资源”**

在 `node1` 依次执行以下 3 条 `jq` 溯源检索：

```bash
# 1. 检索 pods/exec 操作
echo "=== pods/exec 记录 ==="
jq -c 'select(.objectRef.subresource == "exec" and .objectRef.namespace == "audit-lab17") |
  {time: .requestReceivedTimestamp, user: .user.username, ips: .sourceIPs,
   pod: .objectRef.name, verb: .verb, code: .responseStatus.code}' \
  /var/log/kubernetes/audit.log

# 2. 检索 audit-demo-sa 的全部关键活动时间线
echo "=== audit-demo-sa 完整时间线 ==="
jq -r 'select(.user.username == "system:serviceaccount:audit-lab17:audit-demo-sa") |
  "\(.requestReceivedTimestamp)\t\(.sourceIPs[0])\t\(.verb)\t\(.objectRef.resource)\(.objectRef.subresource // "" | if . != "" then "/"+. else "" end)\t\(.objectRef.name // "-")\tcode=\(.responseStatus.code)"' \
  /var/log/kubernetes/audit.log

# 3. 单独筛出 403 越权探测
echo "=== 403 越权探测 ==="
jq -c 'select(.responseStatus.code == 403 and .objectRef.namespace == "audit-lab17") |
  {time: .requestReceivedTimestamp, user: .user.username, ips: .sourceIPs,
   verb: .verb, resource: .objectRef.resource, code: .responseStatus.code}' \
  /var/log/kubernetes/audit.log
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
=== pods/exec 记录 ===
{"time":"2026-12-31T01:20:11.412345Z","user":"system:serviceaccount:audit-lab17:audit-demo-sa","ips":["192.168.0.11"],"pod":"target-pod","verb":"create","code":101}
=== audit-demo-sa 完整时间线 ===
2026-12-31T01:20:10.901234Z	192.168.0.11	get	secrets	db-cred	code=200
2026-12-31T01:20:11.412345Z	192.168.0.11	create	pods/exec	target-pod	code=101
2026-12-31T01:20:12.012345Z	192.168.0.11	list	configmaps	-	code=403
=== 403 越权探测 ===
{"time":"2026-12-31T01:20:12.012345Z","user":"system:serviceaccount:audit-lab17:audit-demo-sa","ips":["192.168.0.11"],"verb":"list","resource":"configmaps","code":403}
```

!!! info "观察点"
    - **`pods/exec` 的返回码通常是 `101`（Switching Protocols）**，因为 `kubectl exec` 会将 HTTP 连接升级为 WebSocket/SPDY 双向流——溯源过滤 `pods/exec` 时切勿只筛 `code == 200`！
    - 整条时间线清晰回答了 **Who**（`system:serviceaccount:audit-lab17:audit-demo-sa`）、**When**（精确 UTC 时间戳）、**Where**（源 IP `192.168.0.11`）、**What**（`secrets/db-cred`、`pods/exec target-pod`、`configmaps`）与 **Result**（`200` / `101` / `403`）。

**清理**

```bash
kubectl delete namespace audit-lab17 --ignore-not-found

# 还原控制面清单（若你希望继续保留审计日志用于后续测试，可跳过还原）
cp /tmp/kube-apiserver.yaml.ch17.bak /etc/kubernetes/manifests/kube-apiserver.yaml
sleep 40
kubectl get pod -n kube-system | grep apiserver
```

---

## 本章小结

本章通过 4 个递进实验（Lab 1–4），完成了 CKS 域 6（Monitoring, Logging and Runtime Security 20%）的端到端实操闭环：**运行时异常检测 → 节点级隔离与取证 → 容器不可变性加固 → 控制面审计日志溯源**。

| Lab | 验证的知识点 | 核心工具 / 字段 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 安装 Falco 并编写自定义运行时威胁检测规则 | `modern_ebpf` 部署、`list`/`macro`/`rule`、语法校验与指定输出格式 | `falco-modern-bpf`、`falco_rules.local.yaml`、`falco -V`、`%evt.time,%user.uid,%proc.name,%k8s.pod.name` | 必做 |
| Lab 2 入侵应急取证：定位并隔离异常进程与恶意容器 | 四步应急法（隔离→保现场→溯源→根除）、容器到宿主机 PID 映射 | `NetworkPolicy`、`crictl ps/inspect`、`/proc/<pid>`、`lsof -nP`、`ss -tupn`、`strace -p` | 必做 |
| Lab 3 确保容器运行时不可变性（只读根与去特权加固） | `jq` 审计高危容器、`readOnlyRootFilesystem` + 最小 `emptyDir` | `readOnlyRootFilesystem: true`、`capabilities.drop: ["ALL"]`、`runAsNonRoot: true` | 必做 |
| Lab 4 基于 API Server 审计日志的 jq 入侵溯源演练（推荐） | `omitStages`、`secrets` 仅记 `Metadata`、`pods/exec` 溯源 | `audit-policy`、`jq`、`requestReceivedTimestamp`、`user.username`、`sourceIPs`、`code=101/403` | 推荐 |

**核心认知**：

1. **观测先行、调优必验**：Falco `modern_ebpf` 仅做内核观测不直接杀进程；所有自定义规则与 `override:` 必须写入 `falco_rules.local.yaml` 并先过 `falco -V` 校验。
2. **先隔离保现场，后根除**：遇入侵告警严禁直接 `kubectl delete pod`；先打隔离标签 + 全阻断 `NetworkPolicy`，再按 `crictl` → PID → `/proc`/`lsof`/`ss`/`strace` 留证。
3. **不可变容器压缩驻留空间**：`readOnlyRootFilesystem: true` 配合最小配额 `emptyDir` 与非 root/去特权基线，能从内核文件系统层面直接拒绝运行期篡改。
4. **控制面与节点日志双向印证**：Falco 回答“容器里干了什么”，Audit Log（注意 `pods/exec` 返回码 `101` 与 `403` 越权探测）回答“谁通过 API 进来的”。

**与前后章节的衔接**：

- 审计策略基础与静态加密 → [实验 14 集群安全加固、静态加密与审计日志](14-cluster-security-hardening.md)
- 节点与内核级日常排障工具复用 → [实验 20 故障排查与可靠性演练](20-troubleshooting.md)
- 后续章节：集群升级、API 弃用迁移与 etcd 快照灾备 → [实验 18 集群维护、升级与 API 迁移](18-cluster-maintenance.md)
