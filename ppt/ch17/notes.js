"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到第 17 章《运行时威胁检测、审计溯源与应急取证》。前面三章我们把“构建与准入前”的防线筑得越来越严：第 14 章加固集群底座与审计策略，第 15 章锁定内核边界与东西向加密，第 16 章净化容器供应链。但安全工程的第一铁律是“假设突破总会发生”——未知零日漏洞、失窃的合法凭据和运维误操作都会绕过静态检查。今天这一章聚焦 CKS 权重高达 20% 的最后一道防线，我们基于 Kubernetes v1.38、Falco 0.44 和 containerd 2.4.x，完整打通运行时行为检测、节点级应急取证、容器不可变性和 API Server 审计日志 jq 溯源。我们看下一页的学习目标。",

  "slide-02":
    "这一章的六条学习目标正好串成一条完整的攻防闭环。首先，大家要能解释为什么静态扫描和准入控制替代不了运行时行为检测，画出 Falco modern eBPF 从内核系统调用到告警输出的架构链路，并说清楚 Falco 与 Tetragon 的选型逻辑。其次，要熟练掌握 Falco 规则三要素 list、macro、rule，以及 output 格式化、priority 分级和 local 文件 override 调优。第三，我们要看懂容器攻击链的高层阶段，严格遵守“隔离、保留证据、溯源、根除”四步应急响应，在宿主机上独立完成 crictl 到 /proc、lsof、ss 和 strace 的取证闭环。最后，再用 readOnlyRootFilesystem 落地容器运行时不可变性，配合 Audit 日志和 jq 还原真实入侵时间线。待会儿大家在实验 17 里会亲手演练其中四个连续实验。我们正式开始第一部分。",

  "slide-03":
    "进入第一部分《运行时行为分析与 Falco 架构》。大家先记住这三句话：第一，不要指望任何单一防线百密一疏，假设突破总会发生；第二，部署前的静态扫描回答的是“这个工作负载能不能启动”，而运行时检测回答的是“它现在正在干什么”；第三，不管攻击者的漏洞多隐蔽，只要进程想读敏感文件、拉起 Shell 或者发起外连，就必须向 Linux 内核发起系统调用，而内核永远无法被用户态进程绕过。接下来我们拆解静态防线的三大运行期盲区。",

  "slide-04":
    "大家看左边，我们在第 13 章和第 16 章做过的 Trivy 镜像扫描、Cosign 签名验证、PSA 和 CEL 准入控制，本质上都属于部署前的 Shift-Left 静态防线。一旦 Pod 成功跑起来，有三类风险对它们几乎是完全透明的。第一类是零日漏洞，CVE 漏洞库还没收录之前，所有扫描器都会给出“0 个高危漏洞”的绿灯，但业务照样会被远程代码执行攻破。第二类是合法凭据滥用，如果攻击者拿到了开发者的 kubeconfig 或者数据库密码，他通过完全合法的 kubectl exec 进容器，准入控制根本不会拦。第三类是运行期状态漂移，镜像启动时干干净净，跑着跑着被植入未知脚本、拉取二进制或者篡改配置。所以记住底部的核心结论：静态扫描抓的是“已知的坏东西”，运行时行为分析抓的是“正在发生的异常动作”。我们翻到下一页看 Falco 的底层架构。",

  "slide-05":
    "Falco 是 CNCF 毕业项目，也是 Kubernetes 运行时威胁检测的事实标准。在 Falco 0.44 基线里，modern_ebpf 探针已经是官方默认引擎，而传统的遗留 ebpf 探针、gVisor 引擎和 gRPC 服务都已经正式移除了。modern_ebpf 基于 CO-RE 技术直接内嵌在 Falco 二进制里面，在 Linux 5.8 以上内核，包括我们课程用的 Ubuntu 24.04 默认 6.8 内核，无需编译内核模块、无需下载内核头文件、也不用再挂 falco-driver-loader init 容器，直接开箱即用。大家顺着架构图从左上角看：业务进程触发 execve、openat、connect 等系统调用，被内核态只读挂载的 modern_ebpf 探针采集下来写入 Ring Buffer；再往下到用户态，Falco 通过 libscap 和 libsinsp 批量拉取事件，同时对接 containerd 2.4.x Socket 和 Kubernetes API 补齐命名空间、Pod 名称等元数据，送进规则匹配引擎。这里最关键的设计原则是“观测而非拦截”——内核只做轻量采集，复杂计算全在用户态，哪怕高并发告警也绝不会拖垮内核或业务进程。最后告警输出到 stdout、本地文件或 HTTP，多节点生产集群一般再配上官方伴生转发器 Falcosidekick，把告警分流到 Slack、Loki、SIEM 甚至异步隔离工作流。下一页我们把 Falco 和 Tetragon 做个横向选型。",

  "slide-06":
    "先理清驱动模式：Falco 0.44 只保留 modern_ebpf 和 kmod 两种受支持驱动，除了老旧受限内核必须回退 kmod 外，一律首选 modern_ebpf。在云原生运行时安全选型里，大家最常被问到的就是 Falco 和 Cilium 生态的 Tetragon 怎么选。大家看表里的六个维度：Falco 专注检测与告警，规则用人类可读的 YAML，支持 Syscall、Kubernetes Audit 和 CloudTrail 等多源插件，最大优点是默认不杀进程、误报风险低，特别适合通用合规审计、SOC 联动和 CKS 备考。Tetragon 则强在检测加内核态实时阻断，策略是 Kubernetes 的 TracingPolicy CRD，可以直接在内核态发 SIGKILL 终止异常进程，但代价是规则写错可能当场误杀核心业务。记住我们课程的基础网络层保留 Calico v3.32.4，生产落地也一定要遵循“先可见、再可控、最后阻断”的原则——新上线千万别贸然开内核自动杀进程。一句话决策：通用检测、多源审计和备考选 Falco；已经在 Cilium 生态里、灰度成熟且需要内核级主动阻断时再叠加 Tetragon。接下来我们进入 Falco 规则引擎。",

  "slide-07":
    "Falco 的所有检测能力都由 YAML 规则驱动。默认规则放在 /etc/falco/falco_rules.yaml 里，升级或者 falcoctl 热更新时会直接覆盖它，所以绝对不能改默认文件！所有自定义规则和白名单例外都要写进 /etc/falco/falco_rules.local.yaml，Helm 部署则用 customRules 字段注入。大家看左边的完整示例，规则语言由三个可复用的积木块组成：第一个是 list 列表，用来存放一组静态值，比如例子里的敏感认证文件 sensitive_auth_files，方便多处引用。第二个是 macro 宏，封装可复用的布尔条件片段，比如 open_read 把 open、openat、openat2 且只读的判断包起来，in_container 判断 container.id 不等于 host。第三个是真正的检测单元 rule，必须有五个核心字段：唯一名称 rule、说明 desc、触发条件 condition、告警文本模板 output、严重级别 priority，还可以加上 tags 做分类过滤。接下来我们看看 condition 里最常考的字段和 priority 分级。",

  "slide-08":
    "左边这张表整理了日常排障和 CKS 考场里覆盖九成场景的过滤字段。container.id 宿主机固定是 host，所以过滤容器内事件最严谨的写法是 container.id != host；镜像仓库名用 container.image.repository；识别异常派生链重点看 proc.pname 和 proc.name，比如 nginx 竟然派生出了 sh；防攻击者把恶意二进制改名成 curl 冒充正常命令，一定要结合绝对路径 proc.exepath 和完整命令行 proc.cmdline；文件读写看 fd.name 和 evt.is_open_read，网络连接事件更适合结合 fd.sip、fd.sport 和 fd.l4proto。运算符方面，路径前缀集合推荐用 pmatch，比写一串 or 更简洁也更省 CPU。再看右边三张卡，CKS 考题经常要求你把 output 严格写成指定逗号格式，比如 %evt.time,%user.uid,%proc.name,%k8s.pod.name，务必核对空格和大小写一个字符都别差。priority 分 8 级，生产上一般按三级路由：EMERGENCY、ALERT、CRITICAL 这种失陷信号直推值班电话或即时通讯；ERROR 和 WARNING 进工单队列；NOTICE 以下沉淀到日志平台做溯源关联。下面来看怎么用 override 给默认规则降噪。",

  "slide-09":
    "真实集群里默认规则一定会遇到误报，比如监控 Agent 或初始化脚本合法读取了某些系统文件。正确调优姿势是在 falco_rules.local.yaml 里使用 override 语法，替代早期已经弃用的 append: true 写法。大家看左边两个示例：第一个示例只替换 Terminal shell in container 这条规则的 output 和 priority，不需要把整个 condition 复制重写一遍；第二个示例使用 condition: append，在原有条件后面精准追加一句“排除 monitoring 命名空间下的 node_exporter 进程”。右边三条避坑纪律大家务必记牢：第一，每次改完 local 文件，先跑 falco -V 或 falco --validate 校验语法再重启，否则一个缩进错误就能让 Falco 静默启动失败、留下监控真空；第二，千万别偷懒把整条规则设成 enabled: false，那等于自废武功；第三，警惕告警风暴带来的“假阴性”，每天五千条没调优的 NOTICE 刷屏，值班同学一静音，真正的 CRITICAL 就会彻底被埋没。接下来我们切入攻击链识别与节点取证。",

  "slide-10":
    "要看懂孤立的系统调用告警，最好把它们放进 MITRE ATT&CK for Containers 的攻击链里。大家看上排三个核心阶段：第一阶段是执行，攻击者借 Web 漏洞或被滥用的 kubectl exec 在容器里拉起交互式 Shell；第二阶段是凭据访问，立刻去读 /etc/shadow、环境变量里的密钥、ServiceAccount Token，或者探测云元数据地址 169.254.169.254；第三阶段是命令与控制和持久化，建立异常出站连接、写定时任务或篡改可执行文件。一旦看到跨阶段连续信号，基本就是高置信度入侵！这时候新手最容易犯的大错，就是慌慌张张立刻执行 kubectl delete pod——这会把易失的进程内存、打开的文件描述符、网络连接现场瞬间清空，你既不知道丢了什么数据，也堵不住入口，攻击者几分钟后就能再打进来。看下排的标准四步法：第一步隔离，给 Pod 打隔离标签脱离 Service 并命中全阻断 NetworkPolicy，等于把它关进“网络玻璃房”；第二步保留证据，留存日志和 /proc 现场；第三步溯源，联动 Falco 和 Audit 日志；第四步才去做根除、轮换密钥和重建不可变镜像。下一页我们看节点级取证工具箱。",

  "slide-11":
    "当 Falco 指出某台 Worker 节点上的 Pod 有异常，我们先用 kubectl get pod -o wide 找到节点并 SSH 上去，按顶部的“由外向内五步工具链”排查。第一步用 crictl ps 找到容器 ID，再通过 crictl inspect 配合 jq 读取 info.pid——这里有个高频大坑，容器里面看到的 PID 1 只是虚拟编号，绝对不能直接拿去宿主机查 /proc/1，宿主机 /proc/1 可是 systemd！拿到宿主机真实 PID 之后，第二步看零侵入的 /proc/<pid> 快照：cmdline 和 environ 用空字节分隔，用 tr 转成空格就能看清真实启动参数和是否被注入 LD_PRELOAD；exe 符号链接如果出现 (deleted)，往往是“启动后删盘”的隐蔽无文件手法。第三步用 lsof -nP -p <pid> 一口气汇总所有打开的文件和套接字，记得加 -nP 禁掉 DNS 和端口反查，免得在已经断网隔离的节点上卡死。第四步用 nsenter -t <pid> -n ss -tupn 直接切进容器网络视角核查活跃外连。第五步对隐蔽循环进程做短时 strace -p 采样，因为 ptrace 开销较高，取完证立刻按 Ctrl+C 退出。接下来我们看怎么从源头让攻击者“无从下手”。",

  "slide-12":
    "运行时检测负责“事中发现”，容器不可变性负责“事中让攻击者无从下手”。大家看左边的四层防线叠加图：第一层镜像裁剪，移除 Shell、apt、apk、curl 和 nc，优选 Distroless 或 scratch 并锁定 @sha256 摘要；第二层文件系统只读，开启 readOnlyRootFilesystem: true，只对确实需要的 /tmp 等目录挂带 sizeLimit 的 emptyDir；第三层最小权限运行，强制 runAsNonRoot、privileged: false、allowPrivilegeEscalation: false 并丢弃全部 Linux Capabilities；第四层运维变更闭环，严禁 exec 进去热改线上代码。看右边的 YAML 片段，把这几个 securityContext 字段加上配额为 64Mi 的 emptyDir 配齐，就是生产级不可变容器的标准样板。很多同学会问，镜像里没有 Shell，线上真出故障怎么排障？答案是 Kubernetes 原生临时容器 kubectl debug——平时生产镜像干干净净，出事时临时挂载一个带工具的调试容器共享进程命名空间，查完立刻销毁，绝不污染生产基线。我们翻到下一页看怎么排查存量集群里的可变容器。",

  "slide-13":
    "接手存量集群时，我们第一步是用左边这条 kubectl get pods -A -o json 配合 jq 的脚本，一键把所有开了 privileged、没开 readOnlyRootFilesystem 或者没设 runAsNonRoot 的高危 Pod 全扫出来。扫描整改时有三个实战要点：第一，遇到 Nginx、Java、Python 启动报错无权写 /tmp 或 /var/cache，千万别为了省事把 readOnlyRootFilesystem 关掉，正确做法是按最小清单挂独立的 emptyDir，同时绝不能把 emptyDir 挂到 /usr/local/bin 这种可执行目录。第二，做好权限分离和摘要锁定，把应用二进制属主设为 root、权限设为 0555 或 0444，进程以 UID 10001 运行，这样它根本无权改写自身二进制；镜像引用固定到 @sha256 摘要防止 tag 覆写。第三，先豁免少数确需宿主机权限的系统 DaemonSet，比如 CNI、CSI 和 Falco 自身，再给所有业务命名空间打上 PSA restricted v1.38 标签，从准入入口彻底杜绝特权与可变容器回流。下面我们把视角切回控制面，看看怎么用 Audit 日志做跨层溯源。",

  "slide-14":
    "Falco 盯住了“容器和节点里干了什么”，但单看它往往分不清是运维人员合法 kubectl exec 还是外部漏洞 RCE。这时候就需要请出第 14 章讲过的 API Server 审计日志，盯住“是谁通过控制面发动或配合了操作”。把两边按 UTC 时间戳和命名空间、Pod 名称对齐，就能拼出高置信度的 5W1H 统一时间线。下方我给大家准备了四条应急溯源最经典的 jq 检索模式：第一条查谁执行了 pods/exec 进容器；第二条查谁 get 或 list 了 Secret；第三条查密集的 403 Forbidden 越权探测——攻击者立足低权限 SA 后经常会疯狂枚举权限；第四条一旦锁定可疑身份，比如某个 ci-bot ServiceAccount，直接拉出它的全部操作序列。大家务必记住底部的三大溯源陷阱：第一，pods/exec 走 WebSocket/SPDY 升级，成功返回码是 101 而不是 200，只筛 200 会漏光所有入侵会话！第二，跨天溯源别忘了查轮转归档甚至 .gz 压缩文件；第三，历史集群若没配 omitStages: [\"RequestReceived\"]，记得加 stage == \"ResponseComplete\" 去重。我们看一个真实生产应急微案例把整章知识串起来。",

  "slide-15":
    "这是一个非常典型的生产实战复盘：凌晨 02:14，某电商核心命名空间 prod 里的 checkout-web-7d9c6 在 8 秒钟内连发三条 Falco 告警——先是 nginx 派生出了 /bin/sh，接着 uid=0 读 /etc/shadow，紧接着向一个陌生公网高位端口发起 TCP 外连。值班工程师严格执行了四步法：第一步没有删 Pod，而是立刻给它打上 quarantine=true 隔离标签，让它脱离 Service 并命中全阻断 NetworkPolicy，先止血保现场。第二步 SSH 登录 node2，用 crictl ps 和 inspect 拿到宿主机 PID 48219，查 /proc/48219/cmdline 和 environ，再用 lsof -nP 与 nsenter ss -tupn 确认异常外连目标 IP。第三步去控制面用 jq 扫 02:00 到 02:20 的 Audit 日志，结果发现根本没有 pods/exec 记录，直接排除了内部账号盗用，同时看到默认 SA 有多条 403 尝试，结合应用日志定位出根因是一个未打补丁的依赖组件 RCE 漏洞。第四步重建补丁镜像、轮换全部可能泄露的凭据，顺手给这个 Deployment 补齐只读根、最小 emptyDir、nonRoot、drop ALL、关闭 SA 自动挂载和默认拒绝 Egress。整个闭环只用了 15 分钟！",

  "slide-16":
    "我们一起把第 17 章的核心要点收个口。第一，静态扫描替代不了运行时检测，Falco modern_ebpf 无侵入监听系统调用，补齐 0-Day、凭据滥用和漂移盲区，需要内核态主动 SIGKILL 时再评估 Tetragon。第二，规则三要素 list、macro、rule 和 override 统一放进 falco_rules.local.yaml，改完先跑 falco -V 再重启，考场盯紧 output 格式。第三，应急严守四步法“隔离、保现场、溯源、根除”，熟练运用 crictl、/proc、lsof、ss、strace 五板斧。第四，用四层不可变防线锁死运行期容器，并定期用 jq 扫出存量高危 Pod。第五，衔接 Audit Policy 用 jq 交叉印证还原入侵时间线。课后请大家趁热打铁完成右边实验 17 的四个 Lab，前三项必做、Lab 4 推荐。到这里，CKS 安全核心篇第 14 到第 17 章就全部圆满收官了！下一章第 18 章，我们转向集群运维、无停机升级、API 弃用迁移与 etcd 灾备实战。大家加油！",
};
