"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到第 9 章《集群内部网络、Service 与 CoreDNS》。前面几章我们把 Pod、Deployment、StatefulSet 和配置管理都跑起来了，但只要业务拆成多个微服务，第一个拦路虎马上就来了：Pod 随时可能被重建、漂移、扩缩，每次重启 IP 都变了，调用方到底该连谁？这一章我们专门把 Kubernetes 集群内部的东西向网络彻底讲透，覆盖四层网络平面与 CNI 选型、Service 底层机制、Headless 无头服务和 CoreDNS 服务发现。这也是 CKA 域 3（占 20%）和 CKAD 域 5（占 20%）的双料核心必考内容，学完后大家再去啃第 10 章的南北向流量和微隔离，就会特别顺畅。我们直接看学习目标。",

  "slide-02":
    "大家看屏幕上的五条学习目标，整章逻辑非常清晰。第一，能准确画出集群的四个网络平面，说清每层的规划网段以及主流 CNI 插件的选型依据；第二，彻底搞懂 Service 底层到底是怎么转发流量的，把 EndpointSlice 动态追踪后端和 kube-proxy 同步内核规则这两件事分清，同时看懂 iptables、IPVS 和 nftables 三种内核后端的演进；第三，对比四种 Service 类型和 Headless 无头服务，遇到源 IP 保留或者有状态集群的场景知道怎么选；第四，掌握多端口 Service 为什么必须命名以及 targetPort 引用容器端口名的解耦技巧；第五，把 CoreDNS 的解析层级、跨命名空间作用域以及 ndots:5 对外网域名的放大效应吃透。配套的实验 09 有 4 个必做 Lab，待会儿课后务必亲手跑一遍。",

  "slide-03":
    "想把 Kubernetes 网络学明白，脑海里必须先建立一张不会混淆的四层平面图。大家看表格，这四个网段在第 3 章初始化集群时就已经规划好了，彼此绝对不能重叠：第一层是节点网络，比如咱们实验环境里的 192.168.0.0/24，这是宿主机真实网卡的 IP，机器之间直接互通；第二层是 Pod 网络，咱们用的是 10.244.0.0/16，由 CNI 插件给每个 Pod 分配一个独占 IP；第三层是 Service 网络，10.96.0.0/12，这是纯虚拟的 ClusterIP 网段，没有任何一张真实网卡绑定这个地址，它只存在于节点 Linux 内核的转发规则里；第四层才是集群外部访问的南北向入口，也就是第 10 章要重点讲的 Gateway API 和 Ingress。\n\n再看下面三张卡片，这就是 Kubernetes Pod 网络著名的三条基本公理：第一，所有 Pod 拥有独立 IP，挂在 pause 沙箱的网络命名空间上；第二，无论两个 Pod 在不在同一台宿主机，无需 NAT 就能直接互通；第三，节点与本机或跨机 Pod 可以直接通信，而且 Pod 自己看到的 IP 和其他节点看到的完全一致。另外顺带提一句双栈网络，现代 Kubernetes 原生支持 IPv4 和 IPv6 同时运行，Service 通过 ipFamilyPolicy 里的 PreferDualStack 或 RequireDualStack 控制协议栈暴露，不过多数企业内网和教学环境目前仍以 IPv4 单栈为主。那这三条公理到底是谁帮我们落地的？就是下一页的主流 CNI 插件。",

  "slide-04":
    "没有安装 CNI 网络插件，集群节点会一直卡在 NotReady 状态，Pod 也根本拿不到 IP。目前社区最主流的三款 CNI 就是表格里的 Calico、Cilium 和 Flannel。\n\n我们先看 Flannel，它走最简单的 VXLAN 叠加网络，架构极简、开箱即用，但它最大的问题是不支持 NetworkPolicy 网络隔离，所以只适合个人学习或轻量测试集群。再看我们课程选用的 Calico v3.32.4，底层支持 BGP 三层路由、IPIP、VXLAN，甚至也提供可选的 eBPF 模式；最关键的是它原生完整支持标准 NetworkPolicy，性能优异、文档极其成熟，排障时直接敲 ip route 和 tcpdump 就能直观看到数据包路径，是自建和混合云生产的通用首选。最后看 Cilium，它基于纯 eBPF 内核态编程，不仅性能拉满，还可以直接替换掉 kube-proxy，原生带 L7 应用层策略、Hubble 可观测性和 Gateway API，非常适合超大规模、追求极致性能和零信任一体化的平台。\n\n大家记住这句选型口诀：轻量测试选 Flannel，通用生产与稳健运维选 Calico，超大规模或者需要 eBPF L7 观测与一体化替代就选 Cilium。",

  "slide-05":
    "有了 CNI 让全集群 Pod 扁平互通之后，我们正式进入第一部分核心内容：Service。为什么光有 Pod IP 还不够？因为 Pod 是短暂的，滚动更新、节点故障、HPA 扩缩都会让 Pod 销毁重建并换上全新 IP。接下来我们会把 Service 背后的 EndpointSlice 和 kube-proxy 拆开揉碎，看看数据包到底是不是在内核态直接转发的，再比较三种内核后端的演进、四种 Service 类型、Headless 无头服务和多端口命名规范。",

  "slide-06":
    "这一页是整章最重要的底层原理图，大家一定要牢牢刻在脑子里。Service 为一组动态变化的 Pod 提供了固定不变的 ClusterIP 和稳定的 DNS 名称，背后靠两个组件异步协作完成。\n\n左边是控制面的 EndpointSlice 控制器，它解决的是“谁在提供服务”：持续 Watch Service 的 selector 和集群里 Pod 的状态，只把标签匹配而且 Readiness 探针真正就绪的 Pod IP 和端口写入 EndpointSlice 对象。这里大家注意一个版本演进，从 K8s v1.21 开始，分片式的 EndpointSlice 已经全面替代了老版本单一庞大的 Endpoints 对象，大幅降低了大规模集群更新时的广播开销。右边是每个节点上运行的 kube-proxy，它只负责把 API Server 里的 Service 和 EndpointSlice 变更同步写成节点 Linux 内核里的转发规则。\n\n请大家顺着下面四步箭头看真实数据流：业务 Pod 发起请求到 web-svc:80，经过 DNS 解析成 ClusterIP，数据包一进入本机 Linux 内核，就会直接命中提前写好的 iptables、IPVS 或 nftables 规则，立刻完成 DNAT 把目标地址改写成某一个 Ready 后端的 Pod IP，然后直接发往目标 Pod。划重点！业务数据包全程都在 Linux 内核态完成转发，完全不经过用户态的 kube-proxy 进程，kube-proxy 只是一个“规则同步器”。最后记一条高频排障口诀：只要 Service 访问不通，第一步立刻执行 kubectl get endpointslice -l kubernetes.io/service-name=你的服务名，如果列表是空的，百分之九十是 selector 标签写错了，或者后端 Pod 的 readinessProbe 没通过。",

  "slide-07":
    "既然 kube-proxy 把规则写进了 Linux 内核，那具体用哪套内核机制来承接转发呢？表格里列出了 K8s v1.38 时代的三种模式全景。\n\n第一种是最经典的 iptables，底层是一条条顺序规则链表，查找复杂度是 O(n)，靠概率随机分发流量。几百上千个 Service 时够用，但一旦规模大了，规则暴涨、每次变更全量刷新延迟都会变高。第二种是 IPVS，底层借用 Linux 内核 LVS 哈希表，查找复杂度降到 O(1)，而且支持轮询 rr、最少连接 lc、源地址哈希 sh 等多种调度算法，过去很多大规模集群都在用，但要特别留意一个重大演进信号：上游社区已经计划在 v1.40 移除 IPVS 模式了！第三种是今天的主角 nftables，它在 K8s v1.33 已经正式 GA，采用新一代 Linux 内核规则引擎和高效集合映射，查找性能近似 O(1)，而且没有全量重写开销，是官方推荐的新一代默认方向，正在全面接替 iptables 和 IPVS。\n\n当然还有右下角提到的第四条路：如果你的集群已经选了 Cilium 作为 CNI，可以直接开启 kube-proxy replacement，干脆由 eBPF 接管转发，路径更短。决策很简单：中小集群沿用默认或切换 nftables；新建大规模生产优先 nftables 规避 IPVS 弃用风险；用 Cilium 就直接上 eBPF。",

  "slide-08":
    "弄清了转发原理，我们来看日常写 YAML 最常打交道的四种 Service 类型。第一种是默认的 ClusterIP，分配 10.96.x.x 的内部虚拟 IP，只能在集群内访问，是微服务互访的默认首选。第二种是 NodePort，它在 ClusterIP 的基础上，在集群每一台节点上都开放同一个端口，范围固定在 30000 到 32767，用来给开发测试或者裸机环境接入外部硬件负载均衡器。第三种是 LoadBalancer，主要用在公有云，它会自动调用云厂商 API 创建公网或内网负载均衡器，后端再指向各节点的 NodePort。第四种是 ExternalName，比较特殊，它不分配 ClusterIP 也不做任何转发，只在 CoreDNS 里返回一条 CNAME 记录指向外部域名，适合把外部云数据库或第三方接口统一封装成集群内服务名。\n\n大家再盯紧下面两行访问链和最底部的提示条：当外部流量打到某台节点的 NodePort 时，即便目标 Pod 跑在另一台机器上，当前节点内核依然会帮它跨节点转发过去——好处是访问哪台节点都能通，坏处是多了一跳开销，而且默认会触发 SNAT，导致后端 Pod 看不到客户端的真实源 IP。如果业务有风控、审计日志等必须获取真实源 IP 的需求，可以在 Service 里设置 externalTrafficPolicy: Local，这样内核只把流量转给本机就绪的 Pod；但要注意，如果某台节点上没有部署该服务的就绪 Pod，外部负载均衡器访问那台节点就会直接不通。",

  "slide-09":
    "接下来介绍一个非常有特色的类型，叫做 Headless Service，中文叫无头服务。配置上极其简单，只要把 spec.clusterIP 明确设为 None 就行了。这样做之后，Kubernetes 不会给它分配虚拟 IP，kube-proxy 也不需要为它写任何转发规则。那业务方查它的域名时会得到什么呢？看深色代码块里的对比：普通 Service 返回的是 1 个固定的 ClusterIP，流量交由内核负载均衡；而 Headless Service 会由 CoreDNS 直接返回所有健康后端 Pod 的 IP 列表，也就是多条 A 记录，把选择哪一个后端的权利完全交给调用方自己。\n\n那什么场景非它不可呢？主要是两大类。第一类是配合第 5 章学过的 StatefulSet，比如 MySQL 主从、Kafka Broker 这类有状态集群，每个副本都有独一无二的身份，必须拥有一个永久稳定、可单独寻址的域名，比如 web-0.web-svc.命名空间.svc.cluster.local，哪怕 Pod 重启漂移换了 IP，这个域名依然自动指向新 IP。第二类是客户端自控负载均衡，比如 gRPC 长连接或者智能数据库驱动，它们希望自己感知所有后端实例并维护连接池、自己做读写分离。千万记住一个边界坑点：单个 Pod 的稳定域名只有绑定 StatefulSet 时控制面才会注册，普通的 Deployment 配了 Headless 也只会返回 IP 列表，不会生成 pod-0 这样的独立域名。",

  "slide-10":
    "这一页讲一个 CKAD 考场里特别容易因为粗心丢分的小细节：多端口 Service 的命名。在实际生产中，一个微服务往往既对外提供 8080 的 HTTP 业务端口，又暴露 9090 给 Prometheus 抓取指标。当你只写一个端口时，name 可以不填；但只要 spec.ports 里超过一个端口，每个端口的 name 就变成必填项而且必须唯一，漏写 API Server 会直接拒绝创建。\n\n大家顺便看右边卡片里这三个核心字段的分工：port 是 Service 对内暴露的稳定端口，调用方连的就是它；targetPort 是流量最终转发到后端 Pod 容器的实际端口；nodePort 则是 NodePort 类型下对外开放的宿主机端口。这里强烈推荐大家养成一个好习惯：像左侧 YAML 第 11 行那样，在 targetPort 里不要写死数字 8080，而是直接引用容器定义里的 ports[].name，比如 http-web。这样将来研发同学调整容器内部监听端口时，只要容器端口名不变，Service 清单完全不需要跟着改，部署解耦做得非常漂亮。",

  "slide-11":
    "Service 的四层转发讲完了，现在我们进入第二部分：集群 DNS，也就是 CoreDNS 与服务发现。大家在业务代码里总不能把 10.96.x.x 这种虚拟 IP 写死在配置文件里吧？微服务互访靠的都是服务名，而把服务名翻译成 ClusterIP 或 Pod IP 列表的功臣，正是 CoreDNS。接下来我们从 Pod 里的 /etc/resolv.conf 入手，把四级域名解析规则、跨命名空间陷阱以及很容易被忽视的 ndots:5 放大效应彻底摸透。",

  "slide-12":
    "大家以后进任何一台 Pod 里 cat /etc/resolv.conf，看到的几乎都是上面代码块里这三行：nameserver 指向 kube-system 里 CoreDNS 的 Service IP，默认通常是 10.96.0.10；search 列出了三个自动补全的搜索域；最后还有一行极容易被忽略的 options ndots:5。\n\n结合中间这张表来看四级域名解析写法：如果你只写服务名 mysql，它只会按当前 Pod 所在命名空间补全成 default.svc.cluster.local，所以它只在同命名空间内生效；跨命名空间访问时，简写可以写 mysql.prod，我们最推荐的写法是 mysql.prod.svc，既清晰又简短；当然如果写全量 FQDN mysql.prod.svc.cluster.local，还能少走几轮 search 补全链。\n\n这里有两个生产高频大坑，大家一定要记牢。第一个是跨命名空间陷阱：在 app 命名空间的 Pod 里只写 mysql，CoreDNS 只会去查 mysql.app.svc.cluster.local，压根找不到 db 命名空间里的数据库，直接报 NXDOMAIN。第二个是 ndots:5 的放大效应：它的意思是“只要你要查的域名里包含的英文点号少于 5 个，客户端就先假定它是内部域名，按 search 列表依次拼一遍试探”。你想想，平时访问外网 api.github.com 里面只有 2 个点，比 5 小，系统就会傻乎乎地先发 3 轮内网无效查询，失败后才去查公网！高并发调外部接口时延迟和 CoreDNS 压力会暴涨，解决办法就是在外部域名末尾加个点变成 api.github.com.，或者按需通过 dnsConfig 调低 ndots，大规模集群还可以部署 NodeLocal DNSCache。排障时在测试 Pod 里跑 nslookup，如果超时先查 CoreDNS Pod 是否健康，再排查是不是被第 10 章的 NetworkPolicy 误拦了 53/UDP。",

  "slide-13":
    "我们来把第 9 章的核心知识点快速收个口。第一，集群里节点、Pod、Service 和外部四个网络平面各司其职、网段互不重叠，Calico 提供稳健的 BGP/VXLAN 与标准 NetworkPolicy，Cilium 用 eBPF 打开高性能和可观测融合空间。第二，Service 靠 EndpointSlice 动态维护就绪后端，kube-proxy 只把规则同步进 Linux 内核，流量全程在内核态完成 DNAT，不经过用户态 kube-proxy 进程；记得 externalTrafficPolicy: Local 可以保留客户端真实源 IP。第三，四种 Service 类型各有用武之地，而 clusterIP: None 的 Headless Service 直接返回后端 Pod IP 列表，是 StatefulSet 稳定 DNS 的基石。第四，CoreDNS 跨命名空间访问务必写全到 svc 段，并且关注 ndots:5 带来的额外解析开销。\n\n课后请大家跟着实验 09 把底下这 4 个必做 Lab 全部敲通：先用 3 副本 katacoda Deployment 直观感受 Pod IP 临时性，再依次搭出 ClusterIP、NodePort 30080 和 Headless Service，最后用 nslookup 亲眼对比普通服务和无头服务的解析结果。打好这一章的东西向地基，下一章第 10 章我们就会把南北向入口（Envoy Gateway 和 Traefik Ingress TLS）以及 NetworkPolicy 微隔离完整串联起来。",

  "slide-14":
    "最后留四道思考题帮大家自检吸收情况，咱们顺便对着考纲把核心答题点过一遍。第一题，业务流量到底经不经过 kube-proxy 进程？记住答案是完全不经过，它只是规则同步器，三种模式里 iptables 是 O(n) 链表、IPVS 是 O(1) 哈希且计划在 v1.40 移除、nftables 是 v1.33+ GA 的官方新一代默认方向。第二题，Headless Service 返回全部健康 Pod IP 的 A 记录列表，StatefulSet 靠它才能为有序副本注册独立稳定的域名。第三题，跨命名空间访问 prod 的 mysql 必须写 mysql.prod.svc，只写 mysql 只会查当前命名空间然后报 NXDOMAIN。\n\n第四题非常贴近实战排障：Service 访问超时但直连 Pod IP 正常，第一时间查 EndpointSlice 列表是不是空的，重点核对 selector 标签和 readinessProbe；而想在 NodePort 上看到真实源 IP 并避免跨节点转发，就给 Service 配上 spec.externalTrafficPolicy: Local。今天的内容就到这里，抓紧完成实验 09，我们第 10 章见。"
};
