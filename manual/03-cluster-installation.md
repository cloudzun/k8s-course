# 实验 03 Kubernetes 集群安装与配置

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch03-cluster-installation-and-configuration/">第 3 章 集群安装、配置与二进制校验</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKA · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38.0 · containerd 2.4.3 · Calico v3.32.4 · Envoy Gateway v1.10.0</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">10 步安装主线 + 二进制校验 + kubectl 基础 + 附录 A–F</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1（25%） / CKS 域 1（平台二进制校验）</span></div>
</div>

## 本章目标

学完本章后，你将能够：

- 独立部署一个 **3 节点 Kubernetes v1.38.0 集群**（1 个 master + 2 个 worker）
- 理解 `kubeadm` 安装流程每一步在做什么（`kubelet` / `kubeadm` / `kubectl` 三件套、containerd 2.4.3 CRI 与 `SystemdCgroup = true`、Calico v3.32.4 CNI；StorageClass 按教学顺序延迟到 [实验 11](11-storage.md) Lab 4 安装）
- 掌握国内网络环境下的**连通性检查**与**镜像加速配置**方法
- 在部署前与安装后对 `kubeadm` / `kubelet` / `kubectl` 及 `containerd` 平台二进制执行完整性校验（`sha512sum` / `sha256sum` 与 APT GPG 签名核验，CKS 域 1 考点）
- 用 `kubectl` 完成集群状态查看、命名空间与 Pod 的基本操作，熟悉交互方式

## 实验环境与时间预估

| 项 | 要求 |
|:---|:---|
| 节点数量 | 3 台（`node1` = master，`node2` / `node3` = worker） |
| 节点 IP 约定 | 本手册后续章节统一按 **`node1=192.168.0.11`、`node2=192.168.0.12`、`node3=192.168.0.13`** 编写（实际部署请替换为你自己的 IP，输出示例基于此约定） |
| 操作系统 | Ubuntu 24.04 LTS（实测 24.04.5 LTS；其他主流发行版部分命令略有差异） |
| 硬件规格 | 每台 2 核 4GB 起步（建议 4 核 8GB，后续 HPA 实验需要余量） |
| 组件版本基线 | **Kubernetes v1.38.0** · **containerd 2.4.3** · **Calico v3.32.4** · **Envoy Gateway v1.10.0**（按需在 [实验 10](10-gateway-ingress-networkpolicy.md) Lab 1 部署，原 `ingress-nginx` 已于 2026-03 退役） |
| 网络 | 云主机或虚拟机均可；国内网络环境需先按“前置检查”实测连通性 |
| 预计时长 | **90–120 分钟**（含前置检查与最终验证；网络状况差时会更久） |

!!! warning "版本演进与集群环境提示"

    - 如果只有一台机器，可先按文末“附录 E：单节点快速安装”体验，但**后续章节（实验 04–23）默认是 3 节点环境**（调度、跨节点网络、NFS 存储等），强烈建议按正文完成 3 节点部署。
    - 本章标准上游安装链路（**Kubernetes v1.38.0 + containerd 2.4.3 + Calico v3.32.4**）已于 **2026-12 在 GCP 3 节点集群实测通过**；文末附录 C / F 同时保留 **2026-08 在国内云（v1.36.3 / Calico v3.29.1）环境下的完整实测记录**作为历史对照，国内各云厂 v1.38 镜像加速站适配标注为 `⏳ 国内镜像加速待阿里云/华为云实测`。

## 手动安装（3 节点·国内网络版）

!!! info "参考来源说明"
    正文流程基于国内云虚机（Ubuntu 24.04）实际部署踩坑经验整理，并已在 3 节点 **Kubernetes v1.38.0 + containerd 2.4.3 + Calico v3.32.4** 集群完成上游全流程验证。

---

### 文章概述

国内网络环境下用 `kubeadm` 从零部署标准 Kubernetes 集群，最大的坑不在 K8s 本身，而在于 `registry.k8s.io`、`docker.io`、`ghcr.io`、`pkgs.k8s.io` 这些海外基础设施在国内的连通性参差不齐——同一份检查脚本在不同机房跑出来的结果可能截然相反，没法照搬一份“绝对能行”的方案。

本文档把一次完整实战踩坑整理成可复用的操作指南：**正文是从系统准备到集群验证通过的 10 个步骤**（步骤 1–4 在三台节点上都要执行，步骤 5–6 与 8–10 在 master 上执行，步骤 7 在 worker 上执行 join），每一步先测连通性、按需切换国内加速源，重点解决了 containerd 2.x 版本镜像加速配置容易“配了却不生效”与 `SystemdCgroup = true` 强校验的坑；**附录部分**收录了实测过的国内镜像加速站清单、部分配置背后的原理说明、实测通过的组件版本组合，以及单节点快速安装的可选路径。

适合场景：拿到 3 台国内云主机（华为云/阿里云等），要从零装一个能正常工作的标准版 K8s 集群，且不确定这台机器对海外网络的连通性如何。

---

### 前置检查

务必先做，能节省后面排查的大量时间。**三台节点都要执行。**

#### 1. SSH 连通性 + 系统信息

```bash
uname -a; cat /etc/os-release; free -h; df -h /; nproc; ip a | grep inet
```

记录：CPU 核数、内存、内网/公网 IP、系统版本（Ubuntu/CentOS 等）。**master 的内网 IP 后面 `init` 要用，worker 的 IP 用于 `join` 后确认。**

#### 2. 测网络连通性和真实带宽（关键！）

不要只看 connect 是否通，要实测速度：

```bash
# 测真实下载速度（用 CDN 测速点，不受地域限制）
curl -o /dev/null -s -w "speed=%{speed_download} bytes/s\n" --max-time 20 \
  https://speed.cloudflare.com/__down?bytes=25000000

# 分别测关键域名连通性（docker registry 类端点用 /v2/ 探测，200/302/401 都算“通”，401 是缺认证信息导致的正常响应）
for u in https://registry.k8s.io https://pkgs.k8s.io https://ghcr.io https://docker.1panel.live; do
  curl -s -o /dev/null -w "$u => %{http_code} time=%{time_total}\n" --max-time 8 $u/v2/ 2>&1 || echo "$u FAILED"
done

# dl.k8s.io 是后面获取“最新稳定版”K8s 版本号要用到的域名，单独测（不是 registry API，不能用 /v2/）
curl -s -o /dev/null -w "dl.k8s.io => %{http_code} time=%{time_total}\n" --max-time 8 https://dl.k8s.io/release/stable.txt

# 阿里云的两个备选源不是 docker registry API，不能用 /v2/ 探测，要用各自实际路径测试
curl -s -o /dev/null -w "aliyun-registry => %{http_code}\n" --max-time 8 https://registry.aliyuncs.com/v2/
curl -s -o /dev/null -w "aliyun-apt-source => %{http_code}\n" --max-time 8 https://mirrors.aliyun.com/kubernetes-new/core/stable/v1.38/deb/Release
```

**重要教训**：整体带宽可能是好的（比如 7–8MB/s），但特定海外域名单独慢/不稳定，不能一概而论。`docker.io` 通常国内直连超时，但 `registry.k8s.io` 是否可达**因机房而异，实测结果差异很大**（同一份检查脚本在不同虚机上跑出过“直连超时”和“200 直通”两种截然不同的结果），所以每次部署都要重新测，不能凭上次经验判断这次能不能通。

#### 3. 镜像加速站预测试 + K8s 版本探测（关键！）

!!! note "前置检查要点"
    务必在最开始就做——不要等装完 containerd 才发现加速站不可用，也不要等 `init` 拉镜像才发现源不通。这一步同时确定两件事：**用哪个加速站**、**装哪个 K8s 版本**（本课程基线为 `v1.38.0`；也可以用 `dl.k8s.io/release/stable.txt` 探测最新稳定版）。

```bash
# ① 探测当前 K8s 最新稳定版（2026-12 实测为 v1.38.0，可按需锁定或动态获取）
curl -sL https://dl.k8s.io/release/stable.txt
#    → 实测输出：v1.38.0

# ② 候选 docker.io 加速站逐个预测试（附录 A 实测过 + 多站备选）
#    返回 200/401/403 都算“可连接”（403 表示可达但可能对部分镜像受限）
for host in docker.1panel.live docker.m.daocloud.io docker.jiaxin.site proxy.vvvv.ee free.hubfast.cn; do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 8 https://$host/v2/ 2>/dev/null)
  echo "$host => ${code:-FAILED}"
done

# ③ 测试 kubeadm 控制面镜像仓库（registry.k8s.io 不可达时用阿里云替代）
curl -s -o /dev/null -w "registry.k8s.io => %{http_code}\n" --max-time 8 https://registry.k8s.io/v2/
curl -s -o /dev/null -w "aliyun-google_containers => %{http_code}\n" --max-time 8 https://registry.aliyuncs.com/v2/
```

**根据输出确定三个关键选择**（后面步骤会用到，建议记在纸上/文件里）：

