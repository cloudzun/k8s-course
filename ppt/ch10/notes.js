"use strict";

module.exports = {
  "slide-01": "【讲解要点】第 10 章解决云原生里最棘手的有状态难题——数据持久化，占 CKA 域 4 权重 10%。本章按抽象层级逐级拔高：从 Pod 级 Volume 过渡到集群级 PV/PVC 解耦，再到 StorageClass 动态供应、在线扩容快照与生产级 CSI 架构。\n【实验衔接】配套实验 08 涵盖 emptyDir/hostPath、静态 PV/PVC 与 local-path-provisioner v0.0.35 动态供应，帮大家把每层抽象亲手跑通。\n【建议时长】2 分钟｜过渡：先看本章 7 项学习目标，重点留意解耦思想与动态绑定机制。",

  "slide-02": "【讲解要点】快速串读 7 条目标，提炼出两条核心认知主线：一是为什么 K8s 不让应用直接写磁盘路径，而要设计 PV/PVC/StorageClass 三层抽象；二是本地存储（如 local-path）与网络共享存储在多副本扩展时的硬边界。\n【互动/举例】抛一个问题给学员：如果把 MySQL 跑在容器里却不挂卷，Pod 崩溃重建后数据库里的订单还在吗？借此引入容器文件系统的天生短板。\n【建议时长】2 分钟｜过渡：先从“为什么容器自带的磁盘靠不住”开始，看清存储全景。",

  "slide-03": "【讲解要点】10.1 节先把问题域立住：容器文件系统默认依赖镜像的联合文件系统（OverlayFS）可写层，这个可写层与容器同生共死。围绕“持久化、共享、解耦”三个诉求，K8s 设计了三层渐进式抽象。\n【互动/举例】可以比作租房：容器可写层就像酒店一次性纸杯，退房就扔；真正要长期留存的文件必须放进独立的储物柜甚至云盘里。\n【建议时长】1 分钟｜过渡：展开看看容器存储的痛点与三大核心需求。",

  "slide-04": "【讲解要点】讲清顶部痛点的两层含义：不仅 Pod 被删后可写层随之销毁，即便数据写在宿主机本地，Pod 漂移到其他节点也够不着。中间三张卡片分别对应三类真实业务诉求：数据库要“持久化”、日志采集 sidecar 要“共享”、跨云迁移要“解耦”。底部引出三层答案。\n【避坑/CKA 提示】很多新手容易把“容器重启”和“Pod 重建”混为一谈：同 Pod 内仅容器崩溃重启时 emptyDir 还在，但容器可写层会被重新初始化，切记关键数据必须落卷。\n【建议时长】3 分钟｜过渡：先从最贴近容器的第一层抽象——Pod 级 Volume 讲起。",

  "slide-05": "【讲解要点】10.2 节聚焦 Pod 级别的 Volume，只需抓清三个最常用类型：emptyDir、hostPath 和第 8 章刚学过的配置卷。这一节最重要的收获不是背 YAML，而是看清 Pod 级卷的“单机思维”天花板。\n【实验衔接】实验 08 Lab 1 与 Lab 2 会分别演练 emptyDir 随 Pod 销毁以及 hostPath 绑定节点目录的行为。\n【建议时长】1 分钟｜过渡：下一页横向对比这三种卷的生命周期和适用边界。",

  "slide-06": "【讲解要点】带学员看三张卡片的生命周期差异：emptyDir 随 Pod 生灭，适合主容器写日志、Fluent Bit sidecar 读日志的同 Pod 协作（也可设 medium: Memory 变成内存盘）；hostPath 直接穿透到宿主机目录，Pod 删了数据还在，但一旦调度到别的节点就找不到，且存在宿主机提权安全风险，生产一般仅限节点级监控或日志 DaemonSet 使用。\n【避坑/CKA 提示】CKA 考 sidecar 日志采集几乎必用 emptyDir 共享目录；记住两个容器的 mountPath 可以不同，但引用的 volume 名字必须完全一致。\n【建议时长】3 分钟｜过渡：Pod 级卷绑定单节点且把存储细节写死在应用里，集群级怎么解耦？进入 10.3 PV 与 PVC。",

  "slide-07": "【讲解要点】10.3 节是本章理论与 CKA 实操的双重核心。用一句话帮学员建立视角切换：PV 是管理员视角（供给侧），PVC 是应用开发视角（需求侧）。两者通过声明式匹配解耦，彻底把应用 YAML 从 NFS IP 或云盘 ID 中解放出来。\n【互动/举例】打个生活比喻：PV 好比超市货架上标好规格的充电宝，PVC 好比顾客提的需求单“我要一个支持快充、容量 5000 以上的”，匹配上就签收绑定。\n【建议时长】1 分钟｜过渡：先看解耦的底层逻辑，以及管理员如何用 YAML 建一块 PV。",

  "slide-08": "【讲解要点】对照顶部两张卡点出设计哲学：如果不解耦，业务 Deployment 里写满存储服务器路径，底层从 NFS 迁移到云盘时全公司业务 YAML 都要改一遍。看右侧 PV YAML 时强调两点：一是 PV 是集群级对象，metadata 里没有 namespace；二是它声明了容量、访问模式、回收策略和底层存储插件四个核心属性。\n【避坑/CKA 提示】注意静态 PV 如果不指定 storageClassName，而集群后面又设了默认 StorageClass，PVC 容易无法与之静态匹配，排障时务必核对两边的 storageClassName 是否一致。\n【建议时长】3 分钟｜过渡：PV 里有两个最容易考糊涂的字段——访问模式和回收策略，下一页专门拆解。",

  "slide-09": "【讲解要点】先读左表四大访问模式，纠偏一个经典误解：RWO（ReadWriteOnce）限制的是“单节点”，同一节点上的多个 Pod 其实可以同时挂它；而 K8s GA 的 RWOP（ReadWriteOncePod，仅 CSI 支持）才严格限制“全集群仅单 Pod 独占读写”，非常适合防止数据库双写损坏。再看右表：生产库务必选 Retain，避免误删 PVC 连带把底层磁盘抹掉。\n【避坑/CKA 提示】Retain 策略下删除 PVC 后，PV 会停在 Released 状态，不会自动变回 Available 供新 PVC 复用；需要管理员确认数据安全并手工清理 claimRef 后才能重用。\n【建议时长】4 分钟｜过渡：管理员把 PV 货架摆好了，应用开发怎么通过 PVC 提需求并完成绑定？看下一页。",

  "slide-10": "【讲解要点】结合左侧 PVC YAML 说明：PVC 是命名空间级资源，只提容量下限、访问模式和 storageClassName，完全不出现底层存储路径。右侧强调绑定规则是严格的一对一：只要容量大于等于请求且访问模式、存储类完全吻合，控制面就把 PV 和 PVC 锁定为 Bound。\n【实验衔接】重点强调底部实验 08 Lab 3 的实测坑：如果集群已经装了默认 StorageClass，PVC 里留空不写 storageClassName 会触发动态供应；想走静态绑定手动建好的 PV，必须显式写 storageClassName: \"\"。\n【建议时长】3 分钟｜过渡：从建盘、绑定、使用到最后回收，PV 和 PVC 的状态机怎么流转？看下一页全景图。",

  "slide-11": "【讲解要点】顺着顶部四阶段流程图把状态机串起来：Provision 造出 Available 的 PV → Bind 匹配后双双进入 Bound → Use 阶段 Pod 通过 persistentVolumeClaim 卷挂载读写 → Reclaim 阶段删掉 PVC 后按 Retain 变 Released 或按 Delete 直接销毁。再对照下方表格指出痛点：静态绑定每来一个 PVC 都要管理员提前手工建 PV，大规模集群根本扛不住。\n【避坑/CKA 提示】CKA 遇到 PVC 一直卡 Pending，立刻跑 kubectl describe pvc 看 Events：常见原因就四类——容量不够、访问模式不匹配、storageClassName 对不上，或启用了延迟绑定正在等首个 Pod 创建。\n【建议时长】3 分钟｜过渡：既然手工配对 PV 运维成本太高，怎么让集群按需自动造盘？进入 10.4 StorageClass。",

  "slide-12": "【讲解要点】10.4 节讲云原生存储的自动化引擎 StorageClass。提前告知学员本节四个关键字：Provisioner 自动造盘、默认存储类、WaitForFirstConsumer 延迟绑定，以及生产必备的在线扩容与快照。\n【互动/举例】把 StorageClass 类比为“自动造盘工厂的流水线模具”：以后业务只要交一张 PVC 订单，工厂按模具自动切割磁盘、建好 PV 并完成绑定。\n【建议时长】1 分钟｜过渡：先看 StorageClass 的 YAML 结构和自动供应链路。",

  "slide-13": "【讲解要点】精读左侧 local-path StorageClass YAML：核心字段是 provisioner（指定谁来干活）、reclaimPolicy（动态建出的 PV 默认 Delete，生产库建议改 Retain）和 volumeBindingMode。重点强调底部教学安排：本课程刻意把 local-path-provisioner v0.0.35 延迟到实验 08 Lab 4 才安装，目的是让大家先在无默认 SC 的干净环境里扎实走完 Lab 3 静态绑定，再装上它体验动态供应的丝滑对比。\n【实验衔接】实验 08 Lab 4 会用 kubectl apply 部署 local-path-provisioner v0.0.35 并打上 is-default-class 注解，亲眼看提交 PVC 后 PV 自动诞生。\n【建议时长】3 分钟｜过渡：为什么 YAML 里强烈建议把绑定模式设为 WaitForFirstConsumer 而不是默认的 Immediate？看下一页时序图。",

  "slide-14": "【讲解要点】这页时序图是理解拓扑感知调度的关键。先讲顶部对比：如果用 Immediate，提交 PVC 瞬间 Provisioner 就盲选一个节点或可用区造好盘，结果后面调度器按 CPU/内存把 Pod 分到了另一个节点或可用区，直接报 volume node affinity conflict 挂死。再顺着下方 ① 到 ⑤ 走完闭环：PVC 暂留 Pending → 调度器先挑出最优节点 node2 并写 selected-node 注解 → Provisioner 收到信号精准在 node2 造盘建 PV → 双方 Bound 后 kubelet 挂载启动。\n【避坑/CKA 提示】学员做实验时常问“为什么我刚建好 local-path 的 PVC 一直是 Pending？”这页正好解答：WaitForFirstConsumer 下必须等绑定该 PVC 的 Pod 创建并进入调度后才会变成 Bound。\n【建议时长】4 分钟｜过渡：盘自动造出来跑上线了，业务增长磁盘快满了或者升级前想留备份怎么办？看扩容与快照。",

  "slide-15": "【讲解要点】左卡拆解 PVC 在线扩容的两阶段机制：前提是 StorageClass 开启 allowVolumeExpansion: true；改大 PVC 存储请求后，控制面 external-resizer 先把底层云盘扩完，状态出现 FileSystemResizePending，随后节点面 kubelet 调 CSI 插件执行 resize2fs 或 xfs_growfs 扩文件系统，现代云盘普遍零中断完成；严禁缩容以免撕裂文件系统。右卡用对称表秒记快照三对象：Class 对 SC、Snapshot 对 PVC、Content 对 PV。\n【实验衔接】提醒学员实验 08 Lab 5 演练 PVC 扩容，并明确 local-path 默认不支持快照；生产灾备要用 etcd 快照保集群 YAML、VolumeSnapshot 保业务数据，配合 Velero 统一编排。\n【建议时长】4 分钟｜过渡：功能机制都学完了，落到真实架构里该选本地盘、NFS 还是云盘或分布式存储？进入 10.5 选型。",

  "slide-16": "【讲解要点】10.5 节把前面零散的存储概念收束为工程选型能力。核心结论先抛出来：脱离应用形态谈存储选型没有意义，是否需要多副本共享读写、是否能承受单节点宕机，直接决定了底层存储技术路线。\n【互动/举例】可以提问：一个 3 副本的 WordPress 网站要共用同一个上传附件目录，挂 local-path 能不能跑起来？带出下页的硬核避坑。\n【建议时长】1 分钟｜过渡：先剖析本课程实验用的 local-path 的真实本质与三大局限。",

  "slide-17": "【讲解要点】左卡把 local-path 扒开来看本质：它只是在单个节点的 /opt/local-path-provisioner/ 下建了个目录，零成本、适合学习动态供应，但有三个生产致命伤——绑定单节点无法漂移、仅支持 RWO 无法多副本共享、无多副本冗余节点一挂数据就危。右表顺势给出升级路径：多副本共享选支持 RWX 的 NFS/CephFS，公有云常规有状态选云盘 CSI，大规模自建核心库上 Rook-Ceph 或 Longhorn。\n【实验衔接】提前剧透实验 11（WordPress 实战）里多副本共享附件目录受限的根源就是 local-path 只支持 RWO；实验 08 Lab 7 可选练 NFS 实现真正的 RWX 共享。\n【建议时长】3 分钟｜过渡：把这些选型考量凝练成一棵四步决策树，方便大家在项目评审时直接照图拍板。",

  "slide-18": "【讲解要点】带学员自上而下走完四道是非题：① 不需要持久化直接 emptyDir 省事；② 多副本并发共享写入直接走 NFS/CephFS 等 RWX 方案；③ 非生产开发实验用 local-path 零成本搞定；④ 生产核心数据库上高可用云盘或 Rook-Ceph 分布式存储并配快照，常规生产单实例有状态服务选云盘 CSI（RWO/RWOP）。\n【互动/举例】现场拿两个例子让学员顺着树走一遍：Redis 纯缓存（选 emptyDir）、多副本文件共享网关（选 RWX NFS/云文件存储），加深记忆。\n【建议时长】2 分钟｜过渡：无论选阿里云 ESSD、GCP PD 还是 Ceph，K8s 是怎么用同一套标准对接所有厂商的？看最后一页核心架构图 CSI。",

  "slide-19": "【讲解要点】用“控制面 + 节点面”二分法带学员读懂 CSI 架构：左侧 CSI Controller 作为 Deployment 运行，由社区标准的 4 个 Sidecar（provisioner/attacher/resizer/snapshotter）监听 API Server，再通过本机 Unix Socket gRPC 调用厂商控制器插件去调云 OpenAPI 造盘绑盘；右侧 CSI Node 作为 DaemonSet 跑在每台工作节点，配合 kubelet 和 node-driver-registrar 通过 csi.sock 完成格式化、mount 与在线扩文件系统。\n【避坑/CKA 提示】理解 CRI、CNI、CSI 这“三大解耦接口”的共同思想：K8s 主干代码不再内置各厂商 in-tree 驱动，所有存储厂商独立发版，升级驱动无需升级集群。\n【建议时长】4 分钟｜过渡：到此第 10 章全部知识闭环，我们用一页小结做全局复盘。",

  "slide-20": "【讲解要点】沿着 6 条小结帮学员把三层抽象与两个生产能力连成整体：Pod 级卷解决单机共享 → PV/PVC 解耦供需 → 访问模式（含 RWOP）与回收策略定安全边界 → StorageClass 加 WaitForFirstConsumer 解决拓扑感知自动化 → 扩容/快照与 CSI 架构支撑生产落地。点明下一章衔接：数据存稳了，第 11 章解决“谁有权限读这些 PVC 和 Secret”。\n【互动/举例】提醒学员重点记住“静态绑定显式写空 storageClassName”与“WaitForFirstConsumer 延迟绑定”这两个实操高频点。\n【建议时长】2 分钟｜过渡：最后用 6 道思考题做课堂快测，随后进入实验 08 实操。",

  "slide-21": "【讲解要点】重点抽取第 3、4、6 题检验理解：第 3 题 PVC Pending 四大原因（容量、访问模式、SC 名字/默认类、WaitForFirstConsumer 等 Pod）；第 4 题延迟绑定避免跨节点/跨可用区拓扑冲突；第 6 题明确 local-path 仅 RWO 无法支撑 3 副本共享，且 etcd 快照保集群元数据、VolumeSnapshot 保业务磁盘数据。\n【实验衔接】请大家进入实验 08（存储：Volume、PV/PVC 与 StorageClass），严格按顺序先完成 Lab 1-3 静态卷与 PV/PVC，再到 Lab 4 安装 local-path-provisioner v0.0.35 体验动态供应，学有余力建议完成 Lab 5-7。\n【建议时长】3 分钟｜本章收尾：实验 08 完成后，我们进入第 11 章认证与授权，构筑集群的 API 安全防线。"
};
