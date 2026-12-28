"use strict";

module.exports = {
  "slide-01":
    "欢迎进入整门课程最重要的一章——第 2 章，Kubernetes 概述与架构。我每次给企业做内训都会把话先说在前头：这一章就是全书的总地图，后面整整 17 章不管讲 Pod、网络、存储、安全还是排障，全都是长在今天这张架构图上的枝叶。\n\n所以今天大家千万不要急着去背 YAML 缩进，也不要纠结命令行参数记不住。咱们这一章只干四件大事：把六个核心概念的边界划清楚、把声明式和控制循环的思维建立起来、把控制面和数据面七大组件的协作机制看透、再掌握统一的对象模型和 kubectl 用法。这章直接对应新版 CKA 域 1 集群架构 25% 的权重，更是域 5 排障的底层地图。学完理论后，章末咱们还会用免费的 Killercoda 沙盒亲手验证一遍。先来看本章的学习目标。",

  "slide-02":
    "屏幕上列了八个学习目标，看起来挺多，我帮大家归成四大模块来消化会轻松很多。第一块是基础词汇表，搞清 Kubernetes 的来历定位和六大核心概念，特别是它们谁管物理层、谁管逻辑层；第二块是设计的灵魂，吃透命令式和声明式的代差，看懂控制循环怎么把期望状态和当前状态不断拉平。\n\n第三块是打开引擎盖看机械构造，包括控制面四组件、数据面三组件各自干什么、怎么绕着 API Server 做星型通信，以及所有资源通用的对象骨架；第四块则是实操抓手，学会用 kubectl 和 kubeconfig 切换多集群，顺带了解 Kubernetes v1.38.0 刚转正的两个好用新特性。整个节奏坚持“先在脑子里建好架构图，再进沙盒动手验证”。下面咱们正式进入 2.1 节，先回答最根本的问题：Kubernetes 到底是什么？",

  "slide-03":
    "先进入 2.1 节，咱们花几分钟把 Kubernetes 的全局定位定清楚。这一节主要顺着三条线走：第一，聊聊它的身世来历，看看它是怎么从 Google 内部十余年大规模生产系统里脱胎出来的；第二，直接接上第 1 章末尾留下的单机容器七大痛点，看看它如何逐一见招拆招；第三，把这些能力抽丝剥茧，提炼出它对运维和开发团队给出的四项核心设计承诺。\n\n听这一节的时候，大家可以顺手在脑海里回放一下上一章凌晨三点单机 Docker 崩溃的画面，你立刻就能体会到，Kubernetes 绝对不是为了炫技造出来的复杂怪兽，而是大规模生产痛点倒逼出来的标准答案。我们看下一页。",

  "slide-04":
    "先看定义，Kubernetes 简称 K8s，是一个开源容器编排平台，负责自动化管理容器化应用的部署、调度、扩缩容、网络、存储和自愈。顺便分享两个很有画面感的小知识：为什么简写叫 K8s？因为首字母 K 和尾字母 s 中间正好夹着 8 个字母 ubernete，跟国际化叫 i18n 是一个道理；而 Kubernetes 这个词源自希腊语，意思是“舵手”或“领航员”。大家想象一艘满载标准化集装箱的远洋巨轮，容器就是集装箱，而 Kubernetes 就是掌舵的人，决定每个箱子放哪层、坏了怎么补、遇到风浪怎么调配。\n\n它的技术出身非常硬核。Google 在内部用了一套叫 Borg 的超大规模集群管理系统十几年，每周调度数十亿个容器，2014 年把这套踩过无数坑提炼出来的架构思想开源，做成了 Kubernetes，所以业界常叫它“开源版 Borg”。2015 年它被捐赠给 CNCF，2018 年 3 月成为 CNCF 史上第一个毕业项目，后面 Prometheus、containerd、Envoy 也陆续跟它一起成了毕业项目。\n\n今天从海外的 AWS EKS、GCP GKE、Azure AKS，到国内的阿里云 ACK、华为云 CCE，全球所有主流公有云全线提供托管 K8s 服务，它已经是无可争议的云原生行业事实标准。接下来看看，它具体拿出什么武器解决第 1 章的单机痛点。",

  "slide-05":
    "大家看屏幕这张对照表，左边全是我们第 1 章聊过的单机容器灾难，右边就是 Kubernetes 给出的原生机制，其实这张表正好也是整本教材的目录索引。容器崩溃或节点宕机无人管，靠控制循环和控制器实现自愈，这是今天 2.3 节和第 5 章的重点；大促流量波动，靠手动 scale 加自动 HPA，以及 v1.38.0 正式转正的原地垂直扩缩容，第 7 章展开。\n\n容器重启 IP 就变，靠 Service 分配固定虚拟 IP 加 CoreDNS 域名解析来兜底；多副本流量分发，四层靠 Service 和 kube-proxy，七层流量路由和灰度切分靠第 9 章的 Gateway API，我们实测用的是 Envoy Gateway v1.10.0。刚才问过大家，进程活着但线程池死锁算不算健康？不算！所以第 4 章有 startup、readiness、liveness 三探针协同把关。容器删除丢数据，第 10 章用 PV、PVC、StorageClass 和 CSI 解决；密码配置散落各处，第 8 章用 ConfigMap 和 Secret 解耦，第 13 章再叠加上静态加密。除此之外，教材里还补了第八个痛点——多团队混用集群互相干扰，这就靠 Namespace、RBAC、ResourceQuota 和 NetworkPolicy 一起隔离。把这些机制再往上抽象一层，就是下一页的四大核心承诺。",

  "slide-06":
    "这四大核心承诺其实是 Kubernetes 的设计宣言，每一条都值得细品。第一条“声明式而非命令式”和第二条“自愈”是连在一起的：你只负责把最终想要的状态写进 YAML，集群永不停止地把现状往期望状态拉齐，不管是进程崩了、节点断电还是你调大了副本数，系统全都自动处理，彻底把运维从手工救火里解放出来。\n\n第三条“可移植”，同一套容器镜像和标准 YAML 清单，今天跑在自建机房裸机上，明天迁到 GCP、AWS 或阿里云的托管集群里都能平滑运行。不过我得用一线经验给大家提个醒，可移植是相对的：无状态业务迁移极顺滑，但如果你大量强绑定了某家云厂商专有的注解、云盘快照格式或专有负载均衡器，跨云迁移依然会有改造成本。\n\n第四条“可扩展”往往最容易被新手低估，但它才是 K8s 称霸十年的真正护城河。靠着 CRD 自定义资源、Operator 控制器和 CRI、CNI、CSI 插件体系，K8s 早就不仅是个容器编排器，而是变成了一套可编程的云原生平台底座——不管是我们用的 Calico v3.32.4、Envoy Gateway v1.10.0、Helm v4.3.3 还是 Headlamp，全都像插件一样无缝长在这个底座上。下面进入 2.2 节，一口气吃透六个核心概念。",

  "slide-07":
    "下面正式进入 2.2 节，六大核心概念详解：集群与节点、Pod、工作负载控制器、Service、命名空间，以及标签与选择器。很多同学以前看速成博客，每个概念只背了一句话定义，结果一到画架构图或者写 YAML 就开始打架——比如以为 Node 是属于某个 Namespace 的，或者以为 Service 真的占了一台服务器转发流量。\n\n所以这一节咱们绝不满足于背名词解释，每个概念都要把它的设计动机、底层逻辑和边界清清楚楚拆开讲透，最后再用一张完整的关系图把六个概念严丝合缝地拼起来。咱们先从物理底座“集群与节点”讲起。",

  "slide-08":
    "先看物理层。集群 Cluster 就是一组计算节点的集合，Kubernetes 把这堆物理机或虚拟机统一起来，对外呈现成一台可以统一调度的“超级计算机”。集群里的每台机器叫节点 Node，按职责严格分成两类。\n\n第一类是控制面节点 Control Plane，老版本资料里常叫 Master，上面跑着集群的大脑组件，一会儿 2.4 节逐个拆。控制面节点默认会被打上一层保护污点，不让普通业务容器调度上来，防止业务把大脑的资源抢光。真实生产环境里，控制面通常部署 3 个节点——注意一定是奇数个，原因是为了满足底层 etcd Raft 共识算法的多数派投票要求，做到控制面高可用。第二类是工作节点 Worker Node，专门扛业务容器，业务量涨了随时横向加机器就行。\n\n不管是控制面还是工作节点，每台节点上都稳稳跑着数据面三件套：kubelet 节点代理、kube-proxy 转发规则同步器，以及容器运行时 containerd v2.4.3。控制面怎么知道某台节点是死是活？全靠 kubelet 定期上报心跳，心跳正常显示 Ready，超时失联就变 NotReady。记住一个铁律：以后排查任何集群级问题，第一步永远是敲 kubectl get nodes -o wide，先看所有节点是不是全是 Ready。理清了机器，再看机器上跑的最小单元——Pod。",

  "slide-09":
    "请记住全书最核心的基石：Pod 才是 Kubernetes 调度的最小单元，而不是单个容器。为什么要在容器外包一层 Pod？因为生产里经常需要“主业务容器 + 辅助 Sidecar 容器”紧密协作，比如主应用加日志采集或 Envoy 代理；分开调度可能落到不同机器，本地文件和通信全乱套。\n\n于是 Pod 把紧密协作的容器捆成一个“轻量级逻辑主机”，一起调度、同生共死，共享四样东西：同一个 Network 命名空间（共用 Pod IP 和端口空间，内部走 localhost 零开销通信，注意别抢同一端口）、同一个 UTS 主机名、共享 Pod 级存储卷，以及同一生命周期。从 v1.33 到 v1.38.0 还原生支持了 Sidecar 机制，第 4 章详解。\n\n每个 Pod 由 Calico v3.32.4 等 CNI 分配集群内唯一 IP（课程网段 10.244.0.0/16），但 Pod IP 是临时的，重建即变！Pod 就像随时可替换的牲口而非宠物，这正是 Service 存在的直接原因。接下来看谁来管这一群 Pod——工作负载控制器。",

  "slide-10":
    "在真实生产集群里，咱们几乎从来不直接去创建一个裸 Pod。为什么？因为裸 Pod 就像没人管的孤儿，一旦容器崩了或者它所在的节点断电了，裸 Pod 彻底消失，谁也不会帮你重建。所以生产里我们一律把 Pod 交给工作负载控制器去管，你只声明要什么样子的 Pod、要几个、怎么升级，控制器替你兜底。\n\n屏幕上是必须背得滚瓜烂熟的五大控制器。最常用的是 Deployment，专治无状态多副本应用，它底层通过管理 ReplicaSet 死死守住期望副本数，天生支持滚动更新、一键回滚和扩缩容。第二个是 StatefulSet，专门伺候有状态、讲究顺序的应用，比如 MySQL 主从、etcd、Kafka，它给每个 Pod 发固定编号像 web-0、web-1、web-2，配 Headless Service 拿稳定域名、每人绑一块独立的 PVC 磁盘，而且部署从 0 往后按序来，缩容严格倒序回收。\n\n第三个是 DaemonSet，保证集群里每个符合条件的节点恰好跑 1 个副本，最典型的就是每台节点都要装的网络插件 calico-node、监控采集 node-exporter 和日志采集 Fluent Bit，而且新节点一加入集群它自动补齐。第四个 Job 管一次性批处理任务，跑到成功退出 Completed 为止，用 backoffLimit 限制失败重试次数。第五个 CronJob 按标准 Cron 表达式比如每天凌晨两点定期拉起 Job 跑备份或报表。记住底部那句选型口诀：无状态 Deployment、有状态 StatefulSet、每节点 DaemonSet、一次性 Job、定时 CronJob。管好了 Pod 副本，下面解决怎么稳定访问它们——Service。",

  "slide-11":
    "前面说过，Pod 是朝生暮死的，重建一次 IP 就换一次；而且一个 Deployment 后面动辄挂着十个副本，上游业务代码总不能把十个 Pod IP 写死在配置文件里吧？Service 就是为了彻底终结这个痛点而生的稳定入口。\n\n它的工作链条非常干净：你建一个 Service，用 selector 标签选择器去圈定后面哪些健康 Pod 归它代理，系统会把这些 Pod 的 IP 和端口实时维护进 EndpointSlice 对象里；同时 Kubernetes 会给这个 Service 分配一个在生命周期内永不改变的虚拟 IP，叫 ClusterIP，默认来自 10.96.0.0/12 网段；接着每个节点上的 kube-proxy 把转发规则写进 Linux 内核，发往这个 ClusterIP 的流量直接由内核做 DNAT 负载均衡打给后端 Pod；最后集群里的 CoreDNS 把 Service 名称自动解析成这个 ClusterIP。于是上游业务只需要访问服务名，完全不用管底层 Pod 怎么生生灭灭。\n\n教材里列了五种 Service 类型，咱们快速建立直觉：ClusterIP 是默认首选，仅集群内部互访；NodePort 在所有节点开放一个 30000 到 32767 的端口对外暴露，适合测试或自建环境；LoadBalancer 对接公有云自动建云负载均衡；ExternalName 比较特别，它没有虚拟 IP 也不转发，只是返回一条 DNS CNAME 指向集群外的云数据库或第三方域名；Headless 是把 clusterIP 设为 None，DNS 直接把所有后端 Pod IP 列表返回给调用方，专门配合 StatefulSet 或客户端自控负载使用。记死一句：在集群里，微服务互访和 Envoy Gateway v1.10.0 的后端目标，永远只指 Service，绝不碰裸 Pod IP。",

  "slide-12":
    "如果一家公司只有一个 Kubernetes 集群，但里面同时跑着开发、测试、生产环境，或者订单、支付、风控十几个团队，全堆在一起肯定撞名又混乱。命名空间 Namespace 就是把一套物理集群在逻辑上切分成多个独立的虚拟工作空间。\n\n它提供三层逻辑隔离：第一是名称隔离，同一个 Namespace 里不能有两个同名的 Deployment 或 Service，但跨 Namespace 可以同名共存；第二是权限隔离，配合第 11 章的 RBAC，你可以把开发同学的权限严严实实锁死在 dev 命名空间里；第三是资源配额隔离，用第 7 章的 ResourceQuota 和 LimitRange 限制每个团队最多吃多少 CPU 和内存。\n\n集群装完默认自带四个内置命名空间，大家都要认识：default 是你不加 -n 参数时默认落脚的地方；kube-system 是心脏重地，kube-apiserver、etcd、CoreDNS 和 Calico 全跑在这里；kube-public 公开可读，存放像 cluster-info 这种集群引导信息；还有教材里特别提到的第四个——kube-node-lease，专门存放各节点的高频心跳租约对象 Lease，用来大幅减轻心跳对控制面的压力。最后敲黑板讲一个血泪避坑点：命名空间绝对不隔离网络！默认情况下，dev 命名空间里的一个测试 Pod 可以直接 curl 通 prod 命名空间里的生产数据库。要想做网络隔离，必须靠第 9 章的 NetworkPolicy 来配白名单防火墙。",

  "slide-13":
    "学完前面五个概念，大家有没有发现一个问题：Deployment 怎么知道哪些 Pod 归自己管？Service 怎么知道把流量发给哪些 Pod？答案全靠第六个核心概念——标签 Label 与选择器 Selector。它们是整个 Kubernetes 松耦合架构的万能粘合剂。\n\n标签就是贴在对象身上的结构化键值对，比如 app=web、env=prod、tier=frontend、version=v1.2。选择器则用来按标签捞对象，支持两种语法：一种是等值选择器，比如 kubectl get pods -l app=web,env!=dev，支持等于、双等于和不等于；另一种是集合选择器，比如 app in (web,api) 或者 tier notin (legacy)，支持 in、notin 和 exists，表达力更强。在 Deployment 里靠 matchLabels 认领受管 Pod，在 Service 里靠 selector 筛选流量后端，到了第 6 章调度器还靠节点标签选机器，第 9 章 NetworkPolicy 靠标签画防火墙。\n\n这里顺便把新手最容易混淆的一对概念拎清：标签 Label 和注解 Annotation 有什么区别？特别好记——Label 是给机器看的“身份证号和索引”，字符集和长度都受严格限制，可以被 Selector 匹配筛选；Annotation 是给人或外部工具看的“备注栏”，里面随便放几千字的 JSON、告警值班人邮箱、Git 提交号都行，但永远不能被 Selector 用来做筛选。下面我们把这六个概念拼成一张全景关系图。",

  "slide-14":
    "大家停下来把屏幕这张架构图仔仔细细扫十秒钟，这是全书最容易让人豁然开朗的一张图。很多初学者学了半个月 K8s，脑子里还是浆糊，根本原因就是把物理边界和逻辑边界混成了一锅粥。\n\n大家顺着蓝框、黄框、绿框看三组铁打的边界关系：最外层蓝色大框是 Kubernetes 集群，集群直接包含两类物理资源——左侧的控制面节点和右侧的若干工作节点 Worker Node。请特别注意，Node 是集群级资源，它绝对不属于任何 Namespace！你永远不可能看到“dev 命名空间下的 node-1”。\n\n中间黄色虚线框才是逻辑边界——命名空间 Namespace，比如 prod 或 dev。咱们平时写的 Deployment、StatefulSet、Service 和 Pod，全都是装在 Namespace 里的逻辑对象。在 Namespace 内部，控制器和 Service 并不直接写死 Pod 的名字或 IP，而是通过灰色的 Label Selector 松耦合地关联到带有对应标签的 Pod。最后，当控制面的调度器拍板决定落点后，这些逻辑上的 Pod 就会沿着底部的粗箭头，真正被调度到右侧某台物理 Worker Node 上，由那台机器上的 kubelet 驱动 containerd v2.4.3 拉起容器运行。把这张图的物理与逻辑分层刻进脑海，你后面看任何复杂架构都不会迷路。",

  "slide-15":
    "讲完六个概念，我结合十年一线生产经验，给大家补一页企业级落地设计指南——命名与标签规范。一个人做实验怎么起名都无所谓，但只要上了多人、多团队协作的生产集群，没有统一规范，不出三个月集群就会变成查不清归属、分不清账单的资源垃圾场。\n\n先看右侧这套 Kubernetes 官方推荐的标准标签体系，前缀统一是 app.kubernetes.io/，包含 name 应用名、version 版本号、component 组件角色比如 api 或 db、part-of 所属大系统、managed-by 部署工具比如 helm。强烈建议大家在公司落地直接抄这套标准，因为 Helm v4.3.3、Prometheus、Argo CD、Headlamp 还有云厂商的成本分摊中心，全都原生识别这些键名！至于值班联系人 oncall、负责团队 owner-team、成本中心 cost-center，因为不需要拿来做流量筛选，正好老老实实放进 annotations 注解里。\n\n再看左侧的命名规范。命名空间推荐用“业务域或团队-环境”，比如 order-prod、infra-monitoring；切记要遵守 RFC 1123 域名规范，不能超过 63 个字符，绝对不能用下划线，否则 DNS 解析直接报错。各类对象名建议带上清晰后缀，Service 加 -svc，ConfigMap 加 -config，Secret 加 -secret，HTTPRoute 加 -route，PVC 加 -data。记住一句设计口诀：命名是给人看的，一眼识别归属和用途；标签是给机器用的，用来自动路由、监控和分账。六大概念落地完毕，下面进入整本书的思想灵魂——2.3 节。",

  "slide-16":
    "接下来进入 2.3 节，命令式与声明式，以及控制循环。如果说刚才的六个概念是让你认识 Kubernetes 里的零件，那么这一节讲的就是驱动整台机器运转的发动机和哲学思想。\n\n我可以负责任地说，吃透这一节，你才真正跨过了“传统运维写脚本”到“现代云原生工程师”的那道门槛。接下来咱们通过三件事把它彻底讲透：第一，拆穿命令式和声明式两种操作哲学的本质代差；第二，看懂期望状态和当前状态是如何协作的；第三，顺着控制循环完整走查一遍 3 个副本的诞生和自愈全过程。",

  "slide-17":
    "咱们先看左右两边两种截然不同的操作哲学。左边叫命令式 Imperative，核心是“告诉我每一步怎么做”。就像你在单机上敲 docker run nginx、docker restart、docker stop，你下达一条具体动作指令，系统乖乖执行完就忘了，它根本不关心你最终想要什么结果。这种方式在临时排障或快速测试时非常爽，但没有任何状态记录，机器重启或者容器崩了，系统绝不会替你补救。\n\n右边叫声明式 Declarative，核心是“告诉我你最终要什么状态”。你写好一份 YAML 清单，里面清清楚楚声明“我要 3 个 nginx:1.27 的副本”，然后执行 kubectl apply -f web.yaml 把这份期望状态交给 Kubernetes。至于集群现在有几个副本、缺几个、该建在哪台机器上，你一概不用管，系统自己算出执行路径，更重要的是，它会把这份蓝图死死记住，7 乘 24 小时替你守住底线。\n\n还记得第 1 章末尾我举的空调例子吗？命令式是你每隔半小时手动按遥控器开关制冷；声明式是设定恒温 26 度，房间热了自动制冷、冷了自动待机。下面咱们落到具体的 kubectl 操作层面，看看为什么有三种操作模式。",

  "slide-18":
    "落到咱们天天敲的 kubectl 命令上，其实存在三种操作模式，大家在实战和 CKA 考试里全都会碰到，一定要分清各自边界。第一种叫命令式命令，比如 kubectl run、scale、expose、delete，敲完立马生效，速度最快，最适合临时起个排障容器，或者在 CKA 考场上配合 --dry-run=client -o yaml 快速生成一份 YAML 骨架，免去手敲缩进的痛苦。\n\n第二种叫命令式对象配置，典型代表是 kubectl create -f 和 replace -f。很多新手以为只要用了 YAML 文件就是声明式，其实大错特错！create -f 只是把 YAML 当成一条一次性创建指令：如果集群里已经存在同名对象，你再敲一次 create -f，API Server 直接给你甩一个 AlreadyExists 报错。\n\n第三种才是真正的生产标准——声明式对象配置 kubectl apply -f。它会把文件作为唯一事实来源，对象不存在就自动创建，对象已经存在就自动比对差异、做局部增量补丁更新。正因为这个天壤之别，咱们在生产流水线里必须用 apply，下一页具体拆解背后的四大工程原因。",

  "slide-19":
    "为什么所有大厂的生产规范和 CI/CD 流水线都死磕 kubectl apply 呢？背后有四条硬邦邦的工程逻辑。第一，意图即代码，也就是常说的配置即代码 IaC。把 YAML 清单全放进 Git 仓库里，谁在什么时候把副本数从 3 改成了 5、把镜像从 v1 升到了 v2，全都有 Git Commit 留痕，上线前能做 Code Review，出了事故直接 git revert 回滚。\n\n第二是幂等性 Idempotency。你可以对着同一份 YAML 连续敲一百遍 kubectl apply，最终集群状态完全一模一样，既不会报错也不会多建出一百份资源。自动化流水线最怕的就是重跑失败，幂等性是自动化的生命线。第三是持续自愈，期望状态一旦落进 etcd，控制面就会无限次把偏离拉回正轨。第四是团队协作标准，多个人维护同一个服务，各自改各自的字段再 apply，靠增量补丁安全合并，而 create 只能建一次根本没法协作。\n\n记住底部那句金句：命令式是手把手教系统干活，声明式是给系统一张目标蓝图，让它自己达成并且替你守住。那系统内部究竟靠什么机器来守住这张蓝图？翻到下一页，掀开核心引擎——控制循环。",

  "slide-20":
    "这就是全书含金量最高的一张机制图：控制循环 Control Loop，源码里也叫 Reconcile Loop。无论是内置控制器还是第三方 Operator，内部跑的统统是这个永不停止的三步死循环。\n\n第一步观察当前状态，通过 API Server 的 Watch 长连接收变更事件；第二步对比差异，把用户写在 spec 里的期望和系统写在 status 里的现实逐项比对；第三步执行调和，一致则继续观察，有偏差就立刻创建、删除或更新对象，再回到第一步。达成一致绝不是终点，循环永不停止。\n\n往深处剥一层，每个控制器内部都有通用的“三件套”：Informer 和 Reflector 维护 Watch 长连接和本地只读缓存，防止高频查询打爆 API Server；WorkQueue 把变化对象的 Key 去重并做限速重试；Worker 也就是 Reconciler 取出 Key 执行幂等调和。你看，自愈是现实少了补齐，弹性是期望涨了补齐——两者底层压根就是同一套引擎！",

  "slide-21":
    "光看抽象循环可能还有点飘，咱们拿一个最经典的场景完整走查一遍：当你敲下 kubectl apply 提交一份 replicas 等于 3 的 Deployment 时，幕后究竟上演了一场怎样的接力赛？\n\n第一棒，用户敲下 apply，期望状态落到 API Server 并存进 etcd。第二棒，Deployment 控制器通过 Watch 看到新来了一个 Deployment，它不直接建 Pod，而是调和创建一个子对象 ReplicaSet，写上期望 3 个副本。第三棒，ReplicaSet 控制器 Watch 到新 ReplicaSet，对比发现当前 0 个、期望 3 个，立刻向 API Server 发起创建 3 个 Pod 对象的请求——注意这时 Pod 还是 Pending 状态，还没分配机器。第四棒，调度器 kube-scheduler Watch 到有 3 个没填 nodeName 的 Pending Pod，算完过滤和打分，分别把它们绑定到具体的 Worker 节点。第五棒，目标节点上的 kubelet Watch 到有新 Pod 派给了自己，通过 CRI 叫 containerd 拉起容器并上报 Running。\n\n现在 3/3 全部健康，期望达成，但循环没停！假如半夜某台机器上的一个 Pod 突然崩溃或者被人手抖删了，ReplicaSet 控制器瞬间通过 Watch 观察到当前只剩 2 个，和期望的 3 个出现偏差，立刻调和补建一个全新 Pod，几秒钟恢复 3/3！大家一定要品出这里面极致的解耦之美：Deployment 管版本和 RS，RS 管数量，Scheduler 管落点，kubelet 管运行，全程通过 API Server 异步接力，没有任何两个组件直接点对点硬连。下面进入 2.4 节，咱们把控制面这四个大脑组件逐个拆开细看。",

  "slide-22":
    "前面走查 3 副本接力赛时，大家已经听到了好几个大脑组件的名字：kube-apiserver、etcd、kube-scheduler，还有 kube-controller-manager。接下来 2.4 节，咱们把控制面这四大金刚挨个请上手术台，把每个组件具体做什么、内部怎么运转、以及为什么非要这样设计彻底讲透。\n\n听这一节时大家先记住一条贯穿全架构的铁律：控制面所有组件全部围绕 kube-apiserver 形成星型拓扑，绝不允许任何组件越过 API Server 私下读写数据库或直接指挥节点，这样才换来了极致的统一管控与解耦。咱们先看处于宇宙中心位置的 kube-apiserver。",

  "slide-23":
    "kube-apiserver 是整个集群唯一的 REST API 网关和管控总大门。不管是你本地敲的 kubectl，还是控制面的调度器、控制器，还是工作节点上的 kubelet，甚至集群里跑的 Headlamp 或业务 Pod，只要想读或者改集群状态，统统只能找它。\n\n当一条写请求冲进 kube-apiserver 时，必须依次闯过五道严密关口。第一关叫认证 Authentication，回答“你是谁”，靠校验 X.509 客户端证书、Token 或 OIDC 令牌，通不过直接甩 401。第二关叫授权 Authorization，回答“你能干什么”，拿 RBAC 权限规则逐条比对，没权限直接甩 403。第三关叫准入控制 Admission，回答“你这请求合不合规”，先过 Mutating 变更准入给对象补默认值或注入 Sidecar，再过 Validating 校验准入，包括 v1.38 原生的 CEL 表达式策略，不合规照样当场拦下。前三关缺一不可，绝不让脏请求污染底层存储。通过前三关后，第四步才真正持久化写进 etcd，第五步返回响应，并立刻通过 Watch 机制把变更事件广播给所有订阅它的控制器。\n\n除了这五步管道，kube-apiserver 还有两项核心绝活：一是刚才说的 Watch 长连接，它是所有控制循环的眼睛；二是 API 发现机制 Discovery，你平时敲 kubectl api-resources 和 kubectl explain 能查到所有内置资源和自定义 CRD 字段，全靠它动态提供元数据。把所有入口收归这一处，认证、审计、限流全在一处搞定；反过来说，apiserver 一旦起不来，整个集群的管理入口就全盲了。下面看它背后唯一有状态的数据库——etcd。",

  "slide-24":
    "etcd 是集群唯一的长期记忆，所有 Pod、Deployment、Service、Secret 和 RBAC 都按键值对存在里面，像 /registry/pods/default/nginx。它底层跑 Raft 分布式共识，生产一定部署 3 或 5 个奇数节点。为什么绝不装 4 个？因为 Raft 要求多数派也就是节点数除以 2 向下取整再加 1 存活才能写入：3 节点容忍挂 1 台，5 节点容忍挂 2 台；而 4 节点同样只能挂 1 台，容错没增加反而平添复制和投票开销。\n\n再记死三条 CKA 与生产铁律：端口 2379 给客户端且只允许 apiserver 和 etcdctl 连，2380 给节点间 Raft 同步；Secret 默认明文或 base64 落盘，生产必须配第 13 章的 KMS v2 静态加密；etcd 只存集群元数据，绝不存业务数据。\n\n最关键的警告：控制面其他组件全是无状态的，崩了重启就能恢复；但 etcd 一旦损坏且无备份，集群彻底失忆且无法从节点反推重建，定时快照与恢复演练是每个管理员的保底生命线。",

  "slide-25":
    "第三个控制面组件叫 kube-scheduler，集群的调度器。它的职责极其纯粹：死盯着 API Server，一旦发现有新创建的 Pod 状态是 Pending 且 spec.nodeName 为空，就立刻站出来做分配决策，帮这个 Pod 挑一台最合适的 Worker 节点。\n\n它的决策算法分成极其清晰的两阶段流水线。第一阶段叫过滤 Filtering，把所有硬性约束逐条筛一遍：这台节点剩余 CPU 和内存够不够满足 Pod 的 requests？标签符合 nodeSelector 和节点亲和性吗？节点上有污点，这个 Pod 能容忍吗？主机端口有没有冲突？节点是不是正在报磁盘压力？凡是不达标的节点一票否决。万一过滤完之后，合格的候选节点变成了 0 个，调度直接失败，Pod 就死死卡在 Pending 状态，同时调度器往对象里写一条 FailedScheduling 事件。\n\n如果筛完之后还有 1 台以上的候选节点，就进入第二阶段打分 Scoring，权衡各种软偏好：哪台机器放上去之后 CPU 和内存最均衡？怎么跟同应用其他副本打散到不同节点或可用区？哪台机器本地已经缓存了这个镜像能秒启？综合得分最高的那台机器胜出。最后大家千万注意：调度器选完胜出节点后，它绝不会自己跑去连那台机器启动容器！它唯一做的动作，就是调用 API Server 把胜出节点的名字写进 Pod.spec.nodeName 里，任务结束。排障关联记牢：以后看到 Pod 一直 Pending，十有八九卡在第一阶段过滤，第一时间敲 kubectl describe pod 翻到底部看 Events 里的 FailedScheduling 原因。",

  "slide-26":
    "第四个控制面组件叫 kube-controller-manager，你可以把它想象成“控制器的超级工厂”。Kubernetes 里有几十个内置控制器，屏幕列了最核心的几个：Deployment 控制器管滚动更新和子级 ReplicaSet，ReplicaSet 控制器死守 Pod 副本数，DaemonSet 控制器确保每节点一个守护进程，Job 和 CronJob 控制器管批处理和定时任务，EndpointSlice 控制器实时把健康 Pod IP 同步给 Service，Node Lifecycle 控制器盯节点心跳超时并触发驱逐，还有 Namespace 和垃圾回收 GC 控制器清理删除后的残余对象。\n\n很多同学会好奇：既然有几十个逻辑上完全独立的控制器，干嘛不拆成几十个独立的进程和 Pod 来跑，非要硬打包进 kube-controller-manager 这一个二进制文件里？答案很务实——为了降低部署、升级和高可用选主的运维复杂度。打包成一个进程之后，kubeadm 只需要管理这一个静态 Pod，高可用时只需要做一次 Lease 选主，但进程内部各个控制器依然跑在独立的 goroutine 协程里，各自维护自己的控制循环互不干扰。\n\n另外顺带提一句第五个可选控制面组件 cloud-controller-manager。如果你用的是 AWS、GCP、阿里云这类公有云托管集群，它会负责对接云厂商 API，比如帮你自动拉起 LoadBalancer 云负载均衡器、同步云主机销毁状态和配置云路由表。咱们第 3 章用 kubeadm 自建的 3 节点教学集群跑在通用虚拟机或裸机上，不运行这个组件。大脑看完了，下面进入 2.5 节，咱们去 Worker 工作节点上看看执行手臂长什么样。",

  "slide-27":
    "刚才看完的四个控制面组件全是运筹帷幄的大脑，它们自己默认不跑任何业务容器，只负责接收期望、存储状态、计算调度和持续调和。真正把容器从镜像拉起来、把网络转发规则配进内核、把探针健康状态报上去的，是跑在每一台工作节点上的数据面三件套。\n\n接下来 2.5 节，咱们走进工作节点内部，挨个拆解这三位一线干将：节点大管家 kubelet、Service 的内核规则同步器 kube-proxy，以及真正干重活的容器运行时 containerd v2.4.3 和 CRI 接口。先从最核心的 kubelet 说起。",

  "slide-28":
    "kubelet 是每台节点上的“Kubernetes 代理”，也是节点侧唯一直接和 kube-apiserver 对话的组件。这里藏着一个很容易被忽略的细节：控制面的 apiserver、etcd、scheduler 和 controller-manager 都可以做成静态 Pod 跑在容器里，但 kubelet 自己绝不是普通 Pod，它是直接以 Linux systemd 系统服务形态跑在宿主机操作系统上的，毕竟总得有第一个先醒来拉起其他容器的“创世进程”。\n\nkubelet 的日常工作也是一个非常规律的四步循环：第一，Watch kube-apiserver，一旦发现有 Pod 的 spec.nodeName 写成了自己这台机器的名字，立刻领任务——同时它还会顺便盯着本机 /etc/kubernetes/manifests/ 目录，控制面那些核心静态 Pod 就是它直接从本地目录读 YAML 拉起来的，压根不经过调度器。第二，通过 CRI gRPC 调用本机的 containerd v2.4.3，先建 pause 沙箱、拉镜像、挂存储卷、配 Calico 网络，再起业务容器。第三，持续按周期执行 startup、liveness、readiness 探针，发现 liveness 失败就重启容器，readiness 失败就摘掉流量，同时靠内置的 cAdvisor 采集 CPU 和内存指标供 metrics-server 和 HPA 消费。\n\n第四，心跳上报。kubelet 默认每 10 秒往 kube-node-lease 命名空间续一次 Lease 心跳租约；一旦超过 40 秒也就是 node-monitor-grace-period 没动静，控制面的 Node 控制器就会把这台节点标成 NotReady。另外记住它的监听端口是 10250 HTTPS，当你敲 kubectl logs、kubectl exec 或者拉指标时，都是 apiserver 连到目标节点 10250 端口找 kubelet 要的数据。",

  "slide-29":
    "第二个数据面组件叫 kube-proxy，很多人光看名字里带个 proxy，就想当然以为它是像 Nginx 或 HAProxy 那样的代理服务器，所有访问 Service 的流量都得钻进 kube-proxy 进程绕一圈再出来。错！这是面试和 CKA 考试里最高频的认知误区之一！\n\n请大家牢牢记住：kube-proxy 根本不是用户态代理进程，业务流量完全不经过它！它干的活其实只是“交通规则同步器”：它作为 DaemonSet 跑在每台节点上，持续 Watch API Server 里的 Service 和 EndpointSlice 变化，然后提前把四层转发规则写进节点的 Linux 内核里。当一个业务容器访问 Service 的虚拟 IP 比如 10.96.x.x 时，数据包一进入内核，直接就在内核态命中规则完成 DNAT 目标地址改写，直接转发给后端某个健康 Pod，全程零用户态拷贝，性能极高。顺便强调，它也不做域名解析，把服务名翻译成 ClusterIP 是 CoreDNS 的活。\n\n内核转发规则有三种演进模式，咱们第 9 章会深挖，这里先建框架：经典默认的 iptables 模式按规则链线性遍历匹配，复杂度是 O(n)，集群里 Service 涨到几千个以后规则膨胀、转发变慢；IPVS 模式利用内核 LVS 哈希表查表，复杂度 O(1)，还支持轮询和最少连接等丰富算法，大集群性能吊打 iptables；而从 K8s v1.33 正式转正、在咱们 v1.38.0 里越来越受推崇的现代模式是 nftables，作为新一代 Linux 内核包过滤框架，正逐步接替老旧的 iptables 后端。下面看节点上最后一位干将——容器运行时与 CRI。",

  "slide-30":
    "第三个数据面组件就是容器运行时，咱们 2026 年底实测基线用的是 containerd v2.4.3，而它和 kubelet 之间的标准桥梁就是 CRI 容器运行时接口。\n\n这套 gRPC 标准接口把编排层和底层执行彻底解耦了，kubelet 根本不用操心下面接的是 containerd、CRI-O 还是轻量虚拟机 Kata，只要对方实现 CRI 的沙箱管理、容器生命周期、镜像管理和运行时统计这四组接口，就能无缝对接。大家还记得第 1 章学的 Namespaces、cgroups v2、OverlayFS 和 OCI 调用链吗？全都是在这里真正落地执行的——kubelet 喊一声，containerd 调 shim 再调 runc，把 Linux 内核能力全拉满。\n\n这一页一定要重点搞懂一个幕后英雄——pause 容器，也就是 Pod 沙箱。每当 kubelet 要起一个 Pod 时，containerd 最先拉起来的根本不是你的 Nginx 或 Java 业务容器，而是一个体积极小、啥正事不干只负责挂起发呆的 pause 容器。为什么要多此一举？因为它死死占住了这个 Pod 的 Network 命名空间和 IPC 命名空间，Pod 的 IP 地址就是绑在 pause 容器身上的！后面的业务容器启动时，全都是直接加入 pause 的命名空间。这么设计有一个绝妙的好处：哪怕你的主业务容器半夜崩了重启三次，只要 pause 容器还在，整个 Pod 的 IP 和网络栈纹丝不动；反过来，一旦 pause 容器死了，整个 Pod 也就彻底消亡了。下面进入 2.6 节，把控制面和数据面串起来，看一次完整请求的旅程。",

  "slide-31":
    "刚才咱们把控制面和数据面七个核心组件一个个拆开看完了，现在到了给它们全部通上电、真正动起来的环节。2.6 节咱们追踪两趟真实请求旅程，把“以 kube-apiserver 为中心的星型拓扑”彻底看活。\n\n第一趟看一条最轻快的读请求 kubectl get pods 怎么走完一个来回、怎么命中缓存不打爆 etcd；第二趟看一条重量级写请求 kubectl apply 创建 3 副本 Deployment，怎么引发七个组件零直连异步接力；最后把全链路双向 TLS 加密和核心排障端口一口气吃透。先看读请求。",

  "slide-32":
    "先走一趟最轻快的旅程：你在终端敲下 kubectl get pods 按回车。第一步，kubectl 不会凭空知道连哪台机器，它会先去读本地的 kubeconfig 文件，默认在 ~/.kube/config，里面存着目标集群 API Server 的地址、根 CA 证书以及你自己的客户端身份证书。\n\n第二步，kubectl 带着客户端证书，向 API Server 的 6443 端口发出一条标准的 HTTPS GET 请求，路径就是 /api/v1/namespaces/default/pods。第三步，请求进入 API Server，依次经过认证和 RBAC 授权检查——注意，如果你的客户端证书丢了、过期了或者没配对，在第一关认证就会被直接拒之门外，连门都进不去。\n\n第四步很有意思：认证授权通过后，API Server 是不是每次都要穿透去查一次 etcd？其实不是的！在常规的高频 list 和 get 读请求里，API Server 内存里维护了一层通过 Watch 实时同步的只读缓存，绝大多数读请求直接命中缓存就返回了，避免成千上万个客户端把 etcd 打挂。最后 API Server 把 Pod 列表打包成 JSON 返回给 kubectl，kubectl 帮你渲染成整齐的终端表格。读请求极短极快，下面翻页看写请求的大戏。",

  "slide-33":
    "现在把镜头放大，看一条 kubectl apply -f web.yaml 创建 3 副本 Deployment 的写请求，究竟怎么驱动全集群动起来。大家顺着屏幕上 1 到 7 的编号跟着走：第一步，kubectl 把 YAML 转成请求发给 API Server；第二步，API Server 依次跑完认证、授权、准入控制三道安检，把 Deployment 的期望状态持久化写进 etcd，立刻触发 Watch 事件广播。\n\n第三步，Deployment 控制器一直挂着 Watch 监听，收到通知后立刻调和，向 API Server 发起创建下层 ReplicaSet 对象的请求，落盘 etcd 后再广播；第四步，ReplicaSet 控制器 Watch 到新 ReplicaSet，按 replicas 等于 3 的期望，向 API Server 建出 3 个 Pending 状态的 Pod 对象；第五步，kube-scheduler Watch 到这三个还没填 nodeName 的 Pod，瞬间跑完过滤加打分两阶段算法，挑出比如 node2，回写 Pod.spec.nodeName 完成绑定。\n\n第六步，node2 上的 kubelet Watch 到有新 Pod 派给了自己，通过 CRI 调用 containerd v2.4.3 拉镜像、建 pause 沙箱、起业务容器并配好 Calico 网络；第七步，容器稳稳跑起来后，kubelet 把最新状态 Running 和分配到的 Pod IP 回写给 API Server 并落盘 etcd，整个闭环达成。大家再回头品味一遍：全程没有任何两个组件私下直连，全靠 API Server 加 Watch 异步接力，每个组件只盯自己上游状态、只改自己负责的那几个字段。就算中途调度器重启了两秒，恢复后重新 Watch 照样能把活无缝接上，这就是超大规模分布式系统的容错艺术！",

  "slide-34":
    "全集群所有组件都通过网络跟 API Server 通信，怎么保证没人冒充 kubelet 偷偷篡改集群状态，或者在局域网里窃听你的 Secret？答案就是全链路默认启用的 HTTPS 加双向 TLS，也就是 mTLS。\n\n咱们平时逛网站用浏览器访问 HTTPS 是单向 TLS，只验证网站服务器是真的，网站不验证浏览器证书。而 Kubernetes 集群在 kubeadm 初始化时，会建起一套自己的根证书颁发机构 CA，给 apiserver、etcd、kubelet、controller-manager、scheduler 以及管理员 kubeconfig 统统签发独立的客户端和服务端证书。任意两个组件握手时互相亮证书、互相验签名，谁也别想冒充谁。\n\n底下这张端口表大家一定要背下来，它不是枯燥的数字，而是救火时的听诊器：6443 是 kube-apiserver 的唯一总入口；2379 是 etcd 客户端读写端口，2380 是 etcd 集群节点间 Raft 同步端口；10250 是节点上 kubelet 的 HTTPS API；10259 和 10257 分别是 scheduler 和 controller-manager 供本地健康检查和指标采集用的端口。直接记两条排障反射弧：终端一旦报 connection refused 连不上 6443，立刻查控制面的 apiserver 和它背后的 etcd；如果节点变 NotReady 或者 kubectl logs 超时，第一时间登节点查 kubelet 服务状态和 10250 端口连通性。讲完组件与通信，下面进入 2.7 节，拆解所有资源的统一语法——对象模型。",

  "slide-35":
    "咱们常说 Kubernetes 里“一切皆 API 对象”。不管是今天刚学过的 Pod、Deployment、Service，还是后面陆续要学的 NetworkPolicy、StorageClass，甚至像 Envoy Gateway v1.10.0 引入的 Gateway 和 HTTPRoute 这些自定义扩展资源，底层全都是同一套模具刻出来的。\n\n接下来 2.7 节，咱们用三页时间把这套统一的对象骨架彻底拆明白：怎么用 GVK 精准定位一个资源，metadata 里藏着哪些身份与并发乐观锁字段，spec 和 status 如何呼应控制循环，最后逐字段解剖一份完整的 Deployment 清单。吃透这套通用语法，以后碰到任何没见过的新资源都能一眼看懂八成。",

  "slide-36":
    "打开任何一份 Kubernetes YAML，头两行永远是 apiVersion 和 kind，它们合在一起构成了精准定位资源的坐标，叫 GVK——也就是 Group API 组、Version 版本、Kind 资源类型。\n\n为什么要分 API 组？因为 K8s 资源太多了，按业务领域分组方便独立演进。这里有个新手必踩的小细节：最古老的“核心组 core”是没有组名的！所以像 Pod、Service、ConfigMap、Secret、Node、Namespace，它们的 apiVersion 直接光秃秃写一个 v1 就行。其他扩展组都要写成“组名/版本”，比如 apps/v1 管 Deployment、StatefulSet、DaemonSet；batch/v1 管 Job 和 CronJob；networking.k8s.io/v1 管 NetworkPolicy；现代七层网关是 gateway.networking.k8s.io/v1，管 Gateway 和 HTTPRoute；权限是 rbac.authorization.k8s.io/v1；自动扩缩是 autoscaling/v2。\n\n再看 Version，它代表这个 API 的成熟度：v1 是正式稳定版 GA，生产放心用；v1beta1 是测试版，结构基本定型但还可能微调；v1alpha1 是实验版，默认关闭、随时可能不兼容变更。千万别死记硬背所有组名和字段！记死两条离线查字典神技：kubectl api-resources 一键列出当前集群支持的所有资源、API 组、缩写短名以及它是不是命名空间级资源；kubectl explain pod 或者 kubectl explain deployment.spec 更是写 YAML 和 CKA 考场的官方离线百科，比上网翻文档还快！",

  "slide-37":
    "搞定头两行 GVK，下面紧接着就是每个对象的三大核心区块：metadata、spec 和 status。\n\n先看 metadata，它相当于对象的“身份档案”。里面最常用的是 name 名称，在同命名空间内必须唯一且符合 DNS 小写字母、数字、连字符规范；namespace 标注所属命名空间，注意像 Node、PV、ClusterRole 这些集群级对象是没有这个字段的；labels 和 annotations 前面已经讲透了。还有三个系统自动维护、你不需要手写但排障极有用的字段：uid 是全局唯一 UUID，就算你把同名 Pod 删了立刻重建，新对象的 uid 也是全新的；resourceVersion 是极其关键的并发乐观锁版本号，用来防止两个控制器同时改一个对象互相覆盖，也是 Watch 断线续传的书签；creationTimestamp 记录创建时间。\n\n再看右侧的 spec 和 status，我给大家一句绝妙记忆法：spec 是你递交给集群的“心愿单”，由用户编写，描述你期望系统变成什么样；status 是集群控制器实时回写的“体检报告”，描述它此刻真实的健康状况，用户永远不用去手写 status。控制循环干的活，说白了就是拿体检报告一条条对照心愿单，哪里不符修哪里。等会儿进沙盒，你敲一条 kubectl get pod nginx -o yaml，亲眼对比上半段 spec 和下半段 status，一下子就通透了。",

  "slide-38":
    "现在咱们趁热打铁，把屏幕这份完整的 Deployment YAML 从第一行逐字段扫到底，检验一下刚才学的骨架。前两行 apiVersion: apps/v1 和 kind: Deployment，一眼看出它是 apps 组稳定版的 Deployment 对象。接着 metadata 块，name 叫 web，放在 default 命名空间，给自己贴了个 app: web 的标签。\n\n重点看下面缩进层次最多的 spec 块，这是你的心愿单。第一项 replicas: 3，告诉控制循环死守三个副本。第二项 selector 下的 matchLabels: app: web，是告诉 Deployment 去认领带这个标签的 Pod。第三项 template 叫 Pod 模板，说白了就是一张造 Pod 的模具图纸，里面又嵌套了一套属于 Pod 自己的 metadata 和 spec，定义了每个容器跑 nginx:1.27 镜像并声明监听 80 端口。\n\n这里我必须给大家标一个新手 100% 容易踩的语法坑：很多同学分不清这份 YAML 里出现两次的 labels。最上面 metadata 里的 labels 是 Deployment 对象自己的标签；而下面 template.metadata.labels 才是真正贴在每个 Pod 身上的标签，它必须和上面 spec.selector.matchLabels 完全严丝合缝匹配，哪怕差一个字母，API Server 在准入阶段就会直接报错拒收！至于 status 区块，你不用写，apply 上去之后系统会自动回写 availableReplicas 和 conditions。看懂这一份 Deployment，全书的 YAML 你就全部打通了一半。下面进入 2.8 节，熟悉我们手里的指挥棒——kubectl 和 kubeconfig。",

  "slide-39":
    "架构和对象模型全部装进脑子之后，咱们日常和集群打交道总得有趁手的兵器。2.8 节咱们重点掌握 Kubernetes 的官方命令行客户端 kubectl、用来管理多集群凭证的 kubeconfig，以及 Kubernetes v1.38.0 刚刚正式转正的两项极其贴心的现代客户端特性。\n\n顺便提一句，很多习惯点鼠标的同学会问有没有图形界面？有！以前老教程常装 kubernetes-dashboard，但那个项目在 2026 年 1 月已经正式归档停止维护了，现在我们课程里推荐用轻量现代的 Headlamp 做可视化观察。不过作为专业管理员和备考 CKA，命令行 kubectl 永远是你最核心、最高效的主武器。先看下一页命令体系。",

  "slide-40":
    "kubectl 语法非常规整，统一为“动词 + 资源类型 + 可选名称 + 选项”。挑几个高频实战和 CKA 提效技巧：排障第一命令永远是 describe，重点看底部 Events；get 配 -o wide 看节点和 IP，配 -o yaml 看 spec 与 status；生产发布用 apply，写模板或考场速写用 create 加 --dry-run=client -o yaml 直接吐骨架；看崩溃前遗言日志用 logs -p；进容器 exec -it 记得用 -- 分隔命令。全局参数 -n、-A、-l、-w 天天都会用。\n\n重点看底部 Kubernetes v1.38.0 两项 GA 新特性：一是 ~/.kube/kuberc 个人偏好文件，把命令别名、默认 Server-Side Apply 或删除确认从共享 kubeconfig 里剥离出来，干净不污染团队配置；二是 WebSockets 流式传输全面替代老旧 SPDY，以后 exec、attach、port-forward 和 cp 穿越企业反向代理、CDN 或 API 网关再也不动不动断连了。下面看 kubeconfig。",

  "slide-41":
    "kubectl 凭什么知道你要连哪套集群、用什么身份认证？全靠 ~/.kube/config 这个叫 kubeconfig 的文件，你可以把它当成“集群通讯录加身份通行证”。打开来看，结构非常清晰，就三段核心配置加上一个当前指针。\n\n第一段 clusters 是集群列表，记录 API Server 的 HTTPS 地址和校验服务端用的 CA 证书；第二段 users 是用户身份列表，记录客户端证书私钥或者 Token；第三段 contexts 叫上下文，它像一根红线，把“某个集群 + 某个用户 + 一个默认命名空间”绑定成一个快捷组合名，比如 kubernetes-admin@kubernetes；最底下的 current-context 则指明你此刻敲 kubectl 默认生效的是哪一个上下文。\n\n在实际生产工作里，你手里的 kubeconfig 往往同时管着开发集群、测试集群、生产集群，甚至还有只读账号和管理员账号。千万不要靠来回覆盖配置文件去切集群！记住三条高频命令：kubectl config get-contexts 看所有上下文，带星号的就是当前生效的；kubectl config use-context 一键切换；最关键的是第三条——在敲 delete 或 apply 之前，养成条件反射先敲一下 kubectl config current-context 确认自己到底在哪个集群，我见过不止一个工程师以为自己在测试环境，结果一回车把生产服务给删了！在 CKA 考场上，每一道大题开头都会给你一条切换上下文的命令，千万别漏敲。另外像前面说的 Headlamp 图形化控制台，也是直接读取这套 kubeconfig 实现多集群安全接入的。理论全部讲完，下面进入大家最期待的 2.9 节——动手沙盒演练！",

  "slide-42":
    "学了将近两三个小时的架构原理，大家脑子里现在装满了抽象方块和箭头，是时候让它们落地成真了！咱们第 3 章才会花 60 到 90 分钟亲手用 kubeadm 搭建 3 节点集群，但在装集群之前，我强烈建议大家先利用免费在线沙盒 Killercoda，花 30 分钟在浏览器里零成本摸一摸真实的 Kubernetes 集群。\n\n不需要买云主机，不用配国内镜像源，打开浏览器 1 分钟就能拿到一套现成的真实集群终端。咱们通过五个层层递进的微演练，把今天讲的系统组件、describe、spec 和 status、控制循环自愈、Service 和弹性扩缩全部亲手跑一遍。翻到下一页看具体演练路线。",

  "slide-43":
    "大家现在就可以打开浏览器访问屏幕上的 Killercoda Kubernetes 沙盒地址，用 GitHub 账号或邮箱登录点 Start，大约一分钟右侧就会弹出一个现成的单节点集群终端。先提醒两个小细节：沙盒每次运行时长是 1 小时，到期自动回收；另外因为它是单节点，如果等会儿建完 Pod 发现一直卡在 Pending，说明控制面默认污点拦住了业务调度，按教材 2.9.1 节敲一下 kubectl taint nodes --all node-role.kubernetes.io/control-plane- 把污点去掉就行。\n\n这五个演练一环扣一环：演练 1 敲 kubectl get nodes 和 get pods -n kube-system，你会亲眼看到今天架构图里的 apiserver、etcd、scheduler、controller-manager、kube-proxy 和 coredns 全都是活生生跑着的 Pod；演练 2 用 describe 解剖一下 kube-apiserver 的 Pod，亲眼看看它的 --etcd-servers、--authorization-mode 启动参数和底部 Events 事件流；演练 3 用 kubectl run nginx --image=nginx:1.27 建出你人生第一个 Pod，再敲 -o yaml 上下对照心愿单 spec 和体检报告 status。\n\n演练 4 是整本书第一个让人拍案叫绝的“哇”时刻！先把刚才的裸 Pod nginx 删掉，你再 get pods，它彻底没了；接着用 kubectl create deployment web --image=nginx:1.27 --replicas=2 起一个 2 副本的 Deployment，故意手动 delete 掉其中一个 Pod，再立刻 get pods——你会亲眼看到它几秒内自动补齐了 2 个，而且新 Pod 的随机后缀已经焕然一新！这就是控制循环在你眼皮底下完成的自愈。最后演练 5 用 expose 建个 ClusterIP Service，起个临时 curl 容器去请求 http://web-svc 验证域名解析和转发，再敲 scale 把副本从 2 拉到 5 体验声明式弹性，最后清理收尾。演练完，咱们回到下一页做全章总结。",

  "slide-44":
    "亲手在沙盒里见证完自愈和弹性之后，咱们用一分钟把第 2 章整张架构总图再合拢复盘一遍。第一，Kubernetes 是 CNCF 首个毕业的容器编排与可编程云原生底座，承诺声明式、自愈、可移植和可扩展；第二，六大核心概念分清物理与逻辑边界——集群管物理节点，Node 不在 Namespace 里，Namespace 逻辑隔离名称、权限和配额但不隔离网络，Label Selector 负责松耦合关联，Pod 是最小调度单元，Service 提供稳定入口。\n\n第三，生产发布坚持声明式 kubectl apply，底层靠 Informer、WorkQueue 和 Worker 组成的控制循环持续对比 spec 和 status，自愈和扩缩容共享同一套引擎；第四，控制面四组件与数据面三组件各司其职，全链路 mTLS 围绕 kube-apiserver 形成零直连的星型拓扑；第五，掌握 GVK、metadata、spec 与 status 的统一对象模型，以及 kubectl、kubeconfig 和 v1.38.0 的 kuberc、WebSockets 新特性。\n\n到这里，咱们的架构地基已经彻底浇筑完毕。下一章第 3 章，我们正式告别在线沙盒，卷起袖子用 kubeadm 亲手搭建属于你自己的 3 节点 Kubernetes v1.38.0 生产风格集群，把 containerd v2.4.3、SystemdCgroup = true 和 Calico v3.32.4 一步步装起来、跑通验证！最后翻到下一页，过一遍本章思考题和 CKA 考点。",

  "slide-45":
    "最后留两分钟，咱们把屏幕上这六道思考题快速对一下答案，顺便给 CKA 域 1 划个核心重点。第一题问为什么 Pod 是最小调度单元而不是容器？因为 Pod 把紧密协作的主容器和 Sidecar 打包成共享网络、主机名、存储卷和生命周期的逻辑主机，既保持各自镜像独立，又能通过 localhost 零损耗协作。第二题，控制循环里的“观察”靠控制器 Informer 连接 API Server 的 Watch 长连接，“调和”由 kube-controller-manager 里对应控制器的 Worker 执行。\n\n第三题，丢了 etcd 且无备份集群就彻底失忆了，因为其他控制面组件全是无状态的，无法从节点反推重建控制器意图，所以定时快照恢复是管理员底线。第四题，create -f 把 YAML 当一次性指令，重名直接报 AlreadyExists；apply -f 天然幂等，不存在则建、已存在则增量补丁，因此是 CI/CD 的唯一生产标准。第五题，一条 apply 到容器启动的五组件接力链一定要张口就来：apiserver 过安检落盘 etcd → Deployment 控制器建 RS → RS 控制器建 Pod → scheduler 过滤打分绑节点 → kubelet 调 containerd 建 pause 拉容器并上报 Running。\n\n第六题，kube-proxy 绝对不是流量经过的代理进程，它只负责把 iptables、IPVS 或 nftables 规则同步进 Linux 内核，真实业务流量全部在内核态直接完成 DNAT 转发。大家课后对照屏幕底部的 CKA 域 1 考点清单查漏补缺，组件职责、核心端口 6443、10250、2379、控制循环和上下文切换全都是必考送分题。好了，第 2 章全部结束，大家好好消化一下，咱们第 3 章真机装集群见！"
};
