"use strict";

module.exports = {
  "slide-01":
    "大家好，欢迎来到第 10 章《南北向流量与微隔离》。上一章我们把集群内部的东西向网络——四层平面、CNI、Service、EndpointSlice 和 CoreDNS——全部打通了。但真正上线一个生产系统，光让内部微服务互相通起来还远远不够：一方面，外部用户的 HTTPS 请求怎么安全、优雅地按域名和路径进入集群？另一方面，一旦某个前端容器有漏洞被黑客拿下了，怎么防止他直接在内网横向扫描数据库，甚至利用 SSRF 漏洞偷走宿主机云节点的凭据？这一章我们就把这两道关键防线一次讲透，完整覆盖 Gateway API（Envoy Gateway v1.10）、Traefik Ingress 与 TLS 终止、NetworkPolicy 微隔离以及云节点 IMDS 元数据阻断。它同时横跨 CKA（20%）、CKAD（20%）和 CKS（15%）三张证书的核心考点，非常关键。我们看学习目标。",

  "slide-02":
    "屏幕上的五条学习目标正好对应我们今天的三条实战主线。第一条是现代七层主线：掌握 Gateway API 的三层角色分离模型，会配域名和路径路由、TLS 终止以及原生金丝雀权重分流。第二条是经典兼容与迁移线：吃透标准 networking.k8s.io/v1 Ingress 的 ingressClassName、pathType 三种匹配语义和 TLS 终止机制，知道怎么从已退役的 ingress-nginx 平滑迁走。第三条和第四条是安全隔离线：会写不踩坑的 NetworkPolicy 白名单，准确区分 AND 和 OR 语义、不漏放行 DNS，并且能用 Egress 策略叠加云侧协议头精准阻断 169.254.169.254 元数据窃取。第五条是把第 9、10 章串起来，能端到端走查完整访问链路，并逐层二分定位故障。配套的实验 10 一共有 5 个 Lab，2 个必做、3 个推荐，我们马上进入第一部分 Gateway API。",

  "slide-03":
    "进入第一部分之前，大家必须先知晓一个影响整个 Kubernetes 生态的历史大转折：统治社区多年的 kubernetes/ingress-nginx 已经在 2026 年 3 月 24 日正式归档退役，也就是 EOL，从此不再发布任何新版本和安全补丁。所以现在无论新建生产集群还是考新版 CKA，主流方向都全面升级成了新一代标准 Gateway API。这一部分我会带大家拆解它的三层角色分离架构、带 TLS 和金丝雀分流的标准 YAML 模板，以及为什么本课程选择 Envoy Gateway 和 Traefik 双轨并行。",

  "slide-04":
    "大家先看下半区左边的红色卡片，为什么社区下定决心要推动从传统 Ingress 迁移到 Gateway API？除了刚才说的 ingress-nginx 在 2026 年 3 月归档退役、此前还爆出过 CVE-2025-1974 这类高危漏洞之外，传统 Ingress 本身有两个先天硬伤：一个是“注解地狱”，标准字段实在太简陋，超时、重写、限流、灰度全靠各家厂商私有注解，换个控制器配置全作废；另一个是职责耦合，平台运维管的端口、TLS 证书和业务开发写的路径路由全挤在同一份 YAML 里，极易互相覆盖出错。\n\n再看顶部这三张架构框，Gateway API 最大的突破就是面向角色的三层解耦。最左边是基础设施团队管理的集群级 GatewayClass，你可以直接把它类比成 StorageClass，用来声明底层用哪个网关实现，比如咱们用的 Envoy Gateway。中间是平台运维团队管理的 Gateway，类比整座集群的入口大门，集中定义监听的 80、443 端口、TLS 证书 Secret，以及允许哪些命名空间的路由挂载进来。最右边才是应用开发团队管理的 HTTPRoute，通过 parentRefs 绑定到大门上，独立声明域名、路径、请求头匹配和流量权重；如果需要跨命名空间引用后端 Service，还要用 ReferenceGrant 显式授权。\n\n最后记住底部那条排障口诀：创建完 Gateway 和 HTTPRoute 之后，一定要用 kubectl describe 盯紧三个状态字段——Accepted 为 True 说明语法策略通过，Programmed 为 True 说明数据面已下发，ResolvedRefs 为 True 说明引用的后端 Service 和 Secret 都真实存在。",

  "slide-05":
    "这一页把一整套可以直接拿去备考 CKA 和做实验 10 Lab 1 的 Gateway API v1 标准清单摊开给大家看。左边上半段是 GatewayClass，spec.controllerName 指向 Envoy Gateway 的控制器标识。左边下半段是 Gateway，它定义了两个监听器：一个是 80 端口的 HTTP，allowedRoutes 里写了 from: Same，表示只允许同命名空间的路由挂载，守住安全边界；另一个是 443 端口的 HTTPS，通过 tls.mode: Terminate 声明在网关边界终止 TLS，并引用第 8 章学过的 kubernetes.io/tls Secret 也就是 shop-tls。\n\n右边是业务团队编写的 HTTPRoute，用 parentRefs 挂到 prod-gateway 上，大家重点看 rules 里的两条规则。第一条不仅匹配 /api 路径前缀，还匹配请求头 X-Env: canary，命中后百分之百导入 shop-v2-svc，特别适合内部测试人员带 Header 验证新版本。第二条匹配根路径兜底，backendRefs 里直接给 shop-v1-svc 配 weight 90，给 shop-v2-svc 配 weight 10，不需要任何厂商私有注解，原生就实现了 90/10 金丝雀流量切分！如果在实验或考场里发现 ResolvedRefs 变成 False，别慌，八成是后端 Service 名字拼错了，或者跨命名空间漏建了 ReferenceGrant。",

  "slide-06":
    "大家记住，Gateway API 和 Ingress 本身都只是标准的 API 规范，就像一张设计图，必须搭配具体的控制器才能真正转发七层流量。表格里对比了当下最主流的四款实现。我们课程生产与 CKA 主线首选的是 Envoy Gateway v1.10，它是 CNCF 官方子项目，完整通过 Gateway API v1 一致性测试，中立没有商业绑定，配置简洁，在咱们的 3 节点裸机集群上部署也非常轻量。第二个是 F5 维护的 NGINX Gateway Fabric，特别提醒大家别搞混——它和已经退役的社区 ingress-nginx 是完全不同的两个项目，适合强依赖 NGINX 生态的团队。第三个是 Cilium Gateway API，如果集群已经上了 Cilium CNI，可以直接复用它内置的 Envoy 一体化启用。\n\n第四个是 Traefik v3.8，大家可能会问：既然主线用 Envoy Gateway，为什么还要装一个 Traefik？原因非常务实：虽然社区 ingress-nginx 已经于 2026 年 3 月退役、绝对不能在生产和教学里继续新装了，但现行 CKAD（20%）和 CKS（15%）考纲依然直接实考标准的 networking.k8s.io/v1 Ingress 资源和 TLS 终止！选用仍在积极维护、单二进制非常轻量的 Traefik 来承载 Ingress 实验，既严守了安全底线，又确保大家能把三张证书的真机考点全部覆盖到。",

  "slide-07":
    "明白双轨分工之后，我们马上进入第二部分：标准 Ingress 核心机制与 TLS 终止。这一部分直接对应 CKAD 的快速路由配置和 CKS 的 HTTPS 安全加固，同时我也会教大家怎么用官方工具把存量的 ingress-nginx 规则平滑迁移到 Gateway API。",

  "slide-08":
    "先看最容易被忽略的控制器绑定机制：当集群里同时跑了多个入口控制器时，Ingress 怎么知道自己归谁管？靠的就是 spec.ingressClassName 字段，它会关联到集群级的 IngressClass 资源，再通过 spec.controller 指向具体实现，比如 Traefik 的 traefik.io/ingress-controller。注意早期 v1beta1 时代那种写在 metadata.annotations 里的 kubernetes.io/ingress.class 旧注解早就弃用了，多控制器并存时务必显式写上 ingressClassName，别指望默认类碰运气。\n\n下半区这张表是 CKAD 考场的高频得分点：networking.k8s.io/v1 要求每条 HTTP 路径规则必填 pathType。假设我们配的规则都是 path: /v1，请大家盯紧三种枚举的边界差异：第一种 Exact 要求大小写敏感、逐字符完全相等，所以只命中 /v1，连末尾多一个斜杠的 /v1/ 都不命中，最适合健康检查 /healthz 或精确回调接口；第二种 Prefix 是最常用的，但千万别把它误当成普通字符串前缀！它是按斜杠分段匹配的前缀，所以 /v1 会命中 /v1、/v1/ 和 /v1/orders，但绝对不会误命中 /v10；第三种 ImplementationSpecific 把解释权完全交给具体控制器，跨控制器不可移植，尽量少用。另外如果同一个域名下有多条规则同时命中，控制器按最长路径优先；长度相同时 Exact 优先于 Prefix。",

  "slide-09":
    "这张图把 HTTPS 接入和 TLS 终止的完整过程画得一清二楚。所谓 TLS 终止，就是加密的 HTTPS 流量只走到七层 Ingress Controller 这一层边界；控制器从同命名空间的 kubernetes.io/tls Secret 里热加载出 tls.crt 公钥证书和 tls.key 私钥，完成 TLS 握手并把流量解密成明文 HTTP，然后再按照 Host 和 pathType 路由给对应的四层 ClusterIP Service，最后由 Service 转给业务 Pod。这样最大的好处是后端几百个业务 Pod 不必各自折腾证书管理。\n\n底下三张卡片是 CKS 考试和生产部署的三大硬细节。第一，Secret 里的两个键名 tls.crt 和 tls.key 是固定死的；TLS 握手阶段控制器会读客户端发来的 SNI 域名去匹配 spec.tls[].hosts，如果域名没匹配上，控制器会回退出示一张默认自签证书，浏览器或 curl 校验就会直接报错。第二，现在 Ubuntu 24.04 自带的 OpenSSL 3、curl 8.x 以及 Go 语言运行时，都强制校验证书里的 subjectAltName，也就是 SAN 扩展字段，生成自签证书时只填旧式 CN 一定会被拒绝校验。第三，标准 Ingress 原生只面向 TLS 终止，如果业务需要端到端重加密或者四层 TLS 透传，与其折腾一堆私有注解，不如直接上原生支持 tls.mode 的 Gateway API。",

  "slide-10":
    "这一页左边是一份多路径加 TLS 终止的标准 Ingress 清单，大家注意它显式指定了 ingressClassName: traefik，tls 段里绑定了 ingress.example.com 和 ingress-tls Secret，rules 里同时演示了 Exact 精确匹配 /healthz、Prefix 分段匹配 /v1 和兜底路径 /，刚好对应咱们实验 10 的 Lab 4。\n\n右上角给大家准备了考场速写和 TLS 校验三板斧：CKAD 或 CKS 考场上时间紧，千万别从头手写几十行缩进，直接敲 kubectl create ingress demo --class=traefik --rule=\"host/v1=api-v1:80,tls=ingress-tls\" --dry-run=client -o yaml 先把骨架生成出来再微调；验证 HTTPS 时别只会加 -k 跳过校验，一定要用 curl --cacert 指定证书并配合 --resolve 把域名绑到入口 IP 上做严格信任链和 SAN 校验，再拿 openssl s_client 看清实际出示的证书信息。\n\n右下角则是企业存量迁移的标准四步法：第一步清点存量 Ingress 和依赖的 nginx 注解；第二步在集群并行装上 Envoy Gateway 实现零停机前提；第三步借助官方开源工具 ingress2gateway 把旧 Ingress 自动翻译成 HTTPRoute 草案并人工核验；第四步通过 DNS 或外部 LB 灰度切流，观察 24 到 72 小时无异常后再安全下线旧的 ingress-nginx。",

  "slide-11":
    "南北向入口打通了，现在我们转入同样关键的第三部分：NetworkPolicy 集群内微隔离与云节点 IMDS 元数据防护。大家千万记住，Kubernetes 默认的网络是完全扁平全通的，任何命名空间里的任何 Pod 都能直接去连生产数据库。这部分我们会把白名单三条铁律、考场头号陷阱 AND 与 OR 语义、Egress 漏放行 DNS 的真实事故，以及 169.254.169.254/32 的 SSRF 凭据窃取阻断一次性讲透。",

  "slide-12":
    "先看右上角卡片里的三条铁律，前提是你的集群用了支持 NetworkPolicy 的 CNI，比如咱们选的 Calico 或 Cilium，Flannel 是不支持的。第一，无策略等于全通；第二，只要某个 Pod 被任意一条 NetworkPolicy 的 podSelector 选中，对应方向立刻变成默认拒绝的白名单制，仅放行规则里显式允许的流量，其余全部静默丢弃表现为超时；注意 policyTypes 没声明的方向不受影响；第三，多条策略同时选中一个 Pod 时，允许规则按逻辑或并集叠加，NetworkPolicy 里根本没有显式 Deny 规则。\n\n接下来请大家瞪大眼睛盯住左侧 YAML 的第 9 到第 15 行，这就是 CKA、CKS 考场和生产里的头号翻车陷阱！在 ingress.from 列表里，同一个短横线下面同时写了 namespaceSelector 和 podSelector，它们之间是逻辑“且”，也就是 AND 关系——只放行 prod 命名空间里同时带有 app=order-api 标签的 Pod。如果你不小心在 podSelector 前面多加了一个短横线，把它们拆成了两个独立列表项，那就瞬间变成了逻辑“或”，也就是 OR 关系——不仅放行了 prod 整个命名空间的所有 Pod，还放行了当前命名空间带 app=order-api 的 Pod，权限瞬间放大无数倍！而独立的 ipBlock 因为前面带了单独的短横线，和第一项之间就是 OR 关系。另外只要开了 Egress，别忘了像下半段那样显式放行 kube-system 里 kube-dns 的 53/UDP 和 53/TCP。",

  "slide-13":
    "光讲理论大家可能印象不深，先看上半区这起非常经典的真实生产排障微案例：某支付团队给 payment 命名空间上线了严格的 Egress 白名单，只放行了支付网关和内部数据库 IP，结果 apply 完 10 秒钟，业务日志瞬间刷屏 UnknownHostException，连白名单里的服务都调不通了！原因很简单：他们声明了 policyTypes: [Egress]，却漏掉了发往 kube-dns 的 53/UDP 端口，导致 Pod 发给 CoreDNS 的域名解析包被 Calico 静默丢弃。补齐 53/UDP 和 53/TCP 规则后，马上用 nslookup 验证恢复。\n\n下半区则是 CKS 域 1 的高频考点：保护云节点元数据服务 IMDS。在 AWS、GCP、Azure 这些公有云上，每台节点 VM 都能通过固定的链路本地地址 169.254.169.254/32 访问元数据接口，拿到临时云凭据 IAM Role 或 Service Account Token 以及启动脚本。默认情况下业务 Pod 也能直连这个地址！一旦某个 Web 应用存在 SSRF 漏洞，攻击者就可以诱使 Pod 代发请求把宿主机云凭据偷走，哪怕这个 Pod 压根没有任何 K8s RBAC 权限，黑客依然能拿着云凭据直接接管对象存储、数据库甚至整套集群。而我们在业务命名空间挂上一条 Egress NetworkPolicy，放行其他流量但用 except 排除 169.254.169.254/32，就能在 CNI 层把它精准丢弃，而且就算攻击者改用内网域名 metadata.google.internal 绕过，解析后的目标 IP 依然是它，照样会被一并拦截！",

  "slide-14":
    "这一页左边是一份可以直接落地的命名空间级 IMDS 阻断模板。它用空的 podSelector 选中 prod 命名空间下的所有业务 Pod，声明 Egress 策略：第一条规则用 cidr: 0.0.0.0/0 配合 except: [169.254.169.254/32]，在保障现有业务零中断起步的同时，精准剔除云元数据地址；同时保留了下面放行 kube-dns 53 端口的规则，方便后续进一步把 0.0.0.0/0 收紧成严格白名单。\n\n右边的表格帮大家建立纵深防御视角：单靠一层往往有死角。第一层是云侧协议加固，比如 AWS IMDSv2 强制先发 PUT 拿会话令牌并把响应跳数限制为 1，GCP 强制要求 Metadata-Flavor: Google 请求头；第二层是今天讲的 K8s Egress NetworkPolicy，能在 CNI 层拦截普通 Pod，但它管不到共享宿主机网络的 hostNetwork: true Pod；第三层是终局方案 Workload Identity、IRSA 或 GKE Metadata Server，为每个 Pod 签发独立最小权限云身份。\n\n底部的三条避坑提醒务必牢记：第一，千万别无差别给 kube-system 套用阻断策略，否则会误伤需要读元数据的云控制器、CSI 驱动和节点监控；第二，牢记并集覆盖陷阱，因为没有显式 Deny，如果同命名空间里还有另一条写了裸 0.0.0.0/0 却没排除 169.254.169.254/32 的策略，它会直接把这条阻断策略覆盖放通；第三，必要时把 IPv6 元数据地址 fd00:ec2::254/128 或敏感内网管理网段一并加进 except。",

  "slide-15":
    "现在我们把第 9 章和第 10 章学到的所有零件全部组装起来，走查一次外部用户访问 https://shop.example.com 的完整六跳链路。第一跳用户浏览器发出 HTTPS 请求；第二跳外部 DNS 把域名解析到集群公网 LB 或节点 IP；第三跳流量进入 Envoy Gateway 或 Traefik 这类七层入口，在这里完成 TLS 终止解密、匹配路由规则和金丝雀权重分流；第四跳请求被路由到对应的四层 ClusterIP Service，背后由 EndpointSlice 实时维护健康后端列表；接着节点 Linux 内核里的 kube-proxy 规则直接完成 DNAT 把包转给第五跳业务 Pod，注意此时业务 Pod 正受 NetworkPolicy 入出站白名单与 IMDS 阻断策略的保护；当业务 Pod 需要查数据库时，会向 CoreDNS 解析 mysql.prod.svc，最后连上第六跳带 Headless Service 和 PVC 的 MySQL StatefulSet。\n\n将来在生产或考场遇到 503、502 或超时，千万别像无头苍蝇一样乱查，牢牢记住底部的“分层二分排障法”：要么由内向外、要么由外向内，依次执行 curl Pod IP 确认进程本身健康，curl ClusterIP 并查 EndpointSlice 确认四层转发，nslookup 确认 CoreDNS 解析，describe Gateway 或 Ingress 确认 Accepted、ResolvedRefs 和 TLS 证书有效，最后排查是否被 NetworkPolicy 误拦。",

  "slide-16":
    "我们用最后这一页把第 10 章完整收官。三大核心要点请大家带走：第一，随着社区 ingress-nginx 在 2026 年 3 月归档 EOL，生产和 CKA 主线全面转向 Gateway API 三层角色分离模型，Envoy Gateway 原生支持 URLRewrite、金丝雀权重和 TLS 终止；第二，针对 CKAD 和 CKS 仍实考的传统 Ingress，我们用积极维护的轻量 Traefik 掌握 ingressClassName、pathType 边界、SAN 证书以及 ingress2gateway 迁移四步法；第三，NetworkPolicy 记住默认全通、选中即白名单、短横线 AND/OR 和 DNS 53 放行，云上业务命名空间叠加 ipBlock.except 精准阻断 169.254.169.254/32 防 SSRF 窃取节点凭据。\n\n课后大家对照中间这 5 张卡片完成实验 10：Lab 1 和 Lab 2 必做，亲手跑通 Envoy Gateway 和入站隔离；Lab 3、4、5 强烈推荐一并敲完，把 Egress DNS 踩坑、Traefik Ingress TLS 和 IMDS 阻断全部实操验证一遍。至此整个网络篇就圆满结束了！网络通了之后，下一章第 11 章《持久化存储与 CSI》我们会深入 Volume、PV、PVC 和 StorageClass，解决有状态应用的数据怎么安全落盘与动态供应。我们第 11 章见。"
};
