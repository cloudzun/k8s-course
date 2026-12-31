# 第 26 章 CKS 安全专家考试指南与攻防速查（2026/2027 新版大纲）

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（对齐 CNCF CKS v1.37 官方大纲）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">4 学时</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch17-runtime-security-and-forensics/">第 17 章 运行时安全与取证</a> · <a href="../ch25-cka-ckad-exam-guide/">第 25 章 CKA &amp; CKAD 指南</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/14-cluster-security-hardening/">实验 14</a> · <a href="../../manual/15-os-kernel-sandbox-mtls/">15</a> · <a href="../../manual/16-supply-chain-security/">16</a> · <a href="../../manual/17-runtime-security-forensics/">17</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKS 全部 6 大能力域（100%）</span></div>
</div>

> 本章是 **CKS（Certified Kubernetes Security Specialist，认证 Kubernetes 安全专家）考前冲刺与攻防速查手册**，基于课程 **Kubernetes v1.38** 基线编写，全面对齐 **CNCF CKS v1.37 官方考试大纲（6 大能力域、26 项考点）**。相比 CKA/CKAD，CKS 的核心特点是“**改控制面配置频率极高、错一个 YAML 参数就会锁死 API Server、工具链跨度覆盖 OS 内核到软件供应链**”。本章将全部 26 项考点精准映射到全书 26 章与实验手册，并提供 10 张考场可直接落地的攻防速写卡与“零翻车”保命铁律。

## 学习目标

学完本章，你应该能够：

1. 准确掌握 CKS 考试的核心参数、前置要求（有效 CKA）、**2026 年 6 月 CARE 联动续期政策**与 PSI 官方白名单文档边界
2. 清晰掌握 CKS 六大能力域权重分布，并利用 **26 项官方考点 ↔ 全书章节/实验映射表**定位薄弱环节
3. 熟练运用 **10 大高频攻防速写卡**完成 CIS 合规修复、NetworkPolicy/IMDS 阻断、RBAC 收紧、二进制校验、AppArmor/Seccomp、gVisor/mTLS、etcd 静态加密/PSA、供应链扫描验签、`ImagePolicyWebhook` 与 Falco/Audit 取证
4. 严守动 `kube-apiserver.yaml` 前备份与 `crictl logs` 急救纪律，按 2 小时四阶段节奏稳妥推进且不锁死控制面
5. 依照 4–6 周冲刺路线图与考前自检清单完成全真模拟并顺利通关

---

## 26.1 CKS 认证概览、前置要求与考场环境规则

### 26.1.1 考试核心参数、前置要求与 CARE 联动续期

| 项目 | 官方规则与备考说明 |
|:---|:---|
| **前置要求** | **必须持有效 CKA 认证**（可在预约前先购买 CKS 考位，但须先通过 CKA 方可正式预约开考） |
| **考试形式与语言** | **100% 在线实操**（远程监考，真实多集群终端），支持英文、简体中文与日文题面实时切换 |
| **时长与题量** | **2 小时（120 分钟）**，通常 **15–16 道实操题**（每题标明权重百分比，存在部分得分） |
| **及格线与有效期** | **66%** 通过；证书有效期 **2 年**（报名含 1 次免费补考 + 2 次 Killer.sh 模拟考） |
| **版本基线** | **Kubernetes v1.37**（v1.38 发布后通常 4–8 周内切换，考前以 Linux Foundation FAQ 为准） |
| **CARE 联动续期** | **2026 年 6 月 18 日起**，通过或续期 CKS 自动顺延/恢复 **CKA** 有效期（同时级联续期 **KCSA** 与 **KCNA**） |

!!! abstract "核心认知：一张 CKS 续期，串联四证生命周期"
    依据 Linux Foundation 2026 年更新的 **CARE（Certification Advancement & Recertification Experience）** 政策：自 **2026 年 6 月 18 日**起，新考取或续期 **CKS** 会自动将你历史已取得的 **CKA**（以及 KCSA、KCNA）有效期同步对齐到新的 CKS 到期日。但需注意：① 仅适用于 2026-06-18 及之后通过/续期的 CKS（不追溯既往）；② 只能续期已考取的证书，不会凭空授予从未考过的证书；③ 若多张证书分散在不同 LF 账号下，需联系官方客服合并关联。

### 26.1.2 PSI 考场环境与允许查阅的官方文档边界

CKS 继续沿用 **PSI Secure Browser**（内嵌 Ubuntu 远程桌面 + Firefox 浏览器，支持 `Ctrl+Shift+C`/`V` 终端复制粘贴）。与 CKA/CKAD 不同，CKS 允许查阅部分安全生态官方文档，但**白名单边界极为严格**——打开未授权外链会触发监考警告甚至终止考试：

- **基础全局白名单（Linux Foundation 现行清单）**：
  - `https://kubernetes.io/docs/`（允许使用站内搜索，**严禁点击外部搜索结果**）
  - `https://kubernetes.io/blog/`
  - `https://falco.org/docs/`（Falco 规则语法与字段参考）
  - `https://kubernetes-sigs.github.io/bom/cli-reference/`（`bom` SBOM 工具参数）
  - `https://etcd.io/docs/`
  - `https://docs.cilium.io/`（Cilium 安全策略与加密文档）
  - `https://istio.io/latest/docs/`（Istio `PeerAuthentication` / mTLS 文档）
  - `https://kubernetes.github.io/ingress-nginx/user-guide/nginx-configuration/`（社区 `ingress-nginx` 已于 2026-03 归档退役，但 LF 白名单仍暂留以兼容存量 Ingress 题）
- **题面 Quick Reference 框内授权文档**：
  - **Trivy**、**AppArmor** 等未直接列入全局基础清单的工具文档，**以具体题面 Quick Reference 框给出的链接为准**；框内有则可点开，框内无则优先用本地 `--help` 或 `man` 手册，切勿凭记忆手敲第三方域名。
- **本地系统资料**：允许查阅终端预装的 `man` 页面、`/usr/share/` 发行版文档以及 `kubectl explain`。

!!! warning "考场避坑：不要把时间浪费在搜文档上"
    Falco、Trivy、AppArmor 和 `ImagePolicyWebhook` 的语法在真题中高频出现，远程桌面浏览器加载外站明显慢于本机。**建议将本节 26.3 的 10 张速写卡练成肌肉记忆**，浏览器只用于快速复制 `Audit Policy`、`EncryptionConfiguration`、`AppArmor` 或 `RuntimeClass` 的完整骨架。

### 26.1.3 多集群上下文、SSH 与提权纪律

