"use strict";

module.exports = {
  "slide-01":
    "欢迎来到第 23 章，这是整门课程真正意义上的“总装车间”。前面十多章我们把 Pod、Deployment、StatefulSet、存储、网络、安全和交付工具一个个零件拆开练熟了，今天我们要用一个贴近生产的 WordPress 博客站点，把第 4 到第 22 章的核心机制严丝合缝地装配成一套完整闭环。\n\n特别同步一个关键生态基线：社区 ingress-nginx 已经在 2026 年 3 月 24 日正式归档退役，所以本章外网入口全面升级为 Envoy Gateway v1.10.0 实现的 Gateway API。整章严格对应实验 23 的七个 Lab，建议大家把它当成自己的毕业答辩项目来认真对待。",

  "slide-02":
    "这六项学习目标按真实生产项目从架构立项、逐层落地、验收检查、规范下线到平台自治的完整生命周期编排。我们会先从业务需求拆解出“数据与应用分离”的清晰架构，再用全书核心机制逐层总装，把 Secret、PVC、StatefulSet、Deployment、探针、Gateway API、HPA、PDB 和 NetworkPolicy 全部串成一条运转顺畅的生产链路。\n\n大家听课时务必重点盯住后半段三个最能拉开工程水平差距的硬核要点：第一是吃透多副本共享存储的物理边界，搞懂为什么实验环境的 local-path RWO 扛不住跨节点水平扩展；第二是掌握“通不通、丢不丢、够不够”三层实证验证、十二项上线前检查单和倒序安全清理；第三是把视野拔高到 CRD 与 Operator 调和循环，补齐“应用装完之后怎么持续自我管理”的最后一块拼图。",

  "slide-03":
    "在真实生产里，有经验的架构师接到业务需求，绝不会一上来就急着敲 kubectl 或者到处抄 YAML，第一步永远是先把需求拆清楚。我们要把业务方提的域名 HTTPS 访问、文章和图片绝不能丢、流量高峰能自动扩容、防止横向扫内网这几句人话，精准翻译成 Kubernetes 原生对象。\n\n整套设计里有一条必须刻进脑子的铁律：能无状态就无状态，必须有状态就给它最稳妥的家。初学者最常犯的反模式就是图省事，把 Nginx、PHP 和 MySQL 全塞进同一个 Pod，结果流量一来扩容前端，顺带着拉起一堆空数据库直接裂脑。我们翻到下一页，看看这五个子问题该怎么做技术决策。",

  "slide-04":
    "这张五问决策表就是整章的总设计纲领，也是你在面试系统设计和 CKA 综合大题里最通用的架构拆解模板。先看数据怎么放：数据库必须用 MySQL StatefulSet 配合 Headless Service 和独立 PVC，保证网络身份和持久化卷双稳定；再看凭据怎么管：密码通过 Secret 注入环境变量，清单里零明文，生产里再衔接 External Secrets Operator 和 etcd KMS v2 静态加密。\n\n接着看前端应用怎么跑：WordPress 业务逻辑无状态，放心交给 Deployment 多副本并配齐探针、preStop 优雅排空以及 HPA 和 PDB；外部流量怎么进：统一走 ClusterIP Service 配合 Envoy Gateway 实现的 Gateway API 取代已退役的 ingress-nginx；最后内部横向攻击怎么防：靠 NetworkPolicy 精确锁死 MySQL 的 3306 端口。\n\n把模糊的业务诉求逐条映射成标准组件和清晰隔离边界，拒绝“一个大容器全包”，这套系统才算真正立住了。下一页我们把这五个决策画进同一张拓扑图里。",

  "slide-05":
    "看懂这张全链路生产架构图，大家只要记住十二个字：一条现代入口、两层清晰分离、一道安全闸门。最上方外部用户通过 HTTPS 访问 wp.example.com，流量首先打到 Envoy Gateway v1.10.0 管理的 Gateway 完成 TLS 终止，再由 HTTPRoute 按域名和路径精准转发给 wordpress 命名空间下的 ClusterIP Service，经由 EndpointSlice 负载均衡到多个 WordPress 前端副本。\n\n应用层外圈挂着 HPA 自动扩缩和 PDB 维护保护，确保大促高峰能自动顶上去，节点升级执行 drain 时也不会瞬间断流。再看中间这道红色的 NetworkPolicy 零信任闸门，前端访问数据库必须经过它的安检，策略只放行来自 app 等于 wordpress 标签的 3306 端口请求和 53 端口 DNS 解析。假设同集群里其他命名空间有个测试容器被攻破了，黑客想横向扫描直连我们的 mysql-0，在这道闸门前会被直接拦截。\n\n最底层的数据层稳稳放在 StatefulSet、Headless Service 和 volumeClaimTemplates 派生的独立 PVC 里，前端无论怎么发版、重启和扩缩，底层数据库始终保持最小变更面。",

  "slide-06":
    "蓝图画好了，接下来正式进入逐层总装阶段。在集群里部署一套多层依赖的应用，落地顺序非常有讲究，一定要贯彻“自底向上、依赖先行”的工程逻辑。\n\n我们先起最底层、也是最不能丢数据的 MySQL 数据层并确认就绪；再部署无状态的 WordPress 前端与 Envoy Gateway 访问入口，把全链路流量打通；最后再把 HPA、PDB、探针、优雅终止和 NetworkPolicy 这些生产护城河逐层叠加。这个节奏和实验 23 的七个 Lab 严丝合缝，每装完一层立刻验证一层，出了问题一眼就能把根因锁死在当前层。",

  "slide-07":
    "先解剖数据层四件套各自的职责。第一件是 mysql-pass 这个 Secret，MySQL 通过 secretKeyRef 读取密码，YAML 清单里绝不出现明文，生产里进一步对接 KMS v2 加密或外部密钥库；第二件是 clusterIP 设为 None 的 Headless Service，它和 StatefulSet 联动，赋予数据库永不漂移的 DNS 身份 mysql-0.mysql.wordpress.svc。\n\n第三件和第四件是 StatefulSet 与 volumeClaimTemplates，它会自动给每个副本派生专属 PVC 比如 data-mysql-0，哪怕 mysql-0 所在节点故障重建，新 Pod 依然精准挂回自己原来的磁盘卷。\n\n这里务必把一个高频面试题讲透：既然教学环境只跑 1 个 MySQL 副本，为什么严禁用 Deployment 来跑？因为 Deployment 的 Pod 名字随机，而且所有副本共享同一个 PVC 声明，一旦触发滚动更新或重建延迟，新旧两个 MySQL 进程同时读写同一块底层数据卷，轻则文件锁死启动失败，重则直接写坏 InnoDB 表空间。记住标准答案：数据库哪怕单副本也要用 StatefulSet，生产高可用则用主从复制、托管 RDS 或数据库 Operator。",

  "slide-08":
    "数据库稳稳跑起来后，我们装配前端和外部入口。左侧 WordPress Deployment 藏着几个极具实战价值的细节：镜像固定版本 tag 严禁使用 latest；滚动更新配 maxUnavailable 为 0、maxSurge 为 1，保证新副本就绪后再停旧副本；readinessProbe 探测 /wp-login.php 确保真能提供服务再接流量，而 livenessProbe 故意用轻量的 TCP 80——大家千万记住，别把存活探针指到强依赖数据库的慢接口，不然数据库一抖动，kubelet 会把全部前端 Pod 连环重启引发雪崩；再加个 preStop sleep 5，给 Envoy 和 kube-proxy 摘除后端留足时间窗口。\n\n右侧访问层采用 Envoy Gateway v1.10.0 替代已退役的 ingress-nginx，落地 wp-gateway 和 wordpress-route，实操清单里建议幂等声明 GatewayClass eg，确保在不同集群反复执行都不会报错。\n\n这里必须同步我们在 2026 年 12 月 GCP 裸机 kubeadm 集群上的真实实测现象：没有云厂商 LoadBalancer 控制器时，Envoy 代理 Service 的 EXTERNAL-IP 会一直停在 pending，导致 kubectl get gateway 的顶层 PROGRAMMED 列显示 False，原因是 AddressNotAssigned。看到这个千万别慌！只要 describe 看到顶层 Accepted 为 True，各个 Listener 和 wordpress-route 的 Accepted、ResolvedRefs 全是 True，直接用 Envoy Service 的 ClusterIP 或 NodePort 带上 Host 头 curl，流量完完全全正常通透。",

  "slide-09":
    "页面顺利打开后，我们来看流量暴涨时的弹性扩展。手动扩容一条 kubectl scale 就能把 WordPress 拉到五个副本，自动扩缩则用 HPA——注意新版语法已经把旧的 --cpu-percent 弃用，统一改成 --cpu=60%，同时别忘检查集群是否装了 metrics-server 以及容器有没有写 CPU requests。\n\n但这一页最核心、也最容易让工程师在线上栽跟头的，是下半部分的存储访问模式边界。我们实验环境装的是 local-path-provisioner v0.0.35，它把数据落在节点本地目录，访问模式是 ReadWriteOnce 也就是 RWO，同一时间只能被单一节点挂载。当你把共享同一份 wordpress-pvc 的前端扩到多副本时，所有副本会被迫全部挤在同一台宿主机上，一旦这台节点宕机，整个站点瞬间全挂；如果调度器把新副本分到别的节点，甚至会直接卡死在挂载阶段。\n\n生产上要让多副本前端真正具备跨节点高可用能力，只有两条正解：要么改用支持 ReadWriteMany 的 NFS、CephFS 或云厂商 NAS、EFS；要么走更云原生的路子，用插件把用户上传的图片和媒体文件直传 S3、OSS、GCS 或 MinIO 对象存储，让 Web 层彻底无状态，再配 topologySpreadConstraints 跨节点打散调度。",

  "slide-10":
    "应用能跑通、能扩容了，和真正敢接真实生产流量之间，还隔着这五道护城河。第一道是探针加 preStop 与 terminationGracePeriodSeconds 的组合拳，把滚动发版和缩容时的 502 报错压到零；第二道是 PodDisruptionBudget，设 minAvailable 为 1，防止运维给节点打补丁执行 kubectl drain 时一口气把所有前端副本全部驱逐打空。\n\n第三道是 NetworkPolicy 东西向微隔离，默认拒绝 MySQL 入站，只放行 app 等于 wordpress 的 3306 端口，如果同时启用了 Egress 策略，千万别漏掉显式放行 CoreDNS 的 53 端口 UDP 和 TCP，否则服务域名解析立马全挂。第四道是 ResourceQuota、LimitRange 配合非 root、只读根文件系统和 PSA v1.38 基线，锁死租户资源和权限爆炸半径。\n\n第五道是 TLS 证书交给 cert-manager 自动签发续期，数据库建立定期逻辑备份和快照机制，且近三十天内必须有真实的恢复演练记录——从来没做过恢复验证的备份，出事时往往根本救不了命。教材 18.3.2 总结了完整的十二项上线前 Checklist，大家上线前务必逐条对照打勾。",

  "slide-11":
    "所有清单都 apply 完毕后，千万别只扫一眼 kubectl get pods 全是 Running 就宣布上线。生产级交付讲究三层实证，用客观结果兑现三项承诺。\n\n第一层验“通不通”：先用 describe 确认 wp-gateway 和 wordpress-route 的 Accepted 与 ResolvedRefs 都是 True，再携带 Host 头 curl 请求 /wp-admin/install.php，拿到 HTTP 200 和安装页面。这一条请求含金量极高，一次性证明了 Gateway API 路由、Service 和 EndpointSlice 转发、Pod 就绪、NetworkPolicy 放行以及 MySQL 连通五环全通。\n\n第二层验“丢不丢”：很多同学只读正在跑的 Pod 就以为持久化没问题，其实文件可能还躺在容器临时可写层里。严格的做法是向挂载目录写入 persist.txt，然后把全部 WordPress Pod 强删掉等控制器重建，再进全新 Pod 里读取原文件，同时验证 MySQL 重建后文章记录还在，这才算真证明数据稳稳落盘。第三层验“够不够”：检查 HPA 正常显示 CPU 利用率百分比而非 unknown，PDB 允许中断数大于等于 1，再起一个无关临时 Pod 去测连 mysql 3306，亲眼看到超时被阻断，最小权限才算真正落地。",

  "slide-12":
    "如果整套测试或业务需要下线清理，能不能图省事直接一把 kubectl delete namespace？生产上千万别养成这个危险习惯，规范清理必须严格遵守“先入口、再应用、后数据、最后凭据”四步倒序。\n\n第一步先删 HTTPRoute、Gateway、HPA 和 PDB，第一时间切断外部访问流量，避免后面删后端时用户撞上一片 502 和 503，同时也防止 HPA 在销毁过程中继续制造扩缩噪声；第二步再删 Deployment、StatefulSet、Service 和 NetworkPolicy，平稳回收运行态资源。\n\n第三步面对 PVC 一定要按下暂停键！Kubernetes 专门设计了删除 StatefulSet 默认不会自动删除它的 PVC，就是为了给你留一道防误删红线。尤其是我们实验用的 local-path-provisioner 默认回收策略是 Delete，一旦执行 kubectl delete pvc，宿主机上的 MySQL 数据目录会被物理清空且彻底不可逆。生产核心数据库 PV 回收策略建议设为 Retain，下线前务必反复确认备份已妥善归档，最后第四步再清理 Secret 和整个 Namespace。",

  "slide-13":
    "做到这里，细心的同学可能会琢磨一个深层问题：刚才用的 Gateway、HTTPRoute，还有 cert-manager 的 Certificate，都不是 Kubernetes 源码里原生的资源类型，它们是怎么长出来的？答案就是 CRD 加 Operator，这也是新版 CKA 明确纳入的新增高频考点。\n\nCRD 全称 CustomResourceDefinition，它允许我们在不改一行 Kubernetes 源码的前提下，向 API Server 注册新名词，同时自动获得 RBAC 鉴权、Watch 机制和 openAPIV3Schema 字段校验。但大家一定要建立这个核心认知：CRD 本身只是一张存进 etcd 的数据表结构，如果你只 apply 了一份自定义资源，集群里没有监听它的后台控制器，什么事都不会发生。\n\n真正赋予它生命力的是 Operator，也就是 CRD 加上自定义控制器——它把资深 DBA 和 SRE 手工做的主从切换、定时备份、故障自愈和证书续期写成了永不疲倦的代码。用一句话划清和第 21 章的分工：Helm 解决第一天怎么把应用打包安装和升级，执行完即退出；Operator 解决第二天装完之后怎么七乘二十四小时自我运维，生产里往往先用 Helm 把 Envoy Gateway 或 cert-manager 装上去，再通过声明 CR 驱动它们自动工作。",

  "slide-14":
    "这张全景图把 Operator 内部最经典的 controller-runtime 调和循环拆解得非常透彻。当你提交一份 CR 经 OpenAPI 校验存进 etcd 后，Operator 里的 Informer 会通过 List 和 Watch 同步变化并维护一份本地只读缓存，大幅降低对 API Server 的查询压力；Event Handler 过滤增删改事件，只把 namespace 加 name 这个极轻的 Key 扔进限速去重的 WorkQueue；随后核心的 Reconcile 调和函数取出 Key，读取最新期望 spec、查询集群实时状态、算出最小差异并执行创建或修复动作，最后把真实状态回写到 status.conditions。\n\n吃透 Reconcile 记住三条黄金法则：第一是面向状态而非面向事件，哪怕控制器重启漏掉了中间十次变更，只要拿当前现状和最新 spec 一比照样收敛到正确终态；第二是严格幂等，同一个 CR 跑一遍和跑一百遍结果必须完全一致，绝不能重复建出两个相同对象；第三是遇到外部 API 超时别死循环阻塞，快速返回错误让队列按指数退避自动重试。\n\nOperator 能力按成熟度分为一到五级，从基础安装一路进化到自动调优自愈。考场或线上排查 CRD 故障记住四步法：先 get crd 定位资源，再 explain 查字段定义，接着 describe 看 status.conditions，最后翻 Operator 控制器 Pod 的日志追报错栈。",

  "slide-15":
    "最后把配套的实验 23 七个 Lab 闯关安排给大家梳理清楚，这套演练几乎把全书最值钱的实操技能全串了起来。Lab 1 和 Lab 2 先把 MySQL 数据层和 WordPress 应用层稳稳立起来；Lab 3 亲手演练多副本扩展、HPA，并直观感受 local-path-provisioner v0.0.35 在 RWO 模式下的跨节点物理边界；Lab 4 全面用 Envoy Gateway v1.10.0 落地 wp-gateway 和 wordpress-route 完成域名发布。\n\n再叮嘱一遍我们 2026 年 12 月 GCP v1.38 集群实测踩过的细节：跑 Lab 4 时记得用幂等清单确认 GatewayClass eg 已声明创建，裸机环境下看到顶层 PROGRAMMED 显示 False 和 AddressNotAssigned 属于正常现象，检查 Listener 和 wordpress-route 条件全绿后，直接通过 Envoy Service 入口带 Host 头 curl 验通即可。\n\nLab 5 做强删全部 Pod 的持久化破坏性验证和倒序安全清理；Lab 6 是进阶生产化，补全 PDB、ResourceQuota 和 NetworkPolicy。毕业验收标准非常明确：合上实验手册独立从零跑通 Lab 1 到 5，并且能讲清每一行清单的设计动机，同时用 kubectl get crd 和 describe 看懂控制器怎么调和网关对象，你就真正达标了。",

  "slide-16":
    "走到第 23 章小结，全书所有的硬核工程原理和组件实战已经彻底合龙。我们最后回顾一遍今天总装起来的能力主线：架构上牢守“数据与应用分离”铁律，外网入口全面切换为 Envoy Gateway v1.10.0 实现的 Gateway API 告别已退役的 ingress-nginx，前端应用层靠探针、preStop、HPA 和 PDB 护航，东西向用 NetworkPolicy 精准锁死 3306 端口，底层数据层交给 StatefulSet、独立 PVC 和 Secret 稳稳托底。\n\n同时我们也把 RWO 与 RWX 的存储选型边界、“通不通、丢不丢、够不够”三层实证验证、先入口后数据的倒序安全清理，以及 CRD 加 Operator 的幂等调和循环全部装进了自己的工程工具箱。独立合上书跑通实验 23 的那一刻，你就已经具备独立交付生产级云原生应用的底气。下一章进入全书收官之战——第 25 章 CKA & CKAD 双证考试指南，我们把这套实战功力高效转化为考场高分。",

  "slide-17":
    "我们一起快速过一遍这六道综合思考题，做一次全书知识点体检。第一题，WordPress 前端逻辑无状态适合 Deployment 多副本弹性扩缩，而 MySQL 依赖稳定网络身份 mysql-0 和独立绑定 PVC，哪怕单副本也必须用 StatefulSet；第二题，local-path 是单节点挂载的 RWO，WordPress 扩到五副本会被迫挤在同一节点或跨节点挂盘失败，生产解法是换 RWX 共享存储或把附件外置到对象存储。\n\n第三题，改用 Gateway API 后访问返回 404，第一时间 describe httproute 盯紧 Accepted 和 ResolvedRefs 两个状态条件；第四题，倒序清理先删入口防 502、先删 HPA 防噪声拉起，最后人工复核再删 PVC 防止在 Delete 回收策略下物理销毁数据；第五题，写 MySQL 入站白名单仅放行 app 等于 wordpress 的 3306，一旦同时管了 Egress 千万别忘放行 CoreDNS 的 53 端口 UDP 和 TCP；第六题，CRD 注册数据结构 Schema，Operator 是常驻控制器，依靠幂等 Reconcile 循环持续将实际状态收敛到期望状态。\n\n这六道题几乎覆盖了 CKA 全部五个考试域，课后务必亲手把第五题的 NetworkPolicy 写一遍检验是否踩坑。第 23 章到此圆满完成，我们下一章见。"
};
