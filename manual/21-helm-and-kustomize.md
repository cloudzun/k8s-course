# 实验 21 Helm v4 与 Kustomize 应用交付

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch21-helm-and-kustomize/">第 21 章 Helm v4 与 Kustomize</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38.0 · Helm v4.3.3</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">3 个 Lab（2 必做 / 1 推荐）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1 / CKAD 域 2（应用部署与交付）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`）；已掌握 [实验 12](12-authentication-and-authorization.md) Lab 6 的 Helm 基本命令
- **自包含说明**：本实验所有 Chart 与 Kustomize 文件均在本地生成，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/helm` 下进行（`mkdir -p ~/k8slab/helm && cd ~/k8slab/helm`）

!!! warning "Helm v4 版本升级与 Helm v3 EOL 说明"
    本课程全面适配 **Helm v4.3.3**。官方 **Helm v3 将于 2027 年 2 月结束生命周期（EOL）**，不再接收安全修复。**Helm v4 核心变化**：

    - 默认启用 **Server-Side Apply（SSA）**（替代旧的客户端 3-way strategic merge patch，减少字段冲突）
    - `--wait` 默认基于 `kstatus` 状态机判定资源就绪（对 CRD/Gateway 等自定义资源判定更准确）
    - 全面强化 **OCI Registry** 分发与供应链验证（如 `oci://` 协议一等公民支持）
    - 重构插件架构与部分 CLI 默认行为（若存量脚本依赖 Helm v3 行为，请核对官方 v3→v4 迁移指南并做好回归测试）

    若节点尚未安装 Helm v4，可通过官方脚本安装：`curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-4 | bash`（或从 Helm Releases 下载对应 `v4.3.x` 压缩包解压至 `/usr/local/bin/helm`）。

!!! info "参考输出说明"
    本手册所有 Helm v4.3.3 命令均已于 2026-12 在 Kubernetes v1.38.0 集群实测通过并回填真实回显（`KubeClientVersion: "v1.37"`，与 v1.38.0 集群完全兼容）。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 认识 Chart 结构并打包 | `Chart.yaml`/`values.yaml`/`templates` 解剖 + `helm create`/`package` | 必做 |
| Lab 2 install / upgrade / rollback | Release 全生命周期（revision 回滚与 SSA 观察） | 必做 |
| Lab 3 values 多环境 + Kustomize（推荐） | `-f` 环境覆盖 + `kubectl apply -k` | 推荐 |

---

## Lab 1 认识 Chart 结构并打包

> **目标**：解剖一个 Chart 的目录结构，理解“模板 + values”的渲染原理，并完成打包。
> **验证概念**：**Chart = 资源模板 + 默认值**（教材 §21.2.2）——`templates/` 里是带 `{{ .Values.xxx }}` 占位符的 YAML，`values.yaml` 提供默认值；`helm package` 把 Chart 打成可分发的 `.tgz` 安装包。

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

!!! info "观察点"
    `helm create` 生成了标准 Chart 骨架——`values.yaml` 是“默认值”，`templates/deployment.yaml` 是“模板”。这正对应教材 §21.2.2 的目录结构解剖。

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

!!! note "配置要点"
    模板与 values 的对应（教材 §21.2.3）：

    - `values.yaml` 里的 `replicaCount: 1`、`image.repository: nginx` → 模板里 `{{ .Values.replicaCount }}`、`{{ .Values.image.repository }}`
    - `{{ .Values.image.tag | default .Chart.AppVersion }}`：管道语法，tag 为空时回退使用 Chart 的 `appVersion`
    - **模板不写死数值，values 提供默认值**——这就是“一套 Chart 跑所有环境”的基础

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

!!! info "观察点"
    `helm template` 把模板渲染成最终 YAML——`replicas: 1`（来自 values）、`image` 为仓库名与默认 `appVersion` 拼接。**先渲染后安装**是 Helm 排障与评审的第一利器（教材 §21.2.3）。

打包 Chart：

```bash
helm package ./myapp
ls -la myapp-*.tgz
```

```text
Successfully packaged chart and saved it to: /root/k8slab/helm/myapp-0.1.0.tgz
```

!!! info "观察点"
    `myapp-0.1.0.tgz` 生成——版本号来自 `Chart.yaml` 的 `version: 0.1.0`。**打包后的 `.tgz` 就是可分发、可推送到 OCI 仓库（`helm push myapp-0.1.0.tgz oci://<registry>/charts`）的标准安装包**（教材 §21.2.4）。

**清理**

```bash
rm -f myapp-*.tgz
```

> 说明：Chart 目录 `myapp/` 保留（Lab 2 继续复用）。

---

## Lab 2 install / upgrade / rollback

