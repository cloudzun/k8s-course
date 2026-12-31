# Kubernetes 容器云原生实战课程 · 实验手册合集（14 实验）

> 一源多出标准 Markdown 合集 · 3 节点集群实操体系

> 本文件由 `scripts/export_standard_md.py` 自动从源码转译合并，已将网页版交互组件降级为标准 Markdown，可直接导入飞书或离线阅读。


---

# 实验镜像清单与国内下载指引

> **对应教材**：第 3 章 集群安装与配置（全课程前置） ｜ **版本基线**：Kubernetes v1.38.0 · containerd 2.4.3 · Calico v3.32.4 · Envoy Gateway v1.10.0 ｜ **覆盖范围**：实验 01–14 全量镜像清单与预拉策略 ｜ **CKA 考核域**：域 1–5 通用环境准备

> ℹ️ **用途与实测说明**
> 授课或搭建实验环境前，对照本表预拉镜像。本版标准上游链路（`registry.k8s.io` / `quay.io` / `docker.io` / Helm OCI）已于 **2026-12 在 GCP 3 节点集群（Ubuntu 24.04.5 LTS，Kubernetes v1.38.0 + containerd v2.4.3 + Calico v3.32.4 + Envoy Gateway v1.10.0 + Headlamp + Helm v4.3.3）** 全部实测通过；国内机房加速链路延续 **2026-08 3 节点阿里云实测基线**，v1.38 新增镜像在国内各云厂加速站的逐项可达性标注为 `⏳ 国内镜像加速待阿里云/华为云实测`（`docker.io` 系走 containerd 加速配置，见 [实验 01](01-cluster-installation.md) 步骤 3；`registry.k8s.io` 走阿里云 `google_containers`；`quay.io` 走 `daocloud` 加速）。


## 一、镜像难度总览

| 难度 | 含义 | 镜像 |
|:---:|:---|:---|
| ✅ 可拉 | `docker.io` 主流镜像，配了加速即可 | `busybox`、`nginx`（1.25/1.26/1.27/latest）、`katacoda/docker-http-server`、`mysql:5.7`、`wordpress:php8.2-apache`、`redis:7`、`ubuntu`、`memcached`、`registry:2`、`nicolaka/netshoot`、`resouer/ubuntu-bc`、`perl` |
| 🟡 需配置 | 非 `docker.io` 源或需多站 fallback，按 [实验 01](01-cluster-installation.md) 加速方案处理 | `registry.k8s.io` 控制面全家（`kube-apiserver` 等）、`quay.io/calico/*`（v3.32.4 `cni`/`node`/`kube-controllers`）、`envoyproxy/gateway` & `envoyproxy/envoy`（替代已退役的 `ingress-nginx`）、`ghcr.io/headlamp-k8s/headlamp`（替代已归档的 `kubernetes-dashboard`）、`metrics-server`、`coredns`、`etcd`、`pause`、`rancher/local-path-provisioner`、`quay.io` 监控系（`prometheus`/`grafana`/`alertmanager`/`node-exporter`） |
| 🔴 受限 | 实测国内公共渠道拉不动 | `nginx:1.7.9`（已弃用，实验 03 改用 `1.25 → 1.26 → 1.27` 升级链）、`ghcr.io/kedacore/*`（KEDA，可选进阶实验，可跳过） |

> ⚠️ **版本演进：Envoy Gateway 替代 ingress-nginx & Headlamp 替代 Kubernetes Dashboard（2026）**
>
> - 社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日归档退役（EOL）**，本课程 v3.0 基线已全面切换为 **Gateway API + Envoy Gateway v1.10.0**（见 [实验 07](07-network-and-service.md) Lab 5 与 [实验 11](11-wordpress-app.md)）。
> - 社区 `kubernetes/dashboard` 已于 **2026 年 1 月 21 日归档**（原 Helm 仓库 `https://kubernetes.github.io/dashboard/` 返回 404），官方 SIG UI 推荐替代为 **Headlamp**（`https://kubernetes-sigs.github.io/headlamp/`，见 [实验 09](09-authentication-and-authorization.md) Lab 6）。


## 二、按实验分组的镜像清单

### 实验 01 集群安装（必做）

| 镜像 | 来源 | 难度 | 说明 |
|:---|:---|:---:|:---|
| `kube-apiserver:v1.38.0` / `kube-controller-manager:v1.38.0` / `kube-scheduler:v1.38.0` / `kube-proxy:v1.38.0` / `pause:3.10.2` | `registry.k8s.io` | 🟡 | **已实测确认 v1.38.0 精确标签**；国内环境用阿里云 `registry.aliyuncs.com/google_containers` 替代（[实验 01](01-cluster-installation.md) 步骤 5，`⏳ 国内镜像加速待阿里云/华为云实测`） |
| `etcd:3.7.3-0` | `registry.k8s.io` | 🟡 | **已实测确认**（v1.37.4 为 `3.7.0-0`，升级至 v1.38.0 自动升至 `3.7.3-0`） |
| `coredns/coredns:v1.15.0` | `registry.k8s.io` | 🟡 | **已实测确认**（v1.37.4 为 `v1.14.6`，升级至 v1.38.0 自动升至 `v1.15.0`） |
| `calico/cni`、`calico/node`、`calico/kube-controllers`（**v3.32.4**） | `quay.io/calico` | 🟡 | **已实测确认**：Calico v3.32.4 官方清单默认从 `quay.io/calico/*:v3.32.4` 拉取（不再用 `docker.io/calico`）；国内建议走 `quay.m.daocloud.io` 加速或预拉 + `ctr tag`（`⏳ 国内镜像加速待阿里云/华为云实测`） |
| `envoyproxy/gateway`、`envoyproxy/envoy`（**v1.10.0**） | `docker.io/envoyproxy` | 🟡 | **已实测通过**：Gateway API 控制器与数据面（[实验 07](07-network-and-service.md) Lab 5 按需通过 `oci://docker.io/envoyproxy/gateway-helm --version v1.10.0` 部署；`⏳ 国内镜像加速待阿里云/华为云实测`） |
| `metrics-server` | `registry.k8s.io/metrics-server` | 🟡 | **已实测通过**（[实验 05](05-performance-and-monitoring.md) Lab 1 安装）；国内用阿里云或加速站替代 |
| `rancher/local-path-provisioner`（**v0.0.35**） | `docker.io` | ✅ | **已实测通过**；按教学红线延迟至 **实验 08 Lab 4** 安装 |
| `busybox` | `docker.io/library` | ✅ | 全程通用 |

### 实验 02 Pod（13 个 Lab，必做为主）

`busybox`、`nginx`、`memcached`、`redis` —— 全部 ✅ `docker.io`（含新增 Lab 13 原生 Sidecar，已实测通过）。

### 实验 03 工作负载调度（8 个 Lab）

- `nginx:1.25` / `nginx:1.26` / `nginx:1.27` —— ✅（升级链演示，已从老旧 `1.7.9/1.8/1.9.1` 更换）
- `resouer/ubuntu-bc`（Job 圆周率计算）—— ✅（实测 1panel 可拉）
- `nginx:latest`、`nginx:1.28`（Lab 8 rollout 暂停与恢复）—— ✅
- `katacoda/docker-http-server`（Lab 7 DaemonSet）—— ✅（课程保留镜像，源自 Katacoda/Killercoda 在线实验环境）

### 实验 04 资源调度（9 个 Lab）

`katacoda/docker-http-server`、`nginx` —— 全部 ✅ `docker.io`。

### 实验 05 性能与监控（7 个 Lab）

`busybox`、`nginx:1.27`、`stefanprodan/podinfo:2.0.0`、`katacoda/docker-http-server`、`redis:7` —— ✅；`metrics-server` —— 🟡；**KEDA（`ghcr.io/kedacore/*`）—— 🔴 可选·进阶，可跳过**。（新增 Lab 7 原地垂直扩缩与 Pod 级资源池均已实测通过。）

### 实验 06 ConfigMap 和 Secret（9 个 Lab）

`busybox`、`mysql:5.7`、`registry:2`（Lab 8 本地私有仓库实验）—— 全部 ✅ `docker.io`。

### 实验 07 网络、Gateway API 与服务隔离（8 个 Lab）

`katacoda/docker-http-server`、`busybox:1.28` / `busybox:1.36`、`nginx:1.27` —— ✅；**Envoy Gateway v1.10.0**（`oci://docker.io/envoyproxy/gateway-helm`）—— 🟡（替代已退役的 `ingress-nginx`，已实测通过）。

### 实验 08 存储（7 个 Lab）

`busybox`、`nginx`、`mysql:5.7` —— ✅；`rancher/local-path-provisioner:v0.0.35`（Lab 4 安装 StorageClass，已实测通过）—— ✅。

### 实验 09 认证与授权（含准入策略演进）

`nginx:1.27`、`busybox` —— ✅ `docker.io`；**Headlamp**（`ghcr.io/headlamp-k8s/headlamp`，Lab 6 通过官方 Helm Chart `https://kubernetes-sigs.github.io/headlamp/` 部署，替代已于 2026-01 归档的 `kubernetes-dashboard`，已实测通过）—— 🟡（国内建议配 `ghcr.io` 加速或桌面端本地连接）。

### 实验 10 故障排查（8 个 Lab）

`busybox`、`nginx:1.27`、`nginx:notexist`（故意写错的 tag，用于排障演示，**不要预拉**）、`ubuntu`、`nicolaka/netshoot` —— ✅（`netshoot` 实测 `daocloud` 加速可拉）。

### 实验 11 WordPress 综合演练（6 个 Lab）

`wordpress:php8.2-apache`、`mysql:5.7`、`nginx` —— ✅（入口复用实验 07 部署的 Envoy Gateway，已实测通过）。

### 实验 12 集群维护与升级（4 个 Lab）

`nginx` —— ✅；升级演练 **v1.37.4 → v1.38.0** 控制面镜像（`v1.37.4`/`v1.38.0` 控制面、`etcd 3.7.0-0 → 3.7.3-0`、`coredns v1.14.6 → v1.15.0`）—— 🟡（标准源已实测通过，`⏳ 国内镜像加速待阿里云/华为云实测`）。

### 实验 13 Helm 应用交付（3 个 Lab）

`nginx`（`helm create` 骨架默认值）—— ✅；工具基线为 **Helm v4.3.3**（已实测通过）。

### 实验 14 可观测性（3 个 Lab，可选·进阶）

| 镜像 | 来源 | 难度 | 说明 |
|:---|:---|:---:|:---|
| `quay.io/prometheus/prometheus`、`alertmanager`、`node-exporter` | `quay.io` | 🟡 | `daocloud` 加速（`quay.m.daocloud.io`），见实验 14 注记 |
| `grafana/grafana` | `docker.io` | ✅ | 直接通过 `docker.io` 加速拉取 |
| `registry.k8s.io/kube-state-metrics` | `registry.k8s.io` 子路径 | 🔴 | 实验 14 注记：禁用 `kubeStateMetrics` 或预拉替代 |
| `docker.elastic.co/beats/filebeat` | `docker.elastic.co` | 🟡 | 实测可拉（无加速也通），无保障时预拉一次 |

## 三、预拉 / 离线准备建议

1. **不需要离线包**：除 `nginx:1.7.9`（已弃用）和 KEDA（可选跳过）外，全部镜像可拉。
2. **授课前预拉**：在每台节点上按本表把 ✅ / 🟡 镜像用 `ctr -n k8s.io images pull`（或安装 `cri-tools` 后用 `crictl pull`）预拉一遍，上课时零等待；Calico v3.32.4 三件套（`quay.io/calico/*`）与 `pause:3.10.2` 镜像建议按 [实验 01](01-cluster-installation.md) 预拉并 `tag`。
3. **可选实验镜像**（Prometheus 全套、`filebeat`）按需预拉；KEDA 跳过。
4. **`nginx:notexist` 不要预拉**：它是 [实验 10](10-troubleshooting.md) 排障演示用的假 tag，预拉反而会破坏“镜像拉取失败”演示效果。

> 🎯 **CKA 考点与配套配置**
>
> - containerd 2.x 加速配置（`use_local_image_pull = true` + `hosts.toml`：`docker.io` → `1panel`/`daocloud`、`registry.k8s.io` → 阿里云、`quay.io` → `daocloud`）见 [实验 01](01-cluster-installation.md) 步骤 3 与附录 B（`⏳ 国内镜像加速待阿里云/华为云实测`）。
> - 保留 `katacoda/docker-http-server` 镜像（可从 Docker Hub 正常拉取，Katacoda 在线实验环境已由 Killercoda 继承），便于对照 HTTP 响应中的 Pod 主机名观察负载均衡。


---

# K8S 群集的安装

> **对应教材**：第 3 章 集群安装与配置 ｜ **版本基线**：Kubernetes v1.38.0 · containerd 2.4.3 · Calico v3.32.4 · Envoy Gateway v1.10.0 ｜ **实验规模**：10 步安装主线 + kubectl 基础 + 附录 A–F ｜ **CKA 考核域**：域 1 集群架构、安装与配置（25%）

## 本章目标

学完本章后，你将能够：

- 独立部署一个 **3 节点 Kubernetes v1.38.0 集群**（1 个 master + 2 个 worker）
- 理解 `kubeadm` 安装流程每一步在做什么（`kubelet` / `kubeadm` / `kubectl` 三件套、containerd 2.4.3 CRI 与 `SystemdCgroup = true`、Calico v3.32.4 CNI；StorageClass 按教学顺序延迟到 [实验 08](08-storage.md) Lab 4 安装）
- 掌握国内网络环境下的**连通性检查**与**镜像加速配置**方法
- 用 `kubectl` 完成集群状态查看、命名空间与 Pod 的基本操作，熟悉交互方式

## 实验环境与时间预估

| 项 | 要求 |
|:---|:---|
| 节点数量 | 3 台（`node1` = master，`node2` / `node3` = worker） |
| 节点 IP 约定 | 本手册后续章节统一按 **`node1=192.168.0.11`、`node2=192.168.0.12`、`node3=192.168.0.13`** 编写（实际部署请替换为你自己的 IP，输出示例基于此约定） |
| 操作系统 | Ubuntu 24.04 LTS（实测 24.04.5 LTS；其他主流发行版部分命令略有差异） |
| 硬件规格 | 每台 2 核 4GB 起步（建议 4 核 8GB，后续 HPA 实验需要余量） |
| 组件版本基线 | **Kubernetes v1.38.0** · **containerd 2.4.3** · **Calico v3.32.4** · **Envoy Gateway v1.10.0**（按需在 [实验 07](07-network-and-service.md) Lab 5 部署，原 `ingress-nginx` 已于 2026-03 退役） |
| 网络 | 云主机或虚拟机均可；国内网络环境需先按“前置检查”实测连通性 |
| 预计时长 | **90–120 分钟**（含前置检查与最终验证；网络状况差时会更久） |

> ⚠️ **版本演进与集群环境提示**
>
> - 如果只有一台机器，可先按文末“附录 E：单节点快速安装”体验，但**后续章节（实验 02–14）默认是 3 节点环境**（调度、跨节点网络、NFS 存储等），强烈建议按正文完成 3 节点部署。
> - 本章标准上游安装链路（**Kubernetes v1.38.0 + containerd 2.4.3 + Calico v3.32.4**）已于 **2026-12 在 GCP 3 节点集群实测通过**；文末附录 C / F 同时保留 **2026-08 在国内云（v1.36.3 / Calico v3.29.1）环境下的完整实测记录**作为历史对照，国内各云厂 v1.38 镜像加速站适配标注为 `⏳ 国内镜像加速待阿里云/华为云实测`。


## 手动安装（3 节点·国内网络版）

> ℹ️ **参考来源说明**
> 正文流程基于国内云虚机（Ubuntu 24.04）实际部署踩坑经验整理，并已在 3 节点 **Kubernetes v1.38.0 + containerd 2.4.3 + Calico v3.32.4** 集群完成上游全流程验证。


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

> 📝 **前置检查要点**
> 务必在最开始就做——不要等装完 containerd 才发现加速站不可用，也不要等 `init` 拉镜像才发现源不通。这一步同时确定两件事：**用哪个加速站**、**装哪个 K8s 版本**（本课程基线为 `v1.38.0`；也可以用 `dl.k8s.io/release/stable.txt` 探测最新稳定版）。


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

> ⚠️ **生产避坑**
> ① 加速站对**不同镜像可用性不同**——历史实测同一批站里 `docker.1panel.live` 对 `calico/node` 正常、但对 `calico/cni` 返回 **403**（换 `docker.m.daocloud.io` 成功）；② 加速站可用性随时间变化，**每次部署都要重新测**，别沿用上次结果。


#### 4. 资源规划

2 核机器只够跑单节点 K8s 基础组件 + 少量应用 Pod。如果计划部署较多 Deployment/Pod（尤其自动扩容 HPA），提前评估好 CPU/内存总量，避免后续出现 `Insufficient cpu` 导致 Pod 一直 `Pending`。

---

### 部署步骤（kubeadm）

> ℹ️ **节点分工与 sudo 提示**
> 步骤 1–4 在 **3 台节点上都要执行**；步骤 5–6、8–10 仅在 **master（`node1`）** 执行；步骤 7 在 **worker（`node2`/`node3`）** 执行。以下命令均假设你已是 `root`（或已 `sudo -i`）。如果习惯给每条命令单独加 `sudo`，注意管道 + `tee` 写文件的场景要把 `sudo` 加在 `tee` 前面而不是 `cat` 前面，例如 `cat <<EOF | sudo tee file`。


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

> ⚠️ **失败排查**
> `modprobe: FATAL: Module br_netfilter not found` → 内核模块缺失，先 `apt-get install -y linux-modules-extra-$(uname -r)` 再试；`sysctl --system` 报 `net.bridge` 相关错误 → 确认 `br_netfilter` 已加载（`lsmod | grep br_netfilter`）。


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

> ⚠️ **生产避坑（cgroup driver 强校验）**
>
> - Ubuntu 24.04 默认使用 **cgroup v2**，`kubeadm` 与 `kubelet` 在 Kubernetes v1.38 中默认期望 `systemd` cgroup 驱动。如果忘记把 `SystemdCgroup = false` 改为 `SystemdCgroup = true`，轻则 `kubeadm init` 预检告警，重则控制面静态 Pod 反复重启、节点长期 `NotReady`。
> - `containerd config default` 提示文件不存在 → 先确认 containerd 已安装（`containerd --version`，课程基线为 **2.2.x**）；restart 后状态异常 → `systemctl status containerd` 查看报错。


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

> ⚠️ **生产避坑（hosts.toml 引号与开关）**
>
> - `crictl pull` 超时 → 先确认 `use_local_image_pull` 已是 `true`（`grep use_local_image_pull /etc/containerd/config.toml`），再确认 `hosts.toml` 里的加速站地址正确；还不行就换前置检查第 3 步选出的另一个加速站试试。原理见附录 B。
> - `hosts.toml` 是 **TOML 格式，双引号不能丢**——`server = "https://docker.io"` 和 `[host."https://加速站"]` 的引号必须保留，否则 containerd 解析失败、静默回退直连 `docker.io`（表现为“配置了加速但拉取还是超时”）。写完用 `cat /etc/containerd/certs.d/docker.io/hosts.toml` 核对引号是否完整。
> - `crictl` 需要单独安装（`kubeadm` 不带）；如果当前机器还没装 `crictl`（或 GitHub 下载慢），可跳过本条验证，**改用集群装好后步骤 10 的 `kubectl run test --image=busybox` 来验证 `docker.io` 加速是否生效**（kubelet 走同样的 CRI 拉取路径）。
> - `ghcr.io`、`registry.k8s.io` 等非 `docker.io` 的海外源，没有现成 CDN 加速时见下方“应急方案”。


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

> ⚠️ **失败排查（v1.38.0 实测确认）**
>
> - 2026-12 实测输出：`kubeadm version -o short` 为 `v1.38.0`，`kubectl version --client` 为 `Client Version: v1.38.0` / `Kustomize Version: v5.8.3`。
> - `Release.key` 下载失败 → `pkgs.k8s.io` 不通，按上面说明换阿里云源；`apt-get update` 报 GPG 错误 → 确认 keyring 路径与 `signed-by` 一致。**三台节点务必装同一个小版本**（若不一致，worker 节点手动指定与 master 相同的版本号）。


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

> ⚠️ **生产避坑与 init 失败排查**
>
> - **不要用 `192.168.0.0/16` 作为 `--pod-network-cidr`**，会跟节点自身网段冲突（很多云主机内网就是 `192.168.x.x/24`）！
> - `init` 卡在 `error execution phase wait-control-plane` 且 `journalctl -u kubelet` 报 **`failed to get sandbox image "registry.k8s.io/pause:xxx"`** → 就是 pause 沙箱镜像没注入成功，回到上面 ② 重新注入（确认 `ctr -n k8s.io images list -q | grep pause` 有 `registry.k8s.io/pause:<版本>`），然后 `systemctl restart kubelet`；**不要急着 reset 重来**。
> - `init` 卡在 `wait-control-plane` 且日志报 `PullImage` 超时（非 pause）→ 控制面镜像拉取失败，换 `IMAGE_REPO` 重试（先 `kubeadm reset -f` 清理）。
> - 报 `[ERROR CRI]` → 确认 containerd 在运行且 `SystemdCgroup = true` 已配置。
> - **`init` 失败后 `kubectl get nodes` 报 `Forbidden`**（`User "kubernetes-admin" cannot list ...`）→ 自 v1.36+ 起 kubeadm 使用 `kubeadm:cluster-admins` 组（依赖 RBAC binding，init 中断时 binding 未创建），此时用 **`super-admin.conf`** 救急：`export KUBECONFIG=/etc/kubernetes/super-admin.conf`（该文件用户属于 `system:masters` 组），再补建 binding：`kubectl create clusterrolebinding kubeadm:cluster-admins --group=kubeadm:cluster-admins --clusterrole=cluster-admin`。


**`init` 成功后务必保存输出末尾的 `join` 命令**（`kubeadm join ... --token ... --discovery-token-ca-cert-hash ...`），步骤 7 要用；如果丢了也没关系，可用步骤 7 的方法重新生成。

#### 6. 配置 kubeconfig（仅 master）

```bash
mkdir -p $HOME/.kube && cp /etc/kubernetes/admin.conf $HOME/.kube/config
# 写入 ~/.bashrc: export KUBECONFIG=/etc/kubernetes/admin.conf
```

> ⚠️ **失败排查**
> `cp` 报权限错误 → 确认是 root 或在 `sudo -i` 状态；配完后 `kubectl get nodes` 报 `connection refused` → 检查 `init` 是否真的成功。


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

> ℹ️ **观察点与排障提示**
>
> - 显式加上 `--cri-socket=unix:///var/run/containerd/containerd.sock` 可避免多运行时环境下探测出错，与正文 `kubeadm init` 保持一致。
> - 看到 `This node has joined the cluster` 即加入成功。若 `join` 后节点长期 `NotReady`，先 `kubectl describe node <节点名>` 看 `Conditions`：CNI 尚未安装（下一步装 Calico）属于正常等待；若报 sandbox 镜像拉取失败则检查 pause 注入。
> - 若 `join` 报 `token has expired`，回 master 重新执行 `kubeadm token create --print-join-command`；报 `[ERROR CRI]: container runtime is not running`，执行 `systemctl status containerd` 排查。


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

> ⚠️ **失败排查（Calico v3.32.4 实测验证 + 云主机 VXLAN 避坑）**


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

> 🎯 **关于七层网关（Envoy Gateway v1.10）**
> 安装阶段暂不部署七层入口网关。在 [实验 07](07-network-and-service.md) Lab 5 中会使用 Helm 部署 **Envoy Gateway v1.10**（原生支持 Gateway API v1）；原社区 `ingress-nginx` 已于 2026-03 归档退役，不再推荐安装。


#### 9. 装默认 StorageClass —— 本手册【延迟到 实验 08 Lab 4】安装

> 📝 **教学顺序说明（历史红线）**
> 本手册刻意**不在安装阶段装 StorageClass**——“存储类（StorageClass）”是 [实验 08](08-storage.md) Lab 4 的核心概念，为了在讲到概念时再动手、避免“没学过就先装好了”，这里跳过。**此时集群没有默认 StorageClass 是正常的**（`kubectl get sc` 为空）。等到 **[实验 08](08-storage.md) Lab 4“使用存储类动态交付”** 时再安装。


如果需要提前装（比如想先跑其他需要 PVC 的实验），可手动执行：

```bash
kubectl apply -f https://raw.githubusercontent.com/rancher/local-path-provisioner/master/deploy/local-path-storage.yaml
kubectl patch storageclass local-path -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"true"}}}'
```

> ⚠️ **失败排查**
> `local-path` 的 helper Pod 一直 `ContainerCreating` 最后超时 → 该镜像在 `docker.io`，确认镜像加速配置，或走下方“应急方案”曲线导入。


#### 10. 验证（master）

```bash
kubectl get nodes          # 应为 3 个节点全部 Ready
kubectl get pods -A        # 系统 Pod 应全部 Running

# 验证 CNI + 镜像拉取链路通畅
kubectl run test --image=docker.io/library/busybox --restart=Never -- sleep 3600
kubectl get pod test -o wide   # 几秒内应变 Running，并注意它被调度到哪个节点（worker）
kubectl delete pod test        # 验证完清理掉测试 Pod
```

> ℹ️ **观察点**
> 3 节点环境下，Pod 会被调度到 **worker 节点**（`node2`/`node3`）上，master 默认不承载业务负载——这是正常设计，不是故障。若看到 `kubectl get nodes` 显示 master 有 `control-plane` 污点导致无法调度，属预期行为，后续 [实验 04](04-resource-scheduling.md) 会讲如何让 master 承载负载。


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
| PVC 一直 `Pending`，helper-pod 一直 `ContainerCreating` 最后超时（[实验 08](08-storage.md) Lab 4 安装 `local-path` 时） | `local-path-provisioner` 本身镜像被墙（`docker.io`） | 配置好镜像加速或走曲线导入法 |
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

> ⚠️ **导入注意事项**
> 大镜像（300MB+）在目标机器上 `ctr images import` 偶尔会莫名卡住不动（CPU/IO 都空闲，进程处于 sleeping 状态）。遇到这种情况直接 kill 掉重试一次通常能解决，不必死等。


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

> ℹ️ **时效性说明**
> 加速站的可用性和限流策略会随时间变化，这份清单有时效性，正式使用前建议重新跑一遍上述测试脚本验证。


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
| 七层网关 | **Envoy Gateway v1.10.0**（[实验 07](07-network-and-service.md) 按需安装） | 原 `ingress-nginx`（2026-03 已退役） | 严禁新部署社区 `ingress-nginx` |
| Web UI | **Headlamp**（[实验 09](09-authentication-and-authorization.md) Lab 6 按需安装） | 原 `kubernetes-dashboard`（2026-01 已归档） | 官方 SIG UI 继任项目 |
| Helm | **v4.3.3**（[实验 13](13-helm-delivery.md)） | v3.x（2027-02 EOL） | 默认启用 Server-Side Apply 与 `kstatus` |
| CRI 镜像仓库（控制面） | `registry.k8s.io`（国内用阿里云替代，`⏳ 国内镜像加速待阿里云/华为云实测`） | `registry.aliyuncs.com/google_containers` | 按前置检查第 3 步实测决定 |
| 存储：`local-path-provisioner` | `rancher/local-path-provisioner:v0.0.35` | 同左 | **按教学红线在 [实验 08](08-storage.md) Lab 4 安装** |
| `metrics-server` | 最新稳定版（[实验 05](05-performance-and-monitoring.md) Lab 1 安装） | v0.9.0 | 需追加 `--kubelet-insecure-tls`（`--secure-port` 为 `10250`） |
| Pod 网段 | `10.244.0.0/16` | `10.244.0.0/16` | 需与节点自身网段（如 `192.168.x.x/24`）区分开 |
| 国内镜像加速站 | `docker.1panel.live` + `quay.m.daocloud.io`（`⏳ 国内镜像加速待阿里云/华为云实测`） | `docker.1panel.live` + `docker.m.daocloud.io` | 国内机房部署前务必按前置检查第 3 步逐站实测 |

> ⚠️ **版本说明**
> 新部署请先确认 `pkgs.k8s.io` / `dl.k8s.io` 的可用补丁版本，不要盲目复制历史小版本号。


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

> ⚠️ **脚本使用注意**
>
> - 跟正文一样，**先做前置检查再跑这个脚本**：如果这台新节点的 `pkgs.k8s.io` 不通，脚本里的下载会失败，需按正文步骤 4 换成阿里云的 kubernetes apt 镜像源。
> - 脚本已加 `gpg --batch`（无 TTY 环境必需）；若 `apt-get update` 报 GPG 错误或 `Release.key` 下载损坏（`gpg: no valid OpenPGP data`），删掉 `/etc/apt/keyrings/kubernetes-apt-keyring.gpg` 后重跑本段即可。


---

### 附录 E：单节点快速安装（可选）

如果只有一台机器，只想快速体验 K8s，可以按正文的步骤 1–6 装好 master 后，**跳过步骤 7（不需要 worker）**，然后：

**1. 去掉 master 的调度污点**（否则 Pod 调度不上）：

```bash
kubectl taint nodes --all node-role.kubernetes.io/control-plane-
```

**2. 继续步骤 8 装 CNI，步骤 10 验证**（StorageClass 按教学顺序在 [实验 08](08-storage.md) Lab 4 安装）。

> ℹ️ **单节点差异说明**
> 单节点下 Pod 会调度到 master 本机。注意：**该形态与后续章节（实验 02–14）默认的 3 节点环境不一致**（单节点没有跨节点调度、没有多节点网络与 NFS 存储实验），仅适合快速体验或资源受限场景。


## 使用在线沙盒

如果没有足够的硬件资源，可以考虑使用 https://killercoda.com/ 提供的 [Kubernetes Playground](https://killercoda.com/playgrounds/scenario/kubernetes)（支持最新 Kubernetes 稳定版）。

使用要点：

- 建议使用 GitHub 账号进行注册，体验最好。
- 如果没有 GitHub 账号，可以使用常用邮箱注册，开启场景时可能需要再次验证。
- 每个场景最长运行时间是 1 小时。
- 目前 Playground 环境免费。

## Kubectl 基础与公共操作

> ℹ️ **全课程公共基础**
> 本节是后续所有章节（实验 02–14）的**公共基础**：`kubectl` 命令体系、YAML 基本语法、命名空间、标签与选择器、Pod 基本操作。后续章节不再重复讲解，直接引用本节。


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

> 🎯 **CKA 考点**
> 用 `--dry-run=client -o yaml` 生成骨架是避免手写缩进错误的推荐做法；`kubectl apply` 是幂等的（可重复执行），`kubectl create` 重复执行会报已存在。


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

> ℹ️ **观察点**
> 写 YAML 的完整流程：`api-resources` 确认资源类型和 API 版本 → `explain` 查看字段 → `--dry-run=client -o yaml` 生成骨架 → 修改 → `apply`。`explain` 支持深层字段（如 `kubectl explain pods.spec.containers`）。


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
| 7 | （延迟项）StorageClass | `kubectl get storageclass` | **本阶段为空属正常**——按教学顺序在 [实验 08](08-storage.md) Lab 4 安装（此处不装） |
| 8 | `kubectl` 交互熟悉 | 完成“Kubectl 基础与公共操作”小节的命令 | 能独立完成查看/创建/描述/编辑/删除资源 |
| 9 | 网络连通性自查 | 回顾前置检查记录 | 了解本环境哪些海外域名可达、哪些走了加速/镜像源 |

## 本章小结

- **核心链路**：系统准备（关 swap、加载模块、sysctl）→ containerd 2.2（`SystemdCgroup = true` + 镜像加速）→ 安装 `kubelet`/`kubeadm`/`kubectl` → `kubeadm init`（提前注入 `pause` 镜像）→ worker `join` → 部署 Calico v3.32.4。
- **与后续实验的衔接**：
    - [实验 02 Pod](02-pod.md)：在刚建好的 3 节点集群上深入 Pod 生命周期、探针与原生 Sidecar
    - [实验 07 网络、Gateway API 与服务隔离](07-network-and-service.md)：按需部署 Envoy Gateway v1.10（替代已退役的 `ingress-nginx`）
    - [实验 08 存储](08-storage.md)：在 Lab 4 补齐默认 StorageClass（`local-path-provisioner`）
    - [实验 12 集群维护与运维](12-cluster-maintenance.md)：基于 `kubeadm` 演练升级（v1.37 → v1.38）与 etcd 备份恢复

---

## 附录 F：2026-08 三节点历史实测记录（v1.36.3 归档对照）

> ℹ️ **归档说明**
> 本节保留一次**真实的国内云从零安装全过程**（2026-08，3 台国内云主机，Ubuntu 24.04.4 / 4 核 8G，K8s v1.36.3 基线），包含踩到的坑、根因与修复。目的：让后来者知道“手册为什么这么写”——每个预防步骤背后都有一个真实事故。新版本（v1.38.0 + containerd 2.4.3 + Calico v3.32.4）标准上游流程已于 2026-12 在 GCP 3 节点集群实测验证（见附录 C 与 `CHANGELOG.md` v3.0.1），国内云镜像加速站适配项标注为 `⏳ 国内镜像加速待阿里云/华为云实测`。


### F.1 环境与最终版本

| 项 | 值 |
|:---|:---|
| 云厂商/规格 | 国内云 3 台，4 核 / 7.4GB / 40GB，同内网（`192.168.0.x/24`） |
| 操作系统 | Ubuntu 24.04.4 LTS（内核 `6.8.0-106`） |
| 历史实测版本 | `kubelet`/`kubeadm`/`kubectl` **v1.36.3**、containerd **2.2.1**、Calico v3.29.1、`metrics-server` v0.9.0（`local-path` 按教学顺序在 [实验 08](08-storage.md) Lab 4 安装） |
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
| 7 | [实验 05](05-performance-and-monitoring.md) `metrics-server` | `kubectl top node` 报 `Metrics API not available`，pod 日志报 kubelet 证书校验失败 | 官方 `components.yaml` 的 `--secure-port` 参数实际是 **10250**（非早期版本的 4443），按旧版 `sed` 定位加 `--kubelet-insecure-tls` 会加不上 | [实验 05](05-performance-and-monitoring.md) Lab 1 用 `kubectl patch` 或按实际 `--secure-port=` 定位追加 `--kubelet-insecure-tls` |
| 8 | worker 重装 | `node3` 完全重置（reset + 清镜像）后按附录 D 脚本重装 | — | **端到端验证通过**：脚本可用、pause 预防生效（join 后无 sandbox 报错）、fallback 链实测复现（cni 走 daocloud）、`node3` 重新 Ready |
| 9 | 自动化环境 | 附录 D 脚本在无 TTY 下 `gpg` 报 `cannot open '/dev/tty'` | `gpg` 需要 TTY；自动化/脚本环境没有 | `gpg` 加 **`--batch`**（正文步骤 4 + 附录 D 已同步） |

### F.3 冒烟测试结果（实验 02–14 核心链路历史记录）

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


---

# 解析 Pod

> **对应教材**：第 4 章 Pod 与容器 ｜ **版本基线**：Kubernetes v1.38 · Native Sidecar GA ｜ **实验规模**：13 个 Lab（10 必做 / 3 推荐 / 0 可选） ｜ **CKA 考核域**：域 2 工作负载与调度（15%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **公共基础**：`kubectl` 命令体系、YAML 语法、命名空间、标签等基础见 [实验 01](01-cluster-installation.md) “Kubectl 基础与公共操作”
- **自包含说明**：本手册所有 YAML 文件已内嵌在对应 Lab 中，**无需克隆任何外部仓库**；按 Lab 中的 `nano xxx.yaml` 步骤创建文件即可

> ℹ️ **参考输出说明**
> 各 Lab 中的终端输出为参考示例（基于本手册约定的 `192.168.0.x` 环境），实际 Pod IP、节点分布、`AGE` 等会因环境不同而不同，请重点关注输出**结构**而非具体数值。新增的 Lab 13 原生 Sidecar 已于 2026-12 在 3 节点 Kubernetes v1.38.0 集群实测通过并回填真实回显。


**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 极简创建 Pod | 两个必填属性；Pod 独立 IP | 必做 |
| Lab 2 创建多容器 Pod | 多容器共享 Pod IP/生命周期 | 必做 |
| Lab 3 使用 Init 容器完成初始化 | init 顺序执行、等依赖 | 必做 |
| Lab 4 定义镜像拉取策略 | 三种 `imagePullPolicy` | 必做 |
| Lab 5 注入环境变量 | `env` 注入方式 | 必做 |
| Lab 6 定义 Pod 执行的任务 | `command`/`args` 覆盖默认启动命令 | 必做 |
| Lab 7 增加标签和注解 | 标签/注解用途 | 必做 |
| Lab 8 Pod 健康检查（探针） | `liveness`/`readiness`/`startup` | 必做 |
| Lab 9 容器生命周期钩子 | `postStart`/`preStop` 与优雅终止 | 必做 |
| Lab 10 Pod 资源请求与限制 | `requests`/`limits` 基础 | 必做 |
| Lab 11 sidecar 模式实战 | 传统边车容器扩展主容器 | 推荐 |
| Lab 12 QoS 等级观察 | `Guaranteed`/`Burstable`/`BestEffort` | 推荐 |
| Lab 13 使用原生 Sidecar 容器 | `initContainers[].restartPolicy: Always` 启停顺序 | 推荐 |

---

## Lab 1 极简创建 Pod

> **目标**：用命令行创建一个最小 Pod，再用 YAML 文件创建一个 Pod，并用 Pod IP 访问其服务。
> **验证概念**：Pod 的两个必填属性（`name` 与 `image`）；Pod 拥有独立 IP（`10.244.x.x`）；`kubectl` 命令式（`run`）与声明式（`apply`）两种创建方式。

使用命令行创建 Pod，注意两个必须的属性（名称和镜像）：

```bash
kubectl run nginx --image=nginx
```

查看 Pod：

```bash
kubectl get pods
```

```text
root@node1:~/k8slab# kubectl get pods
NAME    READY   STATUS    RESTARTS   AGE
nginx   1/1     Running   0          97s
```

> ℹ️ **观察点**
> `STATUS=Running` 表示 Pod 创建成功；`1/1` 表示 1 个容器中有 1 个就绪。


观测其他属性，比如 IP 地址、所在节点：

```bash
kubectl get pods -o wide
```

```text
NAME    READY   STATUS    RESTARTS   AGE    IP             NODE    NOMINATED NODE   READINESS GATES
nginx   1/1     Running   0          116s   10.244.135.2   node3   <none>           <none>
```

> ℹ️ **观察点**
> `IP` 是 Pod 在集群内的独立 IP（`10.244.x.x` 网段，来自 CNI 分配）；`NODE` 是 Pod 被调度到的节点（本例 `node3`）。**Pod 之间靠这个 IP 互通**，这是后续 Service 的基础。


删除现有 Pod，准备用声明式 YAML 另起炉灶：

```bash
kubectl delete pod nginx
```

```text
root@node1:~/k8slab# kubectl delete pod nginx
pod "nginx" deleted
```

创建 YAML 文件，使用最简配置：

```bash
nano nginx.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx
spec:
  containers:
  - name: nginx
    image: nginx
```

> 📝 **配置要点**
> 这是 Pod 的最简 YAML——`apiVersion: v1` + `kind: Pod`（[实验 01](01-cluster-installation.md) 公共基础 §3 讲过如何用 `api-resources`/`explain` 查这些）；`metadata.name` 与 `containers[].image` 是唯二必填项，对应命令行的 Pod 名称与 `--image`。


创建 Pod 并查看：

```bash
kubectl apply -f nginx.yaml
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/pod# kubectl get pod -o wide
NAME    READY   STATUS    RESTARTS   AGE   IP             NODE    NOMINATED NODE   READINESS GATES
nginx   1/1     Running   0          92s   10.244.135.3   node3   <none>           <none>
```

> ℹ️ **观察点**
> 用 YAML 创建的 Pod 与命令行创建的完全等价（同样有独立 IP、被调度到节点）——两种方式殊途同归，YAML 更适合需要复杂配置的场景。


使用 Pod IP 访问 Pod（替换为你实际看到的 IP）：

```bash
curl 10.244.135.3
```

```text
root@node1:~/k8slab/pod# curl 10.244.135.3
<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
...
<h1>Welcome to nginx!</h1>
...（HTML 内容省略，看到 nginx 欢迎页即可）
```

> ℹ️ **观察点**
> `curl <Pod IP>` 返回了 nginx 欢迎页——**验证 Pod 内的服务可通过 Pod IP 访问**。这是 Pod 网络的基础：Pod IP 在集群内可达（后续 [实验 07](07-network-and-service.md) 会讲如何通过 Service 和 Gateway API 暴露给更多场景）。


查看 Pod 详细信息，分段查看重点字段内容：

```bash
kubectl describe pod nginx
```

```text
root@node1:~/k8slab/pod# kubectl describe pod nginx
Name:         nginx
Namespace:    default
Node:         node3/192.168.0.13
Status:       Running
IP:           10.244.135.3
Containers:
  nginx:
    Image:          nginx
    State:          Running
    Ready:          True
    Restart Count:  0
Conditions:
  Type              Status
  Initialized       True
  Ready             True
  ContainersReady   True
  PodScheduled      True
Events:
  Type    Reason     Age    From               Message
  ----    ------     ----   ----               -------
  Normal  Scheduled  3m41s  default-scheduler  Successfully assigned default/nginx to node3
  Normal  Pulling    3m41s  kubelet            Pulling image "nginx"
  Normal  Started    3m26s  kubelet            Started container nginx
```

> ℹ️ **观察点**
> `describe` 是排查 Pod 问题的核心命令（输出已省略 Annotations/Volumes/Tolerations 等次要字段）。重点看：
>
> - `Node`：Pod 实际运行在哪个节点
> - `IP`：Pod 的集群内 IP
> - `Containers → State/Ready`：容器是否 `Running`、`Ready`
> - `Conditions`：`Initialized`/`Ready`/`ContainersReady`/`PodScheduled` 是否全部 `True`
> - `Events`：Pod 的生命周期事件（调度 → 拉镜像 → 创建 → 启动），**排查卡住的问题时看 `Events` 的报错**


查看 Pod YAML 定义（观察系统补齐的默认值）：

```bash
kubectl get pods -o yaml
```

```text
root@node1:~/k8slab/pod# kubectl get pods -o yaml
apiVersion: v1
items:
- apiVersion: v1
  kind: Pod
  metadata:
    name: nginx
    namespace: default
  spec:
    containers:
    - image: nginx
      imagePullPolicy: Always   # 默认值：未指定时为 Always（latest tag）
      name: nginx
      resources: {}
    dnsPolicy: ClusterFirst      # 默认值：使用集群 DNS
    restartPolicy: Always        # 默认值：总是重启
    nodeName: node3              # 调度器填写的实际节点
    serviceAccountName: default
    ...（其余默认字段省略：tolerations/volumes/securityContext 等）
  status:
    conditions:
    - type: Ready
      status: "True"
    phase: Running
    podIP: 10.244.135.3
```

> ℹ️ **观察点**
> 对比你写的 `nginx.yaml` 与系统的完整定义——Kubernetes 为未指定的字段**自动填了默认值**（`imagePullPolicy: Always`、`dnsPolicy: ClusterFirst`、`restartPolicy: Always` 等），并在 `status` 记录实际状态（节点、IP、Ready）。这就是声明式 API 的核心：**你声明“要什么”，系统补齐“怎么实现”**。


**清理**

本 Lab 创建的 `nginx` Pod 留供 Lab 5 与 Lab 6 作为默认对照基准复用，将在 Lab 6 结束后统一清理；若你只做 Lab 1，可执行 `kubectl delete -f nginx.yaml`。

---

## Lab 2 创建多容器 Pod

> **目标**：用一个 YAML 创建包含 3 个容器（`nginx`/`redis`/`memcached`）的 Pod，并分别进入不同容器执行命令。
> **验证概念**：一个 Pod 内可运行多个容器（共享网络/IP/生命周期）；`kubectl exec -c <容器名>` 指定进入哪个容器，不指定时默认进入第一个。

使用示例文件创建 YAML 文件：

```bash
nano many-pods.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: many-pods
spec:
  containers:
  - name: nginx
    image: nginx
  - name: redis # 多容器
    image: redis
  - name: memcached # 多容器
    image: memcached
```

> 📝 **配置要点**
> 与 Lab 1 的单容器 Pod 相比，唯一的区别是 `spec.containers` 下**并列列出多个容器**（`nginx`/`redis`/`memcached`）——每个容器有自己的 `name`/`image`，共享同一个 Pod 的网络/IP 与生命周期。多容器模式典型场景：sidecar（如日志采集伴随主应用）。


创建并查看 Pod：

```bash
kubectl apply -f many-pods.yaml
kubectl get pods
```

```text
root@node1:~/k8slab/pod# kubectl get pods
NAME        READY   STATUS    RESTARTS   AGE
many-pods   3/3     Running   0          77s
nginx       1/1     Running   0          19m
```

> ℹ️ **观察点**
> `many-pods` 的 `READY` 是 **3/3**——3 个容器全部就绪。**注意 3 个容器共享同一个 Pod IP**（一个 Pod 一个 IP，多个容器共用），这是多容器模式（如 sidecar）的基础。


查看 Pod 详细信息：

```bash
kubectl describe pod many-pods
```

```text
root@node1:~/k8slab/pod# kubectl describe pod many-pods
Name:         many-pods
Namespace:    default
Node:         node2/192.168.0.12
Status:       Running
IP:           10.244.104.3
Containers:
  nginx:
    Image:          nginx
    State:          Running
    Ready:          True
  redis:
    Image:          redis
    State:          Running
    Ready:          True
  memcached:
    Image:          memcached
    State:          Running
    Ready:          True
Conditions:
  Type              Status
  Initialized       True
  Ready             True
  ContainersReady   True
  PodScheduled      True
Events:
  Type    Reason     Age    From               Message
  ----    ------     ----   ----               -------
  Normal  Scheduled  4m18s  default-scheduler  Successfully assigned default/many-pods to node2
  Normal  Started    4m9s   kubelet            Started container nginx
  Normal  Started    3m51s  kubelet            Started container redis
  Normal  Started    3m49s  kubelet            Started container memcached
```

> ℹ️ **观察点**
> 与 Lab 1 的单容器 `describe` 对比，多容器 Pod 的关键差异（输出已省略 Container ID/Mounts 等次要字段）：
>
> - `Containers` 下列出 **3 个容器**（`nginx`/`redis`/`memcached`），每个都有独立的 `Image`/`State`/`Ready`
> - 3 个容器共用一个 `IP: 10.244.104.3`（Pod 级 IP，容器共享）
> - `Events` 里每个容器都有 `Started` 记录（3 条），可看到容器依次被创建
> - 排查多容器问题（如某容器 `CrashLoopBackOff`）时，在 `Containers` 段找到对应容器名看它的 `State` 和 `Restart Count`


进入 Pod 中的默认容器：

```bash
kubectl exec -it many-pods -- /bin/bash
```

```text
root@node1:~/k8slab/pod# kubectl exec -it many-pods -- /bin/bash
Defaulted container "nginx" out of: nginx, redis, memcached
root@many-pods:/#
```

> ℹ️ **观察点**
> `Defaulted container "nginx"`——**没指定容器时，`exec` 默认进入 YAML 里定义的第一个容器**（`nginx`）。


输入 `exit` 退出 `nginx` 容器，然后加 `-c` 参数进入 `redis` 容器并执行 `redis-cli`：

```bash
kubectl exec -it many-pods -c redis -- /bin/bash
```

在 `redis` 容器内交互：

```text
root@node1:~/k8slab/pod# kubectl exec -it many-pods -c redis -- /bin/bash
root@many-pods:/data# redis-cli
127.0.0.1:6379> exit
root@many-pods:/data# exit
exit
```

> ℹ️ **观察点**
> `redis-cli` 直接进入了 `redis` 交互命令行（`127.0.0.1:6379>`）——证明 `-c redis` 确实进入了 `redis` 容器，且容器内服务正在运行。


加 `-c` 参数进入 `memcached` 容器并执行命令：

```bash
kubectl exec -it many-pods -c memcached -- /bin/bash
```

在 `memcached` 容器内执行 `memcached --help` 后退出：

```text
root@node1:~/k8slab/pod# kubectl exec -it many-pods -c memcached -- /bin/bash
memcache@many-pods:/$ memcached --help
memcached 1.6.12
-p, --port=<num>          TCP port to listen on (default: 11211)
-U, --udp-port=<num>      UDP port to listen on (default: 0, off)
-s, --unix-socket=<file>  UNIX socket to listen on (disables network support)
...（memcached 参数列表省略，此处仅验证能进入容器并执行命令）
memcache@many-pods:/$ exit
exit
```

> ℹ️ **观察点**
> `-c memcached` 成功进入 `memcached` 容器并执行了命令（提示符变为 `memcache@many-pods`）——验证了**通过 `-c` 可进入多容器 Pod 的任意指定容器**。


**清理**

```bash
kubectl delete -f many-pods.yaml
```

---

## Lab 3 使用 Init 容器完成初始化

> **目标**：用 `initContainers` 在主容器启动前执行初始化任务（写配置、等依赖），观察“先 init 后主容器”的执行顺序。
> **验证概念**：**Init 容器是“一次性准备容器”**——按声明顺序**逐个执行**，每个必须**成功退出**（exit 0）后下一个才启动，**全部完成**后主容器才启动；任何一个 init 失败，整个 Pod 会反复重启 init 直到成功（主容器永远不启动）。典型场景：等数据库就绪、预写配置文件、下载初始化数据（CKA 高频考点）。

使用示例文件创建 YAML 文件：

```bash
nano init-pod.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: init-pod
spec:
  initContainers:          # init 容器（先于 containers 执行，全部成功后退出）
  - name: init-write       # init 1：向共享卷写初始化文件
    image: busybox
    command: ["/bin/sh", "-c", "echo 'init data ready' > /work/init.txt && echo init-write done"]
    volumeMounts:
    - name: workdir
      mountPath: /work
  - name: init-wait        # init 2：模拟“等待依赖就绪”（如数据库）
    image: busybox
    command: ["/bin/sh", "-c", "sleep 3 && echo init-wait done"]
  containers:
  - name: main             # 主容器：只有两个 init 都成功后才会启动
    image: nginx
    volumeMounts:
    - name: workdir
      mountPath: /usr/share/nginx/html
  volumes:
  - name: workdir
    emptyDir: {}           # 共享卷：init 写、主容器读
```

> 📝 **配置要点**
>
> - `spec.initContainers` 与 `spec.containers` **平级**——结构完全一样（`image`/`command`/`volumeMounts`），只是“先执行、执行完就退出”
> - **顺序执行**：`init-write` 先跑（写完退出），`init-wait` 再跑（`sleep 3` 后退出），最后才轮到 `main`
> - **共享卷传数据**：init 容器把结果写进 `emptyDir` 共享卷（`/work`），主容器在 `/usr/share/nginx/html` 读取——这是 init 容器最常见的用法（“初始化数据”交给主应用）


创建 Pod 并查看（重点观察 `STATUS` 的 `Init` 阶段）：

```bash
kubectl apply -f init-pod.yaml
kubectl get pods
```

```text
root@node1:~/k8slab/pod# kubectl apply -f init-pod.yaml
pod/init-pod created
root@node1:~/k8slab/pod# kubectl get pods
NAME        READY   STATUS     RESTARTS   AGE
init-pod    0/1     Init:0/2   0          4s
```

> ℹ️ **观察点**
>
> - 刚创建时 `Init:0/2`——**0/2 个 init 容器完成**（2 个 init 正在排队执行）
> - 几秒后变成 `Init:1/2`（`init-write` 完成）→ `Init:2/2`（`init-wait` 完成）→ `Running`（主容器启动）
> - `READY 0/1` 直到主容器就绪——**Pod 的 Ready 只算主容器**，init 阶段永远 `0/1`


等待 init 完成后再看：

```bash
kubectl get pods
```

```text
root@node1:~/k8slab/pod# kubectl get pods
NAME        READY   STATUS    RESTARTS   AGE
init-pod    1/1     Running   0          12s
```

> ℹ️ **观察点**
> `1/1 Running`——两个 init 全部成功退出，主容器 `nginx` 启动完成。**对比刚才的 `Init:0/2`，`STATUS` 的变化就是执行顺序的直观证据**。


查看详细信息确认 init 容器状态：

```bash
kubectl describe pod init-pod
```

```text
root@node1:~/k8slab/pod# kubectl describe pod init-pod
Name:         init-pod
Namespace:    default
Node:         node2/192.168.0.12
Status:       Running
Init Containers:
  init-write:
    Image:          busybox
    State:          Terminated
      Reason:       Completed
      Exit Code:    0
  init-wait:
    Image:          busybox
    State:          Terminated
      Reason:       Completed
      Exit Code:    0
Containers:
  main:
    Image:          nginx
    State:          Running
    Ready:          True
```

> ℹ️ **观察点**
>
> - 两个 init 容器状态都是 **`Terminated / Completed / Exit Code: 0`**——执行完毕且成功退出（init 容器不常驻，跑完就结束）
> - 主容器 `main` 状态 `Running`——**init 全部成功后它才启动**
> - 如果某个 init 容器 `Exit Code: 非 0` 或 `Error`——Pod 会停在 Init 阶段反复重启它，主容器永远不启动（排查时看这段）


进入主容器验证 init 写入的数据：

```bash
kubectl exec -it init-pod -- cat /usr/share/nginx/html/init.txt
```

```text
root@node1:~/k8slab/pod# kubectl exec -it init-pod -- cat /usr/share/nginx/html/init.txt
init data ready
```

> ℹ️ **观察点**
> 主容器里读到了 `init data ready`——**init 容器通过共享卷把数据交给了主容器**。


**扩展：等依赖的标准写法（可选阅读）**

生产上“等数据库就绪”不靠固定 `sleep`，而是**循环探测直到成功**：

```yaml
  initContainers:
  - name: init-wait-db        # 循环探测：直到能连上 mydb.default.svc 3306 才退出
    image: busybox
    command: ["/bin/sh", "-c",
      "until nc -z mydb.default.svc 3306; do echo 'waiting for db...'; sleep 2; done"]
```

> 🎯 **CKA 考点**
> init 容器 `until ... done` 循环——依赖没就绪就持续重试（Pod 停在 `Init:1/2`），数据库一好立刻退出、主容器启动。对比固定 `sleep`：循环探测才是“等真就绪”。


**清理**

```bash
kubectl delete -f init-pod.yaml
```

---

## Lab 4 定义镜像拉取策略

> **目标**：通过 `imagePullPolicy` 控制镜像拉取时机，并用 YAML 定义一个固定策略的 Pod。
> **验证概念**：三种拉取策略——`Always`（每次启动都拉取）、`IfNotPresent`（本地没有才拉取）、`Never`（只用本地镜像，不拉取）。tag 为 `latest` 或无 tag 时默认 `Always`，有明确版本号时默认 `IfNotPresent`。

使用示例文件创建 YAML 文件：

```bash
nano nginx-imagePullPolicy.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-imagepullpolicy
spec:
  containers:
  - name: nginx
    image: nginx
    imagePullPolicy: Always # 拉取策略
```

> 📝 **配置要点**
> `spec.containers[].imagePullPolicy` 定义镜像拉取时机——`Always`（每次启动都从仓库拉取）、`IfNotPresent`（本地没有才拉取）、`Never`（只用本地镜像）。本实验显式设为 `Always` 以便观察拉取行为。


创建并查看 Pod：

```bash
kubectl apply -f nginx-imagePullPolicy.yaml
kubectl get pods -o wide
```

> ℹ️ **观察点**
> Pod 正常 `Running` 即表示拉取策略生效。想验证 `Always` 的实际效果，可 `kubectl delete pod` 后再 `apply`，观察 kubelet 重新拉取镜像（`kubectl describe pod nginx-imagepullpolicy` 的 `Events` 里有 `Pulling image` / `Pulled` 记录）。


**清理**

```bash
kubectl delete -f nginx-imagePullPolicy.yaml
```

---

## Lab 5 注入环境变量

> **目标**：用命令行（`--env`）向容器注入环境变量，并进入容器验证变量生效。
> **验证概念**：环境变量是给容器传递配置（密码、地址、开关等）的常用方式；Kubernetes 在创建容器时注入，容器内 `env` 可见。

先看宿主机（`node1`）的环境变量，作为对比基准：

```bash
env | head -20
```

```text
SHELL=/bin/bash
PWD=/root/k8slab/pod
LOGNAME=root
HOME=/root
LANG=en_US.UTF-8
SSH_CONNECTION=192.168.0.72 61498 192.168.0.11 22
USER=root
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
...
```

> ℹ️ **观察点**
> 宿主机 `env` 是操作系统的变量。接下来对比容器内的 `env`——Kubernetes 会自动注入集群相关信息（`KUBERNETES_SERVICE_*` 等），我们手动注入的变量也会出现在其中。


进入 Lab 1 保留的 `nginx` Pod 查看容器默认 `env`（未注入时）：

```bash
kubectl exec -it nginx -- env | head -10
```

```text
KUBERNETES_SERVICE_PORT_HTTPS=443
KUBERNETES_SERVICE_PORT=443
HOSTNAME=nginx
PWD=/
HOME=/root
KUBERNETES_PORT_443_TCP=tcp://10.96.0.1:443
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
NGINX_VERSION=1.21.5
```

> ℹ️ **观察点**
> 容器内自带 `KUBERNETES_SERVICE_*`、`HOSTNAME`、`NGINX_VERSION` 等变量（镜像 + 集群自动注入），但**没有** `mysqlhost` 之类——下面手动注入。


使用命令行创建带环境变量的 Pod（`--env` 可重复指定多个变量）：

```bash
kubectl run nginx-env --image=nginx --env=mysqlhost=10.96.0.110 --env=mysqlport=3306 --env=mysqldb=wordpress
```

等价 YAML 写法（`env` 字段在 `spec.containers[].env` 下）：

```yaml
spec:
  containers:
  - name: nginx
    image: nginx
    env:
    - name: mysqlhost
      value: "10.96.0.110"
    - name: mysqlport
      value: "3306"
    - name: mysqldb
      value: "wordpress"
```

查看 Pod 状态并验证注入的变量：

```bash
kubectl get pod nginx-env
kubectl exec -it nginx-env -- env | grep mysql
```

```text
mysqlhost=10.96.0.110
mysqlport=3306
mysqldb=wordpress
```

> ℹ️ **观察点**
> 三个 `mysql` 开头的变量是 `--env` 注入的，容器内可见——**验证注入生效**。[实验 06](06-configmap-and-secret.md) 会讲更高级的 ConfigMap/Secret 方式。


**清理**

```bash
kubectl delete pod nginx-env
```

---

## Lab 6 定义 Pod 执行的任务

> **目标**：理解并覆盖容器的默认启动命令（CMD），用 `--command` 让容器执行自定义任务。
> **验证概念**：镜像自带默认启动命令（如 nginx 的 `CMD ["nginx", "-g", "daemon off;"]`）；Pod 的 `command`/`args` 可覆盖它（`command` 对应 Docker 的 `ENTRYPOINT`，`args` 对应 `CMD`）。适合跑一次性任务或需要自定义启动参数的场景。

nginx 镜像的默认启动命令（Dockerfile 最后一行）：

```text
CMD ["nginx", "-g", "daemon off;"]
```

进入 `nginx` Pod 观察默认启动进程（需先安装 `procps` 才能用 `ps`）：

```bash
kubectl exec -it nginx -- /bin/bash
```

在容器内执行：

```bash
apt update
apt install -y procps
ps -ef
```

```text
root@nginx:/# ps -ef
UID          PID    PPID  C STIME TTY          TIME CMD
root           1       0  0 01:31 ?        00:00:00 nginx: master process nginx -g daemon off;
nginx         32       1  0 01:31 ?        00:00:00 nginx: worker process
nginx         33       1  0 01:31 ?        00:00:00 nginx: worker process
nginx         34       1  0 01:31 ?        00:00:00 nginx: worker process
nginx         35       1  0 01:31 ?        00:00:00 nginx: worker process
root          60       0  0 02:43 pts/0    00:00:00 /bin/bash
root         404      60  0 02:44 pts/0    00:00:00 ps -ef
```

> ℹ️ **观察点**
> PID 1 的进程是 `nginx: master process nginx -g daemon off;`——这就是镜像的默认启动命令。输入 `exit` 退出容器，下面对比覆盖后的效果。


使用命令行创建执行自定义命令的 Pod（`--command` 覆盖镜像默认启动命令，`--` 后为命令与参数）：

```bash
kubectl run nginx-args --image=nginx --command -- sleep 3600
```

等价 YAML 写法（`command`/`args` 在 `spec.containers[].command` / `args` 下）：

```yaml
spec:
  containers:
  - name: nginx
    image: nginx
    command:   # 启动命令（覆盖镜像 CMD/ENTRYPOINT）
    - sleep
    args:      # 命令参数
    - "3600"
```

查看 Pod 状态并进入观察被覆盖后的启动进程：

```bash
kubectl get pod nginx-args
kubectl exec -it nginx-args -- /bin/bash
```

在容器内安装 `procps` 并查看 `ps -ef`：

```bash
apt update
apt install -y procps
ps -ef
```

```text
root@nginx-args:/# ps -ef
UID          PID    PPID  C STIME TTY          TIME CMD
root           1       0  0 02:50 ?        00:00:00 sleep 3600
root           7       0  0 02:50 pts/0    00:00:00 /bin/bash
root         351       7  0 02:52 pts/0    00:00:00 ps -ef
```

> ℹ️ **观察点**
> PID 1 从 `nginx: master process...` 变成了 `sleep 3600`——**`--command` 成功覆盖了默认启动命令**。容器不再跑 `nginx`，而是执行我们指定的任务。这也是跑“一次性任务”（Job）的基础（[实验 03](03-workload-scheduling.md) 会用到）。


退出容器上下文（`exit`）。

**清理**

```bash
kubectl delete pod nginx-args
kubectl delete pod nginx
```

---

## Lab 7 增加标签和注解

> **目标**：给 Pod 添加标签（`labels`）和注解（`annotations`），并通过 `describe` 观察。
> **验证概念**：**标签**是键值对，**可被选择器（selector）选中**（后续章节 Deployment/Service 靠它管理 Pod）；**注解**也是键值对，但**不能用于选择**，只做说明/元数据。区分两者是理解 Kubernetes 资源关联的基础（[实验 01](01-cluster-installation.md) 公共基础 §4）。

使用示例文件创建 YAML 文件：

```bash
nano nginx-annotation.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-annotation
  namespace: default
  labels:
    app: nginx-annotation # 标签
  annotations:
    app: nginx-annotation # 注解
spec:
  containers:
  - name: nginx
    image: nginx
    command:
    - sleep
    args:
    - "3600"
```

> 📝 **配置要点**
> `metadata.labels` 和 `metadata.annotations` 都是键值对，但用途不同：
>
> - **labels（标签）**：可被选择器（`kubectl get pod -l app=...`）选中，是资源关联/管理的手段（后续 Deployment/Service 都靠它）
> - **annotations（注解）**：不可被选择，只做说明性元数据（记录版本、负责人、监控开关等）
> - `command`/`args`：让容器跑 `sleep 3600` 保持存活（Lab 6 讲过 `command` 覆盖）


创建 Pod 并查看详情（重点关注标签和注解）：

```bash
kubectl apply -f nginx-annotation.yaml
kubectl describe pod nginx-annotation
```

```text
root@node1:~/k8slab/pod# kubectl describe pod nginx-annotation
Name:         nginx-annotation
Namespace:    default
Priority:     0
Node:         node2/192.168.0.12
Labels:       app=nginx-annotation
Annotations:  app: nginx-annotation
              cni.projectcalico.org/containerID: e4988e9d61d50c402228beaa70df89d25aff372d9c2ffe6eae4cc5714919a73a
              cni.projectcalico.org/podIP: 10.244.104.8/32
Status:       Running
IP:           10.244.104.8
Containers:
  nginx:
    Container ID:   containerd://a8f1b238fa227303c0776cf075e353cf119c9d95f50f1df514747bc32d318857
    Image:          nginx
    Command:
      sleep
    Args:
      3600
    State:          Running
    Ready:          True
    Restart Count:  0
Conditions:
  Type              Status
  Initialized       True
  Ready             True
  ContainersReady   True
  PodScheduled      True
```

> ℹ️ **观察点**
> `Labels: app=nginx-annotation` 和 `Annotations: app: nginx-annotation` 看起来一样，但用途不同：
>
> - **labels** 可被选择器选中：`kubectl get pod -l app=nginx-annotation` 能筛出它（后续章节 Deployment 用 label 管理 Pod 副本）
> - **annotations** 不可被选择，仅作说明（如记录版本、负责人、监控开关）
> - 命令式也能加标签：`kubectl label pod nginx-annotation team=dev`（[实验 01](01-cluster-installation.md) 公共基础 §4 讲过）。


**清理**

```bash
kubectl delete -f nginx-annotation.yaml
```

---

## Lab 8 Pod 健康检查（探针）

> **目标**：给 Pod 配置三种探针（`startup`/`liveness`/`readiness`），观察探针对容器生命周期的影响。
> **验证概念**：三种探针的作用与失败后果——`startupProbe`（启动成功）、`livenessProbe`（存活，失败重启容器）、`readinessProbe`（就绪，失败从 Service 摘除不重启）。Deployment 滚动更新依赖 `readinessProbe` 判断新 Pod 是否可接管流量（结合 [实验 03](03-workload-scheduling.md) Lab 2 理解）。

**三种探针**：

| 探针 | 作用 | 失败后果 |
|:---|:---|:---|
| `startupProbe` | 容器启动是否成功（适合慢启动应用） | 容器重启 |
| `livenessProbe` | 容器是否存活 | 容器重启 |
| `readinessProbe` | 容器是否就绪可接收流量 | 从 Service 摘除，不重启 |

**通用参数**：`initialDelaySeconds`（启动后延迟探测）、`periodSeconds`（探测间隔）、`timeoutSeconds`（超时）、`failureThreshold`（连续失败次数）、`successThreshold`（成功阈值）。

**探测方式**：`httpGet`（HTTP 请求）、`tcpSocket`（TCP 连接）、`exec`（执行命令）。

创建带三种探针的 Pod（精简示例）：

```bash
nano nginx-healthcheck.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-healthcheck
spec:
  containers:
  - name: nginx
    image: nginx
    ports:
    - containerPort: 80
    startupProbe:   # 启动检查：执行命令探活
      exec:
        command: ["/bin/sh", "-c", "cat /usr/share/nginx/html/index.html"]
      initialDelaySeconds: 5
      periodSeconds: 1
      failureThreshold: 18
    livenessProbe:  # 存活检查：TCP 端口探活
      tcpSocket:
        port: 80
      periodSeconds: 10
      failureThreshold: 3
    readinessProbe: # 就绪检查：HTTP 路径探活
      httpGet:
        path: /
        port: 80
      periodSeconds: 1
      failureThreshold: 3
```

> 📝 **配置要点**
>
> - `initialDelaySeconds`：容器启动后等多久才开始探测（给应用初始化时间）
> - `periodSeconds`：每隔多久探测一次
> - `timeoutSeconds`：单次探测超时时间
> - `failureThreshold`：连续失败多少次才判定失败（startup 用 18 次容忍慢启动）
> - 三种探测方式：`exec`（容器内执行命令）、`tcpSocket`（连端口）、`httpGet`（HTTP 请求，本例用 `/` 路径）
> - **`readinessProbe` 用 `httpGet` 探测 80 端口**——Pod 就绪后才接收流量（[实验 03](03-workload-scheduling.md) Lab 2 滚动更新的关键依赖）


创建并查看：

```bash
kubectl apply -f nginx-healthcheck.yaml
kubectl get pod -o wide
kubectl describe pod nginx-healthcheck | grep -A5 'Probe'
```

> ℹ️ **观察点**
> Pod 显示 `1/1 Running` 且 `READY` 正常表示探针通过；`describe ... | grep -A5 Probe` 可看到三个探针的配置。若探针失败，`describe` 的 `Events` 里会出现 `Unhealthy` 事件、容器被重启或从 Service 摘除。


**清理**

```bash
kubectl delete -f nginx-healthcheck.yaml
```

---

## Lab 9 容器生命周期钩子（postStart / preStop）与优雅终止

> **目标**：用生命周期钩子（lifecycle hooks）在容器启动后/终止前执行额外操作，并观察 Pod 的**优雅终止**过程。
> **验证概念**：生命周期钩子是容器的“前后置回调”——`postStart`（容器创建后立即执行）和 `preStop`（容器终止前执行，常用于**优雅下线**：通知注册中心摘除、等待存量请求处理完）。配合 `terminationGracePeriodSeconds`（宽限期）与 `kubectl delete --grace-period`，实现“先 graceful 再强杀”的完整下线流程。

使用示例文件创建 YAML 文件：

```bash
nano lifecycle-pod.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: lifecycle-demo
spec:
  terminationGracePeriodSeconds: 30   # 优雅终止宽限期：超过后强制 SIGKILL
  containers:
  - name: nginx
    image: nginx
    lifecycle:
      postStart:                      # 启动后钩子：向共享位置写一行“上线日志”
        exec:
          command: ["/bin/sh", "-c", "echo postStart fired >> /tmp/lifecycle.log && echo 'ready for traffic' >> /tmp/lifecycle.log"]
      preStop:                        # 终止前钩子：模拟“优雅下线”（如反注册、排空连接）
        exec:
          command: ["/bin/sh", "-c", "sleep 5 && echo preStop fired >> /tmp/lifecycle.log && echo 'draining connections...' >> /tmp/lifecycle.log"]
```

> 📝 **配置要点**
>
> - `postStart.exec.command`——**容器启动后**执行的命令（与容器进程并行，不是阻塞等待）
> - `preStop.exec.command`——**容器终止前**执行的命令，K8s 会**等它执行完**才发 `SIGTERM`；`sleep 5` 模拟“给应用 5 秒处理存量请求/反注册”
> - `terminationGracePeriodSeconds: 30`——总宽限期：`preStop` + `SIGTERM` 处理都算在内，**超时强制 `SIGKILL`**
> - 钩子执行失败不会阻止容器继续收尾，但会记录事件（`describe` 可见）


创建并验证：

```bash
kubectl apply -f lifecycle-pod.yaml
kubectl exec -it lifecycle-demo -- cat /tmp/lifecycle.log
```

```text
root@node1:~/k8slab/deploy# kubectl apply -f lifecycle-pod.yaml
pod/lifecycle-demo created
root@node1:~/k8slab/deploy# kubectl exec -it lifecycle-demo -- cat /tmp/lifecycle.log
postStart fired
ready for traffic
```

> ℹ️ **观察点**
> 容器内 `/tmp/lifecycle.log` 已有 **`postStart fired`**——`postStart` 钩子在容器启动后自动执行了。注意钩子与容器主进程**并行**执行，不影响 nginx 启动。


删除 Pod，观察 `preStop` 与优雅终止：

```bash
time kubectl delete pod lifecycle-demo
```

```text
root@node1:~/k8slab/deploy# time kubectl delete pod lifecycle-demo
pod "lifecycle-demo" deleted

real    0m5.5s
```

> ℹ️ **观察点**
>
> - `kubectl delete pod` 后**没有立刻消失**，`real 0m5.5s`——命令等待了约 5 秒
> - 这 5 秒就是 **`preStop` 钩子的执行时间**（`sleep 5`）——K8s 先执行 `preStop`、再发 `SIGTERM`、宽限期内不强行杀
> - 结合 [实验 04](04-resource-scheduling.md) `drain`：节点排空时同样走这个优雅终止流程，业务才能无感迁移


快速再验证一次（对比：没有 `preStop` 时删除是秒回的）：

```bash
kubectl run quick --image=nginx -- sleep 3600
time kubectl delete pod quick --grace-period=1
```

```text
root@node1:~/k8slab/deploy# kubectl run quick --image=nginx -- sleep 3600
pod/quick created
root@node1:~/k8slab/deploy# time kubectl delete pod quick --grace-period=1
pod "quick" deleted

real    0m1.2s
```

> ℹ️ **观察点**
> 没有 `preStop` 的普通 Pod，删除时 `--grace-period=1` 几乎秒删（`real 0m1.2s`）——**对比出钩子 + 宽限期对下线流程的影响**。生产上：`preStop` 里做反注册/排空，宽限期给足，滚动发布才能不丢请求。


**清理**

```bash
kubectl delete pod quick --grace-period=1 --force --ignore-not-found
```

---

## Lab 10 Pod 资源请求与限制（requests / limits）

> **目标**：用 YAML 给 Pod 声明 `requests`（请求）和 `limits`（限制），并查看配置生效。
> **验证概念**：**`requests` 是调度依据**（调度器保证节点剩余 ≥ `requests` 才放行），**`limits` 是运行时上限**（CPU 超限被限流、内存超限被杀）。本 Lab 是 [实验 05](05-performance-and-monitoring.md) Lab 3/4（LimitRange/ResourceQuota）的前置基础。

**核心概念**：

- `requests`：Pod 运行所需的最低资源（调度器据此选节点）
- `limits`：Pod 能使用的资源上限（超限会被限制/被杀）
- 单位：CPU 用核（`0.1` = `100m`）、内存用 `Mi`/`Gi`

> ⚠️ **版本提示（v1.36–v1.38 通用）**
> `kubectl run` 不支持 `--requests`/`--limits` 参数（报 `unknown flag`），所以创建时声明资源需使用 YAML；**至于创建后的原地修改**，自 Kubernetes v1.35/v1.38 GA 起已支持通过 `resize` 子资源完成（见 [实验 05](05-performance-and-monitoring.md) Lab 7 原地垂直扩缩）。


用 YAML 创建带资源限制的 Pod：

```bash
nano nginx-res.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-res
spec:
  containers:
  - name: nginx
    image: nginx
    resources:
      requests:
        cpu: "100m"
        memory: "32Mi"
      limits:
        cpu: "200m"
        memory: "64Mi"
```

```bash
kubectl apply -f nginx-res.yaml
```

> 📝 **配置要点**
>
> - `spec.containers[].resources.requests`——请求 100 毫核 CPU + 32Mi 内存
> - `spec.containers[].resources.limits`——上限 200 毫核 CPU + 64Mi 内存
> - 生产惯例：`requests < limits`（给突发流量留空间）


查看 Pod 的 `Requests`/`Limits` 配置：

```bash
kubectl describe pod nginx-res
```

```text
root@node1:~# kubectl describe pod nginx-res
...
    Limits:
      cpu:     200m
      memory:  64Mi
    Requests:
      cpu:        100m
      memory:     32Mi
```

> ℹ️ **观察点**
> `Containers` 段显示 `Requests`（`100m`/`32Mi`）和 `Limits`（`200m`/`64Mi`），**与 YAML 声明的值一一对应**。调度器用 `Requests` 选节点、运行时用 `Limits` 限制。


**清理**

```bash
kubectl delete pod nginx-res
```

---

## Lab 11 sidecar 模式实战（推荐）

> **目标**：实现教材 §4.1.3 的传统 sidecar 模式——主容器（`nginx`）+ 日志采集 sidecar（共享卷读日志）。
> **验证概念**：**sidecar 与主容器共享 Pod 卷**——主容器写日志文件、sidecar 读并转发到 `stdout`（便于 `kubectl logs` 查看），是“多容器协作”的典型生产模式。

```bash
nano sidecar-demo.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: sidecar-demo
spec:
  containers:
  - name: web                       # 主容器：nginx 写访问日志
    image: nginx
    volumeMounts:
    - name: logs
      mountPath: /var/log/nginx     # 写日志到共享卷
  - name: log-sync                  # sidecar：轮询读日志并转发到 stdout
    image: busybox
    command: ["/bin/sh", "-c", "while true; do cat /var/log/nginx/access.log 2>/dev/null; sleep 2; done"]
    volumeMounts:
    - name: logs
      mountPath: /var/log/nginx     # 挂同一共享卷
  volumes:
  - name: logs
    emptyDir: {}                    # Pod 级共享卷
```

```bash
kubectl apply -f sidecar-demo.yaml
sleep 5
# 制造访问日志
kubectl exec sidecar-demo -c web -- sh -c "curl -s http://localhost >/dev/null 2>&1; echo test >> /var/log/nginx/access.log"
sleep 3
kubectl logs sidecar-demo -c log-sync --tail=3    # sidecar 的 stdout = 主容器日志
```

```text
root@node1:~/k8slab/pod# kubectl logs sidecar-demo -c log-sync --tail=3
test
```

> 📝 **配置要点**
>
> - 两个容器共享 Pod 级 `emptyDir` 卷（`logs`）——主容器写、sidecar 读
> - **sidecar 把文件日志“转发”到自己的 `stdout`**——这样 `kubectl logs` 就能看主容器的日志（统一日志出口）
> - 传统 `containers[]` 写法没有启停先后保障（主容器退出时 sidecar 仍可能阻塞 Job 结束）；Kubernetes **原生 Sidecar** 写法见 Lab 13。


> ℹ️ **观察点**
> `kubectl logs -c log-sync` 看到主容器写的日志——**日志采集 sidecar 的完整模式**（生产里把 `cat` 换成 filebeat 等采集器即可）。


**清理**

```bash
kubectl delete -f sidecar-demo.yaml
```

---

## Lab 12 QoS 等级观察（推荐）

> **目标**：创建三个不同资源声明的 Pod，观察它们的 QoS 等级；理解“资源紧张时谁先被杀”。
> **验证概念**：教材 §4.5.3——QoS 三档由 `requests`/`limits` 决定：**`Guaranteed`**（`requests=limits`）> **`Burstable`**（`requests<limits`）> **`BestEffort`**（什么都不写）——节点内存压力时按此顺序被驱逐/OOM 终止。

```bash
# ① 三个 Pod：Guaranteed / Burstable / BestEffort
cat > qos-g.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: qos-g
spec:
  containers:
  - name: app
    image: busybox
    command: ["sleep", "3600"]
    resources:
      requests: {cpu: "100m", memory: "128Mi"}
      limits:   {cpu: "100m", memory: "128Mi"}    # requests == limits → Guaranteed
EOF
cat > qos-b.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: qos-b
spec:
  containers:
  - name: app
    image: busybox
    command: ["sleep", "3600"]
    resources:
      requests: {cpu: "50m", memory: "64Mi"}
      limits:   {cpu: "200m", memory: "256Mi"}    # requests < limits → Burstable
EOF
kubectl run qos-e --image=busybox --command -- sleep 3600    # 不写 resources → BestEffort

kubectl apply -f qos-g.yaml -f qos-b.yaml
kubectl get pod qos-g qos-b qos-e -o jsonpath='{range .items[*]}{.metadata.name}: {.status.qosClass}{"\n"}{end}'
```

```text
root@node1:~/k8slab/pod# kubectl get pod qos-g qos-b qos-e -o jsonpath='{range .items[*]}{.metadata.name}: {.status.qosClass}{"\n"}{end}'
qos-g: Guaranteed
qos-b: Burstable
qos-e: BestEffort
```

> 📝 **配置要点**
>
> - **`Guaranteed`**：所有容器均设置了 `requests` 和 `limits`，且 `requests == limits`
> - **`Burstable`**：至少一个容器设置了 `requests`/`limits`，但不满足 `Guaranteed` 条件
> - **`BestEffort`**：完全不写 `resources`
> - `jsonpath` 提取字段是 CKA 高频技巧


> ℹ️ **观察点**
> 三种声明对应三个等级——**节点内存压力时（OOM），先杀 `BestEffort`、再 `Burstable`、最后 `Guaranteed`**。生产核心服务配 `Guaranteed`、一般服务 `Burstable`、测试任务 `BestEffort`。


**清理**

```bash
kubectl delete pod qos-g qos-b qos-e
```

---

## Lab 13 使用原生 Sidecar 容器（推荐）

> **目标**：使用 Kubernetes **原生 Sidecar（`initContainers[].restartPolicy: Always`）** 编写“先启动日志边车、再启动主容器、主容器结束后边车自动退出”的 Job Pod。
> **验证概念**：教材 §4.3.4——传统 `containers[]` 中的 sidecar（Lab 11）与主容器并行启动且会阻塞 Job 正常完成；原生 Sidecar 写在 `initContainers` 中并设置 `restartPolicy: Always`，**确保先于主容器启动并就绪、在 Pod 运行期间常驻、在所有普通主容器完成后自动收到 SIGTERM 退出**（v1.33+ GA，v1.38 默认开启）。

创建 `native-sidecar-job.yaml`：

```bash
nano native-sidecar-job.yaml
```

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: native-sidecar-demo
spec:
  template:
    spec:
      restartPolicy: Never
      initContainers:
      - name: log-collector
        image: busybox
        restartPolicy: Always          # 关键：声明为原生 Sidecar 容器
        command: ["/bin/sh", "-c", "echo '[sidecar] started'; tail -F /var/log/app/app.log 2>/dev/null & wait"]
        startupProbe:                  # Sidecar 支持探针；通过后主容器才启动
          exec:
            command: ["/bin/sh", "-c", "echo ok"]
          periodSeconds: 2
        volumeMounts:
        - name: app-logs
          mountPath: /var/log/app
      containers:
      - name: batch-worker
        image: busybox
        command: ["/bin/sh", "-c", "echo '[worker] job start' >> /var/log/app/app.log; sleep 5; echo '[worker] job done' >> /var/log/app/app.log"]
        volumeMounts:
        - name: app-logs
          mountPath: /var/log/app
      volumes:
      - name: app-logs
        emptyDir: {}
```

> 📝 **配置要点**
>
> - `initContainers[].restartPolicy: Always` 是开启原生 Sidecar 的**唯一开关**（与普通 Init 容器的区别：普通 Init 不写 `restartPolicy`，必须退出 0 才启动下一个容器）。
> - **启动顺序**：`log-collector` 启动并通过 `startupProbe` 后，`batch-worker` 才会启动。
> - **退出顺序（Job 痛点根治）**：`batch-worker` 运行 5 秒正常退出后，kubelet 会自动终止 `log-collector`，整个 Job 状态顺利变为 `Complete`——不再像传统多容器 Job 那样永久卡在 `Running`。


应用清单并观察生命周期与日志：

```bash
kubectl apply -f native-sidecar-job.yaml
kubectl get pods -l job-name=native-sidecar-demo -w
# Job 完成后查看两边容器日志与退出状态
kubectl logs -l job-name=native-sidecar-demo -c log-collector
kubectl logs -l job-name=native-sidecar-demo -c batch-worker
kubectl get job native-sidecar-demo
```

```text
job.batch/native-sidecar-demo created
NAME                        READY   STATUS    RESTARTS   AGE
native-sidecar-demo-69pkw   2/2     Running   0          4s
native-sidecar-demo-69pkw   0/2     Completed 0          42s

# kubectl logs -l job-name=native-sidecar-demo -c log-collector
[sidecar] started
[worker] job start
[worker] job done

# kubectl get job native-sidecar-demo
NAME                  STATUS     COMPLETIONS   DURATION   AGE
native-sidecar-demo   Complete   1/1           42s        43s
```

> ℹ️ **观察点（v1.38.0 实测验证）**
>
> 1. Pod 处于 `Running` 期间 `READY` 为 `2/2`（原生 Sidecar 计入 Ready 容器数，区别于普通 Init 容器）。
> 2. `log-collector` 的日志完整采集到 `[sidecar] started` 及主容器写入的 `[worker] job start` / `[worker] job done`。
> 3. 主容器退出后，`kubectl get job native-sidecar-demo` 的 `STATUS` 变为 `Complete`、`COMPLETIONS` 为 `1/1`（证明原生 Sidecar 被 kubelet 自动优雅终止，不阻塞 Job 结束）。


> 🎯 **CKA 考点**
> 遇到 “Sidecar 必须先于主应用就绪，且不影响 Job 完成” 或 “排查 `initContainers` 中存在 `restartPolicy: Always` 的 Pod”，直接识别为**原生 Sidecar 容器**。


**清理**

```bash
kubectl delete -f native-sidecar-job.yaml
```

---

## 本章小结

本章通过 13 个实验，掌握了 Pod 的核心概念与操作：

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 极简创建 Pod | Pod 两个必填属性（`name`/`image`）；Pod 有独立 IP（`10.244.x.x`） | `kubectl run` / `kubectl apply`；`get -o wide`；`describe` | 必做 |
| Lab 2 创建多容器 Pod | 一个 Pod 可运行多个容器，共享同一 Pod IP 与生命周期 | `containers` 列表；`kubectl exec -c <容器>` | 必做 |
| Lab 3 使用 Init 容器完成初始化 | init 容器按顺序执行、成功退出后主容器才启动；共享卷传数据 | `initContainers`、`Init:0/2`、`Exit Code: 0`、`emptyDir` | 必做 |
| Lab 4 定义镜像拉取策略 | `imagePullPolicy` 三种策略的触发时机 | `Always` / `IfNotPresent` / `Never` | 必做 |
| Lab 5 注入环境变量 | `env` 是给容器传配置的机制，创建时注入 | `kubectl run --env=KEY=VAL`；YAML `spec.containers[].env` | 必做 |
| Lab 6 定义 Pod 执行的任务 | `command`/`args` 覆盖镜像默认启动命令（CMD/ENTRYPOINT） | `kubectl run --command -- cmd args`；`ps -ef` 观察 PID 1 | 必做 |
| Lab 7 增加标签和注解 | `labels` 可被选择器选中、`annotations` 仅作说明 | `metadata.labels` / `metadata.annotations`；`describe` | 必做 |
| Lab 8 Pod 健康检查（探针） | 三种探针作用与失败后果；`readiness` 是滚动更新无损切换的前提 | `startupProbe`/`livenessProbe`/`readinessProbe`、`httpGet`/`tcpSocket`/`exec` | 必做 |
| Lab 9 容器生命周期钩子 | `postStart` 启动后执行、`preStop` 终止前执行；宽限期与强杀 | `lifecycle`、`terminationGracePeriodSeconds`、`--grace-period` | 必做 |
| Lab 10 Pod 资源请求与限制 | `requests` 管调度、`limits` 管运行；CPU/内存超限不同后果 | `resources.requests`/`limits`、CPU 毫核与内存 `Mi`/`Gi` | 必做 |
| Lab 11 sidecar 模式实战 | 主容器 + 日志采集 sidecar 共享卷；统一日志出口 | 多容器共享 `emptyDir`、sidecar 转发 `stdout` | 推荐 |
| Lab 12 QoS 等级观察 | `Guaranteed`/`Burstable`/`BestEffort` 判定与驱逐优先级 | `status.qosClass`、`jsonpath` 提取 | 推荐 |
| Lab 13 使用原生 Sidecar 容器 | 先启后退保障；不阻塞 Job 完成 | `initContainers[].restartPolicy: Always`、`startupProbe` | 推荐 |

**核心认知**：

1. **Pod 是 K8s 的最小调度单元**——一个或多个容器共享网络/存储/生命周期，是后续所有工作负载（Deployment/Job/DaemonSet）的基础
2. **声明式 API**：YAML 声明“要什么”（期望状态），系统补齐默认值并维护实际状态（`status`）
3. **排查思路**：`get -o wide` 看调度/IP → `describe` 看状态/事件 → `logs` 看日志 → `exec` 进容器
4. **多容器四形态**：普通多容器（Lab 2）→ Init 容器（Lab 3，先跑后退）→ 传统 sidecar（Lab 11）→ **原生 Sidecar（Lab 13，`initContainers[].restartPolicy: Always`）**
5. **探针三兄弟**（Lab 8）：`readiness` 摘流量、`liveness` 重启、`startup` 保护慢启动——是“自愈”和“无损发布”的感知层
6. **优雅终止**（Lab 9）：`preStop` + 宽限期保证下线不丢请求——滚动更新、节点 `drain` 都依赖它
7. **资源声明**（Lab 10）：`requests` 是调度承诺、`limits` 是运行时上限——内存 `limits` 是生产底线（超限 OOM 被 `SIGKILL`）

**与后续章节的衔接**：

- 标签/选择器 → [实验 03](03-workload-scheduling.md) Deployment 管理 Pod、[实验 04](04-resource-scheduling.md) 调度
- `env`/ConfigMap 思想 → [实验 06](06-configmap-and-secret.md) ConfigMap 和 Secret
- `command`/`args`（一次性任务）→ [实验 03](03-workload-scheduling.md) Job/CronJob
- 探针/钩子 → [实验 03](03-workload-scheduling.md) 滚动更新无损切换、[实验 04](04-resource-scheduling.md) `drain` 优雅驱逐、[实验 05](05-performance-and-monitoring.md) HPA 就绪判断
- 资源 `requests`/`limits` → [实验 04](04-resource-scheduling.md) 调度器过滤依据、[实验 05](05-performance-and-monitoring.md) LimitRange/ResourceQuota 与 Lab 7 原地垂直扩缩
- Pod IP/网络 → [实验 07](07-network-and-service.md) Service、Gateway API 与网络隔离


---

# 工作负载调度

> **对应教材**：第 5 章 工作负载控制器 ｜ **版本基线**：Kubernetes v1.38 · apps/v1 · batch/v1 ｜ **实验规模**：8 个 Lab（6 必做 / 2 推荐 / 0 可选） ｜ **CKA 考核域**：域 2 工作负载与调度（15%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本手册所有 YAML 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/deployment` 下进行（如不存在先 `mkdir -p ~/k8slab/deployment && cd ~/k8slab/deployment`）

> ℹ️ **参考输出说明**
> 各 Lab 中的终端输出为参考示例（基于本手册约定的 `192.168.0.x` 环境），实际 Pod IP、节点分布、`AGE` 等会因环境不同而不同，请重点关注输出**结构**而非具体数值。


**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 使用 Deployment 维护服务数量 | 副本/自愈/扩缩容 | 必做 |
| Lab 2 使用 Deployment 实现滚动更新 | 滚动更新与回滚 | 必做 |
| Lab 3 StatefulSet | 稳定有序标识与 Headless DNS | 必做 |
| Lab 4 StatefulSet 独立 PVC（推荐） | `volumeClaimTemplates`：每副本独立存储 | 推荐 |
| Lab 5 使用 Job 实现一次性作业 | 任务完成语义 | 必做 |
| Lab 6 使用 CronJob 实现定时作业 | 定时触发 | 必做 |
| Lab 7 使用 DaemonSet 运行守护进程应用 | 每节点一个 | 必做 |
| Lab 8 rollout 暂停与恢复（推荐） | `pause`/`resume` 合并修改 | 推荐 |

---

## Lab 1 使用 Deployment 维护服务数量

> **目标**：用 YAML 创建一个 Deployment（`nginx`），并练习副本数量维护。
> **验证概念**：Deployment 通过 **label selector** 管理一组 Pod 副本；修改 `replicas` 或 `kubectl scale` 可增减副本，Deployment 保证实际副本数与期望一致（自愈能力）。

使用以下命令生成 Deployment 的原始配置骨架：

```bash
kubectl create deployment webserver --image=nginx --dry-run=client -o yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  creationTimestamp: null # 删掉
  labels:
    app: webserver
  name: webserver
spec:
  replicas: 1 # 定义副本数量
  selector: # 通过 label 定义所管理的 Pod
    matchLabels:
      app: webserver
  strategy: {} # 定义滚动升级的策略
  template: # 此处以下替换成 Pod YAML 文件，注意缩进
    metadata:
      creationTimestamp: null
      labels:
        app: webserver # 使用相同的 label 和 Deployment 保持匹配
    spec:
      containers:
      - image: nginx
        name: nginx
        resources: {}
status: {} # 删掉
```

清理多余空字段并固定镜像为 `nginx:1.25`，注意 Pod 的 `labels` 和 Deployment 的 `selector.matchLabels` 必须一致：

```bash
nano deployment.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: webserver
  name: webserver
spec:
  replicas: 1 # 定义副本数量
  selector: # 通过 label 定义所管理的 Pod
    matchLabels:
      app: webserver
  strategy: {} # 定义滚动升级的策略
  template:
    metadata:
      labels:
        app: webserver # 必须与 selector.matchLabels 匹配
    spec:
      containers:
      - image: nginx:1.25
        name: nginx
        resources: {}
```

> 📝 **配置要点**
>
> - `spec.replicas`：期望副本数（本实验为 `1`）
> - `spec.selector.matchLabels`：Deployment 用它**选中自己要管理的 Pod**——`app: webserver`
> - `spec.template`：Pod 模板（定义“Pod 长什么样”），**template 里的 `labels` 必须与 `selector` 匹配**，否则 Deployment 管不到它
> - `spec.strategy`：更新策略，空 `{}` 表示用默认的 `RollingUpdate`（Lab 2 会详细配置）
> - `creationTimestamp` / `status`：骨架生成时自带的字段，实际使用建议删掉（由系统维护）


创建并查看 Deployment 列表：

```bash
kubectl apply -f deployment.yaml
kubectl get deployment -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get deployment -o wide
NAME        READY   UP-TO-DATE   AVAILABLE   AGE   CONTAINERS   IMAGES        SELECTOR
webserver   1/1     1            1           33s   nginx        nginx:1.25   app=webserver
```

> ℹ️ **观察点**
> `READY`（当前可用/期望副本）、`UP-TO-DATE`（已更新的副本）、`AVAILABLE`（可对外服务）；`SELECTOR` 列显示 `app=webserver`。


查看 Deployment 细节：

```bash
kubectl describe deployment webserver
```

```text
root@node1:~/k8slab/deployment# kubectl describe deployment webserver
Name:                   webserver
Selector:               app=webserver
Replicas:               1 desired | 1 updated | 1 total | 1 available | 0 unavailable
StrategyType:           RollingUpdate
RollingUpdateStrategy:  25% max unavailable, 25% max surge
Pod Template:
  Containers:
   nginx:
    Image:        nginx:1.25
Conditions:
  Type           Status  Reason
  Available      True    MinimumReplicasAvailable
  Progressing    True    NewReplicaSetAvailable
NewReplicaSet:   webserver-6b7c64974d (1/1 replicas created)
Events:
  Normal  ScalingReplicaSet  58s  deployment-controller  Scaled up replica set webserver-6b7c64974d to 1
```

> ℹ️ **观察点**
>
> - `Replicas` 行：`1 desired | 1 updated | 1 total | 1 available`——期望/已更新/总数/可用副本数，**四值相等表示健康**
> - `StrategyType: RollingUpdate` + `RollingUpdateStrategy`：更新策略与节奏（25% max unavailable / 25% max surge）
> - `Conditions`：`Available=True`（可用）、`Progressing=True`（进行中）
> - `NewReplicaSet`：当前由哪个 ReplicaSet 承载 Pod（滚动更新的版本标识）
> - `Events`：伸缩历史（`Scaled up`/`down`）


查看 Deployment 的 YAML 定义（了解系统填充的默认字段）：

```bash
kubectl get deployment -o yaml
```

```text
root@node1:~/k8slab/deployment# kubectl get deployment -o yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: webserver
  name: webserver
spec:
  replicas: 1
  selector:
    matchLabels:
      app: webserver
  strategy:
    type: RollingUpdate            # 默认策略
    rollingUpdate:
      maxSurge: 25%                # 默认值：可超量新建
      maxUnavailable: 25%          # 默认值：最多不可用
  template:
    metadata:
      labels:
        app: webserver
    spec:
      containers:
      - image: nginx:1.25
        imagePullPolicy: IfNotPresent
        name: nginx
        ...（其余默认字段省略：progressDeadlineSeconds/revisionHistoryLimit 等）
```

> ℹ️ **观察点**
> 系统为 `strategy` 填了默认的 `RollingUpdate` 配置（`maxSurge: 25%`、`maxUnavailable: 25%`）；`imagePullPolicy` 因镜像带版本号（`nginx:1.25`）默认为 `IfNotPresent`（[实验 02](02-pod.md) Lab 4 讲过）。


查看 Pod 并手动删除它以验证自愈重建：

```bash
kubectl get pod -o wide
kubectl delete pod webserver-6b7c64974d-4qrtz
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME                         READY   STATUS    RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
nginx                        1/1     Running   0          4h57m   10.244.135.3    node3   <none>           <none>
webserver-6b7c64974d-4qrtz   1/1     Running   0          2m29s   10.244.104.20   node2   <none>           <none>
root@node1:~/k8slab/deployment# kubectl delete pod webserver-6b7c64974d-4qrtz
pod "webserver-6b7c64974d-4qrtz" deleted
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME                         READY   STATUS    RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
nginx                        1/1     Running   0          4h58m   10.244.135.3    node3   <none>           <none>
webserver-6b7c64974d-77g4f   1/1     Running   0          10s     10.244.104.21   node2   <none>           <none>
```

> ℹ️ **观察点**
> Pod 名称由“deployment 名 + ReplicaSet 哈希 + 随机后缀”组成。手动删掉旧 Pod 后，立即出现了一个**新 Pod**（`webserver-6b7c64974d-77g4f`，后缀变了）——**Deployment 检测到副本数低于期望值，自动重建了 Pod**，这就是自愈能力。


编辑 Deployment，将副本数调整成 5 个：

```bash
KUBE_EDITOR="nano" kubectl edit deployment webserver
```

修改 `spec.replicas`：

```yaml
spec:
  progressDeadlineSeconds: 600
  replicas: 5 # 调整此处的副本数量
  revisionHistoryLimit: 10
  selector:
    matchLabels:
      app: webserver
  strategy:
    rollingUpdate:
      maxSurge: 25%
      maxUnavailable: 25%
    type: RollingUpdate
```

观测 Pod 横向扩展过程：

```bash
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME                         READY   STATUS              RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
nginx                        1/1     Running             0          5h1m    10.244.135.3    node3   <none>           <none>
webserver-6b7c64974d-2t575   1/1     Running             0          9s      10.244.104.23   node2   <none>           <none>
webserver-6b7c64974d-77g4f   1/1     Running             0          2m27s   10.244.104.21   node2   <none>           <none>
webserver-6b7c64974d-cn9cc   0/1     ContainerCreating   0          9s      <none>          node3   <none>           <none>
webserver-6b7c64974d-cxd82   0/1     ContainerCreating   0          9s      <none>          node3   <none>           <none>
webserver-6b7c64974d-wwn2j   1/1     Running             0          9s      10.244.104.22   node2   <none>           <none>
root@node1:~/k8slab/deployment# kubectl get pod
NAME                         READY   STATUS    RESTARTS   AGE
nginx                        1/1     Running   0          5h1m
webserver-6b7c64974d-2t575   1/1     Running   0          41s
webserver-6b7c64974d-77g4f   1/1     Running   0          2m59s
webserver-6b7c64974d-cn9cc   1/1     Running   0          41s
webserver-6b7c64974d-cxd82   1/1     Running   0          41s
webserver-6b7c64974d-wwn2j   1/1     Running   0          41s
```

> ℹ️ **观察点**
> `webserver-*` 的 Pod 变成 **5 个**——所有 Pod 前缀相同（`webserver-6b7c64974d`），属于同一个 ReplicaSet。


使用命令缩容至 3 个并查看伸缩历史：

```bash
kubectl scale deployment webserver --replicas=3
kubectl get pod -o wide -w
kubectl describe deployment webserver
```

```text
root@node1:~/k8slab/deployment# kubectl scale deployment webserver --replicas=3
deployment.apps/webserver scaled
root@node1:~/k8slab/deployment# kubectl get pod
NAME                         READY   STATUS    RESTARTS   AGE
nginx                        1/1     Running   0          5h2m
webserver-6b7c64974d-77g4f   1/1     Running   0          4m6s
webserver-6b7c64974d-cn9cc   1/1     Running   0          108s
webserver-6b7c64974d-cxd82   1/1     Running   0          108s
Events:
  Type    Reason             Age    From                   Message
  ----    ------             ----   ----                   -------
  Normal  ScalingReplicaSet  8m34s  deployment-controller  Scaled up replica set webserver-6b7c64974d to 1
  Normal  ScalingReplicaSet  2m49s  deployment-controller  Scaled up replica set webserver-6b7c64974d to 5
  Normal  ScalingReplicaSet  64s    deployment-controller  Scaled down replica set webserver-6b7c64974d to 3
```

> ℹ️ **观察点**
> `kubectl scale` 后 Pod 缩回 3 个；`Events` 清晰记录了 `to 1 → to 5 → to 3` 的完整伸缩历史。


**清理**

```bash
kubectl delete -f deployment.yaml
```

---

## Lab 2 使用 Deployment 实现滚动更新

> **目标**：为 Deployment 配置滚动更新策略，并升级/回滚镜像版本。
> **验证概念**：`strategy.type: RollingUpdate`（滚动更新）与 `maxUnavailable`/`maxSurge` 控制更新节奏；`kubectl set image` 触发更新、`rollout` 系列命令管理发布历史与回滚。

使用示例文件创建 YAML 文件：

```bash
nano webserver-strategy.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: webserver-strategy
  name: webserver-strategy
spec:
  replicas: 6
  selector:
    matchLabels:
      app: webserver-strategy
  strategy:
    type: RollingUpdate
    rollingUpdate:  # 滚动更新策略
      maxUnavailable: 2 # 最多允许 2 个旧副本同时不可用
      maxSurge: 0       # 不额外超量创建新副本
  template:
    metadata:
      labels:
        app: webserver-strategy
    spec:
      containers:
      - image: nginx:1.25
        name: nginx
        resources: {}
```

> 📝 **配置要点**
>
> - `replicas: 6`：扩大副本数，让滚动更新过程更明显
> - `rollingUpdate.maxUnavailable: 2`：更新时最多允许 2 个副本同时不可用
> - `rollingUpdate.maxSurge: 0`：不额外新建（先删旧的再建新的，省资源）


创建并查看 Deployment 列表与详情：

```bash
kubectl apply -f webserver-strategy.yaml
kubectl get deployment -o wide
kubectl describe deployment webserver-strategy
```

```text
root@node1:~/k8slab/deployment# kubectl get deployment -o wide
NAME                 READY   UP-TO-DATE   AVAILABLE   AGE   CONTAINERS   IMAGES        SELECTOR
webserver-strategy   6/6     6            6           28s   nginx        nginx:1.25   app=webserver-strategy
RollingUpdateStrategy:  2 max unavailable, 0 max surge
Pod Template:
  Labels:  app=webserver-strategy
  Containers:
   nginx:
    Image:        nginx:1.25
    Port:         <none>
    Host Port:    <none>
    Environment:  <none>
    Mounts:       <none>
  Volumes:        <none>
```

> ℹ️ **观察点**
> `READY 6/6` 且 `RollingUpdateStrategy: 2 max unavailable, 0 max surge`，镜像为 `nginx:1.25`。


修改 Deployment 配置，将镜像版本提升到 `1.26`，并用 `-w` 持续监听滚动升级过程（`Ctrl+C` 退出监听）：

```bash
kubectl set image deployment webserver-strategy nginx=nginx:1.26
kubectl get pod -o wide -w
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide -w
NAME                                  READY   STATUS              RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
nginx                                 1/1     Running             0          5h19m   10.244.135.3    node3   <none>           <none>
webserver-strategy-568bc9cf6b-rt4qg   1/1     Terminating         0          80s     10.244.135.22   node3   <none>           <none>
webserver-strategy-568bc9cf6b-zplmv   1/1     Terminating         0          76s     10.244.104.41   node2   <none>           <none>
webserver-strategy-5c5fcb9b54-2jl95   1/1     Running             0          4s      10.244.135.26   node3   <none>           <none>
webserver-strategy-5c5fcb9b54-46xxv   0/1     ContainerCreating   0          2s      <none>          node2   <none>           <none>
webserver-strategy-5c5fcb9b54-4djbg   0/1     ContainerCreating   0          1s      <none>          node3   <none>           <none>
webserver-strategy-5c5fcb9b54-4hdz8   1/1     Running             0          8s      10.244.135.25   node3   <none>           <none>
webserver-strategy-5c5fcb9b54-b4ptl   1/1     Running             0          5s      10.244.104.43   node2   <none>           <none>
webserver-strategy-5c5fcb9b54-ftqnf   1/1     Running             0          8s      10.244.104.42   node2   <none>           <none>
...
webserver-strategy-5c5fcb9b54-46xxv   1/1     Running             0          3s      10.244.104.44   node2   <none>           <none>
webserver-strategy-5c5fcb9b54-4djbg   1/1     Running             0          3s      10.244.135.27   node3   <none>           <none>
```

> ℹ️ **观察点**
> 旧版本 Pod（前缀 `568bc9cf6b`）从 `Running → Terminating`，新版本 Pod（前缀 `5c5fcb9b54`）从 `ContainerCreating → Running`。


查看更新完成后的 Deployment：

```bash
kubectl get deployment -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get deployment -o wide
NAME                 READY   UP-TO-DATE   AVAILABLE   AGE    CONTAINERS   IMAGES      SELECTOR
webserver-strategy   6/6     6            6           5m7s   nginx        nginx:1.26   app=webserver-strategy
```

> ℹ️ **观察点**
> `IMAGES` 列已从 `nginx:1.25` 变为 **`nginx:1.26`**——全部 6 个副本已更新完毕。


修改 `webserver-strategy.yaml` 中的滚动策略，切换为“先建后删”（`maxSurge: 2`、`maxUnavailable: 0`）：

```bash
nano webserver-strategy.yaml
```

修改这两行：

```yaml
      maxSurge: 2         # 先上线 2 个新副本
      maxUnavailable: 0   # 更新期间 0 个不可用
```

> 📝 **配置要点**
> 与初始配置（`maxUnavailable: 2 / maxSurge: 0`）正好相反：`maxSurge: 2 / maxUnavailable: 0` 会**先新建 2 个新版本，就绪后才开始删旧版本**（无中断，但短暂占用更多资源）。


更新 Deployment，再将镜像版本提升到 `1.27` 并观察滚动过程：

```bash
kubectl apply -f webserver-strategy.yaml
kubectl describe deployment webserver-strategy | grep RollingUpdateStrategy
kubectl set image deployment webserver-strategy nginx=nginx:1.27
kubectl get pod -o wide -w
```

```text
RollingUpdateStrategy:  0 max unavailable, 2 max surge
...
root@node1:~/k8slab/deployment# kubectl get pod -o wide -w
NAME                                  READY   STATUS              RESTARTS   AGE   IP              NODE
webserver-strategy-568bc9cf6b-87k54   1/1     Running             0          12s   10.244.135.35   node3
webserver-strategy-568bc9cf6b-f9rmk   1/1     Running             0          12s   10.244.104.52   node2
webserver-strategy-7c646cdb9b-67pwv   1/1     Running             0          5s    10.244.135.37   node3
webserver-strategy-7c646cdb9b-ccnpw   1/1     Running             0          3s    10.244.104.55   node2
webserver-strategy-7c646cdb9b-fkdpr   0/1     ContainerCreating   0          2s    <none>          node3
webserver-strategy-568bc9cf6b-lsx6w   1/1     Terminating         0          14s   10.244.104.51   node2
...（滚动过程中新旧版本 Pod 交替 Running/ContainerCreating/Terminating，持续到旧版本全部删除）
```

> ℹ️ **观察点**
> 滚动过程中新旧两套 Pod 并存，直到旧版本全部删除。注意如果此前直接 `apply` 了旧文件中写着 `nginx:1.25` 的模板，会先多产生一次 revision。


查看版本历史信息及具体某个 revision 的配置：

```bash
kubectl rollout history deployment/webserver-strategy
kubectl rollout history deployment/webserver-strategy --revision=3
kubectl rollout history deployment/webserver-strategy --revision=2
```

```text
root@node1:~/k8slab/deployment# kubectl rollout history deployment/webserver-strategy
deployment.apps/webserver-strategy
REVISION  CHANGE-CAUSE
2         <none>
3         <none>
4         <none>

root@node1:~/k8slab/deployment# kubectl rollout history deployment/webserver-strategy --revision=3
deployment.apps/webserver-strategy with revision #3
Pod Template:
  Containers:
   nginx:
    Image:      nginx:1.25

root@node1:~/k8slab/deployment# kubectl rollout history deployment/webserver-strategy --revision=2
deployment.apps/webserver-strategy with revision #2
Pod Template:
  Containers:
   nginx:
    Image:      nginx:1.26
```

> ℹ️ **观察点**
> `rollout history` 列出所有发布版本；`--revision=N` 查看某个历史版本的具体配置。每次 `set image` 都会产生新 revision，回滚就是切回某个旧 revision。


回滚到 revision 2 并验证结果：

```bash
kubectl rollout undo deployment/webserver-strategy --to-revision=2
kubectl get deployment -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get deployment -o wide
NAME                 READY   UP-TO-DATE   AVAILABLE   AGE   CONTAINERS   IMAGES      SELECTOR
webserver-strategy   6/6     6            6           10m   nginx        nginx:1.26   app=webserver-strategy
```

> ℹ️ **观察点**
> 回滚后 `IMAGES` 列变回 **`nginx:1.26`**。滚动更新的完整链路：`set image`（升级）→ `rollout history`（查版本）→ `rollout undo`（回滚）。


**清理**

```bash
kubectl delete -f webserver-strategy.yaml
```

---

## Lab 3 StatefulSet

> **目标**：创建 StatefulSet 并观察有状态应用的特性。
> **验证概念**：StatefulSet 为每个 Pod 分配**稳定且有序**的标识（`webserver-0`/`1`/`2`）、稳定网络标识与持久化卷；适合数据库等有状态应用。

使用示例文件创建 YAML 文件：

```bash
nano webserver.yaml
```

```yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  labels:
    app: webserver
  name: webserver
spec:
  serviceName: webserver
  replicas: 3
  selector:
    matchLabels:
      app: webserver
  template:
    metadata:
      labels:
        app: webserver
    spec:
      containers:
      - name: nginx
        image: nginx:1.25
        resources: {}
```

> 📝 **配置要点**
>
> - `serviceName: webserver`：**必填**——StatefulSet 依赖一个 Headless Service 提供稳定网络标识（[实验 07](07-network-and-service.md) Lab 4 讲 Headless Service）
> - `replicas: 3` + `selector` + `template`：与 Deployment 相同的三件套
> - StatefulSet 默认按序创建（`0 → 1 → 2`）、**逆序逐个更新**（`2 → 1 → 0`）


创建 StatefulSet 并持续监听 Pod 创建过程：

```bash
kubectl apply -f webserver.yaml
kubectl get pod -o wide -w
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide -w
NAME          READY   STATUS    RESTARTS   AGE     IP              NODE    NOMINATED NODE   READINESS GATES
nginx         1/1     Running   0          5h39m   10.244.135.3    node3   <none>           <none>
webserver-0   1/1     Running   0          12s     10.244.104.3    node2   <none>           <none>
webserver-1   1/1     Running   0          10s     10.244.135.49   node3   <none>           <none>
webserver-2   1/1     Running   0          8s      10.244.104.4    node2   <none>           <none>
```

> ℹ️ **观察点**
> StatefulSet 的 Pod 名称是**稳定且有序**的 `webserver-0`、`webserver-1`、`webserver-2`（从 0 开始编号、依次创建），与 Deployment 的随机后缀不同。


查看 StatefulSet 列表与细节：

```bash
kubectl get sts -o wide
kubectl describe sts webserver
```

```text
root@node1:~/k8slab/deployment# kubectl get sts -o wide
NAME        READY   AGE   CONTAINERS   IMAGES
webserver   3/3     78s   nginx        nginx:1.25

root@node1:~/k8slab/deployment# kubectl describe sts webserver
Name:               webserver
Selector:           app=webserver
Replicas:           3 desired | 3 total
Update Strategy:    RollingUpdate
Pods Status:        3 Running / 0 Waiting / 0 Succeeded / 0 Failed
Pod Template:
  Containers:
   nginx:
    Image:        nginx:1.25
Events:
  Type    Reason            Age    From                    Message
  ----    ------            ----   ----                    -------
  Normal  SuccessfulCreate  2m53s  statefulset-controller  create Pod webserver-0 in StatefulSet webserver successful
  Normal  SuccessfulCreate  2m51s  statefulset-controller  create Pod webserver-1 in StatefulSet webserver successful
  Normal  SuccessfulCreate  2m49s  statefulset-controller  create Pod webserver-2 in StatefulSet webserver successful
```

> ℹ️ **观察点**
> `sts` 是 `StatefulSet` 缩写；`Events` 显示 Pod **按顺序创建**（`webserver-0 → 1 → 2`）。


修改 StatefulSet 镜像版本至 `1.27`，观察更新顺序：

```bash
kubectl set image sts webserver nginx=nginx:1.27
kubectl get pod -o wide -w
```

```text
root@node1:~/k8slab/deployment# kubectl set image sts webserver nginx=nginx:1.27
statefulset.apps/webserver image updated
root@node1:~/k8slab/deployment# kubectl get pod -o wide -w
NAME          READY   STATUS              RESTARTS   AGE     IP             NODE    NOMINATED NODE   READINESS GATES
nginx         1/1     Running             0          5h43m   10.244.135.3   node3   <none>           <none>
webserver-0   1/1     Running             0          3m45s   10.244.104.3   node2   <none>           <none>
webserver-1   0/1     ContainerCreating   0          0s      <none>         node3   <none>           <none>
webserver-2   1/1     Running             0          3s      10.244.104.5   node2   <none>           <none>
webserver-1   1/1     Running             0          2s      10.244.135.50  node3   <none>           <none>
webserver-0   1/1     Terminating         0          3m47s   10.244.104.3   node2   <none>           <none>
...
webserver-0   1/1     Running             0          2s      10.244.104.6   node2   <none>           <none>
```

> ℹ️ **观察点**
> StatefulSet 滚动更新是**逆序逐个更新**（`webserver-2 → 1 → 0`），同一时刻只更新一个。


**清理**

```bash
kubectl delete -f webserver.yaml
```

---

## Lab 4 StatefulSet 独立 PVC（volumeClaimTemplates）（推荐）

> **目标**：给 StatefulSet 配置 `volumeClaimTemplates`，验证“每个副本独立 PVC、删 Pod 数据保留”——StatefulSet 的核心价值（教材第 5 章 §5.3.3、第 18 章 MySQL 用 STS 的原因）。
> **验证概念**：**`volumeClaimTemplates`**（卷声明模板）让 StatefulSet 为每个副本**自动创建独立 PVC**（`sts-data-0` → PVC `data-sts-data-0`）——数据与 Pod 绑定；删 Pod 重建后仍绑同一个 PVC（**数据不丢**）。

> ⚠️ **前置依赖提醒**
> 本 Lab 使用 `storageClassName: local-path`，请确认已按 [实验 08](08-storage.md) Lab 4 安装 `local-path-provisioner` StorageClass；若尚未安装，可先跳过本 Lab，完成实验 08 Lab 4 后再回来演练。


创建带 `volumeClaimTemplates` 的 StatefulSet 与配套 Headless Service：

```bash
nano sts-pvc.yaml
```

```yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: sts-data
spec:
  serviceName: sts-data-svc        # Headless Service（稳定 DNS 名）
  replicas: 2
  selector:
    matchLabels:
      app: sts-data
  template:
    metadata:
      labels:
        app: sts-data
    spec:
      containers:
      - name: nginx
        image: nginx
        volumeMounts:
        - name: data
          mountPath: /usr/share/nginx/html
  volumeClaimTemplates:             # 关键：卷声明模板
  - metadata:
      name: data
    spec:
      accessModes: ["ReadWriteOnce"]
      storageClassName: local-path
      resources:
        requests:
          storage: 1Gi
```

> 📝 **配置要点**
>
> - `volumeClaimTemplates` 是 **StatefulSet 专属字段**（Deployment 没有）
> - `storageClassName: local-path`——[实验 08](08-storage.md) Lab 4 安装的动态供应
> - PVC 命名规则：**`<模板名>-<sts名>-<序号>`**（例如 `data-sts-data-0`、`data-sts-data-1`）


```bash
nano sts-svc.yaml
```

```yaml
apiVersion: v1
kind: Service
metadata:
  name: sts-data-svc
spec:
  clusterIP: None          # Headless：稳定 DNS 名
  selector:
    app: sts-data
  ports:
  - port: 80
```

创建并观察自动生成的 PVC：

```bash
kubectl apply -f sts-svc.yaml -f sts-pvc.yaml
kubectl get pvc | grep sts-data
```

```text
root@node1:~/k8slab/deployment# kubectl get pvc | grep sts-data
NAME                 STATUS   VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS   AGE
data-sts-data-0      Bound    pvc-xxx  1Gi        RWO            local-path     30s
data-sts-data-1      Bound    pvc-xxx  1Gi        RWO            local-path     30s
```

> ℹ️ **观察点**
> **每个副本一个独立 PVC**（`data-sts-data-0` / `data-sts-data-1`），状态均为 `Bound`——Pod 序号固定、PVC 固定、数据跟着副本走。


验证“删 Pod 数据保留”：

```bash
kubectl exec sts-data-0 -- sh -c "echo my-data > /usr/share/nginx/html/note.txt"
kubectl delete pod sts-data-0
sleep 20
kubectl get pod sts-data-0
kubectl exec sts-data-0 -- cat /usr/share/nginx/html/note.txt
```

```text
root@node1:~/k8slab/deployment# kubectl get pod sts-data-0
NAME        READY   STATUS    RESTARTS   AGE
sts-data-0  1/1     Running   0          20s
root@node1:~/k8slab/deployment# kubectl exec sts-data-0 -- cat /usr/share/nginx/html/note.txt
my-data
```

> ℹ️ **观察点**
> 删掉 `sts-data-0` 后：① 新 Pod 仍叫 `sts-data-0`；② 数据 `my-data` 依然存在（新 Pod 自动重挂原 PVC `data-sts-data-0`）。


**清理**

```bash
kubectl delete -f sts-pvc.yaml -f sts-svc.yaml
kubectl delete pvc -l app=sts-data   # 兜底清理自动生成的 PVC（确认不要数据再删）
```

---

## Lab 5 使用 Job 实现一次性作业

> **目标**：用 Job 运行一次性的计算任务（计算圆周率）。
> **验证概念**：Job 保证任务**成功完成**（Pod 退出码 `0` 即完成）；适合批处理/一次性任务。

使用示例文件创建 YAML 文件：

```bash
nano job.yaml
```

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: pi
spec:
  template:
    spec:
      containers:
      - name: pi
        image: resouer/ubuntu-bc
        command: ["sh", "-c", "echo 'scale=1000; 4*a(1)' | bc -l "]
      restartPolicy: Never
  backoffLimit: 4
```

> 📝 **配置要点**
>
> - `template.spec.containers[].command`：计算圆周率 1000 位
> - `template.spec.restartPolicy: Never`：**Job 必须设为 `Never` 或 `OnFailure`**（不允许 `Always`）
> - `backoffLimit: 4`：任务失败时最多重试 4 次


创建 Job 并观察对应的 Pod 从 `ContainerCreating` 变为 `Completed`：

```bash
kubectl create -f job.yaml
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME       READY   STATUS              RESTARTS   AGE   IP             NODE    NOMINATED NODE   READINESS GATES
nginx      1/1     Running             0          8h    10.244.135.3   node3   <none>           <none>
pi-dzfkn   0/1     ContainerCreating   0          16s   <none>         node2   <none>           <none>
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME       READY   STATUS      RESTARTS   AGE   IP             NODE    NOMINATED NODE   READINESS GATES
nginx      1/1     Running     0          8h    10.244.135.3   node3   <none>           <none>
pi-dzfkn   0/1     Completed   0          31s   10.244.104.7   node2   <none>           <none>
```

> ℹ️ **观察点**
> Job 的 Pod 完成后状态为 **`Completed`** 且不再重启，这就是“一次性任务”的特征。


查看运算结果、Job 详情与列表：

```bash
kubectl logs pi-dzfkn
kubectl describe jobs/pi
kubectl get jobs -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl logs pi-dzfkn
3.141592653589793238462643383279502884197169399375105820974944592307\
81640628620899862803482534211706798214808651328230664709384460955058\
...（圆周率 1000 位计算结果省略）

root@node1:~/k8slab/deployment# kubectl describe jobs/pi
Name:             pi
Namespace:        default
Parallelism:      1
Completions:      1
Start Time:       Wed, 21 Dec 2022 18:01:52 +0800
Completed At:     Wed, 21 Dec 2022 18:02:15 +0800
Duration:         23s
Pods Statuses:    0 Active / 1 Succeeded / 0 Failed
Events:
  Type    Reason            Age   From            Message
  ----    ------            ----  ----            -------
  Normal  SuccessfulCreate  101s  job-controller  Created pod: pi-dzfkn
  Normal  Completed         78s   job-controller  Job completed

root@node1:~/k8slab/deployment# kubectl get jobs -o wide
NAME   COMPLETIONS   DURATION   AGE    CONTAINERS   IMAGES              SELECTOR
pi     1/1           23s        2m8s   pi           resouer/ubuntu-bc   controller-uid=b97fb100-b9cf-4112-b48f-cdd0ab8e1944
```

> ℹ️ **观察点**
> `kubectl logs` 可获取已退出 Job Pod 的计算结果；`COMPLETIONS 1/1` 与 `0 Active / 1 Succeeded` 表示任务成功完成。


**清理**

```bash
kubectl delete -f job.yaml
```

---

## Lab 6 使用 CronJob 实现定时作业

> **目标**：用 CronJob 按 cron 表达式定时运行 Job。
> **验证概念**：CronJob 在指定时间点创建 Job（语法同 Linux crontab）；`schedule` 字段定义执行计划。

使用示例文件创建 YAML 文件：

```bash
nano cronjob.yaml
```

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: hello
spec:
  schedule: "*/1 * * * *"
  jobTemplate:
    spec:
      template:
        spec:
          containers:
          - name: hello
            image: busybox
            args:
            - /bin/sh
            - -c
            - date; echo Hello from the Kubernetes cluster
          restartPolicy: OnFailure
```

> 📝 **配置要点**
>
> - `schedule: "*/1 * * * *"`：cron 表达式（分 时 日 月 周），这里表示**每分钟**执行一次
> - `jobTemplate`：嵌套两层 template（CronJob → Job → Pod）
> - `restartPolicy: OnFailure`：失败时在 Pod 内重启重试


创建 CronJob 并检查 API 版本信息：

```bash
kubectl create -f cronjob.yaml
kubectl explain cronjob
```

```text
root@node1:~/k8slab/deployment# kubectl explain cronjob
GROUP:      batch
KIND:       CronJob
VERSION:    v1

DESCRIPTION:
    CronJob represents the configuration of a single cron job.

FIELDS:
  spec   <CronJobSpec>
    Specification of the desired behavior of a cron job, including the schedule.
  ...（其余字段说明省略）
```

> ℹ️ **观察点**
> `explain` 显示 `GROUP: batch` / `VERSION: v1`（对应 `apiVersion: batch/v1`）。


每隔一分钟观察一次 Pod、Job 与 CronJob 列表：

```bash
kubectl get pod -o wide
kubectl get jobs -o wide
kubectl get cronjob hello
```

```text
root@node1:~/k8slab/deployment# kubectl get pod -o wide
NAME                   READY   STATUS      RESTARTS   AGE   IP             NODE    NOMINATED NODE   READINESS GATES
hello-27860285-qzrtw   0/1     Completed   0          22s   10.244.104.8   node2   <none>           <none>
nginx                  1/1     Running     0          8h    10.244.135.3   node3   <none>           <none>

root@node1:~/k8slab/deployment# kubectl get jobs -o wide
NAME             COMPLETIONS   DURATION   AGE    CONTAINERS   IMAGES    SELECTOR
hello-27860285   1/1           17s        3m3s   hello        busybox   controller-uid=e93d4b9b-a3a6-4bd3-bb79-3b6f8e64610a
hello-27860286   1/1           16s        2m3s   hello        busybox   controller-uid=e0364cec-3436-49f6-aa89-e55ae0b51c3b
hello-27860287   1/1           17s        63s    hello        busybox   controller-uid=a4f5dba3-d577-4581-b411-3b6f8e64610a
hello-27860288   0/1           3s         3s     hello        busybox   controller-uid=503bfd3e-653c-4b3e-a37e-6d7e88f5c795

root@node1:~/k8slab/deployment# kubectl get cronjob hello
NAME    SCHEDULE      SUSPEND   ACTIVE   LAST SCHEDULE   AGE
hello   */1 * * * *   False     0        41s             3m51s
```

> ℹ️ **观察点**
> CronJob 每分钟自动触发生成一个 `hello-<时间戳>` Job；`LAST SCHEDULE` 显示上次触发时间，`ACTIVE: 0` 表示当前没有正在运行的任务。


**清理**

```bash
kubectl delete -f cronjob.yaml
```

---

## Lab 7 使用 DaemonSet 运行守护进程应用

> **目标**：用 DaemonSet 在每个节点上运行一个 Pod。
> **验证概念**：DaemonSet 保证**每个节点**（或符合 `nodeSelector` 的节点）恰好运行一个 Pod；适合日志采集、监控代理等守护应用。

使用以下范例创建 DaemonSet YAML：

```bash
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

> 📝 **配置要点**
>
> - 结构看似与 Deployment 相同，但**没有 `replicas`**——因为 DaemonSet 是**每个符合条件的节点跑一个**
> - 新增节点自动部署、删除节点自动清理
> - 典型用途：日志采集（filebeat）、监控代理（`node-exporter`）、网络插件（`calico-node`）


启用 DaemonSet 并观察 Pod 分布：

```bash
kubectl apply -f katacoda-daemonsets.yaml
kubectl get pods -o wide
```

```text
root@node1:~/k8slab/deployment# kubectl get pods -o wide
NAME                        READY   STATUS    RESTARTS   AGE   IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-daemonsets-l79w6   1/1     Running   0          48s   10.244.104.15   node2   <none>           <none>
katacoda-daemonsets-qfw82   1/1     Running   0          48s   10.244.135.51   node3   <none>           <none>
nginx                       1/1     Running   0          8h    10.244.135.3    node3   <none>           <none>
```

> ℹ️ **观察点**
> **每个 worker 节点（`node2`/`node3`）都运行了一个 `katacoda-daemonsets-*` Pod**，而 master（`node1`）暂时没有——因为 master 默认有 `control-plane` 污点（[实验 04](04-resource-scheduling.md) Lab 6/7 会讲如何解除或容忍）。


**清理**

```bash
kubectl delete -f katacoda-daemonsets.yaml
```

---

## Lab 8 rollout 暂停与恢复（推荐）

> **目标**：用 `kubectl rollout pause/resume` 实现“多次修改合并成一次发布”。
> **验证概念**：**`rollout pause`**（教材 §5.2.5）暂停 Deployment 的滚动更新——暂停期间的多次修改**不会触发滚动**（revision 不变）；`resume` 后一次性生效——批量修改场景避免“改一次滚一次”。

```bash
kubectl create deployment pause-demo --image=nginx:1.27 --replicas=2

# 暂停
kubectl rollout pause deployment/pause-demo
kubectl rollout status deployment/pause-demo    # 显示 paused

# 暂停期间连续修改（不会触发滚动）
kubectl set image deployment/pause-demo nginx=nginx:1.28
kubectl scale deployment/pause-demo --replicas=3
kubectl get pods -o wide    # 仍是 1.27 的 2 个副本（修改被“挂起”）
kubectl rollout history deployment/pause-demo   # REVISION 仍为 1

# 恢复：一次性生效
kubectl rollout resume deployment/pause-demo
kubectl rollout status deployment/pause-demo
kubectl get pods -o wide    # 3 个副本，镜像 1.28
kubectl rollout history deployment/pause-demo   # REVISION 2
```

```text
root@node1:~/k8slab/deployment# kubectl rollout pause deployment/pause-demo
deployment.apps/pause-demo paused
root@node1:~/k8slab/deployment# kubectl rollout history deployment/pause-demo
deployment.apps/pause-demo
REVISION  CHANGE-CAUSE
1         <none>
```

> ℹ️ **观察点**
> 暂停期间 `set image` + `scale` 都被挂起（Pod 不变、`REVISION` 不变）；`resume` 后**一次滚动完成全部修改**（副本 3 + 镜像 1.28，`REVISION` 变为 2）。


**清理**

```bash
kubectl delete deployment pause-demo
```

---

## 本章小结

本章通过 8 个实验，掌握了 Kubernetes 的工作负载类型（探针/钩子/资源限制见 [实验 02](02-pod.md) Lab 8–10）：

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 使用 Deployment 维护服务数量 | Deployment 通过 label selector 管理 Pod 副本；自愈与扩缩容 | `kubectl scale`、`replicas`；`READY`/`UP-TO-DATE`/`AVAILABLE` | 必做 |
| Lab 2 使用 Deployment 实现滚动更新 | `RollingUpdate` 策略（`maxUnavailable`/`maxSurge`）；升级与回滚 | `kubectl set image`、`rollout history`/`undo` | 必做 |
| Lab 3 StatefulSet | 有状态应用：稳定有序的 Pod 标识（`webserver-0/1/2`） | `kind: StatefulSet`、`kubectl get sts` | 必做 |
| Lab 4 StatefulSet 独立 PVC | `volumeClaimTemplates`：每副本独立存储；删 Pod 数据保留 | `volumeClaimTemplates`、PVC 命名 `<模板>-<sts>-<序号>` | 推荐 |
| Lab 5 使用 Job 实现一次性作业 | Job 保证任务成功完成（Pod 状态 `Completed`） | `kind: Job`、`kubectl logs` | 必做 |
| Lab 6 使用 CronJob 实现定时作业 | CronJob 按 cron 表达式定时触发 Job | `schedule: */1 * * * *` | 必做 |
| Lab 7 使用 DaemonSet 运行守护进程应用 | 每个节点恰好运行一个 Pod | `kind: DaemonSet`、按节点分布而非副本数 | 必做 |
| Lab 8 rollout 暂停与恢复 | `pause` 期间修改挂起；`resume` 一次性生效 | `kubectl rollout pause`/`resume`、`REVISION` 合并 | 推荐 |

**核心认知**：

1. **Deployment 是无状态应用的默认选择**——管理副本、滚动更新、回滚、自愈
2. **四种工作负载分工**：Deployment（无状态多副本）、StatefulSet（有状态有序）、Job/CronJob（一次性/定时任务）、DaemonSet（每节点守护）
3. **共同机制**：都通过 **label selector** 管理自己的 Pod（`template` 定义要管理的 Pod 长什么样）
4. **滚动更新的保障**：`readinessProbe`（[实验 02](02-pod.md) Lab 8）是滚动更新“无损切换”的前提
5. **优雅下线**：`preStop` 钩子 + `terminationGracePeriodSeconds`（[实验 02](02-pod.md) Lab 9）保证发布/排空时不丢请求——与 [实验 04](04-resource-scheduling.md) `drain` 同一条链路

**与后续章节的衔接**：

- `label`/`selector` 管理机制 → [实验 04](04-resource-scheduling.md) 资源调度（`nodeSelector`/亲和性）
- `readinessProbe` 就绪判断 → [实验 07](07-network-and-service.md) Service 与 Gateway API 将流量发给就绪 Pod
- DaemonSet 的“每节点一个” → [实验 04](04-resource-scheduling.md) taint/toleration 控制节点调度
- StatefulSet `volumeClaimTemplates` → [实验 08](08-storage.md) 存储与 [实验 11](11-wordpress-app.md) MySQL 实战


---

# 集群资源调度

> **对应教材**：第 6 章 调度与 Pod 放置 ｜ **版本基线**：Kubernetes v1.38 · policy/v1 PDB ｜ **实验规模**：9 个 Lab（7 必做 / 2 推荐 / 0 可选） ｜ **CKA 考核域**：域 2 工作负载与调度（15%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本手册所有 YAML 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/schedule` 下进行（`mkdir -p ~/k8slab/schedule && cd ~/k8slab/schedule`）

> ℹ️ **参考输出说明**
> 各 Lab 中的终端输出为参考示例（基于本手册约定的 `192.168.0.x` 环境），实际 Pod IP、节点分布、`AGE` 等会因环境不同而不同，请重点关注输出**结构**而非具体数值。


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

> 📝 **配置要点**
>
> - `replicas: 3`——先看它们**默认**被调度到哪些节点（对照组）
> - `selector.matchLabels: app: katacoda` + `template.metadata.labels`——Deployment 与 Pod 的标签匹配关系（[实验 03](03-workload-scheduling.md) 已学）
> - 此时**没有任何调度约束**——Pod 会分布到所有可调度节点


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

> ℹ️ **观察点**
> 3 个 `katacoda` Pod 分布到 **`node2`/`node3`**（两个 worker）——**`node1`（master）上没有**。原因是 kubeadm 给 master 打了 `node-role.kubernetes.io/control-plane:NoSchedule` 污点（Lab 6 专门讲）。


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

> ℹ️ **观察点**
> 给 `node3` 打标签后，Pod 列表**没有任何变化**——标签只是给节点加了个“记号”，**已运行的 Pod 不会因此迁移**。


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

> 📝 **配置要点**
>
> - `spec.template.spec.nodeSelector: {proxy: enable}`——“我只接受带有 `proxy=enable` 标签的节点”
> - `nodeSelector` 与 `containers` 平级
> - 调度器匹配规则：节点必须**同时满足所有** `nodeSelector` 键值对；一个都不满足 → Pod 永远 `Pending`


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

> ℹ️ **观察点**
> `nodeSelector` 改变触发了滚动更新，3 个 Pod 全部调度到 **`node3`**（唯一带 `proxy=enable` 标签的节点）；`node2` 上的旧 Pod 被终止替换。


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

> ℹ️ **观察点**
> 删标签（`proxy-`）后，**3 个已运行的 Pod 仍留在 `node3` 上**——标签变化只影响将来要调度的 Pod。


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

> ℹ️ **观察点**
> 第 4 个副本 **`Pending`**——`FailedScheduling` 事件直接点名原因：`node1` 有 `control-plane` 污点且 Pod 不容忍；`node2`/`node3` 不匹配 `nodeSelector`。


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

> 📝 **配置要点**
>
> - `requiredDuringSchedulingIgnoredDuringExecution`：**硬性要求**，支持 `In`/`NotIn`/`Exists`/`DoesNotExist` 等操作符
> - `preferredDuringSchedulingIgnoredDuringExecution`：**软偏好**，`weight: 100` 加权偏好 `zone=east`（`node2`）
> - `IgnoredDuringExecution` 含义：**调度后节点标签变了也不驱逐**（“存量不动”原则）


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

> ℹ️ **观察点**
> `affinity-node` 调度到 **`node2`**（`zone=east`）——硬性要求与软偏好同时满足。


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

> 📝 **配置要点**
>
> - `podAntiAffinity`：新 Pod 避免与匹配 `labelSelector` 的 Pod 部署在同一拓扑域
> - `topologyKey: kubernetes.io/hostname`：按**节点级**互斥（跨 AZ 高可用则用 `topology.kubernetes.io/zone`）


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

> ℹ️ **观察点**
> 3 个副本分布在 **`node1`/`node2`/`node3` 三个不同节点**——每个节点最多一个副本。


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

> ℹ️ **观察点**
>
> - **三种 effect**：`NoSchedule`（拒绝新 Pod，不驱逐存量）、`NoExecute`（拒绝新 Pod **且立刻驱逐存量**）、`PreferNoSchedule`（尽量不调度，软约束）
> - `Unschedulable: false`——`taint` 不等于 `cordon`（Lab 4 讲 `cordon`/`drain`）
> - `node3` 上原有的 `katacoda` Pod 被立刻驱逐，Deployment 自动在 `node2` 上重建了 `nlzdq`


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

> 📝 **配置要点**
>
> - 四个字段逐一对应污点 `aa=bb:NoExecute`：`key: "aa"`、`operator: "Equal"`、`value: "bb"`、`effect: "NoExecute"`
> - Pod 容忍完整覆盖节点污点时才能调度上去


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

> ℹ️ **观察点**
> 加容忍后 Pod 重新调度到了 `node3`；删污点（`aa-`）后，已运行的 Pod 没有任何变化（存量不动原则）。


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

> ℹ️ **观察点**
> 首次 `drain` 报错是教学重点：
>
> - `node/node2 already cordoned`——`drain` 第一步（`cordon`）已执行
> - 报错原因：`node2` 上有 **DaemonSet 管理的 Pod**（`calico-node`、`kube-proxy`），需要显式加上 `--ignore-daemonsets`


带 `--ignore-daemonsets` 参数重新执行 `drain`：

```bash
kubectl drain node2 --ignore-daemonsets
```

> 🎯 **关于 emptyDir 数据**
> 若节点上有使用 `emptyDir` 的 Pod，`drain` 会要求追加 `--delete-emptydir-data` 确认删除临时数据。


```text
root@node1:~/k8slab/schedule# kubectl drain node2  --ignore-daemonsets
node/node2 already cordoned
WARNING: ignoring DaemonSet-managed Pods: kube-system/calico-node-57snh, kube-system/kube-proxy-qkfvc
evicting pod default/katacoda-7fc9f5499d-vv8gn
pod/katacoda-7fc9f5499d-vv8gn evicted
node/node2 drained
```

> ℹ️ **观察点**
> `calico-node`/`kube-proxy` 被跳过，普通业务 Pod（如 `katacoda`、Envoy Gateway 代理 Pod 等）被优雅驱逐，`node/node2 drained` 表示排空完成。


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

> ℹ️ **观察点**
> `node2` 状态变成 **`Ready,SchedulingDisabled`**（拒绝新调度）；被驱逐的 Pod 被 Deployment 自动重建到 `node3`。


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

> ℹ️ **观察点**
> 维护流程闭环：`drain`（排空）→ 维护 → `uncordon`（恢复），期间业务无中断。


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

> 📝 **配置要点**
>
> - `minAvailable: 2`——**最少可用数**（等价写法 `maxUnavailable: 1`，二选一）：3 副本应用最多允许 1 个同时下线
> - `selector.matchLabels: app: katacoda`——与 Deployment 的 `selector` 一致
> - 仅约束**自愿中断**（`drain`/升级/驱逐 API）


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

> ℹ️ **观察点**
> `ALLOWED DISRUPTIONS: 1`——**当前最多允许中断 1 个副本**（3 - 2 = 1）。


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

> ℹ️ **观察点**
> `cannot evict pod as it would violate the pod's disruption budget`——如果 `node2` 上的多个副本被同时驱逐导致健康副本跌破 `minAvailable: 2`，`drain` 会立即拦截。生产上重要服务都应配 PDB，维护前先 `kubectl get pdb` 检查 `ALLOWED DISRUPTIONS`。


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

> ℹ️ **观察点**
> `Taints: node-role.kubernetes.io/control-plane:NoSchedule`——**无 value** 的污点（对照 Lab 3 的 `aa=bb:NoExecute`）。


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

> ℹ️ **观察点**
> `node/node1 untainted`（`<key>-` 语法，与 Lab 3 删 `aa-` 一致），3 个副本分布到 `node1`/`node2`/`node3` 各 1 个。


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

> 📝 **配置要点**
> `kind: DaemonSet` 没有 `replicas` 字段——副本数由集群中可调度节点数决定。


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

> ℹ️ **观察点**
> 污点恢复后，`node1` 上不再调度新的 DaemonSet Pod。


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

> 📝 **配置要点**
>
> - `operator: Exists` 只看 `key` 是否存在，不关心 `value`（master 污点无 value，用 `Equal` 会匹配不上）
> - 生产案例：`calico-node`、`kube-proxy` 等系统 DaemonSet 都带类似容忍（还记得 Lab 4 `drain` 时它们被 ignore 吗）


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

> ℹ️ **观察点**
> `node1` 上出现了 **`katacoda-daemonsets-vkrpj`**——容忍生效，DaemonSet 覆盖了 master！本 Lab 结束后 **master 污点保持恢复状态**（`control-plane:NoSchedule`）。


**清理**

```bash
kubectl delete -f katacoda-daemonsets2.yaml
```

> 🎯 **备注：单节点学习环境删除所有 master 污点**
> 如果使用 [实验 01](01-cluster-installation.md) 附录 E 的单节点安装，可一次性移除所有节点上的 `control-plane` 污点（生产环境不建议）：`kubectl taint nodes --all node-role.kubernetes.io/control-plane-`。


---

## Lab 8 Pod 拓扑分布约束（topologySpreadConstraints）（推荐）

> **目标**：用 `topologySpreadConstraints` 实现副本跨节点**均衡打散**（`maxSkew` 控制偏差）。
> **验证概念**：教材 §6.3.5——`topologySpreadConstraints` 按拓扑域（`topologyKey`）均匀分布，`maxSkew: 1` 表示“任意两个拓扑域上的副本数差 ≤ 1”。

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

> 📝 **配置要点**
>
> - `topologyKey: kubernetes.io/hostname`——以节点为拓扑域（跨 AZ 用 `topology.kubernetes.io/zone`）
> - `maxSkew: 1`——任意拓扑域之间的副本数差不超过 1
> - `whenUnsatisfiable: ScheduleAnyway`——软约束；`DoNotSchedule` 为硬约束（可能 `Pending`）


> ℹ️ **观察点**
> 4 个副本在 3 个可调度节点上的分布为 **2/1/1**（任意两节点差 ≤ 1）。若 `node1` 保留污点且未容忍，则在 `node2`/`node3` 上均匀分布为 **2/2**。


**清理**

```bash
kubectl delete deployment spread-demo
```

---

## Lab 9 Pod 亲和聚合（podAffinity）（推荐）

> **目标**：用 `podAffinity` 实现“计算 Pod 与缓存 Pod 同节点”（聚合部署）。
> **验证概念**：教材 §6.3.4 场景二——`podAffinity` 让新 Pod **尽量调度到有指定标签 Pod 的节点**（数据本地性）；与 Lab 2 的反亲和（分散）方向相反。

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

> 📝 **配置要点**
>
> - `podAffinityTerm.labelSelector` 匹配目标 Pod 的标签（`app=cache`）、`topologyKey` 定义“同处”（`hostname`=同节点）
> - `preferred...`（软）尽量同节点，不满足也能调度


> ℹ️ **观察点**
> `compute-xx1` 与 `cache` 同节点（`node2`）——聚合偏好生效。对照 Lab 2 的 `podAntiAffinity`：**反亲和是“分散防同挂”，亲和是“聚合求本地”**。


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

- DaemonSet 每节点一个 → [实验 05](05-performance-and-monitoring.md) `metrics-server` 与 [实验 14](14-observability-optional.md) `node-exporter`
- `drain`/`taint`/PDB → [实验 12](12-cluster-maintenance.md) 集群维护与升级（v1.37 → v1.38）
- `NetworkPolicy` 隔离 → [实验 07](07-network-and-service.md) 网络与服务隔离


---

# 资源管理和监控

> **对应教材**：第 7 章 弹性扩缩与资源治理 ｜ **版本基线**：Kubernetes v1.38 · autoscaling/v2 · In-Place Resize GA ｜ **实验规模**：7 个 Lab（4 必做 / 2 推荐 / 1 可选） ｜ **CKA 考核域**：域 2 工作负载与调度（15%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本手册所有 YAML 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/perfmon` 下进行（`mkdir -p ~/k8slab/perfmon && cd ~/k8slab/perfmon`）

> ℹ️ **参考输出说明**
> 各 Lab 中的终端输出为参考示例（基于本手册约定的 `192.168.0.x` 环境），实际 Pod IP、节点分布、`AGE` 等会因环境不同而不同，请重点关注输出**结构**而非具体数值。新增的 Lab 7 原地垂直扩缩与 Pod 级资源池特性均已于 2026-12 在 3 节点 Kubernetes v1.38.0 集群实测通过并回填真实回显。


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

> 📝 **配置要点**
>
> - `curl` 下载官方最新版 `components.yaml`（内含 Deployment + Service + RBAC）
> - 第一条 `sed`：用 `--secure-port=` 通用匹配（兼容新版 `10250` 端口）插入 `--kubelet-insecure-tls`，避免 [实验 01](01-cluster-installation.md) 附录 F #7 踩过的“匹配 4443 失败导致 `Metrics API not available`”坑
> - 第二条 `sed`（可选）：国内网络拉取失败时替换为加速站前缀（或使用阿里云镜像/曲线导入法）


查看 Pod 是否就绪：

```bash
kubectl get pod -n kube-system | grep metrics-server
```

```text
root@node1:~/k8slab/perfmon# kubectl get pod -n kube-system | grep metrics-server
metrics-server-756db4c674-gxm6h           1/1     Running   0             2m27s
```

> ℹ️ **观察点**
> `metrics-server-*` 在 `kube-system` 中处于 `1/1 Running` 状态后，等待约 30–60 秒即可查询指标。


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

> ℹ️ **观察点**
>
> - `node1`（master）CPU 最高（控制面组件集中运行）；`kube-apiserver-node1` 内存最高。
> - （说明：上面保留的是历史快照输出，其中出现的 `ingress-nginx` 命名空间在新部署集群中已由 [实验 07](07-network-and-service.md) 的 `envoy-gateway-system` 替代。）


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

> 🎯 **CKA 考点**
> `sort -k3 -nr` 按第 3 列（CPU）数值倒序；按内存排序改为 `-k4 -nr`（可加 `--no-headers` 避免表头干扰）。


**清理**

`metrics-server` 作为集群基础组件留供 Lab 2、Lab 5 及后续章节复用，无需删除；若确实需要卸载，可执行 `kubectl delete -f metrics-server.yaml`。

---

## Lab 2 启用 HPA 实现工作负载水平扩展

> **目标**：给 `podinfo` Deployment 创建 HPA，让副本数**按 CPU/内存指标自动伸缩**（2–10），并观察扩容全过程。
> **验证概念**：HPA（`HorizontalPodAutoscaler`）周期性读取 `metrics-server` 指标（Lab 1 安装），超过阈值时自动调整 Deployment `replicas`（Pod 模板不动）。

> ⚠️ **版本演进提示**
> 早期版本通过修改 `kube-controller-manager` 启动参数（如 `--horizontal-pod-autoscaler-downscale-delay`）调节 HPA 行为，这些 flag 在 **v1.26+ 已移除**。现统一通过 HPA 资源的 `spec.behavior` 字段配置。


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

> 📝 **配置要点**
>
> - `replicas: 2`：初始副本数
> - `resources.requests`（`cpu: 1m` / `memory: 32Mi`）：**HPA 计算 CPU 利用率的分母**（`实际用量 ÷ requests`）
> - `downwardAPI` 卷：把 Pod 的 `labels`/`annotations` 注入为文件（详见 [实验 06](06-configmap-and-secret.md) Lab 9）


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

> 📝 **配置要点**
>
> - `autoscaling/v2` 是当前标准 API 版本
> - `metrics` 两条规则（满足其一即触发）：`cpu` 按利用率（> 80%），`memory` 按均值（> 200M）
> - 如需自定义扩缩容窗口，可在 `spec` 下增加 `behavior.scaleDown.stabilizationWindowSeconds`（默认 300s）与 `behavior.scaleUp.policies`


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

> ℹ️ **观察点**
>
> - 刚创建时 `TARGETS` 显示 `<unknown>` 属正常现象（等待 `metrics-server` 采样周期）
> - 因为 `requests.cpu` 仅 `1m`，正常空载使用 `1m` 即达 `100% > 80%`，HPA 自动将副本数从 `2 → 3 → 4 → 5 → 7`
> - `kubectl describe deploy podinfo` 中可见 `ScalingReplicaSet` 与 HPA 的 `SuccessfulRescale` 一一对应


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

> 📝 **配置要点**
>
> - `type: Container`：约束容器 CPU `200m–800m`、内存 `500Mi–1Gi`，未写时自动注入 `defaultRequest`（`500m`/`500Mi`）与 `default`（`800m`/`500Mi`）
> - `type: PersistentVolumeClaim`：约束 PVC 容量在 `1Gi–2Gi`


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

> ℹ️ **观察点**
> `lrpod1` 没写任何 `resources`，但被准入控制器自动注入了 `LimitRange` 的默认值。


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

> ℹ️ **观察点**
> 准入控制直接返回 `Forbidden` 并逐条列出违规项。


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

> 📝 **配置要点**
> `spec.hard` 定义命名空间内所有 Pod 累加后的总上限：CPU requests ≤ 1 核、内存 requests ≤ 1Gi、CPU limits ≤ 2 核、内存 limits ≤ 2Gi。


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

> ℹ️ **观察点**
> `Used` 已接近 `Hard`（来自 `lrpod1` + `lrpod2`）。


尝试再创建 `lrpod3`（会触发 `exceeded quota` 报错）：

```bash
kubectl run lrpod3 --image=katacoda/docker-http-server
```

```text
root@node1:~/k8slab/perfmon# kubectl run lrpod3 --image=katacoda/docker-http-server
Error from server (Forbidden): pods "lrpod3" is forbidden: exceeded quota: mem-cpu-demo, requested: limits.cpu=800m,requests.cpu=500m,requests.memory=500Mi, used: limits.cpu=1600m,requests.cpu=900m,requests.memory=1000Mi, limited: limits.cpu=2,requests.cpu=1,requests.memory=1Gi
```

> ℹ️ **观察点**
> `LimitRange` 默认给 `lrpod3` 注入 `500m`/`500Mi` request，加上已有用量 `900m`/`1000Mi` 立即超出配额而被拒绝——两层准入控制叠加生效。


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

> ℹ️ **观察点**
> 配额是实时统计的，删 Pod 立即释放配额，`lrpod3` 成功创建。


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

> ℹ️ **观察点**
> 压测时 `TARGETS` 达 `130%` 迅速扩容；停止压测后 `TARGETS` 归 `0%`，但 `REPLICAS` 维持约 5 分钟后才开始缩容（默认 `stabilizationWindowSeconds: 300`）。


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

> ⚠️ **网络受限提示**
> KEDA 镜像位于 `ghcr.io/kedacore/*`，国内公共渠道拉取受限；本 Lab 为**可选·进阶**，网络受限环境可跳过，或自行配置代理后完成。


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

> 📝 **配置要点**
> `scaleTargetRef` 指定被扩缩的 Deployment；`triggers` 声明外部指标源（如 `redis` 队列长度）。


```bash
# ④ 往队列塞数据，观察扩容
kubectl exec deploy/redis -- redis-cli lpush queue $(seq 1 50 | tr '\n' ' ')
sleep 30
kubectl get hpa | grep consumer
kubectl get pods | grep consumer
```

> ℹ️ **观察点**
> 队列积压 50 条消息后，KEDA 自动驱动 HPA 拉升 `consumer` 副本数；处理完毕后自动缩回。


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

> 📝 **配置要点**
>
> - `resizePolicy[].restartPolicy: NotRequired`：允许 kubelet 直接通过 cgroup v2 在线调整配额，不重启容器进程；设为 `RestartContainer` 则在内存等无法原地缩减的场景下安全重启容器。
> - 调整**只能通过 `resize` 子资源**（`kubectl patch --subresource resize`），直接修改 `spec.containers[].resources` 仍会被拒绝。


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

> ℹ️ **观察点（v1.38.0 实测验证）**
>
> 1. 原地扩容完成后，**`RESTARTS` 仍为 `0`**，且 **`IP` 保持 `10.244.135.7` 未变**（全程未触发 Pod 重建或容器重启）。
> 2. `ALLOC_CPU`、`ACTUAL_CPU` 与 `ACTUAL_MEM` 即时更新为新值（`100m→200m`、`200m→400m`、`128Mi→256Mi`）。
> 3. 若节点剩余资源不足以容纳新的 `requests`，`status.conditions` 中会出现 `PodResizePending`（原因如 `Deferred` 或 `Infeasible`），不会盲目驱逐现有 Pod。


> 🎯 **v1.38 延伸：Pod 级 `resources`（GA，已实测验证）**
> Kubernetes v1.38 同时将 **Pod 级 `spec.resources`** 推进至 GA（教材 §7.3.3）——可在多容器 Pod 顶层直接声明 `spec.resources.{requests,limits}`（v1.38.0 实测支持双容器 Pod 顶层共享 `cpu: 500m, memory: 256Mi` 资源池），无需再为 Sidecar 拍脑袋拆分资源配额。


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

- `metrics-server` → [实验 14](14-observability-optional.md) Prometheus/Grafana 全栈可观测性
- 图形化管理入口（dashboard 安装 + SA/Token 登录）→ [实验 09](09-authentication-and-authorization.md) Lab 6


---

# ConfigMap 和 Secret

> **对应教材**：第 8 章 配置管理 ｜ **版本基线**：Kubernetes v1.38 · ConfigMap / Secret / Downward API ｜ **实验规模**：9 个 Lab（6 必做 / 2 推荐 / 1 可选） ｜ **CKA 考核域**：域 2 工作负载与调度（15%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本手册所有 YAML 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/config` 下进行（`mkdir -p ~/k8slab/config && cd ~/k8slab/config`）

> ℹ️ **参考输出说明**
> 各 Lab 中的终端输出为参考示例（基于本手册约定的 `192.168.0.x` 环境），实际 Pod 名哈希、`AGE`、`uid` 等会因环境不同而不同，请重点关注输出**结构**而非具体数值。


**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 基于文件的 ConfigMap 的创建和使用 | 文件创建与卷挂载 | 必做 |
| Lab 2 键值对 ConfigMap 的创建和使用 | 字面量创建与文件消费 | 必做 |
| Lab 3 使用 env 映射 ConfigMap | `configMapKeyRef` 环境变量注入 | 必做 |
| Lab 4 使用 Secret 保存敏感信息 | base64 编码与 `secretKeyRef` | 必做 |
| Lab 5 用 Secret 封装 ConfigMap | 文件型 Secret 与专用类型 | 必做 |
| Lab 6 ConfigMap 热更新对比（卷 vs env） | 卷热更新 vs `env` 需重启 | 必做 |
| Lab 7 subPath 陷阱与 immutable（推荐） | 热更新丧失与性能优化 | 推荐 |
| Lab 8 imagePullSecrets 私有仓库（可选·进阶） | 私有镜像凭据 | 可选·进阶 |
| Lab 9 使用 Downward API 注入 Pod 自身信息（推荐） | Pod 元数据注入（`fieldRef` / 卷） | 推荐 |

---

## Lab 1 基于文件的 ConfigMap 的创建和使用

> **目标**：用 `kubectl create configmap --from-file` 把 MySQL 配置文件变成 ConfigMap，再以卷方式挂载进 `mysql` Deployment，验证 MySQL 使用的是外部化配置。
> **验证概念**：ConfigMap 把“配置”与“应用”解耦——配置文件内容存进集群，容器启动时以**卷**方式读取；改配置只改 ConfigMap，不用重新构建镜像。

准备命名空间 `blog` 与 `configmaps` 目录：

```bash
kubectl create ns blog --dry-run=client -o yaml | kubectl apply -f -
mkdir -p ~/k8slab/config/configmaps && cd ~/k8slab/config/configmaps
```

创建 MySQL 配置文件 `mysqld.cnf`：

```bash
nano mysqld.cnf
```

```text
[mysqld]
pid-file  = /var/run/mysqld/mysqld.pid
socket    = /var/run/mysqld/mysqld.sock
datadir   = /var/lib/mysql
symbolic-links=0
port    = 3306
```

> 📝 **配置要点**
> `--from-file=./mysqld.cnf` 会把整个文件原样收进 ConfigMap，键名自动取**文件名** `mysqld.cnf`。


创建并查看 ConfigMap：

```bash
kubectl create configmap mysql-cnf --from-file=./mysqld.cnf -n blog
kubectl get configmap -n blog
kubectl describe configmap mysql-cnf -n blog
kubectl get configmap mysql-cnf -n blog -o yaml
```

```text
root@node1:~/k8slab/config# kubectl get configmap -n blog
NAME               DATA   AGE
kube-root-ca.crt   1      77m
mysql-cnf          1      8s

root@node1:~/k8slab/config# kubectl describe configmap mysql-cnf -n blog
Name:         mysql-cnf
Namespace:    blog
Data
====
mysqld.cnf:
----
[mysqld]
pid-file  = /var/run/mysqld/mysqld.pid
socket    = /var/run/mysqld/mysqld.sock
datadir   = /var/lib/mysql
symbolic-links=0
port    = 3306
```

```text
root@node1:~/k8slab/config# kubectl get configmap mysql-cnf -n blog -o yaml
apiVersion: v1
data:
  mysqld.cnf: |
    [mysqld]
    pid-file  = /var/run/mysqld/mysqld.pid
    socket    = /var/run/mysqld/mysqld.sock
    datadir   = /var/lib/mysql
    symbolic-links=0
    port    = 3306
kind: ConfigMap
metadata:
  name: mysql-cnf
  namespace: blog
```

> ℹ️ **观察点**
> `DATA = 1`；`describe` 的 `Data` 区与 `-o yaml` 的 `|` 块标量均原样保留了文件原文。


等价声明式 YAML 写法参考：

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: mysql-cnf
  namespace: blog
data:
  mysqld.cnf: | # 配置值
    [mysqld]
    pid-file  = /var/run/mysqld/mysqld.pid
    socket    = /var/run/mysqld/mysqld.sock
    datadir   = /var/lib/mysql
    symbolic-links=0
    port    = 3306
```

创建 `mysql.deploy.yaml`（ver 1.0，挂载 ConfigMap 卷）：

```bash
nano mysql.deploy.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mysql-deploy
  namespace: blog
  labels:
    app: mysql
spec:
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      volumes:
      - name: mysql-config # 定义 configMap 卷
        configMap:
          name: mysql-cnf
      containers:
      - name: mysql
        image: mysql:5.7
        imagePullPolicy: IfNotPresent
        volumeMounts:
        - name: mysql-config # 挂接 configMap 卷
          mountPath: /etc/mysql/mysql.conf.d
        ports:
        - containerPort: 3306
          name: dbport
        env:
        - name: MYSQL_ROOT_PASSWORD
          value: wordpress
        - name: MYSQL_DATABASE
          value: wordpress
```

> 📝 **配置要点**
>
> - `volumes[].configMap.name: mysql-cnf` 指定数据来源 ConfigMap
> - `volumeMounts.mountPath: /etc/mysql/mysql.conf.d`：ConfigMap 中每个键以文件形式出现在该目录下
> - `MYSQL_ROOT_PASSWORD` 暂用明文，Lab 4 会改由 Secret 注入


部署并进入容器验证配置文件：

```bash
kubectl apply -f mysql.deploy.yaml
kubectl get pods -n blog
kubectl exec -it deploy/mysql-deploy -n blog -- cat /etc/mysql/mysql.conf.d/mysqld.cnf
```

```text
root@node1:~/k8slab/config# kubectl get pods -n blog
NAME                           READY   STATUS    RESTARTS   AGE
mysql-deploy-db4f6d8fc-v7xnc   1/1     Running   0          8s
root@node1:~/k8slab/config# kubectl exec -it mysql-deploy-db4f6d8fc-v7xnc -n blog -- /bin/bash
root@mysql-deploy-db4f6d8fc-v7xnc:/# cat /etc/mysql/mysql.conf.d/mysqld.cnf
[mysqld]
pid-file  = /var/run/mysqld/mysqld.pid
socket    = /var/run/mysqld/mysqld.sock
datadir   = /var/lib/mysql
symbolic-links=0
port    = 3306
```

> ℹ️ **观察点**
> 容器内 `/etc/mysql/mysql.conf.d/mysqld.cnf` 内容与 ConfigMap 完全一致。注意 `kubectl exec` 命令后的容器指令用 `--` 分隔（v1.36–v1.38 规范写法）。


**清理**

本 Lab 创建的 `mysql-cnf` 与 `mysql-deploy` 留供 Lab 4 与 Lab 5 复用，在 Lab 5 结束后统一清理；若你只做 Lab 1，可执行 `kubectl delete -f mysql.deploy.yaml && kubectl delete configmap mysql-cnf -n blog`。

---

## Lab 2 键值对 ConfigMap 的创建和使用

> **目标**：用 `kubectl create configmap --from-literal` 创建键值对 ConfigMap，再以**卷**方式挂载进 `busybox` Pod，验证配置以文件形式呈现。
> **验证概念**：ConfigMap 键值对挂载成卷后，**每个键变成一个文件名**，值就是文件内容。

创建并查看 `test-conf`：

```bash
kubectl create configmap test-conf --from-literal=user=bob --from-literal=password=123456
kubectl describe configmap test-conf
kubectl get configmap test-conf -o yaml
```

```text
root@node1:~/k8slab/config# kubectl describe configmap test-conf
Name:         test-conf
Namespace:    default
Data
====
password:
----
123456
user:
----
bob

root@node1:~/k8slab/config# kubectl get configmap test-conf -o yaml
apiVersion: v1
data:
  password: "123456"
  user: bob
kind: ConfigMap
metadata:
  name: test-conf
  namespace: default
```

> ℹ️ **观察点**
> `describe` 与 `-o yaml` 中 `password` 均**明文显示**——ConfigMap 不加密，敏感信息请用 Secret（Lab 4）。


创建挂载 `test-conf` 卷的 `test-conf.pod.yaml`：

```bash
nano test-conf.pod.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  labels:
    run: test-conf
  name: test-conf
spec:
  volumes:
  - name: config
    configMap:
      name: test-conf
  containers:
  - image: busybox
    name: test-conf
    volumeMounts:
    - name: config
      mountPath: /tmp/volume
    command:
    - "/bin/sh"
    - "-c"
    - "sleep 37000"
  dnsPolicy: ClusterFirst
  restartPolicy: Always
```

> 📝 **配置要点**
> 挂载后 `/tmp/volume` 下会自动生成两个文件：`/tmp/volume/user` 和 `/tmp/volume/password`。


创建 Pod 并验证卷内文件：

```bash
kubectl apply -f test-conf.pod.yaml
kubectl exec -it test-conf -- /bin/sh -c "ls /tmp/volume && cat /tmp/volume/user && echo && cat /tmp/volume/password && echo"
```

```text
/tmp/volume # ls
password  user
/tmp/volume # cat user
bob
/tmp/volume # cat password
123456
```

> ℹ️ **观察点**
> **文件名 = ConfigMap 键名，文件内容 = 键值**。


**清理**

`test-conf` ConfigMap 留供 Lab 3 与 Lab 4 复用，在 Lab 5 结束后统一清理；可先删除测试 Pod：`kubectl delete -f test-conf.pod.yaml`。

---

## Lab 3 使用 env 映射 ConfigMap

> **目标**：把 ConfigMap 的键值对通过 `configMapKeyRef` 注入为容器的**环境变量**（不是文件）。
> **验证概念**：`env` 注入只取单个键，且**不支持热更新**（改 ConfigMap 后需重启 Pod 才生效）。

创建 `test-conf-2.pod.yaml`：

```bash
nano test-conf-2.pod.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  labels:
    run: test-conf-2
  name: test-conf-2
spec:
  containers:
  - image: busybox
    name: test-conf-2
    command:
    - "/bin/sh"
    - "-c"
    - "sleep 37000"
    env:
    - name: USER
      valueFrom:
        configMapKeyRef:
          name: test-conf
          key: user
    - name: PASSWORD
      valueFrom:
        configMapKeyRef:
          name: test-conf
          key: password
  dnsPolicy: ClusterFirst
  restartPolicy: Always
```

> 📝 **配置要点**
>
> - `env[].name` 可自定义环境变量名（不必与 ConfigMap 键名相同）
> - `valueFrom.configMapKeyRef` 按 `name` + `key` 精确引用单个键


应用并验证环境变量：

```bash
kubectl apply -f test-conf-2.pod.yaml
kubectl exec -it test-conf-2 -- /bin/sh -c "env | grep -E '^(USER|PASSWORD)='"
```

```text
USER=bob
PASSWORD=123456
```

> ℹ️ **观察点**
> ConfigMap 的键值成功注入为容器环境变量，但不会在文件系统生成对应文件。


**清理**

```bash
kubectl delete -f test-conf-2.pod.yaml
```

---

## Lab 4 使用 Secret 保存敏感信息

> **目标**：用 Secret 保存 MySQL 密码，对比 ConfigMap 的明文问题，并通过 `secretKeyRef` 注入 `mysql` Deployment。
> **验证概念**：Secret 值以 **base64** 存储（`describe` 不显示内容，只显示字节数）；**base64 只是编码不是加密**——真正安全依赖 RBAC 与 etcd 静态加密。

创建 Secret 并对比 `get` / `describe` / `-o yaml` 输出：

```bash
kubectl create secret generic mysql-pass --from-literal=password=password -n blog
kubectl get secret -n blog
kubectl describe secret mysql-pass -n blog
kubectl get -o yaml secret mysql-pass -n blog
```

```text
root@node1:~/k8slab/config# kubectl get secret -n blog
NAME                  TYPE                                  DATA   AGE
mysql-pass            Opaque                                1      7s

root@node1:~/k8slab/config# kubectl describe secret mysql-pass -n blog
Name:         mysql-pass
Namespace:    blog
Type:         Opaque
Data
====
password:  8 bytes

root@node1:~/k8slab/config# kubectl get -o yaml secret mysql-pass -n blog
apiVersion: v1
data:
  password: cGFzc3dvcmQ=
kind: Secret
metadata:
  name: mysql-pass
  namespace: blog
type: Opaque
```

手动解码验证 base64：

```bash
echo cGFzc3dvcmQ= | base64 -d
```

```text
password
```

> ⚠️ **生产避坑**
> `base64 -d` 一秒就能还原明文。**严禁把 Secret 当作加密保险箱**——生产环境必须配合最小权限 RBAC、etcd 静态加密（KMS v2）或外部密钥管理（External Secrets Operator / CSI Secrets Store Driver）。


创建 `mysql.deploy2.yaml`，改用 `secretKeyRef` 注入密码：

```bash
nano mysql.deploy2.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mysql-deploy
  namespace: blog
  labels:
    app: mysql
spec:
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      volumes:
      - name: mysql-config # 定义 configMap 卷
        configMap:
          name: mysql-cnf
      containers:
      - name: mysql
        image: mysql:5.7
        imagePullPolicy: IfNotPresent
        volumeMounts:
        - name: mysql-config # 挂接 configMap 卷
          mountPath: /etc/mysql/mysql.conf.d
        ports:
        - containerPort: 3306
          name: dbport
        env:
        - name: MYSQL_ROOT_PASSWORD
          valueFrom: # 从 Secret 引用密码
            secretKeyRef:
              name: mysql-pass
              key: password
        - name: MYSQL_DATABASE
          value: wordpress
```

> 📝 **配置要点**
> `MYSQL_ROOT_PASSWORD` 从明文字面量改为 `valueFrom.secretKeyRef`，密码不再出现在 Deployment YAML 明文中。


应用并进入容器验证：

```bash
kubectl apply -f mysql.deploy2.yaml
kubectl get pod -n blog
kubectl exec -it deploy/mysql-deploy -n blog -- env | grep -E 'MYSQL_ROOT|MYSQL_DATABASE'
```

```text
MYSQL_ROOT_PASSWORD=password
MYSQL_DATABASE=wordpress
```

> ℹ️ **观察点**
> K8s 注入/挂载时会自动解码 base64，容器内读到明文 `password`。


**清理**

`mysql-pass` 与 `mysql-deploy` 留供 Lab 5 完成后统一清理。

---

## Lab 5 用 Secret 封装 ConfigMap

> **目标**：用 `--from-file` 把整个配置文件封装成 Secret，再以卷方式挂载进 `busybox` Pod，验证密文在容器内还原为明文文件；并掌握 Secret 的常见专用类型。
> **验证概念**：Secret 不只存密码，也能存整个配置文件；挂载进容器后 K8s 自动解码 base64。

进入存放 `mysqld.cnf` 的目录并创建文件型 Secret：

```bash
cd ~/k8slab/config/configmaps
kubectl create secret generic mysql-conf --from-file=mysqld.cnf
kubectl get secret
kubectl get secret mysql-conf -o yaml
```

```text
root@node1:~/k8slab/config# kubectl get secret mysql-conf -o yaml
apiVersion: v1
data:
  mysqld.cnf: W215c3FsZF0KcGlkLWZpbGUgID0gL3Zhci9ydW4vbXlzcWxkL215c3FsZC5waWQKc29ja2V0ICAgID0gL3Zhci9ydW4vbXlzcWxkL215c3FsZC5zb2NrCmRhdGFkaXIgICA9IC92YXIvbGliL215c3FsCnN5bWJvbGljLWxpbmtzPTAKcG9ydCAgICA9IDMzMDYK
kind: Secret
metadata:
  name: mysql-conf
  namespace: default
type: Opaque
```

手动解码验证内容：

```bash
echo W215c3FsZF0KcGlkLWZpbGUgID0gL3Zhci9ydW4vbXlzcWxkL215c3FsZC5waWQKc29ja2V0ICAgID0gL3Zhci9ydW4vbXlzcWxkL215c3FsZC5zb2NrCmRhdGFkaXIgICA9IC92YXIvbGliL215c3FsCnN5bWJvbGljLWxpbmtzPTAKcG9ydCAgICA9IDMzMDYK | base64 -d
```

创建 `test-secret.pod.yaml` 并验证容器内读取到明文文件：

```bash
nano test-secret.pod.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  labels:
    run: test-secret
  name: test-secret
spec:
  volumes:
  - name: test-secret
    secret:
      secretName: mysql-conf
  containers:
  - image: busybox
    name: test-secret
    volumeMounts:
    - name: test-secret
      mountPath: /tmp/volume
    command:
    - "/bin/sh"
    - "-c"
    - "sleep 37000"
  dnsPolicy: ClusterFirst
  restartPolicy: Always
```

```bash
kubectl apply -f test-secret.pod.yaml
kubectl exec -it test-secret -- cat /tmp/volume/mysqld.cnf
```

```text
[mysqld]
pid-file  = /var/run/mysqld/mysqld.pid
socket    = /var/run/mysqld/mysqld.sock
datadir   = /var/lib/mysql
symbolic-links=0
port    = 3306
```

> ℹ️ **观察点**
> `cat /tmp/volume/mysqld.cnf` 看到的是**明文配置文件**（与 Lab 1 完全一致）——Secret 卷挂载时 K8s 已自动还原 base64。对比链：`-o yaml` 看到 base64 编码 → `base64 -d` 手动还原 → 挂载后容器内自动明文。


**补充：Secret 的常见专用类型**

- **`kubernetes.io/tls`（TLS 证书）**：固定含 `tls.crt` 与 `tls.key` 两个键，供 **Gateway API `listeners[].tls.certificateRefs`** 使用（见 [实验 07](07-network-and-service.md) Lab 5；传统 Ingress 的 `spec.tls.secretName` 对照见实验 07 Lab 8）：

```bash
kubectl create secret tls my-tls --cert=tls.crt --key=tls.key
```

- **`kubernetes.io/dockerconfigjson`（私有镜像仓库凭据）**：供 Pod `spec.imagePullSecrets` 引用（详见 Lab 8）。
- **`kubernetes.io/service-account-token`（SA 令牌）**：v1.24+ 不再为 SA 自动创建持久 Secret，改用 `kubectl create token` 动态签发（见 [实验 09](09-authentication-and-authorization.md) Lab 6 的 dashboard 登录演练）。

**清理**（Lab 1–5 全部资源）

```bash
kubectl delete -f test-secret.pod.yaml --ignore-not-found
kubectl delete -f mysql.deploy2.yaml --ignore-not-found
kubectl delete configmap mysql-cnf -n blog --ignore-not-found
kubectl delete secret mysql-pass -n blog --ignore-not-found
kubectl delete ns blog --ignore-not-found
kubectl delete configmap test-conf --ignore-not-found
kubectl delete secret mysql-conf my-tls --ignore-not-found
```

---

## Lab 6 ConfigMap 热更新对比（卷 vs env）

> **目标**：同一份 ConfigMap 分别用**卷挂载**和 **`env` 注入**消费，修改 ConfigMap 后对比两者的更新行为。
> **验证概念**：教材 §8.2.5——**卷挂载能热更新**（kubelet 通过 `..data` 原子软链接切换），**`env` 注入不能**（进程启动时固定，需重启 Pod）。

```bash
kubectl create configmap app-cfg --from-literal=APP_MODE=dev
nano hot-reload.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: hot-reload
spec:
  containers:
  - name: via-volume
    image: busybox
    command: ["/bin/sh", "-c", "sleep 3600"]
    volumeMounts:
    - name: cfg
      mountPath: /etc/cfg          # 卷方式：整个 ConfigMap 挂载
  - name: via-env
    image: busybox
    command: ["/bin/sh", "-c", "sleep 3600"]
    env:
    - name: APP_MODE               # env 方式：单键注入
      valueFrom:
        configMapKeyRef:
          name: app-cfg
          key: APP_MODE
  volumes:
  - name: cfg
    configMap:
      name: app-cfg
```

```bash
kubectl apply -f hot-reload.yaml
kubectl exec hot-reload -c via-volume -- cat /etc/cfg/APP_MODE   # dev
kubectl exec hot-reload -c via-env -- printenv APP_MODE           # dev

# 修改 ConfigMap 并等待 kubelet 同步周期
kubectl create configmap app-cfg --from-literal=APP_MODE=prod --dry-run=client -o yaml | kubectl apply -f -
sleep 10
kubectl exec hot-reload -c via-volume -- cat /etc/cfg/APP_MODE   # prod（热更新生效！）
kubectl exec hot-reload -c via-env -- printenv APP_MODE           # 仍是 dev（env 不变）
```

```text
root@node1:~/k8slab/config# kubectl exec hot-reload -c via-volume -- cat /etc/cfg/APP_MODE
prod
root@node1:~/k8slab/config# kubectl exec hot-reload -c via-env -- printenv APP_MODE
dev
```

> ℹ️ **观察点**
> `via-volume` 自动更新为 `prod`，而 `via-env` 仍为 `dev`——若使用 `env` 注入配置，更新后必须重启/滚动 Pod。


**清理**

```bash
kubectl delete pod hot-reload
kubectl delete configmap app-cfg
```

---

## Lab 7 subPath 陷阱与 immutable（推荐）

> **目标**：验证 `subPath` 挂载**丧失热更新**（教材 §8.2.6 经典坑），并体验 `immutable` 配置。
> **验证概念**：**`subPath` 单文件挂载锁死旧 inode，不走 `..data` 软链接切换**，导致永远丧失热更新；**`immutable: true`** 的 ConfigMap 禁止修改，可减少 kubelet 轮询压力。

```bash
kubectl create configmap app-cfg --from-literal=APP_MODE=dev
nano subpath-demo.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: subpath-demo
spec:
  containers:
  - name: app
    image: busybox
    command: ["/bin/sh", "-c", "sleep 3600"]
    volumeMounts:
    - name: cfg
      mountPath: /etc/cfg-mode     # 只挂单个文件
      subPath: APP_MODE            # 用 subPath 指定文件
  volumes:
  - name: cfg
    configMap:
      name: app-cfg
```

```bash
kubectl apply -f subpath-demo.yaml
kubectl exec subpath-demo -- cat /etc/cfg-mode          # dev
kubectl create configmap app-cfg --from-literal=APP_MODE=prod --dry-run=client -o yaml | kubectl apply -f -
sleep 10
kubectl exec subpath-demo -- cat /etc/cfg-mode          # 仍是 dev（subPath 不热更新！）
```

```text
root@node1:~/k8slab/config# kubectl exec subpath-demo -- cat /etc/cfg-mode
dev
```

体验 `immutable: true`：

```bash
kubectl create configmap fixed-cfg --from-literal=KEY=val1
kubectl patch configmap fixed-cfg -p '{"immutable": true}'
kubectl create configmap fixed-cfg --from-literal=KEY=val2 --dry-run=client -o yaml | kubectl apply -f -
```

```text
Error from server (Invalid): ... field is immutable
```

> ℹ️ **观察点**
> 需要热更新的配置务必挂载整个目录，避免使用 `subPath`；确定不会变更的大型静态配置设为 `immutable: true` 可提升大规模集群 kubelet 性能。


**清理**

```bash
kubectl delete pod subpath-demo
kubectl delete configmap app-cfg fixed-cfg
```

---

## Lab 8 imagePullSecrets 私有仓库（可选·进阶）

> **目标**：部署一个本地私有镜像仓库，用 `imagePullSecrets` 让 kubelet 拉取私有镜像。
> **验证概念**：私有仓库凭据使用 `kubernetes.io/dockerconfigjson` 类型 Secret，Pod 通过 `imagePullSecrets` 引用；缺少凭据会触发 `ImagePullBackOff`（见 [实验 10](10-troubleshooting.md)）。

```bash
kubectl create ns registry-demo
kubectl create deployment registry --image=registry:2 -n registry-demo
kubectl expose deployment registry --port=5000 -n registry-demo

kubectl -n registry-demo create secret docker-registry regcred \
  --docker-server=registry.registry-demo.svc:5000 \
  --docker-username=test --docker-password=test123

cat > private-pod.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: private-app
  namespace: registry-demo
spec:
  imagePullSecrets:            # 关键：引用凭据 Secret
  - name: regcred
  containers:
  - name: app
    image: registry.registry-demo.svc:5000/busybox:latest
    command: ["/bin/sh", "-c", "sleep 3600"]
EOF
kubectl apply -f private-pod.yaml
kubectl get pod private-app -n registry-demo
```

> 📝 **配置要点**
> `imagePullSecrets` 是命名空间隔离的——每个需要拉取私有镜像的命名空间都要创建自己的 `regcred`（或绑定到 `ServiceAccount` 上自动注入）。


> ℹ️ **观察点**
> 未推送镜像或无凭据时会看到 `ErrImagePull`/`ImagePullBackOff`，这正是 [实验 10](10-troubleshooting.md) Lab 2 排查私有仓库问题的典型场景。


**清理**

```bash
kubectl delete pod private-app -n registry-demo --ignore-not-found
kubectl delete ns registry-demo
```

---

## Lab 9 使用 Downward API 注入 Pod 自身信息（推荐）

> **目标**：使用 Downward API 把 Pod 自身元数据（名称、节点、命名空间、`labels`、`annotations`）注入容器，分别练习 `env`（`fieldRef`）与卷挂载（`downwardAPI` 卷）两种方式。
> **验证概念**：Downward API 让应用无需访问 API Server 即可感知自身身份信息（对比 ConfigMap 注入外部配置）。

创建 `downward-demo.yaml`：

```bash
nano downward-demo.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: downward-demo
  labels:
    app: demo
    env: test
  annotations:
    owner: platform-team
spec:
  containers:
  - name: busybox
    image: busybox
    command: ["/bin/sh", "-c", "sleep 3600"]
    env:
    - name: MY_POD_NAME
      valueFrom:
        fieldRef:
          fieldPath: metadata.name        # Pod 名
    - name: MY_NODE
      valueFrom:
        fieldRef:
          fieldPath: spec.nodeName        # 所在节点
    - name: MY_NAMESPACE
      valueFrom:
        fieldRef:
          fieldPath: metadata.namespace   # 命名空间
    volumeMounts:
    - name: podinfo
      mountPath: /etc/podinfo
  volumes:
  - name: podinfo
    downwardAPI:
      items:
      - path: "labels"
        fieldRef:
          fieldPath: metadata.labels
      - path: "annotations"
        fieldRef:
          fieldPath: metadata.annotations
```

> 📝 **配置要点**
>
> - `env[].valueFrom.fieldRef`：单字段 → 环境变量（适合 Pod 名/节点名/命名空间）
> - `volumes[].downwardAPI`：集合字段 → 文件（如 `labels`/`annotations`；[实验 05](05-performance-and-monitoring.md) Lab 2 的 `podinfo` 正是用了这种写法）


应用并验证环境变量与文件：

```bash
kubectl apply -f downward-demo.yaml
kubectl exec downward-demo -- env | grep MY_
kubectl exec downward-demo -- cat /etc/podinfo/labels
kubectl exec downward-demo -- cat /etc/podinfo/annotations
```

```text
MY_POD_NAME=downward-demo
MY_NODE=node2
MY_NAMESPACE=default
app="demo"
env="test"
owner="platform-team"
```

> ℹ️ **观察点**
> 容器无需任何 RBAC 权限即可读取自身元数据；`labels`/`annotations` 在卷挂载下还会随更新自动同步。


**清理**

```bash
kubectl delete -f downward-demo.yaml
```

---

## 本章小结

本章通过 9 个实验，掌握了 Kubernetes 配置管理的核心对象：ConfigMap、Secret 与 Downward API。

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 基于文件的 ConfigMap 的创建和使用 | `--from-file` 从文件创建；卷挂载进 MySQL | 配置外部化、卷挂载、键名=文件名 | 必做 |
| Lab 2 键值对 ConfigMap 的创建和使用 | `--from-literal` 创建；挂载成文件 | 卷方式消费、文件即配置 | 必做 |
| Lab 3 使用 env 映射 ConfigMap | `configMapKeyRef` 把键值注入环境变量 | `env` 注入、单键引用 | 必做 |
| Lab 4 使用 Secret 保存敏感信息 | Secret 存密码（base64）；`secretKeyRef` 注入 | `Secret`、base64、`describe` 隐藏内容 | 必做 |
| Lab 5 用 Secret 封装 ConfigMap | 文件型 Secret 与专用类型（`tls`/`dockerconfigjson`） | 文件型 Secret、挂载自动还原明文 | 必做 |
| Lab 6 ConfigMap 热更新对比（卷 vs env） | 卷挂载自动更新 vs `env` 需重启 | 热更新机制、`..data` 原子软链 | 必做 |
| Lab 7 subPath 陷阱与 immutable | `subPath` 丧失热更新；`immutable` 禁止修改 | `subPath` 锁死 inode、`immutable: true` | 推荐 |
| Lab 8 imagePullSecrets 私有仓库 | 私有镜像凭据与拉取认证 | `docker-registry` Secret、`imagePullSecrets` | 可选·进阶 |
| Lab 9 使用 Downward API 注入 Pod 自身信息 | Pod 自身元数据注入 | `fieldRef`、`downwardAPI` 卷 | 推荐 |

**核心认知**：

1. **ConfigMap 管普通配置，Secret 管敏感信息**——但 `base64` 只是编码不是加密，真正安全依赖 RBAC 与静态加密（KMS v2）
2. **卷挂载支持热更新，`env` 和 `subPath` 不支持热更新**
3. **Secret 专用类型**：`Opaque`、`kubernetes.io/tls`、`kubernetes.io/dockerconfigjson`、`kubernetes.io/service-account-token`

**与后续章节的衔接**：

- `kubernetes.io/tls` Secret → [实验 07](07-network-and-service.md) Lab 5 Gateway API（Envoy Gateway）TLS 终止
- Secret 访问控制与 SA Token → [实验 09](09-authentication-and-authorization.md) 认证与授权（RBAC）
- `ConfigMap`/`Secret` 缺失与 `imagePullSecrets` 报错排查 → [实验 10](10-troubleshooting.md) 故障排查
- 配置变更监控与采集 → [实验 14](14-observability-optional.md) 可观测性


---

# 实验 07 网络、Gateway API 与服务隔离

> **对应教材**：第 9 章 服务、负载均衡与网络 ｜ **版本基线**：Kubernetes v1.38 · Envoy Gateway v1.10 ｜ **实验规模**：8 个 Lab（6 必做 / 1 推荐 / 1 可选） ｜ **CKA 考核域**：域 3 服务与网络（20%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`，CNI 为 Calico），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`
- **自包含说明**：本实验所有 YAML 已内嵌在各 Lab 中，按步骤创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/svc` 下进行（`mkdir -p ~/k8slab/svc && cd ~/k8slab/svc`）

> ℹ️ **参考输出说明**
> 各 Lab 中的终端输出为参考示例（基于 `192.168.0.x` 内网约定），实际 Pod IP、节点分布与 `AGE` 会因环境不同而异，请重点关注输出**结构与关键字段**。标有“待集群实测回填”的新增步骤（Lab 5 Gateway API）将在 GCP v1.38 3 节点集群实测后同步真实输出。


**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 创建 katacoda Deployment | Pod 独立 IP 直连与后端池准备 | 必做 |
| Lab 2 创建 ClusterIP 服务 | 集群内稳定虚拟 IP 与四层负载均衡 | 必做 |
| Lab 3 创建 NodePort 服务 | 集群外部访问与手动指定节点端口 | 必做 |
| Lab 4 创建 Headless 服务与 DNS 解析 | `clusterIP: None` 与 CoreDNS 多 IP 轮询 | 必做 |
| Lab 5 使用 Gateway API（Envoy Gateway）发布服务 | `GatewayClass`/`Gateway`/`HTTPRoute`、金丝雀分流与 TLS（CKA 必考） | 必做 |
| Lab 6 NetworkPolicy 入站白名单隔离 | 默认全通 → Ingress 白名单防火墙 | 必做 |
| Lab 7 NetworkPolicy Egress 出站隔离（推荐） | 出站白名单 + 放行 CoreDNS（53/UDP） | 推荐 |
| Lab 8 传统 Ingress 规则与迁移对照（可选·进阶） | 兼容老集群维护与 `ingress-nginx` 退役迁移对照 | 可选·进阶 |

---

## Lab 1 创建 katacoda Deployment

> **目标**：创建一个 3 副本 Deployment（`katacoda`），并直接通过 Pod IP 访问各副本。
> **验证概念**：每个 Pod 拥有集群内唯一 IP（`10.244.x.x`）；Pod IP 临时且无负载均衡，为后续 Service 实验提供后端池。

生成并编写 `katacoda.yaml`：

```bash
kubectl create deployment katacoda --image=katacoda/docker-http-server --dry-run=client -o yaml > katacoda.yaml
```

将 `replicas` 修改为 `3`（完整参考如下）：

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
  template:
    metadata:
      labels:
        app: katacoda
    spec:
      containers:
      - image: katacoda/docker-http-server
        name: docker-http-server
```

> 📝 **配置要点**
> `selector.matchLabels` 与 `template.metadata.labels` 均为 `app: katacoda`（必须完全匹配）。`katacoda/docker-http-server` 会在 HTTP 响应中打印当前处理请求的 Pod 主机名，非常适合直观验证后续负载均衡与金丝雀分流。


应用清单并查看 Pod IP 与调度节点：

```bash
kubectl apply -f katacoda.yaml
kubectl get pods -o wide
```

```text
NAME                        READY   STATUS    RESTARTS   AGE   IP              NODE    NOMINATED NODE   READINESS GATES
katacoda-56dbd65b59-csltf   1/1     Running   0          19s   10.244.104.17   node2   <none>           <none>
katacoda-56dbd65b59-fkwbx   1/1     Running   0          19s   10.244.135.52   node3   <none>           <none>
katacoda-56dbd65b59-l5zj7   1/1     Running   0          19s   10.244.104.18   node2   <none>           <none>
```

分别直连三个 Pod IP 验证访问：

```bash
curl http://10.244.135.52
curl http://10.244.104.17
curl http://10.244.104.18
```

```text
<h1>This request was processed by host: katacoda-56dbd65b59-fkwbx</h1>
<h1>This request was processed by host: katacoda-56dbd65b59-csltf</h1>
<h1>This request was processed by host: katacoda-56dbd65b59-l5zj7</h1>
```

> ℹ️ **观察点**
> 3 个 Pod 分布在 `node2`/`node3`，各有独立 IP 且可直接访问；但 Pod 重建后 IP 会立刻改变，客户端无法硬编码 Pod IP——这正是 Lab 2 引入 Service 的原因。（本 Lab 的 Deployment 留供 Lab 2–5 复用，在 Lab 5 结束后统一清理。）


---

## Lab 2 创建 ClusterIP 服务

> **目标**：创建默认 `ClusterIP` 类型的 Service，通过固定虚拟 IP 实现集群内负载均衡。
> **验证概念**：Service 通过 `selector` 动态维护 `EndpointSlice`，由节点内核规则完成 DNAT 负载均衡。

创建 `katasvc.yaml`：

```yaml
apiVersion: v1
kind: Service
metadata:
  labels:
    app: katacoda
  name: katacoda
spec:
  ports:
  - name: http
    port: 80
    protocol: TCP
    targetPort: 80
  selector:
    app: katacoda
  type: ClusterIP
```

> 📝 **配置要点**
>
> - `spec.selector: { app: katacoda }`：匹配 Lab 1 的 3 个后端 Pod
> - `port: 80` 为 Service 暴露端口，`targetPort: 80` 为后端容器监听端口
> - `type: ClusterIP`：默认类型，分配集群内固定虚拟 IP，外部不可直连


应用并查看 Service 及后端 EndpointSlice：

```bash
kubectl apply -f katasvc.yaml
kubectl get svc
kubectl get endpointslice -l kubernetes.io/service-name=katacoda
```

```text
NAME         TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)   AGE
katacoda     ClusterIP   10.97.66.233   <none>        80/TCP    8s
kubernetes   ClusterIP   10.96.0.1      <none>        443/TCP   242d
```

连续请求同一个 `CLUSTER-IP` 多次观察负载均衡效果：

```bash
for i in 1 2 3 4 5; do curl -s http://10.97.66.233; done
```

```text
<h1>This request was processed by host: katacoda-56dbd65b59-fkwbx</h1>
<h1>This request was processed by host: katacoda-56dbd65b59-csltf</h1>
<h1>This request was processed by host: katacoda-56dbd65b59-l5zj7</h1>
```

> ℹ️ **观察点**
> 同一个虚拟 IP `10.97.66.233` 多次访问返回了不同后端 Pod 主机名，证明节点内核规则已自动完成四层负载均衡；同时注意 Service 网段（`10.96.0.0/12`）与 Pod 网段（`10.244.0.0/16`）完全隔离。


---

## Lab 3 创建 NodePort 服务

> **目标**：创建 `NodePort` Service 将服务暴露到集群外部，并练习手动固定节点端口为 `30080`。
> **验证概念**：NodePort 在每个节点开放 `30000–32767` 范围内的统一端口，流量经节点内核转发至后端 Pod。

创建 `katasvc2.yaml` 并应用：

```yaml
apiVersion: v1
kind: Service
metadata:
  labels:
    app: katacoda
  name: katacoda2
spec:
  ports:
  - name: http
    port: 80
    protocol: TCP
    targetPort: 80
  selector:
    app: katacoda
  type: NodePort
```

```bash
kubectl apply -f katasvc2.yaml
kubectl get svc katacoda2
```

```text
NAME        TYPE       CLUSTER-IP       EXTERNAL-IP   PORT(S)        AGE
katacoda2   NodePort   10.106.215.152   <none>        80:31215/TCP   9s
```

通过节点名与自动分配的 NodePort 访问：

```bash
for i in 1 2 3; do curl -s http://node1:31215; done
```

将节点端口固定修改为 `30080` 并验证：

```bash
kubectl patch svc katacoda2 --type='json' -p='[{"op":"replace","path":"/spec/ports/0/nodePort","value":30080}]'
kubectl get svc katacoda2
curl -s http://node1:30080
```

```text
NAME        TYPE       CLUSTER-IP       EXTERNAL-IP   PORT(S)        AGE
katacoda2   NodePort   10.106.215.152   <none>        80:30080/TCP   5m50s
```

> ℹ️ **观察点**
> `PORT(S)` 从 `80:31215/TCP` 变为 `80:30080/TCP`。集群内任意节点（即使 `node1` 控制面上并未运行业务 Pod）监听 `30080` 端口后都会自动转发到后端健康 Pod；云主机公网访问时需在安全组放行 `30080/TCP`。


---

## Lab 4 创建 Headless 服务与 CoreDNS 解析

> **目标**：创建 `clusterIP: None` 的 Headless Service，在容器内用 `nslookup` 观察 DNS 直接返回全部后端 Pod IP。
> **验证概念**：Headless Service 无虚拟 IP，CoreDNS 返回后端全部 A 记录并轮询排序，是 StatefulSet 稳定 DNS 的核心基础。

创建 `katasvc3.yaml` 并应用：

```yaml
apiVersion: v1
kind: Service
metadata:
  labels:
    app: katacoda
  name: katacoda3
spec:
  clusterIP: None
  ports:
  - name: http
    port: 80
    protocol: TCP
    targetPort: 80
  selector:
    app: katacoda
```

```bash
kubectl apply -f katasvc3.yaml
kubectl get svc katacoda3
```

```text
NAME        TYPE        CLUSTER-IP   EXTERNAL-IP   PORT(S)   AGE
katacoda3   ClusterIP   None         <none>        80/TCP    15s
```

启动临时 `busybox` 容器进行 DNS 解析对比：

```bash
kubectl run test-dns --image=busybox:1.28 -- sleep 3600
kubectl exec -it test-dns -- nslookup katacoda3.default.svc.cluster.local
kubectl exec -it test-dns -- nslookup katacoda.default.svc.cluster.local
```

```text
Server:    10.96.0.10
Address 1: 10.96.0.10 kube-dns.kube-system.svc.cluster.local

Name:      katacoda3.default.svc.cluster.local
Address 1: 10.244.104.18 10-244-104-18.katacoda3.default.svc.cluster.local
Address 2: 10.244.104.17 10-244-104-17.katacoda3.default.svc.cluster.local
Address 3: 10.244.135.52 10-244-135-52.katacoda3.default.svc.cluster.local
```

> ℹ️ **观察点**
> 对比清晰可见：普通 Service（`katacoda`）只解析出 **1 个 ClusterIP**，而 Headless Service（`katacoda3`）直接返回 **全部 3 个 Pod IP**，且每次查询顺序轮换（DNS 轮询）。


---

## Lab 5 使用 Gateway API（Envoy Gateway）发布服务

> **目标**：部署 CNCF **Envoy Gateway v1.10**，创建 `GatewayClass`、`Gateway` 与 `HTTPRoute`，实现基于域名/路径的七层路由、原生 80%/20% 金丝雀分流与 HTTPS TLS 终止。
> **验证概念**：教材 §9.4——Gateway API 三层角色分离模型、无注解标准流量治理与状态条件排障（新版 CKA 必考 3–5 题）。

> ⚠️ **版本演进与集群实测提示**
> 社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月归档退役（EOL）**，本课程全面升级为 **Gateway API + Envoy Gateway** 主线。本 Lab 命令遵循 Envoy Gateway v1.10 官方规范，标有“待集群实测回填”的终端输出将在 GCP 3 节点 v1.38 集群验证后补全真实实测回显。


**① 部署 Envoy Gateway（自动安装 Gateway API v1 CRD 与控制器）**：

```bash
# 使用 Helm v4（或 v3）安装 Envoy Gateway（自带 Gateway API 标准 CRD）
helm install eg oci://docker.io/envoyproxy/gateway-helm \
  --version v1.10.0 \
  -n envoy-gateway-system --create-namespace

# 等待控制器就绪
kubectl wait --timeout=3m -n envoy-gateway-system deployment/envoy-gateway --for=condition=Available
kubectl get pods -n envoy-gateway-system
```

**② 准备第二个后端版本（`katacoda-v2`，用于演示原生金丝雀分流）**：

```bash
kubectl create deployment katacoda-v2 --image=nginx:1.27 --replicas=1
kubectl expose deployment katacoda-v2 --port=80 --target-port=80
```

**③ 生成自签名 TLS 证书并存入 Secret（供 Gateway HTTPS 监听器使用）**：

```bash
openssl req -x509 -newkey rsa:2048 -nodes -keyout tls.key -out tls.crt -days 365 \
  -subj "/CN=hello.example.com"
kubectl create secret tls hello-tls --cert=tls.crt --key=tls.key -n default
```

**④ 创建 `GatewayClass`、`Gateway` 与 `HTTPRoute`（`gateway-demo.yaml`）**：

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata:
  name: eg
spec:
  controllerName: gateway.envoyproxy.io/gatewayclass-controller
---
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: demo-gateway
  namespace: default
spec:
  gatewayClassName: eg
  listeners:
  - name: http
    protocol: HTTP
    port: 80
  - name: https
    protocol: HTTPS
    port: 443
    hostname: "hello.example.com"
    tls:
      mode: Terminate
      certificateRefs:
      - kind: Secret
        name: hello-tls
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: katacoda-route
  namespace: default
spec:
  parentRefs:
  - name: demo-gateway
  hostnames:
  - "hello.example.com"
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /v2
    filters:
    - type: URLRewrite      # 将 /v2 前缀重写为 /，避免默认 nginx 镜像因无 /v2 目录返回 404
      urlRewrite:
        path:
          type: ReplacePrefixMatch
          replacePrefixMatch: /
    backendRefs:
    - name: katacoda-v2
      port: 80
  - matches:
    - path:
        type: PathPrefix
        value: /
    backendRefs:
    - name: katacoda
      port: 80
      weight: 80          # 80% 流量给 v1（katacoda）
    - name: katacoda-v2
      port: 80
      weight: 20          # 20% 金丝雀流量给 v2（nginx）
```

> 📝 **配置要点（CKA 必背骨架）**
>
> - `GatewayClass` 指向 Envoy Gateway 控制器；`Gateway` 声明 `http`（80）与 `https`（443 + `hello-tls` Secret 终止 TLS）两个监听器
> - `HTTPRoute` 通过 `parentRefs` 挂载到 `demo-gateway`：`/v2` 通过原生 `URLRewrite` 过滤器把前缀重写为 `/` 后转发至 `katacoda-v2`（无需再记 `nginx.ingress.kubernetes.io/rewrite-target` 私有注解），`/` 按 `weight: 80 / 20` 原生权重切分流量


**⑤ 应用清单并检查 `Accepted` / `Programmed` / `ResolvedRefs` 状态**：

```bash
kubectl apply -f gateway-demo.yaml
kubectl get gatewayclass,gateway,httproute
kubectl describe gateway demo-gateway | grep -A 18 "Status:"
kubectl describe httproute katacoda-route | grep -A 16 "Status:"
```

```text
NAME                                        CONTROLLER                                      ACCEPTED   AGE
gatewayclass.gateway.networking.k8s.io/eg   gateway.envoyproxy.io/gatewayclass-controller   True       20s

NAME                                             CLASS   ADDRESS   PROGRAMMED   AGE
gateway.gateway.networking.k8s.io/demo-gateway   eg                False        20s

NAME                                                 HOSTNAMES               AGE
httproute.gateway.networking.k8s.io/katacoda-route   ["hello.example.com"]   20s
```

**⑥ 验证 HTTP 路由、权重分流与 HTTPS 访问**：

```bash
# 获取 Envoy Gateway 自动创建的代理 Service（自建裸机环境可通过 ClusterIP 或 NodePort 访问）
GATEWAY_SVC=$(kubectl get svc -n envoy-gateway-system -l gateway.envoyproxy.io/owning-gateway-name=demo-gateway -o jsonpath='{.items[0].spec.clusterIP}')
echo "Gateway Proxy IP: ${GATEWAY_SVC}"

# ① 连续请求根路径 10 次，观察约 80% 返回 katacoda、20% 返回 nginx（金丝雀生效）
for i in $(seq 1 10); do
  curl -s -H "Host: hello.example.com" "http://${GATEWAY_SVC}/" | grep -oE "(katacoda-[a-z0-9-]+|Welcome to nginx!)"
done

# ② 访问 /v2 路径（经 URLRewrite 重写为 /），100% 命中 katacoda-v2
curl -s -H "Host: hello.example.com" "http://${GATEWAY_SVC}/v2" | grep -o "Welcome to nginx!"

# ③ 验证 HTTPS TLS 终止
curl -sk --resolve "hello.example.com:443:${GATEWAY_SVC}" "https://hello.example.com/v2" | grep -o "Welcome to nginx!"
```

```text
Gateway Proxy IP: 10.105.251.13
--- ① Canary 10 次请求 / ---
katacoda-d67fb9cc-2bprx
katacoda-d67fb9cc-fdjf2
katacoda-d67fb9cc-jhh4s
katacoda-d67fb9cc-jhh4s
katacoda-d67fb9cc-2bprx
Welcome to nginx!
Welcome to nginx!
katacoda-d67fb9cc-jhh4s
katacoda-d67fb9cc-jhh4s
katacoda-d67fb9cc-jhh4s
--- ② /v2 路径（含 URLRewrite） ---
Welcome to nginx!
--- ③ HTTPS 443 TLS 终止 ---
Welcome to nginx!
```

> ℹ️ **观察点（v1.38.0 + Envoy Gateway v1.10.0 实测验证）**
>
> 1. **裸机/自建集群重要现象**：无云厂商 LoadBalancer 控制器时，Envoy 代理 Service 的 `EXTERNAL-IP` 为 `<pending>`（但已分配 `ClusterIP` 与 `NodePort`），因此 `kubectl get gateway` 顶层 `PROGRAMMED` 列会显示 `False`（原因 `AddressNotAssigned`），属于正常现象；通过 `kubectl describe gateway demo-gateway` 可看到顶层 `Accepted=True` 且 `http`/`https` 两个 Listener 均为 `Programmed=True`、`Accepted=True`、`ResolvedRefs=True`，`httproute` 亦为 `Accepted=True`、`ResolvedRefs=True`，流量完全正常转发。
> 2. 10 次 `/` 请求实测 8 次命中 `katacoda-*`、2 次命中 `Welcome to nginx!`（80/20 金丝雀分流精确生效）；`/v2` 经 `URLRewrite` 后稳定返回 `Welcome to nginx!`；HTTPS 443 端口由 Gateway 完成 TLS 终止后转发至后端 HTTP 80。


**清理（Lab 1–5 全部业务资源；保留集群级 `GatewayClass eg` 供实验 11 复用）**

```bash
kubectl delete gateway demo-gateway
kubectl delete httproute katacoda-route
kubectl delete secret hello-tls
kubectl delete deployment katacoda-v2
kubectl delete svc katacoda-v2
kubectl delete -f katasvc3.yaml
kubectl delete -f katasvc2.yaml
kubectl delete -f katasvc.yaml
kubectl delete -f katacoda.yaml
kubectl delete pod test-dns
```

---

## Lab 6 NetworkPolicy 入站白名单隔离

> **目标**：用 NetworkPolicy 实现入站微隔离——只允许携带 `role=allowed` 标签的 Pod 访问 `web` 的 80 端口，验证未放行来源被静默丢弃（CKA 必考）。
> **验证概念**：默认全通 → 被策略选中后转为白名单制；依赖 Calico 等支持 NetworkPolicy 的 CNI。

创建三个测试 Pod（`netpolicy-pods.yaml`）：

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: web
  labels:
    app: web
spec:
  containers:
  - name: nginx
    image: nginx:1.27
---
apiVersion: v1
kind: Pod
metadata:
  name: client-allowed
  labels:
    role: allowed
spec:
  containers:
  - name: busybox
    image: busybox:1.36
    command: ["/bin/sh", "-c", "sleep 3600"]
---
apiVersion: v1
kind: Pod
metadata:
  name: client-blocked
  labels:
    role: blocked
spec:
  containers:
  - name: busybox
    image: busybox:1.36
    command: ["/bin/sh", "-c", "sleep 3600"]
```

应用并验证基线（无策略时两者均能访问 `web`）：

```bash
kubectl apply -f netpolicy-pods.yaml
WEB_IP=$(kubectl get pod web -o jsonpath='{.status.podIP}')
kubectl exec client-allowed -- wget -q -O- -T 3 "http://${WEB_IP}" | head -4
kubectl exec client-blocked -- wget -q -O- -T 3 "http://${WEB_IP}" | head -4
```

创建入站白名单策略 `web-netpolicy.yaml`：

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: web-policy
spec:
  podSelector:                # 策略作用对象：带 app=web 标签的 Pod
    matchLabels:
      app: web
  policyTypes:                # 仅限制入站（Ingress）；出站暂不受限
  - Ingress
  ingress:
  - from:
    - podSelector:            # 仅放行带 role=allowed 标签的同命名空间 Pod
        matchLabels:
          role: allowed
    ports:
    - protocol: TCP
      port: 80
```

> 📝 **配置要点（已修复历史字段拼写错误）**
>
> - `podSelector` 决定“防火墙套在谁身上”（此处为 `app: web`）
> - `policyTypes: [Ingress]` 声明生效方向；未在 `ingress.from` 中列出的所有来源均会被 CNI 静默丢弃


应用策略并对比两个客户端的访问结果：

```bash
kubectl apply -f web-netpolicy.yaml
kubectl exec client-allowed -- wget -q -O- -T 3 "http://${WEB_IP}" | grep -o "Welcome to nginx!"
kubectl exec client-blocked -- wget -q -O- -T 3 "http://${WEB_IP}"
```

```text
Welcome to nginx!
wget: download timed out
```

> ℹ️ **观察点**
> 同一目标 `web`，`client-allowed` 毫秒级返回 `Welcome to nginx!`，而 `client-blocked` 触发 **`timed out`**（不是 `Connection refused`，数据包被 Calico 防火墙规则静默丢弃）。


**清理**

```bash
kubectl delete -f web-netpolicy.yaml
kubectl delete -f netpolicy-pods.yaml
```

---

## Lab 7 NetworkPolicy Egress 出站隔离（推荐）

> **目标**：给客户端 Pod 配置 Egress（出站）白名单，验证只允许访问目标 Service 并亲手验证放行 CoreDNS（53/UDP+TCP）的必要性。
> **验证概念**：教材 §9.5.3 真实生产踩坑点——一旦开启 `policyTypes: [Egress]`，必须显式放行 `kube-system` 的 CoreDNS，否则所有域名解析全断。

创建两个后端服务与测试客户端：

```bash
kubectl create deployment echo-svc --image=nginx:1.27
kubectl expose deployment echo-svc --port=80
kubectl create deployment other-svc --image=nginx:1.27
kubectl expose deployment other-svc --port=80
kubectl run client --image=busybox:1.36 --command -- sleep 3600

# 基线验证：无策略时能通
kubectl exec client -- wget -q -O- -T 3 http://echo-svc | grep -o "Welcome to nginx!"
```

应用 Egress 白名单策略（只允许访问 `echo-svc` + 放行 CoreDNS）：

```bash
cat > egress-policy.yaml <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: client-egress
spec:
  podSelector:
    matchLabels:
      run: client
  policyTypes:
  - Egress
  egress:
  - to:
    - podSelector:
        matchLabels:
          app: echo-svc
    ports:
    - protocol: TCP
      port: 80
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
EOF
kubectl apply -f egress-policy.yaml
```

验证白名单与 DNS 放行效果：

```bash
kubectl exec client -- wget -q -O- -T 3 http://echo-svc | grep -o "Welcome to nginx!"   # 放行
kubectl exec client -- wget -q -O- -T 3 http://other-svc                                # 超时拦截
kubectl exec client -- nslookup kubernetes.default.svc                                  # DNS 正常
```

> ℹ️ **观察点**
> `echo-svc` 正常访问、`other-svc` 超时被拒，且 `nslookup` 解析正常。注意第二条 `to` 中 `namespaceSelector` 与 `podSelector` 位于同一个 `-` 下（**AND 关系**），精准只放行 `kube-system` 里的 `kube-dns` 53 端口，避免放宽整个 `kube-system` 命名空间。


**清理**

```bash
kubectl delete -f egress-policy.yaml
kubectl delete pod client
kubectl delete deployment echo-svc other-svc
kubectl delete svc echo-svc other-svc
```

---

## Lab 8 传统 Ingress 规则与迁移对照（可选·进阶）

> **目标**：了解企业存量集群仍在运行的 `networking.k8s.io/v1` Ingress 对象写法，掌握将其翻译为 Gateway API `HTTPRoute` 的迁移对照思路。
> **验证概念**：教材 §9.4.5——Ingress 对象与控制器解耦、`spec.ingressClassName` 写法以及与 Gateway API 的字段对应关系。

> 🚨 **安全与退役警示（2026-03）**
> 社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日正式归档退役（EOL）**，不再发布任何 CVE 安全补丁。**生产环境严禁新部署社区 `ingress-nginx`**；本 Lab 仅用于学习维护老集群与对照迁移至 Lab 5 的 Gateway API。


标准 `networking.k8s.io/v1` Ingress 清单示例（对比 Lab 5 的 `HTTPRoute`）：

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: katacoda-ingress
spec:
  ingressClassName: nginx          # 对应 Gateway API 的 GatewayClass / Gateway
  tls:
  - hosts:
    - hello.example.com
    secretName: hello-tls          # 对应 Gateway listeners[].tls.certificateRefs
  rules:
  - host: hello.example.com        # 对应 HTTPRoute spec.hostnames
    http:
      paths:
      - path: /                    # 对应 HTTPRoute rules[].matches[].path
        pathType: Prefix
        backend:
          service:
            name: katacoda         # 对应 HTTPRoute rules[].backendRefs
            port:
              number: 80
```

> **迁移提效工具**：在存量集群执行 `ingress2gateway print --providers=ingress-nginx` 可将现有 Ingress 与常见注解自动转换为标准 `Gateway` + `HTTPRoute` YAML 草案，大幅降低迁移人工成本。（本 Lab 为对照阅读与按需演练，无集群残留资源。）

---

## 本章小结

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 创建 katacoda Deployment | Pod 独立 IP 与后端池 | Pod IP（`10.244.x.x`） | 必做 |
| Lab 2 创建 ClusterIP 服务 | 稳定虚拟 IP 与内核转发均衡 | `ClusterIP`、`EndpointSlice`、`selector` | 必做 |
| Lab 3 创建 NodePort 服务 | 集群外部节点端口暴露 | `NodePort`（30000–32767） | 必做 |
| Lab 4 创建 Headless 服务与 DNS | 无虚拟 IP、DNS 返回全量 Pod IP | `clusterIP: None`、CoreDNS 轮询 | 必做 |
| Lab 5 使用 Gateway API 发布服务 | 角色分离路由、金丝雀权重与 TLS | `GatewayClass`、`Gateway`、`HTTPRoute`、Envoy Gateway | 必做 |
| Lab 6 NetworkPolicy 入站隔离 | 默认全通 → 白名单防火墙 | `podSelector`、`policyTypes: [Ingress]` | 必做 |
| Lab 7 NetworkPolicy Egress | 出站隔离与精准放行 DNS | `Egress`、AND 语义、53/UDP+TCP | 推荐 |
| Lab 8 传统 Ingress 与迁移对照 | 存量 Ingress 结构与迁移映射 | `ingressClassName`、`ingress2gateway` | 可选·进阶 |

**与后续实验的衔接**：

- [实验 08 存储](08-storage.md)：网络打通后解决有状态应用数据持久化
- [实验 09 认证与授权](09-authentication-and-authorization.md)：RBAC 身份权限与本章 NetworkPolicy 构成纵深安全防线
- [实验 10 故障排查](10-troubleshooting.md)：围绕 EndpointSlice、CoreDNS 与网关路由做综合排障实战
- [实验 11 WordPress 综合演练](11-wordpress-app.md)：综合串联 Gateway API / Service / Secret / PVC 发布完整应用


---

# 实验 08 存储：Volume、PV/PVC 与 StorageClass

> **对应教材**：第 10 章 存储：PV、PVC 与 StorageClass ｜ **版本基线**：Kubernetes v1.38 ｜ **实验规模**：7 个 Lab（4 必做 / 3 推荐） ｜ **CKA 考核域**：域 2 存储（10%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（node1=master，node2/node3=worker，均 Ready），当前 kubectl 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本手册所有 yaml 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `/root/k8slab/storage` 下进行（如不存在先 `mkdir -p`）

> ℹ️ **参考输出说明**
> 各 Lab 中的终端输出为参考示例（基于本手册约定的 192.168.0.x 环境），实际 Pod IP、节点分布、AGE 等会因环境不同而不同，关注输出**结构**而非具体数值。


```text
root@node1:~/k8slab/storage# pwd
/root/k8slab/storage
```

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 卷基础（hostPath/emptyDir） | 挂载方式与持久性差异 | 必做 |
| Lab 2 hostpath 实现方式 | 应用级持久化 | 必做 |
| Lab 3 使用 PVC 和 PV | 静态绑定 | 必做 |
| Lab 4 使用存储类动态交付 | 声明即用 | 必做 |
| Lab 5 PVC 在线扩容（推荐） | 在线扩大不重建 | 推荐 |
| Lab 6 PV 回收策略对比（推荐） | Retain vs Delete | 推荐 |
| Lab 7 NFS 共享存储（RWX）（推荐） | 多副本共享存储 | 推荐 |

## Lab 1 卷基础：Pod 级 volume（hostPath 与 emptyDir）

> **目标**：用单 Pod 演示 hostPath 和 emptyDir 两种卷，观察数据持久化与生命周期。
> **验证概念**：hostPath 把宿主机目录挂给 Pod（数据持久化，但**不跨节点**——Pod 漂移后数据丢失）；emptyDir 是 Pod 生命周期内的临时目录（Pod 删除即清空）。

使用示例文件创建yaml文件

```bash
nano nginx-volume-hostpath.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-volume-hostpath
  namespace: default
spec:
  volumes: # 定义卷（spec 级）
  - name: web-root
    hostPath:
      path: /data
  containers:
  - name: nginx
    image: nginx
    volumeMounts: # 挂接卷
    - name: web-root
      mountPath: /data
    command:
    - sleep
    args:
    - "3600"
```

> 📝 **配置要点（卷的两种声明）**
> - `spec.volumes`：**定义卷**（spec 级）——`hostPath` 类型，把宿主机 `/data` 目录映射为卷
> - `spec.containers[].volumeMounts`：**挂接卷**——把上面定义的卷挂到容器内 `/data`（容器内路径）
> - 关键：**容器内 `/data` 实际就是宿主机 node 的 `/data`**（hostPath 是“直通宿主机目录”）
> - `command/args`：`sleep 3600` 让容器保持存活，方便进去验证


创建pod

```bash
kubectl apply -f nginx-volume-hostpath.yaml
```

进入pod中的容器

```bash
kubectl exec -it nginx-volume-hostpath -- /bin/bash
```

查看路径

```bash
df -hT
```

尝试创建文件

```bash
cd /data/
touch aaa
touch bbb
echo "abraham is here" > ccc
ls
```

```text
root@node1:~/k8slab/pod# kubectl exec -it nginx-volume-hostpath -- /bin/bash
root@nginx-volume-hostpath:/# df -hT
Filesystem     Type     Size  Used Avail Use% Mounted on
overlay        overlay  125G  6.6G  113G   6% /
tmpfs          tmpfs     64M     0   64M   0% /dev
tmpfs          tmpfs    3.9G     0  3.9G   0% /sys/fs/cgroup
/dev/sda1      ext4     125G  6.6G  113G   6% /data
shm            tmpfs     64M     0   64M   0% /dev/shm
tmpfs          tmpfs    7.7G   12K  7.7G   1% /run/secrets/kubernetes.io/serviceaccount
tmpfs          tmpfs    3.9G     0  3.9G   0% /proc/acpi
tmpfs          tmpfs    3.9G     0  3.9G   0% /proc/scsi
tmpfs          tmpfs    3.9G     0  3.9G   0% /sys/firmware
root@nginx-volume-hostpath:/# cd /data/
touch aaa
touch bbb
echo "abraham is here" > ccc
ls
aaa  bbb  ccc
root@nginx-volume-hostpath:/data#
```

> ℹ️ **观察点（df + 写文件）**
> - `df -hT` 里 `/data` 挂载的是 `/dev/sda1 ext4`（**宿主机磁盘**，不是容器 overlay）——证明 hostPath 把宿主机目录映射进来了
> - 在容器内 `/data` 写了 `aaa bbb ccc` 三个文件——**这些文件实际写到了宿主机 node2 的 /data**（下一步到 node2 验证）


退出容器上下文

```bash
exit
```

查看pod,关注pod所在的节点

```bash
kubectl get pod -o wide
```

此例中,该 pod 被调度到 node2 上

```text
root@node1:~/k8slab/pod# kubectl get pod -o wide
NAME                    READY   STATUS    RESTARTS   AGE    IP             NODE    NOMINATED NODE   READINESS GATES
nginx                   1/1     Running   0          153m   10.244.135.3   node3   <none>           <none>
nginx-volume-hostpath   1/1     Running   0          4m9s   10.244.104.9   node2   <none>           <none>
```

> ℹ️ **观察点**
> `nginx-volume-hostpath` 被调度到 **node2**（NODE 列）——hostPath 卷挂的是 node2 的 `/data`。**记下这个节点**：下面在 node2 上能看到写入的数据（也预示着局限——数据绑定在这台机器）。


在上述节点上下文中执行以下操作查看文件

```bash
cd /data/
ls
cat ccc
```

```text
root@node2:~# cd /data/
root@node2:/data# ls
aaa  bbb  ccc
root@node2:/data# cat ccc
abraham is here
root@node2:/data#
```

> ℹ️ **观察点**
> **在宿主机 node2 上直接看到了容器写入的 `aaa bbb ccc`**（cat ccc 返回容器里写入的内容）——验证了 hostPath 的本质：**容器内 /data 和宿主机 /data 是同一个目录**。数据确实持久化到了宿主机。


排空pod所在节点

```bash
kubectl drain node2 --ignore-daemonsets --force
```

```text
root@node1:~/k8slab/pod# kubectl drain node2 --ignore-daemonsets --force
node/node2 cordoned
WARNING: deleting Pods not managed by ReplicationController, ReplicaSet, Job, DaemonSet or StatefulSet: default/nginx-volume-hostpath; ignoring DaemonSet-managed Pods: kube-system/calico-node-57snh, kube-system/kube-proxy-qkfvc
evicting pod default/nginx-volume-hostpath
pod/nginx-volume-hostpath evicted
node/node2 drained
```

查看node

```bash
kubectl get node
```

```text
root@node1:~/k8slab/pod# kubectl get node
NAME    STATUS                     ROLES                  AGE    VERSION
node1   Ready                      control-plane,master   242d   v1.36.2
node2   Ready,SchedulingDisabled   <none>                 242d   v1.36.2
node3   Ready                      <none>                 242d   v1.36.2
```

> ℹ️ **观察点**
> drain 后 node2 的 STATUS 变为 `Ready,SchedulingDisabled`（排空）——节点不再接收新 Pod，原有的 Pod 被逐出。这是测试“hostPath 数据是否跟着 Pod 走”的手段。


重新创建 pod

```bash
kubectl apply -f nginx-volume-hostpath.yaml
```

查看 pod

```bash
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/pod# kubectl get pod -o wide
NAME                    READY   STATUS    RESTARTS   AGE    IP             NODE    NOMINATED NODE   READINESS GATES
nginx                   1/1     Running   0          161m   10.244.135.3   node3   <none>           <none>
nginx-volume-hostpath   1/1     Running   0          20s    10.244.135.4   node3   <none>           <none>
```

> ℹ️ **观察点**
> 重新创建的 Pod 被调度到了 **node3**（不是原来的 node2）——而 hostPath 数据在 node2 的 `/data`。**下面验证：node3 上的 /data 是空的**（数据没有跟过来），这就是 hostPath 的核心局限。


注意这一次 pod 被调度到了 `node3` 上

再次进入 pod 中的容器

```bash
kubectl exec -it nginx-volume-hostpath -- /bin/bash
```

查看路径

```bash
df -hT
```

```text
root@node1:~/k8slab/pod# kubectl exec -it nginx-volume-hostpath -- /bin/bash
root@nginx-volume-hostpath:/# df -hT
Filesystem     Type     Size  Used Avail Use% Mounted on
overlay        overlay  125G  6.6G  113G   6% /
tmpfs          tmpfs     64M     0   64M   0% /dev
tmpfs          tmpfs    3.9G     0  3.9G   0% /sys/fs/cgroup
/dev/sda1      ext4     125G  6.6G  113G   6% /data
shm            tmpfs     64M     0   64M   0% /dev/shm
tmpfs          tmpfs    7.7G   12K  7.7G   1% /run/secrets/kubernetes.io/serviceaccount
tmpfs          tmpfs    3.9G     0  3.9G   0% /proc/acpi
tmpfs          tmpfs    3.9G     0  3.9G   0% /proc/scsi
tmpfs          tmpfs    3.9G     0  3.9G   0% /sys/firmware
```

重点关注 /data 目录

查看文件

```bash
cd /data/
ls
```

```text
root@nginx-volume-hostpath:/# cd /data/
ls
root@nginx-volume-hostpath:/data#
```

> ℹ️ **观察点**
> Pod 重建后被调度到 **node3**，这里 `/data` 是**空的**（`ls` 无输出）——之前写在 node2 的数据没跟过来。**这就是 hostPath 的核心局限：数据绑定在 Pod 当时所在的节点，Pod 换节点 = 数据丢失**。生产环境要避免这种方案（用共享存储）。


荡然无存

退出容器上下文

```bash
exit
```

清理 pod

```bash
kubectl delete -f nginx-volume-hostpath.yaml
```

恢复此前被排空的节点

```bash
kubectl uncordon node2
```

确认节点状态

```bash
kubectl get node
```

```text
root@node1:~/k8slab/pod# kubectl uncordon node2
node/node2 uncordoned
root@node1:~/k8slab/pod# kubectl get node
NAME    STATUS   ROLES                  AGE    VERSION
node1   Ready    control-plane,master   242d   v1.36.2
node2   Ready    <none>                 242d   v1.36.2
node3   Ready    <none>                 242d   v1.36.2
```

使用示例文件创建yaml文件

```bash
nano nginx-volume-emptydir.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-volume-emptydir
  namespace: default
spec:
  volumes:
  - name: web-path # 不用定义本地路径
    emptyDir:
  containers:
  - name: nginx
    image: nginx
    volumeMounts:
    - name: web-path # 挂接emptyDir
      mountPath: /www
    command:
    - sleep
    args:
    - "3600"
```

> 📝 **配置要点**
> 与 hostPath 的差异——
>
> - `emptyDir:`（**不指定路径**）：临时目录，随 Pod 生命周期创建/销毁（Pod 删除即清空）
> - 对比 hostPath 的 `path: /data`（指定宿主机路径，数据持久）
> - 用途：容器间共享临时数据（如缓存、sidecar 交换文件）


创建pod

```bash
kubectl apply -f nginx-volume-emptydir.yaml
```

查看 pod, 确认 pod 所在的节点

```bash
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/pod# kubectl get pod -o wide
NAME                    READY   STATUS    RESTARTS   AGE    IP              NODE    NOMINATED NODE   READINESS GATES
nginx                   1/1     Running   0          174m   10.244.135.3    node3   <none>           <none>
nginx-volume-emptydir   1/1     Running   0          37s    10.244.104.10   node2   <none>           <none>
```

> ℹ️ **观察点**
> `nginx-volume-emptydir` 调度到 **node2**。emptyDir 与 hostPath 的关键区别在**生命周期**（下面验证）：emptyDir 不需要指定宿主机路径，Pod 删除数据即消失。


此例中, pod 被调度到 `node2`

进入pod中的容器

```bash
kubectl exec -it nginx-volume-emptydir -- /bin/bash
```

查看路径

```bash
df -hT
```

```text
root@node1:~/k8slab/pod# kubectl exec -it nginx-volume-emptydir -- /bin/bash
root@nginx-volume-emptydir:/# df -hT
Filesystem     Type     Size  Used Avail Use% Mounted on
overlay        overlay  125G  6.6G  113G   6% /
tmpfs          tmpfs     64M     0   64M   0% /dev
tmpfs          tmpfs    3.9G     0  3.9G   0% /sys/fs/cgroup
shm            tmpfs     64M     0   64M   0% /dev/shm
tmpfs          tmpfs    7.7G   12K  7.7G   1% /run/secrets/kubernetes.io/serviceaccount
tmpfs          tmpfs    3.9G     0  3.9G   0% /proc/acpi
tmpfs          tmpfs    3.9G     0  3.9G   0% /proc/scsi
tmpfs          tmpfs    3.9G     0  3.9G   0% /sys/firmware
```

看不到此前定义的www目录

尝试盲操作进入www目录，并创建文件

```bash
cd /www/
touch aaa
ls
```

```text
root@nginx-volume-emptydir:/# cd /www/
touch aaa
ls
aaa
root@nginx-volume-emptydir:/www#
```

> ℹ️ **观察点**
> `df` 里**看不到 /www 挂载**（emptyDir 不映射宿主机目录，df 不显示）——但 `cd /www` 能进入并写文件（emptyDir 自动创建在容器可写位置）。下面验证：**Pod 删除重建后，/www 里的文件就没了**（临时性）。


退出容器上下文

```bash
exit
```

删除并重新创建 pod

```bash
kubectl delete -f nginx-volume-emptydir.yaml
kubectl apply -f nginx-volume-emptydir.yaml
```

查看pod

```bash
kubectl get pod -o wide
```

```text
root@node1:~/k8slab/pod# kubectl get pod -o wide
NAME                    READY   STATUS    RESTARTS   AGE    IP              NODE    NOMINATED NODE   READINESS GATES
nginx                   1/1     Running   0          3h2m   10.244.135.3    node3   <none>           <none>
nginx-volume-emptydir   1/1     Running   0          22s    10.244.104.11   node2   <none>           <none>
```

> ℹ️ **观察点**
> 删除并重建后，emptyDir Pod 仍调度到 node2（调度结果相同）。**关键是下面验证数据**：emptyDir 是临时目录，Pod 重建后数据应已清空（与 hostPath 的“数据在宿主机”不同）。


确认pod所在的节点没有变化

再次进入pod中的容器

```bash
kubectl exec -it nginx-volume-emptydir -- /bin/bash
```

尝试进入WWW目录，并查看文件列表

```bash
cd /www/
ls
```

```text
root@node1:~/k8slab/pod# kubectl exec -it nginx-volume-emptydir -- /bin/bash
root@nginx-volume-emptydir:/# cd /www/
ls
root@nginx-volume-emptydir:/www#
```

> ℹ️ **观察点**
> Pod 重建后 `/www` 里**什么都没有了**（之前写的 aaa 消失）——emptyDir 是**临时存储**，随 Pod 生命周期销毁。对比 hostPath（数据留宿主机），emptyDir 数据不持久。


都是空的所以这个故事告诉我们emptyDir就是一场空

退出容器上下文

```bash
exit
```

**清理**

```bash
kubectl delete -f nginx-volume-emptydir.yaml
```

## Lab 2 hostpath 实现方式

> **目标**：给 mysql Deployment 挂 hostPath 卷，实现应用数据持久化。
> **验证概念**：生产应用的持久化方式——把数据目录（/var/lib/mysql）挂到宿主机，容器删除后数据仍在；同时看到 hostPath 的局限（数据固定在某个节点）。

创建名称空间

```bash
kubectl create ns blog
```

分析原版mysql deployment配置文件

```text
mysql.deploy.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mysql-deploy
  namespace: blog
  labels:
    app: mysql
spec:
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      containers:
      - name: mysql
        image: mysql:5.7
        imagePullPolicy: IfNotPresent
        ports:
        - containerPort: 3306
          name: dbport
        env:
        - name: MYSQL_ROOT_PASSWORD
          value: wordpress
        - name: MYSQL_DATABASE
          value: wordpress
```

> 该 Deployment 在 blog 命名空间部署 1 个 MySQL 5.7 实例（容器端口 3306），通过环境变量设置 root 密码和初始数据库均为 `wordpress`。本实验将在此基础上加入卷挂载实现数据持久化。

使用 hostPath 更新 mysql.deploy.yaml

```bash
nano mysql.deploy.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mysql-deploy
  namespace: blog
  labels:
    app: mysql
spec:
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      volumes: # 定义卷
      - name: mysqldata
        hostPath:
          path: /mysql
      containers:
      - name: mysql
        image: mysql:5.7
        imagePullPolicy: IfNotPresent
        volumeMounts:    #设定挂接点
        - name: mysqldata
          mountPath: /var/lib/mysql
        ports:
        - containerPort: 3306
          name: dbport
        env:
        - name: MYSQL_ROOT_PASSWORD
          value: wordpress
        - name: MYSQL_DATABASE
          value: wordpress
```

> 📝 **配置要点（相对基础 Deployment 增加的两处持久化配置）**
> 1. `volumes`：定义 `mysqldata` 卷（`hostPath` 类型，映射宿主机 `/mysql` 目录）
> 2. `volumeMounts`：将 `mysqldata` 卷挂载到容器 `/var/lib/mysql`（**MySQL 数据目录**），实现数据持久化——mysql 的数据写到了宿主机 `/mysql`，容器删除后数据仍在


运行mysql deployment

```bash
kubectl apply -f mysql.deploy.yaml
```

查看pod，关注mysql pod所在节点的信息

```bash
kubectl get pod -n blog -o wide
```

```text
root@node1:~/k8slab/storage# kubectl get pod -n blog -o wide
NAME                           READY   STATUS    RESTARTS   AGE   IP              NODE    NOMINATED NODE   READINESS GATES
mysql-deploy-cd587bcb4-cq42r   1/1     Running   0          63s   10.244.104.20   node2   <none>           <none>
```

> ℹ️ **观察点**
> mysql Pod 运行在 **node2**（hostPath 卷绑定了 node2 的 `/mysql`）。下面到 node2 上验证数据是否真的写到了宿主机。


切换到上述节点的上下文，检查 volume 映射效果

```bash
ll /mysql/
```

```text
root@node2:~# ll /mysql/
total 188488
drwxr-xr-x  6 systemd-coredump root                 4096 Dec 22 08:57 ./
drwxr-xr-x 23 root             root                 4096 Dec 22 08:57 ../
-rw-r-----  1 systemd-coredump systemd-coredump       56 Dec 22 08:57 auto.cnf
-rw-------  1 systemd-coredump systemd-coredump     1676 Dec 22 08:57 ca-key.pem
-rw-r--r--  1 systemd-coredump systemd-coredump     1112 Dec 22 08:57 ca.pem
-rw-r--r--  1 systemd-coredump systemd-coredump     1112 Dec 22 08:57 client-cert.pem
-rw-------  1 systemd-coredump systemd-coredump     1680 Dec 22 08:57 client-key.pem
-rw-r-----  1 systemd-coredump systemd-coredump     1352 Dec 22 08:57 ib_buffer_pool
-rw-r-----  1 systemd-coredump systemd-coredump 79691776 Dec 22 08:57 ibdata1
-rw-r-----  1 systemd-coredump systemd-coredump 50331648 Dec 22 08:57 ib_logfile0
-rw-r-----  1 systemd-coredump systemd-coredump 50331648 Dec 22 08:57 ib_logfile1
-rw-r-----  1 systemd-coredump systemd-coredump 12582912 Dec 22 08:57 ibtmp1
drwxr-x---  2 systemd-coredump systemd-coredump     4096 Dec 22 08:57 mysql/
drwxr-x---  2 systemd-coredump systemd-coredump     4096 Dec 22 08:57 performance_schema/
-rw-------  1 systemd-coredump systemd-coredump     1676 Dec 22 08:57 private_key.pem
-rw-r--r--  1 systemd-coredump systemd-coredump      452 Dec 22 08:57 public_key.pem
-rw-r--r--  1 systemd-coredump systemd-coredump     1112 Dec 22 08:57 server-cert.pem
-rw-------  1 systemd-coredump systemd-coredump     1676 Dec 22 08:57 server-key.pem
drwxr-x---  2 systemd-coredump systemd-coredump    12288 Dec 22 08:57 sys/
drwxr-x---  2 systemd-coredump systemd-coredump     4096 Dec 22 08:57 wordpress/
```

> ℹ️ **观察点**
> node2 的 `/mysql/` 下有 mysql 的数据文件（ibdata1、ib_logfile0/1、mysql/、wordpress/ 等）——**mysql 的数据确实写到了宿主机目录**（hostPath 生效）。验证方法：删除 mysql Pod 再重建，数据仍在（数据在宿主机，不在容器里）。


**清理**

> 本 Lab 创建的 `blog` 命名空间与 `mysql-deploy` 留供 Lab 3 直接复用，无需在此清理（将在 Lab 3 末尾统一删除）。

---

## Lab 3 使用 PVC 和 PV

> **目标**：用 PVC 声明存储请求，手动创建 PV 并观察两者的绑定过程。
> **验证概念**：**PV（PersistentVolume）**是集群级存储资源，**PVC（PersistentVolumeClaim）**是应用对存储的请求；PVC 找到匹配的 PV 后绑定（Bound），Pod 才能调度。本 Lab 用 hostPath PV 演示静态绑定。

使用PVC更新 mysql.deploy.yaml

```bash
nano mysql.deploy3.yaml
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mysql-deploy
  namespace: blog
  labels:
    app: mysql
spec:
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      volumes: # 定义卷
      - name: mysqldata
        persistentVolumeClaim: # 使用PVC
          claimName: mysqldata
      containers:
      - name: mysql
        image: mysql:5.7
        imagePullPolicy: IfNotPresent
        volumeMounts:    #设定挂接点
        - name: mysqldata
          mountPath: /var/lib/mysql
        ports:
        - containerPort: 3306
          name: dbport
        env:
        - name: MYSQL_ROOT_PASSWORD
          value: wordpress
        - name: MYSQL_DATABASE
          value: wordpress
```

> 📝 **配置要点**
> 与 Lab 2 的 hostPath 版本相比，卷改为 **PVC**——`volumes[].persistentVolumeClaim.claimName: mysqldata` 声明“我要使用名为 mysqldata 的 PVC”。这是**解耦**的方式：应用只声明“需要存储”，不关心底层实现（hostPath/NFS/云盘）。**PVC 必须存在才能调度**（下节演示 PVC 缺失导致 Pending）。


更新 deployment

```bash
kubectl apply -f mysql.deploy3.yaml
```

查看 pod 状态

```bash
kubectl get pod -n blog -o wide
```

```text
root@node1:~/k8slab/storage# kubectl get pod -n blog -o wide
NAME                            READY   STATUS    RESTARTS   AGE   IP              NODE     NOMINATED NODE   READINESS GATES
mysql-deploy-77d94f6fb6-2gcds   1/1     Running   0          10m   10.244.104.23   node2    <none>           <none>
mysql-deploy-796f885bb8-t6kr8   0/1     Pending   0          6s    <none>          <none>   <none>           <none>
```

> ℹ️ **观察点**
> 新 deployment 的 Pod 状态 **`Pending`**（IP 为空、无节点）——因为它声明了 PVC（mysqldata），但**该 PVC 还不存在**，调度器无法确定存储，Pod 无法调度。这就是“PVC 必须先存在”的体现（下节创建 PVC 解决）。


可以观察到 pod 处于 pending 状态

查看 mysql pod 详细信息

```bash
kubectl describe pod mysql-deploy-796f885bb8-t6kr8 -n blog
```

```text
Events:
  Type     Reason            Age   From               Message
  ----     ------            ----  ----               -------
  Warning  FailedScheduling  69s   default-scheduler  0/3 nodes are available: 3 persistentvolumeclaim "mysqldata" not found.
```

可以看到无法找到 pvc

使用以下范例创建 pvc 定义文件

```bash
nano mysql.pvc.yaml
```

```yaml
kind: PersistentVolumeClaim
apiVersion: v1
metadata:
  name: mysqldata
  namespace: blog
spec:
  accessModes:
    - ReadWriteOnce
  storageClassName: ""   # 关键：空字符串 = 禁用动态供应，强制手动匹配 PV
  resources:
    requests:
      storage: 5Gi
```

> 📝 **配置要点（PVC 结构）**
> - `metadata.name/namespace`：PVC 名称（mysqldata）与命名空间（blog）——**PVC 是命名空间级资源**
> - `spec.accessModes: ReadWriteOnce`：访问模式（RWO=单节点读写）
> - `spec.resources.requests.storage: 5Gi`：申请的容量
> - **`storageClassName: ""`（实测必加）**：**若环境存在默认 StorageClass**（比如本 Lab 4 装了 local-path 后，或不带 SC 重新跑本实验），PVC 不指定 storageClassName 会**自动绑定默认 SC 走“动态供应”**（STATUS 变 Pending 等 WaitForFirstConsumer），**不会去匹配手动创建的 PV**——本 Lab 要演示的是手动 PV 的**静态绑定**，所以用空字符串显式禁用动态供应（**任何环境都稳妥**：无论有无默认 SC，都会强制手动匹配 PV）


创建pvc

```bash
kubectl apply -f mysql.pvc.yaml
```

查看 pvc，pvc 是定义在命名空间

```bash
kubectl get pvc -n blog
```

```text
root@node1:~/k8slab/storage# kubectl get pvc -n blog
NAME        STATUS    VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS   AGE
mysqldata   Pending                                                     11s
```

> ℹ️ **观察点**
> PVC 状态 **`Pending`**——还没有 PV 可绑定（VOLUME/CAPACITY 都为空）。PVC 创建后需要找到一个满足条件的 PV（容量 ≥5Gi、accessMode 匹配）才能 Bound。


再次查看mysql pod详细信息

```bash
kubectl describe pod mysql-deploy-796f885bb8-t6kr8 -n blog
```

```text
Events:
  Type     Reason            Age                From               Message
  ----     ------            ----               ----               -------
  Warning  FailedScheduling  2m47s              default-scheduler  0/3 nodes are available: 3 persistentvolumeclaim "mysqldata" not found.
  Warning  FailedScheduling  55s (x1 over 90s)  default-scheduler  0/3 nodes are available: 3 persistentvolumeclaim "mysqldata" not found.
```

> ℹ️ **观察点**
> Events 里的报错信息 `persistentvolumeclaim "mysqldata" not found`——**明确告诉你是 PVC 不存在导致无法调度**。排查 Pod Pending 问题，`describe` 的 Events 是最直接的线索。


状态依然是 pending，pvc 绑定出错

查看pvc状态

```bash
kubectl describe pvc mysqldata -n blog
```

```text
root@node1:~/k8slab/storage# kubectl describe pvc mysqldata -n blog
Name:          mysqldata
Namespace:     blog
StorageClass:
Status:        Pending
Volume:
Labels:        <none>
Annotations:   <none>
Finalizers:    [kubernetes.io/pvc-protection]
Capacity:
Access Modes:
VolumeMode:    Filesystem
Used By:       mysql-deploy-796f885bb8-t6kr8
Events:
  Type    Reason         Age                From                         Message
  ----    ------         ----               ----                         -------
  Normal  FailedBinding  2s (x8 over 102s)  persistentvolume-controller  no persistent volumes available for this claim and no storage class is set
```

> ℹ️ **观察点**
> Events 的 `FailedBinding` 信息：`no persistent volumes available for this claim and no storage class is set`——**没有可用 PV 且没指定 StorageClass**，所以 PVC 无法绑定。下面创建 PV 解决。


可以看到没有可用 pv

使用以下范例定义pv（hostPath 类型，指向 node2 的目录；生产环境通常用云盘/NFS，此处为教学用 hostPath）

```bash
nano mysql.pv.yaml
```

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: mysqldata-pv
  labels:
    name: mysqldata-pv
spec:
  capacity:
    storage: 5Gi
  accessModes:
    - ReadWriteOnce
  persistentVolumeReclaimPolicy: Recycle
  hostPath:
    path: /mysql-data
```

> 📝 **配置要点**
> - `capacity.storage: 5Gi`：PV 声明的容量（需 ≥ PVC 请求的容量才能绑定）
> - `accessModes: ReadWriteOnce`：访问模式（RWO=单节点读写），需与 PVC 匹配
> - `hostPath.path: /mysql-data`：实际存储位置（本实验用 node 上的目录，生产用云盘/NFS 等真实存储）
> - `persistentVolumeReclaimPolicy: Recycle`：PVC 释放后 PV 的清空策略
> - **注意**：hostPath PV 绑定后，Pod 会调度到该目录所在的节点（node2）


创建 pv

```bash
kubectl apply -f mysql.pv.yaml
```

> 如果 node2 上还没有 `/mysql-data` 目录，先到 node2 创建：`mkdir -p /mysql-data`

查看 pv

```bash
kubectl get pv -o wide
```

```text
root@node1:~/k8slab/storage# kubectl get pv -o wide
NAME           CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS   CLAIM            STORAGECLASS   REASON   AGE   VOLUMEMODE
mysqldata-pv   5Gi        RWO            Recycle          Bound    blog/mysqldata                           30s   Filesystem
```

> ℹ️ **观察点**
> `STATUS: Bound` + `CLAIM: blog/mysqldata`——**PV 和 PVC 成功绑定**（手动创建的 PV 被 PVC 匹配上）。容量（5Gi）和访问模式（RWO）匹配是关键。


已经和此前的 pvc 绑定

查看 pv 详细信息

```bash
kubectl describe pv mysqldata-pv -n blog
```

```text
root@node1:~/k8slab/storage# kubectl describe pv mysqldata-pv -n blog
Name:            mysqldata-pv
Labels:          name=mysqldata-pv
Annotations:     pv.kubernetes.io/bound-by-controller: yes
Finalizers:      [kubernetes.io/pv-protection]
StorageClass:
Status:          Bound
Claim:           blog/mysqldata
Reclaim Policy:  Recycle
Access Modes:    RWO
VolumeMode:      Filesystem
Capacity:        5Gi
Node Affinity:   <none>
Message:
Source:
    Type:          HostPath (bare host directory volume)
    Path:          /mysql-data
    HostPathType:
Events:        <none>
```

> ℹ️ **观察点**
> `Status: Bound`（PV 已绑定 PVC）、`Claim: blog/mysqldata`（绑定了哪个 PVC）、`Source` 显示 `HostPath /mysql-data`（实际存储位置在 node2）。


可以看到它所对应的目录

查看 pvc

```bash
kubectl get pvc -n blog -o wide
```

```text
root@node1:~/k8slab/storage# kubectl get pvc -n blog -o wide
NAME        STATUS   VOLUME         CAPACITY   ACCESS MODES   STORAGECLASS   AGE     VOLUMEMODE
mysqldata   Bound    mysqldata-pv   5Gi        RWO                           4m42s   Filesystem
```

> ℹ️ **观察点**
> PVC 状态从 Pending 变成 **`Bound`**，`VOLUME` 列指向 `mysqldata-pv`——**PVC 成功绑定 PV**（对比刚才的 Pending）。


查看 pvc 状态

```bash
kubectl describe pvc mysqldata -n blog
```

```text
root@node1:~/k8slab/storage# kubectl get pvc -n blog -o wide
NAME        STATUS   VOLUME         CAPACITY   ACCESS MODES   STORAGECLASS   AGE     VOLUMEMODE
mysqldata   Bound    mysqldata-pv   5Gi        RWO                           4m42s   Filesystem
root@node1:~/k8slab/storage# kubectl describe pvc mysqldata -n blog
Name:          mysqldata
Namespace:     blog
StorageClass:
Status:        Bound
Volume:        mysqldata-pv
Labels:        <none>
Annotations:   pv.kubernetes.io/bind-completed: yes
               pv.kubernetes.io/bound-by-controller: yes
Finalizers:    [kubernetes.io/pvc-protection]
Capacity:      5Gi
Access Modes:  RWO
VolumeMode:    Filesystem
Used By:       mysql-deploy-796f885bb8-t6kr8
Events:
  Type    Reason         Age                     From                         Message
  ----    ------         ----                    ----                         -------
  Normal  FailedBinding  2m45s (x12 over 5m25s)  persistentvolume-controller  no persistent volumes available for this claim and no storage class is set
```

> ℹ️ **观察点**
> `Status: Bound` + `Volume: mysqldata-pv`（绑定成功）；Events 里保留的 `FailedBinding` 是**之前 PVC 不存在时的历史记录**（绑定后不再新增）。`Used By` 显示哪个 Pod 在使用这个 PVC。


再次查看 mysql pod 详细信息

```bash
kubectl describe pod mysql-deploy-796f885bb8-t6kr8 -n blog
```

```text
Events:
  Type     Reason            Age                   From               Message
  ----     ------            ----                  ----               -------
  Warning  FailedScheduling  8m24s                 default-scheduler  0/3 nodes are available: 3 persistentvolumeclaim "mysqldata" not found.
  Warning  FailedScheduling  6m32s (x1 over 7m7s)  default-scheduler  0/3 nodes are available: 3 persistentvolumeclaim "mysqldata" not found.
  Warning  FailedScheduling  4m7s (x1 over 5m7s)   default-scheduler  0/3 nodes are available: 3 pod has unbound immediate PersistentVolumeClaims.
  Normal   Scheduled         3m31s                 default-scheduler  Successfully assigned blog/mysql-deploy-796f885bb8-t6kr8 to node2
  Normal   Pulled            3m31s                 kubelet            Container image "mysql:5.7" already present on machine
  Normal   Created           3m31s                 kubelet            Created container mysql
  Normal   Started           3m31s                 kubelet            Started container mysql
```

一切 OK

清理资源

```bash
kubectl delete -f mysql.deploy3.yaml
kubectl delete -f mysql.pvc.yaml
kubectl delete -f mysql.pv.yaml
```

---

## Lab 4 使用存储类动态交付 PV

> **目标**：**安装 local-path StorageClass**（本手册刻意留到讲概念时才装），然后用它**自动创建 PV**——创建 PVC 即可使用，无需手动建 PV。
> **验证概念**：StorageClass 提供“动态交付”——声明 PVC 时指定 `storageClassName`，**provisioner 自动创建并绑定 PV**（对比 Lab 3 手动建 PV 的“静态绑定”）。本 Lab 从零安装 local-path（实验 01 安装阶段特意没装，就是为了在这里先讲概念再动手）。

**① 安装 local-path StorageClass**（仅 master 执行一次）：

```bash
kubectl apply -f https://raw.githubusercontent.com/rancher/local-path-provisioner/master/deploy/local-path-storage.yaml
kubectl patch storageclass local-path -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"true"}}}'
```

> 📝 **配置要点（两条命令）**
> - 第一条：部署 **local-path-provisioner**（provisioner 组件 + StorageClass 对象 + RBAC），它是“谁负责自动创建 PV”的幕后角色
> - 第二条：把 `local-path` 标记为 **默认 StorageClass**（annotation `is-default-class: true`）——之后 PVC 不指定 storageClassName 时默认用它
> - 数据落点：local-path 在节点本地目录 `/opt/local-path-provisioner` 为 PVC 建目录（不是网络存储，是本地方案）
>
> ⚠️ **如果失败看这里**：local-path 的 provisioner Pod 一直 ImagePullBackOff/超时 → 该镜像（rancher/local-path-provisioner）在 docker.io，确认镜像加速配置（实验 01 步骤 3），或参考 实验 01 “应急方案”曲线导入。


**② 查看 StorageClass（确认安装成功）**

```bash
kubectl get sc -o wide
```

```text
root@node1:~/k8slab/storage# kubectl get sc -o wide
NAME         PROVISIONER             RECLAIMPOLICY   VOLUMEBINDINGMODE   ALLOWVOLUMEEXPANSION   AGE
local-path   rancher.io/local-path   Delete          WaitForFirstConsumer false                  3d
```

> ℹ️ **观察点**
> `local-path` 是默认 StorageClass（`(default)` 标记）。**`PROVISIONER: rancher.io/local-path`** 就是“谁负责自动创建 PV”——下面创建 PVC 时它会自动工作。
>
> 说明：若 `kubectl get sc` 显示 `local-path` 已存在且为 default（例如环境之前手动装过），可跳过安装步骤直接开始 ③。


使用以下样例创建 pvc yaml（指定 `storageClassName: local-path`）

```bash
nano pvc002.yaml
```

```yaml
kind: PersistentVolumeClaim
apiVersion: v1
metadata:
  name: pvc002
spec:
  accessModes:
    - ReadWriteMany
  storageClassName: local-path
  resources:
    requests:
      storage: 10Gi
```

> 📝 **配置要点**
> 与 Lab 3 的 PVC 相比，这里 **`storageClassName: local-path`** 指定了存储类——创建 PVC 时 provisioner 会自动创建 PV 并绑定（动态交付）。注意**没有手动建 PV**（对比 Lab 3 的静态绑定）。


创建 pvc

```bash
kubectl apply -f pvc002.yaml
```

查看 pvc

```bash
kubectl get pvc
```

```text
root@node1:~/k8slab/storage# kubectl get pvc
NAME     STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   AGE
pvc002   Bound    pvc-bb58a14d-d76b-4b99-b6fa-043336aaf6ff   10Gi       RWX            local-path     7s
```

> ℹ️ **观察点**
> PVC **立即 Bound**——local-path 自动创建了 PV（VOLUME 列是自动生成的 PV 名）。对比 Lab 3 手动建 PV 后才能 Bound，这就是“动态交付”。


可以看到自动创建的 pv

查看 pv

```bash
kubectl get pv -o wide
```

```text
root@node1:~/k8slab/storage# kubectl get pv
NAME                                       CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS   CLAIM            STORAGECLASS   REASON   AGE
pvc-bb58a14d-d76b-4b99-b6fa-043336aaf6ff   10Gi       RWX            Delete           Bound    default/pvc002   local-path              48s
```

> ℹ️ **观察点**
> PV 名是 **`pvc-bb58a14d-...`**（自动生成，以 PVC 的 uid 命名）、`STORAGECLASS: local-path`、`RECLAIM POLICY: Delete`——**完全由 local-path 自动创建并绑定**，我们一行 PV 都没写（对比 Lab 3 手写 mysqldata-pv）。


特别关注 pv 的名称 `pvc-bb58a14d-d76b-4b99-b6fa-043336aaf6ff`

到 PV 所在节点查看实际目录（local-path 的数据落在节点本地 `/opt/local-path-provisioner` 下）

```bash
ll /opt/local-path-provisioner/
```

```text
root@node2:~# ll /opt/local-path-provisioner/
total 20
drwxrwxrwx  4 root             root 4096 Dec 22 09:38 ./
drwxr-xr-x 23 root             root 4096 Dec 22 08:57 ../
drwxrwxrwx  2 root             root 4096 Dec 22 09:38 pvc-bb58a14d-d76b-4b99-b6fa-043336aaf6ff/
```

> ℹ️ **观察点**
> `/opt/local-path-provisioner/` 下自动生成了 **`pvc-bb58a14d-...`** 目录（与 PV 名对应）——local-path 在节点本地为 PVC 创建了实际存储目录。数据会落在这个目录里。


可以看到 pv 对应的目录

更新 mysql pvc 文件

```bash
nano mysql.pvc2.yaml
```

```yaml
kind: PersistentVolumeClaim
apiVersion: v1
metadata:
  name: mysqldata
  namespace: blog
spec:
  accessModes:
    - ReadWriteOnce
  storageClassName: local-path # 指定使用存储类（本 Lab 刚安装的默认 StorageClass）
  resources:
    requests:
      storage: 5Gi
```

> 📝 **配置要点**
> 与 Lab 3 的 mysql.pvc.yaml 相比，这里多了 **`storageClassName: local-path`**——指定用 local-path 动态创建 PV（无需手动建 PV，对比 Lab 3）。


更新 pvc

```bash
kubectl apply -f mysql.pvc2.yaml
```

查看 pvc

```bash
kubectl get pvc -n blog -o wide
```

```text
root@node1:~/k8slab/storage# kubectl get pvc -n blog -o wide
NAME        STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   AGE   VOLUMEMODE
mysqldata   Bound    pvc-c51e5118-a7c0-44ad-bf69-d7eca38fbdc8   5Gi        RWO            local-path        9s    Filesystem
```

> ℹ️ **观察点**
> mysql 的 PVC 也 **Bound**（`STORAGECLASS: local-path`）——local-path 自动为它创建了 PV（VOLUME 列 `pvc-c51e5118-...`）。**同一个 StorageClass 可以给多个 PVC 分别动态创建 PV**。


可以看到系统自动创建了 pv

查看 pv

```bash
kubectl get pv -o wide
```

```text
root@node1:~/k8slab/storage# kubectl get pv -o wide
NAME                                       CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS   CLAIM            STORAGECLASS   REASON   AGE     VOLUMEMODE
pvc-bb58a14d-d76b-4b99-b6fa-043336aaf6ff   10Gi       RWX            Retain           Bound    default/pvc002   local-path                 8m57s   Filesystem
pvc-c51e5118-a7c0-44ad-bf69-d7eca38fbdc8   5Gi        RWO            Retain           Bound    blog/mysqldata   local-path                 53s     Filesystem
```

> ℹ️ **观察点**
> 现在有 **2 个自动创建的 PV**，分别绑定到 `default/pvc002` 和 `blog/mysqldata`——每个 PVC 一个 PV，都是 local-path 动态生成的（对比 Lab 3 手动建一个 PV）。


查看 pv 详细信息

```bash
kubectl describe pv pvc-c51e5118-a7c0-44ad-bf69-d7eca38fbdc8 -n blog
```

```text
root@node1:~/k8slab/storage# kubectl describe pv pvc-c51e5118-a7c0-44ad-bf69-d7eca38fbdc8 -n blog
Name:            pvc-c51e5118-a7c0-44ad-bf69-d7eca38fbdc8
Labels:          <none>
Annotations:     pv.kubernetes.io/provisioned-by: rancher.io/local-path
Finalizers:      [kubernetes.io/pv-protection]
StorageClass:    local-path
Status:          Bound
Claim:           blog/mysqldata
Reclaim Policy:  Delete
Access Modes:    RWO
VolumeMode:      Filesystem
Capacity:        5Gi
Node Affinity:   <none>
Message:
Source:
    Type:          HostPath (bare host directory volume)
    Path:          /opt/local-path-provisioner/pvc-c51e5118-a7c0-44ad-bf69-d7eca38fbdc8
    HostPathType:  DirectoryOrCreate
Events:                <none>
```

> ℹ️ **观察点**
> `Annotations: provisioned-by: rancher.io/local-path`（PV 由 local-path 自动创建）、`Source: HostPath /opt/local-path-provisioner/...`（数据实际落在该节点目录）。**PV 名 `pvc-<uid>`、目录名全部自动生成**——这就是动态交付的产物（对比 Lab 3 手动命名 mysqldata-pv）。


重点关注 pv 所对应路径

在 PV 所在节点查看实际目录

```bash
ll /opt/local-path-provisioner/pvc-c51e5118-a7c0-44ad-bf69-d7eca38fbdc8/
```

```text
root@node2:~# ll /opt/local-path-provisioner/pvc-c51e5118-a7c0-44ad-bf69-d7eca38fbdc8/
total 8
drwxrwxrwx 2 root root 4096 Dec 22 09:46 ./
drwxrwxrwx 5 root root 4096 Dec 22 09:46 ../
```

此时是空的

重新创建 mysql

```bash
kubectl apply -f mysql.deploy3.yaml
```

再次查看 pv 所对应的目录

```bash
ll /opt/local-path-provisioner/pvc-c51e5118-a7c0-44ad-bf69-d7eca38fbdc8/
```

```text
root@node2:~# ll /opt/local-path-provisioner/pvc-c51e5118-a7c0-44ad-bf69-d7eca38fbdc8/
total 122944
drwxrwxrwx 5 systemd-coredump root                 4096 Dec 22 09:50 ./
drwxrwxrwx 5 root             root                 4096 Dec 22 09:46 ../
-rw-r----- 1 systemd-coredump systemd-coredump       56 Dec 22 09:50 auto.cnf
-rw------- 1 systemd-coredump systemd-coredump     1680 Dec 22 09:50 ca-key.pem
-rw-r--r-- 1 systemd-coredump systemd-coredump     1112 Dec 22 09:50 ca.pem
-rw-r--r-- 1 systemd-coredump systemd-coredump     1112 Dec 22 09:50 client-cert.pem
-rw------- 1 systemd-coredump systemd-coredump     1680 Dec 22 09:50 client-key.pem
-rw-r----- 1 systemd-coredump systemd-coredump 12582912 Dec 22 09:50 ibdata1
-rw-r----- 1 systemd-coredump systemd-coredump 50331648 Dec 22 09:50 ib_logfile0
-rw-r----- 1 systemd-coredump systemd-coredump 50331648 Dec 22 09:50 ib_logfile1
-rw-r----- 1 systemd-coredump systemd-coredump 12582912 Dec 22 09:50 ibtmp1
drwxr-x--- 2 systemd-coredump systemd-coredump     4096 Dec 22 09:50 mysql/
drwxr-x--- 2 systemd-coredump systemd-coredump     4096 Dec 22 09:50 performance_schema/
-rw------- 1 systemd-coredump systemd-coredump     1680 Dec 22 09:50 private_key.pem
-rw-r--r-- 1 systemd-coredump systemd-coredump      452 Dec 22 09:50 public_key.pem
-rw-r--r-- 1 systemd-coredump systemd-coredump     1112 Dec 22 09:50 server-cert.pem
-rw------- 1 systemd-coredump systemd-coredump     1676 Dec 22 09:50 server-key.pem
drwxr-x--- 2 systemd-coredump systemd-coredump    12288 Dec 22 09:50 sys/
```

此时应该有料

清理环境

```bash
kubectl delete -f mysql.deploy3.yaml
kubectl delete -f mysql.pvc2.yaml
kubectl delete -f pvc002.yaml
```

---

## Lab 5 PVC 在线扩容（推荐）

> **目标**：给已绑定的 PVC 在线扩容（不重建 Pod）。
> **验证概念**：教材 §10.4.5——StorageClass 开启 `allowVolumeExpansion: true` 后，PVC 的 storage 请求可在线调大（只能扩不能缩）；应用无感。

```bash
# ① 检查 local-path 是否支持扩容（v2.2 实测支持）
kubectl get sc local-path -o yaml | grep -i allowVolumeExpansion || echo "未开启"
kubectl patch sc local-path -p '{"allowVolumeExpansion": true}'

# ② 创建一个 1Gi PVC 并挂到 Pod（⚠️ 必须挂载，WaitForFirstConsumer 模式下不挂载会一直 Pending）
cat > expand-app.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: expand-app
spec:
  replicas: 1
  selector:
    matchLabels:
      app: expand-app
  template:
    metadata:
      labels:
        app: expand-app
    spec:
      containers:
      - name: nginx
        image: nginx
        volumeMounts:
        - name: data
          mountPath: /usr/share/nginx/html
      volumes:
      - name: data
        persistentVolumeClaim:
          claimName: expand-pvc
EOF
cat > expand-pvc.yaml <<'EOF'
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: expand-pvc
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: local-path
  resources:
    requests:
      storage: 1Gi
EOF
kubectl apply -f expand-pvc.yaml -f expand-app.yaml
kubectl get pvc expand-pvc    # Bound（被 Pod 消费后绑定）

# ③ 发起扩容请求到 2Gi
kubectl patch pvc expand-pvc -p '{"spec":{"resources":{"requests":{"storage":"2Gi"}}}}'
kubectl get pvc expand-pvc    # 注意：CAPACITY 仍 1Gi（见下方观察点说明）
kubectl describe pvc expand-pvc | grep -i expand   # ExternalExpanding：等待外部控制器
```

```text
root@node1:~/k8slab/storage# kubectl get pvc expand-pvc
NAME         STATUS   VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS   AGE
expand-pvc   Bound    pvc-xxx  2Gi        RWO            local-path     1m
```

> ℹ️ **观察点（在线扩容，教材 §10.4.5）**
> patch 后 PVC 事件出现 **`ExternalExpanding: waiting for an external controller`**——扩容请求已被 kube-controller-manager 接受，但 **local-path 的 hostPath 实现不会真正完成扩容**（数据就在节点根分区上，没有独立块设备可扩，`CAPACITY` 保持 1Gi）。**真实在线扩容依赖 CSI 驱动的 `ExpandVolume` 实现**——云环境用云盘 StorageClass（allowVolumeExpansion: true + 驱动支持）即可在线扩：不重建 Pod、不停应用；只能扩大不能缩小。本 Lab 演示的是“扩容机制与请求链路”（补上 local-path 的局限认知）。


**清理**

```bash
kubectl delete -f expand-app.yaml -f expand-pvc.yaml
```

---

## Lab 6 PV 回收策略对比（Retain vs Delete）（推荐）

> **目标**：对比 PV 的两种回收策略在 PVC 删除后的行为差异。
> **验证概念**：教材 §10.3.2——**Retain**（PVC 删了 PV 变 Released，数据保留，管理员手动处理）vs **Delete**（PVC 删了 PV 连带删除，数据回收）。

```bash
# ① Retain 策略的 PV（手动建）
cat > pv-retain.yaml <<'EOF'
apiVersion: v1
kind: PersistentVolume
metadata:
  name: pv-retain
spec:
  capacity: {storage: 1Gi}
  accessModes: ["ReadWriteOnce"]
  persistentVolumeReclaimPolicy: Retain
  hostPath: {path: /tmp/pv-retain}
EOF
kubectl apply -f pv-retain.yaml

# ② 绑定并删除 PVC
cat > pvc-retain.yaml <<'EOF'
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: pvc-retain
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: ""
  resources: {requests: {storage: 1Gi}}
EOF
kubectl apply -f pvc-retain.yaml
sleep 5
kubectl delete pvc pvc-retain
kubectl get pv pv-retain    # STATUS: Released（数据保留）
```

```text
root@node1:~/k8slab/storage# kubectl get pv pv-retain
NAME        CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS      CLAIM          STORAGECLASS
pv-retain   1Gi        RWO            Retain           Released    default/pvc-retain
```

> ℹ️ **观察点（Retain 语义，教材 §10.3.2）**
> PVC 删除后 PV 变 **Released**（不是 Available）——**数据还在**（/tmp/pv-retain 目录未删），但 PV 不能直接复用（需管理员清理后手动恢复 Available）。这是“数据安全优先”的回收策略。


Delete 策略对比（local-path 动态供应）

```bash
# v1.38 已移除 `kubectl create pvc` 子命令，用 yaml 创建
cat > delete-pvc.yaml <<'EOF'
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: delete-pvc
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: local-path
  resources:
    requests:
      storage: 1Gi
EOF
kubectl apply -f delete-pvc.yaml
sleep 5
kubectl get pvc delete-pvc
kubectl delete -f delete-pvc.yaml
kubectl get pv | grep delete-pvc   # PV 连带删除（无输出 = 已删）
ls /opt/local-path-provisioner/ | grep delete-pvc   # 本地目录也删了
```

> ℹ️ **观察点（Delete 语义）**
> PVC 删除 → **PV 与本地数据目录一并删除**（local-path 的 reclaimPolicy: Delete）——“PVC 删除 = 数据删除”的实证（教材 §10.4.4）。**对比：Retain 保数据、Delete 清数据**——生产按数据重要性选择。


**清理**

```bash
kubectl delete pv pv-retain
rm -rf /tmp/pv-retain
```

---

## Lab 7 NFS 共享存储（RWX）（推荐）

> **目标**：搭建 NFS 并接入 Kubernetes（静态 PV），验证**多副本共享同一 PVC（RWX）**。
> **验证概念**：教材 §10.5.2——NFS 是**共享存储**（支持 ReadWriteMany）：多个 Pod 可以同时挂同一个 PVC——这正是“多副本共享存储”的方案（对比 `local-path` 只能 RWO，教材 §10.5.1 的局限）；[实验 11](11-wordpress-app.md) 的 WordPress 多副本在 NFS 下才能真正跨节点。

> ⚠️ **生产避坑**
> 需在 `node1` 上安装 `nfs-kernel-server`（root 权限）；教学环境演示。


搭建 NFS 服务端（node1）

```bash
apt-get install -y nfs-kernel-server
mkdir -p /srv/nfs-share && chmod 777 /srv/nfs-share
echo "/srv/nfs-share 192.168.0.0/24(rw,sync,no_subtree_check,no_root_squash)" >> /etc/exports
exportfs -ra
showmount -e localhost
```

```text
root@node1:~# showmount -e localhost
Export list for localhost:
/srv/nfs-share 192.168.0.0/24
```

> 📝 **配置要点（NFS 服务端）**

`/etc/exports` 声明导出的目录与允许的网段；`exportfs -ra` 重载生效。

⚠️ **客户端依赖（实测必装）**：node2/node3 必须装 nfs-common，否则 Pod 挂载报 `MountVolume.SetUp failed: exit status 32`（没有 mount.nfs 工具）。**在 node2/node3 各执行一次**：

```bash
apt-get install -y nfs-common
```

装完可用 `which mount.nfs` 验证（有输出即 OK）。注意云主机安全组需放行 2049 端口的内网互访。


创建 NFS PV（RWX）与 PVC

```bash
cat > nfs-pv.yaml <<'EOF'
apiVersion: v1
kind: PersistentVolume
metadata:
  name: nfs-pv
spec:
  capacity: {storage: 2Gi}
  accessModes: ["ReadWriteMany"]     # 关键：RWX 多节点读写
  persistentVolumeReclaimPolicy: Retain
  nfs:
    server: 192.168.0.114    # node1 内网 IP
    path: /srv/nfs-share
EOF
kubectl apply -f nfs-pv.yaml
cat > nfs-pvc.yaml <<'EOF'
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: nfs-pvc
spec:
  accessModes: ["ReadWriteMany"]
  storageClassName: ""
  resources: {requests: {storage: 2Gi}}
EOF
kubectl apply -f nfs-pvc.yaml
kubectl get pv,pvc | grep nfs
```

```text
root@node1:~/k8slab/storage# kubectl get pv,pvc | grep nfs
persistentvolume/nfs-pv   2Gi   RWX   Retain   Bound   default/nfs-pvc
persistentvolumeclaim/nfs-pvc   Bound   nfs-pv   2Gi   RWX
```

> ℹ️ **观察点（RWX 绑定）**
> PV 的 `ACCESS MODES` 是 **RWX**（ReadWriteMany）——对比 local-path 的 RWO；PVC 绑定成功。**这是 local-path 做不到的能力**（教材 §10.5.1 的局限在此解决）。


多副本共享同一 PVC（跨节点）

```bash
cat > nfs-app.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: nfs-app
spec:
  replicas: 2
  selector:
    matchLabels:
      app: nfs-app
  template:
    metadata:
      labels:
        app: nfs-app
    spec:
      containers:
      - name: nginx
        image: nginx
        volumeMounts:
        - name: data
          mountPath: /usr/share/nginx/html
      volumes:
      - name: data
        persistentVolumeClaim:
          claimName: nfs-pvc
EOF
kubectl apply -f nfs-app.yaml
kubectl get pods -o wide | grep nfs-app    # 2 个副本，可能在不同节点
kubectl exec deploy/nfs-app -- sh -c "echo nfs-shared > /usr/share/nginx/html/note.txt"
kubectl exec deploy/nfs-app -- cat /usr/share/nginx/html/note.txt
```

```text
root@node1:~/k8slab/storage# kubectl get pods -o wide | grep nfs-app
nfs-app-xxx1   1/1   Running   0   30s   10.244.x.x   node2
nfs-app-xxx2   1/1   Running   0   30s   10.244.x.x   node3    ← 跨节点！
root@node1:~/k8slab/storage# kubectl exec deploy/nfs-app -- cat /usr/share/nginx/html/note.txt
nfs-shared
```

> ℹ️ **观察点（共享存储的实战意义）**
> **2 个副本跨节点（node2/node3）挂同一个 PVC**——NFS 让“多副本共享数据”成为可能（对比实验 11 中 local-path 多副本只能堆同一节点的限制）；**一个副本写入，另一个副本能读到**（共享同一份数据）——这就是教材 §10.5.2 说的“水平扩展的前提是存储可共享”。


**清理**

```bash
kubectl delete deployment nfs-app
kubectl delete pvc nfs-pvc
kubectl delete pv nfs-pv
rm -rf /srv/nfs-share && sed -i '/nfs-share/d' /etc/exports && exportfs -ra
```

---

## 本章小结

本章通过 7 个实验，掌握了 Kubernetes 存储的完整体系（从 Pod 级卷到集群级抽象，再到共享存储）：

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 卷基础（hostPath/emptyDir） | 卷的挂载方式；hostPath 持久化但不跨节点；emptyDir 临时性 | `volumes` + `volumeMounts`、hostPath/emptyDir | 必做 |
| Lab 2 hostpath 实现方式 | 应用级持久化（mysql 数据写到宿主机） | Deployment 挂 hostPath、数据目录挂载 | 必做 |
| Lab 3 使用 PVC 和 PV | PV/PVC 静态绑定：手动建 PV，PVC 匹配后 Bound | PV（集群级）、PVC（命名空间级）、accessModes/capacity 匹配 | 必做 |
| Lab 4 使用存储类动态交付 | **安装 local-path** + StorageClass 自动创建 PV，声明即用 | `storageClassName: local-path`、动态交付、provisioner | 必做 |
| Lab 5 PVC 在线扩容 | allowVolumeExpansion 在线扩大（不重建 Pod） | `allowVolumeExpansion`、patch PVC storage | 推荐 |
| Lab 6 PV 回收策略对比 | Retain（Released 保数据）vs Delete（连带删除） | RECLAIM POLICY、Released 状态 | 推荐 |
| Lab 7 NFS 共享存储（RWX） | 多副本跨节点共享同一 PVC；一份数据多副本读写 | NFS PV、ReadWriteMany、exports | 推荐 |

**核心认知**：

1. **卷的演进逻辑**：`hostPath/emptyDir（Pod 直接挂）→ PV/PVC（解耦）→ StorageClass（自动化）`——从“手动指定路径”到“声明存储请求”到“自动分配”（本手册刻意在 Lab 4 才装 StorageClass，就是为了按这个逻辑一步步展开）
2. **hostPath 是教学/单机方案**：数据绑定在具体节点，Pod 漂移即丢失（Lab 1 验证过）；生产用云盘/NFS 等共享存储
3. **PV/PVC 的解耦价值**：应用只声明“需要存储”（PVC），不关心底层（PV）怎么实现——便于迁移和统一管理
4. **StorageClass 是生产默认**：PVC 指定 `storageClassName` 后，provisioner 自动创建 PV（local-path 只是本地方案之一，云环境用云盘 provisioner）

**与后续章节的衔接**：

- PVC/PV 解耦思想 → [实验 06 ConfigMap/Secret](06-configmap-and-secret.md)（配置的解耦）
- 存储类选择 → 实际生产部署的关键决策
- mysql 应用贯穿 → [实验 06](06-configmap-and-secret.md) 继续用 mysql 演示配置注入


---

# 实验 09 认证、授权与准入安全

> **对应教材**：第 11–13 章 认证授权、准入与集群安全 ｜ **版本基线**：Kubernetes v1.38.0 · Helm v4.3.3 · Headlamp ｜ **实验规模**：13 个 Lab（9 必做 / 4 推荐） ｜ **CKA 考核域**：域 1 集群架构与安全基础（25%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（node1=master，node2/node3=worker，均 Ready），当前 kubectl 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本手册所有 yaml 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **操作位置**：证书相关操作在 master 的 `/etc/kubernetes/pki/` 目录，kubectl 配置操作在 `~/.kube/` 目录

> ℹ️ **参考输出说明**
> 各 Lab 中的终端输出为参考示例（基于本手册约定的 192.168.0.x 环境），实际 Pod IP、节点分布、AGE 等会因环境不同而不同，关注输出**结构**而非具体数值。Lab 6（Headlamp + Helm v4.3.3）、Lab 8/11（PSA v1.38）与 Lab 13（ValidatingAdmissionPolicy CEL）均已于 2026-12 在 3 节点 Kubernetes v1.38.0 集群实测通过并回填真实回显。


**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 查看证书目录 | 信任根与组件证书体系 | 必做 |
| Lab 2 生成用户证书 | 认证：X.509 用户身份 | 必做 |
| Lab 3 创建 SA | 认证：机器身份 | 必做 |
| Lab 4 给用户授权 | 授权：RBAC 三要素 | 必做 |
| Lab 5 给 SA 授权 | 授权：命名空间级 RoleBinding | 必做 |
| Lab 6 Web UI（Headlamp）综合演练 | Helm v4 + SA + RBAC + Token 全链路 | 必做 |
| Lab 7 SecurityContext | 容器降权加固 | 必做 |
| Lab 8 Pod Security Admission | 命名空间强制安全标准 | 必做 |
| Lab 9 集群安全加固 | 证书续期 + etcd 静态加密 | 必做 |
| Lab 10 API Server 审计日志（推荐） | 谁在何时做了什么 | 推荐 |
| Lab 11 PSA 三动作对比（推荐） | enforce/audit/warn 差异（v1.38） | 推荐 |
| Lab 12 kubectl auth can-i（推荐） | 权限自检命令 | 推荐 |
| Lab 13 ValidatingAdmissionPolicy（CEL 原生准入校验）（推荐） | 原生 CEL 表达式拦截违规变更（v1.38 GA） | 推荐 |

## Lab 1 查看 Kubernetes 证书目录

> **目标**：认识 master 节点上的证书体系——CA 根证书、各组件证书、etcd 证书、admin.conf 认证文件。
> **验证概念**：Kubernetes 用 **X.509 证书做双向认证**：`ca.crt/ca.key` 是集群的**信任根**，所有组件证书（apiserver、kubelet、etcd 等）都由它签发；apiserver 校验客户端证书时，只认“由 ca 签发的证书”——这就是 Lab 2 里给用户签发证书的原理。

查看 master 的证书

```bash
cd /etc/kubernetes/pki/
```

```bash
ls
```

```text
root@node1:/etc/kubernetes/pki# ls
apiserver.crt              apiserver.key                 ca.crt  front-proxy-ca.crt      front-proxy-client.key
apiserver-etcd-client.crt  apiserver-kubelet-client.crt  ca.key  front-proxy-ca.key      sa.key
apiserver-etcd-client.key  apiserver-kubelet-client.key  etcd    front-proxy-client.crt  sa.pub
```

> ℹ️ **观察点（ls 分类看三组）**
> - **CA 对**：`ca.crt`（证书）+ `ca.key`（私钥）——信任根，其余证书都由它签发（注意 `ca.key` 必须严格保密）
> - **apiserver 相关**：`apiserver.crt/key`、`apiserver-kubelet-client.crt/key`、`apiserver-etcd-client.crt/key`——apiserver 对外服务、访问 kubelet、访问 etcd 各自一对
> - **其他**：`front-proxy-*`（聚合 API 代理）、`sa.key/sa.pub`（SA token 签名）、`etcd/` 子目录（etcd 集群证书）


`ca.crt` 是 ca 的自签名证书，`ca.key` 是验证 key，其他各个组件分别持有的 crt 和 key 也在这个目录中

查看ca.crt

```bash
cat /etc/kubernetes/pki/ca.crt
```

对ca.crt进行base64转码

```bash
cat /etc/kubernetes/pki/ca.crt | base64 -w0
```

```text
root@node1:/etc/kubernetes/pki# cat /etc/kubernetes/pki/ca.crt
-----BEGIN CERTIFICATE-----
MIIC/jCCAeagAwIBAgIBADANBgkqhkiG9w0BAQsFADAVMRMwEQYDVQQDEwprdWJl
...
-----END CERTIFICATE-----
root@node1:/etc/kubernetes/pki# cat /etc/kubernetes/pki/ca.crt | base64 -w0
LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUMvakNDQWVhZ0F3SUJBZ0lCQURBTkJna3Foa2lHOXcwQkFRc0ZBREFWTVJNd0VRWURWUVFERXdwcmRXSmwK...
```

> ℹ️ **观察点（base64 转码的意义）**
> `cat ca.crt` 看到的是 PEM 格式（`-----BEGIN CERTIFICATE-----`），`base64 -w0` 转成**单行 base64 字符串**——**kubeconfig 里存的证书就是这个格式**（下一步对比 admin.conf 验证）。


对比一下两部分的显示

查看etcd证书

```bash
cd etcd/
ls
```

```text
root@node1:/etc/kubernetes/pki/etcd# ls
ca.crt  ca.key  healthcheck-client.crt  healthcheck-client.key  peer.crt  peer.key  server.crt  server.key
```

> ℹ️ **观察点**
> etcd 有**自己独立的 CA**（`ca.crt/ca.key`）+ 三类证书：`server`（etcd 对外服务）、`peer`（etcd 节点间通信）、`healthcheck-client`（健康检查）——etcd 集群内部自成一套 PKI。


此处存放的是etcd和其他各个组件进行通讯用的证书

查看admin.conf 认证文件架构

```bash
cat /etc/kubernetes/admin.conf
```

> ℹ️ **观察点（admin.conf = 集群管理员 kubeconfig）**
> - `certificate-authority-data`——**就是刚才 base64 转码的 ca.crt**（对比验证：同一串字符），客户端用它校验 apiserver 身份
> - `client-certificate-data / client-key-data`——管理员自己的证书（由 ca 签发的 `kubernetes-admin`），客户端用它向 apiserver 证明身份
> - 这就是 kubeconfig 的“双向信任”：**CA 校验服务器 + 客户端证书证明自己**


特别关注证书验证数据certificate-authority-data部分，和之前解码的ca.crt进行对比

**清理**

> 本 Lab 为纯只读查看操作，无集群资源残留。

---

## Lab 2 生成用户证书及配置文件

> **目标**：用 openssl 让集群 CA 签发一个**用户证书**（train），写入 kubeconfig 生成新上下文，体验“能认证但没权限”（Forbidden）。
> **验证概念**：① **kubeconfig 三段式**：`cluster`（连哪）+ `user`（我是谁）+ `context`（两者组合）；② **客户端证书认证**：apiserver 用 ca.crt 校验 train.crt 的签名与 CN，通过即认证成功；③ **认证 ≠ 授权**：train 能通过认证（身份有效），但没有任何 RBAC 权限，访问被 Forbidden 拒绝（Lab 4 才授权）。

切换目录

```bash
cd /root/.kube/
```

生成用户key

```bash
openssl genrsa -out train.key 2048
```

基于key生成csr

```bash
openssl req -new -key train.key -out train.csr -subj "/CN=train/O=cloudzun"
```

向ca提交csr生成证书

```bash
openssl x509 -req -in train.csr -CA /etc/kubernetes/pki/ca.crt -CAkey /etc/kubernetes/pki/ca.key -CAcreateserial -out train.crt -days 500
```

> 📝 **配置要点（openssl 三步签发用户证书）**
> - `openssl genrsa`——生成用户私钥 `train.key`（2048 位）
> - `openssl req -subj "/CN=train/O=cloudzun"`——生成证书签名请求：**`CN`（Common Name）= 用户名**，`O`（Organization）= 用户组（apiserver 认证时 CN 即用户名、O 即组名，后面 RBAC 按它匹配）
> - `openssl x509 -req`——**用集群 CA（ca.crt/ca.key）签发**证书：`-CAcreateserial` 生成序列号文件、`-days 500` 有效期。这一步相当于“管理员盖章”，签完 train 就拥有了被集群信任的证书


查看证书和key文件

```bash
ls
```

```text
root@node1:~/.kube# openssl genrsa -out train.key 2048
Generating RSA private key, 2048 bit long modulus (2 primes)
.......................................................................+++++
e is 65537 (0x010001)
root@node1:~/.kube# openssl req -new -key train.key -out train.csr -subj "/CN=train/O=cloudzun"
root@node1:~/.kube# openssl x509 -req -in train.csr -CA /etc/kubernetes/pki/ca.crt -CAkey /etc/kubernetes/pki/ca.key -CAcreateserial -out train.crt -days 500
Signature ok
subject=CN = train, O = cloudzun
Getting CA Private Key
root@node1:~/.kube# ls
cache  config  train.crt  train.csr  train.key
```

> ℹ️ **观察点**
> 生成三个文件 `train.key`（私钥）、`train.csr`（请求）、`train.crt`（**签发后的证书**）；`Signature ok` + `subject=CN = train, O = cloudzun`——CA 签名成功，用户身份是 `train`（组 cloudzun）。


备份

```bash
cp config config.bak
```

> 说明：先备份原始 kubeconfig（后续命令会往里追加），实验结束用 `cp config.bak config` 还原。

使用命令行创建配置文件

```bash
kubectl config set-credentials train --client-certificate=train.crt  --client-key=train.key
```

> 📝 **配置要点（kubeconfig 写入 user 段）**
> - `set-credentials train`——在 kubeconfig 里新增一个名为 `train` 的 **user 条目**
> - `--client-certificate=train.crt --client-key=train.key`——把刚才签发的证书/私钥**填进这个 user**（kubectl 会读取文件内容，base64 后写入 `client-certificate-data` 字段）


查看config文件

```bash
nano config
```

确认train的证书和密钥都被填充进来

设置上下文

```bash
kubectl config set-context train@kubernetes --cluster=kubernetes --user=train
```

> 📝 **配置要点（kubeconfig 写入 context 段）**
> `set-context train@kubernetes --cluster=kubernetes --user=train`——把 **user（train）+ cluster（kubernetes）组合成上下文** `train@kubernetes`。命名习惯 `用户@集群`，与 `kubernetes-admin@kubernetes` 一致。


查看config文件

```bash
nano config
```

确认train的上下文被填充进来

查看当前上下文

```bash
kubectl config current-context
```

查看所有上下文

```bash
kubectl config get-contexts
```

```text
root@node1:~/.kube# kubectl config get-contexts
CURRENT   NAME                          CLUSTER      AUTHINFO           NAMESPACE
*         kubernetes-admin@kubernetes   kubernetes   kubernetes-admin
          train@kubernetes              kubernetes   train
```

有星标的是当前上下文

查看config命令行帮助

```bash
kubectl config --help
```

```text
root@node1:~/.kube# kubectl config --help
Modify kubeconfig files using subcommands like "kubectl config set current-context my-context"

 The loading order follows these rules:

  1.  If the --kubeconfig flag is set, then only that file is loaded. The flag may only be set once and no merging takes
place.
  2.  If $KUBECONFIG environment variable is set, then it is used as a list of paths (normal path delimiting rules for
your system). These paths are merged. When a value is modified, it is modified in the file that defines the stanza. When
a value is created, it is created in the first file that exists. If no files in the chain exist, then it creates the
last file in the list.
  3.  Otherwise, ${HOME}/.kube/config is used and no merging takes place.

Available Commands:
  current-context Display the current-context
  delete-cluster  Delete the specified cluster from the kubeconfig
  delete-context  Delete the specified context from the kubeconfig
  delete-user     Delete the specified user from the kubeconfig
  get-clusters    Display clusters defined in the kubeconfig
  get-contexts    Describe one or many contexts
  get-users       Display users defined in the kubeconfig
  rename-context  Rename a context from the kubeconfig file
  set             Set an individual value in a kubeconfig file
  set-cluster     Set a cluster entry in kubeconfig
  set-context     Set a context entry in kubeconfig
  set-credentials Set a user entry in kubeconfig
  unset           Unset an individual value in a kubeconfig file
  use-context     Set the current-context in a kubeconfig file
  view            Display merged kubeconfig settings or a specified kubeconfig file

Usage:
  kubectl config SUBCOMMAND [options]

Use "kubectl <command> --help" for more information about a given command.
Use "kubectl options" for a list of global command-line options (applies to all commands).
```

可以看到有删除重命名上下文的命令（delete-context / rename-context / use-context 等），多上下文管理就靠这些子命令

切换上下文

```bash
kubectl config use-context train@kubernetes
```

在当前上下文中尝试执行一些命令行操作

```bash
kubectl get pods
```

```bash
kubectl explain pods
```

```text
root@node1:~/.kube# kubectl config use-context train@kubernetes
Switched to context "train@kubernetes".
root@node1:~/.kube# kubectl get pods
Error from server (Forbidden): pods is forbidden: User "train" cannot list resource "pods" in API group "" in the namespace "default"
root@node1:~/.kube# kubectl explain pods
KIND:     Pod
VERSION:  v1

DESCRIPTION:
     Pod is a collection of containers that can run on a host. This resource is
     created by clients and scheduled onto hosts.

FIELDS:
   apiVersion   <string>
     APIVersion defines the versioned schema of this representation of an
     object. Servers should convert recognized schemas to the latest internal
     value, and may reject unrecognized values.
   kind <string>
     Kind is a string value representing the REST resource this object
     represents. Servers may infer this from the endpoint the client submits
     requests to. Cannot be updated. In CamelCase.
   metadata     <Object>
     Standard object's metadata.
   spec <Object>
     Specification of the desired behavior of the pod.
   status       <Object>
     Most recently observed status of the pod.
```

> ℹ️ **观察点（认证成功 + 授权失败，教学核心）**
> - `Switched to context "train@kubernetes"`——上下文切换成功
> - `kubectl get pods` → **`Forbidden`**：报错点名 `User "train" cannot list resource "pods"`——**注意报错里能认出 User "train"**，说明**认证通过了**（服务器识别了你的身份），只是**没有任何授权**（RBAC 权限），被拒绝
> - `kubectl explain pods` → 正常返回——因为 explain 只读**本地 schema 缓存**（不需要集群授权），与 get 形成对照
> - 结论：**认证（你是谁）与授权（你能干啥）是两件事**——Lab 4 给 train 授权后就通了


如果遇到报错，可能需要复制.crt和.key文件到 /root/.kube/

> 🎯 **补充：官方推荐的证书签发方式（CSR API）**


上面用 `openssl x509 -CA` 手动签发是经典做法（CKA 也考）。Kubernetes 官方更推荐用 **CertificateSigningRequest（CSR API）**——把签名交给集群内的 controller-manager 完成，不需要在 master 上操作 ca.key：

```bash
# 1. 生成私钥和 csr（与上面相同）
openssl genrsa -out train.key 2048
openssl req -new -key train.key -out train.csr -subj "/CN=train/O=cloudzun"

# 2. 把 csr 内容 base64 后提交为 CSR 对象
cat <<EOF | kubectl apply -f -
apiVersion: certificates.k8s.io/v1
kind: CertificateSigningRequest
metadata:
name: train
spec:
request: $(cat train.csr | base64 -w0)   # 证书请求内容（base64）
signerName: kubernetes.io/kube-apiserver-client   # 指定签名者：apiserver 客户端证书
usages:
- client auth   # 用途：客户端认证
EOF

# 3. 管理员审批（approve）→ controller-manager 自动签发
kubectl certificate approve train

# 4. 取回证书并写进 kubeconfig
kubectl get csr train -o jsonpath='{.status.certificate}' | base64 -d > train.crt
kubectl config set-credentials train --client-certificate=train.crt --client-key=train.key
```

**对比**：openssl 方式由**管理员直接用 ca.key 签名**（一次性、适合教学）；CSR API 由**集群控制器签名**（审批留痕、ca.key 不出 master、适合生产）。两种方式产出的 train.crt 效果相同（都是 ca 签发的客户端证书），后续 RBAC 授权完全一样。


切换回上下文

```bash
kubectl config use-context kubernetes-admin@kubernetes
```

**清理**

```bash
kubectl config use-context kubernetes-admin@kubernetes
```

> 说明：train 上下文保留（Lab 4 授权后还要用）；只切回管理员上下文继续实验。

## Lab 3 创建 sa

> **目标**：创建 ServiceAccount（SA）并签发 token，把 token 写进 kubeconfig，用 SA 身份访问集群。
> **验证概念**：**SA 是给 Pod/程序用的“机器身份”**（对比 Lab 2 用户证书是给人用的）——SA 认证靠 **Bearer Token**（不是证书）；SA 的用户名格式固定为 `system:serviceaccount:<命名空间>:<名字>`（报错里能看到）；v1.24+ 用 `kubectl create token` **动态签发** token。

创建 lab 命名空间

```bash
kubectl create namespace lab
```

创建 sa

```bash
kubectl -n lab create serviceaccount lab-sa
```

定义 token 变量

> ⚠️ **生产避坑（v1.38 适配）**
> v1.24+ 中 ServiceAccount 不再自动创建 secret（`{.secrets[0].name}` 为空），需用 `kubectl create token` 动态签发（旧版方式见本 Lab 末尾说明）：


```bash
TOKEN=$(kubectl -n lab create token lab-sa)
```

> 📝 **配置要点**
> `kubectl create token lab-sa` 动态签发一个 **JWT Bearer Token**（默认 1 小时有效）；存进变量 `TOKEN` 供下一步写入 kubeconfig。**旧版**（v1.23 及以前）通过 SA 自动绑定的 secret 取 token：`TOKENNAME=kubectl -n lab get serviceaccount/lab-sa -o jsonpath='{.secrets[0].name}'` 然后 `TOKEN=kubectl -n lab get secret $TOKENNAME -o jsonpath='{.data.token}' | base64 --decode`。两者效果相同（都拿到 SA 的 bearer token），v1.38 用 `create token` 方式。


更新认证文件，增加 sa 的 token

```bash
kubectl config set-credentials lab-sa --token=$TOKEN
```

> 📝 **配置要点**
> 与 Lab 2 的 `set-credentials` 用法相同，只是认证凭据从“证书文件”换成“**token 字符串**”（`--token=$TOKEN`）——kubeconfig 的 user 段两种凭据都支持。


更新认证文件，增加sa的上下文

```bash
kubectl config set-context lab-sa@kubernetes --cluster=kubernetes --user=lab-sa
```

查看所有上下文

```bash
kubectl config get-contexts
```

```text
root@node1:~/.kube# kubectl config get-contexts
CURRENT   NAME                          CLUSTER      AUTHINFO           NAMESPACE
*         kubernetes-admin@kubernetes   kubernetes   kubernetes-admin
          lab-sa@kubernetes             kubernetes   lab-sa
          train@kubernetes              kubernetes   train
```

> ℹ️ **观察点**
> 现在有 **3 个上下文**：`kubernetes-admin`（管理员，当前带 `*`）、`train`（Lab 2 用户证书）、`lab-sa`（Lab 3 SA token）——kubeconfig 可以同时管理多种身份，用 `use-context` 切换。


切换上下文到sa

```bash
kubectl config use-context lab-sa@kubernetes
```

执行一些操作

```bash
kubectl get pod -A
```

```text
root@node1:~/.kube# kubectl get pod -A
Error from server (Forbidden): pods is forbidden: User "system:serviceaccount:lab:lab-sa" cannot list resource "pods" in API group "" at the cluster scope
```

> ℹ️ **观察点（SA 身份已生效）**
> - 报错里的用户名是 **`system:serviceaccount:lab:lab-sa`**——SA 的标准用户名格式（`system:serviceaccount:<ns>:<name>`），证明 token 认证通过、身份是 lab 命名空间的 lab-sa
> - 同样 `Forbidden`——SA 也还没有任何权限（Lab 5 才给 lab-sa 授权）


切换回上下文

```bash
kubectl config use-context kubernetes-admin@kubernetes
```

**清理**

```bash
kubectl config use-context kubernetes-admin@kubernetes
```

> 说明：lab-sa 上下文保留（Lab 5 授权后还要用），只切回管理员。lab 命名空间也保留（Lab 5 继续使用）。

## Lab 4 给用户授权

> **目标**：用 ClusterRoleBinding 给用户 train 绑定角色（先体验内置 cluster-admin，再自己写一个 Role），让 train 从“认证通过但 Forbidden”变成“有权限”。
> **验证概念**：**RBAC 三要素**：`Subject`（谁：User/Group/ServiceAccount）+ `Role/ClusterRole`（权限集合）+ `Binding`（把谁和哪个权限绑一起）——`ClusterRoleBinding` 绑出的权限**全集群生效**，`RoleBinding` 只在一个命名空间生效（Lab 5 讲）。内置角色 `view`（只读）/`edit`（可写）/`admin`（命名空间全权）/`cluster-admin`（集群全权）。

查看clusterroles角色

```bash
kubectl get clusterroles -o wide
```

```text
root@node1:~/.kube# kubectl get clusterroles -o wide
NAME                                   CREATED AT
admin                                  2022-04-23T02:51:44Z
calico-node                            2022-04-23T02:52:24Z
cluster-admin                          2022-04-23T02:51:44Z
edit                                   2022-04-23T02:51:44Z
ingress-nginx                          2022-12-21T11:19:28Z
kubeadm:get-nodes                      2022-04-23T02:51:46Z
system:aggregate-to-admin              2022-04-23T02:51:44Z
system:aggregate-to-edit               2022-04-23T02:51:44Z
system:aggregate-to-view               2022-04-23T02:51:44Z
system:certificates.k8s.io:...         2022-04-23T02:51:44Z
system:controller:*                    2022-04-23T02:51:44Z
system:coredns                         2022-04-23T02:51:46Z
system:kube-scheduler                  2022-04-23T02:51:44Z
system:node                            2022-04-23T02:51:44Z
view                                   2022-04-23T02:51:44Z
（其余 system:* 系统角色已省略，输出很长）
```

> ℹ️ **观察点（clusterroles 列表，已精简）**
> - **内置用户角色**（最常用）：`cluster-admin`（集群全权）、`admin`（命名空间全权）、`edit`（可读写）、`view`（只读）——教学/日常授权优先用这些
> - **`system:*` 系统角色**：给 kubelet、各 controller、coredns 等系统组件用的，**不要手动绑定给用户**
> - 非 `system:` 前缀的 `calico-*`、`ingress-nginx`（历史集群实录；v1.38 新集群主线为 `envoy-gateway-*`，详见 [实验 07](07-network-and-service.md)）等是组件安装时自带的自定义角色


查看 role 的定义

```bash
kubectl get -o yaml clusterrole view
```

```bash
kubectl get -o yaml clusterrole edit
```

> ℹ️ **观察点（内置角色内部结构）**
> `kubectl get -o yaml clusterrole view` 能看到角色的 `rules` 段——`apiGroups`（API 组）+ `resources`（资源）+ `verbs`（操作，如 get/list/watch）组成的**权限矩阵**。内置角色就是一组 rules 的集合，下面我们自己写一个同样结构的。


**补充：自定义 Role（CKA 必考）**

> 内置角色不够用时，自己写 Role/ClusterRole——核心是 **`rules` 三段式：`apiGroups` + `resources` + `verbs`**：

```bash
nano dev-role.yaml
```

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: dev-role
  namespace: default   # Role 只在本命名空间生效（ClusterRole 则无 namespace 字段，全集群）
rules:
- apiGroups: [""]              # "" 表示核心组（pods/services 等，不带 group 前缀）
  resources: ["pods"]          # 资源名（复数）
  verbs: ["get", "list", "watch"]   # 允许的操作
- apiGroups: ["apps"]
  resources: ["deployments"]
  verbs: ["get", "list", "create", "update", "delete"]
```

> 📝 **配置要点（rules 的字段含义）**
> - `apiGroups`：API 组——核心资源（Pod/Service）用 `""`，`apps` 组（Deployment/StatefulSet）用 `["apps"]`，不确定时 `kubectl explain pod.apiVersion` 或 `kubectl api-resources` 查（实验 01 学过）
> - `resources`：资源名**复数**（pods、deployments、services）；`verbs` 常用 `get/list/watch/create/update/patch/delete`
> - `kind: Role` + `namespace` = **命名空间内生效**；`kind: ClusterRole`（无 namespace）= 全集群生效


创建并绑定给 train：

```bash
kubectl apply -f dev-role.yaml
kubectl create rolebinding train-dev --role=dev-role --user=train -n default
```

> 说明：`--role=dev-role` 引用刚创建的 Role、`--user=train` 绑定用户、`-n default` 绑定在 default 命名空间（RoleBinding 必须带命名空间）。train 现在可以在 default 命名空间查看 Pod、管理 Deployment（下面再用 cluster-admin 绑定体验“最高权限”，两者不冲突）。

通过设置 clusterrolebinding 给 train 授予最高权限

```bash
kubectl create clusterrolebinding train@cluster-admin --user=train --clusterrole=cluster-admin
```

> 📝 **配置要点（ClusterRoleBinding）**
> - `--clusterrole=cluster-admin`——绑定内置**集群最高权限**角色
> - `--user=train`——授权对象是用户 train（注意不是 `--serviceaccount`，那是给 SA 用的，Lab 5 对比）
> - 与刚才的 RoleBinding 对比：**ClusterRoleBinding 无命名空间概念**（全集群生效），RoleBinding 限命名空间


切换到 train 上下文，执行一些操作

```bash
kubectl config use-context train@kubernetes
```

```bash
kubectl get pods -A -o wide
```

```text
root@node1:~/.kube# kubectl config use-context train@kubernetes
Switched to context "train@kubernetes".
root@node1:~/.kube# kubectl get pods -A -o wide
NAMESPACE       NAME                                        READY   STATUS    RESTARTS      AGE    IP               NODE
default         katacoda-daemonsets-5l28c                   1/1     Running   0             28m    10.244.104.39    node2
default         katacoda-daemonsets-vkrpj                   1/1     Running   0             28m    10.244.166.137   node1
ingress-nginx   ingress-nginx-controller-76d86f9848-8r5jq   1/1     Running   0             95m    192.168.0.13    node3
kube-system     calico-node-57snh                           1/1     Running   1 (37d ago)   243d   192.168.0.12    node2
kube-system     etcd-node1                                  1/1     Running   1 (37d ago)   243d   192.168.0.11    node1
kube-system     kube-apiserver-node1                        1/1     Running   1 (37d ago)   243d   192.168.0.11    node1
（其余 Pod 已省略）
```

> ℹ️ **观察点（授权生效的瞬间）**
> 同一个 train，Lab 2 里 `get pods` 报 `Forbidden`，现在 **`get pods -A` 成功列出所有命名空间的 Pod**——cluster-admin 绑定生效。**授权是即时生效的**，不需要重启任何组件。


查看 clusterrolebinding

```bash
kubectl get clusterrolebinding
```

```bash
kubectl describe clusterrolebinding train@cluster-admin
```

```bash
kubectl get clusterrolebinding train@cluster-admin -o yaml
```

```text
root@node1:~/.kube# kubectl get clusterrolebinding train@cluster-admin -o yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: train@cluster-admin
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: cluster-admin
subjects:
- apiGroup: rbac.authorization.k8s.io
  kind: User
  name: train
```

> ℹ️ **观察点（binding 的 yaml 结构）**
> `roleRef`（引用哪个角色：cluster-admin）+ `subjects`（授权给谁：`kind: User, name: train`）——**RBAC 三要素在 yaml 里一目了然**：用 Binding 把 Role 和 Subject 关联起来。`kind: User` 对应 Lab 2 的证书用户；SA 授权时这里是 `kind: ServiceAccount`（Lab 5 对比）。


切换回上下文

```bash
kubectl config use-context kubernetes-admin@kubernetes
```

**清理**

```bash
kubectl delete rolebinding train-dev -n default
kubectl delete -f dev-role.yaml
```

> 说明：删掉自定义 RoleBinding/Role（自定义实验的产物）。train 的 cluster-admin 绑定与上下文保留（Lab 6 不用 train，可留作后续实验；如需彻底还原：`kubectl delete clusterrolebinding train@cluster-admin` 并用 Lab 2 的 `config.bak` 还原 kubeconfig）。

## Lab 5 给 sa 授权

> **目标**：用 RoleBinding 给 lab 命名空间的 SA（lab-sa）授予**命名空间内**的只读权限，验证“跨命名空间失败、本命名空间成功”。
> **验证概念**：**RoleBinding 是命名空间级的绑定**——它把 `view`（ClusterRole）绑给 lab-sa，但只在 **lab 命名空间**生效：lab-sa 能看 lab 里的资源，看其他命名空间仍然 Forbidden（对比 Lab 4 的 ClusterRoleBinding 全集群生效）。

通过创建角色绑定给 lab-sa 授予 lab 命名空间的查看权限

```bash
kubectl create rolebinding lab-sa --clusterrole=view --serviceaccount=lab:lab-sa -n lab
```

> 📝 **配置要点（与 Lab 4 的对比是关键）**
> - `--serviceaccount=lab:lab-sa`——授权对象是 **SA**（格式 `命名空间:SA名`），对比 Lab 4 的 `--user=train`（User）
> - `--clusterrole=view` + `-n lab`——绑定内置只读角色，**限定在 lab 命名空间**（RoleBinding 必须带 `-n`）
> - 为什么用 ClusterRole 却只在一个命名空间生效？——**RoleBinding 引用 ClusterRole 时，权限范围被限制在 RoleBinding 自己的命名空间**


切换上下文到 sa

```bash
kubectl config use-context lab-sa@kubernetes
```

执行一些操作

```bash
kubectl get pod -A
```

```text
root@node1:~/.kube# kubectl get pod -A
Error from server (Forbidden): pods is forbidden: User "system:serviceaccount:lab:lab-sa" cannot list resource "pods" in API group "" at the cluster scope
```

> ℹ️ **观察点**
> `get pod -A`（跨命名空间）**依然 Forbidden**——RoleBinding 只在 lab 命名空间生效，SA 没有集群范围的权限（`at the cluster scope`）。这正好说明 RoleBinding 与 ClusterRoleBinding 的差别。


失败依旧

在自己地盘里看看

```bash
kubectl get pod -n lab
```

```text
root@node1:~/.kube# kubectl get pod -n lab
No resources found in lab namespace.
```

> ℹ️ **观察点**
> `get pod -n lab`（自己的命名空间）**成功**——`No resources found` 说明请求被允许了（只是 lab 里还没有 Pod）。**同一身份：跨命名空间被拒、本命名空间放行**，RoleBinding 的作用范围一目了然。


切换回上下文

```bash
kubectl config use-context kubernetes-admin@kubernetes
```

查看lab命名空间的rolebinding

```bash
kubectl get rolebinding -n lab
```

```bash
kubectl get -o yaml rolebinding lab-sa -n lab
```

```bash
kubectl describe rolebindings lab-sa -n lab
```

```text
root@node1:~/.kube# kubectl get rolebinding -n lab
NAME     ROLE               AGE
lab-sa   ClusterRole/view   90s
root@node1:~/.kube# kubectl get -o yaml rolebinding lab-sa -n lab
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: lab-sa
  namespace: lab
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: view
subjects:
- kind: ServiceAccount
  name: lab-sa
  namespace: lab
root@node1:~/.kube# kubectl describe rolebindings lab-sa -n lab
Name:         lab-sa
Role:
  Kind:  ClusterRole
  Name:  view
Subjects:
  Kind            Name    Namespace
  ----            ----    ---------
  ServiceAccount  lab-sa  lab
```

> ℹ️ **观察点（与 Lab 4 的 yaml 逐字段对比）**
> - `subjects.kind: ServiceAccount`——授权对象是 **SA**（Lab 4 是 `User`）
> - `metadata.namespace: lab` + `roleRef.kind: ClusterRole`——**RoleBinding（命名空间级）引用 ClusterRole（集群级角色）**，生效范围 = 命名空间
> - 对照记忆：**Binding 的类型决定生效范围**（RoleBinding=命名空间，ClusterRoleBinding=全集群），**Role 的类型决定权限内容**


**清理**

```bash
kubectl delete ns lab
cp config.bak config
```

> 说明：删除 lab 命名空间（连带 lab-sa、rolebinding 一并清除）；**用 Lab 2 的备份还原 kubeconfig**——删掉 train/lab-sa 上下文和 token，恢复初始管理员状态。注意：train 的 cluster-admin 绑定还在集群里，如不需要一并删除：`kubectl delete clusterrolebinding train@cluster-admin`。

## Lab 6 综合演练：安装 Web UI（Headlamp）并用 SA/Token 登录

> **目标**：把本章学过的知识串成完整链路——使用 **Helm v4** 安装 Kubernetes SIG UI 官方推荐的集群 Web 界面 **Headlamp**（替代已归档的 `kubernetes-dashboard`），创建 SA、用 ClusterRoleBinding 赋权、签发 Token，**用 Token 登录图形化管理界面**。
> **验证概念**：这是 Lab 3（SA + `create token`）+ Lab 4（`ClusterRoleBinding` 授权）的**综合应用**：Web UI 登录的本质就是“**认证（Token 证明你是谁）+ 授权（RBAC 决定你能干啥）**”——浏览器输入 Token 的一瞬间，走的正是本章前 4 个 Lab 的机制。

> ⚠️ **版本演进：Headlamp 替代已归档的 Kubernetes Dashboard（2026-01）**
> 社区 `kubernetes/dashboard` 仓库已于 **2026 年 1 月 21 日正式归档**，原 Helm 仓库 `https://kubernetes.github.io/dashboard/` 返回 **404**，不再维护。Kubernetes 官方文档与 SIG UI 现已全面推荐继任项目 **Headlamp**（`https://kubernetes-sigs.github.io/headlamp/`，支持集群内 Helm 部署或桌面端直连 kubeconfig，天然遵循标准 RBAC 与 ServiceAccount Token 认证）。本实验已于 2026-12 在 Kubernetes v1.38.0 + **Helm v4.3.3** 集群实测通过。


安装 Helm v4（官方脚本，安装最新稳定版；**Helm v3 将于 2027 年 2 月 EOL**，详见 [实验 13](13-helm-delivery.md)）：

```bash
curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-4 | bash
helm version
```

```text
version.BuildInfo{Version:"v4.3.3", GitCommit:"cd79a8946f4c14b5c153fe988f14d0b2fe32f11c", GitTreeState:"clean", GoVersion:"go1.27.4", KubeClientVersion:"v1.37"}
```

通过官方 Helm Chart 部署 Headlamp（幂等安装至 `headlamp` 命名空间）：

```bash
helm repo add headlamp https://kubernetes-sigs.github.io/headlamp/
helm repo update
helm upgrade --install my-headlamp headlamp/headlamp \
  --create-namespace --namespace headlamp \
  --wait --timeout 90s
```

```text
"headlamp" has been added to your repositories
Update Complete. ⎈Happy Helming!⎈
NAME: my-headlamp
LAST DEPLOYED: Mon Dec 28 06:05:48 2026
NAMESPACE: headlamp
STATUS: deployed
REVISION: 1
DESCRIPTION: Install complete
```

> ℹ️ **观察点**
> `helm version` 输出 `v4.3.3`——Helm v4 就绪。`helm upgrade --install` 是幂等安装（有则升级、无则安装），`--wait` 在 Helm v4 中默认基于 `kstatus` 状态机等待 Pod 就绪。


查看 Pod 与 Service 状态，并按需将 Service 改为 NodePort 对外暴露：

```bash
kubectl -n headlamp get pods,svc
# 若需从集群外浏览器访问，可将 Service 改为 NodePort（也可在本地用 kubectl port-forward 访问）：
kubectl -n headlamp patch svc my-headlamp -p '{"spec":{"type":"NodePort"}}'
kubectl -n headlamp get svc my-headlamp
```

```text
NAME                               READY   STATUS    RESTARTS   AGE
pod/my-headlamp-7fd55b44d9-hfdqv   1/1     Running   0          6s

NAME                  TYPE        CLUSTER-IP       EXTERNAL-IP   PORT(S)   AGE
service/my-headlamp   ClusterIP   10.107.141.155   <none>        80/TCP    7s
```

验证 Headlamp Web 页面已正常响应：

```bash
HL_IP=$(kubectl -n headlamp get svc my-headlamp -o jsonpath='{.spec.clusterIP}')
curl -sI "http://${HL_IP}/" | head -n 5
curl -s "http://${HL_IP}/" | grep -o '<title>[^<]*</title>'
```

```text
HTTP/1.1 200 OK
Accept-Ranges: bytes
Cache-Control: no-cache
Content-Length: 4557
Content-Type: text/html; charset=utf-8
<title>Headlamp</title>
```

**下面的步骤就是本章的核心：创建登录身份（复用 Lab 3/4 的知识）**

创建专用 ServiceAccount 并授予最小权限（生产推荐 `view` 只读角色；实验管理视图可按需绑定 `cluster-admin`）：

```bash
kubectl -n headlamp create serviceaccount headlamp-viewer
kubectl create clusterrolebinding headlamp-viewer \
  --clusterrole=view \
  --serviceaccount=headlamp:headlamp-viewer
```

> 📝 **配置要点（SA + RBAC 两步，与 Lab 3/4 完全一致）**
> - Headlamp 默认**不自动创建高权限 ClusterRoleBinding**——这比老旧教程随手绑 `cluster-admin` 安全得多。
> - 绑定 `view` 角色后，登录界面可查看各命名空间的 Pod/Deployment/Service，但无法读取 Secret 或删除资源；若需演示管理员写操作，可将 `--clusterrole=view` 改为 `--clusterrole=cluster-admin`。


查看该 SA 并签发短期动态 Token（v1.24+ 不再自动创建长期 Token Secret，`Tokens: <none>` 为正常现象）：

```bash
kubectl -n headlamp describe sa headlamp-viewer
kubectl -n headlamp create token headlamp-viewer --duration=1h
```

```text
eyJhbGciOiJSUzI1NiIs...（完整 RS256 JWT，长度约 950 字符，有效期 1 小时）
```

> ℹ️ **观察点（登录与回顾）**
> - 浏览器打开 `http://<任一节点IP>:<NodePort>/`（或执行 `kubectl -n headlamp port-forward svc/my-headlamp 8080:80` 后访问 `http://localhost:8080`），粘贴以 `eyJ` 开头的 JWT Token 即可登录 Headlamp。
> - **回顾本章**：这个 Token 之所以能登录并受限于只读权限，正是 Lab 3（SA + `create token` 认证）+ Lab 4（`ClusterRoleBinding` 授权）机制在背后工作。


**清理**

> Headlamp 可保留用于后续章节可视化查看集群；如确需卸载：

```bash
kubectl delete clusterrolebinding headlamp-viewer
helm uninstall my-headlamp -n headlamp
kubectl delete ns headlamp
```

> 说明：`helm uninstall` 卸载 Headlamp 的 Deployment 与 Service，同时删除 `ClusterRoleBinding` 和 `headlamp` 命名空间（连带清理 SA）。

## Lab 7 SecurityContext 安全上下文

> **目标**：用 `securityContext` 给容器“降权”——以非 root 用户运行、只读根文件系统、丢弃危险能力（capabilities），并对比降权前后的权限差异。
> **验证概念**：**容器默认以 root 身份运行**（宿主机的 root 权限过大，一旦被攻破危害极大）。`securityContext` 是容器/Pod 的“安全设置区”：`runAsUser`（以哪个 UID 运行）、`readOnlyRootFilesystem`（根文件系统只读）、`capabilities`（Linux 能力：`drop ALL` 丢弃全部、`add` 按需添加）。这是容器安全加固的第一步（配合 Lab 8 PSA 强制执行）。

先看基线：默认 Pod 以 root 运行

```bash
kubectl run whoami --image=busybox --command -- sleep 3600
```

```bash
kubectl exec -it whoami -- whoami
```

```text
root@node1:~# kubectl exec -it whoami -- whoami
root
```

> ℹ️ **观察点（基线）**
> 容器内 `whoami` 返回 **`root`**——默认情况下容器以 root 运行（容器内的 root 与宿主机 root 共享内核权限，有逃逸风险）。这就是下面要加固的“默认状态”。


使用范例创建加固 Pod

```bash
nano secured-pod.yaml
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: secured-pod
spec:
  securityContext:              # Pod 级安全上下文（作用于所有容器）
    runAsNonRoot: true          # 强制非 root 运行（UID 为 0 则拒绝启动）
    runAsUser: 1000             # 以 UID 1000 运行（非特权用户）
  containers:
  - name: busybox
    image: busybox
    command: ["/bin/sh", "-c", "sleep 3600"]
    securityContext:            # 容器级安全上下文（只作用于本容器）
      readOnlyRootFilesystem: true   # 根文件系统只读（/ 不能写）
      capabilities:
        drop: ["ALL"]           # 丢弃全部 Linux 能力（最严格）
```

> 📝 **配置要点（securityContext 两级设置）**
> - **Pod 级**（`spec.securityContext`）：对 Pod 内所有容器生效——`runAsNonRoot: true`（UID=0 直接拒绝启动）+ `runAsUser: 1000`（指定运行用户）
> - **容器级**（`spec.containers[].securityContext`）：只对本容器生效——`readOnlyRootFilesystem: true`（容器根目录只读，防止写入恶意文件）、`capabilities.drop: ["ALL"]`（丢弃全部能力，如 NET_ADMIN/SYS_ADMIN 等危险项）
> - 生产常用组合：`drop: ["ALL"]` + `add: ["NET_BIND_SERVICE"]`（只保留绑定低端口的能力）


创建并验证

```bash
kubectl apply -f secured-pod.yaml
```

```bash
kubectl describe pod secured-pod
```

```bash
kubectl exec -it secured-pod -- id
```

```bash
kubectl exec -it secured-pod -- touch /test.txt
```

```text
root@node1:~# kubectl apply -f secured-pod.yaml
pod/secured-pod created
root@node1:~# kubectl exec -it secured-pod -- id
uid=1000(1000) gid=1000(1000) groups=1000(1000)
root@node1:~# kubectl exec -it secured-pod -- touch /test.txt
touch: /test.txt: Read-only file system
```

> ℹ️ **观察点（降权生效）**
> - `id` 显示 **`uid=1000`**——容器以非 root 用户运行（对比基线 Pod 的 `root`）
> - `touch /test.txt` 报 **`Read-only file system`**——根文件系统只读生效，攻击者无法在容器内落盘
> - describe pod 的 `Containers` 段能看到 `Security Context` 配置（runAsUser 1000、readOnlyRootFilesystem true、capabilities drop）


**清理**

清理两个实验 Pod

```bash
kubectl delete pod whoami
kubectl delete -f secured-pod.yaml
```

> 说明：SecurityContext 只是“Pod 自己声明安全要求”；**如何强制所有 Pod 都必须安全？**——用命名空间的 Pod Security 标准（Lab 8）。

## Lab 8 Pod Security Admission（PSA）

> **目标**：给命名空间打**安全标准标签**（baseline），强制该命名空间内所有 Pod 必须满足安全要求，验证违规 Pod 创建被拒。
> **验证概念**：**Pod Security Admission（PSA）**是 v1.25+ 默认启用的准入控制器（取代已废弃的 PSP）。它定义了三个安全级别：**`privileged`**（无限制）/ **`baseline`**（最小限制，默认建议）/ **`restricted`**（最严格，对齐 Lab 7 的加固要求）；通过命名空间标签 `pod-security.kubernetes.io/enforce=<级别>` **强制实施**——违规 Pod 创建即被拒绝（Lab 7 的 SecurityContext 是“自觉”，PSA 是“强制”）。

创建演示命名空间并打 baseline 标签

```bash
kubectl create ns psa-demo
kubectl label ns psa-demo \
  pod-security.kubernetes.io/enforce=baseline \
  pod-security.kubernetes.io/enforce-version=v1.38
```

> 📝 **配置要点（PSA 通过命名空间标签控制，三个动作标签）**
> - `enforce`（强制）：违规 Pod **创建被拒**（本实验用这个）
> - `audit`（审计）：允许创建但记录审计日志
> - `warn`（警告）：允许创建但给用户警告
> - **baseline 禁止的内容**（最常见的）：`privileged` 容器、hostPath 卷、hostNetwork/hostPID/hostIPC、特权端口等；`restricted` 在此基础上还要求非 root、只读根文件系统、drop ALL（Lab 7 那套）


查看命名空间标签

```bash
kubectl get ns psa-demo -o yaml
```

```text
root@node1:~# kubectl get ns psa-demo -o yaml
apiVersion: v1
kind: Namespace
metadata:
  labels:
    kubernetes.io/metadata.name: psa-demo
    pod-security.kubernetes.io/enforce: baseline
    pod-security.kubernetes.io/enforce-version: v1.38
  name: psa-demo
```

> ℹ️ **观察点**
> 命名空间的 `labels` 里有 **`pod-security.kubernetes.io/enforce: baseline`**——准入控制器看到这个标签，就会按 baseline 标准检查该命名空间里所有 Pod 的创建请求。


创建违规 Pod（privileged：请求特权容器）

```bash
kubectl -n psa-demo run bad-pod --image=busybox --privileged --command -- sleep 3600
```

```text
root@node1:~# kubectl -n psa-demo run bad-pod --image=busybox --privileged --command -- sleep 3600
Error from server (Forbidden): pods "bad-pod" is forbidden: violates PodSecurity "baseline:latest": privileged (container "bad-pod" must not set securityContext.privileged=true)
```

> ℹ️ **观察点（PSA 拒绝，报错信息是教学重点，v1.38.0 实测确认）**
> - `violates PodSecurity "baseline:latest": privileged`——**明确告诉你违反了哪个级别、哪个规则**：baseline 级别的 `privileged` 规则（未显式指定 `enforce-version` 时默认显示 `latest`；显式固定为 `v1.38` 后在 v1.38.0 集群实测返回 `violates PodSecurity "restricted:v1.38": allowPrivilegeEscalation != false ..., unrestricted capabilities ..., runAsNonRoot != true ..., seccompProfile ...`）
> - `must not set securityContext.privileged=true`——特权容器被禁止（`--privileged` 会授予容器全部能力，与 Lab 7 的“最小权限”理念相反）
> - 与 LimitRange/ResourceQuota 的拒绝一样：**准入控制在创建时拦截，yaml 根本没进集群**


再试 hostPath 卷（baseline 同样禁止）

```bash
kubectl -n psa-demo apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: hostpath-pod
spec:
  containers:
  - name: busybox
    image: busybox
    command: ["sleep", "3600"]
  volumes:
  - name: host
    hostPath:
      path: /tmp
EOF
```

```text
root@node1:~# kubectl -n psa-demo apply -f - <<'EOF'
...
Error from server (Forbidden): pods "hostpath-pod" is forbidden: violates PodSecurity "baseline:hostPath": hostPath volumes are not allowed
```

> ℹ️ **观察点**
> `violates PodSecurity "baseline:hostPath"`——hostPath 卷也被拒绝（baseline 禁止把宿主机目录挂进容器）。**多试几次违规，就能摸清 baseline 的完整禁令清单**（privileged、hostPath、hostNetwork、hostPID、hostIPC…）。


创建合规 Pod（无任何特权）

```bash
kubectl -n psa-demo run good-pod --image=busybox --command -- sleep 3600
```

```text
root@node1:~# kubectl -n psa-demo run good-pod --image=busybox --command -- sleep 3600
pod/good-pod created
```

> ℹ️ **观察点**
> 普通 Pod（不申请特权、不用 hostPath）**创建成功**——`pod/good-pod created`。对比：**PSA 只拦“越界”的 Pod，正常业务 Pod 不受影响**。生产实践：测试/开发命名空间用 baseline，核心生产命名空间用 restricted。


**清理**

```bash
kubectl delete ns psa-demo
```

> 说明：删除命名空间（连带其中的 good-pod 与全部标签设置）。

## Lab 9 集群安全加固（证书续期与 etcd 静态加密）

> **目标**：检查并管理集群证书有效期，理解 etcd 静态加密与 kubelet 安全配置（对应教材第 13 章）。
> **验证概念**：集群安全的三道加固点——**证书**（kubeadm 签发的组件证书有有效期，过期集群瘫痪，需 `certs renew`）、**数据**（etcd 里的 Secret 默认明文存储，可配**静态加密** EncryptionConfiguration 落盘加密）、**节点**（kubelet 的认证授权模式）。

**① 检查证书有效期（只读安全）**

```bash
kubeadm certs check-expiration
```

```text
root@node1:~# kubeadm certs check-expiration
[check-expiration] Reading configuration from the cluster...
[check-expiration] FYI: You can look at this file with 'kubeadm certs renew --help'

CERTIFICATE                EXPIRES                  RESIDUAL TIME   CERTIFICATE AUTHORITY   EXTERNALLY MANAGED
admin.conf                 Aug 15, 2027 13:52 UTC   364d            ca                      no
apiserver                  Aug 15, 2027 13:52 UTC   364d            ca                      no
apiserver-etcd-client      Aug 15, 2027 13:52 UTC   364d            etcd-ca                 no
...
kubelet.conf               Aug 15, 2027 13:52 UTC   364d            ca                      no
```

> ℹ️ **观察点**
> 每个证书的 `EXPIRES`（到期时间）和 `RESIDUAL TIME`（剩余时间）——**默认有效期 1 年**。生产上要**提前续期**（剩余 <90 天就该处理），否则到期后组件互信失败、集群瘫痪。


**② 证书续期（可选实操；教学集群安全，生产需谨慎规划）**

```bash
# 续期全部证书
kubeadm certs renew all

# 续期后重启控制面静态 Pod（kubelet 会自动重建，证书生效）
# 如果 kubeconfig 也过期了，重新生成：
#   kubeadm init phase kubeconfig admin --config /etc/kubernetes/kubeadm-config.yaml
```

> ℹ️ **观察点**
> `certs renew all` 更新所有证书（到期时间顺延 1 年）。**注意**：续期后部分组件（kubelet 等）需要重启才能加载新证书；控制面静态 Pod 由 kubelet 自动重建。生产升级/续期流程见教材第 14 章。


**③ etcd 静态加密（数据落盘加密）**

```bash
# 查看 apiserver 当前是否启用加密（默认无 --encryption-provider-config）
grep encryption /etc/kubernetes/manifests/kube-apiserver.yaml || echo "未启用静态加密（默认状态）"
```

> 📝 **etcd 静态加密配置与实测验证**

**观察点**：默认情况下 etcd 里存的 **Secret 是明文**（base64 编码只是传输格式，不是加密）——能读 etcd 备份的人能看到所有密码。启用静态加密需要三件事（生产实操，本 Lab 讲配置）：

```yaml
# 1. 创建加密配置文件 /etc/kubernetes/enc/enc.yaml（aescbc 用随机密钥）
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
- resources: ["secrets"]
providers:
- aescbc:
keys:
- name: key1
secret: <32字节随机base64密钥>
- identity: {}   # 兜底：解密旧的未加密数据
```

```bash
# 2. 在 apiserver manifest 挂载并加参数（实测用 python3 修改更稳，避免 sed 插错位置）
#    - command 加：--encryption-provider-config=/etc/kubernetes/enc/enc.yaml
#    - volumeMounts 加：{name: enc, mountPath: /etc/kubernetes/enc, readOnly: true}
#    - volumes 加：{name: enc, hostPath: {path: /etc/kubernetes/enc, type: DirectoryOrCreate}}
# 3. apiserver 静态 Pod 自动重启生效；之后新写入的 Secret 落盘加密
```

**验证加密（实测命令）**：创建新 Secret 后，用 **`kubectl exec` 进 etcd 容器**执行 etcdctl（etcdctl 不在 master 宿主机上）：

```bash
# 创建新 Secret（加密前创建的旧 Secret 仍是明文，identity 兜底用于解密）
kubectl create secret generic test-enc --from-literal=password=topsecret

# 进 etcd 容器读该 Secret——应看到 k8s:enc:aescbc:v1:key1: 前缀（密文），无明文
kubectl -n kube-system exec etcd-node1 -- etcdctl \
--endpoints=https://127.0.0.1:2379 \
--cacert=/etc/kubernetes/pki/etcd/ca.crt \
--cert=/etc/kubernetes/pki/etcd/server.crt \
--key=/etc/kubernetes/pki/etcd/server.key \
get /registry/secrets/default/test-enc
```

```text
root@node1:~# kubectl -n kube-system exec etcd-node1 -- etcdctl --endpoints=https://127.0.0.1:2379 --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key get /registry/secrets/default/test-enc
/registry/secrets/default/test-enc
k8s:enc:aescbc:v1:key1:�...
```

**观察点（实测验证）**：etcd 里看到的是 **`k8s:enc:aescbc:v1:key1:` 开头的密文**（看不到 password=topsecret）——**落盘加密生效**。而 `kubectl get secret test-enc -o jsonpath='{.data.password}' | base64 -d` 仍能正常返回 `topsecret`（API 层自动解密，对应用透明）。验证完删掉测试 Secret：`kubectl delete secret test-enc`。


**④ kubelet 安全配置查看**

```bash
grep -A3 -e "authentication:" -e "authorization:" /var/lib/kubelet/config.yaml
```

```text
root@node1:~# grep -A3 -e "authentication:" -e "authorization:" /var/lib/kubelet/config.yaml
authentication:
  anonymous:
    enabled: false      # 禁止匿名访问
  webhook:
    enabled: true       # 用 TokenReview 认证
authorization:
  mode: Webhook         # 用 SubjectAccessReview 授权（走 apiserver 的 RBAC）
```

> ℹ️ **观察点**
> kubelet 默认 `anonymous: false`（禁匿名）+ `webhook` 认证 + `Webhook` 授权——**kubelet 的 API 与 apiserver 走同一套 RBAC**，不是裸奔的。生产不要改成 `AlwaysAllow`。


**清理**

本 Lab 的证书检查/续期为集群级操作，**无需清理**；若执行了 etcd 加密实操，需保留加密配置文件（删除会导致已加密数据无法解密）。

## Lab 10 API Server 审计日志（推荐）

> **目标**：启用审计日志（Audit Policy），验证“谁在什么时候对 apiserver 做了什么”被记录。
> **验证概念**：教材 §13.5——审计日志是集群的“天眼”：Audit Policy 按 level（None/Metadata/Request/RequestResponse）决定记录粒度；默认不启用，需配置 policy 文件 + apiserver 参数。

> ⚠️ **生产避坑**
> 本 Lab 修改 apiserver manifest（静态 Pod 自动重启，短时中断）；教学集群安全，生产操作需提前规划变更窗口并备份原文件。


创建 Audit Policy 并启用

```bash
mkdir -p /etc/kubernetes/audit
cat > /etc/kubernetes/audit/policy.yaml <<'EOF'
apiVersion: audit.k8s.io/v1
kind: Policy
rules:
- level: Metadata                      # 记录元数据（用户/操作/结果）
  resources:
  - group: ""
    resources: ["secrets"]             # 重点盯 Secret 访问
- level: None                          # 兜底：其余不记录
EOF
# 修改 apiserver manifest：挂载 audit 目录 + 加参数
python3 - <<'PYEOF'
import yaml
p = '/etc/kubernetes/manifests/kube-apiserver.yaml'
d = yaml.safe_load(open(p))
c = d['spec']['containers'][0]
c['command'] += ['--audit-policy-file=/etc/kubernetes/audit/policy.yaml',
                 '--audit-log-path=/var/log/kubernetes/audit.log',
                 '--audit-log-maxage=7']
c['volumeMounts'].append({'name':'audit','mountPath':'/etc/kubernetes/audit','readOnly':True})
c['volumeMounts'].append({'name':'auditlog','mountPath':'/var/log/kubernetes'})
d['spec']['volumes'].append({'name':'audit','hostPath':{'path':'/etc/kubernetes/audit','type':'DirectoryOrCreate'}})
d['spec']['volumes'].append({'name':'auditlog','hostPath':{'path':'/var/log/kubernetes','type':'DirectoryOrCreate'}})
yaml.dump(d, open(p,'w'), default_flow_style=False, sort_keys=False)
PYEOF
sleep 40    # 等 apiserver 静态 Pod 重建
kubectl get pod -n kube-system | grep apiserver    # 1/1 Running
```

> 📝 **配置要点（Audit Policy，教材 §13.5.2）**
> `level: Metadata` 记录“谁/何时/做了什么/结果码”（默认推荐）；`resources: secrets` 只对 Secret 访问加细记录（敏感资源重点盯）；`--audit-log-path` 指定输出文件。


验证审计日志

```bash
kubectl get secret   # 制造一次 Secret 访问（当前用户）
sleep 5
grep -o '"verb":"get".*"resource":"secrets"' /var/log/kubernetes/audit.log | head -2
head -3 /var/log/kubernetes/audit.log
```

```text
root@node1:~# head -3 /var/log/kubernetes/audit.log
{"kind":"Event","level":"Metadata","verb":"list","user":{"username":"kubernetes-admin",...
{"kind":"Event","level":"Metadata","verb":"get","user":{"username":"kubernetes-admin",...
```

> ℹ️ **观察点（审计日志内容，教材 §13.5.3）**
> 日志里能看到 **`user: kubernetes-admin`、`verb: get/list`、`resource: secrets`**——“谁访问了 Secret”一目了然；`level: None` 的兜底规则让其他操作不记录（**控制面开销可控**）。这就是安全审计/合规取证的原料（教材 §13.5）。


**清理**

```bash
# 还原 apiserver manifest（去掉 audit 参数），等重建
cp /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/kube-apiserver.yaml.audit
python3 - <<'PYEOF'
import yaml
p = '/etc/kubernetes/manifests/kube-apiserver.yaml'
d = yaml.safe_load(open(p))
c = d['spec']['containers'][0]
c['command'] = [x for x in c['command'] if 'audit' not in x]
c['volumeMounts'] = [v for v in c['volumeMounts'] if v['name'] not in ('audit','auditlog')]
d['spec']['volumes'] = [v for v in d['spec']['volumes'] if v['name'] not in ('audit','auditlog')]
yaml.dump(d, open(p,'w'), default_flow_style=False, sort_keys=False)
PYEOF
sleep 40
kubectl get pod -n kube-system | grep apiserver
```

## Lab 11 PSA 三动作对比（enforce / audit / warn）（推荐）

> **目标**：对比 PSA 三种动作标签的行为差异（enforce 拒绝 / audit 记录 / warn 警告）。
> **验证概念**：教材 §12.2.3——`enforce` 强制拒绝、`audit` 允许但记录审计、`warn` 允许但警告——渐进式落地的三档开关。

```bash
# 三个命名空间分别用三种动作
kubectl create ns psa-enforce
kubectl create ns psa-audit
kubectl create ns psa-warn
kubectl label ns psa-enforce pod-security.kubernetes.io/enforce=baseline pod-security.kubernetes.io/enforce-version=v1.38
kubectl label ns psa-audit pod-security.kubernetes.io/audit=baseline pod-security.kubernetes.io/audit-version=v1.38
kubectl label ns psa-warn pod-security.kubernetes.io/warn=baseline pod-security.kubernetes.io/warn-version=v1.38

# 三个命名空间创建同样的违规 Pod（privileged）
kubectl -n psa-enforce run bad --image=busybox --privileged --command -- sleep 3600
kubectl -n psa-audit run bad --image=busybox --privileged --command -- sleep 3600
kubectl -n psa-warn run bad --image=busybox --privileged --command -- sleep 3600
```

```text
root@node1:~# kubectl -n psa-enforce run bad --image=busybox --privileged --command -- sleep 3600
Error from server (Forbidden): ... violates PodSecurity "baseline:latest": privileged ...
root@node1:~# kubectl -n psa-audit run bad --image=busybox --privileged --command -- sleep 3600
pod/bad created            ← audit：允许创建
root@node1:~# kubectl -n psa-warn run bad --image=busybox --privileged --command -- sleep 3600
Warning: would violate PodSecurity "baseline:latest": privileged ...   ← warn：警告但创建
pod/bad created
```

> ℹ️ **观察点（三动作对比，教材 §12.2.3）**
> **enforce 直接 Forbidden（创建被拒）；audit 允许创建（但记录审计日志）；warn 允许创建（但给 Warning）**——这就是渐进式落地的路径：先 warn 观察 → audit 记录 → 最后 enforce 强制。


查看 audit 记录

```bash
kubectl get events -A | grep -i "podsecurity" | head -3
```

> ℹ️ **观察点**
> audit 命名空间的违规 Pod 创建被记录（`podsecurity` 相关事件）——**先观察再强制的完整链路**（教材 §12.2.3 的落地建议）。


**清理**

```bash
kubectl delete ns psa-enforce psa-audit psa-warn
```

## Lab 12 kubectl auth can-i 权限验证（推荐）

> **目标**：用 `kubectl auth can-i` 验证权限（不给权限前/后对比），掌握排障工具。
> **验证概念**：教材 §11.4.2——`auth can-i` 直接查询“某身份能否做某操作”，**不用真试**——给权限前后各验证一次，形成闭环。

```bash
# ① 无权限时（普通用户 train，本实验 Lab 2 创建的）
kubectl auth can-i get pods --as=train
kubectl auth can-i list secrets --as=train

# ② 授权后
kubectl create clusterrolebinding train-view --clusterrole=view --user=train
kubectl auth can-i get pods --as=train
kubectl auth can-i delete pods --as=train
```

```text
root@node1:~# kubectl auth can-i get pods --as=train
no
root@node1:~# kubectl create clusterrolebinding train-view --clusterrole=view --user=train
clusterrolebinding.rbac.authorization.k8s.io/train-view created
root@node1:~# kubectl auth can-i get pods --as=train
yes
root@node1:~# kubectl auth can-i delete pods --as=train
no
```

> ℹ️ **观察点（auth can-i，教材 §11.4.2）**
> 授权前 `get pods` 返回 `no`，授权 view 后返回 `yes`；而 `delete pods` 仍是 `no`（view 只读）——**权限验证不用真试**（不会真的去 get/delete），模拟用户身份查询（`--as`）。排障“为什么 Forbidden”时的标准工具。


**清理**

```bash
kubectl delete clusterrolebinding train-view
```

---

## Lab 13 ValidatingAdmissionPolicy（CEL 原生准入校验）（推荐）

> **目标**：创建 Kubernetes 原生 `ValidatingAdmissionPolicy` 与 `ValidatingAdmissionPolicyBinding`，使用 **CEL（Common Expression Language）** 表达式在不部署任何外部 Webhook 服务的前提下，拦截副本数超限的 Deployment。
> **验证概念**：教材第 12 章——`ValidatingAdmissionPolicy`（`admissionregistration.k8s.io/v1`，自 v1.30 GA，v1.38 生产标配）直接在 `kube-apiserver` 进程内高速求值 CEL 表达式，零网络延迟、零外部故障点，正在逐步替代大量简单的外部准入 Webhook。

**① 创建带标签的演示命名空间**：

```bash
kubectl create ns cel-demo
kubectl label ns cel-demo policy=max-replicas
```

**② 定义 CEL 校验策略与绑定（`vap-max-replicas.yaml`）**：

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: limit-deployment-replicas
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
    - apiGroups: ["apps"]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["deployments"]
  validations:
  - expression: "object.spec.replicas <= 5"
    message: "该命名空间内 Deployment 副本数不得超过 5（CEL 原生策略拦截）"
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: limit-deployment-replicas-binding
spec:
  policyName: limit-deployment-replicas
  validationActions: [Deny]
  matchResources:
    namespaceSelector:
      matchLabels:
        policy: max-replicas
```

> 📝 **配置要点**
> - `spec.matchConstraints.resourceRules`：声明策略只拦截 `apps/v1` 的 `deployments` 创建与更新事件
> - `spec.validations[].expression`：核心 CEL 表达式 `object.spec.replicas <= 5`；求值为 `false` 时触发 `message` 并拒绝请求
> - `ValidatingAdmissionPolicyBinding`：通过 `validationActions: [Deny]`（亦支持 `Audit`/`Warn`）与 `namespaceSelector` 将策略精准绑定到带 `policy=max-replicas` 标签的命名空间


**③ 应用策略并测试合规与违规 Deployment**：

```bash
kubectl apply -f vap-max-replicas.yaml
kubectl get validatingadmissionpolicy,validatingadmissionpolicybinding
sleep 2    # 等待 apiserver 内存策略缓存同步 PolicyBinding（约 1–2 秒）

# 测试 1：违规（replicas=8 > 5，预期被 apiserver 直接拒绝）
kubectl -n cel-demo create deployment too-big --image=nginx:1.27 --replicas=8

# 测试 2：合规（replicas=3 <= 5，预期创建成功）
kubectl -n cel-demo create deployment ok-app --image=nginx:1.27 --replicas=3
```

```text
# 测试 1（replicas=8，直接被 apiserver 进程内 CEL 引擎拦截）：
error: failed to create deployment: deployments.apps "too-big" is forbidden: ValidatingAdmissionPolicy 'limit-deployment-replicas' with binding 'limit-deployment-replicas-binding' denied request: 该命名空间内 Deployment 副本数不得超过 5（CEL 原生策略拦截）

# 测试 2（replicas=3，放行）：
deployment.apps/ok-app created
```

> ℹ️ **观察点（v1.38.0 实测验证）**
> 1. `too-big` 创建请求在 API Server 层直接返回 `Forbidden` 并附带策略中定义的中文 `message`（不触发任何 Pod 调度）。
> 2. `ok-app` 创建请求正常通过并返回 `deployment.apps/ok-app created`。
> 3. 对比传统 `ValidatingWebhookConfiguration`：无需编写 Go/Python HTTP 服务、无需签发 TLS 证书、无需担心 Webhook Pod 宕机阻塞全集群创建。


> ⚠️ **实测安全避坑：`deployments/scale` 子资源绕过风险**
> 实测中执行 `kubectl -n cel-demo scale deployment ok-app --replicas=6` 时，上述策略**并未拦截**！原因是 `kubectl scale` 发送的是对 `deployments/scale` **子资源**（`autoscaling/v1 Scale` 对象，字段路径仍为 `object.spec.replicas`）的 `UPDATE` 请求，而非对 `deployments` 主资源的更新。生产环境若要同时封堵 `kubectl scale` 与 HPA 扩容超限，需在 `resourceRules` 中补充或单独匹配 `deployments/scale` 子资源（或在策略注释中明确校验范围）。


**清理**

```bash
kubectl delete -f vap-max-replicas.yaml
kubectl delete ns cel-demo
```

---

## 本章小结

本章通过 13 个实验（Lab 1–13），掌握了 Kubernetes 安全体系的完整主线：**身份认证（你是谁）→ 权限授权（你能干啥）→ 容器加固（Pod 有多安全）→ 集群加固（证书/数据/节点/审计）**。

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 查看证书目录 | master 证书体系：CA 根、组件证书、etcd PKI、admin.conf | X.509、ca.crt/ca.key、双向认证 | 必做 |
| Lab 2 生成用户证书 | openssl 用 CA 签发用户证书；kubeconfig 三段式；认证≠授权 | CSR、CN/O、set-credentials、Forbidden | 必做 |
| Lab 3 创建 SA | SA 是机器身份；token 认证；用户名格式 | ServiceAccount、create token、Bearer Token | 必做 |
| Lab 4 给用户授权 | ClusterRoleBinding 全集群授权；自定义 Role rules | RBAC 三要素、cluster-admin、apiGroups/resources/verbs | 必做 |
| Lab 5 给 SA 授权 | RoleBinding 命名空间级授权；跨命名空间失败 | RoleBinding vs ClusterRoleBinding、view | 必做 |
| Lab 6 Web UI（Headlamp）综合演练 | Helm v4 部署 Headlamp + SA + RBAC + Token 全链路落地 | `helm`、Headlamp、SA、`clusterrolebinding`、JWT | 必做 |
| Lab 7 SecurityContext | 容器降权：非 root、只读根文件系统、drop 能力 | runAsUser、readOnlyRootFilesystem、capabilities | 必做 |
| Lab 8 Pod Security Admission | 命名空间强制安全标准，违规创建被拒 | PSA、baseline/restricted、enforce 标签 | 必做 |
| Lab 9 集群安全加固 | 证书有效期检查与续期；etcd 静态加密；kubelet 安全配置 | certs check-expiration/renew、EncryptionConfiguration、Webhook 模式 | 必做 |
| Lab 10 审计日志 | Audit Policy 配置与四阶段；请求全记录 | `--audit-policy-file`、Metadata 粒度、审计取证 | 推荐 |
| Lab 11 PSA 三动作对比 | enforce 拒绝 / audit 记录 / warn 警告 | 三动作标签、渐进式落地 | 推荐 |
| Lab 12 auth can-i | 授权前后权限验证（不用真试） | `kubectl auth can-i`、`--as` | 推荐 |
| Lab 13 ValidatingAdmissionPolicy（CEL） | 原生 CEL 表达式拦截违规资源变更 | `ValidatingAdmissionPolicy`、`CEL`、`Deny` | 推荐 |

**核心认知**：

1. **认证与授权是两件事**：认证回答“你是谁”（证书 CN / SA token），授权回答“你能干啥”（RBAC）——Lab 2/3 里“能登录但 Forbidden”就是两者分离的最好证明
2. **RBAC 三要素记牢**：`Subject`（User/SA/Group）+ `Role/ClusterRole`（权限）+ `Binding`（关联）——**Binding 决定生效范围**（RoleBinding=命名空间、ClusterRoleBinding=全集群），**Role 决定权限内容**
3. **两种身份**：User（给人，证书认证）vs ServiceAccount（给程序，token 认证）；v1.24+ 用 `kubectl create token` 动态签发
4. **从“自觉”到“强制”**：SecurityContext 是 Pod 自己声明安全要求（自觉），PSA 是命名空间强制标准（强制）——生产上两者配合：PSA 定红线，SecurityContext 落实细节
5. **集群安全三道防线**：证书（到期即瘫痪，提前 `certs renew`）、数据（etcd 静态加密防备份泄露）、节点（kubelet 走 RBAC 不裸奔）
6. **dashboard 是安全链路的活教材**：浏览器输 Token 登录的背后，就是 Lab 1–5 的全部机制在运转

**与后续章节的衔接**：

- SA + RBAC → 生产权限管理、多团队命名空间隔离（配合 [实验 05](05-performance-and-monitoring.md) ResourceQuota）
- SecurityContext/PSA → 容器安全加固、CKS 认证方向的基础
- 证书体系/静态加密 → [实验 01](01-cluster-installation.md) 安装的产物、教材第 13–14 章集群安全与运维


---

# 实验 10 故障排查与可靠性演练

> **对应教材**：第 16 章 故障排查与可靠性 ｜ **版本基线**：Kubernetes v1.38 ｜ **实验规模**：8 个 Lab（5 必做 / 3 推荐） ｜ **CKA 考核域**：域 4 故障排查（30%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md)–[实验 09](09-authentication-and-authorization.md) 的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本实验所有 YAML 清单已内嵌在各 Lab 中，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/trouble` 下进行（`mkdir -p ~/k8slab/trouble && cd ~/k8slab/trouble`）

> ℹ️ **本章定位与参考输出说明**
> CKA 考试中“故障排查”占 **30%** 权重，也是运维日常最高频的能力。本章把前 9 个实验的排查命令系统化为“**三板斧 + 分层定位 + 可靠性演练**”。各 Lab 终端输出为参考示例，实际报错信息、Pod IP、版本与时间戳会因环境不同而异，请重点关注**报错结构与定位思路**。


**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 排查三板斧 | `describe` / `logs` / `events` | 必做 |
| Lab 2 排查 CrashLoopBackOff | 崩溃循环与退出码 | 必做 |
| Lab 3 排查节点 NotReady | `kubelet` 心跳与日志定位 | 必做 |
| Lab 4 排查 Service 无法访问 | `EndpointSlice` / `Endpoints` 与 DNS 解析链 | 必做 |
| Lab 5 可靠性演练 | 滚动更新调优 / 优雅终止 / PDB | 必做 |
| Lab 6 排障容器与 `kubectl debug`（推荐） | 临时容器注入调试 | 推荐 |
| Lab 7 停节点主动演练（推荐） | 混沌演练：业务迁移与恢复 | 推荐 |
| Lab 8 探针失败动态观察（推荐） | `readinessProbe` 摘除与恢复 | 推荐 |

---

## Lab 1 排查三板斧：logs / describe / events

> **目标**：建立标准排查流程——遇到任何异常，先按“看事件 → 看状态 → 看日志”的顺序取证。
> **验证概念**：三个命令各管一段：`kubectl describe`（对象状态 + Events 历史，回答“发生了什么”）、`kubectl logs`（容器 stdout/stderr，回答“应用说了什么”）、`kubectl get events`（集群级事件流，回答“整个集群在发生什么”）。**排查顺序：先 `describe` 看 Events，再 `logs` 看容器输出**。

先创建一个正常 Pod 作为“对照组”：

```bash
kubectl run web-ok --image=nginx:1.27
```

查看 `describe`（重点看 Events 段）：

```bash
kubectl describe pod web-ok
```

```text
# 以下为参考输出示例
Name:             web-ok
Namespace:        default
Node:             node2/192.168.0.12
Status:           Running
IP:               10.244.104.80
Containers:
  web-ok:
    Container ID:  containerd://8f2a...
    Image:         nginx:1.27
    State:         Running
      Started:     2026-01-01T10:00:00Z
    Ready:         True
Events:
  Type    Reason     Age   From               Message
  ----    ------     ----  ----               -------
  Normal  Scheduled  15s   default-scheduler  Successfully assigned default/web-ok to node2
  Normal  Pulling    15s   kubelet            Pulling image "nginx:1.27"
  Normal  Pulled     12s   kubelet            Successfully pulled image "nginx:1.27"
  Normal  Created    12s   kubelet            Created container web-ok
  Normal  Started    12s   kubelet            Started container web-ok
```

> ℹ️ **观察点**
> 正常 Pod 的 Events 是一条完整时间线：`Scheduled → Pulling → Pulled → Created → Started`（全部 `Normal`）。异常时会在这里出现 `FailedScheduling`（[实验 04](04-resource-scheduling.md)）、`FailedMount`（[实验 08](08-storage.md)）、`ErrImagePull`（下节 Lab 2）等 `Warning`——**看到哪个 Warning，问题就卡在哪一步**。


查看日志与集群事件：

```bash
kubectl logs web-ok
kubectl get events --sort-by=.lastTimestamp | tail -20
```

```text
# 以下为参考输出示例
/docker-entrypoint.sh: /docker-entrypoint.d/ is not empty, will attempt to perform configuration
/docker-entrypoint.sh: Looking for shell scripts in /docker-entrypoint.d/
...
LAST SEEN   TYPE      REASON             OBJECT            MESSAGE
2m          Normal    Scheduled          pod/web-ok        Successfully assigned ...
1m          Normal    Pulling            pod/web-ok        Pulling image "nginx:1.27"
...
```

> ℹ️ **观察点**
> - `kubectl logs`：应用自身输出；容器反复崩溃时 `logs` 是最快线索（Lab 2）
> - `kubectl get events --sort-by=.lastTimestamp`：全集群事件流（按时间排序），适合排查多个 Pod 同时异常的场景
> - 三板斧口诀：**`describe`（看对象）→ `logs`（看容器）→ `events`（看集群）**


**清理**

```bash
kubectl delete pod web-ok
```

---

## Lab 2 排查 CrashLoopBackOff（Pod 崩溃循环）

> **目标**：制造两种典型故障（镜像不存在、启动命令报错），用 `describe` + `logs` 定位并修复。
> **验证概念**：常见两种“卡死”状态：**`ImagePullBackOff`**（镜像拉取失败，Events 里有 `ErrImagePull`）和 **`CrashLoopBackOff`**（容器反复崩溃重启）。

**故障一：镜像不存在**

```bash
kubectl run bad-image --image=nginx:notexist
kubectl get pod bad-image
```

```text
# 以下为参考输出示例
NAME        READY   STATUS             RESTARTS   AGE
bad-image   0/1     ImagePullBackOff   0          20s
```

用 `describe` 看 Events 确认原因：

```bash
kubectl describe pod bad-image | grep -A5 Events
```

```text
# 以下为参考输出示例
Events:
  Type     Reason     Age   From     Message
  ----     ------     ----  ----     -------
  Normal   Pulling    22s   kubelet  Pulling image "nginx:notexist"
  Warning  Failed     19s   kubelet  Failed to pull image "nginx:notexist": ... manifest for nginx:notexist not found
  Warning  Failed     19s   kubelet  Error: ErrImagePull
  Warning  Failed     8s    kubelet  Back-off pulling image "nginx:notexist"
```

> ℹ️ **观察点**
> `manifest for nginx:notexist not found` 直指镜像 tag 不存在（或私有仓库未配置 `imagePullSecrets`）。若是国内网络拉取超时，报错会是 `timeout` / `connection refused`，请按 [实验 01](01-cluster-installation.md) 镜像加速方案处理。


**故障二：启动命令报错（崩溃循环）**

```bash
kubectl run bad-cmd --image=busybox:1.36 --command -- /bin/sh -c "exit 1"
kubectl get pod bad-cmd
```

```text
# 以下为参考输出示例
NAME      READY   STATUS             RESTARTS   AGE
bad-cmd   0/1     CrashLoopBackOff   4          90s
```

查看日志与上次终止状态：

```bash
kubectl logs bad-cmd
kubectl logs bad-cmd --previous
kubectl describe pod bad-cmd | grep -A3 'Last State'
```

```text
# 以下为参考输出示例
    Last State:     Terminated
      Reason:       Error
      Exit Code:    1
```

> ℹ️ **观察点**
> `logs` 为空说明容器在打印任何输出前就已退出；`Last State: Terminated / Exit Code: 1` 直接定位根因。**退出码速查**：`0` 正常、`1` 应用错误、`127` 命令不存在、`137` OOM 被杀（SIGKILL）、`143` 优雅终止（SIGTERM）。


**实战修复**：

```bash
kubectl delete pod bad-cmd
kubectl run bad-cmd-fixed --image=busybox:1.36 --command -- /bin/sh -c "sleep 3600"
kubectl get pod bad-cmd-fixed
```

```text
# 以下为参考输出示例
NAME            READY   STATUS    RESTARTS   AGE
bad-cmd-fixed   1/1     Running   0          10s
```

> ℹ️ **观察点**
> `1/1 Running`——修复生效，形成完整排障闭环：异常状态 → `describe`/`logs` 定位根因 → 修复 → 验证恢复。


**清理**

```bash
kubectl delete pod bad-image bad-cmd-fixed
```

---

## Lab 3 排查节点 NotReady

> **目标**：模拟 `kubelet` 故障导致节点 `NotReady`，用 `systemctl`/`journalctl` 定位并恢复（CKA 高频场景）。
> **验证概念**：**节点状态由 `kubelet` 的心跳决定**——超过 `node-monitor-grace-period`（默认 40s）未上报心跳，节点即变为 **`NotReady`**。排查节点问题第一步永远是查 `kubelet`。

> ⚠️ **生产避坑**
> 本 Lab 会**真实停止 `node2` 的 `kubelet`**（约 1–2 分钟），仅限教学/实验集群演练；生产排障严禁随意停止运行中节点的 `kubelet`，只做只读检查。


在 **`node2`** 上停掉 `kubelet`（模拟故障）：

```bash
sudo systemctl stop kubelet
```

回到控制面 `node1` 查看节点状态（等待约 60 秒让心跳超时）：

```bash
kubectl get nodes
```

```text
# 以下为参考输出示例（node2 心跳超时变为 NotReady）
NAME    STATUS     ROLES           AGE    VERSION
node1   Ready      control-plane   30d    v1.38.x
node2   NotReady   <none>          30d    v1.38.x
node3   Ready      <none>          30d    v1.38.x
```

> ℹ️ **观察点**
> `node2` 变成 **`NotReady`**——节点上未就绪或失联后的 Pod 将逐步停止接收新流量；超过 `unreachable` 容忍期（默认 300s）后控制器会在其他节点重建副本。


在 **`node2`** 上定位 `kubelet` 状态与日志：

```bash
systemctl status kubelet
journalctl -u kubelet -n 50 --no-pager | tail -20
```

```text
# 以下为参考输出示例
● kubelet.service - kubelet: The Kubernetes Node Agent
   Loaded: loaded (/etc/systemd/system/kubelet.service; enabled)
   Active: inactive (dead)
```

> ℹ️ **观察点**
> `Active: inactive (dead)` 表明服务未运行。真实故障中常见 `activating (auto-restart)` 或 `failed`，此时 `journalctl -u kubelet -n 50` 会直接给出配置损坏、证书过期或连接 apiserver 超时等关键报错。


在 **`node2`** 上恢复 `kubelet`，回到 `node1` 验证：

```bash
# 在 node2 执行：
sudo systemctl start kubelet

# 在 node1 验证：
kubectl get nodes
```

```text
# 以下为参考输出示例
NAME    STATUS   ROLES           AGE    VERSION
node1   Ready    control-plane   30d    v1.38.x
node2   Ready    <none>          30d    v1.38.x
node3   Ready    <none>          30d    v1.38.x
```

> ℹ️ **观察点**
> `node2` 恢复 `Ready`。**节点排障标准流程**：`kubectl get nodes` → 上节点 `systemctl status kubelet` → `journalctl -u kubelet -n 50` → 修复并 `systemctl start kubelet`（必要时同时检查 `containerd` 与节点磁盘/内存压力）。


**清理**

本 Lab 无额外业务资源残留，确认 `node2` 已恢复 `Ready` 即可。

---

## Lab 4 排查 Service 无法访问（EndpointSlice / Endpoints 与 DNS）

> **目标**：诊断两类常见网络故障——Service 无后端（`EndpointSlice`/`Endpoints` 为空）、DNS 解析失败。
> **验证概念**：**Service 无法访问，第一眼查后端列表**：`Service(selector) → EndpointSlice → 流量转发`。后端为空通常是 `selector` 标签写错或 Pod 未通过 `readinessProbe`；DNS 由 `CoreDNS` 提供，Pod 内 `nslookup <svc>.<ns>.svc` 可验证。

**故障一：Service 的 `selector` 写错（后端为空）**

```bash
# 创建一个 3 副本 Deployment（标签 app=web）
kubectl create deployment web --image=nginx:1.27 --replicas=3

# 创建 Service，但 selector 故意写错（app=wrong）
kubectl create service clusterip web-svc --tcp=80:80
kubectl patch svc web-svc -p '{"spec":{"selector":{"app":"wrong"}}}'
```

查看 `EndpointSlice`（现代 K8s 标准后端对象）与 `Endpoints`：

```bash
kubectl get endpointslice -l kubernetes.io/service-name=web-svc
kubectl get endpoints web-svc
kubectl describe svc web-svc | grep -A3 Endpoints
```

```text
# 以下为参考输出示例
NAME            ADDRESSTYPE   PORTS   ENDPOINTS   AGE
web-svc-xxxxx   IPv4          80      <unset>     30s
NAME      ENDPOINTS   AGE
web-svc   <none>      30s
```

> ℹ️ **观察点**
> `ENDPOINTS: <unset>/<none>`——Service 没有任何健康后端。原因：`selector` 为 `app=wrong`，而 Pod 标签为 `app=web`（用 `kubectl get pod --show-labels` 核对）。**提示**：Kubernetes v1.38 已全面采用 `EndpointSlice` 替代传统单一 `Endpoints` 对象（`Endpoints` API 仍保留兼容但新排障推荐优先查 `endpointslice`）。


**故障二：修复 `selector` 并验证 DNS 解析链**

```bash
kubectl patch svc web-svc -p '{"spec":{"selector":{"app":"web"}}}'
kubectl run dns-test --image=busybox:1.36 --command -- sleep 3600
kubectl exec -it dns-test -- nslookup web-svc.default.svc
```

```text
# 以下为参考输出示例（Server 为 CoreDNS 的 ClusterIP 10.96.0.10，Name/Address 应返回 web-svc 的 ClusterIP）
Server:    10.96.0.10
Address:   10.96.0.10:53

Name:      web-svc.default.svc
Address:   10.96.x.x
```

> ℹ️ **观察点**
> - `Server: 10.96.0.10` 是 CoreDNS Service 的固定 ClusterIP
> - 跨命名空间访问必须写全 `<service>.<namespace>.svc`（同命名空间可简写 `web-svc`）
> - 若报 `server can't find`，按顺序查：`CoreDNS Pod 健康吗` → `Service 存在吗` → `名字/命名空间对吗` → `NetworkPolicy Egress 放行 53/UDP+TCP 了吗`（见 [实验 07](07-network-and-service.md) Lab 7）


验证修复后 Service 可访问：

```bash
kubectl exec -it dns-test -- wget -q -O- http://web-svc | head -1
kubectl get endpointslice -l kubernetes.io/service-name=web-svc
```

```text
# 以下为参考输出示例
<!DOCTYPE html>
NAME            ADDRESSTYPE   PORTS   ENDPOINTS                                     AGE
web-svc-xxxxx   IPv4          80      10.244.104.85,10.244.135.32,10.244.135.33     2m
```

> ℹ️ **观察点**
> `selector` 修正后，`EndpointSlice` 立即填入 3 个 Pod IP，`wget http://web-svc` 正常返回页面——Service 排障闭环完成。


**清理**

```bash
kubectl delete pod dns-test
kubectl delete deployment web
kubectl delete svc web-svc
```

---

## Lab 5 可靠性演练（发布不中断 / 下线不丢请求 / 驱逐有保护）

> **目标**：把“可靠性工程”三件套亲手演练一遍——**滚动更新策略调优**、**优雅终止深化**、**PDB 保护计算**。
> **验证概念**：教材第 16 章核心机制：① `maxUnavailable/maxSurge` 控制新旧交替节奏；② `preStop` + 宽限期保障旧 Pod 优雅排空（[实验 02](02-pod.md) Lab 9）；③ PDB 限制并发驱逐数量（[实验 04](04-resource-scheduling.md) Lab 5）。

**① 滚动更新策略调优（发布不中断）**：

```bash
cat > reliable-app.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: reliable
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0       # 更新时允许 0 个不可用（新 Pod 先就绪）
      maxSurge: 1             # 允许超出期望 1 个（新旧并存峰值 4 个）
  selector:
    matchLabels:
      app: reliable
  template:
    metadata:
      labels:
        app: reliable
    spec:
      containers:
      - name: nginx
        image: nginx:1.27
        readinessProbe:       # 就绪才接管流量（实验 02 Lab 8）
          httpGet:
            path: /
            port: 80
EOF
kubectl apply -f reliable-app.yaml
kubectl set image deployment/reliable nginx=nginx:1.28
kubectl rollout status deployment/reliable
```

> ℹ️ **观察点**
> `maxUnavailable: 0 + maxSurge: 1` 保证先起新 Pod、就绪后才停旧 Pod——**零中断发布**（对比默认 `25%/25%` 允许短暂少副本）。


**② 优雅终止深化（下线不丢请求）**：

```bash
# 给 reliable 加 preStop（模拟排空连接 5 秒）
kubectl patch deployment reliable --type=json -p='[
  {"op":"add","path":"/spec/template/spec/containers/0/lifecycle","value":
    {"preStop":{"exec":{"command":["/bin/sh","-c","sleep 5"]}}}}
]'
# 再次触发滚动更新，观察旧 Pod 停留约 5 秒再退出
kubectl set image deployment/reliable nginx=nginx:1.29
kubectl get pods -w
```

> ℹ️ **观察点**
> 旧 Pod 进入 `Terminating` 后不会立刻被杀，而是先执行 `preStop`（`sleep 5`），给负载均衡器摘除 `EndpointSlice` 留足时间窗口——这是滚动更新不丢请求的第二道防线。


**③ PDB 保护计算（驱逐有保护）**：

```bash
kubectl create poddisruptionbudget reliable-pdb --selector=app=reliable --min-available=2
kubectl get pdb
```

```text
# 以下为参考输出示例
NAME            MIN AVAILABLE   MAX UNAVAILABLE   ALLOWED DISRUPTIONS   AGE
reliable-pdb    2               N/A               1                     8s
```

> ℹ️ **观察点**
> `replicas=3`、`min-available=2` → `ALLOWED DISRUPTIONS = 3 - 2 = 1`。执行 `kubectl drain` 时一次最多驱逐 1 个副本，服务始终保留 ≥2 个可用副本（配合 [实验 12](12-cluster-maintenance.md) Lab 3 节点维护窗口使用）。


**清理**

```bash
kubectl delete deployment reliable
kubectl delete pdb reliable-pdb
```

---

## Lab 6 排障容器与 kubectl debug（推荐）

> **目标**：给“没有 shell/网络工具”的精简镜像 Pod 注入调试容器，掌握用 `kubectl debug` 替代直接 SSH 进节点排障。
> **验证概念**：教材 §16.2.3——**临时容器（ephemeral containers）**动态注入运行中的 Pod（共享进程/网络命名空间），排障退出后不影响业务容器。

```bash
# ① 创建一个精简镜像 Pod
kubectl run debug-target --image=busybox:1.36 --restart=Never -- sleep 3600

# ② 注入预装网络工具的临时容器（netshoot）
kubectl debug -it debug-target --image=nicolaka/netshoot --target=debug-target -- sh
# 进入临时容器后可执行：
#   nslookup kubernetes.default.svc
#   curl -s http://kubernetes.default.svc | head -1
#   exit
```

```text
# 以下为参考输出示例
Targeting container "debug-target". If you don't see a command prompt, try pressing enter.
~ # nslookup kubernetes.default.svc
Server:    10.96.0.10
Address:   10.96.0.10#53
Name:    kubernetes.default.svc.cluster.local
...
~ # exit
```

> 📝 **配置要点**
> - `--target=debug-target`：指定共享目标容器的 PID/网络命名空间
> - `nicolaka/netshoot` 预装 `curl`/`dig`/`nslookup`/`tcpdump`/`ss` 等全套排障工具
> - 节点级免 SSH 排查可用 `kubectl debug node/<节点名> -it --image=ubuntu:24.04`（宿主机根文件系统挂载在 `/host`）


> ℹ️ **观察点**
> 临时容器内直接复用原 Pod 网络命名空间完成 DNS 与 HTTP 诊断——“借壳排障”，无需改动业务镜像或重启 Pod。


**清理**

```bash
kubectl delete pod debug-target
```

---

## Lab 7 停节点主动演练（推荐）

> **目标**：真实停掉一台 worker 的 `kubelet`，观察业务自愈迁移与节点恢复（混沌演练核心动作）。
> **验证概念**：教材 §16.4.4——停节点 → 控制面标记 `NotReady`（约 40–60s）→ 等待 `unreachable` 容忍期（默认 300s）→ Pod 被驱逐并在健康节点重建。

> ⚠️ **生产避坑**
> 演练前务必确认业务有多副本 + PDB；建议在负载最低的 `node3` 上进行。


```bash
# ① 准备一个多副本应用与 PDB
kubectl create deployment chaos-web --image=nginx:1.27 --replicas=3
kubectl create poddisruptionbudget chaos-pdb --selector=app=chaos-web --min-available=2

# ② 记录当前分布
kubectl get pods -o wide | grep chaos-web

# ③ 在 node3 上停掉 kubelet（模拟节点失联）
ssh node3 "sudo systemctl stop kubelet"

# ④ 观察 NotReady 与 300s 驱逐窗口后的自愈迁移
kubectl get nodes
kubectl get pods -o wide | grep chaos-web
sleep 300
kubectl get pods -o wide | grep chaos-web
```

```text
# 以下为参考输出示例
NAME    STATUS     ROLES           AGE    VERSION
node1   Ready      control-plane   30d    v1.38.x
node2   Ready      <none>          30d    v1.38.x
node3   NotReady   <none>          30d    v1.38.x
chaos-web-xxx1   1/1   Running   0   3m   10.244.x.x   node1
chaos-web-xxx2   1/1   Running   0   3m   10.244.x.x   node2
chaos-web-xxx3   1/1   Running   0   3m   10.244.x.x   node1
```

> ℹ️ **观察点**
> ① 控制面约 40–60s 内将 `node3` 标为 `NotReady`；② 驱逐并非瞬间发生，`node.kubernetes.io/unreachable` 污点默认容忍 **300s**；③ 窗口结束后控制器在其他健康节点拉起替代副本，完成自愈。


恢复节点：

```bash
ssh node3 "sudo systemctl start kubelet"
sleep 30
kubectl get nodes
```

> ℹ️ **观察点**
> `kubelet` 恢复后节点自动回到 `Ready`，无需重新执行 `kubeadm join`。


**清理**

```bash
kubectl delete deployment chaos-web
kubectl delete pdb chaos-pdb
```

---

## Lab 8 探针失败动态观察（推荐）

> **目标**：让 `readinessProbe` 失败再恢复，动态观察 Service 后端被摘除与重新挂载的全过程。
> **验证概念**：教材 §4.4.2——`readinessProbe` 失败只会将 Pod **从 Service `EndpointSlice` 摘除（不重启容器）**；恢复后自动重新接管流量。

```bash
cat > probe-demo.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: probe-demo
spec:
  replicas: 2
  selector:
    matchLabels:
      app: probe-demo
  template:
    metadata:
      labels:
        app: probe-demo
    spec:
      containers:
      - name: nginx
        image: nginx:1.27
        readinessProbe:
          httpGet:
            path: /healthz          # 故意使用不存在的路径 → 探针失败
            port: 80
          initialDelaySeconds: 3
          periodSeconds: 5
EOF
kubectl apply -f probe-demo.yaml
kubectl expose deployment probe-demo --port=80
sleep 20

# 观察：探针失败 → READY 0/1 且无后端 IP
kubectl get pods -l app=probe-demo
kubectl get endpointslice -l kubernetes.io/service-name=probe-demo
kubectl describe pod -l app=probe-demo | grep -A2 "Readiness"
```

```text
# 以下为参考输出示例（每个 Pod 内仅 1 个容器，因此显示 0/1）
NAME                          READY   STATUS    RESTARTS   AGE
probe-demo-xxx1               0/1     Running   0          20s
probe-demo-xxx2               0/1     Running   0          20s
NAME               ADDRESSTYPE   PORTS   ENDPOINTS   AGE
probe-demo-xxxxx   IPv4          80      <unset>     20s
```

> ℹ️ **观察点**
> 探针访问 `/healthz` 返回 404 → 两个 Pod 均为 `READY 0/1`、`EndpointSlice` 为 `<unset>`，但容器 `STATUS` 保持 `Running` 且 `RESTARTS=0`——证明 `readinessProbe` 只摘流量不重启（区别于 `livenessProbe`）。


修复探针并观察恢复：

```bash
kubectl patch deployment probe-demo --type=json -p='[{"op":"replace","path":"/spec/template/spec/containers/0/readinessProbe/httpGet/path","value":"/"}]'
kubectl rollout status deployment/probe-demo
kubectl get endpointslice -l kubernetes.io/service-name=probe-demo
```

```text
# 以下为参考输出示例
NAME               ADDRESSTYPE   PORTS   ENDPOINTS                         AGE
probe-demo-xxxxx   IPv4          80      10.244.104.x,10.244.135.x         1m
```

> ℹ️ **观察点**
> 路径改回 `/` 后 Pod 变为 `1/1 Running`，`EndpointSlice` 自动恢复 2 个健康 IP——这就是滚动更新零中断的底层开关。


**清理**

```bash
kubectl delete deployment probe-demo
kubectl delete svc probe-demo
```

---

## 本章小结

本章通过 8 个实验，将前 9 个实验的排障手段系统化为“**三板斧 + 分层排查 + 可靠性演练**”：

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 排查三板斧 | `describe` / `logs` / `events` 取证顺序 | `kubectl describe`、`kubectl logs`、`kubectl get events` | 必做 |
| Lab 2 排查 CrashLoopBackOff | `ImagePullBackOff` / `CrashLoopBackOff` 与退出码 | `ErrImagePull`、`logs --previous`、Exit Code 0/1/127/137/143 | 必做 |
| Lab 3 排查节点 NotReady | `kubelet` 心跳决定节点状态；服务与日志定位 | `systemctl status kubelet`、`journalctl -u kubelet -n 50` | 必做 |
| Lab 4 排查 Service 无法访问 | 后端为空（`selector` 错）与 CoreDNS 解析链 | `get endpointslice`、`nslookup <svc>.<ns>.svc` | 必做 |
| Lab 5 可靠性演练 | 滚动更新调优（0/1）；`preStop` 优雅下线；PDB 计算 | `maxUnavailable/maxSurge`、`ALLOWED DISRUPTIONS` | 必做 |
| Lab 6 排障容器与 `kubectl debug` | 临时容器注入调试工具（替代 SSH） | `kubectl debug`、`--target`、`nicolaka/netshoot` | 推荐 |
| Lab 7 停节点主动演练 | 混沌演练：`NotReady`、300s 容忍期、自愈迁移 | `systemctl stop kubelet`、自愈观察 | 推荐 |
| Lab 8 探针失败动态观察 | `readinessProbe` 摘流量 → 恢复回流量（不重启） | `0/1 READY`、`EndpointSlice <unset>`、`patch` 修复 | 推荐 |

**核心认知**：

1. **排查三板斧**：`describe` → `logs` → `events`，90% 的故障在前两步即可定位
2. **报错信息就是答案**：`manifest not found`、`violates PodSecurity`、`exceeded quota`、`didn't match Pod's node affinity` 都直接指明根因
3. **分层定位**：节点级（`NotReady` → `kubelet`）→ Pod 级（`ImagePullBackOff`/`CrashLoop` → `describe`/`logs`）→ 网络级（`EndpointSlice`/DNS → `selector`/CoreDNS）
4. **可靠性三件套**：`maxUnavailable: 0` 零中断发布、`preStop` 优雅排空、PDB 驱逐保护

**与前后实验的正确衔接**：

- `describe` Events → [实验 04](04-resource-scheduling.md) `FailedScheduling`、[实验 05](05-performance-and-monitoring.md) `exceeded quota`、[实验 09](09-authentication-and-authorization.md) `Forbidden`/PSA 拒绝
- 退出码与探针 → [实验 02](02-pod.md) Lab 8/9/10（探针、`preStop`/143、`OOM`/137）
- Service / `EndpointSlice` / DNS → [实验 07](07-network-and-service.md) 网络与 Gateway API 全链路
- `kubelet` 与证书认证 → [实验 01](01-cluster-installation.md) 集群安装、[实验 09](09-authentication-and-authorization.md) 证书与 RBAC
- 集群升级与节点维护 → [实验 12](12-cluster-maintenance.md)（`etcd` 备份、`v1.37 → v1.38` 升级、`drain`/PDB）
- 综合应用排障实战 → [实验 11](11-wordpress-app.md) WordPress 全链路发布


---

# 实验 11 综合演练：WordPress 应用发布

> **对应教材**：第 18 章 综合实战：WordPress ｜ **版本基线**：Kubernetes v1.38 · Envoy Gateway v1.10 ｜ **实验规模**：6 个 Lab（5 必做 / 1 可选） ｜ **CKA 考核域**：综合实战（全 5 域串联）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md)–[实验 10](10-troubleshooting.md) 的 3 节点集群（`node1=master`，`node2/node3=worker`），并已具备：Calico CNI、**Envoy Gateway v1.10**（[实验 07](07-network-and-service.md) Lab 5）、`local-path` 默认 StorageClass（[实验 08](08-storage.md) Lab 4）、`metrics-server`（[实验 05](05-performance-and-monitoring.md) Lab 1）
- **自包含说明**：本实验所有 YAML 清单已内嵌在各 Lab 中，按步骤创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/wp` 下进行（`mkdir -p ~/k8slab/wp && cd ~/k8slab/wp`）

> ℹ️ **参考输出说明**
> 本章是全书核心知识收官综合演练——把 Deployment、Service、Gateway API、PV/PVC、Secret、HPA、探针、PDB 串成一个真实应用：**发布一个可持久化、可水平扩展、可通过域名访问的 WordPress 站点**。各 Lab 终端输出为参考示例，实际 IP、`AGE` 与哈希会因环境不同而异；Lab 4 Gateway API 已于 2026-12 在 3 节点 Kubernetes v1.38.0 + Envoy Gateway v1.10.0 集群实测通过并回填真实回显。


**整体架构**：

```text
用户 → http://wp.example.com
        └── Gateway API：Gateway + HTTPRoute（Envoy Gateway，实验 07）
             └── WordPress Service（ClusterIP）
                  ├── WordPress Deployment（多副本 + HPA，实验 05）
                  │    ├── /var/www/html ← PVC（wordpress-pvc，local-path 动态，实验 08）
                  │    └── env 密码 ← Secret（mysql-pass，实验 06）
                  └── MySQL Service（ClusterIP）
                       └── MySQL Deployment（单副本）
                            ├── /var/lib/mysql ← PVC（mysql-pvc，local-path 动态，实验 08）
                            └── env 密码 ← Secret（mysql-pass，实验 06）
```

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 MySQL 数据库 | Secret + PVC 持久化 | 必做 |
| Lab 2 发布 WordPress | Deployment + Service + PVC | 必做 |
| Lab 3 水平扩展 | 多副本 + HPA | 必做 |
| Lab 4 Gateway API 域名发布 | `Gateway`/`HTTPRoute` 完整链路验证（含 Ingress 对照） | 必做 |
| Lab 5 数据持久化验证与清理 | 删 Pod 数据仍在 + 按序清理 | 必做 |
| Lab 6 WordPress 生产化（可选·进阶） | PDB / 配额 / 探针 / preStop 收尾 | 可选·进阶 |

---

## Lab 1 MySQL 数据库（Secret + PVC 持久化）

> **目标**：部署 MySQL 作为 WordPress 的数据库，用 Secret 管理密码、PVC 持久化数据目录。
> **验证概念**：复用 [实验 06](06-configmap-and-secret.md) / [实验 08](08-storage.md) 知识——**Secret 注入敏感信息**（`secretKeyRef` 从 Secret 取密码，YAML 里不出现明文）、**PVC + `local-path` 动态交付**（数据落节点本地，删 Pod 不丢）。

创建命名空间与 Secret：

```bash
kubectl create ns wordpress
kubectl -n wordpress create secret generic mysql-pass --from-literal=password=wordpress123
```

> 📝 **配置要点**
> `--from-literal` 创建 `mysql-pass`（`Opaque` 类型，[实验 06](06-configmap-and-secret.md) Lab 4），密码仅存在 Secret 中；MySQL 与 WordPress 均通过 `secretKeyRef` 引用，YAML 全程无明文密码。


创建 MySQL 的 PVC（`mysql-pvc.yaml`）：

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: mysql-pvc
  namespace: wordpress
spec:
  accessModes:
  - ReadWriteOnce
  storageClassName: local-path   # 实验 08 Lab 4 安装的默认 StorageClass（动态交付）
  resources:
    requests:
      storage: 5Gi
```

```bash
kubectl apply -f mysql-pvc.yaml
```

> 📝 **配置要点**
> 声明 5Gi 存储 + `storageClassName: local-path`——`local-path` provisioner 会自动创建 PV 并绑定（`WaitForFirstConsumer` 模式下将在 MySQL Pod 首次调度时完成绑定），数据落在节点本地 `/opt/local-path-provisioner`（见 [实验 08](08-storage.md) Lab 4）。


创建 MySQL Deployment（`mysql.yaml`）：

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mysql
  namespace: wordpress
spec:
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  template:
    metadata:
      labels:
        app: mysql
    spec:
      volumes:
      - name: data
        persistentVolumeClaim:
          claimName: mysql-pvc
      containers:
      - name: mysql
        image: mysql:5.7
        env:
        - name: MYSQL_ROOT_PASSWORD
          valueFrom:
            secretKeyRef:
              name: mysql-pass
              key: password
        - name: MYSQL_DATABASE
          value: wordpress        # 启动时自动创建 wordpress 库
        - name: MYSQL_USER
          value: wordpress        # 创建专用账号（不用 root）
        - name: MYSQL_PASSWORD
          valueFrom:
            secretKeyRef:
              name: mysql-pass
              key: password
        ports:
        - containerPort: 3306
        volumeMounts:
        - name: data
          mountPath: /var/lib/mysql
```

> 📝 **配置要点**
> - `volumes[].persistentVolumeClaim` + `volumeMounts`：数据目录 `/var/lib/mysql` 挂到 PVC（Pod 删除重建后数据仍在）
> - `env` 四个变量：root 密码与业务密码均来自 `mysql-pass` Secret；`MYSQL_DATABASE/USER/PASSWORD` 是官方镜像初始化钩子
> - 单副本（`replicas: 1`）：传统关系型数据库不能随意多写扩副本，生产通常采用主从或托管数据库


部署并暴露 Service：

```bash
kubectl apply -f mysql.yaml
kubectl -n wordpress expose deployment mysql --port=3306 --target-port=3306 --name=mysql
```

查看状态（首次初始化数据目录较慢，等待 1–2 分钟）：

```bash
kubectl -n wordpress get pod,svc,pvc
```

```text
# 以下为参考输出示例
NAME                         READY   STATUS    RESTARTS   AGE
pod/mysql-55b646db5d-vht5r   1/1     Running   0          2m

NAME            TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)    AGE
service/mysql   ClusterIP   10.109.236.97   <none>        3306/TCP   2m

NAME                              STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   AGE
persistentvolumeclaim/mysql-pvc   Bound    pvc-e76d5cd0-72fe-4830-87a0-ee44eff2bc19   5Gi        RWO            local-path     2m
```

> ℹ️ **观察点**
> - Pod `mysql-xxx` 为 `Running`——MySQL 初始化完成
> - Service `mysql`（`ClusterIP:3306`）——**WordPress 通过服务名 `mysql` 连接**（[实验 07](07-network-and-service.md) 知识：Service 提供稳定入口）
> - PVC `mysql-pvc` 为 `Bound`（`VOLUME` 为自动生成的 `pvc-<uid>`）——`local-path` 动态创建了 PV


验证数据库可用（`wordpress` 库已自动创建）：

```bash
POD=$(kubectl -n wordpress get pod -l app=mysql -o jsonpath='{.items[0].metadata.name}')
kubectl -n wordpress exec $POD -- mysql -uwordpress -pwordpress123 -e "show databases;"
```

```text
# 以下为参考输出示例
mysql: [Warning] Using a password on the command line interface can be insecure.
Database
information_schema
wordpress
```

> ℹ️ **观察点**
> `wordpress` 数据库已存在——`MYSQL_DATABASE=wordpress` 初始化生效，Secret 注入密码认证成功。


**清理**

> 本 Lab 创建的 `wordpress` 命名空间、`mysql-pass` Secret、`mysql-pvc` 与 `mysql` Deployment/Service 留供 Lab 2–6 复用，将在 Lab 5/Lab 6 末尾按序统一清理。

---

## Lab 2 发布 WordPress（Deployment + Service + PVC）

> **目标**：部署 WordPress 前端（PHP + Apache），连接 MySQL，并把站点文件（主题/上传）持久化到 PVC。
> **验证概念**：WordPress 通过**环境变量**（`WORDPRESS_DB_*`，[实验 06](06-configmap-and-secret.md) env 注入）连接 MySQL；站点目录 `/var/www/html` 挂 PVC（[实验 08](08-storage.md)）；`readinessProbe`（[实验 02](02-pod.md) Lab 8）保证就绪才接流量。

创建 WordPress 的 PVC（`wordpress-pvc.yaml`）：

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: wordpress-pvc
  namespace: wordpress
spec:
  accessModes:
  - ReadWriteOnce
  storageClassName: local-path
  resources:
    requests:
      storage: 2Gi
```

```bash
kubectl apply -f wordpress-pvc.yaml
```

创建 WordPress Deployment（`wordpress.yaml`）：

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: wordpress
  namespace: wordpress
spec:
  replicas: 1
  selector:
    matchLabels:
      app: wordpress
  template:
    metadata:
      labels:
        app: wordpress
    spec:
      volumes:
      - name: wp-data
        persistentVolumeClaim:
          claimName: wordpress-pvc
      containers:
      - name: wordpress
        image: wordpress:php8.2-apache
        env:
        - name: WORDPRESS_DB_HOST
          value: mysql                    # Service 名（实验 07 DNS）
        - name: WORDPRESS_DB_USER
          value: wordpress
        - name: WORDPRESS_DB_PASSWORD
          valueFrom:
            secretKeyRef:
              name: mysql-pass            # 与 MySQL 共享同一个 Secret（实验 06）
              key: password
        - name: WORDPRESS_DB_NAME
          value: wordpress
        ports:
        - containerPort: 80
        readinessProbe:                   # 就绪探针（实验 02 Lab 8）：就绪才接流量
          httpGet:
            path: /
            port: 80
          initialDelaySeconds: 10
          periodSeconds: 5
        volumeMounts:
        - name: wp-data
          mountPath: /var/www/html
```

> 📝 **配置要点**
> - `WORDPRESS_DB_HOST: mysql`：直接填写同命名空间 Service 名（CoreDNS 解析为 ClusterIP），Pod 重建不影响连接
> - `WORDPRESS_DB_PASSWORD` 使用 `secretKeyRef` 引用 `mysql-pass`——应用与数据库共享 Secret（配置外部化）
> - `readinessProbe`：确保 WordPress 连上 MySQL 并初始化完成后再接入 Service 流量


> ⚠️ **生产避坑（大镜像拉取慢应对）**

`wordpress:php8.2-apache` 镜像体积约 600MB，在国内网络下部分免费加速站可能限速。若拉取超时，可在运行节点用 `ctr` 预拉取后打标：

```bash
ctr -n k8s.io images pull docker.m.daocloud.io/library/wordpress:php8.2-apache \
  && ctr -n k8s.io images tag docker.m.daocloud.io/library/wordpress:php8.2-apache \
     docker.io/library/wordpress:php8.2-apache
```

拉取完成后删除卡住的 Pod 触发重建，kubelet 会直接使用本地镜像秒级启动。


部署并暴露 Service：

```bash
kubectl apply -f wordpress.yaml
kubectl -n wordpress expose deployment wordpress --port=80 --target-port=80 --name=wordpress
```

查看状态：

```bash
kubectl -n wordpress get pod,svc
```

```text
# 以下为参考输出示例
NAME                             READY   STATUS    RESTARTS   AGE
pod/mysql-55b646db5d-vht5r       1/1     Running   0          10m
pod/wordpress-64cd84dd9-tq44d    1/1     Running   0          9m

NAME                TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)    AGE
service/mysql       ClusterIP   10.109.236.97   <none>        3306/TCP   10m
service/wordpress   ClusterIP   10.101.240.46   <none>        80/TCP     9m
```

> ℹ️ **观察点**
> `wordpress-xxx` 显示 `1/1 Running`——`readinessProbe` 已通过（WordPress 成功连上 MySQL）。


验证 WordPress 页面（首次访问返回 302 重定向到安装页，用 `-L` 跟随）：

```bash
WPIP=$(kubectl -n wordpress get pod -l app=wordpress -o jsonpath='{.items[0].status.podIP}')
curl -sL http://$WPIP | grep -o '<title>[^<]*'
```

```text
# 以下为参考输出示例
<title>WordPress › Installation
```

> ℹ️ **观察点**
> 返回 `<title>WordPress › Installation`——WordPress 安装向导已可访问。


**清理**

> 本 Lab 创建的 `wordpress-pvc` 与 `wordpress` Deployment/Service 留供 Lab 3–6 复用，将在 Lab 5/Lab 6 末尾按序统一清理。

---

## Lab 3 水平扩展（多副本 + HPA）

> **目标**：把 WordPress 扩到多副本，并用 HPA 按 CPU 自动伸缩。
> **验证概念**：WordPress 前端理论上可水平扩展（[实验 03](03-workload-scheduling.md) Deployment + [实验 05](05-performance-and-monitoring.md) HPA）；但本实验共享同一个 `local-path` RWO PVC，直观暴露单节点存储对跨节点扩容的约束。

> ⚠️ **生产避坑（local-path 单节点限制）**
> `wordpress-pvc` 使用 `local-path`（节点本地存储 + `ReadWriteOnce`），**同一时刻只能被同一节点上的 Pod 挂载**。因此多副本会聚集在同一节点上；生产多副本共享媒体文件必须改用 NFS / 云文件存储（`ReadWriteMany`，见 [实验 08](08-storage.md) Lab 7）或对象存储（S3/OSS/GCS）。


扩到 2 副本并观察节点分布：

```bash
kubectl -n wordpress scale deployment wordpress --replicas=2
kubectl -n wordpress get pod -o wide | grep wordpress
```

```text
# 以下为参考输出示例
wordpress-64cd84dd9-tq44d    1/1     Running   0          12m   10.244.135.63   node2   <none>   <none>
wordpress-64cd84dd9-zx7p2    1/1     Running   0          30s   10.244.135.64   node2   <none>   <none>
```

> ℹ️ **观察点**
> 2 个副本均落在 `node2`——因为 `wordpress-pvc` 绑定在 `node2` 本地，调度器只能将新副本调度至同节点。


创建 HPA（按 CPU 自动伸缩）：

```bash
kubectl -n wordpress autoscale deployment wordpress --cpu=60% --min=1 --max=5
kubectl -n wordpress get hpa
```

```text
# 以下为参考输出示例
NAME        REFERENCE              TARGETS         MINPODS   MAXPODS   REPLICAS   AGE
wordpress   Deployment/wordpress   cpu: 0%/60%     1         5         2          20s
```

> ℹ️ **观察点**
> `cpu: 0%/60%` 说明 `metrics-server` 正在采集指标（[实验 05](05-performance-and-monitoring.md) Lab 2）。**提示**：旧参数 `--cpu-percent=60` 已弃用，Kubernetes v1.38 统一使用 `--cpu=60%`。


手动触发扩容观察（可选：模拟 HTTP 压力）：

```bash
kubectl -n wordpress run load --image=busybox:1.36 --restart=Never -- sh -c \
  "while true; do wget -q -O- http://wordpress >/dev/null 2>&1; done"
kubectl -n wordpress get hpa -w
# 观察完毕后按 Ctrl+C 并清理压测 Pod：
kubectl -n wordpress delete pod load
```

> ℹ️ **观察点**
> 持续请求会让 WordPress CPU 利用率上升，HPA 超过 60% 阈值后会自动调高副本数（上限 5）。


---

## Lab 4 Gateway API 域名发布与完整链路验证

> **目标**：使用 Kubernetes 标准 **Gateway API**（`Gateway` + `HTTPRoute` 挂载至 **Envoy Gateway v1.10**）将 WordPress 发布为域名 `wp.example.com`，并验证完整七层请求链路。
> **验证概念**：[实验 07](07-network-and-service.md) Lab 5 的综合应用——`wp.example.com → Envoy Gateway（Gateway）→ HTTPRoute → wordpress Service → Pod → MySQL`。

> ⚠️ **版本演进与集群实测说明**
> 社区 `kubernetes/ingress-nginx` 已于 **2026 年 3 月 24 日归档退役（EOL）**，不再发布安全补丁。本实验主线已全面升级为 **Gateway API（`HTTPRoute` 挂载至 Envoy Gateway v1.10.0）**，已于 2026-12 在 3 节点 Kubernetes v1.38.0 集群实测通过。请确保已完成 [实验 07](07-network-and-service.md) Lab 5 部署 Envoy Gateway；下方清单已幂等包含 `GatewayClass eg` 声明，即使实验 07 清理过也可直接运行。


创建 `wordpress` 命名空间专属的 `Gateway` 与 `HTTPRoute`（`wordpress-gateway.yaml`）：

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: GatewayClass
metadata:
  name: eg
spec:
  controllerName: gateway.envoyproxy.io/gatewayclass-controller
---
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: wp-gateway
  namespace: wordpress
spec:
  gatewayClassName: eg
  listeners:
  - name: http
    protocol: HTTP
    port: 80
    allowedRoutes:
      namespaces:
        from: Same
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: wordpress-route
  namespace: wordpress
spec:
  parentRefs:
  - name: wp-gateway
  hostnames:
  - "wp.example.com"
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /
    backendRefs:
    - name: wordpress
      port: 80
```

> 📝 **配置要点**
> - `Gateway.spec.gatewayClassName: eg`：复用 [实验 07](07-network-and-service.md) Lab 5 部署的 Envoy Gateway 控制器
> - `HTTPRoute.spec.parentRefs`：将路由规则挂载到 `wp-gateway`
> - `hostnames: ["wp.example.com"]` 与 `backendRefs`（`wordpress:80`）：无需任何厂商私有注解，声明式完成域名路由


应用清单并检查状态条件：

```bash
kubectl apply -f wordpress-gateway.yaml
kubectl -n wordpress get pod,pvc,gateway,httproute
kubectl -n wordpress describe httproute wordpress-route | grep -A 16 "Status:"
```

```text
NAME                             READY   STATUS    RESTARTS   AGE
pod/mysql-0                      1/1     Running   0          105s
pod/wordpress-6d979dc4c5-w574f   1/1     Running   0          105s

NAME                                 STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
persistentvolumeclaim/data-mysql-0   Bound    pvc-6c4f2aa4-e0cb-426a-9c18-3ad665b6b954   2Gi        RWO            local-path     <unset>                 105s

NAME                                           CLASS   ADDRESS   PROGRAMMED   AGE
gateway.gateway.networking.k8s.io/wp-gateway   eg                False        105s

NAME                                                  HOSTNAMES            AGE
httproute.gateway.networking.k8s.io/wordpress-route   ["wp.example.com"]   105s
```

完整链路验证（模拟域名访问；首次访问根路径返回 302 重定向到安装页）：

```bash
# 获取 Envoy Gateway 为 wp-gateway 创建的数据面 Service IP（自建裸机集群也可使用其 NodePort）
WP_GW_IP=$(kubectl get svc -n envoy-gateway-system -l gateway.envoyproxy.io/owning-gateway-name=wp-gateway -o jsonpath='{.items[0].spec.clusterIP}')
echo "WordPress Gateway Proxy IP: ${WP_GW_IP}"

# 方式 A：直接请求安装页路径（绕过 302 重定向）
curl -s -H "Host: wp.example.com" "http://${WP_GW_IP}/wp-admin/install.php" | grep -o '<title>[^<]*'

# 方式 B：请求根路径查看 302 重定向（证明七层路由已到达 WordPress）
curl -s -o /dev/null -w "HTTP %{http_code} -> %{redirect_url}\n" -H "Host: wp.example.com" "http://${WP_GW_IP}/"
```

```text
WordPress Gateway Proxy IP: 10.105.53.120
# 方式 A：
<title>WordPress &rsaquo; Installation
# 方式 B：
HTTP 302 -> http://wp.example.com/wp-admin/install.php
```

> ℹ️ **观察点（v1.38.0 + Envoy Gateway v1.10.0 实测验证）**
> 1. 与 [实验 07](07-network-and-service.md) Lab 5 相同：自建集群无云 LoadBalancer 时，`wp-gateway` 顶层 `PROGRAMMED` 列显示 `False`（`AddressNotAssigned`），但 Listener 与 `wordpress-route` 均为 `Accepted=True`、`ResolvedRefs=True`，数据面代理 Service 已分配 `ClusterIP` 与 `NodePort` 可正常转发。
> 2. 方式 A 返回 `<title>WordPress &rsaquo; Installation`，证明 `wp.example.com → Envoy Gateway → HTTPRoute → wordpress Service → Pod → MySQL（local-path 持久化卷）` 全链路打通。
> 3. 方式 B 返回 `HTTP 302 -> http://wp.example.com/wp-admin/install.php`；若在生产环境将 DNS 指向网关公网地址/LoadBalancer IP，浏览器直接访问 `http://wp.example.com` 即可。


> 📝 **传统 Ingress 对照与 ingress-nginx 退役说明**

在存量老集群中，你可能仍会遇到以下 `networking.k8s.io/v1` Ingress 写法（**新集群严禁继续部署社区 `ingress-nginx`**，该仓库已于 **2026-03-24 归档退役**）：

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: wordpress
  namespace: wordpress
spec:
  ingressClassName: nginx          # 对应 Gateway API 的 GatewayClass / Gateway
  rules:
  - host: wp.example.com           # 对应 HTTPRoute spec.hostnames
    http:
      paths:
      - path: /                    # 对应 HTTPRoute rules[].matches[].path
        pathType: Prefix
        backend:
          service:
            name: wordpress        # 对应 HTTPRoute rules[].backendRefs
            port:
              number: 80
```

迁移工具参考：`ingress2gateway print --providers=ingress-nginx` 可将存量 Ingress 自动转为标准 `Gateway` + `HTTPRoute` YAML 草案。


**清理**

> 本 Lab 创建的 `wp-gateway` 与 `wordpress-route` 留供后续验证使用，将在 Lab 5/Lab 6 末尾统一清理。

---

## Lab 5 数据持久化验证与清理

> **目标**：验证“删掉 Pod 数据仍在”（持久化的意义），然后按序清理全部资源（若还要继续做 Lab 6，请先跳过清理步骤）。
> **验证概念**：WordPress 站点文件在 `wordpress-pvc`、数据库在 `mysql-pvc`——**删除 Pod 甚至重建 Deployment，数据均原样保留**（[实验 08](08-storage.md) 核心认知）。

**验证持久化（写入 → 删 Pod → 数据仍在）**：

```bash
# ① 在 PVC 里写一个标识文件
WP_POD=$(kubectl -n wordpress get pod -l app=wordpress -o jsonpath='{.items[0].metadata.name}')
kubectl -n wordpress exec $WP_POD -- sh -c "echo persistence-ok > /var/www/html/persist.txt"

# ② 删除全部 WordPress Pod（模拟故障/重建）
kubectl -n wordpress delete pod -l app=wordpress

# ③ 等待新 Pod 就绪后检查数据
kubectl -n wordpress rollout status deployment/wordpress
WP_POD2=$(kubectl -n wordpress get pod -l app=wordpress -o jsonpath='{.items[0].metadata.name}')
kubectl -n wordpress exec $WP_POD2 -- cat /var/www/html/persist.txt
```

```text
# 以下为参考输出示例
persistence-ok
```

> ℹ️ **观察点**
> 新 Pod 中依然能读出 `persistence-ok`——证明“应用无状态、数据有状态”的架构分离（[实验 03](03-workload-scheduling.md) / [实验 08](08-storage.md)）。


**清理（按序：先入口后业务，先应用后数据）**

> 如果计划继续执行 **Lab 6**，请暂缓删除以下资源，在 Lab 6 结束后统一清理。

```bash
# ① 删除 Gateway API 路由与网关、HPA（先停流量与自动伸缩）
kubectl -n wordpress delete -f wordpress-gateway.yaml
kubectl -n wordpress delete hpa wordpress

# ② 删除 Deployment 和 Service
kubectl -n wordpress delete deployment wordpress mysql
kubectl -n wordpress delete svc wordpress mysql

# ③ 删除 PVC（确认不再需要数据！local-path 默认 Delete 会一并清理数据目录）
kubectl -n wordpress delete pvc wordpress-pvc mysql-pvc

# ④ 删除 Secret 与命名空间
kubectl -n wordpress delete secret mysql-pass
kubectl delete ns wordpress

# ⑤ 确认清空
kubectl get ns | grep wordpress || echo "wordpress 命名空间已删除"
```

---

## Lab 6 WordPress 生产化（可选·进阶）

> **目标**：给已跑通的 WordPress 套上生产安全网：**PDB（驱逐保护）+ 资源配额 + `livenessProbe` + `preStop` 优雅退出**——演练“从能跑 → 生产可用”的收尾动作。
> **验证概念**：高可用收尾组合：**PDB 保副本**（[实验 04](04-resource-scheduling.md) Lab 5）、**配额控总量**（[实验 05](05-performance-and-monitoring.md) Lab 4）、**探针 + `preStop` 保优雅**（[实验 02](02-pod.md) Lab 8/9）。

在 `wordpress` 命名空间补齐生产护栏：

```bash
# ① PDB：保证 WordPress 至少 1 个副本可用（节点 drain 时受保护）
cat > wp-pdb.yaml <<'EOF'
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: wordpress-pdb
  namespace: wordpress
spec:
  minAvailable: 1
  selector:
    matchLabels:
      app: wordpress
EOF
kubectl apply -f wp-pdb.yaml
kubectl -n wordpress get pdb wordpress-pdb

# ② 资源配额：给 wordpress 命名空间设置总量上限（防单应用吃光集群）
cat > wp-quota.yaml <<'EOF'
apiVersion: v1
kind: ResourceQuota
metadata:
  name: wp-quota
  namespace: wordpress
spec:
  hard:
    requests.cpu: "2"
    requests.memory: 2Gi
    limits.cpu: "4"
    limits.memory: 4Gi
EOF
kubectl apply -f wp-quota.yaml
kubectl -n wordpress describe quota wp-quota

# ③ 给 WordPress Deployment 补 livenessProbe + requests/limits + preStop
kubectl -n wordpress patch deployment wordpress --patch '{
  "spec": {
    "template": {
      "spec": {
        "containers": [{
          "name": "wordpress",
          "livenessProbe": {
            "httpGet": {"path": "/", "port": 80},
            "initialDelaySeconds": 30, "periodSeconds": 10
          },
          "resources": {"requests": {"cpu": "100m", "memory": "128Mi"},
                        "limits":   {"cpu": "500m", "memory": "512Mi"}},
          "lifecycle": {"preStop": {"exec": {"command": ["/bin/sh", "-c", "sleep 5"]}}}
        }]
      }
    }
  }
}'
kubectl -n wordpress rollout status deployment/wordpress
kubectl -n wordpress get pods -l app=wordpress
```

> 📝 **配置要点**
> - **PDB**（[实验 04](04-resource-scheduling.md) Lab 5）：`minAvailable: 1` 确保 `kubectl drain` 期间至少留 1 个副本提供服务（见 [实验 12](12-cluster-maintenance.md) Lab 3）
> - **ResourceQuota**（[实验 05](05-performance-and-monitoring.md) Lab 4）：限制命名空间总量；若后续新 Pod 未声明 requests/limits，会被准入拒绝（可配合 LimitRange 默认值）
> - **livenessProbe**（[实验 02](02-pod.md) Lab 8）：`initialDelaySeconds: 30` 避免启动慢误杀
> - **preStop**（[实验 02](02-pod.md) Lab 9）：终止前先等待 5 秒，让 Service EndpointSlice 摘除完毕再停容器，减少滚动更新期间的 502/连接断开


> ℹ️ **观察点**
> `kubectl -n wordpress get pods -l app=wordpress` 显示新 Pod `1/1 Running` 且 `RESTARTS` 为 `0`；执行 `kubectl -n wordpress rollout restart deployment wordpress` 可观察旧 Pod 在 `Terminating` 状态停留约 5 秒（`preStop` 生效）。


**清理（含 Lab 1–6 全部资源，一次性收尾）**

```bash
kubectl -n wordpress delete pdb wordpress-pdb
kubectl -n wordpress delete quota wp-quota
kubectl -n wordpress delete -f wordpress-gateway.yaml
kubectl -n wordpress delete hpa wordpress
kubectl -n wordpress delete deployment wordpress mysql
kubectl -n wordpress delete svc wordpress mysql
kubectl -n wordpress delete pvc wordpress-pvc mysql-pvc   # 确认不要数据再删
kubectl -n wordpress delete secret mysql-pass
kubectl delete ns wordpress
```

---

## 本章小结

| 实验 | 验证的知识点（对应实验） | 关键资源 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 MySQL 数据库 | Secret 密码（[实验 06](06-configmap-and-secret.md)）、PVC 持久化（[实验 08](08-storage.md)） | `mysql` Deployment、`mysql-pvc`、`mysql-pass` | 必做 |
| Lab 2 发布 WordPress | env 注入（[实验 06](06-configmap-and-secret.md)）、`readinessProbe`（[实验 02](02-pod.md)）、Service/DNS（[实验 07](07-network-and-service.md)） | `wordpress` Deployment/Service、`wordpress-pvc` | 必做 |
| Lab 3 水平扩展 | Deployment 扩缩容（[实验 03](03-workload-scheduling.md)）、HPA（[实验 05](05-performance-and-monitoring.md)） | `scale`、`autoscale --cpu=60%` | 必做 |
| Lab 4 Gateway API 域名发布 | `Gateway`/`HTTPRoute`（[实验 07](07-network-and-service.md)）与 Ingress 对照 | `wp-gateway`、`wordpress-route`、Envoy Gateway | 必做 |
| Lab 5 数据持久化验证与清理 | PV/PVC 持久性（[实验 08](08-storage.md)）与按序清理 | 删 Pod 数据仍在、有序删除 | 必做 |
| Lab 6 WordPress 生产化 | PDB（[实验 04](04-resource-scheduling.md)）、配额（[实验 05](05-performance-and-monitoring.md)）、探针/preStop（[实验 02](02-pod.md)） | `PodDisruptionBudget`、`ResourceQuota`、`livenessProbe`、`preStop` | 可选·进阶 |

**核心认知**：

1. **完整链路**：`域名 → Gateway API（Gateway + HTTPRoute）→ Service → Deployment(Pod) → PVC / MySQL`——每一步缺一不可
2. **数据与应用分离**：WordPress 前端无状态、数据库与上传文件进 PVC——这是云原生应用的根本设计原则
3. **Secret 贯穿全程**：数据库密码只在 `mysql-pass` Secret 里定义一次，两端通过 `secretKeyRef` 引用，YAML 不存明文
4. **水平扩展的前提是存储可共享**：`local-path` 是单节点 RWO 存储，跨节点多副本必须升级为 RWX 共享存储（[实验 08](08-storage.md) Lab 7）或对象存储
5. **排障闭环**：异常时按 [实验 10](10-troubleshooting.md) 三板斧（`describe` → `logs` → `events`）逐层排查 Gateway/HTTPRoute 状态、Service EndpointSlice、Secret 引用与数据库连接


---

# 实验 12 集群维护与运维

> **对应教材**：第 14 章 集群维护与运维 ｜ **版本基线**：Kubernetes v1.38（升级路径 v1.37 → v1.38） ｜ **实验规模**：4 个 Lab（3 必做 / 1 可选） ｜ **CKA 考核域**：域 1 集群架构、安装与配置（25%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 `node1` 控制面上操作）
- **自包含说明**：本实验全部命令已内嵌，无需克隆外部仓库
- **本章定位**：掌握“集群装好之后怎么管”的核心运维技能——**etcd 备份与恢复**（保命技能）、**kubeadm 升级**（`v1.37 → v1.38`）、**节点维护综合演练**（维护窗口全流程）

> ℹ️ **参考输出说明**
> 各 Lab 中的终端输出为参考示例（基于 `192.168.0.x` 内网约定），实际哈希、`REVISION`、`AGE` 与节点日期会因环境不同而异，请重点关注输出**结构与关键字段**。Lab 2 的 `kubeadm` 滚动升级（`v1.37.4 → v1.38.0`）已于 2026-12 在 3 节点集群端到端实测通过并回填真实回显。


**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 etcd 备份与恢复 | 快照/恢复五步，保命技能 | 必做 |
| Lab 2 kubeadm 集群升级 | 先控制面后 worker，不能跳版本（v1.37 → v1.38） | 必做 |
| Lab 3 节点维护综合演练 | cordon/drain/uncordon + PDB | 必做 |
| Lab 4 证书续期演练（可选·进阶） | `kubeadm certs renew` + 证书检查 | 可选·进阶 |

---

## Lab 1 etcd 备份与恢复

> **目标**：用 `etcdctl` 给 etcd 打快照（备份集群全部状态），并掌握恢复流程（CKA 必考）。
> **验证概念**：**etcd 存了集群的“全部家当”**（所有 API 对象：Pod/Deployment/ConfigMap 等），丢了 etcd = 丢了整个集群；备份 = 导出一份快照文件，恢复 = 用快照重建数据目录。生产上**每天备份 etcd** 是标准运维动作。

查看 etcd 运行状态与证书路径：

```bash
kubectl get pods -n kube-system | grep etcd
ls /etc/kubernetes/pki/etcd/
```

```text
# 以下为参考输出示例
etcd-node1                          1/1     Running   0          243d
ca.crt  ca.key  healthcheck-client.crt  healthcheck-client.key  peer.crt  peer.key  server.crt  server.key
```

> ℹ️ **观察点**
> etcd 以静态 Pod 跑在 master（`etcd-node1`）；连接 etcd 需要 TLS 三件套：`ca.crt`（校验 etcd 服务端）+ `server.crt/server.key`（客户端身份）——备份命令里都要用到。


创建备份目录并打快照：

```bash
mkdir -p /backup/etcd
etcdctl --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  snapshot save /backup/etcd/snapshot-$(date +%F).db
```

> 📝 **配置要点**
> `etcdctl` 三件套参数（CKA 必背）：
>
> - `--endpoints=https://127.0.0.1:2379`：etcd 本地端点（2379 是客户端端口）
> - `--cacert/--cert/--key`：**TLS 三件套**：CA 证书 + 客户端证书/私钥（即上一步 `ls` 看到的三个文件）
> - `snapshot save <文件>`：导出快照；文件名带日期便于区分（etcd 3.4+ 默认 v3 API，无需再设 `ETCDCTL_API=3`）
> - 若宿主机未单独安装 `etcdctl` 二进制（kubeadm 默认不带），可用 `kubectl -n kube-system exec etcd-node1 -- etcdctl ...` 调用容器内自带版本，或用 `etcdutl` 校验/恢复离线快照


验证快照：

```bash
etcdctl snapshot status /backup/etcd/snapshot-*.db -w table
```

```text
# 以下为参考输出示例
+----------+----------+------------+------------+
|   HASH   | REVISION | TOTAL KEYS | TOTAL SIZE |
+----------+----------+------------+------------+
| 8f9c1d2e |   482913 |      15230 |  4.1 MB    |
+----------+----------+------------+------------+
```

> ℹ️ **观察点**
> `snapshot status` 显示快照健康：`REVISION`（etcd 修订号）、`TOTAL KEYS`（集群内全部对象键数）、`TOTAL SIZE`（快照大小）——**快照有效，随时可以恢复**。


恢复流程（理解并按步骤在独立演练集群验证，**切勿在正常业务集群上直接覆盖**）：

```bash
# 1. 停掉 apiserver（静态 Pod：移走 manifest 文件）
mv /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/

# 2. 用快照恢复到新数据目录（etcd 3.5+ / 3.6+ 亦可使用 etcdutl snapshot restore）
etcdctl snapshot restore /backup/etcd/snapshot-2026-12-28.db \
  --data-dir=/var/lib/etcd-restore

# 3. 用恢复出的目录替换 etcd 数据目录（原目录备份后留存回退）
mv /var/lib/etcd /var/lib/etcd.orig
mv /var/lib/etcd-restore /var/lib/etcd

# 4. 恢复 apiserver manifest，etcd/apiserver 自动重启
mv /tmp/kube-apiserver.yaml /etc/kubernetes/manifests/

# 5. 验证集群恢复
kubectl get nodes
```

> ℹ️ **观察点**
> 恢复五步的核心逻辑：
>
> - 第 1 步：先停 apiserver——**避免恢复期间它向 etcd 写入新数据**覆盖恢复结果
> - 第 2 步：`snapshot restore` 生成**新的数据目录**（恢复不直接覆盖原目录，防止误操作）
> - 第 3–4 步：目录替换 + 恢复 manifest，etcd 用新数据重启、apiserver 重新连上
> - 第 5 步：`kubectl get nodes` 正常 = 恢复成功（数据回滚到快照时刻）


> ⚠️ **生产避坑**
> **备份策略（生产认知）**：备份周期（每日 + 重大变更前）、保留策略（滚动保留 N 份）、**异地存放**（快照必须与控制面节点分离存储），并定期做**恢复演练**——备份能不能用，只有真正恢复过才知道。同时若集群启用了 etcd 静态加密（见 [实验 09](09-authentication-and-authorization.md) Lab 9），**EncryptionConfiguration 密钥必须与快照分开备份保存**，否则有快照也无法解密 Secret！


**清理**

```bash
# 本 Lab 无集群资源改动；快照文件保留在 /backup/etcd 供 Lab 2 升级前备份留档
echo "快照已保存：$(ls /backup/etcd/)"
```

---

## Lab 2 kubeadm 集群升级

> **目标**：用 `kubeadm` 把集群从 **v1.37 升级到 v1.38**（先控制面后 worker），掌握标准升级流程（CKA 必考）。
> **验证概念**：`kubeadm` 升级有**固定顺序**：① 先升级 `kubeadm` 本身 → ② 控制面节点（`kubeadm upgrade apply`）→ ③ worker 节点（`drain` → `kubeadm upgrade node` → `uncordon`）；每台节点上 `kubelet`/`kubectl` 的版本要**跟 `kubeadm` 一起升**。**严禁跨次要版本跳跃**（如 `1.36 → 1.38` 不受支持，必须逐次 `1.36 → 1.37 → 1.38`）。

> ⚠️ **生产避坑**
> 升级会直接变更正在运行的控制面与节点组件：**升级前必须先完成 Lab 1 的 etcd 快照备份（铁律）**！若你的实验集群已经是 `v1.38`，请通读命令并核对 `kubeadm upgrade plan` 输出，或在专门的 `v1.37` 实验集群上实操演练；以下步骤中的补丁号 `1.38.x` 仅作占位，**以 `kubeadm upgrade plan` 与软件源实际可用版本为准**。


> 🎯 **CKA 考点**
> 新版 CKA 考察“域 1 集群维护与升级”时，常见陷阱有两个：① 忘了先执行 `apt-mark unhold` 导致包版本锁定无法更新；② 升级控制面或节点 `kubelet` 后忘了执行 `systemctl daemon-reload && systemctl restart kubelet`。


**① 查看当前版本与软件源配置（以 `v1.37.4` 起始集群实测为例）**：

```bash
kubeadm version -o short
kubectl get nodes -o wide
```

```text
v1.37.4
NAME    STATUS   ROLES           AGE   VERSION   INTERNAL-IP    EXTERNAL-IP   OS-IMAGE             CONTAINER-RUNTIME
node1   Ready    control-plane   10m   v1.37.4   192.168.0.11   <none>        Ubuntu 24.04.5 LTS   containerd://2.4.3
node2   Ready    <none>          9m    v1.37.4   192.168.0.12   <none>        Ubuntu 24.04.5 LTS   containerd://2.4.3
node3   Ready    <none>          9m    v1.37.4   192.168.0.13   <none>        Ubuntu 24.04.5 LTS   containerd://2.4.3
```

**② 更新 apt 软件源至 `v1.38` 仓库（Ubuntu 24.04，所有节点执行）**：

```bash
# 将 Kubernetes 社区源中的版本号从 v1.37 切换至 v1.38
sudo sed -i 's/v1\.37/v1.38/g' /etc/apt/sources.list.d/kubernetes.list
sudo apt-get update
apt-cache madison kubeadm | head -5
```

**③ 控制面节点（`node1`）升级步骤**：

```bash
# 1. 升级 kubeadm（先升工具本身，再升级集群）
sudo apt-mark unhold kubeadm && sudo apt-get update && sudo apt-get install -y kubeadm=1.38.* && sudo apt-mark hold kubeadm

# 2. 查看升级计划（确认目标版本、组件变更与前置检查项）
sudo kubeadm upgrade plan

# 3. 执行控制面升级（将 v1.38.0 替换为 plan 输出的具体补丁版本）
sudo kubeadm upgrade apply v1.38.0 -y
```

```text
# kubeadm upgrade plan 核心实测输出：
[upgrade/versions] Cluster version: 1.37.4
[upgrade/versions] kubeadm version: v1.38.0
[upgrade/versions] Target version: v1.38.0

COMPONENT                 NODE      CURRENT   TARGET
kube-apiserver            node1     v1.37.4   v1.38.0
kube-controller-manager   node1     v1.37.4   v1.38.0
kube-scheduler            node1     v1.37.4   v1.38.0
kube-proxy                          1.37.4    v1.38.0
CoreDNS                             v1.14.6   v1.15.0
etcd                      node1     3.7.0-0   3.7.3-0

# kubeadm upgrade apply v1.38.0 末尾核心输出：
[upgrade/staticpods] Component "etcd" upgraded successfully!
[upgrade/staticpods] Component "kube-apiserver" upgraded successfully!
[upgrade/staticpods] Component "kube-controller-manager" upgraded successfully!
[upgrade/staticpods] Component "kube-scheduler" upgraded successfully!
[addons] Applied essential addon: CoreDNS
[addons] Applied essential addon: kube-proxy
[upgrade] SUCCESS! A control plane node of your cluster was upgraded to "v1.38.0".
```

**④ 排空控制面并更新 `kubelet`/`kubectl`，重启 `kubelet`**：

```bash
kubectl drain node1 --ignore-daemonsets
sudo apt-mark unhold kubelet kubectl && sudo apt-get update && sudo apt-get install -y kubelet=1.38.* kubectl=1.38.* && sudo apt-mark hold kubelet kubectl
sudo systemctl daemon-reload && sudo systemctl restart kubelet
sleep 8    # 等待控制面 kubelet 重拉静态 kube-apiserver 恢复 6443 端口监听
kubectl uncordon node1
```

> ⚠️ **实测踩坑提示（`uncordon node1` 瞬时拒绝连接）**
> 在 `node1` 执行 `systemctl restart kubelet` 后立即运行 `kubectl uncordon node1`，可能会遇到 `The connection to the server 192.168.0.11:6443 was refused`——这是因为单控制面静态 Pod `kube-apiserver` 正随 kubelet 重载重启，等待 **5–10 秒**后重新执行 `kubectl uncordon node1` 即可成功。


**⑤ worker 节点（`node2`/`node3`）升级步骤（逐台执行）**：

```bash
# 1. 在控制面上排空待升级 worker（实验 04 Lab 4 学过的 drain，业务 Pod 平滑迁移）
kubectl drain node2 --ignore-daemonsets

# 2. 在 node2 上升级 kubeadm + kubelet + kubectl（同样先切好 v1.38 apt 源）
sudo apt-mark unhold kubeadm kubelet kubectl && sudo apt-get update && sudo apt-get install -y kubeadm=1.38.* kubelet=1.38.* kubectl=1.38.* && sudo apt-mark hold kubeadm kubelet kubectl

# 3. 升级该节点的 kubelet 配置
sudo kubeadm upgrade node

# 4. 重启 kubelet 并在控制面恢复调度
sudo systemctl daemon-reload && sudo systemctl restart kubelet
kubectl uncordon node2
```

> 对 `node3` 重复上述步骤 1–4。

**⑥ 验证升级结果**：

```bash
kubectl version
kubectl get nodes -o wide
kubectl get pods -n kube-system
```

```text
Client Version: v1.38.0
Kustomize Version: v5.8.3
Server Version: v1.38.0

NAME    STATUS   ROLES           AGE     VERSION   INTERNAL-IP    EXTERNAL-IP   OS-IMAGE             CONTAINER-RUNTIME
node1   Ready    control-plane   5m46s   v1.38.0   192.168.0.11   <none>        Ubuntu 24.04.5 LTS   containerd://2.4.3
node2   Ready    <none>          5m35s   v1.38.0   192.168.0.12   <none>        Ubuntu 24.04.5 LTS   containerd://2.4.3
node3   Ready    <none>          5m35s   v1.38.0   192.168.0.13   <none>        Ubuntu 24.04.5 LTS   containerd://2.4.3
```

> ℹ️ **观察点（v1.37.4 → v1.38.0 端到端实测验证）**
> 1. `kubectl get nodes` 中三个节点的 `VERSION` 列全部从 `v1.37.4` 平滑升级为 `v1.38.0`，且 `STATUS` 均为 `Ready`；控制面同时自动完成 `CoreDNS v1.14.6 → v1.15.0` 与 `etcd 3.7.0-0 → 3.7.3-0` 升级。
> 2. `kube-system` 下 `kube-apiserver`、`kube-controller-manager`、`kube-scheduler`、`etcd`、`coredns`、`calico-*` 均为 `1/1 Running`。
> 3. **顺序口诀**：`切源 → 升 kubeadm → control-plane upgrade apply → node1 drain/upgrade kubelet/等待恢复/uncordon → worker 逐台 drain/upgrade node/uncordon`；任何一步卡住先看 `kubeadm upgrade plan` 的兼容性提示与 `journalctl -u kubelet -n 50`。


**清理**

```bash
# 本 Lab 为集群级操作；升级完成后验证三节点均 Ready 即可
kubectl get nodes
```

---

## Lab 3 节点维护综合演练（维护窗口全流程）

> **目标**：把“节点要维护（升级/换硬件/重启）”时的标准动作走一遍：**`cordon` 隔离 → `drain` 排空 → 维护 → `uncordon` 恢复**，并观察 PDB 对排空的保护（CKA 域 1 高频场景）。
> **验证概念**：节点维护三步曲——`cordon`（标记不可调度，**已有 Pod 不动**）→ `drain`（驱逐节点上全部 Pod，**业务无感迁移**）→ 维护 → `uncordon`（恢复调度）。`PodDisruptionBudget`（PDB）约束 `drain` 能一次驱逐几个副本——**保障业务可用性**（[实验 04](04-resource-scheduling.md) Lab 5 学过 PDB 创建，本 Lab 看它在真实维护中的作用）。

部署一个有 PDB 保护的应用：

```bash
kubectl create deployment web --image=nginx --replicas=3
kubectl expose deployment web --port=80 --target-port=80
kubectl create poddisruptionbudget web-pdb --selector=app=web --min-available=2
kubectl get pdb
```

```text
# 以下为参考输出示例
NAME      MIN AVAILABLE   MAX UNAVAILABLE   ALLOWED DISRUPTIONS   AGE
web-pdb   2               N/A               1                     10s
```

> ℹ️ **观察点**
> `ALLOWED DISRUPTIONS: 1`——PDB 允许**最多同时驱逐 1 个**副本（3 个副本保证最少 2 个可用）。这是 `drain` 时驱逐数量的“刹车”。


演练维护窗口（以 `node2` 为例）：

```bash
# ① 隔离：标记 node2 不可调度（已有 Pod 继续运行）
kubectl cordon node2
kubectl get nodes                    # node2 显示 SchedulingDisabled

# ② 排空：驱逐 node2 上的业务 Pod（PDB 约束下逐个迁移）
kubectl drain node2 --ignore-daemonsets
kubectl get pods -o wide | grep web  # 3 个 web Pod 全部在 node1/node3

# ③ 模拟维护完成，恢复调度
kubectl uncordon node2
kubectl get nodes                    # node2 恢复 Ready
```

> ℹ️ **观察点**
> 维护三步曲与 PDB 的作用：
>
> - `cordon` 后新 Pod 不再调度到 `node2`，但**已运行的 Pod 不受影响**（维护窗口内服务不中断）
> - `drain` 把业务 Pod 驱逐到其他节点（`--ignore-daemonsets` 是因为 DaemonSet 的 Pod 由控制器管理，不应也不能普通驱逐）
> - **PDB 的作用**：如果没有 PDB，`drain` 可能把 3 个副本瞬间全部驱逐；有 PDB（`min-available=2`）则**逐个驱逐**，服务始终有可用副本——这就是“排空不丢服务”的保障
> - 实际升级（Lab 2）中 worker 的 `drain` 步骤就是这里的第 ② 步


删除 PDB 观察无保护的排空（对比实验）：

```bash
kubectl delete pdb web-pdb
kubectl drain node2 --ignore-daemonsets --force   # 无 PDB 时驱逐不受限（会全部快速驱逐）
kubectl uncordon node2
```

> ℹ️ **观察点**
> 删除 PDB 后 `drain` 不再受限——**PDB 就是业务可用性的保险丝**。生产上核心服务（数据库、网关）必须配 PDB（见 [实验 04](04-resource-scheduling.md) Lab 5）。


**清理**

```bash
kubectl delete deployment web
kubectl delete svc web
```

---

## Lab 4 证书续期演练（可选·进阶）

> **目标**：用 `kubeadm certs renew` 手动续期控制面证书，掌握“证书过期前必须处理”的运维动作。
> **验证概念**：`kubeadm` 集群的**控制面证书默认 1 年有效**（etcd 证书 1 年、apiserver/kubelet 等 CA 签发的 1 年）；到期不处理 → apiserver 拒绝客户端连接、kubelet 无法注册——**证书管理是集群生命周期的定时炸弹**（对应教材 §14.3）。

① 查看全部证书的过期时间（先体检）：

```bash
kubeadm certs check-expiration
```

```text
# 以下为参考输出示例
[check-expiration] Reading configuration from the cluster...
CERTIFICATE                EXPIRES                  RESIDUAL TIME   CERTIFICATE AUTHORITY   EXTERNALLY MANAGED
admin.conf                 Jan 04, 2028 15:04 UTC   364d            ca                      no
apiserver                  Jan 04, 2028 15:04 UTC   364d            ca                      no
...
kubelet.conf               Jan 04, 2028 15:04 UTC   364d            ca                      no
```

> ℹ️ **观察点**
> 每个证书一行，`RESIDUAL TIME` 是剩余天数——**生产巡检重点看这一列**：剩余 < 90 天就该安排续期窗口。


② 手动续期全部证书并重启控制面组件使其加载新证书：

```bash
# 手动续期全部证书（只续期磁盘文件，不自动重启静态 Pod！）
kubeadm certs renew all
kubeadm certs check-expiration   # 再看一遍：EXPIRES 已刷新为 1 年后

# 关键一步：重启控制面组件（先 stop 再 rm，等 kubelet 自动重建静态 Pod）
kubectl get pods -n kube-system | grep -E "kube-apiserver|kube-controller|kube-scheduler|etcd"
for C in $(crictl ps | grep -E "kube-apiserver|kube-controller|kube-scheduler|etcd" | awk '{print $1}'); do
  crictl stop $C 2>/dev/null; crictl rm $C 2>/dev/null
done
sleep 75    # 等 kubelet 重建全部静态 Pod
kubectl get pods -n kube-system | grep -E "kube-apiserver|kube-controller|kube-scheduler|etcd"

# 更新 kubeconfig（admin.conf 也续期了，用新配置访问）
mkdir -p $HOME/.kube
cp -i /etc/kubernetes/admin.conf $HOME/.kube/config
kubectl get nodes   # 正常返回 = 新证书生效
```

> 📝 **配置要点**
> `kubeadm certs renew` 只重签证书文件，**不自动重启组件**（必须手动重启静态 Pod 容器，或临时移出再放回 manifest，让 kubelet 拉起新容器加载新证书）。`kubelet.conf` 客户端证书续期后需重启 kubelet：`systemctl restart kubelet`。`admin.conf` 更新后覆盖 `~/.kube/config`。


> ⚠️ **生产避坑**
> 若需自动续期，可配置 `kubeadm certs renew` 定期巡检任务或启用 kubelet 证书自动轮换（`rotateCertificates: true`）——生产推荐结合告警监控证书剩余有效期（剩余 < 30 天告警），详情见教材第 14 章。


**清理**

```bash
# 本 Lab 无额外业务资源；检查集群状态确认一切正常
kubectl get nodes && kubectl get pods -A | grep -v Running | head
```

---

## 本章小结

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 etcd 备份与恢复 | 快照保存/验证/恢复五步；备份策略 | `etcdctl snapshot save/status/restore`、TLS 三件套 | 必做 |
| Lab 2 kubeadm 集群升级 | 先控制面后 worker 的固定顺序；`v1.37 → v1.38` | `kubeadm upgrade plan/apply/node`、drain/uncordon | 必做 |
| Lab 3 节点维护综合演练 | cordon/drain/uncordon 三步曲；PDB 保护 | `kubectl cordon/drain/uncordon`、`ALLOWED DISRUPTIONS` | 必做 |
| Lab 4 证书续期演练 | 证书体检/续期/重启生效；过期风险防范 | `kubeadm certs check-expiration/renew`、crictl 重启 | 可选·进阶 |

**核心认知**：

1. **etcd 备份是保命技能**：集群全部状态都在 etcd——每日 + 变更前备份、异地存放、定期恢复演练（启用静态加密时别忘单独备份密钥）
2. **升级铁律**：先备份 → 切源升 `kubeadm` → 控制面 `apply` → worker 逐台 `drain/upgrade node/uncordon`；**严禁跨次要版本跳跃**
3. **维护三步曲**：`cordon`（隔离）→ `drain`（排空）→ `uncordon`（恢复）——升级/换硬件/重启的标准姿势
4. **PDB 是业务保险丝**：排空/驱逐时保护最小可用副本数，核心服务必须配置

**与后续/相关实验的衔接**：

- [实验 04 资源调度](04-resource-scheduling.md)：`drain`/`PDB` 概念来源，本章落地为维护窗口全流程
- [实验 09 认证与授权](09-authentication-and-authorization.md)：证书体系与 etcd 静态加密密钥管理
- [实验 10 故障排查](10-troubleshooting.md)：Lab 5 可靠性演练与排空期间业务无损验证


---

# 实验 13 Helm v4 与 Kustomize 应用交付

> **对应教材**：第 17 章 Helm 与 Kustomize ｜ **版本基线**：Kubernetes v1.38.0 · Helm v4.3.3 ｜ **实验规模**：3 个 Lab（2 必做 / 1 推荐） ｜ **CKA 考核域**：域 1 集群架构、安装与配置（25%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`）；已掌握 [实验 09](09-authentication-and-authorization.md) Lab 6 的 Helm 基本命令
- **自包含说明**：本实验所有 Chart 与 Kustomize 文件均在本地生成，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/helm` 下进行（`mkdir -p ~/k8slab/helm && cd ~/k8slab/helm`）

> ⚠️ **Helm v4 版本升级与 Helm v3 EOL 说明**
> 本课程全面适配 **Helm v4.3.3**。官方 **Helm v3 将于 2027 年 2 月结束生命周期（EOL）**，不再接收安全修复。**Helm v4 核心变化**：
>
> - 默认启用 **Server-Side Apply（SSA）**（替代旧的客户端 3-way strategic merge patch，减少字段冲突）
> - `--wait` 默认基于 `kstatus` 状态机判定资源就绪（对 CRD/Gateway 等自定义资源判定更准确）
> - 全面强化 **OCI Registry** 分发与供应链验证（如 `oci://` 协议一等公民支持）
> - 重构插件架构与部分 CLI 默认行为（若存量脚本依赖 Helm v3 行为，请核对官方 v3→v4 迁移指南并做好回归测试）
>
> 若节点尚未安装 Helm v4，可通过官方脚本安装：`curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-4 | bash`（或从 Helm Releases 下载对应 `v4.3.x` 压缩包解压至 `/usr/local/bin/helm`）。


> ℹ️ **参考输出说明**
> 本手册所有 Helm v4.3.3 命令均已于 2026-12 在 Kubernetes v1.38.0 集群实测通过并回填真实回显（`KubeClientVersion: "v1.37"`，与 v1.38.0 集群完全兼容）。


**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 认识 Chart 结构并打包 | `Chart.yaml`/`values.yaml`/`templates` 解剖 + `helm create`/`package` | 必做 |
| Lab 2 install / upgrade / rollback | Release 全生命周期（revision 回滚与 SSA 观察） | 必做 |
| Lab 3 values 多环境 + Kustomize（推荐） | `-f` 环境覆盖 + `kubectl apply -k` | 推荐 |

---

## Lab 1 认识 Chart 结构并打包

> **目标**：解剖一个 Chart 的目录结构，理解“模板 + values”的渲染原理，并完成打包。
> **验证概念**：**Chart = 资源模板 + 默认值**（教材 §17.2.2）——`templates/` 里是带 `{{ .Values.xxx }}` 占位符的 YAML，`values.yaml` 提供默认值；`helm package` 把 Chart 打成可分发的 `.tgz` 安装包。

创建 Chart 骨架并查看版本：

```bash
helm version
helm create myapp
apt-get install -y tree 2>/dev/null   # tree 命令不存在时先装（或用 find myapp -type f 替代）
tree myapp
```

```text
version.BuildInfo{Version:"v4.3.3", GitCommit:"cd79a8946f4c14b5c153fe988f14d0b2fe32f11c", GitTreeState:"clean", GoVersion:"go1.27.4", KubeClientVersion:"v1.37"}
Creating myapp
myapp/
├── Chart.yaml          # 元数据：name/version/appVersion
├── charts/             # （空）子 Chart 依赖
├── templates/          # 资源模板（Go template 语法）
│   ├── NOTES.txt       # 安装后的提示信息
│   ├── _helpers.tpl    # 公共模板片段
│   ├── deployment.yaml
│   ├── hpa.yaml
│   ├── httproute.yaml  # 注：Helm v4 脚手架已内置 Gateway API HTTPRoute 模板
│   ├── ingress.yaml
│   ├── service.yaml
│   ├── serviceaccount.yaml
│   └── tests/          # 安装后测试
└── values.yaml         # 默认配置值
```

> ℹ️ **观察点**
> `helm create` 生成了标准 Chart 骨架——`values.yaml` 是“默认值”，`templates/deployment.yaml` 是“模板”。这正对应教材 §17.2.2 的目录结构解剖。


解剖模板与 values 的对应关系：

```bash
grep -n "replicaCount\|image:" myapp/values.yaml
grep -n "Values" myapp/templates/deployment.yaml | head -5
```

```text
# 以下为参考输出示例
replicaCount: 1
image:
  repository: nginx
  tag: ""
replicas: {{ .Values.replicaCount }}
        image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
```

> 📝 **配置要点**
> 模板与 values 的对应（教材 §17.2.3）：
>
> - `values.yaml` 里的 `replicaCount: 1`、`image.repository: nginx` → 模板里 `{{ .Values.replicaCount }}`、`{{ .Values.image.repository }}`
> - `{{ .Values.image.tag | default .Chart.AppVersion }}`：管道语法，tag 为空时回退使用 Chart 的 `appVersion`
> - **模板不写死数值，values 提供默认值**——这就是“一套 Chart 跑所有环境”的基础


渲染检查（不安装，先看渲染结果）：

```bash
helm template myapp ./myapp | grep -A3 "replicas:\|image:"
```

```text
# Source: myapp/templates/deployment.yaml
replicas: 1
...
        image: "nginx:1.16.0"
```

> ℹ️ **观察点**
> `helm template` 把模板渲染成最终 YAML——`replicas: 1`（来自 values）、`image` 为仓库名与默认 `appVersion` 拼接。**先渲染后安装**是 Helm 排障与评审的第一利器（教材 §17.2.3）。


打包 Chart：

```bash
helm package ./myapp
ls -la myapp-*.tgz
```

```text
Successfully packaged chart and saved it to: /root/k8slab/helm/myapp-0.1.0.tgz
```

> ℹ️ **观察点**
> `myapp-0.1.0.tgz` 生成——版本号来自 `Chart.yaml` 的 `version: 0.1.0`。**打包后的 `.tgz` 就是可分发、可推送到 OCI 仓库（`helm push myapp-0.1.0.tgz oci://<registry>/charts`）的标准安装包**（教材 §17.4.1）。


**清理**

```bash
rm -f myapp-*.tgz
```

> 说明：Chart 目录 `myapp/` 保留（Lab 2 继续复用）。

---

## Lab 2 install / upgrade / rollback

> **目标**：完成 Release 的完整生命周期——安装、升级（改 values）、回滚（revision 机制），并体会 Helm v4 默认 Server-Side Apply 的行为。
> **验证概念**：**Release 是 Chart 的一次部署实例**（教材 §17.2.1）——`helm install` 创建 revision 1；`helm upgrade` 生成 revision 2；`helm rollback` 一键回到旧 revision——与 Deployment 的 revision 机制同源，但粒度是“整个应用包”。

安装 Release：

```bash
helm install myapp ./myapp --wait
helm list
```

```text
NAME: myapp
LAST DEPLOYED: Mon Dec 28 06:00:35 2026
NAMESPACE: default
STATUS: deployed
REVISION: 1
DESCRIPTION: Install complete

NAME    NAMESPACE   REVISION    UPDATED                                 STATUS      CHART           APP VERSION
myapp   default     1           2026-12-28 06:00:35.147601827 +0000 UTC deployed    myapp-0.1.0     1.16.0
```

> ℹ️ **观察点**
> `helm list` 显示 `REVISION: 1`——**安装即 revision 1**。`kubectl get all -l app.kubernetes.io/instance=myapp` 可查看 Chart 模板生成的全部资源。


升级（改 values）：

```bash
helm upgrade myapp ./myapp --set replicaCount=3 --wait
helm list
kubectl get deploy myapp   # 副本变 3
```

```text
Release "myapp" has been upgraded. Happy Helming!
NAME: myapp
LAST DEPLOYED: Mon Dec 28 06:00:39 2026
NAMESPACE: default
STATUS: deployed
REVISION: 2
DESCRIPTION: Upgrade complete

NAME    READY   UP-TO-DATE   AVAILABLE   AGE
myapp   3/3     3            3           1m
```

> ℹ️ **观察点**
> `REVISION` 变 `2`，`kubectl get deploy` 副本 `3/3`——`--set replicaCount=3` 覆盖了 values 默认值（values 优先级：`--set` > `-f` 文件 > 默认值）。在 Helm v4 中，升级默认通过 Server-Side Apply（SSA）提交字段所有权，可通过 `kubectl get deploy myapp -o yaml --show-managed-fields | grep -A3 manager:` 观察 `helm` 的字段托管记录。


回滚：

```bash
helm history myapp
helm rollback myapp 1 --wait
helm history myapp
kubectl get deploy myapp   # 副本回到 1
```

```text
REVISION    UPDATED                     STATUS      CHART           APP VERSION     DESCRIPTION
1           Mon Dec 28 06:00:35 2026    superseded  myapp-0.1.0     1.16.0          Install complete
2           Mon Dec 28 06:00:39 2026    deployed    myapp-0.1.0     1.16.0          Upgrade complete

Rollback was a success! Happy Helming!
REVISION    UPDATED                     STATUS      CHART           APP VERSION     DESCRIPTION
1           Mon Dec 28 06:00:35 2026    superseded  myapp-0.1.0     1.16.0          Install complete
2           Mon Dec 28 06:00:39 2026    superseded  myapp-0.1.0     1.16.0          Upgrade complete
3           Mon Dec 28 06:00:45 2026    deployed    myapp-0.1.0     1.16.0          Rollback to 1
```

> ℹ️ **观察点**
> `helm history` 显示完整变更历史；`rollback myapp 1` 会生成新版本 `REVISION 3（Rollback to 1）` 并把 `kubectl get deploy` 副本恢复为 `1/1`。**升级出问题，一条命令回滚整个应用包**（对比 [实验 03](03-workload-scheduling.md) `kubectl rollout undo` 的单资源回滚，Helm 是应用级回滚）。


> 🎯 **CKA 考点**
> CKA 考试常要求“使用 Helm 升级或回滚某 release 到指定版本/调整 values，或将某 Chart 安装到指定命名空间并指定 `--version`”。牢记 `helm list -A`、`helm history <release> -n <ns>`、`helm rollback <release> <rev> -n <ns>` 与 `helm template` 调试命令。


**清理**

```bash
helm uninstall myapp
helm list
```

> 说明：`helm uninstall` 删除该 Release 创建的全部资源（Deployment/Service 等连带删除）。

---

## Lab 3 values 多环境 + Kustomize（推荐）

> **目标**：用 values 文件实现 dev/prod 多环境部署，并体验 Kustomize 的 base/overlay 定制。
> **验证概念**：**一套 Chart 跑所有环境**（教材 §17.4.2）——`-f values-prod.yaml` 覆盖默认值；**Kustomize** 是另一条路线：base + overlay 覆盖，`kubectl apply -k` 直接应用（教材 §17.3）。

准备多环境 values 文件并部署两个 Release：

```bash
cat > myapp/values-dev.yaml <<'EOF'
replicaCount: 1
service:
  type: ClusterIP
EOF
cat > myapp/values-prod.yaml <<'EOF'
replicaCount: 3
service:
  type: NodePort
EOF
helm install myapp-dev ./myapp -f myapp/values-dev.yaml
helm install myapp-prod ./myapp -f myapp/values-prod.yaml
kubectl get deploy,svc | grep myapp
```

```text
# 以下为参考输出示例
deployment.apps/myapp-dev    1/1    ...   1
deployment.apps/myapp-prod   3/3    ...   3
service/myapp-dev            ClusterIP  10.96.x.x  ...
service/myapp-prod           NodePort   10.96.x.x  80:3xxxx/TCP
```

> ℹ️ **观察点**
> 同一 Chart 安装了**两个 Release**（`myapp-dev`/`myapp-prod`）——dev 1 副本 ClusterIP、prod 3 副本 NodePort——**环境差异全部由 values 文件表达**（教材 §17.4.2）。


Kustomize 体验（base + overlay）：

```bash
mkdir -p kustomize-demo/base kustomize-demo/overlays/prod
kubectl create deployment kz-web --image=nginx --dry-run=client -o yaml > kustomize-demo/base/deployment.yaml
cat > kustomize-demo/base/kustomization.yaml <<'EOF'
resources:
- deployment.yaml
EOF
cat > kustomize-demo/overlays/prod/kustomization.yaml <<'EOF'
resources:
- ../../base
replicas:
- name: kz-web
  count: 3
EOF
kubectl apply -k kustomize-demo/overlays/prod
kubectl get deploy kz-web
```

```text
# 以下为参考输出示例
deployment.apps/kz-web created
NAME     READY   UP-TO-DATE   AVAILABLE   AGE
kz-web   3/3     3            3           10s
```

> 📝 **配置要点**
> Kustomize 核心思路（教材 §17.3）：
>
> - `base/kustomization.yaml` 声明“包含哪些标准资源”（一份 base）
> - `overlays/prod/kustomization.yaml` 声明“基于 base + 差异补丁”（`replicas` 覆盖副本数）
> - `kubectl apply -k`（`k` 即 kustomize）直接渲染并应用——**无模板语言，纯 YAML 叠加**
> - 定位差异（教材 §17.3.3）：**装第三方/对外分发应用包用 Helm；自己项目多环境定制用 Kustomize**


**清理**

```bash
helm uninstall myapp-dev myapp-prod
kubectl delete -k kustomize-demo/overlays/prod
rm -rf kustomize-demo myapp
```

---

## 本章小结

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 认识 Chart 结构并打包 | Chart 目录结构；模板 + values 渲染；OCI 打包 | `helm create/package/template`、`{{ .Values.xxx }}` | 必做 |
| Lab 2 install / upgrade / rollback | Release 生命周期；revision 回滚；SSA 默认托管 | `helm install/upgrade/rollback/history/list/uninstall` | 必做 |
| Lab 3 values 多环境 + Kustomize | 一套 Chart 跑多环境；base/overlay 定制 | `-f values-prod.yaml`、`kubectl apply -k` | 推荐 |

**核心认知**：

1. **Chart = 模板 + 默认值**：`templates/` 写结构、`values.yaml` 写变化——`helm template` 先渲染后安装是排障利器
2. **Release 有 revision**：install=rev1、upgrade=rev2、rollback 一键回滚——**应用级回滚**（对比 [实验 03](03-workload-scheduling.md) 资源级 rollout）
3. **values 优先级**：`--set` > `-f` 文件 > 默认值
4. **Helm v4 时代**：Helm v3 将于 2027-02 EOL；新集群优先采用 **Helm v4.3.x**（SSA 默认、kstatus 等待、OCI 分发一等公民）
5. **Helm vs Kustomize**：分发/装第三方 → Helm；项目内多环境叠加 → Kustomize（`apply -k`）

**与后续/相关实验的衔接**：

- [实验 07 网络与 Gateway API](07-network-and-service.md)：Lab 5 使用 Helm + OCI 安装 Envoy Gateway v1.10
- [实验 09 认证与授权](09-authentication-and-authorization.md)：Lab 6 使用 Helm 安装 Kubernetes Dashboard
- [实验 14 生产可观测性](14-observability-optional.md)：使用 Helm 安装 `kube-prometheus-stack` 监控栈


---

# 实验 14 生产可观测性（可选·进阶）

> **对应教材**：第 15 章 可观测性：监控、日志与事件 ｜ **版本基线**：Kubernetes v1.38 · Helm v4.3.x ｜ **实验规模**：3 个 Lab（3 可选·进阶） ｜ **CKA 考核域**：域 4 故障排查（30%）

## 实验准备

- **前置条件**：已完成 [实验 01](01-cluster-installation.md) 部署的 3 节点集群（`containerd 2.2`）；已掌握 [实验 13](13-helm-delivery.md) Helm v4 基本操作
- **自包含说明**：本实验全部 YAML 清单已内嵌，无需克隆外部仓库
- **定位说明**：本实验整体为“可选·进阶”——需安装额外组件（Prometheus / Grafana / Filebeat），资源占用较大，进阶学员选做；核心可观测性三支柱基础已在 [实验 05](05-performance-and-monitoring.md)（metrics-server）与 [实验 10](10-troubleshooting.md)（排障三板斧）中完成验证，本章补齐**生产级监控与日志收集**

> ℹ️ **参考输出说明**
> 各 Lab 中的终端输出为参考示例，实际 Pod 哈希、抓取目标数量与版本号会因环境不同而异，请重点关注输出**结构与组件角色**。Lab 3 的 `containerd 2.4.3` 日志路径与 CRI 格式已于 2026-12 在 3 节点 Kubernetes v1.38.0 集群实测验证并回填真实回显。


**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 安装 Prometheus + Grafana（可选·进阶） | `kube-prometheus-stack`（Helm）一键装；指标抓取验证 | 可选·进阶 |
| Lab 2 ServiceMonitor 与 PromQL（可选·进阶） | 自定义指标采集声明；`rate()` 典型查询 | 可选·进阶 |
| Lab 3 日志收集（DaemonSet 模式）（可选·进阶） | Filebeat 每节点采集；containerd 日志路径与收集模式 | 可选·进阶 |

---

## Lab 1 安装 Prometheus + Grafana（可选·进阶）

> **目标**：用 Helm 安装 `kube-prometheus-stack`（Prometheus + Grafana + Alertmanager 一体），验证集群指标被采集。
> **验证概念**：教材 §15.2.2 的 Prometheus 体系落地——**主动抓取**（scrape）各指标源；Grafana 提供可视化大盘；Helm（[实验 13](13-helm-delivery.md)）是标准安装方式。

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

> ⚠️ **生产避坑（国内网络实测经验）**
> - `helm repo add` 拉 `index.yaml` 可能长时间卡住（索引文件较大）——可改从 GitHub Releases 直接下载 chart 包安装，再执行 `helm upgrade --install kube-prometheus-stack ./kps.tgz --namespace monitoring --create-namespace ...`
> - `kube-state-metrics` 镜像位于 `registry.k8s.io`（国内可能拉取缓慢）：按 [实验 01](01-cluster-installation.md) 镜像加速/预拉方案处理，或实验环境临时禁用：`--set kubeStateMetrics.enabled=false`
> - `kubeEtcd` 监控默认开启，但默认 kubeadm 集群的 etcd metrics 仅监听 `127.0.0.1`：可加 `--set kubeEtcd.enabled=false`（否则 ServiceMonitor 可能空抓取）
> - 若旧版 chart 报 `spec.maximumStartupDurationSeconds: 0 应 >= 60`：加 `--set prometheus.prometheusSpec.maximumStartupDurationSeconds=600`
> - 验证抓取健康度：`kubectl -n monitoring exec prometheus-kube-prometheus-stack-prometheus-0 -- wget -q -T 5 -O - "http://localhost:9090/api/v1/query?query=count(up)"`（3 节点正常环境约返回 `25` 左右）


```text
# 以下为参考输出示例
NAME                                                     READY   STATUS    RESTARTS   AGE
alertmanager-kube-prometheus-stack-alertmanager-0        2/2     Running   0          2m
kube-prometheus-stack-grafana-5f7d9c77d9-xxxxx           3/3     Running   0          2m
kube-prometheus-stack-kube-state-metrics-xxx             1/1     Running   0          2m
kube-prometheus-stack-prometheus-node-exporter-xxxxx     1/1     Running   0          2m
prometheus-kube-prometheus-stack-prometheus-0            2/2     Running   0          2m
```

> ℹ️ **观察点**
> 对照教材 §15.2.2 架构：`prometheus-0`（时序库 + PromQL）、`grafana`（可视化大盘）、`alertmanager`（告警路由）、`node-exporter`（每节点一个，DaemonSet——[实验 03](03-workload-scheduling.md) Lab 7）——**一套 Helm Chart 装齐整个监控体系**。


访问 Grafana：

```bash
kubectl -n monitoring get svc | grep grafana
kubectl -n monitoring port-forward svc/kube-prometheus-stack-grafana 3000:80 &
# 浏览器打开 http://localhost:3000（默认账号 admin / prom-operator，生产环境务必修改）
```

> ℹ️ **观察点**
> Grafana 默认内置 Kubernetes 集群大盘（节点 CPU/内存/网络）——**数据来自 Prometheus 对 kubelet、`node-exporter` 等指标源的周期抓取**。`port-forward` 是临时访问集群内服务的最简方式（详见 [实验 07](07-network-and-service.md) 与教材第 9 章）。


**清理**

```bash
# 做 Lab 2/3 前不要清理；全部完成后统一卸载
helm uninstall kube-prometheus-stack -n monitoring
kubectl delete ns monitoring
```

---

## Lab 2 ServiceMonitor 与 PromQL（可选·进阶）

> **目标**：让 Prometheus Operator 通过声明式 CR 发现目标应用指标，并用 PromQL 查询。
> **验证概念**：教材 §15.2.3——Prometheus Operator 用 **ServiceMonitor** 声明“抓哪些服务的 `/metrics`”；PromQL 的 `rate()` 用于处理单调递增的计数器指标。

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

> 📝 **配置要点**
> `ServiceMonitor` 三要素（教材 §15.2.3）：
>
> - `metadata.labels.release: kube-prometheus-stack`：匹配 Operator 的 `serviceMonitorSelector`，否则 Prometheus 不会加载该监控规则
> - `selector.matchLabels`：选中目标 Service（不是直接选 Pod）
> - `endpoints[].port: http` 与 `path: /metrics`：指定指标端口名与路径——**Prometheus Operator 自动将其翻译为抓取配置**（若使用普通 `nginx:1.27` 镜像，`/metrics` 会返回 404，真实业务需接入 Exporter 或应用内嵌指标端点）


PromQL 查询（Prometheus UI）：

```bash
kubectl -n monitoring port-forward svc/kube-prometheus-stack-prometheus 9090:9090 &
# 浏览器打开 http://localhost:9090，在查询框输入：
#   1. rate(node_cpu_seconds_total{mode="idle"}[5m])          → 节点 CPU idle 速率
#   2. sum(rate(node_cpu_seconds_total[5m])) by (instance)    → 各节点 CPU 时间速率聚合
```

> ℹ️ **观察点**
> `rate(x[5m])` 是**计数器指标**（只增不减，如 `node_cpu_seconds_total`）的标准处理——换算成“每秒增量”；`by (instance)` 按节点维度聚合。掌握这两条，就掌握了 PromQL 的核心分析套路。


**清理**

```bash
kubectl delete servicemonitor demo-app
kubectl delete -f demo-app.yaml
```

---

## Lab 3 日志收集（DaemonSet 模式）（可选·进阶）

> **目标**：用 Filebeat DaemonSet 演示“每节点一个采集器”的日志收集模式。
> **验证概念**：教材 §15.3.3 模式一（DaemonSet 节点级收集）——**每个节点运行一个日志采集 Pod，读取该节点所有容器日志**（`/var/log/containers/` 与 `/var/log/pods/`），发送到集中后端；业务应用零改造。

> ⚠️ **生产避坑（containerd 2.x 日志路径，已实测验证）**
> Kubernetes v1.38.0 + `containerd 2.4.3` 环境中，容器日志文件位于 **`/var/log/pods/<ns>_<pod>_<uid>/<container>/0.log`**（并软链到 `/var/log/containers/`），每行采用 CRI 标准格式 `<时间戳> <stdout|stderr> <F|P> <日志内容>`，**不再使用旧版 Docker 的 `/var/lib/docker/containers`**！以下清单已适配挂载 `/var/log/pods` 与 `/var/log/containers`。此外若节点为控制面存在 `NoSchedule` 污点，需添加容忍度才能在 `node1` 上调度。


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

> ℹ️ **观察点**
> **每节点恰好一个 Filebeat Pod**（DaemonSet 按节点分布，[实验 03](03-workload-scheduling.md) Lab 7），通过 `hostPath` 只读挂载 `/var/log/containers` 与真实目标目录 `/var/log/pods`（缺一不可，否则软链悬空）。**生产环境将 output 指向 Loki / Elasticsearch / OpenTelemetry Collector 即可完成集中日志汇聚**。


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

- [实验 05 性能与监控](05-performance-and-monitoring.md)：轻量级 `metrics-server` 与 HPA 核心指标链路
- [实验 10 故障排查](10-troubleshooting.md)：可观测性三支柱中的事件（Events）与现场排障三板斧
- [实验 13 Helm v4 与 Kustomize](13-helm-delivery.md)：复杂云原生组件栈的 Helm 交付与升级管理


---
