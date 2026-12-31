# 实验 18 集群维护、升级与 API 迁移

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch18-cluster-maintenance-and-api-migration/">第 18 章 集群运维、升级、API 弃用迁移与灾备</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（升级路径 v1.37 → v1.38）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKA · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">5 个 Lab（3 必做 / 1 推荐 / 1 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1（25%）· CKAD 域 3（15%）· CKS 域 6</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 `node1` 控制面上操作）
- **自包含说明**：本实验全部命令与演示 YAML 已内嵌，无需克隆外部仓库
- **工作目录**：`~/k8slab/api-deprecation`（仅 Lab 5 使用）
- **本章定位**：掌握“集群装好之后怎么管”的核心运维技能——**etcd 备份与恢复**（保命技能）、**kubeadm 升级**（`v1.37 → v1.38`）、**节点维护综合演练**（维护窗口全流程）以及 **Kubernetes API 弃用检测与旧清单迁移**（CKAD 域 3 必考）

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例（基于 `192.168.0.x` 内网约定），实际哈希、`REVISION`、`AGE` 与节点日期会因环境不同而异，请重点关注输出**结构与关键字段**。Lab 2 的 `kubeadm` 滚动升级（`v1.37.4 → v1.38.0`）已于 2026-12 在 3 节点集群端到端实测通过并回填真实回显；Lab 5 中 `batch/v1beta1 CronJob` 的 v1.38 拒绝报错与 `pluto 5.24.7` 静态检测已于 **GCP 3 节点 v1.38.0 集群实测验证并脱敏回填**；其余未在本次脚本单独截取的子步骤（`Ingress v1beta1`、`api-resources`/`explain` 与迁移后 `v1` 应用回显）继续保留 `⏳ 待 GCP v1.38 集群实测回填`。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 etcd 备份与恢复 | 快照/恢复五步，保命技能 | 必做 |
| Lab 2 kubeadm 集群升级 | 先控制面后 worker，不能跳版本（v1.37 → v1.38） | 必做 |
| Lab 3 节点维护综合演练 | cordon/drain/uncordon + PDB | 必做 |
| Lab 4 证书续期演练（可选·进阶） | `kubeadm certs renew` + 证书检查 | 可选·进阶 |
| Lab 5 Kubernetes API 弃用检测与旧清单迁移（推荐） | 废弃 API 报错复现、`pluto`/`kubectl-convert` 与 `v1` 迁移 | 推荐 |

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

!!! info "观察点"
    etcd 以静态 Pod 跑在 master（`etcd-node1`）；连接 etcd 需要 TLS 三件套：`ca.crt`（校验 etcd 服务端）+ `server.crt/server.key`（客户端身份）——备份命令里都要用到。

创建备份目录并打快照：

```bash
mkdir -p /backup/etcd
etcdctl --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  snapshot save /backup/etcd/snapshot-$(date +%F).db
```

!!! note "配置要点"
    `etcdctl` 三件套参数（CKA 必背）：

    - `--endpoints=https://127.0.0.1:2379`：etcd 本地端点（2379 是客户端端口）
    - `--cacert/--cert/--key`：**TLS 三件套**：CA 证书 + 客户端证书/私钥（即上一步 `ls` 看到的三个文件）
    - `snapshot save <文件>`：导出快照；文件名带日期便于区分（etcd 3.4+ 默认 v3 API，无需再设 `ETCDCTL_API=3`）
    - 若宿主机未单独安装 `etcdctl` 二进制（kubeadm 默认不带），可用 `kubectl -n kube-system exec etcd-node1 -- etcdctl ...` 调用容器内自带版本，或用 `etcdutl` 校验/恢复离线快照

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

!!! info "观察点"
    `snapshot status` 显示快照健康：`REVISION`（etcd 修订号）、`TOTAL KEYS`（集群内全部对象键数）、`TOTAL SIZE`（快照大小）——**快照有效，随时可以恢复**。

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

!!! info "观察点"
    恢复五步的核心逻辑：

    - 第 1 步：先停 apiserver——**避免恢复期间它向 etcd 写入新数据**覆盖恢复结果
    - 第 2 步：`snapshot restore` 生成**新的数据目录**（恢复不直接覆盖原目录，防止误操作）
    - 第 3–4 步：目录替换 + 恢复 manifest，etcd 用新数据重启、apiserver 重新连上
    - 第 5 步：`kubectl get nodes` 正常 = 恢复成功（数据回滚到快照时刻）

