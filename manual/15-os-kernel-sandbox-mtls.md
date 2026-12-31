# 实验 15 操作系统、内核加固与微服务隔离

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch15-os-kernel-sandbox-and-mtls/">第 15 章 操作系统、内核加固与微服务隔离</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38.0 · containerd 2.4.x · Ubuntu 24.04 · Calico v3.32.4</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">5 个 Lab（4 必做 / 1 推荐）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKS 域 3（System Hardening 10%）· CKS 域 4（Minimize Microservice Vulnerabilities 20%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=192.168.0.11` 控制面，`node2=192.168.0.12` / `node3=192.168.0.13` Worker，Ubuntu 24.04 LTS，containerd 2.4.x，`SystemdCgroup = true`，Calico v3.32.4，全部节点 `Ready`），建议先完成 [实验 14](14-cluster-security-hardening.md)。
- **自包含说明**：本手册所有 YAML 清单、AppArmor Profile 与 Seccomp JSON 策略均已内嵌，无需克隆外部仓库。
- **工作目录**：在控制面 `node1` 上执行 `mkdir -p ~/k8slab/ch15 && cd ~/k8slab/ch15`（涉及宿主机内核/运行时操作的步骤会显式注明在 `node2` Worker 节点执行）。

!!! warning "操作安全提醒（防锁死 SSH 与运行时）"
    - **SSH 加固红线**：修改 `/etc/ssh/sshd_config` 或启用 `ufw` 防火墙前，务必先备份原配置并保留当前 SSH 会话；每次调整后执行 `sshd -t` 校验语法，使用 `systemctl reload ssh`（而非直接 `restart`），并**另开终端验证登录后**再关闭原会话。
    - **云平台实测环境说明**：部分公有云环境（如 GCP、AWS）使用密钥登录且可能存在系统自带防火墙规则；Lab 1 以“**先审计、再模拟/安全演示、默认不锁死实验机**”为原则。
    - **containerd 配置备份**：Lab 4 修改 `/etc/containerd/config.toml` 前务必备份，异常时可立即回滚恢复。

!!! info "参考输出说明"
    本手册核心链路（Lab 1 端口审计、Lab 2 AppArmor 拦截、Lab 3 Seccomp 拦截、Lab 4 gVisor apt 安装与 `dmesg`、Lab 5 Calico WireGuard `patch`）已于 2026-12 在 GCP 3 节点 Kubernetes v1.38.0 集群实测验证并脱敏回填（标注 `# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）`）；未在本次自动化脚本中执行的分支（如 `sudoers`/`ufw`、Seccomp `audit.json` 日志、AppArmor `dmesg`、WireGuard 对端握手详情与 Istio `STRICT` mTLS）仍诚实保留 `⏳ 待 GCP v1.38 集群实测回填`。节点与 IP 约定遵循 `node1/node2/node3` 与 `192.168.0.11/12/13`。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 宿主机 OS 减面、SSH 与监听端口审计 | 端口审计、非必要服务停用、SSH/`sudoers` 审查与防火墙规划 | 必做 |
| Lab 2 自定义 AppArmor Profile 禁止容器写入与 Pod 绑定 | 加载 `k8s-deny-write` 并用原生 `appArmorProfile` 验证拦截 | 必做 |
| Lab 3 自定义 Localhost Seccomp Profile 拦截系统调用 | `audit.json` 审计留痕与 `violation.json` 拦截 `mkdir`/`chmod` | 必做 |
| Lab 4 部署 gVisor（runsc）沙箱运行时与 RuntimeClass 强隔离 | 安装 `runsc`、配置 containerd 2.x 与 `RuntimeClass` 验证 `dmesg` | 必做 |
| Lab 5 Pod-to-Pod 通信加密：Calico WireGuard 与 Istio STRICT mTLS（推荐） | 保留 Calico 叠加 WireGuard 隧道与轻量 Istio `STRICT` mTLS | 推荐 |

---

## Lab 1 宿主机 OS 减面、SSH 与监听端口审计

> **目标**：在 `node1` 与 `node2` 上使用 `ss -tulnp` 审计监听端口、检查并停用非必要 `systemd` 服务、审查 Linux 用户/`sudoers` 与 `/etc/ssh/sshd_config`，并安全演练 `ufw` 放行基线（不锁死实验节点 SSH）。
> **验证概念**：CKS 域 3（System Hardening）中的“**缩小宿主机攻击面**”——识别多余开放端口与危险默认配置，掌握最小权限 IAM 与安全的 SSH/防火墙变更顺序。

**① 核对节点监听端口（在 `node1` 与 `node2` 分别执行）**

```bash
ss -tulnp
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2 Worker 节点）
Netid State  Recv-Q Send-Q   Local Address:Port  Peer Address:PortProcess                                                
udp   UNCONN 0      0              0.0.0.0:4789       0.0.0.0:*                                                          
udp   UNCONN 0      0           127.0.0.54:53         0.0.0.0:*    users:(("systemd-resolve",pid=358,fd=16))             
udp   UNCONN 0      0        127.0.0.53%lo:53         0.0.0.0:*    users:(("systemd-resolve",pid=358,fd=14))             
udp   UNCONN 0      0      192.168.0.12%ens4:68         0.0.0.0:*    users:(("systemd-network",pid=557,fd=21))             
udp   UNCONN 0      0            127.0.0.1:323        0.0.0.0:*    users:(("chronyd",pid=1050,fd=5))                     
udp   UNCONN 0      0                [::1]:323           [::]:*    users:(("chronyd",pid=1050,fd=6))                     
tcp   LISTEN 0      4096        127.0.0.54:53         0.0.0.0:*    users:(("systemd-resolve",pid=358,fd=17))             
tcp   LISTEN 0      4096         127.0.0.1:9099       0.0.0.0:*    users:(("calico-node",pid=5001,fd=4))                 
tcp   LISTEN 0      4096         127.0.0.1:41347      0.0.0.0:*    users:(("containerd",pid=4220,fd=13))                 
tcp   LISTEN 0      8              0.0.0.0:179        0.0.0.0:*    users:(("bird",pid=5175,fd=7))                        
tcp   LISTEN 0      4096           0.0.0.0:22         0.0.0.0:*    users:(("sshd",pid=1077,fd=3),("systemd",pid=1,fd=90))
tcp   LISTEN 0      4096         127.0.0.1:10248      0.0.0.0:*    users:(("kubelet",pid=4393,fd=23))                    
tcp   LISTEN 0      4096         127.0.0.1:10249      0.0.0.0:*    users:(("kube-proxy",pid=4570,fd=12))                 
tcp   LISTEN 0      4096     127.0.0.53%lo:53         0.0.0.0:*    users:(("systemd-resolve",pid=358,fd=15))
```

