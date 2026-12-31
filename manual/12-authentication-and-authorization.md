# 实验 12 认证、授权与 Headlamp 可视化

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch12-authentication-and-authorization/">第 12 章 认证、授权（RBAC）与 ServiceAccount 最小权限</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38.0 · Helm v4.3.3 · Headlamp</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKA · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">8 个 Lab（6 必做 / 2 推荐）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKA 域 1 / CKAD 域 4 / CKS 域 1–2（认证、RBAC 与 SA 最小权限）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（node1=master，node2/node3=worker，均 Ready），当前 kubectl 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）；Lab 8 会用到 `jq`（若未安装可执行 `sudo apt-get update && sudo apt-get install -y jq`）
- **自包含说明**：本手册所有 yaml 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **操作位置**：证书相关操作在 master 的 `/etc/kubernetes/pki/` 目录，kubectl 配置操作在 `~/.kube/` 目录

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例（基于本手册约定的 192.168.0.x 环境），实际 Pod IP、节点分布、AGE 等会因环境不同而不同，关注输出**结构**而非具体数值。Lab 6（Headlamp + Helm v4.3.3）与 Lab 8 步骤 ②（`default` SA 关闭 `automountServiceAccountToken: false` 后新建 Pod 不再挂载 `/var/run/secrets/kubernetes.io/serviceaccount`）已于 2026-12 在 GCP 3 节点 Kubernetes v1.38.0 集群实测通过并脱敏回填真实回显；Lab 8 其余未实测子步骤（①、③–⑤ 及步骤 ② 的 `pod-baseline`/jsonpath 对比项）仍保留 `⏳ 待 GCP v1.38 集群实测回填`。原实验 09 中的准入/容器安全与集群加固部分已分别拆分至 [实验 13](13-admission-and-container-security.md) 与 [实验 14](14-cluster-security-hardening.md)。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 查看 Kubernetes 证书目录 | 信任根与组件证书体系 | 必做 |
| Lab 2 生成用户证书及配置文件 | 认证：X.509 用户身份 | 必做 |
| Lab 3 创建 ServiceAccount | 认证：机器身份与动态 Token | 必做 |
| Lab 4 给用户授权 | 授权：RBAC 三要素 | 必做 |
| Lab 5 给 ServiceAccount 授权 | 授权：命名空间级 RoleBinding | 必做 |
| Lab 6 综合演练：安装 Web UI（Headlamp）并用 SA/Token 登录 | Helm v4 + SA + RBAC + Token 全链路 | 必做 |
| Lab 7 kubectl auth can-i 权限验证（推荐） | 权限自检命令 | 推荐 |
| Lab 8 ServiceAccount 最小化与 RBAC 过度权限审计收紧（推荐） | CKS 域 2：关闭默认 Token 挂载、排查与收紧高危绑定 | 推荐 |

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

!!! info "观察点（ls 分类看三组）"
    - **CA 对**：`ca.crt`（证书）+ `ca.key`（私钥）——信任根，其余证书都由它签发（注意 `ca.key` 必须严格保密）
    - **apiserver 相关**：`apiserver.crt/key`、`apiserver-kubelet-client.crt/key`、`apiserver-etcd-client.crt/key`——apiserver 对外服务、访问 kubelet、访问 etcd 各自一对
    - **其他**：`front-proxy-*`（聚合 API 代理）、`sa.key/sa.pub`（SA token 签名）、`etcd/` 子目录（etcd 集群证书）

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

!!! info "观察点（base64 转码的意义）"
    `cat ca.crt` 看到的是 PEM 格式（`-----BEGIN CERTIFICATE-----`），`base64 -w0` 转成**单行 base64 字符串**——**kubeconfig 里存的证书就是这个格式**（下一步对比 admin.conf 验证）。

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

!!! info "观察点"
    etcd 有**自己独立的 CA**（`ca.crt/ca.key`）+ 三类证书：`server`（etcd 对外服务）、`peer`（etcd 节点间通信）、`healthcheck-client`（健康检查）——etcd 集群内部自成一套 PKI。

此处存放的是etcd和其他各个组件进行通讯用的证书

查看admin.conf 认证文件架构

```bash
cat /etc/kubernetes/admin.conf
```