1. **先切 `context` 再行动**：每道题开头几乎都会指定 `kubectl config use-context <集群名>`，切错集群整题 0 分。
2. **非嵌套 SSH + 显式提权**：需改动节点静态 Pod、kubelet 或内核配置时，先从 `base` 机 `ssh <目标节点>`，再执行 `sudo -i` 获取 root 权限；完成并验证后**连续 `exit` 退回 `base` 机**，严禁跨节点套娃 SSH。
3. **预装安全工具即开即用**：考场集群通常已预装 `kube-bench`、`trivy`、`falco`、`apparmor_parser`、`crictl`、`strace`、`lsof`、`jq`、`cosign` 等 CLI，无需自行下载或联网安装。

---

## 26.2 CKS 六大能力域权重与 26 项考点全书映射

### 26.2.1 六大能力域权重总览

| 编号 | 能力域（CNCF 官方名称） | 权重 | 考点数 | 核心考核焦点 |
|:---:|:---|:---:|:---:|:---|
| **1** | **Cluster Setup（集群搭建安全）** | **15%** | 5 项 | NetworkPolicy 默认拒绝、`kube-bench` CIS 扫描修复、Ingress TLS、IMDS 元数据防护、二进制校验 |
| **2** | **Cluster Hardening（集群加固）** | **15%** | 4 项 | RBAC 最小权限、ServiceAccount 安全治理、API Server 访问收敛、集群版本升级 |
| **3** | **System Hardening（系统加固）** | **10%** | 4 项 | 宿主机 OS 减面、最小权限 IAM、减少外部网络暴露、AppArmor / Seccomp 内核加固 |
| **4** | **Minimize Microservice Vulnerabilities（最小化微服务漏洞）** | **20%** | 4 项 | Pod Security Standards（PSA）、Secret 安全管理、沙箱隔离（gVisor）、Pod-to-Pod 加密 |
| **5** | **Supply Chain Security（供应链安全）** | **20%** | 4 项 | 基础镜像瘦身、SBOM/CI-CD 认知、镜像准入与签名验签（`ImagePolicyWebhook` / Cosign）、静态分析 |
| **6** | **Monitoring, Logging and Runtime Security（监控、日志与运行时安全）** | **20%** | 5 项 | Falco 行为分析、威胁检测、攻击链溯源取证、容器运行时不可变性、API Server Audit 日志 |

!!! tip "CKS 考点权重重心：后三大域合计占 60%"
    与 CKA 把 55% 压在“排障 + 搭建运维”不同，CKS 的**三大重锤域（微服务漏洞 20% + 供应链安全 20% + 监控日志运行时 20% = 60%）**全部集中在工作负载、软件制品与运行时检测；再加上 Cluster Setup（15%）与 Cluster Hardening（15%），把 **Ch12–Ch17 与 Lab 12–17** 刷透，就稳稳覆盖超过 85% 的分值。