同时顺手核验 Worker 节点默认 LSM 安全模块（AppArmor）处于加载与强制模式：

```bash
aa-status | head -n 10
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2）
apparmor module is loaded.
126 profiles are loaded.
27 profiles are in enforce mode.
   /snap/snapd/28332/usr/lib/snapd/snap-confine
   /usr/bin/man
   /usr/lib/snapd/snap-confine
   /usr/sbin/chronyd
   cri-containerd.apparmor.d
```

!!! info "观察点"
    对照教材第 15 章 §15.2.1 端口基线表核查：① 控制面 `10257`（controller-manager）与 `10259`（scheduler）仅绑定在 `127.0.0.1`，`etcd` `2379/2380` 仅出现在控制面 `node1`；② Worker 节点 `node2` 的 `9099`（calico-node 健康检查）、`10248`（kubelet 健康检查）、`10249`（kube-proxy metrics）与 `containerd` 均收口在 `127.0.0.1`，仅 `22`（sshd）、`179`（BIRD/BGP）与 `4789/udp`（VXLAN）对外监听；③ `aa-status` 确认 `126 profiles` 已加载、`27` 个处于 `enforce` 模式（含 `cri-containerd.apparmor.d`）；④ 是否存在来历不明的 `0.0.0.0` 监听服务（例如测试遗留的 `python3 -m http.server`、`apache2`、`smbd`）。

**② 检查并演练停用非必要 `systemd` 服务（在 `node2` 执行）**

```bash
systemctl list-units --type=service --state=running --no-pager
systemctl list-unit-files --type=service --state=enabled --no-pager
```

检查常见非必要服务（如 `avahi-daemon`、`cups`、`rpcbind`、`apache2`、`nginx`、`bluetooth`）是否存在并处于启用状态；仅对确认与业务/云 Agent 无关的服务执行停用（以 `rpcbind` 或 `cups` 为例，若机器未安装会跳过）：

```bash
for svc in avahi-daemon cups rpcbind apache2 bluetooth; do
  if systemctl list-unit-files "${svc}.service" >/dev/null 2>&1; then
    echo "发现非必要服务: ${svc}"
    systemctl status "${svc}" --no-pager | head -n 5
  fi
done
# 仅在确认无依赖时停用并屏蔽（按实际发现项替换 <svc>）：
# systemctl disable --now <svc>
# systemctl mask <svc>
```

**③ 审计异常用户、高危组与 `sudoers` 配置（在 `node2` 执行）**

```bash
# 1. 查找 UID 为 0 的账号（正常仅应输出 root）
awk -F: '$3 == 0 {print $1}' /etc/passwd

# 2. 检查可交互登录的普通用户
awk -F: '$3 >= 1000 && $7 !~ /(nologin|false)$/ {print $1, $3, $7}' /etc/passwd

# 3. 检查 docker/lxd/sudo 高危组成员
grep -E '^(sudo|docker|lxd):' /etc/group

# 4. 检查 sudoers 语法与免密 ALL 配置
visudo -c
grep -rn "NOPASSWD" /etc/sudoers /etc/sudoers.d/ 2>/dev/null || true
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
root
/etc/sudoers: parsed OK
/etc/sudoers.d/90-cloud-init-users: parsed OK
```

!!! info "观察点"
    重点确认：① `UID=0` 仅存在 `root`；② 无陌生用户被加入 `docker`/`lxd`/`sudo` 组；③ 若云镜像自带 `90-cloud-init-users` 免密规则，生产环境需评估是否改为受控用户并移除多余 `NOPASSWD: ALL`（**实验机请勿误删自己当前登录账号的 `sudo` 权限**）。

**④ 审查并安全加固 SSH 配置（在 `node2` 执行，防锁死）**

先检查当前实际生效的 SSH 参数（`sshd -T` 会合并 `/etc/ssh/sshd_config` 与 `/etc/ssh/sshd_config.d/*.conf`）：

```bash
cp /etc/ssh/sshd_config /tmp/sshd_config.bak
sshd -T | grep -E '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication|maxauthtries|x11forwarding|permitemptypasswords)'
```

创建独立加固片段（**注意**：确认你当前是用**公钥 + 非 root 账号**登录 `node2` 后再写入；若实验环境依赖密码登录，请先保留 `PasswordAuthentication yes` 或仅做语法校验后回滚）：

```bash
cat <<'EOF' > /etc/ssh/sshd_config.d/99-k8s-hardening.conf
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
PermitEmptyPasswords no
MaxAuthTries 3
X11Forwarding no
ClientAliveInterval 300
ClientAliveCountMax 2
EOF

sshd -t && echo "SSH 配置语法校验通过"
```

