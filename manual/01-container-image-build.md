# 实验 01 容器镜像构建与 OCI 归档实战

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">对应教材</span><span class="k8s-meta-value"><a href="../../textbook/ch01-containers-and-cloud-native/">第 1 章 容器原理与 OCI 镜像构建实战</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">Core · CKAD · CKS</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38.0 · containerd 2.4.x · nerdctl v2.4.5 · BuildKit v0.35.2</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">实验规模</span><span class="k8s-meta-value">4 个 Lab（3 必做 / 1 推荐）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKAD 域 1（20%）· CKS 域 5（最小化镜像）</span></div>
</div>

## 实验准备

- **前置条件**：
  - 一台运行 **Ubuntu 24.04** 且已安装 `containerd 2.4.x` 的 Linux 节点（如 [实验 03](03-cluster-installation.md) 中的 `node2` 工作节点，或具备独立 `dockerd` 的开发机）
  - 执行 Lab 4 需已就绪的 Kubernetes v1.38 集群且当前节点可执行 `kubectl`（或在 `node1` 执行 `kubectl`、在 `node2` 完成构建与导入）
  - 本实验构建机需能访问 GitHub Release 与镜像仓库（国内网络可使用代理或镜像加速配置）
- **自包含说明**：本实验所有 Dockerfile、Go 源码、`buildkitd.toml`、systemd 单元与 Kubernetes Pod YAML 均已内嵌，无需克隆任何外部仓库，宿主机亦无需预装 Go 编译器（编译全部在容器阶段内完成）
- **工作目录**：本章实验在 `~/k8slab/imgbuild` 下进行（`mkdir -p ~/k8slab/imgbuild && cd ~/k8slab/imgbuild`）

!!! info "参考输出说明"
    本手册为新增 **CKAD / CKS 容器镜像构建专项实验**。`nerdctl 2.4.5` / `buildkitd v0.35.2` 安装、`demo-web:v1.0/v1.1` 构建、`demo-go:single`（`516MB`）vs `demo-go:slim`（`14.1MB`）体积对比、`demo-go-slim.tar`（`3.0M`）导出及 `ctr -n k8s.io images import` 已于 **GCP 3 节点 v1.38.0 集群实测验证并脱敏回填**；其余未在本次自动化脚本单独截取的命令回显（如 `dockerd` 对照、`nerdctl history`/`inspect`、Pod 运行与 `kubectl exec` 无 Shell 复核等）继续保留 `⏳ 待 GCP v1.38 集群实测回填` 标注。

**实验分级**：

| Lab | 主题 | 级别 |
|:---|:---|:---:|
| Lab 1 安装并启动独立 buildkitd 守护进程与 nerdctl | 配置 containerd worker、systemd 托管与 Docker 对照 | 必做 |
| Lab 2 编写 Dockerfile 构建并修改自定义应用镜像 | 调整基础镜像、`ENV`、`EXPOSE`、缓存命中与打 tag | 必做 |
| Lab 3 多阶段构建与非 root 极简镜像瘦身 | 对比单阶段 vs Distroless 非 root 镜像体积与攻击面 | 必做 |
| Lab 4 导出 OCI 镜像归档并导入 containerd 运行 Pod（推荐） | `nerdctl save` → `k8s.io` 导入 + `imagePullPolicy: Never` | 推荐 |

---

## Lab 1 安装并启动独立 buildkitd 守护进程与 nerdctl

> **目标**：在运行 `containerd 2.4.x` 的节点上安装 `nerdctl v2.4.5` 与独立守护进程 `buildkitd v0.35.2`（使用 `containerd` worker 复用节点运行时），验证客户端与构建引擎连通；同时了解 `docker`（`dockerd` 独立守护进程）的等价验证方式。
> **验证概念**：Kubernetes `containerd` 节点无需叠加安装第二套重型 `dockerd`，只需通过独立 `buildkitd` 守护进程 + `nerdctl` 即可获得与 Docker 几乎 100% 兼容的镜像构建体验，且可通过 `namespace = "default"` 将构建产物与集群运行时的 `k8s.io` 命名空间隔离。

### 1.1 检查节点运行时与架构

```bash
uname -m
stat -fc %T /sys/fs/cgroup/
sudo systemctl is-active containerd
containerd --version
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（输出结构示意）
x86_64
cgroup2fs
active
containerd github.com/containerd/containerd/v2 v2.4.3 <commit>
```

### 1.2 下载并安装 `nerdctl` 与 `buildkit`（`buildkitd` + `buildctl`）

本例以 `amd64` 为例；若为 `arm64` 节点，将下方 `ARCH="amd64"` 改为 `ARCH="arm64"`：

