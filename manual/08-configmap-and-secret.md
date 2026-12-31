# 实验 08 配置管理：ConfigMap 与 Secret

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch08-configuration-management/">第 8 章 配置管理（ConfigMap / Secret / ESO）</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38 · ConfigMap / Secret / Downward API</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">9 个 Lab（6 必做 / 2 推荐 / 1 可选）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKAD 域 4（25%） / CKS 域 1·4（Secret 安全）</span></div>
</div>

## 实验准备

- **前置条件**：已完成 [实验 03](03-cluster-installation.md) 部署的 3 节点集群（`node1=master`，`node2/node3=worker`，均 `Ready`），当前 `kubectl` 上下文为 `kubernetes-admin@kubernetes`（在 master 上操作）
- **自包含说明**：本手册所有 YAML 文件已内嵌在对应 Lab 中，按 `nano xxx.yaml` 创建即可，无需克隆外部仓库
- **工作目录**：本章实验在 `~/k8slab/config` 下进行（`mkdir -p ~/k8slab/config && cd ~/k8slab/config`）

!!! info "参考输出说明"
    各 Lab 中的终端输出为参考示例（基于本手册约定的 `192.168.0.x` 环境），实际 Pod 名哈希、`AGE`、`uid` 等会因环境不同而不同，请重点关注输出**结构**而非具体数值。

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

!!! note "配置要点"
    `--from-file=./mysqld.cnf` 会把整个文件原样收进 ConfigMap，键名自动取**文件名** `mysqld.cnf`。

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

!!! info "观察点"
    `DATA = 1`；`describe` 的 `Data` 区与 `-o yaml` 的 `|` 块标量均原样保留了文件原文。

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

!!! note "配置要点"

    - `volumes[].configMap.name: mysql-cnf` 指定数据来源 ConfigMap
    - `volumeMounts.mountPath: /etc/mysql/mysql.conf.d`：ConfigMap 中每个键以文件形式出现在该目录下
    - `MYSQL_ROOT_PASSWORD` 暂用明文，Lab 4 会改由 Secret 注入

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

!!! info "观察点"
    容器内 `/etc/mysql/mysql.conf.d/mysqld.cnf` 内容与 ConfigMap 完全一致。注意 `kubectl exec` 命令后的容器指令用 `--` 分隔（v1.36–v1.38 规范写法）。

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

!!! info "观察点"
    `describe` 与 `-o yaml` 中 `password` 均**明文显示**——ConfigMap 不加密，敏感信息请用 Secret（Lab 4）。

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

!!! note "配置要点"
    挂载后 `/tmp/volume` 下会自动生成两个文件：`/tmp/volume/user` 和 `/tmp/volume/password`。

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

!!! info "观察点"
    **文件名 = ConfigMap 键名，文件内容 = 键值**。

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

!!! note "配置要点"

    - `env[].name` 可自定义环境变量名（不必与 ConfigMap 键名相同）
    - `valueFrom.configMapKeyRef` 按 `name` + `key` 精确引用单个键

应用并验证环境变量：

```bash
kubectl apply -f test-conf-2.pod.yaml
kubectl exec -it test-conf-2 -- /bin/sh -c "env | grep -E '^(USER|PASSWORD)='"
```

```text
USER=bob
PASSWORD=123456
```

!!! info "观察点"
    ConfigMap 的键值成功注入为容器环境变量，但不会在文件系统生成对应文件。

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

!!! warning "生产避坑"
    `base64 -d` 一秒就能还原明文。**严禁把 Secret 当作加密保险箱**——生产环境必须配合最小权限 RBAC、etcd 静态加密（KMS v2）或外部密钥管理（External Secrets Operator / CSI Secrets Store Driver）。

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

!!! note "配置要点"
    `MYSQL_ROOT_PASSWORD` 从明文字面量改为 `valueFrom.secretKeyRef`，密码不再出现在 Deployment YAML 明文中。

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