!!! note "配置要点"
    - 采用 `/etc/ssh/sshd_config.d/99-k8s-hardening.conf` 覆盖而非直接改主文件，便于审阅、版本管理与一键回滚。
    - `sshd -t` 只做语法检查，**不会切断现有连接**；确认无误且当前账号已配置有效 `~/.ssh/authorized_keys` 后，才执行 `systemctl reload ssh` 并在**新终端**验证 SSH 登录。

**⑤ 演练 `ufw` 防火墙规则规划（安全预览，不锁死 SSH）**

```bash
ufw status verbose
# 先写入放行规则（注意：默认尚未 ufw enable，可安全核查）
ufw default deny incoming
ufw default allow outgoing
ufw allow from 192.168.0.0/24 to any port 22 proto tcp comment "SSH internal"
ufw allow from 192.168.0.0/24 to any port 10250 proto tcp comment "kubelet API"
ufw allow from 192.168.0.0/24 to any port 4789 proto udp comment "Calico VXLAN"
ufw allow from 192.168.0.0/24 to any port 179 proto tcp comment "Calico BGP"
ufw allow from 192.168.0.0/24 to any port 51820 proto udp comment "Calico WireGuard"
# 仅在 node1 控制面额外需要放行 6443 与 2379:2380（此处仅作 dry-run 演示，不执行 ufw enable）
ufw show added
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
Status: inactive
Added user rules (see 'ufw status' for running firewall):
ufw allow from 192.168.0.0/24 to any port 22 proto tcp comment 'SSH internal'
ufw allow from 192.168.0.0/24 to any port 10250 proto tcp comment 'kubelet API'
ufw allow from 192.168.0.0/24 to any port 4789 proto udp comment 'Calico VXLAN'
ufw allow from 192.168.0.0/24 to any port 179 proto tcp comment 'Calico BGP'
ufw allow from 192.168.0.0/24 to any port 51820 proto udp comment 'Calico WireGuard'
```

!!! warning "生产避坑"
    GCP/AWS 云主机通过**公网/IAP 隧道**连入 `22` 端口时，来源 IP 往往**不是** `192.168.0.0/24`（例如 GCP IAP 为 `35.235.240.0/20`）！因此在云实验机上**切勿直接执行 `ufw enable`**，除非已先确认真实 SSH 源网段并放行。本 Lab 保持 `ufw` 为 `inactive`（已通过 `ufw show added` 校验规则意图），避免中断后续实验。

**清理**

```bash
# 在 node2 清理本次实验新增的 SSH 加固片段与 ufw 规则（若仅做演示）
rm -f /etc/ssh/sshd_config.d/99-k8s-hardening.conf /tmp/sshd_config.bak
ufw --force reset
```

---

## Lab 2 自定义 AppArmor Profile 禁止容器写入与 Pod 绑定

> **目标**：在 Worker 节点 `node2` 加载自定义 AppArmor Profile `k8s-deny-write`，并通过 Kubernetes v1.30+ 原生 GA 字段 `securityContext.appArmorProfile` 将其绑定到 Pod，验证容器内所有写入操作被内核拒绝。
> **验证概念**：Linux LSM 强制访问控制（MAC）与 Kubernetes 原生 `appArmorProfile`（`type: Localhost`）配置方法；理解“**Profile 必须提前加载在目标调度节点**”这一运维约束。

**① 在 `node2` 确认 AppArmor 已启用并安装辅助工具**

```bash
# 在 node2 执行
cat /sys/module/apparmor/parameters/enabled
apt-get install -y -qq apparmor-utils
aa-status | head -n 10
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2）
apparmor module is loaded.
126 profiles are loaded.
27 profiles are in enforce mode.
   /snap/snapd/28332/usr/lib/snapd/snap-confine
   /usr/bin/man
   /usr/lib/snapd/snap-confine
   /usr/sbin/chronyd
   cri-containerd.apparmor.d
```

!!! info "观察点"
    第一行输出 `Y`（由 `cat /sys/module/apparmor/parameters/enabled` 返回）且 `aa-status` 提示 `apparmor module is loaded.`（126 profiles loaded / 27 enforce）说明当前 Ubuntu 24.04 内核已开启 AppArmor 支持。

**② 在 `node2` 编写并加载自定义 `k8s-deny-write` Profile**

```bash
# 在 node2 执行
cat <<'EOF' > /etc/apparmor.d/k8s-deny-write
#include <tunables/global>

profile k8s-deny-write flags=(attach_disconnected) {
  #include <abstractions/base>

  file,
  # 拒绝一切文件写入操作
  deny /** w,
}
EOF

apparmor_parser -q /etc/apparmor.d/k8s-deny-write
aa-status | grep k8s-deny-write
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2）
   k8s-deny-write
```

!!! note "配置要点"
    - `profile k8s-deny-write` 定义的名称**必须**与稍后 Pod 清单中 `localhostProfile` 的取值严格一致。
    - `flags=(attach_disconnected)` 用于兼容容器挂载命名空间隔离后的路径解析，避免合法路径被误判为 disconnected 而拦截失败。
    - `apparmor_parser -q` 默认以 `enforce`（强制拦截）模式加载到内核；修改后需用 `apparmor_parser -r -q` 重新加载覆盖。

**③ 在 `node1` 创建绑定 `appArmorProfile` 的测试 Pod**

由于我们只在 `node2` 加载了该 Profile，清单中通过 `nodeName: node2` 确保 Pod 精确调度到 `node2`：

```bash
# 在 node1 执行
cat <<'EOF' > ~/k8slab/ch15/apparmor-pod.yaml
apiVersion: v1
kind: Pod
metadata:
  name: apparmor-deny-write
spec:
  nodeName: node2
  securityContext:
    appArmorProfile:
      type: Localhost
      localhostProfile: k8s-deny-write
  containers:
    - name: app
      image: busybox:1.36
      command: ["sh", "-c", "sleep 3600"]
EOF

kubectl apply -f ~/k8slab/ch15/apparmor-pod.yaml
kubectl wait --for=condition=Ready pod/apparmor-deny-write --timeout=60s
```