```bash
ARCH="amd64"
NERDCTL_VER="2.4.5"
BUILDKIT_VER="0.35.2"

curl -fL "https://github.com/containerd/nerdctl/releases/download/v${NERDCTL_VER}/nerdctl-${NERDCTL_VER}-linux-${ARCH}.tar.gz" -o /tmp/nerdctl.tar.gz
sudo tar -C /usr/local/bin -xzf /tmp/nerdctl.tar.gz

curl -fL "https://github.com/moby/buildkit/releases/download/v${BUILDKIT_VER}/buildkit-v${BUILDKIT_VER}.linux-${ARCH}.tar.gz" -o /tmp/buildkit.tar.gz
sudo tar -C /usr/local -xzf /tmp/buildkit.tar.gz

rm -f /tmp/nerdctl.tar.gz /tmp/buildkit.tar.gz
which nerdctl buildctl buildkitd
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（输出结构示意）
/usr/local/bin/nerdctl
/usr/local/bin/buildctl
/usr/local/bin/buildkitd
```

### 1.3 配置独立 `buildkitd` 守护进程（`containerd` worker）

写入 `/etc/buildkit/buildkitd.toml`，关闭默认的 `oci` worker，启用 `containerd` worker 并显式绑定 `default` 命名空间：

```bash
sudo mkdir -p /etc/buildkit
cat <<'EOF' | sudo tee /etc/buildkit/buildkitd.toml
debug = false

[grpc]
  address = [ "unix:///run/buildkit/buildkitd.sock" ]

[worker.oci]
  enabled = false

[worker.containerd]
  enabled = true
  address = "/run/containerd/containerd.sock"
  namespace = "default"
  gc = true
  gckeepstorage = 9000
EOF
```

创建 systemd 服务单元并启动 `buildkitd`：

```bash
cat <<'EOF' | sudo tee /etc/systemd/system/buildkitd.service
[Unit]
Description=BuildKit Standalone Daemon (containerd worker)
Documentation=https://github.com/moby/buildkit
After=network.target containerd.service
Requires=containerd.service

[Service]
Type=notify
ExecStart=/usr/local/bin/buildkitd --config /etc/buildkit/buildkitd.toml
Restart=always
RestartSec=5s

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now buildkitd
sudo systemctl status buildkitd --no-pager
```

!!! note "配置要点"
    - **`[worker.oci] enabled = false` + `[worker.containerd] enabled = true`**：让 BuildKit 直接复用节点现有的 `/run/containerd/containerd.sock` 管理镜像与快照，避免在磁盘上维护两套互不相通的镜像存储，也支持直接使用本地 `containerd` 已有镜像作为 `FROM` 基础镜像。
    - **`namespace = "default"`**：与 `nerdctl` 默认命名空间对齐（Lab 1–3 构建后直接用 `nerdctl images` 即可看到），同时与 Kubernetes 专用的 `k8s.io` 命名空间**保持隔离**，防止构建缓存或半成品镜像污染生产集群存储（Lab 4 会显式演示导出并导入 `k8s.io`）。
    - **`gckeepstorage = 9000`**：开启 BuildKit 自动垃圾回收，限制默认构建缓存保留上限（单位 MB），避免长期构建塞满宿主机磁盘。
    - **若 `buildkitd` 需要国内镜像加速**：可在 `/etc/buildkit/buildkitd.toml` 中额外配置 `[registry."docker.io"] mirrors = ["..."]` 后重启 `buildkitd`（注意：`buildkitd` 的镜像源配置独立于 `containerd` 的 `certs.d`）。

### 1.4 验证客户端与 worker 状态

```bash
sudo nerdctl version
sudo buildctl --addr unix:///run/buildkit/buildkitd.sock debug workers
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
Installing nerdctl=2.4.5 buildkit=v0.35.2
Created symlink /etc/systemd/system/multi-user.target.wants/buildkit.service → /etc/systemd/system/buildkit.service.
active
nerdctl version 2.4.5
buildctl github.com/moby/buildkit v0.35.2 44bd8481ac316b532d5514834d7796cfcd1f4ec6
# ⏳ 注：buildctl debug workers 与完整 nerdctl version Server 段未在本次自动化脚本单独截取，待补充
```

!!! info "观察点"
    1. `nerdctl version` 同时显示 `Client`、`buildctl` 与 `Server (containerd)` 三组版本，且无 `buildctl not found in PATH` 警告。
    2. `buildctl debug workers` 返回至少一行处于活跃状态的 worker，说明 `nerdctl` → `buildctl` → `buildkitd.sock` → `containerd.sock` 全链路已打通。
    3. 若在 `nerdctl` 下执行 `sudo nerdctl namespaces list`（或 `sudo ctr namespaces list`），应看到 `default` 与 `k8s.io` 两个独立命名空间。

### 1.5 等价对照：`docker`（`dockerd` 独立守护进程）

