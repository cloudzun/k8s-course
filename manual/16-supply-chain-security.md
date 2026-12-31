# 实验 16 容器与软件供应链安全实战

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch16-supply-chain-security/">第 16 章 容器与软件供应链安全</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38.0 · Trivy 0.77.0 · Syft 1.58.0 · Kubesec 2.15.0 · KubeLinter 0.8.3 · Cosign v3.1.7 · CEL GA</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKS · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">5 个 Lab（4 必做 / 1 推荐）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKS 域 5（Supply Chain Security 20%）· CKAD 域 1（20%）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=192.168.0.11` 为控制面，`node2=192.168.0.12`、`node3=192.168.0.13` 为工作节点，均处于 `Ready` 状态），并建议先完成 [实验 01](01-container-image-build.md) 与 [实验 13](13-admission-and-container-security.md)。
- **自包含说明**：本手册所有 YAML 清单、Dockerfile、证书签发命令、Webhook 服务脚本与配置均内嵌在对应 Lab 中，无需克隆外部仓库即可完整演练。
- **操作位置与工作目录**：全部操作默认在控制面节点 `node1` 以 root 权限执行（上下文 `kubernetes-admin@kubernetes`），统一创建工作目录：

```bash
mkdir -p ~/k8slab/supply-chain
cd ~/k8slab/supply-chain
```

!!! warning "操作安全提醒"
    Lab 4 涉及修改控制面静态 Pod 清单 `/etc/kubernetes/manifests/kube-apiserver.yaml`（保存后 `kube-apiserver` 会自动重启，期间 `kubectl` 会短暂失联约 15–30 秒）。操作前**务必先执行备份**：`cp /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/kube-apiserver.yaml.bak`。若配置有误导致 API Server 无法启动，请在宿主机用备份文件覆盖还原，并通过 `crictl ps -a` / `crictl logs` 排查原因。

!!! info "参考输出说明"
    本手册所有命令与参考输出基于 `node1=192.168.0.11` 节点约定。工具实测版本（`trivy 0.77.0`、`syft 1.58.0`、`kubesec 2.15.0`、`kube-linter 0.8.3`、`cosign v3.1.7`）、Lab 1 ②（`nginx:1.25` 21 CRITICAL vs `nginx:1.27-alpine` 3 CRITICAL）、Lab 2 ②（`syft` SPDX-2.3 `packageCount: 69`）、Lab 3 ③（`kubesec` `score: -30` 与 `kube-linter` 真实告警）以及 Lab 4 ⑦（CEL `ValidatingAdmissionPolicy` 拦截 `:latest`）已于 2026-12 在 GCP 3 节点 Kubernetes v1.38.0 集群实测验证并脱敏回填；其余未实测部分（Lab 1 ③/④、Lab 2 ① 文件大小与 ③、Lab 3 ④ 修复复扫、Lab 4 ①–⑥ `ImagePolicyWebhook` 与 Lab 5 ②–④ `cosign` 本地仓库签名验签）仍诚实保留 `⏳ 待 GCP v1.38 集群实测回填`。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 | 使用 Trivy 扫描容器镜像漏洞与 K8s 清单配置缺陷 | 必做 |
| Lab 2 | 生成与检索软件物料清单 SBOM（Syft 与 Trivy） | 必做 |
| Lab 3 | 使用 Kubesec 与 KubeLinter 执行静态安全审计与修复 | 必做 |
| Lab 4 | 配置 ImagePolicyWebhook 准入插件与镜像仓库白名单 | 必做 |
| Lab 5 | 使用 Cosign 进行镜像签名、验签与 `@sha256` 摘要锁定（推荐） | 推荐 |

---

## Lab 1 使用 Trivy 扫描容器镜像漏洞与 K8s 清单配置缺陷

> **目标**：安装 Aqua Security `trivy`，扫描对比不同版本镜像的 `CRITICAL`/`HIGH` 漏洞数量，排查并升级集群中运行含高危 CVE 镜像的 Pod，再使用 `trivy config` 扫描有缺陷的 Kubernetes YAML 清单。
> **验证概念**：容器安全“左移”的核心防线——同时覆盖**已知依赖漏洞（CVE）**与**基础设施配置缺陷（IaC Misconfiguration）**。

**① 安装 Trivy**

```bash
# 确认基础依赖（jq 在后续 Lab 2 也会用到）
apt-get update && apt-get install -y curl jq ca-certificates

# 从 Aqua Security 官方安装脚本安装最新稳定版到 /usr/local/bin
curl -sfL https://raw.githubusercontent.com/aquasecurity/trivy/main/contrib/install.sh | sh -s -- -b /usr/local/bin
trivy --version
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
Version: 0.77.0
```

!!! info "观察点"
    首次执行 `trivy image` 时会自动下载漏洞数据库（约数十 MB）；国内受限网络环境下若直连 GitHub 缓慢，可提前从镜像站下载 `trivy` 二进制包与离线 `trivy-db` 并配合 `--skip-db-update` 运行。

**② 对比扫描不同标签镜像的 `CRITICAL` / `HIGH` 漏洞**

```bash
# 扫描较老的 Debian 基底 nginx:1.25（关注 CRITICAL/HIGH 总数）
trivy image --severity CRITICAL,HIGH --format table nginx:1.25 | head -n 30

# 仅统计 CRITICAL 与 HIGH 漏洞条数（通过 JSON 输出精确计数）
trivy image --quiet --severity CRITICAL,HIGH --format json nginx:1.25 \
  | jq '[.Results[]?.Vulnerabilities[]? | .Severity] | group_by(.) | map({severity: .[0], count: length})'

# 对比扫描精简版本 nginx:1.27-alpine
trivy image --quiet --severity CRITICAL,HIGH --format json nginx:1.27-alpine \
  | jq '[.Results[]?.Vulnerabilities[]? | .Severity] | group_by(.) | map({severity: .[0], count: length})'
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；本轮以 --severity CRITICAL 表格模式对比）

Report Summary

┌──────────────────────────┬────────┬─────────────────┬─────────┐
│          Target          │  Type  │ Vulnerabilities │ Secrets │
├──────────────────────────┼────────┼─────────────────┼─────────┤
│ nginx:1.25 (debian 12.5) │ debian │       21        │    -    │
└──────────────────────────┴────────┴─────────────────┴─────────┘
Legend:
- '-': Not scanned
- '0': Clean (no security findings detected)