```mermaid
flowchart TB
    ROOT["CKS 六大能力域备考全景（100% · 26 项考点）"]

    subgraph BASE["平台与系统防线（40%）"]
        D1["域 1：Cluster Setup · 15%\nNetPol / CIS / Ingress TLS / IMDS / sha512sum"]
        D2["域 2：Cluster Hardening · 15%\nRBAC / SA / API 收敛 / 版本升级"]
        D3["域 3：System Hardening · 10%\nOS 减面 / 最小权限 / 防火墙 / AppArmor & Seccomp"]
    end

    subgraph WORK["工作负载、供应链与运行时主战场（60%）"]
        D4["域 4：Microservice Vulns · 20%\nPSA / Secret 加密 / gVisor / mTLS & WireGuard"]
        D5["域 5：Supply Chain · 20%\n镜像瘦身 / SBOM / ImagePolicyWebhook / Cosign / 静态扫描"]
        D6["域 6：Runtime Security · 20%\nFalco / 威胁检测 / 溯源取证 / 不可变性 / Audit 日志"]
    end

    ROOT --> BASE
    ROOT --> WORK
    D1 --> D4
    D2 --> D5
    D3 --> D6

    style ROOT fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
    style BASE fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style WORK fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style D1 fill:#E8F4FD,stroke:#4A90D9
    style D2 fill:#E8F4FD,stroke:#4A90D9
    style D3 fill:#E8F4FD,stroke:#4A90D9
    style D4 fill:#E8F8E8,stroke:#5BA85B
    style D5 fill:#E8F8E8,stroke:#5BA85B
    style D6 fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：CKS 防御架构自左向右构成“基础设施底座 → 工作负载与交付 → 运行时检测响应”的纵深防线。备考时先夯实蓝色平台与系统防线（40%），再把主要火力投入右侧橙框三大 20% 权重域（60%），尤其是 `ImagePolicyWebhook`、`AppArmor/Seccomp`、`Falco` 与 `Audit Policy` 等动手即得分的硬核任务。

### 26.2.2 CNCF 官方全部 26 项考点 ↔ 全书章节 / 实验手册精准映射表

| # | 所属域 | CNCF 官方考点（Competency） | 对应教材章节 | 配套实验手册 |
|:---:|:---|:---|:---|:---|
| 1 | Cluster Setup (15%) | Use Network security policies to restrict cluster level access（使用 NetworkPolicy 限制集群访问） | [Ch10](ch10-gateway-ingress-and-networkpolicy.md) | [实验 10](../manual/10-gateway-ingress-networkpolicy.md)（Lab 2–3） |
| 2 | Cluster Setup (15%) | Use CIS benchmark to review Kubernetes components（使用 CIS 基准审查 etcd/kubelet/kubedns/kubeapi） | [Ch14](ch14-cluster-security-hardening-and-cis.md) | [实验 14](../manual/14-cluster-security-hardening.md) |
| 3 | Cluster Setup (15%) | Properly set up Ingress with TLS（正确配置带 TLS 的 Ingress） | [Ch10](ch10-gateway-ingress-and-networkpolicy.md) | [实验 10](../manual/10-gateway-ingress-networkpolicy.md)（Lab 4） |
| 4 | Cluster Setup (15%) | Protect node metadata and endpoints（保护节点元数据端点 `169.254.169.254` 与组件端点） | [Ch10](ch10-gateway-ingress-and-networkpolicy.md) · [Ch14](ch14-cluster-security-hardening-and-cis.md) | [实验 10](../manual/10-gateway-ingress-networkpolicy.md) · [实验 14](../manual/14-cluster-security-hardening.md) |
| 5 | Cluster Setup (15%) | Verify platform binaries before deploying（部署前校验平台二进制签名与哈希） | [Ch03](ch03-cluster-installation-and-configuration.md) | [实验 03](../manual/03-cluster-installation.md) |
| 6 | Cluster Hardening (15%) | Use RBAC to minimize exposure（使用 RBAC 最小化权限暴露面） | [Ch12](ch12-authentication-and-authorization.md) | [实验 12](../manual/12-authentication-and-authorization.md)（Lab 4–5、7） |
| 7 | Cluster Hardening (15%) | Exercise caution in using service accounts（审慎使用 ServiceAccount，禁用默认自动挂载） | [Ch12](ch12-authentication-and-authorization.md) | [实验 12](../manual/12-authentication-and-authorization.md)（Lab 3、5） |
| 8 | Cluster Hardening (15%) | Restrict access to Kubernetes API（限制对 Kubernetes API 的访问与鉴权收敛） | [Ch14](ch14-cluster-security-hardening-and-cis.md) | [实验 14](../manual/14-cluster-security-hardening.md) |
| 9 | Cluster Hardening (15%) | Upgrade Kubernetes to avoid vulnerabilities（升级 Kubernetes 以修复已知漏洞） | [Ch18](ch18-cluster-maintenance-and-api-migration.md) | [实验 18](../manual/18-cluster-maintenance.md) |
| 10 | System Hardening (10%) | Minimize host OS footprint（最小化宿主机操作系统攻击面） | [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 11 | System Hardening (10%) | Using least-privilege identity and access management（使用最小权限身份与访问管理） | [Ch12](ch12-authentication-and-authorization.md) · [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 12 | System Hardening (10%) | Minimize external access to the network（最小化宿主机外部网络端口与访问） | [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 13 | System Hardening (10%) | Appropriately use kernel hardening tools such as AppArmor, seccomp（使用 AppArmor 与 seccomp 加固内核） | [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 14 | Microservice Vulns (20%) | Use appropriate pod security standards（使用合适的 Pod Security Standards / PSA） | [Ch13](ch13-admission-and-container-security.md) | [实验 13](../manual/13-admission-and-container-security.md)（Lab 2–3） |
| 15 | Microservice Vulns (20%) | Manage Kubernetes secrets（安全管理 Secret 与 etcd 静态加密） | [Ch08](ch08-configuration-management.md) · [Ch14](ch14-cluster-security-hardening-and-cis.md) | [实验 08](../manual/08-configmap-and-secret.md) · [实验 14](../manual/14-cluster-security-hardening.md)（Lab 1） |
| 16 | Microservice Vulns (20%) | Understand and implement isolation techniques（实现隔离技术：多租户、gVisor 沙箱容器 `RuntimeClass`） | [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 17 | Microservice Vulns (20%) | Implement Pod-to-Pod encryption（实现 Pod-to-Pod 传输加密：Cilium / Istio mTLS / Calico WireGuard） | [Ch15](ch15-os-kernel-sandbox-and-mtls.md) | [实验 15](../manual/15-os-kernel-sandbox-mtls.md) |
| 18 | Supply Chain (20%) | Minimize base image footprint（精简基础镜像体积与多阶段非 root 构建） | [Ch01](ch01-containers-and-cloud-native.md) · [Ch16](ch16-supply-chain-security.md) | [实验 01](../manual/01-container-image-build.md) · [实验 16](../manual/16-supply-chain-security.md) |
| 19 | Supply Chain (20%) | Understand your supply chain（理解供应链：SBOM、CI/CD 与制品仓库） | [Ch16](ch16-supply-chain-security.md) | [实验 16](../manual/16-supply-chain-security.md) |
| 20 | Supply Chain (20%) | Secure your supply chain（保护供应链：仓库白名单、`ImagePolicyWebhook`、Cosign 签名验签） | [Ch16](ch16-supply-chain-security.md) | [实验 16](../manual/16-supply-chain-security.md) |
| 21 | Supply Chain (20%) | Perform static analysis of user workloads and container images（静态分析：Kubesec / KubeLinter / Trivy） | [Ch16](ch16-supply-chain-security.md) | [实验 16](../manual/16-supply-chain-security.md) |
| 22 | Runtime Security (20%) | Perform behavioral analytics to detect malicious activities（行为分析检测恶意活动：Falco） | [Ch17](ch17-runtime-security-and-forensics.md) | [实验 17](../manual/17-runtime-security-forensics.md) |
| 23 | Runtime Security (20%) | Detect threats within physical infra, apps, networks, data, users and workloads（检测全栈威胁） | [Ch17](ch17-runtime-security-and-forensics.md) | [实验 17](../manual/17-runtime-security-forensics.md) |
| 24 | Runtime Security (20%) | Investigate and identify phases of attack and bad actors（调查攻击阶段与定位恶意进程/主体） | [Ch17](ch17-runtime-security-and-forensics.md) | [实验 17](../manual/17-runtime-security-forensics.md) |
| 25 | Runtime Security (20%) | Ensure immutability of containers at runtime（确保容器运行时不可变性） | [Ch13](ch13-admission-and-container-security.md) · [Ch17](ch17-runtime-security-and-forensics.md) | [实验 13](../manual/13-admission-and-container-security.md)（Lab 1）· [实验 17](../manual/17-runtime-security-forensics.md) |
| 26 | Runtime Security (20%) | Use Kubernetes audit logs to monitor access（使用 Audit 日志监控与溯源 API 访问） | [Ch14](ch14-cluster-security-hardening-and-cis.md) · [Ch17](ch17-runtime-security-and-forensics.md) | [实验 14](../manual/14-cluster-security-hardening.md)（Lab 2）· [实验 17](../manual/17-runtime-security-forensics.md) |

> 补充综合验收：完成全部安全模块后，可结合 [Ch23 综合实战](ch23-comprehensive-practical-wordpress.md) 与 [实验 23](../manual/23-wordpress-app.md) 走查一次从镜像、网络、RBAC、PSA 到审计日志的端到端安全合规验收。

---

## 26.3 CKS 高频 10 大攻防实操速写卡

### 卡 1：`kube-bench` 扫描与修复 `apiserver` / `etcd` / `kubelet`

**修改静态 Pod 前的铁律：先备份到 `/tmp`（绝对不要留在 `/etc/kubernetes/manifests/` 里，否则 kubelet 会把备份文件当第二个静态 Pod 拉起！）。**

```bash
# ① 备份静态 Pod 清单与 kubelet 配置到 /tmp
cp /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/kube-apiserver.yaml.bak
cp /etc/kubernetes/manifests/etcd.yaml /tmp/etcd.yaml.bak
cp /var/lib/kubelet/config.yaml /tmp/kubelet-config.yaml.bak

# ② 分别按角色运行 CIS 基准扫描并只看 FAIL 项
kube-bench run --targets master --check 1.2.1,1.2.5,1.2.6,1.2.16
kube-bench run --targets etcd
kube-bench run --targets node --check 4.2.1,4.2.2