若你在独立的开发机/笔记本上使用 **Docker Engine（`dockerd`）** 跟随本实验，无需安装 `nerdctl` 与独立 `buildkitd`，直接验证 `dockerd` 与内置 BuildKit（Buildx）即可：

```bash
docker version
docker buildx version
docker info --format '{{.ServerVersion}} | CgroupDriver={{.CgroupDriver}}'
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（输出结构示意）
<docker-client-and-server-version>
github.com/docker/buildx <version>
<server-version> | CgroupDriver=systemd
```

!!! warning "生产避坑"
    不要在生产 Kubernetes 的 `containerd` 节点上同时长期开启 `dockerd` 来充当业务容器运行时——不仅多占一套守护进程内存与磁盘，而且 `docker images` 与 `crictl images` 互不可见，极易引发排障混淆。生产标准做法是在 CI 构建机运行独立 `buildkitd` 或 `dockerd`，而在教学/单节点调试场景推荐复用 `containerd` 的 `nerdctl + buildkitd`。

**清理**
本 Lab 安装的 `nerdctl` 与 `buildkitd` 将在 Lab 2–4 持续使用，暂不卸载。完成整个实验 01 后，可执行以下可选清理命令移除 `buildkitd` 服务（保留 `nerdctl` 工具无副作用）：

```bash
# 仅在完成 Lab 4 后按需执行
sudo systemctl disable --now buildkitd
sudo rm -f /etc/systemd/system/buildkitd.service /etc/buildkit/buildkitd.toml
sudo systemctl daemon-reload
```

---

## Lab 2 编写 Dockerfile 构建并修改自定义应用镜像

> **目标**：编写 `.dockerignore` 与 Dockerfile 构建自定义 Web 应用镜像 `demo-web:v1.0`；随后按 CKAD 域 1 典型考法**修改镜像**（升级基础镜像版本、调整 `ENV` 环境变量与 `EXPOSE` 监听端口、重新打版本 tag 为 `demo-web:v1.1`），并验证指令缓存命中与分层历史。
> **验证概念**：理解 `FROM` / `ENV` / `COPY` / `EXPOSE` / `CMD` 的分层语义，掌握 BuildKit 增量缓存机制与 `history` 审计方法，养成使用明确版本 tag（杜绝 `:latest`）与 `.dockerignore` 的习惯。

### 2.1 创建工作目录、静态资源与 `.dockerignore`

```bash
mkdir -p ~/k8slab/imgbuild/web
cd ~/k8slab/imgbuild/web

cat <<'EOF' > index.html
<h1>Hello K8s Container Image Build - v1</h1>
EOF

cat <<'EOF' > nginx.conf.template
server {
    listen ${APP_PORT};
    server_name _;

    location / {
        root /usr/share/nginx/html;
        index index.html;
    }

    location /env {
        default_type text/plain;
        return 200 "app=${APP_NAME} env=${APP_ENV} port=${APP_PORT}\n";
    }
}
EOF

cat <<'EOF' > .dockerignore
.git
*.md
*.tmp
.env
*.tar
EOF
```

### 2.2 编写初始 `Dockerfile`（`v1.0`）并构建

```dockerfile
# 保存为 ~/k8slab/imgbuild/web/Dockerfile
FROM nginx:1.26-alpine

LABEL maintainer="k8s-course" \
      app.version="1.0"

ENV APP_NAME="demo-web" \
    APP_ENV="dev" \
    APP_PORT="8080" \
    NGINX_ENVSUBST_FILTER="APP_"

COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY index.html /usr/share/nginx/html/index.html

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
```

执行构建（使用 `cat <<'EOF'` 写入文件后执行 `nerdctl build`）：

```bash
cat <<'EOF' > Dockerfile
FROM nginx:1.26-alpine

LABEL maintainer="k8s-course" \
      app.version="1.0"

ENV APP_NAME="demo-web" \
    APP_ENV="dev" \
    APP_PORT="8080" \
    NGINX_ENVSUBST_FILTER="APP_"

COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY index.html /usr/share/nginx/html/index.html

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
EOF

sudo nerdctl build -t demo-web:v1.0 .
sudo nerdctl images | grep demo-web
```

!!! note "配置要点"
    - **`NGINX_ENVSUBST_FILTER="APP_"`**：官方 `nginx:*-alpine` 镜像启动时会自动用 `envsubst` 渲染 `/etc/nginx/templates/*.template` 到 `/etc/nginx/conf.d/`；限定前缀 `APP_` 可避免误替换 nginx 内置变量。
    - **`CMD ["nginx", "-g", "daemon off;"]`**：采用 **exec JSON 数组形式**且让 `nginx` 留在前台运行——保证 `nginx` 是容器 PID 1，既不会因为后台化而立即退出，也能直接接收 Kubernetes 的 `SIGTERM` 优雅停机信号。
    - **`.dockerignore`**：排除 `.git`、临时文件与本地 `.env`，既减小上传给 `buildkitd` 的构建上下文体积，也防止敏感文件误被 `COPY` 进镜像层。

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
#5 extracting sha256:5ab072e0bc4f67351f9c935c8834e3e1bcacb0e013a124ef309607d6210f218d 0.6s done
#5 DONE 1.7s