!!! info "观察点（admin.conf = 集群管理员 kubeconfig）"
    - `certificate-authority-data`——**就是刚才 base64 转码的 ca.crt**（对比验证：同一串字符），客户端用它校验 apiserver 身份
    - `client-certificate-data / client-key-data`——管理员自己的证书（由 ca 签发的 `kubernetes-admin`），客户端用它向 apiserver 证明身份
    - 这就是 kubeconfig 的“双向信任”：**CA 校验服务器 + 客户端证书证明自己**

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

!!! note "配置要点（openssl 三步签发用户证书）"
    - `openssl genrsa`——生成用户私钥 `train.key`（2048 位）
    - `openssl req -subj "/CN=train/O=cloudzun"`——生成证书签名请求：**`CN`（Common Name）= 用户名**，`O`（Organization）= 用户组（apiserver 认证时 CN 即用户名、O 即组名，后面 RBAC 按它匹配）
    - `openssl x509 -req`——**用集群 CA（ca.crt/ca.key）签发**证书：`-CAcreateserial` 生成序列号文件、`-days 500` 有效期。这一步相当于“管理员盖章”，签完 train 就拥有了被集群信任的证书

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

!!! info "观察点"
    生成三个文件 `train.key`（私钥）、`train.csr`（请求）、`train.crt`（**签发后的证书**）；`Signature ok` + `subject=CN = train, O = cloudzun`——CA 签名成功，用户身份是 `train`（组 cloudzun）。

备份

```bash
cp config config.bak
```

> 说明：先备份原始 kubeconfig（后续命令会往里追加），实验结束用 `cp config.bak config` 还原。

使用命令行创建配置文件

```bash
kubectl config set-credentials train --client-certificate=train.crt  --client-key=train.key
```

!!! note "配置要点（kubeconfig 写入 user 段）"
    - `set-credentials train`——在 kubeconfig 里新增一个名为 `train` 的 **user 条目**
    - `--client-certificate=train.crt --client-key=train.key`——把刚才签发的证书/私钥**填进这个 user**（kubectl 会读取文件内容，base64 后写入 `client-certificate-data` 字段）

查看config文件

```bash
nano config
```

确认train的证书和密钥都被填充进来

设置上下文

```bash
kubectl config set-context train@kubernetes --cluster=kubernetes --user=train
```

!!! note "配置要点（kubeconfig 写入 context 段）"
    `set-context train@kubernetes --cluster=kubernetes --user=train`——把 **user（train）+ cluster（kubernetes）组合成上下文** `train@kubernetes`。命名习惯 `用户@集群`，与 `kubernetes-admin@kubernetes` 一致。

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

!!! info "观察点（认证成功 + 授权失败，教学核心）"
    - `Switched to context "train@kubernetes"`——上下文切换成功
    - `kubectl get pods` → **`Forbidden`**：报错点名 `User "train" cannot list resource "pods"`——**注意报错里能认出 User "train"**，说明**认证通过了**（服务器识别了你的身份），只是**没有任何授权**（RBAC 权限），被拒绝
    - `kubectl explain pods` → 正常返回——因为 explain 只读**本地 schema 缓存**（不需要集群授权），与 get 形成对照
    - 结论：**认证（你是谁）与授权（你能干啥）是两件事**——Lab 4 给 train 授权后就通了

如果遇到报错，可能需要复制.crt和.key文件到 /root/.kube/

!!! tip "补充：官方推荐的证书签发方式（CSR API）"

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

## Lab 3 创建 ServiceAccount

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

!!! warning "生产避坑（v1.38 适配）"
    v1.24+ 中 ServiceAccount 不再自动创建 secret（`{.secrets[0].name}` 为空），需用 `kubectl create token` 动态签发（旧版方式见本 Lab 末尾说明）：

```bash
TOKEN=$(kubectl -n lab create token lab-sa)
```

!!! note "配置要点"
    `kubectl create token lab-sa` 动态签发一个 **JWT Bearer Token**（默认 1 小时有效）；存进变量 `TOKEN` 供下一步写入 kubeconfig。**旧版**（v1.23 及以前）通过 SA 自动绑定的 secret 取 token：`TOKENNAME=kubectl -n lab get serviceaccount/lab-sa -o jsonpath='{.secrets[0].name}'` 然后 `TOKEN=kubectl -n lab get secret $TOKENNAME -o jsonpath='{.data.token}' | base64 --decode`。两者效果相同（都拿到 SA 的 bearer token），v1.38 用 `create token` 方式。