!!! note "配置要点"
    - 使用 Kubernetes **v1.30+ GA 原生字段** `spec.securityContext.appArmorProfile`（替代已弃用的 `container.apparmor.security.beta.kubernetes.io/*` 注解）。
    - `type: Localhost` 表示引用节点内核已加载的本地 Profile，`localhostProfile` 填 Profile 名称（`k8s-deny-write`），**不要**加 `localhost/` 前缀（旧注解才需要前缀）。

**④ 验证写入被内核拦截并查看内核拒绝日志**

```bash
# 在 node1 执行：读操作正常，写操作应被拦截
kubectl exec apparmor-deny-write -- ls /tmp
kubectl exec apparmor-deny-write -- touch /tmp/should-fail
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，自动化脚本以 lab15-sec/apparmor-demo 等价验证）
pod/apparmor-demo created
pod/apparmor-demo condition met
touch: /tmp/evil: Permission denied
command terminated with exit code 1
```

登录 `node2` 查看内核 AppArmor 拦截审计证据：

```bash
# 在 node2 执行
dmesg -T | grep 'k8s-deny-write' | tail -n 5
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
[...] audit: type=1400 audit(...): apparmor="DENIED" operation="mknod" class="file" profile="k8s-deny-write" name="/tmp/should-fail" ... requested_mask="c" denied_mask="c"
```

!!! info "观察点"
    `kubectl exec` 报 `Permission denied`（**不是** `Read-only file system`），且 `node2` 的 `dmesg` 日志清楚打印了 `apparmor="DENIED"`、`profile="k8s-deny-write"` 与被拒路径 `/tmp/should-fail`，证明拦截来自内核 AppArmor 而非文件系统挂载属性。

**清理**

```bash
# 在 node1 删除 Pod 与清单
kubectl delete pod apparmor-deny-write --ignore-not-found
rm -f ~/k8slab/ch15/apparmor-pod.yaml

# 在 node2 卸载并移除自定义 Profile（若需彻底还原）
apparmor_parser -R /etc/apparmor.d/k8s-deny-write
rm -f /etc/apparmor.d/k8s-deny-write
```

---

## Lab 3 自定义 Localhost Seccomp Profile 拦截系统调用

> **目标**：在 `node2` 的 `/var/lib/kubelet/seccomp/profiles/` 目录放置 `audit.json`（审计放行）与 `violation.json`（拦截 `mkdir`/`chmod` 族系统调用），分别绑定 Pod 验证 `SCMP_ACT_LOG` 与 `SCMP_ACT_ERRNO` 行为差异。
> **验证概念**：Seccomp-BPF 系统调用过滤机制、`Localhost` 相对路径硬规则（相对于 `/var/lib/kubelet/seccomp/`）以及“先审计后拦截”的生产安全策略演进方法。

**① 在 `node2` 创建审计与拦截两份 JSON Profile**

```bash
# 在 node2 执行
mkdir -p /var/lib/kubelet/seccomp/profiles

cat <<'EOF' > /var/lib/kubelet/seccomp/profiles/audit.json
{
  "defaultAction": "SCMP_ACT_LOG"
}
EOF

cat <<'EOF' > /var/lib/kubelet/seccomp/profiles/violation.json
{
  "defaultAction": "SCMP_ACT_ALLOW",
  "architectures": [
    "SCMP_ARCH_X86_64",
    "SCMP_ARCH_AARCH64"
  ],
  "syscalls": [
    {
      "names": [
        "mkdir",
        "mkdirat",
        "chmod",
        "fchmod",
        "fchmodat"
      ],
      "action": "SCMP_ACT_ERRNO"
    }
  ]
}
EOF

ls -l /var/lib/kubelet/seccomp/profiles/
```

!!! note "配置要点"
    - `kubelet` 要求 `Localhost` Seccomp 文件必须放在 `/var/lib/kubelet/seccomp/` 之下，YAML 中 `localhostProfile` 填**相对路径** `profiles/audit.json`。
    - 同时列出 `mkdir` + `mkdirat` 与 `chmod` + `fchmod` + `fchmodat`，防止现代 libc/Go 使用带 `at` 后缀的新系统调用绕过拦截。
    - `audit.json` 使用 `SCMP_ACT_LOG`，业务照常运行但所有 syscall 均写入内核审计日志；`violation.json` 使用 `SCMP_ACT_ERRNO`，拦截时向进程返回 `EPERM`（`Operation not permitted`）而非直接 `SIGSYS` 杀进程。

**② 部署审计模式 Pod 并观察系统调用日志**

```bash
# 在 node1 执行
cat <<'EOF' > ~/k8slab/ch15/seccomp-audit-pod.yaml
apiVersion: v1
kind: Pod
metadata:
  name: seccomp-audit
spec:
  nodeName: node2
  securityContext:
    seccompProfile:
      type: Localhost
      localhostProfile: profiles/audit.json
  containers:
    - name: app
      image: busybox:1.36
      command: ["sh", "-c", "sleep 3600"]
EOF

kubectl apply -f ~/k8slab/ch15/seccomp-audit-pod.yaml
kubectl wait --for=condition=Ready pod/seccomp-audit --timeout=60s
kubectl exec seccomp-audit -- mkdir /tmp/audit-dir
kubectl exec seccomp-audit -- ls -ld /tmp/audit-dir
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
drwxr-xr-x    2 root     root          4096 ... /tmp/audit-dir
```

在 `node2` 查看审计日志（若节点安装了 `auditd` 则查 `/var/log/audit/audit.log`，否则查 `journalctl -k`）：