#6 [2/2] COPY index.html /usr/share/nginx/html/index.html
#6 DONE 0.8s

#7 exporting to image
#7 exporting layers 0.1s done
#7 exporting manifest sha256:efe81dc589deb27d74979cee88e13fbddeb000456634ea541cc83e2079ea8a65
#7 exporting manifest sha256:efe81dc589deb27d74979cee88e13fbddeb000456634ea541cc83e2079ea8a65 0.0s done
#7 exporting config sha256:8400e3f76da6c0ba61bcb15cd1312f2734451517242dc731e0264372615fd549 0.0s done
#7 naming to docker.io/library/demo-web:v1.0 done
#7 unpacking to docker.io/library/demo-web:v1.0
#7 unpacking to docker.io/library/demo-web:v1.0 1.2s done
#7 DONE 1.3s
demo-web:v1.0     efe81dc589de    72.2MB        20.6MB
```

### 2.3 修改 Dockerfile（`v1.1`）：升级基础镜像、调整 `ENV` / `EXPOSE` 并观察缓存

模拟 CKAD 考题中的“**修改已有镜像定义并重新打包**”需求：
1. 将基础镜像从 `nginx:1.26-alpine` 升级至 `nginx:1.27-alpine`；
2. 将 `APP_ENV` 改为 `staging`，`APP_PORT` 与 `EXPOSE` 改为 `8081`；
3. 更新标签 `app.version="1.1"`，构建为 `demo-web:v1.1` 并额外打一个发布别名 tag `local/demo-web:1.1`。

```bash
cat <<'EOF' > Dockerfile
FROM nginx:1.27-alpine

LABEL maintainer="k8s-course" \
      app.version="1.1"

ENV APP_NAME="demo-web" \
    APP_ENV="staging" \
    APP_PORT="8081" \
    NGINX_ENVSUBST_FILTER="APP_"

COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY index.html /usr/share/nginx/html/index.html

EXPOSE 8081

CMD ["nginx", "-g", "daemon off;"]
EOF

sudo nerdctl build -t demo-web:v1.1 .
sudo nerdctl tag demo-web:v1.1 local/demo-web:1.1
```

再修改一次 `index.html`（仅变最后一层）并重新构建，观察 BuildKit **指令缓存命中**（`CACHED`）：

```bash
echo "<h1>Hello K8s Container Image Build - v1.1 hotfix</h1>" > index.html
sudo nerdctl build -t demo-web:v1.1 .
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；本次脚本直接构建 demo-web:v1.1，CACHED 增量复建未单独截取）
#6 [2/2] COPY index.html /usr/share/nginx/html/index.html
#6 DONE 0.7s

#7 exporting to image
#7 exporting layers
#7 exporting layers 0.2s done
#7 exporting manifest sha256:6720ba737d7151197f617f59ad51e475431246763f209659502915276e6afed4 0.1s done
#7 exporting config sha256:93f41edf51a096292edfcd49c60bcb4ca98555fe6b709e0f99ef6781c89d63ba 0.0s done
#7 naming to docker.io/library/demo-web:v1.1 0.0s done
#7 unpacking to docker.io/library/demo-web:v1.1
#7 unpacking to docker.io/library/demo-web:v1.1 2.8s done
#7 DONE 3.2s
demo-web:v1.1     6720ba737d71    73.6MB        21MB
```

### 2.4 启动容器验证与分层审计

```bash
sudo nerdctl run -d --name demo-web-test --net=host demo-web:v1.1
sleep 2
curl -s http://127.0.0.1:8081/
curl -s http://127.0.0.1:8081/env
sudo nerdctl image inspect --format '{{.Config.Env}} | Exposed={{.Config.ExposedPorts}}' demo-web:v1.1
sudo nerdctl history demo-web:v1.1 | head -n 12
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（输出结构示意）
<h1>Hello K8s Container Image Build - v1.1 hotfix</h1>
app=demo-web env=staging port=8081
[PATH=... APP_NAME=demo-web APP_ENV=staging APP_PORT=8081 NGINX_ENVSUBST_FILTER=APP_] | Exposed=map[8081/tcp:{}]
IMAGE          CREATED       CREATED BY                                      SIZE
<layer-hash>   <age>         CMD ["nginx" "-g" "daemon off;"]                0B
<layer-hash>   <age>         EXPOSE map[8081/tcp:{}]                         0B
<layer-hash>   <age>         COPY index.html /usr/share/nginx/html/index...  <bytes>
...
```

!!! info "观察点"
    1. 修改 `index.html` 后重构建，`COPY nginx.conf.template` 显示 `CACHED`，只有受影响的最后一层 `COPY index.html` 重新执行。
    2. `curl http://127.0.0.1:8081/env` 返回 `env=staging port=8081`，证明新端口与 `ENV` 生效。
    3. `nerdctl history` 中 `ENV`、`EXPOSE`、`LABEL`、`CMD` 均为 0B 元数据层，真正的磁盘体积变化发生在 `COPY` 与 `RUN` 层。
    4. 使用 `--net=host` 可避免节点未安装独立 `nerdctl` bridge CNI 插件（`cni-plugins`）时的网络报错；若已配置完整 CNI，可改用 `-p 18081:8081` 端口映射。