更新认证文件，增加 sa 的 token

```bash
kubectl config set-credentials lab-sa --token=$TOKEN
```

!!! note "配置要点"
    与 Lab 2 的 `set-credentials` 用法相同，只是认证凭据从“证书文件”换成“**token 字符串**”（`--token=$TOKEN`）——kubeconfig 的 user 段两种凭据都支持。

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

!!! info "观察点"
    现在有 **3 个上下文**：`kubernetes-admin`（管理员，当前带 `*`）、`train`（Lab 2 用户证书）、`lab-sa`（Lab 3 SA token）——kubeconfig 可以同时管理多种身份，用 `use-context` 切换。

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

!!! info "观察点（SA 身份已生效）"
    - 报错里的用户名是 **`system:serviceaccount:lab:lab-sa`**——SA 的标准用户名格式（`system:serviceaccount:<ns>:<name>`），证明 token 认证通过、身份是 lab 命名空间的 lab-sa
    - 同样 `Forbidden`——SA 也还没有任何权限（Lab 5 才给 lab-sa 授权）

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

!!! info "观察点（clusterroles 列表，已精简）"
    - **内置用户角色**（最常用）：`cluster-admin`（集群全权）、`admin`（命名空间全权）、`edit`（可读写）、`view`（只读）——教学/日常授权优先用这些
    - **`system:*` 系统角色**：给 kubelet、各 controller、coredns 等系统组件用的，**不要手动绑定给用户**
    - 非 `system:` 前缀的 `calico-*`、`ingress-nginx`（历史集群实录；v1.38 新集群主线为 `envoy-gateway-*`，详见 [实验 10](10-gateway-ingress-networkpolicy.md)）等是组件安装时自带的自定义角色

查看 role 的定义

```bash
kubectl get -o yaml clusterrole view
```

```bash
kubectl get -o yaml clusterrole edit
```

!!! info "观察点（内置角色内部结构）"
    `kubectl get -o yaml clusterrole view` 能看到角色的 `rules` 段——`apiGroups`（API 组）+ `resources`（资源）+ `verbs`（操作，如 get/list/watch）组成的**权限矩阵**。内置角色就是一组 rules 的集合，下面我们自己写一个同样结构的。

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

!!! note "配置要点（rules 的字段含义）"
    - `apiGroups`：API 组——核心资源（Pod/Service）用 `""`，`apps` 组（Deployment/StatefulSet）用 `["apps"]`，不确定时 `kubectl explain pod.apiVersion` 或 `kubectl api-resources` 查（实验 03 学过）
    - `resources`：资源名**复数**（pods、deployments、services）；`verbs` 常用 `get/list/watch/create/update/patch/delete`
    - `kind: Role` + `namespace` = **命名空间内生效**；`kind: ClusterRole`（无 namespace）= 全集群生效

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

!!! note "配置要点（ClusterRoleBinding）"
    - `--clusterrole=cluster-admin`——绑定内置**集群最高权限**角色
    - `--user=train`——授权对象是用户 train（注意不是 `--serviceaccount`，那是给 SA 用的，Lab 5 对比）
    - 与刚才的 RoleBinding 对比：**ClusterRoleBinding 无命名空间概念**（全集群生效），RoleBinding 限命名空间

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

!!! info "观察点（授权生效的瞬间）"
    同一个 train，Lab 2 里 `get pods` 报 `Forbidden`，现在 **`get pods -A` 成功列出所有命名空间的 Pod**——cluster-admin 绑定生效。**授权是即时生效的**，不需要重启任何组件。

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

!!! info "观察点（binding 的 yaml 结构）"
    `roleRef`（引用哪个角色：cluster-admin）+ `subjects`（授权给谁：`kind: User, name: train`）——**RBAC 三要素在 yaml 里一目了然**：用 Binding 把 Role 和 Subject 关联起来。`kind: User` 对应 Lab 2 的证书用户；SA 授权时这里是 `kind: ServiceAccount`（Lab 5 对比）。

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

## Lab 5 给 ServiceAccount 授权