!!! info "观察点"
    K8s 注入/挂载时会自动解码 base64，容器内读到明文 `password`。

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

!!! info "观察点"
    `cat /tmp/volume/mysqld.cnf` 看到的是**明文配置文件**（与 Lab 1 完全一致）——Secret 卷挂载时 K8s 已自动还原 base64。对比链：`-o yaml` 看到 base64 编码 → `base64 -d` 手动还原 → 挂载后容器内自动明文。

**补充：Secret 的常见专用类型**

- **`kubernetes.io/tls`（TLS 证书）**：固定含 `tls.crt` 与 `tls.key` 两个键，供 **Gateway API `listeners[].tls.certificateRefs`** 使用（见 [实验 10](10-gateway-ingress-networkpolicy.md) Lab 1；传统 Ingress 的 `spec.tls.secretName` 对照见实验 10 Lab 4）：

```bash
kubectl create secret tls my-tls --cert=tls.crt --key=tls.key
```

- **`kubernetes.io/dockerconfigjson`（私有镜像仓库凭据）**：供 Pod `spec.imagePullSecrets` 引用（详见 Lab 8）。
- **`kubernetes.io/service-account-token`（SA 令牌）**：v1.24+ 不再为 SA 自动创建持久 Secret，改用 `kubectl create token` 动态签发（见 [实验 12](12-authentication-and-authorization.md) Lab 6 的 dashboard 登录演练）。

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

!!! info "观察点"
    `via-volume` 自动更新为 `prod`，而 `via-env` 仍为 `dev`——若使用 `env` 注入配置，更新后必须重启/滚动 Pod。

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

!!! info "观察点"
    需要热更新的配置务必挂载整个目录，避免使用 `subPath`；确定不会变更的大型静态配置设为 `immutable: true` 可提升大规模集群 kubelet 性能。

**清理**

```bash
kubectl delete pod subpath-demo
kubectl delete configmap app-cfg fixed-cfg
```

---

## Lab 8 imagePullSecrets 私有仓库（可选·进阶）

> **目标**：部署一个本地私有镜像仓库，用 `imagePullSecrets` 让 kubelet 拉取私有镜像。
> **验证概念**：私有仓库凭据使用 `kubernetes.io/dockerconfigjson` 类型 Secret，Pod 通过 `imagePullSecrets` 引用；缺少凭据会触发 `ImagePullBackOff`（见 [实验 20](20-troubleshooting.md)）。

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

!!! note "配置要点"
    `imagePullSecrets` 是命名空间隔离的——每个需要拉取私有镜像的命名空间都要创建自己的 `regcred`（或绑定到 `ServiceAccount` 上自动注入）。

!!! info "观察点"
    未推送镜像或无凭据时会看到 `ErrImagePull`/`ImagePullBackOff`，这正是 [实验 20](20-troubleshooting.md) Lab 2 排查私有仓库问题的典型场景。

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

!!! note "配置要点"

    - `env[].valueFrom.fieldRef`：单字段 → 环境变量（适合 Pod 名/节点名/命名空间）
    - `volumes[].downwardAPI`：集合字段 → 文件（如 `labels`/`annotations`；[实验 07](07-autoscaling-and-resources.md) Lab 2 的 `podinfo` 正是用了这种写法）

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

!!! info "观察点"
    容器无需任何 RBAC 权限即可读取自身元数据；`labels`/`annotations` 在卷挂载下还会随更新自动同步。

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

- `kubernetes.io/tls` Secret → [实验 10](10-gateway-ingress-networkpolicy.md) Lab 1 Gateway API（Envoy Gateway）TLS 终止与 Lab 4 Traefik Ingress TLS
- Secret 访问控制与 SA Token → [实验 12](12-authentication-and-authorization.md) 认证与授权（RBAC）
- `ConfigMap`/`Secret` 缺失与 `imagePullSecrets` 报错排查 → [实验 20](20-troubleshooting.md) 故障排查
- 配置变更监控与采集 → [实验 19](19-observability-optional.md) 可观测性