!!! warning "生产避坑"
    **备份策略（生产认知）**：备份周期（每日 + 重大变更前）、保留策略（滚动保留 N 份）、**异地存放**（快照必须与控制面节点分离存储），并定期做**恢复演练**——备份能不能用，只有真正恢复过才知道。同时若集群启用了 etcd 静态加密（见 [实验 14](14-cluster-security-hardening.md) Lab 1），**EncryptionConfiguration 密钥必须与快照分开备份保存**，否则有快照也无法解密 Secret！

**清理**

```bash
# 本 Lab 无集群资源改动；快照文件保留在 /backup/etcd 供 Lab 2 升级前备份留档
echo "快照已保存：$(ls /backup/etcd/)"
```

---

## Lab 2 kubeadm 集群升级

> **目标**：用 `kubeadm` 把集群从 **v1.37 升级到 v1.38**（先控制面后 worker），掌握标准升级流程（CKA 必考）。
> **验证概念**：`kubeadm` 升级有**固定顺序**：① 先升级 `kubeadm` 本身 → ② 控制面节点（`kubeadm upgrade apply`）→ ③ worker 节点（`drain` → `kubeadm upgrade node` → `uncordon`）；每台节点上 `kubelet`/`kubectl` 的版本要**跟 `kubeadm` 一起升**。**严禁跨次要版本跳跃**（如 `1.36 → 1.38` 不受支持，必须逐次 `1.36 → 1.37 → 1.38`）。

!!! warning "生产避坑"
    升级会直接变更正在运行的控制面与节点组件：**升级前必须先完成 Lab 1 的 etcd 快照备份（铁律）**！若你的实验集群已经是 `v1.38`，请通读命令并核对 `kubeadm upgrade plan` 输出，或在专门的 `v1.37` 实验集群上实操演练；以下步骤中的补丁号 `1.38.x` 仅作占位，**以 `kubeadm upgrade plan` 与软件源实际可用版本为准**。

!!! tip "CKA 考点"
    新版 CKA 考察“域 1 集群维护与升级”时，常见陷阱有两个：① 忘了先执行 `apt-mark unhold` 导致包版本锁定无法更新；② 升级控制面或节点 `kubelet` 后忘了执行 `systemctl daemon-reload && systemctl restart kubelet`。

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

!!! warning "实测踩坑提示（`uncordon node1` 瞬时拒绝连接）"
    在 `node1` 执行 `systemctl restart kubelet` 后立即运行 `kubectl uncordon node1`，可能会遇到 `The connection to the server 192.168.0.11:6443 was refused`——这是因为单控制面静态 Pod `kube-apiserver` 正随 kubelet 重载重启，等待 **5–10 秒**后重新执行 `kubectl uncordon node1` 即可成功。

**⑤ worker 节点（`node2`/`node3`）升级步骤（逐台执行）**：