> **目标**：用 RoleBinding 给 lab 命名空间的 SA（lab-sa）授予**命名空间内**的只读权限，验证“跨命名空间失败、本命名空间成功”。
> **验证概念**：**RoleBinding 是命名空间级的绑定**——它把 `view`（ClusterRole）绑给 lab-sa，但只在 **lab 命名空间**生效：lab-sa 能看 lab 里的资源，看其他命名空间仍然 Forbidden（对比 Lab 4 的 ClusterRoleBinding 全集群生效）。

通过创建角色绑定给 lab-sa 授予 lab 命名空间的查看权限

```bash
kubectl create rolebinding lab-sa --clusterrole=view --serviceaccount=lab:lab-sa -n lab
```

!!! note "配置要点（与 Lab 4 的对比是关键）"
    - `--serviceaccount=lab:lab-sa`——授权对象是 **SA**（格式 `命名空间:SA名`），对比 Lab 4 的 `--user=train`（User）
    - `--clusterrole=view` + `-n lab`——绑定内置只读角色，**限定在 lab 命名空间**（RoleBinding 必须带 `-n`）
    - 为什么用 ClusterRole 却只在一个命名空间生效？——**RoleBinding 引用 ClusterRole 时，权限范围被限制在 RoleBinding 自己的命名空间**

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

!!! info "观察点"
    `get pod -A`（跨命名空间）**依然 Forbidden**——RoleBinding 只在 lab 命名空间生效，SA 没有集群范围的权限（`at the cluster scope`）。这正好说明 RoleBinding 与 ClusterRoleBinding 的差别。

失败依旧

在自己地盘里看看

```bash
kubectl get pod -n lab
```

```text
root@node1:~/.kube# kubectl get pod -n lab
No resources found in lab namespace.
```

!!! info "观察点"
    `get pod -n lab`（自己的命名空间）**成功**——`No resources found` 说明请求被允许了（只是 lab 里还没有 Pod）。**同一身份：跨命名空间被拒、本命名空间放行**，RoleBinding 的作用范围一目了然。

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

!!! info "观察点（与 Lab 4 的 yaml 逐字段对比）"
    - `subjects.kind: ServiceAccount`——授权对象是 **SA**（Lab 4 是 `User`）
    - `metadata.namespace: lab` + `roleRef.kind: ClusterRole`——**RoleBinding（命名空间级）引用 ClusterRole（集群级角色）**，生效范围 = 命名空间
    - 对照记忆：**Binding 的类型决定生效范围**（RoleBinding=命名空间，ClusterRoleBinding=全集群），**Role 的类型决定权限内容**

**清理**

```bash
kubectl delete ns lab
cp config.bak config
```

> 说明：删除 lab 命名空间（连带 lab-sa、rolebinding 一并清除）；**用 Lab 2 的备份还原 kubeconfig**——删掉 train/lab-sa 上下文和 token，恢复初始管理员状态。注意：train 的 cluster-admin 绑定还在集群里，如不需要一并删除：`kubectl delete clusterrolebinding train@cluster-admin`。

## Lab 6 综合演练：安装 Web UI（Headlamp）并用 SA/Token 登录

> **目标**：把本章学过的知识串成完整链路——使用 **Helm v4** 安装 Kubernetes SIG UI 官方推荐的集群 Web 界面 **Headlamp**（替代已归档的 `kubernetes-dashboard`），创建 SA、用 ClusterRoleBinding 赋权、签发 Token，**用 Token 登录图形化管理界面**。
> **验证概念**：这是 Lab 3（SA + `create token`）+ Lab 4（`ClusterRoleBinding` 授权）的**综合应用**：Web UI 登录的本质就是“**认证（Token 证明你是谁）+ 授权（RBAC 决定你能干啥）**”——浏览器输入 Token 的一瞬间，走的正是本章前 4 个 Lab 的机制。

!!! warning "版本演进：Headlamp 替代已归档的 Kubernetes Dashboard（2026-01）"
    社区 `kubernetes/dashboard` 仓库已于 **2026 年 1 月 21 日正式归档**，原 Helm 仓库 `https://kubernetes.github.io/dashboard/` 返回 **404**，不再维护。Kubernetes 官方文档与 SIG UI 现已全面推荐继任项目 **Headlamp**（`https://kubernetes-sigs.github.io/headlamp/`，支持集群内 Helm 部署或桌面端直连 kubeconfig，天然遵循标准 RBAC 与 ServiceAccount Token 认证）。本实验已于 2026-12 在 Kubernetes v1.38.0 + **Helm v4.3.3** 集群实测通过。