| 选择 | 判定 | 后续使用位置 |
|:---|:---|:---|
| 主加速站 `ACCEL_HOST` | ②中返回 200 且速度快的（如 `docker.1panel.live`） | 步骤 3 配置 `hosts.toml` |
| 备用加速站（1–2 个） | ②中其他可连接的（如 `docker.m.daocloud.io`） | 步骤 8 Calico 预拉失败时换源 |
| 镜像仓库 `IMAGE_REPO` | ③中 `registry.k8s.io` 返回 200 → 用官方源；不通 → `registry.aliyuncs.com/google_containers` | 步骤 5 `kubeadm init` |

!!! warning "生产避坑"
    ① 加速站对**不同镜像可用性不同**——历史实测同一批站里 `docker.1panel.live` 对 `calico/node` 正常、但对 `calico/cni` 返回 **403**（换 `docker.m.daocloud.io` 成功）；② 加速站可用性随时间变化，**每次部署都要重新测**，别沿用上次结果。

#### 4. 资源规划

2 核机器只够跑单节点 K8s 基础组件 + 少量应用 Pod。如果计划部署较多 Deployment/Pod（尤其自动扩容 HPA），提前评估好 CPU/内存总量，避免后续出现 `Insufficient cpu` 导致 Pod 一直 `Pending`。

---

### 部署步骤（kubeadm）

!!! info "节点分工与 sudo 提示"
    步骤 1–4 在 **3 台节点上都要执行**；步骤 5–6、8–10 仅在 **master（`node1`）** 执行；步骤 7 在 **worker（`node2`/`node3`）** 执行。以下命令均假设你已是 `root`（或已 `sudo -i`）。如果习惯给每条命令单独加 `sudo`，注意管道 + `tee` 写文件的场景要把 `sudo` 加在 `tee` 前面而不是 `cat` 前面，例如 `cat <<EOF | sudo tee file`。

#### 1. 系统准备（3 台节点）

关闭 swap、加载 `br_netfilter`/`overlay` 模块、配置 sysctl 转发参数：

```bash
swapoff -a
sed -i '/ swap /s/^/#/' /etc/fstab

cat <<EOF | tee /etc/modules-load.d/k8s.conf
overlay
br_netfilter
EOF
modprobe overlay
modprobe br_netfilter

cat <<EOF | tee /etc/sysctl.d/k8s.conf
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
EOF
sysctl --system

apt-get update -qq
apt-get install -y -qq apt-transport-https ca-certificates curl gnupg
```

!!! warning "失败排查"
    `modprobe: FATAL: Module br_netfilter not found` → 内核模块缺失，先 `apt-get install -y linux-modules-extra-$(uname -r)` 再试；`sysctl --system` 报 `net.bridge` 相关错误 → 确认 `br_netfilter` 已加载（`lsmod | grep br_netfilter`）。

#### 2. 装 containerd 2.2（3 台节点）

生成默认配置，**强制开启 `SystemdCgroup = true`**（cgroup v2 环境下与 `kubelet` 的 systemd cgroup driver 保持严格一致）：

```bash
apt-get install -y -qq containerd
containerd --version
# 确认 cgroup v2 已启用（输出应为 cgroup2fs）
stat -fc %T /sys/fs/cgroup/

mkdir -p /etc/containerd
containerd config default > /etc/containerd/config.toml
sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml
# 校验配置已生效（应输出 SystemdCgroup = true）
grep -n "SystemdCgroup" /etc/containerd/config.toml

systemctl restart containerd
systemctl enable containerd
```

!!! warning "生产避坑（cgroup driver 强校验）"

    - Ubuntu 24.04 默认使用 **cgroup v2**，`kubeadm` 与 `kubelet` 在 Kubernetes v1.38 中默认期望 `systemd` cgroup 驱动。如果忘记把 `SystemdCgroup = false` 改为 `SystemdCgroup = true`，轻则 `kubeadm init` 预检告警，重则控制面静态 Pod 反复重启、节点长期 `NotReady`。
    - `containerd config default` 提示文件不存在 → 先确认 containerd 已安装（`containerd --version`，课程基线为 **2.2.x**）；restart 后状态异常 → `systemctl status containerd` 查看报错。

#### 3. 配置 docker.io 镜像加速（3 台节点）

强烈建议在装完 containerd 后立刻做这一步，避免后面所有 `docker.io` 镜像拉取都超时。

需要同时做两件事：

**1) 打开 `use_local_image_pull` 开关**（containerd 2.2 默认关闭，不打开的话下面的镜像加速配置不会生效）：

```bash
sed -i "s/use_local_image_pull = false/use_local_image_pull = true/" /etc/containerd/config.toml
```

**2) 配置镜像加速站**（推荐地址见附录 A，这里以 `docker.1panel.live` 为例）：

```bash
mkdir -p /etc/containerd/certs.d/docker.io
cat > /etc/containerd/certs.d/docker.io/hosts.toml <<EOF
server = "https://docker.io"
[host."https://docker.1panel.live"]
  capabilities = ["pull", "resolve"]
EOF
```

两步做完后重启 containerd 生效：

```bash
systemctl restart containerd
```

验证：

```bash
crictl pull docker.io/library/nginx:alpine
```

应在 10 秒内完成（而非超时）。

!!! warning "生产避坑（hosts.toml 引号与开关）"

    - `crictl pull` 超时 → 先确认 `use_local_image_pull` 已是 `true`（`grep use_local_image_pull /etc/containerd/config.toml`），再确认 `hosts.toml` 里的加速站地址正确；还不行就换前置检查第 3 步选出的另一个加速站试试。原理见附录 B。
    - `hosts.toml` 是 **TOML 格式，双引号不能丢**——`server = "https://docker.io"` 和 `[host."https://加速站"]` 的引号必须保留，否则 containerd 解析失败、静默回退直连 `docker.io`（表现为“配置了加速但拉取还是超时”）。写完用 `cat /etc/containerd/certs.d/docker.io/hosts.toml` 核对引号是否完整。
    - `crictl` 需要单独安装（`kubeadm` 不带）；如果当前机器还没装 `crictl`（或 GitHub 下载慢），可跳过本条验证，**改用集群装好后步骤 10 的 `kubectl run test --image=busybox` 来验证 `docker.io` 加速是否生效**（kubelet 走同样的 CRI 拉取路径）。
    - `ghcr.io`、`registry.k8s.io` 等非 `docker.io` 的海外源，没有现成 CDN 加速时见下方“应急方案”。

#### 4. 装 kubelet / kubeadm / kubectl（3 台节点）

官方 apt 源是 `pkgs.k8s.io/core:/stable:/v{MINOR}/deb/`，先测一下连通性，不通则改用国内镜像源：

```bash
curl -s -o /dev/null -w "%{http_code}\n" --max-time 8 https://pkgs.k8s.io/core:/stable:/v1.38/deb/Release
```

若返回非 200/302（如超时或连接失败），改用阿里云的 kubernetes apt 镜像源（`https://mirrors.aliyun.com/kubernetes-new/core/stable/v{MINOR}/deb/`）替代下面命令里的 `pkgs.k8s.io`。

```bash
# 本课程基线锁定 v1.38；也可改为动态获取：LATEST=$(curl -sL https://dl.k8s.io/release/stable.txt)
MINOR="1.38"

mkdir -p /etc/apt/keyrings
# 注意：gpg 必须加 --batch（无 TTY 的自动化环境/脚本执行必需，否则报 cannot open '/dev/tty'）
curl -fsSL https://pkgs.k8s.io/core:/stable:/v${MINOR}/deb/Release.key | gpg --batch --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
echo "deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v${MINOR}/deb/ /" | tee /etc/apt/sources.list.d/kubernetes.list

apt-get update -qq
apt-get install -y -qq kubelet kubeadm kubectl
apt-mark hold kubelet kubeadm kubectl
kubeadm version && kubectl version --client
```

!!! warning "失败排查（v1.38.0 实测确认）"

    - 2026-12 实测输出：`kubeadm version -o short` 为 `v1.38.0`，`kubectl version --client` 为 `Client Version: v1.38.0` / `Kustomize Version: v5.8.3`。
    - `Release.key` 下载失败 → `pkgs.k8s.io` 不通，按上面说明换阿里云源；`apt-get update` 报 GPG 错误 → 确认 keyring 路径与 `signed-by` 一致。**三台节点务必装同一个小版本**（若不一致，worker 节点手动指定与 master 相同的版本号）。

#### 5. kubeadm init（仅 master）

**先根据前置检查第 3 步里 `registry.k8s.io` 的连通性结果决定要不要用国内镜像仓库**（`IMAGE_REPO` 变量）：如果那一步测试是通的（200），可以省掉 `--image-repository` 参数直接走官方源；如果超时/不通，用 `registry.aliyuncs.com/google_containers` 替代。

先预热镜像，**并注入 kubelet 的沙箱（pause）镜像**（关键！减少 `init` 失败重试的时间浪费，同时避免最常见的坑）：