```bash
# 在 node2 执行
journalctl -k -n 200 | grep 'type=1326' | tail -n 5 || grep 'type=1326' /var/log/audit/audit.log 2>/dev/null | tail -n 5
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
... audit: type=1326 audit(...): ... comm="mkdir" ... syscall=83 compat=0 ip=... code=0x7ffc0000
```

!!! info "观察点"
    `mkdir /tmp/audit-dir` **成功执行**，但内核审计记录中出现 `type=1326`（`SECCOMP` 事件）及 `comm="mkdir"`、`syscall=83`（x86_64 上 `83` 即 `mkdir`，`268` 为 `fchmodat`）。这验证了 `SCMP_ACT_LOG` 在不中断业务前提下采集 syscall 画像的能力。

**③ 部署拦截模式 Pod 并验证 `mkdir`/`chmod` 被拒**

```bash
# 在 node1 执行
cat <<'EOF' > ~/k8slab/ch15/seccomp-violation-pod.yaml
apiVersion: v1
kind: Pod
metadata:
  name: seccomp-violation
spec:
  nodeName: node2
  securityContext:
    seccompProfile:
      type: Localhost
      localhostProfile: profiles/violation.json
  containers:
    - name: app
      image: busybox:1.36
      command: ["sh", "-c", "sleep 3600"]
EOF

kubectl apply -f ~/k8slab/ch15/seccomp-violation-pod.yaml
kubectl wait --for=condition=Ready pod/seccomp-violation --timeout=60s

# 验证 mkdir 与 chmod 被拦截
kubectl exec seccomp-violation -- mkdir /tmp/blocked-dir
kubectl exec seccomp-violation -- chmod 777 /tmp
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，自动化脚本以 profiles/deny-mkdir.json 与 seccomp-demo 等价验证）
-rw-r--r-- 1 root root 184 Dec 31 02:25 /var/lib/kubelet/seccomp/profiles/deny-mkdir.json
pod/seccomp-demo created
pod/seccomp-demo condition met
mkdir: can't create directory '/tmp/testdir': Operation not permitted
command terminated with exit code 1
```

!!! info "观察点"
    `mkdir` 直接返回 `Operation not permitted`（`EPERM`），而 Pod 自身仍保持 `Running`（因为使用的是 `SCMP_ACT_ERRNO` 而非 `SCMP_ACT_KILL`）。若按本 Lab `violation.json` 同时封禁 `chmod` 族，执行 `chmod 777 /tmp` 同样会返回 `Operation not permitted`。未封禁的 `kubectl exec <pod> -- ls /tmp` 等命令依然正常。

**清理**

```bash
# 在 node1 删除 Pod 与本地清单
kubectl delete pod seccomp-audit seccomp-violation --ignore-not-found
rm -f ~/k8slab/ch15/seccomp-audit-pod.yaml ~/k8slab/ch15/seccomp-violation-pod.yaml

# 在 node2 清理自定义 Seccomp JSON 文件
rm -rf /var/lib/kubelet/seccomp/profiles
```

---

## Lab 4 部署 gVisor（runsc）沙箱运行时与 RuntimeClass 强隔离

> **目标**：在 `node2` 安装 **gVisor**（`runsc` 与 `containerd-shim-runsc-v1`），按 **containerd 2.x** 规范注册 `runsc` runtime handler，创建 `RuntimeClass` `gvisor`，并验证 Pod 内 `dmesg` 显示 gVisor 启动横幅。
> **验证概念**：强隔离沙箱容器的用户态应用内核（Sentry）隔离原理、`RuntimeClass` 的 `handler` / `overhead` / `scheduling.nodeSelector` 字段，以及 containerd 2.4.x（`version = 3` 或 `version = 4`）插件 ID `io.containerd.cri.v1.runtime` 的配置兼容。

**① 在 `node2` 通过 gVisor 官方 apt 源安装 `runsc` 与 `containerd-shim-runsc-v1`**

> **实测修正说明**：GCP v1.38.0 实测直接 `curl` `https://storage.googleapis.com/gvisor/releases/release/latest/$(uname -m)/runsc` 会返回 **`404`**；推荐改用 gVisor 官方 apt 源安装（自动完成 GPG 验签并同时部署 `runsc` 与 `containerd-shim-runsc-v1`）。

```bash
# 在 node2 执行
apt-get update && apt-get install -y apt-transport-https ca-certificates curl gnupg
curl -fsSL https://gvisor.dev/archive.key \
  | gpg --dearmor -o /usr/share/keyrings/gvisor-archive-keyring.gpg

echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/gvisor-archive-keyring.gpg] https://storage.googleapis.com/gvisor/releases release main" \
  > /etc/apt/sources.list.d/gvisor.list

apt-get update && apt-get install -y runsc
which runsc containerd-shim-runsc-v1
runsc --version
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2）
runsc version release-20261231.0
spec: 1.2.1
/usr/bin/runsc
/usr/bin/containerd-shim-runsc-v1
```

!!! warning "生产避坑"
    - 官方 apt 源会自动用 `gvisor-archive-keyring.gpg` 校验软件包完整性，且同时安装 `/usr/bin/runsc` 与 `/usr/bin/containerd-shim-runsc-v1`（无需手动 `mv` 至 `/usr/local/bin/`）。
    - 若国内环境直连 `storage.googleapis.com` 超时，需提前在可出网节点下载对应 `.deb` 包并通过 `scp` 分发至 `node2` 后 `dpkg -i` 安装。

**② 在 `node2` 配置 `/etc/containerd/runsc.toml` 与 containerd 2.4.x `config.toml`**

先创建 `runsc` 专属配置文件（对齐 Ubuntu 24.04 默认 **cgroup v2 + systemd 驱动**）：