# ③ 修复 kubelet（改完必须重启服务！）
systemctl daemon-reload && systemctl restart kubelet
systemctl status kubelet --no-pager
```

| 组件 | 考场高频 FAIL 修复参数 |
|:---|:---|
| **`kube-apiserver`** | `--anonymous-auth=false`、`--authorization-mode=Node,RBAC`、`--enable-admission-plugins=NodeRestriction`、`--profiling=false`、`--kubelet-certificate-authority=/etc/kubernetes/pki/ca.crt` |
| **`etcd`** | `--client-cert-auth=true`、`--peer-client-cert-auth=true`、`--auto-tls=false`、`--peer-auto-tls=false` |
| **`kubelet`**（`/var/lib/kubelet/config.yaml`） | `authentication.anonymous.enabled: false`、`authorization.mode: Webhook`、`protectKernelDefaults: true`、`readOnlyPort: 0` |

### 卡 2：`NetworkPolicy` 默认拒绝 + 阻断 IMDS `169.254.169.254/32` + `Ingress` TLS

云上环境若未限制出站，被攻陷的 Pod 可直连 **`169.254.169.254/32`** 窃取节点云凭据。考场常考“全局放行公网/集群但唯独阻断元数据地址”与“命名空间级默认拒绝”：

```yaml
# ① 命名空间默认拒绝所有入站与出站
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
  namespace: prod
spec:
  podSelector: {}
  policyTypes: ["Ingress", "Egress"]
---
# ② 仅阻断云元数据端点 169.254.169.254/32（放行其他出站）
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: deny-metadata-access
  namespace: prod
spec:
  podSelector: {}
  policyTypes: ["Egress"]
  egress:
  - to:
    - ipBlock:
        cidr: 0.0.0.0/0
        except:
        - 169.254.169.254/32
```

**`Ingress` + TLS 速写**（先 `kubectl get ingressclass` 确认类名；本课程实验 10 使用 `traefik`，考场若为 `nginx` 则照抄题面类名）：

```bash
kubectl create secret tls web-tls --cert=tls.crt --key=tls.key -n prod
kubectl create ingress web-ing -n prod \
  --class=traefik \
  --rule="secure.example.com/*=web-svc:80,tls=web-tls" \
  --dry-run=client -o yaml > ingress.yaml
```

> 关键避坑：若题面要求仅允许 HTTPS 访问，还需在对应控制器上配置 HTTP→HTTPS 强制重定向注解（以题面控制器文档为准），并用 `curl -sk https://secure.example.com --resolve secure.example.com:443:<IP>` 验证证书与路由。

### 卡 3：RBAC 最小化收紧 + SA 禁用自动挂载 + `NodeRestriction`

```bash
# ① 审计并删除冗余高危权限（查找绑定到 cluster-admin 或含 "*" 的 Role/ClusterRole）
kubectl get rolebinding,clusterrolebinding -A \
  -o custom-columns=KIND:.kind,NS:.metadata.namespace,NAME:.metadata.name,ROLE:.roleRef.name
kubectl auth can-i --list --as=system:serviceaccount:prod:app-sa -n prod

# ② 生成最小权限 Role + RoleBinding（绝不用 ClusterRoleBinding 替代 RoleBinding！）
kubectl create role app-reader -n prod --verb=get,list --resource=configmaps
kubectl create rolebinding app-reader-rb -n prod \
  --role=app-reader --serviceaccount=prod:app-sa
```

```yaml
# ③ ServiceAccount 与 Pod 双重关闭 Token 自动挂载
apiVersion: v1
kind: ServiceAccount
metadata:
  name: app-sa
  namespace: prod
automountServiceAccountToken: false
---
apiVersion: v1
kind: Pod
metadata:
  name: app-pod
  namespace: prod
spec:
  serviceAccountName: app-sa
  automountServiceAccountToken: false
  containers:
  - name: app
    image: nginx:1.27
```

**`NodeRestriction` 准入插件**：确保 `kube-apiserver.yaml` 中包含 `--enable-admission-plugins=NodeRestriction`（多个插件用英文逗号分隔，不留空格），防止被攻陷的 kubelet 越权修改其他节点的标签或 Pod。

### 卡 4：`sha512sum` 平台二进制校验 + 宿主机端口与服务审计

```bash
# ① 校验二进制 SHA-512 哈希（将下载的二进制与官方发布哈希值比对）
sha512sum /usr/local/bin/kube-apiserver
echo "<官方给出的完整 sha512 哈希>  /usr/local/bin/kube-apiserver" | sha512sum -c -
# 若使用官方 .sha512 文件直接校验：
echo "$(cat kube-apiserver.sha512)  /usr/local/bin/kube-apiserver" | sha512sum -c -

# ② 宿主机监听端口与对应进程审计（定位异常高危服务）
ss -tulnp
ps -ef | grep -E "nc|sshd|apache|nginx|telnet"

# ③ 停用并禁止开机自启不必要服务，卸载冗余软件包
systemctl disable --now <高危服务名>
systemctl list-units --type=service --state=running
apt-get purge -y <冗余包名>

# ④ UFW 防火墙最小化放行（⚠️ 先放行 SSH 22 端口，否则会当场断联！）
ufw allow 22/tcp
ufw allow 6443/tcp
ufw default deny incoming
ufw --force enable && ufw status numbered
```

### 卡 5：`AppArmor` 与 `Seccomp` 内核加固

**注意**：Kubernetes **v1.30+ 已将 `appArmorProfile` 设为 GA 字段**（v1.38 中直接使用原生字段，不再使用已弃用的旧版注解）。

```bash
# ① AppArmor：在目标 Worker 节点加载并确认状态为 enforce
apparmor_parser -q /etc/apparmor.d/k8s-deny-write
aa-status | grep k8s-deny-write

# ② Seccomp：确认自定义 JSON 配置放在 kubelet 默认根目录
ls -la /var/lib/kubelet/seccomp/profiles/audit.json
```

```yaml
# ③ Pod/容器级同时启用 AppArmor（GA）与自定义 Seccomp
apiVersion: v1
kind: Pod
metadata:
  name: kernel-hardened
spec:
  securityContext:
    seccompProfile:
      type: Localhost
      localhostProfile: profiles/audit.json      # 相对 /var/lib/kubelet/seccomp/ 的路径！
  containers:
  - name: app
    image: busybox:1.36
    command: ["sh", "-c", "sleep 3600"]
    securityContext:
      appArmorProfile:
        type: Localhost
        localhostProfile: k8s-deny-write         # 与 profile 文件内定义的 profile 名完全一致！
```