```bash
IMAGE_REPO=registry.aliyuncs.com/google_containers

# ① 预热全部控制面组件镜像（含 pause）
kubeadm config images pull --image-repository ${IMAGE_REPO}

# ② 注入 pause 沙箱镜像（关键预防步骤）
#    坑：kubelet 创建 Pod 沙箱时默认从 registry.k8s.io 拉 pause 镜像，国内拉不到会导致
#    init 卡在 wait-control-plane（静态 Pod 全部起不来，日志报 failed to get sandbox image）。
#    注意 kubelet 内置的默认 pause 版本与 kubeadm 预热的版本可能不同（历史实测 kubeadm 拉 3.10.2、
#    kubelet 要 3.10.1），所以把常见版本都 tag 一遍，确保全覆盖：
PAUSE_VER=$(kubeadm config images list --image-repository ${IMAGE_REPO} | grep pause | rev | cut -d: -f1 | rev)
ctr -n k8s.io images pull ${IMAGE_REPO}/pause:${PAUSE_VER}
for v in ${PAUSE_VER} $(echo ${PAUSE_VER} | cut -d. -f1-2) $(echo ${PAUSE_VER} | cut -d. -f1-2).1; do
  ctr -n k8s.io images tag ${IMAGE_REPO}/pause:${PAUSE_VER} registry.k8s.io/pause:${v}
done
# 验证：ctr -n k8s.io images list -q | grep "registry.k8s.io/pause"  应看到多个 tag
```

关键参数（`INNER_IP` 用前置检查第 1 步 `ip a | grep inet` 里记录的**内网** IP，不是公网 IP）：

```bash
INNER_IP=<替换成你记录的内网IP，如 192.168.0.11>

kubeadm init \
  --pod-network-cidr=10.244.0.0/16 \
  --apiserver-advertise-address=${INNER_IP} \
  --image-repository ${IMAGE_REPO} \
  --cri-socket=unix:///var/run/containerd/containerd.sock
```

!!! warning "生产避坑与 init 失败排查"

    - **不要用 `192.168.0.0/16` 作为 `--pod-network-cidr`**，会跟节点自身网段冲突（很多云主机内网就是 `192.168.x.x/24`）！
    - `init` 卡在 `error execution phase wait-control-plane` 且 `journalctl -u kubelet` 报 **`failed to get sandbox image "registry.k8s.io/pause:xxx"`** → 就是 pause 沙箱镜像没注入成功，回到上面 ② 重新注入（确认 `ctr -n k8s.io images list -q | grep pause` 有 `registry.k8s.io/pause:<版本>`），然后 `systemctl restart kubelet`；**不要急着 reset 重来**。
    - `init` 卡在 `wait-control-plane` 且日志报 `PullImage` 超时（非 pause）→ 控制面镜像拉取失败，换 `IMAGE_REPO` 重试（先 `kubeadm reset -f` 清理）。
    - 报 `[ERROR CRI]` → 确认 containerd 在运行且 `SystemdCgroup = true` 已配置。
    - **`init` 失败后 `kubectl get nodes` 报 `Forbidden`**（`User "kubernetes-admin" cannot list ...`）→ 自 v1.36+ 起 kubeadm 使用 `kubeadm:cluster-admins` 组（依赖 RBAC binding，init 中断时 binding 未创建），此时用 **`super-admin.conf`** 救急：`export KUBECONFIG=/etc/kubernetes/super-admin.conf`（该文件用户属于 `system:masters` 组），再补建 binding：`kubectl create clusterrolebinding kubeadm:cluster-admins --group=kubeadm:cluster-admins --clusterrole=cluster-admin`。

**`init` 成功后务必保存输出末尾的 `join` 命令**（`kubeadm join ... --token ... --discovery-token-ca-cert-hash ...`），步骤 7 要用；如果丢了也没关系，可用步骤 7 的方法重新生成。

#### 6. 配置 kubeconfig（仅 master）

```bash
mkdir -p $HOME/.kube && cp /etc/kubernetes/admin.conf $HOME/.kube/config
# 写入 ~/.bashrc: export KUBECONFIG=/etc/kubernetes/admin.conf
```

!!! warning "失败排查"
    `cp` 报权限错误 → 确认是 root 或在 `sudo -i` 状态；配完后 `kubectl get nodes` 报 `connection refused` → 检查 `init` 是否真的成功。

#### 7. worker 节点加入集群（node2 / node3）

**先取 join 凭证**（在 master 上执行；`kubeadm init` 生成的默认 token 有效期只有 24 小时，这条命令随时可重新生成新凭证）：

```bash
kubeadm token create --print-join-command
```

会输出类似这样的完整 `join` 命令：

```text
kubeadm join 192.168.0.11:6443 --token abcdef.0123456789abcdef \
    --discovery-token-ca-cert-hash sha256:1234...cdef
```

**再到每台 worker 节点上执行 join**（`node2`、`node3` 各执行一次）。**先注入 pause 沙箱镜像**（worker 的 kubelet 创建 Pod 沙箱同样要拉 pause，步骤 5 的坑在 worker 上一样存在）：

```bash
# 在 worker 节点上：注入 pause 沙箱镜像（与步骤 5 的 ② 相同，IMAGE_REPO 保持一致）
IMAGE_REPO=registry.aliyuncs.com/google_containers
PAUSE_VER=$(kubeadm config images list --image-repository ${IMAGE_REPO} | grep pause | rev | cut -d: -f1 | rev)
ctr -n k8s.io images pull ${IMAGE_REPO}/pause:${PAUSE_VER}
for v in ${PAUSE_VER} $(echo ${PAUSE_VER} | cut -d. -f1-2) $(echo ${PAUSE_VER} | cut -d. -f1-2).1; do
  ctr -n k8s.io images tag ${IMAGE_REPO}/pause:${PAUSE_VER} registry.k8s.io/pause:${v}
done

# 然后 join（--cri-socket 显式指定，避免探测出错）
kubeadm join 192.168.0.11:6443 --token abcdef.0123456789abcdef \
    --discovery-token-ca-cert-hash sha256:1234...cdef \
    --cri-socket=unix:///var/run/containerd/containerd.sock
```

!!! info "观察点与排障提示"

    - 显式加上 `--cri-socket=unix:///var/run/containerd/containerd.sock` 可避免多运行时环境下探测出错，与正文 `kubeadm init` 保持一致。
    - 看到 `This node has joined the cluster` 即加入成功。若 `join` 后节点长期 `NotReady`，先 `kubectl describe node <节点名>` 看 `Conditions`：CNI 尚未安装（下一步装 Calico）属于正常等待；若报 sandbox 镜像拉取失败则检查 pause 注入。
    - 若 `join` 报 `token has expired`，回 master 重新执行 `kubeadm token create --print-join-command`；报 `[ERROR CRI]: container runtime is not running`，执行 `systemctl status containerd` 排查。

两台 worker 都 `join` 完，回到 master 确认：

```bash
kubectl get nodes
```

#### 8. 装 CNI（Calico v3.32.4）（仅 master）

**先在 3 台节点上按需预拉 Calico 镜像**（Calico 是 DaemonSet，每个节点都要跑；**实测发现 Calico v3.32.4 官方清单已默认改用 `quay.io/calico/*:v3.32.4` 仓库**；海外/直连环境可直接跳过预拉，国内环境走 `quay.m.daocloud.io` 加速站预拉并 `tag` 成 `quay.io/calico/*:v3.32.4`）：

```bash
# 国内网络 3 台节点执行：预拉 calico 三件套（cni/node/kube-controllers），tag 为清单实际引用的 quay.io/calico/*
CALICO_VER=v3.32.4

for img in cni node kube-controllers; do
  ctr -n k8s.io images pull quay.m.daocloud.io/calico/${img}:${CALICO_VER}
  ctr -n k8s.io images tag quay.m.daocloud.io/calico/${img}:${CALICO_VER} quay.io/calico/${img}:${CALICO_VER}
done
# 验证：ctr -n k8s.io images list -q | grep "quay.io/calico"   应看到 cni/node/kube-controllers 三个
```

然后在 master 下载 manifest 并调整 Pod 网段：

```bash
curl -sL https://raw.githubusercontent.com/projectcalico/calico/${CALICO_VER}/manifests/calico.yaml -o /tmp/calico.yaml

# 该字段默认被注释掉，需要手工打开注释并把值改成与 init 时一致的网段。先定位所在行号：
grep -n "CALICO_IPV4POOL_CIDR" -A1 /tmp/calico.yaml
```

会看到类似这样的内容（行号可能不同）：

```yaml
            # - name: CALICO_IPV4POOL_CIDR
            #   value: "192.168.0.0/16"
```

用 `vi`/`nano` 打开文件跳到对应行号，把这两行的 `#` 去掉，并把网段值改成 `10.244.0.0/16`（跟 `init` 时一致），改完再 apply：

```bash
kubectl apply -f /tmp/calico.yaml
```