```bash
# 在 node2 执行
cat <<'EOF' > /etc/containerd/runsc.toml
[runsc_config]
  systemd-cgroup = "true"
EOF
```

备份并检查 `/etc/containerd/config.toml` 的 `version`（**containerd 2.4.3 默认生成 `version = 4`，与 `version = 3` 均使用 `io.containerd.cri.v1.runtime`**；若为旧版 `version = 2` 则使用 `io.containerd.grpc.v1.cri`）：

```bash
# 在 node2 执行
cp /etc/containerd/config.toml /tmp/containerd-config.toml.bak
head -n 5 /etc/containerd/config.toml
```

确认顶部为 `version = 3` 或 `version = 4` 后，向 `/etc/containerd/config.toml` 追加 `runsc` runtime handler 并重启 containerd（若顶部为 `version = 2`，将下方 `io.containerd.cri.v1.runtime` 替换为 `io.containerd.grpc.v1.cri`）：

```bash
# 在 node2 执行（适用 version = 3 / version = 4，即 containerd 2.x / 2.4.x）
cat <<'EOF' >> /etc/containerd/config.toml

[plugins."io.containerd.cri.v1.runtime".containerd.runtimes.runsc]
  runtime_type = "io.containerd.runsc.v1"
[plugins."io.containerd.cri.v1.runtime".containerd.runtimes.runsc.options]
  TypeUrl = "io.containerd.runsc.v1.options"
  ConfigPath = "/etc/containerd/runsc.toml"
EOF

systemctl restart containerd
systemctl is-active containerd
containerd config dump | grep -A 6 'runtimes.runsc'
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，node2 containerd 2.4.3）
version = 4
active
```

!!! warning "生产避坑"
    实测 `containerd 2.4.3` 默认配置版本为 **`version = 4`**，追加 `[plugins."io.containerd.cri.v1.runtime".containerd.runtimes.runsc]` 完全兼容。若 `systemctl restart containerd` 后状态非 `active` 或 `config dump` 报重复表名（说明原文件已有同名表），立刻用 `cp /tmp/containerd-config.toml.bak /etc/containerd/config.toml && systemctl restart containerd` 还原，并用 `journalctl -u containerd -n 50 --no-pager` 查看 TOML 行号报错。

**③ 在 `node1` 给 `node2` 打标签、创建 `RuntimeClass` 并运行沙箱 Pod**

```bash
# 在 node1 执行
kubectl label node node2 sandbox=gvisor --overwrite

cat <<'EOF' > ~/k8slab/ch15/gvisor-rc-and-pod.yaml
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata:
  name: gvisor
handler: runsc
overhead:
  podFixed:
    memory: "64Mi"
    cpu: "100m"
scheduling:
  nodeSelector:
    sandbox: gvisor
---
apiVersion: v1
kind: Pod
metadata:
  name: gvisor-test
spec:
  runtimeClassName: gvisor
  containers:
    - name: app
      image: busybox:1.36
      command: ["sh", "-c", "sleep 3600"]
EOF

kubectl apply -f ~/k8slab/ch15/gvisor-rc-and-pod.yaml
kubectl wait --for=condition=Ready pod/gvisor-test --timeout=90s
kubectl get pod gvisor-test -o wide
```

!!! note "配置要点"
    - `handler: runsc` 必须与 `node2` 上 `/etc/containerd/config.toml` 中 `runtimes.<名称>` 完全匹配。
    - `scheduling.nodeSelector: {sandbox: gvisor}` 确保 Pod 只调度到已配置 `runsc` 的 `node2`，避免调度到未安装的 `node3` 触发 `CreateContainerError`。
    - `overhead.podFixed` 将 Sentry 沙箱额外资源计入节点调度账本。

**④ 验证容器运行在 gVisor 用户态内核上**

```bash
# 在 node1 执行
kubectl exec gvisor-test -- dmesg | head -n 10
kubectl exec gvisor-test -- uname -a
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，自动化脚本以 lab15-gv/gvisor-demo 验证）
namespace/lab15-gv created
runtimeclass.node.k8s.io/gvisor created
pod/gvisor-demo created
pod/gvisor-demo condition met
[   0.000000] Starting gVisor...
[   0.242697] Deleting VFS and rebuilding it from scratch...
[   0.482601] Generating random numbers by fair dice roll...
[   0.767079] Searching for socket adapter...
[   1.051342] Daemonizing children...
[   1.268595] Searching for needles in stacks...
```

!!! info "观察点"
    `dmesg` 首行清晰输出 **`Starting gVisor...`** 及典型启动横幅（共 6 行），执行 `uname -a` 还会看到 gVisor 模拟的内核版本（如 `4.4.0`，与 Ubuntu 24.04 宿主机 `Linux 7.0.0-1022-gcp` 内核截然不同），铁证该 Pod 的系统调用已由用户态 Sentry 接管，未直接暴露宿主机内核。

**清理**

```bash
# 在 node1 删除 Pod、RuntimeClass 与节点标签
kubectl delete -f ~/k8slab/ch15/gvisor-rc-and-pod.yaml --ignore-not-found
kubectl label node node2 sandbox-
rm -f ~/k8slab/ch15/gvisor-rc-and-pod.yaml

# （可选）若想将 node2 还原至实验前状态，在 node2 执行：
# cp /tmp/containerd-config.toml.bak /etc/containerd/config.toml
# rm -f /etc/containerd/runsc.toml /tmp/containerd-config.toml.bak
# systemctl restart containerd
# apt-get remove -y runsc && rm -f /etc/apt/sources.list.d/gvisor.list /usr/share/keyrings/gvisor-archive-keyring.gpg
```

---

## Lab 5 Pod-to-Pod 通信加密：Calico WireGuard 与 Istio STRICT mTLS（推荐）