> 若题目只要求启用运行时默认系统调用拦截，将 `seccompProfile.type` 设为 `RuntimeDefault`（无需 `localhostProfile`）；若需限制特定系统调用，务必先确认 Pod 调度到了**已加载对应 profile 的节点**（可配合 `nodeName` 或 `nodeSelector`）。

### 卡 6：`RuntimeClass`（gVisor `runsc`）与 Pod-to-Pod 加密

**沙箱容器（gVisor `runsc`）**：

```yaml
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata:
  name: gvisor
handler: runsc                          # 须与 /etc/containerd/config.toml 中 runtime 名称一致
---
apiVersion: v1
kind: Pod
metadata:
  name: sandboxed-pod
spec:
  runtimeClassName: gvisor
  containers:
  - name: app
    image: nginx:1.27
```

**验证方法**：`kubectl exec sandboxed-pod -- dmesg`（输出含 `Starting gVisor` 或 `uname -r` 返回 gVisor 内核标识）。

**Pod-to-Pod 传输加密三路线对比（按题面集群 CNI/Mesh 选择）**：

| 路线 | 加密层级与实现 | 核心配置 / 验证动作 |
|:---|:---|:---|
| **Istio `PeerAuthentication: STRICT`**（本课程主线） | L7 应用层双向 mTLS | 创建 `PeerAuthentication`（`mtls.mode: STRICT`）；为 ns 打标签 `istio-injection=enabled` 并重启 Pod 注入 Sidecar |
| **Cilium 透明加密**（官方大纲点名） | L3/L4 节点间 WireGuard / IPsec | Helm 参数 `encryption.enabled=true`、`encryption.type=wireguard`；用 `cilium status` 与 `hubble observe` 验证 |
| **Calico WireGuard**（本课程底层 CNI） | L3/L4 节点间 WireGuard | `kubectl patch felixconfiguration default --type=merge -p '{"spec":{"wireguardEnabled":true}}'` |

```yaml
# Istio 强制全命名空间 Pod-to-Pod 双向 mTLS 速写模板
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata:
  name: default-strict-mtls
  namespace: secure-ns
spec:
  mtls:
    mode: STRICT
```

### 卡 7：`etcd` 静态加密 `EncryptionConfiguration` 与 PSA `restricted:v1.38`

```bash
# ① 生成 32 字节 Base64 密钥
head -c 32 /dev/urandom | base64
```

```yaml
# ② /etc/kubernetes/enc/enc.yaml（⚠️ identity: {} 必须放在 providers 末尾！）
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
  - resources:
      - secrets
    providers:
      - aescbc:
          keys:
            - name: key1
              secret: <替换为上一步生成的 base64 密钥>
      - identity: {}                    # 兜底读取旧的未加密 Secret；绝不能放在第一位！
```

```bash
# ③ 在 kube-apiserver.yaml 中添加参数并挂载目录（readOnly: true）：
#   --encryption-provider-config=/etc/kubernetes/enc/enc.yaml
# ④ 重写存量 Secret，使其全部落盘为密文！
kubectl get secrets -A -o json | kubectl replace -f -

# ⑤ 直接读取 etcd 验证密文前缀为 k8s:enc:aescbc:v1:key1
ETCDCTL_API=3 etcdctl \
  --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  get /registry/secrets/default/my-secret | hexdump -C | head -n 5
```

**Pod Security Admission（PSA）命名空间强制启用 `restricted`**：

```bash
kubectl label ns prod \
  pod-security.kubernetes.io/enforce=restricted \
  pod-security.kubernetes.io/enforce-version=v1.38 \
  pod-security.kubernetes.io/warn=restricted \
  pod-security.kubernetes.io/audit=restricted \
  --overwrite
```

> 关键提醒：给存量运行了不符合规则的 Pod 的命名空间打 `enforce=restricted` 时，**不会杀掉正在运行的 Pod**，但会拦截后续任何违规的创建或重建！上线前先用 `warn`/`audit` 验证。

### 卡 8：供应链工具链速查（Trivy / Syft / Kubesec / KubeLinter / Cosign）

```bash
# ① Trivy 扫描镜像漏洞、配置缺陷与生成 SBOM
trivy image --severity HIGH,CRITICAL --exit-code 1 nginx:1.27
trivy config ./manifests/
trivy image --format spdx-json -o /tmp/sbom.spdx.json nginx:1.27

# ② Syft（与官方 bom 工具二选一）生成 CycloneDX / SPDX SBOM
syft nginx:1.27 -o spdx-json=/tmp/app.spdx.json
bom generate --image nginx:1.27 --format json --output /tmp/bom.spdx.json

# ③ Kubesec / KubeLinter 静态安全评分与合规检查
kubesec scan deploy.yaml
kube-linter lint deploy.yaml

# ④ Cosign 镜像签名校验（无钥匙 OIDC 或本地公钥）
cosign verify --key /opt/cosign.pub <registry/image:tag>
cosign verify --certificate-identity=<email> --certificate-oidc-issuer=<issuer> <image@sha256:...>
```

**极简基础镜像与 Dockerfile 加固铁律**：使用多阶段构建、`FROM scratch` 或 `gcr.io/distroless/static:nonroot`、显式 `USER 10001`、用固定摘要或具体 Tag（禁用 `latest`）、不往镜像层写入密钥（`ENV`/`ARG` 均可通过 `docker history` 泄露）。

### 卡 9：`ImagePolicyWebhook` 准入插件全链路

`ImagePolicyWebhook` 是 CKS 最容易因路径错漏导致 `kube-apiserver` 启动失败的题型，务必按“**配置文件 → kubeconfig → API Server 挂载与参数 → 负向测试**”四步闭环：

```yaml
# ① /etc/kubernetes/epconfig/admission_config.yaml
apiVersion: apiserver.config.k8s.io/v1
kind: AdmissionConfiguration
plugins:
  - name: ImagePolicyWebhook
    configuration:
      imagePolicy:
        kubeConfigFile: /etc/kubernetes/epconfig/kubeconfig.yaml
        allowTTL: 50
        denyTTL: 50
        retryBackoff: 500
        defaultAllow: false             # ⚠️ 考场高频要求：后端不可达时默认拒绝！
```

```yaml
# ② /etc/kubernetes/epconfig/kubeconfig.yaml（关键字段骨架）
apiVersion: v1
kind: Config
clusters:
- name: trivy-k8s-webhook
  cluster:
    certificate-authority: /etc/kubernetes/epconfig/external-cert.crt
    server: https://image-bouncer-webhook.default.svc:1323/image_policy
contexts:
- name: webhook
  context:
    cluster: trivy-k8s-webhook
    user: api-server
current-context: webhook
users:
- name: api-server
  user:
    client-certificate: /etc/kubernetes/epconfig/apiserver-client-cert.crt
    client-key: /etc/kubernetes/epconfig/apiserver-client-key.key
```

