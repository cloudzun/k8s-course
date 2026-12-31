"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到第 15 章《操作系统、内核加固与微服务隔离》。上一章我们把控制面证书、etcd 静态加密和 kubelet 配置收紧了，但大家千万别忘了一个最底层的事实：容器说到底就是跑在宿主机 Linux 内核上的进程。只要节点上多开了一个没人管的危险端口、容器逃逸后摸到了共享内核，或者业务微服务之间的东西向流量在机房里明文裸奔，前面配得再严格的 RBAC 和准入规则都可能被“绕后突破”。\n\n这一章对应 CKS 域 3（System Hardening，占 10%）和域 4（Minimize Microservice Vulnerabilities，占 20%），合计整整 30% 的考纲权重。我们会基于 Kubernetes v1.38.0、containerd 2.4.x、Ubuntu 24.04 LTS 和 Calico v3.32.4，从宿主机底座减面一路讲到 AppArmor、Seccomp、gVisor 沙箱，再打通 Calico WireGuard 和 Istio STRICT mTLS。我们翻到下一页看学习目标。",

  "slide-02":
    "大家看屏幕上的六条学习目标，我们按三层防线来梳理。第一层是宿主机与网络底座，我们要能给 Ubuntu 节点列出减面清单，停用无关服务、收紧 sudoers 和 SSH、调好兼容 Kubernetes 的 sysctl 基线，并用 ss -tulnp 审计端口配合 ufw 做主机防火墙。\n\n第二层是内核双闸门，彻底弄懂 AppArmor 和 Seccomp 怎么一前一后拦截越权行为，熟练掌握 Kubernetes v1.30 之后正式 GA 的原生 appArmorProfile 字段和 Seccomp 的 Localhost 自定义 JSON 策略。第三层是强隔离沙箱与东西向加密，学会在 gVisor 和 Kata Containers 之间做架构选型、在 containerd 2.x 下配通 RuntimeClass，并看清 Calico WireGuard、Istio STRICT mTLS 和 Cilium 透明加密的边界，最后还要能独立排查内核误杀系统调用和 RuntimeClass 未注册的故障。我们马上进入第一部分。",

  "slide-03":
    "先从离硬件最近的底座开始——宿主机减面与网络暴露面收敛。纵深防御的第一条原则叫缩小攻击面，一台承载 Kubernetes 的服务器，唯一职责就是稳稳当当跑 containerd、kubelet、CNI 插件和经过审批的系统守护进程。任何和承载容器无关的软件包、监听服务或者弱口令账号，说白了都是在替攻击者提前准备“立足点”和“提权跳板”。接下来我们看三条最直接的落地措施。",

  "slide-04":
    "这一页的三张卡片，就是大家给生产节点做操作系统体检的标准清单。第一栏是服务和软件包减面：通用 Linux 镜像经常预装 smbd、avahi-daemon、cups、rpcbind 甚至蓝牙服务，业务根本用不到，顺序一定是先 systemctl disable --now 停用观察，确认没依赖再 mask 屏蔽掉。像 gcc、make、nc、tcpdump、telnet 这些编译和探测工具长期留在生产节点上，只会大幅降低攻击者在本地编译提权程序和反弹 Shell 的成本；也千万别在同一台生产节点长期同时跑 dockerd 和 containerd 双套守护进程，docker.sock 的暴露面等同于宿主机 root。不过切记不要手滑停掉 sshd、systemd-journald、chrony、containerd 或 kubelet，时间同步漂移会直接把 TLS 证书校验和 etcd 选举拖崩。\n\n第二栏是用户、组和 sudoers 最小化：定期查一遍 /etc/passwd 里有没有除 root 以外 UID 为 0 的隐藏超管账号，把系统服务账号的 Shell 设为 nologin，盯紧 docker、lxd、sudo 这些高危用户组，离职和测试账号及时清理。修改 /etc/sudoers.d 严禁滥用 NOPASSWD: ALL，也别免密授权 vi、less、find、python3 这类能轻易 Shell 逃逸的程序，而且改完一定要用 visudo 校验语法。关键文件权限也要记住：passwd 644、shadow 640、sshd_config 600。\n\n第三栏是 OpenSSH 加固基线：建议写在 /etc/ssh/sshd_config.d/99-hardening.conf 里，PermitRootLogin 设 no，PasswordAuthentication 和 KbdInteractiveAuthentication 全设 no，只放行 PubkeyAuthentication 公钥登录，最好配合 AllowUsers、MaxAuthTries 3、超时断开和关闭 X11 及 TCP 转发。这里有一条救命铁律：改完先 sshd -t 验语法，再用 reload 别直接 restart，一定要保留当前终端，另开一个新终端验证公钥登录加 sudo 没问题了，再关旧会话。",

  "slide-05":
    "服务、账号和 SSH 收紧以后，我们再往下沉半格看内核 sysctl 基线。大家看左侧这份 99-k8s-hardening.conf，每一行都是高性价比的防探测、防提权参数：dmesg_restrict 设 1 不让普通用户窥探内核日志；kptr_restrict 设 2 隐藏 /proc/kallsyms 里的内核符号地址，抬高内核漏洞绕过 KASLR 的门槛；yama.ptrace_scope 设 1 限制只允许父子进程 ptrace，防同用户恶意进程注入；unprivileged_bpf_disabled 设 1 禁止非特权用户偷偷加载 eBPF 程序。网络侧开启 tcp_syncookies 防 SYN Flood，关闭 ICMP 重定向和源路由防中间人劫持。\n\n重点盯紧右侧表格最下面两行——这是很多运维照搬传统单机安全基线时最容易踩的坑！千万不能把 net.ipv4.ip_forward 改成 0，否则所有跨 Pod 路由转发会瞬间瘫痪；也别盲目把 rp_filter 改成 1，在 Calico IPIP、VXLAN 或 WireGuard 这类非对称叠加网络下，严格反向路径校验会直接把合法回包当伪造包丢掉，必须设为宽松模式 2 或按 CNI 文档要求来。动手改之前也记得核对 kubelet 的 protectKernelDefaults 参数，先 cordon 单台 Worker 灰度验证。",

  "slide-06":
    "操作系统底座理顺了，我们再来盘点节点对外监听的端口。我常说一句话：“你看不见的监听端口，就是你防御盲区里的后门。”现代 Linux 不要再用过时的 netstat 了，直接敲 ss -tulnp——t 看 TCP、u 看 UDP、l 仅列监听、n 不反解域名、p 直接显示进程名和 PID。只要看到绑定在 0.0.0.0 上的陌生端口，立刻溯源下线。\n\n大家对照上方这张标准端口表来核查：控制面 TCP 6443 给 kube-apiserver，TCP 2379 到 2380 是 etcd 的客户端和对等端口，只允许控制面节点间互通，绝对严禁对 Worker 和公网放行；10257 和 10259 是 controller-manager 与 scheduler，必须绑在 127.0.0.1 本地；全节点 TCP 10250 是 kubelet API，只能放行控制面和监控；Worker 节点 30000 到 32767 是 NodePort；还有 Calico 的 BGP 179、VXLAN UDP 4789 以及开启 WireGuard 后的 UDP 51820，都只限集群节点之间。\n\n下半区是主机防火墙 ufw 的关键放行顺序，记住两条工程红线：第一，先放行 SSH 和控制面端口，用 ufw --dry-run status 核对清楚，确认云控制台留着带外 VNC 后再启用，不然默认拒绝入站一开就把自己锁门外了；第二，一定要放行 CNI 隧道端口，否则跨节点 Pod 流量全部超时、CoreDNS 失联。后面排障遇到新节点 exec 超时或跨网不通，第一优先级就是查 ufw 或 iptables 的丢包计数。",

  "slide-07":
    "刚才我们把“门外”的宿主机和端口守住了，现在进入第二部分——AppArmor 与 Seccomp 内核双闸门。大家试想一下，万一攻击者利用业务代码里的 RCE 或反序列化漏洞，直接钻进了容器内部拿到执行权限，这时候防火墙和 SSH 加固已经拦不住他了。我们要靠 Linux 内核原生的两道闸门，一道管“你能碰哪些文件、网络和能力”，一道管“你能调用哪些内核系统调用”，就算业务失守也别想轻易逃出容器。",

  "slide-08":
    "大家顺着这张拦截全景图从左往右看，容器进程每次发起系统操作，比如想读 /etc/shadow 或者执行 mkdir，都不会直接落进内核代码，而是要连闯三道关。\n\n第一关是 Seccomp-BPF，在系统调用入口处做白名单或黑名单过滤：命中 ALLOW 才往下走；命中 LOG 会放行但把事件写进内核审计日志，特别适合上线前灰度采集画像；如果命中 ERRNO 就直接返回 EPERM 拒绝，命中 KILL 就会发送 SIGSYS 终止进程。第二关是 Linux 传统的 DAC 属主权限和 Capabilities 检查，越权直接返回 EACCES 或 EPERM。第三关是 AppArmor LSM 钩子，站在文件路径、网络协议族和能力语义的角度做强制访问控制：Enforce 模式下违规直接拦截并写 DENIED 日志，Complain 模式下放行但记 ALLOWED 日志用来调优策略。\n\n只有三道闸门全部点头放行，这个请求才会真正进入 Linux 内核执行。这就是纵深拦截的价值——哪怕其中一道策略写漏了某个条件，后面还有其他闸门兜底，不会让攻击直达内核核心。",

  "slide-09":
    "我们先把 AppArmor 拆透。它是 Ubuntu 和 Debian 系列的默认 Linux 安全模块，基于文件路径写规则，对比之下 RHEL 和 CentOS 系通常用 SELinux。看左上角这个最小示例 /etc/apparmor.d/k8s-deny-write，里面只有一条核心规则 deny /** w，意思是拒绝向任何路径写入文件。这里有个容器环境下特别关键的语法细节：flags=(attach_disconnected)，因为挂载命名空间隔离后的路径在宿主机视角可能处于 disconnected 状态，不加这个标记 AppArmor 容易对合法路径产生误判。写完后用 apparmor_parser -q 编译加载进内核，平时用 aa-status 查看已加载列表。\n\n再看左下角和右上角的对照表，这是 CKS 考纲里特别爱考的版本演进：Kubernetes v1.29 及以前只能写自由字符串的 Beta 注解 container.apparmor.security.beta.kubernetes.io，拼错一个字母都可能静默失效；从 v1.30 开始，securityContext.appArmorProfile 正式晋升为 GA 原生字段，强类型 Schema 校验而且被 PSA 原生识别！它既能写在 Pod 级也能写在容器级，容器级优先，支持 RuntimeDefault、Localhost 和 Unconfined 三种取值。\n\n右下角顺便回顾三种运行模式：enforce 强制拦截、complain 学习采集、unconfined 不限制。最后盯紧底部的避坑提醒：Kubernetes 绝对不会自动把 Profile 文件下发到 Worker 节点，必须提前在目标节点加载好，而且 YAML 里的 localhostProfile 填写的是文件里面 profile 关键词后面声明的名字，不是磁盘文件名——当然生产习惯上最好保持两者同名。",

  "slide-10":
    "接着看第二道闸门 Seccomp。Linux 内核有 350 多个系统调用，绝大多数微服务其实只用得到 70 到 100 个，像 kexec_load、pivot_root、mount、bpf、ptrace 这些一旦被滥用就是逃逸利器。Seccomp 基于 BPF 字节码，在用户态切入内核态的入口处直接过滤它们。\n\n看左上角这份 violation.json，里面写了一个常见的小坑：现代 glibc、musl 和 Go 在执行 mkdir 命令时，底层往往调用的是 mkdirat 而不是老的 mkdir，chmod 则常调用 fchmodat。所以编写拦截规则时一定要把 mkdir 和 mkdirat、chmod 和 fchmod、fchmodat 成组列进去，免得“以为拦住了其实漏了新变体”。再看左下角的路径硬规则：kubelet 强制规定所有 Localhost Seccomp JSON 都必须放在 /var/lib/kubelet/seccomp/ 目录下，YAML 里的 localhostProfile 只能写相对路径，比如 profiles/violation.json，绝不能写绝对路径，也不准用点点做目录穿越。\n\n右上角表格总结了四个 Action：ALLOW 放行、LOG 只审计不拦截、ERRNO 返回 EPERM 推荐做生产阻断、KILL 发 SIGSYS 直接杀进程，退出码是 159。右下角是 AppArmor 和 Seccomp 的对比，大家一定要记住：它们不是二选一，而是黄金互补搭档！因为 openat 的路径参数是用户态指针，Seccomp BPF 没法安全解引用，所以它表达不了“准读 /app/conf 但禁写 /etc”；反过来 AppArmor 也裁不掉 bpf、io_uring_setup 这些纯内核 syscall。高敏生产负载一定要把它们叠加在一起用。",

  "slide-11":
    "聊完内核层双闸门，我们进入第三部分——强隔离沙箱容器与东西向通信加密。如果面对的是公有云 Serverless 函数、AI Agent 在线执行任意代码、或者 CI 构建第三方不可信仓库这些多租户场景，就算叠加了 AppArmor 和 Seccomp，容器和宿主机终究还是共享同一个数千万行代码的 Linux 内核，一旦遇到内核提权漏洞就可能一锅端。所以这一部分我们先用沙箱运行时把内核隔开，再用加密隧道和 mTLS 把东西向网络锁死。",

  "slide-12":
    "这一页上面是 RuntimeClass 的解耦调用链路，下面是三大运行时的选型对比表。Pod 清单里只需要写抽象的 runtimeClassName: gvisor，完全不感知节点底层路径；RuntimeClass 对象把它映射成 CRI 层的 handler 名 runsc，还可以附带 scheduling.nodeSelector 确保 Pod 只调度到真正装了沙箱的节点。到了节点上，containerd 找到 runtimes.runsc 对应的 shim 二进制 containerd-shim-runsc-v1，最终由 runsc 拉起独立的用户态应用内核 Sentry。\n\n为什么叫用户态内核？因为 gVisor 用 Go 语言重写了一套拦截系统调用的 Sentry 和文件代理 Gofer，容器发出的绝大多数 syscall 都被 Sentry 就地消化了，真正透传给宿主机 Linux 内核的只有 50 到 70 个极简调用，漏洞暴露面骤降！对比表格里的 Kata Containers：Kata 走的是硬件虚拟化路径，每个 Pod 独占一个轻量 MicroVM 和精简 Guest 内核，隔离强度极高、内核兼容性接近 100%，但硬性要求节点支持 /dev/kvm 或嵌套虚拟化，启动和内存开销也更大。\n\n所以我们的选型一句话就能讲透：可信内部服务和数据库用 runc；无 /dev/kvm 的通用云虚机跑不可信代码或 AI 沙箱选 gVisor；有硬件虚拟化且强依赖完整内核兼容的高监管租户选 Kata Containers。最后一定要盯住底部提示：本课程用的 containerd 2.4.x 是 version = 3 配置，CRI 插件 ID 已经从旧版的 io.containerd.grpc.v1.cri 改名叫 io.containerd.cri.v1.runtime 了，同时记得在 RuntimeClass 里配 overhead.podFixed（比如 64Mi 内存和 100m CPU），让调度器把沙箱本身的开销算进去防 OOM。",

  "slide-13":
    "隔开了计算内核，再来看网络传输。默认情况下控制面是全链路双向 TLS，但业务 Pod 之间的东西向流量却是明文裸奔的！在机房抓个包或者遭遇 ARP 欺骗，Authorization 头和内部请求体一目了然。这一页我们把三大东西向加密方案放在一起对标。\n\n先看左边蓝框的 L3/L4 节点间加密，代表就是本课程保留 Calico v3.32.4 底座后一条 patch 就能开启的 Calico WireGuard，还有对照的 Cilium 透明加密。启用 wireguardEnabled: true 后，每个节点的 calico-node 自动生成公钥写入 Node 注解，内核态基于 ChaCha20-Poly1305 建立全互联 UDP 51820 加密隧道，零改造、零 Sidecar 内存开销。但一定要看清它的边界：它只加密跨节点这段链路！同一台节点里两个 Pod 走本地 veth pair 互通时依然是明文，也没有应用层工作负载身份。\n\n再看右边绿框的 L7 端到端 mTLS，代表是 Istio。控制面 istiod 给每个 Pod 的 ServiceAccount 签发短期 SPIFFE 证书，Envoy Sidecar 透明劫持进出流量完成双向 TLS 校验。把 PeerAuthentication 设为 STRICT 之后，任何非 mTLS 的明文入站请求都会被直接拒绝，无论是跨节点还是同节点全都是密文，还自带“我是哪个 ServiceAccount”的强身份。选型对比看表格：零改造低成本防跨节点抓包选 Calico WireGuard，新建 eBPF 集群可以考虑 Cilium 透明加密，要零信任强身份、同节点也加密或者 L7 授权鉴权，就坚定选 Istio STRICT mTLS，当然生产里也完全可以把 WireGuard 和 Istio 叠加使用。",

  "slide-14":
    "学完原理，我们来看两个一线运维最常撞上的真实排障微案例。先看左边的案例一：某财务微服务绑上自定义 Seccomp 和 k8s-deny-write 之后，Pod 直接 CrashLoopBackOff，业务日志就一句含糊的 Operation not permitted，或者干脆退出码 159。遇到这种情况千万别瞎猜，先看退出码——159 等于 128 加 31，也就是 SIGSYS，基本当场锁定是 Seccomp 的 SCMP_ACT_KILL 干的！然后直接登录目标 Worker 节点，AppArmor 查 dmesg -T 过滤 apparmor=\"DENIED\"，Seccomp 查 journalctl -k 过滤 seccomp，拿到 syscall 编号用 scmp_sys_resolver 一反查，往往就是启动阶段漏放了 fchmodat、futex 或者没给 /tmp 挂 emptyDir。记住防复发的方法：新策略一定要先 complain 或 SCMP_ACT_LOG 跑完压测采集画像，再切 enforce 或 SCMP_ACT_ERRNO。\n\n再看右边的案例二：创建带 runtimeClassName: gvisor 的 Pod，卡在 CreateContainerError，事件报错 no runtime for \"runsc\" is configured。查证据链就两步：第一查 RuntimeClass 定义，十有八九忘了写 scheduling.nodeSelector，导致 Pod 被调度到了没装 gVisor 的 node3；第二登录已安装节点检查 which runsc 和 /etc/containerd/config.toml 顶部的 version 行，看看是不是把旧版 grpc.v1.cri 抄进了 containerd 2.x 的 version = 3 里。改完记得敲 containerd config dump | grep -A5 runsc 眼见为实确认生效。",

  "slide-15":
    "我们来把第 15 章快速收个口。左边五条支柱把整章防线串成一条完整的纵深链条：宿主机减面收紧服务、工具、sudoers 与 SSH；ss -tulnp 审计端口并配合 ufw 先放行 SSH 与 CNI；内核层 AppArmor 原生字段管路径、Seccomp 相对路径 JSON 管系统调用，二者互补叠加；不可信多租户用 RuntimeClass 切换 gVisor 或 Kata 沙箱隔离内核；东西向通信则按需选择 Calico WireGuard 与 Istio STRICT mTLS。\n\n右边是配套实验 15 的五个 Lab，其中 Lab 1 到 Lab 4 是必做，分别亲手练透 OS 减面与端口审计、AppArmor 原生绑定、Seccomp 审计与拦截、以及在 containerd 2.x 上部署 gVisor runsc；Lab 5 是推荐进阶，带大家在保留 Calico 底座的前提下依次验证 WireGuard 和 Istio STRICT mTLS。大家课后趁热打铁跑通。下一章第 16 章《容器与软件供应链安全》，我们会把安全视角前移到镜像构建、SBOM、漏洞扫描与签名验签阶段，落实“左移安全”。",

  "slide-16":
    "最后六道思考题，大家先自己对照一下核心思路。第一题提醒我们 RBAC 和 PSA 管不到宿主机管理面和逃逸后的 OS 层，所以清理工具和收紧 SSH 依然必不可少。第二题对比 AppArmor 原生字段与旧 Beta 注解，核心赢在强类型 Schema 校验、PSA 原生识别以及和 seccompProfile 统一的作用域语义。第三题记住 kubelet 禁止写绝对路径和目录穿越是为了防越权读宿主机文件，灰度采集先用 SCMP_ACT_LOG。\n\n第四题无 /dev/kvm 云主机优先选基于用户态 Sentry 的 gVisor，有硬件虚拟化且强依赖完整内核兼容再上 Kata。第五题一定要答出 Calico WireGuard 的两个边界——同节点 veth 没加密，也没有 L7 SPIFFE 身份认证。第六题查 no runtime for \"runsc\" is configured，优先盯紧 plugin ID 是否错配、是否重启并用 config dump 验证加载、以及 nodeSelector 与 handler 拼写。大家把底部这条 CKS 域 3 和域 4 高频必考清单装进口袋，我们第 16 章见。",
};