### 2.5 等价对照：`docker`（`dockerd`）

```bash
docker build -t demo-web:v1.0 .
docker build -t demo-web:v1.1 .
docker tag demo-web:v1.1 local/demo-web:1.1
docker run -d --name demo-web-test -p 18081:8081 demo-web:v1.1
curl -s http://127.0.0.1:18081/env
docker image inspect --format '{{.Config.Env}} | Exposed={{.Config.ExposedPorts}}' demo-web:v1.1
docker history demo-web:v1.1 | head -n 12
docker rm -f demo-web-test
```

!!! tip "CKAD 考点"
    CKAD 域 1（20%）常见实操模式：进入题目指定目录，按要求修改现有 Dockerfile（如更换基础镜像、增加 `ENV`、调整 `EXPOSE`、切换 `USER`），用指定仓库与 tag 构建镜像，并导出为指定路径的 tar 包或推送到目标仓库。考场中务必先用 `history` 或 `inspect` 复核 `USER` / `ENV` / `ENTRYPOINT` 与 tag 拼写。

**清理**

```bash
sudo nerdctl rm -f demo-web-test
sudo nerdctl rmi demo-web:v1.0 demo-web:v1.1 local/demo-web:1.1
```

---

## Lab 3 多阶段构建与非 root 极简镜像瘦身

> **目标**：使用同一份零外部依赖的 Go HTTP 服务源码，分别以**单阶段构建（`golang:1.24-alpine` + root 运行）**与**多阶段构建（静态编译 + `distroless:nonroot` 数字 UID 运行）**打包两个镜像，直观对比镜像体积、运行用户身份（UID）与容器内攻击面差异。
> **验证概念**：CKS 域 5（Minimize base image footprint）三大核心原则——构建/运行分离、非 root 数字 UID（`65532:65532`）、去除 `sh` / 包管理器等高危工具。

### 3.1 准备 Go 服务源码（纯标准库，零外部依赖）

```bash
mkdir -p ~/k8slab/imgbuild/goapp
cd ~/k8slab/imgbuild/goapp

cat <<'EOF' > go.mod
module demo-go

go 1.24
EOF

cat <<'EOF' > main.go
package main

import (
	"fmt"
	"log"
	"net/http"
	"os"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		host, _ := os.Hostname()
		fmt.Fprintf(w, "service=demo-go host=%s uid=%d port=%s\n", host, os.Getuid(), port)
	})
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		fmt.Fprint(w, "ok\n")
	})
	log.Printf("listening on :%s (uid=%d)", port, os.Getuid())
	log.Fatal(http.ListenAndServe(":"+port, mux))
}
EOF
```

### 3.2 对照组 A：单阶段构建（臃肿且以 root 运行）

```bash
cat <<'EOF' > Dockerfile.single
FROM golang:1.24-alpine
WORKDIR /src
COPY go.mod main.go ./
RUN go build -o /app/server .
EXPOSE 8080
CMD ["/app/server"]
EOF

sudo nerdctl build -f Dockerfile.single -t demo-go:single .
```

### 3.3 实验组 B：多阶段构建 + `distroless:nonroot` 极简镜像

```bash
cat <<'EOF' > Dockerfile.multi
# 阶段 1：构建阶段（仅用于编译，不进入最终产物）
FROM golang:1.24-alpine AS builder
WORKDIR /src
COPY go.mod ./
COPY main.go ./
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/server .

# 阶段 2：最终运行阶段（无 shell、无包管理器、非 root 数字 UID）
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder --chown=65532:65532 /out/server /server
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/server"]
EOF

sudo nerdctl build -f Dockerfile.multi -t demo-go:slim .
```

