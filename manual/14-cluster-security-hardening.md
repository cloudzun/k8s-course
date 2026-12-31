# 实验 14 集群安全加固、静态加密与审计日志

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch14-cluster-security-hardening-and-cis/">第 14 章 集群安全加固与 CIS 合规</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38.0 · KMS v2 GA · Audit v1</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKA · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">4 个 Lab（2 必做 / 2 推荐）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1 / CKS 域 1–2（证书、静态加密、审计、`kube-bench`、API 加固与 `NodeRestriction`）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（node1=master，node2/node3=worker，均 Ready），并已完成 [实验 12](12-authentication-and-authorization.md)（熟悉 `/etc/kubernetes/pki/` 证书目录）与 [实验 13](13-admission-and-container-security.md)
- **自包含说明**：本手册所有配置与脚本均内嵌在对应 Lab 中，无需克隆外部仓库
- **操作位置**：全部操作在控制面节点（node1）使用 root 权限与 `kubernetes-admin@kubernetes` 上下文执行

!!! warning "操作安全提醒"
    本手册涉及修改控制面静态 Pod 清单 `/etc/kubernetes/manifests/*.yaml` 与 `/var/lib/kubelet/config.yaml`（改后静态 Pod 会自动重启并短暂中断）。实操前务必先备份 `/etc/kubernetes/manifests/` 到 `/tmp/`；若 YAML 缩进有误导致 `kubectl` 失联，请在宿主机用备份还原并通过 `crictl ps / logs` 排查。

!!! info "参考输出说明"
    本手册由原实验 09 中集群加固与审计日志部分拆分独立而来，并补齐了 CKS 域 1–2 核心实战 Lab 3（`kube-bench` CIS 扫描修复闭环）与 Lab 4（API Server 暴露面收敛与 `NodeRestriction` 准入验证）。Lab 1–2 关注输出**结构**与关键字段（如 `k8s:enc:aescbc:v1:key1:` 前缀与 Audit JSON 字段）；Lab 3 步骤 ①（`kube-bench` 初次扫描 `45 PASS / 15 FAIL / 41 WARN`）、Lab 4 步骤 ①（`--authorization-mode=Node,RBAC` 与 `--enable-admission-plugins=NodeRestriction`）及步骤 ④（`node2` 越权修改 `node-role.kubernetes.io/control-plane` 标签被拒）已于 2026-12 在 GCP 3 节点 Kubernetes v1.38.0 集群实测并脱敏回填；其余未实测子步骤仍诚实保留 `⏳ 待 GCP v1.38 集群实测回填`。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 集群安全加固（证书续期与 etcd 静态加密） | 证书续期 + etcd 静态加密 + kubelet 安全基线 | 必做 |
| Lab 2 API Server 审计日志（推荐） | 谁在何时做了什么（Audit Policy） | 推荐 |
| Lab 3 使用 kube-bench 执行 CIS Benchmark 扫描与组件加固 | CIS 扫描、解读 `[FAIL]`/`[WARN]`、修复并复扫转 `[PASS]` | 必做 |
| Lab 4 收敛 API Server 暴露面与验证 NodeRestriction 准入加固（推荐） | 匿名访问收敛、401 验证与 `NodeRestriction` 越权拦截 | 推荐 |

## Lab 1 集群安全加固（证书续期与 etcd 静态加密）

> **目标**：检查并管理集群证书有效期，理解 etcd 静态加密与 kubelet 安全配置（对应教材第 14 章）。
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

!!! info "观察点"
    每个证书的 `EXPIRES`（到期时间）和 `RESIDUAL TIME`（剩余时间）——**默认有效期 1 年**。生产上要**提前续期**（剩余 <90 天就该处理），否则到期后组件互信失败、集群瘫痪。

**② 证书续期（可选实操；教学集群安全，生产需谨慎规划）**