!!! warning "失败排查（Calico v3.32.4 实测验证 + 云主机 VXLAN 避坑）"

    - `apply` 后 Calico Pod 一直 `ImagePullBackOff` → 确认 3 台节点已存在 `quay.io/calico/{cni,node,kube-controllers}:v3.32.4`（国内环境可用 `quay.m.daocloud.io` 预拉并 `ctr tag`）。
    - **云主机（GCP / 部分公有云 VPC）跨节点 Pod 不通避坑**：Calico 默认开启 `IPIP`（IP 协议号 4），而 GCP 默认 VPC 等云网络会丢弃 IPIP 报文，导致跨节点 Pod 访问超时（表现为 `metrics-server` 报 `FailedDiscoveryCheck` 或跨节点 `curl` 卡死）。此时将 Calico 切换为 **VXLAN（UDP 4789）** 即可秒通：

        ```bash
        kubectl patch ippool default-ipv4-ippool --type=merge -p '{"spec":{"ipipMode":"Never","vxlanMode":"Always"}}'
        kubectl -n kube-system set env daemonset/calico-node CALICO_IPV4POOL_IPIP=Never CALICO_IPV4POOL_VXLAN=Always
        ```

    - 等待 1–3 分钟，**此时所有节点应变为 `Ready`**：

```bash
kubectl get nodes -o wide
kubectl get pods -n kube-system
```

```text
NAME    STATUS   ROLES           AGE   VERSION   INTERNAL-IP    EXTERNAL-IP   OS-IMAGE             CONTAINER-RUNTIME
node1   Ready    control-plane   20m   v1.38.0   192.168.0.11   <none>        Ubuntu 24.04.5 LTS   containerd://2.4.3
node2   Ready    <none>          20m   v1.38.0   192.168.0.12   <none>        Ubuntu 24.04.5 LTS   containerd://2.4.3
node3   Ready    <none>          20m   v1.38.0   192.168.0.13   <none>        Ubuntu 24.04.5 LTS   containerd://2.4.3
```

!!! tip "关于七层网关（Envoy Gateway v1.10）"
    安装阶段暂不部署七层入口网关。在 [实验 10](10-gateway-ingress-networkpolicy.md) Lab 1 中会使用 Helm 部署 **Envoy Gateway v1.10**（原生支持 Gateway API v1）；原社区 `ingress-nginx` 已于 2026-03 归档退役，不再推荐安装。

#### 9. 装默认 StorageClass —— 本手册【延迟到 实验 11 Lab 4】安装

!!! note "教学顺序说明（历史红线）"
    本手册刻意**不在安装阶段装 StorageClass**——“存储类（StorageClass）”是 [实验 11](11-storage.md) Lab 4 的核心概念，为了在讲到概念时再动手、避免“没学过就先装好了”，这里跳过。**此时集群没有默认 StorageClass 是正常的**（`kubectl get sc` 为空）。等到 **[实验 11](11-storage.md) Lab 4“使用存储类动态交付”** 时再安装。

如果需要提前装（比如想先跑其他需要 PVC 的实验），可手动执行：

```bash
kubectl apply -f https://raw.githubusercontent.com/rancher/local-path-provisioner/master/deploy/local-path-storage.yaml
kubectl patch storageclass local-path -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"true"}}}'
```

!!! warning "失败排查"
    `local-path` 的 helper Pod 一直 `ContainerCreating` 最后超时 → 该镜像在 `docker.io`，确认镜像加速配置，或走下方“应急方案”曲线导入。

#### 10. 验证（master）

```bash
kubectl get nodes          # 应为 3 个节点全部 Ready
kubectl get pods -A        # 系统 Pod 应全部 Running

# 验证 CNI + 镜像拉取链路通畅
kubectl run test --image=docker.io/library/busybox --restart=Never -- sleep 3600
kubectl get pod test -o wide   # 几秒内应变 Running，并注意它被调度到哪个节点（worker）
kubectl delete pod test        # 验证完清理掉测试 Pod
```

!!! info "观察点"
    3 节点环境下，Pod 会被调度到 **worker 节点**（`node2`/`node3`）上，master 默认不承载业务负载——这是正常设计，不是故障。若看到 `kubectl get nodes` 显示 master 有 `control-plane` 污点导致无法调度，属预期行为，后续 [实验 06](06-resource-scheduling.md) 会讲如何让 master 承载负载。

---

### 平台二进制完整性校验（CKS 考点）

> **目标**：对照官方发布源（`dl.k8s.io`）校验 `kubeadm`、`kubelet`、`kubectl` 的 SHA-512 校验和（并核验 `containerd` 发行包 SHA-256 与 APT GPG 签名链），确保安装前与安装后运行的平台二进制未被篡改或损坏。
> **验证概念**：对应第 3 章 §3.2.7 与 **CKS 域 1（Cluster Setup · 15%）：Verify platform binaries before deploying**。

#### 1. 核对已安装版本与二进制路径（每台节点执行）

在校验前必须确认本机**实际版本与 CPU 架构**，避免把 `amd64` 和 `arm64` 或不同补丁版本的 `.sha512` 混淆导致误报：

```bash
K8S_VER=$(kubeadm version -o short)
ARCH=$(dpkg --print-architecture)
echo "version=${K8S_VER} arch=${ARCH}"
which kubeadm kubelet kubectl
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
version=v1.38.0 arch=amd64
/usr/bin/kubeadm
/usr/bin/kubelet
/usr/bin/kubectl
```

#### 2. 获取官方 `.sha512` 并校验 `kubeadm` / `kubelet` / `kubectl`

官方 `dl.k8s.io/release/<版本>/bin/linux/<架构>/<组件>.sha512` 文件仅包含 128 位十六进制纯摘要（**不含文件名**），拼装成 `<摘要>  <文件路径>`（**中间两个空格**）即可直接交给 `sha512sum --check` 判定：

```bash
K8S_VER=v1.38.0
ARCH=amd64

for bin in kubeadm kubelet kubectl; do
  curl -fsSL "https://dl.k8s.io/release/${K8S_VER}/bin/linux/${ARCH}/${bin}.sha512" -o "/tmp/${bin}.sha512"
  echo "$(cat /tmp/${bin}.sha512)  /usr/bin/${bin}" | sha512sum --check
done
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
/usr/bin/kubeadm: OK
/usr/bin/kubelet: OK
/usr/bin/kubectl: OK
```

> **部署前校验写法（离线/裸二进制升级场景）**：若你在升级或初始化前直接下载了新的二进制文件（例如 `/tmp/kubeadm`），应先对 `/tmp/kubeadm` 执行上述校验并确认输出 `OK`，**通过后再** `install -m 0755 /tmp/kubeadm /usr/bin/kubeadm` 覆盖系统路径。

#### 3. 校验 `containerd` 发行包与 APT GPG 签名链

- **`containerd` 二进制 / 发行包 SHA-256 校验**（如通过官方 tarball 部署时，从 GitHub Releases 同名 `.sha256sum` 校验）：

```bash
# 示例：下载并校验 containerd 官方压缩包（按实际版本与架构替换）
CONTAINERD_VER=2.4.3
curl -fsSL "https://github.com/containerd/containerd/releases/download/v${CONTAINERD_VER}/containerd-${CONTAINERD_VER}-linux-amd64.tar.gz.sha256sum" \
  -o "/tmp/containerd-${CONTAINERD_VER}-linux-amd64.tar.gz.sha256sum"
cat "/tmp/containerd-${CONTAINERD_VER}-linux-amd64.tar.gz.sha256sum"
# 若本地存在同名安装包，直接在同一目录运行：
# sha256sum --check "/tmp/containerd-${CONTAINERD_VER}-linux-amd64.tar.gz.sha256sum"
```

- **APT GPG 签名链与本地包完整性核验**（补充 `apt` 安装路径的日常巡检）：

```bash
# 确认 Kubernetes 源已显式绑定专属 keyring（而非废弃的 apt-key 全局信任）
cat /etc/apt/sources.list.d/kubernetes.list

# 使用 dpkg 核对已安装的 kubeadm/kubelet/kubectl 文件是否被本地篡改（无输出即完全一致）
dpkg --verify kubeadm kubelet kubectl && echo "dpkg verify OK"
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
# ⏳ 注：/etc/apt/sources.list.d/kubernetes.list 未在本次自动化脚本单独回显，以下为 dpkg --verify 实测输出
missing     /etc/kubernetes/manifests/.kubelet-keep
missing     /var/lib/kubelet/.kubelet-keep
dpkg_verify_clean=OK
```

!!! note "配置要点"
    - `curl -fsSL` 的 `-f` 参数非常关键：若下载 URL 返回 404/502 错误页，命令会直接失败而不是把 HTML 错误文本写进 `/tmp/*.sha512`。
    - `dl.k8s.io` 提供的 `.sha512` 仅含摘要值本身；使用 `echo "$(cat file.sha512)  /path/to/bin" | sha512sum --check` 时，摘要与路径之间必须保留**两个空格**。
    - 切记区分 `sha512sum`（K8s 官方二进制）与 `sha256sum`（`containerd` 等上游项目）：混用会导致格式解析失败。

!!! info "观察点"
    - 三个核心二进制均应返回 `/usr/bin/<组件>: OK`。若某一项返回 `FAILED`，**立即停止部署或排查**：先核对版本/架构是否完全一致、`.sha512` 是否来自可信源；排除误下载后仍不一致则高度怀疑被第三方修改或二次打包，需回到 `dpkg --verify` 与 APT GPG 签名链核实来源。
    - `dpkg --verify` 核对二进制本体未发生篡改；在 Ubuntu 24.04 GCP 实测中，仅提示 `missing /etc/kubernetes/manifests/.kubelet-keep` 与 `missing /var/lib/kubelet/.kubelet-keep`（`kubelet` 包内置的占位文件在初始化/目录清理后缺失属正常现象），核心可执行文件均无摘要告警（`dpkg_verify_clean=OK`）。
    - 国内直连 `dl.k8s.io` 或 `github.com` 若较慢，可先在可联网开发机核验并记录官方摘要，再与节点上 `sha512sum /usr/bin/kubeadm` 输出逐字比对。