安装 Helm v4（官方脚本，安装最新稳定版；**Helm v3 将于 2027 年 2 月 EOL**，详见 [实验 21](21-helm-and-kustomize.md)）：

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

!!! info "观察点"
    `helm version` 输出 `v4.3.3`——Helm v4 就绪。`helm upgrade --install` 是幂等安装（有则升级、无则安装），`--wait` 在 Helm v4 中默认基于 `kstatus` 状态机等待 Pod 就绪。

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

!!! note "配置要点（SA + RBAC 两步，与 Lab 3/4 完全一致）"
    - Headlamp 默认**不自动创建高权限 ClusterRoleBinding**——这比老旧教程随手绑 `cluster-admin` 安全得多。
    - 绑定 `view` 角色后，登录界面可查看各命名空间的 Pod/Deployment/Service，但无法读取 Secret 或删除资源；若需演示管理员写操作，可将 `--clusterrole=view` 改为 `--clusterrole=cluster-admin`。

查看该 SA 并签发短期动态 Token（v1.24+ 不再自动创建长期 Token Secret，`Tokens: <none>` 为正常现象）：

```bash
kubectl -n headlamp describe sa headlamp-viewer
kubectl -n headlamp create token headlamp-viewer --duration=1h
```

```text
eyJhbGciOiJSUzI1NiIs...（完整 RS256 JWT，长度约 950 字符，有效期 1 小时）
```

!!! info "观察点（登录与回顾）"
    - 浏览器打开 `http://<任一节点IP>:<NodePort>/`（或执行 `kubectl -n headlamp port-forward svc/my-headlamp 8080:80` 后访问 `http://localhost:8080`），粘贴以 `eyJ` 开头的 JWT Token 即可登录 Headlamp。
    - **回顾本章**：这个 Token 之所以能登录并受限于只读权限，正是 Lab 3（SA + `create token` 认证）+ Lab 4（`ClusterRoleBinding` 授权）机制在背后工作。

**清理**

> Headlamp 可保留用于后续章节可视化查看集群；如确需卸载：

```bash
kubectl delete clusterrolebinding headlamp-viewer
helm uninstall my-headlamp -n headlamp
kubectl delete ns headlamp
```

> 说明：`helm uninstall` 卸载 Headlamp 的 Deployment 与 Service，同时删除 `ClusterRoleBinding` 和 `headlamp` 命名空间（连带清理 SA）。

## Lab 7 kubectl auth can-i 权限验证（推荐）

> **目标**：用 `kubectl auth can-i` 验证权限（不给权限前/后对比），掌握排障工具。
> **验证概念**：教材 §12.4.2——`auth can-i` 直接查询“某身份能否做某操作”，**不用真试**——给权限前后各验证一次，形成闭环。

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

!!! info "观察点（auth can-i，教材 §12.4.2）"
    授权前 `get pods` 返回 `no`，授权 view 后返回 `yes`；而 `delete pods` 仍是 `no`（view 只读）——**权限验证不用真试**（不会真的去 get/delete），模拟用户身份查询（`--as`）。排障“为什么 Forbidden”时的标准工具。

**清理**

```bash
kubectl delete clusterrolebinding train-view
```

---

## Lab 8 ServiceAccount 最小化与 RBAC 过度权限审计收紧（推荐）

> **目标**：在独立命名空间 `sec-audit` 中完成 CKS 域 2 两大核心加固演练：① 为 `default` ServiceAccount 关闭 `automountServiceAccountToken: false`，验证新建 Pod 内不再挂载 `/var/run/secrets/kubernetes.io/serviceaccount`（且旧 Pod 需重建才生效）；② 排查并收紧一个误绑 `cluster-admin` 与通配符 `*` `Role` 的高危 ServiceAccount。
> **验证概念**：教材 §12.2.5、§12.4.3——默认 Token 暴露面收敛、RBAC 逆向审计（`jq` + `kubectl auth can-i --list`）、“并集授权”与 `roleRef` 不可变约束下的安全收紧流程。

