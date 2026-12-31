# 第 16 章 容器与软件供应链安全

<div class="k8s-chapter-meta">
  <div class="k8s-meta-item"><span class="k8s-meta-label">版本基线</span><span class="k8s-meta-value">Kubernetes v1.38（GA）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">认证标签</span><span class="k8s-meta-value">CKS · CKAD</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">建议学时</span><span class="k8s-meta-value">5 学时（理论 2.5h + 实验 2.5h）</span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">前置章节</span><span class="k8s-meta-value"><a href="../ch15-os-kernel-sandbox-and-mtls/">第 15 章 操作系统、内核加固与微服务隔离</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">配套实验</span><span class="k8s-meta-value"><a href="../../manual/16-supply-chain-security/">实验 16 容器与软件供应链安全实战</a></span></div>
  <div class="k8s-meta-item"><span class="k8s-meta-label">考核域覆盖</span><span class="k8s-meta-value">CKS 域 5（Supply Chain Security 20%）· CKAD 域 1（20%）</span></div>
</div>

> 前面三章把集群底座（第 14 章）与操作系统/内核/网络加密（第 15 章）牢牢锁死，但**再坚固的堡垒也挡不住被“主动搬进门”的木马镜像**。本章聚焦 **CKS 域 5“供应链安全（Supply Chain Security，权重 20%）”**，从**SLSA 软件供应链威胁全景、基础镜像瘦身与 Dockerfile 反模式、SBOM 物料清单与漏洞治理、静态安全分析（Trivy / Kubesec / KubeLinter），一路贯通到镜像准入白名单（`ImagePolicyWebhook` 与现代 CEL 对照）和 Sigstore / Cosign 签名验签闭环**。全章基于 **Kubernetes v1.38**，配套 [实验 16“容器与软件供应链安全实战”](../manual/16-supply-chain-security.md) Lab 1–5。

## 学习目标

学完本章，你应该能够：

1. 使用 **SLSA 框架**识别从代码提交、CI 构建、镜像仓库到集群运行全链路中的关键供应链威胁点
2. 识别并消除 Dockerfile 中常见安全反模式，解释为何应采用多阶段构建、极简基础镜像（Distroless / Scratch）、数字非 root UID 与 `@sha256` 摘要锁定
3. 对比 **SPDX** 与 **CycloneDX** 两大 SBOM 开放标准，说清生成物料清单并进行 CVE 溯源与误报/未修复漏洞（VEX）治理的流程
4. 横向选型并协同使用 **Trivy**、**Kubesec** 与 **KubeLinter**，覆盖容器镜像、Dockerfile 与 Kubernetes 工作负载清单的静态安全分析
5. 掌握 **`ImagePolicyWebhook`** 准入插件的完整工作机制与三大配置文件（`admission_config.yaml`、`kubeconfig`、`kube-apiserver.yaml`），并能理性对比现代 **CEL `ValidatingAdmissionPolicy`** 与 **Kyverno `verifyImages`**
6. 解释 **Sigstore / Cosign** 密钥对签名与无密钥 OIDC 签名的信任模型，独立排查 `ImagePolicyWebhook` 不可达导致的控制面故障与 Trivy 告警风暴

---

## 16.1 软件供应链威胁全景

### 16.1.1 为什么集群加固后仍会被攻破？

传统安全运维往往把重心放在“运行期守门”——防火墙、RBAC、PSA、Seccomp、mTLS 全部到位。然而近年的标志性安全事件（如 SolarWinds 构建链路投毒、Codecov CI 脚本被篡改、XZ Utils 上游源码后门、Docker Hub 仿冒基础镜像挖矿等）反复证明：**攻击者不再费力敲正门，而是直接污染软件制品的上游生产环节。**

只要一个带有后门二进制、硬编码密钥或高危 CVE 漏洞的镜像通过合法的 CI/CD 流水线被推送进生产仓库，集群内的每一道传统防线都会认为它“身份合法、配置合规”，最终将其顺畅调度到生产节点上。这就是**容器与软件供应链安全（Supply Chain Security）**的本质矛盾：**你需要证明的不仅是“谁部署了它”，更是“它由谁构建、包含了什么、是否被篡改过”。**

### 16.1.2 SLSA 框架与全链路防线

为了把“供应链安全”从口号变成可度量的工程标准，OpenSSF 与 Google 等机构提出了 **SLSA（Supply-chain Levels for Software Artifacts，软件制品供应链安全等级）** 框架。它把供应链风险按**源码、构建、依赖**三大面拆解，并用渐进式等级衡量构建过程的可信度：

- **Build L0**：没有任何自动化保证，制品可能直接来自开发者笔记本手工打包。
- **Build L1**：构建过程完整脚本化、自动化，并生成**来源证明（Provenance）**——记录“哪个仓库、哪个 commit、由什么构建命令生成了这份制品”。
- **Build L2**：构建在受托管的 CI 平台上完成，来源证明由构建平台**数字签名**，防止事后伪造。
- **Build L3**：构建环境具备**强隔离与防篡改能力**（每次构建使用临时隔离环境、签名密钥与用户代码严格隔离），即便构建脚本本身包含恶意逻辑也无法偷窃签名密钥或篡改其他构建任务。

把 SLSA 思想落地到 Kubernetes 生产体系，就形成了“**构建 → 扫描 → 物料 → 签名 → 准入 → 运行**”六段闭环：