**清理**

```bash
rm -f /tmp/kubeadm.sha512 /tmp/kubelet.sha512 /tmp/kubectl.sha512 /tmp/containerd-*.sha256sum
```

---

### 常见故障排查清单

| 现象 | 根因 | 解决 |
|:---|:---|:---|
| `kubeadm init` 卡在 `error execution phase wait-control-plane`，kubelet 日志报 `failed to get sandbox image "registry.k8s.io/pause:xxx"` | **pause 沙箱镜像拉不到**（kubelet 默认从 `registry.k8s.io` 拉，国内不可达；`--image-repository` 不覆盖 kubelet 的沙箱镜像） | 按步骤 5 的 ② 注入 pause 镜像（`ctr` 拉国内源 + tag 成 `registry.k8s.io/pause:<版本>`，**常见版本都 tag**），`systemctl restart kubelet`，不要急着 reset |
| `kubeadm init` 卡在 `error execution phase wait-control-plane`（非 pause 报错） | 控制面组件镜像拉取超时 | 检查 `journalctl -u kubelet` 里的 `PullImage` 报错，换 `IMAGE_REPO` 后 `kubeadm reset -f` 重来 |
| **`init` 失败后 `kubectl` 报 `Forbidden`（User "kubernetes-admin" cannot list ...）** | v1.36+ 起 kubeadm 用 `kubeadm:cluster-admins` 组（走 RBAC binding），init 中断时 binding 未创建 | 用 `export KUBECONFIG=/etc/kubernetes/super-admin.conf` 救急（`system:masters` 超级组），补建 `kubectl create clusterrolebinding kubeadm:cluster-admins --group=kubeadm:cluster-admins --clusterrole=cluster-admin` |
| **worker join 后 kubelet 报 sandbox 镜像拉取失败** | worker 的 pause 镜像没注入 | 在 worker 上执行步骤 7 的 pause 注入命令 |
| **Calico Pod `ImagePullBackOff`，Events 报 403 Forbidden** | 加速站对该镜像受限（历史实测 `docker.1panel.live` 对 `calico/cni` 返回 403） | 按步骤 8 的多站 fallback 链换站（如 `docker.m.daocloud.io`）预拉 + tag |
| Calico Pod `ImagePullBackOff`（无 403，纯超时） | 镜像加速没配好 / 该节点没预拉 | 确认该节点 `hosts.toml` 正确（**注意引号不能丢**，见步骤 3）与 `use_local_image_pull = true`；或按步骤 8 预拉 |
| Pod 一直 `ContainerCreating`，Events 显示 `Pulling` 但 `crictl images` 显示镜像已存在 | (a) containerd debug 日志级别拖慢处理；(b) `use_local_image_pull` 配置未生效 | 检查 `/etc/containerd/config.toml` 的 `level` 改回 `info`；确认 `use_local_image_pull` 和 `hosts.toml` 配置 |
| PVC 一直 `Pending`，helper-pod 一直 `ContainerCreating` 最后超时（[实验 11](11-storage.md) Lab 4 安装 `local-path` 时） | `local-path-provisioner` 本身镜像被墙（`docker.io`） | 配置好镜像加速或走曲线导入法 |
| Pod `Pending`，Events 显示 `Insufficient cpu` | 单节点资源不足 | 精简 Pod 数量/减少副本数/升级机器规格 |
| namespace 卡 `Terminating` 不消失 | 通常是残留 Pod 的 finalizer 依赖已删除的 controller 处理 | 先确认 `kubectl get all -n <ns>` 真的空了，再等一会或强制 delete 残留 Pod |
| 新节点 `join` 后长期 `NotReady` | CNI 未装或镜像拉不下来；新节点镜像加速没配；`SystemdCgroup` 未设 `true` | 按步骤 8 装 CNI；在新节点确认 `SystemdCgroup = true`、`use_local_image_pull` 和 `hosts.toml`，`kubectl describe node` 看报错 |
| worker 与 master 版本不一致 | 动态获取“最新版”间隔较长导致版本漂移 | worker 手动指定与 master 一致的版本号（见附录 C），跨版本窗口 ±1 个小版本 |

以下这条不是 K8s 特有问题，是 Linux 环境的通用坑，一并收录方便查阅：

| 现象 | 根因 | 解决 |
|:---|:---|:---|
| `kubectl` 在原生 shell 里提示 `command not found` 但文件存在 | 极可能是 `~/.bashrc` 里 `PATH` 被意外覆盖（没有正确拼接 `$PATH`） | 检查 `.bashrc`/`.profile` 找出错误的 `export PATH=...` 赋值行并修复 |

---

### 应急方案：海外源（ghcr.io 等）镜像曲线导入法

当某个特定镜像域名没有国内 CDN 代理、直连又慢到几分钟都拉不完时（`ghcr.io`、`registry.k8s.io` 之外的自定义镜像仓库等）：

**1. 找一台网络更好的机器**（如本地 WSL、开发机，实测可能有 7–8MB/s+ 的国际带宽）：

```bash
ctr -n k8s.io images pull --platform linux/amd64 <慢速镜像>  # 只拉需要的架构，减小体积
```

**2. 导出为 tar**：

```bash
ctr -n k8s.io images export --platform linux/amd64 /tmp/xxx.tar <镜像地址>
```

**3. `scp` 传到目标机器**（国内到国内传输通常很快，13MB/s+）：

```bash
scp /tmp/xxx.tar root@<目标IP>:/tmp/
```

**4. 在目标机器导入**：

```bash
ctr -n k8s.io images import /tmp/xxx.tar
```

**5. 重建对应 Pod**（`imagePullPolicy` 为 `IfNotPresent` 时会直接用本地镜像，不再联网）：

```bash
kubectl delete pod <pod名> --force --grace-period=0
```

!!! warning "导入注意事项"
    大镜像（300MB+）在目标机器上 `ctr images import` 偶尔会莫名卡住不动（CPU/IO 都空闲，进程处于 sleeping 状态）。遇到这种情况直接 kill 掉重试一次通常能解决，不必死等。

---

### 附录 A：docker.io 镜像加速站实测清单

#### 测试方法（可复用于验证新的加速站候选）

```bash
# 1. 连通性测试
curl -s -o /dev/null -w "http=%{http_code} time=%{time_total}s\n" --max-time 8 https://<候选站>/v2/

# 2. 配置为 containerd 镜像源
cat > /etc/containerd/certs.d/docker.io/hosts.toml <<EOF
server = "https://docker.io"
[host."https://<候选站>"]
  capabilities = ["pull", "resolve"]
EOF
systemctl restart containerd

# 3. 清缓存后真实拉取测试（一个官方镜像 + 一个个人命名空间镜像，两类都要测）
ctr -n k8s.io images rm docker.io/library/nginx:latest 2>&1
ctr -n k8s.io images rm docker.io/<user>/<repo>:latest 2>&1
time crictl --runtime-endpoint unix:///var/run/containerd/containerd.sock pull nginx:latest
time crictl --runtime-endpoint unix:///var/run/containerd/containerd.sock pull <user>/<repo>:latest
```

!!! info "时效性说明"
    加速站的可用性和限流策略会随时间变化，这份清单有时效性，正式使用前建议重新跑一遍上述测试脚本验证。

#### 实测结果（2026-07-22，华为云虚机，来源清单参考 [dongyubin/DockerHub](https://github.com/dongyubin/DockerHub)）

测试对象：官方镜像（`nginx`、`postgres`，即 `library/xxx`）+ 个人命名空间镜像（`chengzh/backend`、`chengzh/frontend`、`katacoda/docker-http-server`，即 `user/repo` 格式）

| 加速站 | 连通性 | 官方镜像 | 个人命名空间镜像 | 结论 |
|:---|:---:|:---:|:---:|:---|
| **`docker.1panel.live`** | 通 | ✅ 1.5s | ✅ 4.1s | **全部可用，速度快，推荐** |
| **`proxy.vvvv.ee`** | 通 | ✅ 2.1s | ✅ 2.3s | **全部可用，速度快，推荐** |
| **`docker.jiaxin.site`** | 通 | ✅ 2.8s | ✅ 2.1s | **全部可用，速度快，推荐** |
| **`free.hubfast.cn`** | 通 | ✅ 2.8s | ✅ 1.6s | **全部可用，速度快，推荐** |
| `dockerproxy.net` | 通 | ✅ ~20s | ✅ 2s–60s（波动大） | 全部可用，但速度不稳定 |
| `docker.m.daocloud.io` | 通 | ✅ 成功 | ❌ 403 Forbidden | 官方可用，个人命名空间必 403 |
| `docker.xuanyuan.me` | 通 | ✅ 0.8s | ❌ 429 Too Many Requests（稳定复现，重试仍 429） | 官方可用，个人镜像被限流 |
| `docker.1ms.run` | 通 | ✅（同一批次测试中通过） | ❌ 404（白名单机制，不在白名单里的直接 404） | 只镜像热门白名单镜像 |
| `dockerproxy.link` | 通 | ❌ size validation failed（数据损坏） | ❌ 同样失败 | 不可用，返回内容与声明大小不符 |
| `registry.cyou` | ❌ 无法建立连接 | - | - | 不可用 |
| `mirror.houlang.cloud` | ❌ 超时（需登录 token） | - | - | 不可用（需额外注册） |