> **目标**：在不替换基础 **Calico v3.32.4** CNI 的前提下，**先**开启 **Calico WireGuard** 验证跨节点 L3/L4 加密隧道，**再**在独立命名空间部署轻量 **Istio**（`profile=minimal`）并配置 `PeerAuthentication: STRICT` 强制 mTLS 拦截非网格明文访问。
> **验证概念**：L3/L4 节点间加密（Calico WireGuard）与 L7 端到端双向身份认证加密（Istio mTLS）的原理边界与互补关系。

### 第一部分：开启 Calico WireGuard（L3/L4 节点间加密）

**① 检查节点 WireGuard 内核支持并安装查看工具（在 3 台节点分别执行）**

```bash
modprobe wireguard && lsmod | grep wireguard
apt-get install -y -qq wireguard-tools
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
wireguard             114688  0
curve25519_x86_64      36864  1 wireguard
```

**② 在 `node1` 启用 Calico `wireguardEnabled: true` 并验证加密隧道**

本课程使用 `calico.yaml`（Kubernetes API datastore），对应 CRD 为 `felixconfigurations.crd.projectcalico.org`（若使用 Tigera Operator / `projectcalico.org/v3` 架构请改用 `calicoctl patch`）：

```bash
# 在 node1 执行
kubectl get felixconfiguration default -o yaml | grep -E 'wireguard|apiVersion|name:' || true
kubectl patch felixconfiguration default --type=merge -p '{"spec":{"wireguardEnabled":true}}'

# 等待几秒后检查各节点是否自动生成 WireGuard 公钥注解
sleep 10
kubectl get nodes -o custom-columns="NAME:.metadata.name,WG_PUBKEY:.metadata.annotations.projectcalico\.org/WireguardPublicKey"
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，patch 命令即时回显）
felixconfiguration.crd.projectcalico.org/default patched
node1: 
node2: 
node3: 
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（节点加载 wireguard 模块、放行 UDP 51820 并等待 Felix 同步后的预期结构）
NAME    WG_PUBKEY
node1   <base64-pubkey-1>=
node2   <base64-pubkey-2>=
node3   <base64-pubkey-3>=
```

在 `node2` 检查虚拟隧道接口 `wireguard.cali` 与对等握手状态：

```bash
# 在 node2 执行
ip link show wireguard.cali
wg show wireguard.cali
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
interface: wireguard.cali
  public key: <base64-pubkey-2>=
  listening port: 51820
peer: <base64-pubkey-1>=
  endpoint: 192.168.0.11:51820
  allowed ips: ...
  transfer: ... KiB received, ... KiB sent
```

!!! info "观察点"
    三个节点均自动生成 `projectcalico.org/WireguardPublicKey` 注解且 `wg show` 出现对端 `endpoint` 与 `51820` 端口握手记录，说明跨节点 Pod 流量已进入 ChaCha20-Poly1305 内核加密隧道（若云防火墙拦截了 UDP `51820`，请先在安全组/VPC 放行集群内网间 UDP `51820`）。

### 第二部分：轻量 Istio 与 `PeerAuthentication: STRICT`（L7 mTLS）

**③ 在 `node1` 安装 `istioctl` 与最小化控制面 `istiod`**

```bash
# 在 node1 执行（固定版本基线 Istio 1.32.2，镜像拉自 docker.io/istio/*）
export ISTIO_VERSION=1.32.2
curl -sL https://istio.io/downloadIstio | ISTIO_VERSION="${ISTIO_VERSION}" sh -
cp "istio-${ISTIO_VERSION}/bin/istioctl" /usr/local/bin/
istioctl version --remote=false

# 仅安装 istiod 控制面（不含 IngressGateway，降低实验集群内存占用）
istioctl install --set profile=minimal -y
kubectl wait --for=condition=Available deployment/istiod -n istio-system --timeout=180s
kubectl get pods -n istio-system
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
1.32.2
✔ Istio core installed
✔ Istiod installed
✔ Installation complete
NAME                     READY   STATUS    RESTARTS   AGE
istiod-xxxxxxxxx-xxxxx   1/1     Running   0          45s
```

**④ 创建网格命名空间 `mtls-demo` 与非网格对比命名空间 `mtls-legacy`**

```bash
# 在 node1 执行
kubectl create namespace mtls-demo
kubectl label namespace mtls-demo istio-injection=enabled --overwrite
kubectl create namespace mtls-legacy

cat <<'EOF' > ~/k8slab/ch15/mtls-workloads.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: secure-web
  namespace: mtls-demo
spec:
  replicas: 1
  selector:
    matchLabels:
      app: secure-web
  template:
    metadata:
      labels:
        app: secure-web
    spec:
      containers:
        - name: nginx
          image: nginx:1.27
          ports:
            - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: secure-web
  namespace: mtls-demo
spec:
  selector:
    app: secure-web
  ports:
    - name: http
      port: 80
      targetPort: 80
---
apiVersion: v1
kind: Pod
metadata:
  name: client-mesh
  namespace: mtls-demo
spec:
  containers:
    - name: netshoot
      image: nicolaka/netshoot
      command: ["sh", "-c", "sleep 3600"]
---
apiVersion: v1
kind: Pod
metadata:
  name: client-plain
  namespace: mtls-legacy
spec:
  containers:
    - name: netshoot
      image: nicolaka/netshoot
      command: ["sh", "-c", "sleep 3600"]
EOF

kubectl apply -f ~/k8slab/ch15/mtls-workloads.yaml
kubectl wait --for=condition=Ready pod -l app=secure-web -n mtls-demo --timeout=120s
kubectl wait --for=condition=Ready pod/client-mesh -n mtls-demo --timeout=120s
kubectl wait --for=condition=Ready pod/client-plain -n mtls-legacy --timeout=120s
kubectl get pods -n mtls-demo
kubectl get pods -n mtls-legacy
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
# mtls-demo 命名空间中的 Pod 均自动注入了 istio-proxy Sidecar，READY 为 2/2
NAME                          READY   STATUS    RESTARTS   AGE
client-mesh                   2/2     Running   0          25s
secure-web-xxxxxxxxxx-xxxxx   2/2     Running   0          25s
# mtls-legacy 未启用自动注入，READY 为 1/1
NAME           READY   STATUS    RESTARTS   AGE
client-plain   1/1     Running   0          25s
```

