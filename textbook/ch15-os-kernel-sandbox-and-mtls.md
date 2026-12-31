# 第 15 章 操作系统、内核加固与微服务隔离

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA） · containerd 2.4.x · Ubuntu 24.04</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">6 学时（理论 3h + 实验 3h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch14-cluster-security-hardening-and-cis/">第 14 章 集群安全加固与 CIS 合规</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/15-os-kernel-sandbox-mtls/">实验 15 操作系统、内核加固与微服务隔离</a>（Lab 1–5）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKS 域 3（System Hardening 10%）· CKS 域 4（Minimize Microservice Vulnerabilities 20%）</span></div>
</div>

> 第 14 章把 Kubernetes 控制面、etcd 与 `kubelet` 的配置防线收紧了，但容器归根结底是运行在宿主机 Linux 内核上的进程。只要宿主机多开了一个危险端口、容器逃逸后摸到共享内核，或者东西向流量在节点之间明文裸奔，上层 RBAC 与准入控制就会被“绕后突破”。本章下沉到**操作系统减面、端口与防火墙收敛、Linux 内核强制访问控制（AppArmor / Seccomp）、强隔离沙箱运行时（`gVisor` / `Kata Containers`）与 Pod-to-Pod 东西向加密（Calico WireGuard + Istio `STRICT` mTLS）**，建立从宿主机底座到微服务通信的全栈隔离边界。配套 [实验 15“操作系统、内核加固与微服务隔离”](../manual/15-os-kernel-sandbox-mtls.md) Lab 1–5；全章基于 **Kubernetes v1.38.0 · containerd 2.4.x · Ubuntu 24.04 LTS · Calico v3.32.4**。

## 学习目标

学完本章，你应该能够：

1. 制定宿主机操作系统减面清单，完成非必要 `systemd` 服务停用、软件包清理、Linux 用户/组与 `sudoers` 最小化、SSH 安全加固及内核 `sysctl` 基线收敛
2. 使用 `ss -tulnp` 审计控制面与 Worker 节点监听端口，区分合法 Kubernetes 端口与多余暴露面，并基于 `ufw` / `iptables` 设计不误锁业务与 SSH 的主机防火墙基线
3. 解释 Linux 内核安全模块 **AppArmor** 与系统调用过滤器 **Seccomp** 的拦截机制，熟练使用 Kubernetes v1.30+ 原生 GA 字段 `securityContext.appArmorProfile` 与 `seccompProfile`（`RuntimeDefault` / `Localhost`）绑定自定义策略
4. 阐述共享内核容器在不可信多租户场景下的逃逸风险，完成 `gVisor`（`runsc`）与 `Kata Containers` 的架构选型，并掌握 `containerd` 2.x 与 `RuntimeClass` `handler` 配置链路
5. 在保留 **Calico v3.32.4** 基础集群的前提下，理解 **Calico WireGuard**（L3/L4 节点间加密）与 **Istio `PeerAuthentication: STRICT`**（L7 mTLS 双向认证）的原理、边界与部署取舍，并能与 **Cilium Transparent Encryption** 进行架构对照
6. 独立排查 AppArmor/Seccomp 误杀系统调用以及 `RuntimeClass` 未注册导致的 `CreateContainerError` 等生产故障

---

## 15.1 宿主机操作系统减面与最小权限 IAM

纵深防御的第一条原则是**缩小攻击面（Minimize Attack Surface）**。一台承载 Kubernetes 节点的 Ubuntu 24.04 服务器，其唯一职责是稳定运行容器运行时、`kubelet`、CNI 插件及经审批的系统守护进程。任何与容器承载无关的软件、服务、特权账户或远程登录入口，都是在替攻击者准备“立足点（Foothold）”与“提权跳板（Privilege Escalation Path）”。

### 15.1.1 停用多余 `systemd` 服务与卸载多余软件包

传统通用 Linux 镜像往往预装了面向桌面或传统运维的服务与工具，例如：

- **非必要网络监听服务**：`apache2`、`nginx`（宿主机层）、`smbd`（Samba）、`avahi-daemon`（mDNS 广播）、`cups`（打印服务）、`rpcbind` / `nfs-server`（无 NFS 需求时）、`bluetooth`；
- **非必要排查与编译工具**：生产节点上长期保留 `gcc`、`make`、多版本 `curl`/`wget`/`nc`（netcat）、`tcpdump`、`telnet` 会显著降低攻击者在宿主机上编译内核提权漏洞（Exploit）或横向渗透的成本；
- **容器镜像与运行时职责混淆**：不要在同一台生产节点同时长期运行 `dockerd` 与 `containerd` 双套守护进程，除非经过明确评估（例如专用构建机）；否则 `docker.sock` 暴露面等同于宿主机 root 权限。

清理遵循**先停用观察、再彻底卸载或屏蔽（mask）**的安全顺序：

```bash
# 仅作验证概念示例：查看当前运行中且开机自启的系统服务
systemctl list-units --type=service --state=running
systemctl list-unit-files --type=service --state=enabled

# 对确认无依赖的非必要服务执行停用 + 屏蔽（prevent dbus/socket 意外拉起）
systemctl disable --now <service-name>
systemctl mask <service-name>
```

!!! warning "生产避坑"
    不要盲目批量卸载系统基础包或停用 `sshd`、`systemd-journald`、`systemd-resolved`、`containerd`、`kubelet`、`chrony`/`systemd-timesyncd`（时间同步失漂移会直接触发 TLS 证书校验失败与 etcd 选举抖动）。变更前应先确认云厂商 Agent（如云监控、元数据服务客户端）依赖关系，并在单台 Worker 节点上 `cordon` 后灰度验证。

### 15.1.2 Linux 用户、组与 `sudoers` 最小化

宿主机身份与访问管理（IAM）的目标是：**日常运维用个人低权账号，提权行为留痕且受限，彻底消除共享 root 与僵尸账号**。

核心核查维度如下：

1. **审计 `/etc/passwd` 与 `/etc/group`**：
   - 检查是否存在除 `root` 以外 `UID=0` 的隐藏超管账号（`awk -F: '$3 == 0 {print $1}' /etc/passwd`）；
   - 将无需交互登录的系统服务账号 Shell 设为 `/usr/sbin/nologin` 或 `/bin/false`；
   - 清理离职人员账号或已废弃项目测试账号（`userdel -r <user>`，先备份必要文件）；
   - 确认 `docker`、`lxd`、`sudo`、`wheel` 等高危用户组中没有多余成员——加入 `docker` 或 `lxd` 组等同于免密获取宿主机 root。
2. **收紧 `/etc/sudoers` 与 `/etc/sudoers.d/`**：
   - 禁止滥用 `NOPASSWD: ALL`（自动化运维若确需免密，应精确限制到绝对路径命令白名单，且避免授权 `vi`、`less`、`find`、`python3` 等可轻易 Shell 逃逸的程序）；
   - 任何修改务必使用 `visudo` 或 `visudo -c -f /etc/sudoers.d/<file>` 做语法校验，防止语法错误导致所有 `sudo` 会话失效。
3. **保护关键权限文件**：
   - `/etc/passwd` 为 `644`、`/etc/shadow` 为 `640`（或 `000`/`600`，属主 `root:shadow`）、`/etc/ssh/sshd_config` 为 `600`。

### 15.1.3 SSH 安全加固（`/etc/ssh/sshd_config`）