**① 基线验证：使用 `default` SA 的 Pod 默认自动挂载 Token**

```bash
kubectl create namespace sec-audit
kubectl run pod-baseline -n sec-audit --image=busybox:1.36 --command -- sleep 3600
kubectl wait --for=condition=Ready pod/pod-baseline -n sec-audit --timeout=60s

# 查看 default SA 默认配置与 Pod 内自动挂载的凭据目录
kubectl get sa default -n sec-audit -o yaml
kubectl exec -n sec-audit pod-baseline -- ls -la /var/run/secrets/kubernetes.io/serviceaccount
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
total 0
drwxrwxrwt    3 root     root           140 Dec 31 01:50 .
drwxr-xr-x    3 root     root            60 Dec 31 01:50 ..
drwxr-xr-x    2 root     root           100 Dec 31 01:50 ..2026_12_31_01_50_00.123456789
lrwxrwxrwx    1 root     root            12 Dec 31 01:50 ca.crt -> ..data/ca.crt
lrwxrwxrwx    1 root     root             9 Dec 31 01:50 namespace -> ..data/namespace
lrwxrwxrwx    1 root     root             5 Dec 31 01:50 token -> ..data/token
```

!!! info "观察点"
    未显式配置 `automountServiceAccountToken: false` 时，即使普通业务 Pod 根本不需要调用 `kube-apiserver`，kubelet 仍会自动挂载 `ca.crt`、`namespace` 与 Bearer JWT `token`。一旦容器被攻陷，攻击者可直接读取该 Token 尝试访问 API Server。

**② 为 `default` SA 关闭自动挂载并对比新旧 Pod**

```bash
# 关闭 sec-audit 命名空间 default SA 的自动挂载（生产建议对所有业务命名空间执行同样基线）
kubectl patch serviceaccount default -n sec-audit -p '{"automountServiceAccountToken": false}'
kubectl get sa default -n sec-audit -o jsonpath='{.metadata.name}: automountServiceAccountToken={.automountServiceAccountToken}{"\n"}'

# 启动新 Pod pod-hardened 并对比验证
kubectl run pod-hardened -n sec-audit --image=busybox:1.36 --command -- sleep 3600
kubectl wait --for=condition=Ready pod/pod-hardened -n sec-audit --timeout=60s

# 新 Pod 中挂载目录应已彻底消失；旧 Pod（pod-baseline）需重建后才会消失
kubectl exec -n sec-audit pod-hardened -- ls /var/run/secrets/kubernetes.io/serviceaccount || echo "TOKEN_NOT_MOUNTED"
kubectl exec -n sec-audit pod-baseline -- ls /var/run/secrets/kubernetes.io/serviceaccount | head -3
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；本轮实测新建 Pod 名为 no-token-pod）
serviceaccount/default patched
pod/no-token-pod created
pod/no-token-pod condition met
ls: /var/run/secrets/kubernetes.io/serviceaccount: No such file or directory
command terminated with exit code 1
NO_TOKEN_MOUNTED_OK
# ⏳ 以下对比子项（jsonpath 回显及旧 pod-baseline 仍含 ca.crt/namespace/token）本轮未采集，待 GCP v1.38 集群补测回填
```

!!! note "配置要点"

    - 若某个业务 Pod 确实需要访问 Kubernetes API，切勿改回 `default` SA——应单独创建专用 SA，并在需要时于 Pod 级显式设置 `automountServiceAccountToken: true` 或使用 `projected` 短期卷（教材 §12.2.5）。
    - **关键细节**：`patch sa` **只影响新建 Pod**；现存运行中的 `pod-baseline` 依然保有原挂载卷，必须滚动重建后才彻底消除 Token 暴露。

**③ 模拟误配的高危 ServiceAccount（`cluster-admin` + 通配符 `*` Role）**

```bash
# 创建专用工作负载 SA，模拟“开发图省事误绑超高权限”的常见安全事故
kubectl create serviceaccount app-worker -n sec-audit

# 事故 1：误通过 ClusterRoleBinding 绑定内置超级角色 cluster-admin
kubectl create clusterrolebinding app-bad-admin \
  --clusterrole=cluster-admin \
  --serviceaccount=sec-audit:app-worker

# 事故 2：误在命名空间内创建含通配符 "*" 的高危 Role 并绑定
cat > wildcard-role.yaml <<'EOF'
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: app-wildcard-role
  namespace: sec-audit
rules:
- apiGroups: ["*"]
  resources: ["*"]
  verbs: ["*"]
EOF
kubectl apply -f wildcard-role.yaml
kubectl create rolebinding app-wildcard-binding \
  --role=app-wildcard-role \
  --serviceaccount=sec-audit:app-worker \
  -n sec-audit
```