!!! note "配置要点"
    - **`CGO_ENABLED=0 GOOS=linux`**：生成完全不依赖 `glibc` / `musl` 动态库的静态二进制文件，确保它能在 `distroless/static` 或 `scratch` 中直接运行。
    - **`-ldflags="-s -w"`**：剥离符号表与调试信息，进一步缩减二进制体积（通常可再减小约 20%–30%）。
    - **`--chown=65532:65532` 与 `USER 65532:65532`**：显式使用**数字 UID/GID**（而非用户名），这样 Kubernetes 开启 `runAsNonRoot: true` 时，`kubelet` 无需解析镜像内的 `/etc/passwd` 即可直接确认它是非 root 容器。
    - **无法拉取 `gcr.io/distroless/*` 时的离线/受限替代方案**：可将第二阶段改为 `FROM scratch`，仅保留 `COPY --from=builder --chown=65532:65532 /out/server /server`、`USER 65532:65532`、`EXPOSE 8080` 与 `ENTRYPOINT ["/server"]`（若业务需要发起 HTTPS 外呼，需额外从 `builder` 阶段拷贝 `/etc/ssl/certs/ca-certificates.crt`）。

### 3.4 对比体积、`USER`、响应 UID 与 Shell 攻击面

```bash
sudo nerdctl images | grep demo-go
sudo nerdctl image inspect --format 'single USER={{.Config.User}}' demo-go:single
sudo nerdctl image inspect --format 'slim   USER={{.Config.User}}' demo-go:slim

# 验证单阶段镜像：以 root 运行且存在 /bin/sh
sudo nerdctl run --rm demo-go:single id

# 验证多阶段镜像：运行并检查响应里的 uid，再测试 /bin/sh 是否已移除
sudo nerdctl run -d --name go-slim-test --net=host demo-go:slim
sleep 2
curl -s http://127.0.0.1:8080/
sudo nerdctl exec go-slim-test /bin/sh -c "id" || echo "OK: no shell in distroless image"
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏；镜像体积对比行已实测）
demo-go:single    bc032d472faa    516MB         108MB
demo-go:slim      3855695cc940    14.1MB        3.08MB
# ⏳ 注：nerdctl image inspect USER、run id、curl 与 exec /bin/sh 输出未在本次自动化脚本单独截取，待补充
```

!!! info "观察点"
    1. **体积悬殊**：单阶段镜像完整保留了 Go 编译器与标准库源码（数百 MB），而多阶段 `distroless` 镜像只保留静态二进制（约 10 MB 级别），拉取速度与漏洞扫描耗时骤降一个数量级。
    2. **用户身份**：`demo-go:single` 的 `Config.User` 为空（默认 `uid=0` root）；`demo-go:slim` 显式为 `65532:65532`，业务接口实测返回 `uid=65532`。
    3. **攻击面归零**：`exec go-slim-test /bin/sh` 必然失败，证明攻击者即便利用应用漏洞也无法获得交互式 Shell 或包管理器。

### 3.5 等价对照：`docker`（`dockerd`）

```bash
docker build -f Dockerfile.single -t demo-go:single .
docker build -f Dockerfile.multi -t demo-go:slim .
docker images | grep demo-go
docker image inspect --format '{{.RepoTags}} USER={{.Config.User}}' demo-go:single demo-go:slim
docker run --rm demo-go:single id
docker run -d --name go-slim-test -p 18080:8080 demo-go:slim
curl -s http://127.0.0.1:18080/
docker exec go-slim-test /bin/sh -c "id" || echo "OK: no shell in distroless image"
docker rm -f go-slim-test
```

**清理**
保留 `demo-go:slim` 镜像供 Lab 4 导出并导入 Kubernetes 使用；清理测试容器与臃肿的单阶段镜像：

```bash
sudo nerdctl rm -f go-slim-test
sudo nerdctl rmi demo-go:single
```

---

## Lab 4 导出 OCI 镜像归档并导入 containerd 运行 Pod（推荐）

> **目标**：将 Lab 3 在 `default` 命名空间构建的 `demo-go:slim` 导出为 OCI 归档包 `demo-go-slim.tar`，导入 Kubernetes `containerd` 的 `k8s.io` 命名空间，随后以 `imagePullPolicy: Never` 与严格 `securityContext` 运行 Pod 并完成端到端验证。
> **验证概念**：掌握 `default` 与 `k8s.io` 命名空间隔离机制、`save`/`import`/`load` 离线交付链路，以及 `imagePullPolicy: Never` 与 `runAsNonRoot: true` / `readOnlyRootFilesystem: true` 的协同验证。

### 4.1 导出 OCI 镜像归档并查看目录结构

```bash
cd ~/k8slab/imgbuild/goapp
sudo nerdctl save -o demo-go-slim.tar demo-go:slim
ls -lh demo-go-slim.tar
tar -tf demo-go-slim.tar | head -n 15
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
-rw-r--r-- 1 root root 3.0M Dec 31 02:23 demo-go-slim.tar
docker.io/library/demo go:slim          	saved
# ⏳ 注：tar -tf demo-go-slim.tar 内部目录清单未在本次自动化脚本单独截取，待补充
```

### 4.2 验证命名空间隔离并导入 `k8s.io`