SSH 是生产节点最常暴露在扫描器面前的远程管理入口。生产基线（对齐 Ubuntu 24.04 OpenSSH 9.x）建议在 `/etc/ssh/sshd_config.d/99-hardening.conf` 中集中覆盖以下配置：

| 参数 | 加固推荐值 | 安全目的 |
|---|---|---|
| `PermitRootLogin` | `no` | 禁止 root 直接远程登录，强制经由个人低权账号登录后再 `sudo`，确保操作可审计溯源 |
| `PasswordAuthentication` | `no` | 关闭密码认证，杜绝暴力破解与弱口令风险 |
| `KbdInteractiveAuthentication` | `no` | 关闭键盘交互认证（旧版为 `ChallengeResponseAuthentication`），堵住 PAM 旁路密码认证 |
| `PubkeyAuthentication` | `yes` | 仅允许 SSH 公钥（优先 `ed25519` 或 ≥3072 位 `rsa`）登录 |
| `PermitEmptyPasswords` | `no` | 显式禁止空密码账户登录 |
| `AllowUsers` / `AllowGroups` | `opsadmin`（按需） | 严格限定允许 SSH 登录的用户或组白名单 |
| `MaxAuthTries` | `3` | 限制单次连接最大认证尝试次数 |
| `ClientAliveInterval` / `ClientAliveCountMax` | `300` / `2` | 空闲 10 分钟自动断开僵尸会话，减少会话劫持窗口 |
| `X11Forwarding` / `AllowTcpForwarding` | `no` / `no` | 关闭不必要的图形与端口转发隧道（若运维需经跳板机 `-L` 转发，仅在跳板机受控放行） |

!!! abstract "核心认知"
    加固 SSH 的黄金铁律是**“保留现有会话、新建终端验证、通过后再断开”**。修改配置后必须先运行 `sshd -t` 校验语法，再 `systemctl reload ssh`（使用 `reload` 而非直接 `restart`，避免切断当前排障连接），并另开终端确认公钥 + `sudo` 登录后才能关闭原会话。

### 15.1.4 内核 `sysctl` 安全基线

在满足 Kubernetes 网络前提（`net.ipv4.ip_forward = 1`、`net.bridge.bridge-nf-call-iptables = 1`）的基础上，可以通过 `/etc/sysctl.d/99-k8s-hardening.conf` 收紧一组高性价比的 Linux 内核防探测与防提权参数：

```text
# 限制非特权用户读取内核日志（避免泄露内核地址与敏感信息）
kernel.dmesg_restrict = 1
# 隐藏 /proc/kallsyms 中的内核符号地址，增加内核漏洞利用（KASLR 绕过）难度
kernel.kptr_restrict = 2
# 限制进程 ptrace 调试关系（1=仅允许父子进程 ptrace，防同用户恶意进程附加注入）
kernel.yama.ptrace_scope = 1
# 禁止非特权用户使用 eBPF，防止恶意容器/进程加载探测或篡改 BPF 程序
kernel.unprivileged_bpf_disabled = 1
# 开启 SYN Cookie 防御 TCP SYN Flood
net.ipv4.tcp_syncookies = 1
# 禁止接受与发送 ICMP 重定向报文，防范中间人路由劫持
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.default.accept_redirects = 0
# 开启源路由禁用
net.ipv4.conf.all.accept_source_route = 0
# 注意：Calico 等 CNI 环境下 rp_filter 通常设为 2（宽松模式）或按 CNI 文档要求，切勿盲目设为 1
net.ipv4.conf.all.rp_filter = 2
```

!!! warning "生产避坑"
    不要照搬传统单机基线去修改 `net.ipv4.ip_forward = 0` 或强行设 `net.ipv4.conf.all.rp_filter = 1`。前者会瞬间阻断所有跨 Pod 转发；后者在非对称路由或多网卡叠加网络（如 Calico IPIP/VXLAN/WireGuard）下会直接丢弃合法回包。此外，Kubernetes 在 [第 14 章](ch14-cluster-security-hardening-and-cis.md) 中 `kubelet` 若开启 `protectKernelDefaults: true`，会强校验若干 `vm.*` 与 `kernel.*` 参数，变更前需一并核对。

---

## 15.2 节点网络暴露面收敛与端口审计

宿主机减面完成后，下一步是摸清节点正在对外监听哪些端口：**“你看不见的监听端口，就是你防御盲区里的后门。”**

### 15.2.1 使用 `ss -tulnp` 核对合法端口

相较于已过时的 `netstat`，现代 Linux 推荐使用基于 Netlink 的 `ss -tulnp`（`-t` TCP、`-u` UDP、`-l` 仅监听、`-n` 数字端口不反解、`-p` 显示进程名与 PID）：

- 若发现绑定在 `0.0.0.0` 或 `[::]` 上的陌生进程（例如临时启动的 HTTP 测试服务、未授权的 `redis`/`node_exporter`、历史遗留代理），立即溯源所属 `systemd` unit 或容器并下线；
- 若属于内部控制面指标端口（如 `kube-controller-manager` 的 `10257`、`kube-scheduler` 的 `10259`、`etcd` 指标 `2381`），务必确认其绑定地址为 `127.0.0.1` 而非全网卡（对齐第 14 章 CIS 加固要求）。

下表列出 Kubernetes v1.38 + Calico v3.32.4（VXLAN/BGP/WireGuard）标准节点的合法端口基线，用于审计对照：

| 节点角色 | 协议/端口 | 所属组件 | 放行范围建议 |
|---|---|---|---|
| 控制面 | TCP `6443` | `kube-apiserver` | 管理员堡垒机、集群所有节点及 LB |
| 控制面 | TCP `2379–2380` | `etcd` 客户端与对等节点 | **仅控制面节点间**及 `kube-apiserver`（严禁对 Worker/公网放行） |
| 控制面 | TCP `10257` / `10259` | `controller-manager` / `scheduler` | `127.0.0.1` 本地（若跨节点抓指标需 TLS + 防火墙限源） |
| 全节点 | TCP `10250` | `kubelet` API | 控制面与监控系统（禁止公网访问） |
| 全节点 | TCP `22` | `sshd` | 仅管理跳板机/内网运维网段 |
| Worker | TCP `30000–32767` | NodePort 服务范围 | 按业务需要放行（走 LB/Gateway 时可仅放行 LB 网段） |
| 全节点（Calico） | TCP `179` | BGP（Calico BIRD） | 仅集群节点间（纯 VXLAN 模式下无需放行） |
| 全节点（Calico） | UDP `4789` | VXLAN（如 GCP 推荐模式） | 仅集群节点间 |
| 全节点（Calico） | UDP `51820` / `51821` | WireGuard IPv4 / IPv6 | 开启 §15.5.2 节点间加密时仅集群节点间放行 |

### 15.2.2 主机防火墙基线（`ufw` / `iptables`）

在云安全组（Security Group / VPC Firewall）之外，宿主机本地防火墙提供了第二道网络边界（即使安全组被误改为全通，本地策略仍能守住节点核心端口）。Ubuntu 24.04 默认集成 `ufw`（底层操作 `iptables`/`nftables`）。

配置主机防火墙时必须牢记两条工程红线：