```bash
# 1. 在控制面上排空待升级 worker（实验 06 Lab 4 学过的 drain，业务 Pod 平滑迁移）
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

!!! info "观察点（v1.37.4 → v1.38.0 端到端实测验证）"
    1. `kubectl get nodes` 中三个节点的 `VERSION` 列全部从 `v1.37.4` 平滑升级为 `v1.38.0`，且 `STATUS` 均为 `Ready`；控制面同时自动完成 `CoreDNS v1.14.6 → v1.15.0` 与 `etcd 3.7.0-0 → 3.7.3-0` 升级。
    2. `kube-system` 下 `kube-apiserver`、`kube-controller-manager`、`kube-scheduler`、`etcd`、`coredns`、`calico-*` 均为 `1/1 Running`。
    3. **顺序口诀**：`切源 → 升 kubeadm → control-plane upgrade apply → node1 drain/upgrade kubelet/等待恢复/uncordon → worker 逐台 drain/upgrade node/uncordon`；任何一步卡住先看 `kubeadm upgrade plan` 的兼容性提示与 `journalctl -u kubelet -n 50`。

**清理**

```bash
# 本 Lab 为集群级操作；升级完成后验证三节点均 Ready 即可
kubectl get nodes
```

---

## Lab 3 节点维护综合演练（维护窗口全流程）

> **目标**：把“节点要维护（升级/换硬件/重启）”时的标准动作走一遍：**`cordon` 隔离 → `drain` 排空 → 维护 → `uncordon` 恢复**，并观察 PDB 对排空的保护（CKA 域 1 高频场景）。
> **验证概念**：节点维护三步曲——`cordon`（标记不可调度，**已有 Pod 不动**）→ `drain`（驱逐节点上全部 Pod，**业务无感迁移**）→ 维护 → `uncordon`（恢复调度）。`PodDisruptionBudget`（PDB）约束 `drain` 能一次驱逐几个副本——**保障业务可用性**（[实验 06](06-resource-scheduling.md) Lab 5 学过 PDB 创建，本 Lab 看它在真实维护中的作用）。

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

!!! info "观察点"
    `ALLOWED DISRUPTIONS: 1`——PDB 允许**最多同时驱逐 1 个**副本（3 个副本保证最少 2 个可用）。这是 `drain` 时驱逐数量的“刹车”。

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

!!! info "观察点"
    维护三步曲与 PDB 的作用：

    - `cordon` 后新 Pod 不再调度到 `node2`，但**已运行的 Pod 不受影响**（维护窗口内服务不中断）
    - `drain` 把业务 Pod 驱逐到其他节点（`--ignore-daemonsets` 是因为 DaemonSet 的 Pod 由控制器管理，不应也不能普通驱逐）
    - **PDB 的作用**：如果没有 PDB，`drain` 可能把 3 个副本瞬间全部驱逐；有 PDB（`min-available=2`）则**逐个驱逐**，服务始终有可用副本——这就是“排空不丢服务”的保障
    - 实际升级（Lab 2）中 worker 的 `drain` 步骤就是这里的第 ② 步

删除 PDB 观察无保护的排空（对比实验）：

```bash
kubectl delete pdb web-pdb
kubectl drain node2 --ignore-daemonsets --force   # 无 PDB 时驱逐不受限（会全部快速驱逐）
kubectl uncordon node2
```

!!! info "观察点"
    删除 PDB 后 `drain` 不再受限——**PDB 就是业务可用性的保险丝**。生产上核心服务（数据库、网关）必须配 PDB（见 [实验 06](06-resource-scheduling.md) Lab 5）。

**清理**

```bash
kubectl delete deployment web
kubectl delete svc web
```

---

## Lab 4 证书续期演练（可选·进阶）

> **目标**：用 `kubeadm certs renew` 手动续期控制面证书，掌握“证书过期前必须处理”的运维动作。
> **验证概念**：`kubeadm` 集群的**控制面证书默认 1 年有效**（etcd 证书 1 年、apiserver/kubelet 等 CA 签发的 1 年）；到期不处理 → apiserver 拒绝客户端连接、kubelet 无法注册——**证书管理是集群生命周期的定时炸弹**（对应教材 §18.3）。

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

!!! info "观察点"
    每个证书一行，`RESIDUAL TIME` 是剩余天数——**生产巡检重点看这一列**：剩余 < 90 天就该安排续期窗口。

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

!!! note "配置要点"
    `kubeadm certs renew` 只重签证书文件，**不自动重启组件**（必须手动重启静态 Pod 容器，或临时移出再放回 manifest，让 kubelet 拉起新容器加载新证书）。`kubelet.conf` 客户端证书续期后需重启 kubelet：`systemctl restart kubelet`。`admin.conf` 更新后覆盖 `~/.kube/config`。

!!! warning "生产避坑"
    若需自动续期，可配置 `kubeadm certs renew` 定期巡检任务或启用 kubelet 证书自动轮换（`rotateCertificates: true`）——生产推荐结合告警监控证书剩余有效期（剩余 < 30 天告警），详情见教材第 18 章。

**清理**

```bash
# 本 Lab 无额外业务资源；检查集群状态确认一切正常
kubectl get nodes && kubectl get pods -A | grep -v Running | head
```

---

## Lab 5 Kubernetes API 弃用检测与旧清单迁移（推荐）

> **目标**：复现旧版 API 清单在 Kubernetes v1.38 上的报错拦截，并使用 `kubectl api-resources`、`kubectl explain`、`pluto` 与 `kubectl-convert` 完成检测定位、清单迁移与成功应用（CKAD 域 3 必考）。
> **验证概念**：Beta API 在弃用宽限期（至少 9 个月或 3 个次要版本）结束后会被 API Server 移除，写入旧 `apiVersion` 会直接触发 `no matches for kind ... in version ...` 拒绝；部分资源（如 `Ingress`）在升级至 `v1` 时不仅修改 `apiVersion`，还伴随必填字段与嵌套结构变化（对应教材 §18.3.7）。

**① 准备工作目录与两份含已移除 `apiVersion` 的旧版 YAML**：

```bash
mkdir -p ~/k8slab/api-deprecation
kubectl create namespace api-mig-demo

