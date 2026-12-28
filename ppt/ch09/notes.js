"use strict";

module.exports = {
  "slide-01": "【讲解要点】第 9 章覆盖 CKA 权重高达 20% 的“服务与网络”域，也是排障最容易迷路的板块。本章按“从底层到入口、从连通到隔离”的顺序，串起四层网络、Service、CoreDNS、Gateway API 与 NetworkPolicy。\n【实验衔接】配套实验 07 采用 2026 年主流基线 Envoy Gateway v1.10.0 实现 Gateway API 七层发布，讲师开场先预告大家彻底告别退役的 ingress-nginx。\n【建议时长】2 分钟｜过渡：先浏览本章 7 项学习目标，建立整张网络知识地图。",

  "slide-02": "【讲解要点】快速扫过 7 项学习目标时，重点帮学员抓三条主线：一是 Service 加 CoreDNS 解决集群内稳定发现与转发；二是七层流量入口（读懂存量 Ingress，新落地主攻 Gateway API + Envoy Gateway v1.10.0）；三是 NetworkPolicy 守住东西向隔离底线。\n【互动/举例】可以提前抛一个场景：浏览器输入一个 HTTPS 域名，数据包到底要经过几个组件才到达业务 Pod？学完本章最后我们一起全链路走查。\n【建议时长】2 分钟｜过渡：万丈高楼平地起，先看集群里互不重叠的四个网络层次。",

  "slide-03": "【讲解要点】带学员看表格中三段核心 CIDR：节点物理网段、Pod 虚拟网段与 Service 虚拟网段绝对不能重叠，这是第 3 章 kubeadm 初始化时就要规划好的底线。重点解释 K8s 的扁平网络模型：CNI 插件（本课用 Calico）保证任意两节点上的 Pod 直接用真实 Pod IP 互通，无需做 NAT。\n【避坑/CKA 提示】排障节点长期 NotReady 时，90% 是 CNI 插件未装好或网段冲突；记住 ClusterIP 是虚拟 IP，物理网卡上查不到，ping 不通是正常现象。\n【建议时长】3 分钟｜过渡：Pod 虽然有了 IP，但重建就会变，怎么对外提供固定入口？进入 9.2 Service。",

  "slide-04": "【讲解要点】这一节彻底拆解 Service 的“黑盒”。很多初学者把 Service 当成一台独立的代理服务器，本节要彻底纠偏：Service 本质上是 API 对象，背后靠 Endpoints/EndpointSlice 与 kube-proxy 两套机制协作落地。\n【互动/举例】类比电话总机：员工分机号（Pod IP）随时换，但对外永远只公布总机号（Service），总机背后维护着实时在岗分机表。\n【建议时长】1 分钟｜过渡：我们拆开总机内部，看 Endpoints 和 kube-proxy 到底各自干什么。",

  "slide-05": "【讲解要点】重点把上下两块机制和底部四步流向图讲透：控制面控制器根据 Service 的 selector 筛选出 Ready 的 Pod，把它们的 IP 和端口写入 Endpoints（现代大规模集群已全面采用更轻量的 EndpointSlice 分片）；每个节点的 kube-proxy 监听变更后只负责往宿主机内核写 DNAT 规则，数据包直接走内核转发，根本不经过 kube-proxy 进程。\n【避坑/CKA 提示】CKA 排障高频题“Service 访问不通”，第一条命令永远是 kubectl get endpoints / endpointslice；如果为空，立刻核对 Service selector 和 Pod labels 是否差了一个字母，或 Pod 就绪探针是否失败。\n【建议时长】4 分钟｜过渡：既然转发全在内核完成，kube-proxy 写内核规则有哪些模式可选？看下一页对比。",

  "slide-06": "【讲解要点】对比左侧 iptables 与右侧 IPVS 的本质差异：iptables 规则按链线性遍历，Service 破千后 O(n) 匹配开销和全量刷新会拖慢节点；IPVS 基于内核哈希表实现 O(1) 查找并支持 rr/wrr/lc 算法。特别补充 2026 现代基线：kube-proxy 的 nftables 模式已正式成熟，作为 iptables 的继任者支持增量更新与哈希映射，新集群正逐步取代传统 iptables。\n【互动/举例】可以打比方：iptables 像翻一叠不断加厚的纸质通讯录，IPVS 和 nftables 像查电子索引表，数量越大差距越悬殊。\n【建议时长】3 分钟｜过渡：搞清了内核转发原理，接下来看 Service 的四种类型分别解决哪类访问需求。",

  "slide-07": "【讲解要点】带学员抓表格的递进关系：ClusterIP 是基石，只管集群内部；NodePort 在 ClusterIP 之上把端口映射到所有节点的 30000-32767 区间；LoadBalancer 又在 NodePort 之上挂接云厂商负载均衡器；唯独 ExternalName 不分配 ClusterIP 也不写转发规则，纯粹在 CoreDNS 里返回一条 CNAME 记录指向外部域名。\n【实验衔接】实验 07 Lab 2 与 Lab 3 会分别建 ClusterIP 和 NodePort，学员会直观看到类似 443:30573/TCP 的端口映射输出。\n【建议时长】3 分钟｜过渡：NodePort 和 LoadBalancer 的数据包具体怎么一跳一跳钻进 Pod？看下页访问链。",

  "slide-08": "【讲解要点】顺着两条访问链讲清一个常见误区：访问 NodePort 时，哪怕客户端连的是没有跑目标 Pod 的节点 IP，节点上的 kube-proxy 规则也会通过跨节点 Pod 网络把它转到真正跑 Pod 的节点（这会多一跳网络并触发 SNAT，若需保留客户端源 IP 要关注 externalTrafficPolicy: Local）。下方点明云上 LoadBalancer 底层大多仍对接到 NodePort。\n【避坑/CKA 提示】自建裸机或实验集群没有云厂商 CCM 控制器，建 LoadBalancer 类型 Service 时 EXTERNAL-IP 会一直显示 pending，不要误以为集群坏了。\n【建议时长】3 分钟｜过渡：如果应用不需要虚拟 IP，反而想直接拿到每个后端 Pod 的真实 IP 怎么办？看 headless Service。",

  "slide-09": "【讲解要点】对比中间代码块里的两条 DNS 行为：普通 Service 解析出单个 ClusterIP 由内核负载均衡，而设了 clusterIP: None 的 Headless Service 直接把所有 Ready 后端 Pod IP 以多条 A 记录返回给客户端，由客户端自行决定连谁。再重点说明左卡：只有与 StatefulSet 配合，才能获得 web-0.web-svc 这类稳定单 Pod 域名，用于主从复制或集群选主。\n【实验衔接】实验 07 Lab 4 会亲手创建 Headless Service 并用 nslookup 验证一次返回多个 Pod IP 的现象。\n【建议时长】3 分钟｜过渡：一个微服务往往同时开业务口和监控口，下一页看多端口配置与端口命名的工程技巧。",

  "slide-10": "【讲解要点】结合左侧 YAML 讲透三个端口字段：port 是 Service 暴露给调用方的入口端口，targetPort 是后端容器真正监听的端口，nodePort 仅在对外暴露节点端口时生效。重点强调多端口场景下每个端口必须写唯一的 name，且推荐把 targetPort 写成 Pod 里定义的端口名（如 http-web），这样以后容器换监听端口时只需改 Deployment，不必联动改 Service。\n【避坑/CKA 提示】CKA 实操中创建多端口 Service 漏写 name 会直接被 API Server 拒绝，记住“单端口可省 name，多端口必填 name”。\n【建议时长】2 分钟｜过渡：Service 建好了，集群里总不能硬编码 10.96.x.x 的虚拟 IP，名字怎么自动变成 IP？进入 9.3 CoreDNS。",

  "slide-11": "【讲解要点】解释 Pod 内为何能直接 ping 或 curl 短名：kubelet 启动 Pod 时会自动生成 /etc/resolv.conf，把 nameserver 指向 CoreDNS 的 ClusterIP，并写入 search 搜索域（含当前命名空间）。因此同命名空间写短名就能命中，跨命名空间必须显式带上 <svc>.<ns>.svc。\n【避坑/CKA 提示】排障 DNS 失败按两步走：先在容器内看 /etc/resolv.conf 并用 nslookup 测试完整域名，排除命名空间写错；再查 kube-system 下的 coredns Pod 状态与日志（实验 07 Lab 4 实操）。\n【建议时长】3 分钟｜过渡：讲完了四层 Service 与内部域名解析，外部 HTTP/HTTPS 流量如何按域名和路径精细分流？进入 9.4 七层流量管理。",

  "slide-12": "【讲解要点】这页是本章最关键的架构升级节点：明确告知学员，统治社区多年的 ingress-nginx 已于 2026 年 3 月正式归档退役（EOL），不再提供安全补丁。因此本课程七层流量主线已全面升级为 CNCF 下一代标准 Gateway API，配合 Envoy Gateway v1.10.0 落地。\n【互动/举例】告诉大家接下来 3 页仍会快速过一遍传统 Ingress 原理，目的是让大家看得懂公司存量集群的旧 YAML、理解七层路由共性，随后马上切入 Gateway API 现代架构。\n【建议时长】2 分钟｜过渡：先用传统 Ingress 理解“为什么四层不够用，以及对象与控制器如何解耦”。",

  "slide-13": "【讲解要点】带学员理解七层入口的诞生动机：四层 NodePort/LB 一个服务占一个端口，无法让两个域名共用 80/443，也不能按 URL 路径分流。重点强调底部结论：无论是传统 Ingress 还是现代 Gateway API，YAML 对象本身都只是“规则声明”，真正接管流量并执行转发的是后台运行的控制器（旧生态如已退役的 ingress-nginx，现代首选 Envoy Gateway）。\n【避坑/CKA 提示】很多新手只 apply 了路由规则却没装控制器，结果怎么访问都没响应；排障前先确认控制器 Pod 正在运行且 IngressClass/GatewayClass 名字匹配。\n【建议时长】2 分钟｜过渡：看一份典型 Ingress 规则怎么按域名和路径拆分流量。",

  "slide-14": "【讲解要点】结合左侧 YAML 讲清三个要点：第一，ingressClassName 决定由哪个控制器接管；第二，匹配规则按 host（HTTP Host 请求头）加 path（Prefix 前缀或 Exact 精确）逐级命中；第三，backend 永远指向 Service 而非直接写 Pod IP。右侧演示无公网 DNS 时用 curl -H 伪造 Host 头的本地验通技巧。\n【避坑/CKA 提示】传统 Ingress 改写路径前缀（例如把 /v2 剥离成 / 再转给后端）必须写各厂商互不兼容的私有注解；而现代 Gateway API 用标准 URLRewrite 过滤器原生解决，彻底告别注解地狱。\n【建议时长】3 分钟｜过渡：HTTP 路由之外，HTTPS 证书怎么挂在入口层统一卸载？看下一页。",

  "slide-15": "【讲解要点】上半区把第 8 章知识串起来：外部客户端到入口控制器走 HTTPS，由入口控制器读取 kubernetes.io/tls 类型 Secret 完成 TLS 终止（加解密卸载），转发到后端 Pod 走集群内 HTTP，大幅简化业务代码；生产用 cert-manager 自动对接 Let's Encrypt 续期。下半区强化四七层分工：七层管域名路径与证书，四层 Service 管后端负载均衡。\n【互动/举例】把七层入口比作写字楼前台（验身份证、按部门指路），把 Service 比作部门内派单员（把工单均摊给在岗员工）。\n【建议时长】2 分钟｜过渡：理清七层本质后，下一页正式展开 2026 现代标准——Gateway API 与 Envoy Gateway v1.10.0。",

  "slide-16": "【讲解要点】这是 9.4 节的核心重头戏。顺着顶部三框讲透“面向角色分离”：基础设施团队管集群级 GatewayClass；平台运维团队管 Gateway（收口 80/443 监听口与 TLS Secret）；开发团队只管自己命名空间的 HTTPRoute，原生支持权重金丝雀分流与 URLRewrite（例如把 /v2 前缀重写为 / 避免后端 404）。\n【实验衔接】实验 07 Lab 5 实战 Envoy Gateway v1.10.0 时特别提醒：自建集群无云 LB，Gateway 顶层 PROGRAMMED 会显示 False (AddressNotAssigned)，只要 Listener 和 HTTPRoute 为 True 即属正常，直接用 Envoy Service 的 NodePort 验证即可。\n【建议时长】4 分钟｜过渡：南北向外部入口全部打通了，但集群内部默认所有 Pod 互通，如何防止黑客横向移动？进入 9.5 NetworkPolicy。",

  "slide-17": "【讲解要点】切入集群东西向安全：前面我们费尽心思让网络“全通”，但生产环境不能让前端或被攻破的测试 Pod 随便直连数据库。9.5 节讲解如何用 NetworkPolicy 在网络层建立最小权限白名单。\n【互动/举例】可以提问：如果一个对外暴露的 Web 容器出现远程命令执行漏洞，没有网络隔离会发生什么？答案是攻击者能顺着扁平网络扫描整个集群的 MySQL 和 Redis。\n【建议时长】1 分钟｜过渡：看一份标准 NetworkPolicy YAML，重点拆解它的白名单生效逻辑。",

  "slide-18": "【讲解要点】精读左侧 YAML 和右侧三条语义：没有策略选中时 Pod 默认全通；一旦有任一 NetworkPolicy 的 podSelector 命中它，对应 policyTypes 方向立刻变为“默认拒绝，仅放行白名单”；多条策略之间是并集（只增不减）。尤其注意 YAML 里同一列表项的缩进——横杠并列是“或”，同一横杠下并写字段是“且”。\n【避坑/CKA 提示】配置了 Egress 出站隔离后，业务突然报域名解析超时是最高频踩坑（实验 07 Lab 7 实测），原因是把访问 CoreDNS 的 53/UDP 和 53/TCP 流量也一并拦掉了，必须显式放行。\n【建议时长】4 分钟｜过渡：掌握语法后，生产上怎么设计一套不会误伤业务的网络隔离策略？看下页基线与 CNI 依赖。",

  "slide-19": "【讲解要点】上半区给出“零信任三步走”：先给命名空间下发一条 podSelector: {} 的默认拒绝兜底策略，再按层逐条开白名单（数据库只放行带 app=web 标签的业务 Pod，业务层只放行网关命名空间并放行 DNS）。下半区紧扣表格强调：NetworkPolicy 对象本身不干活，必须由底层 CNI 执行——这也是第 3 章选 Calico 而非 Flannel 的关键原因，大规模生产还可考虑基于 eBPF 的 Cilium。\n【实验衔接】实验 07 Lab 6 和 Lab 7 会用 Calico 实测入站白名单拦截与 Egress 出站策略，亲眼验证 curl 被直接超时拦截的效果。\n【建议时长】3 分钟｜过渡：本章所有组件已全部出场，下一页把它们拼成一张全链路架构图做综合走查。",

  "slide-20": "【讲解要点】顺着图中 ① 到 ⑥ 带学员走一遍完整请求：浏览器发起 HTTPS → 外部 DNS 解析至入口 → Envoy Gateway 终止 TLS 并按 HTTPRoute 分流 → 命中 Service ClusterIP 与 EndpointSlice → 节点内核 kube-proxy（nftables/IPVS/iptables）做 DNAT 转给目标 Pod → 业务 Pod 通过 CoreDNS 解析 mysql.prod.svc 访问后端数据库，全程受 NetworkPolicy 守护。\n【避坑/CKA 提示】记住底部“分层二分排障法”：链路断了别乱猜，从内往外逐跳验证——先直连 Pod IP，再测 ClusterIP 与 EndpointSlice，再 nslookup 验 CoreDNS，最后 describe Gateway/HTTPRoute 核查状态。\n【建议时长】4 分钟｜过渡：走查完毕，用一页小结把第 9 章 7 大核心模块收束沉淀。",

  "slide-21": "【讲解要点】带领学员快速过一遍 7 条主干，口头做两处 2026 基线强化：一是第 2 点 kube-proxy 除 iptables/IPVS 外已演进出 nftables 模式；二是第 5 点七层入口在理解传统 Ingress 分工后，新集群统一用 Gateway API + Envoy Gateway v1.10.0。最后点明前后衔接：第 10 章解决数据持久化，第 11 章用 RBAC 补齐应用层权限管控。\n【互动/举例】抽查学员用一句话区分 Service 与 Gateway API 的职责边界，确认四层与七层概念不再混淆。\n【建议时长】2 分钟｜过渡：最后看 6 道贴近 CKA 域 3 实考的思考题，随后开始实验 07。",

  "slide-22": "【讲解要点】挑第 1、5、6 题现场互动点评：第 1 题再次钉死“流量不经 kube-proxy 进程”；第 5 题对应配了 Egress 策略却忘放行 53 端口导致 DNS 断连；第 6 题把七层 Gateway、四层 Service 与内核 DNAT 分工串联起来，顺便提醒 Gateway API 的 URLRewrite 与 AddressNotAssigned 现象。\n【实验衔接】请大家立即动手完成实验 07（网络、Gateway API 与服务隔离），重点跑通 Lab 4 Headless/CoreDNS、Lab 5 Envoy Gateway v1.10.0 发布与 Lab 6/7 NetworkPolicy 隔离。\n【建议时长】3 分钟｜本章收尾：实验 07 完成后，我们进入第 10 章存储，解决有状态应用的数据持久化难题。"
};