**③ 修改 `/etc/kubernetes/manifests/kube-apiserver.yaml`（先备份到 `/tmp`！）**：
- `--enable-admission-plugins=NodeRestriction,ImagePolicyWebhook`
- `--admission-control-config-file=/etc/kubernetes/epconfig/admission_config.yaml`
- 新增 `volumes` 与 `volumeMounts` 将宿主机 `/etc/kubernetes/epconfig` 挂载至容器内相同路径（`readOnly: true`）。

**④ 负向验证**：提交一个引用黑名单镜像（如带 `latest` 或高危标签）的 Pod，确认 API Server 返回 `image policy webhook backend denied` 或拒绝创建。

### 卡 10：`Falco` 自定义规则 + 应急取证 + `Audit Policy` 溯源

**Falco 自定义规则覆盖（`/etc/falco/falco_rules.local.yaml`）**：

```yaml
- rule: Detect Sensitive Read in Container
  desc: Detect any attempt to read /etc/shadow inside a container
  condition: >
    open_read and container and fd.name = /etc/shadow
  output: >
    %evt.time,%user.name,%proc.cmdline,%container.id,%container.name,%k8s.pod.name,%k8s.ns.name
  priority: CRITICAL
```

```bash
# 校验自定义规则语法后重启 Falco
falco --validate /etc/falco/falco_rules.local.yaml
systemctl restart falco && journalctl -u falco -n 20 --no-pager
```

**节点级应急取证五板斧（从 Pod → 容器 → 进程 → 文件/系统调用）**：

```bash
# ① 由可疑 Pod 名或容器名反查宿主机 PID
crictl ps | grep <可疑容器>
crictl inspect <container-id> | jq '.info.pid'

# ② 查看进程真实可执行文件、启动参数与环境变量（排查伪装进程与恶意参数）
ls -la /proc/<PID>/exe
tr '\0' ' ' < /proc/<PID>/cmdline; echo
tr '\0' '\n' < /proc/<PID>/environ

# ③ 查看进程打开的文件、Socket 连接与实时系统调用
lsof -p <PID>
strace -f -p <PID> -e trace=openat,connect -s 128

# ④ 处置：先保留证据再止损（scale 0 或 delete pod，若为恶意镜像则一并溯源 Deployment）
kubectl get pod <pod> -n <ns> -o jsonpath='{.metadata.ownerReferences[0].name}{"\n"}'
```

**`Audit Policy` 核心配置与 `audit.log` `jq` 溯源**：

```yaml
# /etc/kubernetes/audit/audit-policy.yaml（注意规则【从上到下首条匹配即止】！）
apiVersion: audit.k8s.io/v1
kind: Policy
omitStages: ["RequestReceived"]
rules:
  - level: None                         # 静音高频只读噪音
    verbs: ["get", "watch", "list"]
    resources: [{group: "", resources: ["events"]}]
  - level: Metadata                     # 记录 Secret 元数据（严禁 RequestResponse 泄露明文！）
    resources: [{group: "", resources: ["secrets", "configmaps"]}]
  - level: RequestResponse              # 记录 Pod 变更完整请求与响应体
    namespaces: ["prod"]
    verbs: ["create", "update", "patch", "delete"]
    resources: [{group: "", resources: ["pods"]}]
  - level: Metadata                     # 兜底规则
```

```bash
# 在 kube-apiserver.yaml 挂载并追加：
#   --audit-policy-file=/etc/kubernetes/audit/audit-policy.yaml
#   --audit-log-path=/var/log/kubernetes/audit.log
#   --audit-log-maxage=30 --audit-log-maxbackup=10 --audit-log-maxsize=100

# 使用 jq 快速溯源“谁在何时删除了 prod 下的 Secret”
jq -c 'select(.verb=="delete" and .objectRef.resource=="secrets" and .objectRef.namespace=="prod")
  | {time:.requestReceivedTimestamp, user:.user.username, ip:.sourceIPs, name:.objectRef.name, code:.responseStatus.code}' \
  /var/log/kubernetes/audit.log
```

---

## 26.4 CKS 考场 2 小时节奏与“零翻车”保命铁律

### 26.4.1 2 小时四阶段推进策略

```mermaid
flowchart LR
    S["① 0–2 min 初始化\n配 vim / alias / $do\n通览全部 15–16 题"] --> P1["② 2–65 min 高把握先行\nNetPol / RBAC / SA / PSA\nTrivy / 二进制校验 / 不可变性"]
    P1 --> P2["③ 65–105 min 控制面攻坚\nImagePolicyWebhook / Audit\nEncryptionConfig / kube-bench / Falco"]
    P2 --> CHK["④ 105–120 min 终盘核验\n确保所有集群 Ready\n复查输出文件与负向验证"]

    style S fill:#F5F5F5,stroke:#666666
    style P1 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style P2 fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style CHK fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
```

> 读图要点：CKS 中改坏控制面静态 Pod 最消耗时间且最容易引发连锁恐慌。**把高把握、低风险的命名空间/应用级任务放在前半场（2–65 min）落袋为安**，把需要动 `kube-apiserver.yaml` 的重型题集中在 65–105 min，每改完一次立刻验证 API Server 恢复健康再推进下一题。

### 26.4.2 动 `kube-apiserver.yaml` 必备份与 `crictl logs` 急救三步法

```bash
# ① 修改前永远先 cp 备份到 /tmp（切勿备份在 /etc/kubernetes/manifests/ 下！）
cp /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/apiserver.yaml.bak

# ② 修改后等待约 20–40 秒，监控容器重建状态
watch -n 2 "crictl ps | grep kube-apiserver"

# ③ 若 API Server 拒绝连接（6443 refused），按顺序急救：
crictl ps -a | grep kube-apiserver                 # 找到最新 Exited 容器 ID
crictl logs --tail=40 <CONTAINER_ID>               # 直读精确报错行（flags/yaml/mount）
# 若 2 分钟内无法定位，立即回滚再冷静排查：
cp /tmp/apiserver.yaml.bak /etc/kubernetes/manifests/kube-apiserver.yaml
```