**推荐优先级**：`docker.1panel.live` / `proxy.vvvv.ee` / `docker.jiaxin.site` / `free.hubfast.cn`，可以配置多个做 fallback。

国内镜像加速列表持续更新参考：https://github.com/dongyubin/DockerHub

---

### 附录 B：镜像加速配置的原理笔记

这里记录正文“步骤 3”和“步骤 4”背后的排障过程和原理，仅供理解/排查参考，不影响正常部署照抄正文操作。

#### 为什么要改 `use_local_image_pull`

`/etc/containerd/certs.d/<domain>/hosts.toml` 是 containerd 传统的 mirror 配置方式，但在 **containerd 2.x（含 2.2）版本里可能不生效**——因为新版本默认走一条新的 transfer service 拉取路径，这条路径不读取 `certs.d` 目录下的配置。

排障时的关键线索：开启 containerd debug 日志（`config.toml` 中 `level = 'debug'`）后能看到日志显示走的是 `resolving host=registry-1.docker.io`，即镜像拉取压根没有经过配置的加速地址。

根因定位：`/etc/containerd/config.toml` 中 `use_local_image_pull = false`（这是新版本的默认值）时走新的 transfer service，忽略 `hosts.toml`；改成 `true` 后才会走老的 CRI pull 路径，认 `hosts.toml` 配置。

**踩坑复盘**：这个开关如果为了某次应急排障被临时改回 `false`，一定要记得在问题解决后改回 `true`，否则会“复发”——表现为“明明配置过加速，怎么又变慢了”。可以用 `grep use_local_image_pull /etc/containerd/config.toml` 快速自检这个状态有没有被意外改回。

#### 关于 `pkgs.k8s.io` 连通性的实测背景

`pkgs.k8s.io` 背后是 Google 主导的 CDN，跟拉取镜像用的 `registry.k8s.io` 属于同一基础设施家族。历史在华为云虚机上曾实测连通（返回 302，`apt-get install` 一次性成功），但这只是单次、单台机器的验证结果——`pkgs.k8s.io` 的国内可达性完全可能因机房、运营商出口路由不同而表现不一致，换一台机器/换一个云厂商不能假设默认能通，一定要现场测试。

---

### 附录 C：组件版本基线与实测对照

下表同时列出 **当前课程 v3.0 实测基线（2026-12 GCP 3 节点实测）** 与 **2026-08 国内 3 节点历史实测组合（v1.36.3）**：

| 组件 | 课程实测基线（v3.0 · 2026-12 实测） | 2026-08 国内历史实测（归档参考） | 备注 |
|:---|:---|:---|:---|
| 操作系统 | **Ubuntu 24.04.5 LTS** | Ubuntu 24.04.4 LTS | 2 核 8GB 起步（建议 4 核 8GB，HPA 实验余量更足） |
| Kubernetes（`kubelet`/`kubeadm`/`kubectl`） | **v1.38.0**（已实测 `v1.37.4 → v1.38.0` 升级） | v1.36.3 | 按步骤 4 安装；三台节点版本保持一致（`coredns:v1.15.0`、`etcd:3.7.3-0`、`pause:3.10.2`） |
| containerd | **2.4.3**（强校验 `SystemdCgroup = true`） | 2.2.1 | Docker 官方 apt 源安装 |
| CNI：Calico | **v3.32.4**（`quay.io/calico/*:v3.32.4`） | v3.29.1 | 官方清单已改用 `quay.io/calico/*`；GCP 等丢弃 IPIP 的云 VPC 需改 VXLAN |
| 七层网关 | **Envoy Gateway v1.10.0**（[实验 10](10-gateway-ingress-networkpolicy.md) 按需安装） | 原 `ingress-nginx`（2026-03 已退役） | 严禁新部署社区 `ingress-nginx` |
| Web UI | **Headlamp**（[实验 12](12-authentication-and-authorization.md) Lab 6 按需安装） | 原 `kubernetes-dashboard`（2026-01 已归档） | 官方 SIG UI 继任项目 |
| Helm | **v4.3.3**（[实验 21](21-helm-and-kustomize.md)） | v3.x（2027-02 EOL） | 默认启用 Server-Side Apply 与 `kstatus` |
| CRI 镜像仓库（控制面） | `registry.k8s.io`（国内用阿里云替代，`⏳ 国内镜像加速待阿里云/华为云实测`） | `registry.aliyuncs.com/google_containers` | 按前置检查第 3 步实测决定 |
| 存储：`local-path-provisioner` | `rancher/local-path-provisioner:v0.0.35` | 同左 | **按教学红线在 [实验 11](11-storage.md) Lab 4 安装** |
| `metrics-server` | 最新稳定版（[实验 07](07-autoscaling-and-resources.md) Lab 1 安装） | v0.9.0 | 需追加 `--kubelet-insecure-tls`（`--secure-port` 为 `10250`） |
| Pod 网段 | `10.244.0.0/16` | `10.244.0.0/16` | 需与节点自身网段（如 `192.168.x.x/24`）区分开 |
| 国内镜像加速站 | `docker.1panel.live` + `quay.m.daocloud.io`（`⏳ 国内镜像加速待阿里云/华为云实测`） | `docker.1panel.live` + `docker.m.daocloud.io` | 国内机房部署前务必按前置检查第 3 步逐站实测 |

!!! warning "版本说明"
    新部署请先确认 `pkgs.k8s.io` / `dl.k8s.io` 的可用补丁版本，不要盲目复制历史小版本号。

---

### 附录 D：worker 节点一键就绪脚本

如果觉得步骤 1–4 在三台节点上逐条执行太繁琐，可以把它们合并成一段脚本，在**新 worker 节点**上执行，跑完后节点环境就绪、等待 `join`：

```bash
#!/bin/bash
set -e

# 可配置项（先做前置检查第 3 步的预测试再填）：
MINOR="1.38"                                             # 与 master 保持一致的小版本
ACCEL_HOST="docker.1panel.live"                          # 主加速站（前置检查选出）
IMAGE_REPO="registry.aliyuncs.com/google_containers"     # 控制面镜像仓库（registry.k8s.io 不通时）

# ===== 步骤 1：系统准备 =====
swapoff -a
sed -i '/ swap /s/^/#/' /etc/fstab

cat <<EOF | tee /etc/modules-load.d/k8s.conf
overlay
br_netfilter
EOF
modprobe overlay
modprobe br_netfilter

cat <<EOF | tee /etc/sysctl.d/k8s.conf
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
EOF
sysctl --system

apt-get update -qq
apt-get install -y -qq apt-transport-https ca-certificates curl gnupg

# ===== 步骤 2：装 containerd 2.2 并强校验 SystemdCgroup =====
apt-get install -y -qq containerd
mkdir -p /etc/containerd
containerd config default > /etc/containerd/config.toml
sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml
systemctl restart containerd
systemctl enable containerd

# ===== 步骤 3：配置 docker.io 镜像加速 =====
sed -i "s/use_local_image_pull = false/use_local_image_pull = true/" /etc/containerd/config.toml
mkdir -p /etc/containerd/certs.d/docker.io
cat > /etc/containerd/certs.d/docker.io/hosts.toml <<EOF
server = "https://docker.io"
[host."https://${ACCEL_HOST}"]
  capabilities = ["pull", "resolve"]
EOF
systemctl restart containerd

# ===== 步骤 4：装 kubelet / kubeadm / kubectl =====
mkdir -p /etc/apt/keyrings
curl -fsSL https://pkgs.k8s.io/core:/stable:/v${MINOR}/deb/Release.key | gpg --batch --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
echo "deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v${MINOR}/deb/ /" | tee /etc/apt/sources.list.d/kubernetes.list

apt-get update -qq
apt-get install -y -qq kubelet kubeadm kubectl
apt-mark hold kubelet kubeadm kubectl

# ===== 步骤 5：注入 pause 沙箱镜像（关键，防 join 后 sandbox 拉取失败）=====
PAUSE_VER=$(kubeadm config images list --image-repository ${IMAGE_REPO} | grep pause | rev | cut -d: -f1 | rev)
ctr -n k8s.io images pull ${IMAGE_REPO}/pause:${PAUSE_VER}
for v in ${PAUSE_VER} $(echo ${PAUSE_VER} | cut -d. -f1-2) $(echo ${PAUSE_VER} | cut -d. -f1-2).1; do
  ctr -n k8s.io images tag ${IMAGE_REPO}/pause:${PAUSE_VER} registry.k8s.io/pause:${v}
done

echo "=== 节点环境就绪，等待 join ==="
echo "join 命令在 master 上执行: kubeadm token create --print-join-command"
```