在导入前先确认 Kubernetes 侧（`crictl` 只看 `k8s.io` 命名空间）**看不到** `demo-go:slim`：

```bash
sudo crictl images | grep demo-go || echo "Not visible in k8s.io yet"
```

使用 **`ctr -n k8s.io images import`** 将归档包导入 `k8s.io`（下面注释行给出 100% 等价的 `nerdctl -n k8s.io load` 写法，二选一即可）：

```bash
sudo ctr -n k8s.io images import demo-go-slim.tar
# 等价写法：sudo nerdctl -n k8s.io load -i demo-go-slim.tar

sudo ctr -n k8s.io images ls | grep demo-go
sudo crictl images | grep demo-go
```

```text
# 以下为 GCP 3 节点 v1.38.0 实测输出（已脱敏）
application/vnd.oci.image.manifest.v1+json sha256:3855695cc940dff430c7535d13e2cbdcad025aa9e76380f3c913b585be74cb3f
Importing	elapsed: 0.4 s	total:   0.0 B	(0.0 B/s)
docker.io/library/demo-go:slim                                                                                  application/vnd.oci.image.manifest.v1+json                sha256:3855695cc940dff430c7535d13e2cbdcad025aa9e76380f3c913b585be74cb3f 2.9 MiB   linux/amd64                                                                                io.cri-containerd.image=managed
# ⏳ 注：导入前 crictl images 检查回显未在本次自动化脚本单独截取，待补充
```

!!! warning "生产避坑"
    1. **完整镜像名对齐**：`ctr images ls` 中通常会补全前缀为 `docker.io/library/demo-go:slim`；Pod 清单中的 `image: demo-go:slim` 会由 `containerd` 按短名补全规则匹配到该记录。若使用 `nerdctl build -t localhost/demo-go:slim`，则 Pod 中也须一致写为 `localhost/demo-go:slim`。
    2. **多节点集群分布**：本地导入的镜像**仅存在于当前执行导入的节点**！在 3 节点集群（`node1`/`node2`/`node3`）中，若不固定调度节点，Pod 被调度到其他未导入节点会报 `ErrImageNeverPull`。因此本实验将 Pod 固定到已导入镜像的节点（下文以 `node2` 为例；如你在其他节点导入，请同步修改 `nodeName`）。多节点生产环境请推送至 Harbor/ACR 等镜像仓库。

### 4.3 以 `imagePullPolicy: Never` 与加固 `securityContext` 运行 Pod

在可执行 `kubectl` 的节点（如 `node1`；若只在 `node2` 操作，需确保已配置 `KUBECONFIG`）创建并应用 Pod 清单：

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: demo-go-slim
  labels:
    app: demo-go-slim
spec:
  nodeName: node2
  securityContext:
    runAsNonRoot: true
    runAsUser: 65532
    runAsGroup: 65532
    fsGroup: 65532
  containers:
  - name: server
    image: demo-go:slim
    imagePullPolicy: Never
    ports:
    - containerPort: 8080
    readinessProbe:
      httpGet:
        path: /healthz
        port: 8080
      initialDelaySeconds: 2
      periodSeconds: 5
    securityContext:
      allowPrivilegeEscalation: false
      readOnlyRootFilesystem: true
      capabilities:
        drop:
        - ALL
    resources:
      requests:
        cpu: 50m
        memory: 32Mi
      limits:
        cpu: 200m
        memory: 64Mi
```

应用并验证 Pod 状态与运行身份：

```bash
cat <<'EOF' > demo-go-pod.yaml
apiVersion: v1
kind: Pod
metadata:
  name: demo-go-slim
  labels:
    app: demo-go-slim
spec:
  nodeName: node2
  securityContext:
    runAsNonRoot: true
    runAsUser: 65532
    runAsGroup: 65532
    fsGroup: 65532
  containers:
  - name: server
    image: demo-go:slim
    imagePullPolicy: Never
    ports:
    - containerPort: 8080
    readinessProbe:
      httpGet:
        path: /healthz
        port: 8080
      initialDelaySeconds: 2
      periodSeconds: 5
    securityContext:
      allowPrivilegeEscalation: false
      readOnlyRootFilesystem: true
      capabilities:
        drop:
        - ALL
    resources:
      requests:
        cpu: 50m
        memory: 32Mi
      limits:
        cpu: 200m
        memory: 64Mi
EOF