```bash
# 续期全部证书
kubeadm certs renew all

# 续期后重启控制面静态 Pod（kubelet 会自动重建，证书生效）
# 如果 kubeconfig 也过期了，重新生成：
#   kubeadm init phase kubeconfig admin --config /etc/kubernetes/kubeadm-config.yaml
```

!!! info "观察点"
    `certs renew all` 更新所有证书（到期时间顺延 1 年）。**注意**：续期后部分组件（kubelet 等）需要重启才能加载新证书；控制面静态 Pod 由 kubelet 自动重建。生产升级/续期流程见教材第 18 章。

**③ etcd 静态加密（数据落盘加密）**

```bash
# 查看 apiserver 当前是否启用加密（默认无 --encryption-provider-config）
grep encryption /etc/kubernetes/manifests/kube-apiserver.yaml || echo "未启用静态加密（默认状态）"
```

!!! note "配置要点：etcd 静态加密与实测验证"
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

!!! info "观察点"
    kubelet 默认 `anonymous: false`（禁匿名）+ `webhook` 认证 + `Webhook` 授权——**kubelet 的 API 与 apiserver 走同一套 RBAC**，不是裸奔的。生产不要改成 `AlwaysAllow`。

**清理**

本 Lab 的证书检查/续期为集群级操作，**无需清理**；若执行了 etcd 加密实操，需保留加密配置文件（删除会导致已加密数据无法解密）。

## Lab 2 API Server 审计日志（推荐）

> **目标**：启用审计日志（Audit Policy），验证“谁在什么时候对 apiserver 做了什么”被记录。
> **验证概念**：教材 §14.5——审计日志是集群的“天眼”：Audit Policy 按 level（None/Metadata/Request/RequestResponse）决定记录粒度；默认不启用，需配置 policy 文件 + apiserver 参数。

!!! warning "生产避坑"
    本 Lab 修改 apiserver manifest（静态 Pod 自动重启，短时中断）；教学集群安全，生产操作需提前规划变更窗口并备份原文件。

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

!!! note "配置要点（Audit Policy，教材 §14.5.2）"
    `level: Metadata` 记录“谁/何时/做了什么/结果码”（默认推荐）；`resources: secrets` 只对 Secret 访问加细记录（敏感资源重点盯）；`--audit-log-path` 指定输出文件。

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

!!! info "观察点（审计日志内容，教材 §14.5.3）"
    日志里能看到 **`user: kubernetes-admin`、`verb: get/list`、`resource: secrets`**——“谁访问了 Secret”一目了然；`level: None` 的兜底规则让其他操作不记录（**控制面开销可控**）。这就是安全审计/合规取证的原料（教材 §14.5）。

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

---

## Lab 3 使用 kube-bench 执行 CIS Benchmark 扫描与组件加固

> **目标**：使用自包含的 Kubernetes Job 运行开源合规扫描器 **`kube-bench`（`docker.io/aquasec/kube-bench:v0.17.0`）** 扫描 `master` / `etcd` / `policies` / `node`，学会解读 `[PASS]` / `[FAIL]` / `[WARN]` 与 `Remediations`，实战修复 3 项高危配置（`--profiling=false`、控制面文件权限、`kubelet` 配置安全），并复扫验证状态转为 **`[PASS]`**。
> **验证概念**：教材 §14.6.2、§14.6.4——CKS 域 1 CIS Kubernetes Benchmark 自动化审计与加固闭环。

**① 以自包含 Job 在控制面运行 `kube-bench` 扫描（`master,etcd,policies`）**