1. **先放行 SSH 与控制面关键端口，再执行 `ufw enable`**：否则启用默认拒绝入站（`default deny incoming`）的瞬间就会锁死远程管理会话；
2. **明确放行 CNI 隧道与 Pod 网段路由流量**：Calico VXLAN（UDP `4789`）、BGP（TCP `179`）以及 WireGuard（UDP `51820`）若被 `ufw` 拦截，会导致跨节点 Pod 流量全部超时、CoreDNS 失联。

```bash
# 仅作关键顺序示意（完整实验见实验 15 Lab 1）
ufw default deny incoming
ufw default allow outgoing
ufw allow from 192.168.0.0/24 to any port 22 proto tcp comment "SSH internal only"
ufw allow from 192.168.0.0/24 to any port 10250 proto tcp comment "kubelet API"
ufw allow from 192.168.0.0/24 to any port 4789 proto udp comment "Calico VXLAN"
# 核对规则无误后再启用（生产环境建议提前在控制台保留带外 VNC/Serial Console）
ufw --dry-run status
```

!!! info "排障关联"
    第 20 章排障方法论中，当新节点刚加入集群就出现 `kubectl logs`/`exec` 超时（TCP `10250`）或跨节点 `curl` 不通（UDP `4789` / TCP `179` / UDP `51820`），除检查 Calico Pod 状态外，**第一优先级就应核对 `ufw status numbered` 或 `iptables -L INPUT -n -v` 的丢包计数**。

---

## 15.3 Linux 内核强制访问控制与系统调用过滤：AppArmor 与 Seccomp

当攻击者已经通过业务漏洞（如 RCE、反序列化）在容器内拿到执行权限，宿主机减面与防火墙无法阻止他访问容器内部资源。此时必须依靠 Linux 内核提供的**纵深拦截双闸门**：**AppArmor**（管“能碰哪些文件、网络和能力”）与 **Seccomp**（管“能调用哪些内核系统调用”）。

### 15.3.1 内核防线请求拦截全景

```mermaid
flowchart TD
    app["容器内进程发起操作\n（如 open /etc/shadow 或 mkdir）"] --> sc{"Seccomp-BPF\n系统调用白名单/黑名单"}
    sc -- "命中 ERRNO / KILL" --> block1["直接拒绝系统调用\n（返回 EPERM 或终止进程）"]
    sc -- "命中 LOG" --> audit1["允许执行并写内核审计日志\n（用于基线采集与灰度）"]
    audit1 --> cap{"Linux Capabilities &\nDAC 权限检查"}
    sc -- "命中 ALLOW" --> cap
    cap -- "越权" --> block2["返回 EACCES / EPERM"]
    cap -- "通过" --> aa{"AppArmor LSM\n路径与资源强制访问控制"}
    aa -- "Enforce 模式拒绝" --> block3["内核拦截并写 DENIED 日志\n（Permission denied）"]
    aa -- "Complain 模式" --> audit2["放行但记录 ALLOWED 日志\n（策略调优期）"]
    aa -- "匹配允许规则" --> kern(["Linux 内核执行目标操作"])
    audit2 --> kern

    style app fill:#FFF3E0,stroke:#E08A3C
    style sc fill:#E8F4FD,stroke:#4A90D9
    style cap fill:#F5F5F5,stroke:#666666
    style aa fill:#E8F4FD,stroke:#4A90D9
    style kern fill:#E8F8E8,stroke:#5BA85B
    style block1 fill:#FDECEA,stroke:#D94F4F
    style block2 fill:#FDECEA,stroke:#D94F4F
    style block3 fill:#FDECEA,stroke:#D94F4F
```

> 读图要点：容器进程发起系统调用时，会**依次经过 Seccomp（系统调用入口过滤）→ DAC 与 Linux Capabilities（传统属主与特权位检查）→ AppArmor（LSM 钩子上的路径级强制访问控制）**。任一层拒绝即终止操作，只有全部放行才会真正进入内核执行逻辑；这种多层过滤使“哪怕漏过单一策略”也不会瞬间直达内核关键代码。

### 15.3.2 AppArmor 深度实战与 Kubernetes 原生字段（v1.30+ GA）

**AppArmor** 是 Ubuntu / Debian 系列默认内置的 Linux 安全模块（LSM），它通过**基于文件路径（Path-based）**的配置文件（Profile）限定进程可以读写执行哪些路径、能否发起特定网络操作或使用哪些 Capability（对比之下，RHEL/CentOS 体系默认使用基于安全标签的 SELinux）。

AppArmor 配置文件有三种核心运行模式：

- **`enforce`（强制模式）**：严格执行规则，违规操作直接被内核拒绝（返回 `Permission denied`）并记录 `apparmor="DENIED"` 审计日志；
- **`complain`（抱怨/学习模式）**：不拦截操作，仅将本该被拒绝的行为记为 `apparmor="ALLOWED"` 日志，专门用于上线新策略前的行为采集；
- **`unconfined` / `disabled`**：完全不受 AppArmor 限制。

节点侧核心运维工具：

- `aa-status`：查看内核是否启用 AppArmor，以及当前已加载的 `enforce` / `complain` Profile 列表；
- `apparmor_parser -q <profile>`：编译并加载自定义 Profile 到内核（`-r` 替换重载，`-R` 从内核卸载）。

下面是一个最小化的“禁止容器写入任意文件”自定义 AppArmor Profile 示例（位于 `/etc/apparmor.d/k8s-deny-write`）：

```text
#include <tunables/global>

profile k8s-deny-write flags=(attach_disconnected) {
  #include <abstractions/base>

  file,
  # 拒绝所有写入权限（w）
  deny /** w,
}
```

> 关键语法细节：`flags=(attach_disconnected)` 在容器环境下至关重要，因为挂载命名空间隔离后的路径可能相对于宿主机处于 disconnected 状态；缺少该标记时，AppArmor 可能对合法路径也产生误判。

**Kubernetes v1.30+ 原生字段演进（重要）**：

在早期版本（v1.29 及以前），Kubernetes 只能通过 **Beta 注解**为容器指定 AppArmor Profile；从 **v1.30 起，`securityContext.appArmorProfile` 正式晋升为 GA 原生字段**（v1.38 基线已全面采用），既可写在 **Pod 级**（`spec.securityContext`）也可写在**容器级**（`spec.containers[].securityContext`，容器级优先级更高）：

| 维度 | 旧版 Beta 注解（已弃用，仅作兼容了解） | v1.30+ GA 原生字段（推荐/考纲要求） |
|---|---|---|
| 配置位置 | `metadata.annotations` | `spec.securityContext.appArmorProfile` 或容器级 `securityContext.appArmorProfile` |
| 写法示例 | `container.apparmor.security.beta.kubernetes.io/<容器名>: localhost/k8s-deny-write` | `type: Localhost` + `localhostProfile: k8s-deny-write` |
| 准入与 Schema 校验 | 自由字符串注解，易拼写错误静默失效 | 强类型 OpenAPI Schema 校验，Pod Security Admission（PSA）原生识别 |
| 支持的 `type` 取值 | `runtime/default`、`localhost/<name>`、`unconfined` | `RuntimeDefault`、`Localhost`、`Unconfined` |

原生字段标准 YAML 片段如下：

```yaml
securityContext:
  appArmorProfile:
    type: Localhost
    localhostProfile: k8s-deny-write
```