**④ 逆向审计：排查高危绑定与确认过度权限**

```bash
# 1. 扫描所有指向 cluster-admin 的 ClusterRoleBinding，定位异常 SA 主体
kubectl get clusterrolebindings -o json | jq -r '
  .items[] | select(.roleRef.name=="cluster-admin")
  | "\(.metadata.name)\t->\t\(.subjects // [] | map("\(.kind):\(.namespace // "-"):\(.name)") | join(","))"' \
  | grep -E "app-bad-admin|sec-audit"

# 2. 扫描 sec-audit 命名空间下含通配符 "*" 的 Role
kubectl get roles -n sec-audit -o json | jq -r '
  .items[] | select(.rules[]? | ((.apiGroups // []) + (.resources // []) + (.verbs // [])) | index("*"))
  | "\(.metadata.namespace)/\(.metadata.name)"'

# 3. 核验 app-worker 的实际高危权限
kubectl auth can-i --list -n sec-audit --as=system:serviceaccount:sec-audit:app-worker | head -n 10
kubectl auth can-i delete secrets -n kube-system --as=system:serviceaccount:sec-audit:app-worker
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
app-bad-admin	->	ServiceAccount:sec-audit:app-worker
sec-audit/app-wildcard-role
Resources                                       Non-Resource URLs   Resource Names   Verbs
*.*                                             []                  []               [*]
                                                [*]                 []               [*]
yes
```

!!! info "观察点"
    `app-worker` 明明只是一个只需读取本命名空间 Pod 列表的普通工作负载，审计却查出它同时持有集群级 `cluster-admin` 和命名空间级 `*/*/*` 通配符权限——**甚至可以删除 `kube-system` 里的核心 Secret**！

**⑤ 权限收紧：新建最小权限 Role/RoleBinding 并移除高危绑定**

```bash
# 1. 按最小权限新建只读 pods 的 Role 与 RoleBinding（仅保留 get / list）
kubectl create role app-pod-reader -n sec-audit --verb=get,list --resource=pods
kubectl create rolebinding app-pod-reader-binding -n sec-audit \
  --role=app-pod-reader \
  --serviceaccount=sec-audit:app-worker

# 2. 【关键】删除原有高危绑定与通配符 Role（RBAC 为并集生效，不删则收紧无效！）
kubectl delete clusterrolebinding app-bad-admin
kubectl delete rolebinding app-wildcard-binding -n sec-audit
kubectl delete role app-wildcard-role -n sec-audit

# 3. 逐项复验权限已精确收敛
kubectl auth can-i get pods -n sec-audit --as=system:serviceaccount:sec-audit:app-worker
kubectl auth can-i delete pods -n sec-audit --as=system:serviceaccount:sec-audit:app-worker
kubectl auth can-i list secrets -n sec-audit --as=system:serviceaccount:sec-audit:app-worker
kubectl auth can-i get pods -n default --as=system:serviceaccount:sec-audit:app-worker
kubectl auth can-i --list -n sec-audit --as=system:serviceaccount:sec-audit:app-worker
```

```text
# ⏳ 待 GCP v1.38 集群实测回填
role.rbac.authorization.k8s.io/app-pod-reader created
rolebinding.rbac.authorization.k8s.io/app-pod-reader-binding created
clusterrolebinding.rbac.authorization.k8s.io/app-bad-admin deleted
rolebinding.rbac.authorization.k8s.io/app-wildcard-binding deleted
role.rbac.authorization.k8s.io/app-wildcard-role deleted
yes
no
no
no
Resources                                       Non-Resource URLs   Resource Names   Verbs
selfsubjectreviews.authentication.k8s.io        []                  []               [create]
selfsubjectaccessreviews.authorization.k8s.io   []                  []               [create]
pods                                            []                  []               [get list]
```