cat <<'EOF' > ~/k8slab/api-deprecation/cronjob-legacy.yaml
apiVersion: batch/v1beta1
kind: CronJob
metadata:
  name: legacy-echo
  namespace: api-mig-demo
spec:
  schedule: "*/5 * * * *"
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: OnFailure
          containers:
          - name: echo
            image: busybox:1.36
            command: ["sh", "-c", "date; echo api-migration-ok"]
EOF

cat <<'EOF' > ~/k8slab/api-deprecation/ingress-legacy.yaml
apiVersion: networking.k8s.io/v1beta1
kind: Ingress
metadata:
  name: legacy-web
  namespace: api-mig-demo
  annotations:
    kubernetes.io/ingress.class: "traefik"
spec:
  rules:
  - host: legacy.example.com
    http:
      paths:
      - path: /
        backend:
          serviceName: web-svc
          servicePort: 80
EOF
```

!!! note "配置要点"
    两份清单刻意保留历史常见废弃写法，用于对照检测与迁移：

    - `cronjob-legacy.yaml` 使用 `batch/v1beta1`（已在 Kubernetes `v1.25` 移除），应迁移至 `batch/v1`。
    - `ingress-legacy.yaml` 使用 `networking.k8s.io/v1beta1`（已在 Kubernetes `v1.22` 移除），除了更新 `apiVersion`，还必须将旧注解改为 `spec.ingressClassName`、补齐必填字段 `pathType`，并把 `serviceName`/`servicePort` 改为 `service.name`/`service.port.number`。
    - 注意：新项目生产入口仍推荐使用 Gateway API（见 [实验 10](10-gateway-ingress-networkpolicy.md) Lab 1），本 Lab 中 Ingress 仅用于演练 API 版本迁移技能与 CKAD 考纲覆盖。

**② 直接应用旧 YAML，观察 v1.38 API Server 拒绝报错**：

```bash
kubectl apply -f ~/k8slab/api-deprecation/cronjob-legacy.yaml
kubectl apply -f ~/k8slab/api-deprecation/ingress-legacy.yaml
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；脚本使用示例名 legacy-job / legacy-cronjob.yaml）
error: resource mapping not found for name: "legacy-job" namespace: "" from "legacy-cronjob.yaml": no matches for kind "CronJob" in version "batch/v1beta1"
ensure CRDs are installed first
# ⏳ 注：networking.k8s.io/v1beta1 Ingress 拒绝回显未在本次自动化脚本单独截取，待补充
```

!!! info "观察点"
    `no matches for kind "..." in version "..."` 是 Kubernetes v1.38 拒绝已移除 API 版本的典型报错——**API Server 已经不再提供对应 REST 路由**，绝不是“CRD 没装”。

**③ 使用 `kubectl` 内置命令查明现代 API 版本与字段结构**：

```bash
# 1. 查询当前集群支持的 CronJob / Ingress 的正确 APIVERSION
kubectl api-resources | grep -E "NAME|cronjobs|ingresses"

# 2. 查看 batch 与 networking.k8s.io 当前对外提供的全部版本
kubectl api-versions | grep -E "^(batch|networking\.k8s\.io)/"

# 3. 查询新版 Ingress 的 paths 字段结构（核对必填项与嵌套变更）
kubectl explain ingress.spec.rules.http.paths --api-version=networking.k8s.io/v1
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
NAME        SHORTNAMES   APIVERSION          NAMESPACED   KIND
cronjobs    cj           batch/v1            true         CronJob
ingresses   ing          networking.k8s.io/v1   true      Ingress

batch/v1
networking.k8s.io/v1

KIND:       Ingress
VERSION:    networking.k8s.io/v1
FIELDS:
  backend <IngressBackend>
    service <IngressServiceBackend>
      name <string>
      port <ServiceBackendPort>
        number <integer>
  path <string>
  pathType <string> -required-