!!! failure "真实生产排障微案例：备份文件引发的静态 Pod 双胞胎死循环"
    **现象**：某工程师在加固 `kube-apiserver.yaml` 前顺手执行 `cp kube-apiserver.yaml kube-apiserver.yaml.bak` 保存在同一目录 `/etc/kubernetes/manifests/`，随后发现节点出现同名冲突、`kubelet` 日志持续报错且集群偶发 `503`。
    **证据链**：`journalctl -u kubelet -n 50` 显示 kubelet 不断扫描 `/etc/kubernetes/manifests/` 下的所有文件并尝试创建重复镜像 Pod。
    **根因**：kubelet 对静态 Pod 目录采用全目录扫描，不会忽略 `.bak` 后缀。
    **修复与防复发**：将备份文件移至 `/tmp/`，从此严守“静态 Pod 备份绝对不出 `/tmp/`”铁律。

### 26.4.3 “防锁死控制面”与考场零失误清单

1. **绝不删除 `RBAC` 或 `Node` 鉴权模式**：`--authorization-mode` 只能收紧为 `Node,RBAC`（移除 `AlwaysAllow`），误删 `RBAC` 会导致集群所有控制器与 `kubectl` 立即瘫痪。
2. **谨慎给 `kube-system` 打 `restricted` PSA**：系统组件（CNI、kube-proxy、Falco）依赖特权与 hostNetwork，误打强制标签会导致节点网络或监控重建失败。
3. **核对上下文与 SSH 节点双重身份**：每次执行节点操作前敲 `hostname && kubectl config current-context` 确认“人在哪台节点、手连哪个集群”。
4. **改完配置必做“正向 + 负向”双验证**：例如做完 `ImagePolicyWebhook` 不仅要看 API Server Running，还要试跑一个违规镜像 Pod 确认被拒；做完 `EncryptionConfiguration` 务必查 `etcdctl get` 确认密文前缀。
5. **留心文件输出与权限细节**：题目要求把扫描报告、SBOM 或被攻击 Pod 名写入指定路径时，用 `cat <文件>` 复核无多余提示词或换行错误。

---

## 26.5 4–6 周 CKS 备考冲刺路线图与考前自检表

```mermaid
flowchart TB
    W1["阶段一（第 1–2 周）：平台与系统加固\n精读 Ch03 / Ch10 / Ch12–Ch15\n完成实验 03 / 10 / 12–15\n重点：NetPol / IMDS / kube-bench / AppArmor / gVisor"]
    W2["阶段二（第 3–4 周）：供应链与运行时攻坚\n精读 Ch01 / Ch16 / Ch17\n完成实验 01 / 16 / 17\n重点：Trivy / SBOM / ImagePolicyWebhook / Falco / Audit"]
    W3["阶段三（第 5–6 周）：全真模拟与急救训练\n刷透 2 次官方 Killer.sh 模拟考\n专项演练改坏 apiserver 后 90 秒 crictl logs 救回\n考前 1 天过完 26.3 十大速写卡与自检清单"]

    W1 --> W2 --> W3

    style W1 fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style W2 fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style W3 fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
```

> 读图要点：CKS 的 4–6 周计划前 4 周按“平台系统 → 供应链 → 运行时”逐层击穿实验 14–17，最后 2 周务必重点打磨 **Killer.sh 模拟考时间管理**和 **API Server 故障急救肌肉记忆**。

| 周次 | 核心学习与实验目标 | 对应章节 / 实验 |
|:---:|:---|:---|
| **第 1 周** | NetworkPolicy 默认拒绝 + IMDS 阻断、Ingress TLS、二进制校验、RBAC/SA 收紧 | Ch03/10/12 · 实验 03/10/12 |
| **第 2 周** | `kube-bench` 扫描修复、`etcd` 静态加密、PSA、`AppArmor`/`Seccomp`、gVisor 与 mTLS | Ch13/14/15 · 实验 13/14/15 |
| **第 3 周** | 镜像瘦身、Trivy 漏洞与配置扫描、SBOM 生成、Kubesec/KubeLinter、Cosign 验签 | Ch01/16 · 实验 01/16 |
| **第 4 周** | `ImagePolicyWebhook` 全链路、Falco 规则、进程取证、`Audit Policy` 与 `jq` 溯源 | Ch16/17 · 实验 16/17 |
| **第 5–6 周** | 综合安全合规验收、Killer.sh 全真模拟（2 次）、错题与急救演练复盘 | Ch23/26 · 实验 23 |

**CKS 考前终极自检清单（全部打勾再进考场）**：

- [ ] 确认前置 **CKA 认证状态有效**，且已核实 LF 账号下证书关联（享受 2026-06-18 CARE 联动续期）
- [ ] 不看文档，3 分钟内写出 **default-deny + 阻断 `169.254.169.254/32` 的 `NetworkPolicy`**
- [ ] 熟练完成 **`kube-bench` → `/tmp` 备份 → 修复 apiserver/etcd/kubelet → 重启验证**闭环
- [ ] 5 分钟内完成 **AppArmor `Localhost`（GA 字段）+ Seccomp `Localhost`** 加载与绑定
- [ ] 不翻笔记写出 **`EncryptionConfiguration`（`aescbc` + 末尾 `identity: {}`）** 并重写全量 Secret
- [ ] 熟练敲出 **`trivy`、`syft`/`bom`、`kubesec`、`kube-linter`、`cosign verify`** 核心参数
- [ ] 独立打通 **`ImagePolicyWebhook`**（`defaultAllow: false` + 挂载 + 负向拒绝验证）
- [ ] 独立完成 **`Falco` 规则校验、`crictl`/`/proc`/`lsof`/`strace` 溯源、`Audit Policy` + `jq` 查询**
- [ ] 故意改错一次 `kube-apiserver.yaml`，能在 **90 秒内通过 `crictl logs` 定位并修复恢复**
- [ ] 在 Killer.sh CKS 模拟考中稳定达成 **65%+**，并已完成 PSI 系统环境、单显示器与身份证件检测

---

## 本章小结

- **CKS 定位与新政**：前置需持有效 CKA；2026 年 6 月 18 日起通过/续期 CKS 自动顺延 CKA（及 KCSA/KCNA）。考试时长 120 分钟、66% 及格，允许查阅 LF 基础白名单域名及题面 Quick Reference 框内工具文档。
- **权重与映射**：Cluster Setup（15%）+ Cluster Hardening（15%）+ System Hardening（10%）占 40%，Microservice Vulns（20%）+ Supply Chain（20%）+ Runtime Security（20%）占 60%；全部 26 项官方考点已与本书 Ch01–Ch23 及实验 01–23 建立 1:1 映射。
- **十大攻防速写卡**：完整覆盖 CIS 修复、IMDS 阻断、RBAC/SA 收紧、`sha512sum`/宿主机审计、AppArmor/Seccomp、gVisor/mTLS、etcd 加密/PSA、供应链扫描验签、`ImagePolicyWebhook`、Falco/取证/Audit。
- **保命核心**：动 `kube-apiserver.yaml` 前**永远先备份到 `/tmp`**，异常时用 `crictl ps -a` + `crictl logs` 精准排障，先拿稳高把握 60% 分值再攻坚控制面重型题。