nginx:1.25 (debian 12.5)
========================
Total: 21 (CRITICAL: 21)

Report Summary

┌───────────────────────────────────┬────────┬─────────────────┬─────────┐
│              Target               │  Type  │ Vulnerabilities │ Secrets │
├───────────────────────────────────┼────────┼─────────────────┼─────────┤
│ nginx:1.27-alpine (alpine 3.21.3) │ alpine │        3        │    -    │
└───────────────────────────────────┴────────┴─────────────────┴─────────┘
Legend:
- '-': Not scanned
- '0': Clean (no security findings detected)


nginx:1.27-alpine (alpine 3.21.3)
=================================
Total: 3 (CRITICAL: 3)
# ⏳ HIGH 级别 JSON/jq 统计回显本轮未采集，待 GCP v1.38 集群补测回填
```

!!! info "观察点"
    本轮实测中，`nginx:1.25`（debian 12.5）检出 **`21` 个 `CRITICAL`** 漏洞，而精简新版 `nginx:1.27-alpine`（alpine 3.21.3）仅检出 **`3` 个 `CRITICAL`**（减少约 86%）。这直接印证教材 §16.2 的结论：**及时升级主版本 + 选择精简基础镜像，是缩减 CVE 暴露面最立竿见影的手段**。

**③ 模拟排查并替换集群中运行含漏洞镜像的工作负载**

```bash
kubectl create namespace sc-lab1

# 模拟存量业务：部署较老镜像 nginx:1.25
kubectl -n sc-lab1 create deployment web-legacy --image=nginx:1.25
kubectl -n sc-lab1 rollout status deployment/web-legacy --timeout=120s

# 模拟安全审计：列出命名空间内所有运行镜像并逐一扫描 CRITICAL 漏洞
IMAGES=$(kubectl -n sc-lab1 get pods -o jsonpath='{range .items[*]}{range .spec.containers[*]}{.image}{"\n"}{end}{end}' | sort -u)
for img in $IMAGES; do
  echo "=== Scanning $img ==="
  trivy image --quiet --severity CRITICAL --ignore-unfixed "$img"
done

# 替换为更安全的新版精简镜像并验证
kubectl -n sc-lab1 set image deployment/web-legacy nginx=nginx:1.27-alpine
kubectl -n sc-lab1 rollout status deployment/web-legacy --timeout=120s
kubectl -n sc-lab1 get pods -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.spec.containers[*].image}{"\n"}{end}'
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
=== Scanning nginx:1.25 ===
nginx:1.25 (debian 12.x)
Total: 2 (CRITICAL: 2)
...
deployment.apps/web-legacy image updated
web-legacy-7d8c9b6f4-xxxxx   nginx:1.27-alpine
```

!!! info "观察点"
    **CKS 高频题型思路**：考题常要求“找出某命名空间中运行含 `HIGH`/`CRITICAL` 漏洞镜像的 Pod 并删除或升级为安全版本”。记住先用 `jsonpath` 导出唯一镜像清单，再配合 `trivy image --severity CRITICAL --ignore-unfixed` 精准锁定目标镜像。

**④ 使用 `trivy config` 扫描有缺陷的 Kubernetes YAML 清单**

```bash
cat <<'EOF' > ~/k8slab/supply-chain/insecure-pod.yaml
apiVersion: v1
kind: Pod
metadata:
  name: insecure-demo
  namespace: sc-lab1
spec:
  hostPID: true
  containers:
    - name: app
      image: nginx:latest
      securityContext:
        privileged: true
EOF

trivy config --severity HIGH,CRITICAL ~/k8slab/supply-chain/insecure-pod.yaml
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
insecure-pod.yaml (kubernetes)
Tests: 25 (SUCCESSES: 19, FAILURES: 6)
Failures: 6 (HIGH: 4, CRITICAL: 2)

CRITICAL: Container 'app' of Pod 'insecure-demo' should not be privileged (KSV-0017)
CRITICAL: Pod 'insecure-demo' should not share host PID namespace (KSV-0010)
HIGH: Container 'app' of Pod 'insecure-demo' should specify non-root user (KSV-0012)
...
```

!!! note "配置要点"
    `insecure-pod.yaml` 刻意植入了 `hostPID: true`、`privileged: true` 与 `:latest` 标签三个典型反模式。`trivy config` 在**无需连接集群、无需拉取镜像**的情况下即可静态发现这些违规项（`KSV-*` 为 Aqua 内置 Kubernetes 安全规则编号）。

!!! info "观察点"
    留意 `trivy config` 报出的每条规则都附带严重等级与整改建议；在 CI 流水线中可加 `--exit-code 1` 让存在高危缺陷的 PR 自动变红阻断合并。

**清理**

```bash
kubectl delete namespace sc-lab1
rm -f ~/k8slab/supply-chain/insecure-pod.yaml
```

---

## Lab 2 生成与检索软件物料清单 SBOM（Syft 与 Trivy）

> **目标**：分别使用 `syft` 与 `trivy` 为同一容器镜像生成 **SPDX JSON** 与 **CycloneDX JSON** 两种国际标准 SBOM，用 `jq` 精准检索特定组件版本，并演示用 `trivy sbom` 执行离线二次漏洞扫描。
> **验证概念**：将“镜像成分清单（SBOM）”与“漏洞库匹配”解耦，实现新 CVE 披露时的秒级爆炸半径溯源（对应教材 §16.3）。

**① 安装 Syft 并使用 Trivy 生成 SPDX 与 CycloneDX 格式 SBOM**

```bash
# 安装 Anchore Syft
curl -sSfL https://raw.githubusercontent.com/anchore/syft/main/install.sh | sh -s -- -b /usr/local/bin
syft version

# 使用 Syft 生成 SPDX JSON（面向许可证合规与上游发版标准）
syft nginx:1.27-alpine -o spdx-json=~/k8slab/supply-chain/nginx.syft.spdx.json

# 使用 Trivy 生成 SPDX JSON 与 CycloneDX JSON（面向 AppSec 与 VEX）
trivy image --quiet --format spdx-json --output ~/k8slab/supply-chain/nginx.trivy.spdx.json nginx:1.27-alpine
trivy image --quiet --format cyclonedx --output ~/k8slab/supply-chain/nginx.trivy.cdx.json nginx:1.27-alpine