!!! warning "脚本使用注意"

    - 跟正文一样，**先做前置检查再跑这个脚本**：如果这台新节点的 `pkgs.k8s.io` 不通，脚本里的下载会失败，需按正文步骤 4 换成阿里云的 kubernetes apt 镜像源。
    - 脚本已加 `gpg --batch`（无 TTY 环境必需）；若 `apt-get update` 报 GPG 错误或 `Release.key` 下载损坏（`gpg: no valid OpenPGP data`），删掉 `/etc/apt/keyrings/kubernetes-apt-keyring.gpg` 后重跑本段即可。

---

### 附录 E：单节点快速安装（可选）

如果只有一台机器，只想快速体验 K8s，可以按正文的步骤 1–6 装好 master 后，**跳过步骤 7（不需要 worker）**，然后：

**1. 去掉 master 的调度污点**（否则 Pod 调度不上）：

```bash
kubectl taint nodes --all node-role.kubernetes.io/control-plane-
```

**2. 继续步骤 8 装 CNI，步骤 10 验证**（StorageClass 按教学顺序在 [实验 11](11-storage.md) Lab 4 安装）。

!!! info "单节点差异说明"
    单节点下 Pod 会调度到 master 本机。注意：**该形态与后续章节（实验 04–23）默认的 3 节点环境不一致**（单节点没有跨节点调度、没有多节点网络与 NFS 存储实验），仅适合快速体验或资源受限场景。

## 使用在线沙盒

如果没有足够的硬件资源，可以考虑使用 https://killercoda.com/ 提供的 [Kubernetes Playground](https://killercoda.com/playgrounds/scenario/kubernetes)（支持最新 Kubernetes 稳定版）。

使用要点：

- 建议使用 GitHub 账号进行注册，体验最好。
- 如果没有 GitHub 账号，可以使用常用邮箱注册，开启场景时可能需要再次验证。
- 每个场景最长运行时间是 1 小时。
- 目前 Playground 环境免费。

## Kubectl 基础与公共操作

!!! info "全课程公共基础"
    本节是后续所有章节（实验 04–23）的**公共基础**：`kubectl` 命令体系、YAML 基本语法、命名空间、标签与选择器、Pod 基本操作。后续章节不再重复讲解，直接引用本节。

### 1. kubectl 命令体系

`kubectl` 是操作 Kubernetes 的主要命令行工具，命令格式统一为：

```text
kubectl <操作动词> <资源类型> [资源名] [flags]
```

**常用操作动词**（作用于任意资源）：

| 动词 | 作用 | 示例 |
|:---|:---|:---|
| `get` | 查看资源列表 | `kubectl get pods` |
| `describe` | 查看资源详细信息 | `kubectl describe pod nginx` |
| `create` | 创建资源（命令式） | `kubectl create ns lab` |
| `apply` | 创建/更新资源（声明式，YAML） | `kubectl apply -f deploy.yaml` |
| `delete` | 删除资源 | `kubectl delete pod nginx` |
| `logs` | 查看 Pod 日志 | `kubectl logs nginx` |
| `exec` | 进入 Pod 执行命令 | `kubectl exec -it nginx -- bash` |
| `edit` | 在线编辑资源 | `kubectl edit deployment nginx` |
| `label` | 增删改标签 | `kubectl label pod nginx app=web` |

**常用输出参数**：

| 参数 | 作用 |
|:---|:---|
| `-o wide` | 显示更多列（IP、节点等） |
| `-o yaml` | 输出资源定义（YAML 格式） |
| `-o json` | 输出资源定义（JSON 格式） |
| `-n <namespace>` | 指定命名空间 |
| `-A` / `--all-namespaces` | 所有命名空间 |
| `-w` | 持续监听变化 |
| `--dry-run=client -o yaml` | 只生成 YAML 不创建（教学利器） |

### 2. 命名空间

命名空间（namespace）用于**逻辑隔离**资源。默认资源在 `default` 命名空间，系统组件在 `kube-system`。

查看集群状态：

```bash
kubectl get node -o wide
kubectl get pod -o wide
kubectl get pod -A -o wide        # 所有命名空间
kubectl get ns
kubectl get pod -n kube-system    # 指定命名空间
kubectl get pod -n kube-system | grep calico
```

创建、查看与检查命名空间：

```bash
kubectl create ns lab
kubectl get ns -o wide
kubectl describe ns kube-system
kubectl get ns lab -o yaml
```

### 3. yaml 基本语法与工作流

Kubernetes 一切资源都是声明式对象，用 YAML 描述“期望状态”。**本手册的教学原则**：简单操作用命令行，涉及多对象/复杂结构（卷、探针、多容器、Deployment 等）用 YAML 文件。

**YAML 文件通用结构**（所有资源一致）：

```yaml
apiVersion: apps/v1        # API 版本（资源类型决定）
kind: Deployment           # 资源类型
metadata:                  # 元数据（名称、命名空间、标签）
  name: myapp
  namespace: default
  labels:
    app: myapp
spec:                      # 期望状态（每种资源不同）
  ...
```

**推荐工作流**（先命令生成骨架，再修改，再 apply）：

```bash
kubectl create deployment myapp --image=nginx --dry-run=client -o yaml > myapp.yaml
nano myapp.yaml            # 按需修改
kubectl apply -f myapp.yaml
```

!!! tip "CKA 考点"
    用 `--dry-run=client -o yaml` 生成骨架是避免手写缩进错误的推荐做法；`kubectl apply` 是幂等的（可重复执行），`kubectl create` 重复执行会报已存在。

**资源类型与字段查询**（写 YAML 前先查）：

```bash
kubectl api-resources     # 列出所有资源类型（含简称、API 版本）
kubectl explain pods      # 查看某资源（如 Pod）的字段定义与含义
```

`kubectl api-resources` 输出示例（截取）：

```text
NAME                              SHORTNAMES   APIVERSION       NAMESPACED   KIND
configmaps                        cm           v1               true         ConfigMap
deployments                       deploy       apps/v1          true         Deployment
namespaces                        ns           v1               false        Namespace
nodes                             no           v1               false        Node
pods                              po           v1               true         Pod
services                          svc          v1               true         Service
```

`kubectl explain pods` 输出示例（截取）：

```text
KIND:     Pod
VERSION:  v1

DESCRIPTION:
     Pod is a collection of containers that can run on a host. This resource is
     created by clients and scheduled onto hosts.

FIELDS:
   apiVersion   <string>
   kind         <string>
   metadata     <Object>
   spec         <Object>
```

!!! info "观察点"
    写 YAML 的完整流程：`api-resources` 确认资源类型和 API 版本 → `explain` 查看字段 → `--dry-run=client -o yaml` 生成骨架 → 修改 → `apply`。`explain` 支持深层字段（如 `kubectl explain pods.spec.containers`）。

### 4. 标签与选择器

标签（label）是挂在资源上的键值对，**选择器（selector）** 用它筛选/关联资源。这是后续所有章节（Deployment 管理 Pod、Service 选择后端等）的基础。

```bash
# 为命名空间添加标签
kubectl label ns lab name=lab

# 查看标签
kubectl get ns --show-labels

# 修改标签（--overwrite）
kubectl label ns lab name=cka --overwrite

# 删除标签（标签名后加 -）
kubectl label ns lab name-

# 按标签筛选（选择器）
kubectl get pod -l app=myapp                # 筛选含 app=myapp 的 Pod
kubectl get pod -l 'app in (myapp,nginx)'   # 多值匹配
```

### 5. Pod 基本操作

```bash
# 创建 pod（命令式）
kubectl run katacoda --image=katacoda/docker-http-server -n lab

# 查看新建的 pod（特别留意 IP 地址以及所在节点）
kubectl get pod -n lab -o wide

# 使用 pod 的 IP 访问 pod（替换为你实际看到的 IP）
curl 10.244.29.132

# 查看 pod 详细信息、日志与 YAML 定义
kubectl describe pod katacoda -n lab
kubectl logs katacoda -n lab
kubectl get -o yaml katacoda -n lab

# 编辑 pod（查看/修改配置）
KUBE_EDITOR="nano" kubectl edit pod katacoda -n lab
```

### 6. 清理

```bash
kubectl delete pod katacoda -n lab
kubectl delete ns lab
```

---

## 本章验收清单

完成本章后，逐项核对（全部 ✅ 才算达标）：