!!! warning "生产避坑"
    1. **Profile 必须在目标调度节点提前加载**：Kubernetes 不会自动将 AppArmor Profile 下发到各 Worker 节点。若 Pod 被调度到未加载 `k8s-deny-write` 的节点，Pod 会卡在 `Blocked` / `CreateContainerError` 状态（配合 `nodeSelector` 或 DaemonSet/安全控制器分发是生产标配）。
    2. **命名一致**：`localhostProfile` 的值必须严格等于 Profile 文件内部 `profile <名称>` 声明的名称，**不是**磁盘上的文件名（尽管生产惯例建议二者保持同名）。

### 15.3.3 Seccomp 系统调用过滤与 `Localhost` 自定义 Profile

Linux 内核提供超过 350 个系统调用（syscall），而绝大多数业务微服务运行时实际用到的不足 70–100 个。像 `kexec_load`、`pivot_root`、`mount`、`bpf`、`ptrace`、`unshare` 等高危系统调用一旦被漏洞利用，往往直接导致容器逃逸。**Seccomp（Secure Computing Mode）**基于内核 BPF 字节码，在用户态进入内核态的入口处高效过滤系统调用。

Kubernetes 支持三种 `seccompProfile.type`（在 Pod 或容器级 `securityContext` 中配置）：

- **`Unconfined`**：不启用 Seccomp 过滤（默认旧行为，生产严禁用于业务负载）；
- **`RuntimeDefault`**：启用容器运行时（containerd）内置的默认安全基线，拦截约 40 余个高危系统调用，是 PSA `restricted` 级别的最低要求（详见 [第 13 章](ch13-admission-and-container-security.md)）；
- **`Localhost`**：使用节点上提前放置的自定义 JSON 策略文件，实现应用级**最小系统调用白名单**。

**自定义 Seccomp 文件路径硬规则**：

`kubelet` 规定所有 `Localhost` Seccomp 策略必须存放在 `/var/lib/kubelet/seccomp/` 目录（默认根目录）之下，Pod 清单中的 `localhostProfile` 填写**相对于 `/var/lib/kubelet/seccomp/` 的路径**（严禁写绝对路径或使用 `..` 目录穿越）。例如文件放在 `/var/lib/kubelet/seccomp/profiles/audit.json`，则 YAML 中应写为：

```yaml
securityContext:
  seccompProfile:
    type: Localhost
    localhostProfile: profiles/audit.json
```

一个自定义 Seccomp JSON Profile 的核心动作（`defaultAction` 与 `syscalls[].action`）包括：

| 动作值 | 内核行为 | 典型用途 |
|---|---|---|
| `SCMP_ACT_ALLOW` | 允许该系统调用正常执行 | 白名单放行业务必需系统调用 |
| `SCMP_ACT_LOG` | 允许执行，但写入审计日志（`auditd`/`journalctl`） | **审计模式**：用于采集应用真实系统调用画像，不中断业务 |
| `SCMP_ACT_ERRNO` | 拦截并返回错误码（如 `EPERM`，进程不崩溃） | 生产推荐的拦截动作，让应用优雅捕获权限拒绝 |
| `SCMP_ACT_KILL` / `SCMP_ACT_KILL_PROCESS` | 拦截并立即发送 `SIGSYS` 杀死违规进程 | 极高安全等级负载，发现异常系统调用立即止损 |

典型“最小黑名单拦截 `mkdir` 与 `chmod`”示例（`/var/lib/kubelet/seccomp/profiles/violation.json`）：

```json
{
  "defaultAction": "SCMP_ACT_ALLOW",
  "architectures": ["SCMP_ARCH_X86_64", "SCMP_ARCH_AARCH64"],
  "syscalls": [
    {
      "names": ["mkdir", "mkdirat", "chmod", "fchmod", "fchmodat"],
      "action": "SCMP_ACT_ERRNO"
    }
  ]
}
```

> 细节提示：在现代 Linux（glibc / musl / Go）中，命令 `mkdir foo` 在底层往往调用的是 `mkdirat` 而非传统的 `mkdir`，`chmod` 则常调用 `fchmodat`。因此在编写拦截规则时将 `mkdir` + `mkdirat`、`chmod` + `fchmod` + `fchmodat` 成组列出，可以避免“以为拦住了其实漏了新变体”的常见误区。

### 15.3.4 AppArmor 与 Seccomp 对比及选型

| 对比维度 | AppArmor | Seccomp |
|---|---|---|
| 拦截粒度 | 文件路径、网络协议族、Linux Capabilities、挂载等资源语义 | 系统调用号（syscall）及部分参数 |
| 策略格式 | 类 DSL 文本（编译加载进内核） | JSON（转换为 BPF 过滤程序） |
| 发行版依赖 | Ubuntu/Debian 默认；RHEL 系通常用 SELinux | Linux 内核通用机制，主流发行版均支持 |
| 部署方式 | 需 `apparmor_parser` 显式加载进内核 | 仅需将 JSON 文件放置于 `/var/lib/kubelet/seccomp/` |
| K8s 原生字段 | `securityContext.appArmorProfile`（v1.30+ GA） | `securityContext.seccompProfile`（v1.25+ GA） |

**选型理由**：二者**不是二选一，而是互补组合**。Seccomp 无法表达“允许 `openat` 读取 `/app/conf`，但禁止 `openat` 写入 `/etc`”这类路径语义（因为 `openat` 的路径参数是用户态指针，BPF 无法安全解引用）；反过来，AppArmor 也无法精细裁剪 `bpf`、`io_uring_setup` 等纯内核行为 syscall。生产高敏负载的最佳实践是：**`seccompProfile`（收敛 syscall 面）+ `appArmorProfile`（收敛路径与资源面）叠加启用**。

---

## 15.4 强隔离沙箱容器与 `RuntimeClass`

### 15.4.1 为什么共享内核容器不适合不可信多租户？

第 1 章讲过，标准容器（基于 `runc`）本质上是**共用同一个宿主机 Linux 内核**的普通进程组，仅通过 `namespace`（视图隔离）、`cgroup`（资源限额）以及上节的 AppArmor/Seccomp（访问收敛）划定边界。

这种架构启动极快、开销极低，但面对**不可信多租户场景**（例如：公有云 Serverless 函数平台、AI Agent 在线代码执行沙箱、CI/CD 任意第三方构建任务、直接面向公网的解析型服务）时，存在根本性短板：

- 宿主机内核一旦存在提权或容器逃逸漏洞（例如历史上的 Dirty COW、Dirty Pipe、runc 逃逸漏洞），攻击者突破单个容器即可直接控制宿主机上的**所有**邻近 Pod 及节点凭据；
- Linux 内核代码体量庞大（数千万行 C 代码），即使叠加 Seccomp，仍需暴露上百个系统调用，内核攻击面依然巨大。

解决之道是在容器进程与宿主机内核之间插入一道**强隔离沙箱层（Sandboxed Runtime）**。

### 15.4.2 沙箱运行时选型：`gVisor` vs `Kata Containers` vs `runc`