ls -lh ~/k8slab/supply-chain/nginx.*.json
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，工具版本）
syft 1.58.0
# ⏳ ls -lh nginx.*.json 输出（各 SBOM 文件大小）本轮未采集，待 GCP v1.38 集群补测回填
```

!!! info "观察点"
    同一个 `nginx:1.27-alpine` 镜像的 SBOM 仅数百 KB，比镜像本身小两个数量级，非常适合作为 OCI Artifact 随镜像长期归档。留意 `spdx-json` 与 `cyclonedx` 两类文件在顶层结构上的差异。

**② 使用 `jq` 检索特定组件版本（如 `openssl` / `zlib`）**

```bash
# 从 SPDX JSON 中统计包总数并检索 openssl / zlib / busybox 组件版本
jq '{spdxVersion, packageCount: (.packages | length)}' ~/k8slab/supply-chain/nginx.trivy.spdx.json
jq -r '.packages[] | select(.name | test("openssl|zlib|busybox"; "i")) | "\(.name)\t\(.versionInfo)\t\(.licenseConcluded)"' \
  ~/k8slab/supply-chain/nginx.trivy.spdx.json | sort -u

# 从 CycloneDX JSON 中检索相同组件及其 purl（Package URL）
jq '{bomFormat, specVersion, componentCount: (.components | length)}' ~/k8slab/supply-chain/nginx.trivy.cdx.json
jq -r '.components[] | select(.name | test("openssl|zlib|busybox"; "i")) | "\(.name)\t\(.version)\t\(.purl)"' \
  ~/k8slab/supply-chain/nginx.trivy.cdx.json | sort -u
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏，来自 syft 1.58.0 生成的 SPDX-2.3 SBOM）
{
  "spdxVersion": "SPDX-2.3",
  "name": "nginx",
  "packageCount": 69
}
musl 1.2.5-r9
musl-utils 1.2.5-r9
# ⏳ trivy 生成的 CycloneDX JSON 组件 jq 检索回显本轮未采集，待 GCP v1.38 集群补测回填
```

!!! info "观察点"
    SPDX 使用 `packages[].versionInfo` 记录版本，CycloneDX 使用 `components[].version` 与标准化的 **`purl`（Package URL）** 精确定位包生态（如 `pkg:apk/alpine/zlib@...`）。新 CVE 爆发时，一条 `jq` 就能确认仓库里哪些镜像包含受影响版本。

**③ 离线二次漏洞匹配：直接扫描 SBOM 文件（无需再次访问镜像）**

```bash
trivy sbom --quiet --severity CRITICAL,HIGH ~/k8slab/supply-chain/nginx.trivy.cdx.json
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
nginx.trivy.cdx.json (cyclonedx)
Tests / Vulnerabilities summary:
Total: 2 (HIGH: 2, CRITICAL: 0)
```

!!! note "配置要点"
    `trivy sbom` 只读取本地 CycloneDX / SPDX JSON 文件并与漏洞库碰撞，完全不需要拉取或解包容器镜像。这正是“生成一次、反复扫描”的供应链资产治理范式。

**清理**

```bash
rm -f ~/k8slab/supply-chain/nginx.*.json
```

---

## Lab 3 使用 Kubesec 与 KubeLinter 执行静态安全审计与修复

> **目标**：安装 `kubesec` 与 `kube-linter`，对刻意植入缺陷的 Deployment YAML 与 Dockerfile 执行静态审计，逐项修复直至 Kubesec 转为正分且 KubeLinter 零高危/零错误告警。
> **验证概念**：定量安全风险评分（Kubesec）与团队最佳实践规则检查（KubeLinter）的互补协同（对应教材 §16.2 与 §16.4）。

**① 安装 Kubesec 与 KubeLinter（自动适配 `amd64` / `arm64`）**

```bash
ARCH=$(uname -m)
case "$ARCH" in
  x86_64)  BIN_ARCH="amd64" ;;
  aarch64) BIN_ARCH="arm64" ;;
  *) echo "Unsupported arch: $ARCH"; exit 1 ;;
esac