```mermaid
flowchart LR
    subgraph BUILD["① 构建与瘦身"]
        src["源码与 Dockerfile\n（安全基线审查）"] --> img["最小化 OCI 镜像\n（多阶段 / Distroless）"]
    end

    subgraph AUDIT["② 扫描与物料"]
        img --> sbom["生成 SBOM\n（SPDX / CycloneDX）"]
        img --> scan["漏洞与配置扫描\n（Trivy / Kubesec / KubeLinter）"]
    end

    subgraph TRUST["③ 签名与存储"]
        scan --> sign["Cosign 签名\n（绑定 @sha256 摘要）"]
        sbom --> reg[("私有 OCI 仓库\n（镜像 + 签名 + SBOM）")]
        sign --> reg
    end

    subgraph ENFORCE["④ 准入与运行"]
        reg --> admit{"准入闸门\nImagePolicyWebhook\nCEL / Kyverno"}
        admit -- "校验通过" --> run(["Pod 安全运行\n（衔接第 17 章 Falco）"])
        admit -. "违规/未签名" .-> block["拒绝创建\n返回明确原因"]
    end

    style BUILD fill:#E8F4FD,stroke:#4A90D9,stroke-width:1.5px
    style AUDIT fill:#FFF3E0,stroke:#E08A3C,stroke-width:1.5px
    style TRUST fill:#E8F8E8,stroke:#5BA85B,stroke-width:1.5px
    style ENFORCE fill:#F5F5F5,stroke:#666666,stroke-width:1.5px
    style block fill:#FDECEA,stroke:#D94F4F
    style run fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**每一段都以前一段产出的不可变摘要（`@sha256:...`）为锚点**。扫描和签名如果绑在可变标签（如 `:latest` 或 `:v1.2`）上，攻击者在扫描通过后把标签悄悄指向恶意镜像，整条供应链就会在“最后一公里”瞬间失效。

!!! abstract "核心认知"
    供应链安全不是单一工具的堆砌，而是回答四个递进问题：**镜像里装得够不够少**（最小化攻击面）、**里面到底有什么**（SBOM 与漏洞扫描）、**仓库里的是不是正品**（摘要锁定与 Cosign 签名）、**集群放不放它进来**（准入白名单与验签）。

---

## 16.2 最小化基础镜像体积与攻击面

### 16.2.1 从“体积瘦身”到“攻击面减面”

在 [第 1 章](ch01-containers-and-cloud-native.md) §1.2.5 与 [实验 01](../manual/01-container-image-build.md) Lab 3 中，你已经亲手实践过**多阶段构建（Multi-stage Build）**和 **Distroless** 镜像打包。在 CKS 安全视角下，瘦身的目的远不止“节省磁盘和拉取更快”，更重要的是**剥离“就地取材（Living off the Land）”工具与缩减 CVE 爆炸半径**。

一台完整的 `ubuntu:24.04` 镜像包含数百个 Debian 软件包（`apt`、`bash`、`curl`、`tar`、`perl`、`openssl` 命令行工具等）。即便你的业务代码一行漏洞都没有，一旦应用存在远程代码执行（RCE），攻击者只要拉起 `/bin/sh` 再执行 `curl` 就能下载木马、扫描内网、回连 C2。如果把基底换成 `distroless/static:nonroot` 或 `scratch`，容器里甚至**没有 Shell 和包管理器**，RCE 攻击的落脚空间被直接压缩到接近零。

| 基础镜像类别 | 典型体积量级 | 含 Shell / 包管理器 | CVE 暴露面 | 适用场景与选型判断 |
|:---|:---:|:---:|:---:|:---|
| **通用发行版**（`ubuntu` / `debian`） | 75–120 MB | ✅ 有（`bash` / `apt`） | 高（上百个系统包） | 仅适合构建阶段（`builder`）或本地调试，**严禁直接用于高敏生产终态镜像** |
| **精简发行版**（`debian:bookworm-slim`） | 50–80 MB | ✅ 有（精简 `sh` / `apt`） | 中 | 强依赖 `glibc`、C 扩展或动态库的 Python / Node / JVM 传统应用过渡方案 |
| **轻量级 Linux**（`alpine`） | 5–8 MB | ✅ 有（`ash` / `apk`） | 较低 | 体积敏感且需轻量容器内脚本的通用服务；注意 `musl libc` 与 `glibc` 的 DNS/性能兼容性 |
| **Distroless**（`gcr.io/distroless/*`） | 2–25 MB | ❌ **无** | 极低 | **生产默认首选**：静态二进制选 `static:nonroot`，动态语言选对应 `python3` / `nodejs` / `java` 变体 |
| **Scratch**（空镜像） | 0 B（仅业务二进制） | ❌ **无** | 最小 | 纯静态编译（如 `CGO_ENABLED=0` Go / Rust），需自行按需拷贝 CA 根证书与时区数据 |

**选型理由与一句话决策逻辑**：可静态编译的服务优先选 **`distroless/static:nonroot`**（或极简 `scratch`）；依赖动态库的服务优先选语言专属 `distroless` 或 `slim`；排障需求不再是保留 `bash`/`curl` 的理由——Kubernetes **临时调试容器（`kubectl debug`，见 [第 20 章](ch20-troubleshooting-and-reliability.md)）** 已能在不污染生产镜像的前提下附加排障工具。

### 16.2.2 Dockerfile 安全反模式清单

CKS 考场与企业代码评审中最常被抓出的 Dockerfile 安全问题高度集中。下面逐条拆解反模式、底层风险与修正方案：

| # | 反模式写法（❌） | 真实安全风险 | 安全加固写法（✅） |
|:---:|:---|:---|:---|
| 1 | 省略 `USER` 或写 `USER root` / `USER app` | 默认以 UID `0` 运行，一旦逃逸即宿主机 root；写用户名会触发 `kubelet` `runAsNonRoot` 启动报错 | 使用**非 root 数字 UID**：`USER 65532:65532`（配合 `COPY --chown=65532:65532`） |
| 2 | `ADD https://example.com/app.tar.gz /app/` | `ADD` 会隐式解压本地归档、无法校验远端 URL 完整性，容易引入中间人篡改或压缩炸弹 | 用 `COPY` 拷本地文件；远端下载放 `builder` 阶段显式执行 `curl` + `sha256sum -c` 校验 |
| 3 | `ENV API_KEY=xxx` 或 `ARG TOKEN=xxx` 后再 `RUN rm` | OCI 镜像分层存储，**任何历史层写进去的凭据都会永久留在镜像元数据或下层快照里**，一条 `history` 或解包即可窃取 | 使用 BuildKit Secret 挂载（`RUN --mount=type=secret,id=token ...`），运行期由 Secret / ESO 注入（见 [第 8 章](ch08-configuration-management.md)） |
| 4 | 终态镜像保留 `curl` / `wget` / `apt` / `sh` | 为攻击者提供“下载器 + 交互壳”，且大幅增加 OS 软件包 CVE 数量 | 采用多阶段构建，仅把编译产物拷入 `distroless` / `scratch` |
| 5 | `FROM nginx:latest` 或 `RUN apt-get install -y foo` | 标签漂移导致“昨天构建正常、今天线上炸裂”，且无法复现历史镜像、易受标签劫持 | 基础镜像锁定 `@sha256:...` 摘要，包管理器固定版本号并清理缓存 |
| 6 | 缺少 `.dockerignore` 直接 `COPY . .` | 不慎把 `.git`、`.env`、`id_rsa`、本地 kubeconfig 全部打进镜像层 | 编写严格 `.dockerignore`，排除 `.git`、凭据文件、测试数据与构建缓存 |

> **多构建器对照提示**：无论你使用本课程主线的 **`nerdctl` + `buildkitd` 独立守护进程**（直接复用节点 `containerd 2.4.x`），还是等价的 **`docker build`（`dockerd`）**，上述安全原则与 BuildKit `--secret` 语法完全一致；`--mount=type=secret` 要求启用 BuildKit（`nerdctl` 原生自带，现代 Docker 默认启用）。

下面用一份典型 Go 服务的改造对照，把上述反模式一次性清零：

```dockerfile
# ❌ 反模式 Dockerfile（单阶段、root、ADD、明文密钥、保留调试工具、可变标签）
FROM ubuntu:latest
ARG NPM_TOKEN=demo-secret-never-do-this
ENV API_KEY=hardcoded-plaintext-key
ADD https://example.com/tool.tar.gz /usr/local/bin/
RUN apt-get update && apt-get install -y golang curl wget
COPY . /app
WORKDIR /app
RUN go build -o server . && rm -f /app/.env
CMD ["./server"]

# ✅ 安全多阶段 Dockerfile（BuildKit secret、静态编译、distroless、数字非 root）
FROM golang:1.24-bookworm AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN --mount=type=secret,id=netrc,target=/root/.netrc go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/server .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder --chown=65532:65532 /out/server /server
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/server"]
```

!!! warning "生产避坑：删除层永远抹不掉已落盘的秘密"
    很多新手以为在同一条 Dockerfile 里先 `COPY .env /app/.env`，构建结束后再加一行 `RUN rm -f /app/.env` 就安全了。实际上 OCI 镜像采用 UnionFS 分层叠加，`rm` 只是在**新层**写了一个 whiteout 标记文件，旧层里的 `.env` 明文依然完好无损地躺在仓库 Blob 中。一旦镜像被拉取，用 `tar` 解开对应层就能完整还原。正确做法是**从根源不进层**（`.dockerignore` + BuildKit secret 挂载），若已泄露则**必须立即吊销轮换该凭据**，仅重推镜像无济于事。

### 16.2.3 可变标签 `:latest` 与不可变摘要 `@sha256`

镜像标签（Tag）本质上是仓库里的一个**可变指针**，同一仓库里的 `app:1.2.0` 或 `app:latest` 今天可以指向构建 A，明天就能被 CI 或攻击者静默覆盖为构建 B。而 **镜像摘要（Digest）** 是对 OCI Manifest（含所有层哈希与配置哈希）计算出的 SHA-256 指纹，具备内容寻址（Content-Addressable）的不可变特性。

```yaml
# ❌ 可变标签：无法防漂移与标签覆盖，且配合 imagePullPolicy: IfNotPresent 易造成各节点运行不同版本
image: registry.corp.internal/payments/api:latest

# ✅ 摘要锁定（可保留人类可读 tag 作注释提示，containerd/kubelet 实际按 digest 校验拉取）
image: registry.corp.internal/payments/api:1.4.2@sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
```

当 `image` 包含 `@sha256:...` 时，即使仓库管理员或攻击者改写了 `:1.4.2` 标签，节点上的 `containerd` 仍会严格按 SHA-256 摘要拉取并校验哈希值——**内容哪怕变动 1 比特，镜像拉取就会直接失败**。

| 镜像引用形式 | 默认 `imagePullPolicy` | 安全风险与运行行为 |
|:---|:---|:---|
| `app:latest`（或省略标签） | `Always` | 每次启动强依赖仓库在线；仓库标签被覆盖即瞬间扩散全集群 |
| `app:1.4.2`（可变语义标签） | `IfNotPresent` | 节点 A 与节点 B 可能缓存到同名但内容不同的两个镜像，引发“幽灵差异” |
| `app:1.4.2@sha256:<hex>` | `IfNotPresent` | **推荐**：内容寻址不可变，既兼顾本地缓存速度又彻底消除标签漂移与覆盖 |

!!! tip "CKS / CKAD 考点标注"
    - **CKS 域 5（Minimize base image footprint）**：考题常给出一份臃肿且不安全的 Dockerfile（含 `ubuntu`、`USER root`、`ADD`、`apt-get install curl`、`ENV` 密钥等），要求识别并改造为多阶段、非 root 数字 UID、无多余工具且锁定版本/摘要的安全构建文件。
    - **CKAD 域 1（Application Design and Build）**：考核编写精简多阶段 Dockerfile 与正确选择镜像标签/摘要及 `imagePullPolicy` 语义。

---

## 16.3 软件物料清单 SBOM 与漏洞治理

### 16.3.1 为什么必须维护 SBOM？

当 Log4j（CVE-2021-44228）或 XZ Utils（CVE-2024-3094）这类核弹级漏洞爆发时，安全团队面对的第一个问题往往不是“怎么修”，而是：**“我们几百个微服务、上千个容器镜像里，到底哪些包含了受影响的组件版本？”**

如果每次都要临时拉镜像、拆层、跑正则搜文件名，动辄耗时数天。**软件物料清单（SBOM，Software Bill of Materials）** 就像是食品包装上的“配料表”——它以机器可读的 JSON/XML 格式，完整列出镜像内每个 OS 软件包、语言依赖库（Go modules、npm、pip、Maven 等）、精确版本号、开源许可证与依赖树关系。把 SBOM 集中索引后，排查全公司漏洞爆炸半径从“数天”缩短到**一次秒级查询**。

### 16.3.2 SPDX vs CycloneDX 两大开放标准对比

目前云原生与 Kubernetes 社区通行两大 SBOM 国际标准，二者均被 Trivy、Syft 与主流合规平台原生支持：

| 对比维度 | SPDX（Software Package Data Exchange） | CycloneDX |
|:---|:---|:---|
| **主导组织** | Linux Foundation（ISO/IEC 5962 国际标准） | OWASP 基金会 |
| **起源侧重** | **开源许可证合规与法律审计**（早期核心诉求） | **应用安全与漏洞分析**（从诞生即面向 AppSec） |
| **典型格式** | `spdx-json`、`spdx-tag-value`、`spdx-xml` | `cyclonedx-json`、`cyclonedx-xml` |
| **扩展能力** | 强于许可证表达式、文件级归属校验与包关系描述 | 原生内嵌 **VEX**、依赖图谱、加密物料（CBOM）、服务/ML 模型清单（ML-BOM） |
| **Kubernetes 官方生态** | Kubernetes 官方发版 SBOM 采用 SPDX（`sigs.k8s.io/bom`） | CI 安全扫描与依赖治理平台（如 Dependency-Track）首选 |

**选型理由与一句话决策逻辑**：若企业首要目标是**满足政府采购/法务开源许可证合规与 Kubernetes 上游发版对齐**，选 **SPDX**；若核心诉求是**CI 安全扫描、组件依赖风险追踪与 VEX 漏洞可达性分析**，选 **CycloneDX**。在实际工程中，因为生成成本极低，很多团队会在流水线同时归档 `spdx-json` 与 `cyclonedx-json`（均作为 OCI Artifact 随镜像一起存进仓库）。

### 16.3.3 主流 SBOM 生成与 CVE 溯源流程

Kubernetes 与云原生安全常用三款工具生成 SBOM：

- **`bom`（`sigs.k8s.io/bom`）**：Kubernetes SIG Release 维护的官方工具，专注于生成符合 SPDX 规范的镜像或源码目录物料清单。
- **`syft`（Anchore）**：专注于高准确度的多语言生态依赖识别（支持 Go、Java、Python、Node.js、Rust、Alpine/Debian/RPM 等），同时支持导出 SPDX 与 CycloneDX，常与漏洞扫描器 `grype` 搭档。
- **`trivy`（Aqua Security）**：一把瑞士军刀，直接通过 `--format spdx-json` 或 `--format cyclonedx` 导出 SBOM，并且还能执行 `trivy sbom <file.json>`——**无需再次拉取或接触原始镜像**即可在离线/新 CVE 公布时瞬间重新评估漏洞。

```mermaid
flowchart LR
    img["OCI 镜像\n（锁定 @sha256）"] --> gen["SBOM 生成器\n（Syft / Trivy / bom）"]
    gen --> doc["SBOM 文件\n（SPDX / CycloneDX JSON）"]
    doc --> store[("OCI 仓库 / 资产库\n（随制品长期留存）")]
    cve[("新 CVE 漏洞库\n（NVD / OSV / 发行版）")] --> match["离线二次扫描\ntrivy sbom"]
    store --> match
    match --> vex["VEX 可利用性研判\n（是否真受影响？）"]
    vex --> act["升级重建 / 豁免跟踪"]

    style img fill:#E8F4FD,stroke:#4A90D9
    style doc fill:#FFF3E0,stroke:#E08A3C
    style store fill:#E8F8E8,stroke:#5BA85B
    style match fill:#E8F4FD,stroke:#4A90D9
    style vex fill:#F5F5F5,stroke:#666666
    style act fill:#E8F8E8,stroke:#5BA85B
```

> 读图要点：**SBOM 与漏洞扫描必须解耦**。今天的镜像扫出来“零高危 CVE”，不代表明天不会爆出新的零日漏洞。保存静态 SBOM 后，每当漏洞库更新，安全平台只需拿新漏洞库去碰撞已存的 SBOM（`trivy sbom`），即可毫秒级定位受影响的线上服务，而无需重拉成百上千个历史镜像。

两种格式的典型核心字段对照如下（便于配合 `jq` 快速定位受影响组件）：

```json
// SPDX JSON 核心字段片段（packages 数组）
{
  "spdxVersion": "SPDX-2.3",
  "packages": [
    {
      "name": "openssl",
      "versionInfo": "3.0.15-1~deb12u1",
      "licenseConcluded": "Apache-2.0"
    }
  ]
}
```

```json
// CycloneDX JSON 核心字段片段（components 数组 + 可选 vulnerabilities/VEX）
{
  "bomFormat": "CycloneDX",
  "specVersion": "1.5",
  "components": [
    {
      "type": "library",
      "name": "openssl",
      "version": "3.0.15-1~deb12u1",
      "purl": "pkg:deb/debian/openssl@3.0.15-1~deb12u1"
    }
  ]
}
```

### 16.3.4 认识 VEX：告别无效噪音

单纯的 CVE 列表往往制造大量“狼来了”噪音：例如镜像依赖的某个底层库确实包含一个 `HIGH` 级别漏洞，但你的应用**根本没有调用那个受影响的函数**，或者发行版维护者已经通过 **Backport（安全补丁回移）** 修复了代码而版本号看似未变。**VEX（Vulnerability Exploitability eXchange）** 是一份与 SBOM 配套的轻量声明文档，明确记录某个 CVE 对当前制品的状态：`affected`（受影响需修复）、`not_affected`（不受影响及原因，如“易受攻击代码不在运行路径”）、`fixed`（已修复）或 `under_investigation`（排查中）。

---

## 16.4 静态安全分析：工作负载 YAML、Dockerfile 与容器镜像扫描

在“左移（Shift-Left）”理念下，把问题拦截在开发者本地和 CI 阶段，修复成本远远低于线上应急止损。CKS 域 5 重点要求对**容器镜像、Dockerfile 与 Kubernetes 工作负载清单**三类制品做静态安全分析。

!!! abstract "核心认知：CVE 漏洞扫描 vs IaC 错误配置审计"
    初学者常把两类扫描混为一谈：**漏洞扫描（Vulnerability Scanning）**检查“软件二进制/依赖包里有没有**已知缺陷（CVE）**”；**静态配置审计（IaC / Manifest Linting）**检查“你写的 Dockerfile 或 YAML **声明本身危不危险**”（例如 `privileged: true`、`USER root`、缺内存限制）。二者缺一不可——一个零 CVE 的纯净镜像，只要以 `privileged: true` 跑起来，照样能瞬间打穿宿主机。

### 16.4.1 三款核心工具精解

1. **Trivy（全能扫描器）**：由 Aqua Security 开源，覆盖面最广。同一条命令行可以完成：
   - **`trivy image`**：扫描容器镜像中的 OS 软件包 CVE、语言依赖库 CVE 以及意外打进镜像的硬编码密钥；
   - **`trivy config`**：扫描 Dockerfile、Kubernetes YAML、Helm Chart、Kustomize 与 Terraform 中的安全错误配置（IaC）；
   - **`trivy sbom`**：基于既有 SPDX / CycloneDX 物料清单做极速漏洞复查。
   生产 CI 常用参数组合：`--severity CRITICAL,HIGH`（只卡高危/严重）、`--ignore-unfixed`（过滤上游尚无修复补丁的噪音，避免流水线瘫痪）与 `--exit-code 1`（发现命中项即返回非零退出码阻断流水线）。在离线内网环境，可预先拉取漏洞库包并用 `--skip-db-update` 离线扫描。

2. **Kubesec（风险定量评分器）**：专门面向 Kubernetes Pod / Deployment / StatefulSet 等工作负载清单做**定量风险打分**。它的心智模型非常直观：
   - **高危扣分项（Critical，直接置为负分并失败）**：如 `hostPID: true`、`hostNetwork: true`、`privileged: true`、`CAP_SYS_ADMIN`、`volume` 挂载敏感宿主机路径（如 `/var/run/docker.sock`）；
   - **正向加分项（Advise）**：如 `readOnlyRootFilesystem: true`、`runAsNonRoot: true`、`runAsUser > 10000`、`capabilities.drop: ["ALL"]`、`seccompProfile` 与资源 `limits`。
   Kubesec 支持输出机器可读 JSON（含 `score` 与 `scoring.critical` / `scoring.advise`），非常适合在 CI 门禁中设定“得分必须大于 0”的硬门槛：

```json
{
  "object": "Deployment/bad-web.default",
  "valid": true,
  "score": -30,
  "message": "Failed with a score of -30 points",
  "scoring": {
    "critical": [
      { "id": "Privileged", "selector": "containers[] .securityContext .privileged == true", "points": -30 }
    ],
    "advise": [
      { "id": "ReadOnlyRootFilesystem", "selector": "...", "points": 1 }
    ]
  }
}
```

3. **KubeLinter（可定制策略审查器）**：由 StackRox（现 Red Hat）开源，聚焦 Kubernetes YAML（包括 Helm 渲染结果与部分 Dockerfile）的**安全与生产最佳实践规则检查**。相比 Kubesec 偏向安全打分，KubeLinter 内置规则更贴近日常可靠性与安全基线——例如检查缺失 `livenessProbe`/`readinessProbe`、未设 CPU/内存 `requests`/`limits`、可写根文件系统、非必要 `env` 暴露、敏感 `hostPath`、Service 选择器悬空等，并支持通过 `.kube-linter.yaml` 灵活开启或豁免规则，误报可控性极高：

```yaml
# .kube-linter.yaml 示例：按团队基线显式启停检查项
checks:
  doNotAutoAddDefaults: false
  include:
    - "run-as-non-root"
    - "no-read-only-root-fs"
    - "drop-net-raw-capability"
  exclude:
    - "unset-memory-requirements"   # 仅示例：若某测试命名空间暂不强制，需评审后记录原因
```

### 16.4.2 横向对比与 CI 组合拳选型指南

| 工具 | 镜像 CVE | 密钥泄露 | Dockerfile 审计 | K8s YAML 审计 | 输出形态 / 核心定位 |
|:---|:---:|:---:|:---:|:---:|:---|
| **Trivy** | ✅ 强 | ✅ 支持 | ✅ 支持（`config`） | ✅ 支持（`config`） | 漏洞列表 + SBOM + IaC 统一扫描，**综合首选** |
| **Kubesec** | ❌ | ❌ | ❌ | ✅ 专精 | **定量安全风险评分**（负分/正分）与加固建议 |
| **KubeLinter** | ❌ | ❌ | ✅ 支持 | ✅ 专精 | 可扩展最佳实践规则检查，适合**团队统一规范** |
| **OPA / Checkov**（延伸） | ❌ | 部分支持 | ✅ 支持 | ✅ 支持 | 企业多云统一策略即代码（Terraform/K8s/CI 跨平台） |

**选型理由与一句话决策逻辑**：如果只能装一个工具，**无脑选 Trivy**（覆盖面最全，同时解决镜像 CVE、SBOM、秘密泄露与配置缺陷）；在 CKS 备考与企业落地时，建议组合出**“静态分析三件套”**：CI 阶段用 **KubeLinter** 把关可靠性与团队 YAML 规范，用 **Kubesec** 做工作负载安全风险定量准出，用 **Trivy** 负责镜像漏洞扫描、密钥检查与 SBOM 生成——对应实验演练见 [实验 16](../manual/16-supply-chain-security.md) Lab 1 与 Lab 3。

---

## 16.5 保护制品准入与镜像签名验证

静态扫描管的是 CI 流水线里的“应该”，但如果某个运维人员跳过 CI 直接在终端执行 `kubectl run test --image=docker.io/evil/miner:latest`，前面所有扫描都会被彻底绕过。因此必须回到 `kube-apiserver` 的准入控制层（衔接 [第 13 章](ch13-admission-and-container-security.md)），把**“仅允许受信任仓库、禁止可变标签、验证数字签名”**写成硬性准入门禁。

### 16.5.1 经典 CKS 必考：`ImagePolicyWebhook` 架构与完整机制

`ImagePolicyWebhook` 是 `kube-apiserver` 内置的一个特殊准入插件。与完全在进程内执行的 `PodSecurity` 不同，它自身不写任何业务校验逻辑，而是把每个待创建/更新 Pod 中的容器镜像列表打包成一个 **`ImageReview`（`imagepolicy.k8s.io/v1alpha1`）** JSON 请求，通过 **HTTPS（推荐双向 TLS mTLS）** 发送给外部的策略校验服务（Webhook 后端），再依据返回结果决定放行还是拒绝。

```mermaid
sequenceDiagram
    actor User as 开发者 / CI
    participant API as kube-apiserver\n（ImagePolicyWebhook）
    participant WH as 外部策略 Webhook\n（HTTPS mTLS）
    participant ETCD as etcd

    User->>API: kubectl apply -f pod.yaml
    API->>API: 认证 → 授权 → Mutating 准入
    API->>WH: POST ImageReview (spec.containers[].image)
    alt Webhook 正常可达
        WH-->>API: 200 OK (status.allowed: true/false, reason)
        alt allowed == true
            API->>ETCD: 持久化 Pod 对象
            API-->>User: 201 Created
        else allowed == false
            API-->>User: 403 Forbidden (附带 reason)
        end
    else Webhook 超时 / 不可达
        Note over API: 依据 defaultAllow 策略兜底
        API-->>User: defaultAllow: false → 拒绝请求（Fail-Closed）
    end
```

> 读图要点：**`defaultAllow: false` 是 CKS 考场与高敏生产的核心安全开关（Fail-Closed，故障闭锁）**。它表示“一旦外部 Webhook 失联或返回异常，宁可拒绝创建新 Pod，也绝不盲目放行未知镜像”；相反，`defaultAllow: true`（Fail-Open）在后端宕机时会放行一切镜像，虽然保住了业务可用性，但相当于直接拆掉了安全门。

要让 `ImagePolicyWebhook` 在 `kubeadm` 集群中正确生效，**缺一不可地依赖三处联动配置**：

1. **`admission_config.yaml`（准入插件总配置文件）**：声明 `ImagePolicyWebhook` 插件指向哪个 `kubeconfig`，并设定缓存时长与故障兜底策略：

```yaml
apiVersion: apiserver.config.k8s.io/v1
kind: AdmissionConfiguration
plugins:
  - name: ImagePolicyWebhook
    configuration:
      imagePolicy:
        kubeConfigFile: /etc/kubernetes/admission/webhook-kubeconfig.yaml
        allowTTL: 50         # 放行结果缓存秒数（降低 Webhook 压力）
        denyTTL: 50          # 拒绝结果缓存秒数
        retryBackoff: 500    # 请求失败重试退避时间（毫秒）
        defaultAllow: false  # Fail-Closed：后端不可达时拒绝创建 Pod
```

2. **`webhook-kubeconfig.yaml`（连接外部 Webhook 的 mTLS 配置）**：以标准 `kubeconfig` 格式描述后端 HTTPS 地址、服务端 CA 根证书与 `kube-apiserver` 访问后端时出示的客户端证书：

```yaml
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
```

3. **`/etc/kubernetes/manifests/kube-apiserver.yaml`（控制面静态 Pod 清单）**：
   - 在 `--enable-admission-plugins=` 参数列表中追加 **`ImagePolicyWebhook`**（保留原有 `NodeRestriction` 等默认插件！）；
   - 新增 `--admission-control-config-file=/etc/kubernetes/admission/admission_config.yaml`；
   - 在 `volumeMounts` 和 `volumes` 中以 **`readOnly: true`** 挂载宿主机 `/etc/kubernetes/admission` 目录，确保静态 Pod 容器内能读到全部配置与证书文件。

> **关键细节**：`kube-apiserver` 会对 `ImageReview` 返回的 `status.allowed` 做判断。哪怕只是配置了 `defaultAllow: false` 且故意指向一个不存在的或返回拒绝的后端，整个集群所有**新建或更新的 Pod**都会立刻被拦截。因此修改静态 Pod 清单前**务必备份原文件**！

`kube-apiserver` 发出的 `ImageReview` 请求与后端应答结构极为精简：

```json
// 请求（kube-apiserver → 外部 Webhook）
{
  "apiVersion": "imagepolicy.k8s.io/v1alpha1",
  "kind": "ImageReview",
  "spec": {
    "containers": [{ "image": "docker.io/library/nginx:latest" }],
    "namespace": "default"
  }
}
```

```json
// 响应（外部 Webhook → kube-apiserver）
{
  "apiVersion": "imagepolicy.k8s.io/v1alpha1",
  "kind": "ImageReview",
  "status": {
    "allowed": false,
    "reason": "禁止使用 :latest 可变标签，请改用受信任仓库与固定版本/摘要"
  }
}
```

### 16.5.2 现代替代方案对比：`ImagePolicyWebhook` vs CEL vs Kyverno

在 Kubernetes v1.38 时代，如果你只想实现“允许镜像仓库白名单 + 禁用 `:latest` 标签”，**不再强烈建议生产新建集群去维护一套沉重且单点风险极高的外部 `ImagePolicyWebhook`**。三种准入机制的清晰对比如下：

| 对比维度 | `ImagePolicyWebhook` | `ValidatingAdmissionPolicy`（CEL，GA） | Kyverno `verifyImages`（外部策略引擎） |
|:---|:---|:---|:---|
| **执行位置** | 外部 HTTPS Webhook | **`kube-apiserver` 进程内** | 集群内独立 Webhook 控制器 |
| **配置侵入性** | 需改控制面启动参数 + 挂载证书 | **零侵入**（纯声明式 K8s API 资源） | 部署 Helm Chart，无需改 `kube-apiserver` |
| **镜像仓库白名单 / 禁 `:latest`** | ✅ 支持 | ✅ **原生支持、极低延迟、零死锁风险** | ✅ 支持 |
| **Cosign 加密签名验签** | ✅（需自行编写后端） | ❌ 不支持（CEL 无法发起外部网络/验签） | ✅ **开箱即用**（含自动把 tag 改写为 `@sha256`） |
| **粒度与灰度** | 全局生效（无内置 namespace 选择器） | 灵活 `matchConstraints` + `Warn`/`Audit`/`Deny` | 灵活命名空间/标签排除 + `PolicyReport` |
| **定位建议** | **CKS 考场必会经典考点**；存量老系统维护 | **生产纯白名单/禁 `:latest` 规则首选** | **生产全链路 Cosign 验签与供应链治理首选** |

**选型理由与一句话决策逻辑**：备考 CKS 必须亲手配通 `ImagePolicyWebhook`；在真实 v1.38 生产集群中，**仓库白名单与标签校验优先交给进程内零故障面的 CEL `ValidatingAdmissionPolicy`**，而**密码学级别的 Cosign 签名与 SBOM/Provenance 证明核验则交给 Kyverno `verifyImages`**。两者各司其职，且在 [实验 16](../manual/16-supply-chain-security.md) Lab 4 中都有对照实操。

下面分别展示 CEL 原生白名单与 Kyverno `verifyImages` 验签的核心结构：

```yaml
# 现代方案 A：CEL ValidatingAdmissionPolicy（仅需 K8s 原生资源，零外部依赖）
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: restrict-image-registry-and-tag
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
          c.image.startsWith('registry.corp.internal/') &&
          !c.image.endsWith(':latest'))
      message: "仅允许拉取 registry.corp.internal/ 仓库镜像，且禁止使用 :latest 标签"
```

```yaml
# 现代方案 B：Kyverno ClusterPolicy（verifyImages 验证 Cosign 公钥签名并强制解析摘要）
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata:
  name: verify-cosign-signature
spec:
  validationFailureAction: Enforce
  rules:
    - name: check-image-signature
      match:
        any:
          - resources:
              kinds: ["Pod"]
              namespaces: ["prod"]
      verifyImages:
        - imageReferences: ["registry.corp.internal/*"]
          mutateDigest: true
          attestors:
            - entries:
                - keys:
                    publicKeys: |-
                      -----BEGIN PUBLIC KEY-----
                      <此处填入 cosign.pub 公钥内容>
                      -----END PUBLIC KEY-----
```

### 16.5.3 Sigstore / Cosign 签名与验签原理

白名单只能确保“镜像来自我们的私有仓库”，却挡不住“仓库账号被盗或 CI 被篡改后推上来的伪造镜像”。**Sigstore** 社区的 **Cosign** 工具已成云原生镜像签名的事实标准，它最大的工程突破是把签名本身作为 **OCI Artifact** 存在镜像仓库旁边（无需另建签名数据库），并且支持两种信任模型：

1. **密钥对模式（Key-pair Signing）**：
   - 使用 `cosign generate-key-pair` 生成私钥（`cosign.key`）和公钥（`cosign.pub`），或直接引用云端 KMS / Vault 托管密钥（如 `awskms://`、`gcpkms://`）；
   - CI 流水线用私钥对镜像**不可变摘要（`@sha256:...`）**签名并推送签名附件；
   - 验签侧（`cosign verify --key cosign.pub` 或 Kyverno 策略）只需持有公钥即可验证完整性与来源。适合**离线内网、私有集群与 CKS 实验环境**。
2. **无密钥模式（Keyless OIDC Signing）**：
   - 传统密钥对的最大痛点是“**长期私钥怎么保管、泄露了怎么办、谁负责轮换**”。无密钥模式彻底消灭了长期静态私钥：

```mermaid
flowchart LR
    ci["CI 构建任务\n（如 GitHub Actions）"] -->|"1. 申请 OIDC Identity Token"| oidc["身份提供方 IdP\n（GitHub / GitLab / Google）"]
    ci -->|"2. Token 换取 10 分钟短期证书"| fulcio["Fulcio\n（Sigstore 短期 CA）"]
    fulcio -->|"3. 用内存临时密钥签镜像摘要"| reg[("OCI 仓库\n（镜像 + 签名附件）")]
    ci -->|"4. 写入不可篡改存证"| rekor[("Rekor\n（透明审计日志）")]
    verify["准入验签器\n（Cosign / Kyverno）"] -. "核对证书身份\n与 Rekor 时间戳" .-> reg
    verify -. "确认签名发生于\n证书有效期内" .-> rekor

    style ci fill:#E8F4FD,stroke:#4A90D9
    style fulcio fill:#FFF3E0,stroke:#E08A3C
    style rekor fill:#FFF3E0,stroke:#E08A3C
    style reg fill:#E8F8E8,stroke:#5BA85B
    style verify fill:#F5F5F5,stroke:#666666
```

> 读图要点：**短期证书过期后为什么签名依然长期有效？** 关键就在 **Rekor 透明日志**：签名发生的那一刻，Fulcio 签发的短期证书尚未过期，而签名事件和时间戳被写入了只追加、密码学防篡改的 Rekor 日志中。后续验签只需同时确认“签发者 OIDC 身份匹配预期仓库/工作流”且“Rekor 日志证明签名发生在该短期证书有效期内”。

> **关键细节**：无论是密钥对还是无密钥模式，**务必对 `image@sha256:...` 摘要执行签名，而非对 `:tag` 签名**；否则签名后标签若发生偏移，验签语义就会失真。

---

## 16.6 真实生产排障微案例

!!! failure "真实生产排障微案例 1：`ImagePolicyWebhook` 后端不可达且 `defaultAllow: false` 引发全集群 Pod 无法创建"
    - **现象**：某团队在控制面启用 `ImagePolicyWebhook` 并严格配置 `defaultAllow: false` 两天后，凌晨后端校验服务因证书续期失败崩溃，值班告警瞬间爆发：所有业务 Deployment 滚动更新与节点扩容的新 Pod 全部卡在创建失败，报错 `Internal error occurred: failed calling webhook ... connection refused`（或 `x509: certificate has expired`），甚至 `kube-system` 中重启的 CoreDNS Pod 也无法重新创建。
    - **排查证据链**：
      1. 在控制面查看 `kube-apiserver` 日志（`crictl logs <apiserver-cid>`），发现高频 `imagepolicywebhook` 超时/连接拒绝/TLS 校验失败记录；
      2. 检查 `/etc/kubernetes/admission/admission_config.yaml` 确认 `defaultAllow: false` 生效（处于 Fail-Closed 锁死态）；
      3. 访问后端 Webhook 地址并执行 `openssl x509 -noout -dates` 检查证书，确认服务端证书过期且后端服务未部署多副本高可用。
    - **根因**：① 外部 Webhook 单点部署且缺少证书到期监控；② 将非核心策略检查放在了**没有故障豁免且影响全集群系统组件**的 `ImagePolicyWebhook` 路径上。
    - **修复与防复发**：① 应急恢复后端服务与有效证书（若需立刻止损，可在控制面备份后暂时移除或修正 `admission_config.yaml` 触发 `kube-apiserver` 重载，但需在变更记录中明确安全风险并在修复后立刻恢复）；② 后端至少 2 副本跨节点部署并接入 `cert-manager` 自动轮换 + Prometheus 监控；③ **架构演进**：纯仓库白名单与禁 `:latest` 策略迁移至进程内零外部依赖的 **CEL `ValidatingAdmissionPolicy`**，从根源消除 Webhook 锁死控制面的隐患。

!!! failure "真实生产排障微案例 2：Trivy 全量阻断 CI 引发的“告警风暴”与误报处置"
    - **现象**：安全团队为全公司流水线统一加上 `trivy image --severity HIGH,CRITICAL --exit-code 1`，上线第一天超过 70% 的业务微服务构建全部失败，甚至连刚从官方拉取的最新基础镜像也报出数十个 `HIGH` 漏洞，开发团队群情激愤要求“直接关掉扫描”。
    - **排查证据链**：
      1. 抽检其中一个阻断项，发现漏洞位于基础镜像 Debian 的某个底层工具库，且 `Status` 字段明确标记为 `will_not_fix` / `affected`（上游尚无修复版本）；
      2. 另一批报警来自 Go 二进制镜像，但业务代码中实际并未引入受影响的调用路径；
      3. 查看构建日志，发现基础镜像半年未重建，且 CI 缓存了陈旧的基础镜像层。
    - **根因**：**缺乏分级治理流程**——把“尚无补丁的漏洞”“业务不可达的库漏洞”和“有现成补丁的严重漏洞”混为一谈，用一刀切 CI 阻断替代了风险管理。
    - **修复与防复发**：① CI 硬阻断先收敛为 `--severity CRITICAL --ignore-unfixed`（只卡有现成补丁的严重漏洞），`HIGH` 与未修复项推送至安全大盘按 SLA 跟踪；② 定期自动触发基础镜像周度 Rebuild 并切换 Distroless 砍掉无用 OS 包；③ 建立带**负责人、理由与过期时间（TTL）**的 `.trivyignore` / VEX 评审机制，禁止永久静默忽略。

!!! info "排障关联"
    遇到镜像拉取失败（`ImagePullBackOff` / `ErrImagePull`）、私有仓库 `imagePullSecrets` 缺失、准入策略拒绝或控制面静态 Pod 修改后 `kubectl` 失联等故障时，请结合 [第 20 章《故障排查与可靠性工程》](ch20-troubleshooting-and-reliability.md) 的五层排障方法论逐层定位。

---

## 16.7 实验演练指引

本章所有核心工具与准入机制均在 [实验 16“容器与软件供应链安全实战”](../manual/16-supply-chain-security.md) 中提供完整自包含实操：

| 实验编号 | 主题 | 级别 | 对应本章知识点 |
|:---:|:---|:---:|:---|
| Lab 1 | 使用 Trivy 扫描容器镜像漏洞与 K8s 清单配置缺陷 | 必做 | §16.4 Trivy `image` / `config` 与替换含高危 CVE 镜像 |
| Lab 2 | 生成与检索软件物料清单 SBOM（Syft 与 Trivy） | 必做 | §16.3 SPDX / CycloneDX 生成、`jq` 组件检索与 `trivy sbom` |
| Lab 3 | 使用 Kubesec 与 KubeLinter 执行静态安全审计与修复 | 必做 | §16.2 Dockerfile 反模式、§16.4 Kubesec 评分与 KubeLinter 整改 |
| Lab 4 | 配置 ImagePolicyWebhook 准入插件与镜像仓库白名单 | 必做 | §16.5.1 三文件联动、`defaultAllow: false` 验证 + CEL 现代对照 |
| Lab 5 | 使用 Cosign 进行镜像签名、验签与 `@sha256` 摘要锁定（推荐） | 推荐 | §16.2.3 摘要锁定、§16.5.3 Cosign 密钥对签名验签与 `registry:2` |

---

## 本章小结

- **供应链全景（SLSA）**：容器安全不止于运行期隔离，必须覆盖“构建 → 扫描 → SBOM → 签名 → 准入 → 运行”全链路，且每一环均以**不可变 `@sha256` 摘要**作为信任锚点。
- **最小化镜像攻击面**：采用多阶段构建 + `distroless`/`scratch`、移除 Shell 与下载器、使用非 root 数字 UID（如 `65532:65532`）、用 `COPY` 与 BuildKit Secret 挂载取代 `ADD` 远端 URL 和 `ENV`/`ARG` 硬编码密钥。
- **SBOM 与漏洞治理**：SPDX 偏许可证合规与 K8s 发版生态，CycloneDX 偏 AppSec 与 VEX；将 SBOM 与扫描解耦（`trivy sbom`），可在新 CVE 爆发时秒级溯源爆炸半径。
- **静态分析三件套**：`Trivy`（镜像 CVE + 密钥 + SBOM + IaC 综合扫描）、`Kubesec`（K8s 清单定量风险打分）、`KubeLinter`（可扩展安全与可靠性规范检查）。
- **制品准入与签名验签**：CKS 必会 `ImagePolicyWebhook` 三文件联动与 `defaultAllow: false`（Fail-Closed）行为；生产中纯白名单/禁 `:latest` 优先用进程内 **CEL `ValidatingAdmissionPolicy`**，全链路密码学验签用 **Cosign / Sigstore**（密钥对或无密钥 OIDC）配合 **Kyverno `verifyImages`**。

> **衔接下一章**：镜像干净、签过名、合法通过准入，并不代表零日漏洞不会在运行期被利用——[第 17 章《运行时威胁检测、审计溯源与应急取证》](ch17-runtime-security-and-forensics.md) 将带你部署 Falco（eBPF 内核监控）、容器不可变性加固、宿主机应急取证工具箱与 API Server 审计日志 `jq` 溯源，完成 CKS 安全纵深防御的最后一块拼图。

---

## 思考题

1. 为什么在 Dockerfile 中先执行 `COPY .env /app/.env`，构建完成后再执行 `RUN rm -f /app/.env` 依然会导致密钥泄露？应当如何正确处理构建期敏感凭据？

    ??? success "查看参考答案"
        OCI 镜像采用分层文件系统（UnionFS）存储，后续 `RUN rm` 只是在**新镜像层**写入删除标记（whiteout），并不会从前序层中擦除 `.env` 文件内容；任何拉取该镜像的人都可以解包底层 Blob 完整还原秘密。正确做法：① 将 `.env` 等敏感文件加入 `.dockerignore`；② 若构建期间确实需要临时认证（如拉取私有依赖），使用 BuildKit Secret 挂载（`RUN --mount=type=secret,id=...`），确保凭据绝不落盘进镜像层；③ 运行期凭据通过 Kubernetes Secret 或 External Secrets Operator（ESO）注入。

2. 从安全角度看，使用 `distroless/static:nonroot` 作为生产终态镜像比 `ubuntu:24.04` 有哪些核心优势？如果线上容器没有 Shell，排查问题怎么办？

    ??? success "查看参考答案"
        核心优势有三点：① **极小攻击面与更少 CVE**——剥离了上百个无关操作系统包，大幅降低扫描噪音与暴露风险；② **断绝攻击者“就地取材”**——容器内没有 `/bin/sh`、`curl`、`wget`、`apt` 等工具，即便业务出现 RCE 也难以拉起交互壳或下载外源木马；③ **默认非 root 数字 UID（`65532`）**，天然满足 `runAsNonRoot: true` 与 PSA `restricted` 基线。无 Shell 排障可通过 Kubernetes 原生 **临时调试容器（`kubectl debug`）** 附加独立排障镜像进入目标进程命名空间，既保住生产镜像纯净又满足排障需要。

3. 同样是生成软件物料清单（SBOM），SPDX 与 CycloneDX 在定位上有什么核心差异？为什么生产上强调“保存静态 SBOM 后再做 `trivy sbom` 复查”，而不是只保存一次镜像扫描报告？

    ??? success "查看参考答案"
        SPDX（Linux Foundation / ISO 5962）早期侧重**开源许可证合规与法务审计**（Kubernetes 上游发版采用 SPDX）；CycloneDX（OWASP）从设计之初面向**应用安全（AppSec）**，原生支持 **VEX**、依赖关系图谱、CBOM/ML-BOM 等扩展。只保存某天的扫描报告在次日新 CVE 披露时即刻过期；保存静态 SBOM 则把“成分清单”与“漏洞情报”彻底解耦，新 CVE 爆发时只需拿最新漏洞库匹配已存 SBOM（如 `trivy sbom`），无需重新拉取和解包成百上千个镜像即可秒级定位受影响服务。

4. `Trivy`、`Kubesec` 与 `KubeLinter` 三者各自解决什么问题？为什么只跑 `Trivy` 镜像漏洞扫描不足以保障工作负载安全？

    ??? success "查看参考答案"
        `Trivy` 是全能扫描器，强于容器镜像 OS/语言依赖 CVE、硬编码密钥、SBOM 与 IaC（Dockerfile/YAML）扫描；`Kubesec` 专注为 Kubernetes 工作负载清单做**定量安全风险评分**（负分高危项与正分加固建议）；`KubeLinter` 专注 YAML/Dockerfile 的**可定制最佳实践规则检查**（兼顾安全性与可靠性，如探针、资源限制、只读根）。只扫镜像 CVE 无法阻止危险部署配置——哪怕镜像本身零漏洞，只要清单里开了 `privileged: true`、`hostPID: true` 或挂载宿主机敏感路径，容器依然能危及整台节点。

5. 启用 `ImagePolicyWebhook` 且设置 `defaultAllow: false` 时，如果外部校验服务崩溃，集群会出现什么现象？如果今天让你在 Kubernetes v1.38 新集群里只实现“允许仓库白名单 + 禁用 `:latest`”，你会怎么选型？

    ??? success "查看参考答案"
        当 `defaultAllow: false`（Fail-Closed）且 Webhook 后端不可达或 TLS 证书失效时，`kube-apiserver` 会拒绝集群内**所有新建或更新的 Pod 请求**（包括业务扩容滚动更新与重启重建的系统组件 Pod，如 CoreDNS），造成严重可用性故障。在 Kubernetes v1.38 新集群中，若仅需实现“仓库白名单 + 禁 `:latest`”，应优先选择进程内原生 **CEL `ValidatingAdmissionPolicy`**（零网络依赖、零证书运维、零外部锁死风险、按命名空间灵活灰度）；只有需要密码学验签（Cosign/Notary）或自动修改摘要时，才引入高可用部署的 **Kyverno `verifyImages`**。

6. 为什么说 Sigstore / Cosign 签名必须绑定**镜像不可变摘要（`@sha256:...`）**而不是可变标签（`:v1.0`）？无密钥 OIDC 模式下，Fulcio 短期证书很快过期，为什么几个月后验签依然能通过？

    ??? success "查看参考答案"
        标签（Tag）是仓库里可被随时改写覆盖的指针；若仅签在 `:v1.0` 上，仓库内容变更或恶意替换后签名语义将失去唯一约束，而 `@sha256:...` 是内容寻址的密码学指纹，任何 1 比特篡改都会使摘要失效。无密钥 OIDC 模式依赖 **Rekor 不可篡改透明审计日志**：CI 在构建瞬间用短期 OIDC 身份向 Fulcio 申请约 10 分钟有效的短期证书完成签名，并把签名与时间戳写入只追加的 Rekor 日志；日后验签时只要确认“身份符合预期”且“Rekor 证明签名发生在该短期证书有效期内”，即便证书早已过期，签名依旧长期可信。

!!! tip "CKS / CKAD 考点标注"
    - **CKS 域 5（Supply Chain Security，权重 20% —— 全部 4 项考点 100% 覆盖）**：
      1. **Minimize base image footprint**：多阶段构建、Distroless / Scratch、移除 Shell/包管理器、数字非 root UID、消除 Dockerfile 安全反模式；
      2. **Secure your supply chain**：允许镜像仓库白名单（`ImagePolicyWebhook` 三文件配置与 `defaultAllow: false` + 现代 CEL 对照）、Cosign 镜像签名与 `@sha256` 摘要校验；
      3. **Minimize external vulnerabilities / Static analysis of user workloads**：`Kubesec`、`KubeLinter` 与 `Trivy config` 审查工作负载 YAML 和 Dockerfile；
      4. **Scan images for known vulnerabilities**：`Trivy image` 扫描高危/严重 CVE、定位并升级运行含漏洞镜像的 Pod，以及使用 `bom` / `syft` / `trivy` 生成 SBOM。
    - **CKAD 域 1（Application Design and Build，权重 20%）**：安全精简的 Dockerfile 构建、不可变镜像标签/摘要选择与 `imagePullPolicy` 协同。