| 对比维度 | 标准 `runc` | `gVisor`（`runsc`） | `Kata Containers` |
|---|---|---|---|
| 核心隔离技术 | 共享宿主机内核（Namespace + Cgroup + LSM） | **用户态应用内核**（Go 编写的 `Sentry` 拦截 syscall + `Gofer` 代理文件系统） | **轻量微虚拟机（MicroVM）**（独立精简 Guest 内核，基于 QEMU/Cloud Hypervisor/Firecracker） |
| 隔离强度 | 低–中（内核漏洞可直接逃逸） | **高**（容器仅与用户态 Sentry 交互，Sentry 自身受严苛 seccomp 限制，宿主机仅见约 50–70 个 syscall） | **极高**（硬件虚拟化 VT-x/AMD-V 边界，每 Pod 独享内核） |
| 宿主机内核漏洞暴露面 | 大 | 极小 | 极小（经 Hypervisor 设备模拟层隔离） |
| 硬件嵌套虚拟化要求 | 无 | **无**（云虚机可直接运行，无需开启 Nested Virtualization） | **有**（需 `/dev/kvm`，裸金属或支持嵌套虚拟化的云机型） |
| 启动延迟与内存开销 | 毫秒级 / 几乎零额外开销 | 数十毫秒 / 约 15–50 MB/沙箱 | 百毫秒–秒级 / 约 50–150 MB/Pod |
| 系统调用兼容性与性能 | 100% 原生 | 对绝大多数 Web/微服务良好，极重磁盘 I/O 或冷门 syscall 有损耗 | 接近 100% 原生内核语义（强于 gVisor） |
| 典型适用场景 | 内部可信微服务、高性能计算/数据库 | **公有云/无 KVM 云主机上的不可信代码、AI 沙箱、CI 构建** | 金融强监管、需要完整内核兼容性/自定义内核模块的强隔离租户 |

**选型理由**：本课程实验环境与大量公有云节点默认是无嵌套虚拟化（无 `/dev/kvm`）的通用虚机。**`gVisor`（`runsc`）无需硬件虚拟化支持即可在任意 Ubuntu 24.04 Worker 节点部署**，与 `containerd 2.x` 集成轻巧，且 Go 编写的 Sentry 架构天然易于通过 `dmesg` 验证沙箱已接管容器内核；因此本课程选择 `gVisor` 作为实操主线，同时保留 `Kata Containers` 作为有 `/dev/kvm` 条件的金融/多租户集群选型参考。

**一句话决策逻辑**：可信内部高频服务选 `runc`；无 `/dev/kvm` 云主机上的不可信多租户选 `gVisor`；有硬件虚拟化且强依赖完整 Linux 内核兼容性的高监管场景选 `Kata Containers`。

### 15.4.3 `containerd` 2.x 与 `RuntimeClass` `handler` 配置链路

Kubernetes 通过 `node.k8s.io/v1` API 对象 **`RuntimeClass`** 将 Pod 调度意图与节点侧的底层运行时 handler 解耦。完整调用链路如下：

```mermaid
flowchart LR
    pod["Pod 清单\nruntimeClassName: gvisor"] --> rc["RuntimeClass: gvisor\nhandler: runsc\nscheduling.nodeSelector"]
    rc --> sched["kube-scheduler\n调度到带 gvisor 标签节点"]
    sched --> kl["kubelet\nCRI RunPodSandbox"]
    kl --> cd["containerd 2.x\nio.containerd.cri.v1.runtime\nruntimes.runsc"]
    cd --> shim["containerd-shim-runsc-v1\nTypeUrl: io.containerd.runsc.v1.options"]
    shim --> runsc["gVisor runsc\n启动 Sentry 用户态内核"]
    runsc --> host(["宿主机 Linux 内核\n（极小 syscall 攻击面）"])

    style pod fill:#FFF3E0,stroke:#E08A3C
    style rc fill:#E8F4FD,stroke:#4A90D9
    style sched fill:#E8F4FD,stroke:#4A90D9
    style kl fill:#E8F8E8,stroke:#5BA85B
    style cd fill:#E8F8E8,stroke:#5BA85B
    style shim fill:#E8F8E8,stroke:#5BA85B
    style runsc fill:#E8F8E8,stroke:#5BA85B
    style host fill:#F5F5F5,stroke:#666666
```

> 读图要点：Pod 清单只引用抽象名字 `runtimeClassName`（如 `gvisor`），并不感知底层路径；`RuntimeClass` 将其映射为 CRI 层的 `handler` 名（如 `runsc`），并可附带 `scheduling.nodeSelector` 确保 Pod 只落到真正安装了沙箱的节点。进入节点后，`containerd` 根据 `runtimes.<handler>` 查找对应的 shim 二进制（`containerd-shim-runsc-v1`），最终由 `runsc` 拉起独立的 Sentry 沙箱。

**containerd 2.x 配置关键差异提醒**：

从 **containerd 2.0**（配置 `version = 3`，本课程基线为 `containerd 2.4.x`）开始，CRI 插件 ID 从旧版的 `io.containerd.grpc.v1.cri` 重命名为 **`io.containerd.cri.v1.runtime`**。注册 `runsc` 时务必先检查 `/etc/containerd/config.toml` 顶部的 `version` 行：

- 若为 `version = 3`（containerd 2.x 原生配置），写入 `[plugins."io.containerd.cri.v1.runtime".containerd.runtimes.runsc]`；
- 同时通过 `ConfigPath = "/etc/containerd/runsc.toml"` 指向 `systemd-cgroup = "true"` 的 runsc 配置文件，与 Ubuntu 24.04 默认的 **cgroup v2 + systemd 驱动**保持一致。

`RuntimeClass` 资源核心字段示意：

```yaml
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
```

> `overhead.podFixed` 用于告知 `kube-scheduler` 与资源配额系统：“每个 gVisor 沙箱本身会额外消耗 64Mi 内存和 100m CPU”，避免节点因未计入沙箱开销而在高密度部署时发生 OOM。

---

## 15.5 Pod-to-Pod 东西向通信加密

### 15.5.1 为什么必须加密东西向流量？

在默认 Kubernetes 集群中，尽管控制面（API Server ↔ etcd ↔ kubelet）全部受双向 TLS 保护，但**业务 Pod 之间的东西向流量（East-West Traffic）默认是明文传输的**（例如 HTTP、Redis、内部 gRPC、数据库明文协议）。

一旦出现以下任一威胁，明文东西向流量会直接泄露令牌、Session 与业务数据：

- **节点底层网络被窃听**：跨机房、跨可用区或同一二层交换机被 ARP 欺骗/镜像抓包（`tcpdump` 直接还原请求体与 `Authorization` 头）；
- **横向渗透与身份伪造**：某边缘 Pod 失陷后，攻击者可以伪造来源 IP 或嗅探同节点/同子网未加密的内部接口；
- **合规强要求**：PCI-DSS、等保 2.0 三级以上、HIPAA 与零信任（Zero Trust）架构均明确要求“**传输中数据（Data in Transit）全程加密，且工作负载身份可强验证**”。

### 15.5.2 节点间 L3/L4 加密：Calico WireGuard

在保留本课程 **Calico v3.32.4** 基础集群的前提下，启用跨节点传输加密最轻量的方案是开启 **Calico WireGuard**。

其核心工作机制如下：

- **自动密钥分发与隧道构建**：无需运维手工维护 VPN 证书。启用 `wireguardEnabled: true` 后，每个节点上的 `calico-node`（Felix）自动生成 WireGuard 公私钥对，将公钥写入 Kubernetes `Node` 注解，并与其他节点自动建立全互联加密隧道（默认使用 UDP `51820` 端口，接口名为 `wireguard.cali`）；
- **现代密码学与低开销**：WireGuard 基于 Noise 协议框架（ChaCha20-Poly1305 加密 + Curve25519 密钥协商），直接运行在 Linux 内核空间，性能显著优于传统用户态 IPSec 方案；
- **应用零改造、零 Sidecar 内存开销**：对业务容器完全透明，不注入任何代理容器，也不修改应用程序代码。