```

!!! info "观察点"
    重点盯住 `APIVERSION` 列（`batch/v1`、`networking.k8s.io/v1`）以及 `kubectl explain` 输出中带 `-required-` 标记的 `pathType` 和 `backend.service.name/port.number`——在无外网或考场环境下，这三条命令足以独立完成任意旧清单迁移。

**④ 使用 `pluto` 扫描与 `kubectl-convert` 辅助转换**：

```bash
# 1. 安装 pluto（Fairwinds Pluto，按需选择对应 CPU 架构，示例为 linux_amd64）
ARCH=$(uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/')
PLUTO_VER=5.21.1
curl -sSL "https://github.com/FairwindsOps/pluto/releases/download/v${PLUTO_VER}/pluto_${PLUTO_VER}_linux_${ARCH}.tar.gz" -o /tmp/pluto.tar.gz
tar -xzf /tmp/pluto.tar.gz -C /tmp pluto && sudo install -m 0755 /tmp/pluto /usr/local/bin/pluto

# 2. 静态扫描本地旧清单目录（指定目标版本 v1.38.0）
pluto detect-files -d ~/k8slab/api-deprecation --target-versions k8s=v1.38.0

# 3. （可选）在线扫描集群中是否存在带旧注解的存量资源
pluto detect-api-resources --target-versions k8s=v1.38.0
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；实测版本 pluto 5.24.7）
Version:5.24.7 Commit:34b8b64abd66f0360a16b66c6101e03e1e648910
NAME         KIND      VERSION         REPLACEMENT   REMOVED   DEPRECATED   REPL AVAIL  
legacy-job   CronJob   batch/v1beta1   batch/v1      true      true         true        
# ⏳ 注：networking.k8s.io/v1beta1 Ingress 检测行未在本次自动化脚本单独截取，待补充
```

> 若环境同时安装了官方 **`kubectl-convert`** 插件（`https://dl.k8s.io/release/v1.38.0/bin/linux/${ARCH}/kubectl-convert` 放入 `/usr/local/bin/`），可直接尝试自动转换并输出到新文件：

```bash
# （可选）使用 kubectl-convert 自动转换（需先安装该插件）
kubectl-convert -f ~/k8slab/api-deprecation/cronjob-legacy.yaml --output-version batch/v1 \
  > ~/k8slab/api-deprecation/cronjob-converted.yaml
kubectl-convert -f ~/k8slab/api-deprecation/ingress-legacy.yaml --output-version networking.k8s.io/v1 \
  > ~/k8slab/api-deprecation/ingress-converted.yaml
```

!!! info "观察点"
    `pluto` 输出清晰列出 **`REPLACEMENT`**（目标替代版本）、**`REMOVED`**（在目标 `v1.38.0` 是否已移除）和 **`DEPRECATED`**（是否已弃用）。升级生产集群前把 `pluto detect-files` 接进 CI/CD，可以提前把不兼容 YAML 拦在合并前。

**⑤ 编写/应用迁移后的现代 `v1` 清单并验证**：

```bash
cat <<'EOF' > ~/k8slab/api-deprecation/cronjob-v1.yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: legacy-echo
  namespace: api-mig-demo
spec:
  schedule: "*/5 * * * *"
  successfulJobsHistoryLimit: 2
  failedJobsHistoryLimit: 1
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: OnFailure
          containers:
          - name: echo
            image: busybox:1.36
            command: ["sh", "-c", "date; echo api-migration-ok"]
EOF

cat <<'EOF' > ~/k8slab/api-deprecation/ingress-v1.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: legacy-web
  namespace: api-mig-demo
spec:
  ingressClassName: traefik
  rules:
  - host: legacy.example.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: web-svc
            port:
              number: 80
EOF

# 先用服务端干跑校验 schema，再正式 apply
kubectl apply --dry-run=server -f ~/k8slab/api-deprecation/cronjob-v1.yaml -f ~/k8slab/api-deprecation/ingress-v1.yaml
kubectl apply -f ~/k8slab/api-deprecation/cronjob-v1.yaml -f ~/k8slab/api-deprecation/ingress-v1.yaml
kubectl get cronjob,ingress -n api-mig-demo
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
cronjob.batch/legacy-echo created (server dry run)
ingress.networking.k8s.io/legacy-web created (server dry run)
cronjob.batch/legacy-echo created
ingress.networking.k8s.io/legacy-web created

NAME                        SCHEDULE      TIMEZONE   SUSPEND   ACTIVE   LAST SCHEDULE   AGE
cronjob.batch/legacy-echo   */5 * * * *   <none>     False     0        <none>          5s

NAME                                   CLASS     HOSTS                ADDRESS   PORTS   AGE
ingress.networking.k8s.io/legacy-web   traefik   legacy.example.com             80      5s
```

!!! info "观察点"
    1. 迁移后 `--dry-run=server` 不再出现 `Warning: ... is deprecated` 或 `no matches for kind` 报错。
    2. `kubectl get ingress` 的 `CLASS` 列正确显示 `traefik`（即使集群未安装 Traefik，对象本身仍可通过 Schema 校验并成功创建，仅 `ADDRESS` 为空）。
    3. 再次运行 `pluto detect-files -d ~/k8slab/api-deprecation` 时，仅会报出保留下来的 `*-legacy.yaml` 旧文件，两份 `*-v1.yaml` 零告警通过。

!!! tip "CKAD 考点"
    CKAD 考场遇到废弃 API 清单修复题时，直接走“**三板斧**”：① `kubectl api-resources | grep <资源>` → ② `kubectl explain <字段> --api-version=<新版本>` → ③ `kubectl apply --dry-run=server` 校验通过再 `apply`。切忌只改 `apiVersion` 第一行不改内部字段结构（Ingress 与 HPA 最容易踩坑）。

!!! warning "生产避坑"
    `kubectl-convert` 只负责结构化版本转换，无法自动判断语义变更（例如 `policy/v1` PDB 的空 `selector: {}` 会匹配全部 Pod，而 `policy/v1beta1` 不会）。自动转换结果上线前必须经过 `kubectl diff` 与人工评审。

**清理**

```bash
kubectl delete namespace api-mig-demo
rm -rf ~/k8slab/api-deprecation /tmp/pluto.tar.gz /tmp/pluto
```

---

## 本章小结

| 实验 | 验证的知识点 | 关键命令/概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 etcd 备份与恢复 | 快照保存/验证/恢复五步；备份策略 | `etcdctl snapshot save/status/restore`、TLS 三件套 | 必做 |
| Lab 2 kubeadm 集群升级 | 先控制面后 worker 的固定顺序；`v1.37 → v1.38` | `kubeadm upgrade plan/apply/node`、drain/uncordon | 必做 |
| Lab 3 节点维护综合演练 | cordon/drain/uncordon 三步曲；PDB 保护 | `kubectl cordon/drain/uncordon`、`ALLOWED DISRUPTIONS` | 必做 |
| Lab 4 证书续期演练 | 证书体检/续期/重启生效；过期风险防范 | `kubeadm certs check-expiration/renew`、crictl 重启 | 可选·进阶 |
| Lab 5 Kubernetes API 弃用检测与旧清单迁移 | 废弃 API 报错排查、`pluto`/`kubectl-convert` 扫描与 `v1` 迁移 | `kubectl api-resources/explain`、`pluto`、`--dry-run=server` | 推荐 |

**核心认知**：

1. **etcd 备份是保命技能**：集群全部状态都在 etcd——每日 + 变更前备份、异地存放、定期恢复演练（启用静态加密时别忘单独备份密钥）
2. **升级铁律**：先备份 → 切源升 `kubeadm` → 控制面 `apply` → worker 逐台 `drain/upgrade node/uncordon`；**严禁跨次要版本跳跃**
3. **升级前清零废弃 API**：用 `pluto` 静态与在线双扫描排查旧 `apiVersion`，迁移时用 `kubectl explain` 逐项核对字段与语义变更
4. **维护三步曲**：`cordon`（隔离）→ `drain`（排空）→ `uncordon`（恢复）——升级/换硬件/重启的标准姿势
5. **PDB 是业务保险丝**：排空/驱逐时保护最小可用副本数，核心服务必须配置

**与后续/相关实验的衔接**：

- [实验 06 资源调度](06-resource-scheduling.md)：`drain`/`PDB` 概念来源，本章落地为维护窗口全流程
- [实验 12 认证、授权与 Headlamp 可视化](12-authentication-and-authorization.md)：证书体系与 RBAC 授权管理
- [实验 14 集群安全加固、静态加密与审计日志](14-cluster-security-hardening.md)：etcd 静态加密密钥与审计日志
- [实验 20 故障排查与可靠性演练](20-troubleshooting.md)：Lab 5 可靠性演练与排空期间业务无损验证
- [实验 22 平台扩展（CRD / Operator）与 GitOps](22-crd-operator-gitops.md)：扩展 API 资源（`apiextensions.k8s.io/v1`）与自定义控制器调和演练