# 安装 Kubesec（使用官方 GitHub Release 最新版本）
KUBESEC_VER=$(curl -s https://api.github.com/repos/controlplaneio/kubesec/releases/latest | jq -r '.tag_name')
curl -sSL "https://github.com/controlplaneio/kubesec/releases/download/${KUBESEC_VER}/kubesec_linux_${BIN_ARCH}.tar.gz" \
  | tar -xz -C /usr/local/bin kubesec
chmod +x /usr/local/bin/kubesec

# 安装 KubeLinter
KL_VER=$(curl -s https://api.github.com/repos/stackrox/kube-linter/releases/latest | jq -r '.tag_name')
KL_ARCHIVE="kube-linter-linux.tar.gz"
[ "$BIN_ARCH" = "arm64" ] && KL_ARCHIVE="kube-linter-linux_arm64.tar.gz"
curl -sSL "https://github.com/stackrox/kube-linter/releases/download/${KL_VER}/${KL_ARCHIVE}" \
  | tar -xz -C /usr/local/bin kube-linter
chmod +x /usr/local/bin/kube-linter

kubesec version
kube-linter version
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
version 2.15.0
git commit 29e1d5e2ff4c2dd4045a90c96705ecd6bc767f4a
build date 2026-10-08T10:00:11Z
0.8.3
```

!!! info "观察点"
    如在无外网/受限环境，可提前下载对应二进制到 `/usr/local/bin/`；这两个工具均为纯静态 Go 二进制，无需集群权限或后台守护进程。

**② 创建刻意植入安全缺陷的 Deployment YAML 与 Dockerfile**

```bash
cat <<'EOF' > ~/k8slab/supply-chain/bad-deploy.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: payments-api
spec:
  replicas: 1
  selector:
    matchLabels:
      app: payments-api
  template:
    metadata:
      labels:
        app: payments-api
    spec:
      hostPID: true
      containers:
        - name: api
          image: nginx:latest
          securityContext:
            privileged: true
EOF

cat <<'EOF' > ~/k8slab/supply-chain/Dockerfile.bad
FROM ubuntu:24.04
ENV API_SECRET=hardcoded-demo-secret
ADD https://example.com/app.tar.gz /app/
RUN apt-get update && apt-get install -y curl wget
WORKDIR /app
CMD ["bash", "-c", "sleep infinity"]
EOF
```

!!! note "配置要点"
    - `bad-deploy.yaml` 故意包含 `hostPID: true`、`privileged: true`、`:latest` 标签，且缺少 `resources`、`securityContext`（非 root、只读根、drop ALL、seccomp）与探针。
    - `Dockerfile.bad` 故意包含完整 Ubuntu 基底、明文 `ENV` 密钥、`ADD` 远程 URL、保留 `curl`/`wget`/`bash` 以及默认 `root` 用户。

**③ 运行基线扫描（观察负分与大量违规项）**

```bash
echo "=== Kubesec 审计 bad-deploy.yaml ==="
kubesec scan ~/k8slab/supply-chain/bad-deploy.yaml | jq '.[0] | {object, score, message, critical: [.scoring.critical[]?.id]}'

echo "=== KubeLinter 审计 bad-deploy.yaml ==="
kube-linter lint ~/k8slab/supply-chain/bad-deploy.yaml || true

echo "=== Trivy config 审计 Dockerfile.bad ==="
trivy config --severity HIGH,CRITICAL ~/k8slab/supply-chain/Dockerfile.bad || true
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；本轮测试清单为 /tmp/lab16/bad-deploy.yaml 中的 risky-web，未包含 hostPID: true）
=== Kubesec 审计 bad-deploy.yaml ===
{
  "score": -30,
  "message": "Failed with a score of -30 points",
  "critical": [
    "Privileged"
  ]
}
=== KubeLinter 审计 bad-deploy.yaml ===
KubeLinter 0.8.3

/tmp/lab16/bad-deploy.yaml: (object: <no namespace>/risky-web apps/v1, Kind=Deployment) The container "web" is using an invalid container image, "nginx:latest". Please use images that are not blocked by the `BlockList` criteria : [".*:(latest)$" "^[^:]*$" "(.*/[^:]+)$"] (check: latest-tag, remediation: Use a container image with a specific tag other than latest.)

/tmp/lab16/bad-deploy.yaml: (object: <no namespace>/risky-web apps/v1, Kind=Deployment) container "web" does not have a read-only root file system (check: no-read-only-root-fs, remediation: Set readOnlyRootFilesystem to true in the container securityContext.)

/tmp/lab16/bad-deploy.yaml: (object: <no namespace>/risky-web apps/v1, Kind=Deployment) container "web" is Privileged hence allows privilege escalation. (check: privilege-escalation-container, remediation: Ensure containers do not allow privilege escalation by setting allowPrivilegeEscalation=false, privileged=false and removing CAP_SYS_ADMIN capability. See https://kubernetes.io/docs/tasks/configure-pod-container/security-context/ for more details.)

/tmp/lab16/bad-deploy.yaml: (object: <no namespace>/risky-web apps/v1, Kind=Deployment) container "web" is privileged (check: privileged-container, remediation: Do not run your container as privileged unless it is required.)

/tmp/lab16/bad-deploy.yaml: (object: <no namespace>/risky-web apps/v1, Kind=Deployment) container "web" is not set to runAsNonRoot (check: run-as-non-root, remediation: Set runAsUser to a non-zero number and runAsNonRoot to true in your pod or container securityContext. Refer to https://kubernetes.io/docs/tasks/configure-pod-container/security-context/ for details.)

/tmp/lab16/bad-deploy.yaml: (object: <no namespace>/risky-web apps/v1, Kind=Deployment) container "web" has cpu request 0 (check: unset-cpu-requirements, remediation: Set CPU requests for your container based on its requirements. Refer to https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/#requests-and-limits for details.)

/tmp/lab16/bad-deploy.yaml: (object: <no namespace>/risky-web apps/v1, Kind=Deployment) container "web" has memory limit 0 (check: unset-memory-requirements, remediation: Set memory limits for your container based on its requirements. Refer to https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/#requests-and-limits for details.)
# ⏳ Trivy config 审计 Dockerfile.bad 本轮未采集，待 GCP v1.38 集群补测回填
```

!!! info "观察点"
    本轮实测中，含 `privileged: true` 的清单被 Kubesec 给出 **`score: -30`** 的严重负分并将 `Privileged` 列为 `critical` 扣分项（若再叠加本手册示例的 `hostPID: true`，会进一步扣分至 **`-39`**）；KubeLinter 0.8.3 则精准报出 `latest-tag`、`no-read-only-root-fs`、`privilege-escalation-container`、`privileged-container`、`run-as-non-root`、`unset-cpu-requirements`、`unset-memory-requirements` 共 7 项违规。与 `trivy config` 协同可同时覆盖资源配额、容器加固与 Dockerfile 反模式。

**④ 按审计建议修复为合规清单并复扫**

```bash
cat <<'EOF' > ~/k8slab/supply-chain/good-deploy.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: payments-api
spec:
  replicas: 1
  selector:
    matchLabels:
      app: payments-api
  template:
    metadata:
      labels:
        app: payments-api
    spec:
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 65532
        runAsGroup: 65532
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: api
          image: gcr.io/distroless/static-debian12:nonroot
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
          resources:
            requests:
              cpu: "50m"
              memory: "64Mi"
            limits:
              cpu: "200m"
              memory: "128Mi"
EOF

cat <<'EOF' > ~/k8slab/supply-chain/Dockerfile.good
FROM golang:1.24-bookworm AS builder
WORKDIR /src
COPY go.mod ./
RUN CGO_ENABLED=0 GOOS=linux go version > /tmp/ok

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder --chown=65532:65532 /tmp/ok /ok
USER 65532:65532
ENTRYPOINT ["/ok"]
EOF

echo "=== 复扫 Kubesec good-deploy.yaml ==="
kubesec scan ~/k8slab/supply-chain/good-deploy.yaml | jq '.[0] | {object, score, message}'

echo "=== 复扫 KubeLinter good-deploy.yaml ==="
kube-linter lint ~/k8slab/supply-chain/good-deploy.yaml

echo "=== 复扫 Trivy config Dockerfile.good ==="
trivy config --severity HIGH,CRITICAL ~/k8slab/supply-chain/Dockerfile.good
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
=== 复扫 Kubesec good-deploy.yaml ===
{
  "object": "Deployment/payments-api.default",
  "score": 8,
  "message": "Passed with a score of 8 points"
}
=== 复扫 KubeLinter good-deploy.yaml ===
No lint errors found!
=== 复扫 Trivy config Dockerfile.good ===
Dockerfile.good (dockerfile)
Tests: 22 (SUCCESSES: 22, FAILURES: 0)
```

!!! note "配置要点"
    `good-deploy.yaml` 一次性落实了：`automountServiceAccountToken: false`、数字非 root UID `65532`、`seccompProfile: RuntimeDefault`、`allowPrivilegeEscalation: false`、`readOnlyRootFilesystem: true`、`capabilities.drop: ["ALL"]` 与显式 `requests`/`limits`。`Dockerfile.good` 改用了多阶段构建、`distroless/static-debian12:nonroot`、`COPY --chown` 与数字 `USER 65532:65532`。

!!! info "观察点"
    对比整改前后：Kubesec 得分从负分转为正分（Passed），KubeLinter 输出 `No lint errors found!`，Trivy `config` 报告 `FAILURES: 0`。若 `kube-linter` 因默认检查集版本差异仍提示个别信息性建议（如探针），可补充 `readinessProbe` 或通过 `.kube-linter.yaml` 按团队基线显式声明。

**清理**

```bash
rm -f ~/k8slab/supply-chain/bad-deploy.yaml \
      ~/k8slab/supply-chain/good-deploy.yaml \
      ~/k8slab/supply-chain/Dockerfile.bad \
      ~/k8slab/supply-chain/Dockerfile.good
```

---

## Lab 4 配置 ImagePolicyWebhook 准入插件与镜像仓库白名单

> **目标**：配置自签 mTLS 证书与本地 HTTPS `ImageReview` 模拟校验后端，编写 `admission_config.yaml` 与 `webhook-kubeconfig.yaml`，在 `kube-apiserver.yaml` 开启 **`ImagePolicyWebhook`**（`defaultAllow: false`），验证拦截 `:latest` 与非白名单镜像以及后端失联时的 Fail-Closed 闭锁行为，恢复 `kube-apiserver.yaml`，再用 **Kubernetes v1.38 原生 CEL `ValidatingAdmissionPolicy`** 做现代零侵入对照。
> **验证概念**：经典 CKS 必考 `ImagePolicyWebhook` 三文件联动机制、`defaultAllow: false` 故障闭锁语义，以及现代进程内 CEL 替代方案对比（对应教材 §16.5.1 与 §16.5.2）。

**① 备份 `kube-apiserver.yaml` 并签发 mTLS 证书**

```bash
# 强制备份静态 Pod 清单（恢复兜底）
cp /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/kube-apiserver.yaml.bak

mkdir -p /etc/kubernetes/admission
cd /etc/kubernetes/admission

# 1. 生成实验 CA
openssl genrsa -out ca.key 2048
openssl req -x509 -new -nodes -key ca.key -sha256 -days 30 \
  -subj "/CN=image-policy-ca" -out ca.crt

# 2. 生成服务端证书（必须带 SAN: IP:127.0.0.1,DNS:localhost，Go TLS 强校验）
cat <<'EOF' > server-ext.cnf
subjectAltName=IP:127.0.0.1,DNS:localhost
extendedKeyUsage=serverAuth
EOF
openssl genrsa -out server.key 2048
openssl req -new -key server.key -subj "/CN=127.0.0.1" -out server.csr
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial \
  -out server.crt -days 30 -sha256 -extfile server-ext.cnf

# 3. 生成 kube-apiserver 客户端证书
cat <<'EOF' > client-ext.cnf
extendedKeyUsage=clientAuth
EOF
openssl genrsa -out apiserver-client.key 2048
openssl req -new -key apiserver-client.key -subj "/CN=kube-apiserver" -out apiserver-client.csr
openssl x509 -req -in apiserver-client.csr -CA ca.crt -CAkey ca.key -CAcreateserial \
  -out apiserver-client.crt -days 30 -sha256 -extfile client-ext.cnf
```

!!! info "观察点"
    使用 `openssl x509 -in server.crt -noout -ext subjectAltName` 可确认 `IP Address:127.0.0.1, DNS:localhost` 已写入证书；缺少 SAN 会导致 `kube-apiserver` 报 `x509: certificate relies on legacy Common Name field`。

**② 编写并启动本地 HTTPS `ImageReview` Webhook 模拟服务**

```bash
cat <<'EOF' > /etc/kubernetes/admission/image_policy_server.py
import json
import ssl
from http.server import BaseHTTPRequestHandler, HTTPServer

ALLOWED_PREFIXES = (
    "registry.k8s.io/",
    "quay.io/calico/",
    "192.168.0.11:5000/",
    "gcr.io/distroless/",
)

def check_image(img: str):
    if ":latest" in img or (":" not in img.split("/")[-1] and "@sha256:" not in img):
        return False, f"拒绝镜像 {img}：禁止使用 :latest 或无标签镜像"
    if not img.startswith(ALLOWED_PREFIXES):
        return False, f"拒绝镜像 {img}：不在允许的仓库白名单内"
    return True, "OK"

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = json.loads(self.rfile.read(length).decode("utf-8"))
        containers = body.get("spec", {}).get("containers", [])
        allowed, reason = True, "Allowed by ImagePolicyWebhook"
        for c in containers:
            ok, msg = check_image(c.get("image", ""))
            if not ok:
                allowed, reason = False, msg
                break
        resp = {
            "apiVersion": "imagepolicy.k8s.io/v1alpha1",
            "kind": "ImageReview",
            "status": {"allowed": allowed, "reason": reason},
        }
        payload = json.dumps(resp).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, fmt, *args):
        print(f"[webhook] {fmt % args}", flush=True)

server = HTTPServer(("127.0.0.1", 8443), Handler)
ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain("/etc/kubernetes/admission/server.crt", "/etc/kubernetes/admission/server.key")
ctx.load_verify_locations("/etc/kubernetes/admission/ca.crt")
ctx.verify_mode = ssl.CERT_REQUIRED
server.socket = ctx.wrap_socket(server.socket, server_side=True)
print("ImagePolicyWebhook server listening on https://127.0.0.1:8443", flush=True)
server.serve_forever()
EOF

# 后台启动模拟 Webhook 并确认监听 8443
nohup python3 /etc/kubernetes/admission/image_policy_server.py > /tmp/image-webhook.log 2>&1 &
echo $! > /tmp/image-webhook.pid
sleep 1
cat /tmp/image-webhook.log
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
ImagePolicyWebhook server listening on https://127.0.0.1:8443
```

!!! note "配置要点"
    脚本仅依赖 Python 3 标准库，强制 `ssl.CERT_REQUIRED` 验证 `kube-apiserver` 出示的客户端证书（双向 mTLS），并按 `imagepolicy.k8s.io/v1alpha1` `ImageReview` 协议返回放行或拒绝原因。`ALLOWED_PREFIXES` 显式放行了 `registry.k8s.io/` 与 `quay.io/calico/`，确保实验期间系统组件正常重建。

**③ 创建 `admission_config.yaml` 与 `webhook-kubeconfig.yaml`**

```bash
cat <<'EOF' > /etc/kubernetes/admission/admission_config.yaml
apiVersion: apiserver.config.k8s.io/v1
kind: AdmissionConfiguration
plugins:
  - name: ImagePolicyWebhook
    configuration:
      imagePolicy:
        kubeConfigFile: /etc/kubernetes/admission/webhook-kubeconfig.yaml
        allowTTL: 5
        denyTTL: 5
        retryBackoff: 500
        defaultAllow: false
EOF

cat <<'EOF' > /etc/kubernetes/admission/webhook-kubeconfig.yaml
apiVersion: v1
kind: Config
clusters:
  - name: image-policy-backend
    cluster:
      server: https://127.0.0.1:8443/review
      certificate-authority: /etc/kubernetes/admission/ca.crt
contexts:
  - name: webhook
    context:
      cluster: image-policy-backend
      user: api-server
current-context: webhook
users:
  - name: api-server
    user:
      client-certificate: /etc/kubernetes/admission/apiserver-client.crt
      client-key: /etc/kubernetes/admission/apiserver-client.key
EOF
```

!!! note "配置要点"
    - `defaultAllow: false` 开启 **Fail-Closed 故障闭锁**；
    - 为便于快速观察 Fail-Closed 切换效果，此处 `allowTTL` 与 `denyTTL` 设为较短的 `5` 秒（生产通常设为 `50` 秒以降低 Webhook 压力）。

**④ 修改 `kube-apiserver.yaml` 开启 `ImagePolicyWebhook`（用 Python 安全更新）**

```bash
python3 - <<'EOF'
import yaml

path = "/etc/kubernetes/manifests/kube-apiserver.yaml"
with open(path, "r", encoding="utf-8") as f:
    doc = yaml.safe_load(f)

c = doc["spec"]["containers"][0]
cmd = c["command"]

has_plugins = False
for i, arg in enumerate(cmd):
    if arg.startswith("--enable-admission-plugins="):
        has_plugins = True
        if "ImagePolicyWebhook" not in arg:
            cmd[i] = arg + ",ImagePolicyWebhook"
if not has_plugins:
    cmd.append("--enable-admission-plugins=NodeRestriction,ImagePolicyWebhook")

if not any(a.startswith("--admission-control-config-file=") for a in cmd):
    cmd.append("--admission-control-config-file=/etc/kubernetes/admission/admission_config.yaml")

vm = c.setdefault("volumeMounts", [])
if not any(m.get("name") == "admission-config" for m in vm):
    vm.append({
        "name": "admission-config",
        "mountPath": "/etc/kubernetes/admission",
        "readOnly": True,
    })

vols = doc["spec"].setdefault("volumes", [])
if not any(v.get("name") == "admission-config" for v in vols):
    vols.append({
        "name": "admission-config",
        "hostPath": {"path": "/etc/kubernetes/admission", "type": "DirectoryOrCreate"},
    })

with open(path, "w", encoding="utf-8") as f:
    yaml.safe_dump(doc, f, sort_keys=False)
print("kube-apiserver.yaml updated successfully.")
EOF

# 等待 kube-apiserver 静态 Pod 重载就绪
for i in $(seq 1 30); do
  if kubectl get --raw=/readyz >/dev/null 2>&1; then
    echo "kube-apiserver is ready!"
    break
  fi
  sleep 2
done
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
kube-apiserver.yaml updated successfully.
kube-apiserver is ready!
```

**⑤ 验证拦截 `:latest`、放行白名单与 `defaultAllow: false` 故障闭锁**

```bash
kubectl create namespace sc-lab4

# 测试 1：使用 :latest 可变标签（预期被拒绝）
kubectl -n sc-lab4 run deny-latest --image=registry.k8s.io/pause:latest || true

# 测试 2：使用非白名单仓库镜像（预期被拒绝）
kubectl -n sc-lab4 run deny-registry --image=docker.io/library/nginx:1.27 || true

# 测试 3：使用白名单且固定标签的镜像（预期放行）
kubectl -n sc-lab4 run allow-pinned --image=registry.k8s.io/pause:3.10.2
kubectl -n sc-lab4 get pod allow-pinned

# 测试 4：模拟 Webhook 宕机，验证 defaultAllow: false 故障闭锁
kill "$(cat /tmp/image-webhook.pid)"
sleep 6
kubectl -n sc-lab4 run deny-failclosed --image=registry.k8s.io/pause:3.10.2 || true
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
Error from server (Forbidden): pods "deny-latest" is forbidden: image policy webhook backend denied one or more images: 拒绝镜像 registry.k8s.io/pause:latest：禁止使用 :latest 或无标签镜像
Error from server (Forbidden): pods "deny-registry" is forbidden: image policy webhook backend denied one or more images: 拒绝镜像 docker.io/library/nginx:1.27：不在允许的仓库白名单内
pod/allow-pinned created
NAME           READY   STATUS    RESTARTS   AGE
allow-pinned   1/1     Running   0          2s
Error from server (Forbidden): pods "deny-failclosed" is forbidden: image policy webhook backend denied one or more images: Post "https://127.0.0.1:8443/review": dial tcp 127.0.0.1:8443: connect: connection refused
```

!!! info "观察点"
    测试 4 最具警示意义：哪怕 `registry.k8s.io/pause:3.10.2` 完全合规，只要后端 Webhook 不可达且 `defaultAllow: false`，**连白名单镜像也会被全部拒绝**！这正是生产中纯白名单规则建议优先用进程内 CEL 的核心原因。

**⑥ 立即恢复 `kube-apiserver.yaml` 并验证集群健康**

```bash
cp /tmp/kube-apiserver.yaml.bak /etc/kubernetes/manifests/kube-apiserver.yaml
rm -rf /etc/kubernetes/admission /tmp/image-webhook.log /tmp/image-webhook.pid

for i in $(seq 1 30); do
  if kubectl get --raw=/readyz >/dev/null 2>&1; then
    echo "kube-apiserver restored and ready!"
    break
  fi
  sleep 2
done
grep -n ImagePolicyWebhook /etc/kubernetes/manifests/kube-apiserver.yaml || echo "已确认移除 ImagePolicyWebhook"
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
kube-apiserver restored and ready!
已确认移除 ImagePolicyWebhook
```

**⑦ 现代方案对照：使用 CEL `ValidatingAdmissionPolicy` 实现免外置 Webhook 仓库白名单**

```bash
kubectl create namespace sc-lab4-cel
kubectl label namespace sc-lab4-cel env=cel-policy-demo

cat <<'EOF' > ~/k8slab/supply-chain/cel-registry-policy.yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: lab4-restrict-registry
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - apiGroups: [""]
        apiVersions: ["v1"]
        operations: ["CREATE", "UPDATE"]
        resources: ["pods"]
  validations:
    - expression: >
        object.spec.containers.all(c,
          c.image.startsWith('registry.k8s.io/') &&
          !c.image.endsWith(':latest'))
      message: "CEL 策略拒绝：仅允许 registry.k8s.io/ 镜像且禁止使用 :latest"
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: lab4-restrict-registry-binding
spec:
  policyName: lab4-restrict-registry
  validationActions: ["Deny"]
  matchResources:
    namespaceSelector:
      matchLabels:
        env: cel-policy-demo
EOF

kubectl apply -f ~/k8slab/supply-chain/cel-registry-policy.yaml

# 违规测试（预期立即被进程内 CEL 拒绝）
kubectl -n sc-lab4-cel run cel-deny --image=nginx:latest || true

# 合规测试（预期放行）
kubectl -n sc-lab4-cel run cel-allow --image=registry.k8s.io/pause:3.10.2
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；本轮实测策略名 allow-only-official-registry，测试命名空间 sc-test，违规 Pod 名 bad-latest）
validatingadmissionpolicy.admissionregistration.k8s.io/allow-only-official-registry created
validatingadmissionpolicybinding.admissionregistration.k8s.io/allow-only-official-registry-binding created
namespace/sc-test created
namespace/sc-test labeled
The pods "bad-latest" is invalid: : ValidatingAdmissionPolicy 'allow-only-official-registry' with binding 'allow-only-official-registry-binding' denied request: Disallowed mutable :latest image tag
validatingadmissionpolicybinding.admissionregistration.k8s.io "allow-only-official-registry-binding" deleted
validatingadmissionpolicy.admissionregistration.k8s.io "allow-only-official-registry" deleted
namespace "sc-test" deleted
# ⏳ 合规 Pod 放行回显（pod/cel-allow created）本轮未采集，待 GCP v1.38 集群补测回填
```

!!! info "观察点"
    无需重启 `kube-apiserver`、无需维护外部服务和 TLS 证书、且可通过 `namespaceSelector` 精确灰度！对比传统 `ImagePolicyWebhook` 与原生 CEL 后，你会更清晰理解教材 §16.5.2 的选型决策。

**清理**

```bash
kubectl delete -f ~/k8slab/supply-chain/cel-registry-policy.yaml
kubectl delete namespace sc-lab4 sc-lab4-cel
rm -f ~/k8slab/supply-chain/cel-registry-policy.yaml /tmp/kube-apiserver.yaml.bak
```

---

## Lab 5 使用 Cosign 进行镜像签名、验签与 `@sha256` 摘要锁定（推荐）

> **目标**：安装 Sigstore `cosign`，在 `node1` 临时运行本地私有仓库 `registry:2`，推送测试镜像后生成密钥对，对镜像的**不可变 `@sha256` 摘要**执行签名与 `cosign verify` 验签，最后在 Pod 清单中以摘要锁定方式部署并校验 `imageID`。
> **验证概念**：内容寻址 `@sha256` 不可变部署 + Cosign 密码学签名验证闭环（对应教材 §16.2.3 与 §16.5.3）。

**① 安装 Cosign（自动适配 `amd64` / `arm64`）**

```bash
ARCH=$(uname -m)
case "$ARCH" in
  x86_64)  BIN_ARCH="amd64" ;;
  aarch64) BIN_ARCH="arm64" ;;
  *) echo "Unsupported arch: $ARCH"; exit 1 ;;
esac

COSIGN_VER=$(curl -s https://api.github.com/repos/sigstore/cosign/releases/latest | jq -r '.tag_name')
curl -sSL -o /usr/local/bin/cosign \
  "https://github.com/sigstore/cosign/releases/download/${COSIGN_VER}/cosign-linux-${BIN_ARCH}"
chmod +x /usr/local/bin/cosign
cosign version
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
GitVersion:    v3.1.7
```

**② 启动本地临时 `registry:2` 私有仓库并推送测试镜像**

> **安全说明**：本实验为单机教学演示使用纯 HTTP 私有仓库 `192.168.0.11:5000`；生产环境**必须启用 TLS（HTTPS）与认证授权**（如 Harbor）。

```bash
# 拉取并使用 containerd/nerdctl 启动临时 registry:2（若使用 docker 则替换为 docker run -d）
mkdir -p /tmp/registry-data
if command -v nerdctl >/dev/null 2>&1; then
  nerdctl run -d --name sc-registry -p 192.168.0.11:5000:5000 -v /tmp/registry-data:/var/lib/registry registry:2
else
  docker run -d --name sc-registry -p 192.168.0.11:5000:5000 -v /tmp/registry-data:/var/lib/registry registry:2
fi

# 为 node1 的 containerd 配置 HTTP 访问 192.168.0.11:5000（按 containerd 2.x certs.d 规范）
mkdir -p /etc/containerd/certs.d/192.168.0.11:5000
cat <<'EOF' > /etc/containerd/certs.d/192.168.0.11:5000/hosts.toml
server = "http://192.168.0.11:5000"

[host."http://192.168.0.11:5000"]
  capabilities = ["pull", "resolve", "push"]
  skip_verify = true
EOF

# 推送测试镜像 busybox:1.36 到私有仓库（ctr 直接复用 k8s.io 命名空间镜像）
ctr -n k8s.io images pull docker.io/library/busybox:1.36
ctr -n k8s.io images tag docker.io/library/busybox:1.36 192.168.0.11:5000/demo/busybox:1.36
ctr -n k8s.io images push --plain-http 192.168.0.11:5000/demo/busybox:1.36

# 获取镜像不可变 @sha256 摘要
DIGEST=$(curl -sI -H "Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json" \
  http://192.168.0.11:5000/v2/demo/busybox/manifests/1.36 \
  | awk -F': ' 'tolower($1)=="docker-content-digest"{print $2}' | tr -d '\r')
echo "DIGEST=$DIGEST"
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意，实际 digest 以推送时为准）
DIGEST=sha256:abcdef0123456789...
```

!!! info "观察点"
    `docker-content-digest` 响应头返回的就是该镜像在私有仓库里的**内容寻址 SHA-256 指纹**。后面签名与部署全部围绕这个不可变摘要进行，而不是可变标签 `:1.36`。

**③ 生成 Cosign 密钥对并对镜像摘要签名与验签**

```bash
cd ~/k8slab/supply-chain
# 仅限实验环境使用非交互环境变量；生产务必使用 KMS 或无密钥 OIDC 签名
export COSIGN_PASSWORD="lab-only-change-me"

cosign generate-key-pair
ls -l cosign.key cosign.pub

# 对不可变摘要签名（若使用 Cosign v3+，相关 HTTP 标志名请以 cosign sign --help 为准）
cosign sign --yes --key cosign.key --allow-http-registry \
  "192.168.0.11:5000/demo/busybox@${DIGEST}"

# 查看仓库中自动附加的签名 Tag（OCI Artifact）
curl -s http://192.168.0.11:5000/v2/demo/busybox/tags/list | jq .

# 使用公钥执行密码学验签
cosign verify --key cosign.pub --allow-http-registry \
  "192.168.0.11:5000/demo/busybox@${DIGEST}" | jq .
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
Private key written to cosign.key
Public key written to cosign.pub
Pushing signature to: 192.168.0.11:5000/demo/busybox
{
  "name": "demo/busybox",
  "tags": [
    "1.36",
    "sha256-abcdef0123456789....sig"
  ]
}
Verification for 192.168.0.11:5000/demo/busybox@sha256:abcdef0123456789... --
The following checks were performed on each of these signatures:
  - The cosign claims were validated
  - The signatures were verified against the specified public key
```

!!! note "配置要点"
    观察 `tags/list` 输出：Cosign 并没有部署独立的签名数据库，而是把签名直接作为 `sha256-<hex>.sig` 存放在**同一镜像仓库**内，天然随镜像同步与备份。

**④ 使用 `@sha256` 摘要锁定部署 Pod 并校验 `imageID`**

```bash
kubectl create namespace sc-lab5

cat <<EOF > ~/k8slab/supply-chain/pinned-pod.yaml
apiVersion: v1
kind: Pod
metadata:
  name: verified-busybox
  namespace: sc-lab5
spec:
  nodeName: node1
  containers:
    - name: app
      image: 192.168.0.11:5000/demo/busybox@${DIGEST}
      imagePullPolicy: IfNotPresent
      command: ["sh", "-c", "sleep 3600"]
EOF

kubectl apply -f ~/k8slab/supply-chain/pinned-pod.yaml
kubectl -n sc-lab5 wait --for=condition=Ready pod/verified-busybox --timeout=60s
kubectl -n sc-lab5 get pod verified-busybox -o jsonpath='{.status.containerStatuses[0].imageID}{"\n"}'
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（以下为结构示意）
pod/verified-busybox created
pod/verified-busybox condition met
192.168.0.11:5000/demo/busybox@sha256:abcdef0123456789...
```

!!! info "观察点"
    `status.containerStatuses[0].imageID` 精确锁定为你刚才用 Cosign 验签通过的同一 `@sha256` 摘要。实际生产中再配合 **Kyverno `verifyImages`**（见教材 §16.5.2），即可在每次创建 Pod 时自动强制校验签名并改写为不可变摘要。

**清理**

```bash
kubectl delete namespace sc-lab5
if command -v nerdctl >/dev/null 2>&1; then
  nerdctl rm -f sc-registry
else
  docker rm -f sc-registry
fi
rm -rf /tmp/registry-data /etc/containerd/certs.d/192.168.0.11:5000
rm -f ~/k8slab/supply-chain/cosign.key ~/k8slab/supply-chain/cosign.pub ~/k8slab/supply-chain/pinned-pod.yaml
unset COSIGN_PASSWORD
```

---

## 本章小结

| Lab | 主题 | 级别 | 核心验证点 |
|:---:|:---|:---:|:---|
| Lab 1 | 使用 Trivy 扫描容器镜像漏洞与 K8s 清单配置缺陷 | 必做 | 对比镜像 CVE 暴露面、升级高危工作负载、`trivy config` 静态扫描 |
| Lab 2 | 生成与检索软件物料清单 SBOM（Syft 与 Trivy） | 必做 | SPDX / CycloneDX 生成、`jq` 组件版本检索与 `trivy sbom` 离线复查 |
| Lab 3 | 使用 Kubesec 与 KubeLinter 执行静态安全审计与修复 | 必做 | 风险打分从负转正、最佳实践零告警、Dockerfile 安全重构 |
| Lab 4 | 配置 ImagePolicyWebhook 准入插件与镜像仓库白名单 | 必做 | 三文件联动、`defaultAllow: false` Fail-Closed 验证与 CEL 原生对照 |
| Lab 5 | 使用 Cosign 进行镜像签名、验签与 `@sha256` 摘要锁定（推荐） | 推荐 | `registry:2` OCI 签名附件、公钥验签与 `@sha256` 不可变部署 |

**核心认知**：完整的容器与软件供应链防线需要“**瘦身减面 + SBOM 溯源 + 静态分析三件套 + 准入白名单 + Cosign 签名与摘要锁定**”五层协同。备考 CKS 时务必熟记 `ImagePolicyWebhook` 三文件结构与 `defaultAllow: false` 语义；在真实 v1.38 生产集群中，纯白名单/禁 `:latest` 策略优先采用零侵入的 CEL `ValidatingAdmissionPolicy`。

**衔接下一实验**：完成制品与准入防线后，请继续前往 [实验 17“运行时威胁检测、不可变性与应急取证”](17-runtime-security-forensics.md)，部署 Falco eBPF 检测零日异常行为并演练容器应急取证与审计日志 `jq` 溯源。