!!! info "观察点"
    权限收紧后，`app-worker` 在 `sec-audit` 命名空间内仅保留 `pods` 的 `get`/`list`（`yes`），`delete pods`、`list secrets` 与跨命名空间 `get pods -n default` 全部变为 **`no`**。这就是典型的 CKS 最小权限闭环（`--list` 中出现的 `selfsubject*reviews` 是所有认证身份默认自带的自检权限，属正常现象）。

**清理**

```bash
kubectl delete clusterrolebinding app-bad-admin --ignore-not-found
kubectl delete namespace sec-audit
rm -f wildcard-role.yaml
```

---

## 本章小结

本章通过 8 个实验（Lab 1–8），完整打通了 Kubernetes 安全模型的前两道门：**身份认证（你是谁）→ 权限授权（你能干啥）→ Headlamp Token 登录闭环、权限自检与 SA/RBAC 最小化加固**。

| 实验 | 验证的知识点 | 关键概念 | 级别 |
|:---|:---|:---|:---:|
| Lab 1 查看 Kubernetes 证书目录 | master 证书体系：CA 根、组件证书、etcd PKI、admin.conf | X.509、`ca.crt`/`ca.key`、双向认证 | 必做 |
| Lab 2 生成用户证书及配置文件 | openssl 用 CA 签发用户证书；kubeconfig 三段式；认证≠授权 | CSR、`CN`/`O`、`set-credentials`、Forbidden | 必做 |
| Lab 3 创建 ServiceAccount | SA 是机器身份；token 认证；用户名格式 | ServiceAccount、`create token`、Bearer Token | 必做 |
| Lab 4 给用户授权 | ClusterRoleBinding 全集群授权；自定义 Role rules | RBAC 三要素、`cluster-admin`、`apiGroups`/`resources`/`verbs` | 必做 |
| Lab 5 给 ServiceAccount 授权 | RoleBinding 命名空间级授权；跨命名空间失败 | RoleBinding vs ClusterRoleBinding、`view` | 必做 |
| Lab 6 综合演练：安装 Web UI（Headlamp）并用 SA/Token 登录 | Helm v4 部署 Headlamp + SA + RBAC + Token 全链路落地 | `helm`、Headlamp、SA、`clusterrolebinding`、JWT | 必做 |
| Lab 7 kubectl auth can-i 权限验证（推荐） | 授权前后权限验证（不用真试） | `kubectl auth can-i`、`--as` | 推荐 |
| Lab 8 ServiceAccount 最小化与 RBAC 过度权限审计收紧（推荐） | 关闭默认 Token 挂载、逆向审计与收紧高危绑定 | `automountServiceAccountToken`、`jq` 审计、最小权限 | 推荐 |

**核心认知**：

1. **认证与授权是两件事**：认证回答“你是谁”（证书 CN / SA token），授权回答“你能干啥”（RBAC）——Lab 2/3 里“能登录但 Forbidden”就是两者分离的最好证明
2. **RBAC 三要素记牢**：`Subject`（User/SA/Group）+ `Role/ClusterRole`（权限）+ `Binding`（关联）——**Binding 决定生效范围**（RoleBinding=命名空间、ClusterRoleBinding=全集群），**Role 决定权限内容**
3. **两种身份**：User（给人，证书认证）vs ServiceAccount（给程序，token 认证）；v1.24+ 用 `kubectl create token` 动态签发短期 JWT
4. **Headlamp 是安全链路的活教材**：浏览器粘贴 Token 登录的背后，正是 Lab 1–5 的全部机制在运转
5. **排障先自检、治理抓收紧**：碰到 `Forbidden` 先执行 `kubectl auth can-i --as=...`（Lab 7）；存量集群禁用 `default` SA 自动挂载并定期审计收紧 `cluster-admin` 与通配符 `*` 绑定（Lab 8）

**与后续章节的衔接**：

- 准入控制与容器加固 → [实验 13 准入控制（PSA / CEL）与容器安全](13-admission-and-container-security.md)
- 证书续期、静态加密与审计日志 → [实验 14 集群安全加固、静态加密与审计日志](14-cluster-security-hardening.md)
- SA + RBAC 生产权限管理、多团队命名空间隔离 → 配合 [实验 07](07-autoscaling-and-resources.md) ResourceQuota 与 [实验 03](03-cluster-installation.md) 集群基线