| # | 检查项 | 验证命令 | 达标标准 |
|:---:|:---|:---|:---|
| 1 | 节点就绪 | `kubectl get nodes` | 3 个节点（`node1`/`node2`/`node3`）全部 `Ready` |
| 2 | 系统组件正常 | `kubectl get pods -A` | `kube-system` 等系统 Pod 全部 `Running`（或 `Completed`） |
| 3 | CNI 网络可用 | `kubectl get pods -n kube-system \| grep calico` | `calico` 相关 Pod `Running`，无 `CrashLoopBackOff` |
| 4 | containerd cgroup 驱动 | `grep SystemdCgroup /etc/containerd/config.toml` | 3 台节点均为 `SystemdCgroup = true` |
| 5 | 镜像拉取链路通 | `kubectl run test --image=busybox -- sleep 3600` | `test` Pod 快速 `Running`，`kubectl delete pod test` 能清理 |
| 6 | 跨节点调度 | 查看第 5 项 Pod 的 `NODE` 列 | Pod 调度到 worker（`node2`/`node3`）而非 master |
| 7 | （延迟项）StorageClass | `kubectl get storageclass` | **本阶段为空属正常**——按教学顺序在 [实验 11](11-storage.md) Lab 4 安装（此处不装） |
| 8 | `kubectl` 交互熟悉 | 完成“Kubectl 基础与公共操作”小节的命令 | 能独立完成查看/创建/描述/编辑/删除资源 |
| 9 | 网络连通性自查 | 回顾前置检查记录 | 了解本环境哪些海外域名可达、哪些走了加速/镜像源 |
| 10 | 平台二进制完整性（CKS） | `sha512sum --check` + `dpkg --verify kubeadm kubelet kubectl` | 3 个核心二进制均为 `OK`，且 `kubernetes.list` 含 `signed-by` |

## 本章小结

- **核心链路**：系统准备（关 swap、加载模块、sysctl）→ containerd 2.2（`SystemdCgroup = true` + 镜像加速）→ 安装 `kubelet`/`kubeadm`/`kubectl` → `kubeadm init`（提前注入 `pause` 镜像）→ worker `join` → 部署 Calico v3.32.4 → **平台二进制完整性校验（CKS 域 1）**。
- **与后续实验的衔接**：
    - [实验 04 解析 Pod 与多容器协作](04-pod.md)：在刚建好的 3 节点集群上深入 Pod 生命周期、探针与原生 Sidecar
    - [实验 10 南北向流量（Gateway API & Ingress TLS）与微隔离](10-gateway-ingress-networkpolicy.md)：按需部署 Envoy Gateway v1.10（替代已退役的 `ingress-nginx`）
    - [实验 11 持久化存储](11-storage.md)：在 Lab 4 补齐默认 StorageClass（`local-path-provisioner`）
    - [实验 18 集群维护、升级与 API 迁移](18-cluster-maintenance.md)：基于 `kubeadm` 演练升级（v1.37 → v1.38）与 etcd 备份恢复

---

## 附录 F：2026-08 三节点历史实测记录（v1.36.3 归档对照）

!!! info "归档说明"
    本节保留一次**真实的国内云从零安装全过程**（2026-08，3 台国内云主机，Ubuntu 24.04.4 / 4 核 8G，K8s v1.36.3 基线），包含踩到的坑、根因与修复。目的：让后来者知道“手册为什么这么写”——每个预防步骤背后都有一个真实事故。新版本（v1.38.0 + containerd 2.4.3 + Calico v3.32.4）标准上游流程已于 2026-12 在 GCP 3 节点集群实测验证（见附录 C 与 `CHANGELOG.md` v3.0.1），国内云镜像加速站适配项标注为 `⏳ 国内镜像加速待阿里云/华为云实测`。

### F.1 环境与最终版本

| 项 | 值 |
|:---|:---|
| 云厂商/规格 | 国内云 3 台，4 核 / 7.4GB / 40GB，同内网（`192.168.0.x/24`） |
| 操作系统 | Ubuntu 24.04.4 LTS（内核 `6.8.0-106`） |
| 历史实测版本 | `kubelet`/`kubeadm`/`kubectl` **v1.36.3**、containerd **2.2.1**、Calico v3.29.1、`metrics-server` v0.9.0（`local-path` 按教学顺序在 [实验 11](11-storage.md) Lab 4 安装） |
| 加速站 | `docker.1panel.live`（主）+ `docker.m.daocloud.io`（备） |
| 镜像仓库 | `registry.aliyuncs.com/google_containers`（`registry.k8s.io` 本环境不可达） |

### F.2 实测时间线与踩坑记录

| # | 步骤 | 现象 | 根因 | 修复（已固化进正文） |
|:---:|:---|:---|:---|:---|
| 1 | 前置检查 | `docker.io` 直连超时；`registry.k8s.io` 可达（307）；`pkgs.k8s.io` 可达（302）；`dl.k8s.io` 返回 `v1.36.3` | 国内网络对海外源连通性参差 | 前置检查第 3 步：加速站预测试 + 版本探测，输出主站/备站/镜像仓库三选 |
| 2 | 步骤 5 init | **`init` 卡 `wait-control-plane`**，`journalctl -u kubelet` 报 `failed to get sandbox image "registry.k8s.io/pause:3.10.1"` | kubelet 创建 Pod 沙箱默认从 `registry.k8s.io` 拉 pause；`--image-repository` 只作用于控制面组件、**不覆盖** kubelet 的沙箱镜像；且 kubeadm 预热的 pause 是 3.10.2 而 kubelet 内置默认要 **3.10.1** | 步骤 5 ②：`ctr` 拉国内 pause + **把常见版本（3.10/3.10.1/3.10.2）全部 tag** 成 `registry.k8s.io/pause:*`，重启 kubelet 即可，**不要急着 reset** |
| 3 | init 失败后 | `kubectl get nodes` 报 **`Forbidden`（User "kubernetes-admin" cannot list ...）** | v1.36 起 kubeadm 把 admin 组从 `system:masters` 改为 `kubeadm:cluster-admins`（走 RBAC binding）；init 中断时该 binding 未创建 | 用 `export KUBECONFIG=/etc/kubernetes/super-admin.conf`（`system:masters` 超级组）救急 + 补建 `kubeadm:cluster-admins` binding |
| 4 | 步骤 3 加速 | `hosts.toml` 配了但拉取仍直连 `registry-1.docker.io` 超时 | **TOML 双引号丢失**导致配置解析失败、containerd 静默回退直连 | 步骤 3 特别提示：引号不能丢 + `cat` 核对 |
| 5 | 步骤 8 calico | `calico-node` 全部 `ImagePullBackOff` | calico 三件套在 `docker.io`，加速站对**部分镜像 403**：实测 `docker.1panel.live` 对 `calico/cni` 返回 **403**，对 node/controllers 正常 | 步骤 8：3 台节点**先预拉 + 多站 fallback 链**（1panel 失败自动换 daocloud/jiaxin），tag 成本地镜像 |
| 6 | 步骤 10 冒烟 | `busybox` 秒拉、跨节点调度成功 | — | 验证通过（见 F.3） |
| 7 | [实验 07](07-autoscaling-and-resources.md) `metrics-server` | `kubectl top node` 报 `Metrics API not available`，pod 日志报 kubelet 证书校验失败 | 官方 `components.yaml` 的 `--secure-port` 参数实际是 **10250**（非早期版本的 4443），按旧版 `sed` 定位加 `--kubelet-insecure-tls` 会加不上 | [实验 07](07-autoscaling-and-resources.md) Lab 1 用 `kubectl patch` 或按实际 `--secure-port=` 定位追加 `--kubelet-insecure-tls` |
| 8 | worker 重装 | `node3` 完全重置（reset + 清镜像）后按附录 D 脚本重装 | — | **端到端验证通过**：脚本可用、pause 预防生效（join 后无 sandbox 报错）、fallback 链实测复现（cni 走 daocloud）、`node3` 重新 Ready |
| 9 | 自动化环境 | 附录 D 脚本在无 TTY 下 `gpg` 报 `cannot open '/dev/tty'` | `gpg` 需要 TTY；自动化/脚本环境没有 | `gpg` 加 **`--batch`**（正文步骤 4 + 附录 D 已同步） |

### F.3 冒烟测试结果（实验 04–23 核心链路历史记录）

| 验证项 | 命令 | 结果 |
|:---|:---|:---|
| Deployment 扩缩容 | `kubectl create deployment nginx --replicas=3` + `scale 5` | ✅ 3→5 副本 |
| Service 访问 | `kubectl expose deployment nginx --port=80` + 集群内 `curl` ClusterIP | ✅ 返回 nginx 页面 |
| PVC 动态卷 | PVC(1Gi) → `local-path` 自动 PV → Pod 写文件 | ✅ Bound + 数据写入 |
| ConfigMap | `create configmap` + 挂载读取 | ✅ `user=bob` |
| SA + RBAC | `create sa` + `create token` + `rolebinding` | ✅ JWT token + `view` 角色 |
| `metrics-server` | 部署 + `kubectl top node` | ✅ 三节点 CPU/内存数据 |
| HPA | `kubectl autoscale --cpu=50%`（旧语法 `--cpu-percent=50` 已弃用） | ✅ `cpu: 0%/50%` 有真实指标 |

### F.4 结论

**正文 + 附录 A–E 在实测环境下按步骤执行可一次成功**（历史踩坑均已在前置检查/步骤/故障清单中固化为预防或处理手段）。**两个最关键的预防动作**：① `init` 前注入 pause 沙箱镜像（坑 #2）；② Calico 预拉用多站 fallback（坑 #5）。新环境部署请务必先做**前置检查第 3 步**（加速站 + 版本预测试），不要跳过。