核心配置声明示意（Kubernetes API datastore 模式下 CRD 为 `felixconfigurations.crd.projectcalico.org`）：

```yaml
apiVersion: crd.projectcalico.org/v1
kind: FelixConfiguration
metadata:
  name: default
spec:
  wireguardEnabled: true
```

**安全边界（务必看清）**：Calico WireGuard 仅加密**跨节点的宿主机到宿主机（Node-to-Node）路段**。在**同一台节点内部**的两个 Pod 之间，流量直接通过宿主机虚拟网卡（`veth pair`）与路由表交换，**不会经过 WireGuard 加密**；同时它也不提供 L7 应用层身份（SPIFFE）或 HTTP 级授权控制。

### 15.5.3 工作负载级 L7 双向认证：Istio `PeerAuthentication: STRICT`

如果需要实现**端到端 Pod-to-Pod 全程加密（包括同节点 Pod 之间）+ 强双向身份认证（mTLS）+ 零信任细粒度授权**，则应引入服务网格（Service Mesh），代表方案是 **Istio**。

核心机制：

- **SPIFFE 强身份**：Istio 控制面 `istiod` 内置 CA，基于每个 Pod 的 `ServiceAccount` 自动签发短期 X.509 证书（SPIFFE ID 格式为 `spiffe://cluster.local/ns/<namespace>/sa/<service-account>`），并自动轮换，彻底摆脱“靠 IP 判断是谁”的脆弱信任模型；
- **代理透明劫持与 mTLS 握手**：在 Sidecar 模式下，注入 Pod 的 Envoy Sidecar（`istio-proxy`）透明接管进出流量，自动完成客户端与服务端的双向 TLS 校验与加密（注：Istio 新兴的 Ambient 模式则通过节点级 `ztunnel` 代理承载 HBONE mTLS，进一步降低 Sidecar 内存开销）；
- **`PeerAuthentication` 三种策略模式**（API 版本 `security.istio.io/v1`，自 Istio 1.22 起 GA）：
  - **`PERMISSIVE`（默认宽松模式）**：同时接受 mTLS 加密与明文流量，适合存量业务平滑迁移；
  - **`STRICT`（严格模式）**：**强制拒绝一切非 mTLS 的明文入站连接**，确保未加入网格的恶意 Pod 无法绕过代理直接明文调用受保护服务；
  - **`DISABLE`**：关闭 mTLS（一般仅用于遗留特殊端口例外）。

命名空间级强制 mTLS 策略示意：

```yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata:
  name: default
  namespace: mtls-demo
spec:
  mtls:
    mode: STRICT
```

> 优先级规则：Istio `PeerAuthentication` 支持**网格级（`istio-system` 根命名空间）→ 命名空间级 → 工作负载级（`selector`）→ 端口级（`portLevelMtls`）**四级覆盖，更细粒度的策略覆盖更粗粒度策略。

### 15.5.4 三大东西向加密方案架构对比与课程选型