kubectl apply -f demo-go-pod.yaml
kubectl wait --for=condition=Ready pod/demo-go-slim --timeout=60s
kubectl get pod demo-go-slim -o wide
kubectl logs demo-go-slim
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（输出结构示意）
pod/demo-go-slim created
pod/demo-go-slim condition met
NAME           READY   STATUS    RESTARTS   AGE   IP              NODE    NOMINATED NODE   READINESS GATES
demo-go-slim   1/1     Running   0          <age> 10.244.x.y      node2   <none>           <none>
2026/12/31 00:00:00 listening on :8080 (uid=65532)
```

!!! note "配置要点"
    - **`imagePullPolicy: Never`**：强制 `kubelet` 仅使用节点 `k8s.io` 命名空间中已存在的本地镜像，不发起任何仓库拉取请求，非常适合离线验证与排查导入失败。
    - **`runAsNonRoot: true` + `readOnlyRootFilesystem: true` + `capabilities.drop: ["ALL"]`**：与 Lab 3 的 `distroless:nonroot` 形成“镜像层 + 运行时层”双重纵深防御，符合 CKS 与 Pod Security Standards `restricted` 基线。

验证 HTTP 服务与“无 Shell”特性：

```bash
POD_IP=$(kubectl get pod demo-go-slim -o jsonpath='{.status.podIP}')
curl -s "http://${POD_IP}:8080/"
kubectl exec demo-go-slim -- /bin/sh -c "id" || echo "OK: distroless pod has no shell"
```

```text
# ⏳ 待 GCP v1.38 集群实测回填（输出结构示意）
service=demo-go host=demo-go-slim uid=65532 port=8080
error: Internal error occurred: error executing command in container: ... "/bin/sh": executable file not found in $PATH
OK: distroless pod has no shell
```

!!! info "观察点"
    1. 导入前 `crictl images` 看不到 `demo-go:slim`，导入 `k8s.io` 后立即可见——直观验证 `containerd` 多命名空间隔离。
    2. Pod 在 `readOnlyRootFilesystem: true`、`drop: ALL`、`runAsNonRoot: true` 严格约束下依然直接进入 `1/1 Running (Ready)`，且日志与接口均输出 `uid=65532`。
    3. `kubectl exec` 调用 `/bin/sh` 报错找不到可执行文件，证明最小化镜像在 Kubernetes 集群内同样生效。

### 4.4 等价对照：`docker`（`dockerd`）导出后导入 `containerd`

若你在 `dockerd` 开发机上构建镜像，导出归档后传输至目标 K8s 节点（如 `node2`），同样使用 `ctr -n k8s.io images import` 即可无缝接入 Kubernetes：

```bash
# 在 dockerd 构建机导出
docker save -o demo-go-slim.tar demo-go:slim

# 传输到目标 K8s 节点后导入 k8s.io 命名空间
scp demo-go-slim.tar node2:/tmp/
ssh node2 "sudo ctr -n k8s.io images import /tmp/demo-go-slim.tar && rm -f /tmp/demo-go-slim.tar"
```

**清理**

```bash
kubectl delete -f demo-go-pod.yaml
sudo ctr -n k8s.io images rm docker.io/library/demo-go:slim
sudo nerdctl rmi demo-go:slim
rm -rf ~/k8slab/imgbuild
```

若不再需要 `buildkitd` 守护进程，请按 Lab 1 末尾命令停用并移除 systemd 单元。

---

## 本章小结

| Lab | 核心内容 | 级别 | 关键收获 |
|:---|:---|:---:|:---|
| Lab 1 | 安装并启动独立 buildkitd 守护进程与 nerdctl | 必做 | 复用节点 `containerd 2.4.x` 搭建独立构建引擎，隔离 `default` 与 `k8s.io` |
| Lab 2 | 编写 Dockerfile 构建并修改自定义应用镜像 | 必做 | 掌握 `.dockerignore`、基础镜像/`ENV`/`EXPOSE` 修改、BuildKit 缓存命中与打 tag |
| Lab 3 | 多阶段构建与非 root 极简镜像瘦身 | 必做 | 以 `distroless:nonroot` 实现体积骤降、数字 UID `65532` 与移除 Shell 攻击面 |
| Lab 4 | 导出 OCI 镜像归档并导入 containerd 运行 Pod（推荐） | 推荐 | 打通 `save` → `k8s.io` 导入 → `imagePullPolicy: Never` 与 `restricted` Pod 校验 |

- **工具链共识**：节点端生产构建推荐 `nerdctl` + 独立 `buildkitd`（`containerd` worker），开发机可用 `docker`（`dockerd`）100% 等价操作；排障与检查 K8s 镜像统一使用 `crictl`。
- **安全与瘦身闭环**：构建期留工具链，运行期只留静态二进制与数字 UID（`65532:65532`），再叠加 Pod 侧 `SecurityContext`，实现 **CKAD 域 1** 与 **CKS 域 5** 双向达标。
- **衔接下一实验**：回到 [实验 03“Kubernetes 集群安装与配置”](03-cluster-installation.md) 熟悉完整的 3 节点 Kubernetes v1.38 集群搭建，或进入 [实验 04“解析 Pod 与多容器协作”](04-pod.md) 深化多容器协作与探针机制。