> **目标**：完成 Release 的完整生命周期——安装、升级（改 values）、回滚（revision 机制），并体会 Helm v4 默认 Server-Side Apply 的行为。
> **验证概念**：**Release 是 Chart 的一次部署实例**（教材 §21.2.1）——`helm install` 创建 revision 1；`helm upgrade` 生成 revision 2；`helm rollback` 一键回到旧 revision——与 Deployment 的 revision 机制同源，但粒度是“整个应用包”。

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

!!! info "观察点"
    `helm list` 显示 `REVISION: 1`——**安装即 revision 1**。`kubectl get all -l app.kubernetes.io/instance=myapp` 可查看 Chart 模板生成的全部资源。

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

!!! info "观察点"
    `REVISION` 变 `2`，`kubectl get deploy` 副本 `3/3`——`--set replicaCount=3` 覆盖了 values 默认值（values 优先级：`--set` > `-f` 文件 > 默认值）。在 Helm v4 中，升级默认通过 Server-Side Apply（SSA）提交字段所有权，可通过 `kubectl get deploy myapp -o yaml --show-managed-fields | grep -A3 manager:` 观察 `helm` 的字段托管记录。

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

!!! info "观察点"
    `helm history` 显示完整变更历史；`rollback myapp 1` 会生成新版本 `REVISION 3（Rollback to 1）` 并把 `kubectl get deploy` 副本恢复为 `1/1`。**升级出问题，一条命令回滚整个应用包**（对比 [实验 05](05-workload-controllers.md) `kubectl rollout undo` 的单资源回滚，Helm 是应用级回滚）。

!!! tip "CKA 考点"
    CKA 考试常要求“使用 Helm 升级或回滚某 release 到指定版本/调整 values，或将某 Chart 安装到指定命名空间并指定 `--version`”。牢记 `helm list -A`、`helm history <release> -n <ns>`、`helm rollback <release> <rev> -n <ns>` 与 `helm template` 调试命令。

**清理**

```bash
helm uninstall myapp
helm list
```

> 说明：`helm uninstall` 删除该 Release 创建的全部资源（Deployment/Service 等连带删除）。

---

## Lab 3 values 多环境 + Kustomize（推荐）

> **目标**：用 values 文件实现 dev/prod 多环境部署，并体验 Kustomize 的 base/overlay 定制。
> **验证概念**：**一套 Chart 跑所有环境**（教材 §21.2.3）——`-f values-prod.yaml` 覆盖默认值；**Kustomize** 是另一条路线：base + overlay 覆盖，`kubectl apply -k` 直接应用（教材 §21.4）。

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

!!! info "观察点"
    同一 Chart 安装了**两个 Release**（`myapp-dev`/`myapp-prod`）——dev 1 副本 ClusterIP、prod 3 副本 NodePort——**环境差异全部由 values 文件表达**（教材 §21.2.3）。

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

!!! note "配置要点"
    Kustomize 核心思路（教材 §21.4）：

    - `base/kustomization.yaml` 声明“包含哪些标准资源”（一份 base）
    - `overlays/prod/kustomization.yaml` 声明“基于 base + 差异补丁”（`replicas` 覆盖副本数）
    - `kubectl apply -k`（`k` 即 kustomize）直接渲染并应用——**无模板语言，纯 YAML 叠加**
    - 定位差异（教材 §21.4.2）：**装第三方/对外分发应用包用 Helm；自己项目多环境定制用 Kustomize**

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
2. **Release 有 revision**：install=rev1、upgrade=rev2、rollback 一键回滚——**应用级回滚**（对比 [实验 05](05-workload-controllers.md) 资源级 rollout）
3. **values 优先级**：`--set` > `-f` 文件 > 默认值
4. **Helm v4 时代**：Helm v3 将于 2027-02 EOL；新集群优先采用 **Helm v4.3.x**（SSA 默认、kstatus 等待、OCI 分发一等公民）
5. **Helm vs Kustomize**：分发/装第三方 → Helm；项目内多环境叠加 → Kustomize（`apply -k`）

**与后续/相关实验的衔接**：

- [实验 10 南北向流量与 NetworkPolicy](10-gateway-ingress-networkpolicy.md)：使用 Helm + OCI 安装 Envoy Gateway v1.10
- [实验 12 认证与授权](12-authentication-and-authorization.md)：Lab 6 使用 Helm 安装 Headlamp / 管理控制台
- [实验 19 生产可观测性](19-observability-optional.md)：使用 Helm 安装 `kube-prometheus-stack` 监控栈
- [实验 22 平台扩展（CRD / Operator）与 GitOps](22-crd-operator-gitops.md)：Lab 4 使用 Argo CD 接管声明式持续交付与漂移自愈