```mermaid
flowchart TB
    subgraph WG["L3/L4 节点间加密（Calico WireGuard / Cilium Transparent Encryption）"]
        pa1["Pod A"] -- "明文 veth" --> n1["Node 1 内核\nwireguard.cali"]
        n1 == "WireGuard 加密隧道\n（UDP 51820）" ==> n2["Node 2 内核\nwireguard.cali"]
        n2 -- "明文 veth" --> pa2["Pod B"]
    end

    subgraph MTLS["L7 端到端加密（Istio PeerAuthentication: STRICT）"]
        pb1["Pod A 应用"] -- "localhost" --> ep1["Envoy Sidecar A\nSPIFFE 证书 A"]
        ep1 == "全程 mTLS 双向认证\n（跨节点/同节点均加密）" ==> ep2["Envoy Sidecar B\nSPIFFE 证书 B"]
        ep2 -- "localhost" --> pb2["Pod B 应用"]
    end

    style pa1 fill:#FFF3E0,stroke:#E08A3C
    style pa2 fill:#FFF3E0,stroke:#E08A3C
    style n1 fill:#E8F4FD,stroke:#4A90D9
    style n2 fill:#E8F4FD,stroke:#4A90D9
    style pb1 fill:#FFF3E0,stroke:#E08A3C
    style pb2 fill:#FFF3E0,stroke:#E08A3C
    style ep1 fill:#E8F8E8,stroke:#5BA85B
    style ep2 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：Calico WireGuard 与 Cilium 透明加密作用在**宿主机内核网络层**，保护跨节点传输链路免遭窃听，但同一节点上的 `Pod → Host` veth 段落仍是明文，且无应用层身份认证；Istio mTLS 将加密与双向证书校验终结在 **Pod 级代理**（Sidecar），实现了跨节点与同节点的真正端到端加密，并把“我是哪个 ServiceAccount”加密绑定在证书里。

| 对比维度 | Calico WireGuard（实操） | Istio `STRICT` mTLS（实操） | Cilium Transparent Encryption（架构对照） |
|---|---|---|---|
| 加密层次 | L3/L4（节点间 IP 包） | L7/传输层（端到端工作负载 mTLS） | L3/L4（支持 WireGuard 或 IPsec 节点间） |
| 同节点 Pod 间加密 | 否 | **是** | 否（node-to-node 加密） |
| 双向工作负载身份（SPIFFE） | 否 | **是**（基于 SA 自动签发与轮换） | 否（需配合 Cilium Mutual Auth / SPIRE 扩展） |
| 附加资源开销 | 极低（内核态 WireGuard，无 Sidecar） | 中等（每个注入 Pod 增加 Envoy Sidecar 内存与延迟） | 极低（eBPF + 内核态 WireGuard/IPsec） |
| 对现有集群侵入性 | **极低**（现有 Calico 一条 `patch` 开启） | 低（按命名空间打标签增量启用，可随时卸载） | **高**（需替换现有 Calico CNI 底座） |
| CKS 考试与生产定位 | 满足低开销合规节点间加密 | **CKS 高频重点**：零信任 mTLS 与 `AuthorizationPolicy` | 新建 eBPF 云原生集群强有力替代方案 |

**本课程选型理由**：本课程集群自第 3 章起以 **Calico v3.32.4** 为网络基线。为了避免推翻前序 CNI 教学体系，我们在安全进阶篇采用**叠加双实操方案**：先用 Calico WireGuard 体验“零 Sidecar 开销开启跨节点 L3/L4 加密”，再在独立命名空间安装轻量 **Istio**（`profile=minimal`）验证 `PeerAuthentication: STRICT` 对明文请求的真实拦截。同时掌握 **Cilium Transparent Encryption** 的架构定位，确保在新建集群选型评审中能够给出清晰判断。

**一句话决策逻辑**：只求零改造防跨节点抓包选 Calico WireGuard（或新建集群选 Cilium 透明加密）；要求零信任双向工作负载身份、同节点也加密或 L7 鉴权，选 Istio `STRICT` mTLS（或二者叠加）。

---

## 15.6 真实生产排障微案例

!!! failure "真实生产排障微案例 1：自定义 AppArmor / Seccomp 误杀应用系统调用导致启动崩溃"
    **现象**：某财务微服务在升级安全基线、绑定自定义 `Localhost` Seccomp Profile 与 `k8s-deny-write` AppArmor Profile 后，Pod 持续处于 `CrashLoopBackOff`，业务日志仅输出一句模糊的 `Operation not permitted` 或直接退出（exit code `1` / `159`）。

    **排查证据链**：
    1. 区分退出码：若容器因 `SIGSYS` 被杀（exit code `159`，即 `128 + 31`），基本锁定为 **Seccomp `SCMP_ACT_KILL`** 拦截；若返回 `Permission denied` / `EPERM` 则是 Seccomp `SCMP_ACT_ERRNO` 或 AppArmor `enforce` 拒绝；
    2. 登录该 Pod 所在 Worker 节点，检查内核审计日志：
       - AppArmor 拒绝记录：`dmesg -T | grep "apparmor=\"DENIED\""`（重点看 `profile=`、`operation=`、`name=` 与 `denied_mask=`）；
       - Seccomp 审计记录：`journalctl -k | grep "seccomp"` 或 `/var/log/audit/audit.log`（重点看 `syscall=<编号>`）；
    3. 将 syscall 编号反查为名称（如 `scmp_sys_resolver <编号>` 或对照 Linux syscall 表），确认是应用启动时调用了被误封的 `fchmodat`、`futex` 或试图向未挂载 `emptyDir` 的 `/tmp` 写入临时锁文件。

    **根因**：策略编写时直接启用了“拒绝一切”，未经过学习/审计阶段，漏放行了运行库必需的文件写入路径与系统调用。

    **修复与防复发**：上线新策略坚持“**灰度采集 → 强制执行**”两步走：AppArmor 先用 `complain` 模式跑完完整压测再切 `enforce`；Seccomp 先用 `SCMP_ACT_LOG` 采集真实 syscall 画像再收紧为 `SCMP_ACT_ERRNO`，同时将应用合法临时写目录显式挂为 `emptyDir`。

!!! failure "真实生产排障微案例 2：`RuntimeClass` 未在目标节点注册导致 `CreateContainerError`"
    **现象**：运维为某 AI 代码执行沙箱设置了 `spec.runtimeClassName: gvisor`，创建 Pod 后长期卡在 `ContainerCreating` / `CreateContainerError`，`kubectl describe pod` 事件报：`Failed to create pod sandbox: rpc error: code = Unknown desc = failed to get sandbox runtime: no runtime for "runsc" is configured`。

    **排查证据链**：
    1. 检查 `RuntimeClass` 定义：`kubectl get runtimeclass gvisor -o yaml`，确认 `handler: runsc` 且**未配置 `scheduling.nodeSelector`**，导致调度器把 Pod 放到了未安装 `gVisor` 的 `node3`；
    2. 登录 `node3` 检查二进制与配置：`which runsc containerd-shim-runsc-v1` 及 `grep -n "runtimes.runsc" /etc/containerd/config.toml`；
    3. 若 `node2` 已配置但仍报错，检查 `config.toml` 顶部 `version` 行：常见踩坑是在 containerd 2.x（`version = 3`）里照抄了旧版文档的 `[plugins."io.containerd.grpc.v1.cri"...]`，导致 containerd 解析不到 `io.containerd.cri.v1.runtime` 下的 `runsc` handler。

    **根因**：一是对 `RuntimeClass` 缺少 `nodeSelector` 调度约束；二是混用 containerd 1.x 与 2.x 的配置插件 ID。

    **修复与防复发**：统一使用集群自动化脚本给已安装且验证 `runsc` 的节点打标签（`sandbox=gvisor`），在 `RuntimeClass` 中强制声明 `scheduling.nodeSelector: {sandbox: gvisor}`；每次修改 `/etc/containerd/config.toml` 后用 `containerd config dump | grep -A5 runsc` 确认配置已被正确加载生效。

---

## 15.7 实验演练指引

本章全部核心机制均已在 [实验 15“操作系统、内核加固与微服务隔离”](../manual/15-os-kernel-sandbox-mtls.md) 中提供可自包含执行的实操验证，请按顺序推进：

| 实验编号 | 对应本章知识点 | 核心验证动作 |
|---|---|---|
| **Lab 1** | §15.1–§15.2 宿主机 OS 减面、SSH 与端口审计 | 用 `ss -tulnp` 核对节点监听端口、审查 `/etc/ssh/sshd_config` 与 `sudoers`、检查非必要 `systemd` 服务并验证防火墙规划（不锁死 SSH） |
| **Lab 2** | §15.3.2 AppArmor 强制访问控制 | 在 Worker 节点加载自定义 `k8s-deny-write` Profile，通过 Kubernetes v1.30+ 原生 `appArmorProfile` 绑定 Pod 并验证写入被 `Permission denied` 拦截 |
| **Lab 3** | §15.3.3 Seccomp 系统调用过滤 | 在 `/var/lib/kubelet/seccomp/profiles/` 放置 `audit.json` 与 `violation.json`，分别验证 `SCMP_ACT_LOG` 审计留痕与 `SCMP_ACT_ERRNO` 拦截 `mkdir`/`chmod` |
| **Lab 4** | §15.4 `gVisor`（`runsc`）与 `RuntimeClass` | 在 Worker 节点安装 `runsc` 与 `containerd-shim-runsc-v1`、按 containerd 2.x `version = 3` 注册 handler、创建 `RuntimeClass` 并在 Pod 内通过 `dmesg` 确认 gVisor 横幅 |
| **Lab 5（推荐）** | §15.5 Pod-to-Pod 东西向通信加密 | 在保留 Calico v3.32.4 前提下，先开启 Calico WireGuard 验证加密隧道，再部署轻量 Istio 配置 `PeerAuthentication: STRICT` 验证拦截明文访问 |

---

## 本章小结

本章补齐了 Kubernetes 安全防御中“从宿主机底座到微服务东西向流量”的关键一环：

- **底座减面（域 3）**：停用无关 `systemd` 服务、卸载多余软件、收紧 Linux 用户/组与 `sudoers`、加固 SSH（禁 root/禁密码/公钥登录），并配合 `sysctl` 基线消除无谓风险；
- **网络收敛（域 3）**：通过 `ss -tulnp` 识别异常监听，结合节点角色端口基线与主机防火墙（`ufw`/`iptables`）守住控制面与 `kubelet` 入口；
- **内核双闸门（域 3 & 域 4）**：**AppArmor**（v1.30+ 原生 `appArmorProfile` GA）管控路径与资源访问，**Seccomp**（`/var/lib/kubelet/seccomp/` + `seccompProfile`）收敛系统调用，二者互补叠加以压缩容器逃逸路径；
- **强隔离沙箱（域 4）**：针对不可信多租户负载，通过 `RuntimeClass` 将 Pod 调度至 `gVisor`（用户态内核 `runsc`）或 `Kata Containers`（轻量 MicroVM），彻底告别无防护共享内核；
- **东西向加密（域 4）**：在保留 Calico v3.32.4 集群基线之上，理解 **Calico WireGuard**（低开销跨节点 L3/L4 加密）、**Istio `PeerAuthentication: STRICT`**（端到端 L7 mTLS + SPIFFE 身份）以及 **Cilium Transparent Encryption** 的边界与选型逻辑。

在接下来的第 16 章“容器与软件供应链安全”中，我们将把安全视角前移到镜像构建、漏洞扫描（Trivy）、静态检查与签名验签（Cosign）阶段，进一步落实“左移安全（Shift Left）”。

---

## 思考题

1. 为什么在生产 Worker 节点上完成了 RBAC、NetworkPolicy 与 PSA `restricted` 加固后，仍需要停用多余 `systemd` 服务、收紧 SSH 与清理 `gcc`/`nc` 等宿主机工具？

    ??? success "查看参考答案"
        - RBAC/NetworkPolicy/PSA 主要约束的是集群 API 与 Pod 工作负载层，一旦攻击者通过节点管理面（SSH 弱口令）、暴露的宿主机多余服务或容器逃逸漏洞触达宿主机，这些 Kubernetes 对象无法直接阻止其在 OS 层横向移动；
        - 清理多余服务直接减少了监听暴露面与潜在漏洞入口；移除 `gcc`/`nc`/多余网络工具增加了攻击者本地编译提权程序和建立反弹 Shell 的成本；收紧 SSH 与 `sudoers` 则堵死了管理凭据爆破与未授权提权路径。

2. Kubernetes v1.30+ 之后推荐使用 `securityContext.appArmorProfile` 原生字段，它相比旧版 `container.apparmor.security.beta.kubernetes.io/*` 注解有哪些实质性改进？

    ??? success "查看参考答案"
        - **强类型 Schema 校验**：原生字段受 API Server OpenAPI 校验约束，拼写错误会在创建时直接报错，而旧注解为自由字符串，拼错可能静默失效；
        - **与 PSA 深度集成**：Pod Security Admission（`baseline`/`restricted`）可直接校验 `appArmorProfile.type`（仅允许 `RuntimeDefault` 或 `Localhost`）；
        - **作用域更清晰**：同时支持 Pod 级默认与容器级覆盖，语义与 `seccompProfile` 完全统一，便于策略管理与合规审计。

3. 在配置 `Localhost` 类型的 Seccomp Profile 时，为什么 YAML 中 `localhostProfile` 不能写成 `/var/lib/kubelet/seccomp/profiles/audit.json`？如果想为上线中的关键业务编写自定义白名单，应先使用哪个 `action`？

    ??? success "查看参考答案"
        - **相对路径安全约束**：`kubelet` 规定 `localhostProfile` 必须是相对于默认目录 `/var/lib/kubelet/seccomp/` 的相对路径（即 `profiles/audit.json`），且禁止 `..` 目录穿越，目的是防止 Pod 任意引用宿主机文件系统上的其他路径；
        - **灰度审计动作**：应先将默认或待观察系统调用的 `action` 设为 `SCMP_ACT_LOG`（放行但记录到内核审计日志），在完整业务流程/压测后基于真实调用清单收敛为 `SCMP_ACT_ALLOW` 白名单 + `SCMP_ACT_ERRNO` 兜底拦截，避免误杀线上流量。

4. 对比 `gVisor`（`runsc`）与 `Kata Containers`，为什么本课程在无硬件嵌套虚拟化的云主机实验环境优先选用 `gVisor`？什么场景下又应该改选 `Kata Containers`？

    ??? success "查看参考答案"
        - **优先 `gVisor` 的原因**：`gVisor` 通过 Go 编写的用户态应用内核（Sentry）拦截系统调用，**不依赖 `/dev/kvm` 硬件虚拟化**，可直接运行在绝大多数通用公有云虚机上；启动延迟与内存开销也更低，非常适合无 KVM 环境下的不可信代码沙箱与 AI Agent 运行隔离；
        - **改选 `Kata Containers` 的场景**：节点具备裸金属或嵌套虚拟化（`/dev/kvm`）条件，且业务强依赖 100% 完整 Linux 内核兼容性（如特殊文件系统、冷门内核特性或严格监管要求每个 Pod 独占物理虚拟化隔离的 Guest 内核）。

5. 启用了 Calico WireGuard（`wireguardEnabled: true`）后，是否就可以宣称“集群内所有 Pod-to-Pod 流量都已加密且实现零信任身份认证”？为什么？

    ??? success "查看参考答案"
        - **不可以**，存在两个明确边界：
        - ① **同节点路段未加密**：Calico WireGuard 仅在宿主机间建立加密隧道，保护跨节点传输（Node-to-Node）；同一节点内两个 Pod 通过本地 `veth pair` 互通，流量不经过 WireGuard；
        - ② **缺乏 L7 身份与授权**：WireGuard 仅完成节点层加密，无法向应用证明对端 Pod 的 Kubernetes ServiceAccount 身份（SPIFFE ID），也不能按 HTTP 方法/路径做鉴权；要同时满足这两点需要叠加 Istio `PeerAuthentication: STRICT`（mTLS）与 `AuthorizationPolicy`。

6. 在 `containerd 2.4.x` 节点上新增 `gVisor` 运行时后，创建指定 `runtimeClassName: gvisor` 的 Pod 却报 `no runtime for "runsc" is configured`。请列出至少 3 个最应优先核查的配置点。

    ??? success "查看参考答案"
        1. **plugin ID 版本错配**：确认 `/etc/containerd/config.toml` 顶部的 `version`；containerd 2.x（`version = 3`）必须使用 `io.containerd.cri.v1.runtime` 而非旧版 `io.containerd.grpc.v1.cri`；
        2. **服务重载与实际生效配置**：是否已执行 `systemctl restart containerd`，并用 `containerd config dump | grep -A5 runsc` 校验 handler 确实被加载且无 TOML 语法报错；
        3. **调度节点与 `handler` 拼写**：核对 `RuntimeClass.handler` 是否与 containerd 的 `runtimes.<name>` 完全一致、目标节点是否安装了 `runsc` 与 `containerd-shim-runsc-v1`（位于 `PATH` 内），以及是否通过 `scheduling.nodeSelector` 防止 Pod 调度到未安装 gVisor 的节点。

---

!!! tip "CKS 考点标注"
    **CKS 域 3（System Hardening · 10%）与域 4（Minimize Microservice Vulnerabilities · 20%）高频必考清单**：
    1. **OS 减面与内核安全**：`ss -tulnp` 查找多余监听端口并关闭对应 `systemd` 服务；按规范修改 `/etc/ssh/sshd_config` 与清理异常 `sudoers`/用户；
    2. **AppArmor / Seccomp 实战**：考场极高频要求将自定义 AppArmor Profile 用 `apparmor_parser -q` 加载到目标 Worker 节点并绑定到指定 Pod（熟练掌握 v1.30+ 原生 `securityContext.appArmorProfile` 与 `Localhost`），或把 Seccomp JSON 放到 `/var/lib/kubelet/seccomp/profiles/` 并设置 `seccompProfile.type: Localhost`；
    3. **沙箱运行时 `RuntimeClass`**：创建指定 `handler: runsc` 的 `RuntimeClass` 并修改 Deployment/Pod 添加 `runtimeClassName`（注意观察题目要求是否指定特定节点标签）；
    4. **Pod-to-Pod mTLS**：在服务网格场景中熟练使用 `security.istio.io/v1` `PeerAuthentication` 将命名空间或工作负载切换为 `mode: STRICT` 强制 mTLS 加密。
