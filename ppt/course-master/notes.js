"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到 Kubernetes 容器云原生实战课程 v4.0。先交个底，咱们这门课不是照着文档念命令的速成班，而是完成了一次彻底的“一核三轨”重构：一套课程把 CKA、CKAD 和 CKS 三张硬核认证拧成一条完整的工程链路。全书共 26 章深度教材、8 大模块、23 本 1:1 编号对齐的实验手册，累计 130 个可动手验证的 Lab，再配上大家眼前这套现代授课课件。\n\n我们整套版本基线全面对齐生产前沿：核心是 Kubernetes v1.38.0，容器运行时用的是 containerd v2.4.x 并强制开启 SystemdCgroup = true，网络插件是 Calico v3.32.4，南北向流量主线采用 Envoy Gateway v1.10.0 的 Gateway API，同时引入仍在积极维护的轻量 Traefik 承载 Ingress 加 TLS 实操以覆盖考纲，包管理升级到了 Helm v4.3.3，镜像构建采用独立守护进程 nerdctl 加 buildkitd 并附 docker 等价对照。\n\n不管你是准备冲刺 CKA 集群管理、CKAD 应用交付，还是进阶攻克 CKS 安全专家，跟着“Core + 目标轨道”的认证标签推进，都不会走弯路。接下来我们用两页目录，鸟瞰一下 26 章 8 大模块的完整地图。",

  "slide-02":
    "上半页展示的是模块一到模块四，共第 1 章到第 13 章，重点解决“构建好、装得起、跑得稳、管得住”。第 1 章除了容器内核原理，还新增了 Dockerfile、多阶段构建、非 root 极简镜像与 nerdctl 加 buildkitd 实操，严格对齐实验 01；第 2 章讲声明式 API 和控制循环，不设独立手册；第 3 章用 kubeadm 搭出三节点 v1.38 集群，并新增了 CKS 必考的二进制 sha512sum 校验，对应实验 03。\n\n第 4 到第 8 章沿应用交付主线展开：Pod 与四大多容器设计模式、工作负载控制器与原生蓝绿金丝雀发布、高级调度策略、HPA 与原地垂直扩缩、ConfigMap 原子热更新与 Secret，一一对应实验 04 到实验 08。第 9 和第 10 章把原来过重的网络章拆成了清晰的两章：第 9 章专讲内部网络、Service 与 CoreDNS，第 10 章专讲 Gateway API、Traefik Ingress TLS、NetworkPolicy 与阻断 169.254.169.254 节点元数据服务。\n\n第 11 章攻克 CSI 持久化存储与 local-path 动态供应，第 12 和第 13 章打下安全基础——认证授权、ServiceAccount 最小权限、PSA 与原生 CEL 准入控制。下面翻到下半页，看看硬核的 CKS 进阶与综合冲刺篇。",

  "slide-03":
    "下半页是模块五到模块八，第 14 章到第 26 章。模块五是全新的 CKS 安全专家进阶篇：第 14 章集群安全加固与 kube-bench CIS 合规，第 15 章宿主机减面、AppArmor、Seccomp、gVisor 沙箱与 Istio mTLS / Calico WireGuard 加密，第 16 章容器供应链安全——Trivy、SBOM、Kubesec、KubeLinter、ImagePolicyWebhook 与 Cosign 验签，第 17 章则是 Falco modern eBPF 运行时检测、节点取证与审计日志 jq 溯源。四章严格对应实验 14 到 17。\n\n模块六切入运维与救火：第 18 章集群维护、v1.37 到 v1.38 升级、etcd 灾备与 API 弃用迁移，第 19 章可观测性（实验 19 为整章可选），第 20 章则是 CKA 占比高达 30% 的五层排障与可靠性工程。模块七把应用交付和平台扩展彻底解耦：第 21 章聚焦 Helm v4 与 Kustomize，第 22 章独立成章讲 CRD、Operator 与 Argo CD GitOps。\n\n模块八全面收口：第 23 章 WordPress 企业级综合实战新增了安全合规验收；第 24 章是选修的云原生 AI 算力与异构调度专题（DRA 与 Gang Scheduling）；最后第 25 章是 CKA 与 CKAD 双证冲刺指南，第 26 章是全新的 CKS 安全专家考试指南与攻防速查。",

  "slide-04":
    "正式开讲前，我把整套 v4.0 课程的目标浓缩成一句话：装得起、看得懂、排得了、守得住。装得起是能搭出高可用生产底座，看得懂是面对复杂清单和平台状态立刻映射出控制循环，排得了是顺着五层排障框架精准定位根因，守得住是把从构建供应链到运行时取证的纵深防御练成肌肉记忆。\n\n全套课程 23 本实验手册、130 个 Lab 分为必做 84 个、推荐 36 个和可选进阶 10 个，且章节号和实验号严格 1:1 对应，再也不用担心“看第几章找第几号实验”的错位烦恼。时间紧凑的同学先把必做 Lab 全部敲通，再按自己目标认证——CKA、CKAD 或 CKS——去定向刷对应的强化实验。\n\n工具版本会演进，今天是 Kubernetes v1.38、Envoy Gateway v1.10、Helm v4.3，明天还会有新秀，但声明式思维、零信任安全边界和证据链排障方法论永远不会过时。祝大家学习顺利，一把拿下 CKA、CKAD 与 CKS 认证，咱们正式进入第 1 章！"
};