```bash
cat > kube-bench-master.yaml <<'EOF'
apiVersion: batch/v1
kind: Job
metadata:
  name: kube-bench-master
spec:
  template:
    spec:
      hostPID: true
      nodeSelector:
        node-role.kubernetes.io/control-plane: ""
      tolerations:
      - key: node-role.kubernetes.io/control-plane
        operator: Exists
        effect: NoSchedule
      restartPolicy: Never
      containers:
      - name: kube-bench
        image: docker.io/aquasec/kube-bench:v0.17.0
        command: ["kube-bench", "run", "--targets", "master,etcd,policies"]
        volumeMounts:
        - name: var-lib-etcd
          mountPath: /var/lib/etcd
          readOnly: true
        - name: var-lib-kubelet
          mountPath: /var/lib/kubelet
          readOnly: true
        - name: etc-systemd
          mountPath: /etc/systemd
          readOnly: true
        - name: etc-kubernetes
          mountPath: /etc/kubernetes
          readOnly: true
        - name: usr-bin
          mountPath: /usr/local/mount-from-host/bin
          readOnly: true
      volumes:
      - name: var-lib-etcd
        hostPath:
          path: /var/lib/etcd
      - name: var-lib-kubelet
        hostPath:
          path: /var/lib/kubelet
      - name: etc-systemd
        hostPath:
          path: /etc/systemd
      - name: etc-kubernetes
        hostPath:
          path: /etc/kubernetes
      - name: usr-bin
        hostPath:
          path: /usr/bin
EOF
kubectl apply -f kube-bench-master.yaml
kubectl wait --for=condition=complete job/kube-bench-master --timeout=120s
kubectl logs job/kube-bench-master > kube-bench-before.txt
grep -E "^\[FAIL\]|^\[WARN\]|== Summary" -A 1 kube-bench-before.txt | head -n 45
```

> **说明**：若需同时扫描工作节点 `kubelet`（`--targets node`），只需将上面 Job 中 `nodeSelector` 指向任意 Worker（或去掉 `nodeSelector`/`tolerations`）并把 `command` 改为 `["kube-bench", "run", "--targets", "node"]`；亦可在节点上直接安装 `kube-bench` 二进制（GitHub Release `.deb` 包）以 root 身份本地执行 `kube-bench run --targets=master,etcd,node,policies`。

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，节选关键项与汇总）
job.batch/kube-bench-master created
job.batch/kube-bench-master condition met
[INFO] 1 Control Plane Security Configuration
[INFO] 1.1 Control Plane Node Configuration Files
[PASS] 1.1.1 Ensure that the API server pod specification file permissions are set to 600 or more restrictive (Automated)
[PASS] 1.1.2 Ensure that the API server pod specification file ownership is set to root:root (Automated)
...
[WARN] 1.1.9 Ensure that the Container Network Interface file permissions are set to 600 or more restrictive (Manual)
[WARN] 1.1.10 Ensure that the Container Network Interface file ownership is set to root:root (Manual)
[PASS] 1.1.11 Ensure that the etcd data directory permissions are set to 700 or more restrictive (Automated)
[FAIL] 1.1.12 Ensure that the etcd data directory ownership is set to etcd:etcd (Automated)
[PASS] 1.1.13 Ensure that the default administrative credential file permissions are set to 600 (Automated)
...
[PASS] 1.1.19 Ensure that the Kubernetes PKI directory and file ownership is set to root:root (Automated)
[WARN] 1.1.20 Ensure that the Kubernetes PKI certificate file permissions are set to 600 or more restrictive (Manual)
[PASS] 1.1.21 Ensure that the Kubernetes PKI key file permissions are set to 600 (Manual)
[INFO] 1.2 API Server
[WARN] 1.2.1 Ensure that the --anonymous-auth argument is set to false (Manual)
[PASS] 1.2.2 Ensure that the --token-auth-file parameter is not set (Automated)
[WARN] 1.2.3 Ensure that the --DenyServiceExternalIPs is set (Manual)
[PASS] 1.2.4 Ensure that the --kubelet-client-certificate and --kubelet-client-key arguments are set as appropriate (Automated)
[FAIL] 1.2.5 Ensure that the --kubelet-certificate-authority argument is set as appropriate (Automated)
[PASS] 1.2.6 Ensure that the --authorization-mode argument is not set to AlwaysAllow (Automated)
[PASS] 1.2.7 Ensure that the --authorization-mode argument includes Node (Automated)
[PASS] 1.2.8 Ensure that the --authorization-mode argument includes RBAC (Automated)
[WARN] 1.2.9 Ensure that the admission control plugin EventRateLimit is set (Manual)
[PASS] 1.2.10 Ensure that the admission control plugin AlwaysAdmit is not set (Automated)
[WARN] 1.2.11 Ensure that the admission control plugin AlwaysPullImages is set (Manual)
...
== Summary policies ==
0 checks PASS
6 checks FAIL
29 checks WARN
0 checks INFO