> **结语**：拿下 **CKA + CKAD + CKS 三证**，意味着你已完整具备 Kubernetes 集群搭建运维、应用云原生交付与纵深安全攻防三大核心能力。祝你冷静作答、一次通关！

## 思考题（自测）

1. 【考场规则】2026 年 6 月 18 日起，Linux Foundation 的 CARE 政策为 CKS 持证者带来了什么变化？在 CKS 考试浏览器中，为什么不应直接手敲打开 `trivy.dev` 或 `apparmor.net`？

    ??? success "查看参考答案"
        自 **2026 年 6 月 18 日**起，通过或续期 **CKS** 会通过 CARE 政策自动顺延/恢复历史已取得的 **CKA** 有效期（同时级联续期 KCSA 与 KCNA，但不追溯 2026-06-18 之前通过的 CKS）。在 PSI 远程桌面中，Trivy、AppArmor 等工具文档并未无条件列入全局基础白名单（全局基础清单为 `kubernetes.io/docs`、`kubernetes.io/blog`、`falco.org/docs`、`bom` CLI 文档、`etcd.io/docs`、`ingress-nginx` 遗留文档、`docs.cilium.io` 与 `istio.io/latest/docs`），**只有在题面 Quick Reference 框内明确给出了链接才可访问**，擅自打开未授权外链可能触发监考违规警告（§26.1.1、§26.1.2）。

2. 【etcd 加密】配置 `EncryptionConfiguration` 时，为什么 `identity: {}` 必须放在 `providers` 列表的最后一位？开启加密并重启 `kube-apiserver` 后，存量已创建的 Secret 会自动加密吗？

    ??? success "查看参考答案"
        Kubernetes API Server 在**写入** Secret 时总是使用 `providers` 列表的**第一位**（即 `aescbc`）；在**读取** Secret 时则按列表顺序逐个尝试解密。把 `identity: {}` 放最后，既能保证新写入的数据全部加密，又能兜底读取尚未重新加密的历史明文 Secret；若误把 `identity: {}` 放第一位，所有新建 Secret 将继续以明文落盘。开启配置重启后**存量 Secret 不会自动重新加密**，必须执行 `kubectl get secrets -A -o json | kubectl replace -f -` 全量触发重写（§26.3 卡 7）。

3. 【静态 Pod 急救】你修改 `/etc/kubernetes/manifests/kube-apiserver.yaml` 加入 `ImagePolicyWebhook` 后，`kubectl get nodes` 立刻报错 `connection refused 6443`。写出你的 3 步急救命令，并说明为什么绝对不能把备份文件放在 `/etc/kubernetes/manifests/` 里。

    ??? success "查看参考答案"
        急救 3 步：① `crictl ps -a | grep kube-apiserver` 找到最新退出的容器 ID；② `crictl logs --tail=40 <CONTAINER_ID>` 读取精确参数、YAML 缩进或挂载路径报错；③ 若 2 分钟内无法定位，立即 `cp /tmp/apiserver.yaml.bak /etc/kubernetes/manifests/kube-apiserver.yaml` 回滚恢复。不能把 `.bak` 备份留在 `/etc/kubernetes/manifests/` 的原因是 **kubelet 会扫描该目录下全部文件并试图创建同名冲突的第二个静态 Pod**，引发持续重启或异常（§26.4.2）。

4. 【网络与元数据防护】写出两条独立场景的要点：① 如何通过 `NetworkPolicy` 仅阻断 `prod` 命名空间内所有 Pod 访问云元数据端点 `169.254.169.254/32`，同时放行其他出站流量？② 如何验证某个容器确实跑在 gVisor `runsc` 沙箱中？

    ??? success "查看参考答案"
        ① 在 `prod` 命名空间创建 `NetworkPolicy`，`spec.podSelector: {}`、`policyTypes: ["Egress"]`，在 `egress[].to[].ipBlock` 中设置 `cidr: 0.0.0.0/0` 并通过 `except: ["169.254.169.254/32"]` 精确排除元数据地址（§26.3 卡 2）。② 在 Pod 上指定 `spec.runtimeClassName: gvisor` 后，执行 `kubectl exec <pod> -- dmesg`（应出现 `Starting gVisor` 字样）或检查 `uname -r` 返回的内核标识不同于宿主机内核（§26.3 卡 6）。

5. 【供应链与准入】在 `ImagePolicyWebhook` 的 `admission_config.yaml` 中，若题面要求“当外部镜像扫描后端不可达时必须拒绝创建 Pod”，应如何设置？此外还必须在 `kube-apiserver.yaml` 中同步哪三处配置？

    ??? success "查看参考答案"
        必须在 `admission_config.yaml` 中将 `defaultAllow` 显式设为 **`false`**（fail-closed 模式，后端超时或异常时默认拒绝）。在 `kube-apiserver.yaml` 中须同步三处：① `--enable-admission-plugins` 追加 `ImagePolicyWebhook`（保留 `NodeRestriction`）；② 新增 `--admission-control-config-file=/etc/kubernetes/epconfig/admission_config.yaml`；③ 新增 `volumes` 与 `volumeMounts` 将宿主机配置目录（含 `admission_config.yaml`、`kubeconfig.yaml` 及证书文件）只读挂载至容器内相同路径（§26.3 卡 9）。

6. 【运行时取证与审计】在 `Audit Policy` 中，为什么对 `secrets` 资源通常只配置 `level: Metadata` 而禁止设为 `RequestResponse`？发现节点上某个容器行为异常后，请说出从 `crictl` 定位到系统调用分析的 4 步取证链路。

    ??? success "查看参考答案"
        `RequestResponse` 会将 HTTP 请求体与响应体完整写入 `audit.log`，对 `secrets` 开启此级别会导致明文/Base64 凭据直接暴露在日志系统和下游采集链路中，违背最小暴露原则；因此应使用 `Metadata` 仅记录“谁、何时、对哪个 Secret 执行了什么动词”（§26.3 卡 10）。4 步取证链路：① `crictl ps` 定位可疑容器 ID 并用 `crictl inspect <id> | jq '.info.pid'` 获取宿主机 PID；② 查 `/proc/<PID>/exe`、`/proc/<PID>/cmdline` 与 `/proc/<PID>/environ` 排查伪装进程；③ 用 `lsof -p <PID>` 查看打开的文件与 Socket 外联；④ 用 `strace -f -p <PID> -e trace=openat,connect` 抓实时系统调用，固定证据后再删 Pod 或缩容 Deployment 止损。