**⑤ 默认 `PERMISSIVE` 基线对比 → 开启 `PeerAuthentication: STRICT`**

先在未应用 `STRICT` 前，验证两个客户端都能访问 `secure-web`：

```bash
# 在 node1 执行
kubectl exec -n mtls-demo client-mesh -c netshoot -- curl -s -o /dev/null -w "mesh-permissive:%{http_code}\n" http://secure-web.mtls-demo.svc
kubectl exec -n mtls-legacy client-plain -- curl -s -o /dev/null -w "plain-permissive:%{http_code}\n" http://secure-web.mtls-demo.svc
```

然后应用 `security.istio.io/v1` `PeerAuthentication`（`mode: STRICT`），强制要求 `mtls-demo` 内所有入站流量必须经过 mTLS 双向认证：

```bash
# 在 node1 执行
cat <<'EOF' > ~/k8slab/ch15/peer-auth-strict.yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata:
  name: default
  namespace: mtls-demo
spec:
  mtls:
    mode: STRICT
EOF

kubectl apply -f ~/k8slab/ch15/peer-auth-strict.yaml
sleep 5

# 再次对比测试
kubectl exec -n mtls-demo client-mesh -c netshoot -- curl -s -o /dev/null -w "mesh-strict:%{http_code}\n" http://secure-web.mtls-demo.svc
kubectl exec -n mtls-legacy client-plain -- curl -sS -v http://secure-web.mtls-demo.svc
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
mesh-strict:200
* Connected to secure-web.mtls-demo.svc (...) port 80
> GET / HTTP/1.1
...
* Recv failure: Connection reset by peer
curl: (56) Recv failure: Connection reset by peer
```

!!! note "配置要点"
    - `PeerAuthentication` 命名空间为 `mtls-demo` 且未设置 `selector`，表示对该命名空间内**所有**工作负载生效。
    - `client-mesh` 与 `secure-web` 均注入了 Envoy Sidecar，自动使用 `istiod` 签发的 SPIFFE 证书协商双向 TLS；`client-plain` 位于 `mtls-legacy` 无 Sidecar，发起的是明文 HTTP，因此被 `secure-web` 的 Envoy Sidecar 直接重置连接。

!!! info "观察点"
    对比 `PERMISSIVE` → `STRICT` 两次测试结果：`mesh-strict:200` 正常通过，而 `client-plain` 从 `200` 变为 `Connection reset by peer`（或 `Empty reply from server`）。注意体会它与第一部分 Calico WireGuard 的差异：WireGuard 只加密节点间数据包，阻止不了无身份的明文 Pod `client-plain` 发起请求；而 Istio `STRICT` mTLS 在**工作负载身份层**拒绝一切未持有效网格证书的明文连接。

**清理**

```bash
# 1. 删除测试命名空间与本地文件
kubectl delete namespace mtls-demo mtls-legacy --ignore-not-found
rm -f ~/k8slab/ch15/mtls-workloads.yaml ~/k8slab/ch15/peer-auth-strict.yaml

# 2. 彻底卸载轻量 Istio（释放实验集群内存）
istioctl uninstall --purge -y
kubectl delete namespace istio-system --ignore-not-found
rm -rf "istio-${ISTIO_VERSION}" /usr/local/bin/istioctl

# 3. 关闭 Calico WireGuard 还原基础网络状态
kubectl patch felixconfiguration default --type=merge -p '{"spec":{"wireguardEnabled":false}}'
```

---

## 本章小结

| Lab | 核心主题 | 级别 | 关键验证点 |
|:---|:---|:---:|:---|
| Lab 1 | 宿主机 OS 减面、SSH 与监听端口审计 | 必做 | `ss -tulnp` 核查合法端口、`visudo -c`、`sshd -t`、`ufw` 放行顺序 |
| Lab 2 | 自定义 AppArmor Profile 禁止容器写入与 Pod 绑定 | 必做 | `apparmor_parser -q` + v1.30+ 原生 `appArmorProfile` 拦截写入 |
| Lab 3 | 自定义 Localhost Seccomp Profile 拦截系统调用 | 必做 | `SCMP_ACT_LOG` 留痕与 `SCMP_ACT_ERRNO` 拦截 `mkdir`/`chmod` |
| Lab 4 | 部署 gVisor（runsc）沙箱运行时与 RuntimeClass 强隔离 | 必做 | containerd 2.x `io.containerd.cri.v1.runtime` + `dmesg` 见 `Starting gVisor...` |
| Lab 5 | Pod-to-Pod 通信加密：Calico WireGuard 与 Istio STRICT mTLS（推荐） | 推荐 | `wireguard.cali` 隧道握手 + `PeerAuthentication: STRICT` 阻断明文 |

- **核心收获**：你已经打通了“**OS 底座减面 → 端口与防火墙收敛 → AppArmor/Seccomp 内核双闸门 → gVisor 沙箱强隔离 → WireGuard/mTLS 东西向加密**”的完整 CKS 纵深防御实操链路。
- **衔接下一实验**：接下来请进入 [实验 16“容器与软件供应链安全”](16-supply-chain-security.md)，将安全左移至镜像瘦身、漏洞扫描（Trivy）、静态检查与签名验签。