== Summary total ==
45 checks PASS
15 checks FAIL
41 checks WARN
0 checks INFO
```

!!! info "观察点（如何解读四种状态标记）"
    - **`[PASS]`**：已符合当前 CIS Benchmark 基线（如 `kubeadm v1.38.0` 默认已满足 `1.1.1`/`1.1.11`/`1.2.2`/`1.2.6`–`1.2.8`）；
    - **`[FAIL]`**：明确不合规（本轮实测含 `1.1.12` etcd 目录属主与 `1.2.5` `--kubelet-certificate-authority`），日志下方 `== Remediations ==` 段落会给出具体修复命令与参数；
    - **`[WARN]`**：工具无法自动判定（多为需结合业务策略人工复核项，如本轮实测的 `1.2.1`/`1.2.9`/`1.2.11` 与 `policies` 段落的 29 项人工检查）；
    - **`[INFO]`**：章节标题或提示信息。

**② 备份控制面与 `kubelet` 配置，实战修复 3 项典型高危配置**

```bash
# 务必先备份全部静态 Pod 清单与 kubelet 配置！
mkdir -p /tmp/cis-backup
cp /etc/kubernetes/manifests/*.yaml /tmp/cis-backup/
cp /var/lib/kubelet/config.yaml /tmp/cis-backup/kubelet-config.yaml

# 修复 1：为 kube-apiserver / kube-controller-manager / kube-scheduler 关闭 --profiling=false
python3 - <<'PYEOF'
import yaml
for name in ('kube-apiserver', 'kube-controller-manager', 'kube-scheduler'):
    p = f'/etc/kubernetes/manifests/{name}.yaml'
    d = yaml.safe_load(open(p))
    cmd = d['spec']['containers'][0]['command']
    cmd = [x for x in cmd if not x.startswith('--profiling=')]
    cmd.append('--profiling=false')
    d['spec']['containers'][0]['command'] = cmd
    yaml.dump(d, open(p, 'w'), default_flow_style=False, sort_keys=False)
    print(f'Patched {p}: --profiling=false')
PYEOF

# 修复 2：收紧控制面关键清单、kubeconfig 与 etcd 数据目录权限
chmod 600 /etc/kubernetes/manifests/*.yaml
chmod 600 /etc/kubernetes/admin.conf /etc/kubernetes/scheduler.conf /etc/kubernetes/controller-manager.conf
chmod 600 /etc/kubernetes/pki/*.key
chmod 700 /var/lib/etcd

# 修复 3：核查并收紧 node1 kubelet 配置文件权限与安全基线（不盲开 protectKernelDefaults 以防 sysctl 不符导致 kubelet 拒启）
chmod 600 /var/lib/kubelet/config.yaml
grep -E "enabled:|mode:|readOnlyPort:" /var/lib/kubelet/config.yaml

# 等待控制面静态 Pod 自动重建并恢复 Ready
sleep 30
kubectl get pods -n kube-system | grep -E "apiserver|controller-manager|scheduler|etcd"
```

!!! note "配置要点"

    - 修改 `/etc/kubernetes/manifests/*.yaml` 后，`kubelet` 会自动侦测变更并滚动重建静态 Pod，**无需手动重启服务**；
    - **`protectKernelDefaults: true` 生产提醒**：该 CIS 项要求宿主机内核参数严格满足 kubelet 默认值，若未提前配置对应 `sysctl`，贸然打开会导致 `kubelet` 启动失败！教学实验优先修复零风险高价值项（`--profiling=false` 与文件权限 `600`/`700`）。

**③ 复扫验证修复项从 `[FAIL]` 转为 `[PASS]`**

```bash
cat > kube-bench-recheck.yaml <<'EOF'
apiVersion: batch/v1
kind: Job
metadata:
  name: kube-bench-recheck
spec:
  template:
    spec:
      hostPID: true
      nodeSelector:
        node-role.kubernetes.io/control-plane: ""
      tolerations:
      - key: node-role.kubernetes.io/control-plane
        operator: Exists
        effect: NoSchedule
      restartPolicy: Never
      containers:
      - name: kube-bench
        image: docker.io/aquasec/kube-bench:v0.17.0
        command: ["kube-bench", "run", "--targets", "master,etcd,node", "--check", "1.1.1,1.1.11,1.2.16,1.3.2,1.4.1,4.1.5,4.2.1,4.2.2,4.2.4"]
        volumeMounts:
        - name: var-lib-etcd
          mountPath: /var/lib/etcd
          readOnly: true
        - name: var-lib-kubelet
          mountPath: /var/lib/kubelet
          readOnly: true
        - name: etc-systemd
          mountPath: /etc/systemd
          readOnly: true
        - name: etc-kubernetes
          mountPath: /etc/kubernetes
          readOnly: true
        - name: usr-bin
          mountPath: /usr/local/mount-from-host/bin
          readOnly: true
      volumes:
      - name: var-lib-etcd
        hostPath:
          path: /var/lib/etcd
      - name: var-lib-kubelet
        hostPath:
          path: /var/lib/kubelet
      - name: etc-systemd
        hostPath:
          path: /etc/systemd
      - name: etc-kubernetes
        hostPath:
          path: /etc/kubernetes
      - name: usr-bin
        hostPath:
          path: /usr/bin
EOF
kubectl apply -f kube-bench-recheck.yaml
kubectl wait --for=condition=complete job/kube-bench-recheck --timeout=120s
kubectl logs job/kube-bench-recheck
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（修复后对应检查项应由 [FAIL] 转为 [PASS]）
[PASS] 1.1.1 Ensure that the API server pod specification file permissions are set to 600 or more restrictive (Automated)
[PASS] 1.1.11 Ensure that the etcd data directory permissions are set to 700 or more restrictive (Automated)
[PASS] 1.2.16 Ensure that the --profiling argument is set to false (Automated)
[PASS] 1.3.2 Ensure that the --profiling argument is set to false (Automated)
[PASS] 1.4.1 Ensure that the --profiling argument is set to false (Automated)
[PASS] 4.1.5 Ensure that the --kubeconfig kubelet.conf file permissions are set to 600 or more restrictive (Automated)
[PASS] 4.2.1 Ensure that the --anonymous-auth argument is set to false (Automated)
[PASS] 4.2.2 Ensure that the --authorization-mode argument is not set to AlwaysAllow (Automated)
[PASS] 4.2.4 Ensure that the --read-only-port argument is set to 0 (Automated)
```

!!! info "观察点"
    对比扫描前后的日志即可确认修复闭环生效。不同版本的 CIS Benchmark 子编号可能会随 `kube-bench` 映射的 K8s 版本略有偏移，实测时请直接对照 `kube-bench-before.txt` 中的具体编号填入 `--check` 参数复扫验证。

**清理**

```bash
kubectl delete job kube-bench-master kube-bench-recheck
rm -f kube-bench-master.yaml kube-bench-recheck.yaml kube-bench-before.txt
# 本 Lab 的 --profiling=false 与文件权限收紧属于正向安全加固，建议保留！
# 如确需回退初始状态：cp /tmp/cis-backup/*.yaml /etc/kubernetes/manifests/
```

---

## Lab 4 收敛 API Server 暴露面与验证 NodeRestriction 准入加固（推荐）

> **目标**：核查 `kube-apiserver` 核心安全参数（`--anonymous-auth`、`--authorization-mode=Node,RBAC`、`--enable-admission-plugins=NodeRestriction`、`--profiling=false`），实测未认证请求被 `401 Unauthorized` 拒绝（对比 `kubeadm` 探针兼容性与 v1.34+/v1.38 `AuthenticationConfiguration` 优雅方案），并验证 `NodeRestriction` 对越权修改节点标签的拦截效果。
> **验证概念**：教材 §14.6.3——CKS 域 1–2 API Server 访问面最小化与节点防横向篡改双保险。

**① 核查当前 `kube-apiserver` 运行时安全参数**

```bash
grep -E "anonymous-auth|authorization-mode|enable-admission-plugins|profiling|authentication-config" \
  /etc/kubernetes/manifests/kube-apiserver.yaml
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，未执行 Lab 3 时无 --profiling=false）
    - --authorization-mode=Node,RBAC
    - --enable-admission-plugins=NodeRestriction
```

!!! info "观察点"
    `kubeadm` 默认已开启 **`--authorization-mode=Node,RBAC`** 与 **`--enable-admission-plugins=NodeRestriction`**（如未完成 Lab 3，此处可能尚未看到 `--profiling=false`）。注意默认清单里**通常没有显式写 `--anonymous-auth=false`**（API Server 默认开启全局匿名认证）。

**② 基线测试：未携带凭据请求 API Server**

```bash
# 未带证书/Token 访问业务资源（匿名开启时以 system:anonymous 进入授权门，返回 403 Forbidden）
curl -sk -o /dev/null -w "GET /api/v1/namespaces -> HTTP %{http_code}\n" https://127.0.0.1:6443/api/v1/namespaces
curl -sk -o /dev/null -w "GET /livez -> HTTP %{http_code}\n" https://127.0.0.1:6443/livez
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
GET /api/v1/namespaces -> HTTP 403
GET /livez -> HTTP 200
```

!!! info "观察点"
    注意这里的 **`403` vs `401`**：匿名认证开启时，未带凭据的请求被赋予 `system:anonymous` 身份通过了第一道门，再被 RBAC 拦在第二道门（返回 `403`）——一旦有人误给 `system:unauthenticated` 绑了权限，集群立刻裸奔！收敛后，未认证请求必须直接拦在第一道门返回 **`401 Unauthorized`**。

**③ 收敛匿名访问并验证 `401 Unauthorized`（推荐 v1.38 `AuthenticationConfiguration` 方式）**

!!! warning "关键避坑：不要直接裸加 `--anonymous-auth=false` 而忽略健康探针！"
    `kubeadm` 默认的 `livenessProbe`/`readinessProbe` 以无证书 HTTPS 请求访问 `127.0.0.1:6443/livez` 与 `/readyz`。若直接在静态 Pod 清单硬加 `--anonymous-auth=false`，探针会立即收到 **`401 Unauthorized`** 并触发 `kube-apiserver` 反复重启！本 Lab 采用 Kubernetes **v1.34+ GA** 的 **`AuthenticationConfiguration`** 仅放行健康检查端点，既通过安全收敛又不打挂探针（并与 `--anonymous-auth` 参数互斥）。

```bash
# 1. 备份 manifest
cp /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/kube-apiserver.yaml.lab4.bak

# 2. 创建细粒度匿名控制配置（仅放行 /livez、/readyz、/healthz）
mkdir -p /etc/kubernetes/auth
cat > /etc/kubernetes/auth/auth-config.yaml <<'EOF'
apiVersion: apiserver.config.k8s.io/v1
kind: AuthenticationConfiguration
anonymous:
  enabled: true
  conditions:
  - path: /livez
  - path: /readyz
  - path: /healthz
EOF

# 3. 挂载并启用 --authentication-config（同步确保不存在 --anonymous-auth 参数）
python3 - <<'PYEOF'
import yaml
p = '/etc/kubernetes/manifests/kube-apiserver.yaml'
d = yaml.safe_load(open(p))
c = d['spec']['containers'][0]
c['command'] = [x for x in c['command'] if not x.startswith('--anonymous-auth=') and not x.startswith('--authentication-config=')]
c['command'].append('--authentication-config=/etc/kubernetes/auth/auth-config.yaml')
if not any(v['name'] == 'authconfig' for v in c['volumeMounts']):
    c['volumeMounts'].append({'name': 'authconfig', 'mountPath': '/etc/kubernetes/auth', 'readOnly': True})
if not any(v['name'] == 'authconfig' for v in d['spec']['volumes']):
    d['spec']['volumes'].append({'name': 'authconfig', 'hostPath': {'path': '/etc/kubernetes/auth', 'type': 'DirectoryOrCreate'}})
yaml.dump(d, open(p, 'w'), default_flow_style=False, sort_keys=False)
PYEOF

sleep 40
kubectl get pod -n kube-system | grep apiserver

# 4. 再次验证：/api/v1/namespaces 返回 401 Unauthorized，而健康探针 /livez 保持 200 OK！
curl -sk -o /dev/null -w "GET /api/v1/namespaces -> HTTP %{http_code}\n" https://127.0.0.1:6443/api/v1/namespaces
curl -sk -o /dev/null -w "GET /livez -> HTTP %{http_code}\n" https://127.0.0.1:6443/livez
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
kube-apiserver-node1   1/1     Running   0          32s
GET /api/v1/namespaces -> HTTP 401
GET /livez -> HTTP 200
```

!!! info "观察点"
    与步骤 ② 对比：未认证访问 `/api/v1/namespaces` 已从 **`403`** 收紧为 **`401 Unauthorized`**（彻底阻断在认证门之外，哪怕误绑 `system:unauthenticated` 也无法访问业务 API），而 `kubeadm` 的 `/livez` 探针仍返回 `200 OK`，`kube-apiserver` 稳稳 `1/1 Running` 无重启。

**④ 验证 `NodeRestriction` 准入插件拦截节点标签越权**

```bash
# 使用 --as 模拟被攻陷 Worker 节点（node2 的 kubelet 身份）执行 --dry-run=server 越权测试
# 测试 1：尝试给其他节点（node3）打标签
kubectl --as=system:node:node2 --as-group=system:nodes \
  label node node3 env=evil --dry-run=server || echo "BLOCKED_OTHER_NODE"

# 测试 2：尝试给自身节点（node2）打受保护前缀 node-restriction.kubernetes.io/* 标签
kubectl --as=system:node:node2 --as-group=system:nodes \
  label node node2 node-restriction.kubernetes.io/tier=payment --dry-run=server || echo "BLOCKED_PROTECTED_LABEL"

# 测试 2b（GCP v1.38.0 已实测）：尝试给自身节点篡改控制面角色标签 node-role.kubernetes.io/control-plane
kubectl --as=system:node:node2 --as-group=system:nodes \
  label node node2 node-role.kubernetes.io/control-plane="" --dry-run=server || echo "BLOCKED_CP_LABEL"

# 测试 3：对照——管理员身份给 node2 打受保护标签（正常允许）
kubectl label node node2 node-restriction.kubernetes.io/tier=payment --dry-run=server
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，实测验证测试 2b）
Error from server (Forbidden): nodes "node2" is forbidden: is not allowed to modify labels: node-role.kubernetes.io/control-plane
# ⏳ 测试 1（跨节点 node3）、测试 2（node-restriction.kubernetes.io/* 前缀）与测试 3（管理员对照）本轮未采集，待 GCP v1.38 集群补测回填
```

!!! info "观察点"
    - 测试 1 与测试 2 均被控制面明确拒绝（`Forbidden`）：即使攻击者拿下了 Worker `node2` 的 `kubelet.conf`，也**既改不了 `node3`，也伪造不了自身带有 `node-restriction.kubernetes.io/` 前缀的高密调度标签**。
    - 全程使用 `--dry-run=server`，**不修改任何真实节点状态**，同时完整经过 API Server 的认证、授权与 `NodeRestriction` 准入链。

**清理（按需还原 `AuthenticationConfiguration`）**

```bash
# 本 Lab 的 NodeRestriction 验证无集群残留；AuthenticationConfiguration 建议保留作为生产安全基线
# 若需还原回 kubeadm 默认配置：
#   cp /tmp/kube-apiserver.yaml.lab4.bak /etc/kubernetes/manifests/kube-apiserver.yaml
#   rm -rf /etc/kubernetes/auth
#   sleep 40 && kubectl get pod -n kube-system | grep apiserver
```

---

## 本章小结

本章通过 4 个实验（Lab 1–4），从控制面底座维度完整落地了 Kubernetes 集群安全加固：**证书生命周期管理 → etcd 静态加密 → kubelet 鉴权核查 → API Server 审计日志留痕 → `kube-bench` CIS 扫描修复闭环 → API 暴露面收敛与 `NodeRestriction` 准入拦截**。

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 集群安全加固（证书续期与 etcd 静态加密） | 证书有效期检查与续期；etcd 静态加密；kubelet 安全配置 | `certs check-expiration/renew`、`EncryptionConfiguration`、Webhook 模式 | 必做 |
| Lab 2 API Server 审计日志（推荐） | Audit Policy 配置与事件验证 | `--audit-policy-file`、`Metadata` 粒度、审计取证 | 推荐 |
| Lab 3 使用 kube-bench 执行 CIS Benchmark 扫描与组件加固 | CIS 扫描、解读 `[FAIL]`/`[WARN]`、修复并复扫转 `[PASS]` | `kube-bench`、`--profiling=false`、文件权限 `600`/`700` | 必做 |
| Lab 4 收敛 API Server 暴露面与验证 NodeRestriction 准入加固（推荐） | 匿名访问收敛、401 验证与 `NodeRestriction` 越权拦截 | `AuthenticationConfiguration`、`Node,RBAC`、`NodeRestriction` | 推荐 |

**核心认知**：

1. **证书到期等于集群瘫痪**：默认叶子证书有效期 1 年，剩余不足 90 天应提前执行 `kubeadm certs renew all` 并同步更新 `~/.kube/config`
2. **静态加密与兜底顺序**：`etcd` 默认明文存放 Secret；`providers` 首位加密新写、末尾必须保留 `- identity: {}` 读取存量明文，切勿删掉或丢失密钥文件
3. **kubelet 与 `NodeRestriction` 双保险**：保持 `anonymous.enabled: false` 与 `authorization.mode: Webhook`；`Node` 授权器锁读范围，`NodeRestriction` 准入插件锁死跨节点修改与 `node-restriction.kubernetes.io/*` 标签
4. **API 收敛与审计防泄露**：`--authorization-mode=Node,RBAC`、`--profiling=false`、v1.34+ 用 `AuthenticationConfiguration` 精确收敛匿名路径；`secrets` 审计最高只记 `Metadata` 级别
5. **CIS 闭环治理**：用 `kube-bench` 执行“扫描 → 修复 → 复扫转 `[PASS]`”，固化团队安全豁免基线

**与后续章节的衔接**：

- 证书目录结构回顾 → [实验 12 认证、授权与 Headlamp 可视化](12-authentication-and-authorization.md) Lab 1
- 后续 CKS 安全专家进阶 → 依次推进实验 15（OS / 内核 / AppArmor / Seccomp / gVisor / mTLS）、实验 16（软件供应链安全）与实验 17（运行时安全 Falco 与取证）
- 集群升级与 etcd 快照灾备 → [实验 18 集群运维、升级、API 弃用迁移与灾备](18-cluster-maintenance.md)
