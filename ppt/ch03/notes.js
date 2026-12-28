"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到第 3 章，集群安装与配置。上一章我们在白板上把 Kubernetes 的架构图纸画得明明白白，这一章我们要亲手把图纸变成三台 Ubuntu 24.04 服务器上真实运转的集群。\n\n在动手之前先跟大家对齐一下这套课的讲法：今天在课堂上，我把核心原理、架构规划和踩坑根因讲透，具体敲的每一条命令都整理在配套的实验 01 手册里。另外，屏幕上写的是教材基线，我们在 2026 年 12 月最新实测的 GCP 三节点环境里，已经完整跑通了 Kubernetes v1.38.0、containerd v2.4.3 和 Calico v3.32.4，今天我也会把实测新坑一并讲给大家。这一章直接对应新版 CKA 域 1，占 25% 最高权重，我们正式开始。",

  "slide-02":
    "我们先用半分钟扫一眼这一章的八个学习目标，它们其实串成了一条完整的装机工程流水线。\n\n前两条是动手之前的拍板决策：为什么选 kubeadm，以及形态、版本、网段、内核前置这四件大事背后的底层逻辑；中间第三到第六条是装机的硬核技术底座，从 containerd 运行时、kubeadm init 七步初始化，到工作节点安全入群和 Calico 网络打通；最后两条是落地闭环，包括国内环境镜像拉取怎么系统突围、装完怎么做四层验收，以及为什么一装好就要立刻演练 etcd 备份。\n\n我的经验是，只要先把这八件事的原理想透再去敲命令，后面遇到报错你的排查速度至少能快十倍。下面我们进入 3.1 节，先解决第一个选型问题。",

  "slide-03":
    "进入 3.1 节，安装方式的抉择。每次讲到这里，台下总有同学举手问我：老师，现在公司上云都在用 EKS、GKE 或者阿里云 ACK，点两下鼠标集群就出来了，咱们课上为什么还要费劲用 kubeadm 一台一台手动装？\n\n道理特别简单，就像学开车一样，平时开自动挡确实省心，但如果你想懂变速箱原理、想自己考过驾照，就必须把底盘和离合器摸清楚。云托管服务把控制面做成了一个大黑盒，你根本看不到证书、静态 Pod 和 etcd 是怎么自举起来的，真出故障除了提工单几乎束手无策；而且 CKA 考场直接就拿 kubeadm 考你初始化、扩容和升级。我们翻到下一页，把三种主流部署方式放一起对比看看。",

  "slide-04":
    "大家看屏幕上这张对比表，我在生产里选型从来不搞一刀切，而是看你当下处在什么场景。\n\n如果你在企业里做业务上云、团队运维人手又紧，优先买 EKS、GKE 或 ACK 这类云托管服务，控制面的高可用、证书轮换、etcd 维护全交给云厂商兜底，这是最划算的商业选择。如果你只是在自己笔记本上写代码、跑 CI 流水线验证 YAML，那就用 kind、minikube 或 k3s，几秒钟拉起一个轻量环境，省内存又省时间，但别拿 k3s 的经验直接去套 CKA，因为 k3s 把默认存储、网络和打包方式全换掉了。\n\n只有当你既要彻底吃透底层原理，又要在私有化机房自建生产或者冲刺 CKA 时，官方标准工具 kubeadm 才是最佳答案。它把第 2 章讲过的 apiserver、etcd、kubelet、CoreDNS 原汁原味地摆在你面前，每一步都透明可控。定好了工具，别急着装软件，我们进 3.2 节先做装前规划。",

  "slide-05":
    "到了 3.2 节，这一节是老手和新手真正的分水岭。新手拿到三台机器，习惯直接复制网上的脚本一顿猛敲，结果装到一半不是网段打架就是 swap 报错，甚至半夜系统自动升级把集群拉崩；而有经验的架构师动手前一定会先在纸上拍板四件事。\n\n这四件事就是屏幕上列出来的：集群形态与资源怎么配、组件版本怎么锁定、三个网段怎么划界线，以及每台节点的内核环境怎么调优。这就好比盖房子前必须先把地基图和水电管网图画死，等墙都砌好了才发现水管和电线撞在一起，那就只能砸墙重来。接下来我们先看前两件事，形态选型与版本策略。",

  "slide-06":
    "先看上半部分的集群形态。单节点虽然能跑起来体验命令，但你根本练不了跨节点调度、反亲和打散和节点驱逐；而生产环境为了消除单点，控制面至少要 3 台配负载均衡。所以咱们这门课选了 1 台控制面加 2 台工作节点的黄金 3 节点形态，既控制了实验成本，又能覆盖真实的跨机网络和故障演练。硬件上每台 2 核 2G 只是能跑起来的底线，如果想顺畅跑完后面 14 个实验特别是 HPA 压测，强烈建议每台给到 4 核 8G 配 SSD，而且节点之间内网必须低延迟互通。\n\n再看下半部分的版本铁律。我们最新 2026 年 12 月在 GCP 实测的基线是 Kubernetes v1.38.0、containerd v2.4.3、Calico v3.32.4，七层网关后面实验 07 会装 Envoy Gateway v1.10.0，原来的 ingress-nginx 已经于 2026 年 3 月退役了。装完 kubelet、kubeadm、kubectl 三件套后，务必立刻执行 apt-mark hold 把它们锁死！我在真实生产里见过最冤的事故，就是一台节点没锁包，Ubuntu 无人值守更新半夜悄悄把 kubelet 升了个小版本，直接把节点干失联了。记住版本偏斜窗口最多允许控制面比工作节点高 1 个次版本，新装集群一定要全员对齐，后续升级也严禁跳版本。下面我们看最容易埋雷的网段规划。",

  "slide-07":
    "这张表大家一定要多看两眼，我在一线排障时见过太多因为网段规划拍脑袋引发的诡异丢包。一个 Kubernetes 集群里同时存在三个独立的 IP 地址空间：最底层是宿主机网卡的真实内网网段，比如咱们实验约定的 192.168.0.0/24；第二层是 kubeadm init 时用 --pod-network-cidr 划定的 Pod 网段，咱们用 10.244.0.0/16；第三层是 --service-cidr 划定的 Service 虚拟网段，默认 10.96.0.0/12。\n\n为什么这三个网段绝对不能重叠？你想想，宿主机内核路由表是靠目标 IP 前缀决定报文往哪走的。如果你的云主机内网本来就是 192.168.0.0/16，你又抄了某些旧教程把 Pod 网段也配成 192.168.0.0/16，数据包发出去的时候，内核根本分不清这到底是物理机房的另一台主机，还是集群里的某个容器，直接把包扔给物理网关导致全网错乱；如果 Service 网段和前两者重叠，ClusterIP 的 DNAT 规则还会劫持掉真实主机流量。\n\n所以动手前一定先敲 ip addr 看清宿主机真实网段，然后按物理网段、Pod 网段、Service 网段的顺序错开挑选 RFC 1918 私有段。网段定好后，我们再看每台节点的六项环境前置。",

  "slide-08":
    "很多同学做实验时把这六条系统初始化命令当咒语一样复制粘贴，今天咱们逐条把底层原理扒开，以后排障你一眼就能看穿根因。\n\n第一，为什么必须关 swap 还要注释 /etc/fstab？因为 kubelet 靠 Linux cgroups 精确核算每个 Pod 的内存消耗并执行 OOM 保护，一旦开了 swap，超限内存会被悄悄换出到慢速磁盘，限制就失真了，所以 kubeadm 预检默认直接拒绝。第二，确认 cgroup v2，Kubernetes v1.38 已经把 cgroup v2 当作硬基线，执行 stat -fc %T /sys/fs/cgroup/ 必须输出 cgroup2fs。\n\n第三和第四是两个内核模块：overlay 支撑第 1 章讲过的镜像分层文件系统 OverlayFS，没有它 containerd 根本挂载不了容器根分区；br_netfilter 让经过 Linux 网桥的二层流量同样走一遍 iptables 或 nftables 过滤链，否则 Service 转发和第 9 章的 NetworkPolicy 都会失效。第五，net.ipv4.ip_forward 设为 1，让宿主机内核具备路由转发能力，跨机 Pod 通信全靠它。第六，主机名唯一、/etc/hosts 互解析加上 NTP 时间同步，既保障 TLS 证书主题校验，也防止时钟漂移拖垮 etcd 的 Raft 租约。搞定单机前置，我们来看看生产级容量怎么算。",

  "slide-09":
    "很多同学学会装 3 节点后，到了公司被老板问一句“咱们 150 个微服务要买几台什么配置的机器”，一下子就懵了。这页就是给你压箱底的企业容量规划指南。先看节点选型三条黄金法则：宁可多买几台中小规格 Worker 缩小单机宕机爆炸半径，不要买少台巨无霸；kubelet 默认单节点上限 110 个 Pod；务必给 kube-reserved 和 system-reserved 预留 15% 到 20% 资源，防止业务高峰挤死 kubelet 和 containerd。\n\n再盯紧右侧的 etcd 性能基线，这是生产最容易翻车的暗坑。etcd 对磁盘 fsync 延迟极度敏感，生产必须上 NVMe 或高性能 SSD，保证 p99 fsync 低于 10 毫秒、IOPS 不低于 3000。我曾接手过把 etcd 放普通云盘的集群，发版写入量一大就频繁心跳超时、反复选主，整个 apiserver 间歇性假死。另外 etcd 默认存储配额只有 2GB，最大别超 8GB，超限会触发 NOSPACE 强制只读，定期 compact 和 defrag 必须进运维日历。\n\n最后看 CIDR 推演：按每节点分配 /24 子网算，/16 最多撑 256 节点，大集群要早早规划 /14 甚至 /12，切忌一开始小气只给 /24。生产节点还要同步调大 fs.inotify.max_user_watches、nf_conntrack_max 和 vm.max_map_count。讲完容量，我们看生产高可用控制面怎么搭。",

  "slide-10":
    "单控制面节点在教学环境够用，但放到生产里，这台机器一挂整个集群就无法调度和变更了。屏幕上画了生产 3 节点控制面高可用的两种经典拓扑。不管选哪种，最前面都必须架一层虚拟负载均衡，自建机房用 HAProxy 加 Keepalived 提供 VIP，云上用内网 LB，把 6443 端口流量分发给后端三台控制面。真正的差别在于 etcd 放在哪儿。\n\n左侧方案 A 叫 Stacked etcd 堆叠式，是 kubeadm 默认拓扑：三台控制面各自共置一个 etcd 成员，彼此走 2380 端口做 Raft 同步。它省机器、3 台起步、证书和维护都简单，200 节点以内的生产集群我基本推荐直接用它。右侧方案 B 叫 External etcd，把 3 台独立的高性能 SSD 机器专门划出来跑 etcd，控制面变成无状态节点，故障域和磁盘 I/O 彻底隔离，但至少 6 台起步、运维更重，适合超 200 节点或高写入核心集群。\n\n最后死守 Quorum 铁律：无论哪种拓扑，etcd 节点数量必须是奇数，3 台或 5 台。千万别图双数安心配 2 台或 4 台，因为 Raft 多数派要求存活超过一半，2 台挂 1 台直接不可写，4 台挂 2 台也不可写，多花钱却没多出任何容错能力。规划定案，下面进 3.3 节讲容器运行时。",

  "slide-11":
    "现在进入 3.3 节，容器运行时。这一节我要帮大家彻底终结运维圈吵了好几年的“Docker 到底还用不用”的公案，同时把装机过程中最隐蔽的一个配置暗坑——SystemdCgroup 给拎出来晒在太阳底下。\n\n大家先回想一下，前几年网上铺天盖地都在传“Kubernetes 弃用 Docker 了”，很多同学第一次听说时甚至以为以后连 Dockerfile 都不能写了。到底是谣言还是事实？为什么现在新集群清一色都在用 containerd？而除了 containerd 之外，CRI-O、Kata 和 gVisor 又该在什么场景下出场？我们翻到下一页，顺着历史时间线把来龙去脉复盘清楚。",

  "slide-12":
    "大家看屏幕上的演进路径，搞清楚调用链，所有困惑瞬间烟消云散。首先明确运行时的角色：kubelet 自己不直接创建 Linux 进程，它通过一套叫 CRI 的标准 gRPC 接口去指挥底层的容器引擎。\n\n在 Kubernetes 早期，Docker 一家独大，社区为了兼容它，不得不在 kubelet 代码里硬塞了一层叫 dockershim 的适配垫片。那时候创建一个容器的链路长到离谱：kubelet 调 dockershim，再调 dockerd，dockerd 再调底层的 containerd，最后才到 runc。问题在于 Docker 是个大而全的全家桶，带着 CLI、卷管理和网络栈，Kubernetes 自己已经把编排和网络全包了，中间多出来那个 dockerd 既吃内存又增加了“守护进程套守护进程”的故障面。\n\n而 Docker 底层真正干活的引擎其实就是 containerd，它不仅已经捐给了 CNCF 保持中立，还原生实现了 CRI 接口。于是从 v1.24 开始，Kubernetes 干脆把 dockershim 彻底拆掉，kubelet 直接通过 gRPC 驱动 containerd，少一层抽象就少一个故障点。在我们 2026 年 12 月的实测环境里，跑的已经是 containerd v2.4.3。最后划个重点消除误解：移除 dockershim 丝毫不影响你在开发机或 CI 里继续用 docker build 打镜像，只要产物符合 OCI 规范，推到仓库后集群里的 containerd 照样无缝拉起。那除了 containerd，市面上还有哪些运行时，安装时又有什么致命配置？看下一页。",

  "slide-13":
    "先快速看一眼上方的运行时横向对比。常规自建和公有云生产无脑选 containerd 就对了，轻量、稳健、生态最广；如果你在 RedHat 或 OpenShift 体系里，官方默认配套的是专为 Kubernetes 打造的极简引擎 CRI-O；只有当你运营多租户 SaaS 平台、必须跑不可信第三方代码时，才需要用 Kata Containers 的微虚拟机或者 gVisor 的用户态内核来做强隔离，而且你不用替换整个集群的运行时，直接在 containerd 之上用 RuntimeClass 局部引入就行。\n\n接下来全场把注意力放到下半截，这是装机时头号隐蔽大坑：SystemdCgroup = true。Ubuntu 24.04 默认跑在 cgroup v2 下，整棵资源控制树由 systemd 统一接管，Kubernetes v1.38 的 kubelet 也默认走 systemd 驱动。如果你装完 containerd 忘了改这个开关，它默认走 cgroupfs，结果就是系统里出现两个管理员各自维护一棵 cgroup 树！集群刚装完看着一切正常，可一旦业务上量压测，Pod 的内存限额会突然失准，甚至触发 kubelet 失稳和莫名其妙的 OOM。\n\n这里还有一个 containerd 2.x 的最新升级坑必须提醒大家：在 containerd v2.2 到我们实测的 v2.4.3 里，默认生成的 /etc/containerd/config.toml 已经升级成 version = 3 格式，插件路径从老版 1.x 的 io.containerd.grpc.v1.cri 改成了 io.containerd.cri.v1.runtime。千万别把网上的老版 1.x 配置直接贴进去，也别乱跑旧的 sed 命令！正确做法是先 containerd config default 导出新配置，确认 version = 3 结构，把 SystemdCgroup 改成 true，重启服务后再用 grep 强校验确认生效。运行时就位后，3.4 和 3.5 节我们正式拆解 kubeadm 初始化全流程。",

  "slide-14":
    "现在进入 3.4 和 3.5 节，这一块是整章的技术心脏。很多同学觉得 kubeadm init 像一个黑魔法，敲下去盯着屏幕滚动一大堆日志，成功了就长舒一口气，失败了就两眼一黑赶紧重装。\n\n其实它一点都不神秘，背后就是严丝合缝的七道标准工序。今天我把这七步彻底摊开给你看，只要你脑子里装了这张工序图，以后无论 init 卡在哪一行，你都能一眼判断前面哪些步骤已经做完、当前到底卡在什么动作上。而且记住一条保命习惯：init 失败时先看日志定位，千万别第一时间就敲 kubeadm reset 把现场线索和证书全毁了。我们先看整套安装的四阶段高空流水线。",

  "slide-15":
    "大家看屏幕上这四个大阶段，从左到右一环扣一环，顺序绝对不能颠倒。\n\n阶段一是全节点准备，三台机器都要同步执行：关 swap、确认 cgroup2fs、加载 overlay 和 br_netfilter、配 sysctl、装好 containerd v2.4.3 并开启 SystemdCgroup = true、按需配好镜像加速，再装上锁定版本的 Kubernetes v1.38.0 三件套。只有底座齐活了，控制面的静态 Pod 才有运行时可以拉起。\n\n阶段二只在控制面节点执行 kubeadm init，产出整套 PKI 证书、静态 Pod 清单、admin.conf 管理员凭证以及给 Worker 用的 join 命令。阶段三让两台 Worker 拿着凭证执行 kubeadm join，然后回到控制面部署 Calico v3.32.4 网络插件，所有节点这才从 NotReady 变成 Ready。阶段四做四层全面验收，验收一过，立刻打下集群的第一份 etcd 快照备份。这张图就是实验 01 手动 10 步的高空导航图，下面我们把镜头拉进阶段二，逐帧看清 kubeadm init 到底干了哪七件事。",

  "slide-16":
    "请大家顺着箭头从左到右再折返，把 kubeadm init 的七个阶段走一遍，它底层用的是 kubeadm.k8s.io/v1beta4 配置规范。第一步 preflight 预检，把 swap、cgroup v2、内核模块、CRI socket 和端口占用全部体检一遍；第二步 certs，在 /etc/kubernetes/pki 下生成 10 年根 CA 和 1 年有效期的组件证书，立起双向 TLS 零信任底座；第三步 kubeconfig，生成 admin.conf、controller-manager.conf、scheduler.conf 和 kubelet.conf 这几张访问 API Server 的凭证。\n\n第四步是最精妙的设计——control-plane 静态 Pod 清单。想想第 2 章讲的“先有鸡还是先有蛋”悖论：Deployment 必须写进 apiserver 才能运行，可现在 apiserver 自己还没启动！kubeadm 的解法是把 apiserver、etcd、scheduler、controller-manager 四个 YAML 写进 /etc/kubernetes/manifests，宿主机上的 kubelet 天生盯着这个本地目录，不依赖 apiserver 就直接调 containerd 把它们拉起来。\n\n紧接着第五步 wait-control-plane，轮询 localhost:6443/livez 等待控制面健康；第六步 6443 通了后立刻部署 CoreDNS、kube-proxy 并打上控制面 NoSchedule 保护污点；第七步打印带 24 小时 Token 和 CA 指纹的 join 命令。记住排障铁律：卡在第五步时别慌，新开终端跑 journalctl -u kubelet -n 80 和 crictl ps -a，九成根因立刻现形。下面看 init 的关键参数和真实故障案例。",

  "slide-17":
    "执行 kubeadm init 时，左边这四个参数最关键，生产自动化里我们也常把它们写进 v1beta4 的 kubeadm-config.yaml，顺手把 kube-proxy 的 mode 设成现代 Linux 推荐的 nftables。其中 --pod-network-cidr 必须和后面 Calico 一字不差；--apiserver-advertise-address 务必填真实内网 IP，填公网云主机网卡根本绑不上；--image-repository 在国内指向阿里云仓；--cri-socket 显式指明 containerd 的 Unix Socket 防多运行时误判。\n\n再看右侧的排障纪律，我分享两个真实踩过的坑。第一个坑，某团队在 Ubuntu 24.04 装完 containerd 2.x 后执行 init 卡死在 wait-control-plane，查 kubelet 日志发现既拉不到 registry.k8s.io/pause，又因为老脚本 sed 改错了旧版路径导致 SystemdCgroup 没生效。他们没有盲目 kubeadm reset，而是修好 version = 3 配置、补齐 pause 镜像并重启 containerd 和 kubelet，40 秒控制面就全绿通过了。\n\n第二个是 Kubernetes v1.36 到 v1.38 的新坑：如果 init 中途中断失败，敲 kubectl get nodes 会报 Forbidden，因为新版 admin.conf 改用了依赖 RBAC 绑定的 kubeadm:cluster-admins 组，中断时绑定还没建好。此时直接 export KUBECONFIG 指向 /etc/kubernetes/super-admin.conf 救急，它属于 system:masters 超级组，查完现场再补建绑定就行。控制面站稳了，下面进 3.6 和 3.7 节迎 Worker 入群和装 CNI。",

  "slide-18":
    "现在进入 3.6 和 3.7 节，工作节点加入与 CNI 网络插件。这两步在实战中紧紧咬合在一起，也最容易把新手吓出一身冷汗——很多人刚把两台 Worker 顺利 join 进来，一敲 kubectl get nodes 发现三台机器全是 NotReady，立刻怀疑自己哪里装坏了。\n\n别慌，这完全是正常的中间态！我们先来反问一个安全问题：如果随便一台机器只要知道你控制面的 IP 和 6443 端口就能随便 join 进来，这集群岂不是门户大开？翻到下一页，看看 kubeadm 是怎么用两把安全锁完成节点互信引导的。",

  "slide-19":
    "大家看屏幕上的四步机制，Worker 执行 kubeadm join 绝不是简单拷个文件，而是一次防中间人劫持的双向信任握手，叫 TLS Bootstrap。这里两把锁缺一不可：--token 是 init 时签发的 24 小时一次性入场券，Worker 凭它拉取集群公共信息并提交 CSR 申请，证明“我是受邀加入的合法成员”；--discovery-token-ca-cert-hash 是根 CA 公钥的 SHA256 指纹，Worker 拿它反过来验明正身，确认对面真的是我们的 apiserver，防止局域网里的假控制面骗取节点身份。\n\n双向校验一通过，集群根 CA 就给这台 Worker 的 kubelet 签发专属客户端证书，落盘到 /var/lib/kubelet/pki。此后短期 token 使命结束，全部通信升级为双向 mTLS 加密。如果日后扩容发现原 token 过期或命令丢了，完全不影响已加入的老节点，在控制面敲一句 kubeadm token create --print-join-command 即可秒级重签，这是 CKA 考场的高频必考动作。\n\n至于为什么 join 完节点全是 NotReady，完全不用紧张：Worker 虽然已经开始上报 Node Lease 心跳，但此时还没装 CNI 网络插件，kubelet 检测到底层网络未就绪便上报 NetworkPluginNotReady 拒绝调度业务 Pod。装完 CNI 后几十秒内就会自动转绿变 Ready。下面看看 CNI 到底干了哪些活。",

  "slide-20":
    "很多人只把 CNI 当成“让容器能 ping 通”的插件，其实它的职责包含两大核心模块：第一是网络打通，每个新 Pod 沙箱创建时，由 CNI 给它插上虚拟网卡并建立跨节点路由或叠加隧道；第二是内置的 IPAM，也就是 IP 地址管理子系统，它严格在 --pod-network-cidr 划定的地址池里给每个 Pod 分配不重样的 IP，Pod 销毁时再把 IP 回收进池子。打个比方，CNI 既是给新生儿发身份证号的户籍警，又是修通各栋大楼之间公路的施工队。\n\n我们横向对比一下表格里的主流方案。Flannel 基于 VXLAN 叠加隧道，架构极简、排查门槛最低，但它最大的硬伤是不支持 NetworkPolicy，只适合纯粹的个人测试环境。Calico 支持 BGP 三层路由、IPIP 和 VXLAN，性能优异且原生完整支持 NetworkPolicy，是目前国内企业自建集群装机量最大的方案。Cilium 基于纯 eBPF 内核态编程，性能极限最强，不仅能做七层策略、集成 Hubble 可观测，甚至还能直接替代 kube-proxy，不过学习曲线和运维门槛也更高。表格里的 Weave Net 社区目前已经归档停止维护，新集群不要再选了；而云托管集群一般直接用云厂商的 VPC 直通插件。接下来我们聚焦本课程选用的 Calico v3.32.4。",

  "slide-21":
    "先说清咱们课程为什么坚定选择 Calico v3.32.4。第一，第 9 章我们要实战演练标准 NetworkPolicy 微隔离，Flannel 干不了这活，Calico 原生语义精准；第二，在 BGP 或 VXLAN 模式下，你可以直接用 ip route、ip addr 和 tcpdump 看清每一个跨节点报文的走向，对打牢网络功底极有帮助；第三，它跟 Kubernetes v1.38.0 兼容非常稳健，学完直接就能往企业生产里迁。\n\n再重点看右侧这张橙色警示卡，这是 CNI 安装阶段头号高频故障点：Calico 清单里的 CALICO_IPV4POOL_CIDR，或者 Operator 模式下的 ipPools.cidr，必须和前面 kubeadm init 的 --pod-network-cidr 一字不差，咱们课程统一都是 10.244.0.0/16。calico.yaml 里这两行默认是被注释掉的，而且示例值是 192.168.0.0/16，如果你忘了取消注释并改过来，Calico 分出去的 Pod IP 会直接落在集群约定之外，跨节点流量瞬间掉进路由黑洞。\n\n这里再补充两条 2026 年 12 月 GCP 实测的重磅实战经验：第一，Calico v3.32.4 官方清单的镜像已经全面改用 quay.io/calico/* 仓库了，国内预拉镜像时别再傻傻去拉老的 docker.io/calico；第二，Calico 默认开启 IPIP 隧道，协议号是 4，而 GCP 和不少公有云的默认 VPC 会直接丢弃 IPIP 报文，现象就是单机正常但跨节点 curl 卡死、metrics-server 报探活失败。遇到云主机跨机不通，直接用 kubectl patch 把 IPPool 和 calico-node 环境变量里的 ipipMode 改为 Never、vxlanMode 改为 Always，切到 UDP 4789 端口的 VXLAN，跨节点瞬间秒通！",

  "slide-22":
    "恭喜大家，走到这里，节点底座、控制面初始化、Worker 安全入群和 Calico 网络全串起来了。最后这四小节沉淀的全是真实三节点装机踩出来的血泪经验，记熟了至少能帮你省掉半天排障时间。\n\n接下来我们将依次搞定四个收官关键动作：集群装完到底怎么对照架构做四层科学验收，而不是扫一眼 Ready 就收工；在国内网络环境下怎么系统化破解镜像拉取超时；集群刚站稳的第一分钟为什么就要打下 etcd 快照防线；以及怎么无缝衔接到实验 01 和实验 12 动手落地。我们先看四层验收标准。",

  "slide-23":
    "很多新手看到屏幕上跳出 control-plane initialized successfully 就高兴地关终端了，结果第二天跑实验处处报错。真正专业的验收，必须对照第 2 章架构图，由底向上逐层确认四个关键面。\n\n第一层看节点层，敲 kubectl get nodes -o wide，确认 3 台节点全员 Ready、版本严格对齐 v1.38.0、运行时都是 containerd://2.4.3，这印证了 kubelet 心跳和 CNI 网络全部就绪。第二层看组件层，查 kube-system 命名空间，确认 apiserver、etcd、scheduler、controller-manager 加上 kube-proxy、CoreDNS 和 Calico 全部处于 Running 状态。\n\n第三层看调度层，随手跑一个临时测试 Pod，比如 busybox 或 nginx，重点观察它的 NODE 列是不是精准落在了 node2 或 node3 这些 Worker 节点上。新手第一次看经常纳闷为什么没落到 master，记住这不是故障，而是控制面自带了 control-plane:NoSchedule 保护污点，只有单节点体验时才需要按实验 01 附录 E 手工去掉污点。第四层看网络和镜像层，验证测试镜像能顺畅拉下来，跨节点能 ping 通 Pod IP，而且在容器里 nslookup kubernetes 能正确解析出 10.96.0.1。说到镜像拉取，这正是国内自建集群最容易翻车的重灾区，我们看下一页怎么系统治本。",

  "slide-24":
    "我们在国内云主机上反复实测下来，自建集群安装失败九成以上都卡在镜像拉取环节。根源在于控制面在 registry.k8s.io、业务镜像在 docker.io、Calico 新版在 quay.io，国内各机房连通性参差不齐，必须按三类镜像源精准拆解。第一类控制面核心镜像，init 时用 --image-repository 指向阿里云等国内仓，但牢记它的边界：它只管控制面组件，完全管不到 kubelet 创建沙箱时拉的 pause 镜像！\n\n这就引出第二类，也是国内安装头号大坑——pause 沙箱镜像本地注入。kubelet 硬编码去拉 registry.k8s.io/pause，且实测发现 kubeadm 预热的可能是 pause:3.10.2，而 kubelet 默认要的可能是 3.10.1。所以在 init 和 Worker join 之前，务必先从国内源拉下 pause，用 ctr -n k8s.io images tag 把 3.10、3.10.1、3.10.2 这几个相近版本全部打标成 registry.k8s.io/pause 注入本地。\n\n第三类是 docker.io 业务镜像和 quay.io 的 Calico 镜像。在 containerd v2.4.3 配 /etc/containerd/certs.d/docker.io/hosts.toml 时牢记两个实测坑：一是 containerd 2.x 默认走 transfer service 会忽略 certs.d，必须把 config.toml 的 use_local_image_pull 改为 true 或正确配好 config_path；二是 hosts.toml 里的双引号绝对不能丢，丢了会静默回退直连导致超时。坚持“先探活实测、再批量配置、多站兜底”，测速脚本都在实验 01 前置检查和附录 A 里。",

  "slide-25":
    "集群四层验收全绿之后，千万别急着往上面堆业务，立刻做一件老运维的肌肉记忆动作：打下集群的第一份 etcd 快照备份，并确认恢复链路可用！etcd 存着整个集群的记忆中枢，业务还没上来、环境最干净的时候练熟 etcdctl snapshot save 和 status，顺手敲一遍 kubeadm certs check-expiration 记下一年后的证书到期日，这就给集群铺好了第一张安全网。升级纪律也要从今天记牢：永远先升控制面，再逐台 cordon、drain 排空升 Worker，完整实操都在后面的实验 12 和第 14 章。\n\n再跟大家交代一下课后实操路线，对照右侧清单去跑实验 01。正文 10 步带你从零搭起三节点 v1.38.0 集群，特别说明一下步骤 9 的默认 StorageClass：我们教学上是刻意不在安装阶段装它的，此时 kubectl get sc 为空完全正常，等学到实验 08 Lab 4 讲动态存储类时再亲手装 local-path-provisioner，这样概念和动手才能完美对齐。另外实验 01 附录 A 到 F 沉淀了加速站实测表、Worker 一键脚本以及我们踩过的 9 个真实大坑，装机前扫一遍，你基本能一次通关。装好后顺手把第 2 章在 Killercoda 练过的 kubectl 基础命令在自己集群上重走一遍，成就感会直接拉满。",

  "slide-26":
    "我们在结尾前用一分钟把第 3 章的九条核心脉络串成一张闭环知识网，你可以对照着自查一遍哪些地方还模糊。\n\n从左到右回顾：选型上我们用过程透明、CKA 必考的 kubeadm；装前规划守死 3 节点形态、v1.38.0 三件套 apt-mark hold 锁定、三个网段零重叠以及 cgroup v2 前置；容器运行时由 containerd v2.4.3 接棒取代 dockershim，但必须在 version = 3 配置下强校验 SystemdCgroup = true；控制面靠 kubeadm init 七步流程用 PKI 证书和静态 Pod 完成自举，Worker 靠 token 加 CA hash 走 TLS Bootstrap 换取长期 mTLS 证书；网络装完 Calico v3.32.4 后节点自动转 Ready，记住 Pod 网段必须前后一致，在 GCP 等云 VPC 上丢 IPIP 时果断切 VXLAN；最后落实四层验收、国内镜像三类治理，以及装完即做 etcd 快照备份。\n\n顺带提一个生态更新提醒：如果以后你需要给集群装 Web 管理面板，记得选用官方 SIG UI 继任项目 Headlamp，老牌的 kubernetes-dashboard 已经于 2026 年 1 月正式归档停更了。接下来我们用六道思考题做一次随堂小测。",

  "slide-27":
    "最后这六道思考题，我挑几个最见功底的问题带大家脑子里过一遍，检验一下咱们是不是真的听懂了“为什么”。先看第 3 题，kubeadm init 七步里，第 ④ 步在 /etc/kubernetes/manifests 写清单、第 ⑤ 步由 kubelet 直接拉起，这就是静态 Pod。为什么不能用 Deployment 跑 apiserver？因为 Deployment 必须先提交给 apiserver 才能调和，而此时 apiserver 还没出生，静态 Pod 正是打破“鸡生蛋”死锁的钥匙。\n\n再看第 4 题和第 5 题，join 时缺了 token 集群不认你，缺了 CA hash 你就会被局域网里的假 apiserver 骗走节点身份；而没装 CNI 前节点一直 NotReady，是因为 kubelet 持续检测网络插件状态，发现 Pod 拿不到 IP 便主动上报 NetworkPluginNotReady，这是保护集群不乱调度的正常机制。\n\n课后请大家立刻对照实验 01 把自己的三节点 Kubernetes v1.38.0 集群亲手搭起来，同时盯着底部 CKA 域 1 这 25% 的考点逐项过关。第 3 章到此圆满收官！下一章第 4 章，集群已经通电就绪，我们正式迈入应用世界，深入剖析最小调度单元——Pod 与容器的底层奥秘！"
};
